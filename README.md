# agy-saver

Zero-fork Antigravity speed and token-saving bootstrap.

`agy-saver` orchestrates two MIT-licensed upstream projects — [zou172866/Antigravity-agy-dart](https://github.com/zou172866/Antigravity-agy-dart) and [INK-Q/agy-fast](https://github.com/INK-Q/agy-fast) — without copying their source code, duplicating MCP servers, or breaking `agy-dart`'s 1-click panel updates.

## Why This Setup Exists (Measured on Real Workloads)

Auditing 30 days of local Antigravity transcripts (`839` sessions, `33,445` turns, `64,654` tool calls) surfaced five findings that shape these defaults:

| Setting | Default in `agy-saver` | Why |
| --- | --- | --- |
| **`agy-dart` read hook** | `--mode no-read-hook` | Default `host-45k` spawns 2 Node hooks on every `read_file` (~40k spawns/mo on Windows) while `99.45%` of reads are already under `45 KB`. |
| **`agy-dart` CLI filter** | `cliFilter: false` | Avoids Windows `500 ms` stdio pipe cutoffs and stderr-to-stdout merging; use `run_checks` and `ctx_execute` for noisy logs instead. |
| **TTL cache warming** | `ttlKeepalive: false` *(manual **Warm 1x**)* | Baseline prompt-cache hit rate is already `92.2%–92.5%`, and `76–78%` of `300–480s` pauses stay warm naturally. Blind 1x auto-warm wasted `88.6%` of pings and ran `-0.88%` net negative on Claude. Click **Warm 1x** in the sidebar before `4–8 min` breaks on `100k+` Gemini chats. |
| **`agy-fast` CLI-only shims** | `~/.agy-fast-cli/` + `~/.local/bin/agy-fast-mcp.{ps1,cmd}` | Antigravity strips MCP plugins from `/swarm` workers (`88.7%` of sessions). Installing `agy-fast` CLI-only gives workers 11-language `--cli outline --skeleton`, `search`, `edit`, and failure-first `check` with zero duplicate MCP server or Turn-0 schema tax. |
| **`Gemini Helium` overlay** | `scripts/patch-helium.mjs` | Adds `gemini-helium-*` (`512k` / `1M` window, `95%` cache discount, `$1.50/$7.50` per 1M, `2,050`-token tail delta) so Helium chats stop falling back to `default-200k`. Auto-skips once upstream supports Helium natively. |
| **Diagnostics & TTL overlay** | `scripts/patch-diagnostics.mjs` | Fixes 3 `agy-dart` dashboard/hook bugs idempotently: binds `OSCILLATION` alerts strictly to the matching file/session error, captures real exit-1 stderr/diagnostics while stripping raw stdout directory trees, and resets stale oscillation & per-cycle subagent counters on TTL expiry (preserving lifetime savings). |

## Install Steps & Calm UI Dashboard Overlay

Both installers run the same `1/6`–`6/6` flow:
1. `1/6` Install stock `agy-dart` in `--mode no-read-hook --tool-loading fast-eager` (plus SHA-256 verified `rg.exe` on Windows x64 unless `-SkipRg`).
2. `2/6` Tune `~/.agy-dart/config.json` (`toolLoading: "fast-eager"`, `cliFilter: false`, `ttlKeepalive: false`, `cacheWatchInlineAlerts: false`).
3. `3/6` Apply the idempotent Gemini Helium profile overlay (`scripts/patch-helium.mjs`).
4. `4/6` Apply the idempotent diagnostics & TTL reset overlay (`scripts/patch-diagnostics.mjs`) fixing oscillation-to-file error binding, exit-1 stderr capture, and expired-TTL counter resets.
5. `5/6` Apply the idempotent Calm UI dashboard overlay (`scripts/patch-dashboard-ui.mjs`) to `index.html` and `ui/styles.css` only — zero Calm UI edits to `app.js`, `i18n.js`, `server.mjs`, or `.agy-dart-runtime.json`.
6. `6/6` Install standalone `agy-fast` CLI-only shims (`~/.agy-fast-cli/` + `~/.local/bin/agy-fast-mcp*`) for `/swarm` workers.

Calm UI keeps Dynamic Island (`?frameless=1`) and Popout Mini Window (`?popout=1`) untouched, collapses default-open accordions behind a single **Tools** toggle, and hides 15 hazardous/destructive/patch-overwriting controls (plus `resetExemptions()` and the `code` category chip) in both Simple and Tools modes:

- **Panel self-updates** (`#version-check-btn`, `#auto-update-install-btn`, `#update-source-fold`, `#version-update`, `#version-update-banner`) — hidden because in-panel updates overwrite overlays; update via `.\install.ps1 -LatestDart` / `./install.sh --latest-dart` or re-apply with `.\install.ps1 -Repatch` / `./install.sh --repatch`.
- **Cache/DB hazards & overrides** (`#kv-global-keepalive-group` **Global Warm**, `#ka-min-ctx-control`, `#purge-btn`, `#vacuum-btn`, `#toggle-cli-filter-btn`, `#cli-filter-override-badge`, `#toggle-read-dedup-btn`, `#read-dedup-override-badge`, `button[onclick="resetExemptions()"]`, `#category-toggles button[data-cat="code"]`, `#wd-clear-btn`, `#remote-notify-details`).
- **Kept visible in `Tools`**: per-window **Auto-Keepalive** (`#kv-keepalive-group`) stays available inside **Tools** for intentional long-context Gemini chats while **Global Warm** remains hidden.

Run `.\install.ps1 -RevertUi`, `./install.sh --revert-ui`, or `npm run revert-ui` to restore stock `index.html` and `ui/styles.css` byte-for-byte.

## Requirements

- **Node.js `22.16+` (22.x) or `24+`** with built-in `node:sqlite` FTS5 support
- **Google Antigravity** (Desktop App or CLI)

## Quick Install

### Windows (PowerShell 5.1+)

```powershell
irm https://raw.githubusercontent.com/janusinss/agy-saver/main/install.ps1 | iex
```

### macOS / Linux

```bash
curl -fsSL https://raw.githubusercontent.com/janusinss/agy-saver/main/install.sh | sh
```

Reload Antigravity after installation and open a new chat. `agy-dart` runs globally across every project folder automatically.

## Everyday Commands

```powershell
# Upgrade agy-dart cleanly (since in-panel "Update Now" is hidden by Calm UI)
.\install.ps1 -LatestDart

# Re-apply Helium + diagnostics + Calm UI overlays after updating agy-dart
.\install.ps1 -Repatch
# (or via npm in a cloned repo): npm run repatch | npm run repatch:diagnostics | npm run repatch:ui | npm run revert-diagnostics | npm run revert-ui
# (or without cloning):
node "$env:USERPROFILE\.agy-saver\patch-helium.mjs"
node "$env:USERPROFILE\.agy-saver\patch-diagnostics.mjs"
node "$env:USERPROFILE\.agy-saver\patch-dashboard-ui.mjs"

# Revert only the Calm UI dashboard overlay back to stock byte-for-byte
.\install.ps1 -RevertUi
# (or): node "$env:USERPROFILE\.agy-saver\patch-dashboard-ui.mjs" --revert

# Run cold health verification (0 read_file hooks, fast-eager config, Helium rates, Calm UI overlay, ~/.agy-saver scripts, rg.exe, CLI shims)
.\install.ps1 -Verify
# (or): node "$env:USERPROFILE\.agy-saver\verify.mjs"

# Print a 100% offline, local-only cache & token-waste report from your own transcripts
.\install.ps1 -Report
# (or): node "$env:USERPROFILE\.agy-saver\savings-report.mjs" --days 30

# Clean uninstall (reverts Calm UI before removing agy-dart & ~/.agy-saver)
.\install.ps1 -Uninstall
```

### Optional Install Flags

- **Windows (`install.ps1`)**: `-AgyDartTag <tag>`, `-AgyFastTag <tag>`, `-LatestDart` (resolve latest `agy-dart` release tag instead of pinned `v1.22.8`), `-SkipRg`, `-SkipCli`, `-SkipHeliumPatch` (alias `-SkipHelium`), `-SkipDiagnostics`, `-SkipCalmUi`, `-AutoWarm`, `-Repatch`, `-RevertDiagnostics`, `-RevertUi`, `-Verify`, `-Report`, `-Uninstall`
- **macOS / Linux (`install.sh`)**: `--dart-tag <tag>`, `--fast-tag <tag>`, `--latest-dart`, `--skip-cli`, `--skip-helium`, `--skip-diagnostics`, `--skip-calm-ui`, `--auto-warm`, `--repatch`, `--revert-diagnostics`, `--revert-ui`, `--verify`, `--report`, `--uninstall` *(upstream `--install-rg` / `-SkipRg` is Windows x64-only)*

## Offline Savings Report (`scripts/savings-report.mjs`)

`savings-report.mjs` runs **100% offline and read-only** against `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`. It makes zero network requests and never prints raw prompts, commands, secrets, or file paths — only aggregate counts showing your real cache hit rate, idle-gap cold-miss curve, simulated 1x keepalive ROI, duplicate reads, and single-tool turn chains.

## Pairing with `skills-v2`

If you use [janusinss/skills-v2](https://github.com/janusinss/skills-v2) (Harness or Designer Mode), `skills-v2` v2.4.13+ already includes:
- Native multi-file `apply_edits` and `call_mcp_tool` hook bridges (so batched edits never bypass scope or craft gates)
- Consolidated in-process Windows hook execution (`-63.7%` latency)
- Compressed Turn-0 skill descriptions and `.agents/rules/swarm.md` worker CLI routing

## Credits & License

`agy-saver` is MIT-licensed and contains zero copied upstream code. Full upstream credit belongs to:
- [zou172866/Antigravity-agy-dart](https://github.com/zou172866/Antigravity-agy-dart) (MIT)
- [INK-Q/agy-fast](https://github.com/INK-Q/agy-fast) (MIT)
- [BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep) (MIT / Unlicense)

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [LICENSE](LICENSE).
