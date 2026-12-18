// words.js — word clouds of the co-occurring words of each event (#topics, above the topics chart).
// Data: data/words.json (expansion_terms_<event>.csv: rows with kept == True and
// is_seed_term == False, top 40 by z; exported by tools/export_data.py, checked by
// tools/check_numbers.py), data/events.json.
//
// Font size is proportional to z (linear from 0, same scale for the three events).
// Position and orientation carry no information. The layout (d3-cloud, d3.layout.cloud)
// uses a fixed random seed, so it is the same on every load for a given layout size.
// If a word does not fit, the whole cloud is laid out again smaller: no word is ever dropped.

import { eventColor, cssVar } from "../theme.js?v=colors1";
import { makeTabs, showTooltip, hideTooltip, redrawOnResize, reducedMotion } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmtZ = d3.format(".2f");
const fmtInt = d3.format(",");
const SEED = 2018;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// two fixed layout sizes (wide / phone), each with its largest font size in px
const LAYOUTS = { wide: { w: 880, h: 380, maxFont: 56 }, narrow: { w: 340, h: 440, maxFont: 34 } };

/** Small seeded pseudo-random generator (mulberry32): same sequence on every load. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function initWords(figure) {
  if (!d3?.layout?.cloud) throw new Error("d3-cloud did not load");
  const [words, events] = await Promise.all([loadJSON("words"), loadJSON("events")]);
  const font = cssVar("--font-title");
  try {
    await document.fonts?.load(`600 32px ${font}`);           // measure with the real font
  } catch { /* fallback font: layout still valid */ }

  const zMax = d3.max(Object.values(words), (w) => d3.max(w.terms, (t) => t.z));

  figure.querySelector(".caption-full").textContent =
    "Top 40 co-occurring words of each event, from expansion_terms_<event>.csv (phase 4 keyword expansion, "
    + "src/text_expansion.py): rows with kept == True (z at or above the event's threshold); the event's seed "
    + "keywords are excluded (rows with is_seed_term == True: "
    + events.map((ev) => `${words[ev.id].n_seed_terms_excluded} (${ev.id})`).join(", ") + "). "
    + "z = weighted log-odds score with an informative Dirichlet prior (Monroe, Colaresi & Quinn 2008), from the "
    + "ADA code: document counts of words in "
    + [...new Set(events.map((ev) => words[ev.id].text_run))].join(" / ")
    + ", seed videos of the event window vs a sample of main-category videos of the same weeks; the prior is "
    + "the background word counts. Font size proportional to z, from 0, same scale for the three events; "
    + "position and orientation carry no information (d3-cloud layout, fixed random seed). "
    + "Hover a word for z, seed_docs (seed videos containing it) and neg_docs (sampled main-category videos "
    + "containing it). Source: data/words.json · n = "
    + events.map((ev) => `${words[ev.id].n_shown} of ${fmtInt(words[ev.id].kept_terms_total)} kept terms (${ev.id})`)
      .join(", ")
    + "; the CSV lists the " + events.map((ev) => `${words[ev.id].n_rows}`).join(" / ")
    + " highest-z terms of each event (E02 / E08 / E12).";

  const chartEl = figure.querySelector(".words-chart");
  const table = figure.querySelector(".words-table tbody");
  const cache = new Map();
  let current = events[0].id;

  const draw = (animate) => {
    const ev = events.find((e) => e.id === current);
    const kind = chartEl.clientWidth < 600 ? "narrow" : "wide";
    const key = `${current}-${kind}`;
    const go = (placed) => render(chartEl, ev, placed, LAYOUTS[kind], font, animate);
    if (cache.has(key)) go(cache.get(key));
    else layout(words[current].terms, LAYOUTS[kind], zMax, font).then((placed) => {
      cache.set(key, placed);
      go(placed);
    });
    fillTable(table, words[current].terms);
  };

  makeTabs(
    figure.querySelector(".tabs"),
    events.map((ev) => ({ id: ev.id, label: ev.name, colorKey: ev.color_key })),
    (id) => { current = id; draw(true); },
    "words-chart",
  );
  redrawOnResize(chartEl, () => draw(false));
}

/** d3-cloud layout of all the terms; smaller fonts until every word fits. */
async function layout(terms, L, zMax, font) {
  for (let k = 1; k >= 0.4; k -= 0.1) {
    const size = d3.scaleLinear().domain([0, zMax]).range([0, L.maxFont * k]);
    const placed = await new Promise((resolve) => {
      d3.layout.cloud()
        .size([L.w, L.h])
        .words(terms.map((t) => ({ ...t, text: t.term, size: size(t.z) })))
        .padding(3)
        .rotate(0)
        .font(font)
        .fontWeight(600)
        .fontSize((d) => d.size)
        .spiral("archimedean")
        .random(seeded(SEED))
        .on("end", resolve)
        .start();
    });
    if (placed.length === terms.length) return placed;
  }
  throw new Error("word cloud: not all words fit");
}

function render(container, ev, placed, L, font, animate) {
  const color = eventColor(ev.id);
  container.replaceChildren();
  const svg = d3.select(container).append("svg")
    .attr("viewBox", `0 0 ${L.w} ${L.h}`)
    .attr("width", "100%")
    .attr("role", "img")
    .attr("aria-label", `Word cloud of ${ev.name}: ${placed.length} words, the largest is "${placed[0]?.text}". `
      + "The same words are listed in the table below.");
  const g = svg.append("g").attr("transform", `translate(${L.w / 2},${L.h / 2})`);
  const text = g.selectAll("text").data(placed).join("text")
    .attr("class", "words__word")
    .attr("text-anchor", "middle")
    .attr("transform", (d) => `translate(${d.x},${d.y})`)
    .attr("font-family", font)
    .attr("font-weight", 600)
    .attr("font-size", (d) => d.size)
    .attr("fill", color)
    .text((d) => d.text)
    .on("pointerenter pointermove", (e, d) => showTooltip(
      `<strong>${esc(d.term)}</strong><br>z = ${fmtZ(d.z)}<br>seed_docs = ${fmtInt(d.seed_docs)}`
      + `<br>neg_docs = ${fmtInt(d.neg_docs)}`, e.clientX, e.clientY))
    .on("pointerleave", hideTooltip);
  if (animate && !reducedMotion) {
    text.attr("opacity", 0).transition().duration(500).delay((d, i) => i * 15).attr("opacity", 1);
  }
}

function fillTable(tbody, terms) {
  tbody.replaceChildren(...terms.map((t) => {
    const tr = document.createElement("tr");
    for (const v of [t.term, fmtZ(t.z), fmtInt(t.seed_docs), fmtInt(t.neg_docs)]) {
      const td = document.createElement("td");
      td.textContent = v;
      tr.appendChild(td);
    }
    return tr;
  }));
}
