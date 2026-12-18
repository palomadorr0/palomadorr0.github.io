// window-toggle.js — the shared "During the event / After the event" control of #attention.
// It drives both figures of the section (js/charts/beeswarm.js and js/charts/gauge.js).
//
// Windows, as defined in ../../final/src/footprints.py (windows(), upload weeks, Mondays):
//   B (before) = t0 − 10 … t0 − 3 weeks
//   D (during) = t0 … t_end + 1 week
//   A (after)  = t_end + 2 … t_end + 1 + L weeks
// L (after-window length) per event comes from data/placebo.json.

import { makeTabs } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const bus = new EventTarget();
let current = "D";

/** The selected window: "D" or "A". */
export function getWindow() {
  return current;
}

/** Call cb(window) each time the reader switches window. */
export function onWindowChange(cb) {
  bus.addEventListener("change", () => cb(current));
}

export const WINDOW_LABEL = { D: "during the event", A: "after the event" };

export async function initWindowToggle(container) {
  const [placebo, events] = await Promise.all([
    loadJSON("placebo"),
    loadJSON("events"),
  ]);

  const tabs = container.querySelector(".tabs");
  makeTabs(
    tabs,
    [{ id: "D", label: "During the event" }, { id: "A", label: "After the event" }],
    (id) => {
      if (id === current) return;
      current = id;
      bus.dispatchEvent(new Event("change"));
    },
  );
  tabs.querySelectorAll("[role=tab]").forEach((b) => b.setAttribute("aria-controls", "chart-beeswarm chart-gauge"));

  const L = events.map((ev) => `${placebo.find((p) => p.id === ev.id).L} weeks for ${ev.name}`).join(", ");
  container.querySelector(".caption-full").textContent =
    "Windows in upload weeks (src/footprints.py, windows()), t0 = the event's start week, t_end = its end week. "
    + "During (D): t0 to t_end + 1. After (A): t_end + 2 to t_end + 1 + L, with L = " + L
    + " (after-window length from the weekly seed counts, data/placebo.json). "
    + "Both are compared with the before window B: t0 − 10 to t0 − 3. Both figures below follow this switch.";
}
