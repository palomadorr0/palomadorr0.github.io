// step-photos.js — Content scrollytelling: next to steps 1, 2, 3 (data-event E02, E08, E12), a small
// rounded card with the event's photo (or its original illustration if the photo slot is incomplete)
// and a one-line credit. The card is added to the step's <div>, after the team's paragraph (the
// paragraph itself is not touched); it appears when the step becomes active (.is-active, set by
// js/charts/content.js). Reduced motion: no transition (CSS).

import { loadJSON } from "./data.js?v=colors1";
import { eventThumb } from "./event-media.js?v=colors1";
import { creditLine } from "./photos.js?v=colors1";

export async function initStepPhotos() {
  const steps = [...document.querySelectorAll("#chart-content .step[data-event]")];
  if (!steps.length) return;
  const events = await loadJSON("events");
  await Promise.all(steps.map(async (step) => {
    const ev = events.find((e) => e.id === step.dataset.event);
    if (!ev) return;
    const card = document.createElement("figure");
    card.className = "step-photo";
    const { thumb, photo } = await eventThumb(ev, { className: "step-photo__thumb vthumb" });
    card.appendChild(thumb);
    if (photo) {
      const c = creditLine(photo, "figcaption");
      c.classList.add("step-photo__credit");
      card.appendChild(c);
    } else {
      card.setAttribute("aria-hidden", "true");                // illustration only: decorative
    }
    step.appendChild(card);
  }));
}
