"""
check_numbers.py — verify every number written by hand in index.html against data/*.json.

Usage (from the root of this website repo; run it before every commit, CLAUDE.md §5):
    python tools/check_numbers.py

A number in static text must be marked with a data-src attribute:
    <span data-src="attention.json:E08.D.category.estimate_pct">+12.8%</span>

data-src = "<file>:<path>". The path is a dot-separated list of keys:
  - in an object, the key is a field name ("category", "estimate_pct", "numbers", ...);
  - in a list, the key selects the items that have a field equal to it
    ("E08" keeps the items whose id is E08, then "D" keeps the one whose window is D),
    or an item by position if the key is a number ("0").

Checks:
  - if the path ends on an object with a "shown" field (stats.json numbers), the text
    must equal "shown" exactly (CLAUDE.md §1.6: rounding must match story_numbers.csv);
  - otherwise the number in the text, rounded as displayed, must equal the JSON value
    rounded to the same number of decimals (signs, %, commas and spaces are ignored).
Also checks the "× usual share" conversion (CLAUDE.md §1.6): for each event of
content_weekly.json, max(share) / baseline_share must equal the exported peak_ratio
(absolute difference < 1e-6; all three at full float precision, QUESTIONS.md #9), and round
to its "shown" value in stats.json.

Also checks the topics chart (step 6): for each event, the sum of n_videos in
topics.json "weekly" (what the chart stacks) equals the sum of n_videos in the ADA
repo's topics_weekly.csv, and the topics_summary n_videos.
Also checks the attention figures (step 7), for each event and window D / A:
  - dots per event: the number of placebo dates in placebo.json == its n_placebo ==
    attention.json mde.n_placebo == category.n;
  - band edges: attention.json mde_pct_down / mde_pct_up == power_mde.csv (as exported,
    4 decimals); the gauge zone uses the same two values;
  - event x: attention.json mde.observed_pct == power_mde.csv observed_pct
    == category.estimate_pct (attention_two_levels.csv), and == the observed effect of
    placebo.json converted to percent (recomputed, so to 1e-3).
Creators and game (step 8):
  - funnel arithmetic: all categories == main category + other channel category + absent
    from panel; main category − incomplete weeks == used; the funnel counts == footprints_wide.csv;
  - forest values: creators.json "main" == footprints_wide.csv creator_* converted to percent
    (1e-3) with the same p and the Holm p of its source file; "matched" == creator_matching.csv
    (main == True); the story_numbers.csv "shown" values of these estimates match ("+.1f");
  - game answers: content_weekly.json peak_ratio == footprints_wide.csv content_peak_ratio_seed
    (1e-6), rounds to its "shown" value and fits the slider (≤ ×25); game.js reads peak_ratio.
Profiles, matrix, limits (step 9):
  - cards: profile names, notes, stabilities ("X of N": profile_stability × profile_configs must
    be whole), category / channel level, creator result == profiles.csv / profiles_two_levels.csv;
    the quoted rules appear verbatim in src/profiles.py;
  - matrix: content ratio / weeks back or observed == story_numbers.csv shown values; attention
    cells == attention_two_levels.csv (category Holm p == footprints_wide.csv E_D / E_A_p_holm);
    markers listed (filled / ring / empty);
  - validation: precision, Wilson intervals, n labelled (E02, E08, E12) and agreement values ==
    the result files.
The charts check the drawn positions against these values with console.assert.

Word clouds: words.json == the top 40 kept, non-seed rows by z of expansion_terms_<event>.csv.

Warnings (not failures): numbers written in the page's prose without a data-src (step 10).
Every text block (p, li, h1–h6, figcaption, td, th, summary, label) is scanned, except
"TEAM TEXT: …" placeholders, the text inside data-src elements, scripts / styles / SVG, the section
eyebrows and elements marked data-nocheck="<reason>". Event names (events.json) are removed
first ("FIFA World Cup 2018" is a name, not a number). Each warning gives the section and the text,
so the number can be linked to its source with a data-src span.
The ADA repo path is ../../final by default (CLAUDE.md §0); change it with --ada.

Exits with an error code if any check fails. Standard library only.
"""

import argparse
import csv
import json
import math
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "index.html"
DATA = ROOT / "data"


