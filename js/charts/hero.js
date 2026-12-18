// hero.js — "seismograph": weekly share of each event's main-category uploads
// that are seed videos of the event (data/content_weekly.json, set "seed").
// One line per event, shared time axis and shared y axis starting at 0.

import { eventColor, getColors, eventSymbolPath } from "../theme.js?v=fun6l";
import { fillLegend, redrawOnResize, reducedMotion } from "../ui.js?v=fun6l";
import { loadJSON } from "../data.js?v=fun6l";

const d3 = window.d3;
const parseDate = d3.utcParse("%Y-%m-%d");
const DRAW_MS = 1500;          // duration of each line drawing
const STEP_MS = 160;           // play button: time per week (one exported week per step, nothing in between)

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
  const draw = () => {
    render(chart, series, animate && playback.state === "idle");
    animate = false;
    if (playback.state === "idle" || playback.state === "ended") updatePlayer();
    else showWeek(playback.i);                  // resize while playing or paused: same week
  };
  playback.series = series;
  draw();
  redrawOnResize(chart, draw);
  initPlayer(figure);
  initPlayButton(figure);
}

// ---------------------------------------------------------------- video-player frame
// The time bar fills as the reader scrolls through #hero (0 at the top of the page, 1 when the
// bottom of #hero reaches the bottom of the screen); the playhead is at the same fraction of
// the chart's time axis. Reduced motion: final state (full bar, playhead at the last week).
const player = { x: null, top: 0, bottom: 0, svg: null, fill: null, knob: null, time: null,
  line: null, paths: null, labels: null };
const fmtWeek = d3.utcFormat("%b %Y");

function initPlayer(figure) {
  player.fill = figure.querySelector(".player__fill");
  player.knob = figure.querySelector(".player__knob");
  player.time = figure.querySelector(".player__time");
  if (reducedMotion) { updatePlayer(); return; }
  let ticking = false;
  const onScroll = () => {
    // the play button drives the player while it plays; a scroll while paused gives it back to the scroll
    if (playback.state === "playing") return;
    if (playback.state === "paused") stopPlayback("idle");
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updatePlayer(); });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  updatePlayer();
}

function scrollFraction() {
  if (reducedMotion) return 1;
  const hero = document.getElementById("hero");
  if (!hero) return 1;
  const end = hero.offsetTop + hero.offsetHeight - window.innerHeight;
  return end <= 0 ? 1 : Math.max(0, Math.min(1, window.scrollY / end));
}

function updatePlayer() {
  const f = scrollFraction();
  if (player.fill) player.fill.style.transform = `scaleX(${f})`;
  if (player.knob) player.knob.style.left = `${f * 100}%`;
  if (!player.x || !player.svg) return;
  const [x0, x1] = player.x.range();
  const px = x0 + f * (x1 - x0);
  player.svg.select(".hero-playhead").attr("transform", `translate(${px},0)`);
  if (player.time) player.time.textContent = fmtWeek(player.x.invert(px));
}

