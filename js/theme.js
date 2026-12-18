// theme.js — colors and fonts for D3 charts.
// Values are READ from the CSS variables in css/style.css (:root),
// so the stylesheet stays the one source of truth.

const rootStyle = () => getComputedStyle(document.documentElement);

/** Value of a CSS variable, e.g. cssVar("--bg") -> "#f2e8d7". */
export function cssVar(name) {
  return rootStyle().getPropertyValue(name).trim();
}

// Names of the CSS color variables (used by the style guide too)
export const COLOR_VARS = [
  "--bg", "--surface", "--surface-2", "--border",
  "--text", "--text-muted", "--accent", "--accent-bright",
  "--c-politics", "--c-sport", "--c-gaming", "--placebo",
];

/** All colors as an object: { bg, surface, ..., politics, sport, gaming, placebo }. */
export function getColors() {
  return {
    bg: cssVar("--bg"),
    surface: cssVar("--surface"),
    surface2: cssVar("--surface-2"),
    border: cssVar("--border"),
    text: cssVar("--text"),
    textMuted: cssVar("--text-muted"),
    accent: cssVar("--accent"),
    accentBright: cssVar("--accent-bright"),
    politics: cssVar("--c-politics"),
    sport: cssVar("--c-sport"),
    gaming: cssVar("--c-gaming"),
    placebo: cssVar("--placebo"),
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

/** Color of an event: eventColor("E08") -> value of --c-sport. */
export function eventColor(id) {
  const key = EVENT_KEY[id];
  if (!key) throw new Error(`eventColor: unknown event id "${id}"`);
  return cssVar(`--c-${key}`);
}

/**
 * n shades of an event color, from light to dark, through the event color itself.
 * Light end = event color mixed 50% with the card colour --surface; dark end = event
 * color mixed 35% with the ink --text (d3.interpolateRgbBasis), so the layers stay
 * distinct on the paper background. Shades are fills only: text is never drawn in them.
 */
export function eventShades(id, n = 6) {
  const d3 = window.d3;
  const base = eventColor(id);
  if (n === 1) return [base];
  const light = d3.interpolateRgb(base, cssVar("--surface"))(0.5);
  const dark = d3.interpolateRgb(base, cssVar("--text"))(0.35);
  return d3.quantize(d3.interpolateRgbBasis([light, base, dark]), n);
}
