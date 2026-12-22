#!/usr/bin/env node
/**
 * Cold verification for an agy-saver installation.
 * Checks: Node/SQLite FTS5, tuned agy-dart hooks/config, Gemini Helium rates,
 * Calm UI dashboard overlay, ~/.agy-saver scripts, zero duplicate agy-fast plugin,
 * ripgrep, and standalone agy-fast-mcp CLI shims.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const wantJson = process.argv.includes("--json");
const skipCli = process.argv.includes("--skip-cli");
const skipCalmUi = process.argv.includes("--skip-calm-ui");
const skipDiagnostics = process.argv.includes("--skip-diagnostics");
const home = os.homedir();
const isWin = process.platform === "win32";

const dartDir = path.join(home, ".gemini", "config", "plugins", "agy-dart");
const dashboardDir = path.join(dartDir, "sidecars", "dashboard");
const fastPluginDir = path.join(home, ".gemini", "config", "plugins", "agy-fast");
const saverDir = path.join(home, ".agy-saver");
const dartConfigPath = path.join(home, ".agy-dart", "config.json");
const profilesPath = path.join(dartDir, "context", "lib", "cache", "profiles.js");
const cliScriptPath = path.join(home, ".agy-fast-cli", "mcp-server.mjs");
const localBinDir = path.join(home, ".local", "bin");
const ps1Shim = path.join(localBinDir, "agy-fast-mcp.ps1");
const cmdShim = path.join(localBinDir, "agy-fast-mcp.cmd");
const posixShim = path.join(localBinDir, "agy-fast-mcp");

const checks = [];
function record(name, ok, detail, severity = "required") {
  checks.push({ name, ok: Boolean(ok), severity, detail });
}

function parseNodeMajorMinor(v) {
  const m = /^v?(\d+)\.(\d+)/.exec(v || "");
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
}

async function checkNodeAndSqlite() {
  const [maj, min] = parseNodeMajorMinor(process.version);
  const versionOk = (maj === 22 && min >= 16) || maj >= 24;
  let fts5Ok = false;
  let errMsg = "";
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE VIRTUAL TABLE t USING fts5(body, tokenize='trigram')");
    db.close();
    fts5Ok = true;
  } catch (err) {
    errMsg = err?.message || String(err);
  }
  record(
    "node-sqlite-fts5",
    versionOk && fts5Ok,
    versionOk && fts5Ok
      ? `Node ${process.version} with node:sqlite FTS5 trigram`
      : `Node ${process.version}, fts5=${fts5Ok}${errMsg ? ` (${errMsg})` : ""}`
  );
}

function checkAgyDartInstall() {
  const pluginJsonPath = path.join(dartDir, "plugin.json");
  const hooksPath = path.join(dartDir, "hooks.json");
  const mcpPath = path.join(dartDir, "mcp_config.json");
  if (!fs.existsSync(pluginJsonPath)) {
    record("agy-dart-installed", false, `Missing ${pluginJsonPath}`);
    return;
  }
  const pkg = JSON.parse(fs.readFileSync(pluginJsonPath, "utf8"));
  record("agy-dart-installed", true, `v${pkg.version || "unknown"} at ${dartDir}`);

  const hooksRaw = fs.existsSync(hooksPath) ? fs.readFileSync(hooksPath, "utf8") : "";
  const readFileHits = (hooksRaw.match(/read_file/g) || []).length;
  record(
    "agy-dart-no-read-hook",
    readFileHits === 0,
    readFileHits === 0 ? "0 read_file hook matchers (0 ms read_file overhead)" : `${readFileHits} read_file matcher(s) found`
  );

  const mcp = fs.existsSync(mcpPath) ? JSON.parse(fs.readFileSync(mcpPath, "utf8")) : {};
  const eagerTools = Object.entries(mcp?.mcpServers?.fast?.tools || {})
    .filter(([, v]) => v && v.eager === true)
    .map(([k]) => k);
  record(
    "agy-dart-fast-eager",
    eagerTools.length >= 4,
    `eager fast tools (${eagerTools.length}): ${eagerTools.join(", ") || "none"}`
  );
}

function checkDartConfig() {
  if (!fs.existsSync(dartConfigPath)) {
    record("agy-dart-config", false, `Missing ${dartConfigPath}`);
    return;
  }
  const cfg = JSON.parse(fs.readFileSync(dartConfigPath, "utf8"));
  const ok = cfg.toolLoading === "fast-eager" && cfg.cliFilter === false && cfg.cacheWatchInlineAlerts === false;
  record(
    "agy-dart-config",
    ok,
    `toolLoading=${cfg.toolLoading}, cliFilter=${cfg.cliFilter}, ttlKeepalive=${cfg.ttlKeepalive}, cacheWatchInlineAlerts=${cfg.cacheWatchInlineAlerts}`
  );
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

function checkDynamicIslandScoping(cssBlock) {
  const noComments = cssBlock.replace(/\/\*[\s\S]*?\*\//g, "");
  const headers = [];
  let buf = "";
  for (let i = 0; i < noComments.length; i++) {
    const ch = noComments[i];
    if (ch === "{") {
      const header = buf.trim().replace(/\s+/g, " ");
      buf = "";
      if (header && !header.startsWith("@media")) {
        headers.push(header);
      }
    } else if (ch === "}") {
      buf = "";
    } else {
      buf += ch;
    }
  }
  const unscoped = [];
  for (const selectorList of headers) {
    const parts = splitTopLevelCommas(selectorList);
    for (const sel of parts) {
      const isIslandScoped = sel.includes('html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])');
      const isIslandToggleHide =
        sel === 'html[data-frameless="1"] #agy-saver-tools-toggle' ||
        sel === 'html[data-popout="1"] #agy-saver-tools-toggle' ||
        sel === 'html:not([data-calm]) #agy-saver-tools-toggle';
      if (!isIslandScoped && !isIslandToggleHide) {
        unscoped.push(sel);
      }
    }
  }
  return unscoped;
}

function checkCalmUiOverlay() {
  if (skipCalmUi) {
    record("calm-ui-overlay", true, "skipped via --skip-calm-ui", "optional");
    return;
  }
  const htmlPath = path.join(dashboardDir, "index.html");
  const cssPath = path.join(dashboardDir, "ui", "styles.css");
  if (!fs.existsSync(htmlPath) || !fs.existsSync(cssPath)) {
    record("calm-ui-overlay", false, `Missing dashboard file(s) at ${dashboardDir}`);
    return;
  }
  const html = fs.readFileSync(htmlPath, "utf8");
  const css = fs.readFileSync(cssPath, "utf8");
  const issues = [];

  const htmlMarkers = [
    ["calm-init:start", 1],
    ["calm-init:end", 1],
    ["calm-btn:start", 1],
    ["calm-btn:end", 1],
    ["calm-script:start", 1],
    ["calm-script:end", 1],
    ['data-agy-saver-collapsed="1"', 2]
  ];
  for (const [marker, expected] of htmlMarkers) {
    const got = countOccurrences(html, marker);
    if (got !== expected) issues.push(`index.html ${marker}=${got} (expected ${expected})`);
  }
  if (!html.includes('id="agy-saver-tools-toggle"')) {
    issues.push("missing #agy-saver-tools-toggle");
  }

  const cssStartMarker = "/* === agy-saver:calm-ui:start === */";
  const cssEndMarker = "/* === agy-saver:calm-ui:end === */";
  const cssStartCount = countOccurrences(css, cssStartMarker);
  const cssEndCount = countOccurrences(css, cssEndMarker);
  if (cssStartCount !== 1 || cssEndCount !== 1) {
    issues.push(`styles.css calm-ui markers=${cssStartCount}/${cssEndCount} (expected 1/1)`);
  } else {
    const sIdx = css.indexOf(cssStartMarker);
    const eIdx = css.indexOf(cssEndMarker, sIdx);
    const cssBlock = eIdx > sIdx ? css.slice(sIdx + cssStartMarker.length, eIdx) : "";
    const requiredSelectors = [
      "#kv-global-keepalive-group",
      "#purge-btn",
      "#vacuum-btn",
      "#auto-update-install-btn",
      "#toggle-cli-filter-btn"
    ];
    for (const sel of requiredSelectors) {
      if (!cssBlock.includes(sel)) issues.push(`missing hazard-hide selector ${sel}`);
    }
    const unscoped = checkDynamicIslandScoping(cssBlock);
    if (unscoped.length > 0) {
      issues.push(`unscoped CSS selector(s): ${unscoped.slice(0, 3).join("; ")}`);
    }
  }

  const untouched = [
    path.join(dashboardDir, "ui", "app.js"),
    path.join(dashboardDir, "ui", "i18n.js"),
    path.join(dashboardDir, "server.mjs"),
    path.join(dartDir, ".agy-dart-runtime.json")
  ];
  for (const filePath of untouched) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    if (raw.includes("agy-saver")) {
      issues.push(`unexpected agy-saver mutation in ${path.basename(filePath)}`);
    }
  }

  record(
    "calm-ui-overlay",
    issues.length === 0,
    issues.length === 0
      ? "markers 1/1, collapsed=2, hazard-hide & Dynamic Island scoping OK, app.js/i18n.js/server.mjs/runtime clean"
      : issues.join("; ")
  );
}