class DataSrcParser(HTMLParser):
    """Collect (data-src, text inside the element, line number) from the page."""

    def __init__(self):
        super().__init__()
        self.found = []        # finished: (src, text, line)
        self.stack = []        # open elements: [src or None, collected text, line]

    def handle_starttag(self, tag, attrs):
        src = dict(attrs).get("data-src")
        if tag in ("br", "img", "input", "meta", "link", "hr", "wbr"):   # void elements
            if src:
                self.found.append((src, "", self.getpos()[0]))
            return
        self.stack.append([src, "", self.getpos()[0]])

    def handle_endtag(self, tag):
        if self.stack:
            src, text, line = self.stack.pop()
            if src:
                self.found.append((src, text.strip(), line))
            if self.stack:                      # text of a child belongs to its parent too
                self.stack[-1][1] += text

    def handle_data(self, data):
        if self.stack:
            self.stack[-1][1] += data


def resolve(obj, path):
    """Follow a dot path in the JSON (see the module docstring)."""
    for key in path.split("."):
        if isinstance(obj, dict):
            if key not in obj:
                raise KeyError(f"no field '{key}'")
            obj = obj[key]
        elif isinstance(obj, list):
            if key.isdigit():
                obj = obj[int(key)]
                continue
            match = [it for it in obj if isinstance(it, dict) and key in [str(v) for v in it.values()]]
            if not match:
                raise KeyError(f"no list item with a field equal to '{key}'")
            obj = match[0] if len(match) == 1 else match
        else:
            raise KeyError(f"cannot go into '{key}': value is not an object or a list")
    if isinstance(obj, list):
        raise KeyError("path selects several items: add a key to pick one")
    return obj


NUMBER = re.compile(r"[-+−]?\d[\d,\s]*(?:\.\d+)?")


def compare(text, value):
    """Return None if the displayed text matches the JSON value, else an error message."""
    if isinstance(value, dict) and "shown" in value:
        return None if text == str(value["shown"]) else f"text '{text}' != shown '{value['shown']}'"
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return f"value {value!r} is not a number"
    m = NUMBER.search(text)
    if not m:
        return f"no number found in text '{text}'"
    raw = m.group(0).replace("−", "-").replace(",", "").replace(" ", "")
    shown = float(raw)
    decimals = len(raw.split(".")[1]) if "." in raw else 0
    return None if round(value, decimals) == shown else f"text '{text}' != value {value} rounded to {decimals} decimals"


def check_content_ratios():
    """max(share) / baseline_share == exported peak_ratio (1e-6), and rounds like story_numbers.csv."""
    content = json.loads((DATA / "content_weekly.json").read_text(encoding="utf-8"))
    numbers = json.loads((DATA / "stats.json").read_text(encoding="utf-8"))["numbers"]
    failures = []
    for ev in content:
        shares = [p["share"] for p in ev["sets"]["seed"]]
        mx = max(shares) / ev["baseline_share"]
        ratio = ev["peak_ratio"]
        shown = numbers.get(f"content_ratio_{ev['slug']}", {}).get("shown")
        ok = abs(mx - ratio) < 1e-6 and (shown is None or f"{mx:.1f}" == shown)
        print(f"{'OK  ' if ok else 'FAIL'} content_weekly.json:{ev['id']}  max(share)/baseline_share = {mx:.9f}"
              f"  peak_ratio = {ratio:.9f}  |diff| = {abs(mx - ratio):.1e}  shown = {shown}")
        if not ok:
            failures.append(ev["id"])
    return failures


def check_topic_sums(ada):
    """Sum of the weekly counts in topics.json == sum in topics_weekly.csv == summary n_videos."""
    topics = json.loads((DATA / "topics.json").read_text(encoding="utf-8"))
    csv_path = ada / "results" / "events" / "topics_weekly.csv"
    if not csv_path.exists():
        print(f"FAIL topics: {csv_path} not found (use --ada)")
        return ["topics"]
    csv_sum = {}
    with csv_path.open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            csv_sum[row["event_id"]] = csv_sum.get(row["event_id"], 0) + int(row["n_videos"])
    failures = []
    for ev in topics:
        js = sum(r["n_videos"] for r in ev["weekly"])
        ok = js == csv_sum.get(ev["id"]) == ev["summary"]["n_videos"]
        print(f"{'OK  ' if ok else 'FAIL'} topics.json:{ev['id']}  chart sum = {js}  "
              f"topics_weekly.csv sum = {csv_sum.get(ev['id'])}  summary n_videos = {ev['summary']['n_videos']}")
        if not ok:
            failures.append(ev["id"])
    return failures


