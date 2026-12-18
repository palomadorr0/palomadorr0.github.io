"""
contrast.py — WCAG 2.1 contrast ratios and colour-blind separation of the site palette.

Usage (from the root of the website repo):
    python tools/contrast.py

Reads the colour variables of css/style.css (:root) and prints:
  - the contrast ratio of every text / background pair used by the site (AA: 4.5 for body text,
    3 for large text and graphics);
  - for the three event colours, the CIELAB distance (ΔE76) between each pair, for normal vision and
    simulated protanopia, deuteranopia and tritanopia (Machado, Oliveira & Fernandes 2009, severity 1).
Exit code 1 if a required pair fails. Standard library only.
"""

import re
import sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = (ROOT / "css" / "style.css").read_text(encoding="utf-8")


def var(name):
    m = re.search(rf"{re.escape(name)}:\s*(#[0-9a-fA-F]{{6}})", CSS)
    if not m:
        sys.exit(f"ERROR: {name} not found as a #rrggbb value in css/style.css")
    return m.group(1)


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
    pairs = [  # (label, foreground, background, minimum)
        ("body text on page", var("--text"), var("--bg"), 4.5),
        ("muted text on page", var("--text-muted"), var("--bg"), 4.5),
        ("accent text on page", var("--accent"), var("--bg"), 4.5),
        ("hero text on hero", var("--hero-text"), var("--hero-bg"), 4.5),
        ("hero muted text on hero", var("--hero-muted"), var("--hero-bg"), 4.5),
        ("hero accent on hero (large / graphics)", var("--hero-accent"), var("--hero-bg"), 3),
        ("band text on politics band", var("--band-text"), var("--band-politics"), 4.5),
        ("band text on sport band", var("--band-text"), var("--band-sport"), 4.5),
        ("band text on gaming band", var("--band-text"), var("--band-gaming"), 4.5),
        ("band muted text on politics band", var("--band-muted"), var("--band-politics"), 4.5),
        ("band muted text on sport band", var("--band-muted"), var("--band-sport"), 4.5),
        ("band muted text on gaming band", var("--band-muted"), var("--band-gaming"), 4.5),
        ("E02 colour on white card (graphics)", var("--c-politics"), white, 3),
        ("E08 colour on white card (graphics)", var("--c-sport"), white, 3),
        ("E12 colour on white card (graphics)", var("--c-gaming"), white, 3),
        ("white text on E02 colour (chips, badges)", white, var("--c-politics"), 4.5),
        ("white text on E08 colour", white, var("--c-sport"), 4.5),
        ("white text on E12 colour", white, var("--c-gaming"), 4.5),
    ]
    fails = 0
    print("WCAG 2.1 contrast ratios")
    for label, fg, bg, need in pairs:
        r = ratio(fg, bg)
        ok = r >= need
        fails += not ok
        print(f"  {'OK  ' if ok else 'FAIL'} {r:5.2f}:1  (min {need})  {label}  [{fg} on {bg}]")

    ev = {"E02": var("--c-politics"), "E08": var("--c-sport"), "E12": var("--c-gaming")}
    print("\nEvent colours: ΔE76 between pairs (≥ 20 = clearly distinct)")
    for kind in ["normal", "protan", "deutan", "tritan"]:
        cells = []
        for a, b in combinations(ev, 2):
            d = de(lab(simulate(ev[a], kind)), lab(simulate(ev[b], kind)))
            cells.append(f"{a}-{b} {d:5.1f}")
        print(f"  {kind:<7} " + "   ".join(cells))
    print(f"\n{fails} contrast failure(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