function checkSaverScripts() {
  const required = [
    "patch-helium.mjs",
    "patch-diagnostics.mjs",
    "patch-dashboard-ui.mjs",
    "verify.mjs",
    "savings-report.mjs"
  ];
  const missing = required.filter((name) => !fs.existsSync(path.join(saverDir, name)));
  record(
    "agy-saver-scripts",
    missing.length === 0,
    missing.length === 0
      ? `${required.length}/${required.length} scripts present in ${saverDir}`
      : `Missing in ${saverDir}: ${missing.join(", ")}`
  );
}

async function checkDiagnosticsOverlay() {
  if (skipDiagnostics) {
    record("diagnostics-overlay", true, "skipped via --skip-diagnostics", "optional");
    return;
  }
  const issues = [];
  const filterPath = path.join(dartDir, "hooks", "filter-rules.mjs");
  const analyzerPath = path.join(dartDir, "context", "lib", "cache-analyzer.js");
  const symbolChecks = [
    [path.join(dartDir, "fast", "mcp-server.mjs"), "checkFailureBody"],
    [path.join(dartDir, "hooks", "post-tool-use.mjs"), "extractDiagnosticFailureText"],
    [path.join(dartDir, "hooks", "pre-invocation.mjs"), 'resetReason === "ttl_expired"'],
    [path.join(dashboardDir, "server.mjs"), "createResetLoopWatch"],
    [path.join(dashboardDir, "ui", "app.js"), "checkMatchesFileClient"]
  ];

  for (const [filePath, marker] of symbolChecks) {
    if (!fs.existsSync(filePath)) {
      issues.push(`missing ${path.basename(filePath)}`);
      continue;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.includes(marker)) {
      issues.push(`${path.basename(filePath)} missing ${marker}`);
    }
  }

  try {
    const filterMod = await import(`${pathToFileURL(filterPath).href}?v=${Date.now()}_vf`);
    if (typeof filterMod.extractDiagnosticFailureText !== "function") {
      issues.push("filter-rules.mjs missing extractDiagnosticFailureText");
    } else {
      const dirRes = filterMod.extractDiagnosticFailureText("", "lib\nnode_modules\nSKILL.md\nrun.js\n");
      const errRes = filterMod.extractDiagnosticFailureText("AssertionError: expected 200", "lib\nnode_modules\nSKILL.md\n");
      if (dirRes !== "" || !errRes.includes("AssertionError")) {
        issues.push("extractDiagnosticFailureText behavioral check failed");
      }
    }
  } catch (err) {
    issues.push(`filter-rules.mjs import error: ${err?.message || err}`);
  }

  try {
    const analyzerMod = await import(`${pathToFileURL(analyzerPath).href}?v=${Date.now()}_va`);
    if (
      typeof analyzerMod.checkMatchesTargetFile !== "function" ||
      typeof analyzerMod.createResetLoopWatch !== "function"
    ) {
      issues.push("cache-analyzer.js missing oscillation/reset exports");
    } else {
      const matchOk =
        analyzerMod.checkMatchesTargetFile({ files: ["tests/test_implementation_app.py"] }, "tests/test_implementation_app.py") &&
        !analyzerMod.checkMatchesTargetFile({ files: ["download-site/deployment.md"] }, "tests/test_implementation_app.py");
      const resetOk = analyzerMod.createResetLoopWatch("ttl_expired")?.editFailOscillations === 0;
      if (!matchOk || !resetOk) {
        issues.push("cache-analyzer.js oscillation/TTL behavioral check failed");
      }
    }
  } catch (err) {
    issues.push(`cache-analyzer.js import error: ${err?.message || err}`);
  }

  record(
    "diagnostics-overlay",
    issues.length === 0,
    issues.length === 0
      ? "oscillation file binding, exit-1 stderr capture (0 dir leaks), and TTL idle reset verified"
      : issues.join("; ")
  );
}

