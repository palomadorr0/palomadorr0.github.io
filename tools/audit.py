"""
audit.py — static, Lighthouse-style checks of index.html that need no browser.

Usage (from the root of the website repo):
    python tools/audit.py

Checks: <html lang>, viewport, title, meta description, Open Graph / Twitter tags and the
files they point to, favicon, duplicate ids, <img> alt, heading order (h1 -> h2 -> h3, no
skipped level, one h1), in-page #links resolve, external scripts/styles only from
cdn.jsdelivr.net with a pinned version, target="_blank" links with rel="noopener",
and the page weight (HTML + CSS + JS + JSON, raw and gzip) of our own files.
Charts are drawn by JavaScript: their role="img"/aria-label are checked in the browser,
not here. Exit code 1 if a check fails.
"""

import gzip
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_URL = "https://palomadorr0.github.io/"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []        # (tag, attrs dict, line)
        self.headings = []    # (level, line, text)
        self._h = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.tags.append((tag, a, self.getpos()[0]))
        if re.fullmatch(r"h[1-6]", tag):
            self._h = [int(tag[1]), self.getpos()[0], ""]

    def handle_data(self, data):
        if self._h is not None:
            self._h[2] += data

    def handle_endtag(self, tag):
        if self._h is not None and tag == f"h{self._h[0]}":
            self.headings.append((self._h[0], self._h[1], " ".join(self._h[2].split())))
            self._h = None


def main():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    p = Page()
    p.feed(html)
    fails, notes = [], []

    def check(ok, msg):
        (notes if ok else fails).append(("OK   " if ok else "FAIL ") + msg)

    by = lambda tag: [(a, ln) for t, a, ln in p.tags if t == tag]
    meta = {(a.get("name") or a.get("property")): a.get("content") for a, _ in by("meta")}

    html_tag = by("html")[0][0]
    check(bool(html_tag.get("lang")), f'<html lang="{html_tag.get("lang")}">')
    check("width=device-width" in (meta.get("viewport") or ""), "meta viewport")
    title = re.search(r"<title>(.*?)</title>", html, re.S)
    check(bool(title and title.group(1).strip()), "<title>")
    desc = meta.get("description") or ""
    check(50 <= len(desc) <= 300, f"meta description ({len(desc)} characters)")

    for prop in ["og:title", "og:description", "og:image", "og:url", "twitter:card"]:
        check(bool(meta.get(prop)), f"meta {prop}")
    og = meta.get("og:image") or ""
    if og.startswith(SITE_URL):
        f = ROOT / og[len(SITE_URL):]
        check(f.is_file(), f"og:image file exists ({f.relative_to(ROOT)})")
        if f.is_file() and f.suffix == ".png":
            w, h = int.from_bytes(f.read_bytes()[16:20], "big"), int.from_bytes(f.read_bytes()[20:24], "big")
            check((w, h) == (1200, 630), f"og:image size {w}x{h} (1200x630 recommended)")

    icons = [a for a, _ in by("link") if "icon" in (a.get("rel") or "")]
    check(bool(icons) and all((ROOT / a["href"]).is_file() for a in icons if not a["href"].startswith("data:")),
          "favicon file exists")

    ids = [a["id"] for _, a, _ in p.tags if "id" in a]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    check(not dup, f"no duplicate ids {dup if dup else ''}")

    no_alt = [ln for a, ln in by("img") if "alt" not in a]
    check(not no_alt, f"every <img> has alt {no_alt if no_alt else ''}")

    levels = [h[0] for h in p.headings]
    check(levels.count(1) == 1, f"exactly one h1 (found {levels.count(1)})")
    prev = 0
    for lvl, ln, text in p.headings:
        check(lvl <= prev + 1, f"heading order line {ln}: h{prev} -> h{lvl} '{text[:40]}'") if lvl > prev + 1 else None
        prev = lvl
    notes.append(f"OK   heading outline: {len(p.headings)} headings, "
                 + ", ".join(f"h{k}: {levels.count(k)}" for k in range(1, 5) if levels.count(k)))

    targets = set(ids)
    broken = [(a["href"], ln) for a, ln in by("a")
              if a.get("href", "").startswith("#") and len(a["href"]) > 1 and a["href"][1:] not in targets]
    check(not broken, f"in-page #links resolve {broken if broken else ''}")
    todo_links = [ln for a, ln in by("a") if a.get("href") == "#"]
    if todo_links:
        notes.append(f"NOTE {len(todo_links)} link(s) with href=\"#\" (TODO, QUESTIONS.md #5) at lines {todo_links}")

    ext = [(a.get("src") or a.get("href"), ln) for t, a, ln in p.tags
           if t in ("script", "link") and (a.get("src") or a.get("href") or "").startswith("http")
           and (t == "script" or a.get("rel") == "stylesheet")]
    bad = [(u, ln) for u, ln in ext if not re.match(r"https://cdn\.jsdelivr\.net/npm/[@\w./-]+@\d+\.\d+\.\d+/", u)]
    check(not bad, f"{len(ext)} external scripts/styles from cdn.jsdelivr.net, pinned {bad if bad else ''}")

    blank = [ln for a, ln in by("a") if a.get("target") == "_blank" and "noopener" not in (a.get("rel") or "")]
    check(not blank, f'target="_blank" links have rel="noopener" {blank if blank else ""}')

    # page weight of our own files
    groups = {"HTML": ["index.html"], "CSS": sorted(str(f.relative_to(ROOT)) for f in (ROOT / "css").glob("*.css")),
              "JS": sorted(str(f.relative_to(ROOT)) for f in (ROOT / "js").rglob("*.js")),
              "JSON": sorted(str(f.relative_to(ROOT)) for f in (ROOT / "data").glob("*.json"))}
    print("\nPage weight (our files; CDN libraries and fonts not included)")
    print(f"{'':<6}{'files':>6}{'raw KB':>10}{'gzip KB':>10}")
    tot_raw = tot_gz = 0
    for name, files in groups.items():
        raw = sum((ROOT / f).stat().st_size for f in files)
        gz = sum(len(gzip.compress((ROOT / f).read_bytes(), 9)) for f in files)
        tot_raw += raw
        tot_gz += gz
        print(f"{name:<6}{len(files):>6}{raw / 1024:>10.1f}{gz / 1024:>10.1f}")
    print(f"{'total':<6}{sum(len(v) for v in groups.values()):>6}{tot_raw / 1024:>10.1f}{tot_gz / 1024:>10.1f}")
    for extra, why in [("assets/favicon.svg", "favicon"), ("assets/img/og-image.png", "fetched only by link previews")]:
        f = ROOT / extra
        if f.is_file():
            print(f"{extra}: {f.stat().st_size / 1024:.1f} KB ({why})")

    print()
    for line in notes + fails:
        print(line)
    print(f"\n{len(fails)} failure(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
