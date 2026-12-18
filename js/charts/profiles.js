// profiles.js — one flip card per event (#profiles).
// Data: data/profiles.json (profiles.csv + profiles_two_levels.csv; "rules" quoted verbatim from
// ../../final/src/profiles.py classify()), data/content_weekly.json (sparkline: same seed series as
// #content), data/events.json.
// "same profile in X of N configurations": X = profile_stability × profile_configs, because
// profile_stability = agreeing configurations / configurations (run_phase5.py); X must be a whole number.

import { eventColor } from "../theme.js?v=colors1";
import { eventChip, reducedMotion } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";
import { creditLine } from "../photos.js?v=colors1";
import { eventThumb } from "../event-media.js?v=colors1";
import { chipIcon } from "../illustrations.js?v=colors1";

const d3 = window.d3;
const fmtDate = d3.utcFormat("%-d %B %Y");
const parse = d3.utcParse("%Y-%m-%d");

/** X of N from a stability share and its number of configurations. */
export function agreeing(stability, n) {
  const x = stability * n;
  console.assert(Math.abs(x - Math.round(x)) < 1e-9, `stability ${stability} × ${n} is not a whole number`);
  return Math.round(x);
}

export async function initProfiles(figure) {
  const [profiles, content, events] = await Promise.all([
    loadJSON("profiles"),
    loadJSON("content_weekly"),
    loadJSON("events"),
  ]);
  const { rules } = profiles;

  figure.querySelector("figcaption .caption-full").textContent =
    `Profiles as in profiles.csv. Rule: the code of ${rules.source} that assigns the profile, quoted as written `
    + `("${rules.doc.replace(/^Phase \d+: /, "")}"), with alpha = ${rules.defaults.alpha} and at least `
    + `${rules.defaults.min_placebo} placebo dates; E_D / E_A = change in the category's view share during / after `
    + "the event, p = permutation p-value; creator_videos_A = uploads of covering channels after the event vs controls. "
    + "Stability: the same rules applied in the robustness configurations of src/run_phase5.py (other after-window "
    + "lengths, start week + 1, difference-in-differences with control categories, leave-one-out share, baseline "
    + "without sub-events, other significance levels, Holm-adjusted p; post-hoc configurations not counted); "
    + "X of N = profile_stability × profile_configs. "
    + "Category-level profile: rules on the category's view share; channel-level profile: the same rules with the "
    + "covering channels' views (profiles_two_levels.csv). Sparkline: weekly share of event videos (same data as "
    + "the Content chart). Source: data/profiles.json, data/content_weekly.json.";

  const root = figure.querySelector(".profile-cards");
  root.replaceChildren();
  events.forEach((ev) => {
    const p = profiles.events.find((x) => x.id === ev.id);
    const c = content.find((x) => x.id === ev.id);
    const rule = rules.rules.find((r) => r.profile === p.profile);
    console.assert(rule, `${ev.id}: profile "${p.profile}" not found in the rules of profiles.py`);
    card(root, ev, p, c, rule, rules);
  });
}