async function checkHeliumProfile() {
  if (!fs.existsSync(profilesPath)) {
    record("helium-profile", false, `Missing ${profilesPath}`);
    return;
  }
  try {
    const mod = await import(`${pathToFileURL(profilesPath).href}?v=${Date.now()}`);
    const p512 = mod.resolveModelProfile("gemini-helium-xhigh");
    const p1m = mod.resolveModelProfile("gemini-helium-1m");
    const rate = mod.resolveModelPricing("gemini-helium-high");
    const ok =
      p512?.windowTokens === 512000 &&
      p512?.cacheDiscountRate === 0.95 &&
      p512?.inputPer1M === 1.5 &&
      p512?.minTurnDeltaForFullCache === 2050 &&
      p1m?.windowTokens === 1000000 &&
      rate?.inputPer1M === 1.5 &&
      rate?.cacheReadPer1M === 0.075 &&
      rate?.outputPer1M === 7.5;
    record(
      "helium-profile",
      ok,
      `xhigh=${p512?.id}/${p512?.windowTokens}/${p512?.cacheDiscountRate}, rates=$${rate?.inputPer1M}/$${rate?.cacheReadPer1M}/$${rate?.outputPer1M}`
    );
  } catch (err) {
    record("helium-profile", false, err?.message || String(err));
  }
}

