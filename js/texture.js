// texture.js — OPTIONAL "fun texture" layer, paired with css/texture.css.
// Loaded by ONE block in index.html ("FUN TEXTURE"); nothing else imports or calls this file.
// Remove that block (REMOVE_TEXTURE.md) and the site looks exactly as before.
//   1. adds 3 blurred glow blobs behind each dark section (the drift is CSS, off in reduced motion);
//   2. tilts cards and video tiles slightly toward the cursor (max 4°), only with a mouse-like
//      pointer and when the reader does not prefer reduced motion.

const MAX_TILT = 4;   // degrees
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function addBlobs() {
  document.querySelectorAll(".section--hero, .section--dark").forEach((section) => {
    for (const k of [1, 2, 3]) {
      const b = document.createElement("div");
      b.className = `tx-blob tx-blob--${k}`;
      b.setAttribute("aria-hidden", "true");
      section.prepend(b);
    }
  });
}

const TILT_SELECTOR = ".vtile, .profile-card, .stat, .game__card";

function tilt(el, e) {
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;      // -0.5 … 0.5
  const y = (e.clientY - r.top) / r.height - 0.5;
  el.style.setProperty("--tx-ry", `${(x * 2 * MAX_TILT).toFixed(2)}deg`);
  el.style.setProperty("--tx-rx", `${(-y * 2 * MAX_TILT).toFixed(2)}deg`);
}

function reset(el) {
  el.style.removeProperty("--tx-rx");
  el.style.removeProperty("--tx-ry");
}

function initTilt() {
  if (reduced || !finePointer) return;
  // cards are drawn lazily by the charts: delegate from the document
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest?.(TILT_SELECTOR);
    if (!el) return;
    el.classList.add("tx-tilt");
    tilt(el, e);
  }, { passive: true });
  document.addEventListener("pointerout", (e) => {
    const el = e.target.closest?.(TILT_SELECTOR);
    if (el && !el.contains(e.relatedTarget)) reset(el);
  });
}

addBlobs();
initTilt();
