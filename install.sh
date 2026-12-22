#!/usr/bin/env sh
# Zero-fork Antigravity speed & token-saving bootstrap for macOS / Linux.
# Remote usage:
#   curl -fsSL https://raw.githubusercontent.com/janusinss/agy-saver/main/install.sh | sh
# Local usage:
#   ./install.sh [--repatch | --revert-ui | --revert-diagnostics | --verify | --report | --uninstall] [--skip-cli] [--skip-helium] [--skip-diagnostics] [--skip-calm-ui] [--auto-warm] [--latest-dart]
set -eu

AGY_DART_TAG="${AGY_DART_TAG:-v1.22.8}"
AGY_FAST_TAG="${AGY_FAST_TAG:-v0.4.0}"
SAVER_RAW_BASE="https://raw.githubusercontent.com/janusinss/agy-saver/main"
SAVER_DIR="$HOME/.agy-saver"
DART_DATA_DIR="$HOME/.agy-dart"
DART_PLUGIN_DIR="$HOME/.gemini/config/plugins/agy-dart"
FAST_CLI_DIR="$HOME/.agy-fast-cli"
LOCAL_BIN_DIR="$HOME/.local/bin"

ACTION="install"
SKIP_CLI=0
SKIP_HELIUM=0
SKIP_DIAGNOSTICS=0
SKIP_CALM_UI=0
AUTO_WARM=0
LATEST_DART=0

while [ $# -gt 0 ]; do
  case "$1" in
    --repatch) ACTION="repatch" ;;
    --revert-ui) ACTION="revert-ui" ;;
    --revert-diagnostics) ACTION="revert-diagnostics" ;;
    --verify) ACTION="verify" ;;
    --report) ACTION="report" ;;
    --uninstall) ACTION="uninstall" ;;
    --skip-cli) SKIP_CLI=1 ;;
    --skip-helium) SKIP_HELIUM=1 ;;
    --skip-diagnostics) SKIP_DIAGNOSTICS=1 ;;
    --skip-calm-ui) SKIP_CALM_UI=1 ;;
    --auto-warm) AUTO_WARM=1 ;;
    --latest-dart) LATEST_DART=1 ;;
    --dart-tag)
      if [ $# -lt 2 ] || [ -z "$2" ]; then echo "Missing value for --dart-tag" >&2; exit 1; fi
      shift; AGY_DART_TAG="$1"
      ;;
    --fast-tag)
      if [ $# -lt 2 ] || [ -z "$2" ]; then echo "Missing value for --fast-tag" >&2; exit 1; fi
      shift; AGY_FAST_TAG="$1"
      ;;
    *) echo "Unknown flag: $1" >&2; exit 2 ;;
  esac
  shift
done

SCRIPT_DIR=""
if [ -n "${0:-}" ] && [ -f "$0" ]; then
  SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
fi

NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  echo "Install Node.js 22.16+ (or 24+) with built-in SQLite FTS5: https://nodejs.org/" >&2
  exit 1
fi

"$NODE_BIN" --no-warnings=ExperimentalWarning -e '
const [a,b]=process.versions.node.split(".").map(Number);
if(!((a===22&&b>=16)||a>=24)) process.exit(2);
import("node:sqlite").then(({DatabaseSync})=>{
  const d=new DatabaseSync(":memory:");
  d.exec("CREATE VIRTUAL TABLE t USING fts5(b,tokenize=trigram)");
  d.close();
}).catch(()=>process.exit(3));
' || { echo "Node.js 22.16+ (or 24+) with SQLite FTS5 is required." >&2; exit 1; }

sync_scripts() {
  mkdir -p "$SAVER_DIR" "$DART_DATA_DIR"
  for name in patch-helium.mjs patch-diagnostics.mjs patch-dashboard-ui.mjs verify.mjs savings-report.mjs; do
    if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/scripts/$name" ]; then
      cp "$SCRIPT_DIR/scripts/$name" "$SAVER_DIR/$name"
    else
      curl -fsSL "$SAVER_RAW_BASE/scripts/$name" -o "$SAVER_DIR/$name"
    fi
  done
  cp "$SAVER_DIR/patch-helium.mjs" "$DART_DATA_DIR/patch-helium.mjs"
}

