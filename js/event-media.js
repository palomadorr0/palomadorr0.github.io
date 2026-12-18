// event-media.js — one card per event under the Events timeline (#event-media):
// event chip + a visual slot. The slot is filled by js/photos.js (team photo) and, when there is
// no photo, by the event's original illustration. A card with an empty slot is hidden (CSS).

import { eventChip } from "./ui.js";

export function buildEventMedia(events) {
  const root = document.getElementById("event-media");
  if (!root) return;
  root.replaceChildren(...events.map((ev) => {
    const card = document.createElement("div");
    card.className = "event-media__card";
    card.dataset.event = ev.id;
    card.style.setProperty("--card-color", `var(--c-${ev.color_key})`);
    const visual = document.createElement("div");
    visual.className = "event-media__visual";
    card.append(eventChip(ev), visual);
    return card;
  }));
}
