"""Landmarks: colours taken from reference photos, extra low-poly details on top of the LoD2 shells,
and the labels shown in the map.

Reference photos (Wikimedia Commons): Coburg-Schloß_Ehrenburg.jpg, Coburg-Rathaus-2020.jpg (Störfix,
CC BY-SA 3.0 DE), Coburg-Stadthaus.jpg (Guido Radig, CC BY 3.0). Only used to pick colours and
proportions; nothing from the photos ends up in the map.
"""
import math

import numpy as np
import shapely
from shapely.geometry import Point, Polygon

from geo import BASE_H, OX, OY, to_utm
from osm import assemble_rings, load_osm, way_coords

MARKT = (640039.0, 5569198.0)  # centre of the market square (OSM way 23290009)

# key, label, OSM footprint, colours, detail generator
LANDMARKS = [
    {"key": "ehrenburg", "label": "Schloss Ehrenburg", "osm": ("relation", 5541544),
     "wall": "#e4dac3", "roof": "#5a5e66"},
    {"key": "moriz", "label": "St. Moriz", "osm": ("way", 368306188),
     "wall": "#b99a82", "roof": "#8c4a3c", "roof_high": (36.0, "#4a4d55")},
    {"key": "rathaus", "label": "Rathaus", "osm": ("way", 359569707),
     "wall": "#d2dcef", "roof": "#7a4a3d"},
    {"key": "stadthaus", "label": "Stadthaus", "osm": ("way", 39224062),
     "wall": "#f1ede6", "roof": "#43464d"},
    {"key": "veste", "label": "Veste Coburg", "osm": ("way", 28077969), "wall": "#dcd0b6", "roof": None},
    # city gate towers with a "welsche Haube" (bell-shaped dome) and lantern
    {"key": "spitaltor", "label": "Spitaltor", "osm": ("way", 23262611), "wall": "#cbb491", "roof": "#4c4f57",
     "cap": "bell"},
    {"key": "judentor", "label": "Judentor", "osm": ("way", 23397411), "wall": "#d3bf9b", "roof": "#4c4f57",
     "cap": "bell"},
    {"key": "ketschentor", "label": "Ketschentor", "osm": ("way", 23707203), "wall": "#c5ad89", "roof": "#4c4f57",
     "cap": "bell"},
    # neo-gothic castle: light walls, slate roofs, tower with an onion dome
    {"key": "callenberg", "label": "Schloss Callenberg", "osm": ("node", 5362979095), "wall": "#ece7dc",
     "roof": "#50545c", "cap": "onion"},
]
LABEL_ONLY = [
    ("Marktplatz", ("way", 23290009)),
    ("Landestheater", ("way", 106392393)),
    ("Hofgarten", ("relation", 5736706)),
    ("Kongresshaus Rosengarten", ("way", 28317194)),
    ("Salvatorkirche", ("way", 338286608)),
    ("Bürglaß-Schlösschen", ("way", 254993676)),
    ("Gymnasium Casimirianum", ("way", 23696949)),
    ("Palais Edinburgh", ("way", 28279152)),
    ("Marstall", ("way", 48701287)),
    ("Reithalle", ("way", 28315970)),
    ("Münzmeisterhaus", ("way", 90531828)),
    ("Naturkundemuseum", ("way", 28315237)),
    ("Arkaden", ("way", 372704754)),
    ("Schloss Hohenfels", ("way", 366969978)),
    ("Schloss Falkenegg", ("way", 276706516)),
    ("Schloss Eichhof", ("way", 95071692)),
]

RED = "#c4553a"
SLATE = "#464950"
COPPER = "#6fa595"
WHITE = "#f1ede6"


def hexrgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def footprint(kind, oid, radius=40.0):
    nodes, ways, rels, utm = load_osm()
    if kind == "node":
        lon, lat, _ = nodes[oid]
        return Point(*to_utm(lon, lat)).buffer(radius, 16)
    if kind == "way":
        c = way_coords(utm, ways[oid][0])
        return Polygon(c) if c is not None and len(c) >= 3 else None
    members = rels[oid][0]
    outer = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role != "inner"])
    inner = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role == "inner"])
    if not outer:
        return None
    big = max(outer, key=lambda r: Polygon(r).area)
    return Polygon(big, [r for r in inner if Polygon(big).contains(Polygon(r))])


# --------------------------------------------------------------------------- primitives (UTM, z up)
def _tri(out, a, b, c):
    out.append((a, b, c))


def ngon(cx, cy, r, n, rot=0.0):
    return [(cx + r * math.cos(rot + 2 * math.pi * k / n), cy + r * math.sin(rot + 2 * math.pi * k / n)) for k in range(n)]


