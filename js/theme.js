// theme.js — colors and fonts for D3 charts.
// Values are READ from the CSS variables in css/style.css (:root),
// so the stylesheet stays the one source of truth.

const rootStyle = () => getComputedStyle(document.documentElement);

/** Value of a CSS variable, e.g. cssVar("--bg") -> "#0f1115". */
export function cssVar(name) {
  return rootStyle().getPropertyValue(name).trim();
}

// Names of the CSS color variables (used by the style guide too)
export const COLOR_VARS = [
  "--bg", "--surface", "--surface-2", "--border",
  "--text", "--text-muted", "--accent",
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

/** Color of an event: eventColor("E08") -> value of --c-sport. */
export function eventColor(id) {
  const key = EVENT_KEY[id];
  if (!key) throw new Error(`eventColor: unknown event id "${id}"`);
  return cssVar(`--c-${key}`);
}
