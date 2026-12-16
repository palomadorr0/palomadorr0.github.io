# QUESTIONS.md — open questions for the team (CLAUDE.md §1.7)

Each item: what is missing or ambiguous, what was done meanwhile, what to decide.

1. **Location of the ADA repo.** CLAUDE.md says `../ada-final`, but on this machine the
   analysis repo is `../../final` (`PROEJET_FINAL/final`). `tools/export_data.py` takes the
   path as `--ada`, so it was run with `--ada ../../final`.
   *Decide:* keep this path, or move/rename the repo and update CLAUDE.md.

2. **Rounding of shares in content_weekly.json.** The step-2 prompt asked for 4 decimals
   everywhere, but weekly content shares are small fractions (e.g. 0.003358): 4 decimals would
   erase most of them, and converting them to percent is not a documented conversion
   (CLAUDE.md §1.6). Shares (`share`, `baseline_share`, `peak_share`) are therefore kept as
   fractions with 6 decimals (the precision of the ADA result CSVs); `peak_share_pct` is the
   percent value as given in story_numbers.csv.
   *Decide:* is 6 decimals for shares acceptable?

3. **Two different seed-video counts.** `events.json` `n_seed_videos` (9,180 / 19,409 /
   13,046) is `n_seed_videos_window` of selected_events.csv: the selection count window
   [t0−2, t_end+2]. `categories.json` `total` (e.g. 12,289 for E02) counts the seed videos of
   event_video_labels.parquet over the whole collection window.
   *Decide:* which count the page shows where, and how the caption names the window.

4. **"Metadata lines read" in stats.json.** Taken as `weekly_total_lines` (72,924,794) of
   data_quality_report.txt, phase 3 (equal to the checkpoint's `lines_done`).
   *Confirm* this is the number meant.

5. **Missing facts shown as TODO in the page:** GitHub repository link (top bar) and team
   names (footer).

6. **Libraries pinned to exact versions.** CLAUDE.md §6 asks for pinned versions; the first
   prompt said pinned *major* versions (d3@7, scrollama@3, gsap@3). Exact versions are now
   used: d3 7.9.2, scrollama 3.2.0, gsap 3.15.1. *Confirm.*
