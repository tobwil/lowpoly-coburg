"""Landmarks: colours taken from reference photos, extra low-poly details on top of the LoD2 shells,
and the labels shown in the map.

Reference photos (Wikimedia Commons): Coburg-Schloß_Ehrenburg.jpg, Coburg-Rathaus-2020.jpg (Störfix,
CC BY-SA 3.0 DE), Coburg-Stadthaus.jpg (Guido Radig, CC BY 3.0), Coburg-Stadthaus1.jpg,
Coburg-Marktplatz-Brunnen.jpg, Coburg-Marktplatz-Brunnen-W.jpg, Coburg-Bahnhof1.jpg,
Morizkirche_Coburg_20180820_01.jpg, Moritzkirche_Coburg_Luftbild-20240811-RM-164447.jpg. Only used to
pick colours and proportions; nothing from the photos ends up in the map. Heights from Wikipedia
(St. Moriz: north tower 72 m, south tower 42 m).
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
    # neo-gothic front on the Schlossplatz: pinnacles on the pavilion corners and along the square,
    # main tower with a slate welsche Haube and lantern (LoD2 has a plain pyramid there)
    {"key": "ehrenburg", "label": "Schloss Ehrenburg", "osm": ("relation", 5541544),
     "wall": "#e4dac3", "roof": "#5a5e66", "caps": [{"at": (640226.7, 5569169.8), "style": "welsch"}]},
    # grey-beige sandstone, orange tile roofs; both west towers are rebuilt above the square shafts
    # (towers: approximate UTM centre, height from Wikipedia), see details_moriz
    {"key": "moriz", "label": "St. Moriz", "osm": ("way", 368306188),
     "wall": "#b5a991", "roof": "#b05a3e",
     "towers": [{"at": (640135.8, 5569090.2), "height": 72.0}, {"at": (640133.7, 5569072.0), "height": 42.0}]},
    {"key": "rathaus", "label": "Rathaus", "osm": ("way", 359569707),
     "wall": "#d3dae4", "roof": "#7a4a3d"},
    {"key": "stadthaus", "label": "Stadthaus", "osm": ("way", 39224062),
     "wall": "#f1ede6", "roof": "#43464d"},
    # Veste (Veste_Coburg_Luftbild-20240811-RM-163947.jpg): weathered grey-beige sandstone, red-brown tile
    # roofs, slate roof on the Fürstenbau, slate onion on the round Blauer Turm (LoD2: a low dome)
    {"key": "veste", "label": "Veste Coburg", "osm": ("way", 28077969), "wall": "#c8bca2", "roof": "#9c4d38",
     "roof_at": [((641230.0, 5569821.0), "#4f535b")],
     "caps": [{"at": (641107.0, 5569850.0), "style": "onion_plain"}]},
    # city gate towers: square shaft with a pointed-arch passage, (chamfered) octagonal clock storey,
    # slate "welsche Haube", open lantern, small cap and gilded ball. The LoD2 shell above the shaft is
    # replaced by a cleaner low-poly version measured from that shell (see details_gate).
    {"key": "spitaltor", "label": "Spitaltor", "osm": ("way", 23262611), "wall": "#b9a891", "roof": "#4c4f57",
     "gate": {"arch_w": 3.6, "arch_h": 5.4, "pointed": True, "clock": "drum", "windows": 4, "slits": 0,
              "split": (0.28, 0.74, 0.91), "haube": "welsch"}},
    {"key": "judentor", "label": "Judentor", "osm": ("way", 23397411), "wall": "#cdbb9c", "roof": "#4c4f57",
     "gate": {"arch_w": 3.1, "arch_h": 4.3, "pointed": True, "clock": "dormer", "windows": 0, "slits": 0,
              "storey_windows": 2, "split": (0.0, 0.5, 0.78), "haube": "judentor", "lantern": "open"}},
    {"key": "ketschentor", "label": "Ketschentor", "osm": ("way", 23707203), "wall": "#b3a18b", "roof": "#4c4f57",
     "gate": {"arch_w": 3.4, "arch_h": 4.8, "pointed": False, "clock": "drum", "windows": 0, "slits": 2,
              "split": (0.41, 0.71, 0.88), "haube": "dome"}},
    # station building (1911-23, "late-baroque palace" style): light sandstone render, grey roofs
    {"key": "bahnhof", "label": None, "osm": ("way", 48659538), "wall": "#d9d1be", "roof": "#76726c"},
    # neo-gothic castle: light walls, slate roofs, square clock tower with a tall onion dome and lantern
    {"key": "callenberg", "label": "Schloss Callenberg", "osm": ("node", 5362979095), "wall": "#ece7dc",
     "roof": "#50545c", "caps": [{"at": (636996.3, 5571301.8), "style": "onion"}]},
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
        self.surfaces = surfaces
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


def shell_front(sh, toward=MARKT):
    """Front of the LoD2 shell (not the OSM outline, which can be larger): corners a, b of the edge of
    the shell's minimum rectangle that is closest to `toward`, unit u (a -> b), outward normal."""
    low = sh.wall_pts[sh.wall_pts[:, 2] < sh.ground + 1.5]
    hull = shapely.MultiPoint(low[:, :2]).convex_hull
    rect = np.array(hull.minimum_rotated_rectangle.exterior.coords)[:-1]
    c = np.array(hull.centroid.coords[0])
    best = None
    for k in range(4):
        a, b = rect[k], rect[(k + 1) % 4]
        d = math.hypot(*((a + b) / 2 - np.asarray(toward)))
        if best is None or d < best[0]:
            best = (d, a, b)
    _, a, b = best
    u = (b - a) / np.linalg.norm(b - a)
    nrm = np.array([u[1], -u[0]])
    if np.dot((a + b) / 2 - c, nrm) < 0:
        nrm = -nrm
    return a, b, u, nrm


def welsch_cap(out, x, y, r, z, h, n=8, rot=math.pi / 8):
    """Small slate "welsche Haube": flared foot, belly, waist, knob, then a needle spire. Returns the tip."""
    lathe(out, x, y, [(r * 1.12, z), (r * 1.08, z + h * 0.12), (r * 0.8, z + h * 0.3), (r * 0.36, z + h * 0.44),
                      (r * 0.42, z + h * 0.52), (r * 0.2, z + h * 0.62), (0.0, z + h)], n, rot)
    return z + h


def erker(parts, x, y, z0, z1, r, body_col, face, cap_h=None, support=None, storeys=2):
    """Polygonal oriel (Coburger Erker): corbel, storeys with light cornices and windows facing out
    (`face`: outward unit vector), slate welsche Haube with a needle spire and a gilded ball."""
    _, body = parts(body_col)
    _, trim = parts("#ece4d2")
    _, slate = parts(SLATE)
    _, dark = parts("#2b2c30")
    _, gold = parts("#d4ad4c")
    n, rot = 8, math.pi / 8
    ring = ngon(x, y, r, n, rot)
    prism(body, ring, z0, z1, cap=False)
    lathe(body, x, y, [(0.35, z0 - 2.4), (r * 0.8, z0 - 0.9), (r * 1.06, z0)], n, rot)  # corbel
    if support is not None:  # column down to the street
        prism(body, ngon(x, y, 0.38, 8), support - 1.0, z0 - 2.3, cap=False)
    h = (z1 - z0) / storeys
    for k in range(storeys + 1):  # cornices
        zc = z0 + k * h
        lathe(trim, x, y, [(r * 1.0, zc - 0.25), (r * 1.08, zc - 0.25), (r * 1.08, zc + 0.05), (r * 1.0, zc + 0.05)], n, rot)
    for k in range(n):  # windows on the faces that look away from the wall
        a, b = np.array(ring[k]), np.array(ring[(k + 1) % n])
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        if np.dot(nrm, face) < -0.1:
            continue
        w = np.linalg.norm(b - a)
        for j in range(storeys):
            zb = z0 + j * h + h * 0.28
            _face_quad(dark, (a + b) / 2, u, w * 0.28, zb, zb + h * 0.5, 0.05, nrm)
    tip = welsch_cap(slate, x, y, r, z1 + 0.05, cap_h or r * 3.2)
    lathe(gold, x, y, [(0.05, tip - 0.6), (0.22, tip - 0.35), (0.05, tip - 0.1)], 6)


