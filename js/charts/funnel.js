// funnel.js — which channels that covered each event enter the creator comparison (#creators).
// Data: data/creators.json ("funnel", from footprints_wide.csv), data/events.json.
//
// How the counts relate (../../final/src/footprints.py, creator_panel / creator_footprint):
//   cov_all = channels with ≥ 1 seed video uploaded in window D (any channel category)
//   present = channels with rows in the main category's channel-week panel (analysed weeks)
//   panel   = all channels of the channel-week panel; present ⊂ panel
//   covering_main_category            = |cov_all ∩ present|
//   covering_other_channel_category   = |(cov_all − present) ∩ panel|
//   covering_absent_from_panel        = |cov_all − panel|
//     => all categories = main category + other channel category + absent from panel
//   covering_used = main-category covering channels with every week of B, D, A present
//     => covering_used = covering_main_category − covering_dropped_incomplete_weeks
//   control_pool: a separate set (main-category channels, complete weeks, ≥ 1 upload in D,
//   no seed video in the seed window), shown as a count, not as a step of the funnel.

import { eventColor, getColors } from "../theme.js?v=colors1";
import { eventChip, onceVisible, redrawOnResize, reducedMotion } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmtInt = d3.format(",");

export async function initFunnel(figure) {
  const [creators, events] = await Promise.all([
    loadJSON("creators"),
    loadJSON("events"),
  ]);

  const items = events.map((ev) => {
    const f = creators.find((c) => c.id === ev.id).funnel;
    const step1 = f.covering_main_category + f.covering_other_channel_category + f.covering_absent_from_panel
      === f.covering_channels_all_categories;
    const step2 = f.covering_main_category - f.covering_dropped_incomplete_weeks === f.covering_used;
    console.assert(step1, `${ev.id}: main + other channel category + absent from panel != all categories`);
    console.assert(step2, `${ev.id}: main category − incomplete weeks != used`);
    return { ev, f, adds: step1 && step2 };
  });

  figure.querySelector(".caption-full").textContent =
    "Covering channels: channels with at least one seed (keyword-matched) video uploaded during the event "
    + "window D, in any channel category. Left out: channels found in the channel-week panel but not in the "
    + "event's main category over the analysed weeks (other channel category), channels absent from the panel, "
    + "and main-category channels with at least one missing week in the before, during or after windows "
    + "(incomplete weeks). Control channels (separate set, not part of the funnel): main-category channels with "
    + "complete weeks, at least one upload in D and no seed video in the seed window. "
    + "Bars: same scale for the three events. Definitions: src/footprints.py (creator_panel, creator_footprint). "
    + "Source: data/creators.json (footprints_wide.csv).";

  const chart = figure.querySelector(".figure__chart");
  const max = d3.max(items, (d) => d.f.covering_channels_all_categories);
  let shown = reducedMotion;
  render(chart, items, max, shown);
  if (!reducedMotion) {
    onceVisible(chart, () => {
      shown = true;
      d3.select(chart).selectAll(".funnel__seg").transition().duration(900).delay((d, i) => (i % 6) * 60)
        .ease(d3.easeCubicOut).style("width", (d) => d.w);
    }, 0.3);
  }
  redrawOnResize(chart, () => render(chart, items, max, shown));
}

function render(container, items, max, shown) {
  const colors = getColors();
  const pct = (n) => `${(n / max) * 100}%`;
  container.replaceChildren();
  const wrap = d3.select(container).append("div").attr("class", "funnels");

  items.forEach(({ ev, f, adds }) => {
    const col = wrap.append("div").attr("class", "funnel");
    col.node().appendChild(eventChip(ev));
    const steps = adds
      ? [
        { label: "posted a seed video during the event (any channel category)", n: f.covering_channels_all_categories,
          segs: [["kept", f.covering_main_category],
            ["other channel category", f.covering_other_channel_category],
            ["absent from channel panel", f.covering_absent_from_panel]] },
        { label: "in the event's main category", n: f.covering_main_category,
          segs: [["kept", f.covering_used], ["incomplete weeks", f.covering_dropped_incomplete_weeks]] },
        { label: "used in the comparison", n: f.covering_used, segs: [["kept", f.covering_used]] },
      ]
      // fallback (counts do not add up): separate bars, no funnel
      : Object.entries(f).filter(([k]) => k !== "control_pool")
        .map(([k, n]) => ({ label: k.replaceAll("_", " "), n, segs: [["kept", n]] }));

    steps.forEach((st) => {
      const row = col.append("div").attr("class", "funnel__step");
      const head = row.append("div").attr("class", "funnel__head");
      head.append("span").attr("class", "funnel__label").text(st.label);
      head.append("span").attr("class", "funnel__count").text(fmtInt(st.n));
      const bar = row.append("div").attr("class", "funnel__bar")
        .attr("role", "img")
        .attr("aria-label", `${st.label}: ${fmtInt(st.n)} channels`
          + st.segs.filter(([k]) => k !== "kept").map(([k, n]) => `, of which ${fmtInt(n)} ${k}`).join(""));
      bar.selectAll("div").data(st.segs.map(([k, n], i) => ({
        k, n, w: pct(n), fill: k === "kept" ? eventColor(ev.id) : d3.interpolateRgb(colors.placebo, colors.border)(i === 1 ? 0 : 0.5),
      }))).join("div")
        .attr("class", (d) => `funnel__seg${d.k === "kept" ? "" : " funnel__seg--drop"}`)
        .style("background", (d) => d.fill)
        .style("width", (d) => (shown ? d.w : "0%"));
      const drops = st.segs.filter(([k]) => k !== "kept");
      if (drops.length) {
        row.append("ul").attr("class", "funnel__drops").selectAll("li").data(drops).join("li")
          .html(([k, n], i) => `<span class="funnel__swatch" style="background:${
            d3.interpolateRgb(colors.placebo, colors.border)(i === 0 ? 0 : 0.5)}"></span>− ${fmtInt(n)} ${k}`);
      }
    });
    col.append("p").attr("class", "funnel__controls")
      .text(`compared with ${fmtInt(f.control_pool)} control channels`);
  });
}