def check_words(ada):
    """Word clouds (#topics): words.json == expansion_terms_<event>.csv, rows with kept == True and
    is_seed_term == False, top 40 by z, same term / z / seed_docs / neg_docs (z to 1e-4)."""
    words = json.loads((DATA / "words.json").read_text(encoding="utf-8"))
    events = json.loads((DATA / "events.json").read_text(encoding="utf-8"))
    failures = []
    for ev in events:
        path = ada / "results" / "events" / f"expansion_terms_{ev['id']}_{ev['slug']}.csv"
        if not path.exists():
            print(f"FAIL words: {path} not found (use --ada)")
            failures.append(f"words {ev['id']}")
            continue
        with path.open(encoding="utf-8") as f:
            rows = [r for r in csv.DictReader(f)
                    if r["kept"].strip().lower() == "true" and r["is_seed_term"].strip().lower() != "true"]
        rows.sort(key=lambda r: -float(r["z"]))
        want = rows[:40]
        got = words[ev["id"]]["terms"]
        ok = len(got) == len(want) == words[ev["id"]]["n_shown"] and all(
            g["term"] == w["term"] and abs(g["z"] - float(w["z"])) < 1e-4
            and g["seed_docs"] == int(w["seed_docs"]) and g["neg_docs"] == int(w["neg_docs"])
            for g, w in zip(got, want))
        print(f"{'OK  ' if ok else 'FAIL'} words.json:{ev['id']}  {len(got)} terms == top {len(want)} kept, "
              f"non-seed rows of {path.name} by z")
        if not ok:
            failures.append(f"words {ev['id']}")
    return failures


def check_attention(ada):
    """Beeswarm / gauges: dots per event = n_placebo, band edges = MDE, event x = observed_pct."""
    placebo = {p["id"]: p for p in json.loads((DATA / "placebo.json").read_text(encoding="utf-8"))}
    attention = json.loads((DATA / "attention.json").read_text(encoding="utf-8"))
    csv_path = ada / "results" / "events" / "power_mde.csv"
    if not csv_path.exists():
        print(f"FAIL attention: {csv_path} not found (use --ada)")
        return ["attention"]
    with csv_path.open(encoding="utf-8") as f:
        mde_csv = {(r["event_id"], r["window"]): r for r in csv.DictReader(f)}
    failures = []
    for a in attention:
        eid, w, m, c = a["id"], a["window"], a["mde"], a["category"]
        pl = placebo[eid]
        row = mde_csv[(eid, w)]
        n_dots = len(pl["placebos"])
        ok_n = n_dots == pl["n_placebo"] == m["n_placebo"] == c["n"] == int(row["n_placebo"])
        ok_band = (m["mde_pct_down"] == round(float(row["mde_pct_down"]), 4)
                   and m["mde_pct_up"] == round(float(row["mde_pct_up"]), 4))
        obs_pl = pl["observed"][f"E_{w}_pct"]
        ok_x = (m["observed_pct"] == round(float(row["observed_pct"]), 4) == c["estimate_pct"]
                and abs(m["observed_pct"] - obs_pl) < 1e-3)
        ok = ok_n and ok_band and ok_x
        print(f"{'OK  ' if ok else 'FAIL'} attention.json:{eid}.{w}  dots = {n_dots} (n_placebo {pl['n_placebo']})"
              f"  band = [{m['mde_pct_down']}, {m['mde_pct_up']}]  event x = {m['observed_pct']}"
              f" (placebo.json {obs_pl})")
        if not ok:
            failures.append(f"{eid}.{w}")
    return failures


def read_csv_rows(path, key):
    with path.open(encoding="utf-8") as f:
        return {key(r): r for r in csv.DictReader(f)}


