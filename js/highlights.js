// highlights.js — hand-drawn highlighter marks (rough-notation) on the numbers of the team's
// paragraphs: every [data-src] span inside a .story-text paragraph is highlighted when it enters
// the viewport, in its event's color (from the data-src path), otherwise in the accent color;
// on the dark opening and the color bands, a translucent dark marker.
// No markup is added to the HTML: the library draws an SVG next to the span at runtime.
// Reduced motion: all marks are drawn at once, without animation (final state).

import { cssVar } from "./theme.js?v=fun2e";
import { reducedMotion } from "./ui.js?v=fun2e";

const EVENT_OF = [
  [/E02|kavanaugh/i, "--c-politics"],
  [/E08|fifa|world_cup/i, "--c-sport"],
  [/E12|red_dead/i, "--c-gaming"],
];

function colorFor(el) {
  // on the dark opening and the color bands: a dark marker (white text stays above 4.5:1)
  if (el.closest(".section--band, .section--hero") && !el.closest(".figure")) return "rgba(0, 0, 0, 0.3)";
  const src = el.dataset.src;
  const hit = EVENT_OF.find(([re]) => re.test(src));
  const hex = cssVar(hit ? hit[1] : "--accent");
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}38` : hex;        // ~22% opacity: text stays readable
}

export function initHighlights() {
  const RN = window.RoughNotation;
  if (!RN) { console.warn("rough-notation did not load: no highlights"); return; }
  const spans = [...document.querySelectorAll(".story-text [data-src]")];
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