def corner_erker_pos(corner, inward, nrm, r):
    """Oriel set diagonally on a building corner: about three quarters stand out of the walls."""
    return corner + nrm * r * 0.4 - inward * r * 0.1


# --------------------------------------------------------------------------- detail generators
def details_ehrenburg(fp, sh, parts):
    """Schlossplatz front (Coburg-Schloß-Ehrenburg.jpg): pinnacles on the corners of the outer walls and
    a row of small ones along the eaves facing the square (north), not around the courtyard; the main
    tower gets its welsche Haube with lantern instead of the LoD2 pyramid."""
    stone, out_s = parts("wall")
    ring = np.array(fp.exterior.coords)[:-1]
    ring = np.array(Polygon(ring).simplify(0.8).exterior.coords)[:-1] if len(ring) > 4 else ring
    ring = _ccw(ring)
    n = len(ring)
    tops = [sh.wall_top_near(x, y) or sh.eave for x, y in ring]
    for k in range(n):
        p0, p1 = ring[k], ring[(k + 1) % n]
        pinnacle(out_s, p0[0], p0[1], tops[k], 1.25)
        d = p1 - p0
        L = float(np.linalg.norm(d))
        if L < 1e-6 or -d[0] / L < 0.7:  # CCW ring: an edge running west faces north (the Schlossplatz)
            continue
        steps = int(L // 5.5)
        for s_ in range(1, steps):
            f = s_ / steps
            x, y = p0 + d * f
            z = sh.wall_top_near(x, y, 2.5) or (tops[k] * (1 - f) + tops[(k + 1) % n] * f)
            pinnacle(out_s, x, y, z, 0.6)
    lm = next(x for x in LANDMARKS if x["key"] == "ehrenburg")
    for t in cap_tops(lm, sh.surfaces):
        for x, y in np.array(t["poly"].simplify(1.0).exterior.coords)[:-1]:
            pinnacle(out_s, x, y, t["z"], 1.0)
        tower_haube(parts, t["poly"], t["z"], t["style"])


def details_rathaus(fp, sh, parts):
    """Rococo market front (Coburg-Rathaus-2020.jpg): pediment with gilded relief and clock over the
    centre bays, the red "Coburger Erker" on the east corner, open lantern with a copper bell on the roof."""
    a, b, u, nrm = shell_front(sh)
    L = float(np.linalg.norm(b - a))
    eave = facade_eave(sh, a, b, u)
    # --- Coburger Erker: east corner, from the first floor to just above the eaves
    east, west = (a, b) if a[0] > b[0] else (b, a)
    inward = (west - east) / np.linalg.norm(west - east)
    r = 1.7
    pos = corner_erker_pos(east, inward, nrm, r)
    erker(parts, pos[0], pos[1], sh.ground + 4.2, eave + 1.2, r, "#c45a3c", nrm, cap_h=6.0, storeys=3)
    # --- pediment over the centre bays (photo: about a third of the front, height 0.33 of its base)
    _, cream = parts("#efe6cf")
    _, gold = parts("#cfa64a")
    _, roof = parts("#7a4a3d")
    _, white = parts("#f4f1ea")
    _, dark = parts("#2b2c30")
    mid = (a + b) / 2
    W = L * 0.34
    H = W * 0.33
    o = mid + nrm * 0.25
    pl, pr, top = o - u * W / 2, o + u * W / 2, (*o, eave + H)
    zb = eave - 0.3
    _tri(cream, (*pl, zb), (*pr, zb), top)
    _tri(cream, (*pr, zb), (*pl, zb), top)
    ins = o + nrm * 0.06
    _tri(gold, (*(ins - u * W * 0.36), zb + 0.55), (*(ins + u * W * 0.36), zb + 0.55), (*ins, eave + H * 0.8))
    back = -nrm * 6.0
    for p0 in (pl, pr):  # two roof planes running back into the main roof
        q0 = p0 + back
        _tri(roof, (*(p0 + nrm * 0.25), zb), top, (*(o + back), eave + H))
        _tri(roof, (*(p0 + nrm * 0.25), zb), (*(o + back), eave + H), (*q0, zb))
        _tri(roof, (*(o + back), eave + H), top, (*(p0 + nrm * 0.25), zb))
        _tri(roof, (*q0, zb), (*(o + back), eave + H), (*(p0 + nrm * 0.25), zb))
    zc, rc = eave + H * 0.36, H * 0.2
    pts = [(*(o + nrm * 0.1 + u * rc * math.cos(t)), zc + rc * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
    for j in range(8):
        _tri(white, (*(o + nrm * 0.1), zc), pts[j], pts[(j + 1) % 8])
    _face_quad(dark, o + nrm * 0.13, u, 0.06, zc, zc + rc * 0.75, 0.0, nrm)
    _face_quad(dark, o + nrm * 0.13 + u * rc * 0.28, u, rc * 0.28, zc - 0.05, zc + 0.05, 0.0, nrm)
    # --- roof turret (Dachreiter): the LoD2 shell has its body; light open lantern + copper bell + spire
    _, light = parts("#e6e3dc")
    _, copper = parts(COPPER)
    top_pts = sh.roof_pts[sh.roof_pts[:, 2] > sh.top - 0.5]
    cx, cy = top_pts[:, 0].mean(), top_pts[:, 1].mean()
    hull = shapely.MultiPoint(top_pts[:, :2]).convex_hull
    rr = min(2.0, max(1.2, math.sqrt(max(hull.area, 1.0)) / 2)) if hull.geom_type == "Polygon" else 1.7
    z = sh.top
    if hull.geom_type != "Polygon" or hull.area > 40:  # no turret in the shell: add a base
        prism(dark, ngon(cx, cy, 1.9, 4, math.atan2(u[1], u[0]) + math.pi / 4), z - 1.5, z + 1.2, cap=True)
        z += 1.2
    n, rot = 8, math.pi / 8
    lring = ngon(cx, cy, rr * 0.85, n, rot)
    prism(light, lring, z, z + 3.0, cap=False)
    for k in range(n):
        p0, p1 = np.array(lring[k]), np.array(lring[(k + 1) % n])
        uu = (p1 - p0) / np.linalg.norm(p1 - p0)
        _arch(dark, (p0 + p1) / 2, uu, np.array([uu[1], -uu[0]]), np.linalg.norm(p1 - p0) * 0.55, 2.1, z + 0.5, 0.05, pointed=False, k=2)
    lathe(light, cx, cy, [(rr * 0.95, z + 3.0), (rr * 0.95, z + 3.3)], n, rot)
    lathe(copper, cx, cy, [(rr * 0.95, z + 3.3), (rr * 0.92, z + 4.2), (rr * 0.45, z + 5.2), (rr * 0.25, z + 5.6)], n, rot)
    prism(light, ngon(cx, cy, rr * 0.25, n, rot), z + 5.6, z + 6.4, cap=False)
    lathe(copper, cx, cy, [(rr * 0.32, z + 6.4), (0.0, z + 8.6)], n, rot)


def details_stadthaus(fp, sh, parts):
    """White front with red trim (Coburg-Stadthaus1.jpg): the LoD2 shell has the three gabled dormers.
    Adds the two red corner oriels (the east one on a column) with slate hauben, and pinnacles on the
    gable tops."""
    a, b, u, nrm = shell_front(sh)
    eave = facade_eave(sh, a, b, u)
    east, west = (a, b) if a[0] > b[0] else (b, a)
    for corner, other in ((east, west), (west, east)):
        inward = (other - corner) / np.linalg.norm(other - corner)
        pos = corner_erker_pos(corner, inward, nrm, 1.9)
        erker(parts, pos[0], pos[1], sh.ground + 4.4, eave + 0.2, 1.9, "#b8452f", nrm, cap_h=6.2,
              support=sh.ground if corner is east else None, storeys=2)
    # pinnacles on the gable tops of the dormers (roof apexes close to the front)
    _, red = parts("#b8452f")
    rel = sh.roof_pts[:, :2] - a
    near = sh.roof_pts[(np.abs(rel @ nrm) < 3.5) & (sh.roof_pts[:, 2] > eave + 4.0)]
    L = float(np.linalg.norm(b - a))
    apex = {}
    for p in near:
        k = int(((p[:2] - a) @ u) // 3.0)
        if 0 < (p[:2] - a) @ u < L and (k not in apex or p[2] > apex[k][2]):
            apex[k] = p
    for k, p in apex.items():
        if (k - 1 in apex and apex[k - 1][2] > p[2]) or (k + 1 in apex and apex[k + 1][2] > p[2]):
            continue  # not a local top
        pinnacle(red, p[0], p[1], p[2], 0.55)


# --------------------------------------------------------------------------- city gates
def shaft_top(surfaces):
    """Height of the flat platform on top of a gate's square shaft (the largest horizontal roof
    polygon with something built above it), or None. Everything above is rebuilt by details_gate."""
    best = None
    for kind, rings in surfaces:
        r = rings[0]
        if kind != "RoofSurface" or len(r) < 3 or np.ptp(r[:, 2]) > 0.15:
            continue
        a = Polygon(r[:, :2]).area
        if a > 20 and (best is None or a > best[0]):
            best = (a, float(r[:, 2].mean()))
    if best is None:
        return None
    zmax = max(float(r[0][:, 2].max()) for _, r in surfaces)
    return best[1] if zmax > best[1] + 3 else None


def lathe_ring(out, ring, c, profile):
    """Like lathe, but every level is the (CCW) ring scaled about c: keeps chamfered-square plans."""
    ring = np.asarray(ring, dtype=np.float64)
    c = np.asarray(c, dtype=np.float64)
    n = len(ring)
    for (s0, z0), (s1, z1) in zip(profile[:-1], profile[1:]):
        a = c + (ring - c) * max(s0, 1e-3)
        b = c + (ring - c) * max(s1, 1e-3)
        for k in range(n):
            p0, p1 = a[k], a[(k + 1) % n]
            q0, q1 = b[k], b[(k + 1) % n]
            _tri(out, (*p0, z0), (*p1, z0), (*q1, z1))
            if s1 > 1e-3:
                _tri(out, (*p0, z0), (*q1, z1), (*q0, z1))


def _ccw(ring):
    ring = np.asarray(ring, dtype=np.float64)
    return ring if Polygon(ring).exterior.is_ccw else ring[::-1]


def _hull(pts):
    h = shapely.MultiPoint(pts[:, :2]).convex_hull
    return h if h.geom_type == "Polygon" else None


def passage_axis(fp):
    """Unit vector of the street that runs through the gate (OSM highway crossing the footprint)."""
    from shapely.geometry import LineString
    nodes, ways, rels, utm = load_osm()
    best = None
    for nds, tags in ways.values():
        if "highway" not in tags:
            continue
        c = way_coords(utm, nds)
        if c is None or len(c) < 2:
            continue
        line = LineString(c)
        if not line.intersects(fp):
            continue
        seg = line.intersection(fp.buffer(3.0))
        L = seg.length
        if L > 0 and (best is None or L > best[0]):
            g = np.array(seg.coords if seg.geom_type == "LineString" else max(seg.geoms, key=lambda q: q.length).coords)
            best = (L, g[-1] - g[0])
    if best is None:
        rect = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:-1]
        d = rect[1] - rect[0]
    else:
        d = best[1]
    return d / np.linalg.norm(d)


def _face_quad(out, c, u, half_w, z0, z1, off_n, nrm):
    """Flat quad in the facade plane: centred at c (on the wall), width along u, raised off_n along nrm."""
    o = np.asarray(c) + nrm * off_n
    a, b = o - u * half_w, o + u * half_w
    _tri(out, (*a, z0), (*b, z0), (*b, z1))
    _tri(out, (*a, z0), (*b, z1), (*a, z1))


def _arch(out, c, u, nrm, w, h, z0, off, pointed=True, k=4):
    """Filled (pointed) arch outline in a facade plane: straight jambs, then arcs to the apex."""
    o = np.asarray(c) + nrm * off
    spring = z0 + h - (w * 0.62 if pointed else w * 0.5)
    pts = [(-w / 2, z0), (w / 2, z0), (w / 2, spring)]
    R = w * 0.75 if pointed else w / 2
    for j in range(1, k + 1):  # right arc: centre at (-(R - w/2), spring) for a pointed arch
        t = j / k
        if pointed:
            ang = math.acos((w / 2 + (R - w / 2)) / R) * (1 - t) + math.acos((R - w / 2) / R) * t
            x, z = -(R - w / 2) + R * math.cos(ang), spring + R * math.sin(ang)
        else:
            ang = math.pi / 2 * t
            x, z = (w / 2) * math.cos(ang), spring + (w / 2) * math.sin(ang)
        pts.append((x, min(z, z0 + h)))
    left = [(-x, z) for x, z in reversed(pts[2:-1])]
    pts = pts + left + [(-w / 2, spring)]
    cx_, cz_ = 0.0, (z0 + spring) / 2
    n = len(pts)
    for j in range(n):
        (x0, z0_), (x1, z1_) = pts[j], pts[(j + 1) % n]
        p0, p1 = o + u * x0, o + u * x1
        _tri(out, (*(o + u * cx_), cz_), (*p0, z0_), (*p1, z1_))


def details_gate(fp, sh, parts, key):
    cfg = next(lm for lm in LANDMARKS if lm["key"] == key)["gate"]
    _, wall = parts("wall")
    _, stone = parts("#d8ccb4")          # cornices, arch surround (lighter dressed sandstone)
    _, slate = parts("#4f535b")
    _, dark = parts("#26272b")
    _, white = parts("#f4f1ea")
    _, gold = parts("#d4ad4c")
    zs = shaft_top(sh.surfaces)
    if zs is None:
        return
    wp = sh.wall_pts
    # --- measure the LoD2 shell: shaft, clock storey ("drum"), lantern, top
    # shaft corners: tops of the walls that end at the platform (attached wings are lower)
    sw_ = [r[0] for k, r in sh.surfaces if k == "WallSurface" and abs(r[0][:, 2].max() - zs) < 0.4
           and r[0][:, 2].min() < zs - 3]
    shaft = _hull(np.vstack(sw_)) if sw_ else None
    upper = [r[0] for k, r in sh.surfaces if k == "WallSurface" and r[0][:, 2].min() > zs - 0.3]
    if shaft is None or not upper:
        return
    drum_w = [r for r in upper if r[:, 2].min() < zs + 0.5]
    lant_w = [r for r in upper if r[:, 2].min() >= zs + 0.5]
    c = np.array(shaft.centroid.coords[0])
    top = sh.top
    if drum_w:
        dpts = np.vstack(drum_w)
        drum = _hull(dpts)
        zd1 = float(dpts[:, 2].max())
    else:
        drum, zd1 = None, zs
    if lant_w:
        lpts = np.vstack(lant_w)
        zl0, zl1 = float(lpts[:, 2].min()), float(lpts[:, 2].max())
        lr = max(0.9, min(2.2, math.sqrt(_hull(lpts).area / 2.83) if _hull(lpts) is not None else 1.4))
        lc = lpts[:, :2].mean(axis=0)
    else:
        zl0 = zd1 + 3.0
        zl1, lr, lc = zl0 + 3.0, 1.4, c
    if drum is None or drum.area < 4:
        drum = shaft.buffer(-0.6, join_style=2)
    drum_ring = _ccw(np.array(drum.simplify(0.3).exterior.coords)[:-1])
    # The LoD2 shell gets the overall height right but splits the top oddly (its "lantern" walls
    # include the neck of the Haube). Heights above the platform follow the reference photos instead
    # ("split": tops of clock storey, Haube and lantern as fractions of platform-to-cap), e.g.
    # Ketschentor (south side): clock storey 41 %, Haube 30 %, lantern 17 %, cap 12 %.
    span = top - zs
    f1, f2, f3 = cfg["split"]
    zd1, zl0, zl1 = zs + span * f1, zs + span * f2, zs + span * f3
    haube_z0 = zd1
    c_d = np.array(Polygon(drum_ring).centroid.coords[0])
    lc = c_d
    lr = max(0.9, math.sqrt(Polygon(drum_ring).area) / 2 * 0.43)

    # --- shaft: cornice at the platform, arch passage on both street faces, windows / slits
    srect = np.array(shaft.minimum_rotated_rectangle.exterior.coords)[:-1]
    d = passage_axis(fp)
    faces = []
    for k in range(4):
        a, b = srect[k], srect[(k + 1) % 4]
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        mid = (a + b) / 2
        if np.dot(mid - c, nrm) < 0:
            nrm = -nrm
        near = wp[np.hypot(wp[:, 0] - mid[0], wp[:, 1] - mid[1]) < 3.0]
        g = float(near[:, 2].min()) if len(near) else sh.ground
        faces.append((mid, u, nrm, float(np.linalg.norm(b - a)), g))
    lathe_ring(stone, _ccw(srect), c, [(1.0, zs - 0.9), (1.07, zs - 0.5), (1.07, zs), (1.0, zs)])
    for mid, u, nrm, L, g in faces:
        street = abs(np.dot(nrm, d)) > 0.7
        if street:
            _arch(stone, mid, u, nrm, cfg["arch_w"] + 0.9, cfg["arch_h"] + 0.5, g, 0.04, cfg["pointed"])
            _arch(dark, mid, u, nrm, cfg["arch_w"], cfg["arch_h"], g, 0.08, cfg["pointed"])
            for j in range(cfg["slits"]):
                z = g + cfg["arch_h"] + 3.5 + j * 4.0
                _face_quad(dark, mid, u, 0.16, z, z + 1.3, 0.06, nrm)
            n_win = cfg["windows"] if np.dot(nrm, np.array([0.0, -1.0])) > 0.5 else min(cfg["windows"], 3)
            z_lo = g + cfg["arch_h"] + 2.0
            for j in range(n_win):
                z = z_lo + (zs - 2.0 - z_lo) * (j + 0.5) / n_win - 0.7
                _face_quad(dark, mid, u, 0.45, z, z + 1.4, 0.06, nrm)
        if cfg.get("storey_windows"):  # Judentor: two windows per side in the top storey
            for x in (-L * 0.22, L * 0.22):
                _face_quad(dark, mid + u * x, u, 0.45, zs - 3.4, zs - 2.0, 0.06, nrm)
            if street and np.dot(nrm, -d) > 0.7:  # pointed window above the passage (town side)
                _arch(dark, mid, u, nrm, 0.9, 2.2, g + cfg["arch_h"] + 2.6, 0.06, True, k=2)

    # --- clock storey (Spitaltor, Ketschentor): drum walls with a cornice and clocks to the street
    if cfg["clock"] == "drum":
        prism(wall, drum_ring, zs, zd1, cap=False)
        lathe_ring(stone, drum_ring, c, [(1.0, zd1 - 0.5), (1.08, zd1 - 0.2), (1.08, zd1 + 0.15), (1.0, zd1 + 0.15)])
        zc = zs + (zd1 - zs) * 0.55
        rclk = min(1.1, (zd1 - zs) * 0.28)
        for sgn in (1, -1):
            # the drum face whose outward normal is closest to the street axis
            best = None
            n = len(drum_ring)
            for k in range(n):
                a, b = drum_ring[k], drum_ring[(k + 1) % n]
                u = (b - a) / np.linalg.norm(b - a)
                nrm = np.array([u[1], -u[0]])
                score = np.dot(nrm, d * sgn)
                if best is None or score > best[0]:
                    best = (score, (a + b) / 2, u, nrm)
            _, mid, u, nrm = best
            pts3 = [(*(mid + nrm * 0.07 + u * rclk * math.cos(2 * math.pi * j / 8 + math.pi / 8)),
                     zc + rclk * math.sin(2 * math.pi * j / 8 + math.pi / 8)) for j in range(8)]
            ctr = (*(mid + nrm * 0.07), zc)
            for j in range(8):
                _tri(white, ctr, pts3[j], pts3[(j + 1) % 8])
            hand = mid + nrm * 0.1
            _face_quad(dark, hand, u, 0.08, zc, zc + rclk * 0.8, 0.0, nrm)
            _face_quad(dark, hand + u * rclk * 0.3, u, rclk * 0.3, zc - 0.06, zc + 0.06, 0.0, nrm)
        # side windows of the clock storey
        for sgn in (1, -1):
            perp = np.array([-d[1], d[0]]) * sgn
            best = max(((np.dot(np.array([(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k])[1],
                                         -(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k])[0]]) /
                                np.linalg.norm(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k]), perp), k)
                         for k in range(len(drum_ring))))
            k = best[1]
            a, b = drum_ring[k], drum_ring[(k + 1) % len(drum_ring)]
            u = (b - a) / np.linalg.norm(b - a)
            _face_quad(dark, (a + b) / 2, u, 0.4, zc - 0.9, zc + 0.9, 0.06, np.array([u[1], -u[0]]))

    # --- welsche Haube: flared foot, convex belly, concave waist up to the lantern
    hz = zl0 - haube_z0
    lr_s = lr / max(math.sqrt(Polygon(drum_ring).area) / 2, 0.5)  # lantern radius as ring scale
    lo = max(lr_s, 0.28)
    if cfg["haube"] == "welsch":  # flared foot over the cornice, belly, pinched neck, small flare
        prof = [(1.14, haube_z0 + 0.1), (1.04, haube_z0 + hz * 0.1), (1.06, haube_z0 + hz * 0.3),
                (0.92, haube_z0 + hz * 0.5), (0.62, haube_z0 + hz * 0.68), (lo * 1.05, haube_z0 + hz * 0.82),
                (lo * 1.3, haube_z0 + hz * 0.9), (lo * 1.1, zl0)]
    elif cfg["haube"] == "judentor":  # broad belly flush with the shaft, long neck to the lantern
        s0 = max(math.sqrt(Polygon(_ccw(srect)).area) / max(math.sqrt(Polygon(drum_ring).area), 0.5), 1.0)
        prof = [(s0 * 0.97, haube_z0 + 0.1), (s0 * 1.0, haube_z0 + hz * 0.2), (s0 * 0.98, haube_z0 + hz * 0.4),
                (s0 * 0.8, haube_z0 + hz * 0.62), (lo * 1.4, haube_z0 + hz * 0.82), (lo * 1.05, zl0)]
    else:  # Ketschentor: steep sides rounding over into a dome
        prof = [(1.03, haube_z0 + 0.15), (1.03, haube_z0 + hz * 0.25), (0.96, haube_z0 + hz * 0.55),
                (0.74, haube_z0 + hz * 0.8), (lo * 1.25, haube_z0 + hz * 0.93), (lo, zl0)]
    lathe_ring(slate, drum_ring, c_d, prof)
    if cfg["clock"] == "dormer":  # Judentor: curved clock gable (Uhrengaube) on both street sides
        _, red = parts("#b8432f")
        half = math.sqrt(Polygon(_ccw(srect)).area) / 2
        for side in (d, -d):
            nrm = side
            u = np.array([-nrm[1], nrm[0]])
            base = c_d + nrm * (half + 0.3)
            w = half * 0.52
            ztop = haube_z0 + hz * 0.62
            obox(wall, base, u, nrm, w, -1.8, 0.0, haube_z0 + 0.1, ztop, top=False)
            # pointed, slightly swept gable roof over the clock
            a0, b0_ = base - u * (w / 2 + 0.15), base + u * (w / 2 + 0.15)
            apex = base + nrm * 0.05
            for p0, p1 in ((a0, apex), (apex, b0_)):
                _tri(slate, (*(p0 + nrm * 0.12), ztop), (*(p1 + nrm * 0.12), ztop + (1.5 if p1 is apex else 0)),
                     (*(p1 - nrm * 1.3), ztop + (1.5 if p1 is apex else 0)))
                _tri(slate, (*(p0 + nrm * 0.12), ztop + (1.5 if p0 is apex else 0)), (*(p1 + nrm * 0.12), ztop + (1.5 if p1 is apex else 0)),
                     (*(p0 - nrm * 1.3), ztop + (1.5 if p0 is apex else 0)))
            zc = haube_z0 + hz * 0.36
            rclk = min(w * 0.42, 0.85)
            for col, rr, off in ((white, rclk, 0.04), (red, rclk * 0.6, 0.07)):
                pts3 = [(*(base + nrm * off + u * rr * math.cos(2 * math.pi * q / 8)), zc + rr * math.sin(2 * math.pi * q / 8))
                        for q in range(8)]
                for q in range(8):
                    _tri(col, (*(base + nrm * off), zc), pts3[q], pts3[(q + 1) % 8])
            _face_quad(dark, base + nrm * 0.1, u, 0.06, zc, zc + rclk * 0.75, 0.0, nrm)

    # --- lantern: dark core, light posts, cornice; then a small curved cap and the gilded ball
    n = 8
    rot = math.pi / 8
    # slate-clad lantern with tall arched openings
    lring = ngon(lc[0], lc[1], lr, n, rot)
    if cfg.get("lantern") == "open":  # Judentor: open belfry, light posts around a dark core
        _, post = parts("#9fb0a8")
        prism(dark, ngon(lc[0], lc[1], lr * 0.8, n, rot), zl0, zl1, cap=False)
        for k in range(n):
            a = rot + 2 * math.pi * k / n
            prism(post, ngon(lc[0] + lr * math.cos(a), lc[1] + lr * math.sin(a), 0.2, 4, math.pi / 4), zl0, zl1, cap=False)
        lring = []
    else:
        prism(slate, lring, zl0, zl1, cap=False)
    for k in range(len(lring)):
        a, b = np.array(lring[k]), np.array(lring[(k + 1) % n])
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        h = zl1 - zl0
        _arch(dark, (a + b) / 2, u, nrm, np.linalg.norm(b - a) * 0.55, h * 0.72, zl0 + h * 0.12, 0.05, pointed=False, k=2)
    lathe(slate, lc[0], lc[1], [(lr * 1.12, zl1), (lr * 1.12, zl1 + 0.25)], n, rot)  # lantern eave
    z0 = zl1 + 0.25
    capz = max(top - z0, 1.0)
    lathe(slate, lc[0], lc[1], [(lr * 1.12, z0), (lr * 0.95, z0 + capz * 0.35), (lr * 0.55, z0 + capz * 0.7),
                                (0.15, z0 + capz)], n, rot)
    zt = z0 + capz
    lathe(gold, lc[0], lc[1], [(0.1, zt), (0.1, zt + 0.5), (0.48, zt + 0.85), (0.48, zt + 1.15), (0.1, zt + 1.5),
                               (0.06, zt + 1.5), (0.0, zt + 3.0)], 6)

