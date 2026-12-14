"""Old town (Ensemble Altstadt mit Vorstädten): facade and roof colours, window styles, dormers, chimneys, paving.

Outside the old town the generic palettes in build.py apply. Inside it:
  - roofs are clay tiles (Biberschwanz) in a few close shades; slate only where OSM says so
  - facades come from a palette after photos of the old town; adjoining houses never share a colour
  - window style 2 (narrow, tall windows on 3 m floors over a 3.6 m ground floor with a plinth),
    3 = the same with shop windows on the ground floor (OSM shops, Denkmalliste "Laden"/"Schaufenster"),
    4/5 = visible half-timbering on the upper floors (only where the Denkmalliste says it is visible)
  - shed dormers on steep roofs and chimneys near the ridge
  - streets and squares are drawn as cobbles (see paving())
Sources: altstadt_denkmal.json (Wikipedia, Liste der Baudenkmäler in Coburg), OpenStreetMap.
"""
import json
import math
import os
import zlib

import numpy as np
import shapely
from shapely.geometry import Point, Polygon, box

from geo import to_utm

HERE = os.path.dirname(os.path.abspath(__file__))

# Rough outline of the Ensemble "Altstadt mit Vorstädten" (EPSG:25832): the medieval core inside the
# former town wall plus the Steinweg, Juden-, Ketschen- and Steintor suburbs.
OUTLINE = [
    (640050, 5569880), (640225, 5569870), (640240, 5569650), (640205, 5569500), (640290, 5569385),
    (640295, 5569250), (640335, 5569120), (640330, 5568995), (640240, 5568985), (640135, 5568935),
    (640085, 5568800), (639960, 5568800), (639950, 5568950), (639850, 5569050), (639795, 5569200),
    (639850, 5569335), (639985, 5569440), (639960, 5569600), (639990, 5569750),
]
POLY = Polygon(OUTLINE)
shapely.prepare(POLY)

WALLS = ["#efe3c4", "#e8cf96", "#dcb57c", "#ecd2c2", "#ddb3a1", "#d7dcc0", "#c6d0b6", "#f3eee3",
         "#e6dccb", "#d9c4a5", "#cfd6d6", "#e9c9a0"]
ROOFS = ["#a9492f", "#b4553a", "#9b4331", "#ba633f", "#8e4333", "#a65a43", "#b04c36"]
FACHWERK_WALL = "#efe7d6"
# houses whose render colour is known from photos (lat, lon of the Denkmal list entry): this wall colour
# instead of the palette. Markt 14, the "Kaffeehaus" next to the Hof-Apotheke (Coburg-Hofapotheke1.jpg):
# salmon pink render with white window frames, no visible timber frame
WALL_FIXED = [((50.25815, 10.96522), "#e3a596")]
CHIMNEY = "#94624f"
GLASS = "#2e333a"
COBBLE = "#b3a791"  # drawn into the ground image, then replaced by the cobble pattern
COBBLE_TONES = [(177, 166, 147), (184, 173, 154), (190, 180, 161), (170, 159, 141)]

GROUND_FLOOR = 3.6


def hexrgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def rnd(key, salt):
    return (zlib.crc32((key + salt).encode()) & 0xFFFFFF) / 0xFFFFFF


def inside(x, y):
    return bool(shapely.contains_xy(POLY, x, y))


