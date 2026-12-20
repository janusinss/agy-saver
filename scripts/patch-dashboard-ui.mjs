#!/usr/bin/env node
/**
 * Idempotent Track C Operate ("Calm UI") overlay for the agy-dart dashboard.
 * - Appends a marker-fenced stylesheet block to ui/styles.css (zero app.js/server.mjs edits).
 * - Surgically collapses default-open accordions and adds one progressive-disclosure
 *   "Tools" toggle in index.html while preserving ALL DOM IDs.
 * - Protects `?popout=1` and `?frameless=1` Dynamic Island modes completely.
 * - Safe to re-run after 1-click agy-dart updates.
 * - Supports `--revert` to restore stock index.html and ui/styles.css byte-for-byte.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_DASHBOARD_DIR =
  process.env.AGY_DART_DASHBOARD_DIR ||
  path.join(
    os.homedir(),
    ".gemini",
    "config",
    "plugins",
    "agy-dart",
    "sidecars",
    "dashboard"
  );

const CSS_START = "/* === agy-saver:calm-ui:start === */";
const CSS_END = "/* === agy-saver:calm-ui:end === */";

const HTML_INIT_START = "<!-- agy-saver:calm-init:start -->";
const HTML_INIT_END = "<!-- agy-saver:calm-init:end -->";

const HTML_BTN_START = "<!-- agy-saver:calm-btn:start -->";
const HTML_BTN_END = "<!-- agy-saver:calm-btn:end -->";

const HTML_SCRIPT_START = "<!-- agy-saver:calm-script:start -->";
const HTML_SCRIPT_END = "<!-- agy-saver:calm-script:end -->";

const COLLAPSED_MARKER = 'data-agy-saver-collapsed="1"';

