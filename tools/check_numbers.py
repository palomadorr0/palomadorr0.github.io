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
content_weekly.json, max(share) / baseline_share must equal the exported ratio_vs_baseline
(relative difference < 1e-3) and round to its "shown" value in stats.json.

Exits with an error code if any check fails. Standard library only.
"""

import json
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
    """max(share / baseline_share) == exported ratio, and rounds like story_numbers.csv."""
    content = json.loads((DATA / "content_weekly.json").read_text(encoding="utf-8"))
    numbers = json.loads((DATA / "stats.json").read_text(encoding="utf-8"))["numbers"]
    failures = []
    for ev in content:
        shares = [p["share"] for p in ev["sets"]["seed"]]
        mx = max(shares) / ev["baseline_share"]
        ratio = ev["ratio_vs_baseline"]
        shown = numbers.get(f"content_ratio_{ev['slug']}", {}).get("shown")
        ok = abs(mx - ratio) / ratio < 1e-3 and (shown is None or f"{mx:.1f}" == shown)
        print(f"{'OK  ' if ok else 'FAIL'} content_weekly.json:{ev['id']}  max(share)/baseline_share = {mx:.4f}"
              f"  exported ratio = {ratio}  shown = {shown}")
        if not ok:
            failures.append(ev["id"])
    return failures


def main():
    ratio_failures = check_content_ratios()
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
    print(f"\n{len(parser.found)} data-src value(s) and the content ratios checked, {len(failures)} failure(s).")
    if failures:
        sys.exit(1)
    print("check_numbers: OK")


if __name__ == "__main__":
    main()
