// topics.js — topics of each event's seed videos over the weeks (#topics).
// Data: data/topics.json (topics_weekly.csv, topics_terms.csv, topics_summary.csv)
// and data/events.json.
//
// rel_week is defined in ../../final/src/topics.py as
//   round((upload week − Monday of date_start's week) / 7 days)
// which is the same week 0 as the content chart (js/charts/content.js).
//
// Views: "stream" (d3.stackOffsetWiggle + d3.stackOrderInsideOut: only the thickness
// of a layer has a meaning) and "stacked" (d3.stackOffsetNone with a real y axis).

import { eventShades, getColors } from "../theme.js?v=colors1";
import { makeTabs, redrawOnResize, reducedMotion } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const parse = d3.utcParse("%Y-%m-%d");
const fmtInt = d3.format(",");
const WEEK = 7 * 24 * 3600 * 1000;
const DUR = reducedMotion ? 0 : 600;
const UNASSIGNED = -1;

function mondayOf(date) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

export async function initTopics(figure) {
  const [topics, events] = await Promise.all([
    loadJSON("topics"),
    loadJSON("events"),
  ]);
  const data = events.map((ev) => prepare(ev, topics.find((t) => t.id === ev.id)));
  const state = { d: data[0], mode: "stream", focus: null };

  const chartEl = figure.querySelector(".topics-chart");
  const panel = figure.querySelector(".topics-panel");
  const caption = figure.querySelector(".caption-full");
  const chart = createChart(chartEl, state, (key) => showPanel(panel, state.d, key));

  // tabs: one per event (with its color dot)
  makeTabs(
    figure.querySelector(".tabs"),
    events.map((ev) => ({ id: ev.id, label: ev.name, colorKey: ev.color_key })),
    (id) => {
      state.d = data.find((d) => d.ev.id === id);
      state.focus = null;
      caption.textContent = captionText(state.d);
      showPanel(panel, state.d, null);
      chart.update(true);
    },
    "topics-chart",
  );

  // toggle stream / stacked
  const buttons = [...figure.querySelectorAll(".view-toggle button")];
  buttons.forEach((b) => b.addEventListener("click", () => {
    state.mode = b.dataset.mode;
    buttons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    chart.update(true);
  }));

  redrawOnResize(chartEl, () => { chart.rebuild(); chart.update(false); });
}

// ---------------------------------------------------------------- data
function prepare(ev, t) {
  const colors = getColors();
  const keys = t.topics.map((tp) => tp.id);
  if (t.weekly.some((r) => r.topic === UNASSIGNED)) keys.push(UNASSIGNED);

  // one row per week from the first to the last exported week; a missing (week, topic)
  // pair means no video of that topic that week (topics_weekly.csv only lists counts > 0)
  const rels = d3.range(d3.min(t.weekly, (r) => r.rel_week), d3.max(t.weekly, (r) => r.rel_week) + 1);
  const rows = rels.map((rel) => Object.fromEntries([["rel", rel], ...keys.map((k) => [k, 0])]));
  const byRel = new Map(rows.map((r) => [r.rel, r]));
  t.weekly.forEach((r) => { byRel.get(r.rel_week)[r.topic] += r.n_videos; });

  // check: the chart contains exactly the videos of topics_weekly.csv (= topics_summary n_videos)
  const total = d3.sum(rows, (r) => d3.sum(keys, (k) => r[k]));
  console.assert(total === t.summary.n_videos,
    `${ev.id}: topics chart total ${total} != topics_summary n_videos ${t.summary.n_videos}`);

  const shades = eventShades(ev.id, t.topics.length);
  const info = new Map(t.topics.map((tp, i) => [tp.id, { ...tp, color: shades[i] }]));
  info.set(UNASSIGNED, { id: UNASSIGNED, label: "unassigned (no dominant topic)",
    n_videos_dominant: t.summary.n_unassigned, terms: [], color: colors.placebo });
  const largest = t.topics.reduce((a, b) => (b.n_videos_dominant > a.n_videos_dominant ? b : a)).id;

  // event period in relative weeks (shown as a band when the event lasts more than one day)
  const t0 = mondayOf(parse(ev.date_start));
  const band = ev.date_end > ev.date_start
    ? { start: (parse(ev.date_start) - t0) / WEEK, end: (parse(ev.date_end) - t0) / WEEK + 1 / 7 }
    : null;
  return { ev, t, keys, rows, info, total, largest, band };
}

function captionText(d) {
  const s = d.t.summary;
  return `Topics of the seed videos of ${d.ev.name}: NMF topic model of titles and tags (TF-IDF unigrams + `
    + `bigrams; the seed keywords and English stop words are removed before modelling); k = ${s.k} topics, `
    + `chosen by top-term stability over 80% subsamples (stability = ${s.stability}). Each video counts once, `
    + `in its dominant topic; ${fmtInt(s.n_unassigned)} videos have no dominant topic (grey). `
    + `LDA vs NMF top-term Jaccard = ${s.lda_vs_nmf_jaccard}. Topic labels are the model's top terms, as in `
    + `topics_terms.csv. x: weeks relative to the event; week 0 is the upload week that contains date_start `
    + `(src/topics.py, same rule as the content chart); videos of the collection window (±10 weeks). `
    + `Stream view: layers are centred, so the vertical position has no meaning, only the thickness `
    + `(videos per week); use "Stacked" for a readable y axis. Descriptive analysis: it does not change any `
    + `other result. Source: topics_weekly.csv, topics_terms.csv, topics_summary.csv · n = `
    + `${fmtInt(s.n_videos)} videos.`;
}

