"""
contrast.py — WCAG 2.1 contrast ratios and colour-blind separation of the site palette.

Usage (from the root of the website repo):
    python tools/contrast.py

Reads the colour variables of css/style.css (:root) and prints:
  - the contrast ratio of every text / background pair used by the site (AA: 4.5 for body text,
    3 for large text and graphics);
  - for the three event colours, the CIELAB distance (ΔE76) between each pair, for normal vision and
    simulated protanopia, deuteranopia and tritanopia (Machado, Oliveira & Fernandes 2009, severity 1).
Exit code 1 if a required pair fails, or if two event colours are closer than ΔE 20 under
protanopia or deuteranopia. Standard library only.
"""

import re
import sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = (ROOT / "css" / "style.css").read_text(encoding="utf-8")


ROOT_BLOCK = CSS[CSS.index(":root {"):CSS.index("\n}", CSS.index(":root {"))]


def var(name, depth=0):
    """#rrggbb value of a :root variable, following var(--other) references."""
    m = re.search(rf"\n\s*{re.escape(name)}:\s*([^;]+);", ROOT_BLOCK)
    if not m:
        sys.exit(f"ERROR: {name} not found in :root of css/style.css")
    v = m.group(1).strip()
    ref = re.fullmatch(r"var\((--[\w-]+)\)", v)
    if ref and depth < 5:
        return var(ref.group(1), depth + 1)
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        sys.exit(f"ERROR: {name} = {v} is not a #rrggbb value")
    return v


def blend(fg, bg, alpha):
    """fg drawn at `alpha` opacity over bg, as #rrggbb."""
    f, b = rgb(fg), rgb(bg)
    return "#" + "".join(f"{round((alpha * x + (1 - alpha) * y) * 255):02x}" for x, y in zip(f, b))


def rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(h):
    r, g, b = map(lin, rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)


MACHADO = {
    "protan": [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    "deutan": [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    "tritan": [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}


def simulate(h, kind):
    c = [lin(x) for x in rgb(h)]
    if kind == "normal":
        return c
    m = MACHADO[kind]
    return [min(1, max(0, sum(m[i][j] * c[j] for j in range(3)))) for i in range(3)]


def lab(c):
    r, g, b = c
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def de(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b)) ** 0.5


def main():
    white = "#ffffff"
    W = var("--bg")
    dark, plum, red, purple = var("--bg-dark"), var("--bg-dark-2"), var("--band-red"), var("--band-purple")
    pairs = [  # (label, foreground, background, minimum)
        ("text on white sections / cards", var("--text"), W, 4.5),
        ("muted text on white", var("--text-muted"), W, 4.5),
        ("red text (TODO) on white", var("--accent-ink"), W, 4.5),
    ]
    for bg_name, bg in [("navy (dark sections)", dark), ("plum (dark gradient end)", plum),
                        ("red band", red), ("purple band", purple)]:
        pairs += [(f"white text on {bg_name}", var("--on-dark"), bg, 4.5),
                  (f"muted text on {bg_name}", var("--on-dark-muted"), bg, 4.5)]
    pairs += [
        ("inactive scrolly step (80% white) on red band", blend(white, red, 0.8), red, 4.5),
        ("search text on search field", var("--hero-text"), var("--hero-field"), 4.5),
        ("white text on button (top of gradient)", white, var("--btn-top"), 4.5),
        ("white text on button (bottom of gradient)", white, var("--btn-bottom"), 4.5),
        ("white text on ticker label", white, var("--btn-top"), 4.5),
        ("hero chart axis text on chart area", var("--on-dark-muted"), var("--chart-dark"), 4.5),
        ("placebo grey on white (graphics)", var("--placebo"), W, 3),
    ]
    for key, ev in [("politics", "E02"), ("sport", "E08"), ("gaming", "E12")]:
        pairs += [
            (f"{ev} ink on white (text / marks)", var(f"--c-{key}-ink"), W, 4.5),
            (f"{ev} lightest shade on white (fills)", var(f"--c-{key}-light"), W, 3),
            (f"{ev} darkest shade on white (fills)", var(f"--c-{key}-dark"), W, 3),
            (f"{ev} bright on navy (marks)", var(f"--c-{key}-bright"), dark, 3),
            (f"{ev} bright on hero chart area (lines)", var(f"--c-{key}-bright"), var("--chart-dark"), 3),
        ]
    fails = 0
    print("WCAG 2.1 contrast ratios")
    for label, fg, bg, need in pairs:
        r = ratio(fg, bg)
        ok = r >= need
        fails += not ok
        print(f"  {'OK  ' if ok else 'FAIL'} {r:5.2f}:1  (min {need})  {label}  [{fg} on {bg}]")

    for name, suffix in [("ink (on white)", "-ink"), ("bright (on dark)", "-bright")]:
        ev = {"E02": var(f"--c-politics{suffix}"), "E08": var(f"--c-sport{suffix}"), "E12": var(f"--c-gaming{suffix}")}
        print(f"\nEvent colours, {name}: ΔE76 between pairs (≥ 20 = clearly distinct)")
        for kind in ["normal", "protan", "deutan", "tritan"]:
            cells = []
            for a, b in combinations(ev, 2):
                d = de(lab(simulate(ev[a], kind)), lab(simulate(ev[b], kind)))
                fails += d < 20 and kind in ("protan", "deutan")
                cells.append(f"{a}-{b} {d:5.1f}")
            print(f"  {kind:<7} " + "   ".join(cells))
    print(f"\n{fails} failure(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
