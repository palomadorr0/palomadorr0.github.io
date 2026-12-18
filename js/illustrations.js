// illustrations.js — original line drawings made for this site (assets/illustrations/*.svg),
// one per event. Each file can be deleted or replaced by the team: a missing file is simply
// not shown (the <img> removes itself on error).

export const ILLUSTRATION = {
  E02: "assets/illustrations/e02-gavel-columns.svg",
  E08: "assets/illustrations/e08-football-goal.svg",
  E12: "assets/illustrations/e12-hat-horse.svg",
};

/** Decorative <img> of an event's illustration (alt="": the event name is always next to it). */
export function illustrationImg(id, className) {
  const src = ILLUSTRATION[id];
  if (!src) return null;
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = className;
  img.width = 240;
  img.height = 148;
  img.loading = "lazy";
  img.decoding = "async";
  img.addEventListener("error", () => img.remove());
  return img;
}

/** Events section: illustration in each event card that has no team photo. */
export function fillEventIllustrations() {
  document.querySelectorAll("#event-media .event-media__card").forEach((card) => {
    const visual = card.querySelector(".event-media__visual");
    if (visual.childElementCount) return;                     // a team photo is there
    const img = illustrationImg(card.dataset.event, "illus illus--card");
    if (img) visual.appendChild(img);
  });
}

/** Small icon placed before an event chip (cards). */
export function chipIcon(id) {
  return illustrationImg(id, "illus illus--chip");
}
