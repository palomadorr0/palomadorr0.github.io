// stats.js — stat tiles of the "Data" section.
// Values from data/stats.json; the displayed text is the "shown" value of
// story_numbers.csv when it exists (CLAUDE.md §1.6), otherwise d3.format(",").

import { animateNumber, eventChip } from "../ui.js?v=colors1";
import { loadJSON } from "../data.js?v=colors1";

const d3 = window.d3;
const fmt = d3.format(",");

export async function initStats(figure) {
  const [stats, events] = await Promise.all([
    loadJSON("stats"),
    loadJSON("events"),
  ]);
  const numbers = stats.numbers;

  // one tile: big number + label; `src` is the data-src path (CLAUDE.md §5)
  function tile(value, shown, label, src, colorKey) {
    const div = document.createElement("div");
    div.className = "stat";
    if (colorKey) div.style.setProperty("--stat-color", `var(--c-${colorKey})`);
    const num = document.createElement("span");
    num.className = "stat__value";
    num.dataset.src = src;
    const lab = document.createElement("span");
    lab.className = "stat__label";
    lab.textContent = label;
    div.append(num, lab);
    animateNumber(num, value, fmt, shown);
    return div;
  }

  // a number from story_numbers.csv; stop loudly if it is missing (never invent one)
  function storyNumber(name) {
    const n = numbers[name];
    if (!n) throw new Error(`stats.json: missing number "${name}"`);
    return n;
  }

  // 1. dataset tile
  const top = figure.querySelector(".stat-row--dataset");
  top.replaceChildren(tile(stats.metadata_lines_read, null, "video metadata lines read (YouNiverse)",
    "stats.json:metadata_lines_read"));

  // 2. one group per event: seed videos + covering channels
  const groups = figure.querySelector(".stat-groups");
  groups.replaceChildren(...events.map((ev) => {
    const seed = storyNumber(`seed_videos_${ev.slug}`);
    const cov = storyNumber(`cov_all_${ev.slug}`);
    const g = document.createElement("div");
    g.className = "stat-group";
    g.append(
      eventChip(ev),
      tile(seed.value, seed.shown, "seed videos (selection window)",
        `stats.json:numbers.seed_videos_${ev.slug}`, ev.color_key),
      tile(cov.value, cov.shown, "covering channels",
        `stats.json:numbers.cov_all_${ev.slug}`, ev.color_key),
    );
    return g;
  }));

  figure.querySelector(".caption-full").textContent =
    "Metadata lines read: lines of the YouNiverse video metadata read in the metadata pass "
    + "(data_quality_report.txt, weekly_total_lines). "
    + "Seed videos: videos matching the event's seed keywords in the selection window [t0−2, t_end+2] weeks "
    + "(keyword matches: upper estimates). "
    + "Covering channels: channels with at least one seed video during the event window D, all categories. "
    + `Source: story_numbers.csv (seed_videos_*, cov_all_*), data_quality_report.txt · n = ${events.length} events.`;
}