const CALM_CSS = `${CSS_START}
/* Track C Operate — 9-Pass Unslop Instrument Panel Polish.
 * Neutral graphite/warm-paper surfaces, quiet hairlines, single teal accent,
 * 4px spacing grid, sentence-case labels, tabular-nums mono figures, zero shadows.
 * Scoped strictly away from Dynamic Island (?frameless=1) and Popout Mini Window (?popout=1). */

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) {
  --calm-canvas: #F7F7F5;
  --calm-surface: #FFFFFF;
  --calm-tint: #F1F1EE;
  --calm-tint-hover: #E7E7E2;
  --calm-line: rgba(24, 24, 27, 0.08);
  --calm-line-strong: rgba(24, 24, 27, 0.16);
  --calm-ink: #18181B;
  --calm-muted: #52525B;
  --calm-accent: #0F766E;
  --calm-accent-soft: rgba(15, 118, 110, 0.08);
  --calm-accent-text: #0F766E;
  --calm-btn-primary-bg: #18181B;
  --calm-btn-primary-hover: #27272A;
  --calm-btn-primary-fg: #F7F7F5;
  --calm-ok: #166534;
  --calm-ok-soft: rgba(22, 101, 52, 0.08);
  --calm-warn: #92400E;
  --calm-warn-soft: rgba(146, 64, 14, 0.08);
  --calm-warn-line: rgba(146, 64, 14, 0.28);
  --calm-crit: #991B1B;
  --calm-crit-soft: rgba(153, 27, 27, 0.07);
  --calm-crit-line: rgba(153, 27, 27, 0.28);
  /* Desaturated single-lead chart ramp (teal leads; quiet graphite/slate/warm peers) */
  --calm-seg-thinking: #71717A;
  --calm-seg-reads: #0F766E;
  --calm-seg-outputs: #9A7B4F;
  --calm-seg-assistant: #A1A1AA;
  --calm-seg-user: #52525B;
  --calm-seg-calls: #5B8A86;
  --calm-seg-media: #9E5A5A;
  --calm-turn-good: #0F766E;
  --calm-turn-mid: #64748B;
  --calm-turn-low: #B45309;
  --calm-turn-bust: #B91C1C;
  --calm-font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --calm-font-mono: ui-monospace, SFMono-Regular, "Cascadia Code", Consolas, monospace;
  --calm-text-xs: 11px;
  --calm-text-label: 12px;
  --calm-text-sm: 13px;
  --calm-text-xl: 20px;
  --calm-radius-card: 10px;
  --calm-radius-control: 6px;
  --calm-radius-inner: 4px;
  --calm-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* Remap legacy agy-dart tokens to calm neutral values so inner helpers harmonize */
  --bg-canvas: var(--calm-canvas);
  --shell-bg: var(--calm-canvas);
  --bg-panel: var(--calm-surface);
  --bg-subtle: var(--calm-tint);
  --bg-hover: var(--calm-tint-hover);
  --bg-inset: var(--calm-tint);
  --border: var(--calm-line);
  --border-strong: var(--calm-line-strong);
  --border-subtle: var(--calm-line);
  --text-primary: var(--calm-ink);
  --text-secondary: var(--calm-muted);
  --text-muted: var(--calm-muted);
  --accent: var(--calm-accent);
  --accent-hover: var(--calm-accent);
  --accent-fg: #FFFFFF;
  --accent-soft: var(--calm-accent-soft);
  --accent-text: var(--calm-accent-text);
  --accent-border: var(--calm-line-strong);
  --ok: var(--calm-ok);
  --ok-text: var(--calm-ok);
  --ok-soft: var(--calm-ok-soft);
  --ok-border: transparent;
  --warn: var(--calm-warn);
  --warn-text: var(--calm-warn);
  --warn-soft: var(--calm-warn-soft);
  --warn-border: transparent;
  --danger: var(--calm-crit);
  --danger-text: var(--calm-crit);
  --danger-soft: var(--calm-crit-soft);
  --danger-border: transparent;
  --cue-tag-bg: transparent;
  --seg-thinking: var(--calm-seg-thinking);
  --seg-file-reads: var(--calm-seg-reads);
  --seg-tool-results: var(--calm-seg-outputs);
  --seg-assistant: var(--calm-seg-assistant);
  --seg-user: var(--calm-seg-user);
  --seg-tool-calls: var(--calm-seg-calls);
  --seg-media: var(--calm-seg-media);
  --turn-bar-mid: var(--calm-turn-mid);
  --font-sans: var(--calm-font-sans);
  --font-mono: var(--calm-font-mono);
  --radius-sm: var(--calm-radius-inner);
  --radius-md: var(--calm-radius-control);
  --radius-lg: var(--calm-radius-card);
  --topbar-bg: var(--calm-canvas);
  --topbar-shadow: none;
  --card-shadow: none;
  --shadow-xs: none;
  --shadow-seg: none;
  --bl-ink-stroke: transparent;
  --bl-hero-drop: transparent;
  --bl-glow: transparent;
  --bl-vignette: transparent;
  --bl-grid: transparent;
  --bl-dot-color: transparent;
  --bl-hatch-line: transparent;
  --bl-hatch-accent: transparent;
  --bl-cel-hi: transparent;
  --bl-cel-lo: transparent;
  --bl-halftone-opacity: 0;
  --bl-ok-aura: transparent;
  --bl-scanline: transparent;
  --bl-bw: 1px;
  --bl-lift: 0px;
  --bl-lift-hover: 0px;
  --_bl-lift: 0px;
  --ctx-fill-ok: var(--calm-accent);
  --ctx-fill-warn: var(--calm-warn);
  --ctx-fill-critical: var(--calm-crit);
  --focus-ring: var(--calm-accent);
  scrollbar-gutter: stable;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-theme="mocha"] {
  --calm-canvas: #0F1115;
  --calm-surface: #161920;
  --calm-tint: #1D212B;
  --calm-tint-hover: #252A36;
  --calm-line: rgba(241, 245, 249, 0.08);
  --calm-line-strong: rgba(241, 245, 249, 0.16);
  --calm-ink: #F1F5F9;
  --calm-muted: #94A3B8;
  --calm-accent: #2DD4BF;
  --calm-accent-soft: rgba(45, 212, 191, 0.10);
  --calm-accent-text: #2DD4BF;
  --calm-btn-primary-bg: #F1F5F9;
  --calm-btn-primary-hover: #E2E8F0;
  --calm-btn-primary-fg: #0F1115;
  --calm-ok: #4ADE80;
  --calm-ok-soft: rgba(74, 222, 128, 0.10);
  --calm-warn: #FBBF24;
  --calm-warn-soft: rgba(251, 191, 36, 0.10);
  --calm-warn-line: rgba(251, 191, 36, 0.30);
  --calm-crit: #FCA5A5;
  --calm-crit-soft: rgba(248, 113, 113, 0.10);
  --calm-crit-line: rgba(248, 113, 113, 0.30);
  /* Desaturated dark-shift chart ramp (teal leads; quiet slate/graphite peers) */
  --calm-seg-thinking: #64748B;
  --calm-seg-reads: #2DD4BF;
  --calm-seg-outputs: #B59B6D;
  --calm-seg-assistant: #475569;
  --calm-seg-user: #94A3B8;
  --calm-seg-calls: #5F9E96;
  --calm-seg-media: #B07272;
  --calm-turn-good: rgba(45, 212, 191, 0.78);
  --calm-turn-mid: #64748B;
  --calm-turn-low: rgba(251, 191, 36, 0.78);
  --calm-turn-bust: rgba(248, 113, 113, 0.85);
}

/* Override all 8 named palette blocks cleanly without losing theme switching */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme="light"] {
  --bg-canvas: #F7F7F5;
  --shell-bg: #F7F7F5;
  --bg-panel: #FFFFFF;
  --bg-subtle: #F1F1EE;
  --bg-hover: #E7E7E2;
  --bg-inset: #F1F1EE;
  --border: rgba(24, 24, 27, 0.08);
  --border-strong: rgba(24, 24, 27, 0.16);
  --text-primary: #18181B;
  --text-secondary: #52525B;
  --text-muted: #52525B;
  --accent: #0F766E;
  --accent-text: #0F766E;
  --ok: #166534;
  --ok-text: #166534;
  --warn: #92400E;
  --warn-text: #92400E;
  --danger: #991B1B;
  --danger-text: #991B1B;
  --cue-tag-bg: transparent;
  --seg-thinking: var(--calm-seg-thinking);
  --seg-file-reads: var(--calm-seg-reads);
  --seg-tool-results: var(--calm-seg-outputs);
  --seg-assistant: var(--calm-seg-assistant);
  --seg-user: var(--calm-seg-user);
  --seg-tool-calls: var(--calm-seg-calls);
  --seg-media: var(--calm-seg-media);
  --turn-bar-mid: var(--calm-turn-mid);
  --bl-ink-stroke: transparent;
  --bl-hero-drop: transparent;
  --bl-halftone-opacity: 0;
  --bl-bw: 1px;
  --bl-lift: 0px;
  --bl-lift-hover: 0px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme="mocha"] {
  --bg-canvas: #0F1115;
  --shell-bg: #0F1115;
  --bg-panel: #161920;
  --bg-subtle: #1D212B;
  --bg-hover: #252A36;
  --bg-inset: #1D212B;
  --border: rgba(241, 245, 249, 0.08);
  --border-strong: rgba(241, 245, 249, 0.16);
  --text-primary: #F1F5F9;
  --text-secondary: #94A3B8;
  --text-muted: #94A3B8;
  --accent: #2DD4BF;
  --accent-text: #2DD4BF;
  --ok: #4ADE80;
  --ok-text: #4ADE80;
  --warn: #FBBF24;
  --warn-text: #FBBF24;
  --danger: #FCA5A5;
  --danger-text: #FCA5A5;
  --cue-tag-bg: transparent;
  --seg-thinking: var(--calm-seg-thinking);
  --seg-file-reads: var(--calm-seg-reads);
  --seg-tool-results: var(--calm-seg-outputs);
  --seg-assistant: var(--calm-seg-assistant);
  --seg-user: var(--calm-seg-user);
  --seg-tool-calls: var(--calm-seg-calls);
  --seg-media: var(--calm-seg-media);
  --turn-bar-mid: var(--calm-turn-mid);
  --bl-ink-stroke: transparent;
  --bl-hero-drop: transparent;
  --bl-halftone-opacity: 0;
  --bl-bw: 1px;
  --bl-lift: 0px;
  --bl-lift-hover: 0px;
}

/* Never leak the Tools toggle into Dynamic Island (?frameless=1), Popout (?popout=1), or non-Calm views */
html[data-frameless="1"] #agy-saver-tools-toggle,
html[data-popout="1"] #agy-saver-tools-toggle,
html:not([data-calm]) #agy-saver-tools-toggle {
  display: none !important;
}

/* Base Canvas, Overflow Guard & 3-Step Type */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]),
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) body {
  background: var(--calm-canvas) !important;
  background-image: none !important;
  color: var(--calm-ink);
  font-family: var(--calm-font-sans);
  font-size: var(--calm-text-sm);
  font-style: normal;
  line-height: 1.45;
  overflow-x: clip;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) body::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) body::after {
  content: none !important;
  display: none !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .shell {
  background: var(--calm-canvas) !important;
  background-image: none !important;
  max-width: 820px;
  margin: 0 auto;
  padding: 0 12px 24px;
  gap: 12px;
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  box-sizing: border-box;
  overflow-x: clip;
}

/* Global flat calm hygiene: zero shadows, zero backdrop-blur, zero chamfers, zero italics */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .topbar,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-spotlight-box,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .accordion-band,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cue-tag,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .version-tag,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .version-check-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .popout-launch-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .star-link-tag,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .segmented,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .icon-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .section-jump-strip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-group,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .text-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cutoff-select,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cutoff-num-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .quota-header-card,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .wd-rescue-box,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .handoff-drawer,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .appearance-menu-popover,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .delta-chip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .alert-strip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .calm-tools-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn {
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  clip-path: none !important;
  font-style: normal !important;
}

/* Remove decorative comic stripe bars on band titles & progress labels */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band-title::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band-title::after,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .progress-label::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .progress-label::after,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band::after,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box::after,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn::after,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip::before,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip::after {
  content: none !important;
  display: none !important;
}

/* Sticky Compact Header (4px grid) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--calm-canvas) !important;
  background-image: none !important;
  border: 0 !important;
  border-bottom: 1px solid var(--calm-line) !important;
  border-radius: 0 !important;
  margin: 0 -12px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .topbar > .topbar-row:first-of-type {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  flex-wrap: nowrap;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .brand-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
  flex-wrap: nowrap;
  overflow: hidden;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .app-title {
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-sm) !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  line-height: 1.25 !important;
  color: var(--calm-ink) !important;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .version-tag {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.2 !important;
  color: var(--calm-muted) !important;
  background: var(--calm-tint) !important;
  border: 0 !important;
  border-radius: var(--calm-radius-inner) !important;
  padding: 2px 6px !important;
  flex: 0 0 auto;
}

/* Single Calm Tools Toggle Button */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border-radius: var(--calm-radius-control);
  border: 1px solid var(--calm-line-strong);
  background: var(--calm-surface);
  color: var(--calm-ink);
  font-family: var(--calm-font-sans);
  font-size: var(--calm-text-sm);
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1;
  cursor: pointer;
  flex: 0 0 auto;
  white-space: nowrap;
  transition: background-color 120ms var(--calm-ease), border-color 120ms var(--calm-ease), color 120ms var(--calm-ease), transform 60ms var(--calm-ease);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn:hover {
  background: var(--calm-tint);
  border-color: var(--calm-line-strong);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn:active {
  transform: scale(0.97);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn:focus-visible {
  outline: 2px solid var(--calm-accent);
  outline-offset: 2px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn[aria-expanded="true"] {
  background: var(--calm-accent-soft);
  border-color: transparent;
  color: var(--calm-accent-text);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-caret {
  width: 12px;
  height: 12px;
  flex: 0 0 auto;
  transition: transform 140ms var(--calm-ease);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn[aria-expanded="true"] .calm-tools-caret {
  transform: rotate(180deg);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--calm-ok);
  flex: 0 0 auto;
  transition: background-color 140ms var(--calm-ease);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-status-dot[data-level="warn"] {
  background: var(--calm-warn);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-status-dot[data-level="crit"] {
  background: var(--calm-crit);
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-status-dot[data-level="idle"] {
  background: var(--calm-muted);
}

@media (max-width: 480px) {
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn {
    min-height: 44px;
    padding: 0 12px;
  }
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .topbar {
    padding: 4px 12px;
  }
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-handoff-btn,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-warm-now-btn {
    min-height: 36px !important;
  }
}

/* Primary Cards — Single-layer hairline border, 10px radius, zero inner nesting */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band.band-context-first {
  background: transparent !important;
  background-image: none !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band:not(.band-context-first),
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] details.accordion-band {
  background: var(--calm-surface) !important;
  background-image: none !important;
  border: 1px solid var(--calm-line) !important;
  border-radius: var(--calm-radius-card) !important;
  padding: 16px !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box {
  display: flex !important;
  flex-direction: column !important;
  gap: 12px !important;
}

/* Soft semantic card hairline (no harsh 100% neon red/amber frame) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box.is-warn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-audit-card.is-warn {
  border-color: var(--calm-warn-line) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box.is-critical,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-audit-card.is-critical {
  border-color: var(--calm-crit-line) !important;
}

/* Flatten inner hero box so bordered nesting depth <= 1 */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-spotlight-box {
  background: transparent !important;
  background-image: none !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box > .band-head {
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
  background: transparent !important;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 0;
}

/* Sentence-case headings & zero tracked ALL CAPS */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .band-title {
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-label) !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
  line-height: 1.3 !important;
  color: var(--calm-muted) !important;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-label {
  display: inline-block;
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-label) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  text-transform: lowercase !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-label::first-letter {
  text-transform: uppercase;
}

/* Hero figures: ONLY element allowed weight 600; neutral ink so progress bar + status pill lead */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-tokens {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xl) !important;
  font-weight: 600 !important;
  line-height: 1.15 !important;
  letter-spacing: -0.02em !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  padding-bottom: 1px;
}

@media (max-width: 480px) {
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-hero-tokens,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-ctx-pct {
    font-size: 18px !important;
  }
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-ctx-pct {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xl) !important;
  font-weight: 600 !important;
  line-height: 1.15 !important;
  letter-spacing: -0.02em !important;
  color: var(--calm-ink) !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
}

/* Slim Hairline Progress Bars */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-usage-track,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-track,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .progress-track,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .quota-mini-track {
  height: 4px !important;
  border-radius: var(--calm-radius-inner) !important;
  background: var(--calm-tint) !important;
  border: 0 !important;
  overflow: hidden;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-usage-fill,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-fill,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .quota-mini-fill {
  background: var(--calm-accent) !important;
  border-radius: var(--calm-radius-inner) !important;
  border: 0 !important;
  transition: opacity 140ms var(--calm-ease) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box.is-warn .ctx-usage-fill {
  background: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-overview-box.is-critical .ctx-usage-fill {
  background: var(--calm-crit) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-synth-note {
  font-family: var(--calm-font-sans) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.45 !important;
  color: var(--calm-muted) !important;
  margin: 0 !important;
}

/* Metadata row: quiet borderless muted text (zero rainbow pill clutter!) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-meta-row {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 4px 12px !important;
  padding: 0 !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ctx-meta-row :is(#kv-model-badge, #kv-temp-badge, #kv-ttl-badge, #kv-cost-savings, #kv-subagent-badge) {
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
  color: var(--calm-muted) !important;
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.4 !important;
}

/* Preserve only quiet semantic text tone on expired/warning TTL readout (no competing pill) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-ttl-badge.is-warn {
  color: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-ttl-badge.is-danger {
  color: var(--calm-crit) !important;
}

/* Kill magenta/pink cue-tag across all palettes (macaron/candy/etc.) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cue-tag {
  background: transparent !important;
  border: 0 !important;
  border-left: 1px solid var(--calm-line-strong) !important;
  border-radius: 0 !important;
  padding: 0 0 0 6px !important;
  margin-left: 2px !important;
  color: var(--calm-muted) !important;
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.2 !important;
}

/* Flat borderless status tags (soft semantic tints ONLY on real status badges) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  line-height: 1.25 !important;
  padding: 2px 8px !important;
  border-radius: var(--calm-radius-inner) !important;
  border: 0 !important;
  background: var(--calm-tint) !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag.is-ok {
  background: var(--calm-ok-soft) !important;
  color: var(--calm-ok) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag.is-warn {
  background: var(--calm-warn-soft) !important;
  color: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag.is-danger {
  background: var(--calm-crit-soft) !important;
  color: var(--calm-crit) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .meta-tag.is-info {
  background: var(--calm-tint) !important;
  color: var(--calm-muted) !important;
}

/* Mute non-semantic Est. cache window expired chip into plain secondary text */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-ttl-auto-skip-badge {
  background: transparent !important;
  border: 0 !important;
  padding: 0 !important;
  color: var(--calm-muted) !important;
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
}

/* Flat 4-stat hairline KPI row (zero box-inside-box!) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-strip {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-top: 1px solid var(--calm-line) !important;
  border-radius: 0 !important;
  padding: 12px 0 0 0 !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-cell {
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 12px 0 0 !important;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-cell + .kpi-cell {
  border-left: 1px solid var(--calm-line) !important;
  padding-left: 12px !important;
}

@media (max-width: 480px) {
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    row-gap: 12px !important;
  }
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-cell:nth-child(3) {
    border-left: 0 !important;
    padding-left: 0 !important;
  }
}

/* Sentence-case KPI labels with zero letter-spacing */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-label {
  display: block;
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-label) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  text-transform: lowercase !important;
  line-height: 1.3 !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-label::first-letter {
  text-transform: uppercase;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-value,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-value-sm {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-sm) !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  line-height: 1.3 !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-value.val-ok {
  color: var(--calm-ok) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .kpi-sub {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  color: var(--calm-muted) !important;
}

/* Calm Controls: Buttons, Chips, Inputs, Selects (Strict 6px radius & 3-step type) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .version-check-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .popout-launch-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .star-link-tag,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .icon-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .seg-btn {
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-sm) !important;
  font-weight: 500 !important;
  letter-spacing: 0 !important;
  line-height: 1.2 !important;
  border-radius: var(--calm-radius-control) !important;
  border: 1px solid var(--calm-line-strong) !important;
  background: var(--calm-surface) !important;
  background-image: none !important;
  color: var(--calm-ink) !important;
  min-height: 36px;
  padding: 0 12px !important;
  cursor: pointer;
  transition: background-color 120ms var(--calm-ease), border-color 120ms var(--calm-ease), color 120ms var(--calm-ease), transform 60ms var(--calm-ease) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-sm,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn {
  font-size: var(--calm-text-xs) !important;
  min-height: 32px;
  padding: 0 12px !important;
}

/* Primary button: neutral off-white (dark) / graphite ink (light); teal stays for bars/focus/accents */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-primary,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn {
  background: var(--calm-btn-primary-bg) !important;
  border-color: var(--calm-btn-primary-bg) !important;
  color: var(--calm-btn-primary-fg) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-primary:hover,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn:hover {
  background: var(--calm-btn-primary-hover) !important;
  border-color: var(--calm-btn-primary-hover) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-ghost {
  background: transparent !important;
  border-color: transparent !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-ghost:hover {
  background: var(--calm-tint) !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-secondary:hover,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip:hover {
  background: var(--calm-tint) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip.is-on,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .seg-btn.is-active {
  background: var(--calm-accent-soft) !important;
  border-color: var(--calm-accent) !important;
  color: var(--calm-accent-text) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn:active,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .toggle-chip:active,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .warm-now-btn:active {
  transform: scale(0.97) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] :is(button, a, summary, input, select):focus-visible {
  outline: 2px solid var(--calm-accent) !important;
  outline-offset: 2px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] :is(button, input, select):disabled {
  opacity: 0.55 !important;
  cursor: not-allowed !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .text-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cutoff-select,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .cutoff-num-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-max-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-select,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .handoff-greeting-select,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .handoff-greeting-custom-input {
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-xs) !important;
  letter-spacing: 0 !important;
  background: var(--calm-surface) !important;
  color: var(--calm-ink) !important;
  border: 1px solid var(--calm-line-strong) !important;
  border-radius: var(--calm-radius-control) !important;
  min-height: 32px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .segmented {
  background: var(--calm-tint) !important;
  border: 0 !important;
  border-radius: var(--calm-radius-control) !important;
  padding: 2px !important;
  gap: 2px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .seg-btn {
  border-color: transparent !important;
  background: transparent !important;
  min-height: 28px !important;
  font-size: var(--calm-text-xs) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-group {
  display: inline-flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 8px !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  padding: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-max-wrap:not(.hidden),
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-wrap:not(.hidden),
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-custom-wrap:not(.hidden) {
  border: 0 !important;
  background: transparent !important;
  padding: 0 !important;
  gap: 4px !important;
  display: inline-flex !important;
  align-items: center !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-max-input,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-custom-input {
  width: 44px !important;
  height: 32px !important;
  padding: 0 6px !important;
  text-align: center !important;
  box-sizing: border-box !important;
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-select,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-keepalive-interval {
  position: static !important;
  opacity: 1 !important;
  width: auto !important;
  min-width: 72px !important;
  max-width: 112px !important;
  height: 32px !important;
  padding: 0 8px !important;
  box-sizing: border-box !important;
  color: var(--calm-ink) !important;
  background: var(--calm-surface) !important;
  text-indent: 0 !important;
  -webkit-appearance: auto !important;
  appearance: auto !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .keepalive-interval-caret {
  display: none !important;
}

/* Normalize typography of secondary prose/hints to strict scale + zero tracking */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] :is(.band-sub, .muted-note, .footnote, .safety-inline-summary, .wd-status-hint, .guidance-text, .bust-causes, .progress-label, .progress-val, .ttl-text-ok, .ttl-text-warn, .ttl-text-danger, .gate-item, .section-jump-chip, .quota-mini-label, .quota-mini-pct, .quota-mini-reset, .appearance-option-label, .appearance-menu-heading, .handoff-warmth-hint, .handoff-greeting-label, .popout-new-badge, .version-check-btn, .popout-launch-btn, .star-link-tag, .keepalive-max-wrap, .update-source-fold, .update-source-fold summary, #telemetry-banner, .telemetry-bar, .telemetry-source-val, .accordion-right, .accordion-right span, #auto-update-install-btn, #lang-toggle button, .keepalive-group button) {
  font-size: var(--calm-text-xs) !important;
  letter-spacing: 0 !important;
  font-style: normal !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] :is(.mono, .quota-mini-pct, .quota-mini-reset, .ttl-text-ok, .ttl-text-warn, .ttl-text-danger, .progress-val, #last-updated-text, #kv-composition-total, #wd-timer-text) {
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .progress-label {
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-label) !important;
  font-weight: 400 !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-text-ok {
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-text-warn {
  color: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-text-danger {
  color: var(--calm-crit) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .btn-icon {
  width: 14px;
  height: 14px;
  flex: 0 0 auto;
  color: currentColor;
}

/* Guidance Bar — quiet left-edge rule callout (zero double-bordered box!) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar {
  background: var(--calm-tint) !important;
  border: 0 !important;
  border-left: 2px solid var(--calm-line-strong) !important;
  border-radius: 0 var(--calm-radius-inner) var(--calm-radius-inner) 0 !important;
  padding: 8px 12px !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar.is-ok {
  background: var(--calm-ok-soft) !important;
  border-left-color: var(--calm-ok) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar.is-warn {
  background: var(--calm-warn-soft) !important;
  border-left-color: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar.is-danger {
  background: var(--calm-crit-soft) !important;
  border-left-color: var(--calm-crit) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-main {
  gap: 8px 12px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-text {
  font-weight: 400 !important;
  line-height: 1.45 !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar.is-warn .guidance-text {
  color: var(--calm-warn) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .guidance-bar.is-danger .guidance-text {
  color: var(--calm-crit) !important;
}

/* Single Primary CTA rule: when alert shows Copy Handoff Brief, demote top-right Handoff Brief to quiet text */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #ctx-overview-box:has(#kv-guidance-handoff-btn:not(.hidden)) #kv-handoff-btn {
  background: transparent !important;
  border-color: transparent !important;
  color: var(--calm-muted) !important;
  padding: 0 4px !important;
  min-height: 28px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #ctx-overview-box:has(#kv-guidance-handoff-btn:not(.hidden)) #kv-handoff-btn:hover {
  background: var(--calm-tint) !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #ctx-overview-box:has(#kv-guidance-handoff-btn:not(.hidden)) #kv-handoff-cue {
  display: none !important;
}

/* Handoff Drawer, Rescue Box & TTL row stay clean hairline dividers inside hero card */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .handoff-drawer,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .wd-rescue-box {
  background: var(--calm-tint) !important;
  border: 0 !important;
  border-radius: var(--calm-radius-control) !important;
  padding: 12px !important;
  margin: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-row {
  background: transparent !important;
  border: 0 !important;
  border-top: 1px solid var(--calm-line) !important;
  border-radius: 0 !important;
  padding: 12px 0 0 0 !important;
  margin: 0 !important;
  gap: 8px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .ttl-head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 4px 12px;
}

/* De-slopped live telemetry rows (visible only when Tools ▾ is open) */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .sub-block {
  padding-top: 12px !important;
  margin: 0 !important;
  border-top: 1px solid var(--calm-line) !important;
  gap: 8px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .sub-head {
  font-size: var(--calm-text-label) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  color: var(--calm-muted) !important;
  gap: 8px !important;
  flex-wrap: wrap;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .comp-bar {
  height: 6px !important;
  border-radius: var(--calm-radius-inner) !important;
  background: var(--calm-tint) !important;
  border: 0 !important;
  gap: 1px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .comp-seg {
  min-width: 2px;
  transition: opacity 140ms var(--calm-ease) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .comp-legend {
  gap: 4px 12px !important;
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  color: var(--calm-muted) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .comp-dot {
  width: 6px;
  height: 6px;
  border-radius: 2px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turns-bars {
  height: 32px !important;
  gap: 4px !important;
  padding: 4px !important;
  border-radius: var(--calm-radius-inner) !important;
  background: var(--calm-tint) !important;
  border: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar {
  border-radius: 2px !important;
  transition: opacity 140ms var(--calm-ease) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar.is-good {
  background: var(--calm-turn-good) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar.is-mid {
  background: var(--calm-turn-mid) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar.is-low {
  background: var(--calm-turn-low) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar.is-bust {
  background: var(--calm-turn-bust) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .turn-bar.is-unreported {
  background: var(--calm-line-strong) !important;
  opacity: 0.6;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .delta-list {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 4px 8px !important;
  margin-top: 4px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .delta-chip {
  display: inline-block !important;
  max-width: 100% !important;
  padding: 4px 8px !important;
  border-radius: var(--calm-radius-inner) !important;
  background: transparent !important;
  border: 1px solid var(--calm-line) !important;
  font-family: var(--calm-font-mono) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.35 !important;
  color: var(--calm-muted) !important;
  overflow-wrap: anywhere !important;
  word-break: break-word !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .delta-chip strong {
  color: var(--calm-ink) !important;
  font-weight: 500 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #kv-short-gap-row,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .alert-strip {
  background: transparent !important;
  border: 0 !important;
  border-left: 2px solid var(--calm-warn) !important;
  border-radius: 0 !important;
  padding: 4px 0 4px 12px !important;
  margin: 0 !important;
  color: var(--calm-muted) !important;
  font-family: var(--calm-font-sans) !important;
  font-size: var(--calm-text-xs) !important;
  font-weight: 400 !important;
  letter-spacing: 0 !important;
  line-height: 1.45 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .alert-strip.is-danger {
  border-left-color: var(--calm-crit) !important;
}

/* Accordions — clean borderless summary row */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] details.accordion-band {
  padding: 0 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] details.accordion-band > .accordion-summary {
  padding: 12px 16px !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: var(--calm-radius-card) !important;
  cursor: pointer;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] details.accordion-band[open] > .accordion-body {
  padding: 0 16px 16px !important;
  border-top: 1px solid var(--calm-line) !important;
}

/* Quiet 1-line Safety & Stall Guard bands */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-audit-card,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #watchdog-card {
  padding: 12px 16px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .safety-head-row,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #watchdog-card > .band-head {
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  background: transparent !important;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .safety-head-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 0;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .safety-head-row .band-actions,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #watchdog-card > .band-head > .band-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: auto !important;
  flex: 0 0 auto;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-toggle-btn,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-refresh-btn {
  align-items: center;
  justify-content: center;
  min-height: 28px !important;
  height: 28px !important;
  padding: 0 8px !important;
  border-radius: var(--calm-radius-control) !important;
  font-size: var(--calm-text-xs) !important;
  line-height: 1 !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-toggle-btn:hover,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] #safety-refresh-btn:hover {
  background: var(--calm-tint) !important;
  color: var(--calm-ink) !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .safety-inline-summary {
  margin: 4px 0 0 0 !important;
  color: var(--calm-muted) !important;
}

/* Compact Quota Header Card */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .quota-header-card {
  background: var(--calm-surface) !important;
  border: 1px solid var(--calm-line) !important;
  border-radius: var(--calm-radius-control) !important;
  padding: 4px 12px !important;
  width: 100%;
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

/* =====================================================================
 * SIMPLE MODE (Default daily view: 1 progress bar + 4 hairline stats + quiet alerts)
 * Hides 5 dense live telemetry rows until Tools ▾ is clicked.
 * Everything stays mounted in the DOM — zero JS null-reference errors.
 * ===================================================================== */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] :is(
  .section-jump-strip,
  .topbar-controls-stack,
  #telemetry-banner,
  #kv-ttl-notify-btn,
  #kv-bust-causes,
  #kv-composition-row,
  #kv-turns-chart-row,
  #kv-top-deltas-row,
  #kv-short-gap-row,
  #github-star-link,
  #star-milestone-banner,
  #savings-breakdown-card,
  #search-inspector-card,
  #exempt-accordion,
  #gates-health-accordion,
  #wd-notify-btn,
  #wd-enable-btn,
  #safety-refresh-btn
) {
  display: none !important;
}

/* Hide header row 2 unless quota strip actually has data */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] .topbar > .topbar-row:nth-of-type(2):not(:has(> #quota-header-card:not(.hidden))) {
  display: none !important;
}

/* Hide idle guidance bar ("No check result yet.") unless warning/error/actions exist */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #kv-guidance-bar.is-neutral:not(:has(#kv-guidance-actions:not(.hidden))):not(:has(#kv-error-viewer:not(.hidden))) {
  display: none !important;
}

/* Keep Safety & Stall bands ultra-quiet 1-line status strips when healthy/idle */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #safety-audit-card:not(.is-warn):not(.is-critical) .safety-inline-summary {
  margin-top: 4px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #watchdog-card:not(:has(#wd-rescue-box:not(.hidden))):not(:has(#wd-timer-row:not(.hidden))) .meta-strip {
  margin-top: 4px !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #watchdog-card:not(:has(#wd-rescue-box:not(.hidden))):not(:has(#wd-timer-row:not(.hidden))) #wd-status-hint {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Compact hero header button label in Simple Mode */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-calm="simple"] #kv-handoff-btn {
  flex: 0 0 auto;
  white-space: nowrap;
}

/* =====================================================================
 * ADVANCED / TOOLS OPEN MODE (Neat, wrapped, calm controls + 5 de-slopped rows)
 * ===================================================================== */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .topbar > .topbar-row:first-of-type {
  flex-wrap: wrap;
  align-items: center;
  min-height: 0;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .brand-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1 1 200px;
  min-width: 0;
  overflow: visible;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .app-title {
  flex: 0 0 auto;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .calm-tools-btn {
  align-self: flex-start;
  margin-left: auto;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .section-jump-strip {
  order: 3;
  flex: 1 1 100%;
  background: var(--calm-tint) !important;
  border: 0 !important;
  border-radius: var(--calm-radius-control) !important;
  padding: 2px !important;
  overflow-x: auto;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .topbar > .topbar-row:nth-of-type(2) {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .topbar-controls-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .topbar-pills,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .appearance-menu-popover {
  background: var(--calm-surface) !important;
  border: 1px solid var(--calm-line-strong) !important;
  border-radius: var(--calm-radius-control) !important;
  box-shadow: none !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .ctx-overview-box > .band-head {
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .ctx-overview-box > .band-head .band-title-group {
  width: 100%;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] .ctx-overview-box > .band-head > .band-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] #safety-audit-card .safety-head-row > .band-actions,
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] #watchdog-card > .band-head > .band-actions {
  width: auto !important;
}

/* Guarantee .hidden always wins over overlay display rules */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme] .hidden {
  display: none !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] #popout-window-new-badge {
  display: none !important;
}

/* Hide hazardous, destructive, or patch-overwriting controls in both Simple & Tools modes.
 * DOM IDs stay intact in index.html so app.js never errors; Dynamic Island & Popout stay untouched. */
html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) :is(
  #version-check-btn,
  #auto-update-install-btn,
  #update-source-fold,
  #version-update,
  #version-update-banner,
  #kv-global-keepalive-group,
  #ka-min-ctx-control,
  #purge-btn,
  #vacuum-btn,
  #toggle-cli-filter-btn,
  #cli-filter-override-badge,
  #toggle-read-dedup-btn,
  #read-dedup-override-badge,
  button[onclick="resetExemptions()"],
  #category-toggles button[data-cat="code"],
  #category-toggles button[onclick="toggleCategory('code')"],
  #wd-clear-btn,
  #remote-notify-details
) {
  display: none !important;
}

html[data-calm]:not([data-frameless="1"]):not([data-popout="1"])[data-palette][data-theme][data-calm="advanced"] #telemetry-banner {
  background: transparent !important;
  border: 0 !important;
  border-top: 1px solid var(--calm-line) !important;
  padding: 4px 0 0 0 !important;
}

/* Surgical Reduced-Motion Protocol (zero * wipe) */
@media (prefers-reduced-motion: reduce) {
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-btn,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-tools-caret,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .calm-status-dot,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .btn,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .toggle-chip,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .warm-now-btn,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .comp-seg,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .turn-bar,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .ctx-usage-fill,
  html[data-calm]:not([data-frameless="1"]):not([data-popout="1"]) .ttl-fill {
    transition-duration: 0ms !important;
    animation: none !important;
  }
}
${CSS_END}`;

