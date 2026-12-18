// highlights.js — hand-drawn highlighter marks (rough-notation) on the numbers of the team's
// paragraphs: up to two [data-src] spans per .story-text paragraph (never p-values or interval
// bounds) are highlighted when they enter
// the viewport, in its event's color (from the data-src path), otherwise in the neutral highlighter color (--marker);
// on the dark opening and the color bands, a translucent dark marker.
// No markup is added to the HTML: the library draws an SVG next to the span at runtime.
// Reduced motion: all marks are drawn at once, without animation (final state).

import { cssVar } from "./theme.js?v=colors1";
import { reducedMotion } from "./ui.js?v=colors1";

const MAX_PER_PARAGRAPH = 2;
// p-values and confidence-interval bounds are never highlighted
const SKIP = /(^|\.)(p_perm|p_holm|p|ci_lo_pct|ci_hi_pct|ci_lo|ci_hi|wilson_lo|wilson_hi)$/;

const EVENT_OF = [
  [/E02|kavanaugh/i, "--c-politics"],
  [/E08|fifa|world_cup/i, "--c-sport"],
  [/E12|red_dead/i, "--c-gaming"],
];

function colorFor(el) {
  // on the dark opening and the color bands: a dark marker (white text stays above 4.5:1)
  if (el.closest(".section--band, .section--hero") && !el.closest(".figure")) return "rgba(0, 0, 0, 0.18)";
  const src = el.dataset.src;
  const hit = EVENT_OF.find(([re]) => re.test(src));
  if (!hit) return cssVar("--marker");                           // neutral highlighter
  const hex = cssVar(hit[1]);
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}38` : hex;        // ~22% opacity: text stays readable
}

export function initHighlights() {
  const RN = window.RoughNotation;
  if (!RN) { console.warn("rough-notation did not load: no highlights"); return; }
  // at most MAX_PER_PARAGRAPH marks per paragraph: its first [data-src] spans that are not a
  // p-value or an interval bound
  const spans = [...document.querySelectorAll(".story-text")].flatMap((p) =>
    [...p.querySelectorAll("[data-src]")].filter((el) => !SKIP.test(el.dataset.src)).slice(0, MAX_PER_PARAGRAPH));
  const make = (el) => RN.annotate(el, {
    type: "highlight",
    color: colorFor(el),
    animate: !reducedMotion,
    animationDuration: 700,
    iterations: 1,
    multiline: true,
    padding: [1, 2],
  });

  if (reducedMotion || !("IntersectionObserver" in window)) {
    spans.forEach((el) => make(el).show());
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      make(e.target).show();
    }
  }, { rootMargin: "0px 0px -15% 0px", threshold: 1 });
  spans.forEach((el) => io.observe(el));
}
