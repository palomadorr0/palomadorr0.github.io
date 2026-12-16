// main.js — entry point of the site (loaded as an ES module).
// For now it only does two things:
//   1. checks that the libraries from the CDN loaded,
//   2. fills the scroll-progress bar as the reader scrolls.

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

console.log("ready");
