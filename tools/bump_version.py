"""
bump_version.py — cache-busting: add ?v=<version> to every local CSS/JS reference.

Usage (from the root of the website repo, before a commit that changes CSS or JS):
    python tools/bump_version.py            # version = current date-time, e.g. 20261218-2130
    python tools/bump_version.py 42         # explicit version

Rewrites, with the SAME version everywhere:
  - index.html and styleguide.html: <link href="css/...css"> and <script src="js/...js">;
  - every ES-module import in js/**/*.js ("./ui.js" -> "./ui.js?v=..."). All imports of one
    module must carry the same query string, otherwise the browser loads it twice.
Standard library only.
"""

import datetime
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ["index.html", "styleguide.html"]
ATTR = re.compile(r'((?:href|src)=")((?:css|js)/[^"?]+\.(?:css|js))(\?v=[^"]*)?(")')
IMPORT = re.compile(r'''((?:from|import)\s*\(?\s*["'])(\.{1,2}/[^"'?]+\.js)(\?v=[^"']*)?(["'])''')


def main():
    v = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime("%Y%m%d-%H%M")
    n = 0
    for name in HTML:
        f = ROOT / name
        if f.is_file():
            text, k = ATTR.subn(lambda m: f"{m[1]}{m[2]}?v={v}{m[4]}", f.read_text(encoding="utf-8"))
            f.write_text(text, encoding="utf-8")
            n += k
    for f in sorted((ROOT / "js").rglob("*.js")):
        text, k = IMPORT.subn(lambda m: f"{m[1]}{m[2]}?v={v}{m[4]}", f.read_text(encoding="utf-8"))
        f.write_text(text, encoding="utf-8")
        n += k
    print(f"version {v}: {n} reference(s) updated")


if __name__ == "__main__":
    main()