def check_creators(ada):
    """Funnel arithmetic, forest values = exported values, shown values."""
    res = ada / "results" / "events"
    creators = json.loads((DATA / "creators.json").read_text(encoding="utf-8"))
    numbers = json.loads((DATA / "stats.json").read_text(encoding="utf-8"))["numbers"]
    wide = read_csv_rows(res / "footprints_wide.csv", lambda r: r["event_id"])
    cm = read_csv_rows(res / "creator_matching.csv",
                       lambda r: (r["event_id"], r["outcome"], r["window"]) if r["main"] == "True" else None)
    att = read_csv_rows(res / "attention_two_levels.csv",
                        lambda r: (r["event_id"], r["window"]) if r["level"] == "covering channels' views" else None)
    pct = lambda x: math.expm1(float(x)) * 100          # noqa: E731  (CLAUDE.md §1.6)
    failures = []
    for ev in creators:
        eid, f, w = ev["id"], ev["funnel"], wide[ev["id"]]
        ok = (f["covering_channels_all_categories"] == f["covering_main_category"]
              + f["covering_other_channel_category"] + f["covering_absent_from_panel"]
              and f["covering_main_category"] - f["covering_dropped_incomplete_weeks"] == f["covering_used"]
              and all(f[k] == int(float(w[k])) for k in f))
        print(f"{'OK  ' if ok else 'FAIL'} creators.json:{eid}.funnel  {f['covering_channels_all_categories']} = "
              f"{f['covering_main_category']} + {f['covering_other_channel_category']} + {f['covering_absent_from_panel']}"
              f";  {f['covering_main_category']} − {f['covering_dropped_incomplete_weeks']} = {f['covering_used']}"
              f";  controls {f['control_pool']}")
        if not ok:
            failures.append(f"{eid}.funnel")
        for r in ev["rows"]:
            o, wn, mn, mt = r["outcome"], r["window"], r["main"], r["matched"]
            k = f"creator_{o}_{wn}"
            # Holm families (QUESTIONS.md #10): views -> 2 (+ other 1 in A), uploads A -> 1, uploads D -> none
            if o == "views":
                holm, fam = float(att[(eid, wn)]["p_holm"]), 2
                other = [(float(w[k + "_p_holm"]), 1)] if wn == "A" else []
            elif wn == "A":
                holm, fam, other = float(w[k + "_p_holm"]), 1, []
            else:
                holm, fam, other = None, None, []
            got_other = [(x["p_holm"], x["holm_family"]["id"]) for x in mn["other_holm"]]
            ok_main = (abs(mn["estimate_pct"] - pct(w[k])) < 1e-3 and abs(mn["lo_pct"] - pct(w[k + "_lo"])) < 1e-3
                       and abs(mn["hi_pct"] - pct(w[k + "_hi"])) < 1e-3 and mn["p"] == float(w[k + "_p"])
                       and mn["p_holm"] == holm and (mn["holm_family"] or {}).get("id") == fam
                       and got_other == other
                       and (mn["holm_note"] is not None) == (fam is None)
                       and mt["holm_family"]["id"] == 3)
            c = cm[(eid, o, wn)]
            ok_matched = (all(mt[x] == round(float(c[x]), 4) for x in ("estimate_pct", "lo_pct", "hi_pct"))
                          and mt["p"] == float(c["p"]) and mt["p_holm"] == float(c["p_holm"])
                          and mt["n_matched"] == int(c["n_matched"]) and mt["matching_reading"] == c["matching_reading"])
            ok = ok_main and ok_matched
            print(f"{'OK  ' if ok else 'FAIL'} creators.json:{eid}.{o}.{wn}  main {mn['estimate_pct']:+.4f} "
                  f"[{mn['lo_pct']:+.2f}, {mn['hi_pct']:+.2f}] p {mn['p']} Holm {mn['p_holm']} (family {fam})  |  matched "
                  f"{mt['estimate_pct']:+.4f} p {mt['p']} Holm {mt['p_holm']}")
            if not ok:
                failures.append(f"{eid}.{o}.{wn}")
    # story_numbers.csv shown values of these estimates
    by = {(e["slug"], r["outcome"], r["window"]): r for e in creators for r in e["rows"]}
    shown = [(f"uploads_D_pct_{slug}", by[(slug, "videos", "D")]["main"]) for slug in {e["slug"] for e in creators}]
    shown += [("ch_fifa_world_cup_2018_D", by[("fifa_world_cup_2018", "views", "D")]["main"]),
              ("ch_red_dead_redemption_2_A", by[("red_dead_redemption_2", "views", "A")]["main"]),
              ("matched_uploads_A_kavanaugh_ford_hearing", by[("kavanaugh_ford_hearing", "videos", "A")]["matched"])]
    for name, v in sorted(shown):
        txt = f"{v['estimate_pct']:+.1f}"
        ok = name in numbers and numbers[name]["shown"] == txt
        print(f"{'OK  ' if ok else 'FAIL'} stats.json:{name}  shown {numbers.get(name, {}).get('shown')}  chart {txt}")
        if not ok:
            failures.append(name)
    return failures


