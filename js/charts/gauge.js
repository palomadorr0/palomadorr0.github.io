// gauge.js — detectability dials, one per event (#attention).
// Data: data/attention.json ("mde": power_mde.csv; "category": attention_two_levels.csv), data/events.json.
//
// Dial = change in the main category's share of views vs the before window, in %.
// Grey central arc = undetectable zone [mde_pct_down, mde_pct_up]; red outer arcs = detectable.
// Needle = observed_pct. Same scale for the 3 dials and both windows: symmetric around 0,
// up to the largest exported |value| rounded up to a multiple of 5.

import { eventColor, getColors } from "../theme.js?v=colors1";
import { eventChip, onceVisible, redrawOnResize, reducedMotion } from "../ui.js?v=colors1";
import { WINDOW_LABEL, getWindow, onWindowChange } from "./window-toggle.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmtPct = (v) => `${d3.format("+.1f")(v)}%`;
const fmtP = d3.format(".3f");
const DUR = reducedMotion ? 0 : 900;

export async function initGauge(figure) {
  const [attention, events] = await Promise.all([
    loadJSON("attention"),
    loadJSON("events"),
  ]);
  const rows = events.map((ev) => ({
    ev,
    att: Object.fromEntries(["D", "A"].map((w) => [w, attention.find((a) => a.id === ev.id && a.window === w)])),
  }));
  const vals = rows.flatMap((r) => ["D", "A"].flatMap((w) =>
    [r.att[w].mde.mde_pct_up, r.att[w].mde.mde_pct_down, r.att[w].mde.observed_pct]));
  const M = Math.ceil(d3.max(vals, Math.abs) / 5) * 5;

  figure.querySelector(".caption-full").textContent =
    "Minimum detectable effect (MDE): the smallest change of the category's view share that the placebo test "
    + "could call significant (p < 0.05): q95 = 95th percentile of the absolute placebo effects on the log scale, "
    + "shown in % as (exp(q95) − 1) × 100 upwards and (exp(−q95) − 1) × 100 downwards "
    + "(src/run_phase9.py, mde_table). Grey arc = undetectable zone between these two values; red arcs = detectable; "
    + "needle = observed change (estimate). Same scale for the three dials and both windows. "
    + "p = permutation p-value, Holm p = Holm-corrected. "
    + "n = " + rows.map((r) => `${r.att.D.mde.n_placebo} placebo dates (${r.ev.name})`).join(", ") + ". "
    + "Source: data/attention.json (power_mde.csv, attention_two_levels.csv).";

  const chart = figure.querySelector(".figure__chart");
  // without motion the needles are drawn at their value at once
  const state = { win: getWindow(), shown: reducedMotion };
  let view = null;
  const draw = () => { view = render(chart, rows, M, state); };
  draw();
  if (!reducedMotion) onceVisible(chart, () => { state.shown = true; view.update(true, true); }, 0.4);
  onWindowChange((w) => { state.win = w; view.update(!reducedMotion && state.shown, false); });
  redrawOnResize(chart, () => draw());
}