function card(root, ev, p, c, rule, rules) {
  const el = document.createElement("div");
  el.className = "profile-card";
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-pressed", "false");
  el.setAttribute("aria-label", `${ev.name}: profile "${p.profile}". Show the rule and its stability`);
  el.style.setProperty("--card-color", eventColor(ev.id));

  const inner = document.createElement("div");
  inner.className = "profile-card__inner";
  el.appendChild(inner);

  // ---- front
  const front = document.createElement("div");
  front.className = "profile-card__face profile-card__front";
  const head = document.createElement("div");
  head.className = "profile-card__head";
  const icon = chipIcon(ev.id);
  if (icon) head.appendChild(icon);
  head.appendChild(eventChip(ev));
  const date = document.createElement("span");
  date.className = "profile-card__date mono";
  date.textContent = fmtDate(parse(ev.date_start));
  head.appendChild(date);
  front.appendChild(head);
  const name = document.createElement("p");
  name.className = "profile-card__name";
  name.textContent = p.profile;                 // exactly as in profiles.csv
  front.appendChild(name);
  const spark = document.createElement("div");
  spark.className = "profile-card__spark";
  front.appendChild(spark);
  const flipHint = document.createElement("span");
  flipHint.className = "profile-card__hint mono";
  flipHint.textContent = "rule & stability →";
  front.appendChild(flipHint);
  inner.appendChild(front);
  // 16:9 header: the event's photo in duotone of its color (true color on hover / focus), or its
  // original illustration if the photo slot is incomplete; the event name is written over it.
  eventThumb(ev, { className: "profile-card__media vthumb" }).then(({ thumb, photo }) => {
    const header = document.createElement("div");
    header.className = "profile-card__header";
    const title = document.createElement("span");
    title.className = "profile-card__overlay-title";
    title.setAttribute("aria-hidden", "true");                 // the card's aria-label names the event
    title.textContent = ev.name;
    thumb.appendChild(title);
    header.appendChild(thumb);
    if (photo) {
      const c = creditLine(photo);
      c.classList.add("profile-card__credit");
      const link = c.querySelector("a");
      // the credit link must not flip the card
      link.addEventListener("click", (e2) => e2.stopPropagation());
      link.addEventListener("keydown", (e2) => e2.stopPropagation());
      header.appendChild(c);
    }
    front.prepend(header);
  });

  // ---- back
  const back = document.createElement("div");
  back.className = "profile-card__face profile-card__back";
  const x = agreeing(p.profile_stability, p.profile_configs);
  const cx = agreeing(p.creator_stability, p.creator_configs);
  back.innerHTML = `
    <p class="profile-card__label">Rule (${rules.source}, first matching rule wins)</p>
    <pre class="profile-card__code"><code></code></pre>
    <p class="profile-card__line"><span class="profile-card__label">Stability</span>
      same profile in <strong class="mono">${x} of ${p.profile_configs}</strong> configurations</p>
    ${p.profile_note ? `<p class="profile-card__line profile-card__note mono"></p>` : ""}
    <p class="profile-card__line"><span class="profile-card__label">Category level / channel level</span>
      <span class="mono"></span></p>
    <p class="profile-card__line"><span class="profile-card__label">Creator result</span>
      <span class="mono"></span></p>`;
  back.querySelector("code").textContent = `${rules.setup.join("\n")}\n\n${rule.code}`;
  if (p.profile_note) back.querySelector(".profile-card__note").textContent = p.profile_note;
  const monos = back.querySelectorAll(".profile-card__line > span.mono");
  monos[0].textContent = `${p.profile_category_level} / ${p.profile_channel_level}`
    + (p.differs ? " (differ)" : " (same)");
  monos[1].textContent = `${p.creator_result}, same result in ${cx} of ${p.creator_configs} configurations`;
  inner.appendChild(back);

  root.appendChild(el);
  sparkline(spark, c, ev);

  const toggle = () => {
    const on = el.getAttribute("aria-pressed") !== "true";
    el.setAttribute("aria-pressed", String(on));
    el.classList.toggle("is-flipped", on);
  };
  el.addEventListener("click", toggle);
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  });
  if (reducedMotion) el.classList.add("profile-card--fade");
}

// tiny line of the weekly seed share (no axes; linear segments between weeks, CLAUDE.md §4)
function sparkline(container, c, ev) {
  const w = 220;
  const h = 48;
  const pts = c.sets.seed.map((d) => ({ week: parse(d.week), share: d.share }));
  const x = d3.scaleUtc().domain(d3.extent(pts, (d) => d.week)).range([2, w - 2]);
  const y = d3.scaleLinear().domain([0, d3.max(pts, (d) => d.share)]).range([h - 2, 4]);
  const svg = d3.select(container).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("width", "100%")
    .attr("height", h).attr("preserveAspectRatio", "none").attr("aria-hidden", "true");
  svg.append("path").datum(pts).attr("fill", "none").attr("stroke", eventColor(ev.id)).attr("stroke-width", 1.5)
    .attr("vector-effect", "non-scaling-stroke")
    .attr("d", d3.line().x((d) => x(d.week)).y((d) => y(d.share)).curve(d3.curveLinear));
  const peak = pts.find((d) => d.share === c.peak_share);
  console.assert(peak, `${ev.id}: peak_share not found in the sparkline series`);
  svg.append("circle").attr("cx", x(peak.week)).attr("cy", y(peak.share)).attr("r", 2.5)
    .attr("fill", eventColor(ev.id));
}
