"""Windows by building type (Fenster nach Gebäudetyp).

The facade windows of ordinary buildings are drawn by the building shader (web/src/world.js) from a window
style per palette entry. This module picks that style and models the windows the shader cannot draw:

  style 0  no shader windows: churches (modelled here), landmarks with their own windows (landmarks.py)
  style 1  houses and other buildings: 3 m axes spread evenly over each wall with solid corners,
           rows only below the eaves, at most one attic window in a gable
  style 2-5  old town (altstadt.py): same layout with 2.8 m axes, ground floor, shops, half-timbering
  style 6  large public buildings (schools, offices, castles): wider regular rows, taller storeys
  style 7  towers: almost closed, a few small openings
  style 8  offices with ribbon windows: one glass band per storey with thin mullions (build.FIXED_LOOKS)

Walls built against a neighbouring building (party walls, also where they rise above a lower neighbour as
a fire wall) get no windows at all, like real Brandwände: see Neighbours.

Churches (ALKIS 31001_3041 Kirche, 31001_3043 Kapelle, the landmarks St. Moriz and St. Salvator) get a few
tall pointed (or round) windows between the buttress bays of nave and choir, and only sound openings near
the top of the tower plus small slits below.
"""
import glob
import math

import numpy as np
import shapely
from lxml import etree
from shapely.geometry import Polygon
from shapely.strtree import STRtree

import landmarks

CHURCH_FUNCTIONS = {"31001_3041", "31001_3043"}  # Kirche, Kapelle
CHURCH_LANDMARKS = {"moriz": "pointed", "salvator": "round", "heiligkreuz": "pointed", "augustin": "pointed",
                    "mausoleum": "round"}
# landmark features that draw their own windows; the shader grid then stays off on that landmark
OWN_WINDOWS = ("openings", "curtain_wall", "fachwerk", "gate", "no_windows")
RIBBON = 8  # window style: ribbon windows of office buildings
GLASS = "#353b44"  # leaded glass, a little lighter than house windows
SOUND = "#1f2024"  # sound openings in a belfry: dark louvres


def newell(v):
    a, b = v, np.roll(v, -1, axis=0)
    n = np.array([np.sum((a[:, 1] - b[:, 1]) * (a[:, 2] + b[:, 2])),
                  np.sum((a[:, 2] - b[:, 2]) * (a[:, 0] + b[:, 0])),
                  np.sum((a[:, 0] - b[:, 0]) * (a[:, 1] + b[:, 1]))])
    ln = np.linalg.norm(n)
    return n / ln if ln > 0 else n


def wall_info(ring):
    """Vertical wall ring -> start point, along-direction u, outward normal n (from the ring's winding, as
    build.triangulate uses it), length, foot, top, and the eaves line (lower of the two end heights)."""
    if len(ring) < 3:
        return None
    nrm = newell(ring)
    if abs(nrm[2]) > 0.3 or not nrm.any():
        return None
    n = nrm[:2] / (np.linalg.norm(nrm[:2]) or 1.0)
    u = np.array([-n[1], n[0]])
    t = ring[:, :2] @ u
    t0, t1 = float(t.min()), float(t.max())
    L = t1 - t0
    if L < 0.5:
        return None
    tol = 0.3 + 0.05 * L
    eave = float(min(ring[t <= t0 + tol, 2].max(), ring[t >= t1 - tol, 2].max()))
    # project the start onto the wall line through the ring's mean (rings are planar)
    mid = ring[:, :2].mean(axis=0)
    a = mid + u * (t0 - float(mid @ u))
    return {"a": a, "u": u, "n": n, "L": L, "z0": float(ring[:, 2].min()), "z1": float(ring[:, 2].max()),
            "eave": eave, "ring": ring}


