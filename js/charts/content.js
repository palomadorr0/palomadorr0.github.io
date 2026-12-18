// content.js — content-footprint scrollytelling (#content).
// Data: data/content_weekly.json (set "seed" + per-event fields), data/events.json,
// data/stats.json ("shown" texts of story_numbers.csv for the annotations).
//
// x = weeks relative to the event week: week 0 = the upload week (Monday to Sunday)
//     that contains date_start; rel = (exported week − Monday of date_start) / 7 days.
// y = share of the main category's weekly uploads that are seed videos (steps 0–3),
//     or "× usual share" = share / baseline_share (step 4, CLAUDE.md §1.6).

import { eventColor, eventSymbolPath, getColors } from "../theme.js?v=final1";
import { fillLegend, hideTooltip, reducedMotion, showTooltip } from "../ui.js?v=final1";
import { loadJSON } from "../data.js?v=final1";

const d3 = window.d3;
const parse = d3.utcParse("%Y-%m-%d");
const fmtDay = d3.utcFormat("%-d %b %Y");
const fmtPct = d3.format(".2%");
const fmtX = d3.format(".1f");
const WEEK = 7 * 24 * 3600 * 1000;
const DUR = reducedMotion ? 0 : 600;      // transition length between steps

// What each step shows
const STEPS = [
  { visible: [], focus: null, mode: "share" },
  { visible: ["E02"], focus: "E02", mode: "share" },
  { visible: ["E02", "E08"], focus: "E08", mode: "share" },
  { visible: ["E02", "E08", "E12"], focus: "E12", mode: "share" },
  { visible: ["E02", "E08", "E12"], focus: null, mode: "ratio" },
];

function mondayOf(date) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

export async function initContent(root) {
  const [content, events, stats] = await Promise.all([
    loadJSON("content_weekly"),
    loadJSON("events"),
    loadJSON("stats"),
  ]);
  const series = events.map((ev) => buildSeries(ev, content.find((c) => c.id === ev.id), stats.numbers));

  fillLegend(root.querySelector(".legend"), events, { shapes: true });
  // the caption sits in the sticky chart card, under the chart (its full text scrolls inside, CSS)
  document.getElementById("content-caption").textContent =
    "x: weeks relative to the event; week 0 is the upload week (Monday to Sunday) that contains the event's "
    + "start date (date_start), and each exported week is placed at (week − Monday of date_start) / 7 days. "
    + "y: share of the uploads of the event's main YouTube category that are seed videos of the event "
    + "(keyword matches: upper estimates), one point per week, over the seed window: from 26 weeks before "
    + "the event to the end of the collection window. Usual level: mean share over the baseline weeks "
    + "(10 to 3 weeks before the event). Back: first of two consecutive weeks at or below the usual level "
    + "+ 2 SD, counted from the peak; if this does not happen before the end of the data, the return is "
    + "censored. Last step: share ÷ usual level (× usual share). Shaded band: World Cup tournament "
    + "(date_start → date_end). Source: content_weekly.parquet (set \"seed\"), footprints_wide.csv, "
    + "story_numbers.csv · n = "
    + series.map((s) => `${s.pts.length} weeks (${s.ev.id})`).join(", ") + ".";

  const chart = createChart(root.querySelector(".figure__chart"), series);
  let current = 0;
  chart.update(current, false);

  // Scrollama: each .step entering the middle of the screen sets the chart state
  const steps = [...root.querySelectorAll(".step")];
  const scroller = window.scrollama();
  scroller.setup({ step: steps, offset: 0.6 }).onStepEnter(({ index, element }) => {
    steps.forEach((s) => s.classList.toggle("is-active", s === element));
    current = index;
    chart.update(index, true);
  });

  // redraw (without animation) when the size changes
  let timer = null;
  let lastWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    clearTimeout(timer);
    timer = setTimeout(() => {
      scroller.resize();
      chart.rebuild();
      chart.update(current, false);
    }, 150);
  });
}

