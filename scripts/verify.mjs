#!/usr/bin/env node
/**
 * Cold verification for an agy-saver installation.
 * Checks: Node/SQLite FTS5, tuned agy-dart hooks/config, Gemini Helium rates,
 * zero duplicate agy-fast plugin, ripgrep, and standalone agy-fast-mcp CLI shims.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const wantJson = process.argv.includes("--json");
const skipCli = process.argv.includes("--skip-cli");
const home = os.homedir();
const isWin = process.platform === "win32";

const dartDir = path.join(home, ".gemini", "config", "plugins", "agy-dart");
const fastPluginDir = path.join(home, ".gemini", "config", "plugins", "agy-fast");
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
  const ok = cfg.cliFilter === false && cfg.cacheWatchInlineAlerts === false;
  record(
    "agy-dart-config",
    ok,
    `cliFilter=${cfg.cliFilter}, ttlKeepalive=${cfg.ttlKeepalive}, cacheWatchInlineAlerts=${cfg.cacheWatchInlineAlerts}`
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
