// main.js — entry point of the site (loaded as an ES module).
// For now it:
//   1. checks that the libraries from the CDN loaded,
//   2. fills the scroll-progress bar as the reader scrolls,
//   3. turns on the fade-in of the section titles (.reveal),
//   4. draws each chart (one module per chart in js/charts/) when it nears the viewport.

import { initReveal } from "./ui.js?v=fun6m";
import { loadJSON } from "./data.js?v=fun6m";
import { initToc } from "./toc.js?v=fun6m";
import { initLimitComments } from "./limit-comments.js?v=fun6m";
import { initEndScreen } from "./endscreen.js?v=fun6m";
import { initCaptions } from "./captions.js?v=fun6m";
import { initTickers } from "./ticker.js?v=fun6m";
import { initSearchDemo } from "./search-demo.js?v=fun6m";
import { REPO_URL } from "./config.js?v=fun6m";
import { initStepPhotos } from "./step-photos.js?v=fun6m";
import { initHighlights } from "./highlights.js?v=fun6m";
import { buildEventMedia } from "./event-media.js?v=fun6m";
import { initPhotos } from "./photos.js?v=fun6m";
import { initHero } from "./charts/hero.js?v=fun6m";
import { initStats } from "./charts/stats.js?v=fun6m";
import { initTimeline } from "./charts/timeline.js?v=fun6m";
import { initContent } from "./charts/content.js?v=fun6m";
import { initCategories } from "./charts/categories.js?v=fun6m";
import { initTopics } from "./charts/topics.js?v=fun6m";
import { initWords } from "./charts/words.js?v=fun6m";
import { initWindowToggle } from "./charts/window-toggle.js?v=fun6m";
import { initBeeswarm } from "./charts/beeswarm.js?v=fun6m";
import { initGauge } from "./charts/gauge.js?v=fun6m";
import { initFunnel } from "./charts/funnel.js?v=fun6m";
import { initCreators } from "./charts/creators.js?v=fun6m";
import { initGame } from "./charts/game.js?v=fun6m";
import { initProfiles } from "./charts/profiles.js?v=fun6m";
import { initMatrix } from "./charts/matrix.js?v=fun6m";
import { initValidation } from "./charts/validation.js?v=fun6m";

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

// ---------- 2. Scroll-progress bar, drawn as a video scrubber ----------
const progressBar = document.getElementById("progress-bar");
const progressKnob = document.getElementById("progress-knob");
const progressChapters = document.getElementById("progress-chapters");

function updateProgress() {
  // How far down we can scroll in total, in pixels
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;

  // Fraction scrolled, between 0 and 1 (guard against dividing by 0)
  const fraction = scrollable > 0 ? window.scrollY / scrollable : 0;

  // Stretch the bar horizontally: 0 = empty, 1 = full width
  progressBar.style.transform = `scaleX(${fraction})`;
  if (progressKnob) progressKnob.style.left = `${fraction * 100}%`;
}

// One gap in the scrubber where each story section starts (its scroll position / total),
// like chapter marks on a video timeline. Recomputed when the page height changes
// (charts are drawn lazily, so the sections move).
function updateChapters() {
  if (!progressChapters) return;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const topbar = document.querySelector(".topbar")?.offsetHeight ?? 0;
  const marks = [];
  if (scrollable > 0) {
    for (const s of document.querySelectorAll("main > .section")) {
      const at = (s.getBoundingClientRect().top + window.scrollY - topbar) / scrollable;
      if (at > 0.005 && at < 0.995) marks.push(at);
    }
  }
  progressChapters.replaceChildren(...marks.map((at) => {
    const m = document.createElement("span");
    m.className = "progress__chapter";
    m.style.left = `${at * 100}%`;
    return m;
  }));
}

