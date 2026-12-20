import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { analyzeBrainDirectory } from "../scripts/savings-report.mjs";

const FIXTURE_PROFILES_JS = `
export const MODEL_CACHE_PROFILES = Object.freeze([
  {
    id: "gemini-4-1m",
    pattern:
      /(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?=$|[-_/\\s.\\d])).*(?:[-_/\\s[(])(?:1m|1000k)\\b/i,
    windowTokens: 1000000,
    ttlSec: 300,
    cacheDiscountRate: 0.95,
    inputPer1M: 2.00,
    minCacheableTokens: 4096,
    minTurnDeltaForFullCache: 2050
  },
  {
    id: "gemini-4-512k",
    pattern:
      /(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?:$|[-_/\\s.\\d]))/i,
    windowTokens: 512000,
    ttlSec: 300,
    cacheDiscountRate: 0.95,
    inputPer1M: 2.00,
    minCacheableTokens: 4096,
    minTurnDeltaForFullCache: 2050
  }
]);
const DEFAULT_PROFILE = { id: "default-200k", windowTokens: 200000, cacheDiscountRate: 0.90, inputPer1M: 2.50, minTurnDeltaForFullCache: 0 };
function resolveRates(raw, matched) {
  const lower = String(raw || "").toLowerCase();
  let inputPer1M = matched.inputPer1M;
  let cacheDiscountRate = matched.cacheDiscountRate;
  let cacheReadPer1M = Number((inputPer1M * (1 - cacheDiscountRate)).toFixed(6));
  let outputPer1M = Number((inputPer1M * 5).toFixed(6));
  let cacheWriteMultiplier = 1.0;
  let cacheWrite1hMultiplier = 1.0;
  if (lower) {
    if (/(?:^|[-_/\\s.])neon(?:$|[-_/\\s.\\d])/.test(lower)) {
      inputPer1M = 3.0;
      cacheDiscountRate = 0.95;
      cacheReadPer1M = 0.15;
      outputPer1M = 15.0;
    } else if (
      /(?:^|[-_/\\s.])hydrogen(?:$|[-_/\\s.\\d])/.test(lower) ||
      /(?:^|[-_/\\s.])gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy(?:$|[-_/\\s.\\d])/.test(lower)
    ) {
      inputPer1M = 1.5;
      cacheDiscountRate = 0.95;
      cacheReadPer1M = 0.075;
      outputPer1M = 7.5;
      cacheWriteMultiplier = 1.0;
      cacheWrite1hMultiplier = 1.0;
    }
  }
  return { inputPer1M, cacheDiscountRate, cacheReadPer1M, outputPer1M, cacheWriteMultiplier, cacheWrite1hMultiplier };
}
export function resolveModelProfile(name) {
  const matched = MODEL_CACHE_PROFILES.find((p) => p.pattern.test(name || "")) || DEFAULT_PROFILE;
  const r = resolveRates(name, matched);
  return { ...matched, ...r };
}
export function resolveModelPricing(name) {
  const matched = MODEL_CACHE_PROFILES.find((p) => p.pattern.test(name || "")) || DEFAULT_PROFILE;
  return resolveRates(name, matched);
}
`;

