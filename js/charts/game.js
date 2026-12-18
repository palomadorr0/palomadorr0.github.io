// game.js — "Guess the spike" (#game).
// For each event the reader guesses the peak "× usual share" of uploads, then reveals the real value.
// Real value = content_weekly.json peak_ratio (content_peak_ratio_seed: peak weekly share of the event's
// seed videos among the main category's uploads ÷ the mean share of the baseline weeks B),
// shown with the rounding of story_numbers.csv (stats.json numbers content_ratio_<slug>.shown).
// Guesses stay in page memory only: nothing is stored or sent.

import { eventColor, getColors, cssVar } from "../theme.js?v=final1";
import { eventChip, redrawOnResize, reducedMotion } from "../ui.js?v=final1";
import { loadJSON } from "../data.js?v=final1";

const d3 = window.d3;
const MIN = 1;
const MAX = 25;
const STEP = 0.5;
const fmtGuess = (v) => `×${d3.format(".1~f")(v)}`;
const fmtDate = d3.utcFormat("%-d %B %Y");
const parse = d3.utcParse("%Y-%m-%d");

export async function initGame(figure) {
  const [content, stats, events] = await Promise.all([
    loadJSON("content_weekly"),
    loadJSON("stats"),
    loadJSON("events"),
  ]);

  const items = events.map((ev) => {
    const c = content.find((x) => x.id === ev.id);
    const shown = stats.numbers[`content_ratio_${ev.slug}`].shown;
    console.assert(c.peak_ratio.toFixed(1) === shown, `${ev.id}: peak_ratio does not round to the shown value`);
    console.assert(c.peak_ratio <= MAX, `${ev.id}: peak_ratio is above the slider maximum`);
    return { ev, real: c.peak_ratio, shown, guess: MIN, revealed: false };
  });

  figure.querySelector(".caption-full").innerHTML =
    "Real value: the event's peak weekly share of seed (keyword-matched) videos among its main category's uploads, "
    + "divided by its usual share (mean of the baseline weeks, 10 to 3 weeks before the event). "
    + "Bars start at ×0; slider from ×1 to ×25. Your guesses stay in this page only (nothing is stored or sent). "
    + "Source: data/content_weekly.json (footprints_wide.csv content_peak_ratio_seed), rounding from data/stats.json. "
    + '<a href="#content">see how this is measured ↓</a>';

  const root = figure.querySelector(".game");
  root.replaceChildren();
  const cards = items.map((it) => card(root, it));
  redrawOnResize(root, () => cards.forEach((c) => c.redraw()));
}

// Small confetti burst in the event's colors when a guess is within ±25% of the real peak_ratio
// (canvas-confetti, window.confetti). Never in reduced motion.
const CLOSE = 0.25;
function celebrate(anchor, ev) {
  if (reducedMotion || typeof window.confetti !== "function") return;
  const r = anchor.getBoundingClientRect();
  window.confetti({
    particleCount: 70,
    spread: 65,
    startVelocity: 32,
    ticks: 160,
    scalar: 0.9,
    origin: { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight },
    colors: [eventColor(ev.id), cssVar(`--c-${ev.color_key}-bright`), cssVar(`--c-${ev.color_key}-light`)],
    disableForReducedMotion: true,
  });
}

function card(root, it) {
  const colors = getColors();
  const id = `game-${it.ev.id}`;
  const el = d3.select(root).append("div").attr("class", "game__card");
  const head = el.append("div").attr("class", "game__head");
  head.node().appendChild(eventChip(it.ev));
  head.append("span").attr("class", "game__date mono").text(fmtDate(parse(it.ev.date_start)));

  el.append("label").attr("class", "game__question").attr("for", `${id}-slider`)
    .text("At its peak, how many times its usual share of uploads did this event reach?");
  const controls = el.append("div").attr("class", "game__controls");
  const slider = controls.append("input").attr("type", "range").attr("id", `${id}-slider`)
    .attr("min", MIN).attr("max", MAX).attr("step", STEP).property("value", it.guess)
    .attr("aria-valuetext", fmtGuess(it.guess))
    .style("--range-color", eventColor(it.ev.id));
  const out = controls.append("output").attr("class", "game__guess mono").attr("for", `${id}-slider`)
    .text(fmtGuess(it.guess));
  const button = controls.append("button").attr("type", "button").attr("class", "btn").text("Reveal");

  const chart = el.append("div").attr("class", "game__chart");
  const result = el.append("p").attr("class", "game__result mono").attr("aria-live", "polite");

  slider.on("input", function () {
    it.guess = +this.value;
    out.text(fmtGuess(it.guess));
    this.setAttribute("aria-valuetext", fmtGuess(it.guess));
    draw(false);
  });
  button.on("click", () => {
    if (it.revealed) return;
    it.revealed = true;
    slider.property("disabled", true);
    button.property("disabled", true).text("Revealed");
    draw(!reducedMotion);
    result.text(`You guessed ${fmtGuess(it.guess)} · real ×${it.shown}`);   // neutral text, unchanged
    if (Math.abs(it.guess - it.real) <= CLOSE * it.real) celebrate(button.node(), it.ev);
  });

  function draw(animate) {
    const width = chart.node().clientWidth;
    const h = 52;
    const x = d3.scaleLinear().domain([0, MAX]).range([0, width - 4]);
    const svg = chart.selectAll("svg").data([null]).join("svg")
      .attr("width", width).attr("height", h).attr("viewBox", `0 0 ${width} ${h}`)
      .attr("role", "img");
    svg.attr("aria-label", it.revealed
      ? `Your guess ${fmtGuess(it.guess)}, real value ×${it.shown}` : `Your guess ${fmtGuess(it.guess)}`);
    svg.selectAll("rect.game__track").data([null]).join("rect").attr("class", "game__track")
      .attr("x", 0).attr("y", 4).attr("height", 22).attr("width", x(MAX)).attr("fill", colors.surface2);
    const bar = svg.selectAll("rect.game__bar").data([null]).join("rect").attr("class", "game__bar")
      .attr("x", 0).attr("y", 4).attr("height", 22)
      .attr("fill", it.revealed ? eventColor(it.ev.id) : colors.placebo);
    // the guess stays marked after the reveal
    svg.selectAll("line.game__mark").data(it.revealed ? [null] : []).join("line").attr("class", "game__mark")
      .attr("x1", x(it.guess)).attr("x2", x(it.guess)).attr("y1", 0).attr("y2", 30)
      .attr("stroke", colors.text).attr("stroke-width", 2).attr("stroke-dasharray", "3 2");
    svg.selectAll("g.axis").data([null]).join("g").attr("class", "axis axis--x").attr("transform", "translate(0,30)")
      .call(d3.axisBottom(x).tickValues([0, 5, 10, 15, 20, 25]).tickFormat((v) => `×${v}`).tickSizeOuter(0));
    bar.interrupt();
    if (it.revealed && animate) {
      // from the guess to the real value (the transition ends exactly on the exported value)
      bar.attr("width", x(it.guess)).transition().duration(1200).ease(d3.easeCubicInOut).attr("width", x(it.real))
        .on("end", () => console.assert(Math.abs(x.invert(+bar.attr("width")) - it.real) < 1e-9,
          `${it.ev.id}: bar != peak_ratio`));
    } else {
      bar.attr("width", x(it.revealed ? it.real : it.guess));
    }
  }

  draw(false);
  return { redraw: () => draw(false) };
}