function checkNoDuplicatePlugin() {
  const dup = fs.existsSync(fastPluginDir);
  record(
    "no-duplicate-agy-fast-plugin",
    !dup,
    dup ? `Duplicate plugin exists at ${fastPluginDir} (uninstall to avoid double MCP/hooks)` : "Clean: no duplicate agy-fast plugin"
  );
}

function checkRipgrep() {
  const candidates = isWin
    ? [path.join(localBinDir, "rg.exe"), "rg"]
    : [path.join(localBinDir, "rg"), "rg"];
  for (const bin of candidates) {
    const res = spawnSync(bin, ["--version"], { encoding: "utf8", windowsHide: true });
    if (res.status === 0) {
      const first = (res.stdout || "").split(/\r?\n/)[0].trim();
      record("ripgrep", true, `${first} (${bin})`, "recommended");
      return;
    }
  }
  record("ripgrep", false, "rg not found (Node fallback active; reinstall without -SkipRg)", "recommended");
}

function checkCliShims() {
  if (skipCli) {
    record("agy-fast-cli", true, "skipped via --skip-cli", "optional");
    return;
  }
  if (!fs.existsSync(cliScriptPath)) {
    record("agy-fast-cli", false, `Missing ${cliScriptPath}`);
    return;
  }
  const targetDir = path.dirname(profilesPath);
  if (isWin) {
    if (!fs.existsSync(ps1Shim) || !fs.existsSync(cmdShim)) {
      record("agy-fast-cli", false, `Missing shim(s) in ${localBinDir}`);
      return;
    }
    const psCmd = `& "${ps1Shim}" --cli search --cwd "${targetDir}\\" --regex "gemini-4-512k|helium" --path "profiles.js"`;
    const res = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd],
      { encoding: "utf8", windowsHide: true }
    );
    const outBytes = Buffer.byteLength(res.stdout || "", "utf8");
    const ok = res.status === 0 && /helium/i.test(res.stdout || "") && outBytes <= 8800;
    record(
      "agy-fast-cli-ps1",
      ok,
      ok ? `PS1 search OK (${outBytes} B, | regex & trailing \\ intact)` : `exit=${res.status} stderr=${(res.stderr || "").slice(0, 160)}`
    );
  } else {
    if (!fs.existsSync(posixShim)) {
      record("agy-fast-cli", false, `Missing ${posixShim}`);
      return;
    }
    const res = spawnSync(
      posixShim,
      ["--cli", "search", "--cwd", targetDir, "--regex", "gemini-4-512k|helium", "--path", "profiles.js"],
      { encoding: "utf8" }
    );
    const outBytes = Buffer.byteLength(res.stdout || "", "utf8");
    const ok = res.status === 0 && /helium/i.test(res.stdout || "") && outBytes <= 8800;
    record(
      "agy-fast-cli-sh",
      ok,
      ok ? `CLI search OK (${outBytes} B)` : `exit=${res.status} stderr=${(res.stderr || "").slice(0, 160)}`
    );
  }
}

async function main() {
  await checkNodeAndSqlite();
  checkAgyDartInstall();
  checkDartConfig();
  await checkHeliumProfile();
  await checkDiagnosticsOverlay();
  checkCalmUiOverlay();
  checkSaverScripts();
  checkNoDuplicatePlugin();
  checkRipgrep();
  checkCliShims();

  const failedRequired = checks.filter((c) => c.severity === "required" && !c.ok);
  const ok = failedRequired.length === 0;

  if (wantJson) {
    console.log(JSON.stringify({ ok, checks }, null, 2));
  } else {
    console.log(`agy-saver verify: ${ok ? "PASS" : "FAIL"} (${checks.filter((c) => c.ok).length}/${checks.length} checks ok)`);
    for (const c of checks) {
      const tag = c.ok ? "[PASS]" : c.severity === "required" ? "[FAIL]" : "[WARN]";
      console.log(`  ${tag} ${c.name}: ${c.detail}`);
    }
  }
  process.exit(ok ? 0 : 1);
}

main();
