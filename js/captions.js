// captions.js — "ⓘ How to read this chart" buttons under each chart.
// The one-line caption is static HTML; the full technical caption (written by each chart
// module into .caption-full) is hidden until the reader opens it. Native <button>, so it
// works with Enter / Space; aria-expanded tells screen readers whether it is open.

export function initCaptions() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".caption-toggle");
    if (!btn) return;
    const full = document.getElementById(btn.getAttribute("aria-controls"));
    if (!full) return;
    const open = btn.getAttribute("aria-expanded") !== "true";
    btn.setAttribute("aria-expanded", String(open));
    full.hidden = !open;
  });
}
