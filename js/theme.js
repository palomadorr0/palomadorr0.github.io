// theme.js — colors and fonts for D3 charts.
// Values are READ from the CSS variables in css/style.css (:root),
// so the stylesheet stays the one source of truth.

/** Value of a CSS variable, e.g. cssVar("--bg") -> "#ffffff". Read on `el` (default: :root),
 *  so a chart drawn inside a dark area gets that area's values (e.g. the "bright" event colors). */
export function cssVar(name, el = document.documentElement) {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

// Names of the CSS color variables (used by the style guide too)
export const COLOR_VARS = [
  "--bg", "--surface", "--surface-2", "--border",
  "--text", "--text-muted", "--accent", "--accent-bright",
  "--c-politics", "--c-sport", "--c-gaming", "--placebo",
  "--bg-dark", "--bg-dark-2", "--band-red", "--band-purple",
  "--c-politics-bright", "--c-sport-bright", "--c-gaming-bright", "--chart-signal",
];

/** All colors as an object: { bg, surface, ..., politics, sport, gaming, placebo }. */
export function getColors(el = document.documentElement) {
  const cssVar_ = (n) => cssVar(n, el);
  return {
    bg: cssVar_("--bg"),
    surface: cssVar_("--surface"),
    surface2: cssVar_("--surface-2"),
    border: cssVar_("--border"),
    text: cssVar_("--text"),
    textMuted: cssVar_("--text-muted"),
    accent: cssVar_("--accent"),
    accentBright: cssVar_("--accent-bright"),
    politics: cssVar_("--c-politics"),
    sport: cssVar_("--c-sport"),
    gaming: cssVar_("--c-gaming"),
    placebo: cssVar_("--placebo"),
    chartSignal: cssVar_("--chart-signal"),
  };
}

/** Font stacks, for SVG text in D3 (e.g. .attr("font-family", getFonts().mono)). */
export function getFonts() {
  return {
    title: cssVar("--font-title"),
    body: cssVar("--font-body"),
    mono: cssVar("--font-mono"),
  };
}

// Event id -> color key (fixed for the whole site, CLAUDE.md §4)
export const EVENT_KEY = { E02: "politics", E08: "sport", E12: "gaming" };

// Event id -> marker shape, for charts where events would otherwise differ by colour only
// (colour is never the only cue). Names of d3 symbol types.
export const EVENT_SHAPE = { E02: "symbolCircle", E08: "symbolSquare", E12: "symbolTriangle" };

/** SVG path of an event's marker shape, area in px² (d3.symbol). */
export function eventSymbolPath(id, size = 64) {
  return window.d3.symbol(window.d3[EVENT_SHAPE[id]], size)();
}

/** Color of an event: eventColor("E08") -> value of --c-sport: the "ink" variant on white cards,
 *  the "bright" variant when `el` is inside a dark area (css/style.css). */
export function eventColor(id, el = document.documentElement) {
  const key = EVENT_KEY[id];
  if (!key) throw new Error(`eventColor: unknown event id "${id}"`);
  return cssVar(`--c-${key}`, el);
}

/**
 * n shades of an event color, from light to dark: --c-<key>-light (lightest, >= 3:1 on white),
 * the ink color, --c-<key>-dark (d3.interpolateRgbBasis). All shades stay >= 3:1 on the white
 * cards (tools/contrast.py). Shades are fills only: text is never drawn in them.
 */
export function eventShades(id, n = 6) {
  const d3 = window.d3;
  const key = EVENT_KEY[id];
  const base = eventColor(id);
  if (n === 1) return [base];
  const light = cssVar(`--c-${key}-light`) || base;
  const dark = cssVar(`--c-${key}-dark`) || base;
  return d3.quantize(d3.interpolateRgbBasis([light, base, dark]), n);
}
