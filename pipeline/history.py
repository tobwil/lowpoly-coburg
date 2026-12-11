"""Coburg in earlier centuries for the time slider: town walls, moats, lost gates and towers.

The line of the walls follows Lehfeldt's inventory (Bau- und Kunstdenkmäler Thüringens, Heft XXXII,
Coburg, 1906, section "Stadtbefestigung"), which traces it street by street: Steintor at the east side
of the Ehrenburg, across today's Schlossplatz to the Theaterplatz, Kleine Mauer, Spitaltor, the backs
of the houses on "Mauer", Judentor, outside the Metzgergasse to the Kiliansturm (Ernstplatz 3),
Kleine Rosengasse, Hexenturm, inner Ketschentor at the Albertsplatz, the gardens on the Steinweglein,
Bärenturm (Gymnasiumsgasse 5) and back up to the Steintor. The outer wall only ran round the south:
from the outer Judentor (Judengasse 50) past the outer Ketschentor and behind the Marstall. Shapes of
the gates as Lehfeldt describes them after Isselburg's engraving of 1626, demolition years from him
as well. Points are UTM (EPSG:25832), traced on the OSM street map; the western outer line is simplified.

Writes web/public/data/history.json:
  cols      palette (hex)
  parts     [{c: colour index, f: from year, t: until year (exclusive), p: triangle corners x,y,z in dm}]
and returns label anchors for the lost buildings (kind "landmark", with "from"/"to"), which build.py
adds to meta.json. Run on its own (python history.py) to rewrite history.json and the labels in an
existing meta.json without rebuilding the city.
"""
import json
import math
import os

import numpy as np
from shapely.geometry import LineString, Point, Polygon

from geo import BASE_H, OUT, OX, OY
from landmarks import lathe, ngon, obox, prism, pyramid, welsch_cap

SAND = "#b8a98c"      # wall and tower masonry
SAND_D = "#a3957a"    # merlons, plinths
TILE = "#9c4d38"
SLATE = "#4c4f57"
DARK = "#3a332c"      # gate passages
WATER = "#6b8a86"     # moat (water or wet ditch)
WALL_END = 1830       # walls were pulled down from the end of the 18th century into the 1830s
MOAT_END = 1815       # ditches filled 1808 (Schloss) to 1815 (Spitaltor)

INNER = [  # closed ring, counter-clockwise from the Steintor
    (640262, 5569103), (640276, 5569130), (640276, 5569228), (640240, 5569280), (640195, 5569330),
    (640150, 5569372), (640110, 5569393), (640068, 5569400), (640035, 5569393), (640005, 5569366),
    (639975, 5569333), (639950, 5569298), (639925, 5569262), (639905, 5569229), (639885, 5569190),
    (639872, 5569150), (639866, 5569138), (639880, 5569095), (639903, 5569065), (639940, 5569035),
    (639975, 5569015), (640010, 5569012), (640050, 5569008), (640100, 5569004), (640140, 5569004),
    (640180, 5569022), (640220, 5569052), (640248, 5569080),
]
OUTER = [  # open line, outer Judentor -> outer Ketschentor -> behind the Marstall
    (639760, 5569290), (639772, 5569200), (639792, 5569125), (639820, 5569040), (639860, 5568945),
    (639950, 5568885), (640032, 5568863), (640120, 5568900), (640205, 5568985), (640275, 5569055),
    (640330, 5569105), (640330, 5569205),
]
# inner gates where a bridge crosses the moat (no water there)
CROSSINGS = [(640262, 5569103), (640068, 5569400), (639905, 5569229), (640010, 5569012), (640032, 5568863)]

