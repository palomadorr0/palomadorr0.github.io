// beeswarm.js — attention footprint at category level: each event vs its placebo dates (#attention).
// Data: data/placebo.json (placebo effects, recomputed with the ADA functions),
//       data/attention.json (estimate, interval, p, Holm p, MDE), data/events.json.
//
// x = change in the main category's share of views vs the before window B, in percent:
// (exp(effect) − 1) × 100 (CLAUDE.md §1.6), already converted in the JSON.
// x is EXACT for every dot: overlapping dots are moved only vertically (deterministic
// "dodge" layout, no force simulation).
// Band behind each row = [mde_pct_down, mde_pct_up] (power_mde.csv): 95% of the placebo
// effects are smaller than this (in absolute value, on the log scale).

import { eventColor, getColors } from "../theme.js?v=final1";
import { eventChip, hideTooltip, onceVisible, redrawOnResize, reducedMotion, showTooltip } from "../ui.js?v=final1";
import { WINDOW_LABEL, getWindow, onWindowChange } from "./window-toggle.js?v=final1";
import { loadJSON } from "../data.js?v=final1";

const d3 = window.d3;
const COUNT_MS = 600;   // fun6 M: time each countdown number stays on screen
const fmtPct = (v) => `${d3.format("+.1f")(v)}%`;
const fmtP = d3.format(".3f");
const PCT = { D: "E_D_pct", A: "E_A_pct" };
const DUR = reducedMotion ? 0 : 600;
const FALL_TOTAL = 1500;        // ms, all placebo dots
const FALL_DUR = 400;

export async function initBeeswarm(figure) {
  const [placebo, attention, events] = await Promise.all([
    loadJSON("placebo"),
    loadJSON("attention"),
    loadJSON("events"),
  ]);

  const rows = events.map((ev) => {
    const pl = placebo.find((p) => p.id === ev.id);
    const att = Object.fromEntries(["D", "A"].map((w) => [w, attention.find((a) => a.id === ev.id && a.window === w)]));
    for (const w of ["D", "A"]) {
      console.assert(pl.placebos.length === pl.n_placebo && att[w].mde.n_placebo === pl.n_placebo
        && att[w].category.n === pl.n_placebo, `${ev.id} ${w}: number of placebo dates differs between files`);
    }
    // order in which the dots fall in: by date
    const placebos = [...pl.placebos].sort((a, b) => d3.ascending(a.date, b.date));
    return { ev, placebos, att, n: pl.n_placebo };
  });

  figure.querySelector(".caption-full").textContent =
    "Each grey dot is a placebo date: a week with no selected event, at which the same metric is computed for "
    + "the same category with the same window lengths. Placebo dates are all Mondays whose before-to-after window "
    + "is usable (inside the analysis period, outside the known data artifact) and does not overlap the windows "
    + "of the selected events of the same category (src/footprints.py placebo_anchors, src/run_phase5.py excl_windows). "
    + "x = change in the main category's share of weekly views vs the before window, in % ((exp(x) − 1) × 100), "
    + "same scale for all rows; dots only moved vertically to avoid overlap. "
    + "Shaded band = chance zone [mde_pct_down, mde_pct_up]. Event dot: estimate; horizontal line: 95% "
    + "placebo-calibrated interval; p = permutation p-value; Holm p = Holm-corrected over the 3 events × 2 windows. "
    + "n = " + rows.map((r) => `${r.n} placebo dates (${r.ev.name})`).join(", ") + ". "
    + "Sources: data/placebo.json (recomputed with src.footprints, checked against footprints_wide.csv), "
    + "data/attention.json (attention_two_levels.csv, power_mde.csv).";

  // one x scale for every row and both windows (CLAUDE.md §4: same scale when compared)
  const all = rows.flatMap((r) => [
    ...r.placebos.flatMap((p) => [p.E_D_pct, p.E_A_pct]),
    ...["D", "A"].flatMap((w) => [r.att[w].category.ci_lo_pct, r.att[w].category.ci_hi_pct,
      r.att[w].mde.mde_pct_down, r.att[w].mde.mde_pct_up, r.att[w].mde.observed_pct]),
  ]);
  const domain = d3.extent(all);

  const chart = figure.querySelector(".figure__chart");
  const button = figure.querySelector(".beeswarm-reveal");
  // without motion there is nothing to wait for: the dots are drawn in place at once
  const state = { win: getWindow(), entered: reducedMotion, revealed: false };
  let view = null;
  const draw = () => { view = render(chart, rows, domain, state); };

  // fun6 M: a 3-2-1 countdown over the chart (COUNT_MS per number) before the event dots appear.
  // Reduced motion: no countdown. state.revealed is set at the first click, so a second click
  // (or Enter / Space) during the countdown does nothing. The button keeps focus: aria-disabled
  // instead of disabled.
  const stage = document.createElement("div");
  stage.className = "beeswarm-stage";
  chart.before(stage);
  stage.appendChild(chart);
  const overlay = document.createElement("div");
  overlay.className = "beeswarm-countdown";
  overlay.setAttribute("aria-hidden", "true");
  overlay.hidden = true;
  stage.appendChild(overlay);

  const finish = () => {
    overlay.hidden = true;
    button.textContent = "Events shown";
    view.reveal(!reducedMotion);
  };
  button.addEventListener("click", () => {
    if (state.revealed) return;
    state.revealed = true;
    button.setAttribute("aria-disabled", "true");
    if (reducedMotion) { finish(); return; }
    let n = 3;
    const show = () => {
      overlay.hidden = false;
      overlay.innerHTML = "";
      const num = document.createElement("span");
      num.className = "beeswarm-countdown__num";
      num.textContent = String(n);
      overlay.appendChild(num);
    };
    show();
    const timer = setInterval(() => {
      n -= 1;
      if (n === 0) { clearInterval(timer); finish(); return; }
      show();
    }, COUNT_MS);
  });
  onWindowChange((w) => { state.win = w; if (view) view.update(true); });

  draw();
  if (!reducedMotion) onceVisible(figure, () => { state.entered = true; view.fall(true); }, 0.2);
  redrawOnResize(chart, () => draw());
}