if [ "$ACTION" = "revert-diagnostics" ]; then
  sync_scripts
  exec "$NODE_BIN" "$SAVER_DIR/patch-diagnostics.mjs" --revert
fi

if [ "$ACTION" = "revert-ui" ]; then
  sync_scripts
  exec "$NODE_BIN" "$SAVER_DIR/patch-dashboard-ui.mjs" --revert
fi

if [ "$ACTION" = "repatch" ]; then
  sync_scripts
  if [ "$SKIP_HELIUM" -eq 0 ]; then
    "$NODE_BIN" "$SAVER_DIR/patch-helium.mjs"
  fi
  if [ "$SKIP_DIAGNOSTICS" -eq 0 ]; then
    "$NODE_BIN" "$SAVER_DIR/patch-diagnostics.mjs"
  fi
  if [ "$SKIP_CALM_UI" -eq 0 ]; then
    exec "$NODE_BIN" "$SAVER_DIR/patch-dashboard-ui.mjs"
  fi
  exit 0
fi

if [ "$ACTION" = "verify" ]; then
  sync_scripts
  set -- --no-warnings=ExperimentalWarning "$SAVER_DIR/verify.mjs"
  if [ "$SKIP_CLI" -eq 1 ]; then set -- "$@" --skip-cli; fi
  if [ "$SKIP_CALM_UI" -eq 1 ]; then set -- "$@" --skip-calm-ui; fi
  if [ "$SKIP_DIAGNOSTICS" -eq 1 ]; then set -- "$@" --skip-diagnostics; fi
  exec "$NODE_BIN" "$@"
fi

if [ "$ACTION" = "report" ]; then
  sync_scripts
  exec "$NODE_BIN" "$SAVER_DIR/savings-report.mjs"
fi

if [ "$ACTION" = "uninstall" ]; then
  echo "[agy-saver] Uninstalling agy-saver stack..."
  if [ -f "$SAVER_DIR/patch-diagnostics.mjs" ] && [ -d "$DART_PLUGIN_DIR" ]; then
    "$NODE_BIN" "$SAVER_DIR/patch-diagnostics.mjs" --revert || true
  fi
  if [ -f "$SAVER_DIR/patch-dashboard-ui.mjs" ] && [ -d "$DART_PLUGIN_DIR/sidecars/dashboard" ]; then
    "$NODE_BIN" "$SAVER_DIR/patch-dashboard-ui.mjs" --revert || true
  fi
  if [ -f "$DART_PLUGIN_DIR/scripts/install.mjs" ]; then
    "$NODE_BIN" "$DART_PLUGIN_DIR/scripts/install.mjs" uninstall || true
  fi
  rm -rf "$FAST_CLI_DIR" "$SAVER_DIR" "$DART_DATA_DIR/patch-helium.mjs"
  if [ -f "$LOCAL_BIN_DIR/agy-fast-mcp" ] && grep -q ".agy-fast-cli" "$LOCAL_BIN_DIR/agy-fast-mcp" 2>/dev/null; then
    rm -f "$LOCAL_BIN_DIR/agy-fast-mcp"
  fi
  echo "[agy-saver] Uninstall complete. Reload Antigravity."
  exit 0
fi

TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/agy-saver.XXXXXX")"
cleanup() { rm -rf "$TMP_ROOT"; }
trap cleanup EXIT INT TERM

sync_scripts

if [ "$LATEST_DART" -eq 1 ]; then
  LATEST="$(curl -fsSL -H "User-Agent: agy-saver" "https://api.github.com/repos/zou172866/Antigravity-agy-dart/releases/latest" 2>/dev/null | "$NODE_BIN" --no-warnings=ExperimentalWarning -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{console.log(JSON.parse(s).tag_name||"")}catch{}})' || true)"
  if [ -n "$LATEST" ]; then AGY_DART_TAG="$LATEST"; fi
