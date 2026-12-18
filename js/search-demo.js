// search-demo.js — opening sequence of #hero: a generic YouTube-style search bar (no logo) types
// each label; while it types, a dropdown lists the event's SEED KEYWORDS (events.json, the real
// keywords used to find the videos, not YouTube suggestions); then the result line
// (a YouTube-style row: thumbnail, event name, "9,180 videos · 899 channels · date") appears. The result lines are static HTML with data-src (events.json
// n_seed_videos, checked by tools/check_numbers.py); this module only reveals them.
// Reduced motion: no typing, no dropdown, all result lines shown at once (final state).

import { reducedMotion } from "./ui.js?v=final1";
import { loadJSON } from "./data.js?v=final1";
import { eventThumb, dateLabel } from "./event-media.js?v=final1";
import { creditLine } from "./photos.js?v=final1";

const TYPE_MS = 75;
const PAUSE_MS = 1100;
const MAX_SUGGEST = 3;          // the dropdown must fit in the space reserved under the bar
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAGNIFIER = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5 L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export async function initSearchDemo() {
  const root = document.querySelector(".search-demo");
  if (!root) return;
  const query = root.querySelector(".search-demo__query");
  const suggest = root.querySelector(".yt-search__suggest");
  const items = [...root.querySelectorAll(".search-demo__results li")];

  let events = [];
  try {
    events = await loadJSON("events");
    await fillRows(items, events);
    root.querySelector("#cap-search").textContent =
      "Each result row: thumbnail = the event's photo (credited under the row) or its original illustration; "
      + "badge = duration of the event (date_start to date_end, both included); channels = covering channels "
      + "(at least one seed video during the event window D, all categories; stats.json cov_all_<event>). "
      + "Videos = seed videos of each event: videos whose title, tags or description match one of the event's seed "
      + "keywords, uploaded in its selection window [t0 − 2, t_end + 2] weeks, all categories "
      + "(events.json n_seed_videos = selected_events.csv n_seed_videos_window). Keyword matches are upper "
      + "estimates (manual precision below 1, see Limits). The typed text is a label, not the exact query. "
      + "The dropdown lists the event's seed keywords (events.json), not real YouTube suggestions: "
      + events.map((ev) => `${ev.name}: ${ev.seed_keywords.map((k) => `"${k}"`).join(", ")}`).join("; ")
      + ". The search bar is a generic drawing; it is not linked to YouTube.";
  } catch (err) {
    console.error("search-demo", err);
  }

  if (reducedMotion) {
    root.classList.add("search-demo--static");
    query.textContent = items.at(-1).dataset.query;
    return;
  }
  root.classList.add("search-demo--animated");
  await sleep(600);
  for (const li of items) {
    const ev = events.find((e) => e.id === li.dataset.event);
    const text = li.dataset.query;
    query.textContent = "";
    fillSuggest(suggest, ev ? ev.seed_keywords.slice(0, MAX_SUGGEST) : []);
    for (const ch of text) {
      query.textContent += ch;
      if (query.textContent.length === 2 && suggest.children.length) root.classList.add("is-suggesting");
      await sleep(TYPE_MS);
    }
    await sleep(500);
    root.classList.remove("is-suggesting");
    li.classList.add("is-shown");
    await sleep(PAUSE_MS);
  }
  root.classList.add("is-done");
}

/** Thumbnail (photo or illustration, duration badge), date and photo credit of each result row. */
async function fillRows(items, events) {
  await Promise.all(items.map(async (li) => {
    const ev = events.find((e) => e.id === li.dataset.event);
    if (!ev) return;
    const { thumb, photo } = await eventThumb(ev, { badge: true, className: "yt-row__thumb vthumb" });
    li.querySelector(".yt-row__thumb").replaceWith(thumb);
    li.querySelector(".yt-row__date").textContent = ` · ${dateLabel(ev)}`;
    if (photo) {
      const c = creditLine(photo);
      c.classList.add("yt-row__credit");
      li.querySelector(".yt-row__body").appendChild(c);
    }
  }));
}

function fillSuggest(ul, keywords) {
  ul.replaceChildren(...keywords.map((k) => {
    const li = document.createElement("li");
    li.innerHTML = MAGNIFIER;
    li.append(k);
    return li;
  }));
}
