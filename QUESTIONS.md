# QUESTIONS.md — open questions for the team (CLAUDE.md §1.7)

Each item: what is missing or ambiguous, what was done meanwhile, what to decide.

## Open

5. **Missing facts shown as TODO in the page:** GitHub repository link (top bar) and team
   names (footer).
   *Team answer received with placeholders only* ("[URL du dépôt de l'équipe]",
   "[Prénom Nom, ...]"): the actual URL and names are still needed. The visible TODOs stay
   in the page until then.
   *Step 10:* received again as placeholders ("[URL]", "[names]"): still open. Places to
   fill once known: index.html top bar GitHub link, "Analysis code" link in Methods & data,
   footer "TODO: team names".
   *Team names received (2026-12-18) and written in the footer:* Paloma Dorr, Jacques Fournier,
   Imane Lahrichi, Ozven Fontani. Still open: the repository URL.

## Resolved

10. **Holm p of the main creator comparison (step 8).** The forest plot must show
    "p = … · Holm p = …" for every estimate. For the main comparison
    (footprints.creator_footprint), the result files hold:
    - views, D and A: Holm over 3 events × {D, A} (attention_two_levels.csv, run_phase9.py): shown;
    - uploads, A: Holm over 3 events × {uploads, views} in window A (footprints_wide.csv
      creator_videos_A_p_holm, run_phase5.py): shown;
    - uploads, D: **no Holm p in any result file**. Shown as "Holm p = not computed" with a
      visible TODO (computing it would be a new statistic, CLAUDE.md §1.4);
    - views, A has **two** Holm values (E02 / E08 / E12): 0.342 / 0.507 / 0.012 (attention_two_levels.csv, shown)
      and 0.462 / 0.906 / 0.012 (footprints_wide.csv creator_views_A_p_holm, in the tooltip).
    The matched comparison has one family (3 events × {D, A}, per outcome; creator_matching.csv).
    *Decide:* (a) leave uploads in D without Holm p, or add it to the ADA results;
    (b) which Holm family to show for views in A.
    **RESOLVED — decision.** Three Holm families exist in the ADA code:
    (1) run_phase5.py, 3 events × {uploads, views}, window A only, pre-registered;
    (2) run_phase9.py, 3 events × {D, A}, views only, post-hoc;
    (3) run_phase10.py, matching, per outcome, 3 events × {D, A}.
    Views tab: family (2) for D and A (consistent with attention.json). Uploads tab: family (1).
    Uploads in D (main comparison): in no family because the pre-registered primary window is A:
    shown as "p = …" with "not in a Holm family (primary window = After)" (red TODO removed).
    Matched: family (3). The tooltip also shows the other available Holm value with its family;
    the legend states per tab which family is used and whether it is pre-registered or post-hoc.
    Exported in creators.json (`holm_family`, `holm_note`, `other_holm`).

9. **share_B with 10 decimals (step 6 request).** The request was to export `baseline_share`
   (content_share_B_seed) with 10 decimals so that max(share) / baseline_share matches the
   exported ratios exactly (17.384 / 6.869 / 19.598, tolerance 1e-3). But footprints_wide.csv,
   the only result file with this field, stores it with **6 decimals** (0.003358, 0.015897,
   0.00426): exporting 10 decimals would give the same numbers. With these values the check
   gives 17.3865 / 6.8690 / 19.5969: relative difference < 1e-3 (it passes today), but an
   absolute tolerance of 1e-3 would fail for E02 and E12.
   Getting more decimals needs a computation outside the result files (CLAUDE.md §1.4), e.g.
   (a) recompute the mean of the baseline weeks B from content_weekly.parquet (full precision)
   with the ADA function footprints.windows, checked against footprints_wide.csv to 1e-6
   (like the placebo export); or (b) derive it as peak_share / ratio.
   Nothing was changed: baseline_share stays at 6 decimals and check_numbers.py keeps the
   relative tolerance 1e-3.
   *Decide:* keep as is, or allow (a) or (b).
   **RESOLVED — decision: option (a), through the existing function.** tools/export_data.py
   now calls `footprints.content_profile(num, den, t0, t_end, L)` with the same inputs as
   run_phase5.py (`content_series` on event_video_labels / weekly_upload_counts, seed set,
   L from footprints_wide.csv) and exports `baseline_share`, `peak_share` and the new
   `peak_ratio` at full float precision (the weekly shares too, from content_weekly.parquet).
   The export stops unless content_share_B, content_peak_share and content_peak_ratio match
   footprints_wide.csv to 1e-6 (they do) and the parquet series is the one content_profile used.
   check_numbers.py and content.js now compare max(share) / baseline_share with `peak_ratio`
   at an absolute 1e-6: difference 0 for the three events (17.384010 / 6.868930 / 19.598443).