test("patch-helium.mjs patches cleanly, is idempotent, and fails closed on missing anchors", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-saver-test-"));
  try {
    const file = path.join(tmp, "profiles.mjs");
    fs.writeFileSync(file, FIXTURE_PROFILES_JS, "utf8");

    const script = path.resolve("scripts/patch-helium.mjs");
    const run1 = spawnSync(process.execPath, [script], {
      env: { ...process.env, AGY_DART_PROFILES_JS: file },
      encoding: "utf8"
    });
    assert.equal(run1.status, 0, run1.stderr);
    assert.match(run1.stdout, /patched 3 block/);

    const mod = await import(`${pathToFileURL(file).href}?v=${Date.now()}`);
    const prof = mod.resolveModelProfile("gemini-helium-xhigh");
    assert.equal(prof.id, "gemini-4-512k");
    assert.equal(prof.windowTokens, 512000);
    assert.equal(prof.cacheDiscountRate, 0.95);
    assert.equal(prof.inputPer1M, 1.5);
    assert.equal(prof.minTurnDeltaForFullCache, 2050);

    const run2 = spawnSync(process.execPath, [script], {
      env: { ...process.env, AGY_DART_PROFILES_JS: file },
      encoding: "utf8"
    });
    assert.equal(run2.status, 0, run2.stderr);
    assert.match(run2.stdout, /already supported natively or patched/);

    const bad = path.join(tmp, "broken.mjs");
    fs.writeFileSync(bad, "export const x = 1;\n", "utf8");
    const runBad = spawnSync(process.execPath, [script], {
      env: { ...process.env, AGY_DART_PROFILES_JS: bad },
      encoding: "utf8"
    });
    assert.equal(runBad.status, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("savings-report.mjs computes cache hit rate, idle misses, and duplicate reads offline", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-saver-brain-"));
  try {
    const logDir = path.join(tmp, "session-1", ".system_generated", "logs");
    fs.mkdirSync(logDir, { recursive: true });
    const baseMs = Date.now() - 60 * 60 * 1000;
    const rows = [
      { step_index: 0, type: "USER_INPUT", created_at: new Date(baseMs).toISOString() },
      {
        step_index: 1,
        type: "PLANNER_RESPONSE",
        model: "gemini-helium-xhigh",
        input_tokens: 25000,
        cache_read_tokens: 0,
        created_at: new Date(baseMs + 1000).toISOString(),
        tool_calls: [{ name: "read_file", args: { Path: "src/a.ts", StartLine: 1, EndLine: 50 } }]
      },
      {
        step_index: 2,
        type: "PLANNER_RESPONSE",
        model: "gemini-helium-xhigh",
        input_tokens: 5000,
        cache_read_tokens: 45000,
        created_at: new Date(baseMs + 20000).toISOString(),
        tool_calls: [{ name: "read_file", args: { Path: "src/a.ts", StartLine: 1, EndLine: 50 } }]
      },
      {
        step_index: 3,
        type: "PLANNER_RESPONSE",
        model: "gemini-helium-xhigh",
        input_tokens: 60000,
        cache_read_tokens: 0,
        created_at: new Date(baseMs + 350000).toISOString(),
        tool_calls: [{ name: "run_command", args: { CommandLine: '"git status --short"' } }]
      },
      {
        step_index: 4,
        type: "PLANNER_RESPONSE",
        model: "gemini-helium-xhigh",
        input_tokens: 4000,
        cache_read_tokens: 150000,
        created_at: new Date(baseMs + 370000).toISOString(),
        tool_calls: [{ name: "edit_file", args: { Path: "src/a.ts" } }, { name: "edit_file", args: { Path: "src/a.ts" } }]
      },
      {
        step_index: 5,
        type: "PLANNER_RESPONSE",
        model: "gemini-helium-xhigh",
        input_tokens: 2000,
        cache_read_tokens: 155000,
        created_at: new Date(baseMs + 390000).toISOString(),
        tool_calls: []
      }
    ];
    fs.writeFileSync(path.join(logDir, "transcript.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");

    const res = analyzeBrainDirectory(tmp, { days: 7 });
    assert.equal(res.sessions.total, 1);
    assert.equal(res.sessions.mainGe5, 1);
    assert.equal(res.tools.readFile, 2);
    assert.equal(res.tools.readFileDupPath, 1);
    assert.equal(res.tools.readFileDupExact, 1);
    assert.equal(res.tools.runCommandReadOnly, 1);
    assert.equal(res.tools.editFileSplitExtra, 1);
    assert.equal(res.turns.mergeableExcess, 2);
    assert.equal(res.turns.ge150kMain5, 2);
    assert.equal(res.keepaliveSim.beneficial, 1);
    assert.equal(res.keepaliveSim.abandoned, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
