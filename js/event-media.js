// event-media.js — the three events as "video tiles" under the Events timeline (#event-media).
// Thumbnail (16:9): the team photo of the event if its slot in assets/img/photos/photos.json is
// complete (js/photos.js, with its credit line), else the event's original illustration on a soft
// gradient of the event color. Badge: duration from date_start / date_end (events.json).
// Metadata: seed videos (events.json n_seed_videos) · covering channels (stats.json cov_all_<slug>)
// · date. Numbers are rendered from the JSON and carry their data-src. The title links to #content.

import { illustrationImg } from "./illustrations.js?v=colors1";
import { photoFor, creditLine, applyFocus } from "./photos.js?v=colors1";

const d3 = window.d3;
const DAY = 24 * 3600 * 1000;
const parse = d3.utcParse("%Y-%m-%d");
const fmtInt = d3.format(",");
const fmtDay = d3.utcFormat("%b %-d, %Y");
const fmtDayNoYear = d3.utcFormat("%b %-d");

function span(text, src) {
  const s = document.createElement("span");
  s.textContent = text;
  s.dataset.src = src;
  return s;
}

/** "1 day" / "32 days": days from date_start to date_end, both included. */
export function durationLabel(ev) {
  const days = Math.round((parse(ev.date_end) - parse(ev.date_start)) / DAY) + 1;
  return `${days} day${days === 1 ? "" : "s"}`;
}

function dateLabel(ev) {
  const a = parse(ev.date_start);
  const b = parse(ev.date_end);
  return +a === +b ? fmtDay(a) : `${fmtDayNoYear(a)} – ${fmtDay(b)}`;
}

/** Event's photo entry (complete slot "event-<id>" only) or null. */
export function eventPhoto(ev) {
  return photoFor(`event-${ev.id}`).catch(() => null);
}

/**
 * 16:9 thumbnail of an event: its team photo (with "focus") if the slot is complete, else its
 * original illustration on a soft gradient of the event color. Options: play (hover triangle),
 * badge (duration). Returns { thumb, photo }.
 */
export async function eventThumb(ev, { play = false, badge = false, className = "vthumb" } = {}) {
  const thumb = document.createElement("div");
  thumb.className = className;
  thumb.style.setProperty("--card-color", `var(--c-${ev.color_key})`);
  const photo = await eventPhoto(ev);
  if (photo) {
    thumb.classList.add("has-photo");
    const img = document.createElement("img");
    img.src = `assets/img/photos/${photo.file}`;
    img.alt = photo.alt;                                // the team's alt text, as is
    img.width = 1600;
    img.height = 900;
    img.loading = "lazy";
    img.decoding = "async";
    img.className = "vthumb__photo";
    applyFocus(img, photo);
    img.addEventListener("error", () => {               // broken file: illustration instead
      img.remove();
      const ill = illustrationImg(ev.id, "vthumb__illus");
      if (ill) thumb.prepend(ill);
      thumb.classList.remove("has-photo");
    });
    thumb.appendChild(img);
  } else {
    const ill = illustrationImg(ev.id, "vthumb__illus");
    if (ill) thumb.appendChild(ill);
  }
  if (play) {
    const p = document.createElement("span");
    p.className = "vthumb__play";
    p.setAttribute("aria-hidden", "true");
    p.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/></svg>';
    thumb.appendChild(p);
  }
  if (badge) {
    const b = document.createElement("span");
    b.className = "vthumb__badge";
    b.textContent = durationLabel(ev);
    b.title = "Duration of the event (date_start to date_end, both included)";
    thumb.appendChild(b);
  }
  return { thumb, photo };
}

/** "9,180 videos · 899 channels · Sep 27, 2018" with data-src on each number. */
export function metaLine(ev, stats, className) {
  const meta = document.createElement("p");
  meta.className = className;
  const cov = stats.numbers[`cov_all_${ev.slug}`];
  meta.append(
    span(fmtInt(ev.n_seed_videos), `events.json:${ev.id}.n_seed_videos`), " videos · ",
    span(cov.shown, `stats.json:numbers.cov_all_${ev.slug}`), " channels · ",
    dateLabel(ev),
  );
  return meta;
}

export { dateLabel };

export async function buildEventMedia(events, stats) {
  const root = document.getElementById("event-media");
  if (!root) return;
  const tiles = await Promise.all(events.map((ev) => tile(ev, stats)));
  root.replaceChildren(...tiles);
}

async function tile(ev, stats) {
  const card = document.createElement("article");
  card.className = "vtile";
  card.dataset.event = ev.id;
  card.style.setProperty("--card-color", `var(--c-${ev.color_key})`);

  const { thumb, photo } = await eventThumb(ev, { play: true, badge: true, className: "vtile__thumb vthumb" });
  card.appendChild(thumb);

  // title (the link covers the whole tile) + metadata
  const h = document.createElement("h3");
  h.className = "vtile__title";
  const a = document.createElement("a");
  a.href = "#content";
  a.className = "vtile__link";
  a.textContent = ev.name;
  a.setAttribute("aria-label", `${ev.name}: go to the Content section`);
  h.appendChild(a);
  card.appendChild(h);
  card.appendChild(metaLine(ev, stats, "vtile__meta"));

  if (photo) {
    const credit = creditLine(photo);
    credit.classList.add("vtile__credit");
    card.appendChild(credit);
  }
  return card;
}