// ---------------------------------------------------------------- side panel
function showPanel(panel, d, key) {
  const k = key ?? d.largest;
  const tp = d.info.get(k);
  panel.replaceChildren();
  const eyebrow = document.createElement("p");
  eyebrow.className = "topics-panel__eyebrow";
  eyebrow.textContent = key === null ? "Largest topic" : k === UNASSIGNED ? "No topic" : "Topic";
  const title = document.createElement("h4");
  title.className = "topics-panel__title";
  const sw = document.createElement("span");
  sw.className = "topics-panel__swatch";
  sw.style.background = tp.color;
  title.append(sw, document.createTextNode(tp.label));
  const n = document.createElement("p");
  n.className = "topics-panel__n";
  n.innerHTML = `<span class="num">${fmtInt(tp.n_videos_dominant)}</span> `
    + (k === UNASSIGNED ? "videos with no dominant topic" : "videos where this topic is dominant");
  panel.append(eyebrow, title, n);
  if (!tp.terms.length) return;

  // top 8 terms, bars scaled by NMF weight (relative to the first term of this topic)
  const max = d3.max(tp.terms, (t) => t.weight);
  const list = document.createElement("ol");
  list.className = "term-bars";
  list.setAttribute("aria-label", "Top terms, bars scaled by weight");
  for (const t of tp.terms) {
    const li = document.createElement("li");
    li.innerHTML = `<span class="term-bars__term">${t.term}</span>`
      + `<span class="term-bars__track"><span class="term-bars__bar" style="width:${(t.weight / max) * 100}%;`
      + `background:${tp.color}" title="weight ${t.weight}"></span></span>`;
    list.appendChild(li);
  }
  const note = document.createElement("p");
  note.className = "caption";
  note.textContent = "Top 8 terms of the topic; bar length = term weight in the NMF topic (topics_terms.csv).";
  panel.append(list, note);
}