function render(container, rows, M, state) {
  const colors = getColors();
  container.replaceChildren();
  const wrap = d3.select(container).append("div").attr("class", "gauges");
  const cards = wrap.selectAll("div.gauge").data(rows).join("div").attr("class", "gauge");
  cards.append("div").attr("class", "gauge__head").each(function (d) { this.appendChild(eventChip(d.ev)); });

  const cardW = cards.node().clientWidth;
  const w = Math.min(cardW, 300);
  const R = w / 2 - 44;                     // room for the tick labels
  const thick = Math.max(14, R * 0.16);
  const h = R + 44;
  const cx = w / 2;
  const cy = R + 26;
  const ang = (v) => (v / M) * (Math.PI / 2);   // 0 at the top, -M left, +M right
  const arc = d3.arc().innerRadius(R - thick).outerRadius(R);

  const svg = cards.append("svg").attr("width", w).attr("height", h).attr("viewBox", `0 0 ${w} ${h}`)
    .attr("role", "img");
  const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);

  // arcs: detectable (left), undetectable (centre), detectable (right)
  g.append("path").attr("class", "gauge-arc gauge-arc--down").attr("fill", colors.chartSignal).attr("opacity", 0.35);
  g.append("path").attr("class", "gauge-arc gauge-arc--zone").attr("fill", colors.placebo);
  g.append("path").attr("class", "gauge-arc gauge-arc--up").attr("fill", colors.chartSignal).attr("opacity", 0.35);

  // ticks
  const ticks = d3.range(-M, M + 1e-9, M / 2);
  const tk = g.append("g").attr("class", "axis gauge-ticks");
  tk.selectAll("line").data(ticks).join("line")
    .attr("x1", (v) => Math.sin(ang(v)) * (R + 2)).attr("y1", (v) => -Math.cos(ang(v)) * (R + 2))
    .attr("x2", (v) => Math.sin(ang(v)) * (R + 7)).attr("y2", (v) => -Math.cos(ang(v)) * (R + 7))
    .attr("stroke", colors.textMuted);
  tk.selectAll("text").data(ticks).join("text")
    .attr("x", (v) => Math.sin(ang(v)) * (R + 12)).attr("y", (v) => -Math.cos(ang(v)) * (R + 12) + 4)
    .attr("text-anchor", (v) => (v < 0 ? "end" : v > 0 ? "start" : "middle"))
    .text((v) => (v > 0 ? `+${v}%` : `${v}%`));

  // needle (drawn pointing up, rotated)
  const needle = g.append("g").attr("class", "gauge-needle");
  needle.append("line").attr("x1", 0).attr("y1", 6).attr("x2", 0).attr("y2", -(R - thick / 2))
    .attr("stroke", (d) => eventColor(d.ev.id)).attr("stroke-width", 3).attr("stroke-linecap", "round");
  g.append("circle").attr("r", 6).attr("fill", (d) => eventColor(d.ev.id))
    .attr("stroke", colors.surface).attr("stroke-width", 2);

  const lines = cards.append("p").attr("class", "gauge__lines");
  lines.append("span").attr("class", "gauge__needed");
  lines.append("span").attr("class", "gauge__moved");
  lines.append("span").attr("class", "gauge__p");

  // current drawn values, per card (to tween from)
  const cur = rows.map(() => ({ down: 0, up: 0, obs: 0 }));

  function setArcs(sel, v) {
    sel.select(".gauge-arc--down").attr("d", arc({ startAngle: ang(-M), endAngle: ang(v.down) }));
    sel.select(".gauge-arc--zone").attr("d", arc({ startAngle: ang(v.down), endAngle: ang(v.up) }))
      .property("__angles", [ang(v.down), ang(v.up)]);
    sel.select(".gauge-arc--up").attr("d", arc({ startAngle: ang(v.up), endAngle: ang(M) }));
  }
  const rot = (v) => `rotate(${(v / M) * 90})`;

  function update(animate, fromZero) {
    const win = state.win;
    cards.each(function (row, i) {
      const card = d3.select(this);
      const a = row.att[win];
      const target = { down: a.mde.mde_pct_down, up: a.mde.mde_pct_up, obs: a.mde.observed_pct };
      console.assert(Math.abs(target.obs) <= M && Math.abs(target.down) <= M && target.up <= M,
        `${row.ev.id} ${win}: value outside the dial scale`);
      card.select(".gauge__needed").text(`needed > ${fmtPct(target.up)} or < ${fmtPct(target.down)}`);
      card.select(".gauge__moved").text(`moved ${fmtPct(target.obs)}`);
      card.select(".gauge__p").text(`p = ${fmtP(a.category.p_perm)} · Holm p = ${fmtP(a.category.p_holm)}`);
      card.select("svg").attr("aria-label", `${row.ev.name}, ${WINDOW_LABEL[win]}: undetectable between `
        + `${fmtPct(target.down)} and ${fmtPct(target.up)}; observed ${fmtPct(target.obs)}; `
        + `p = ${fmtP(a.category.p_perm)}, Holm p = ${fmtP(a.category.p_holm)}`);

      const svgG = card.select("svg > g");
      const nd = card.select(".gauge-needle");
      svgG.interrupt();
      nd.interrupt();
      const from = fromZero ? { ...cur[i], obs: 0 } : { ...cur[i] };
      if (!animate) {
        setArcs(svgG, target);
        nd.attr("transform", state.shown || !fromZero ? rot(target.obs) : rot(0));
        cur[i] = target;
      } else {
        const zoneFrom = fromZero ? target : from;          // on entry only the needle moves
        const iz = d3.interpolateObject({ down: zoneFrom.down, up: zoneFrom.up }, { down: target.down, up: target.up });
        svgG.transition().duration(DUR).ease(d3.easeCubicInOut)
          .tween("arcs", () => (t) => setArcs(svgG, iz(t)));
        nd.attr("transform", rot(from.obs)).transition().duration(DUR).ease(d3.easeCubicOut)
          .attrTween("transform", () => (t) => rot(d3.interpolateNumber(from.obs, target.obs)(t)));
        cur[i] = target;
      }
      // check: the drawn zone's angles, converted back to %, equal the exported MDE values
      const check = () => {
        const [a0, a1] = svgG.select(".gauge-arc--zone").property("__angles");
        const inv = (t) => (t / (Math.PI / 2)) * M;
        console.assert(Math.abs(inv(a0) - a.mde.mde_pct_down) < 1e-9 && Math.abs(inv(a1) - a.mde.mde_pct_up) < 1e-9,
          `${row.ev.id} ${win}: gauge zone != exported mde_pct_down / mde_pct_up`);
      };
      if (animate) setTimeout(() => { if (state.win === win) check(); }, DUR + 50); else check();
    });
  }

  // before the dial is seen: zone drawn, needle at 0 (it moves to the value when visible)
  update(false, !state.shown);
  return { update };
}