// ---------------------------------------------------------------- data + checks
function buildSeries(ev, c, numbers) {
  const t0 = mondayOf(parse(ev.date_start));
  const pts = c.sets.seed.map((d) => {
    const week = parse(d.week);
    return { week, rel: Math.round((week - t0) / WEEK), share: d.share, ratio: d.share / c.baseline_share };
  });
  const peak = pts.find((p) => p.share === c.peak_share);
  const last = pts[pts.length - 1];
  const back = c.return_censored ? null : pts.find((p) => p.rel === c.weeks_to_peak + c.weeks_to_return);
  const shown = (name) => numbers[`${name}_${ev.slug}`]?.shown;

  // consistency checks against the exported fields (CLAUDE.md §1.6)
  const maxRatio = d3.max(pts, (p) => p.ratio);
  console.assert(peak && peak.rel === c.weeks_to_peak, `${ev.id}: peak week does not match weeks_to_peak`);
  console.assert(Math.abs(maxRatio - c.peak_ratio) < 1e-6,
    `${ev.id}: max of share / baseline_share (${maxRatio}) != exported peak_ratio (${c.peak_ratio})`);
  console.assert(fmtX(maxRatio) === shown("content_ratio"), `${ev.id}: ratio does not round to the shown value`);
  console.assert(c.return_censored || back, `${ev.id}: return week not found in the series`);
  console.assert(last.rel - peak.rel === c.weeks_observed_after_peak, `${ev.id}: weeks observed after peak mismatch`);

  return {
    ev, c, pts, peak, back, last,
    // event period in relative weeks (date_end counted to the end of its day)
    start: (parse(ev.date_start) - t0) / WEEK,
    end: (parse(ev.date_end) - t0) / WEEK + 1 / 7,
    text: {
      peak: `${shown("content_peak")}%`,
      ratio: `×${shown("content_ratio")} its usual share`,
      ratioShort: `×${shown("content_ratio")}`,
      back: c.return_censored ? null : `back after ${shown("content_back") ?? c.weeks_to_return} weeks (from peak)`,
      censored: c.return_censored
        ? `still above usual level after ${shown("content_obs") ?? c.weeks_observed_after_peak} weeks (end of data window)`
        : null,
    },
  };
}

