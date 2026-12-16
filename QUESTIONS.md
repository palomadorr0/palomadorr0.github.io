# QUESTIONS.md — open questions for the team (CLAUDE.md §1.7)

Each item: what is missing or ambiguous, what was done meanwhile, what to decide.

## Open

5. **Missing facts shown as TODO in the page:** GitHub repository link (top bar) and team
   names (footer).
   *Team answer received with placeholders only* ("[URL du dépôt de l'équipe]",
   "[Prénom Nom, ...]"): the actual URL and names are still needed. The visible TODOs stay
   in the page until then.

8. **Window of categories.json vs decision #3 (step 5).** Decision #3 asked the categories
   caption to say "full collection window". With the definitions of #7, this is not exact:
   categories.json counts the seed labels of event_video_labels.parquet, which cover the
   **seed window** (t0 − 26 weeks → collect_end; e.g. E02 2018-03-26 → 2018-12-03), not the
   collection window (±10 weeks). The caption therefore says "over the full seed window (from
   26 weeks before the event to the end of the collection window)", and data/README.md was
   corrected the same way.
   Also: the 100% stacked bars show count / total of the event (a proportion), which is not
   listed among the conversions of CLAUDE.md §1.6.
   *Confirm* the caption wording, and whether "count / event total" should be added to §1.6.

## Resolved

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
