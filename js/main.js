// main.js — entry point of the site (loaded as an ES module).
// For now it:
//   1. checks that the libraries from the CDN loaded,
//   2. fills the scroll-progress bar as the reader scrolls,
//   3. turns on the fade-in of the section titles (.reveal),
//   4. draws the charts (one module per chart in js/charts/).

import { initReveal } from "./ui.js";
import { initHero } from "./charts/hero.js";
import { initStats } from "./charts/stats.js";
import { initTimeline } from "./charts/timeline.js";
import { initContent } from "./charts/content.js";
import { initCategories } from "./charts/categories.js";
import { initTopics } from "./charts/topics.js";
import { initWindowToggle } from "./charts/window-toggle.js";
import { initBeeswarm } from "./charts/beeswarm.js";
import { initGauge } from "./charts/gauge.js";
import { initFunnel } from "./charts/funnel.js";
import { initCreators } from "./charts/creators.js";
import { initGame } from "./charts/game.js";
import { initProfiles } from "./charts/profiles.js";
import { initMatrix } from "./charts/matrix.js";
import { initValidation } from "./charts/validation.js";

// ---------- 1. Check the libraries ----------
// The <script> tags in index.html put each library on `window`.
const libraries = {
  d3: window.d3,
  scrollama: window.scrollama,
  gsap: window.gsap,
};

for (const [name, lib] of Object.entries(libraries)) {
  console.log(`${name}: ${lib ? "loaded" : "MISSING"}`);
}

// ---------- 2. Scroll-progress bar ----------
const progressBar = document.getElementById("progress-bar");

function updateProgress() {
  // How far down we can scroll in total, in pixels
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;

  // Fraction scrolled, between 0 and 1 (guard against dividing by 0)
  const fraction = scrollable > 0 ? window.scrollY / scrollable : 0;

  // Stretch the bar horizontally: 0 = empty, 1 = full width
  progressBar.style.transform = `scaleX(${fraction})`;
}

// Update on scroll and on resize (the page height can change),
// and once at start in case the page opens already scrolled.
window.addEventListener("scroll", updateProgress, { passive: true });
window.addEventListener("resize", updateProgress);
updateProgress();

// ---------- 3. Reveal on scroll (skipped if the reader prefers reduced motion) ----------
initReveal();

// ---------- 4. Charts (each loads its own data from data/*.json) ----------
// A chart that fails shows a visible error instead of failing silently.
const charts = [
  ["chart-hero", initHero],
  ["chart-data", initStats],
  ["chart-events", initTimeline],
  ["chart-game", initGame],
  ["chart-content", initContent],
  ["chart-categories", initCategories],
  ["chart-topics-figure", initTopics],
  ["attention-controls", initWindowToggle],
  ["chart-beeswarm", initBeeswarm],
  ["chart-gauge", initGauge],
  ["chart-funnel", initFunnel],
  ["chart-creators", initCreators],
  ["chart-profiles", initProfiles],
  ["chart-matrix", initMatrix],
  ["chart-validation", initValidation],
];
for (const [id, init] of charts) {
  const figure = document.getElementById(id);
  init(figure).catch((err) => {
    console.error(id, err);
    const p = document.createElement("p");
    p.className = "todo";
    p.textContent = `Chart error (${id}): ${err.message}`;
    figure.appendChild(p);
  });
}

console.log("ready");