# --------------------------------------------------------------------------- St. Moriz
def tower_shafts(lm, surfaces):
    """Square west towers of a church: for each configured tower the shaft outline and the height where
    the LoD2 shaft walls end. Everything above is rebuilt (see details_moriz)."""
    out = []
    walls = [r[0] for k, r in surfaces if k == "WallSurface"]
    if not walls:
        return out
    ground = min(float(w[:, 2].min()) for w in walls)
    for t in lm.get("towers", []):
        x, y = t["at"]
        # walls standing on the ground within ~7 m of the tower centre: the shaft
        shaft = [w for w in walls if w[:, 2].min() < ground + 3 and np.hypot(*(w[:, :2].mean(axis=0) - (x, y))) < 6.0
                 and np.ptp(w[:, 2]) > 20]
        if not shaft:
            continue
        zt = float(max(w[:, 2].max() for w in shaft))
        # outline at that height: shaft wall tops plus the roof edges (flat platform or foot of the roof)
        pts = np.vstack(shaft + [r[0] for k, r in surfaces if k == "RoofSurface"])
        top = pts[(np.abs(pts[:, 2] - zt) < 0.5) & (np.hypot(pts[:, 0] - x, pts[:, 1] - y) < 8.0)]
        hull = _hull(top) if len(top) >= 3 else None
        if hull is None or hull.area < 25:
            continue
        out.append({"poly": hull, "z": zt, "ground": ground, "height": t["height"]})
    return out


