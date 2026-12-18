// hero.js — "seismograph": weekly share of each event's main-category uploads
// that are seed videos of the event (data/content_weekly.json, set "seed").
// One line per event, shared time axis and shared y axis starting at 0.

import { eventColor, getColors, eventSymbolPath } from "../theme.js";
import { fillLegend, redrawOnResize, reducedMotion } from "../ui.js";
import { loadJSON } from "../data.js";

const d3 = window.d3;
const parseDate = d3.utcParse("%Y-%m-%d");
const DRAW_MS = 1500;          // duration of each line drawing

export async function initHero(figure) {
  const [content, events] = await Promise.all([
    loadJSON("content_weekly"),
    loadJSON("events"),
  ]);

  // One series per event, in the order of events.json
  const series = events.map((ev) => {
    const c = content.find((x) => x.id === ev.id);
    const points = c.sets.seed.map((d) => ({ week: parseDate(d.week), share: d.share }));
    // the peak is the week whose share equals the exported peak_share
    const peak = points.find((p) => p.share === c.peak_share);
    return { ev, points, peak };
  });

  // legend and caption (numbers taken from the files)
  fillLegend(figure.querySelector(".legend"), events, { shapes: true });
  figure.querySelector(".caption-full").textContent =
    "Each line: weekly share of the uploads in the event's main YouTube category ("
    + events.map((ev) => ev.main_category).join(", ")
    + ") that are seed videos of the event (keyword matches: upper estimates), in %. "
    + "One point per upload week (weeks start on Monday), over the seed window: from 26 weeks before the event to the end of the collection window (keyword-matched videos). "
    + "Source: content_weekly.parquet (set \"seed\") · n = "
    + series.map((s) => `${s.points.length} weeks (${s.ev.id})`).join(", ") + ".";

  const chart = figure.querySelector(".figure__chart");
  let animate = !reducedMotion;                 // animate only the first drawing
  const draw = () => { render(chart, series, animate); animate = false; };
  draw();
  redrawOnResize(chart, draw);
}

function render(container, series, animate) {
  const colors = getColors();
  const width = container.clientWidth;
  // taller on narrow screens so the three peaks (and their labels) stay apart
  const height = width < 600 ? Math.round(width * 0.95) : Math.max(300, Math.min(440, width * 0.45));
  const m = { top: 52, right: 20, bottom: 30, left: 48 };   // top: room for the axis label and peak labels

  const allPoints = series.flatMap((s) => s.points);
  const x = d3.scaleUtc()
    .domain(d3.extent(allPoints, (d) => d.week))
    .range([m.left, width - m.right]);
  const y = d3.scaleLinear()
    .domain([0, d3.max(allPoints, (d) => d.share)]).nice()
    .range([height - m.bottom, m.top]);

  const svg = d3.select(container).selectAll("svg").data([null]).join("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Line chart: weekly share of event videos among the uploads of each event's main category, for the three events.");
  svg.selectAll("*").remove();

  // horizontal grid + y axis (shares shown as %)
  svg.append("g")
    .attr("class", "axis axis--y")
    .attr("transform", `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(".0%")).tickSize(-(width - m.left - m.right)))
    .call((g) => g.select(".domain").remove());
  svg.append("text")
    .attr("class", "axis-label")
    .attr("x", m.left)
    .attr("y", 12)
    .text("% of the main category's weekly uploads");

  // x axis: month ticks, year shown on January and on the first tick
  const every = width < 520 ? 3 : width < 800 ? 2 : 1;
  const ticks = x.ticks(d3.utcMonth.every(every));
  svg.append("g")
    .attr("class", "axis axis--x")
    .attr("transform", `translate(0,${height - m.bottom})`)
    .call(d3.axisBottom(x).tickValues(ticks)
      .tickFormat((d, i) => d3.utcFormat(i === 0 || d.getUTCMonth() === 0 ? "%b %Y" : "%b")(d)));

  // lines (straight segments between weeks: no smoothing)
  const line = d3.line().x((d) => x(d.week)).y((d) => y(d.share)).curve(d3.curveLinear);
  const paths = svg.append("g").selectAll("path").data(series).join("path")
    .attr("fill", "none")
    .attr("stroke", (s) => eventColor(s.ev.id))
    .attr("stroke-width", 2)
    .attr("stroke-linejoin", "round")
    .attr("d", (s) => line(s.points));

  // peak markers: the event's shape (theme.js EVENT_SHAPE), so colour is not the only cue;
  // the event name above each peak, except below 600px where the legend above the chart (same shapes) replaces it
  const labelled = series.filter((s) => s.peak);
  const labels = svg.append("g").selectAll("g").data(labelled).join("g")
    .attr("class", "peak-label")
    .attr("transform", (s) => `translate(${x(s.peak.week)},${y(s.peak.share)})`);
  labels.append("path").attr("d", (s) => eventSymbolPath(s.ev.id, 56)).attr("fill", (s) => eventColor(s.ev.id))
    .attr("stroke", colors.bg).attr("stroke-width", 1.5);
  labels.filter(() => width >= 600).append("text")
    .attr("y", -10)
    .attr("text-anchor", (s) => {
      const px = x(s.peak.week);
      return px < m.left + 80 ? "start" : px > width - m.right - 80 ? "end" : "middle";
    })
    .text((s) => s.ev.name);

  if (!animate) return;

  // draw the lines one after the other, then show the peak labels
  labels.attr("opacity", 0);
  paths.each(function (s, i) {
    const len = this.getTotalLength();
    d3.select(this)
      .attr("stroke-dasharray", `${len} ${len}`)
      .attr("stroke-dashoffset", len)
      .transition().delay(i * DRAW_MS).duration(DRAW_MS).ease(d3.easeLinear)
      .attr("stroke-dashoffset", 0)
      .on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
  });
  labels.transition().delay(series.length * DRAW_MS).duration(400).attr("opacity", 1);
}
