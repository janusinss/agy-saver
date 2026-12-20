# Third-Party Notices & Upstream Credits

`agy-saver` is released under the MIT License with zero runtime dependencies and **zero copied upstream source code**. Its installer scripts download official upstream releases directly from GitHub at install time and configure them cleanly side by side.

## Upstream Projects Orchestrated by `agy-saver`

### 1. `zou172866/Antigravity-agy-dart` (MIT License)
- **Repository**: https://github.com/zou172866/Antigravity-agy-dart
- **Role**: Provides the Antigravity MCP plugin (`agy-dart_fast`, `agy-dart_context`), Aux Pane Context dashboard, opt-in manual/auto TTL cache warming, `/compact` recovery, idle wake-up guard, and Safety Monitor.
- **How `agy-saver` uses it**: Downloads and installs the official upstream release unmodified (except the optional local `patch-helium.mjs` overlay adding `gemini-helium-*` window and rate profiles until upstream includes it, and the optional local reversible `patch-dashboard-ui.mjs` Calm UI overlay on `index.html` and `ui/styles.css`), configures `--mode no-read-hook` and `--tool-loading fast-eager`, and sets `cliFilter: false`, `ttlKeepalive: false`, and `cacheWatchInlineAlerts: false` in `~/.agy-dart/config.json`.

### 2. `INK-Q/agy-fast` (MIT License)
- **Repository**: https://github.com/INK-Q/agy-fast
- **Role**: Provides the standalone `dist/mcp-server.mjs` `--cli` runner (11-language skeleton outliners, linear wildmatch `.gitignore`, failure-first `run_checks`, and multi-file search/edit batching) for Antigravity `/swarm` workers and subagents where MCP plugins are not mounted.
- **How `agy-saver` uses it**: Downloads the official upstream release at install time, copies `dist/mcp-server.mjs` into `~/.agy-fast-cli/` (without registering a duplicate Antigravity plugin), and generates user-local CLI shims (`agy-fast-mcp.ps1`, `agy-fast-mcp.cmd`, or `agy-fast-mcp`).

### 3. `BurntSushi/ripgrep` (MIT / Unlicense)
- **Repository**: https://github.com/BurntSushi/ripgrep
- **Role**: Fast search binary (`rg`) optionally installed via `agy-dart`'s official `--install-rg` SHA-256 verified routine on Windows x64.
