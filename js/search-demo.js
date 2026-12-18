// search-demo.js — opening sequence of #hero: a generic search bar types each label, then its
// result line ("9,180 videos found") appears. The result lines are static HTML with data-src
// (events.json n_seed_videos, checked by tools/check_numbers.py); this module only reveals them.
// Reduced motion: no typing, all result lines shown at once (final state).

import { reducedMotion } from "./ui.js?v=fun2a";
import { loadJSON } from "./data.js?v=fun2a";

const TYPE_MS = 70;
const PAUSE_MS = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function initSearchDemo() {
  const root = document.querySelector(".search-demo");
  if (!root) return;
  const query = root.querySelector(".search-demo__query");
  const items = [...root.querySelectorAll(".search-demo__results li")];

  // caption (facts from events.json)
  loadJSON("events").then((events) => {
    root.querySelector("#cap-search").textContent =
      "Videos found = seed videos of each event: videos whose title or tags match one of the event's seed "
      + "keywords, uploaded in its selection window [t0 − 2, t_end + 2] weeks, all categories "
      + "(events.json n_seed_videos = selected_events.csv n_seed_videos_window). Keyword matches are upper "
      + "estimates (manual precision below 1, see Limits). The typed text is a label, not the exact query; "
      + "the seed keywords are: "
      + events.map((ev) => `${ev.name}: ${ev.seed_keywords.map((k) => `"${k}"`).join(", ")}`).join("; ") + ".";
  }).catch((err) => console.error("search-demo", err));

  if (reducedMotion) {
    root.classList.add("search-demo--static");
    query.textContent = items.at(-1).querySelector(".search-demo__q").textContent;
    return;
  }
  root.classList.add("search-demo--animated");
  await sleep(500);
  for (const li of items) {
    const text = li.querySelector(".search-demo__q").textContent;
    query.textContent = "";
    for (const ch of text) {
      query.textContent += ch;
      await sleep(TYPE_MS);
    }
    await sleep(250);
    li.classList.add("is-shown");
    await sleep(PAUSE_MS);
  }
  root.classList.add("is-done");
}