// ---------------------------------------------------------------- layout
/** Symmetric beeswarm "dodge": x never changes; each dot takes the free y closest to 0. */
function dodge(xs, r, pad = 0.75) {
  const d = 2 * r + pad;
  const ys = new Array(xs.length);
  const order = d3.range(xs.length).sort((a, b) => xs[a] - xs[b] || a - b);
  const placed = [];
  for (const i of order) {
    const near = placed.filter((j) => Math.abs(xs[j] - xs[i]) < d);
    const cands = [0];
    for (const j of near) {
      const dy = Math.sqrt(d * d - (xs[j] - xs[i]) ** 2);
      cands.push(ys[j] + dy, ys[j] - dy);
    }
    cands.sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
    ys[i] = cands.find((c) => near.every((j) => (xs[j] - xs[i]) ** 2 + (ys[j] - c) ** 2 >= d * d - 1e-6));
    placed.push(i);
  }
  return ys;
}

// ---------------------------------------------------------------- render
function render(container, rows, domain, state) {
  const colors = getColors();
  const width = container.clientWidth;
  const narrow = width < 600;
  const labelW = narrow ? 0 : 200;
  const svgW = width - labelW;
  const m = { left: 10, right: 16 };
  const r = narrow ? 3 : 4;
  const R = narrow ? 6 : 8;                 // event dot
  const labelSpace = 52;                    // above the swarm: event label

  const x = d3.scaleLinear().domain(domain).nice().range([m.left, svgW - m.right]);

  // dodge for both windows, so the row height does not jump when the window changes
  const lay = rows.map((row) => {
    const out = {};
    for (const w of ["D", "A"]) {
      const xs = row.placebos.map((p) => x(p[PCT[w]]));
      out[w] = { xs, ys: dodge(xs, r) };
    }
    const half = d3.max(["D", "A"], (w) => d3.max(out[w].ys, Math.abs)) + r;
    return { ...out, half: Math.max(half, R + 2) };
  });

  container.replaceChildren();
  const wrap = d3.select(container).append("div").attr("class", "beeswarm");
  const rowDivs = wrap.selectAll("div.beeswarm__row").data(rows).join("div")
    .attr("class", "beeswarm__row" + (narrow ? " beeswarm__row--narrow" : ""));
  rowDivs.append("div").attr("class", "beeswarm__label").each(function (d) { this.appendChild(eventChip(d.ev)); });

  const svgs = rowDivs.append("svg")
    .attr("width", svgW)
    .attr("height", (d, i) => labelSpace + 2 * lay[i].half + 6)
    .attr("viewBox", (d, i) => `0 0 ${svgW} ${labelSpace + 2 * lay[i].half + 6}`)
    .attr("role", "img")
    .attr("aria-label", (d) => `${d.ev.name}: ${d.n} placebo dates and the event, change in category view share`);

  const cy = (i) => labelSpace + lay[i].half + 3;

  const groups = svgs.append("g").each(function (row, i) {
    const g = d3.select(this);
    const top = labelSpace;
    const bottom = labelSpace + 2 * lay[i].half + 6;
    // chance zone
    g.append("rect").attr("class", "chance-band")
      .attr("y", top).attr("height", bottom - top).attr("fill", colors.placebo).attr("opacity", 0.28);
    // 0 line
    g.append("line").attr("class", "zero-line").attr("x1", x(0)).attr("x2", x(0))
      .attr("y1", top - 4).attr("y2", bottom).attr("stroke", colors.textMuted).attr("stroke-dasharray", "3 3");
    // placebo dots
    g.append("g").attr("class", "placebo-dots").selectAll("circle").data(row.placebos).join("circle")
      .attr("r", r).attr("fill", colors.placebo).attr("stroke", colors.surface).attr("stroke-width", 0.5)
      .attr("opacity", state.entered ? 1 : 0)
      .on("mousemove", (e, p) => showTooltip(
        `<strong>Placebo date</strong> · ${row.ev.main_category}<br>`
        + `<span class="mono">week of ${p.date}<br>${WINDOW_LABEL[state.win]}: ${fmtPct(p[PCT[state.win]])}</span>`,
        e.clientX, e.clientY))
      .on("mouseleave", hideTooltip);
    // event: interval, leader, dot, label (hidden until "Reveal the events")
    const ev = g.append("g").attr("class", "event-mark")
      .attr("opacity", state.revealed ? 1 : 0).attr("visibility", state.revealed ? "visible" : "hidden")
      .attr("tabindex", state.revealed ? 0 : -1).attr("role", "img");
    ev.append("line").attr("class", "event-ci").attr("stroke", eventColor(row.ev.id)).attr("stroke-width", 2);
    ev.append("line").attr("class", "event-leader").attr("stroke", colors.textMuted).attr("stroke-width", 1);
    ev.append("circle").attr("class", "event-dot").attr("r", R)
      .attr("fill", eventColor(row.ev.id)).attr("stroke", "#fff").attr("stroke-width", 2);
    const t = ev.append("text").attr("class", "event-value").attr("text-anchor", "middle");
    t.append("tspan").attr("class", "event-value__pct").attr("dy", 0).attr("fill", eventColor(row.ev.id));
    t.append("tspan").attr("class", "event-value__p").attr("dy", 15);
    const tip = (e) => {
      const a = row.att[state.win];
      const box = e.currentTarget.getBoundingClientRect();
      showTooltip(eventTip(row, a, state.win), e.clientX ?? box.right, e.clientY ?? box.top);
    };
    ev.on("mousemove", tip).on("focus", tip).on("mouseleave", hideTooltip).on("blur", hideTooltip);
  });

  // shared x axis below the rows
  const axisRow = wrap.append("div").attr("class", "beeswarm__row beeswarm__row--axis" + (narrow ? " beeswarm__row--narrow" : ""));
  axisRow.append("div").attr("class", "beeswarm__label");
  const axSvg = axisRow.append("svg").attr("width", svgW).attr("height", 44).attr("viewBox", `0 0 ${svgW} 44`)
    .attr("aria-hidden", "true");
  axSvg.append("g").attr("class", "axis axis--x").attr("transform", "translate(0,4)")
    .call(d3.axisBottom(x).ticks(narrow ? 5 : 9).tickFormat((v) => (v > 0 ? `+${v}%` : `${v}%`)));
  axSvg.append("text").attr("class", "axis-label").attr("x", svgW - m.right).attr("y", 40).attr("text-anchor", "end")
    .text(narrow ? "change vs before the event (%)" : "change in the main category's share of views vs before the event (%)");

  // ---------------------------------------------------------------- positions for a window
  function place(animate) {
    const w = state.win;
    const dur = animate ? DUR : 0;
    groups.each(function (row, i) {
      const g = d3.select(this);
      const a = row.att[w];
      const band = g.select(".chance-band");
      tr(band, dur).attr("x", x(a.mde.mde_pct_down)).attr("width", x(a.mde.mde_pct_up) - x(a.mde.mde_pct_down));
      tr(g.selectAll(".placebo-dots circle"), dur)
        .attr("cx", (p, k) => lay[i][w].xs[k]).attr("cy", (p, k) => cy(i) + lay[i][w].ys[k])
        .attr("opacity", state.entered ? 1 : 0);        // a switch during the fall-in ends it cleanly

      const ex = x(a.mde.observed_pct);
      const lx = Math.max(m.left + 95, Math.min(svgW - m.right - 95, ex));
      const ev = g.select(".event-mark")
        .attr("aria-label", `${row.ev.name}, ${WINDOW_LABEL[w]}: ${fmtPct(a.category.estimate_pct)}, 95% interval `
          + `${fmtPct(a.category.ci_lo_pct)} to ${fmtPct(a.category.ci_hi_pct)}, p = ${fmtP(a.category.p_perm)}, `
          + `Holm p = ${fmtP(a.category.p_holm)}`);
      tr(ev.select(".event-ci"), dur).attr("x1", x(a.category.ci_lo_pct)).attr("x2", x(a.category.ci_hi_pct))
        .attr("y1", cy(i)).attr("y2", cy(i));
      tr(ev.select(".event-dot"), dur).attr("cx", ex).attr("cy", cy(i));
      tr(ev.select(".event-leader"), dur).attr("x1", lx).attr("x2", ex).attr("y1", 42).attr("y2", cy(i) - R);
      ev.select(".event-value").attr("x", lx).attr("y", 22);
      ev.selectAll(".event-value tspan").attr("x", lx);
      ev.select(".event-value__pct").text(fmtPct(a.mde.observed_pct));
      // p and Holm p always together (CLAUDE.md §3)
      ev.select(".event-value__p").text(`p = ${fmtP(a.category.p_perm)} · Holm p = ${fmtP(a.category.p_holm)}`);

      // checks once the transition has ended (or now)
      const check = () => {
        const bx = +band.attr("x");
        const bw = +band.attr("width");
        console.assert(Math.abs(x.invert(bx) - a.mde.mde_pct_down) < 1e-9
          && Math.abs(x.invert(bx + bw) - a.mde.mde_pct_up) < 1e-9,
          `${row.ev.id} ${w}: band edges != exported mde_pct_down / mde_pct_up`);
        console.assert(Math.abs(x.invert(+ev.select(".event-dot").attr("cx")) - a.mde.observed_pct) < 1e-9,
          `${row.ev.id} ${w}: event dot x != exported observed_pct`);
        console.assert(g.selectAll(".placebo-dots circle").size() === row.n,
          `${row.ev.id}: number of dots != n_placebo`);
        g.selectAll(".placebo-dots circle").each(function (p) {
          console.assert(Math.abs(x.invert(+this.getAttribute("cx")) - p[PCT[w]]) < 1e-9,
            `${row.ev.id} ${w}: placebo dot x moved (${p.date})`);
        });
      };
      if (dur) setTimeout(() => { if (state.win === w) check(); }, dur + 50); else check();
    });
  }

  place(false);

  return {
    update: (animate) => place(animate),
    fall(animate) {
      const maxN = d3.max(rows, (row) => row.n);
      const step = (FALL_TOTAL - FALL_DUR) / maxN;
      groups.each(function (row, i) {
        const dots = d3.select(this).selectAll(".placebo-dots circle");
        if (!animate) { dots.attr("opacity", 1); return; }
        dots.attr("opacity", 0).attr("cy", (p, k) => cy(i) + lay[i][state.win].ys[k] - 40)
          .transition().delay((p, k) => k * step).duration(FALL_DUR).ease(d3.easeCubicOut)
          .attr("opacity", 1).attr("cy", (p, k) => cy(i) + lay[i][state.win].ys[k]);
      });
    },
    reveal(animate) {
      const marks = wrap.selectAll(".event-mark").attr("visibility", "visible").attr("tabindex", 0);
      if (!animate) { marks.attr("opacity", 1); return; }
      marks.attr("opacity", 1);
      marks.select(".event-dot").attr("r", 0)
        .transition().delay((d, i) => i * 250).duration(450).ease(d3.easeBackOut).attr("r", R);
      marks.selectAll(".event-ci, .event-leader, .event-value").attr("opacity", 0)
        .transition().delay((d, i) => 300 + i * 250).duration(400).attr("opacity", 1);
    },
  };
}

// apply attributes now (duration 0) or through a transition
function tr(sel, dur) {
  sel.interrupt();
  return dur ? sel.transition().duration(dur) : sel;
}

function eventTip(row, a, w) {
  const c = a.category;
  return `<strong>${row.ev.name}</strong> · ${WINDOW_LABEL[w]}<br>`
    + "change in category view share vs before<br>"
    + `<span class="mono">estimate ${fmtPct(c.estimate_pct)}<br>`
    + `95% interval ${fmtPct(c.ci_lo_pct)} to ${fmtPct(c.ci_hi_pct)} (${c.ci_type})<br>`
    + `p = ${fmtP(c.p_perm)} (permutation) · Holm p = ${fmtP(c.p_holm)}<br>`
    + `n = ${c.n} ${c.n_meaning}</span>`;
}