const HTML_INIT_SNIPPET = `${HTML_INIT_START}<script>(function(){try{var r=document.documentElement;var q=new URLSearchParams(location.search||'');if(q.get('frameless')==='1'||q.get('popout')==='1')return;var m=localStorage.getItem('agy-saver-calm-mode');r.setAttribute('data-calm',m==='advanced'?'advanced':'simple');}catch(e){document.documentElement.setAttribute('data-calm','simple');}})();</script>${HTML_INIT_END}`;

const HTML_BTN_SNIPPET = `${HTML_BTN_START}<button id="agy-saver-tools-toggle" type="button" class="calm-tools-btn" aria-expanded="false" aria-controls="savings-breakdown-card search-inspector-card exempt-accordion gates-health-accordion" title="Toggle secondary tools, settings, search &amp; health"><span id="agy-saver-status-dot" class="calm-status-dot" data-level="idle" aria-hidden="true"></span><span>Tools</span><svg class="calm-tools-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M3 4.5L6 7.5L9 4.5" /></svg></button>${HTML_BTN_END}`;

const HTML_SCRIPT_SNIPPET = `${HTML_SCRIPT_START}<script id="agy-saver-calm-script">(function(){try{var r=document.documentElement;var q=new URLSearchParams(location.search||'');if(q.get('frameless')==='1'||q.get('popout')==='1')return;var key='agy-saver-calm-mode';var btn=document.getElementById('agy-saver-tools-toggle');var dot=document.getElementById('agy-saver-status-dot');function apply(mode){var m=mode==='advanced'?'advanced':'simple';r.setAttribute('data-calm',m);if(document.body)document.body.setAttribute('data-calm',m);if(btn)btn.setAttribute('aria-expanded',m==='advanced'?'true':'false');try{localStorage.setItem(key,m);}catch(e){}}var saved='simple';try{if(localStorage.getItem(key)==='advanced')saved='advanced';}catch(e){}apply(saved);if(btn){btn.addEventListener('click',function(){apply(r.getAttribute('data-calm')==='advanced'?'simple':'advanced');});}function syncDot(){if(!dot)return;var wm=document.getElementById('kv-watermark-badge');var sf=document.getElementById('safety-status-badge');var wd=document.getElementById('wd-severity-badge');var level='ok';var els=[wm,sf,wd];for(var i=0;i<els.length;i++){var el=els[i];if(!el||!el.classList)continue;if(el.classList.contains('is-danger')||el.classList.contains('is-critical')){level='crit';break;}if(el.classList.contains('is-warn'))level='warn';}var wmTxt=wm?String(wm.textContent||'').trim():'';if(wm&&(wmTxt==='--'||wmTxt===''))level='idle';var tk=document.getElementById('kv-ctx-tokens');var tkTxt=tk?String(tk.textContent||'').trim():'';if(level==='ok'&&tk&&(tkTxt==='--'||tkTxt===''))level='idle';dot.setAttribute('data-level',level);}syncDot();if(typeof MutationObserver==='function'){var obs=new MutationObserver(syncDot);['kv-watermark-badge','kv-ctx-tokens','safety-status-badge','wd-severity-badge'].forEach(function(id){var el=document.getElementById(id);if(el)obs.observe(el,{attributes:true,childList:true,characterData:true,subtree:true});});}}catch(e){}})();</script>${HTML_SCRIPT_END}`;

