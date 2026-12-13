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
WALL_FROM = 1200      # inner ring wall, moat and gates: early 13th century (Stadtmauer, Judentor)
OUTER_FROM = 1320     # outer wall in the south: with the Ketschen suburb, first third of the 14th century
VESTE_FROM = 1225     # the Veste in its later form (landmarks.py "built"); before it the early castle
MORIZ_FROM = 1380     # today's St. Moriz (Gothic choir); before it the earlier church
TOWN_FROM = 1200      # the planned town (ages.TOWN_YEAR); before it the farmsteads round the church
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
     "from": WALL_FROM, "to": 1834, "roofs": [(WALL_FROM, 1670, "helm", 12.0), (1670, 1834, "welsch", 9.0)], "turrets": True},
    {"name": "Inneres Ketschentor", "at": (640010, 5569012), "dir": (0.05, -1.0), "w": 10.0, "d": 9.0, "h": 19.0,
     "from": WALL_FROM, "to": 1791, "roofs": [(WALL_FROM, 1791, "halfhip", 8.0)], "drawbridge": True},
    {"name": "Hahntor", "at": (640150, 5569705), "dir": (0.25, 1.0), "w": 7.0, "d": 7.0, "h": 17.0,
     "from": 1465, "to": 1803, "roofs": [(1465, 1663, "helm", 11.0), (1663, 1803, "welsch", 8.0)]},
    {"name": "Kreuztor", "at": (640072, 5569912), "dir": (0.15, 1.0), "w": 5.5, "d": 5.5, "h": 11.0,
     "from": 1400, "to": 1821, "roofs": [(1400, 1821, "pyramid", 5.0)]},  # suburb gate: date not known, after 1331
    {"name": "Äußeres Judentor", "at": (639762, 5569288), "dir": (-0.95, 0.3), "w": 7.5, "d": 7.5, "h": 15.0,
     "from": OUTER_FROM, "to": 1859, "roofs": [(OUTER_FROM, 1859, "saddle", 7.0)]},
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
    lathe(parts(SAND, WALL_FROM, WALL_END), c[0], c[1], [(r, z0 - 1.5), (r, z0 + h), (0.0, z0 + h)], 12)
    if tw["roof"] == "welsch":
        welsch_cap(parts(SLATE, WALL_FROM, WALL_END), c[0], c[1], r * 0.9, z0 + h, r * 2.2, 8)
        top = z0 + h + r * 2.2
    else:
        lathe(parts(TILE, WALL_FROM, WALL_END), c[0], c[1], [(r * 1.08, z0 + h), (0.0, z0 + h + r * 1.4)], 10)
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
    wall(parts(SAND, WALL_FROM, WALL_END), parts(SAND_D, WALL_FROM, WALL_END), INNER, True, 8.0, 1.7, height_at, WALL_FROM, WALL_END)
    wall(parts(SAND, OUTER_FROM, WALL_END), parts(SAND_D, OUTER_FROM, WALL_END), OUTER, False, 6.0, 1.3, height_at, OUTER_FROM, WALL_END)
    # both lines run counter-clockwise round the town, so the left-hand normal points inwards and
    # the ditch lies at negative offsets
    moat(parts(WATER, WALL_FROM, MOAT_END), INNER, True, -3.0, -15.0, height_at, CROSSINGS)
    moat(parts(WATER, OUTER_FROM, MOAT_END), OUTER, False, -2.5, -10.0, height_at, CROSSINGS + [(639762, 5569288)])
    labels = []
    for g in GATES:
        c, z0, top = gate(parts, g, height_at)
        labels.append(label(g["name"], c, z0, top, g["from"], g["to"]))
    for tw in TOWERS:
        c, z0, top = tower(parts, tw, height_at, centre)
        if tw["name"]:
            labels.append(label(tw["name"], c, z0, top, WALL_FROM, WALL_END))
    z = float(height_at(*WALL_LABEL))
    labels.append(label("Stadtmauer", np.array(WALL_LABEL), z, z + 9.0, WALL_FROM, WALL_END))
    early(parts, height_at)
    data = parts.export()
    with open(os.path.join(OUT, "history.json"), "w") as fh:
        json.dump(data, fh, separators=(",", ":"))
    ntri = sum(len(p["p"]) // 9 for p in data["parts"])
    print(f"history: {ntri} triangles, {len(labels)} labels")
    return labels


# ---- before the town (eras 1056 and 1331) ----
# Coburg is first named in 1056. What stood then is barely known: a castle on the hill (its beginnings lie
# in the 11th century; chapel and granary are named in 1075, when monks from Saalfeld founded a priory up
# there) and a settlement in the valley (Truftelstat 1075), whose core is thought to lie round today's
# St. Moriz. A church there is named in 1189, a Romanesque one followed about 1250 (Nöth, Höfe und
# Residenzen 2003; Wikipedia Veste Coburg, Morizkirche). So these are simple models, not reconstructions.
STONE = "#b9a27f"
STONE_D = "#a08a69"
ROOF = "#8a5a3c"
SHINGLE = "#6e5a48"
WOOD = "#8b6b4a"
PLASTER = "#d9cdb2"
THATCH = "#a68d5e"
CASTLE = (641198.0, 5569899.0)   # middle of the Veste hilltop
CASTLE_U = (0.814, 0.581)         # along the ridge
MORIZ = (640159.4, 5569078.4)    # St. Moriz


def house(parts, c, u, L, W, H, RH, wall_c, roof_c, f, t, height_at, over=0.4, gable_c=None):
    """Box L (along u) x W with a saddle roof along u, standing on the lowest corner."""
    c, u = np.asarray(c, dtype=np.float64), np.asarray(u, dtype=np.float64)
    v = np.array([-u[1], u[0]])
    corners = [c + u * su * L / 2 + v * sv * W / 2 for su in (-1, 1) for sv in (-1, 1)]
    z0 = min(float(height_at(*p)) for p in corners)
    obox(parts(wall_c, f, t), c, u, v, L, -W / 2, W / 2, z0 - 1.5, z0 + H, top=False)
    zr = z0 + H
    a0, a1 = c - u * (L / 2 + over), c + u * (L / 2 + over)
    e = [a0 - v * (W / 2 + over), a1 - v * (W / 2 + over), a1 + v * (W / 2 + over), a0 + v * (W / 2 + over)]
    P = lambda p, zz: (float(p[0]), float(p[1]), zz)
    out = parts(roof_c, f, t)
    out.append((P(e[0], zr), P(e[1], zr), P(a1, zr + RH)))
    out.append((P(e[0], zr), P(a1, zr + RH), P(a0, zr + RH)))
    out.append((P(e[2], zr), P(e[3], zr), P(a0, zr + RH)))
    out.append((P(e[2], zr), P(a0, zr + RH), P(a1, zr + RH)))
    g = parts(gable_c or wall_c, f, t)
    for s in (-1, 1):
        q = c + u * s * L / 2
        g.append((P(q - v * W / 2, zr), P(q + v * W / 2, zr), P(q, zr + RH)))
    return z0


def keep(parts, c, u, w, H, RH, wall_c, roof_c, f, t, height_at):
    """Square tower w x w with a pyramid roof."""
    c, u = np.asarray(c, dtype=np.float64), np.asarray(u, dtype=np.float64)
    v = np.array([-u[1], u[0]])
    sq = [c + u * su * w / 2 + v * sv * w / 2 for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    z0 = min(float(height_at(*p)) for p in sq)
    obox(parts(wall_c, f, t), c, u, v, w, -w / 2, w / 2, z0 - 1.5, z0 + H)
    big = [tuple(c + (p - c) * (w + 0.8) / w) for p in sq]
    pyramid(parts(roof_c, f, t), big, z0 + H, RH)


def early(parts, height_at):
    # the early castle: ring wall, gate tower, keep, hall, chapel, granary and outbuildings
    c0, u = np.array(CASTLE), np.array(CASTLE_U)
    v = np.array([-u[1], u[0]])
    at = lambda x, y: c0 + u * x + v * y
    f, t = 0, VESTE_FROM
    ring = [tuple(at(62 * math.cos(a), 30 * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    wall(parts(STONE, f, t), parts(STONE_D, f, t), ring, True, 6.0, 1.8, height_at, f, t)
    keep(parts, at(-61, 0), u, 8.0, 12.0, 5.0, STONE, SHINGLE, f, t, height_at)       # gate tower
    keep(parts, at(34, 6), u, 13.0, 28.0, 9.0, STONE_D, SHINGLE, f, t, height_at)     # keep
    house(parts, at(4, -14), u, 28, 12, 10, 7, PLASTER, ROOF, f, t, height_at)         # hall
    house(parts, at(8, 16), u, 15, 9, 9, 5.5, STONE, ROOF, f, t, height_at)            # chapel
    house(parts, at(-26, -12), u, 14, 8, 6, 5, WOOD, SHINGLE, f, t, height_at)         # granary
    house(parts, at(-30, 12), u, 9, 6, 4.5, 3.5, WOOD, SHINGLE, f, t, height_at)
    house(parts, at(-14, 2), u, 9, 6, 4.5, 3.5, WOOD, SHINGLE, f, t, height_at)
    # the church before today's St. Moriz: nave, choir and one west tower, east-facing
    m, e = np.array(MORIZ), np.array([1.0, 0.0])
    house(parts, m + e * 4, e, 30, 13, 11, 7, STONE, ROOF, 0, MORIZ_FROM, height_at)
    house(parts, m + e * 22, e, 9, 9, 8, 4.5, STONE, ROOF, 0, MORIZ_FROM, height_at)
    keep(parts, m - e * 15, e, 8.0, 26.0, 9.0, STONE_D, SHINGLE, 0, MORIZ_FROM, height_at)
    # 1056: farmsteads of timber with thatched roofs round the church
    rnd = np.random.default_rng(7)
    n = 0
    for _ in range(400):
        if n >= 22:
            break
        a, r = rnd.uniform(0, 2 * math.pi), 32 + rnd.uniform(0, 75)
        x, y = math.cos(a) * r, math.sin(a) * r * 0.8
        if abs(y) < 14 and -30 < x < 40:
            continue
        L, W, ang = 8 + rnd.uniform(0, 6), 5 + rnd.uniform(0, 2), round(rnd.uniform(0, 3)) * math.pi / 2 + rnd.uniform(-0.15, 0.15)
        d = np.array([math.cos(ang), math.sin(ang)])
        c = m + np.array([x, y])
        house(parts, c, d, L, W, 3.2, 4.5, WOOD, THATCH, 0, TOWN_FROM, height_at, over=0.5)
        if rnd.uniform() < 0.5:
            house(parts, c + d * (L / 2 + 5), d, 5, 4, 2.6, 2.5, WOOD, THATCH, 0, TOWN_FROM, height_at)
        n += 1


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