def check_game(ada):
    """Game answers = peak_ratio (= content_peak_ratio_seed), rounded as shown, within the slider."""
    content = json.loads((DATA / "content_weekly.json").read_text(encoding="utf-8"))
    numbers = json.loads((DATA / "stats.json").read_text(encoding="utf-8"))["numbers"]
    wide = read_csv_rows(ada / "results" / "events" / "footprints_wide.csv", lambda r: r["event_id"])
    reads = "peak_ratio" in (ROOT / "js" / "charts" / "game.js").read_text(encoding="utf-8")
    failures = []
    for ev in content:
        real = ev["peak_ratio"]
        shown = numbers.get(f"content_ratio_{ev['slug']}", {}).get("shown")
        ok = (reads and abs(real - float(wide[ev["id"]]["content_peak_ratio_seed"])) < 1e-6
              and f"{real:.1f}" == shown and 1 <= real <= 25)
        print(f"{'OK  ' if ok else 'FAIL'} game:{ev['id']}  answer = peak_ratio {real:.6f}  shown ×{shown}")
        if not ok:
            failures.append(f"game.{ev['id']}")
    return failures


def check_profiles(ada):
    """Profile cards: profiles, notes, stabilities (X of N must be whole), levels, creator result, quoted rules."""
    res = ada / "results" / "events"
    prof = json.loads((DATA / "profiles.json").read_text(encoding="utf-8"))
    pc = read_csv_rows(res / "profiles.csv", lambda r: r["event_id"])
    p2 = read_csv_rows(res / "profiles_two_levels.csv", lambda r: r["event_id"])
    src = (ada / "src" / "profiles.py").read_text(encoding="utf-8")
    failures = []
    names = [r["profile"] for r in prof["rules"]["rules"]]
    ok_rules = all(r["code"].splitlines()[0].strip() in src for r in prof["rules"]["rules"]) \
        and all(line in src for line in prof["rules"]["setup"])
    print(f"{'OK  ' if ok_rules else 'FAIL'} profiles.json:rules  {len(names)} rules quoted verbatim from src/profiles.py")
    if not ok_rules:
        failures.append("profiles.rules")
    for e in prof["events"]:
        c, t = pc[e["id"]], p2[e["id"]]
        x = e["profile_stability"] * e["profile_configs"]
        cx = e["creator_stability"] * e["creator_configs"]
        ok = (e["profile"] == c["profile"] and e["profile"] in names
              and e["profile_stability"] == round(float(c["profile_stability"]), 4)
              and e["profile_configs"] == int(c["profile_configs"])
              and e["creator_result"] == c["creator_result"]
              and e["creator_stability"] == round(float(c["creator_stability"]), 4)
              and e["creator_configs"] == int(c["creator_configs"])
              and (e["profile_note"] or "") == c["profile_note"]
              and e["profile_category_level"] == t["profile_category_level"]
              and e["profile_channel_level"] == t["profile_channel_level"]
              and abs(x - round(x)) < 1e-9 and abs(cx - round(cx)) < 1e-9)
        print(f"{'OK  ' if ok else 'FAIL'} profiles.json:{e['id']}  {e['profile']!r}, same profile in {round(x)} of "
              f"{e['profile_configs']}; {e['profile_category_level']} / {e['profile_channel_level']}; "
              f"creator {e['creator_result']!r} {round(cx)} of {e['creator_configs']}")
        if not ok:
            failures.append(f"profiles.{e['id']}")
    return failures