function assertRegularFile(filePath) {
  let st;
  try {
    st = fs.lstatSync(filePath);
  } catch (err) {
    if (err?.code === "ENOENT") {
      throw new Error(`Target file not found: ${filePath}`);
    }
    throw err;
  }
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`Refusing to modify non-regular or symlinked file: ${filePath}`);
  }
}

function writeAtomic(filePath, content) {
  const tmpPath = `${filePath}.tmp.${process.pid}`;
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

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripBlock(content, startMarker, endMarker, trimLeadingEol = false) {
  const prefix = trimLeadingEol ? "(?:\\r?\\n)[ \\t]*" : "";
  const re = new RegExp(`${prefix}${escapeRegex(startMarker)}[\\s\\S]*?${escapeRegex(endMarker)}`, "g");
  return content.replace(re, "");
}

function stripCssOverlay(css) {
  const re = new RegExp(`(?:\\r?\\n)?${escapeRegex(CSS_START)}[\\s\\S]*?${escapeRegex(CSS_END)}`, "g");
  return css.replace(re, "");
}

function applyCssOverlay(css) {
  const eol = css.includes("\r\n") ? "\r\n" : "\n";
  const clean = stripCssOverlay(css);
  const block = CALM_CSS.replace(/\r?\n/g, eol);
  return `${clean}${eol}${block}`;
}

function stripHtmlOverlay(html) {
  let out = html;
  out = stripBlock(out, HTML_INIT_START, HTML_INIT_END, true);
  out = stripBlock(out, HTML_BTN_START, HTML_BTN_END, true);
  out = stripBlock(out, HTML_SCRIPT_START, HTML_SCRIPT_END, true);
  out = out.replace(
    new RegExp(`(<details id="(?:exempt-accordion|gates-health-accordion)" class="accordion-band" )${escapeRegex(COLLAPSED_MARKER)}(>)`, "g"),
    "$1open$2"
  );
  return out;
}

function applyHtmlOverlay(html) {
  const eol = html.includes("\r\n") ? "\r\n" : "\n";
  let out = stripHtmlOverlay(html);

  // 1) Inject calm mode init script right after theme-init.js so first paint is Simple Mode
  const themeInitAnchor = '<script data-theme-init src="/ui/theme-init.js"></script>';
  if (out.includes(themeInitAnchor)) {
    out = out.replace(themeInitAnchor, `${themeInitAnchor}${eol}  ${HTML_INIT_SNIPPET}`);
  } else if (out.includes("</head>")) {
    out = out.replace("</head>", `  ${HTML_INIT_SNIPPET}${eol}</head>`);
  } else {
    throw new Error("Could not locate </head> or theme-init.js anchor in index.html");
  }

  // 2) Inject single Tools toggle button inside topbar row 1 right after brand-group
  const navAnchor = '<span class="section-jump-strip"';
  if (!out.includes(navAnchor)) {
    throw new Error('Could not locate <span class="section-jump-strip" anchor in index.html');
  }
  out = out.replace(navAnchor, `${HTML_BTN_SNIPPET}${eol}        ${navAnchor}`);

  // 3) Collapse default-open accordions (marked so --revert restores `open` byte-for-byte)
  out = out.replace(
    /(<details id="(?:exempt-accordion|gates-health-accordion)" class="accordion-band" )open(>)/g,
    `$1${COLLAPSED_MARKER}$2`
  );

  // 4) Inject lightweight toggle & status-dot observer right before </body>
  const bodyEndAnchor = "</body>";
  if (!out.includes(bodyEndAnchor)) {
    throw new Error("Could not locate </body> anchor in index.html");
  }
  out = out.replace(bodyEndAnchor, `${HTML_SCRIPT_SNIPPET}${eol}${bodyEndAnchor}`);

  return out;
}

function parseArgs(argv) {
  let revert = false;
  let dir = DEFAULT_DASHBOARD_DIR;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--revert") {
      revert = true;
    } else if (a === "--dir") {
      const next = argv[++i];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing or invalid value for --dir");
      }
      dir = next;
    } else if (a === "--help" || a === "-h") {
      console.log("Usage: node scripts/patch-dashboard-ui.mjs [--revert] [--dir <dashboardDir>]");
      process.exit(0);
    } else {
      throw new Error(`Unknown flag: ${a}`);
    }
  }
  return { revert, dir };
}