# --------------------------------------------------------------------------- party walls
class Neighbours:
    """Footprints of all LoD2 buildings that count as a neighbour a wall can be built against (taller than
    4.5 m, no garages or canopies: a house wall above an attached garage keeps its windows)."""

    def __init__(self, paths, ns):
        polys, ids = [], []
        tag = "{%s}Building" % ns["bldg"]
        for path in sorted(paths):
            for _, bel in etree.iterparse(path, tag=tag, huge_tree=True):
                bid = bel.get("{%s}id" % ns["gml"]) or ""
                function = bel.findtext("bldg:function", default="", namespaces=ns)
                zs = [float(z) for pl in bel.iter("{%s}posList" % ns["gml"]) for z in pl.text.split()[2::3]]
                rings = []
                for gs in bel.iter("{%s}GroundSurface" % ns["bldg"]):
                    for pl in gs.iter("{%s}posList" % ns["gml"]):
                        v = np.array(pl.text.split(), dtype=np.float64).reshape(-1, 3)
                        if len(v) >= 4:
                            rings.append(v[:, :2])
                bel.clear()
                while bel.getprevious() is not None:
                    del bel.getparent()[0]
                if not rings or not zs or max(zs) - min(zs) < 4.5:
                    continue
                if function in ("31001_2463", "31001_2523", "31001_2513") or function.startswith("51009"):
                    continue
                for r in rings:
                    p = Polygon(r).buffer(0)
                    if p.is_valid and not p.is_empty and p.area > 4:
                        polys.append(p)
                        ids.append(bid)
        self.polys = polys
        self.ids = np.array(ids)
        self.tree = STRtree(polys)

    def party_walls(self, bid, walls):
        """For each wall (wall_info dicts, None allowed): True if another building stands against it
        (two of three points 0.6 m in front of it fall inside a neighbour's footprint)."""
        pts, owner = [], []
        for k, w in enumerate(walls):
            if w is None or w["L"] < 1.0:
                continue
            for f in (0.2, 0.5, 0.8):
                p = w["a"] + w["u"] * w["L"] * f + w["n"] * 0.6
                pts.append(p)
                owner.append(k)
        out = [False] * len(walls)
        if not pts:
            return out
        P = shapely.points(np.array(pts))
        hit_pt, hit_poly = self.tree.query(P, predicate="within")
        hits = np.zeros(len(pts), dtype=bool)
        other = self.ids[hit_poly] != bid
        hits[hit_pt[other]] = True
        cnt = {}
        for o, h in zip(owner, hits):
            cnt[o] = cnt.get(o, 0) + int(h)
        for k, c in cnt.items():
            out[k] = c >= 2
        return out


# --------------------------------------------------------------------------- styles
def own_windows(lm):
    return any(lm.get(k) for k in OWN_WINDOWS)


def is_church(function, lm=None):
    if lm is not None:
        return lm.get("key") in CHURCH_LANDMARKS
    return function in CHURCH_FUNCTIONS


def is_tower(fp, height):
    """Slender tall building: water towers, stair towers, old town towers."""
    if fp is None or fp.is_empty:
        return False
    r = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:4]
    a, b = np.linalg.norm(r[1] - r[0]), np.linalg.norm(r[2] - r[1])
    side = max(a, b)
    return side <= 12.0 and height >= max(15.0, 2.0 * side)


def style(function, height, fp, lm=None, old_style=None):
    """Shader window style of a building's walls (see the module docstring)."""
    if lm is not None:
        if own_windows(lm) or is_church(function, lm):
            return 0
        return 6
    if is_church(function):
        return 0
    if is_tower(fp, height):
        return 7
    if old_style:
        return old_style
    if function.startswith("31001_3") or (fp is not None and fp.area > 1200 and not function.startswith("31001_1")):
        return 6
    return 1


# --------------------------------------------------------------------------- churches
def _lighter(rgb, k=0.35):
    return [round(c + (255 - c) * k) for c in rgb]