# lost gates: position, passage direction (unit-ish), size, roof versions [(from, until, style, height)]
GATES = [
    {"name": "Steintor", "at": (640262, 5569103), "dir": (1.0, -0.35), "w": 8.5, "d": 8.5, "h": 21.0,
     "from": 0, "to": 1834, "roofs": [(0, 1670, "helm", 12.0), (1670, 1834, "welsch", 9.0)], "turrets": True},
    {"name": "Inneres Ketschentor", "at": (640010, 5569012), "dir": (0.05, -1.0), "w": 10.0, "d": 9.0, "h": 19.0,
     "from": 0, "to": 1791, "roofs": [(0, 1791, "halfhip", 8.0)], "drawbridge": True},
    {"name": "Hahntor", "at": (640150, 5569705), "dir": (0.25, 1.0), "w": 7.0, "d": 7.0, "h": 17.0,
     "from": 1465, "to": 1803, "roofs": [(1465, 1663, "helm", 11.0), (1663, 1803, "welsch", 8.0)]},
    {"name": "Kreuztor", "at": (640072, 5569912), "dir": (0.15, 1.0), "w": 5.5, "d": 5.5, "h": 11.0,
     "from": 0, "to": 1821, "roofs": [(0, 1821, "pyramid", 5.0)]},
    {"name": "Äußeres Judentor", "at": (639762, 5569288), "dir": (-0.95, 0.3), "w": 7.5, "d": 7.5, "h": 15.0,
     "from": 0, "to": 1859, "roofs": [(0, 1859, "saddle", 7.0)]},
]
# half-round towers on the inner wall (outward side); named ones get a label
TOWERS = [
    {"name": "Kiliansturm", "at": (639866, 5569138), "r": 4.2, "h": 10.0, "roof": "cone"},
    {"name": "Bärenturm", "at": (640140, 5569004), "r": 4.0, "h": 12.0, "roof": "welsch"},
    {"name": None, "at": (640048, 5569008), "r": 3.0, "h": 9.0, "roof": "cone"},
    {"name": None, "at": (640085, 5569005), "r": 3.0, "h": 9.0, "roof": "cone"},
    {"name": None, "at": (639940, 5569035), "r": 3.2, "h": 9.5, "roof": "cone"},
    {"name": None, "at": (640220, 5569052), "r": 3.2, "h": 9.5, "roof": "cone"},
    {"name": None, "at": (639950, 5569298), "r": 3.0, "h": 9.0, "roof": "cone"},
]
WALL_LABEL = (639975, 5569333)  # "Stadtmauer" sign above the wall at the Grabengasse


class Parts:
    def __init__(self):
        self.cols = []
        self.buckets = {}

    def __call__(self, colour, f, t):
        if colour not in self.cols:
            self.cols.append(colour)
        return self.buckets.setdefault((self.cols.index(colour), f, t), [])

    def export(self):
        parts = []
        for (c, f, t), tris in self.buckets.items():
            if not tris:
                continue
            v = np.array(tris, dtype=np.float64).reshape(-1, 3)
            q = np.round(np.column_stack([v[:, 0] - OX, v[:, 2] - BASE_H, -(v[:, 1] - OY)]) * 10).astype(int)
            parts.append({"c": c, "f": f, "t": t, "p": q.ravel().tolist()})
        return {"cols": self.cols, "parts": parts}


def resample(pts, step, closed):
    line = LineString(list(pts) + ([pts[0]] if closed else []))
    n = max(2, int(math.ceil(line.length / step)) + 1)
    return np.array([line.interpolate(k / (n - 1), normalized=True).coords[0] for k in range(n)])


def wall(out, cap, pts, closed, height, thick, height_at, f, t):
    """Wall following the ground: a slab between consecutive samples plus merlons on top."""
    s = resample(pts, 4.0, closed)
    g = height_at(s[:, 0], s[:, 1])
    for k in range(len(s) - 1):
        a, b = s[k], s[k + 1]
        u = b - a
        L = np.linalg.norm(u)
        if L < 0.1:
            continue
        u /= L
        nrm = np.array([-u[1], u[0]]) * thick / 2
        za, zb = g[k], g[k + 1]
        ring = [a + nrm, b + nrm, b - nrm, a - nrm]
        zt = [za + height, zb + height, zb + height, za + height]
        zl = [za - 1.5, zb - 1.5, zb - 1.5, za - 1.5]
        for i in range(4):
            j = (i + 1) % 4
            p0, p1 = ring[i], ring[j]
            out.append(((*p0, zl[i]), (*p1, zl[j]), (*p1, zt[j])))
            out.append(((*p0, zl[i]), (*p1, zt[j]), (*p0, zt[i])))
        out.append(((*ring[0], zt[0]), (*ring[1], zt[1]), (*ring[2], zt[2])))
        out.append(((*ring[0], zt[0]), (*ring[2], zt[2]), (*ring[3], zt[3])))
        # one merlon per 4 m sample, on the outer half
        m = a + u * 1.0
        zm = za + height + (zb - za) * 0.25
        obox(cap, m, u, np.array([-u[1], u[0]]), 1.6, -thick / 2, 0.0, zm, zm + 1.1)


