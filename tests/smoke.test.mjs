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

    const mismatch = path.join(tmp, "mismatch.mjs");
    const mismatchOriginal = FIXTURE_PROFILES_JS.replace(
      "return { ...matched, ...r };",
      "return { ...matched, ...r, windowTokens: 123 };"
    );
    fs.writeFileSync(mismatch, mismatchOriginal, "utf8");
    const runRollback = spawnSync(process.execPath, [script], {
      env: { ...process.env, AGY_DART_PROFILES_JS: mismatch },
      encoding: "utf8"
    });
    assert.equal(runRollback.status, 1);
    assert.match(runRollback.stderr, /rolled back/i);
    assert.equal(fs.readFileSync(mismatch, "utf8"), mismatchOriginal);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

function makeDashboardFixture(eol = "\n", trailingEol = true) {
  const html = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <link rel="stylesheet" href="/ui/styles.css" />',
    '  <script data-theme-init src="/ui/theme-init.js"></script>',
    "</head>",
    "<body>",
    '  <div class="shell">',
    '    <header class="topbar">',
    '      <div class="topbar-row">',
    '        <div class="brand-group"><span class="app-title">agy-dart</span></div>',
    '        <span class="section-jump-strip" data-section-jump-strip role="navigation"></span>',
    "      </div>",
    "    </header>",
    '    <details id="exempt-accordion" class="accordion-band" open><summary>Exemptions</summary></details>',
    '    <details id="gates-health-accordion" class="accordion-band" open><summary>Gates</summary></details>',
    "  </div>",
    "</body>",
    "</html>"
  ].join(eol) + (trailingEol ? eol : "");

  const css = [
    ":root { --bg-canvas: #ffffff; }",
    ".hidden { display: none !important; }"
  ].join(eol) + (trailingEol ? eol : "");

  return { html, css };
}

