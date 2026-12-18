// styleguide.js — fills styleguide.html. Numbers come from data/events.json
// (stat tiles) or are computed here from the CSS variables (contrast ratios).

import { COLOR_VARS, cssVar } from "./theme.js?v=colors1";
import {
  animateNumber, eventChip, fillLegend, hideTooltip, initReveal, makeTabs, showTooltip,
} from "./ui.js?v=colors1";

// ---------- 1. Color swatches with WCAG contrast ----------
function luminance(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ["--bg", "--surface", "--surface-2", "--border"];
const GRAPHICS_ONLY = ["--placebo"];

const swatches = document.getElementById("swatches");
for (const name of COLOR_VARS) {
  const value = cssVar(name);
  const div = document.createElement("div");
  div.className = "swatch";
  let info = `<strong>${name}</strong>${value}`;
  if (!SURFACES.includes(name)) {
    const need = GRAPHICS_ONLY.includes(name) ? 3 : 4.5;
    for (const bg of ["--bg", "--surface"]) {
      const r = contrast(value, cssVar(bg));
      const ok = r >= need;
      info += `<br>on ${bg}: <span class="${ok ? "pass" : "fail"}">${r.toFixed(2)} : 1 ${ok ? "✓" : "✗"}</span>`;
    }
    info += `<br><span style="color: var(--text-muted)">${GRAPHICS_ONLY.includes(name) ? "graphics only" : "text"}</span>`;
  }
  div.innerHTML = `<div class="swatch__color" style="background: var(${name})"></div><div class="swatch__info">${info}</div>`;
  swatches.appendChild(div);
}

// ---------- 2. Type scale ----------
const TYPE = [
  ["--fs-display", "var(--font-title)", 700],
  ["--fs-2xl", "var(--font-title)", 600],
  ["--fs-xl", "var(--font-title)", 600],
  ["--fs-lg", "var(--font-body)", 600],
  ["--fs-base", "var(--font-body)", 400],
  ["--fs-sm", "var(--font-body)", 400],
  ["--fs-xs", "var(--font-mono)", 400],
];
document.getElementById("type-scale").replaceChildren(...TYPE.map(([size, font, weight]) => {
  const row = document.createElement("div");
  row.className = "type-row";
  row.innerHTML = `<code>${size}</code><span style="font-size: var(${size}); font-family: ${font}; font-weight: ${weight}; line-height: 1.15">Sphinx of black quartz, judge my vow</span>`;
  return row;
}));

// ---------- 3. Components that use data/events.json ----------
const events = await fetch("data/events.json").then((r) => r.json());
const fmt = window.d3.format(",");     // 19409 -> "19,409" (same as story_numbers.csv "shown")

// stat tiles
document.getElementById("stats").replaceChildren(...events.map((ev) => {
  const tile = document.createElement("div");
  tile.className = "stat";
  tile.style.setProperty("--stat-color", `var(--c-${ev.color_key})`);
  tile.innerHTML = `<span class="stat__value" data-src="events.json:${ev.id}.n_seed_videos"></span>
    <span class="stat__label">seed videos · ${ev.name}</span>`;
  animateNumber(tile.querySelector(".stat__value"), ev.n_seed_videos, fmt);
  return tile;
}));

// legend + tooltip on hover
const legend = document.getElementById("legend");
fillLegend(legend, events);
legend.querySelectorAll(".event-chip").forEach((chip, i) => {
  const ev = events[i];
  const html = `<strong>${ev.name}</strong><br>${ev.domain} · ${ev.main_category}<br>
    <span class="mono">${ev.date_start}${ev.date_end !== ev.date_start ? ` → ${ev.date_end}` : ""}</span>`;
  chip.tabIndex = 0;
  chip.addEventListener("mousemove", (e) => showTooltip(html, e.clientX, e.clientY));
  chip.addEventListener("mouseleave", hideTooltip);
  chip.addEventListener("focus", () => {
    const r = chip.getBoundingClientRect();
    showTooltip(html, r.left, r.bottom);
  });
  chip.addEventListener("blur", hideTooltip);
});

// tabs: one per event
const panel = document.getElementById("event-panel");
makeTabs(
  document.getElementById("event-tabs"),
  events.map((ev) => ({ id: ev.id, label: ev.name, colorKey: ev.color_key })),
  (id) => {
    const ev = events.find((e) => e.id === id);
    panel.replaceChildren(eventChip(ev));
    const p = document.createElement("p");
    p.className = "caption";
    p.textContent = `${ev.id} · ${ev.main_category} · ${ev.date_start} · source: data/events.json`;
    panel.appendChild(p);
  },
  "event-panel",
);

// ---------- 4. Reveal ----------
initReveal();
