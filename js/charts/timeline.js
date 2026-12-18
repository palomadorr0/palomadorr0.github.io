// timeline.js — 2018 timeline of the three events + 2×2 typology grid.
// Data: data/events.json (from selected_events.csv).
//   - one-day events (date_start == date_end): a point; longer events: a bar;
//   - faint band behind each event: its collection window (collect_start → collect_end),
//     ±10 weeks around the event (src/events.py), used to sample the category's other videos;
//   - typology: timing (scheduled / short notice) × duration (one-off / long).

import { eventColor, getColors } from "../theme.js?v=colors1";
import { hideTooltip, onceVisible, redrawOnResize, reducedMotion, showTooltip, eventChip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const parseDate = d3.utcParse("%Y-%m-%d");
const fmtDate = d3.utcFormat("%-d %b %Y");
const YEAR = [Date.UTC(2018, 0, 1), Date.UTC(2018, 11, 31)].map((t) => new Date(t));

// field values -> labels (only a change of spelling, no new categories)
const TIMING = { scheduled: "scheduled", short_notice: "short notice" };
const DURATION = { one_off: "one-off", long: "long" };

export async function initTimeline(figure) {
  const events = await loadJSON("events");
  const rows = events.map((ev) => ({
    ev,
    start: parseDate(ev.date_start),
    end: parseDate(ev.date_end),
    cStart: parseDate(ev.collect_start),
    cEnd: parseDate(ev.collect_end),
  }));

  buildTypology(figure.querySelector(".typology"), events);
  figure.querySelector(".caption-full").textContent =
    "Timeline: event date (point) or period (bar), from date_start to date_end; faint band: "
    + "collection window (±10 weeks): period used to sample the category's other videos, from collect_start to collect_end. Grid: timing × duration fields. "
    + "Hover or focus an event for details; its name links to the source of the date. "
    + `Source: selected_events.csv · n = ${events.length} events.`;

  const chart = figure.querySelector(".timeline");
  let drawn = false;
  const draw = (animate) => { render(chart, rows, animate); drawn = true; };
  // first drawing when the figure scrolls into view; later redraws (resize) without animation
  onceVisible(figure, () => draw(!reducedMotion), 0.25);
  redrawOnResize(chart, () => { if (drawn) draw(false); });
}

function tooltipHtml(ev) {
  const dates = ev.date_start === ev.date_end
    ? fmtDate(parseDate(ev.date_start))
    : `${fmtDate(parseDate(ev.date_start))} → ${fmtDate(parseDate(ev.date_end))}`;
  const host = new URL(ev.date_source_url).hostname;
  return `<strong>${ev.name}</strong><br>`
    + `<span class="mono">${dates}</span><br>`
    + `${ev.domain} · ${ev.main_category}<br>`
    + `${TIMING[ev.timing] ?? ev.timing} · ${DURATION[ev.duration] ?? ev.duration}<br>`
    + `<span style="color: var(--text-muted)">Collection window (±10 weeks):</span> `
    + `<span class="mono">${fmtDate(parseDate(ev.collect_start))} → ${fmtDate(parseDate(ev.collect_end))}</span>`
    + `<br><span style="color: var(--text-muted)">(period used to sample the category's other videos)</span><br>`
    + `<span style="color: var(--text-muted)">Seed keywords:</span> ${ev.seed_keywords.join(", ")}<br>`
    + `<span style="color: var(--text-muted)">Date source: ${host} (click the name)</span>`;
}

function render(container, rows, animate) {
  const colors = getColors();
  const width = container.clientWidth;
  const lane = 56;
  const m = { top: 12, right: 16, bottom: 30, left: 16 };
  const height = m.top + rows.length * lane + m.bottom;

  const x = d3.scaleUtc().domain(YEAR).range([m.left, width - m.right]);

  const svg = d3.select(container).selectAll("svg").data([null]).join("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Timeline of 2018 with the three events and their collection windows.");
  svg.selectAll("*").remove();

  // x axis: months of 2018
  const every = width < 480 ? 3 : width < 700 ? 2 : 1;
  const axis = svg.append("g")
    .attr("class", "axis axis--x")
    .attr("transform", `translate(0,${height - m.bottom})`)
    .call(d3.axisBottom(x).ticks(d3.utcMonth.every(every))
      .tickFormat((d, i) => d3.utcFormat(i === 0 ? "%b %Y" : "%b")(d)));

  // one lane per event
  const g = svg.append("g").selectAll("g").data(rows).join("g")
    .attr("class", "timeline-event")
    .attr("transform", (d, i) => `translate(0,${m.top + i * lane})`)
    .attr("tabindex", 0)
    .attr("aria-label", (d) => `${d.ev.name}, ${d.ev.date_start}${d.ev.date_end !== d.ev.date_start ? ` to ${d.ev.date_end}` : ""}`);

  const mid = lane / 2;
  // collection window band
  g.append("rect")
    .attr("x", (d) => x(d.cStart)).attr("width", (d) => Math.max(1, x(d.cEnd) - x(d.cStart)))
    .attr("y", mid - 12).attr("height", 24).attr("rx", 3)
    .attr("fill", (d) => eventColor(d.ev.id)).attr("fill-opacity", 0.12);
  // event: bar if it lasts more than one day, otherwise a point
  g.filter((d) => +d.end > +d.start).append("rect")
    .attr("x", (d) => x(d.start)).attr("width", (d) => Math.max(4, x(d.end) - x(d.start)))
    .attr("y", mid - 6).attr("height", 12).attr("rx", 2)
    .attr("fill", (d) => eventColor(d.ev.id));
  g.filter((d) => +d.end === +d.start).append("circle")
    .attr("cx", (d) => x(d.start)).attr("cy", mid).attr("r", 6)
    .attr("fill", (d) => eventColor(d.ev.id)).attr("stroke", colors.bg).attr("stroke-width", 2);
  // name label, linked to the source of the date (placed on the side with more room)
  g.append("a")
    .attr("href", (d) => d.ev.date_source_url).attr("target", "_blank").attr("rel", "noopener")
    .append("text")
    .attr("class", "timeline-label")
    .attr("y", mid - 16)
    .attr("x", (d) => (x(d.start) > width * 0.6 ? x(d.end) : x(d.start)))
    .attr("text-anchor", (d) => (x(d.start) > width * 0.6 ? "end" : "start"))
    .text((d) => `${d.ev.name} ↗`);

  // tooltip on hover and keyboard focus
  g.on("mousemove", (e, d) => showTooltip(tooltipHtml(d.ev), e.clientX, e.clientY))
    .on("mouseleave", hideTooltip)
    .on("focus", function (e, d) {
      const r = this.getBoundingClientRect();
      showTooltip(tooltipHtml(d.ev), r.left + 8, r.bottom);
    })
    .on("blur", hideTooltip);

  if (!animate) return;
  // 1. the axis line draws from left to right, 2. the events appear one by one
  const domain = axis.select(".domain");
  const len = domain.node().getTotalLength();
  domain.attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
    .transition().duration(700).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0);
  axis.selectAll(".tick").attr("opacity", 0).transition().delay(300).duration(400).attr("opacity", 1);
  g.attr("opacity", 0).transition().delay((d, i) => 800 + i * 350).duration(450).attr("opacity", 1);
}