// ---------------------------------------------------------------- chart
function createChart(container, state, onFocus) {
  let svg, w, h, m, x, y;

  function rebuild() {
    w = container.clientWidth;
    h = w < 600 ? 300 : 420;
    m = { top: 16, right: 12, bottom: 40, left: 52 };
    svg = d3.select(container).selectAll("svg").data([null]).join("svg")
      .attr("viewBox", `0 0 ${w} ${h}`).attr("width", w).attr("height", h)
      .attr("role", "group").attr("aria-label", "Topics over the weeks; each layer is a topic");
    svg.selectAll("*").remove();
    svg.append("g").attr("class", "topics-band");
    svg.append("g").attr("class", "axis axis--y").attr("transform", `translate(${m.left},0)`);
    svg.append("g").attr("class", "axis axis--x").attr("transform", `translate(0,${h - m.bottom})`);
    svg.append("text").attr("class", "axis-label x-label").attr("x", w - m.right).attr("y", h - 6)
      .attr("text-anchor", "end").text("weeks relative to the event week (0)");
    svg.append("text").attr("class", "axis-label y-label").attr("x", m.left).attr("y", 10);
    svg.append("g").attr("class", "layers");
    svg.append("g").attr("class", "layer-labels");
    svg.append("g").attr("class", "week0");
    svg.on("mouseleave", () => setFocus(null));
  }

  function setFocus(key) {
    state.focus = key;
    svg.select(".layers").selectAll("path")
      .attr("opacity", (s) => (key === null || s.key === key ? 1 : 0.3));
    svg.select(".layer-labels").selectAll("text")
      .attr("opacity", (s) => (key === null || s.key === key ? 1 : 0.3));
    onFocus(key);
  }

  function update(animate) {
    const d = state.d;
    const colors = getColors();
    const dur = animate ? DUR : 0;
    const stream = state.mode === "stream";

    const series = d3.stack().keys(d.keys)
      .offset(stream ? d3.stackOffsetWiggle : d3.stackOffsetNone)
      .order(stream ? d3.stackOrderInsideOut : d3.stackOrderNone)(d.rows);
    series.forEach((s) => { s.id = `${d.ev.id}:${s.key}`; s.info = d.info.get(s.key); });

    x = d3.scaleLinear().domain(d3.extent(d.rows, (r) => r.rel)).range([m.left, w - m.right]);
    y = d3.scaleLinear()
      .domain([d3.min(series, (s) => d3.min(s, (p) => p[0])), d3.max(series, (s) => d3.max(s, (p) => p[1]))])
      .range([h - m.bottom, m.top]);
    if (!stream) y.nice();

    const area = d3.area().x((p) => x(p.data.rel)).y0((p) => y(p[0])).y1((p) => y(p[1])).curve(d3.curveLinear);

    // axes: y only in the stacked view (in the stream view the vertical position has no meaning)
    svg.select(".axis--x").call(d3.axisBottom(x).ticks(w < 600 ? 6 : 12).tickFormat((v) => (v > 0 ? `+${v}` : v)));
    const yAxis = svg.select(".axis--y");
    yAxis.selectAll("*").remove();
    if (!stream) {
      yAxis.call(d3.axisLeft(y).ticks(6).tickFormat(fmtInt).tickSize(-(w - m.left - m.right)))
        .call((g) => g.select(".domain").remove());
    }
    svg.select(".y-label").text(stream ? "stream view: thickness = videos per week" : "videos per week");

    // event period band (World Cup) and week-0 marker
    svg.select(".topics-band").selectAll("rect").data(d.band ? [d.band] : []).join("rect")
      .attr("x", (b) => x(b.start)).attr("width", (b) => x(b.end) - x(b.start))
      .attr("y", m.top).attr("height", h - m.top - m.bottom)
      .attr("fill", colors.textMuted).attr("fill-opacity", 0.12);
    const wk0 = svg.select(".week0");
    wk0.selectAll("*").remove();
    wk0.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.top).attr("y2", h - m.bottom)
      .attr("stroke", colors.text).attr("stroke-opacity", 0.6).attr("stroke-dasharray", "2 3");
    wk0.append("text").attr("class", "chart-note chart-note--halo").attr("x", x(0) + 4).attr("y", m.top + 10)
      .text(d.band ? "event period (shaded) · week 0" : "week 0");

    // layers: same event -> morph (view change); other event -> cross-fade
    const paths = svg.select(".layers").selectAll("path").data(series, (s) => s.id);
    if (dur) paths.exit().interrupt().transition().duration(dur / 2).attr("opacity", 0).remove();
    else paths.exit().interrupt().remove();          // no animation: remove at once
    const entered = paths.enter().append("path")
      .attr("class", "topic-layer")
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("d", area)
      .attr("opacity", 0);
    const all = entered.merge(paths)
      .attr("fill", (s) => s.info.color)
      .attr("stroke", colors.surface).attr("stroke-width", 0.75)
      .attr("aria-label", (s) => `${s.info.label}: ${fmtInt(s.info.n_videos_dominant)} videos`)
      .on("mouseenter", (e, s) => setFocus(s.key))
      .on("focus", (e, s) => setFocus(s.key))
      .on("blur", () => setFocus(null))
      .on("keydown", (e, s) => {
        const order = d.keys;
        const i = order.indexOf(s.key);
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        const next = order[(i + step + order.length) % order.length];
        all.filter((t) => t.key === next).node().focus();
      });
    if (dur) {
      entered.transition().delay(dur / 2).duration(dur / 2).attr("opacity", 1);
      paths.interrupt().transition().duration(dur).attr("d", area).attr("opacity", 1);
    } else {
      all.interrupt().attr("d", area).attr("opacity", 1);
    }

    // labels inside the streams, only where the text fits: try the weeks from the
    // thickest to the thinner ones and keep the first position where the label fits
    const labels = svg.select(".layer-labels");
    labels.selectAll("*").remove();
    for (const s of series) {
      if (s.key === UNASSIGNED) continue;
      const thick = s.map((p) => Math.abs(y(p[0]) - y(p[1])));
      const t = labels.append("text").datum(s).attr("class", "topic-label")
        .attr("text-anchor", "middle").attr("fill", colors.bg).text(s.info.label);
      const half = t.node().getComputedTextLength() / 2 + 4;
      // layer edges at any x, interpolated linearly between weeks (k = 0 bottom, 1 top)
      const edge = (px, k) => {
        const rel = x.invert(px);
        const j = Math.max(0, Math.min(s.length - 2, Math.floor(rel - s[0].data.rel)));
        const f = rel - s[j].data.rel;
        return y(s[j][k] + (s[j + 1][k] - s[j][k]) * f);
      };
      // the text box (ty − 8 … ty + 6) must stay inside the layer all along its width
      const fitsAt = (cx, ty) => {
        if (cx - half < m.left || cx + half > w - m.right) return false;
        for (let px = cx - half; px <= cx + half; px += 3) {
          if (edge(px, 1) > ty - 8 || edge(px, 0) < ty + 6) return false;
        }
        return true;
      };
      const candidates = d3.range(s.length).sort((a, b) => thick[b] - thick[a]).slice(0, 8);
      const spot = candidates.map((i) => ({ cx: x(s[i].data.rel), ty: (y(s[i][0]) + y(s[i][1])) / 2 }))
        .find(({ cx, ty }) => fitsAt(cx, ty));
      if (spot) t.attr("x", spot.cx).attr("y", spot.ty + 4);
      else t.remove();                                   // shown only in the side panel
    }
    labels.attr("opacity", dur ? 0 : 1);
    if (dur) labels.transition().delay(dur).duration(dur / 2).attr("opacity", 1);

    if (state.focus !== null) setFocus(state.focus);
  }

  rebuild();
  return { update, rebuild };
}
