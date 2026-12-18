// validation.js — keyword precision from the manual validation (#limits).
// Data: data/validation.json (validation_precision.csv for E02, E08, E12; validation_agreement.csv;
// stratum labels from ../../final/src/story_figures.py), data/events.json.
// Dots = share of labelled videos judged to be about the event (precision), lines = Wilson 95% intervals,
// x from 0 to 1. One row per stratum, one marker per event (event colour + event shape, so colour is
// not the only cue), "n = labelled" per marker.

import { eventColor, eventSymbolPath, getColors } from "../theme.js?v=colors1";
import { fillLegend, hideTooltip, redrawOnResize, showTooltip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmt2 = d3.format(".2f");

export async function initValidation(figure) {
  const [val, events] = await Promise.all([
    loadJSON("validation"),
    loadJSON("events"),
  ]);
  val.precision.forEach((d) => console.assert(d.wilson_lo <= d.precision && d.precision <= d.wilson_hi,
    `${d.id} ${d.stratum}: precision outside its Wilson interval`));

  // agreement on the shared rows of the final events; the inter-annotator values must be the same
  // whichever annotator-C file is used (validation_agreement.csv has one block per file)
  const scope = "shared rows of the final events";
  const ag = val.agreement.filter((a) => a.scope === scope && !a.measure.startsWith("same-person"));
  const files = [...new Set(ag.map((a) => a.annotator_C_file))];
  const byFile = (f) => ag.filter((a) => a.annotator_C_file === f).map((a) => `${a.measure}=${a.value}`).join("|");
  console.assert(files.every((f) => byFile(f) === byFile(files[0])), "agreement differs between annotator-C files");
  const shown = ag.filter((a) => a.annotator_C_file === files[0]);

  const labelOf = Object.fromEntries(val.strata.map((s) => [s.stratum, s.label]));
  figure.querySelector("figcaption .caption-full").textContent =
    "Precision = share of the manually labelled videos of each stratum judged to be about the event; "
    + "lines: Wilson 95% intervals; n = videos labelled (unlabelled rows left out). Strata: "
    + val.strata.map((s) => `${s.label} (${s.stratum})`).join(", ") + ". "
    + "Labelling (README §5, src/annotation.py): three team members independently checked a random selection of "
    + "videos without knowing which method had selected them (blind annotation files). "
    + `Agreement on the ${shown[0].n_rows} ${scope} labelled by all three (validation_agreement.csv): `
    + shown.map((a) => `${a.measure} = ${fmt2(a.value)}`).join("; ") + ". "
    + "Source: data/validation.json (validation_precision.csv, validation_agreement.csv).";

  fillLegend(figure.querySelector(".legend"), events, { shapes: true });
  const chart = figure.querySelector(".figure__chart");
  const draw = () => render(chart, val, events, labelOf);
  draw();
  redrawOnResize(chart, draw);
}

function render(container, val, events, labelOf) {
  const colors = getColors();
  const width = container.clientWidth;
  const narrow = width < 600;
  const labelW = narrow ? 0 : 230;
  const rowH = narrow ? 92 : 78;
  const top = narrow ? 18 : 0;
  const strata = val.strata.map((s) => s.stratum);
  const m = { left: labelW + 8, right: 70, top: 8, bottom: 40 };
  const height = m.top + strata.length * rowH + m.bottom;
  const x = d3.scaleLinear().domain([0, 1]).range([m.left, width - m.right]);
  const off = (i) => (i - (events.length - 1) / 2) * 18;

  const svg = d3.select(container).selectAll("svg").data([null]).join("svg")
    .attr("width", width).attr("height", height).attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img").attr("aria-label", "Precision of each selection method per event, with Wilson 95% intervals");
  svg.selectAll("*").remove();

  svg.append("g").attr("class", "axis axis--x").attr("transform", `translate(0,${height - m.bottom})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(".1f")))
    .call((g) => g.selectAll(".tick line").clone().attr("y2", -(height - m.bottom - m.top))
      .attr("stroke", colors.border).attr("stroke-dasharray", "2 3"));
  svg.append("text").attr("class", "axis-label").attr("x", width - m.right).attr("y", height - 6)
    .attr("text-anchor", "end")
    .text(narrow ? "precision (0–1)" : "precision (share of labelled videos about the event, 0–1)");

  const row = svg.selectAll("g.val-row").data(strata).join("g").attr("class", "val-row")
    .attr("transform", (s, i) => `translate(0,${m.top + i * rowH + rowH / 2 + top / 2})`);
  row.append("text").attr("class", "cat-event")
    .attr("x", narrow ? m.left : labelW).attr("y", narrow ? -rowH / 2 + 8 : 4)
    .attr("text-anchor", narrow ? "start" : "end").text((s) => labelOf[s]);

  events.forEach((ev, i) => {
    const pts = strata.map((s) => val.precision.find((d) => d.id === ev.id && d.stratum === s));
    const g = row.data(pts).append("g").attr("class", "val-point").attr("transform", `translate(0,${off(i) + top / 2})`)
      .attr("tabindex", 0).attr("role", "img")
      .attr("aria-label", (d) => `${ev.name}, ${labelOf[d.stratum]}: precision ${fmt2(d.precision)}, Wilson 95% `
        + `${fmt2(d.wilson_lo)} to ${fmt2(d.wilson_hi)}, n = ${d.labelled}`);
    g.append("line").attr("x1", (d) => x(d.wilson_lo)).attr("x2", (d) => x(d.wilson_hi))
      .attr("stroke", eventColor(ev.id)).attr("stroke-width", 2);
    g.append("path").attr("class", "val-mark").attr("d", eventSymbolPath(ev.id, 90))
      .attr("transform", (d) => `translate(${x(d.precision)},0)`).attr("data-x", (d) => x(d.precision))
      .attr("fill", eventColor(ev.id)).attr("stroke", colors.surface).attr("stroke-width", 1.5);
    g.append("text").attr("class", "val-n").attr("x", (d) => x(d.wilson_hi) + 6).attr("y", 4)
      .text((d) => `n = ${d.labelled}`);
    const tip = function (e, d) {
      const box = this.getBoundingClientRect();
      showTooltip(`<strong>${ev.name}</strong> · ${labelOf[d.stratum]}<br><span class="mono">precision `
        + `${fmt2(d.precision)}<br>Wilson 95% ${fmt2(d.wilson_lo)} to ${fmt2(d.wilson_hi)}<br>`
        + `${d.labelled} labelled, ${d.unlabelled} unlabelled</span>`, e.clientX ?? box.right, e.clientY ?? box.top);
    };
    g.on("mousemove", tip).on("focus", tip).on("mouseleave", hideTooltip).on("blur", hideTooltip);
    // check: drawn positions = exported values
    g.each(function (d) {
      const c = this.querySelector(".val-mark");
      const l = this.querySelector("line");
      console.assert(Math.abs(x.invert(+c.getAttribute("data-x")) - d.precision) < 1e-9
        && Math.abs(x.invert(+l.getAttribute("x1")) - d.wilson_lo) < 1e-9
        && Math.abs(x.invert(+l.getAttribute("x2")) - d.wilson_hi) < 1e-9, `${d.id} ${d.stratum}: drawn != exported`);
    });
  });
}