def roof_override(lm, ground_rings):
    """Roof colour for one LoD2 building of a landmark when a configured point lies inside it."""
    for (x, y), col in lm.get("roof_at", []):
        for g in ground_rings:
            if len(g) >= 3 and Polygon(g[:, :2]).buffer(0).contains(Point(x, y)):
                return hexrgb(col)
    return None


def cap_tops(lm, surfaces):
    """Tower tops whose LoD2 roof (a plain pyramid) is replaced by a proper Haube: outline and height
    of the tower walls near the configured point."""
    out = []
    walls = [r[0] for k, r in surfaces if k == "WallSurface"]
    for t in lm.get("caps", []):
        x, y = t["at"]
        near = [w for w in walls if np.hypot(*(w[:, :2].mean(axis=0) - (x, y))) < 6.0]
        if not near:
            continue
        zmax = max(float(w[:, 2].max()) for w in near)
        hi = [w for w in near if w[:, 2].max() > zmax - 1.5]
        zt = float(np.median([w[:, 2].max() for w in hi]))
        pts = np.vstack(hi)
        hull = _hull(pts[pts[:, 2] > zt - 0.6])
        if hull is None or hull.area < 9:
            continue
        out.append({"poly": hull, "z": zt, "style": t["style"]})
    return out


def cuts(lm, surfaces):
    """Regions of a landmark's LoD2 shell that build.py leaves out because a detail generator rebuilds
    them: [(polygon or None for the whole building, z, mode)]."""
    if lm.get("gate"):
        z = shaft_top(surfaces)
        return [(None, z, "gate")] if z is not None else []
    return ([(t["poly"].buffer(1.2), t["z"], "tower") for t in tower_shafts(lm, surfaces)]
            + [(t["poly"].buffer(0.8), t["z"], "tower") for t in cap_tops(lm, surfaces)])


