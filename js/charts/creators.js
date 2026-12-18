// creators.js — covering channels vs control channels (#creators), forest plot.
// Data: data/creators.json, data/events.json.
//
// Main comparison = ../../final/src/footprints.py creator_footprint (footprints_wide.csv creator_*):
//   covering channels vs active main-category controls re-weighted to the covering channels' size quintiles,
//   difference in the change of log(1 + weekly views or uploads), window D or A vs B;
//   95% interval: bootstrap over channels; p: permutation within size quintiles.
// Matched comparison = ../../final/src/run_phase10.py (creator_matching.csv, main == True):
//   propensity-score 1:1 matching (caliper 0.2) on characteristics measured before the event.
// The README ("Key limits" §5) presents the first as the initial comparison and the second as an
// additional check. Values are in % ((exp(x) − 1) × 100), already converted in the JSON.

import { eventColor, getColors } from "../theme.js?v=colors1";
import { hideTooltip, makeTabs, onceVisible, redrawOnResize, reducedMotion, showTooltip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmtPct = (v) => `${d3.format("+.1f")(v)}%`;
const fmtInt = d3.format(",");
const ALPHA = 0.05;                 // significance level of the ADA code (run_phase9.py ALPHA)
const OUTCOME = { views: "Views", videos: "Uploads" };
const WINDOWS = [["D", "During the event"], ["A", "After the event"]];
const DUR = reducedMotion ? 0 : 500;

/** p-values with 3 decimals; the exported value itself when 3 decimals would round it to 0.050 (hiding
 *  which side of 0.05 it is on) or when it is below 0.001 (e.g. 0.0005 would show as 0.001). */
function fmtP(p) {
  const s = p.toFixed(3);
  return (s === "0.050" && p !== ALPHA) || p < 0.001 ? String(p) : s;
}
/** "Holm p = …", or the note of an estimate that is in no Holm family (uploads in D, main comparison). */
const holmText = (v) => (v.p_holm == null ? v.holm_note : `Holm p = ${fmtP(v.p_holm)}`);
const familyText = (f) => `family ${f.id}: ${f.tests}, ${f.registration}; ${f.source}`;
const significant = (v) => v.p_holm != null && v.p_holm < ALPHA;

export async function initCreators(figure) {
  const [creators, events] = await Promise.all([
    loadJSON("creators"),
    loadJSON("events"),
  ]);
  const data = events.map((ev) => ({ ev, c: creators.find((c) => c.id === ev.id) }));
  const outcomes = Object.keys(OUTCOME).filter((o) => data.every((d) => d.c.rows.some((r) => r.outcome === o)));

  // one x scale for every event, window and outcome
  const vals = data.flatMap((d) => d.c.rows.flatMap((r) =>
    [r.main.lo_pct, r.main.hi_pct, r.matched.lo_pct, r.matched.hi_pct, 0]));
  const domain = d3.extent(vals);

  const c0 = data[0].c;
  figure.querySelector("figcaption .caption-full").innerHTML =
    "x = difference between covering channels and control channels in the change of log(1 + weekly views or "
    + "uploads), during (D) or after (A) the event vs the before window B, shown in % ((exp(x) − 1) × 100). "
    + "Main comparison (src/footprints.py, creator_footprint): controls re-weighted to the size quintiles of the "
    + "covering channels; 95% interval: bootstrap over channels; p: permutation within size quintiles. "
    + `Matched comparison (src/run_phase10.py, creator_matching.csv, configuration "${c0.config}"): each covering `
    + "channel matched to a control channel on characteristics measured before the event. "
    + "Holm p: the Holm family used in each tab is given above the chart; the tooltip also shows the other "
    + "available Holm value with its family. Same scale for all events, windows and both tabs. "
    + "Covering channels also uploaded more videos during the period, so higher views of these channels are not "
    + "evidence of a larger audience for the event (README, Key limits 2). "
    + "n = " + data.map((d) => `${fmtInt(d.c.funnel.covering_used)} covering / ${fmtInt(d.c.funnel.control_pool)} `
      + `control channels (${d.ev.name})`).join(", ") + ". Source: data/creators.json "
    + "(footprints_wide.csv, creator_matching.csv, attention_two_levels.csv).";

  const chart = figure.querySelector(".figure__chart");
  const state = { outcome: outcomes[0], grown: reducedMotion };
  let view = null;
  const draw = () => { view = render(chart, data, domain, state); };
  // which Holm family each tab uses (from the exported families, QUESTIONS.md #10)
  const famNote = figure.querySelector(".forest-families");
  const showFamilies = () => {
    const rows = data.flatMap((d) => d.c.rows.filter((r) => r.outcome === state.outcome));
    const fams = (kind) => [...new Map(rows.map((r) => r[kind].holm_family).filter(Boolean)
      .map((f) => [f.id, f])).values()];
    const notes = [...new Set(rows.map((r) => r.main.holm_note).filter(Boolean))];
    famNote.textContent = `${OUTCOME[state.outcome]}: Holm p of the main comparison from `
      + fams("main").map(familyText).join("; ")
      + (notes.length ? `; window D: ${notes.join("; ")}` : "")
      + `. Matched comparison: ${fams("matched").map(familyText).join("; ")}.`;
  };
  makeTabs(figure.querySelector(".tabs"), outcomes.map((o) => ({ id: o, label: OUTCOME[o] })), (id) => {
    state.outcome = id;
    showFamilies();
    if (view) view.update(true);
  }, "creators-plot");
  draw();
  if (!reducedMotion) onceVisible(chart, () => { state.grown = true; view.grow(); }, 0.3);
  redrawOnResize(chart, () => draw());
}

function render(container, data, domain, state) {
  const colors = getColors();
  const width = container.clientWidth;
  const narrow = width < 820;
  const labelW = narrow ? 0 : 190;
  const textW = narrow ? 0 : 320;
  const svgW = width - labelW - textW;
  const rowH = 46;
  const yMain = 15;
  const yMatched = 31;
  const x = d3.scaleLinear().domain(domain).nice().range([8, svgW - 12]);

  container.replaceChildren();
  const root = d3.select(container).append("div").attr("class", "forest");

  const blocks = root.selectAll("div.forest__block").data(WINDOWS).join("div").attr("class", "forest__block");
  blocks.append("h4").attr("class", "forest__window").text(([, label]) => label);

  const rows = blocks.selectAll("div.forest__row")
    .data(([wn]) => data.map((d) => ({ ...d, wn }))).join("div")
    .attr("class", "forest__row" + (narrow ? " forest__row--narrow" : ""));
  rows.append("div").attr("class", "forest__label").append("span")
    .attr("class", (d) => `event-chip event-chip--${d.ev.color_key}`).text((d) => d.ev.name);

  const svg = rows.append("svg").attr("width", svgW).attr("height", rowH).attr("viewBox", `0 0 ${svgW} ${rowH}`)
    .attr("role", "group").attr("aria-label", (d) => `${d.ev.name}, ${Object.fromEntries(WINDOWS)[d.wn].toLowerCase()}: main and matched comparison`);
  svg.append("line").attr("class", "forest__zero").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 0).attr("y2", rowH)
    .attr("stroke", colors.textMuted).attr("stroke-dasharray", "3 3");

  const marks = [["main", yMain], ["matched", yMatched]];
  const g = svg.selectAll("g.forest__mark").data((d) => marks.map(([kind, y]) => ({ ...d, kind, y }))).join("g")
    .attr("class", (d) => `forest__mark forest__mark--${d.kind}`)
    .attr("tabindex", 0).attr("role", "img");
  g.append("line").attr("class", "forest__ci")
    .attr("stroke", (d) => eventColor(d.ev.id)).attr("stroke-width", 2)
    .attr("stroke-dasharray", (d) => (d.kind === "matched" ? "5 3" : null))
    .attr("y1", (d) => d.y).attr("y2", (d) => d.y);
  g.append("path").attr("class", "forest__dot")
    .attr("d", (d) => d3.symbol(d.kind === "main" ? d3.symbolCircle : d3.symbolDiamond, d.kind === "main" ? 110 : 120)())
    .attr("stroke", (d) => eventColor(d.ev.id)).attr("stroke-width", 2);

  const text = rows.append("div").attr("class", "forest__text");
  text.append("p").attr("class", "forest__line forest__line--main");
  text.append("p").attr("class", "forest__line forest__line--matched");

  const tip = (e, d) => {
    const r = row(d);
    const v = r[d.kind];
    const box = e.currentTarget.getBoundingClientRect();
    const fam = v.holm_family ? `<br>(${familyText(v.holm_family)})` : "";
    const other = v.other_holm.map((o) => `<br>other Holm p: ${fmtP(o.p_holm)} (${familyText(o.holm_family)})`).join("");
    const n = d.kind === "main"
      ? `n = ${fmtInt(v.n_covering)} covering, ${fmtInt(v.n_controls)} control channels`
      : `n = ${fmtInt(v.n_matched)} matched pairs (${v.dropped_by_caliper} dropped by the caliper), `
        + `${fmtInt(v.distinct_controls)} distinct controls<br>${v.matching_reading}`;
    showTooltip(`<strong>${d.ev.name}</strong> · ${OUTCOME[state.outcome].toLowerCase()} · `
      + `${d.wn === "D" ? "during" : "after"} the event<br>${d.kind === "main" ? "main comparison" : "matched comparison"}<br>`
      + `<span class="mono">estimate ${fmtPct(v.estimate_pct)}<br>95% interval ${fmtPct(v.lo_pct)} to ${fmtPct(v.hi_pct)}<br>`
      + `p = ${fmtP(v.p)} · ${holmText(v)}${fam}${other}<br>${n}</span>`,
    e.clientX ?? box.right, e.clientY ?? box.top);
  };
  g.on("mousemove", tip).on("focus", tip).on("mouseleave", hideTooltip).on("blur", hideTooltip);

  // axis under each block
  blocks.append("div").attr("class", "forest__row forest__row--axis" + (narrow ? " forest__row--narrow" : ""))
    .each(function () {
      const r = d3.select(this);
      r.append("div").attr("class", "forest__label");
      const ax = r.append("svg").attr("width", svgW).attr("height", 40).attr("viewBox", `0 0 ${svgW} 40`)
        .attr("aria-hidden", "true");
      ax.append("g").attr("class", "axis axis--x").call(d3.axisBottom(x).ticks(narrow ? 5 : 7)
        .tickFormat((v) => (v > 0 ? `+${v}%` : `${v}%`)));
      ax.append("text").attr("class", "axis-label").attr("x", svgW - 12).attr("y", 36).attr("text-anchor", "end")
        .text("covering vs control channels (%)");
    });

  function row(d) {
    return d.c.rows.find((r) => r.outcome === state.outcome && r.window === d.wn);
  }

  function update(animate) {
    const dur = animate ? DUR : 0;
    g.each(function (d) {
      const v = row(d)[d.kind];
      const el = d3.select(this);
      const sig = significant(v);
      el.attr("aria-label", `${d.ev.name}, ${d.kind} comparison, ${OUTCOME[state.outcome]}, `
        + `${d.wn === "D" ? "during" : "after"}: ${fmtPct(v.estimate_pct)}, 95% interval ${fmtPct(v.lo_pct)} to `
        + `${fmtPct(v.hi_pct)}, p = ${fmtP(v.p)}, ${holmText(v)}`);
      const ci = el.select(".forest__ci").interrupt();
      const dot = el.select(".forest__dot").interrupt();
      (dur ? ci.transition().duration(dur) : ci).attr("x1", x(v.lo_pct)).attr("x2", x(v.hi_pct));
      (dur ? dot.transition().duration(dur) : dot)
        .attr("transform", `translate(${x(v.estimate_pct)},${d.y})`)
        .attr("fill", sig ? eventColor(d.ev.id) : colors.surface);
      const check = () => {
        console.assert(Math.abs(x.invert(+ci.attr("x1")) - v.lo_pct) < 1e-9
          && Math.abs(x.invert(+ci.attr("x2")) - v.hi_pct) < 1e-9, `${d.ev.id} ${d.kind}: interval != exported`);
        const tx = +dot.attr("transform").match(/translate\(([^,]+),/)[1];
        console.assert(Math.abs(x.invert(tx) - v.estimate_pct) < 1e-9, `${d.ev.id} ${d.kind}: estimate != exported`);
      };
      const outcome = state.outcome;
      if (dur) setTimeout(() => { if (state.outcome === outcome) check(); }, dur + 50); else check();
    });
    rows.each(function (d) {
      const r = row(d);
      const t = d3.select(this).select(".forest__text");
      for (const kind of ["main", "matched"]) {
        const v = r[kind];
        // estimate and "p = … · Holm p = …" always together (CLAUDE.md §3)
        t.select(`.forest__line--${kind}`).html(
          `<span class="forest__kind">${kind}</span> <strong>${fmtPct(v.estimate_pct)}</strong> `
          + `<span class="forest__p">p = ${fmtP(v.p)}`
          + (v.p_holm == null ? `</span><br><span class="forest__note">${v.holm_note}</span>`
            : ` · ${holmText(v)}</span>`));
      }
    });
  }

  update(false);
  if (!state.grown) g.attr("opacity", 0);           // marks fade in when the chart is first seen

  return {
    update,
    grow() {
      g.transition().delay((d, i) => (i % 6) * 70).duration(400).attr("opacity", 1);
    },
  };
}