def prism(out, ring, z0, z1, cap=True):
    n = len(ring)
    for k in range(n):
        (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
        _tri(out, (x0, y0, z0), (x1, y1, z0), (x1, y1, z1))
        _tri(out, (x0, y0, z0), (x1, y1, z1), (x0, y0, z1))
    if cap:
        cx = sum(p[0] for p in ring) / n
        cy = sum(p[1] for p in ring) / n
        for k in range(n):
            (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
            _tri(out, (cx, cy, z1), (x0, y0, z1), (x1, y1, z1))


def pyramid(out, ring, z0, h):
    n = len(ring)
    cx = sum(p[0] for p in ring) / n
    cy = sum(p[1] for p in ring) / n
    for k in range(n):
        (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
        _tri(out, (x0, y0, z0), (x1, y1, z0), (cx, cy, z0 + h))


def lathe(out, cx, cy, profile, n, rot=0.0):
    """profile: [(radius, z), ...] bottom to top; radius 0 closes the top."""
    for (r0, z0), (r1, z1) in zip(profile[:-1], profile[1:]):
        a = ngon(cx, cy, max(r0, 1e-3), n, rot)
        b = ngon(cx, cy, max(r1, 1e-3), n, rot)
        for k in range(n):
            p0, p1 = a[k], a[(k + 1) % n]
            q0, q1 = b[k], b[(k + 1) % n]
            _tri(out, (*p0, z0), (*p1, z0), (*q1, z1))
            if r1 > 1e-3:
                _tri(out, (*p0, z0), (*q1, z1), (*q0, z1))


def obox(out, c, u, v, w, d0, d1, z0, z1, top=True):
    """Box centred on point c, width w along unit u, from d0 to d1 along unit v."""
    c, u, v = np.array(c), np.array(u), np.array(v)
    pts = [c - u * w / 2 + v * d0, c + u * w / 2 + v * d0, c + u * w / 2 + v * d1, c - u * w / 2 + v * d1]
    prism(out, [tuple(p) for p in pts], z0, z1, cap=top)


def pinnacle(out, x, y, z, s=1.0):
    sq = ngon(x, y, 0.55 * s, 4, math.pi / 4)
    prism(out, sq, z, z + 1.1 * s, cap=False)
    pyramid(out, sq, z + 1.1 * s, 3.2 * s)


# --------------------------------------------------------------------------- per-building analysis
class Shell:
    """What the LoD2 shell tells us about a landmark: ground, eaves, ridge, wall vertices."""

    def __init__(self, surfaces):
        walls = [r[0] for k, r in surfaces if k == "WallSurface"]
        roofs = [r[0] for k, r in surfaces if k == "RoofSurface"]
        self.wall_pts = np.vstack(walls) if walls else np.zeros((0, 3))
        self.roof_pts = np.vstack(roofs) if roofs else np.zeros((0, 3))
        self.ground = float(self.wall_pts[:, 2].min()) if len(self.wall_pts) else 0.0
        self.eave = float(self.roof_pts[:, 2].min()) if len(self.roof_pts) else self.ground + 10
        self.top = float(self.roof_pts[:, 2].max()) if len(self.roof_pts) else self.ground + 12

    def wall_top_near(self, x, y, r=1.6):
        if not len(self.wall_pts):
            return None
        d = np.hypot(self.wall_pts[:, 0] - x, self.wall_pts[:, 1] - y)
        sel = self.wall_pts[d < r]
        return float(sel[:, 2].max()) if len(sel) else None


def facade(fp):
    """Front edge of a footprint facing the market square: (a, b, outward normal)."""
    rect = fp.minimum_rotated_rectangle
    pts = np.array(rect.exterior.coords)[:-1]
    best = None
    for k in range(4):
        a, b = pts[k], pts[(k + 1) % 4]
        mid = (a + b) / 2
        d = math.hypot(mid[0] - MARKT[0], mid[1] - MARKT[1])
        if best is None or d < best[0]:
            best = (d, a, b)
    _, a, b = best
    u = (b - a) / np.linalg.norm(b - a)
    nrm = np.array([u[1], -u[0]])
    c = np.array(fp.centroid.coords[0])
    if np.dot((a + b) / 2 - c, nrm) < 0:
        nrm = -nrm
    return a, b, u, nrm


def facade_eave(sh, a, b, u):
    """Eave height along the front: low roof vertices close to the facade line."""
    if not len(sh.roof_pts):
        return sh.eave
    nrm = np.array([u[1], -u[0]])
    rel = sh.roof_pts[:, :2] - a
    along = rel @ u
    off = np.abs(rel @ nrm)
    L = float(np.linalg.norm(b - a))
    sel = sh.roof_pts[(off < 3.0) & (along > -1) & (along < L + 1)]
    if len(sel) < 3:
        return sh.eave
    return float(np.percentile(sel[:, 2], 15))


def erker(out_body, out_cap, x, y, z0, z1, r=1.9, cap="cone", support=None):
    ring = ngon(x, y, r, 8, math.pi / 8)
    prism(out_body, ring, z0, z1, cap=False)
    # corbel below the oriel
    lathe(out_body, x, y, [(0.35, z0 - 2.2), (r, z0)], 8, math.pi / 8)
    if support is not None:  # column down to the street
        prism(out_body, ngon(x, y, 0.4, 6), support, z0 - 2.2, cap=False)
    if cap == "onion":
        lathe(out_cap, x, y, [(r * 1.05, z1), (r * 1.15, z1 + 1.3), (r * 0.55, z1 + 3.0), (0.25, z1 + 4.2), (0.0, z1 + 5.8)], 8, math.pi / 8)
    else:
        lathe(out_cap, x, y, [(r * 1.08, z1), (0.0, z1 + 4.8)], 8, math.pi / 8)


# --------------------------------------------------------------------------- detail generators
def details_ehrenburg(fp, sh, parts):
    stone, out_s = parts("wall")
    # pinnacles at every corner of the outer and courtyard rings, plus a frieze along the eaves
    rings = [np.array(fp.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in fp.interiors]
    for ring in rings:
        ring = np.array(Polygon(ring).simplify(0.8).exterior.coords)[:-1] if len(ring) > 4 else ring
        n = len(ring)
        tops = [sh.wall_top_near(x, y) or sh.eave for x, y in ring]
        for k in range(n):
            p0, p1 = ring[k], ring[(k + 1) % n]
            pinnacle(out_s, p0[0], p0[1], tops[k], 1.25)
            L = float(np.linalg.norm(p1 - p0))
            steps = int(L // 5.5)
            for s in range(1, steps):
                f = s / steps
                x, y = p0 + (p1 - p0) * f
                z = sh.wall_top_near(x, y, 2.5) or (tops[k] * (1 - f) + tops[(k + 1) % n] * f)
                pinnacle(out_s, x, y, z, 0.6)
    # central tower: pinnacles on the corners of the highest wall tops
    hi = sh.wall_pts[sh.wall_pts[:, 2] > sh.wall_pts[:, 2].max() - 0.6]
    if len(hi) >= 3:
        hull = shapely.MultiPoint(hi[:, :2]).convex_hull
        if hull.geom_type == "Polygon" and hull.area < 400:
            for x, y in np.array(hull.simplify(1.0).exterior.coords)[:-1]:
                pinnacle(out_s, x, y, float(hi[:, 2].max()), 1.4)


def details_rathaus(fp, sh, parts):
    _, body = parts("#cf6a45", win=1)
    _, cap = parts(SLATE)
    _, copper = parts(COPPER)
    _, dark = parts("#3a3a3c")
    a, b, u, nrm = facade(fp)
    eave = facade_eave(sh, a, b, u)
    # "Coburger Erker" on the east end of the market facade
    end = a if a[0] > b[0] else b
    pos = end + nrm * 0.9 - (u if end is b else -u) * 0.9
    erker(body, cap, pos[0], pos[1], sh.ground + 4.0, eave + 0.4, 1.8, "cone", support=sh.ground)
    # roof turret (Dachreiter): the LoD2 shell already has its body, add lantern + copper dome
    top = sh.roof_pts[sh.roof_pts[:, 2] > sh.top - 0.5]
    cx, cy = top[:, 0].mean(), top[:, 1].mean()
    hull = shapely.MultiPoint(top[:, :2]).convex_hull
    r = min(2.2, max(1.2, math.sqrt(max(hull.area, 1.0)) / 2)) if hull.geom_type == "Polygon" else 1.8
    z = sh.top
    if hull.geom_type != "Polygon" or hull.area > 40:  # no turret in the shell: add a base
        sq = ngon(cx, cy, 1.9, 4, math.atan2(u[1], u[0]) + math.pi / 4)
        prism(dark, sq, z - 1.5, z + 1.2, cap=True)
        z += 1.2
    lathe(dark, cx, cy, [(r * 0.8, z), (r * 0.8, z + 2.6), (r * 0.95, z + 2.6)], 8)
    lathe(copper, cx, cy, [(r * 0.95, z + 2.6), (r * 0.9, z + 3.8), (r * 0.35, z + 4.8), (r * 0.2, z + 5.4), (0.0, z + 7.0)], 8)


def details_stadthaus(fp, sh, parts):
    """The LoD2 shell already has the three gabled dormers; add the two corner oriels."""
    _, red = parts(RED, win=1)
    _, cap = parts(SLATE)
    a, b, u, nrm = facade(fp)
    eave = facade_eave(sh, a, b, u)
    for end, sign in ((a, 1), (b, -1)):
        pos = end + nrm * 0.9 + u * sign * 1.2
        erker(red, cap, pos[0], pos[1], sh.ground + 4.5, eave + 0.6, 1.9, "onion", support=sh.ground)


def find_tower(sh, max_area=260.0):
    """The tallest wall block of the shell: centre, half width, wall-top height (or None).
    The width comes from all wall points of the upper tower, not just the topmost corners."""
    if not len(sh.wall_pts):
        return None
    top = float(sh.wall_pts[:, 2].max())
    hi = sh.wall_pts[sh.wall_pts[:, 2] > top - 1.0]
    if len(hi) < 2:
        return None
    c0 = hi[:, :2].mean(axis=0)
    near = sh.wall_pts[(np.hypot(sh.wall_pts[:, 0] - c0[0], sh.wall_pts[:, 1] - c0[1]) < 9.0)
                       & (sh.wall_pts[:, 2] > top - 8.0)]
    hull = shapely.MultiPoint(near[:, :2]).convex_hull
    if hull.geom_type != "Polygon" or hull.area > max_area or hull.area < 4:
        return None
    c = hull.centroid
    half = math.sqrt(hull.area) / 2
    return c.x, c.y, half, top


def details_tower_cap(fp, sh, parts, style):
    """Bulbous "welsche Haube" or onion dome with an open lantern on the tallest tower of the shell,
    sized to enclose whatever roof the LoD2 shell has there (proportions from the Spitaltor photo)."""
    _, slate = parts(SLATE)
    _, wall = parts("wall")
    _, dark = parts("#2e3035")
    _, gold = parts("#c9a54a")
    t = find_tower(sh)
    if t is None:
        return
    cx, cy, half, z = t
    roof_above = sh.roof_pts[np.hypot(sh.roof_pts[:, 0] - cx, sh.roof_pts[:, 1] - cy) < half * 1.6]
    roof_h = float(roof_above[:, 2].max() - z) if len(roof_above) else 2.0
    w = half * 1.08
    H = max(roof_h * 1.25 + 1.0, w * 2.1)
    n = 8
    rot = math.pi / 8
    lathe(wall, cx, cy, [(w * 1.04, z - 0.4), (w * 1.04, z + 0.3)], n, rot)  # cornice
    if style == "onion":
        prof = [(w * 0.9, z + 0.3), (w * 1.05, z + H * 0.2), (w * 0.9, z + H * 0.36), (w * 0.35, z + H * 0.5),
                (w * 0.3, z + H * 0.52)]
    else:  # bell
        prof = [(w * 1.0, z + 0.3), (w * 1.1, z + H * 0.17), (w * 1.0, z + H * 0.3), (w * 0.6, z + H * 0.44),
                (w * 0.42, z + H * 0.5)]
    lathe(slate, cx, cy, prof, n, rot)
    zl, lr = prof[-1][1], max(prof[-1][0], 0.6)
    prism(dark, ngon(cx, cy, lr * 0.85, n, rot), zl, zl + H * 0.2, cap=False)  # open lantern (dark inside)
    for k in range(n):  # lantern posts
        a = rot + 2 * math.pi * k / n
        prism(wall, ngon(cx + lr * math.cos(a), cy + lr * math.sin(a), 0.22, 4), zl, zl + H * 0.2, cap=False)
    zt = zl + H * 0.2
    lathe(slate, cx, cy, [(lr * 1.15, zt), (lr * 1.0, zt + H * 0.06), (lr * 0.45, zt + H * 0.14), (0.12, zt + H * 0.2)], n, rot)
    zt += H * 0.2
    lathe(gold, cx, cy, [(0.12, zt), (0.45, zt + 0.45), (0.12, zt + 0.9), (0.0, zt + 2.2)], 6)


def details_callenberg(fp, sh, parts):
    details_tower_cap(fp, sh, parts, "onion")


DETAILS = {"ehrenburg": details_ehrenburg, "rathaus": details_rathaus, "stadthaus": details_stadthaus,
           "spitaltor": lambda fp, sh, parts: details_tower_cap(fp, sh, parts, "bell"),
           "judentor": lambda fp, sh, parts: details_tower_cap(fp, sh, parts, "bell"),
           "ketschentor": lambda fp, sh, parts: details_tower_cap(fp, sh, parts, "bell"),
           "callenberg": details_callenberg}


# --------------------------------------------------------------------------- interface used by build.py
class Landmarks:
    def __init__(self):
        self.items = []
        for lm in LANDMARKS:
            fp = footprint(*lm["osm"])
            if fp is None:
                print("landmark footprint missing:", lm["key"])
                continue
            self.items.append({**lm, "fp": fp, "fpb": fp.buffer(2.0),
                               "wall": hexrgb(lm["wall"]) if lm["wall"] else None,
                               "roof": hexrgb(lm["roof"]) if lm["roof"] else None,
                               "surfaces": [], "ch": None})
        self.detail_tops = {}  # label -> highest point of the added details (caps, pinnacles)

    def match(self, e, n):
        p = Point(e, n)
        for it in self.items:
            if it["fpb"].contains(p):
                return it
        return None

    def collect(self, it, surfaces, ch):
        it["surfaces"] += surfaces
        if it["ch"] is None:
            it["ch"] = ch

    def details(self, pal):
        """[(chunk, triangle vertices (n*3, 3) in UTM, palette index)]"""
        out = []
        for it in self.items:
            gen = DETAILS.get(it["key"])
            if not gen or not it["surfaces"]:
                continue
            sh = Shell(it["surfaces"])
            buckets = {}

            def parts(colour, win=0, it=it):
                rgb = it["wall"] if colour == "wall" else hexrgb(colour)
                idx = pal(rgb, win)
                return idx, buckets.setdefault(idx, [])

            gen(it["fp"], sh, parts)
            for idx, tris in buckets.items():
                if tris:
                    verts = np.array(tris, dtype=np.float64).reshape(-1, 3)
                    out.append((it["ch"], verts, idx))
                    self.detail_tops[it["label"]] = max(self.detail_tops.get(it["label"], -1e9), float(verts[:, 2].max()))
            print(f"  landmark {it['key']}: {sum(len(t) for t in buckets.values())} detail triangles")
        return out


def labels(height_at, tops=None, detail_tops=None):
    """Label anchors. "t" is how far the highest roof (or tower cap) rises above the anchor, so the
    map can put the sign just above the building instead of at a fixed height."""
    out = []
    items = [(lm["label"], footprint(*lm["osm"])) for lm in LANDMARKS] + [(n, footprint(*o)) for n, o in LABEL_ONLY]
    for name, fp in items:
        if fp is not None:
            out.append(_label(name, fp, height_at, "landmark", tops, (detail_tops or {}).get(name)))
    nodes, ways, rels, utm = load_osm()
    for lon, lat, tags in nodes.values():
        if tags.get("railway") == "station" and tags.get("name", "").startswith("Coburg"):
            e, n = to_utm(lon, lat)
            out.append(_label("Bahnhof " + tags["name"], Point(e, n), height_at, "landmark", tops))
    return out


OPEN_T = 8.0  # squares and parks: the sign floats this far above the ground


def roof_top(geom, tops, detail_top=None):
    """Highest roof point of the buildings standing on a footprint (UTM height), or None for open
    spaces (squares, parks) where buildings cover only a small part of the area."""
    if tops is None or not len(tops):
        return None
    area = geom.buffer(3.0) if geom.geom_type != "Point" else geom.buffer(25.0)
    x0, y0, x1, y1 = area.bounds
    near = tops[(tops[:, 0] >= x0) & (tops[:, 0] <= x1) & (tops[:, 1] >= y0) & (tops[:, 1] <= y1)]
    inside = near[shapely.contains_xy(area, near[:, 0], near[:, 1])] if len(near) else near
    if not len(inside) or geom.area > 40000:
        return None
    z = float(inside[:, 2].max())
    return max(z, detail_top) if detail_top is not None else z


def _label(name, geom, height_at, kind, tops=None, detail_top=None):
    c = geom.representative_point() if geom.geom_type == "Polygon" else geom
    e, n = c.x, c.y
    ground = float(height_at(e, n))
    lab = {"name": name, "x": round(e - OX, 1), "y": round(ground - BASE_H, 1), "z": round(-(n - OY), 1), "kind": kind}
    if tops is not None:
        top = roof_top(geom, tops, detail_top)
        lab["t"] = round(max(top - ground, 2.0), 1) if top is not None else OPEN_T
    return lab