// Update on scroll and on resize (the page height can change),
// and once at start in case the page opens already scrolled.
window.addEventListener("scroll", updateProgress, { passive: true });
window.addEventListener("resize", updateProgress);
updateProgress();
if ("ResizeObserver" in window) {
  new ResizeObserver(() => { updateChapters(); updateProgress(); }).observe(document.body);
} else {
  window.addEventListener("resize", updateChapters);
  updateChapters();
}

// ---------- 2b. Collapsible chart captions ("How to read this chart") ----------
initCaptions();
initTickers();
initSearchDemo();
initHighlights();
initStepPhotos().catch((err) => console.error("step photos", err));

// ---------- 3. Reveal on scroll (skipped if the reader prefers reduced motion) ----------
initReveal();

// ---------- 4. Charts (lazy: each one is drawn when its figure comes near the viewport) ----------
// Data files are loaded once and shared (js/data.js). A chart that fails shows a visible
// error instead of failing silently.
const charts = [
  ["chart-hero", initHero],
  ["chart-data", initStats],
  ["chart-events", initTimeline],
  ["chart-game", initGame],
  ["chart-content", initContent],
  ["chart-categories", initCategories],
  ["chart-words", initWords],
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
const initById = new Map(charts);

function startChart(figure) {
  const id = figure.id;
  const init = initById.get(id);
  if (!init) return;
  initById.delete(id); // draw once
  Promise.resolve()
    .then(() => init(figure))
    .catch((err) => {
      console.error(id, err);
      const p = document.createElement("p");
      p.className = "todo";
      p.textContent = `Chart error (${id}): ${err.message}`;
      figure.appendChild(p);
    });
}

const figures = charts.map(([id]) => {
  const el = document.getElementById(id);
  if (!el) console.error(`main.js: no element #${id}`);
  return el;
}).filter(Boolean);

if ("IntersectionObserver" in window) {
  // Start about one screen ahead so the chart is ready when the reader arrives.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        io.unobserve(e.target);
        startChart(e.target);
      }
    }
  }, { rootMargin: "800px 0px 800px 0px" });
  figures.forEach((el) => io.observe(el));
} else {
  figures.forEach(startChart);
}

// A jump from the table of contents or a #hash link starts the target section's charts at once.
export function startChartsIn(section) {
  figures.filter((el) => section.contains(el)).forEach(startChart);
}

// ---------- 5. Table of contents (sections 01–11, current one highlighted) ----------
initToc(startChartsIn);

// ---------- 5b. Limits shown as pinned comments (pure styling, js/limit-comments.js) ----------
initLimitComments();

// ---------- 5c. "Up next" end screen after the conclusion (js/endscreen.js) ----------
initEndScreen(startChartsIn);

// ---------- 6. Reproducibility line in the footer (data/meta.json) ----------
loadJSON("meta").then((m) => {
  const el = document.getElementById("repro");
  if (!el) return;
  el.textContent = `Reproducibility: data exported on ${m.exported} from the ADA analysis repository at commit ` +
    `${m.ada_commit.slice(0, 7)} (${m.ada_commit_date})` +
    (m.ada_dirty ? `, with ${m.ada_dirty_paths} uncommitted change(s)` : "") + ".";
  el.title = `Full commit: ${m.ada_commit}`;
}).catch((err) => console.error("meta.json", err));

// ---------- 7. Event video tiles (photo or illustration), then team photos (assets/img/photos/photos.json, PHOTOS.md) ----------
Promise.all([loadJSON("events"), loadJSON("stats")]).then(([events, stats]) => Promise.all([
  buildEventMedia(events, stats),
  initPhotos(events),
])).catch((err) => console.error("event tiles / photos", err));

// ---------- 8. Repository links (js/config.js REPO_URL; TODO stays visible while it is empty) ----------
if (REPO_URL) {
  document.querySelectorAll("[data-repo-link]").forEach((a) => {
    a.href = REPO_URL;
    a.classList.remove("todo-link");
    a.removeAttribute("title");
    a.querySelector(".todo")?.remove();
    a.target = "_blank";
    a.rel = "noopener";
  });
}

console.log("ready");