def tower_haube(parts, poly, z, style):
    """Haube for a square tower top: cornice, slate onion (Callenberg) or welsche Haube (Ehrenburg),
    open lantern, small cap, needle and gilded ball. Proportions from the reference photos."""
    _, light = parts("#d8ccb4")
    _, slate = parts("#43464d")
    _, dark = parts("#26272b")
    _, gold = parts("#d4ad4c")
    c = np.array(poly.centroid.coords[0])
    h = math.sqrt(poly.area) / 2
    rot = math.pi / 8
    lathe(light, c[0], c[1], [(h * 1.0, z - 0.5), (h * 1.12, z - 0.3), (h * 1.12, z + 0.1), (h * 0.98, z + 0.1)], 8, rot)
    if style == "onion_plain":  # no lantern: onion, knob and needle
        H = h * 2 * 0.95
        lathe(slate, c[0], c[1], [(h * 0.98, z + 0.1), (h * 1.1, z + H * 0.2), (h * 1.0, z + H * 0.42), (h * 0.55, z + H * 0.68),
                                  (h * 0.16, z + H * 0.9), (h * 0.22, z + H * 0.95), (0.0, z + H * 1.2)], 12, rot)
        zz = z + H * 1.2
        lathe(gold, c[0], c[1], [(0.06, zz - 0.6), (0.3, zz - 0.3), (0.06, zz), (0.0, zz + 1.2)], 6)
        return
    if style == "onion":
        H = h * 2 * 1.35
        prof = [(h * 0.95, z + 0.1), (h * 1.08, z + H * 0.16), (h * 1.02, z + H * 0.34), (h * 0.62, z + H * 0.6),
                (h * 0.22, z + H * 0.8), (h * 0.18, z + H * 0.84)]
    else:
        H = h * 2 * 1.0
        prof = [(h * 1.1, z + 0.1), (h * 1.1, z + H * 0.14), (h * 0.95, z + H * 0.36), (h * 0.55, z + H * 0.62),
                (h * 0.3, z + H * 0.8), (h * 0.27, z + H * 0.84)]
    lathe(slate, c[0], c[1], prof, 8, rot)
    zl, lr = prof[-1][1], max(prof[-1][0], 0.45)
    lh = H * 0.16
    prism(dark, ngon(c[0], c[1], lr * 0.8, 8, rot), zl, zl + lh, cap=False)
    for k in range(8):
        a = rot + 2 * math.pi * k / 8
        prism(light, ngon(c[0] + lr * math.cos(a), c[1] + lr * math.sin(a), 0.14, 4), zl, zl + lh, cap=False)
    zz = zl + lh
    lathe(slate, c[0], c[1], [(lr * 1.2, zz), (lr * 1.1, zz + H * 0.05), (lr * 0.5, zz + H * 0.13), (0.1, zz + H * 0.18)], 8, rot)
    zz += H * 0.18
    lathe(gold, c[0], c[1], [(0.08, zz), (0.32, zz + 0.3), (0.08, zz + 0.6), (0.0, zz + 2.0)], 6)