def check_matrix(ada):
    """Matrix cells: content values, attention (category and channel) and markers vs the result files."""
    res = ada / "results" / "events"
    content = json.loads((DATA / "content_weekly.json").read_text(encoding="utf-8"))
    attention = json.loads((DATA / "attention.json").read_text(encoding="utf-8"))
    numbers = json.loads((DATA / "stats.json").read_text(encoding="utf-8"))["numbers"]
    creators = json.loads((DATA / "creators.json").read_text(encoding="utf-8"))
    wide = read_csv_rows(res / "footprints_wide.csv", lambda r: r["event_id"])
    att = read_csv_rows(res / "attention_two_levels.csv", lambda r: (r["event_id"], r["level"], r["window"]))
    level = {"category": "category view share", "channel": "covering channels' views"}
    mark = lambda p, h: "filled" if h is not None and h < 0.05 else "ring" if p < 0.05 else "empty"   # noqa: E731
    failures = []
    for c in content:
        back = numbers.get(f"content_back_{c['slug']}")
        obs = numbers.get(f"content_obs_{c['slug']}")
        if c["return_censored"]:
            ok = obs is not None and str(c["weeks_observed_after_peak"]) == obs["shown"] and c["weeks_to_return"] is None
            txt = f"still above after {c['weeks_observed_after_peak']} weeks"
        else:
            ok = back is not None and str(c["weeks_to_return"]) == back["shown"]
            txt = f"back in {c['weeks_to_return']} weeks"
        ok = ok and numbers[f"content_ratio_{c['slug']}"]["shown"] == f"{c['peak_ratio']:.1f}"
        print(f"{'OK  ' if ok else 'FAIL'} matrix:{c['id']}.content  ×{c['peak_ratio']:.1f}, {txt}")
        if not ok:
            failures.append(f"matrix.{c['id']}.content")
    for a in attention:
        eid, wn = a["id"], a["window"]
        for key in ("category", "channel"):
            v, r = a[key], att[(eid, level[key], wn)]
            ok = (all(v[f] == round(float(r[f]), 4) for f in ("estimate_pct", "ci_lo_pct", "ci_hi_pct", "p_perm", "p_holm")))
            if key == "category":      # the category Holm family is run_phase5.py's (E_D / E_A over 3 events)
                ok = ok and abs(float(r["p_holm"]) - float(wide[eid][f"E_{wn}_p_holm"])) < 1e-6
            m = mark(float(r["p_perm"]), float(r["p_holm"]))
            print(f"{'OK  ' if ok else 'FAIL'} matrix:{eid}.{key}.{wn}  {v['estimate_pct']:+.1f}%  p {v['p_perm']} "
                  f"Holm {v['p_holm']}  marker {m}")
            if not ok:
                failures.append(f"matrix.{eid}.{key}.{wn}")
    for e in creators:
        v = next(r["main"] for r in e["rows"] if r["outcome"] == "videos" and r["window"] == "A")
        print(f"OK   matrix:{e['id']}.creator  uploads A {v['estimate_pct']:+.1f}%  p {v['p']} Holm {v['p_holm']} "
              f"(family {v['holm_family']['id']})  marker {mark(v['p'], v['p_holm'])}  (values checked above)")
    return failures


def check_validation(ada):
    """Precision per stratum (E02, E08, E12) and agreement values vs the result files."""
    res = ada / "results" / "events"
    val = json.loads((DATA / "validation.json").read_text(encoding="utf-8"))
    pr = read_csv_rows(res / "validation_precision.csv", lambda r: (r["event_id"], r["stratum"]))
    failures = []
    ids = {d["id"] for d in val["precision"]}
    ok = ids == {"E02", "E08", "E12"} and len(val["precision"]) == 12
    for d in val["precision"]:
        r = pr[(d["id"], d["stratum"])]
        ok = ok and d["labelled"] == int(r["labelled"]) and d["unlabelled"] == int(r["unlabelled"]) and all(
            d[f] == round(float(r[f]), 4) for f in ("precision", "wilson_lo", "wilson_hi")) \
            and d["wilson_lo"] <= d["precision"] <= d["wilson_hi"]
    with (res / "validation_agreement.csv").open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    ok = ok and len(rows) == len(val["agreement"]) and all(
        a["measure"] == r["measure"] and a["value"] == round(float(r["value"]), 4) for a, r in zip(val["agreement"], rows))
    print(f"{'OK  ' if ok else 'FAIL'} validation.json  {len(val['precision'])} precision points (E02, E08, E12), "
          f"{len(val['agreement'])} agreement values = result files")
    if not ok:
        failures.append("validation")
    return failures


