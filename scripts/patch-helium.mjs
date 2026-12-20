#!/usr/bin/env node
/**
 * Idempotent overlay adding `gemini-helium-*` support to agy-dart's cache profiles.
 * - Automatically detects if upstream agy-dart already supports Gemini Helium natively.
 * - Safe to re-run after 1-click agy-dart panel updates.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TARGET =
  process.env.AGY_DART_PROFILES_JS ||
  path.join(
    os.homedir(),
    ".gemini",
    "config",
    "plugins",
    "agy-dart",
    "context",
    "lib",
    "cache",
    "profiles.js"
  );

function isHeliumSupported(mod) {
  if (typeof mod?.resolveModelProfile !== "function" || typeof mod?.resolveModelPricing !== "function") {
    return false;
  }
  const xhigh = mod.resolveModelProfile("gemini-helium-xhigh");
  const oneM = mod.resolveModelProfile("gemini-helium-1m");
  const highRate = mod.resolveModelPricing("gemini-helium-high");
  return (
    xhigh?.windowTokens === 512000 &&
    xhigh?.cacheDiscountRate === 0.95 &&
    xhigh?.inputPer1M === 1.5 &&
    xhigh?.minTurnDeltaForFullCache === 2050 &&
    oneM?.windowTokens === 1000000 &&
    highRate?.inputPer1M === 1.5 &&
    highRate?.cacheReadPer1M === 0.075 &&
    highRate?.outputPer1M === 7.5
  );
}

async function importFresh(filePath) {
  const url = `${pathToFileURL(filePath).href}?v=${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return import(url);
}

function writeAtomic(filePath, content) {
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
    throw err;
  }
}

async function main() {
  if (!fs.existsSync(TARGET)) {
    console.error(`[patch-helium] Target not found: ${TARGET}`);
    process.exit(1);
  }
  const st = fs.lstatSync(TARGET);
  if (st.isSymbolicLink() || !st.isFile()) {
    console.error(`[patch-helium] Refusing to modify non-regular or symlinked file: ${TARGET}`);
    process.exit(1);
  }

  try {
    const beforeMod = await importFresh(TARGET);
    if (isHeliumSupported(beforeMod)) {
      console.log(`[patch-helium] already supported natively or patched: ${TARGET}`);
      process.exit(0);
    }
  } catch {
    // Fall through to anchor patch if direct pre-import fails on minimal test fixtures
  }

  const originalSrc = fs.readFileSync(TARGET, "utf8");
  let src = originalSrc;
  const eol = src.includes("\r\n") ? "\r\n" : "\n";

  const PATCH_CHECKS = [
    {
      name: "gemini-4-1m pattern",
      target:
        "/(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?=$|[-_/\\s.\\d])).*(?:[-_/\\s[(])(?:1m|1000k)\\b/i,",
      replacement:
        "/(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helium|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?=$|[-_/\\s.\\d])).*(?:[-_/\\s[(])(?:1m|1000k)\\b/i,"
    },
    {
      name: "gemini-4-512k pattern",
      target:
        "/(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?:$|[-_/\\s.\\d]))/i,",
      replacement:
        "/(?:gemini[-_/\\s]?4(?:\\.\\d+)?\\b|(?:^|[-_/\\s.])(?:neon|carbon|argon|hydrogen|helium|helix|gemini[-_/\\s]?pro[-_/\\s]?orchestrator|gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy)(?:$|[-_/\\s.\\d]))/i,"
    },
    {
      name: "resolveCanonicalModelRates helium branch",
      target: [
        "    } else if (",
        "      /(?:^|[-_/\\s.])hydrogen(?:$|[-_/\\s.\\d])/.test(lower) ||",
        "      /(?:^|[-_/\\s.])gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy(?:$|[-_/\\s.\\d])/.test(lower)",
        "    ) {",
        "      inputPer1M = 1.5;",
        "      cacheDiscountRate = 0.95;",
        "      cacheReadPer1M = 0.075;",
        "      outputPer1M = 7.5;",
        "      cacheWriteMultiplier = 1.0;",
        "      cacheWrite1hMultiplier = 1.0;"
      ].join(eol),
      replacement: [
        "    } else if (",
        "      /(?:^|[-_/\\s.])hydrogen(?:$|[-_/\\s.\\d])/.test(lower) ||",
        "      /(?:^|[-_/\\s.])gemini[-_/\\s]?flash[-_/\\s]?worker[-_/\\s]?agy(?:$|[-_/\\s.\\d])/.test(lower)",
        "    ) {",
        "      inputPer1M = 1.5;",
        "      cacheDiscountRate = 0.95;",
        "      cacheReadPer1M = 0.075;",
        "      outputPer1M = 7.5;",
        "      cacheWriteMultiplier = 1.0;",
        "      cacheWrite1hMultiplier = 1.0;",
        "    } else if (/(?:^|[-_/\\s.])helium(?:$|[-_/\\s.\\d])/.test(lower)) {",
        "      inputPer1M = 1.5;",
        "      cacheDiscountRate = 0.95;",
        "      cacheReadPer1M = 0.075;",
        "      outputPer1M = 7.5;",
        "      cacheWriteMultiplier = 1.0;",
        "      cacheWrite1hMultiplier = 1.0;"
      ].join(eol)
    }
  ];

  let changed = 0;
  let already = 0;

  for (const patch of PATCH_CHECKS) {
    if (src.includes(patch.replacement)) {
      already += 1;
      continue;
    }
    const idx = src.indexOf(patch.target);
    if (idx === -1) {
      console.error(`[patch-helium] Anchor not found for: ${patch.name}`);
      process.exit(1);
    }
    src = src.slice(0, idx) + patch.replacement + src.slice(idx + patch.target.length);
    changed += 1;
  }

  if (changed === 0) {
    console.log(`[patch-helium] already patched (${already}/${PATCH_CHECKS.length} checks verified): ${TARGET}`);
    process.exit(0);
  }

  writeAtomic(TARGET, src);

  try {
    const afterMod = await importFresh(TARGET);
    if (typeof afterMod?.resolveModelProfile === "function" && !isHeliumSupported(afterMod)) {
      writeAtomic(TARGET, originalSrc);
      console.error("[patch-helium] Post-patch verification failed for gemini-helium-*; rolled back original file");
      process.exit(1);
    }
  } catch (err) {
    try {
      writeAtomic(TARGET, originalSrc);
      console.error(`[patch-helium] Post-patch import failed: ${err?.message || err}; rolled back original file`);
    } catch (rollbackErr) {
      console.error(
        `[patch-helium] Post-patch import failed: ${err?.message || err}; rollback also failed: ${rollbackErr?.message || rollbackErr}`
      );
    }
    process.exit(1);
  }

  console.log(`[patch-helium] patched ${changed} block(s) (${already} already present): ${TARGET}`);
}

main();