function countOccurrences(haystack, needle) {
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += needle.length;
  }
  return count;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let cur = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function writeDashboard(dir, html, css) {
  fs.mkdirSync(path.join(dir, "ui"), { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html, "utf8");
  fs.writeFileSync(path.join(dir, "ui", "styles.css"), css, "utf8");
}

test("patch-dashboard-ui.mjs applies idempotently, preserves Dynamic Island, reverts byte-for-byte, and fails closed", () => {
  const script = path.resolve("scripts/patch-dashboard-ui.mjs");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-saver-ui-test-"));
  const sentinelDir = path.join(tmp, "never-touch");
  const baseEnv = { ...process.env, AGY_DART_DASHBOARD_DIR: sentinelDir };

  try {
    // 1) Round-trip byte-exact apply, double-apply idempotency, and --revert across LF, CRLF, and no-trailing-EOF
    const cases = [
      { name: "lf", eol: "\n", trailingEol: true },
      { name: "crlf", eol: "\r\n", trailingEol: true },
      { name: "lf-no-eof", eol: "\n", trailingEol: false },
      { name: "crlf-no-eof", eol: "\r\n", trailingEol: false }
    ];
    for (const tc of cases) {
      const dir = path.join(tmp, tc.name);
      const { html, css } = makeDashboardFixture(tc.eol, tc.trailingEol);
      writeDashboard(dir, html, css);

      const apply1 = spawnSync(process.execPath, [script, "--dir", dir], { env: baseEnv, encoding: "utf8" });
      assert.equal(apply1.status, 0, `${tc.name} apply1 stderr: ${apply1.stderr}`);
      assert.match(apply1.stdout, /patched: index\.html \(updated\), ui\/styles\.css \(updated\)/);

      const patchedHtml = fs.readFileSync(path.join(dir, "index.html"), "utf8");
      const patchedCss = fs.readFileSync(path.join(dir, "ui", "styles.css"), "utf8");

      const apply2 = spawnSync(process.execPath, [script, "--dir", dir], { env: baseEnv, encoding: "utf8" });
      assert.equal(apply2.status, 0, `${tc.name} apply2 stderr: ${apply2.stderr}`);
      assert.match(apply2.stdout, /patched: index\.html \(unchanged\), ui\/styles\.css \(unchanged\)/);
      assert.equal(fs.readFileSync(path.join(dir, "index.html"), "utf8"), patchedHtml);
      assert.equal(fs.readFileSync(path.join(dir, "ui", "styles.css"), "utf8"), patchedCss);

      if (tc.name === "lf") {
        // Marker & collapsed accordion counts
        for (const m of [
          "calm-init:start",
          "calm-init:end",
          "calm-btn:start",
          "calm-btn:end",
          "calm-script:start",
          "calm-script:end"
        ]) {
          assert.equal(countOccurrences(patchedHtml, m), 1, `expected ${m} once`);
        }
        assert.equal(countOccurrences(patchedHtml, 'data-agy-saver-collapsed="1"'), 2);
        assert.match(
          patchedHtml,
          /aria-controls="savings-breakdown-card search-inspector-card exempt-accordion gates-health-accordion"/
        );
        assert.match(patchedHtml, /wmTxt==='--'\|\|wmTxt===''/);
        assert.match(patchedHtml, /tkTxt==='--'\|\|tkTxt===''/);

        const cssStart = "/* === agy-saver:calm-ui:start === */";
        const cssEnd = "/* === agy-saver:calm-ui:end === */";
        assert.equal(countOccurrences(patchedCss, cssStart), 1);
        assert.equal(countOccurrences(patchedCss, cssEnd), 1);

        const sIdx = patchedCss.indexOf(cssStart);
        const eIdx = patchedCss.indexOf(cssEnd, sIdx);
        const overlayCss = patchedCss.slice(sIdx + cssStart.length, eIdx);

        // Hazard-hide selectors
        for (const sel of [
          "#version-check-btn",
          "#auto-update-install-btn",
          "#update-source-fold",
          "#kv-global-keepalive-group",
          "#purge-btn",
          "#vacuum-btn",
          "#toggle-cli-filter-btn",
          "#remote-notify-details",
          'button[onclick="resetExemptions()"]',
          '#category-toggles button[data-cat="code"]'
        ]) {
          assert.ok(overlayCss.includes(sel), `missing hazard-hide selector: ${sel}`);
        }

        // Dead CSS pruned + single .hidden rule + accurate 5-row comments
        for (const dead of [
          ".update-source-menu",
          ".rn-details",
          ".rn-body",
          ".rn-field-label",
          ".rn-title",
          '[data-calm="advanced"] #version-check-btn',
          '[data-calm="advanced"] #update-source-fold summary'
        ]) {
          assert.ok(!overlayCss.includes(dead), `dead CSS should be pruned: ${dead}`);
        }
        assert.ok(overlayCss.includes(".appearance-menu-popover"));
        assert.equal(countOccurrences(overlayCss, ".hidden {\n  display: none !important;\n}"), 1);
        assert.match(overlayCss, /Hides 5 dense live telemetry rows/);
        assert.match(overlayCss, /\+ 5 de-slopped rows/);

        // Dynamic Island scoping check across every rule in overlayCss
        const noComments = overlayCss.replace(/\/\*[\s\S]*?\*\//g, "");
        let buf = "";
        for (let i = 0; i < noComments.length; i++) {
          const ch = noComments[i];
          if (ch === "{") {
            const hdr = buf.trim().replace(/\s+/g, " ");
            buf = "";
            if (hdr && !hdr.startsWith("@media")) {
              for (const sel of splitTopLevelCommas(hdr)) {
                const scoped =
                  sel.includes('html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])') ||
                  sel === 'html[data-frameless="1"] #agy-saver-tools-toggle' ||
                  sel === 'html[data-popout="1"] #agy-saver-tools-toggle' ||
                  sel === 'html:not([data-calm]) #agy-saver-tools-toggle';
                assert.ok(scoped, `unscoped selector leaked into Dynamic Island: ${sel}`);
              }
            }
          } else if (ch === "}") {
            buf = "";
          } else {
            buf += ch;
          }
        }
      }

      const revert1 = spawnSync(process.execPath, [script, "--revert", "--dir", dir], { env: baseEnv, encoding: "utf8" });
      assert.equal(revert1.status, 0, `${tc.name} revert1 stderr: ${revert1.stderr}`);
      assert.equal(fs.readFileSync(path.join(dir, "index.html"), "utf8"), html, `${tc.name} HTML revert mismatch`);
      assert.equal(fs.readFileSync(path.join(dir, "ui", "styles.css"), "utf8"), css, `${tc.name} CSS revert mismatch`);
    }

    // 2) Missing anchor fails closed (leaves files unchanged)
    const missingAnchorDir = path.join(tmp, "missing-anchor");
    const brokenHtml = "<!doctype html><html><head></head><body><p>no nav</p></body></html>\n";
    const stockCss = ":root { color: black; }\n";
    writeDashboard(missingAnchorDir, brokenHtml, stockCss);
    const badAnchor = spawnSync(process.execPath, [script, "--dir", missingAnchorDir], { env: baseEnv, encoding: "utf8" });
    assert.equal(badAnchor.status, 1);
    assert.match(badAnchor.stderr, /section-jump-strip/);
    assert.equal(fs.readFileSync(path.join(missingAnchorDir, "index.html"), "utf8"), brokenHtml);
    assert.equal(fs.readFileSync(path.join(missingAnchorDir, "ui", "styles.css"), "utf8"), stockCss);

    // 3) Unknown flag and missing/invalid --dir value fail closed
    const badFlag = spawnSync(process.execPath, [script, "--revertt"], { env: baseEnv, encoding: "utf8" });
    assert.equal(badFlag.status, 1);
    assert.match(badFlag.stderr, /Unknown flag/);

    const missingDir = spawnSync(process.execPath, [script, "--dir"], { env: baseEnv, encoding: "utf8" });
    assert.equal(missingDir.status, 1);
    assert.match(missingDir.stderr, /Missing or invalid value for --dir/);

    const flagAsDir = spawnSync(process.execPath, [script, "--dir", "--revert"], { env: baseEnv, encoding: "utf8" });
    assert.equal(flagAsDir.status, 1);
    assert.match(flagAsDir.stderr, /Missing or invalid value for --dir/);

    // 4) Non-regular file / symlink guard fails closed
    const nonRegDir = path.join(tmp, "non-regular");
    fs.mkdirSync(path.join(nonRegDir, "ui"), { recursive: true });
    fs.writeFileSync(path.join(nonRegDir, "ui", "styles.css"), stockCss, "utf8");
    const realHtml = path.join(tmp, "real-index.html");
    fs.writeFileSync(realHtml, makeDashboardFixture().html, "utf8");
    const htmlSlot = path.join(nonRegDir, "index.html");
    let usedSymlink = false;
    try {
      fs.symlinkSync(realHtml, htmlSlot, "file");
      usedSymlink = true;
    } catch {
      // Unprivileged Windows may disallow file symlinks; fall back to a directory entry
      fs.mkdirSync(htmlSlot);
    }
    const nonRegRun = spawnSync(process.execPath, [script, "--dir", nonRegDir], { env: baseEnv, encoding: "utf8" });
    assert.equal(nonRegRun.status, 1, `expected refusal (symlink=${usedSymlink})`);
    assert.match(nonRegRun.stderr, /Refusing to modify non-regular or symlinked file/);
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