function main() {
  try {
    const { revert, dir } = parseArgs(process.argv.slice(2));
    const htmlPath = path.join(dir, "index.html");
    const cssPath = path.join(dir, "ui", "styles.css");

    assertRegularFile(htmlPath);
    assertRegularFile(cssPath);

    const htmlBefore = fs.readFileSync(htmlPath, "utf8");
    const cssBefore = fs.readFileSync(cssPath, "utf8");

    const htmlAfter = revert ? stripHtmlOverlay(htmlBefore) : applyHtmlOverlay(htmlBefore);
    const cssAfter = revert ? stripCssOverlay(cssBefore) : applyCssOverlay(cssBefore);

    const htmlChanged = htmlAfter !== htmlBefore;
    const cssChanged = cssAfter !== cssBefore;

    if (htmlChanged) writeAtomic(htmlPath, htmlAfter);
    if (cssChanged) {
      try {
        writeAtomic(cssPath, cssAfter);
      } catch (err) {
        if (htmlChanged) {
          try {
            writeAtomic(htmlPath, htmlBefore);
          } catch (rollbackErr) {
            console.error(
              `[patch-dashboard-ui] Rollback failed for ${htmlPath}: ${rollbackErr?.message || rollbackErr}`
            );
          }
        }
        throw err;
      }
    }

    const action = revert ? "reverted" : "patched";
    console.log(
      `[patch-dashboard-ui] ${action}: index.html (${htmlChanged ? "updated" : "unchanged"}), ui/styles.css (${cssChanged ? "updated" : "unchanged"}) @ ${dir}`
    );
  } catch (err) {
    console.error(`[patch-dashboard-ui] ${err?.message || err}`);
    process.exit(1);
  }
}

main();
