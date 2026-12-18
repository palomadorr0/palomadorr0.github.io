"""
export_data.py — turn the final results of the ADA analysis repo into small JSON
files for the website charts.

Usage (from the root of this website repo):
    python tools/export_data.py --ada ../../final
    python tools/export_data.py --ada ../../final --only words   # words.json only (no ADA code needed)

The ADA repo is only READ, never modified. Nothing is re-computed, except the
placebo distribution (data/placebo.json) and the content profile of each event
(baseline share, peak share and peak ratio at full float precision, in
data/content_weekly.json), which call the existing functions of the ADA repo exactly
as its phase-5 pipeline does, and are checked against footprints_wide.csv (to 1e-6)
before anything is written.
"""

import argparse
import datetime
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

# Importing the ADA code must not create __pycache__ folders inside the ADA repo.
sys.dont_write_bytecode = True

# ---------------------------------------------------------------- constants
# The three events of the story: id -> (slug, display name, color key)
EVENTS = {
    "E02": ("kavanaugh_ford_hearing", "Kavanaugh–Ford hearing", "politics"),
    "E08": ("fifa_world_cup_2018", "FIFA World Cup 2018", "sport"),
    "E12": ("red_dead_redemption_2", "Red Dead Redemption 2", "gaming"),
}
SLUG_TO_ID = {slug: eid for eid, (slug, _, _) in EVENTS.items()}
EXPECTED_N_PLACEBO = {"E02": 92, "E08": 80, "E12": 80}

SITE_ROOT = Path(__file__).resolve().parent.parent
OUT = SITE_ROOT / "data"
MAX_BYTES = 200 * 1024   # keep each file under ~200 KB


# ---------------------------------------------------------------- helpers
class Full(float):
    """A value written at full float precision (no rounding): the weekly content shares
    (fractions, often < 0.01, from content_weekly.parquet), the baseline and peak shares and
    the peak ratio recomputed with footprints.content_profile. Full precision lets
    check_numbers.py compare max(share) / baseline_share with the ratio at 1e-6
    (QUESTIONS.md #9). No unit conversion is applied (CLAUDE.md 1.6)."""


