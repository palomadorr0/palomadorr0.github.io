# data/

JSON files for the website charts, written by `tools/export_data.py` from the
final results of the ADA analysis repo (`results/events/`). Do not edit by hand:
re-run `python tools/export_data.py --ada <path-to-ada-repo>`.

Conventions: floats rounded to 4 decimals, except shares (fractions between 0 and 1,
fields named `share` / `*_share`), kept with 6 decimals; dates as ISO `YYYY-MM-DD`;
missing values as `null`. The only unit conversion is log effect -> percent. Events are identified by `id` (E02, E08, E12) and `slug`.
Effects called `E_D` / `E_A` are log differences (D = during, A = after);
`*_pct` fields are the same effect as a percent change, (exp(x) - 1) * 100.

| File | Source | Content |
|---|---|---|
| `events.json` | `selected_events.csv`, `validation_precision.csv` | One object per event: `id`, `slug`, `name`, `domain`, `timing`, `duration`, `date_start`, `date_end`, `main_category`, `collect_start`, `collect_end` (collection window of selected_events.csv), `date_source_url` (source of the event date), `seed_keywords` (list), `n_seed_videos` (seed videos in the selection window [t0−2, t_end+2]; the headline count, equal to story_numbers.csv `seed_videos_<slug>`), `color_key` (politics / sport / gaming), `precision_seed` {`precision`, `wilson_lo`, `wilson_hi`} (keyword precision of the "seed" stratum). |
| `stats.json` | `story_numbers.csv`, `data_quality_report.txt` | `numbers`: name → {`value`, `shown`} (every headline number, `shown` is the text to display); `metadata_lines_read`: metadata lines read in the phase-3 pass (`weekly_total_lines` in data_quality_report.txt). |
| `content_weekly.json` | `content_weekly.parquet`, `story_numbers.csv`, `footprints_wide.csv` | Per event: `sets` → {set name → list of {`week`, `share`}} where `share` is the weekly share (fraction 0–1) of the main category's uploads that are event videos; `baseline_share` (fraction, mean of the baseline weeks B, `content_share_B_seed`), `peak_share` (fraction, `content_peak_share_seed`), `peak_share_pct` (percent, `content_peak_<slug>` of story_numbers.csv), `ratio_vs_baseline`, `weeks_to_peak`, `weeks_to_return` (weeks from peak back to baseline, `null` if censored), `return_censored`, `weeks_observed_after_peak`. |
| `categories.json` | `event_video_labels.parquet` (source = "seed") | Per event: `total` seed videos over the **full seed window**: from 26 weeks before the event to the end of the collection window (`SEED_LOOKBACK_WEEKS` in src/metadata_pass.py); not the selection window of `n_seed_videos`. Charts of this file must name that window in their caption (QUESTIONS.md #3, #8) and `categories`: list of {`category`, `n_videos`}, top 6 YouTube categories + "Other". |
| `topics.json` | `topics_terms.csv`, `topics_weekly.csv` | Per event: `topics`: list of {`id`, `label`, `n_videos_dominant`, `terms`: top 8 {`term`, `weight`}}; `weekly`: list of {`rel_week` (weeks relative to the event week), `topic`, `n_videos`}. |
| `attention.json` | `attention_two_levels.csv`, `power_mde.csv` | One object per event × `window` (D / A): `category` (category view share, placebo-calibrated) and `channel` (covering channels' views vs matched controls), each {`estimate_pct`, `ci_lo_pct`, `ci_hi_pct`, `p_perm`, `p_holm`, `significant`, `significant_holm`, `n`, `n_meaning`, `ci_type`}; `mde` {`mde_pct_up`, `mde_pct_down`, `observed_pct`, `n_placebo`}: the smallest category-level change detectable against the placebo dates. |
| `placebo.json` | recomputed with the ADA repo's `src.footprints` / `src.run_phase5` functions, checked against `footprints_wide.csv` | Per event: `L` (after-window length, weeks), `n_placebo`, `observed` {`E_D`, `E_A`, `E_D_pct`, `E_A_pct`}, `placebos`: list of {`date` (placebo anchor week), `E_D`, `E_A`, `E_D_pct`, `E_A_pct`}. For the beeswarm. |
| `creators.json` | `creator_matching.csv` (rows with main = True) | Per event: `config`, `n_covering`, `n_controls`, `rows`: list of {`outcome` (videos / views), `window` (D / A), `estimate_pct`, `lo_pct`, `hi_pct`, `p`, `p_holm`, `n_matched`, `matching_reading`}. |
| `profiles.json` | `profiles.csv` joined with `profiles_two_levels.csv` | One object per event: `profile`, `profile_note`, `profile_stability`, `profile_configs`, `creator_result`, `creator_stability`, `creator_configs`, `creator_note`, `profile_category_level`, `profile_channel_level`, `channel_profile_holm`, `differs`, plus `id`, `slug`, `main_category`. |
