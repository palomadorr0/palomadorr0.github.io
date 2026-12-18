// matrix.js — all footprints at a glance (#profiles): rows = events, columns = footprints.
// Data: data/content_weekly.json, data/stats.json (shown values), data/attention.json (category and
// covering-channel views), data/creators.json (uploads after the event, main comparison),
// data/profiles.json (creator_result), data/events.json.
//
// Marker: filled = Holm p < 0.05; ring = p < 0.05 but Holm p ≥ 0.05; empty = p ≥ 0.05.
// Holm families: category view share = run_phase5.py, 3 events × {D, A}, pre-registered;
// covering channels' views = family 2 (run_phase9.py, post-hoc); creator uploads in A = family 1
// (run_phase5.py, pre-registered). Content is descriptive (no test, no marker).

import { hideTooltip, onceVisible, reducedMotion, showTooltip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const ALPHA = 0.05;
const fmtPct = (v) => `${d3.format("+.1f")(v)}%`;
const fmtP = (p) => {
  const s = p.toFixed(3);
  return (s === "0.050" && p !== ALPHA) || p < 0.001 ? String(p) : s;
};

export const CATEGORY_FAMILY = "Holm over 3 events × {D, A}, category view share, pre-registered (run_phase5.py)";

export function marker(p, pHolm) {
  if (pHolm != null && pHolm < ALPHA) return "holm";
  if (p < ALPHA) return "raw";
  return "none";
}

export async function initMatrix(figure) {
  const [content, stats, attention, creators, profiles, events] = await Promise.all([
    "content_weekly", "stats", "attention", "creators", "profiles", "events",
  ].map(loadJSON));

  const COLS = [
    { key: "content", label: "Content", sub: "peak × usual share", href: "#content" },
    { key: "catD", label: "Category views", sub: "during (D)", href: "#chart-beeswarm" },
    { key: "catA", label: "Category views", sub: "after (A)", href: "#chart-beeswarm" },
    { key: "chD", label: "Covering channels' views", sub: "during (D)", href: "#chart-creators" },
    { key: "chA", label: "Covering channels' views", sub: "after (A)", href: "#chart-creators" },
    { key: "creator", label: "Creator result", sub: "pre-registered: uploads after (A)", href: "#chart-creators" },
  ];

  const rows = events.map((ev) => {
    const c = content.find((x) => x.id === ev.id);
    const att = (w) => attention.find((a) => a.id === ev.id && a.window === w);
    const cr = creators.find((x) => x.id === ev.id).rows.find((r) => r.outcome === "videos" && r.window === "A").main;
    const prof = profiles.events.find((x) => x.id === ev.id);
    const ratioShown = stats.numbers[`content_ratio_${ev.slug}`].shown;
    const est = (e, family) => ({
      value: fmtPct(e.estimate_pct), mark: marker(e.p_perm ?? e.p, e.p_holm),
      tip: `estimate ${fmtPct(e.estimate_pct)}<br>95% interval ${fmtPct(e.ci_lo_pct ?? e.lo_pct)} to `
        + `${fmtPct(e.ci_hi_pct ?? e.hi_pct)}<br>p = ${fmtP(e.p_perm ?? e.p)} · Holm p = ${fmtP(e.p_holm)}<br>${family}`,
      raw: e,
    });
    return {
      ev,
      cells: {
        content: {
          value: `×${ratioShown}`,
          sub: c.return_censored ? `still above after ${c.weeks_observed_after_peak} weeks`
            : `back in ${c.weeks_to_return} weeks`,
          mark: null,
          tip: `peak share ${stats.numbers[`content_peak_${ev.slug}`].shown}% of the category's uploads, ×${ratioShown} its usual share<br>`
            + (c.return_censored ? `not back to usual within the ${c.weeks_observed_after_peak} weeks observed after the peak`
              : `back to usual ${c.weeks_to_return} weeks after the peak`) + "<br>descriptive: no test",
          raw: c,
        },
        catD: est(att("D").category, CATEGORY_FAMILY),
        catA: est(att("A").category, CATEGORY_FAMILY),
        chD: est(att("D").channel, "Holm family 2: 3 events × {D, A}, covering channels' views, post-hoc (run_phase9.py)"),
        chA: est(att("A").channel, "Holm family 2: 3 events × {D, A}, covering channels' views, post-hoc (run_phase9.py)"),
        creator: {
          ...est(cr, `Holm family ${cr.holm_family.id}: ${cr.holm_family.tests}, ${cr.holm_family.registration}`),
          sub: prof.creator_result,
        },
      },
    };
  });

  figure.querySelector("figcaption .caption-full").textContent =
    "Content: peak weekly share of event videos in × the usual share, and weeks until it is back to usual "
    + "(or weeks observed while still above). Category views: change in the main category's share of views vs before "
    + "(placebo-calibrated, n placebo dates). Covering channels' views: covering channels vs control channels "
    + "(main comparison). Creator result: the pre-registered creator test (uploads of covering channels after the "
    + "event, main comparison), result as in profiles.csv. Holm families: category views = 3 events × {D, A}, "
    + "pre-registered; covering channels' views = 3 events × {D, A}, post-hoc; creator uploads in A = "
    + "3 events × {uploads, views} in A, pre-registered. Hover or focus a cell for the interval and p-values. "
    + "Sources: data/content_weekly.json, data/attention.json, data/creators.json, data/profiles.json.";

  const chart = figure.querySelector(".figure__chart");
  chart.replaceChildren();
  d3.select(chart).append("p").attr("class", "matrix-wrap__hint").attr("aria-hidden", "true")
    .text("Scroll the table sideways to see all columns →");
  // scrollable region: focusable so it can be scrolled with the keyboard
  const wrap = d3.select(chart).append("div").attr("class", "matrix-wrap")
    .attr("tabindex", 0).attr("role", "region").attr("aria-label", "Footprint matrix (scrollable table)");
  const table = wrap.append("table").attr("class", "matrix");
  const thead = table.append("thead").append("tr");
  thead.append("th").attr("scope", "col").attr("class", "matrix__corner").text("Event");
  COLS.forEach((col) => {
    const th = thead.append("th").attr("scope", "col");
    th.append("span").attr("class", "matrix__col").text(col.label);
    th.append("span").attr("class", "matrix__sub").text(col.sub);
  });
  const tr = table.append("tbody").selectAll("tr").data(rows).join("tr").attr("class", "matrix__row");
  tr.append("th").attr("scope", "row").append("span")
    .attr("class", (d) => `event-chip event-chip--${d.ev.color_key}`).text((d) => d.ev.name);
  COLS.forEach((col) => {
    const td = tr.append("td").attr("class", "matrix__cell").attr("tabindex", 0)
      .attr("data-col", col.key);
    td.each(function (d) {
      const cell = d.cells[col.key];
      const el = d3.select(this);
      const line = el.append("div").attr("class", "matrix__value");
      if (cell.mark) {
        line.append("span").attr("class", `matrix-marker${cell.mark === "none" ? "" : ` matrix-marker--${cell.mark}`}`)
          .attr("role", "img").attr("aria-label", {
            holm: "significant after Holm", raw: "p < 0.05 but not after Holm", none: "not significant" }[cell.mark]);
      }
      line.append("span").attr("class", "mono").text(cell.value);
      if (cell.sub) el.append("div").attr("class", "matrix__subvalue mono").text(cell.sub);
      el.append("a").attr("class", "matrix__link").attr("href", col.href).text("see chart ↑");
      const show = (e) => {
        const box = this.getBoundingClientRect();
        showTooltip(`<strong>${d.ev.name}</strong> · ${col.label} ${col.sub}<br><span class="mono">${cell.tip}</span>`,
          e.clientX ?? box.right, e.clientY ?? box.bottom);
      };
      el.on("mousemove", show).on("focus", show).on("mouseleave", hideTooltip).on("blur", hideTooltip);
    });
  });

  // rows fade in one by one when the matrix scrolls into view
  if (!reducedMotion) {
    tr.style("opacity", 0).style("transform", "translateY(8px)");
    onceVisible(chart, () => {
      tr.transition().delay((d, i) => i * 220).duration(450)
        .style("opacity", 1).style("transform", "translateY(0px)");
    }, 0.3);
  }
}