class Altstadt:
    def __init__(self, nodes):
        with open(os.path.join(HERE, "altstadt_denkmal.json"), encoding="utf-8") as f:
            dm = json.load(f)
        self.fachwerk = [(to_utm(r["lon"], r["lat"]), r["teil"]) for r in dm["fachwerk"]]
        self.fixed = [(to_utm(lon, lat), col) for (lat, lon), col in WALL_FIXED]
        shops = [to_utm(r["lon"], r["lat"]) for r in dm["laden"]]
        for lon, lat, tags in nodes.values():
            if tags and (tags.get("shop") or tags.get("amenity") in ("pharmacy", "bank", "cafe", "restaurant", "pub",
                                                                      "bar", "ice_cream", "fast_food")):
                e, n = to_utm(lon, lat)
                if inside(e, n):
                    shops.append((e, n))
        self.shops = shapely.points(np.array(shops)) if shops else np.array([])
        self.assigned = {}  # grid cell -> [(footprint, wall colour)]
        self.count = dict(buildings=0, shop=0, fachwerk=0, dormers=0, chimneys=0)

    # ------------------------------------------------------------------ colours and styles
    def style(self, bid, ground, function, height):
        """-> (wall rgb, roof rgb, window style) for a building inside the old town."""
        fp = None
        if ground:
            try:
                g = max(ground, key=lambda r: Polygon(r[:, :2]).area if len(r) >= 3 else 0)
                fp = Polygon(g[:, :2]).buffer(0)
            except Exception:
                fp = None
        self.count["buildings"] += 1
        roof = hexrgb(ROOFS[zlib.crc32((bid + "r").encode()) % len(ROOFS)])
        fw = None
        if fp is not None and not fp.is_empty:
            c = fp.centroid
            for (e, n), part in self.fachwerk:
                if fp.distance(Point(e, n)) < 1.5:
                    fw = part
                    break
        fixed = None
        if fp is not None and not fp.is_empty:
            fixed = next((col for (e, n), col in self.fixed if fp.distance(Point(e, n)) < 1.5), None)
        if fw:
            wall = hexrgb(FACHWERK_WALL)
        elif fixed:
            wall = hexrgb(fixed)
            self.assigned.setdefault((int(fp.centroid.x // 40), int(fp.centroid.y // 40)), []).append((fp, fixed))
        else:
            wall = self._wall(bid, fp)
        shop = False
        if fp is not None and len(self.shops) and height > 5:
            shop = bool(np.any(shapely.contains(fp.buffer(0.8), self.shops)))
        if shop:
            self.count["shop"] += 1
        if fw:
            self.count["fachwerk"] += 1
        style = (4 if fw else 2) + (1 if shop else 0)
        return wall, roof, style

    def _wall(self, bid, fp):
        order = sorted(range(len(WALLS)), key=lambda k: rnd(bid, "w%d" % k))
        if fp is None or fp.is_empty:
            return hexrgb(WALLS[order[0]])
        near = fp.buffer(1.0)
        cx, cy = fp.centroid.x, fp.centroid.y
        cells = [(int(cx // 40) + a, int(cy // 40) + b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
        used = {c for cell in cells for g, c in self.assigned.get(cell, []) if g.intersects(near)}
        pick = next((k for k in order if WALLS[k] not in used), order[0])
        self.assigned.setdefault((int(cx // 40), int(cy // 40)), []).append((fp, WALLS[pick]))
        return hexrgb(WALLS[pick])

    # ------------------------------------------------------------------ dormers and chimneys
    def details(self, bid, surfaces, zroof_max, wall_i, roof_i, glass_i, chimney_i, newell):
        """Triangles (UTM xyz, palette index) for dormers on steep roof faces and a chimney near the ridge."""
        out = []
        roofs = []
        for kind, rings in surfaces:
            if kind != "RoofSurface" or len(rings[0]) < 3:
                continue
            r = rings[0]
            n = newell(r)
            if n[2] < 0:
                n = -n
            if n[2] < 0.2 or n[2] > 0.9:  # flat or vertical
                continue
            slope = math.acos(min(1.0, n[2]))
            hz = math.hypot(n[0], n[1])
            d = np.array([n[0] / hz, n[1] / hz])  # downslope, horizontal
            u = -d
            t = np.array([-d[1], d[0]])
            s = r[:, :2] @ t
            q = r[:, :2] @ u
            try:
                poly2 = Polygon(np.column_stack([s, q])).buffer(0)
            except Exception:
                continue
            if poly2.is_empty or poly2.area < 12:
                continue
            roofs.append((poly2, r[0], n, slope, t, u, d))

        def zplane(p0, n, x, y):
            return p0[2] - (n[0] * (x - p0[0]) + n[1] * (y - p0[1])) / n[2]

        def world(t, u, s, q):
            return t * s + u * q

        dormer_house = rnd(bid, "dormer") < 0.75
        for poly2, p0, n, slope, t, u, d in roofs:
            if not dormer_house or not (math.radians(30) <= slope <= math.radians(62)):
                continue
            smin, qmin, smax, qmax = poly2.bounds
            depth = qmax - qmin
            if depth < 3.5 or smax - smin < 3.5:
                continue
            w, h = 1.5, 1.3
            ta, tb = math.tan(slope), math.tan(math.radians(12))
            L = h / (ta - tb)
            qf = qmin + max(1.0, 0.28 * depth)
            if qf + L > qmax - 0.6:
                continue
            span = smax - smin
            k = min(3, int((span - 1.5) // 3.6))
            if k < 1:
                continue
            centres = [smin + span * (i + 1) / (k + 1) for i in range(k)]
            for sc in centres:
                foot = box(sc - w / 2 - 0.5, qf - 0.4, sc + w / 2 + 0.5, qf + L + 0.4)
                if not poly2.contains(foot):
                    continue
                pts = {}
                for name, ss, qq in (("L", sc - w / 2, qf), ("R", sc + w / 2, qf), ("BL", sc - w / 2, qf + L),
                                     ("BR", sc + w / 2, qf + L)):
                    xy = world(t, u, ss, qq)
                    pts[name] = (xy, zplane(p0, n, xy[0], xy[1]))
                zf = pts["L"][1]
                L0 = [*pts["L"][0], zf - 0.25]
                R0 = [*pts["R"][0], zf - 0.25]
                L1 = [*pts["L"][0], zf + h]
                R1 = [*pts["R"][0], zf + h]
                BL = [*pts["BL"][0], pts["BL"][1]]
                BR = [*pts["BR"][0], pts["BR"][1]]
                # small overhang of the dormer roof over the front wall
                ov = np.array([*(d * 0.25), 0.0])
                L1o, R1o = np.array(L1) + ov, np.array(R1) + ov
                quad = lambda a, b, c, e: [a, b, c, a, c, e]
                out.append((np.array(quad(L0, R0, R1, L1) + [L0, L1, BL, R0, R1, BR], dtype=float), wall_i))
                out.append((np.array(quad(L1o, R1o, BR, BL), dtype=float), roof_i))
                # window on the front face
                off = np.array([*(d * 0.04), 0.0])
                wl = world(t, u, sc - 0.45, qf)
                wr = world(t, u, sc + 0.45, qf)
                a = np.array([*wl, zf + 0.25]) + off
                b = np.array([*wr, zf + 0.25]) + off
                c = np.array([*wr, zf + 1.05]) + off
                e = np.array([*wl, zf + 1.05]) + off
                out.append((np.array(quad(a, b, c, e), dtype=float), glass_i))
                self.count["dormers"] += 1

        if roofs and rnd(bid, "chimney") < 0.8:
            poly2, p0, n, slope, t, u, d = max(roofs, key=lambda r: r[0].area)
            smin, qmin, smax, qmax = poly2.bounds
            sc = smin + (smax - smin) * (0.25 + 0.5 * rnd(bid, "cs"))
            qc = qmax - 0.9
            if poly2.contains(box(sc - 0.4, qc - 0.4, sc + 0.4, qc + 0.4)):
                xy = world(t, u, sc, qc)
                z0 = zplane(p0, n, xy[0], xy[1]) - 0.3
                z1 = zroof_max + 0.9
                hw = 0.3
                cs = [world(t, u, sc + a, qc + b) for a, b in ((-hw, -hw), (hw, -hw), (hw, hw), (-hw, hw))]
                tris = []
                for i in range(4):
                    a, b = cs[i], cs[(i + 1) % 4]
                    tris += [[*a, z0], [*b, z0], [*b, z1], [*a, z0], [*b, z1], [*a, z1]]
                tris += [[*cs[0], z1], [*cs[1], z1], [*cs[2], z1], [*cs[0], z1], [*cs[2], z1], [*cs[3], z1]]
                out.append((np.array(tris, dtype=float), chimney_i))
                self.count["chimneys"] += 1
        return out


# ---------------------------------------------------------------------- paving
PAVED = {"residential", "living_street", "pedestrian", "service", "footway", "path", "steps", "unclassified",
         "tertiary", "cycleway"}


def cobbled_way(hw, coords):
    return hw in PAVED and inside(*np.asarray(coords).mean(axis=0))


def cobbled_area(coords):
    return inside(*np.asarray(coords).mean(axis=0))


def paving(img):
    """Replace the COBBLE marker colour by a fine stone pattern (pixel look)."""
    a = np.asarray(img).copy()
    key = np.array(hexrgb(COBBLE), dtype=np.uint8)
    m = np.all(a == key, axis=2)
    if not m.any():
        return img
    h, w = m.shape
    y, x = np.mgrid[0:h, 0:w]
    # stones in staggered rows; each stone gets a tone, joints are the darkest tone
    row = y // 2
    sx = (x + (row % 2)) // 2
    hsh = ((sx * 73856093) ^ (row * 19349663)) & 0xFFFF
    tone = hsh % 3
    joint = ((y % 2) == 1) & (((x + (row % 2)) % 2) == 1)
    tones = np.array(COBBLE_TONES, dtype=np.uint8)
    pat = tones[np.where(joint, 3, tone)]
    a[m] = pat[m]
    from PIL import Image
    return Image.fromarray(a)


# ---------------------------------------------------------------------- Marktplatz
# The Marktplatz (OSM way 23290009) is not one even cobble surface. After the Bavarian orthophoto
# (DOP40, Bayerische Vermessungsverwaltung, CC BY 4.0) and photos of the re-laid paving (granite and
# basalt, old stones re-used): a light field of grey granite cobbles crossed by a diagonal grid of
# darker rows, two dark bands from corner to corner of the field that cross at the Prinz-Albert-Denkmal,
# a dark band all round the field, and a round slab plaza with water jets around the monument.
MARKT = "#bdbab3"  # marker colour of the square in the ground image, replaced by markt_paving()
# corners of the light field (N at the Spitalgasse, E at the Herrngasse, S and W along the Rathaus); the
# bands run from each corner to the monument, a band of MARKT_BAND runs round the field, and beyond it, along
# the house fronts, the paving is light again
MARKT_FIELD = [(640030.5, 5569226.5), (640068.0, 5569213.0), (640047.0, 5569158.0), (640001.7, 5569178.2)]
MARKT_CENTER = (640037.3, 5569197.4)  # Prinz-Albert-Denkmal (OSM node 257040514)
MARKT_BAND = 6.0  # width of the two crossing bands (m)
MARKT_RING = 7.5  # radius of the slab plaza around the monument (m)
MARKT_GRID = 3.4  # spacing of the darker rows in the light field (m)
MARKT_FIELD_TONES = [(198, 195, 188), (205, 202, 195), (191, 188, 181), (201, 199, 193)]
MARKT_ROW = (171, 168, 162)
MARKT_DARK_TONES = [(152, 150, 146), (160, 158, 153), (145, 143, 139), (156, 153, 148)]
MARKT_RING_TONES = [(212, 208, 200), (207, 203, 195)]
MARKT_RING_EDGE = (150, 148, 144)


def _seg_dist(px, py, a, b):
    ax, ay = a
    dx, dy = b[0] - ax, b[1] - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy)


def markt_pattern(e, n, ix, iy):
    """RGB per ground pixel of the Marktplatz. e, n: UTM centres; ix, iy: global pixel indices (stone noise)."""
    T, R, B, L = MARKT_FIELD
    field = shapely.contains_xy(Polygon(MARKT_FIELD), e, n)
    # the bands run from each corner of the field to the monument (the ring hides the slight kink there)
    cx, cy = MARKT_CENTER
    band = np.zeros(e.shape, dtype=bool)
    for corner in MARKT_FIELD:
        band |= _seg_dist(e, n, corner, MARKT_CENTER) < MARKT_BAND / 2
    # rows of darker stones parallel to the two bands, i.e. a grid of slightly skewed squares
    rows = np.zeros(e.shape, dtype=bool)
    for a, b in ((T, B), (L, R)):
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy)
        off = ((e - cx) * -dy + (n - cy) * dx) / ln  # distance across this direction
        rows |= np.mod(off + MARKT_GRID / 2, MARKT_GRID) < 0.5
    r = np.hypot(e - cx, n - cy)
    hsh = ((ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663)) & 0xFFFF
    out = np.array(MARKT_DARK_TONES, dtype=np.uint8)[hsh % 4]
    edge = ~shapely.contains_xy(Polygon(MARKT_FIELD).buffer(MARKT_BAND, join_style="mitre"), e, n)
    out[edge] = np.array(MARKT_FIELD_TONES, dtype=np.uint8)[hsh[edge] % 4]
    light = field & ~band
    out[light] = np.array(MARKT_FIELD_TONES, dtype=np.uint8)[hsh[light] % 4]
    out[light & rows] = MARKT_ROW
    ring = r < MARKT_RING
    out[ring] = np.array(MARKT_RING_TONES, dtype=np.uint8)[hsh[ring] % 2]
    out[(r >= MARKT_RING - 0.55) & ring] = MARKT_RING_EDGE
    out[(np.abs(r - 5.4) < 0.25)] = MARKT_RING_EDGE  # the circle of water jets
    return out


# Albertsplatz (redesigned 2010/11, aerial image DOP40): light granite paving, a grove of eight trees on a
# darker water-bound surface in the middle, and at the east end, towards the Ketschengasse, a square field
# of ground-level fountains with a light frame and a grid of nozzles.
ALBERT = "#bcb9b1"  # marker colour, replaced by albert_pattern()
ALBERT_GROVE = [(639940.0, 5569011.0), (639979.0, 5569010.0), (639976.5, 5568993.5), (639943.0, 5568988.0)]
ALBERT_FOUNTAINS = [(639982.0, 5569005.5), (639991.0, 5569005.5), (639990.5, 5568996.0), (639981.5, 5568996.2)]
ALBERT_GROVE_TONES = [(172, 169, 161), (166, 163, 156), (177, 174, 166), (169, 166, 159)]
ALBERT_WATER_TONES = [(132, 136, 138), (138, 142, 144)]  # the wet stone of the fountain field
ALBERT_NOZZLE = (96, 104, 112)


def albert_pattern(e, n, ix, iy):
    """RGB per ground pixel of the Albertsplatz (see markt_pattern)."""
    hsh = ((ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663)) & 0xFFFF
    out = np.array(MARKT_FIELD_TONES, dtype=np.uint8)[hsh % 4]
    grove = shapely.contains_xy(Polygon(ALBERT_GROVE), e, n)
    out[grove] = np.array(ALBERT_GROVE_TONES, dtype=np.uint8)[hsh[grove] % 4]
    field = Polygon(ALBERT_FOUNTAINS)
    frame = shapely.contains_xy(field, e, n)
    out[frame] = MARKT_RING_TONES[0]
    inner = shapely.contains_xy(field.buffer(-0.8, join_style="mitre"), e, n)
    out[inner] = np.array(ALBERT_WATER_TONES, dtype=np.uint8)[hsh[inner] % 2]
    # nozzles on a 1.8 m grid along the field's edges
    a, b, _, d = (np.array(p) for p in ALBERT_FOUNTAINS)
    u, v = (b - a) / np.linalg.norm(b - a), (d - a) / np.linalg.norm(d - a)
    s, t = (e - a[0]) * u[0] + (n - a[1]) * u[1], (e - a[0]) * v[0] + (n - a[1]) * v[1]
    nz = inner & (np.abs(np.mod(s - 0.9, 1.8) - 0.9) < 0.3) & (np.abs(np.mod(t - 0.9, 1.8) - 0.9) < 0.3)
    out[nz] = ALBERT_NOZZLE
    return out


SQUARES = {"Markt": (MARKT, markt_pattern), "Albertsplatz": (ALBERT, albert_pattern)}


def markt_paving(img, big, e0, n0, size_m):
    """Replace the marker colours of the squares with their own paving (SQUARES; judged on the supersampled
    image `big`)."""
    from PIL import Image
    a = None
    ps = size_m / img.size[0]
    for colour, pattern in SQUARES.values():
        key = np.array(hexrgb(colour), dtype=np.uint8)
        cov = Image.fromarray((np.all(np.asarray(big) == key, axis=2) * 255).astype(np.uint8))
        cov = np.asarray(cov.resize(img.size, Image.Resampling.BOX)) >= 128
        if not cov.any():
            continue
        if a is None:
            a = np.asarray(img).copy()
        rr, cc = np.nonzero(cov)
        e = e0 + (cc + 0.5) * ps
        n = n0 + size_m - (rr + 0.5) * ps
        a[rr, cc] = pattern(e, n, np.floor(e / ps), np.floor(n / ps))
    return img if a is None else Image.fromarray(a)