BLOCKS = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "figcaption", "td", "th", "summary", "label", "dt", "dd"}
SKIP = {"script", "style", "svg", "head", "title"}
VOID = {"br", "img", "input", "meta", "link", "hr", "wbr", "source"}


class ProseParser(HTMLParser):
    """Text of each block element, without data-src / skipped / data-nocheck content."""

    def __init__(self):
        super().__init__()
        self.section = "(top)"
        self.stack = []        # [tag, skip (bool), block buffer or None, line]
        self.blocks = []       # (section, line, text)

    def skipping(self):
        return any(e[1] for e in self.stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "section" and a.get("id"):
            self.section = a["id"]
        if tag in VOID:
            return
        cls = (a.get("class") or "").split()
        skip = tag in SKIP or "data-src" in a or "data-nocheck" in a or "section-eyebrow" in cls
        self.stack.append([tag, skip, [] if tag in BLOCKS else None, self.getpos()[0]])

    def handle_endtag(self, tag):
        if tag in VOID or not self.stack:
            return
        # pop up to the matching tag (tolerates unclosed <p>, <li>)
        while self.stack:
            t, skip, buf, line = self.stack.pop()
            if buf is not None:
                text = " ".join("".join(buf).split())
                if text:
                    self.blocks.append((self.section, line, text))
            if t == tag:
                break

    def handle_data(self, data):
        if self.skipping():
            return
        for e in reversed(self.stack):
            if e[2] is not None:
                e[2].append(data)
                return


def prose_number_warnings():
    """Numbers in prose without data-src: a warning list (section, line, text)."""
    names = [e["name"] for e in json.loads((DATA / "events.json").read_text(encoding="utf-8"))]
    parser = ProseParser()
    parser.feed(PAGE.read_text(encoding="utf-8"))
    warnings = []
    for section, line, text in parser.blocks:
        if text.startswith("TEAM TEXT:"):
            continue
        t = text
        for n in names:
            t = t.replace(n, "")
        if re.search(r"\d", t):
            warnings.append((section, line, text))
    for section, line, text in warnings:
        print(f"WARN index.html:{line} #{section}  number without data-src: '{text[:120]}'")
    return warnings


def main():
    ap = argparse.ArgumentParser(description="Check the numbers of index.html against data/*.json.")
    ap.add_argument("--ada", default=str(ROOT.parent.parent / "final"), help="ADA repo (read only)")
    args = ap.parse_args()
    ada = Path(args.ada).resolve()
    ratio_failures = (check_content_ratios() + check_topic_sums(ada) + check_attention(ada)
                      + check_creators(ada) + check_game(ada) + check_profiles(ada) + check_matrix(ada)
                      + check_validation(ada) + check_words(ada))
    parser = DataSrcParser()
    parser.feed(PAGE.read_text(encoding="utf-8"))
    cache, failures = {}, []
    for src, text, line in parser.found:
        try:
            fname, path = src.split(":", 1)
            if fname not in cache:
                cache[fname] = json.loads((DATA / fname).read_text(encoding="utf-8"))
            err = compare(text, resolve(cache[fname], path))
        except (ValueError, KeyError, IndexError, FileNotFoundError) as e:
            err = f"{type(e).__name__}: {e}"
        status = "OK  " if err is None else "FAIL"
        print(f"{status} index.html:{line}  {src}  '{text}'" + ("" if err is None else f"  -> {err}"))
        if err:
            failures.append(src)

    failures += ratio_failures
    warnings = prose_number_warnings()
    print(f"\n{len(parser.found)} data-src value(s), content ratios, topic sums, attention, creators, game, profiles, matrix, validation and words checked, "
          f"{len(failures)} failure(s), {len(warnings)} warning(s) (numbers in prose without data-src).")
    if failures:
        sys.exit(1)
    print("check_numbers: OK")


if __name__ == "__main__":
    main()
