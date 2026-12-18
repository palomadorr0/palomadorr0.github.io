# CLAUDE.md — Data story website (EPFL ADA CS-401, P3)

Read this whole file before doing anything. If a prompt conflicts with it, this file wins:
stop and say so instead of guessing.

## 0. Context
- This repo is the data-story website for the ADA project "How do real-world events show up
  on YouTube?" (three 2018 events: Kavanaugh–Ford hearing E02, FIFA World Cup 2018 E08,
  Red Dead Redemption 2 E12; YouNiverse dataset).
- The analysis is FINISHED and lives in ../../final. Its outputs in
  ../../final/results/events/ are the ONLY source of truth for numbers.
- Static site (HTML/CSS/JS, D3, Scrollama, GSAP), served by GitHub Pages. No build step.

## 1. Never fabricate (hard rules)
1. Never put a number on the site that is not in a file produced by code:
   ./data/*.json (exported by tools/export_data.py from ../../final/results/events/).
   No number from memory, from the README prose or from "typical" values.
2. Never invent data. No dummy, simulated, interpolated or "illustrative" data points in any
   chart. If a chart needs data that does not exist yet, stop and tell me which file/field is
   missing. If temporary fake data is ever needed to test a layout, it must live in a file
   named *_FAKE.json, be clearly marked "FAKE" in the chart, and be removed before commit.
   Animated transitions that end on an exact exported value (counters, line drawing, fades)
   are allowed. Data points themselves must never be invented or interpolated.
3. Never invent facts: event dates, keywords, channel names, video titles, quotes, sources,
   dataset sizes. Event facts come from data/events.json (selected_events.csv, with source URLs).
4. Never change the analysis: no new statistics, models, thresholds, windows or definitions.
   No re-running of the pipeline. The ONLY computation allowed outside the existing result
   files is tools/export_data.py, which reformats results and re-exports the placebo
   distributions by calling the existing functions of ../../final/src
   (with its sanity check against footprints_wide.csv).
   Same rule for the content profile: the export may also call F.content_profile
   (existing ADA function only, inputs as in run_phase5.py, checked against
   footprints_wide.csv at 1e-6; the export stops on failure).
6. Unit conversions only as documented: log effects → percent with (exp(x) − 1) × 100.
   Weekly content share → "× usual share" = share / baseline_share (content_share_B_seed), the
   same definition as the exported content ratio (content_peak_ratio_seed); its maximum must
   equal the exported ratio (checked by tools/check_numbers.py).
   Percent of an event's total = count / total × 100 (e.g. categories.json stacked bars).
   Rounding must match story_numbers.csv "shown" values when they exist.
7. If information is missing or ambiguous: do NOT assume. Write it in QUESTIONS.md, leave a
   visible TODO in the page, and tell me.

## 2. Narrative text belongs to the team (course AI policy)
- Generative AI cannot be a co-author: the team writes ALL narrative text of the data story
  (titles that make claims, intro, transitions, interpretations, conclusion).
- Wherever prose is needed, put a visible placeholder:
  <p class="team-text">TEAM TEXT: [what this paragraph should say, factually]</p>
  Do not write the paragraph itself, even as a "draft".
- Allowed text: factual chart captions (what is plotted, units, n, time window, source file),
  axis labels, legends, button labels, accessibility alt text.

## 3. Honest reporting
- Association language only: "is associated with", "coincides with". Never "caused",
  "led to", "made YouTube…".
- Show uncertainty whenever an estimate is shown: confidence intervals, and p-values where
  relevant (permutation p and Holm-corrected p). Say which one is used.
- Non-significant and null results are results: show them with the same visual weight.
  Never hide, drop or downplay an event or a window because the result is weak.
- Respect the project's stated limits: only 3 events (descriptive comparison, no general law);
  keyword precision 0.90 / 0.74 / 0.90 (video counts are upper estimates); category-level
  changes below the detectable effect (power_mde.csv) cannot be seen; channel-level views of
  covering creators ≠ audience growth for the event.
- Profiles ("short spike", "no detectable footprint") are used exactly as in profiles.csv.

## 4. Visual honesty
- Bar charts start at zero; no truncated or broken axes without a visible marker.
- No smoothing, no curve interpolation that creates values between weeks
  (use d3.curveLinear or step curves for weekly data).
- Same scale when charts are meant to be compared side by side; say so if scales differ.
- One fixed color per event across the whole site (politics / sport / gaming variables).
- Every chart: title, axis labels with units, legend if needed, caption with n and source file.

## 5. Traceability
- Every number shown in the page must be rendered from ./data/*.json, not hard-coded in HTML.
  If a number must appear in static text, mark it:
  <span data-src="attention.json:E08.D.category.estimate_pct">+12.8%</span>
- Maintain tools/check_numbers.py: it scans index.html for data-src attributes and verifies
  each value against the JSON. It must pass before every commit.
- data/README.md documents every JSON field and its source CSV.

## 6. Assets and copyright
- No copyrighted images: no YouTube logos, game cover art, FIFA logos, photos of real people,
  screenshots of videos. Use original shapes, icons from an open-licence set (cite the
  licence), or nothing.
- Photos are allowed ONLY if added by the team in assets/img/photos/, under a free licence
  (public domain, CC0, CC BY, CC BY-SA, Unsplash/Pexels licence) and credited. Claude never
  downloads, searches or adds images itself. Still forbidden: logos (FIFA, YouTube),
  game art/screenshots, press photos.
- Libraries only from cdn.jsdelivr.net with pinned versions.

## 7. Working method
- Work one step at a time, only on what the current prompt asks. Do not "improve" other parts.
- After each step: list the files changed, what to check in the browser, and any assumption
  you were forced to make (there should be none).