def moat(out, pts, closed, inner_off, outer_off, height_at, skip=()):
    """Ribbon along a wall line between two offsets (left-hand normal of the walking direction), on the ground."""
    s = resample(pts, 5.0, closed)
    nrms = []
    for k in range(len(s)):
        a = s[max(k - 1, 0)]
        b = s[min(k + 1, len(s) - 1)]
        u = b - a
        u /= np.linalg.norm(u) or 1
        nrms.append(np.array([-u[1], u[0]]))
    for k in range(len(s) - 1):
        mid = (s[k] + s[k + 1]) / 2
        if any(math.hypot(mid[0] - x, mid[1] - y) < 9 for x, y in skip):
            continue
        q = [s[k] + nrms[k] * inner_off, s[k + 1] + nrms[k + 1] * inner_off,
             s[k + 1] + nrms[k + 1] * outer_off, s[k] + nrms[k] * outer_off]
        z = [float(height_at(*p)) + 0.25 for p in q]
        out.append(((*q[0], z[0]), (*q[2], z[2]), (*q[1], z[1])))
        out.append(((*q[0], z[0]), (*q[3], z[3]), (*q[2], z[2])))


def roof(parts, style, c, u, v, w, d, z, h, f, t):
    """Roof on a w x d tower centred at c (u along the passage, v across)."""
    if style in ("helm", "pyramid"):
        sq = [tuple(c + u * su * d / 2 + v * sv * w / 2) for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        col = SLATE if style == "helm" else TILE
        if style == "helm":
            # octagonal needle on a short square base
            pyramid(parts(col, f, t), sq, z, h * 0.25)
            lathe(parts(col, f, t), c[0], c[1], [(min(w, d) * 0.42, z + h * 0.18), (0.0, z + h)], 8, math.pi / 8)
        else:
            pyramid(parts(col, f, t), sq, z, h)
        return z + h
    if style == "welsch":
        welsch_cap(parts(SLATE, f, t), c[0], c[1], min(w, d) * 0.5, z, h)
        return z + h
    # saddle / half-hipped: ridge along the passage
    a0, a1 = c - u * d / 2, c + u * d / 2
    hip = 0.22 * d if style == "halfhip" else 0.0
    corners = [a0 - v * w / 2, a1 - v * w / 2, a1 + v * w / 2, a0 + v * w / 2]
    r0, r1 = c - u * (d / 2 - hip), c + u * (d / 2 - hip)
    out = parts(TILE, f, t)
    P = lambda p, zz: (float(p[0]), float(p[1]), zz)
    out.append((P(corners[0], z), P(corners[1], z), P(r1, z + h)))
    out.append((P(corners[0], z), P(r1, z + h), P(r0, z + h)))
    out.append((P(corners[2], z), P(corners[3], z), P(r0, z + h)))
    out.append((P(corners[2], z), P(r0, z + h), P(r1, z + h)))
    gable = parts(SAND if style == "saddle" else TILE, f, t)
    gable.append((P(corners[1], z), P(corners[2], z), P(r1, z + h)))
    gable.append((P(corners[3], z), P(corners[0], z), P(r0, z + h)))
    return z + h


def gate(parts, g, height_at):
    c = np.array(g["at"], dtype=np.float64)
    u = np.array(g["dir"], dtype=np.float64)
    u /= np.linalg.norm(u)
    v = np.array([-u[1], u[0]])
    z0 = float(height_at(*c))
    f, t = g["from"], g["to"]
    w, d, H = g["w"], g["d"], g["h"]
    obox(parts(SAND, f, t), c, v, u, w, -d / 2, d / 2, z0 - 1.5, z0 + H)
    # passage: dark arch faces slightly in front of both ends
    pw, ph = min(3.6, w * 0.45), min(5.0, H * 0.3)
    for s in (-1, 1):
        fc = c + u * s * (d / 2 + 0.05)
        obox(parts(DARK, f, t), fc, v, u * s, pw, 0.0, 0.06, z0, z0 + ph)
        lathe(parts(DARK, f, t), *(c + u * s * (d / 2 + 0.08)), [(pw / 2, z0 + ph), (0.0, z0 + ph + pw * 0.45)], 4, math.pi / 4)
    # cornice
    obox(parts(SAND_D, f, t), c, v, u, w + 0.5, -d / 2 - 0.25, d / 2 + 0.25, z0 + H - 0.6, z0 + H)
    top = z0 + H
    for rf, rt, style, h in g["roofs"]:
        top = max(top, roof(parts, style, c, u, v, w, d, z0 + H, h, rf, rt))
        if g.get("turrets") and style == "helm":
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = c + u * su * (d / 2 - 0.6) + v * sv * (w / 2 - 0.6)
                lathe(parts(SLATE, rf, rt), p[0], p[1], [(0.7, z0 + H), (0.0, z0 + H + 4.0)], 6)
    if g.get("drawbridge"):
        # two round towers flanking the bridge in front of the gate, joined by a gallery at the top
        for s in (-1, 1):
            p = c + u * (d / 2 + 4.0) + v * s * (w / 2 + 0.5)
            lathe(parts(SAND, f, t), p[0], p[1], [(2.6, z0 - 1.5), (2.6, z0 + 11.0), (0.0, z0 + 11.0)], 10)
            lathe(parts(SLATE, f, t), p[0], p[1], [(2.9, z0 + 11.0), (1.4, z0 + 14.0), (0.0, z0 + 16.5)], 8, math.pi / 8)
        obox(parts(SAND_D, f, t), c + u * (d / 2 + 4.0), v, u, w + 1.0, -1.0, 1.0, z0 + 8.5, z0 + 10.0)
    return c, z0, top


def tower(parts, tw, height_at, centre):
    c = np.array(tw["at"], dtype=np.float64)
    # push the tower outward so it stands half in front of the wall
    out_dir = c - centre
    out_dir /= np.linalg.norm(out_dir)
    c = c + out_dir * tw["r"] * 0.4
    z0 = float(height_at(*c))
    r, h = tw["r"], tw["h"]
    lathe(parts(SAND, 0, WALL_END), c[0], c[1], [(r, z0 - 1.5), (r, z0 + h), (0.0, z0 + h)], 12)
    if tw["roof"] == "welsch":
        welsch_cap(parts(SLATE, 0, WALL_END), c[0], c[1], r * 0.9, z0 + h, r * 2.2, 8)
        top = z0 + h + r * 2.2
    else:
        lathe(parts(TILE, 0, WALL_END), c[0], c[1], [(r * 1.08, z0 + h), (0.0, z0 + h + r * 1.4)], 10)
        top = z0 + h + r * 1.4
    return c, z0, top


def label(name, c, z0, top, f, t):
    lab = {"name": name, "x": round(float(c[0]) - OX, 1), "y": round(z0 - BASE_H, 1), "z": round(-(float(c[1]) - OY), 1),
           "kind": "landmark", "lost": True, "t": round(max(top - z0, 2.0), 1), "to": t}
    if f:
        lab["from"] = f
    return lab


def build(height_at):
    parts = Parts()
    centre = np.array(Polygon(INNER).centroid.coords[0])
    wall(parts(SAND, 0, WALL_END), parts(SAND_D, 0, WALL_END), INNER, True, 8.0, 1.7, height_at, 0, WALL_END)
    wall(parts(SAND, 0, WALL_END), parts(SAND_D, 0, WALL_END), OUTER, False, 6.0, 1.3, height_at, 0, WALL_END)
    # both lines run counter-clockwise round the town, so the left-hand normal points inwards and
    # the ditch lies at negative offsets
    moat(parts(WATER, 0, MOAT_END), INNER, True, -3.0, -15.0, height_at, CROSSINGS)
    moat(parts(WATER, 0, MOAT_END), OUTER, False, -2.5, -10.0, height_at, CROSSINGS + [(639762, 5569288)])
    labels = []
    for g in GATES:
        c, z0, top = gate(parts, g, height_at)
        labels.append(label(g["name"], c, z0, top, g["from"], g["to"]))
    for tw in TOWERS:
        c, z0, top = tower(parts, tw, height_at, centre)
        if tw["name"]:
            labels.append(label(tw["name"], c, z0, top, 0, WALL_END))
    z = float(height_at(*WALL_LABEL))
    labels.append(label("Stadtmauer", np.array(WALL_LABEL), z, z + 9.0, 0, WALL_END))
    data = parts.export()
    with open(os.path.join(OUT, "history.json"), "w") as fh:
        json.dump(data, fh, separators=(",", ":"))
    ntri = sum(len(p["p"]) // 9 for p in data["parts"])
    print(f"history: {ntri} triangles, {len(labels)} labels")
    return labels


def main():
    """Rewrite history.json and the lost-building labels of an existing meta.json."""
    from terrain import height_at
    labels = build(height_at)
    path = os.path.join(OUT, "meta.json")
    with open(path, encoding="utf-8") as fh:
        meta = json.load(fh)
    meta["labels"] = [lab for lab in meta["labels"] if not lab.get("lost")] + labels
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, ensure_ascii=False, separators=(",", ":"))
    import content
    content.main()


if __name__ == "__main__":
    main()