def is_cut(kind, ring, cut_list):
    for poly, z, mode in cut_list:
        if mode == "gate":
            if ring[:, 2].min() > z + (0.1 if kind == "RoofSurface" else -0.3):
                return True
            continue
        c = ring[:, :2].mean(axis=0)
        if not poly.contains(Point(c[0], c[1])):
            continue
        if kind == "WallSurface" and ring[:, 2].min() > z - 0.3:
            return True
        if kind == "RoofSurface" and ring[:, 2].min() > z - 0.2 and ring[:, 2].max() > z + 0.3:
            return True
    return False


def details_moriz(fp, sh, parts):
    """Double-tower west front (Morizkirche_Coburg_20180820_01.jpg, aerial photo 2024): the north tower
    turns octagonal above the square shaft: corner turrets with pinnacles, belfry with tall traceried
    windows, gallery, tower room, slate welsche Haube, double lantern, copper needle (72 m). The south
    "Rabenturm" (42 m) stops at the start of the octagon under a slate bell with a small lantern."""
    lm = next(x for x in LANDMARKS if x["key"] == "moriz")
    _, stone = parts("wall")
    _, light = parts("#c9bda4")
    _, slate = parts("#4a4d55")
    _, dark = parts("#2b2c30")
    _, copper = parts(COPPER)
    _, gold = parts("#d4ad4c")
    for t in tower_shafts(lm, sh.surfaces):
        zs, z_top = t["z"], t["ground"] + t["height"]
        ring = _ccw(np.array(t["poly"].minimum_rotated_rectangle.exterior.coords)[:-1])
        c = np.array(t["poly"].centroid.coords[0])
        half = math.sqrt(Polygon(ring).area) / 2
        rot = math.atan2(*(ring[1] - ring[0])[::-1])  # side direction of the square shaft
        lathe_ring(light, ring, c, [(1.0, zs - 0.6), (1.05, zs - 0.4), (1.05, zs), (1.0, zs)])  # cornice
        prism(stone, [tuple(p) for p in ring], zs - 0.05, zs, cap=True)  # platform
        if t["height"] > 55:  # ---- north tower
            r8 = half * 0.86
            o8 = ngon(c[0], c[1], r8, 8, rot + math.pi / 8)
            span = z_top - zs
            z1 = zs + span * 0.33  # belfry
            z2 = z1 + span * 0.04  # gallery
            z3 = z2 + span * 0.15  # tower room
            z4 = z3 + span * 0.2   # haube
            prism(stone, o8, zs, z1, cap=False)
            for k in range(8):
                p0, p1 = np.array(o8[k]), np.array(o8[(k + 1) % 8])
                uu = (p1 - p0) / np.linalg.norm(p1 - p0)
                nn = np.array([uu[1], -uu[0]])
                wl = np.linalg.norm(p1 - p0)
                if k % 2 == 0:  # tall traceried belfry windows on the main faces
                    _arch(dark, (p0 + p1) / 2, uu, nn, wl * 0.42, (z1 - zs) * 0.62, zs + (z1 - zs) * 0.22, 0.05, True)
                _face_quad(dark, (p0 + p1) / 2, uu, wl * 0.16, z2 + (z3 - z2) * 0.35, z2 + (z3 - z2) * 0.7, 0.05, nn)
            # corner turrets on the shaft corners, each with a pinnacle
            for p in ring:
                q = c + (p - c) * 0.86
                sq = ngon(q[0], q[1], half * 0.17, 8, math.pi / 8)
                prism(stone, sq, zs, zs + (z1 - zs) * 0.62, cap=False)
                pinnacle(light, q[0], q[1], zs + (z1 - zs) * 0.62, 0.9)
            # gallery with a parapet, then the tower room
            lathe(light, c[0], c[1], [(r8, z1 - 0.3), (r8 * 1.12, z1), (r8 * 1.12, z2), (r8 * 1.08, z2)], 8, rot + math.pi / 8)
            r_room = r8 * 0.9
            prism(stone, ngon(c[0], c[1], r_room, 8, rot + math.pi / 8), z2, z3, cap=False)
            lathe(light, c[0], c[1], [(r_room, z3 - 0.4), (r_room * 1.08, z3 - 0.4), (r_room * 1.08, z3), (r_room, z3)], 8, rot + math.pi / 8)
            # welsche Haube
            hz = z4 - z3
            lathe(slate, c[0], c[1], [(r_room * 1.1, z3), (r_room * 1.12, z3 + hz * 0.12), (r_room * 0.98, z3 + hz * 0.35),
                                      (r_room * 0.6, z3 + hz * 0.65), (r_room * 0.34, z3 + hz * 0.88), (r_room * 0.3, z4)], 8, rot + math.pi / 8)
            # double lantern: open stage, small haube, second open stage, cap
            lr = r_room * 0.3
            zz = z4
            for stage, (lh, ch) in enumerate(((span * 0.075, span * 0.035), (span * 0.055, span * 0.04))):
                prism(dark, ngon(c[0], c[1], lr * 0.8, 8, rot + math.pi / 8), zz, zz + lh, cap=False)
                for k in range(8):
                    ang = rot + math.pi / 8 + 2 * math.pi * k / 8
                    prism(light, ngon(c[0] + lr * math.cos(ang), c[1] + lr * math.sin(ang), 0.16, 4), zz, zz + lh, cap=False)
                zz += lh
                lathe(slate, c[0], c[1], [(lr * 1.2, zz), (lr * 1.05, zz + ch * 0.4), (lr * 0.55, zz + ch * 0.8), (lr * 0.45, zz + ch)], 8, rot + math.pi / 8)
                zz += ch
                lr *= 0.72
            lathe(copper, c[0], c[1], [(lr * 0.7, zz), (0.0, z_top - 0.8)], 8)
            lathe(gold, c[0], c[1], [(0.06, z_top - 1.4), (0.3, z_top - 1.1), (0.06, z_top - 0.8), (0.0, z_top)], 6)
        else:  # ---- south tower: just the start of the octagon under a slate bell
            r8 = half * 0.95
            span = z_top - zs
            hz = span * 0.62
            lathe(slate, c[0], c[1], [(r8 * 1.08, zs), (r8 * 1.08, zs + hz * 0.1), (r8 * 0.95, zs + hz * 0.38),
                                      (r8 * 0.6, zs + hz * 0.72), (r8 * 0.25, zs + hz * 0.95), (r8 * 0.2, zs + hz)], 8, rot + math.pi / 8)
            zl = zs + hz
            prism(dark, ngon(c[0], c[1], r8 * 0.2, 8), zl, zl + span * 0.12, cap=False)
            lathe(slate, c[0], c[1], [(r8 * 0.26, zl + span * 0.12), (0.0, z_top - 0.4)], 8)
            lathe(gold, c[0], c[1], [(0.05, z_top - 0.9), (0.22, z_top - 0.65), (0.0, z_top)], 6)