// ---------------------------------------------------------------- chart
function createChart(container, series) {
  const byId = Object.fromEntries(series.map((s) => [s.ev.id, s]));
  let svg, x, y, w, h, m, drawn, state;

  function rebuild() {
    const colors = getColors();
    w = container.clientWidth;
    const narrow = w < 600;
    h = Math.round(Math.min(narrow ? w * 0.95 : 520, window.innerHeight * (narrow ? 0.5 : 0.68)));
    m = { top: 28, right: narrow ? 12 : 24, bottom: 40, left: 52 };
    drawn = new Set();

    x = d3.scaleLinear()
      .domain(d3.extent(series.flatMap((s) => s.pts), (p) => p.rel))
      .range([m.left, w - m.right]);
    y = d3.scaleLinear().range([h - m.bottom, m.top]);

    svg = d3.select(container).selectAll("svg").data([null]).join("svg")
      .attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h)
      .attr("role", "img")
      .attr("aria-label", "Line chart of the weekly share of event videos, in weeks relative to each event.");
    svg.selectAll("*").remove();

    // World Cup tournament band (under everything)
    const wc = byId.E08;
    svg.append("rect").attr("class", "band-e08")
      .attr("x", x(wc.start)).attr("width", x(wc.end) - x(wc.start))
      .attr("y", m.top).attr("height", h - m.top - m.bottom)
      .attr("fill", eventColor("E08")).attr("fill-opacity", 0.12).attr("opacity", 0);
    svg.append("text").attr("class", "band-e08 chart-note")
      .attr("x", x(wc.start) + 4).attr("y", h - m.bottom - 8).attr("opacity", 0)   // bottom: peaks are at the top
      .text(narrow ? "World Cup" : `${wc.ev.name}: ${fmtDay(parse(wc.ev.date_start))} – ${fmtDay(parse(wc.ev.date_end))}`);

    svg.append("g").attr("class", "axis axis--y").attr("transform", `translate(${m.left},0)`);
    svg.append("g").attr("class", "axis axis--x").attr("transform", `translate(0,${h - m.bottom})`)
      .call(d3.axisBottom(x).ticks(narrow ? 6 : 10).tickFormat((d) => (d > 0 ? `+${d}` : d)));
    svg.append("text").attr("class", "axis-label").attr("x", w - m.right).attr("y", h - 6)
      .attr("text-anchor", "end").text("weeks relative to the event week (0)");
    svg.append("text").attr("class", "axis-label y-label").attr("x", m.left).attr("y", 12);

    // week 0 reference
    svg.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.top).attr("y2", h - m.bottom)
      .attr("stroke", colors.textMuted).attr("stroke-opacity", 0.5).attr("stroke-dasharray", "1 3");

    svg.append("g").attr("class", "baselines");
    svg.append("g").attr("class", "lines");
    svg.append("g").attr("class", "annotations");

    // hover: vertical rule + tooltip
    const rule = svg.append("line").attr("class", "hover-rule").attr("y1", m.top).attr("y2", h - m.bottom)
      .attr("stroke", colors.textMuted).attr("opacity", 0);
    svg.append("rect").attr("x", m.left).attr("y", m.top)
      .attr("width", w - m.left - m.right).attr("height", h - m.top - m.bottom)
      .attr("fill", "transparent")
      .on("mousemove", (e) => {
        const visible = STEPS[state].visible.map((id) => byId[id]);
        if (!visible.length) return;
        const rel = Math.round(x.invert(d3.pointer(e)[0]));
        rule.attr("x1", x(rel)).attr("x2", x(rel)).attr("opacity", 0.6);
        const rows = visible.map((s) => {
          const p = s.pts.find((q) => q.rel === rel);
          return p
            ? `<span style="color:${eventColor(s.ev.id)}">●</span> ${s.ev.name}<br>`
              + `<span class="mono">${fmtDay(p.week)} · ${fmtPct(p.share)} · ×${fmtX(p.ratio)} usual</span>`
            : `<span style="color:${eventColor(s.ev.id)}">●</span> ${s.ev.name}: <span class="mono">no data</span>`;
        });
        showTooltip(`<strong class="mono">week ${rel > 0 ? "+" : ""}${rel}</strong><br>${rows.join("<br>")}`,
          e.clientX, e.clientY);
      })
      .on("mouseleave", () => { rule.attr("opacity", 0); hideTooltip(); });
  }

  function update(step, animate) {
    state = step;
    const st = STEPS[step];
    const dur = animate ? DUR : 0;
    const colors = getColors();
    const ratio = st.mode === "ratio";
    const val = (p) => (ratio ? p.ratio : p.share);
    const visibleSeries = st.visible.map((id) => byId[id]);
    // T(sel): a transition when animating, otherwise the selection itself, so that the
    // state is applied at once (a 0 ms transition would still run later, out of order)
    const T = (sel) => (dur ? sel.interrupt().transition().duration(dur) : sel.interrupt());

    // y scale: fixed per mode (all events), so lines do not jump between steps 1–3
    y.domain([0, d3.max(series.flatMap((s) => s.pts), val)]).nice();
    T(svg.select(".axis--y"))
      .call(d3.axisLeft(y).ticks(6).tickFormat(ratio ? (d) => `×${d}` : d3.format(".0%"))
        .tickSize(-(w - m.left - m.right)))
      .call((g) => g.select(".domain").remove());
    svg.select(".y-label").text(ratio ? "× usual share" : "% of the main category's weekly uploads");

    const opacity = (s) => (!st.visible.includes(s.ev.id) ? 0 : st.focus && st.focus !== s.ev.id ? 0.25 : 1);

    // World Cup band
    T(svg.selectAll(".band-e08"))
      .attr("opacity", st.visible.includes("E08") ? (st.focus === "E08" || !st.focus ? 1 : 0.4) : 0);

    // baselines: usual level of each event (all at 1 in the ratio view)
    const line = d3.line().x((p) => x(p.rel)).y((p) => y(val(p))).curve(d3.curveLinear);
    const baselines = svg.select(".baselines").selectAll("line").data(series, (s) => s.ev.id).join("line")
      .attr("stroke", (s) => eventColor(s.ev.id)).attr("stroke-width", 1.2).attr("stroke-dasharray", "5 4")
      .attr("x1", (s) => x(s.pts[0].rel)).attr("x2", (s) => x(s.last.rel));
    T(baselines)
      .attr("y1", (s) => y(ratio ? 1 : s.c.baseline_share)).attr("y2", (s) => y(ratio ? 1 : s.c.baseline_share))
      .attr("opacity", (s) => opacity(s) * 0.8);

    // lines: draw when they first appear, then move / fade between steps
    svg.select(".lines").selectAll("path").data(series, (s) => s.ev.id).join("path")
      .attr("fill", "none").attr("stroke", (s) => eventColor(s.ev.id)).attr("stroke-width", 2)
      .attr("stroke-linejoin", "round")
      .each(function (s) {
        const path = d3.select(this);
        const show = st.visible.includes(s.ev.id);
        path.interrupt();
        if (show && !drawn.has(s.ev.id)) {
          drawn.add(s.ev.id);
          path.attr("stroke-dasharray", null).attr("d", line(s.pts)).attr("opacity", opacity(s));
          if (dur) {
            const len = this.getTotalLength();
            path.attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
              .transition().duration(dur * 2).ease(d3.easeLinear).attr("stroke-dashoffset", 0)
              .on("end", () => path.attr("stroke-dasharray", null));
          }
        } else {
          if (!show) drawn.delete(s.ev.id);
          T(path.attr("stroke-dasharray", null)).attr("d", line(s.pts)).attr("opacity", opacity(s));
        }
      });

    // annotations: rebuilt for each step, faded in after the lines
    const ann = svg.select(".annotations");
    ann.selectAll("*").remove();
    const g = ann.append("g").attr("opacity", dur ? 0 : 1);
    if (dur) g.transition().delay(dur).duration(dur).attr("opacity", 1);

    const label = (px, py, lines, color, anchorRight) => {
      const t = g.append("text").attr("class", "chart-annotation")
        .attr("x", px).attr("y", py).attr("text-anchor", anchorRight ? "end" : "start").attr("fill", color);
      lines.forEach((txt, i) => t.append("tspan").attr("x", px).attr("dy", i ? "1.2em" : 0).text(txt));
    };
    const dot = (p, s, hollow) => g.append("circle").attr("cx", x(p.rel)).attr("cy", y(val(p))).attr("r", 4.5)
      .attr("fill", hollow ? colors.surface : eventColor(s.ev.id))
      .attr("stroke", hollow ? eventColor(s.ev.id) : colors.surface).attr("stroke-width", 2);

    if (!ratio && st.focus) {
      const s = byId[st.focus];
      const right = x(s.peak.rel) > w * 0.62;                 // put text on the side with room
      const dx = right ? -10 : 10;
      // usual level label
      g.append("text").attr("class", "chart-annotation").attr("fill", colors.textMuted)
        .attr("x", x(s.pts[0].rel) + 4).attr("y", y(s.c.baseline_share) - 6)
        .text("usual level (before window)");
      // peak
      dot(s.peak, s, false);
      label(x(s.peak.rel) + dx, y(s.peak.share) + 4, [s.text.peak, s.text.ratio], colors.text, right);
      // back to usual level, or censored end of the data
      if (s.back) {
        dot(s.back, s, true);
        label(x(s.back.rel) + 10, y(s.back.share) - 14, [s.text.back], colors.text, false);
      } else {
        dot(s.last, s, true);
        const words = s.text.censored.split(" (");
        label(x(s.last.rel) - 4, y(s.last.share) - 34, [words[0], `(${words[1]}`], colors.text, true);
      }
    }
    if (ratio) {
      g.append("text").attr("class", "chart-annotation").attr("fill", colors.textMuted)
        .attr("x", m.left + 4).attr("y", y(1) - 6).text("usual level (= ×1)");
      for (const s of visibleSeries) {
        // peak marker = the event's shape (same shapes as the legend): colour is not the only cue
        g.append("path").attr("d", eventSymbolPath(s.ev.id, 80))
          .attr("transform", `translate(${x(s.peak.rel)},${y(val(s.peak))})`)
          .attr("fill", eventColor(s.ev.id)).attr("stroke", colors.surface).attr("stroke-width", 1.5);
        label(x(s.peak.rel) + 8, y(s.peak.ratio) + 4, [s.text.ratioShort], eventColor(s.ev.id), false);
      }
    }
  }

  rebuild();
  return { update, rebuild };
}
