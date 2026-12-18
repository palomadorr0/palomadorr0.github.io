// event-media.js — the three events as "video tiles" under the Events timeline (#event-media).
// Thumbnail (16:9): the team photo of the event if its slot in assets/img/photos/photos.json is
// complete (js/photos.js, with its credit line), else the event's original illustration on a soft
// gradient of the event color. Badge: duration from date_start / date_end (events.json).
// Metadata: seed videos (events.json n_seed_videos) · covering channels (stats.json cov_all_<slug>)
// · date. Numbers are rendered from the JSON and carry their data-src. The title links to #content.

import { illustrationImg } from "./illustrations.js?v=fun2e";
import { photoFor, creditLine } from "./photos.js?v=fun2e";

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

  // thumbnail
  const thumb = document.createElement("div");
  thumb.className = "vtile__thumb";
  const photo = await photoFor(`event-${ev.id}`).catch(() => null);
  if (photo) {
    const img = document.createElement("img");
    img.src = `assets/img/photos/${photo.file}`;
    img.alt = photo.alt;
    img.width = 1600;
    img.height = 900;
    img.loading = "lazy";
    img.decoding = "async";
    img.className = "vtile__photo";
    thumb.appendChild(img);
  } else {
    const ill = illustrationImg(ev.id, "vtile__illus");
    if (ill) thumb.appendChild(ill);
  }
  const play = document.createElement("span");
  play.className = "vtile__play";
  play.setAttribute("aria-hidden", "true");
  play.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/></svg>';
  const badge = document.createElement("span");
  badge.className = "vtile__badge";
  badge.textContent = durationLabel(ev);
  badge.title = "Duration of the event (date_start to date_end, both included)";
  thumb.append(play, badge);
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

  const meta = document.createElement("p");
  meta.className = "vtile__meta";
  const cov = stats.numbers[`cov_all_${ev.slug}`];
  meta.append(
    span(fmtInt(ev.n_seed_videos), `events.json:${ev.id}.n_seed_videos`), " videos · ",
    span(cov.shown, `stats.json:numbers.cov_all_${ev.slug}`), " channels · ",
    dateLabel(ev),
  );
  card.appendChild(meta);

  if (photo) {
    const credit = creditLine(photo);
    credit.classList.add("vtile__credit");
    card.appendChild(credit);
  }
  return card;
}