def clean(x):
    """Make a value JSON-friendly: round floats to 4 decimals, NaN -> null,
    dates -> ISO strings, numpy types -> Python types."""
    if isinstance(x, dict):
        return {str(k): clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [clean(v) for v in x]
    if isinstance(x, (pd.Timestamp,)):
        return x.date().isoformat()
    if isinstance(x, (np.bool_, bool)):
        return bool(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, Full):
        return None if math.isnan(x) or math.isinf(x) else float(x)
    if isinstance(x, (float, np.floating)):
        x = float(x)
        if math.isnan(x) or math.isinf(x):
            return None
        return round(x, 4)
    if x is pd.NaT or (x is not None and not isinstance(x, str) and pd.isna(x)):
        return None
    return x


def write_json(name, obj, n_records, summary):
    """Write data/<name>, check its size, remember a line for the summary."""
    path = OUT / name
    text = json.dumps(clean(obj), ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    size = path.stat().st_size
    if size > MAX_BYTES:
        sys.exit(f"ERROR: {name} is {size / 1024:.1f} KB, above the {MAX_BYTES // 1024} KB limit")
    summary.append((name, size / 1024, n_records))


def pct(x):
    """Log difference -> percent change: (exp(x) - 1) * 100."""
    return float(np.expm1(x) * 100)


def whole(x):
    """A count of weeks stored as a float in a CSV (e.g. 3.0) -> int; stops if it is not a whole number."""
    if float(x) != int(float(x)):
        sys.exit(f"ERROR: {x!r} is not a whole number of weeks")
    return int(float(x))


def to_bool(s):
    """CSV booleans may be read as bool or as the strings 'True'/'False'."""
    return s.astype(str).str.strip().str.lower() == "true"


# ---------------------------------------------------------------- words (word clouds)
def export_words(res, summary, top=40):
    """Word clouds of #topics: expansion_terms_<event>.csv (phase 4 co-occurrence expansion),
    rows with kept == True and is_seed_term == False, the `top` largest z. No new statistic:
    the rows and values are those of the CSV (z = weighted log-odds with an informative
    Dirichlet prior, Monroe, Colaresi & Quinn 2008, src/text_expansion.py)."""
    out = {}
    p4 = pd.read_csv(res / "phase4_summary.csv").set_index("event_id")
    for eid, (slug, _, _) in EVENTS.items():
        t = pd.read_csv(res / f"expansion_terms_{eid}_{slug}.csv")
        kept = t[to_bool(t.kept) & ~to_bool(t.is_seed_term)].sort_values("z", ascending=False, kind="stable")
        rows = kept.head(top)
        out[eid] = {
            "text_run": str(p4.loc[eid, "text_run"]),
            "kept_terms_total": int(p4.loc[eid, "kept_terms"]),
            "n_rows": int(len(t)),
            "n_kept": int(to_bool(t.kept).sum()),
            "n_seed_terms_excluded": int((to_bool(t.kept) & to_bool(t.is_seed_term)).sum()),
            "n_shown": int(len(rows)),
            "terms": [{"term": str(r.term), "z": float(r.z), "seed_docs": int(r.seed_docs),
                       "neg_docs": int(r.neg_docs)} for r in rows.itertuples()],
        }
    write_json("words.json", out, sum(v["n_shown"] for v in out.values()), summary)


# ---------------------------------------------------------------- 1. events
def export_events(res, summary):
    sel = pd.read_csv(res / "selected_events.csv")
    prec = pd.read_csv(res / "validation_precision.csv")
    prec = prec[prec.stratum == "seed"].set_index("event_id")
    out = []
    for eid, (slug, name, color) in EVENTS.items():
        r = sel[sel.event_id == eid].iloc[0]
        p = prec.loc[eid]
        out.append({
            "id": eid,
            "slug": slug,
            "name": name,
            "domain": r.domain,
            "timing": r.timing,
            "duration": r.duration,
            "date_start": pd.Timestamp(r.date_start),
            "date_end": pd.Timestamp(r.date_end),
            "main_category": r.main_category,
            "collect_start": pd.Timestamp(r.collect_start),
            "collect_end": pd.Timestamp(r.collect_end),
            "date_source_url": r.date_source_url,
            "seed_keywords": [k.strip() for k in str(r.seed_keywords).split(";") if k.strip()],
            "n_seed_videos": int(r.n_seed_videos_window),
            "color_key": color,
            "precision_seed": {"precision": p.precision, "wilson_lo": p.wilson_lo, "wilson_hi": p.wilson_hi},
        })
    write_json("events.json", out, len(out), summary)


# ---------------------------------------------------------------- 2. stats
def metadata_lines_read(report_path):
    """Read 'weekly_total_lines:' (number of metadata lines read in the phase-3 pass)."""
    lines = report_path.read_text(encoding="utf-8").splitlines()
    for i, line in enumerate(lines):
        if line.strip() == "weekly_total_lines:":
            return int(lines[i + 1].strip())
    sys.exit("ERROR: 'weekly_total_lines' not found in data_quality_report.txt")


def export_stats(res, summary):
    sn = pd.read_csv(res / "story_numbers.csv", dtype={"shown": str})
    numbers = {r.name: {"value": r.value, "shown": r.shown} for r in sn.itertuples()}
    out = {
        "numbers": numbers,
        "metadata_lines_read": metadata_lines_read(res / "data_quality_report.txt"),
    }
    write_json("stats.json", out, len(numbers) + 1, summary)


# ---------------------------------------------------------------- 3. content_weekly
def export_content_weekly(res, summary, profiles):
    """profiles: {event id: output of footprints.content_profile} from recompute_content()."""
    cw = pd.read_parquet(res / "content_weekly.parquet")
    cw["week"] = pd.to_datetime(cw["week"])
    wide = pd.read_csv(res / "footprints_wide.csv").set_index("event")
    sn = pd.read_csv(res / "story_numbers.csv").set_index("name").value
    out, n = [], 0
    for eid, (slug, _, _) in EVENTS.items():
        e = cw[cw.event == slug].sort_values("week")
        sets = {}
        for set_name, g in e.groupby("set"):
            # share = fraction of the main category's weekly uploads (as in the parquet, no conversion)
            sets[set_name] = [{"week": w, "share": Full(s)} for w, s in zip(g.week, g.share)]
            n += len(g)
        w = wide.loc[slug]
        cp = profiles[eid]
        censored = bool(w.content_return_censored_seed)
        out.append({
            "id": eid,
            "slug": slug,
            "sets": sets,
            # full precision, from footprints.content_profile (= footprints_wide.csv to 1e-6)
            "baseline_share": Full(cp["content_share_B"]),                 # fraction, content_share_B_seed
            "peak_share": Full(cp["content_peak_share"]),                  # fraction, content_peak_share_seed
            "peak_ratio": Full(cp["content_peak_ratio"]),                  # peak_share / baseline_share, content_peak_ratio_seed
            "peak_share_pct": sn[f"content_peak_{slug}"],                  # percent, as in story_numbers.csv
            "ratio_vs_baseline": sn[f"content_ratio_{slug}"],
            "weeks_to_peak": int(w.content_weeks_to_peak_seed),
            # null when the share never returned to baseline inside the collected weeks
            "weeks_to_return": None if censored else whole(sn[f"content_back_{slug}"]),
            "return_censored": censored,
            "weeks_observed_after_peak": int(w.content_weeks_observed_after_peak_seed),
        })
    write_json("content_weekly.json", out, n, summary)


# ---------------------------------------------------------------- 4. categories
def export_categories(res, summary, top=6):
    lab = pd.read_parquet(res / "event_video_labels.parquet", columns=["display_id", "event_id", "source", "categories"])
    lab = lab[(lab.source == "seed") & lab.event_id.isin(EVENTS)]
    # never invent a category label: stop if some videos have none
    if lab.categories.isna().any() or (lab.categories == "").any():
        sys.exit("ERROR: seed videos without a category in event_video_labels.parquet (see QUESTIONS.md)")
    out, n = [], 0
    for eid, (slug, _, _) in EVENTS.items():
        counts = lab[lab.event_id == eid].drop_duplicates("display_id").categories.value_counts()
        rows = [{"category": c, "n_videos": int(v)} for c, v in counts.head(top).items()]
        rest = int(counts.iloc[top:].sum())
        if rest:
            rows.append({"category": "Other", "n_videos": rest})
        out.append({"id": eid, "slug": slug, "total": int(counts.sum()), "categories": rows})
        n += len(rows)
    write_json("categories.json", out, n, summary)


# ---------------------------------------------------------------- 5. topics
def export_topics(res, summary, n_terms=8):
    terms = pd.read_csv(res / "topics_terms.csv")
    weekly = pd.read_csv(res / "topics_weekly.csv")
    summary_csv = pd.read_csv(res / "topics_summary.csv").set_index("event_id")
    out, n = [], 0
    for eid, (slug, _, _) in EVENTS.items():
        t = terms[terms.event_id == eid]
        topics = []
        for tid, g in t.groupby("topic"):
            g = g.sort_values("rank").head(n_terms)
            topics.append({
                "id": int(tid),
                "label": g.topic_label.iloc[0],
                "n_videos_dominant": int(g.n_videos_dominant.iloc[0]),
                "terms": [{"term": r.term, "weight": r.weight} for r in g.itertuples()],
            })
        w = weekly[weekly.event_id == eid].sort_values(["rel_week", "topic"])
        series = [{"rel_week": int(r.rel_week), "topic": int(r.topic), "n_videos": int(r.n_videos)}
                  for r in w.itertuples()]
        sm = summary_csv.loc[eid]
        summ = {"n_videos": int(sm.n_videos), "n_vocab": int(sm.n_vocab), "k": int(sm.k),
                "stability": sm.stability, "n_unassigned": int(sm.n_unassigned),
                "lda_vs_nmf_jaccard": sm.lda_vs_nmf_jaccard}
        # the weekly counts (all topics + unassigned) must add up to the corpus size
        if sum(r["n_videos"] for r in series) != summ["n_videos"]:
            sys.exit(f"ERROR: topics_weekly.csv total for {eid} != topics_summary.csv n_videos")
        out.append({"id": eid, "slug": slug, "summary": summ, "topics": topics, "weekly": series})
        n += len(topics) + len(series)
    write_json("topics.json", out, n, summary)


# ---------------------------------------------------------------- 6. attention
def export_attention(res, summary):
    att = pd.read_csv(res / "attention_two_levels.csv")
    mde = pd.read_csv(res / "power_mde.csv").set_index(["event_id", "window"])
    level_key = {"category view share": "category", "covering channels' views": "channel"}
    unknown = set(att.level) - set(level_key)
    if unknown:
        sys.exit(f"ERROR: unexpected levels in attention_two_levels.csv: {unknown}")
    out = []
    for eid, (slug, _, _) in EVENTS.items():
        for window in ("D", "A"):
            rec = {"id": eid, "slug": slug, "window": window}
            for r in att[(att.event_id == eid) & (att.window == window)].itertuples():
                rec[level_key[r.level]] = {
                    "estimate_pct": r.estimate_pct, "ci_lo_pct": r.ci_lo_pct, "ci_hi_pct": r.ci_hi_pct,
                    "p_perm": r.p_perm, "p_holm": r.p_holm,
                    "significant": str(r.significant) == "True",
                    "significant_holm": str(r.significant_holm) == "True",
                    "n": int(r.n), "n_meaning": r.n_meaning, "ci_type": r.ci_type,
                }
            m = mde.loc[(eid, window)]
            rec["mde"] = {"mde_pct_up": m.mde_pct_up, "mde_pct_down": m.mde_pct_down,
                          "observed_pct": m.observed_pct, "n_placebo": int(m.n_placebo)}
            out.append(rec)
    write_json("attention.json", out, len(out), summary)


# ---------------------------------------------------------------- ADA code (read only)
def load_ada(ada):
    """Import the ADA repo's functions and load the phase-5 inputs once (as run_phase5.run does)."""
    sys.path.insert(0, str(ada))
    import src.footprints as F       # noqa: E402  (ADA code, read only)
    import src.run_phase5 as R5      # noqa: E402
    cw, weekly, labels, sel = R5.load_inputs()
    cand = R5.V.candidates().set_index("event")
    return {"F": F, "R5": R5, "cw": cw, "weekly": weekly, "labels": labels, "sel": sel, "cand": cand}


# ---------------------------------------------------------------- 3b. content profile (QUESTIONS #9)
def recompute_content(adac, res):
    """Content profile of each event with footprints.content_profile, called with the same inputs
    as run_phase5.run (content_series on event_video_labels / weekly_upload_counts, seed set,
    L from footprints_wide.csv). Checked against footprints_wide.csv to 1e-6; stops on failure.
    Returns {event id: content_profile output}."""
    F, R5 = adac["F"], adac["R5"]
    wide = pd.read_csv(res / "footprints_wide.csv").set_index("event")
    cwp = pd.read_parquet(res / "content_weekly.parquet")
    cwp["week"] = pd.to_datetime(cwp["week"])
    out, errors = {}, []
    for eid, (slug, _, _) in EVENTS.items():
        ev = adac["cand"].loc[slug]
        L = int(wide.loc[slug, "L"])
        num, den = F.content_series(adac["labels"], adac["weekly"], slug, ev.main_category, expanded=False)
        cp, share = F.content_profile(num, den, ev.t0, ev.t_end, L)
        w = wide.loc[slug]
        for k in ("content_share_B", "content_peak_share", "content_peak_ratio"):
            if not abs(cp[k] - w[f"{k}_seed"]) <= 1e-6:
                errors.append(f"{eid}: {k} {cp[k]!r} vs footprints_wide {w[f'{k}_seed']!r}")
        # the weekly series written in content_weekly.json (from the parquet) must be the one
        # content_profile used, so that its maximum / baseline equals the ratio
        pq = cwp[(cwp.event == slug) & (cwp.set == "seed")].set_index("week").share.sort_index()
        if not (pq.index.equals(share.index) and np.array_equal(pq.values, share.values)):
            errors.append(f"{eid}: content_weekly.parquet seed series differs from content_profile's series")
        if cp["content_peak_share"] not in set(pq.values):
            errors.append(f"{eid}: peak share is not one of the weekly shares")
        out[eid] = cp
    if errors:
        sys.exit("ERROR: content profile sanity check FAILED:\n  " + "\n  ".join(errors))
    return out


# ---------------------------------------------------------------- 7. placebo
def export_placebo(adac, res, summary):
    """Recompute the placebo distribution with the ADA repo's own functions,
    then check it against footprints_wide.csv before writing anything."""
    F, R5 = adac["F"], adac["R5"]
    wide = pd.read_csv(res / "footprints_wide.csv").set_index("event")
    cw, sel, cand = adac["cw"], adac["sel"], adac["cand"]
    sel_ev = cand.loc[sel.event].reset_index()

    out, n, errors = [], 0, []
    for event in sel.event:
        eid = SLUG_TO_ID.get(event)
        if eid is None:                      # not one of the three story events
            continue
        ev = cand.loc[event]
        cat = ev.main_category
        dur = int((ev.t_end - ev.t0) / R5.W)
        L = int(wide.loc[event, "L"])
        y = np.log(F.series(cw, cat))
        excl = R5.excl_windows(sel_ev, cat)
        anchors = F.placebo_anchors([ev.t0], dur, L, excl)
        placebos = [(p, F.effect(y, p, dur, L)) for p in anchors]
        placebos = [(p, e) for p, e in placebos if e is not None]
        observed = F.effect(y, ev.t0, dur, L)

        # ---- sanity check against the published results
        w = wide.loc[event]
        if len(placebos) != int(w.n_placebo) or len(placebos) != EXPECTED_N_PLACEBO[eid]:
            errors.append(f"{eid}: n_placebo {len(placebos)} vs footprints_wide {int(w.n_placebo)} "
                          f"(expected {EXPECTED_N_PLACEBO[eid]})")
        for k in ("E_D", "E_A"):
            if abs(observed[k] - w[k]) > 1e-6:
                errors.append(f"{eid}: observed {k} {observed[k]:.8f} vs footprints_wide {w[k]:.8f}")

        out.append({
            "id": eid,
            "slug": event,
            "L": L,
            "n_placebo": len(placebos),
            "observed": {"E_D": observed["E_D"], "E_A": observed["E_A"],
                         "E_D_pct": pct(observed["E_D"]), "E_A_pct": pct(observed["E_A"])},
            "placebos": [{"date": p, "E_D": e["E_D"], "E_A": e["E_A"],
                          "E_D_pct": pct(e["E_D"]), "E_A_pct": pct(e["E_A"])} for p, e in placebos],
        })
        n += len(placebos)

    if len(out) != len(EVENTS):
        errors.append(f"only {len(out)} of the {len(EVENTS)} events found in selected_events.csv")
    if errors:
        sys.exit("ERROR: placebo sanity check FAILED:\n  " + "\n  ".join(errors))
    write_json("placebo.json", out, n, summary)


# ---------------------------------------------------------------- 8. creators
FUNNEL_FIELDS = ["covering_channels_all_categories", "covering_other_channel_category", "covering_absent_from_panel",
                 "covering_main_category", "covering_dropped_incomplete_weeks", "covering_used", "control_pool"]
# The three Holm families of the ADA code (QUESTIONS.md #10, team decision)
HOLM_FAMILY = {
    1: {"id": 1, "tests": "3 events × {uploads, views}, window A only", "registration": "pre-registered",
        "source": "run_phase5.py (footprints_wide.csv creator_videos_A_p_holm, creator_views_A_p_holm)"},
    2: {"id": 2, "tests": "3 events × {D, A}, covering channels' views", "registration": "post-hoc",
        "source": "run_phase9.py (attention_two_levels.csv p_holm)"},
    3: {"id": 3, "tests": "3 events × {D, A}, per outcome, matched comparison",
        "registration": "post-hoc (specified before computing)",
        "source": "run_phase10.py (creator_matching.csv p_holm)"},
}
NOT_IN_FAMILY = "not in a Holm family (primary window = After)"


def export_creators(res, summary):
    """p-values are written as in the CSVs (6 decimals, Full): 4 decimals would turn a Holm p of 0.049975 into 0.05.
    Per event: the covering-channel funnel (footprints_wide.csv) and, per outcome x window, the main creator
    comparison (footprints.creator_footprint: covering channels vs size-quintile re-weighted active controls,
    footprints_wide.csv creator_*) next to the propensity-score matched comparison (creator_matching.csv, main)."""
    wide = pd.read_csv(res / "footprints_wide.csv").set_index("event")
    cm = pd.read_csv(res / "creator_matching.csv")
    cm = cm[to_bool(cm["main"])]
    att = pd.read_csv(res / "attention_two_levels.csv")
    att = att[att.level == "covering channels' views"].set_index(["event_id", "window"])
    out, n, errors = [], 0, []
    for eid, (slug, _, _) in EVENTS.items():
        w = wide.loc[slug]
        e = cm[cm.event_id == eid]
        if e.empty:
            sys.exit(f"ERROR: no main row for {eid} in creator_matching.csv")
        funnel = {k: int(w[k]) for k in FUNNEL_FIELDS}
        if int(e.n_covering.iloc[0]) != funnel["covering_used"] or int(e.n_controls.iloc[0]) != funnel["control_pool"]:
            errors.append(f"{eid}: creator_matching n_covering / n_controls != footprints_wide covering_used / control_pool")
        rows = []
        for o in ("views", "videos"):
            for wn in ("D", "A"):
                k = f"creator_{o}_{wn}"
                m = e[(e.outcome == o) & (e.window == wn)].iloc[0]
                # consistency: the matched file carries the main estimate next to the matched one
                if abs(m.weighted_estimate - w[k]) > 1e-6 or abs(m.weighted_p - w[k + "_p"]) > 1e-6:
                    errors.append(f"{eid} {o} {wn}: creator_matching weighted_estimate / weighted_p != footprints_wide {k}")
                # Holm family per QUESTIONS.md #10: views -> family 2 (D and A), uploads -> family 1 (A only),
                # uploads in D -> none; the other available Holm value goes to "other_holm"
                other = []
                if o == "views":
                    a = att.loc[(eid, wn)]
                    if abs(a.estimate_log - w[k]) > 1e-6 or abs(a.p_perm - w[k + "_p"]) > 1e-6:
                        errors.append(f"{eid} {wn}: attention_two_levels channel row != footprints_wide {k}")
                    p_holm, family, note = Full(a.p_holm), HOLM_FAMILY[2], None
                    if wn == "A":
                        other.append({"p_holm": Full(w[k + "_p_holm"]), "holm_family": HOLM_FAMILY[1]})
                elif wn == "A":
                    p_holm, family, note = Full(w[k + "_p_holm"]), HOLM_FAMILY[1], None
                else:
                    p_holm, family, note = None, None, NOT_IN_FAMILY
                main = {"estimate_pct": pct(w[k]), "lo_pct": pct(w[k + "_lo"]), "hi_pct": pct(w[k + "_hi"]),
                        "p": Full(w[k + "_p"]), "p_holm": p_holm, "holm_family": family, "holm_note": note,
                        "other_holm": other,
                        "n_covering": funnel["covering_used"], "n_controls": funnel["control_pool"],
                        "ci_type": "bootstrap over channels (2.5-97.5%)"}
                matched = {"estimate_pct": m.estimate_pct, "lo_pct": m.lo_pct, "hi_pct": m.hi_pct,
                           "p": Full(m.p), "p_holm": Full(m.p_holm), "holm_family": HOLM_FAMILY[3], "holm_note": None,
                           "other_holm": [],
                           "n_matched": int(m.n_matched), "dropped_by_caliper": int(m.dropped_by_caliper),
                           "distinct_controls": int(m.distinct_controls), "matching_reading": m.matching_reading}
                rows.append({"outcome": o, "window": wn, "main": main, "matched": matched})
        out.append({"id": eid, "slug": slug, "config": e.config.iloc[0], "funnel": funnel, "rows": rows})
        n += len(rows)
    if errors:
        sys.exit("ERROR: creators sanity check FAILED:\n  " + "\n  ".join(errors))
    write_json("creators.json", out, n, summary)


# ---------------------------------------------------------------- 9. profiles
def profile_rules(ada):
    """The rules of src/profiles.py classify(), quoted from the code (read with ast, nothing executed):
    for each `return "<profile>"` its condition as written in the source, in order (first match wins)."""
    import ast
    src = (ada / "src" / "profiles.py").read_text(encoding="utf-8")
    tree = ast.parse(src)
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "classify")
    defaults = {a.arg: ast.literal_eval(d) for a, d in zip(fn.args.args[-len(fn.args.defaults):], fn.args.defaults)}
    setup, rules = [], []
    for node in fn.body:
        if isinstance(node, ast.If) and isinstance(node.body[-1], ast.Return):
            rules.append({"profile": ast.literal_eval(node.body[-1].value),
                          "code": ast.get_source_segment(src, node).strip()})
        elif isinstance(node, ast.Return):
            rules.append({"profile": ast.literal_eval(node.value), "code": ast.get_source_segment(src, node).strip()})
        elif isinstance(node, ast.Assign):
            setup.append(ast.get_source_segment(src, node).strip())
    profiles = ast.literal_eval(next(n.value for n in tree.body if isinstance(n, ast.Assign)
                                     and n.targets[0].id == "PROFILES"))
    if [r["profile"] for r in rules] != profiles:
        sys.exit("ERROR: profiles.py rules do not follow PROFILES order")
    return {"doc": ast.get_docstring(tree).strip(), "defaults": defaults, "setup": setup, "rules": rules,
            "source": "src/profiles.py classify()"}


def export_profiles(res, summary, ada):
    p = pd.read_csv(res / "profiles.csv")
    p2 = pd.read_csv(res / "profiles_two_levels.csv")
    m = p.merge(p2, on=["event", "event_id"], how="inner", validate="one_to_one")
    m = m[m.event_id.isin(EVENTS)]
    out = []
    for eid in EVENTS:
        r = m[m.event_id == eid].iloc[0].to_dict()
        r["differs"] = str(r["differs"]) == "True"
        r["id"], r["slug"] = r.pop("event_id"), r.pop("event")
        out.append(r)
    rules = profile_rules(ada)
    for r in out:
        if r["profile"] not in [x["profile"] for x in rules["rules"]]:
            sys.exit(f"ERROR: profile {r['profile']!r} of {r['id']} is not one of profiles.py's rules")
    write_json("profiles.json", {"events": out, "rules": rules}, len(out), summary)


# ---------------------------------------------------------------- 10. validation (limits)
def export_validation(res, ada, summary):
    """Precision per stratum with Wilson 95% intervals (validation_precision.csv, story events only) and the
    agreement measures (validation_agreement.csv). Stratum labels from src/story_figures.py STRATUM (read with ast)."""
    import ast
    src = (ada / "src" / "story_figures.py").read_text(encoding="utf-8")
    labels = next(ast.literal_eval(n.value) for n in ast.parse(src).body
                  if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) == "STRATUM")
    prec = pd.read_csv(res / "validation_precision.csv")
    prec = prec[prec.event_id.isin(EVENTS)]
    order = list(labels)
    out = {"strata": [{"stratum": k, "label": v} for k, v in labels.items()], "precision": [], "agreement": []}
    for r in prec.itertuples():
        if r.stratum not in labels:
            sys.exit(f"ERROR: unknown stratum {r.stratum!r} in validation_precision.csv")
        out["precision"].append({"id": r.event_id, "stratum": r.stratum, "labelled": int(r.labelled),
                                 "unlabelled": int(r.unlabelled), "precision": r.precision,
                                 "wilson_lo": r.wilson_lo, "wilson_hi": r.wilson_hi})
    out["precision"].sort(key=lambda d: (list(EVENTS).index(d["id"]), order.index(d["stratum"])))
    ag = pd.read_csv(res / "validation_agreement.csv")
    for r in ag.itertuples():
        out["agreement"].append({"scope": r.scope, "annotator_C_file": r.annotator_C_file, "n_rows": int(r.n_rows),
                                 "measure": r.measure, "value": r.value})
    write_json("validation.json", out, len(out["precision"]) + len(out["agreement"]), summary)