function render(container, series, animate) {
  const colors = getColors(container);          // dark chart area: its own background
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
    .attr("stroke", (s) => eventColor(s.ev.id, container))   // "bright" variants on the dark chart
    .attr("stroke-width", 2)
    .attr("stroke-linejoin", "round")
    .attr("d", (s) => line(s.points));

  // peak markers: the event's shape (theme.js EVENT_SHAPE), so colour is not the only cue;
  // the event name above each peak, except below 600px where the legend above the chart (same shapes) replaces it
  const labelled = series.filter((s) => s.peak);
  const labels = svg.append("g").selectAll("g").data(labelled).join("g")
    .attr("class", "peak-label")
    .attr("transform", (s) => `translate(${x(s.peak.week)},${y(s.peak.share)})`);
  labels.append("path").attr("d", (s) => eventSymbolPath(s.ev.id, 56)).attr("fill", (s) => eventColor(s.ev.id, container))
    .attr("stroke", colors.bg).attr("stroke-width", 1.5);
  labels.filter(() => width >= 600).append("text")
    .attr("y", -10)
    .attr("text-anchor", (s) => {
      const px = x(s.peak.week);
      return px < m.left + 80 ? "start" : px > width - m.right - 80 ? "end" : "middle";
    })
    .text((s) => s.ev.name);

  // playhead: a vertical line moved by updatePlayer()
  const ph = svg.append("g").attr("class", "hero-playhead").attr("aria-hidden", "true");
  ph.append("line").attr("y1", m.top - 6).attr("y2", height - m.bottom);
  ph.append("path").attr("d", `M-5 ${m.top - 12} L5 ${m.top - 12} L0 ${m.top - 4} Z`);
  ph.append("text").attr("class", "hero-playhead__date").attr("y", m.top - 16).attr("text-anchor", "middle");
  player.x = x;
  player.svg = svg;
  player.line = line;
  player.paths = paths;
  player.labels = labels;
  player.left = m.left;
  player.right = width - m.right;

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

// ---------------------------------------------------------------- H. play button
// ▶ draws the three lines week by week: at step i each line is drawn through the exported
// weeks <= weeks[i] only (straight segments between exported points, nothing in between).
// The playhead, its date label and the time bar follow the same week. ⏸ pauses, ↺ replays.
// Reduced motion: the button stays hidden and the lines are shown in full.
const playback = { state: "idle", i: 0, weeks: [], timer: null, btn: null, series: [] };
const fmtWeekOf = d3.utcFormat("%b %-d, %Y");
const ICON = {
  play: '<path d="M4 2.5 L13 8 L4 13.5 Z" fill="currentColor"/>',
  pause: '<path d="M3.5 2.5 h3 v11 h-3 Z M9.5 2.5 h3 v11 h-3 Z" fill="currentColor"/>',
  replay: '<path d="M8 2.5 a5.5 5.5 0 1 1 -5.2 3.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M1.2 2.6 L3.4 6.9 L6.6 3.6 Z" fill="currentColor"/>',
};
const LABEL = {
  play: "Play: draw the lines week by week",
  pause: "Pause",
  replay: "Replay: draw the lines again week by week",
};

function setButton(kind) {
  if (!playback.btn) return;
  playback.btn.querySelector("svg").innerHTML = ICON[kind];
  playback.btn.setAttribute("aria-label", LABEL[kind]);
}

function initPlayButton(figure) {
  const btn = figure.querySelector(".player__btn");
  if (!btn || reducedMotion) return;           // reduced motion: no button, full lines
  playback.btn = btn;
  playback.weeks = [...new Set(playback.series.flatMap((s) => s.points.map((p) => +p.week)))]
    .sort((a, b) => a - b).map((t) => new Date(t));
  btn.hidden = false;
  btn.addEventListener("click", () => {
    if (playback.state === "playing") pausePlayback();
    else startPlayback(playback.state === "paused" ? playback.i : 0);
  });
}

function startPlayback(from) {
  player.paths?.interrupt();                    // the first drawing may still be running
  player.labels?.interrupt();
  playback.state = "playing";
  playback.i = from;
  setButton("pause");
  showWeek(playback.i);
  playback.timer = d3.interval(() => {
    if (playback.i >= playback.weeks.length - 1) { stopPlayback("ended"); return; }
    playback.i += 1;
    showWeek(playback.i);
  }, STEP_MS);
}

function pausePlayback() {
  playback.timer?.stop();
  playback.state = "paused";
  setButton("play");
}

// ended: full lines and the ↺ button; idle: full lines, ▶, the scroll drives the player again
function stopPlayback(state) {
  playback.timer?.stop();
  playback.state = state;
  setButton(state === "ended" ? "replay" : "play");
  if (player.paths) {
    player.paths.attr("stroke-dasharray", null).attr("stroke-dashoffset", null)
      .attr("d", (s) => player.line(s.points));
    player.labels.attr("opacity", 1);
  }
  player.svg?.select(".hero-playhead__date").text("");
  if (state === "idle") updatePlayer();
}

function showWeek(i) {
  const w = playback.weeks[i];
  if (!w || !player.paths) return;
  player.paths.attr("stroke-dasharray", null).attr("stroke-dashoffset", null)
    .attr("d", (s) => {
      const pts = s.points.filter((p) => p.week <= w);
      return pts.length ? player.line(pts) : null;
    });
  player.labels.attr("opacity", (s) => (s.peak.week <= w ? 1 : 0));
  const px = player.x(w);
  const label = `Week of ${fmtWeekOf(w)}`;
  player.svg.select(".hero-playhead__date").text(label)
    .attr("text-anchor", px < player.left + 70 ? "start" : px > player.right - 70 ? "end" : "middle");
  player.svg.select(".hero-playhead").attr("transform", `translate(${px},0)`);
  const f = playback.weeks.length > 1 ? i / (playback.weeks.length - 1) : 1;
  if (player.fill) player.fill.style.transform = `scaleX(${f})`;
  if (player.knob) player.knob.style.left = `${f * 100}%`;
  if (player.time) player.time.textContent = fmtWeekOf(w);
}

// fun6 L: the end screen's "Replay the story" plays the hero chart again from the first week
// (nothing in reduced motion: the button is hidden and the lines are already full).
export function replayHero() {
  if (!playback.btn) return;
  stopPlayback("idle");
  startPlayback(0);
}