// 2×2 grid: columns = timing, rows = duration. Empty cells stay empty.
function buildTypology(el, events) {
  const cols = ["scheduled", "short_notice"];
  const rowsKeys = ["one_off", "long"];
  const unknown = events.filter((ev) => !cols.includes(ev.timing) || !rowsKeys.includes(ev.duration));
  if (unknown.length) throw new Error(`typology: unexpected timing/duration for ${unknown.map((e) => e.id)}`);

  const cell = (cls, content = []) => {
    const d = document.createElement("div");
    d.className = cls;
    d.append(...content);
    return d;
  };
  const text = (t) => document.createTextNode(t);
  const items = [cell("typology__corner")];
  for (const c of cols) items.push(cell("typology__head", [text(TIMING[c])]));
  for (const r of rowsKeys) {
    items.push(cell("typology__head typology__head--row", [text(DURATION[r])]));
    for (const c of cols) {
      const inCell = events.filter((ev) => ev.timing === c && ev.duration === r);
      const box = cell("typology__cell", inCell.map(eventChip));
      if (!inCell.length) {
        box.classList.add("typology__cell--empty");
        box.setAttribute("aria-label", "no event");
      }
      items.push(box);
    }
  }
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Typology of the events: timing by duration");
  el.replaceChildren(...items);
}
