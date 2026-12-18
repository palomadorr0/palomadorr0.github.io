// endscreen.js — fun6 L: "Up next" tiles after #conclusion. Navigation only, no data.
//   Replay the story: back to the top, then the hero chart plays again week by week;
//   The placebo test: #chart-beeswarm (its chart is drawn before the jump);
//   Methods & data: opens the accordion and moves to it;
//   Code: the team repository (js/config.js REPO_URL); the tile stays hidden while it is empty.

import { reducedMotion } from "./ui.js?v=fun6m";
import { replayHero } from "./charts/hero.js?v=fun6m";
import { REPO_URL } from "./config.js?v=fun6m";

export function initEndScreen(onJump) {
  const root = document.querySelector(".endscreen");
  if (!root) return;
  const behavior = reducedMotion ? "auto" : "smooth";

  root.querySelector('[data-end="replay"]')?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior });
    document.querySelector(".player__btn:not([hidden])")?.focus({ preventScroll: true });
    replayHero();                       // no-op in reduced motion (the lines are already full)
  });

  root.querySelector('[data-end="placebo"]')?.addEventListener("click", () => {
    const fig = document.getElementById("chart-beeswarm");
    const section = fig?.closest("section");
    if (section) onJump?.(section);
  });

  root.querySelector('[data-end="methods"]')?.addEventListener("click", (e) => {
    const details = document.getElementById("methods");
    if (!details) return;
    e.preventDefault();
    details.open = true;
    details.scrollIntoView({ behavior, block: "start" });
    details.querySelector("summary")?.focus({ preventScroll: true });
    history.replaceState(null, "", "#methods");
  });

  if (REPO_URL) {
    const li = root.querySelector("[data-end-code]");
    const a = li?.querySelector("a");
    if (li && a) {
      a.href = REPO_URL;
      li.hidden = false;
    }
  }
}