8. **Window of categories.json vs decision #3 (step 5).** Decision #3 asked the categories
   caption to say "full collection window". With the definitions of #7, this is not exact:
   categories.json counts the seed labels of event_video_labels.parquet, which cover the
   **seed window** (t0 − 26 weeks → collect_end; e.g. E02 2018-03-26 → 2018-12-03), not the
   collection window (±10 weeks). The caption therefore says "over the full seed window (from
   26 weeks before the event to the end of the collection window)", and data/README.md was
   corrected the same way.
   Also: the 100% stacked bars show count / total of the event (a proportion), which is not
   listed among the conversions of CLAUDE.md §1.6.
   **RESOLVED — decision:** the caption "over the full seed window (...)" is correct and kept.
   Percent of the event total (count / total × 100) is an allowed conversion, added to
   CLAUDE.md §1.6.

7. **Two windows called "collection" (step 4).** The timeline draws `collect_start →
   collect_end` from selected_events.csv (t0 − 10 weeks → about t_end + 10 weeks; e.g. E02
   2018-07-16 → 2018-12-03). The weekly content series in content_weekly.json starts earlier,
   at t0 − 26 weeks (E02 2018-03-26; E08 2017-12-11; E12 2018-04-23), and the seed labels of
   event_video_labels.parquet cover those earlier weeks too. So the hero chart shows weeks
   before the band labelled "collection window" on the timeline.
   Nothing was changed: both charts plot the fields exactly as exported, and their captions
   name the fields.
   **RESOLVED — decision:** keep both charts; name the windows by their definition in
   src/metadata_pass.py and src/events.py. Hero caption: "seed window: from 26 weeks before
   the event to the end of the collection window (keyword-matched videos)". Timeline band key
   and tooltip: "collection window (±10 weeks): period used to sample the category's other
   videos".

1. **Location of the ADA repo.** CLAUDE.md said `../ada-final`, but the analysis repo is
   `../../final` (`PROEJET_FINAL/final`).
   **RESOLVED — decision:** keep `../../final`. CLAUDE.md and the usage line of
   `tools/export_data.py` now say `../../final`.

2. **Rounding of shares in content_weekly.json.** Weekly content shares are small fractions
   (e.g. 0.003358): 4 decimals would erase most of them, and a percent conversion is not a
   documented conversion (CLAUDE.md §1.6). Shares (`share`, `baseline_share`, `peak_share`)
   are kept as fractions with 6 decimals; `peak_share_pct` is the percent value of
   story_numbers.csv.
   **RESOLVED — decision:** 6 decimals for shares accepted.

3. **Two different seed-video counts.** `events.json` `n_seed_videos` is
   `n_seed_videos_window` of selected_events.csv (selection window [t0−2, t_end+2]);
   `categories.json` `total` counts the seed videos of event_video_labels.parquet over the
   whole collection window.
   **RESOLVED — decision:** headline counts use the selection-window count (events.json
   `n_seed_videos`, equal to story_numbers.csv `seed_videos_<slug>`). categories.json keeps
   the full collection window, and its chart caption must say "full collection window"
   (written in data/README.md). *Note (step 5): that window is in fact the seed window — see #8.*

4. **"Metadata lines read" in stats.json.** `weekly_total_lines` of data_quality_report.txt,
   phase 3 (equal to the checkpoint's `lines_done`).
   **RESOLVED — decision:** confirmed.

6. **Libraries pinned to exact versions** (CLAUDE.md §6): d3 7.9.2, scrollama 3.2.0,
   gsap 3.15.1.
   **RESOLVED — decision:** accepted.