# --------------------------------------------------------------------------- station
def details_bahnhof(fp, sh, parts):
    """Station clock on the front towards the Bahnhofsplatz (Coburg-Bahnhof1.jpg): on the attic of the
    centre section between the two corner pavilions."""
    _, white = parts("#f4f1ea")
    _, dark = parts("#2b2c30")
    _, trim = parts("#c7bda8")
    a, b, u, nrm = shell_front(sh, toward=(sh.wall_pts[:, 0].max() + 100, sh.wall_pts[:, 1].mean()))
    L = float(np.linalg.norm(b - a))
    base = a + u * L / 2
    rel = sh.wall_pts[:, :2] - base
    near = sh.wall_pts[(np.abs(rel @ u) < 4.0) & ((rel @ nrm) > -4.0)]
    if not len(near):
        return
    p = (None, None, float(near[:, 2].max()))
    off = float(np.max((sh.wall_pts[:, :2] - a) @ nrm))  # front plane (outermost wall)
    o = base + nrm * (min(off, 2.5) + 0.12)
    zc = p[2] - 1.6
    rc = 1.05
    pts = [(*(o + u * rc * math.cos(t)), zc + rc * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
    ring2 = [(*(o - nrm * 0.04 + u * rc * 1.25 * math.cos(t)), zc + rc * 1.25 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
    for j in range(12):
        _tri(trim, (*(o - nrm * 0.04), zc), ring2[j], ring2[(j + 1) % 12])
        _tri(white, (*o, zc), pts[j], pts[(j + 1) % 12])
    _face_quad(dark, o + nrm * 0.03, u, 0.07, zc, zc + rc * 0.75, 0.0, nrm)
    _face_quad(dark, o + nrm * 0.03 + u * rc * 0.3, u, rc * 0.3, zc - 0.06, zc + 0.06, 0.0, nrm)


# --------------------------------------------------------------------------- market square furniture
MONUMENTS = [
    # Prinz-Albert-Denkmal (1865, bronze by W. Theed on a granite pedestal), faces the Rathaus
    {"kind": "statue", "osm": 257040514, "face": "rathaus", "stone": "#77746f", "steps": "#8c8983",
     "pedestal": 4.3, "figure": 3.0, "width": 2.1},
    # Renaissance box fountains beside the Rathaus: octagonal basin, column with a lion
    {"kind": "brunnen", "osm": 252301632},
    {"kind": "brunnen", "osm": 252301631},
    # Herzog-Ernst-I.-Denkmal on the Schlossplatz (1849, Schwanthaler): bronze on a light stone
    # pedestal, looking towards the Hofgarten (east); proportions from Coburg-Schloß-Ehrenburg.jpg
    {"kind": "statue", "osm": 309791358, "face": (1.0, 0.0), "stone": "#cdc2aa", "steps": "#bdb29b",
     "pedestal": 4.6, "figure": 3.2, "width": 2.3},
    # Herzog-Ernst-II.-Denkmal at the top of the Schlossplatz (1899, Eberlein): 5.4 m bronze rider on a
    # 6 m pedestal clad in blue granite, facing down to the Schlossplatz (west)
    {"kind": "rider", "osm": 310723868, "face": (-1.0, 0.0), "stone": "#5d6670", "steps": "#717880",
     "pedestal": 6.0, "figure": 5.4, "width": 3.4},
    # Prinz-Friedrich-Josias-Denkmal on the Theaterplatz (1904, August Sommer)
    {"kind": "statue", "osm": 256703053, "face": (0.0, -1.0), "stone": "#8f8b84", "steps": "#a19d95",
     "pedestal": 3.6, "figure": 2.8, "width": 1.9},
]


def _pedestal(stone, steps, x, y, rot, g, w, H):
    """Two steps, plinth, die and cornice, square, total height H above the ground g."""
    sq = lambda r, z0, z1, col: prism(col, ngon(x, y, r * math.sqrt(2), 4, rot), z0, z1, cap=True)  # r: half width
    sq(w * 1.24, g - 1.0, g + H * 0.07, steps)
    sq(w * 0.98, g + H * 0.07, g + H * 0.14, steps)
    sq(w * 0.62, g + H * 0.14, g + H * 0.3, stone)
    sq(w * 0.5, g + H * 0.3, g + H * 0.9, stone)
    sq(w * 0.62, g + H * 0.9, g + H, stone)


def _standing(bronze, x, y, f, z, h):
    """Standing bronze figure of height h facing f: robe, cloak, torso, head, staff held forward."""
    s = h / 3.0
    lathe(bronze, x, y, [(0.55 * s, z), (0.5 * s, z + 0.3 * s), (0.42 * s, z + 1.3 * s), (0.36 * s, z + 1.5 * s)], 8)
    lathe(bronze, x, y, [(0.36 * s, z + 1.5 * s), (0.42 * s, z + 2.2 * s), (0.3 * s, z + 2.45 * s), (0.14 * s, z + 2.5 * s)], 8)
    lathe(bronze, x, y, [(0.14 * s, z + 2.5 * s), (0.17 * s, z + 2.65 * s), (0.16 * s, z + 2.95 * s), (0.0, z + 3.05 * s)], 6)
    tip = np.array([x, y]) + f * 0.75 * s
    prism(bronze, ngon(tip[0], tip[1], 0.06 * s, 4), z + 0.9 * s, z + 2.2 * s, cap=False)


def _rider(bronze, x, y, f, z, h):
    """Equestrian bronze of height h facing f: horse body, legs, neck and head, rider on top."""
    side = np.array([-f[1], f[0]])
    L = h * 0.55  # horse length
    hb = h * 0.42  # height of the horse's back
    leg = h * 0.27
    for along in (-L * 0.36, L * 0.36):  # legs
        for s_ in (-1, 1):
            p = np.array([x, y]) + f * along + side * s_ * h * 0.07
            prism(bronze, ngon(p[0], p[1], h * 0.035, 4, math.pi / 4), z, z + leg + 0.1, cap=False)
    c = np.array([x, y])
    obox(bronze, c, side, f, h * 0.22, -L / 2, L / 2, z + leg, z + hb, top=True)  # barrel
    # neck rising to the head, tail
    obox(bronze, c + f * L * 0.42, side, f, h * 0.13, 0.0, L * 0.16, z + hb - 0.2 * h * 0.1, z + hb + h * 0.2, top=True)
    obox(bronze, c + f * L * 0.5, side, f, h * 0.1, 0.0, L * 0.24, z + hb + h * 0.1, z + hb + h * 0.2, top=True)
    obox(bronze, c - f * L * 0.5, side, f, h * 0.05, -L * 0.08, 0.0, z + leg * 0.7, z + hb, top=True)
    # rider: legs astride, torso, head
    obox(bronze, c, side, f, h * 0.3, -h * 0.06, h * 0.08, z + hb - h * 0.14, z + hb + 0.05, top=True)
    lathe(bronze, x, y, [(h * 0.09, z + hb), (h * 0.1, z + hb + h * 0.25), (h * 0.06, z + hb + h * 0.32)], 8)
    lathe(bronze, x, y, [(h * 0.03, z + hb + h * 0.32), (h * 0.045, z + hb + h * 0.37), (0.0, z + hb + h * 0.42)], 6)


def monument_details(parts, height_at, rathaus_fp):
    """[(utm x, y, palette index, triangles)] for the monuments and fountains in MONUMENTS."""
    nodes, ways, rels, utm = load_osm()
    out = []
    for m in MONUMENTS:
        if m["osm"] not in nodes:
            continue
        lon, lat, _ = nodes[m["osm"]]
        x, y = to_utm(lon, lat)
        g = float(height_at(x, y))
        if m["kind"] in ("statue", "rider"):
            _, stone = parts(m["stone"])
            _, steps = parts(m["steps"])
            _, bronze = parts("#4d5f55")
            if m["face"] == "rathaus":
                f = np.array(rathaus_fp.centroid.coords[0]) - (x, y) if rathaus_fp is not None else np.array([0.0, -1.0])
            else:
                f = np.array(m["face"], dtype=np.float64)
            f /= np.linalg.norm(f)
            rot = math.atan2(f[1], f[0]) + math.pi / 4
            _pedestal(stone, steps, x, y, rot, g, m["width"], m["pedestal"])
            if m["kind"] == "statue":
                _standing(bronze, x, y, f, g + m["pedestal"], m["figure"])
            else:
                _rider(bronze, x, y, f, g + m["pedestal"], m["figure"])
        else:
            _, sand = parts("#b9b2a5")
            _, sand_d = parts("#a39b8d")
            _, water = parts("#5f7f8f")
            lathe(sand_d, x, y, [(2.1, g - 1.0), (2.1, g + 0.15), (2.2, g + 0.15)], 8, math.pi / 8)  # plinth
            r8 = ngon(x, y, 2.0, 8, math.pi / 8)
            prism(sand, r8, g + 0.15, g + 1.05, cap=False)
            lathe(sand, x, y, [(2.0, g + 1.05), (2.12, g + 1.05), (2.12, g + 1.2), (1.8, g + 1.2)], 8, math.pi / 8)
            prism(water, ngon(x, y, 1.8, 8, math.pi / 8), g + 0.15, g + 0.95, cap=True)
            lathe(sand, x, y, [(0.42, g + 0.95), (0.42, g + 1.6), (0.3, g + 2.1), (0.36, g + 2.6), (0.24, g + 3.0),
                               (0.34, g + 3.2), (0.34, g + 3.35)], 8)
            prism(sand_d, ngon(x, y, 0.3, 6), g + 3.35, g + 4.2, cap=True)  # lion with shield
            lathe(sand_d, x, y, [(0.26, g + 4.2), (0.2, g + 4.5), (0.0, g + 4.6)], 6)
        out.append((x, y))
    return out


def details_callenberg(fp, sh, parts):
    lm = next(x for x in LANDMARKS if x["key"] == "callenberg")
    for t in cap_tops(lm, sh.surfaces):
        tower_haube(parts, t["poly"], t["z"], t["style"])


def details_veste(fp, sh, parts):
    lm = next(x for x in LANDMARKS if x["key"] == "veste")
    for t in cap_tops(lm, sh.surfaces):
        tower_haube(parts, t["poly"], t["z"], t["style"])


DETAILS = {"ehrenburg": details_ehrenburg, "veste": details_veste, "rathaus": details_rathaus, "stadthaus": details_stadthaus,
           "moriz": details_moriz, "bahnhof": details_bahnhof,
           "spitaltor": lambda fp, sh, parts: details_gate(fp, sh, parts, "spitaltor"),
           "judentor": lambda fp, sh, parts: details_gate(fp, sh, parts, "judentor"),
           "ketschentor": lambda fp, sh, parts: details_gate(fp, sh, parts, "ketschentor"),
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

    def details(self, pal, height_at=None):
        """[(chunk, triangle vertices (n*3, 3) in UTM, palette index)]"""
        out = []
        rathaus = next((it for it in self.items if it["key"] == "rathaus"), None)
        if height_at is not None and rathaus is not None and rathaus["ch"] is not None:
            buckets = {}

            def parts(colour, win=0):
                idx = pal(hexrgb(colour), win)
                return idx, buckets.setdefault(idx, [])

            monument_details(parts, height_at, rathaus["fp"])
            for idx, tris in buckets.items():
                if tris:
                    out.append((rathaus["ch"], np.array(tris, dtype=np.float64).reshape(-1, 3), idx))
            print(f"  monuments and fountains: {sum(len(t) for t in buckets.values())} detail triangles")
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
    items = [(lm["label"], footprint(*lm["osm"])) for lm in LANDMARKS if lm["label"]] + [(n, footprint(*o)) for n, o in LABEL_ONLY]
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
