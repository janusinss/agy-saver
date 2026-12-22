#!/usr/bin/env node
/**
 * Idempotent, reversible overlay fixing 3 verified reliability bugs in agy-dart:
 *   1. Oscillation-to-error binding: binds OSCILLATION alerts strictly to the matching
 *      file/session error instead of substituting an unrelated check's error.
 *   2. Exit-1 stderr/diagnostic capture: records real exit codes and stderr/diagnostic
 *      lines for failed run_checks/fast_check events and strips raw stdout directory trees.
 *   3. Idle/TTL counter reset: clears stale oscillation and per-cycle subagent counters
 *      when cache TTL expires while preserving lifetime savings stats.
 *
 * Safe to re-run after agy-dart updates. Supports --dir <pluginRoot> and --revert.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

function parseArgs(argv) {
  let revert = false;
  let customDir = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--revert") {
      revert = true;
    } else if (arg === "--dir") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        console.error("[patch-diagnostics] Missing or invalid value for --dir");
        process.exit(1);
      }
      customDir = next;
      i += 1;
    } else {
      console.error(`[patch-diagnostics] Unknown flag: ${arg}`);
      process.exit(1);
    }
  }
  return { revert, customDir };
}

function toEol(lines, eol) {
  return lines.join(eol);
}

function writeAtomic(filePath, content) {
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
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

function assertRegularFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Target not found: ${filePath}`);
  }
  const st = fs.lstatSync(filePath);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Refusing to modify non-regular or symlinked file: ${filePath}`);
  }
}

function buildFileSpecs() {
  return [
    {
      rel: "hooks/filter-rules.mjs",
      hunks: [
        {
          name: "diagnostic failure & directory-listing helpers",
          target: (eol) =>
            toEol(
              [
                "  return result;",
                "}",
                "",
                "const projectRulesCache = new Map();"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  return result;",
                "}",
                "",
                "const DIR_LISTING_HEADER_RE =",
                "  /^(?:Directory:\\s+\\S|Volume in drive\\s|Volume Serial Number\\s|Directory of\\s+\\S|Mode\\s+LastWriteTime\\s+Length\\s+Name\\b|----\\s+-----\\s+------\\s+----$)/i;",
                "const DIR_LISTING_ROW_RE =",
                "  /^(?:[d-][rwxstST-]{9}\\s+\\d+\\s+|\\s*[d-][a-z-]{4,5}\\s+\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s+|\\s*\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s+\\d{1,2}:\\d{2}\\s*(?:AM|PM)?\\s+(?:<DIR>|\\d[\\d,]*)\\s+|[├└│─]{1,4}\\s+\\S)/i;",
                "const DIR_LISTING_TOKEN_RE =",
                "  /^(?:\\.{1,2}[\\\\/])?(?:[A-Za-z0-9_.@-]+[\\\\/])*[A-Za-z0-9_.@-]+$/;",
                "",
                "/**",
                " * Returns true if a single line looks like a raw filesystem directory listing entry",
                " * (`ls`, `dir`, `Get-ChildItem`, `find`, or tree output) rather than a diagnostic message.",
                " */",
                "export function isLikelyDirectoryListingLine(line) {",
                '  if (!line || typeof line !== "string") return false;',
                "  const trimmed = line.trim();",
                "  if (!trimmed) return false;",
                "  if (isFailureAnchorLine(trimmed, { includeTimeout: false })) return false;",
                "  if (/\\b(?:Traceback|AssertionError|TypeError|SyntaxError|ReferenceError|ModuleNotFoundError|ImportError|Exception|Error:|FAIL(?:ED)?|exit\\s+(?:code\\s+)?[1-9]\\d*|line\\s+\\d+)\\b/i.test(trimmed)) {",
                "    return false;",
                "  }",
                "  if (DIR_LISTING_HEADER_RE.test(trimmed) || DIR_LISTING_ROW_RE.test(trimmed)) return true;",
                "  if (trimmed.length <= 120 && !/\\s/.test(trimmed) && !/[:=(){}\\[\\]<>]/.test(trimmed) && DIR_LISTING_TOKEN_RE.test(trimmed)) {",
                "    return true;",
                "  }",
                "  return false;",
                "}",
                "",
                "/**",
                " * Returns true if a block of output is predominantly a raw directory listing with no real error anchors.",
                " */",
                "export function isDirectoryListingOutput(text) {",
                '  if (!text || typeof text !== "string") return false;',
                "  const lines = stripAnsiAndProgress(text)",
                "    .split(/\\r?\\n/)",
                "    .map((l) => l.trim())",
                "    .filter(Boolean);",
                "  if (lines.length < 3) return false;",
                "  let listingCount = 0;",
                "  for (const line of lines) {",
                "    if (isFailureAnchorLine(line, { includeTimeout: false })) return false;",
                "    if (isLikelyDirectoryListingLine(line)) listingCount += 1;",
                "  }",
                "  return listingCount >= 3 && listingCount / lines.length >= 0.6;",
                "}",
                "",
                "/**",
                " * Extract concise diagnostic lines for exit != 0 events, prioritizing stderr over stdout",
                " * and rejecting raw stdout directory listings.",
                " */",
                'export function extractDiagnosticFailureText(rawStderr = "", rawStdout = "", { maxLines = 12, maxBytes = 1000 } = {}) {',
                "  const cleanText = (v) =>",
                '    typeof v === "string" ? stripAnsiAndProgress(v).replace(/\\r\\n?/g, "\\n").trim() : "";',
                "  const stderr = cleanText(rawStderr);",
                "  const stdout = cleanText(rawStdout);",
                "",
                "  const clipToBudget = (lines) => {",
                "    const out = [];",
                "    let used = 0;",
                "    for (const rawLine of lines) {",
                "      if (out.length >= maxLines) break;",
                "      const line = rawLine.trimEnd();",
                "      if (!line.trim()) continue;",
                '      const nextBytes = Buffer.byteLength(line, "utf8") + (out.length > 0 ? 1 : 0);',
                "      if (used + nextBytes > maxBytes) {",
                "        if (out.length === 0) {",
                '          out.push(truncateUtf8Safe(line, Math.max(24, maxBytes - 3)) + (maxBytes >= 24 ? "..." : ""));',
                "        }",
                "        break;",
                "      }",
                "      out.push(line);",
                "      used += nextBytes;",
                "    }",
                '    return out.join("\\n").trim();',
                "  };",
                "",
                "  if (stderr) {",
                "    const errExcerpt = extractFailureExcerpt(stderr, { maxLines, maxBytes });",
                "    if (errExcerpt) return errExcerpt;",
                "    if (!isDirectoryListingOutput(stderr)) {",
                '      const errLines = stderr.split("\\n").filter((l) => l.trim() && !isLikelyDirectoryListingLine(l));',
                "      if (errLines.length > 0) return clipToBudget(errLines);",
                "    }",
                "  }",
                "",
                "  if (stdout && !isDirectoryListingOutput(stdout)) {",
                "    const outExcerpt = extractFailureExcerpt(stdout, { maxLines, maxBytes });",
                "    if (outExcerpt) return outExcerpt;",
                "    const diagLines = stdout",
                '      .split("\\n")',
                "      .filter((l) =>",
                "        l.trim() &&",
                "        !isLikelyDirectoryListingLine(l) &&",
                "        !isPassingNoiseLine(l.trim()) &&",
                "        /\\b(?:error|fail(?:ed|ure)?|exception|traceback|assert|panic|fatal|cannot|not found|denied|invalid|unexpected|missing|no such)\\b/i.test(l)",
                "      );",
                "    if (diagLines.length > 0) return clipToBudget(diagLines);",
                "  }",
                "",
                '  return "";',
                "}",
                "",
                "const projectRulesCache = new Map();"
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "fast/mcp-server.mjs",
      hunks: [
        {
          name: "recordFastSavingsEvent host-session exitCode and body",
          target: (eol) =>
            toEol(
              [
                "      ok: telemetry.ok ?? 1,",
                "      bytes: telemetry.rawBytes,",
                '      body: "",',
                "      sandboxBytes: telemetry.rawBytes,",
                "      returnedBytes,",
                "      claimFingerprint,",
                "      claimedConv: directConvId || rootSid"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      ok: telemetry.ok ?? 1,",
                "      exitCode: telemetry.exitCode ?? (telemetry.ok === 0 ? 1 : 0),",
                "      bytes: telemetry.rawBytes,",
                '      body: typeof telemetry.body === "string" ? telemetry.body : "",',
                "      sandboxBytes: telemetry.rawBytes,",
                "      returnedBytes,",
                "      claimFingerprint,",
                "      claimedConv: directConvId || rootSid"
              ],
              eol
            )
        },
        {
          name: "recordFastSavingsEvent workspace-session exitCode and body",
          target: (eol) =>
            toEol(
              [
                "    ok: telemetry.ok ?? 1,",
                "    bytes: telemetry.rawBytes,",
                '    body: "",',
                "    sandboxBytes: telemetry.rawBytes,",
                "    returnedBytes,",
                "    claimFingerprint",
                "  });"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "    ok: telemetry.ok ?? 1,",
                "    exitCode: telemetry.exitCode ?? (telemetry.ok === 0 ? 1 : 0),",
                "    bytes: telemetry.rawBytes,",
                '    body: typeof telemetry.body === "string" ? telemetry.body : "",',
                "    sandboxBytes: telemetry.rawBytes,",
                "    returnedBytes,",
                "    claimFingerprint",
                "  });"
              ],
              eol
            )
        },
        {
          name: "runChecks failed diagnostic capture",
          target: (eol) =>
            toEol(
              [
                "  let totalCheckRawBytes = 0;",
                "  for (const { skippedForBudget, result } of outcomes) {",
                "    if (skippedForBudget || result.error) continue;",
                '    const rawOut = (result.stdout || "").replace(/\\r\\n/g, "\\n");',
                '    const rawErr = (result.stderr || "").replace(/\\r\\n/g, "\\n");',
                '    const combinedRaw = rawOut + (rawErr ? (rawOut && !rawOut.endsWith("\\n") ? "\\n" : "") + rawErr : "");',
                '    totalCheckRawBytes += Buffer.byteLength(combinedRaw, "utf8");',
                "  }",
                "  const checkPathSummary = redactSecrets("
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  let totalCheckRawBytes = 0;",
                "  let firstFailedExitCode = null;",
                "  const diagFilterMod = lazyFilterMod || (failedCount > 0 ? await loadFastFilterRulesMod() : null);",
                "  const failedDiagParts = [];",
                "  for (const { spec, skippedForBudget, passed, result } of outcomes) {",
                "    if (skippedForBudget || result.error) continue;",
                '    const rawOut = (result.stdout || "").replace(/\\r\\n/g, "\\n");',
                '    const rawErr = (result.stderr || "").replace(/\\r\\n/g, "\\n");',
                '    const combinedRaw = rawOut + (rawErr ? (rawOut && !rawOut.endsWith("\\n") ? "\\n" : "") + rawErr : "");',
                '    totalCheckRawBytes += Buffer.byteLength(combinedRaw, "utf8");',
                "    if (!passed) {",
                '      const code = typeof result.exitCode === "number" && Number.isFinite(result.exitCode) ? result.exitCode : 1;',
                "      if (firstFailedExitCode === null) firstFailedExitCode = code;",
                "      const diagText =",
                '        typeof diagFilterMod?.extractDiagnosticFailureText === "function"',
                "          ? diagFilterMod.extractDiagnosticFailureText(rawErr, rawOut, { maxLines: 10, maxBytes: 800 })",
                "          : (rawErr && !/^(?:\\.{1,2}[\\\\/])?(?:[A-Za-z0-9_.@-]+[\\\\/])*[A-Za-z0-9_.@-]+$/.test(rawErr.trim())",
                "              ? rawErr.trim().slice(0, 800)",
                '              : "");',
                "      const label = redactSecrets(spec.name || spec.command).text.slice(0, 80);",
                "      if (diagText) {",
                "        failedDiagParts.push(`[FAIL exit ${code}] ${label}\\n${redactSecrets(diagText).text}`);",
                "      } else if (failedDiagParts.length < 3) {",
                "        failedDiagParts.push(`[FAIL exit ${code}] ${label}`);",
                "      }",
                "    }",
                "  }",
                "  const checkFailureBody =",
                '    failedCount > 0 ? failedDiagParts.slice(0, 3).join("\\n---\\n").slice(0, 1000) : "";',
                "  const checkPathSummary = redactSecrets("
              ],
              eol
            )
        },
        {
          name: "runChecks telemetry exitCode and body",
          target: (eol) =>
            toEol(
              [
                "      rawBytes: totalCheckRawBytes,",
                "      ok: failedCount === 0 ? 1 : 0",
                "    }",
                "  };",
                "}"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      rawBytes: totalCheckRawBytes,",
                "      ok: failedCount === 0 ? 1 : 0,",
                "      exitCode: failedCount === 0 ? 0 : (firstFailedExitCode ?? 1),",
                "      body: checkFailureBody",
                "    }",
                "  };",
                "}"
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "hooks/post-tool-use.mjs",
      hunks: [
        {
          name: "verificationCheckpoint diagnostic failure fallback",
          target: (eol) =>
            toEol(
              [
                '  const excerpt = body => body && typeof filterRules?.extractFailureExcerpt === "function"',
                '    ? filterRules.extractFailureExcerpt(redact(body)) : "";'
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  const excerpt = body => {",
                '    if (!body) return "";',
                "    const redacted = redact(body);",
                '    if (typeof filterRules?.extractFailureExcerpt === "function") {',
                "      const hit = filterRules.extractFailureExcerpt(redacted);",
                "      if (hit) return hit;",
                "    }",
                '    if (typeof filterRules?.extractDiagnosticFailureText === "function") {',
                '      return filterRules.extractDiagnosticFailureText(redacted, "", { maxLines: 5, maxBytes: 500 });',
                "    }",
                '    return "";',
                "  };"
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "hooks/pre-invocation.mjs",
      hunks: [
        {
          name: "clear loopKey on TTL expiry",
          target: (eol) =>
            toEol(
              [
                "  // 5. Doom-loop / edit<->fail oscillation convergence alert (fires once per escalation level, resets on convergence)",
                "  const lw = diag.loopWatch;",
                '  if (lw && (lw.status === "warn" || lw.status === "critical")) {'
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  // 5. Doom-loop / edit<->fail oscillation convergence alert (fires once per escalation level, resets on convergence or TTL expiry)",
                "  const lw = diag.loopWatch;",
                '  if (diag.ttlStatus === "expired" || lw?.resetReason === "ttl_expired") {',
                '    if (getAlertMeta(loopKey, "")) {',
                "      store.deleteMeta(loopKey);",
                "    }",
                '  } else if (lw && (lw.status === "warn" || lw.status === "critical")) {'
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "context/lib/cache-analyzer.js",
      hunks: [
        {
          name: "directory listing, path match, and loopWatch reset helpers",
          target: (eol) =>
            toEol(
              [
                "  return hasRealCodeErrorInCleanedText(cleaned);",
                "}",
                "",
                "function extractCheckErrorDetails(rawBody) {"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  return hasRealCodeErrorInCleanedText(cleaned);",
                "}",
                "",
                "const DIR_TREE_HEADER_RE =",
                "  /^(?:Directory:\\s+\\S|Volume in drive\\s|Volume Serial Number\\s|Directory of\\s+\\S|Mode\\s+LastWriteTime\\s+Length\\s+Name\\b|----\\s+-----\\s+------\\s+----$)/i;",
                "const DIR_TREE_ROW_RE =",
                "  /^(?:[d-][rwxstST-]{9}\\s+\\d+\\s+|\\s*[d-][a-z-]{4,5}\\s+\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s+|\\s*\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s+\\d{1,2}:\\d{2}\\s*(?:AM|PM)?\\s+(?:<DIR>|\\d[\\d,]*)\\s+|[├└│─]{1,4}\\s+\\S)/i;",
                "const DIR_TREE_TOKEN_RE =",
                "  /^(?:\\.{1,2}[\\\\/])?(?:[A-Za-z0-9_.@-]+[\\\\/])*[A-Za-z0-9_.@-]+$/;",
                "",
                "function isLikelyDirListingLine(line) {",
                '  if (!line || typeof line !== "string") return false;',
                "  const trimmed = line.trim();",
                "  if (!trimmed) return false;",
                "  if (REAL_CODE_ERROR_TEXT_RE.test(trimmed)) return false;",
                "  if (/\\b(?:Traceback|AssertionError|TypeError|SyntaxError|ReferenceError|ModuleNotFoundError|ImportError|Exception|Error:|FAIL(?:ED)?|exit\\s+(?:code\\s+)?[1-9]\\d*|line\\s+\\d+)\\b/i.test(trimmed)) {",
                "    return false;",
                "  }",
                "  if (DIR_TREE_HEADER_RE.test(trimmed) || DIR_TREE_ROW_RE.test(trimmed)) return true;",
                "  if (trimmed.length <= 120 && !/\\s/.test(trimmed) && !/[:=(){}\\[\\]<>]/.test(trimmed) && DIR_TREE_TOKEN_RE.test(trimmed)) {",
                "    return true;",
                "  }",
                "  return false;",
                "}",
                "",
                "export function isDirectoryListingOutput(rawText) {",
                '  if (!rawText || typeof rawText !== "string") return false;',
                "  const lines = rawText",
                '    .replace(/\\x1b\\[[0-9;]*m/g, "")',
                "    .split(/\\r?\\n/)",
                "    .map((l) => l.trim())",
                "    .filter(Boolean);",
                "  if (lines.length < 3) return false;",
                "  let listingCount = 0;",
                "  for (const line of lines) {",
                "    if (REAL_CODE_ERROR_TEXT_RE.test(line)) return false;",
                "    if (isLikelyDirListingLine(line)) listingCount += 1;",
                "  }",
                "  return listingCount >= 3 && listingCount / lines.length >= 0.6;",
                "}",
                "",
                "export function normalizeErrorMatchPath(rawPath) {",
                '  if (!rawPath || typeof rawPath !== "string") return "";',
                '  let p = rawPath.trim().replace(/^["\'`]|["\'`]$/g, "").replace(/\\\\/g, "/");',
                '  p = p.replace(/^\\.\\.\\./, "").replace(/^\\.\\//, "").replace(/\\/+/g, "/").replace(/\\/$/, "");',
                "  return p.toLowerCase();",
                "}",
                "",
                "export function checkMatchesTargetFile(checkRec, targetFile) {",
                '  if (!checkRec || typeof checkRec !== "object" || !targetFile) return false;',
                "  const targetNorm = normalizeErrorMatchPath(targetFile);",
                "  if (!targetNorm) return false;",
                '  const targetBase = targetNorm.split("/").filter(Boolean).pop() || targetNorm;',
                "  const files = Array.isArray(checkRec.files) ? checkRec.files.filter(Boolean) : [];",
                "  if (files.length === 0) return false;",
                "  for (const f of files) {",
                "    const fNorm = normalizeErrorMatchPath(f);",
                "    if (!fNorm) continue;",
                "    if (fNorm === targetNorm) return true;",
                "    if (fNorm.endsWith(`/${targetNorm}`) || targetNorm.endsWith(`/${fNorm}`)) return true;",
                '    const fBase = fNorm.split("/").filter(Boolean).pop() || fNorm;',
                '    if (targetBase && fBase === targetBase && (!targetNorm.includes("/") || !fNorm.includes("/"))) {',
                "      return true;",
                "    }",
                "  }",
                "  return false;",
                "}",
                "",
                'export function createResetLoopWatch(resetReason = "ttl_expired") {',
                "  return {",
                '    status: "ok",',
                "    windowSize: 0,",
                "    repeatRate: 0,",
                "    maxRepeatCount: 0,",
                "    topRepeatedCall: null,",
                "    editFailOscillations: 0,",
                "    oscillatingFiles: [],",
                "    oscillatingFileKeys: [],",
                "    oscillatingDetails: [],",
                "    reason: null,",
                "    resetReason",
                "  };",
                "}",
                "",
                "export function extractCheckErrorDetails(rawBody) {"
              ],
              eol
            )
        },
        {
          name: "extractCheckErrorDetails suppress directory listings",
          target: (eol) =>
            toEol(
              [
                "  const firstIdx = anchorIdx >= 0 ? anchorIdx : 0;",
                "  const firstErrorLine = lines[firstIdx].trim().slice(0, 220);",
                "",
                "  const startIdx = Math.max(0, firstIdx - 1);",
                "  const selected = [];",
                "  let charBudget = 0;",
                "  for (let idx = startIdx; idx < lines.length && selected.length < 10; idx++) {",
                "    const line = lines[idx].slice(0, 260);"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  if (anchorIdx < 0 && isDirectoryListingOutput(redacted)) {",
                '    return { firstErrorLine: "", errorExcerpt: "" };',
                "  }",
                "  const filteredFallbackLines = anchorIdx < 0 ? lines.filter((l) => !isLikelyDirListingLine(l)) : lines;",
                "  if (filteredFallbackLines.length === 0) {",
                '    return { firstErrorLine: "", errorExcerpt: "" };',
                "  }",
                "  const activeLines = anchorIdx < 0 ? filteredFallbackLines : lines;",
                "  const firstIdx = anchorIdx >= 0 ? anchorIdx : 0;",
                "  const firstErrorLine = activeLines[firstIdx].trim().slice(0, 220);",
                "",
                "  let startIdx = Math.max(0, firstIdx - 1);",
                "  if (startIdx < firstIdx && isLikelyDirListingLine(activeLines[startIdx])) {",
                "    startIdx = firstIdx;",
                "  }",
                "  const selected = [];",
                "  let charBudget = 0;",
                "  for (let idx = startIdx; idx < activeLines.length && selected.length < 10; idx++) {",
                "    if (idx !== firstIdx && isLikelyDirListingLine(activeLines[idx])) continue;",
                "    const line = activeLines[idx].slice(0, 260);"
              ],
              eol
            )
        },
        {
          name: "store normPath in fileOscState",
          target: (eol) =>
            toEol(
              [
                "      if (!st) {",
                "        st = {",
                "          label: shortTargetLabel(f, 36),",
                "          failCycles: 1,"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      if (!st) {",
                "        st = {",
                "          normPath: f,",
                "          label: shortTargetLabel(f, 36),",
                "          failCycles: 1,"
              ],
              eol
            )
        },
        {
          name: "mid-stream TTL gap reset for oscillation state",
          target: (eol) =>
            toEol(
              [
                "    if (stepIsSubagent) {",
                "      subRaw.subagentTurns += 1;",
                "    } else {",
                "      subRaw.primaryTurns += 1;",
                "    }"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "    if (stepIsSubagent) {",
                "      subRaw.subagentTurns += 1;",
                "    } else {",
                "      subRaw.primaryTurns += 1;",
                "      const primaryTurnMs = parseTimeMs(step.created_at);",
                "      if (lastPlannerMs !== null && primaryTurnMs !== null && primaryTurnMs > lastPlannerMs) {",
                "        const turnTtlSec =",
                "          explicitTtlSec ??",
                '          (resolveModelProfile(stepModel || currentModel || activeConfigModel || "").ttlSec ?? DEFAULT_CACHE_TTL_SEC);',
                "        if ((primaryTurnMs - lastPlannerMs) / 1000 >= turnTtlSec) {",
                "          fileOscState.clear();",
                "          pendingEditFiles.clear();",
                "          deferredBgPasses.clear();",
                "          epochBgFailedStep.clear();",
                "          recentCallWindow.length = 0;",
                "        }",
                "      }",
                "    }"
              ],
              eol
            )
        },
        {
          name: "move checkStatus before loopWatch and scrub dir listings",
          target: (eol) =>
            toEol(
              [
                "  // Evaluate doom-loop / oscillation watch from trailing tool window",
                "  const windowSize = recentCallWindow.length;"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  const stripInternalCheckFields = (rec) => {",
                '    if (!rec || typeof rec !== "object") return null;',
                "    const { _identity, _batchIdentities, ...clean } = rec;",
                "    if (clean.command) clean.command = checkCommandPreview(redactSecrets(clean.command).text, 140, clean.checkKey);",
                "    if (clean.errorExcerpt && isDirectoryListingOutput(clean.errorExcerpt)) {",
                '      clean.errorExcerpt = "";',
                '      clean.firstErrorLine = "";',
                "    } else if (clean.firstErrorLine && isLikelyDirListingLine(clean.firstErrorLine)) {",
                '      clean.firstErrorLine = "";',
                "    }",
                "    return clean;",
                "  };",
                "  // Expiration is a projection, never proof that a failed command passed.",
                "  const [first, second] = completedTurns;",
                "  const unresolvedFailures = [];",
                "  const checksByKind = {};",
                "  for (const rec of checkSlots.values()) {",
                '    if (rec.outcome === "fail") {',
                "      const launched = parseTimeMs(rec.at);",
                "      if (second && rec.stepIndex < first.index && launched != null && launched < first.start &&",
                "          first.start < second.start && isAdhocProbe(rec)) {",
                "        options.agedChecks?.set(rec.checkKey, { command: rec.command, name: rec.name, launched, before: first.start });",
                "        if (rec === latestCheck) latestCheck = null;",
                "        continue;",
                "      }",
                "      unresolvedFailures.push(stripInternalCheckFields(rec));",
                "    }",
                '    const k = rec.kind || "check";',
                "    const cur = checksByKind[k];",
                "    if (!cur) {",
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                '    } else if (rec.outcome === "fail" && cur.outcome !== "fail") {',
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                "    } else if (rec.outcome === cur.outcome && (rec.seq || 0) > (cur.seq || 0)) {",
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                "    }",
                "  }",
                "  unresolvedFailures.sort((a, b) => b.seq - a.seq);",
                "  const latestRealFailure = unresolvedFailures[0] || null;",
                "  const effectiveLatestCheck = stripInternalCheckFields(latestCheck);",
                "  const checkStatus = {",
                "    latestCheck: effectiveLatestCheck,",
                "    latestRealFailure: latestRealFailure ? { ...latestRealFailure } : null,",
                "    unresolvedFailures,",
                "    checksByKind,",
                "    history: checkHistory.map((h) => stripInternalCheckFields(h)).filter(Boolean),",
                "    hasConfirmedResult: Boolean(effectiveLatestCheck)",
                "  };",
                "",
                "  // Evaluate doom-loop / oscillation watch from trailing tool window (reset on idle/TTL expiry)",
                '  const isTtlExpired = ttlStatus === "expired";',
                "  const windowSize = recentCallWindow.length;"
              ],
              eol
            )
        },
        {
          name: "bind oscillatingDetails to matching errors and reset on TTL expiry",
          target: (eol) =>
            toEol(
              [
                "  const oscillatingFiles = Array.from(fileOscState.values())",
                "    .filter((st) => st.oscCount >= 2)",
                "    .sort((a, b) => b.oscCount - a.oscCount || b.failCycles - a.failCycles)",
                "    .slice(0, 3)",
                "    .map((st) => st.label);",
                "",
                "  const loopWatch = {",
                "    status: loopStatus,",
                "    windowSize,",
                "    repeatRate,",
                "    maxRepeatCount,",
                "    topRepeatedCall: maxRepeatCount >= 2 ? topRepeatedCall : null,",
                "    editFailOscillations,",
                "    oscillatingFiles,",
                "    reason: loopReason",
                "  };"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  const topOscEntries = Array.from(fileOscState.values())",
                "    .filter((st) => st.oscCount >= 2)",
                "    .sort((a, b) => b.oscCount - a.oscCount || b.failCycles - a.failCycles)",
                "    .slice(0, 3);",
                "  const oscillatingFiles = topOscEntries.map((st) => st.label);",
                "  const oscillatingFileKeys = topOscEntries.map((st) => st.normPath || normalizeErrorMatchPath(st.label));",
                "  const oscillatingDetails = topOscEntries.map((st) => {",
                "    const matchKey = st.normPath || st.label;",
                "    const matchedErr = unresolvedFailures.find((f) => checkMatchesTargetFile(f, matchKey)) || null;",
                "    return {",
                "      file: st.label,",
                "      normPath: st.normPath || normalizeErrorMatchPath(st.label),",
                "      oscCount: st.oscCount,",
                "      failCycles: st.failCycles,",
                "      error: matchedErr ? { ...matchedErr } : null",
                "    };",
                "  });",
                "",
                "  const loopWatch = isTtlExpired",
                '    ? createResetLoopWatch("ttl_expired")',
                "    : {",
                "        status: loopStatus,",
                "        windowSize,",
                "        repeatRate,",
                "        maxRepeatCount,",
                "        topRepeatedCall: maxRepeatCount >= 2 ? topRepeatedCall : null,",
                "        editFailOscillations,",
                "        oscillatingFiles,",
                "        oscillatingFileKeys,",
                "        oscillatingDetails,",
                "        reason: loopReason",
                "      };"
              ],
              eol
            )
        },
        {
          name: "remove duplicate checkStatus block and use effective loopWatch",
          target: (eol) =>
            toEol(
              [
                "    highReasoningSoftCompactRatio: explicitHighReasoningSoftCompactRatio",
                "  });",
                "",
                "  const stripInternalCheckFields = (rec) => {",
                '    if (!rec || typeof rec !== "object") return null;',
                "    const { _identity, _batchIdentities, ...clean } = rec;",
                "    if (clean.command) clean.command = checkCommandPreview(redactSecrets(clean.command).text, 140, clean.checkKey);",
                "    return clean;",
                "  };",
                "  // Expiration is a projection, never proof that a failed command passed.",
                "  const [first, second] = completedTurns;",
                "  const unresolvedFailures = [];",
                "  const checksByKind = {};",
                "  for (const rec of checkSlots.values()) {",
                '    if (rec.outcome === "fail") {',
                "      const launched = parseTimeMs(rec.at);",
                "      if (second && rec.stepIndex < first.index && launched != null && launched < first.start &&",
                "          first.start < second.start && isAdhocProbe(rec)) {",
                "        options.agedChecks?.set(rec.checkKey, { command: rec.command, name: rec.name, launched, before: first.start });",
                "        if (rec === latestCheck) latestCheck = null;",
                "        continue;",
                "      }",
                "      unresolvedFailures.push(stripInternalCheckFields(rec));",
                "    }",
                '    const k = rec.kind || "check";',
                "    const cur = checksByKind[k];",
                "    if (!cur) {",
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                '    } else if (rec.outcome === "fail" && cur.outcome !== "fail") {',
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                "    } else if (rec.outcome === cur.outcome && (rec.seq || 0) > (cur.seq || 0)) {",
                "      checksByKind[k] = stripInternalCheckFields(rec);",
                "    }",
                "  }",
                "  unresolvedFailures.sort((a, b) => b.seq - a.seq);",
                "  const latestRealFailure = unresolvedFailures[0] || null;",
                "  const effectiveLatestCheck = stripInternalCheckFields(latestCheck);",
                "  const checkStatus = {",
                "    latestCheck: effectiveLatestCheck,",
                "    latestRealFailure: latestRealFailure ? { ...latestRealFailure } : null,",
                "    unresolvedFailures,",
                "    checksByKind,",
                "    history: checkHistory.map((h) => stripInternalCheckFields(h)).filter(Boolean),",
                "    hasConfirmedResult: Boolean(effectiveLatestCheck)",
                "  };",
                "  const hasActiveCheckIssue = Boolean(",
                '    checkStatus.latestCheck?.outcome === "timeout" ||',
                '      checkStatus.latestCheck?.outcome === "fail" ||',
                "      checkStatus.unresolvedFailures.length > 0 ||",
                "      editFailOscillations >= 2",
                "  );"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "    highReasoningSoftCompactRatio: explicitHighReasoningSoftCompactRatio",
                "  });",
                "  const hasActiveCheckIssue = Boolean(",
                '    checkStatus.latestCheck?.outcome === "timeout" ||',
                '      checkStatus.latestCheck?.outcome === "fail" ||',
                "      checkStatus.unresolvedFailures.length > 0 ||",
                "      (loopWatch.editFailOscillations || 0) >= 2",
                "  );"
              ],
              eol
            )
        },
        {
          name: "reset per-cycle subagentBreakdown on TTL expiry",
          target: (eol) =>
            toEol(
              [
                "  const contextComposition = finalizeContextComposition(compRaw);",
                "  const subagentBreakdown = finalizeSubagentBreakdown(subRaw, contextComposition.totalEstTokens);"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  const contextComposition = finalizeContextComposition(compRaw);",
                "  const fullSubagentBreakdown = finalizeSubagentBreakdown(subRaw, contextComposition.totalEstTokens);",
                "  const subagentBreakdown = isTtlExpired",
                "    ? {",
                "        ...createEmptySubagentBreakdown(),",
                '        resetReason: "ttl_expired",',
                "        lifetimeSubagentDelegations: fullSubagentBreakdown.subagentDelegations,",
                "        lifetimeSubagentTurns: fullSubagentBreakdown.subagentTurns",
                "      }",
                "    : fullSubagentBreakdown;"
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "sidecars/dashboard/server.mjs",
      hunks: [
        {
          name: "import createResetLoopWatch and isDirectoryListingOutput",
          target: (eol) =>
            toEol(
              [
                "  createEmptySubagentBreakdown,",
                "  deduplicateTranscriptSteps,",
                "  DEFAULT_CACHE_TTL_SEC,",
                "  findTranscriptForConversation,"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  createEmptySubagentBreakdown,",
                "  createResetLoopWatch,",
                "  deduplicateTranscriptSteps,",
                "  DEFAULT_CACHE_TTL_SEC,",
                "  findTranscriptForConversation,",
                "  isDirectoryListingOutput,"
              ],
              eol
            )
        },
        {
          name: "refreshWallClockTtl compute expired loopWatch and subagentBreakdown",
          target: (eol) =>
            toEol(
              [
                '    if (idleSeconds >= safeTtl) ttlStatus = "expired";',
                '    else if (ttlRemainingSec <= 60) ttlStatus = "expiring";',
                '    else ttlStatus = "warm";',
                "  }",
                "  const { cacheTemperature, compactAdvice } = computeCacheWarmth({"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                '    if (idleSeconds >= safeTtl) ttlStatus = "expired";',
                '    else if (ttlRemainingSec <= 60) ttlStatus = "expiring";',
                '    else ttlStatus = "warm";',
                "  }",
                '  const ttlExpiredNow = ttlStatus === "expired";',
                "  const effectiveLoopWatch = ttlExpiredNow",
                '    ? createResetLoopWatch("ttl_expired")',
                "    : diag.loopWatch;",
                "  const effectiveSubagentBreakdown = ttlExpiredNow",
                "    ? {",
                "        ...createEmptySubagentBreakdown(),",
                '        resetReason: "ttl_expired",',
                "        lifetimeSubagentDelegations:",
                "          diag.subagentBreakdown?.lifetimeSubagentDelegations ?? diag.subagentBreakdown?.subagentDelegations ?? 0,",
                "        lifetimeSubagentTurns:",
                "          diag.subagentBreakdown?.lifetimeSubagentTurns ?? diag.subagentBreakdown?.subagentTurns ?? 0",
                "      }",
                "    : diag.subagentBreakdown;",
                "  const { cacheTemperature, compactAdvice } = computeCacheWarmth({"
              ],
              eol
            )
        },
        {
          name: "refreshWallClockTtl use effectiveLoopWatch for loopCritical",
          target: (eol) =>
            toEol(
              [
                "    postCompactRetentionRatio: diag.postCompactRetentionRatio ?? null,",
                '    loopCritical: diag?.loopWatch?.status === "critical",'
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "    postCompactRetentionRatio: diag.postCompactRetentionRatio ?? null,",
                '    loopCritical: effectiveLoopWatch?.status === "critical",'
              ],
              eol
            )
        },
        {
          name: "refreshWallClockTtl use effectiveLoopWatch in hasActiveCheckIssue and return",
          target: (eol) =>
            toEol(
              [
                "      (Array.isArray(diag?.checkStatus?.unresolvedFailures) && diag.checkStatus.unresolvedFailures.length > 0) ||",
                "      (diag?.loopWatch?.editFailOscillations || 0) >= 2",
                "  );",
                "  const effectiveCompactAdvice =",
                '    compactAdvice === "delay_hot_cache" && hasActiveCheckIssue ? "none" : compactAdvice;',
                "  return {",
                "    ...diag,",
                "    cacheTtlSec: safeTtl,"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      (Array.isArray(diag?.checkStatus?.unresolvedFailures) && diag.checkStatus.unresolvedFailures.length > 0) ||",
                "      (effectiveLoopWatch?.editFailOscillations || 0) >= 2",
                "  );",
                "  const effectiveCompactAdvice =",
                '    compactAdvice === "delay_hot_cache" && hasActiveCheckIssue ? "none" : compactAdvice;',
                "  return {",
                "    ...diag,",
                "    loopWatch: effectiveLoopWatch,",
                "    subagentBreakdown: effectiveSubagentBreakdown,",
                "    cacheTtlSec: safeTtl,"
              ],
              eol
            )
        },
        {
          name: "sanitizeCheckRecord scrub directory listing excerpts",
          target: (eol) =>
            toEol(
              [
                "  if (allowRawExcerpts) {",
                '    copy.firstErrorLine = typeof rec.firstErrorLine === "string" ? rec.firstErrorLine : "";',
                '    copy.errorExcerpt = typeof rec.errorExcerpt === "string" ? rec.errorExcerpt : "";',
                "  } else {"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "  if (allowRawExcerpts) {",
                '    const rawFirst = typeof rec.firstErrorLine === "string" ? rec.firstErrorLine : "";',
                '    const rawExcerpt = typeof rec.errorExcerpt === "string" ? rec.errorExcerpt : "";',
                "    if (rawExcerpt && isDirectoryListingOutput(rawExcerpt)) {",
                '      copy.firstErrorLine = "";',
                '      copy.errorExcerpt = "";',
                "    } else {",
                "      copy.firstErrorLine = rawFirst;",
                "      copy.errorExcerpt = rawExcerpt;",
                "    }",
                "  } else {"
              ],
              eol
            )
        }
      ]
    },
    {
      rel: "sidecars/dashboard/ui/app.js",
      hunks: [
        {
          name: "client file-match and directory-listing helpers",
          target: (eol) =>
            toEol(
              [
                "        hasConfirmedResult: true",
                "      };",
                "    }",
                "",
                "    function resolvePanelGuidanceState(kvInput = cachedKv, resumeInput = cachedResume) {"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "        hasConfirmedResult: true",
                "      };",
                "    }",
                "",
                "    function normalizeFileKeyClient(raw) {",
                "      if (!raw || typeof raw !== 'string') return '';",
                "      return raw.trim().replace(/^[\"'`]|[\"'`]$/g, '').replace(/\\\\/g, '/').replace(/^\\.\\.\\./, '').replace(/^\\.\\//, '').replace(/\\/+/g, '/').replace(/\\/$/, '').toLowerCase();",
                "    }",
                "",
                "    function checkMatchesFileClient(detail, targetFile) {",
                "      if (!detail || typeof detail !== 'object' || !targetFile) return false;",
                "      const targetNorm = normalizeFileKeyClient(targetFile);",
                "      if (!targetNorm) return false;",
                "      const targetBase = targetNorm.split('/').filter(Boolean).pop() || targetNorm;",
                "      const files = Array.isArray(detail.files) ? detail.files.filter(Boolean) : [];",
                "      if (files.length === 0) return false;",
                "      for (const f of files) {",
                "        const fNorm = normalizeFileKeyClient(f);",
                "        if (!fNorm) continue;",
                "        if (fNorm === targetNorm) return true;",
                "        if (fNorm.endsWith('/' + targetNorm) || targetNorm.endsWith('/' + fNorm)) return true;",
                "        const fBase = fNorm.split('/').filter(Boolean).pop() || fNorm;",
                "        if (targetBase && fBase === targetBase && (!targetNorm.includes('/') || !fNorm.includes('/'))) {",
                "          return true;",
                "        }",
                "      }",
                "      return false;",
                "    }",
                "",
                "    function isLikelyDirListingClient(text) {",
                "      if (!text || typeof text !== 'string') return false;",
                "      const lines = text.split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean);",
                "      if (lines.length < 3) return false;",
                "      const errAnchorRe = /\\b(?:Traceback|AssertionError|TypeError|SyntaxError|ReferenceError|ModuleNotFoundError|ImportError|Exception|Error:|FAIL(?:ED)?|exit\\s+(?:code\\s+)?[1-9]\\d*)\\b/i;",
                "      const rowRe = /^(?:Directory:\\s+\\S|Directory of\\s+\\S|Mode\\s+LastWriteTime\\s+Length\\s+Name\\b|[d-][rwxstST-]{9}\\s+\\d+\\s+|\\s*[d-][a-z-]{4,5}\\s+\\d{1,2}\\/\\d{1,2}\\/\\d{4}\\s+|[├└│─]{1,4}\\s+\\S)/i;",
                "      const tokRe = /^(?:\\.{1,2}[\\\\/])?(?:[A-Za-z0-9_.@-]+[\\\\/])*[A-Za-z0-9_.@-]+$/;",
                "      let hits = 0;",
                "      for (const line of lines) {",
                "        if (errAnchorRe.test(line)) return false;",
                "        if (rowRe.test(line) || (line.length <= 120 && !/\\s/.test(line) && !/[:=(){}\\[\\]<>]/.test(line) && tokRe.test(line))) {",
                "          hits += 1;",
                "        }",
                "      }",
                "      return hits >= 3 && hits / lines.length >= 0.6;",
                "    }",
                "",
                "    function resolvePanelGuidanceState(kvInput = cachedKv, resumeInput = cachedResume) {"
              ],
              eol
            )
        },
        {
          name: "resolvePanelGuidanceState TTL expiry and oscillatingDetails lookup",
          target: (eol) =>
            toEol(
              [
                "      const lw = kv?.loopWatch || null;",
                "      const oscCount = Number(lw?.editFailOscillations || 0);",
                "      const oscFile =",
                "        (Array.isArray(lw?.oscillatingFiles) && lw.oscillatingFiles[0]) ||",
                "        (Array.isArray(latestRealFailure?.files) && latestRealFailure.files[0]) ||",
                "        '';",
                "      const isCritical = Boolean(hasTx && kv.watermark === 'critical');"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      const isTtlExpired = kv?.ttlStatus === 'expired';",
                "      const lw = isTtlExpired ? null : (kv?.loopWatch || null);",
                "      const oscCount = isTtlExpired ? 0 : Number(lw?.editFailOscillations || 0);",
                "      const oscFile =",
                "        (Array.isArray(lw?.oscillatingFiles) && lw.oscillatingFiles[0]) ||",
                "        (Array.isArray(latestRealFailure?.files) && latestRealFailure.files[0]) ||",
                "        '';",
                "      const oscDetailEntry =",
                "        Array.isArray(lw?.oscillatingDetails) && oscFile",
                "          ? lw.oscillatingDetails.find((d) => d && normalizeFileKeyClient(d.file || d.normPath) === normalizeFileKeyClient(oscFile)) || null",
                "          : null;",
                "      const isCritical = Boolean(hasTx && kv.watermark === 'critical');"
              ],
              eol
            )
        },
        {
          name: "strictly bind oscillation failDetail to matching file",
          target: (eol) =>
            toEol(
              [
                "      if (hasRealFailure) {",
                "        const failDetail =",
                "          latestRealFailure ||",
                "          (latestCheck?.outcome === 'fail' ? latestCheck : null) || {",
                "            name: oscFile || 'check',",
                "            command: '',",
                "            exitCode: 1,",
                "            firstErrorLine: '',",
                "            errorExcerpt: '',",
                "            files: oscFile ? [oscFile] : []",
                "          };"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      if (hasRealFailure) {",
                "        const candidateFailures = [",
                "          ...unresolvedFailures,",
                "          ...(latestCheck?.outcome === 'fail' ? [latestCheck] : [])",
                "        ].filter(Boolean);",
                "        let failDetail = null;",
                "        if (oscCount >= 2 && oscFile) {",
                "          const matchedFromOsc = oscDetailEntry?.error && checkMatchesFileClient(oscDetailEntry.error, oscFile)",
                "            ? oscDetailEntry.error",
                "            : null;",
                "          failDetail =",
                "            matchedFromOsc ||",
                "            candidateFailures.find((f) => checkMatchesFileClient(f, oscFile)) ||",
                "            {",
                "              name: oscFile,",
                "              command: '',",
                "              exitCode: null,",
                "              firstErrorLine: '',",
                "              errorExcerpt: `No matching error log recorded for ${oscFile}`,",
                "              files: [oscFile],",
                "              unmatchedOscillationError: true",
                "            };",
                "        } else {",
                "          failDetail =",
                "            latestRealFailure ||",
                "            (latestCheck?.outcome === 'fail' ? latestCheck : null) || {",
                "              name: oscFile || 'check',",
                "              command: '',",
                "              exitCode: 1,",
                "              firstErrorLine: '',",
                "              errorExcerpt: '',",
                "              files: oscFile ? [oscFile] : []",
                "            };",
                "        }"
              ],
              eol
            )
        },
        {
          name: "renderErrorViewer suppress raw directory listing excerpts",
          target: (eol) =>
            toEol(
              [
                "      if (preEl) {",
                "        const excerpt =",
                "          (typeof detail.errorExcerpt === 'string' && detail.errorExcerpt.trim()) ||",
                "          (typeof detail.firstErrorLine === 'string' && detail.firstErrorLine.trim()) ||",
                "          '';",
                "        preEl.textContent =",
                "          excerpt ||",
                "          (detail.missingDetails",
                "            ? t('errorViewerMissingDetails', { n: Math.max(1, Number(detail.missingFailureCount || 1)) })",
                "            : typeof detail.exitCode === 'number' && Number.isFinite(detail.exitCode)",
                "              ? t('errorViewerNoExcerpt', { code: detail.exitCode })",
                "              : t('errorViewerNoExcerptNoCode'));",
                "      }"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      if (preEl) {",
                "        const rawExcerpt =",
                "          (typeof detail.errorExcerpt === 'string' && detail.errorExcerpt.trim()) ||",
                "          (typeof detail.firstErrorLine === 'string' && detail.firstErrorLine.trim()) ||",
                "          '';",
                "        const excerpt = isLikelyDirListingClient(rawExcerpt) ? '' : rawExcerpt;",
                "        const targetLabel = Array.isArray(detail.files) && detail.files[0] ? detail.files[0] : (detail.name || 'check');",
                "        preEl.textContent =",
                "          excerpt ||",
                "          (rawExcerpt && isLikelyDirListingClient(rawExcerpt)",
                "            ? `No diagnostic stderr recorded for ${targetLabel} (raw directory listing suppressed)`",
                "            : detail.missingDetails",
                "              ? t('errorViewerMissingDetails', { n: Math.max(1, Number(detail.missingFailureCount || 1)) })",
                "              : typeof detail.exitCode === 'number' && Number.isFinite(detail.exitCode)",
                "                ? t('errorViewerNoExcerpt', { code: detail.exitCode })",
                "                : t('errorViewerNoExcerptNoCode'));",
                "      }"
              ],
              eol
            )
        },
        {
          name: "hide expired subagentBreakdown and loopWatch in client UI",
          target: (eol) =>
            toEol(
              [
                "      renderContextComposition(",
                "        kv.contextComposition,",
                "        kv.subagentBreakdown,",
                "        isMultiSessionKv ? null : kv.currentContextTokens",
                "      );",
                "",
                "      const lw = kv.loopWatch;"
              ],
              eol
            ),
          replacement: (eol) =>
            toEol(
              [
                "      renderContextComposition(",
                "        kv.contextComposition,",
                "        kv.ttlStatus === 'expired' ? null : kv.subagentBreakdown,",
                "        isMultiSessionKv ? null : kv.currentContextTokens",
                "      );",
                "",
                "      const lw = kv.ttlStatus === 'expired' ? null : kv.loopWatch;"
              ],
              eol
            )
        }
      ]
    }
  ];
}

function applyHunksToFile(filePath, spec, revert) {
  assertRegularFile(filePath);
  const original = fs.readFileSync(filePath, "utf8");
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  let src = original;
  let changed = 0;
  let already = 0;

  const hunks = revert ? [...spec.hunks].reverse() : spec.hunks;
  for (const hunk of hunks) {
    const from = revert ? hunk.replacement(eol) : hunk.target(eol);
    const to = revert ? hunk.target(eol) : hunk.replacement(eol);
    if (src.includes(to)) {
      already += 1;
      continue;
    }
    const idx = src.indexOf(from);
    if (idx === -1) {
      throw new Error(`Anchor not found in ${spec.rel} for: ${hunk.name}`);
    }
    src = src.slice(0, idx) + to + src.slice(idx + from.length);
    changed += 1;
  }

  return { filePath, rel: spec.rel, original, next: src, changed, already, total: spec.hunks.length };
}

async function verifyPatchedFiles(pluginRoot, planned) {
  for (const item of planned) {
    if (item.changed === 0) continue;
    const syntax = spawnSync(process.execPath, ["--check", item.filePath], {
      encoding: "utf8",
      windowsHide: true
    });
    if (syntax.status !== 0) {
      throw new Error(`Syntax check failed for ${item.rel}: ${(syntax.stderr || syntax.stdout || "").trim()}`);
    }
  }

  const filterPath = path.join(pluginRoot, "hooks", "filter-rules.mjs");
  const analyzerPath = path.join(pluginRoot, "context", "lib", "cache-analyzer.js");
  try {
    const filterMod = await import(`${pathToFileURL(filterPath).href}?v=${Date.now()}_f`);
    if (
      typeof filterMod.extractDiagnosticFailureText !== "function" ||
      typeof filterMod.isDirectoryListingOutput !== "function"
    ) {
      throw new Error("hooks/filter-rules.mjs missing expected diagnostic exports");
    }
  } catch (err) {
    if (!/Cannot find package|ERR_MODULE_NOT_FOUND/.test(String(err?.message || err))) {
      throw err;
    }
  }

  try {
    const analyzerMod = await import(`${pathToFileURL(analyzerPath).href}?v=${Date.now()}_a`);
    if (
      typeof analyzerMod.checkMatchesTargetFile !== "function" ||
      typeof analyzerMod.createResetLoopWatch !== "function" ||
      typeof analyzerMod.isDirectoryListingOutput !== "function"
    ) {
      throw new Error("context/lib/cache-analyzer.js missing expected diagnostic exports");
    }
  } catch (err) {
    if (!/Cannot find package|ERR_MODULE_NOT_FOUND/.test(String(err?.message || err))) {
      throw err;
    }
  }
}

async function main() {
  const { revert, customDir } = parseArgs(process.argv.slice(2));
  const pluginRoot =
    customDir ||
    process.env.AGY_DART_PLUGIN_DIR ||
    path.join(os.homedir(), ".gemini", "config", "plugins", "agy-dart");

  const specs = buildFileSpecs();
  const planned = [];

  try {
    for (const spec of specs) {
      const absPath = path.join(pluginRoot, ...spec.rel.split("/"));
      planned.push(applyHunksToFile(absPath, spec, revert));
    }
  } catch (err) {
    console.error(`[patch-diagnostics] ${err?.message || err}`);
    process.exit(1);
  }

  const modified = planned.filter((p) => p.changed > 0);
  if (modified.length === 0) {
    console.log(
      `[patch-diagnostics] ${revert ? "already stock" : "already patched"} (${planned.length}/${planned.length} files verified): ${pluginRoot}`
    );
    process.exit(0);
  }

  const written = [];
  try {
    for (const item of modified) {
      writeAtomic(item.filePath, item.next);
      written.push(item);
    }
    if (!revert) {
      await verifyPatchedFiles(pluginRoot, modified);
    } else {
      for (const item of modified) {
        const syntax = spawnSync(process.execPath, ["--check", item.filePath], {
          encoding: "utf8",
          windowsHide: true
        });
        if (syntax.status !== 0) {
          throw new Error(`Revert syntax check failed for ${item.rel}: ${(syntax.stderr || "").trim()}`);
        }
      }
    }
  } catch (err) {
    for (const item of written) {
      try {
        writeAtomic(item.filePath, item.original);
      } catch (rollbackErr) {
        console.error(`[patch-diagnostics] Rollback failed for ${item.rel}: ${rollbackErr?.message || rollbackErr}`);
      }
    }
    console.error(`[patch-diagnostics] Verification failed (${err?.message || err}); rolled back ${written.length} file(s)`);
    process.exit(1);
  }

  const totalHunks = modified.reduce((sum, item) => sum + item.changed, 0);
  console.log(
    `[patch-diagnostics] ${revert ? "reverted" : "patched"} ${modified.length} file(s) (${totalHunks} hunk(s)): ${pluginRoot}`
  );
}

main();
