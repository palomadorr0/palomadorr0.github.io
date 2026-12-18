// photos.js — photo slots filled by the team (assets/img/photos/photos.json, see PHOTOS.md).
//
// A slot is shown ONLY if its "file" is set, the file exists (HEAD request), and "alt",
// "author", "licence" and "source_url" are all filled. Otherwise nothing is shown: no empty box.
// Claude never adds images (CLAUDE.md §6): this module only displays what the team put there.
//
// Slots:  hero                       wide banner behind the title (3:1)
//         event-E02 / -E08 / -E12    one image per event (4:3): Events section + Profiles cards
//         section-content / -topics / -attention / -creators   wide banner under the section title (3:1)

import { reducedMotion } from "./ui.js?v=colors1";

const DIR = "assets/img/photos/";
const SIZE = { wide: [1600, 533], event: [1600, 1200] };   // width / height attributes (3:1 and 4:3)

let manifest = null;

/** Validated entries of photos.json, as a Map slot -> entry (only the complete, existing ones). */
function loadManifest() {
  if (!manifest) {
    manifest = fetch(`${DIR}photos.json`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then(async (list) => {
        const out = new Map();
        await Promise.all((Array.isArray(list) ? list : []).map(async (e) => {
          if (!complete(e)) return;
          try {
            const r = await fetch(DIR + e.file, { method: "HEAD" });
            if (r.ok) out.set(e.slot, e);
          } catch { /* missing file: slot stays empty */ }
        }));
        return out;
      });
  }
  return manifest;
}

// same rules as tools/audit.py: allowed free licences, an explanation in brackets is allowed
const LICENCE = /^(public domain|cc0( 1\.0)?|cc by(-sa)?( \d\.\d)?|unsplash licen[cs]e|pexels licen[cs]e)( \(.*\))?$/i;
const FOCUS = /^\d{1,3}% \d{1,3}%$/;

function complete(e) {
  const filled = (k) => typeof e?.[k] === "string" && e[k].trim() !== "";
  return filled("slot") && filled("file") && filled("alt") && filled("author") && filled("licence")
    && filled("source_url")
    && /^https?:\/\//.test(e.source_url)
    && LICENCE.test(e.licence.trim())
    && /^[\w.-]+\.(jpe?g|webp|png)$/i.test(e.file);          // a plain file name in assets/img/photos/
}

/** object-position from the slot's "focus" ("50% 20%"), so faces are not cut by object-fit: cover. */
export function applyFocus(img, e) {
  if (typeof e?.focus === "string" && FOCUS.test(e.focus.trim())) img.style.objectPosition = e.focus.trim();
}

/** Promise of the entry of a slot, or null if the slot must stay empty. */
export async function photoFor(slot) {
  return (await loadManifest()).get(slot) ?? null;
}

/** "Photo: <author>, <licence>", the author and licence linked to source_url
 *  (built with textContent: no HTML from the manifest). */
export function creditLine(e, tag = "p") {
  const p = document.createElement(tag);
  p.className = "photo-credit";
  p.append("Photo: ");
  const a = document.createElement("a");
  a.href = e.source_url;
  a.textContent = `${e.author}, ${e.licence}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.title = "Source of the photo (opens a new tab)";
  p.append(a);
  return p;
}

/** <figure class="photo photo--<kind>"> with the image (object-fit: cover) and its credit line. */
export function photoFigure(e, kind, { eager = false } = {}) {
  const fig = document.createElement("figure");
  fig.className = `photo photo--${kind}`;
  const frame = document.createElement("div");
  frame.className = "photo__frame";
  const img = document.createElement("img");
  img.src = DIR + e.file;
  img.alt = e.alt;
  [img.width, img.height] = SIZE[kind === "event" ? "event" : "wide"];
  img.loading = eager ? "eager" : "lazy";
  img.decoding = "async";
  applyFocus(img, e);
  img.addEventListener("error", () => fig.remove());          // broken file: show nothing
  frame.appendChild(img);
  fig.appendChild(frame);
  const cap = creditLine(e, "figcaption");
  fig.appendChild(cap);
  return fig;
}

// ---------------------------------------------------------------- placement
export async function initPhotos(events) {
  const m = await loadManifest();
  if (!m.size) return;

  // hero: darkened full-width background behind the title (dark opening), with its credit line
  const hero = m.get("hero");
  const heroSec = document.getElementById("hero");
  if (hero && heroSec) {
    const fig = photoFigure(hero, "hero", { eager: true });
    fig.classList.add("photo--hero-bg");
    heroSec.classList.add("has-photo");
    heroSec.prepend(fig);
  }

  // events: shown in the video tiles (js/event-media.js) and the Profiles cards

  // sections: wide banner under the section title, slow parallax
  for (const id of ["content", "topics", "attention", "creators"]) {
    const e = m.get(`section-${id}`);
    const head = document.querySelector(`#${id} > .section-head`);
    if (!e || !head) continue;
    const fig = photoFigure(e, "section");
    head.after(fig);
    if (!reducedMotion) parallax(fig);
  }

  // footer: list of all photo credits
  const box = document.getElementById("photo-credits");
  if (box) {
    const ul = box.querySelector("ul");
    for (const e of m.values()) {
      const li = creditLine(e, "li");
      li.prepend(`${e.alt} — `);
      ul.appendChild(li);
    }
    box.hidden = false;
  }
}

// The image is taller than its frame (CSS) and moves slower than the page.
const parallaxItems = [];
let ticking = false;
function parallax(fig) {
  fig.classList.add("photo--parallax");
  parallaxItems.push(fig);
  if (parallaxItems.length === 1) {
    window.addEventListener("scroll", requestTick, { passive: true });
    window.addEventListener("resize", requestTick);
  }
  requestTick();
}
function requestTick() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const vh = window.innerHeight;
    for (const fig of parallaxItems) {
      const frame = fig.querySelector(".photo__frame");
      const img = fig.querySelector("img");
      if (!frame || !img) continue;
      const r = frame.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      const t = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);   // -1 … 1 across the screen
      img.style.transform = `translateY(${(-t * 8).toFixed(2)}%)`;
    }
  });
}
