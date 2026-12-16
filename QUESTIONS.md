# QUESTIONS.md — open questions for the team (CLAUDE.md §1.7)

Each item: what is missing or ambiguous, what was done meanwhile, what to decide.

## Open

5. **Missing facts shown as TODO in the page:** GitHub repository link (top bar) and team
   names (footer).
   *Team answer received with placeholders only* ("[URL du dépôt de l'équipe]",
   "[Prénom Nom, ...]"): the actual URL and names are still needed. The visible TODOs stay
   in the page until then.

7. **Two windows called "collection" (step 4).** The timeline draws `collect_start →
   collect_end` from selected_events.csv (t0 − 10 weeks → about t_end + 10 weeks; e.g. E02
   2018-07-16 → 2018-12-03). The weekly content series in content_weekly.json starts earlier,
   at t0 − 26 weeks (E02 2018-03-26; E08 2017-12-11; E12 2018-04-23), and the seed labels of
   event_video_labels.parquet cover those earlier weeks too. So the hero chart shows weeks
   before the band labelled "collection window" on the timeline.
   Nothing was changed: both charts plot the fields exactly as exported, and their captions
   name the fields.
   *Decide:* which wording the captions should use for the two windows (e.g. "seed window"
   vs "collection window"), or whether the timeline band should use another window.

## Resolved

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
   (written in data/README.md).

4. **"Metadata lines read" in stats.json.** `weekly_total_lines` of data_quality_report.txt,
   phase 3 (equal to the checkpoint's `lines_done`).
   **RESOLVED — decision:** confirmed.

6. **Libraries pinned to exact versions** (CLAUDE.md §6): d3 7.9.2, scrollama 3.2.0,
   gsap 3.15.1.
   **RESOLVED — decision:** accepted.
