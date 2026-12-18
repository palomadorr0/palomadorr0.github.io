// categories.js — "In which YouTube categories are event videos posted?"
// One horizontal 100% stacked bar per event, from data/categories.json
// (top 6 categories + "Other"). The event's main category is in the event color,
// the other categories in greys. Percent = n_videos / total of the event.

import { eventColor, getColors } from "../theme.js?v=colors1";
import { hideTooltip, onceVisible, redrawOnResize, reducedMotion, showTooltip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmtInt = d3.format(",");
const fmtPct = d3.format(".0%");
const fmtPct1 = d3.format(".1%");

export async function initCategories(figure) {
  const [cats, events] = await Promise.all([
    loadJSON("categories"),
    loadJSON("events"),
  ]);

  // one row per event; main category first, then the others as exported, "Other" last
  const rows = events.map((ev) => {
    const c = cats.find((x) => x.id === ev.id);
    const sum = d3.sum(c.categories, (d) => d.n_videos);
    console.assert(sum === c.total, `${ev.id}: categories do not add up to total`);
    const main = c.categories.filter((d) => d.category === ev.main_category);
    const rest = c.categories.filter((d) => d.category !== ev.main_category && d.category !== "Other");
    const other = c.categories.filter((d) => d.category === "Other");
    let x0 = 0;
    const segs = [...main, ...rest, ...other].map((d) => {
      const seg = { ...d, share: d.n_videos / c.total, x0, isMain: d.category === ev.main_category };
      x0 += seg.share;
      return seg;
    });
    return { ev, total: c.total, segs };
  });

  figure.querySelector(".caption-full").textContent =
    "Keyword-matched (seed) videos of each event by YouTube category: top 6 categories + Other, "
    + "as a share of the event's total. Counts over the full seed window (from 26 weeks before the "
    + "event to the end of the collection window), not only the selection window of the headline counts. "
    + "Main category of the event in its color, other categories in grey. Hover for counts. "
    + "Source: event_video_labels.parquet (source = seed) · n = "
    + rows.map((r) => `${fmtInt(r.total)} videos (${r.ev.id})`).join(", ") + ".";

  const chart = figure.querySelector(".figure__chart");
  let drawn = false;
  const draw = (animate) => { render(chart, rows, animate); drawn = true; };
  onceVisible(figure, () => draw(!reducedMotion), 0.25);
  redrawOnResize(chart, () => { if (drawn) draw(false); });
}

function render(container, rows, animate) {
  const colors = getColors();
  const width = container.clientWidth;
  const narrow = width < 600;
  const labelW = narrow ? 0 : 190;               // event names left of the bars (above them when narrow)
  const barH = 34;
  const gap = narrow ? 44 : 22;
  const m = { top: narrow ? 20 : 4, right: 4, bottom: 4, left: labelW };
  const height = m.top + rows.length * (barH + gap) - gap + m.bottom;

  const x = d3.scaleLinear().domain([0, 1]).range([m.left, width - m.right]);
  // greys between --border and --text-muted for the non-main categories (darkest = Other)
  const grey = d3.interpolateRgb(colors.textMuted, colors.border);

  const svg = d3.select(container).selectAll("svg").data([null]).join("svg")
    .attr("viewBox", `0 0 ${width} ${height}`).attr("width", width).attr("height", height)
    .attr("role", "img")
    .attr("aria-label", "Stacked bars: share of each event's seed videos by YouTube category.");
  svg.selectAll("*").remove();

  const row = svg.selectAll("g.cat-row").data(rows).join("g").attr("class", "cat-row")
    .attr("transform", (d, i) => `translate(0,${m.top + i * (barH + gap)})`);

  row.append("text").attr("class", "cat-event")
    .attr("x", narrow ? 0 : labelW - 12).attr("y", narrow ? -8 : barH / 2 + 4)
    .attr("text-anchor", narrow ? "start" : "end")
    .text((d) => d.ev.name);

  const seg = row.selectAll("g.seg").data((d) => d.segs.map((s, i, all) => ({
    ...s, ev: d.ev, total: d.total,
    fill: s.isMain ? eventColor(d.ev.id) : grey(all.length > 2 ? (i - 1) / (all.length - 2) : 0.5),
  }))).join("g").attr("class", "seg");

  const rect = seg.append("rect")
    .attr("x", (d) => x(d.x0)).attr("y", 0).attr("height", barH)
    .attr("width", (d) => Math.max(0, x(d.x0 + d.share) - x(d.x0) - 1))
    .attr("fill", (d) => d.fill);

  // direct label when the segment is wide enough: name + % (or only %)
  seg.each(function (d) {
    const wpx = x(d.x0 + d.share) - x(d.x0);
    const dark = luminance(d.fill) > 0.18;        // light fill -> dark text (keeps WCAG contrast)
    const txt = wpx > 150 ? `${d.category} ${fmtPct(d.share)}` : wpx > 34 ? fmtPct(d.share) : "";
    if (!txt) return;
    d3.select(this).append("text").attr("class", "seg-label")
      .attr("x", x(d.x0) + 6).attr("y", barH / 2 + 4)
      .attr("fill", dark ? colors.bg : colors.text)
      .text(txt);
  });

  seg.on("mousemove", (e, d) => showTooltip(
    `<strong>${d.category}</strong>${d.isMain ? " (main category)" : ""}<br>${d.ev.name}<br>`
    + `<span class="mono">${fmtInt(d.n_videos)} of ${fmtInt(d.total)} videos · ${fmtPct1(d.share)}</span>`,
    e.clientX, e.clientY))
    .on("mouseleave", hideTooltip);

  if (animate) {
    rect.attr("width", 0).attr("x", m.left)
      .transition().duration(700).delay((d, i) => i * 60)
      .attr("x", (d) => x(d.x0))
      .attr("width", (d) => Math.max(0, x(d.x0 + d.share) - x(d.x0) - 1));
    seg.selectAll(".seg-label").attr("opacity", 0).transition().delay(900).duration(300).attr("opacity", 1);
  }
}

// WCAG relative luminance of a CSS color
function luminance(color) {
  const { r, g, b } = d3.rgb(color);
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
