#!/usr/bin/env node
/**
 * 100% offline, local-only Antigravity savings & prompt-cache report.
 * Reads ~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/transcript.jsonl
 * strictly read-only. Never uploads data, never prints raw prompts or file paths.
 *
 * Usage:
 *   node scripts/savings-report.mjs [--days 30] [--brain <dir>] [--json]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

function parseArgs(argv) {
  const opts = {
    days: 30,
    brainDir: path.join(os.homedir(), ".gemini", "antigravity", "brain"),
    json: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") {
      opts.json = true;
    } else if (a === "--days" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) opts.days = n;
    } else if (a === "--brain" && argv[i + 1]) {
      opts.brainDir = path.resolve(argv[++i]);
    }
  }
  return opts;
}

function classifyModelFamily(raw) {
  const m = String(raw || "").toLowerCase();
  if (!m) return "other";
  if (m.includes("helium")) return "gemini-helium";
  if (m.includes("neon")) return "gemini-neon";
  if (m.includes("claude")) return "claude";
  if (m.includes("gemini") || m.includes("carbon") || m.includes("hydrogen") || m.includes("orchestrator")) {
    return "gemini-other";
  }
  return "other";
}

function unwrapTranscriptString(v) {
  if (typeof v !== "string") return "";
  const t = v.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    try {
      const parsed = JSON.parse(t);
      if (typeof parsed === "string") return parsed.trim();
    } catch {
      return t.slice(1, -1).trim();
    }
  }
  return t;
}

function isReadOnlyCommand(cmd) {
  const s = unwrapTranscriptString(cmd);
  if (!s || /[>`]/.test(s) || /\|\s*(?:Out-File|Set-Content|Add-Content|tee)\b/i.test(s)) return false;
  if (/\b(?:rm|del|Remove-Item|mv|Move-Item|cp|Copy-Item|mkdir|New-Item|Set-Content|Add-Content|npm\s+(?:i|install|ci|run\s+build)|git\s+(?:add|commit|push|pull|reset|checkout|merge|rebase|rm|mv|tag))\b/i.test(s)) {
    return false;
  }
  return /(?:^|[;\n]\s*)(?:ls|dir|Get-ChildItem|gci|Get-Item|Test-Path|rg|grep|Select-String|findstr|cat|Get-Content|type|head|tail|git\s+(?:status|diff|log|show|branch|rev-parse|ls-files|rev-list))\b/i.test(
    s
  );
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function extractPathKey(args) {
  if (!args || typeof args !== "object") return null;
  const raw = unwrapTranscriptString(args.Path || args.path || args.file_path || args.TargetFile);
  if (!raw) return null;
  const norm = raw.replace(/\\/g, "/").toLowerCase();
  const s = unwrapTranscriptString(String(args.StartLine ?? args.startLine ?? ""));
  const e = unwrapTranscriptString(String(args.EndLine ?? args.endLine ?? ""));
  return { pathOnly: norm, withRange: `${norm}:${s}-${e}` };
}

function bucketGap(sec) {
  if (sec < 60) return "<60s";
  if (sec < 240) return "60-240s";
  if (sec < 300) return "240-300s";
  if (sec < 480) return "300-480s";
  if (sec < 900) return "480-900s";
  return ">900s";
}

function safeParseToolArgs(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return {};
}

export function analyzeBrainDirectory(brainDir, { days = 30, nowMs = Date.now() } = {}) {
  const cutoffMs = nowMs - days * 86400 * 1000;
  const gapOrder = ["<60s", "60-240s", "240-300s", "300-480s", "480-900s", ">900s"];
  const gapBuckets = Object.fromEntries(
    gapOrder.map((k) => [k, { n: 0, coldMiss: 0, inputSum: 0, cacheSum: 0 }])
  );

  const summary = {
    days,
    sessions: { total: 0, main: 0, mainGe5: 0, subagent: 0 },
    turns: { total: 0, singleTool: 0, mergeableExcess: 0, ge150kAll: 0, ge150kMain5: 0, main5Total: 0 },
    tools: {
      total: 0,
      readFile: 0,
      readFileDupPath: 0,
      readFileDupExact: 0,
      runCommand: 0,
      runCommandReadOnly: 0,
      editFileSplitExtra: 0,
      byName: {}
    },
    turn0InputTokens: [],
    cache: {
      allInput: 0,
      allCacheRead: 0,
      main5Input: 0,
      main5CacheRead: 0,
      byFamily: {}
    },
    keepaliveSim: {
      baselineEqTokens: 0,
      pingsFired: 0,
      beneficial: 0,
      redundant: 0,
      expired: 0,
      abandoned: 0,
      grossSavedEq: 0,
      overhead100Eq: 0,
      overhead500Eq: 0,
      byFamily: {}
    },
    gapBuckets
  };

  if (!fs.existsSync(brainDir)) {
    return summary;
  }

  const ensureFam = (bag, fam) => {
    if (!bag[fam]) {
      bag[fam] = {
        turns: 0,
        input: 0,
        cacheRead: 0,
        pings: 0,
        beneficial: 0,
        baselineEq: 0,
        grossSavedEq: 0,
        overhead100Eq: 0,
        overhead500Eq: 0
      };
    }
    return bag[fam];
  };

  for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const txPath = path.join(brainDir, entry.name, ".system_generated", "logs", "transcript.jsonl");
    let st;
    try {
      st = fs.statSync(txPath);
    } catch {
      continue;
    }
    if (!st.isFile() || st.mtimeMs < cutoffMs) continue;

    const lines = fs.readFileSync(txPath, "utf8").split(/\r?\n/).filter(Boolean);
    let hasUserInput = false;
    const turns = [];
    const seenReadPaths = new Set();
    const seenReadRanges = new Set();

    for (const line of lines) {
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        continue;
      }
      if (row.type === "USER_INPUT") hasUserInput = true;
      if (row.type !== "PLANNER_RESPONSE") continue;
      const ts = Date.parse(row.created_at || "");
      const inTok = Number(row.input_tokens || 0);
      const cacheTok = Number(row.cache_read_tokens || 0);
      const toolCalls = Array.isArray(row.tool_calls) ? row.tool_calls : [];
      turns.push({
        stepIndex: Number(row.step_index ?? -1),
        ts: Number.isFinite(ts) ? ts : 0,
        model: row.model || "",
        family: classifyModelFamily(row.model),
        inTok: Number.isFinite(inTok) && inTok > 0 ? inTok : 0,
        cacheTok: Number.isFinite(cacheTok) && cacheTok > 0 ? cacheTok : 0,
        toolCalls
      });
    }

    if (!turns.length) continue;
    const lastTs = turns[turns.length - 1].ts;
    if (lastTs > 0 && lastTs < cutoffMs) continue;

    summary.sessions.total += 1;
    if (hasUserInput) {
      summary.sessions.main += 1;
    } else {
      summary.sessions.subagent += 1;
    }
    const isMain5 = hasUserInput && turns.length >= 5;
    if (isMain5) summary.sessions.mainGe5 += 1;

    if (hasUserInput && turns[0].stepIndex <= 1 && turns[0].inTok > 0) {
      summary.turn0InputTokens.push(turns[0].inTok);
    }

    let singleChainLen = 0;
    for (let i = 0; i < turns.length; i += 1) {
      const t = turns[i];
      const ctx = t.inTok + t.cacheTok;
      summary.turns.total += 1;
      if (ctx >= 150000) summary.turns.ge150kAll += 1;
      summary.cache.allInput += t.inTok;
      summary.cache.allCacheRead += t.cacheTok;

      if (t.toolCalls.length === 1) {
        summary.turns.singleTool += 1;
        singleChainLen += 1;
      } else {
        if (singleChainLen >= 2) summary.turns.mergeableExcess += singleChainLen - 1;
        singleChainLen = 0;
      }

      const editCounts = new Map();
      for (const tc of t.toolCalls) {
        const name = String(tc?.name || "unknown");
        summary.tools.total += 1;
        summary.tools.byName[name] = (summary.tools.byName[name] || 0) + 1;
        const args = safeParseToolArgs(tc?.args);
        if (name === "read_file") {
          summary.tools.readFile += 1;
          const k = extractPathKey(args);
          if (k) {
            if (seenReadPaths.has(k.pathOnly)) summary.tools.readFileDupPath += 1;
            else seenReadPaths.add(k.pathOnly);
            if (seenReadRanges.has(k.withRange)) summary.tools.readFileDupExact += 1;
            else seenReadRanges.add(k.withRange);
          }
        } else if (name === "run_command") {
          summary.tools.runCommand += 1;
          if (isReadOnlyCommand(args.CommandLine || args.command)) {
            summary.tools.runCommandReadOnly += 1;
          }
        } else if (name === "edit_file") {
          const k = extractPathKey(args);
          if (k) editCounts.set(k.pathOnly, (editCounts.get(k.pathOnly) || 0) + 1);
        }
      }
      for (const count of editCounts.values()) {
        if (count > 1) summary.tools.editFileSplitExtra += count - 1;
      }

      if (isMain5) {
        summary.turns.main5Total += 1;
        if (ctx >= 150000) summary.turns.ge150kMain5 += 1;
        summary.cache.main5Input += t.inTok;
        summary.cache.main5CacheRead += t.cacheTok;
        const fStats = ensureFam(summary.cache.byFamily, t.family);
        fStats.turns += 1;
        fStats.input += t.inTok;
        fStats.cacheRead += t.cacheTok;
      }

      if (isMain5 && i > 0) {
        const prev = turns[i - 1];
        const prevCtx = prev.inTok + prev.cacheTok;
        const gapSec = prev.ts > 0 && t.ts >= prev.ts ? (t.ts - prev.ts) / 1000 : 0;
        const isClaude = t.family === "claude";
        const cacheRate = isClaude ? 0.1 : 0.05;
        const tailReprocess = isClaude ? 0 : 2050;
        const turnEq = t.inTok + t.cacheTok * cacheRate;
        summary.keepaliveSim.baselineEqTokens += turnEq;
        const kFam = ensureFam(summary.keepaliveSim.byFamily, t.family);
        kFam.baselineEq += turnEq;

        const isColdMiss =
          prevCtx >= 30000 &&
          (t.cacheTok === 0 || (prev.cacheTok > 0 && t.cacheTok < prev.cacheTok * 0.3));

        const bk = gapBuckets[bucketGap(gapSec)];
        bk.n += 1;
        bk.inputSum += t.inTok;
        bk.cacheSum += t.cacheTok;
        if (isColdMiss) bk.coldMiss += 1;

        if (gapSec >= 255 && prevCtx >= 4096) {
          const pingCached = Math.max(0, prevCtx - tailReprocess);
          const pingBase = pingCached * cacheRate + Math.min(prevCtx, tailReprocess);
          summary.keepaliveSim.pingsFired += 1;
          summary.keepaliveSim.overhead100Eq += pingBase + 100;
          summary.keepaliveSim.overhead500Eq += pingBase + 500;
          kFam.pings += 1;
          kFam.overhead100Eq += pingBase + 100;
          kFam.overhead500Eq += pingBase + 500;

          if (gapSec <= 555) {
            if (isColdMiss) {
              const saved = Math.max(0, prevCtx * (1 - cacheRate));
              summary.keepaliveSim.beneficial += 1;
              summary.keepaliveSim.grossSavedEq += saved;
              kFam.beneficial += 1;
              kFam.grossSavedEq += saved;
            } else {
              summary.keepaliveSim.redundant += 1;
            }
          } else {
            summary.keepaliveSim.expired += 1;
          }
        }
      }
    }
    if (singleChainLen >= 2) summary.turns.mergeableExcess += singleChainLen - 1;

    // 1 abandoned-session ping after final turn of each main >=5-turn session
    if (isMain5) {
      const last = turns[turns.length - 1];
      const lastCtx = last.inTok + last.cacheTok;
      if (lastCtx >= 4096) {
        const isClaude = last.family === "claude";
        const cacheRate = isClaude ? 0.1 : 0.05;
        const tailReprocess = isClaude ? 0 : 2050;
        const pingBase = Math.max(0, lastCtx - tailReprocess) * cacheRate + Math.min(lastCtx, tailReprocess);
        summary.keepaliveSim.pingsFired += 1;
        summary.keepaliveSim.abandoned += 1;
        summary.keepaliveSim.overhead100Eq += pingBase + 100;
        summary.keepaliveSim.overhead500Eq += pingBase + 500;
        const kFam = ensureFam(summary.keepaliveSim.byFamily, last.family);
        kFam.pings += 1;
        kFam.overhead100Eq += pingBase + 100;
        kFam.overhead500Eq += pingBase + 500;
      }
    }
  }

  summary.turn0InputTokens.sort((a, b) => a - b);
  return summary;
}

function pct(num, den) {
  if (!den) return "0.00%";
  return `${((num / den) * 100).toFixed(2)}%`;
}

function formatReport(s) {
  const mainHit = pct(s.cache.main5CacheRead, s.cache.main5Input + s.cache.main5CacheRead);
  const allHit = pct(s.cache.allCacheRead, s.cache.allInput + s.cache.allCacheRead);
  const net100 = s.keepaliveSim.grossSavedEq - s.keepaliveSim.overhead100Eq;
  const net500 = s.keepaliveSim.grossSavedEq - s.keepaliveSim.overhead500Eq;
  const baseEq = s.keepaliveSim.baselineEqTokens || 1;
  const t0P50 = percentile(s.turn0InputTokens, 0.5);
  const t0P90 = percentile(s.turn0InputTokens, 0.9);

  const lines = [
    `# agy-saver Offline Local Savings Report (Last ${s.days} Days)`,
    `Offline & read-only. Zero prompts, paths, or secrets read/printed.`,
    ``,
    `## 1. Workload Overview`,
    `- Sessions: ${s.sessions.total} total (${s.sessions.main} main, ${s.sessions.mainGe5} main >=5t, ${s.sessions.subagent} Swarm/subagent = ${pct(s.sessions.subagent, s.sessions.total)})`,
    `- Turns & Tools: ${s.turns.total.toLocaleString()} LLM turns, ${s.tools.total.toLocaleString()} tool calls`,
    `- Turn-0 Startup Prompt Tax: median ${Math.round(t0P50).toLocaleString()} tok | P90 ${Math.round(t0P90).toLocaleString()} tok (n=${s.turn0InputTokens.length})`,
    ``,
    `## 2. Prompt Cache & 1x Auto-Keepalive Simulation (255s ping, 555s window)`,
    `- Weighted Cache Hit Rate: ${mainHit} (main >=5t) | ${allHit} (all sessions)`,
    `- Pings fired: ${s.keepaliveSim.pingsFired} -> beneficial ${s.keepaliveSim.beneficial} (${pct(s.keepaliveSim.beneficial, s.keepaliveSim.pingsFired)}), redundant ${s.keepaliveSim.redundant}, expired ${s.keepaliveSim.expired}, abandoned ${s.keepaliveSim.abandoned}`,
    `- Net 1x Auto-Keepalive ROI: ${net100 >= 0 ? "+" : ""}${((net100 / baseEq) * 100).toFixed(2)}% (100-tok out) | ${net500 >= 0 ? "+" : ""}${((net500 / baseEq) * 100).toFixed(2)}% (500-tok out)`,
    ``,
    `## 3. Idle-Gap Cold-Miss Curve (Main >=5-Turn)`,
    ...Object.entries(s.gapBuckets).map(
      ([label, b]) =>
        `  - ${label.padEnd(8)} n=${String(b.n).padStart(5)} | cold-miss=${pct(b.coldMiss, b.n).padStart(6)} | weighted-hit=${pct(b.cacheSum, b.inputSum + b.cacheSum)}`
    ),
    ``,
    `## 4. Highest-Leverage Token & Speed Bottlenecks`,
    `- Mergeable consecutive single-tool turns: ${s.turns.mergeableExcess.toLocaleString()} (${pct(s.turns.mergeableExcess, s.turns.total)} of all turns)`,
    `- High-context turns (>=150k tok): ${s.turns.ge150kMain5.toLocaleString()} (${pct(s.turns.ge150kMain5, s.turns.main5Total)} of main >=5t turns)`,
    `- Duplicate read_file paths: ${s.tools.readFileDupPath.toLocaleString()} / ${s.tools.readFile.toLocaleString()} (${pct(s.tools.readFileDupPath, s.tools.readFile)}; exact range ${pct(s.tools.readFileDupExact, s.tools.readFile)})`,
    `- Strictly read-only run_command calls: ${s.tools.runCommandReadOnly.toLocaleString()} / ${s.tools.runCommand.toLocaleString()} (${pct(s.tools.runCommandReadOnly, s.tools.runCommand)})`,
    `- Split same-file edit_file extra calls: ${s.tools.editFileSplitExtra.toLocaleString()}`
  ];
  return lines.join("\n");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = analyzeBrainDirectory(opts.brainDir, { days: opts.days });
  if (opts.json) {
    const out = {
      ...result,
      turn0Stats: {
        n: result.turn0InputTokens.length,
        p50: percentile(result.turn0InputTokens, 0.5),
        p90: percentile(result.turn0InputTokens, 0.9)
      }
    };
    delete out.turn0InputTokens;
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  console.log(formatReport(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}