fi

echo "[agy-saver] 1/6 Installing stock agy-dart ($AGY_DART_TAG) in no-read-hook + fast-eager mode..."
git clone --depth 1 --branch "$AGY_DART_TAG" --quiet "https://github.com/zou172866/Antigravity-agy-dart.git" "$TMP_ROOT/agy-dart"
"$NODE_BIN" "$TMP_ROOT/agy-dart/scripts/install.mjs" install --mode no-read-hook --tool-loading fast-eager

echo "[agy-saver] 2/6 Tuning ~/.agy-dart/config.json..."
"$NODE_BIN" --no-warnings=ExperimentalWarning -e '
const fs = require("node:fs");
const p = process.argv[1];
const warm = process.argv[2] === "1";
let cur = {};
if (fs.existsSync(p)) {
  if (fs.lstatSync(p).isSymbolicLink()) throw new Error("Refusing symlink config: " + p);
  try { cur = JSON.parse(fs.readFileSync(p, "utf8")); } catch {}
}
const next = { ...cur, toolLoading: "fast-eager", cliFilter: false, ttlKeepalive: warm, cacheWatchInlineAlerts: false };
fs.writeFileSync(p, JSON.stringify(next, null, 2) + "\n", "utf8");
' "$DART_DATA_DIR/config.json" "$AUTO_WARM"

if [ "$SKIP_HELIUM" -eq 0 ]; then
  echo "[agy-saver] 3/6 Applying idempotent Gemini Helium profile overlay..."
  "$NODE_BIN" "$SAVER_DIR/patch-helium.mjs"
fi

if [ "$SKIP_DIAGNOSTICS" -eq 0 ]; then
  echo "[agy-saver] 4/6 Applying idempotent agy-dart diagnostics & TTL reset overlay..."
  "$NODE_BIN" "$SAVER_DIR/patch-diagnostics.mjs"
fi

if [ "$SKIP_CALM_UI" -eq 0 ]; then
  echo "[agy-saver] 5/6 Applying idempotent Calm UI dashboard overlay..."
  "$NODE_BIN" "$SAVER_DIR/patch-dashboard-ui.mjs"
fi

if [ "$SKIP_CLI" -eq 0 ]; then
  echo "[agy-saver] 6/6 Installing standalone agy-fast ($AGY_FAST_TAG) CLI-only shim for /swarm workers..."
  git clone --depth 1 --branch "$AGY_FAST_TAG" --quiet "https://github.com/INK-Q/agy-fast.git" "$TMP_ROOT/agy-fast"
  mkdir -p "$FAST_CLI_DIR" "$LOCAL_BIN_DIR"
  cp "$TMP_ROOT/agy-fast/dist/mcp-server.mjs" "$FAST_CLI_DIR/mcp-server.mjs"
  cp "$TMP_ROOT/agy-fast/package.json" "$FAST_CLI_DIR/package.json"
  cp "$TMP_ROOT/agy-fast/LICENSE" "$FAST_CLI_DIR/LICENSE"
  cat > "$LOCAL_BIN_DIR/agy-fast-mcp" <<EOF
#!/usr/bin/env sh
exec "$NODE_BIN" "$FAST_CLI_DIR/mcp-server.mjs" "\$@"
EOF
  chmod +x "$LOCAL_BIN_DIR/agy-fast-mcp"
fi

echo ""
echo "[agy-saver] Running cold verification..."
set -- --no-warnings=ExperimentalWarning "$SAVER_DIR/verify.mjs"
if [ "$SKIP_CLI" -eq 1 ]; then set -- "$@" --skip-cli; fi
if [ "$SKIP_CALM_UI" -eq 1 ]; then set -- "$@" --skip-calm-ui; fi
if [ "$SKIP_DIAGNOSTICS" -eq 1 ]; then set -- "$@" --skip-diagnostics; fi
"$NODE_BIN" "$@"

echo ""
echo "[agy-saver] Done! Reload Antigravity and open a new chat."