def church(surfaces, wall_rgb, pal, shape="pointed", cut_tops=()):
    """Modelled church windows on the (kept) LoD2 surfaces of a church -> [(triangle verts, palette idx)].

    Nave and choir: one tall window per bay of about 5 m, from a sill about a third up the wall to 1 m under
    the eaves; a small window in high gables. Tower walls (rising well above the nave): two (narrow walls:
    one) sound openings just under the top, small slits further down. Tower walls whose top is rebuilt by
    landmarks.py (Moriz octagon, `cut_tops`) only get the slits."""
    walls = [w for k, r in surfaces if k == "WallSurface" for w in [wall_info(r[0])] if w is not None and w["L"] >= 1.5]
    if not walls:
        return []
    ground = min(w["z0"] for w in walls)
    hs = np.array([w["eave"] - ground for w in walls])
    ls = np.array([w["L"] for w in walls])
    order = np.argsort(hs)
    cum = np.cumsum(ls[order])
    nave_h = float(hs[order][np.searchsorted(cum, cum[-1] * 0.5)])
    glass, trim, sound = [], [], []
    gi, ti, si = pal(landmarks.hexrgb(GLASS), 0), pal(_lighter(wall_rgb), 0), pal(landmarks.hexrgb(SOUND), 0)

    def window(c, u, n, w, z0, z1, pointed, frame=True):
        h = z1 - z0
        if h < 0.6 or w < 0.3:
            return
        if shape == "square":
            if frame:
                landmarks._face_quad(trim, c, u, w / 2 + 0.15, z0 - 0.15, z1 + 0.15, 0.12, n)
            landmarks._face_quad(glass, c, u, w / 2, z0, z1, 0.2, n)
            return
        if frame:
            landmarks._arch(trim, c, u, n, w + 0.3, h + 0.3, z0 - 0.15, 0.12, pointed=pointed, k=3)
        landmarks._arch(glass, c, u, n, w, h, z0, 0.2, pointed=pointed, k=3)
        if w >= 1.2:  # stone mullion and a transom: the tracery reads as a window, not a slot
            landmarks._face_quad(trim, c, u, 0.07, z0, z1 - w * 0.55, 0.26, n)
            zt = z0 + (z1 - z0) * 0.55
            landmarks._face_quad(trim, c, u, w / 2, zt, zt + 0.12, 0.26, n)

    pointed = shape == "pointed"
    # a church tower that is its own LoD2 building: every wall is a tower wall
    slender = nave_h >= 15.0 and max(w["L"] for w in walls) <= 12.0
    for w in walls:
        H = w["eave"] - ground
        z_top = w["eave"]
        cut = any(abs(w["z1"] - z) < 1.5 for z in cut_tops)
        tower = slender or (H > nave_h + 7.0 and w["L"] <= 14.0)
        if tower:
            if w["L"] < 2.0:
                continue
            c = w["a"] + w["u"] * w["L"] / 2
            ztop_open = z_top - 1.2
            if not cut:
                k = 2 if w["L"] >= 5.0 else 1
                ow = min(1.1, w["L"] * 0.17)
                oh = min(3.4, max(1.6, H * 0.08))
                for j in range(k):
                    cj = w["a"] + w["u"] * w["L"] * (j + 0.5) / k
                    landmarks._arch(trim, cj, w["u"], w["n"], ow + 0.3, oh + 0.3, ztop_open - oh - 0.15, 0.12, pointed=pointed, k=3)
                    landmarks._arch(sound, cj, w["u"], w["n"], ow, oh, ztop_open - oh, 0.2, pointed=pointed, k=3)
                    for zl in np.arange(ztop_open - oh + 0.35, ztop_open - ow * 0.6, 0.45):  # louvre boards
                        landmarks._face_quad(trim, cj, w["u"], ow / 2, zl, zl + 0.07, 0.24, w["n"])
                z_slit_top = ztop_open - oh - 3.0
            else:
                z_slit_top = z_top - 3.0
            # small slits every ~8 m, above the nave roof only matters, below is hidden anyway
            for zs in np.arange(ground + 5.0, z_slit_top, 8.0):
                landmarks._face_quad(trim, c, w["u"], 0.38, zs - 0.12, zs + 1.42, 0.12, w["n"])
                landmarks._face_quad(glass, c, w["u"], 0.23, zs, zs + 1.3, 0.2, w["n"])
            continue
        if w["L"] < 2.4 or z_top - w["z0"] < 3.5:
            continue
        foot = max(w["z0"], ground - 0.5)
        wall_h = z_top - foot
        n_bays = max(1, int(round((w["L"] - 1.5) / 5.0)))
        ww = float(np.clip(wall_h * 0.13, 0.9, 1.7))
        if w["L"] / n_bays < ww + 1.2:  # polygonal apse faces and other narrow walls
            ww = max(0.6, w["L"] / n_bays - 1.2)
        top = z_top - 1.0
        sill = foot + max(1.8, wall_h * 0.3)
        if top - sill < 1.5:
            sill = top - 1.5
            if sill < foot + 0.8:
                continue
        for j in range(n_bays):
            c = w["a"] + w["u"] * w["L"] * (j + 0.5) / n_bays
            window(c, w["u"], w["n"], ww, sill, top, pointed)
        # high gable (west front, choir gable): one smaller window above the eaves line
        gable = w["z1"] - z_top
        if gable > 4.0 and w["L"] >= 6.0:
            c = w["a"] + w["u"] * w["L"] / 2
            window(c, w["u"], w["n"], min(1.2, ww), z_top + gable * 0.18, z_top + gable * 0.5, pointed)
    out = []
    for idx, tris in ((gi, glass), (ti, trim), (si, sound)):
        if tris:
            out.append((np.array(tris, dtype=np.float64).reshape(-1, 3), idx))
    return out