# ---------------------------------------------------------------- meta (reproducibility)
def git_read(ada, *args):
    """Run a read-only git command in the ADA repo (--no-optional-locks: git does not even
    refresh its index file)."""
    out = subprocess.run(["git", "--no-optional-locks", "-C", str(ada), *args],
                         capture_output=True, text=True, check=True)
    return out.stdout.strip()


def export_meta(ada, summary):
    """Date of this export and the ADA commit it was read from (shown in the page footer)."""
    dirty = git_read(ada, "status", "--porcelain")
    out = {
        "exported": datetime.date.today().isoformat(),
        "ada_commit": git_read(ada, "rev-parse", "HEAD"),
        "ada_commit_date": git_read(ada, "log", "-1", "--format=%cs"),
        "ada_dirty": bool(dirty),
        "ada_dirty_paths": len(dirty.splitlines()) if dirty else 0,
    }
    write_json("meta.json", out, 1, summary)


# ---------------------------------------------------------------- data/README.md
README = """# data/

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
| `content_weekly.json` | `content_weekly.parquet`, `story_numbers.csv`, `footprints_wide.csv`; `baseline_share`, `peak_share`, `peak_ratio` recomputed with the ADA repo's `src.footprints.content_profile` (inputs as in `src.run_phase5`), checked against `footprints_wide.csv` to 1e-6 | Per event: `sets` → {set name → list of {`week`, `share`}} where `share` is the weekly share (fraction 0–1, full float precision) of the main category's uploads that are event videos; `baseline_share` (fraction, full precision, mean of the baseline weeks B = `content_share_B_seed`), `peak_share` (fraction, full precision, `content_peak_share_seed`), `peak_ratio` (peak_share / baseline_share, full precision, `content_peak_ratio_seed`), `peak_share_pct` (percent, `content_peak_<slug>` of story_numbers.csv), `ratio_vs_baseline` (story_numbers.csv value, 4 decimals), `weeks_to_peak`, `weeks_to_return` (weeks from peak back to baseline, `null` if censored), `return_censored`, `weeks_observed_after_peak`. |
| `categories.json` | `event_video_labels.parquet` (source = "seed") | Per event: `total` seed videos over the **full seed window**: from 26 weeks before the event to the end of the collection window (`SEED_LOOKBACK_WEEKS` in src/metadata_pass.py); not the selection window of `n_seed_videos`. Charts of this file must name that window in their caption (QUESTIONS.md #3, #8) and `categories`: list of {`category`, `n_videos`}, top 6 YouTube categories + "Other". |
| `topics.json` | `topics_terms.csv`, `topics_weekly.csv`, `topics_summary.csv` | Per event: `summary` {`n_videos` (seed videos in the collection window with text), `n_vocab`, `k` (number of NMF topics, chosen by top-term stability), `stability`, `n_unassigned` (videos with no dominant topic, topic −1 in `weekly`), `lda_vs_nmf_jaccard`}; `topics`: list of {`id`, `label`, `n_videos_dominant`, `terms`: top 8 {`term`, `weight`}}; `weekly`: list of {`rel_week` (weeks relative to the event week: round((upload week − Monday of date_start) / 7 days), src/topics.py), `topic` (−1 = unassigned), `n_videos`}. |
| `attention.json` | `attention_two_levels.csv`, `power_mde.csv` | One object per event × `window` (D / A): `category` (category view share, placebo-calibrated) and `channel` (covering channels' views vs matched controls), each {`estimate_pct`, `ci_lo_pct`, `ci_hi_pct`, `p_perm`, `p_holm`, `significant`, `significant_holm`, `n`, `n_meaning`, `ci_type`}; `mde` {`mde_pct_up`, `mde_pct_down`, `observed_pct`, `n_placebo`}: the smallest category-level change detectable against the placebo dates. |
| `placebo.json` | recomputed with the ADA repo's `src.footprints` / `src.run_phase5` functions, checked against `footprints_wide.csv` | Per event: `L` (after-window length, weeks), `n_placebo`, `observed` {`E_D`, `E_A`, `E_D_pct`, `E_A_pct`}, `placebos`: list of {`date` (placebo anchor week), `E_D`, `E_A`, `E_D_pct`, `E_A_pct`}. For the beeswarm. |
| `creators.json` | `footprints_wide.csv` (funnel, main creator comparison), `creator_matching.csv` (rows with main = True), `attention_two_levels.csv` (Holm p of the views) | Per event: `config` (matching configuration), `funnel` {`covering_channels_all_categories`, `covering_other_channel_category`, `covering_absent_from_panel`, `covering_main_category`, `covering_dropped_incomplete_weeks`, `covering_used`, `control_pool`} (channel counts, see `src/footprints.py` creator_panel / creator_footprint); `rows`: one per `outcome` (views / videos = uploads) × `window` (D / A), each with `main` (main comparison, `src.footprints.creator_footprint`: {`estimate_pct`, `lo_pct`, `hi_pct` (percent, (exp(x) − 1) × 100 of the log1p difference-in-differences and its bootstrap interval), `p` (permutation within size quintiles; p-values with the 6 decimals of the CSVs), `p_holm` (`null` for uploads in D), `holm_family` ({`id` 1–3, `tests`, `registration`, `source`}: views → family 2, uploads → family 1, uploads in D → `null`), `holm_note` (uploads in D: not in a Holm family, primary window = After), `other_holm` (the other available Holm value: list of {`p_holm`, `holm_family`}), `n_covering`, `n_controls`, `ci_type`}) and `matched` (propensity-score 1:1 matching, `creator_matching.csv`: {`estimate_pct`, `lo_pct`, `hi_pct`, `p`, `p_holm`, `holm_family` (family 3), `holm_note`, `other_holm`, `n_matched`, `dropped_by_caliper`, `distinct_controls`, `matching_reading`}). |
| `profiles.json` | `profiles.csv` joined with `profiles_two_levels.csv`; rules quoted from `src/profiles.py` | Object: `events`: one object per event: `profile`, `profile_note`, `profile_stability`, `profile_configs`, `creator_result`, `creator_stability`, `creator_configs`, `creator_note`, `profile_category_level`, `profile_channel_level`, `channel_profile_holm`, `differs`, plus `id`, `slug`, `main_category`; `rules`: {`doc` (module docstring), `defaults` (alpha, min_placebo of classify()), `setup` (lines defining sD, sA, cp), `rules`: list of {`profile`, `code` (the if/return lines of classify(), verbatim, in order: first match wins)}, `source`}. |
| `meta.json` | `git` in the ADA repo (read only), date of the export | `exported` (date this export ran, YYYY-MM-DD), `ada_commit` (`git rev-parse HEAD` of the ADA repo), `ada_commit_date` (commit date), `ada_dirty` (true if the ADA repo had uncommitted changes, `git status --porcelain`), `ada_dirty_paths` (how many). Shown in the page footer ("Reproducibility"). |
| `validation.json` | `validation_precision.csv` (E02, E08, E12), `validation_agreement.csv`, stratum labels from `src/story_figures.py` STRATUM | `strata`: list of {`stratum`, `label`}; `precision`: list of {`id`, `stratum`, `labelled`, `unlabelled`, `precision` (0–1), `wilson_lo`, `wilson_hi` (Wilson 95% interval)}; `agreement`: list of {`scope`, `annotator_C_file`, `n_rows`, `measure`, `value`}. |
| `words.json` | `expansion_terms_<event>.csv` (phase 4 co-occurrence expansion, `src/text_expansion.py`), `phase4_summary.csv` | Per event id: `text_run` (text used: `title+tags` or with description, phase4_summary.csv), `kept_terms_total` (all kept terms, phase4_summary.csv `kept_terms`; the CSV lists only the highest-z rows), `n_rows` (rows of the CSV), `n_kept` (rows of the CSV with `kept` == True), `n_seed_terms_excluded` (kept rows with `is_seed_term` == True, left out), `n_shown`; `terms`: the top 40 kept non-seed terms by `z`, list of {`term`, `z` (weighted log-odds score with an informative Dirichlet prior, Monroe, Colaresi & Quinn 2008: seed videos vs a sample of main-category videos of the same weeks), `seed_docs` (seed videos containing the term), `neg_docs` (sampled main-category videos containing the term)}. Word clouds of #topics. |
"""


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ada", required=True, help="path to the ADA analysis repo (read only)")
    ap.add_argument("--only", choices=["words"],
                    help="export only this file (words.json: a plain CSV reformatting, needs no ADA code) "
                         "and data/README.md; the other files are left as they are")
    args = ap.parse_args()
    ada = Path(args.ada).expanduser().resolve()
    res = ada / "results" / "events"
    if not res.is_dir():
        sys.exit(f"ERROR: {res} not found. Is --ada the root of the ADA repo?")
    OUT.mkdir(exist_ok=True)

    summary = []
    if args.only == "words":
        export_words(res, summary)
        (OUT / "README.md").write_text(README, encoding="utf-8")
        for name, kb, n in summary:
            print(f"{name:<22}{kb:>10.1f} KB{n:>10} records")
        return
    # the recomputed parts run first: if a sanity check fails, nothing is written
    adac = load_ada(ada)
    profiles = recompute_content(adac, res)
    export_placebo(adac, res, summary)
    export_events(res, summary)
    export_stats(res, summary)
    export_content_weekly(res, summary, profiles)
    export_categories(res, summary)
    export_topics(res, summary)
    export_attention(res, summary)
    export_creators(res, summary)
    export_profiles(res, summary, ada)
    export_validation(res, ada, summary)
    export_words(res, summary)
    export_meta(ada, summary)
    (OUT / "README.md").write_text(README, encoding="utf-8")

    order = ["events.json", "stats.json", "content_weekly.json", "categories.json", "topics.json",
             "attention.json", "placebo.json", "creators.json", "profiles.json", "validation.json", "words.json", "meta.json"]
    summary.sort(key=lambda s: order.index(s[0]))
    print(f"\n{'file':<22}{'size (KB)':>10}{'records':>10}")
    print("-" * 42)
    for name, kb, n in summary:
        print(f"{name:<22}{kb:>10.1f}{n:>10}")
    print("-" * 42)
    print(f"{'total':<22}{sum(s[1] for s in summary):>10.1f}{sum(s[2] for s in summary):>10}")
    print("\ncontent profile sanity check (footprints_wide.csv, 1e-6): OK")
    print("placebo sanity check: OK")


if __name__ == "__main__":
    main()
