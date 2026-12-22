#!/usr/bin/env python3
"""Coburg low-poly build: LoD2 buildings + DGM1 terrain + OSM ground -> streaming chunks.

Inputs (data/raw, see fetch_data.py):
  lod2/*.gml, dgm1/*.tif   Bayerische Vermessungsverwaltung (CC BY 4.0)
  osm/*.osm                OpenStreetMap (ODbL)

Output (web/public/data):
  meta.json            area, chunk list, palette, labels
  ring.json            surrounding land ("Umland") around the city, see ring.py
  overview.png         ground texture (8 m/px) of city + surroundings, for far chunks and the ring
  chunks/c_i_j.json    always loaded: terrain heights, cell mask, trees, LOD1 buildings
  chunks/b_i_j.json    near only: LOD0 buildings (LoD2 roofs)
  chunks/g_i_j.png     near only: ground texture (~1 m/px)
"""
import colorsys
import functools
import glob
import json
import os
import random
import sys
import time
import zlib
from collections import defaultdict

import mapbox_earcut as earcut
import numpy as np
import shapely
from lxml import etree
from PIL import Image, ImageChops, ImageColor, ImageDraw, ImageFilter
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree

import ages
import altstadt
import fenster
import history
import landmarks
import ring
from geo import (BASE_H, CHUNK, E0, E1, N0, N1, NCX, NCY, OUT, OX, OY, RAW, RING, WORK, TERRAIN_STEP as STEP,
                 boundary_polygon, to_utm, utm_box)
from osm import assemble_rings, load_osm, way_coords
from terrain import height_at, terrain

TEX_PX = 2 * CHUNK  # near ground texture per chunk: 0.5 m per pixel
TEX_SS = 2  # drawn at twice that and averaged down: smooth edges on roads and paths instead of 1 m steps
OVERVIEW_M_PER_PX = 8
SKIRT = 10.0  # walls extend below ground so buildings never float on slopes (terrain.carve can dip the ground)
SKIRT_BOTTOM = -60.0  # diorama base (scene y)

NS = {"gml": "http://www.opengis.net/gml", "bldg": "http://www.opengis.net/citygml/building/1.0",
      "gen": "http://www.opengis.net/citygml/generics/1.0"}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# --------------------------------------------------------------------------- palette
class Palette:
    """Global colour table. Entry = (r, g, b, windows[, base]) with sRGB 0-255 colours.

    windows: 0 none, else the window style from fenster.py (1 houses, 2-5 old town, 6 large buildings,
    7 towers); those carry the building's ground height (scene y) as 5th value so the shader can place
    storeys, ground floor, plinth and shop windows."""

    def __init__(self):
        self.idx = {}
        self.items = []

    def __call__(self, rgb, win=0, base=None):
        key = (int(rgb[0]), int(rgb[1]), int(rgb[2]), int(win))
        if base is not None and win >= 1:
            # old town: to 0.1 m (ground floor, plinth, shops); elsewhere 1 m is enough for the storeys
            key = key + ((round(float(base), 1) if 2 <= win <= 5 else float(round(float(base)))),)
        if key not in self.idx:
            self.idx[key] = len(self.items)
            self.items.append(list(key))
        return self.idx[key]


PAL = Palette()
WALLS = ["#efe5cf", "#e9d7b5", "#f3efe6", "#dcc7a3", "#e7cdbd", "#d3d8d4", "#f0dcae", "#e2d2c4"]
ROOFS_PITCHED = ["#b4513a", "#a64636", "#bf603e", "#934636", "#b65a45", "#5c616b", "#6d5049"]
ROOFS_FLAT = ["#8d8a86", "#9a968f", "#7f7d7a"]
SHEDS = ["#cdbfa8", "#bfb49e", "#a99f8f"]
# ordinary buildings with a fixed look after photos (not landmarks: no sign, no text): a point inside the
# LoD2 footprint, wall and roof colour, window style (fenster.py)
FIXED_LOOKS = [
    # HUK-COBURG headquarters, Bertelsdorfer Höhe: light grey office wings with ribbon windows, light flat
    # roofs (Commons: HUK-Coburg Luftbild.jpg)
    dict(at=(640650.0, 5571990.0), wall="#e4e3de", roof="#b4b2ac", win=fenster.RIBBON),
]


def hexrgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def pick(palette, key, salt):
    return hexrgb(palette[zlib.crc32((key + salt).encode()) % len(palette)])


# OSM colour words are pure web colours ("blue" = #0000ff). Real facades and roofs are paint and clay,
# so common words map to a muted tone that fits the palettes above.
WALL_WORDS = {
    "white": "#f3efe6", "beige": "#e9d7b5", "cream": "#efe5cf", "yellow": "#ecd592", "orange": "#e8c39a",
    "red": "#d9a690", "pink": "#e7c4bb", "brown": "#bfa58a", "tan": "#dcc7a3", "green": "#c4cfb6",
    "blue": "#c3cdd6", "lightblue": "#ccd6de", "grey": "#d3d1cc", "gray": "#d3d1cc", "silver": "#d3d8d4",
    "black": "#7c7a78", "purple": "#d2c6cc",
}
ROOF_WORDS = {
    "red": "#b4513a", "brown": "#7a4f3f", "black": "#4d4f55", "grey": "#6f6e6c", "gray": "#6f6e6c",
    "darkgrey": "#5c616b", "darkgray": "#5c616b", "silver": "#9a968f", "green": "#6f8f78", "white": "#d8d6d1",
    "orange": "#bf603e", "blue": "#5f6b7a",
}
# allowed saturation / lightness (HLS) for colours not in the tables, e.g. hex codes
WALL_LIMITS = dict(s=0.35, l=(0.62, 0.90))
ROOF_LIMITS = dict(s=0.30, l=(0.25, 0.55))


def osm_colour(v, words, limits):
    if not v:
        return None
    v = v.strip().lower().replace(" ", "").replace("_", "")
    if v in words:
        return hexrgb(words[v])
    try:
        c = ImageColor.getrgb(v)
    except ValueError:
        return None
    h, l, s = colorsys.rgb_to_hls(*(x / 255 for x in c[:3]))
    lo, hi = limits["l"]
    r, g, b = colorsys.hls_to_rgb(h, min(max(l, lo), hi), min(s, limits["s"]))
    return [round(x * 255) for x in (r, g, b)]


# --------------------------------------------------------------------------- geometry helpers
def parse_ring(el):
    pl = el.find(".//gml:posList", NS)
    if pl is not None:
        v = np.array(pl.text.split(), dtype=np.float64).reshape(-1, 3)
    else:
        v = np.array([p.text.split() for p in el.findall(".//gml:pos", NS)], dtype=np.float64)
    if len(v) > 1 and np.allclose(v[0], v[-1]):
        v = v[:-1]
    return v


def newell(v):
    a, b = v, np.roll(v, -1, axis=0)
    n = np.array([np.sum((a[:, 1] - b[:, 1]) * (a[:, 2] + b[:, 2])),
                  np.sum((a[:, 2] - b[:, 2]) * (a[:, 0] + b[:, 0])),
                  np.sum((a[:, 0] - b[:, 0]) * (a[:, 1] + b[:, 1]))])
    ln = np.linalg.norm(n)
    return n / ln if ln > 0 else n


def triangulate(rings):
    """rings [outer, holes...] in UTM xyz -> (verts, tris) with outward winding, or None."""
    outer = rings[0]
    if len(outer) < 3:
        return None
    nrm = newell(outer)
    if not nrm.any():
        return None
    drop = int(np.argmax(np.abs(nrm)))
    keep = [k for k in range(3) if k != drop]
    verts = np.vstack(rings)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    tris = earcut.triangulate_float64(verts[:, keep], ends)
    if len(tris) == 0:
        return None
    tris = tris.reshape(-1, 3)
    a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    flip = (np.cross(b - a, c - a) @ nrm) < 0
    tris[flip] = tris[flip][:, [0, 2, 1]]
    return verts, tris


def chunk_of(e, n):
    i = int((e - E0) // CHUNK)
    j = int((n - N0) // CHUNK)
    if 0 <= i < NCX and 0 <= j < NCY:
        return i, j
    return None


class MeshAcc:
    """Accumulates triangle soup (UTM xyz + palette index + year built) per chunk.

    The year (0 = always there) lets the time slider hide buildings that did not stand yet."""

    def __init__(self):
        self.pos = defaultdict(list)
        self.col = defaultdict(list)
        self.year = defaultdict(list)

    def add(self, ch, tri_verts, pal_idx, year=0):
        self.pos[ch].append(tri_verts)
        self.col[ch].append(np.full(len(tri_verts), pal_idx, dtype=np.int32))
        self.year[ch].append(np.full(len(tri_verts), year, dtype=np.int32))

    def export(self, ch):
        if ch not in self.pos:
            return None
        p = np.vstack(self.pos[ch])
        c = np.concatenate(self.col[ch])
        y = np.concatenate(self.year[ch])
        lp = np.column_stack([p[:, 0] - OX, p[:, 2] - BASE_H, -(p[:, 1] - OY)])
        q = np.round(lp * 10).astype(np.int64)
        key = np.column_stack([q, c, y])
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        faces = inv.ravel().reshape(-1, 3)
        faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
        out = {"p": q[first].ravel().tolist(), "c": c[first].tolist(), "i": faces.ravel().tolist()}
        if y.any():
            out["y"] = y[first].tolist()  # year built per vertex (0 = always)
        return out, len(faces)


# --------------------------------------------------------------------------- buildings
def fixed_look(ground):
    """Entry of FIXED_LOOKS whose point lies in this LoD2 footprint, else None."""
    if not ground:
        return None
    g = max(ground, key=len)
    if len(g) < 3:
        return None
    x0, y0 = g[:, :2].min(0)
    x1, y1 = g[:, :2].max(0)
    for look in FIXED_LOOKS:
        x, y = look["at"]
        if x0 <= x <= x1 and y0 <= y <= y1 and any(
                len(r) >= 3 and Polygon(r[:, :2]).buffer(0).contains(shapely.points(x, y)) for r in ground):
            return look
    return None


def osm_bridge_parts():
    """OSM building bridges (building:part=bridge, building=bridge): skywalks between two buildings, as
    (outline, bottom fraction of the height) -- the fraction from building:min_level / building:levels."""
    _, ways, _, utm = load_osm()
    polys, low = [], []
    for refs, tags in ways.values():
        if "bridge" not in (tags.get("building:part"), tags.get("building")) or refs[0] != refs[-1]:
            continue
        c = way_coords(utm, refs)
        if c is None or len(c) < 4:
            continue
        p = Polygon(c).buffer(0)
        if p.geom_type != "Polygon" or p.area < 10:
            continue
        try:
            lv, mn = float(tags.get("building:levels", "")), float(tags.get("building:min_level", ""))
            f = mn / lv if 0 < mn < lv else None
        except ValueError:
            f = None
        polys.append(p)
        low.append(f)
    log(f"  {len(polys)} OSM building bridges (skywalks)")
    return STRtree(polys), polys, low


def osm_building_colours():
    nodes, ways, rels, utm = load_osm()
    polys, cols = [], []
    for refs, tags in ways.values():
        if "building" not in tags or refs[0] != refs[-1]:
            continue
        wall = osm_colour(tags.get("building:colour"), WALL_WORDS, WALL_LIMITS)
        roof = osm_colour(tags.get("roof:colour"), ROOF_WORDS, ROOF_LIMITS)
        if not wall and not roof:
            continue
        c = way_coords(utm, refs)
        if c is None or len(c) < 4:
            continue
        p = Polygon(c)
        if p.is_valid and p.area > 5:
            polys.append(p)
            cols.append((wall, roof))
    log(f"  {len(polys)} OSM buildings carry colour tags")
    return STRtree(polys), polys, cols


def has_windows(function, height):
    if height < 4.5:
        return False
    if function.startswith("31001_1") or function.startswith("31001_3"):
        return True
    if function.startswith("31001_2"):
        return function not in ("31001_2463", "31001_2523", "31001_2513")
    return False


def sign_spot(roofs, cx, cy, flat):
    """Where a sign stands on a building (x, y, z): on its highest part (the tower of a church, not the
    middle of the nave), and there in the middle of the ridge or the flat roof rather than at one end of
    it. roofs: LoD2 roof polygons (exterior ring of x, y, z, then the holes)."""
    if not roofs:
        return float(cx), float(cy), float(flat)
    pts = np.vstack([r[0] for r in roofs])
    zmax = float(pts[:, 2].max())
    hi = pts[pts[:, 2] >= zmax - 0.5]
    mx, my = hi[:, :2].mean(0)
    # the middle of the highest points, if a roof there is (nearly) as high: two ends of one ridge, the
    # corners of a flat roof; not the gap between two towers
    for r in roofs:
        ring = r[0]
        if ring[:, 2].max() < zmax - 0.5 or len(ring) < 3:
            continue
        # with its holes: the middle of a ring-shaped roof (Globe) is the open courtyard, not roof
        if not Polygon(ring[:, :2], [h[:, :2] for h in r[1:] if len(h) >= 3]).buffer(0.3).contains(shapely.Point(mx, my)):
            continue
        a = np.c_[ring[:, 0], ring[:, 1], np.ones(len(ring))]
        k, *_ = np.linalg.lstsq(a, ring[:, 2], rcond=None)
        z = float(k[0] * mx + k[1] * my + k[2])
        if z >= zmax - 1.0:
            return float(mx), float(my), min(z, zmax)
    i = int(np.argmin(np.hypot(hi[:, 0] - mx, hi[:, 1] - my)))
    return float(hi[i, 0]), float(hi[i, 1]), float(hi[i, 2])


def load_buildings(poly):
    tree, opolys, ocols = osm_building_colours()
    sky_tree, sky_polys, sky_low = osm_bridge_parts()
    lod0, lod1 = MeshAcc(), MeshAcc()
    seen = set()
    count = 0
    lm = landmarks.Landmarks()
    age = ages.Ages()  # year built per building, for the time slider
    old = altstadt.Altstadt(load_osm()[0])
    glass_i, chimney_i = PAL(altstadt.hexrgb(altstadt.GLASS)), PAL(altstadt.hexrgb(altstadt.CHIMNEY))
    log("  footprints for party walls ...")
    nb = fenster.Neighbours(glob.glob(os.path.join(RAW, "lod2", "*.gml")), NS)
    styles = defaultdict(int)
    tops = []  # per building: centre x, y, highest roof point z and where it is (x, y), for the signs
    walls = []  # (footprint xy, highest roof point) per building: what stands between a camera and a landmark
    keepout = defaultdict(list)  # chunk -> polygons (UTM xy) where no tree may stand

    def keep(xy):
        x0, y0 = xy.min(0)
        x1, y1 = xy.max(0)
        for ci in range(int((x0 - 4 - E0) // CHUNK), int((x1 + 4 - E0) // CHUNK) + 1):
            for cj in range(int((y0 - 4 - N0) // CHUNK), int((y1 + 4 - N0) // CHUNK) + 1):
                keepout[(ci, cj)].append(xy)
    shapely.prepare(poly)
    for path in sorted(glob.glob(os.path.join(RAW, "lod2", "*.gml"))):
        t = time.time()
        n_before = count
        for _, bel in etree.iterparse(path, tag="{%s}Building" % NS["bldg"], huge_tree=True):
            bid = bel.get("{%s}id" % NS["gml"]) or ""
            surfaces = []
            for kind in ("RoofSurface", "WallSurface"):
                for s in bel.iter("{%s}%s" % (NS["bldg"], kind)):
                    for pg in s.iter("{%s}Polygon" % NS["gml"]):
                        ext = pg.find("gml:exterior", NS)
                        if ext is not None:
                            surfaces.append((kind, [parse_ring(ext)] + [parse_ring(r) for r in pg.findall("gml:interior", NS)]))
            ground = [parse_ring(g) for gs in bel.iter("{%s}GroundSurface" % NS["bldg"])
                      for g in gs.iter("{%s}LinearRing" % NS["gml"])]
            rtype = bel.findtext("bldg:roofType", default="", namespaces=NS)
            function = bel.findtext("bldg:function", default="", namespaces=NS)
            bel.clear()
            while bel.getprevious() is not None:
                del bel.getparent()[0]
            if not surfaces or bid in seen:
                continue
            pts = np.vstack(ground) if ground else np.vstack([r[0] for _, r in surfaces])
            cx, cy = pts[:, 0].mean(), pts[:, 1].mean()
            if not shapely.contains_xy(poly, cx, cy):
                continue
            ch = chunk_of(cx, cy)
            if ch is None:
                continue
            seen.add(bid)
            zmin = min(r[0][:, 2].min() for _, r in surfaces)
            roof_z = [r[0][:, 2] for k, r in surfaces if k == "RoofSurface"]
            zroof_max = max(z.max() for z in roof_z) if roof_z else zmin + 3
            zroof_mean = float(np.mean(np.concatenate(roof_z))) if roof_z else zmin + 3
            height = zroof_max - zmin
            tx, ty, tz = sign_spot([r for k, r in surfaces if k == "RoofSurface"], cx, cy, zmin + 3)
            tops.append((cx, cy, tz, tx, ty))
            walls.append((max(ground, key=len)[:, :2] if ground else pts[:, :2], float(zroof_max)))

            # colours: landmark override > OSM tags > deterministic palette
            if height < 3.2 or function.startswith("51009"):
                wall_c, roof_c = pick(SHEDS, bid, "w"), pick(ROOFS_FLAT, bid, "r")
            else:
                wall_c = pick(WALLS, bid, "w")
                roof_c = pick(ROOFS_FLAT if rtype == "1000" else ROOFS_PITCHED, bid, "r")
            hit = tree.query(shapely.points(cx, cy), predicate="within")
            if len(hit):
                w, r = ocols[hit[0]]
                wall_c = w or wall_c
                roof_c = r or roof_c
            override = lm.match(cx, cy)
            old_town = (not override and altstadt.inside(cx, cy) and height >= 3.2
                        and not function.startswith("51009"))
            if old_town:
                # old town: own palettes and window styles; OSM colour tags still win
                a_wall, a_roof, a_style = old.style(bid, ground, function, height)
                wall_c = (w if len(hit) and (w := ocols[hit[0]][0]) else a_wall)
                roof_c = (r if len(hit) and (r := ocols[hit[0]][1]) else a_roof)
            if override:
                wall_c = override["wall"] or wall_c
                roof_c = landmarks.roof_override(override, ground) or override["roof"] or roof_c
            if override:
                year = landmarks.built(override)
            else:
                fp0 = Polygon(pts[:, :2]).convex_hull if len(pts) >= 3 else None
                year = age.year(cx, cy, fp0)
            # windows by building type (fenster.py): none on churches (modelled below) and on landmarks with
            # their own windows, few on towers, wider rows on large buildings; none on party walls
            fp_w = None
            if ground:
                try:
                    fp_w = Polygon(max(ground, key=len)[:, :2]).buffer(0)
                except Exception:
                    fp_w = None
            win = 0
            if has_windows(function, height):
                win = fenster.style(function, height, fp_w, override, a_style if old_town else None)
            look = None if override else fixed_look(ground)
            if look:
                wall_c, roof_c = hexrgb(look["wall"]), hexrgb(look["roof"])
                win = look["win"] if win else 0
            styles[win] += 1
            wall_i = PAL(wall_c, win, zmin - BASE_H)
            blank_i = PAL(wall_c, 0)
            roof_i = PAL(roof_c, 0)

            # city gates and church towers: the shell above the shaft is rebuilt as low-poly detail
            # (landmarks.details_gate, landmarks.details_moriz)
            cut = landmarks.cuts(override, surfaces) if override else []
            # skywalks (OSM building:part=bridge): LoD2 often has them only in part and as a "roof" down to the
            # ground; a glazed corridor at its storey over the whole OSM length instead, no posts
            sky = None if override else skywalk_part(surfaces, sky_tree, sky_polys, sky_low)
            if sky is not None:
                skywalk(lod0, lod1, ch, surfaces, zmin, *sky, year)
                styles["skywalks"] += 1
                surfaces = []
            # roofed structures (platform canopies, bus station, carports): roof slab on posts, not a block
            elif not override and function == "51009_1610" and (lm.replaces_canopy(cx, cy)
                                                                 or canopy(lod0, ch, surfaces, zmin, roof_i, year)):
                surfaces = []
            # bridges (ALKIS 53001_1800) come as solid blocks down to the ground: deck and piers instead,
            # so the road, path or river below stays visible
            is_bridge = (not override and function == "53001_1800"
                         and bridge(lod0, lod1, ch, surfaces, zmin, PAL(hexrgb(BRIDGE_SIDE), 0),
                                    PAL(hexrgb(BRIDGE_TOP), 0), BRIDGE_YEAR))
            if is_bridge:
                surfaces = []
            kept = [(kind, rings) for kind, rings in surfaces if not (cut and landmarks.is_cut(kind, rings[0], cut))]
            party = [False] * len(kept)
            if win:
                info = [fenster.wall_info(r[0]) if k == "WallSurface" else None for k, r in kept]
                party = nb.party_walls(bid, info)
                styles["party walls"] += sum(party)
            church_shape = None
            if has_windows(function, height):
                if override:
                    church_shape = fenster.CHURCH_LANDMARKS.get(override["key"])
                elif fenster.is_church(function):
                    church_shape = "pointed"
            if church_shape:
                for tv, pi in fenster.church(kept, wall_c, PAL, church_shape, [z for _, z, _ in cut]):
                    lod0.add(ch, tv, pi, year)
                    if override:
                        lod1.add(ch, tv, pi, year)
                styles["churches"] += 1
            for (kind, rings), is_party in zip(kept, party):
                if kind == "WallSurface":
                    rings = [r.copy() for r in rings]
                    for r in rings:
                        r[r[:, 2] <= zmin + 0.05, 2] -= SKIRT
                res = triangulate(rings)
                if res is None:
                    continue
                verts, tris = res
                idx = blank_i if is_party else wall_i
                if kind == "RoofSurface":
                    idx = roof_i
                lod0.add(ch, verts[tris.ravel()], idx, year)
                if override:  # landmarks keep their full shape from afar (Veste, Moriz, ...), no block
                    lod1.add(ch, verts[tris.ravel()], idx, year)
            if override:
                lm.collect(override, surfaces, ch, ground)
            elif old_town and rtype != "1000":
                for tv, pi in old.details(bid, surfaces, zroof_max, PAL(wall_c, 0), roof_i, glass_i, chimney_i, newell):
                    lod0.add(ch, tv, pi, year)

            for gr in ground:
                if len(gr) >= 3:
                    keep(gr[:, :2])
            # LOD1: simplified footprint prism at mean roof height
            if ground and not override and not is_bridge and sky is None:
                g2 = max(ground, key=lambda r: Polygon(r[:, :2]).area if len(r) >= 3 else 0)
                if len(g2) >= 3:
                    fp = Polygon(g2[:, :2]).buffer(0)
                    if fp.geom_type == "Polygon" and fp.area >= 30:
                        add_prism(lod1, ch, fp.simplify(1.2), zmin - SKIRT, zroof_mean, wall_i, roof_i, year)
            count += 1
        log(f"  {os.path.basename(path)}: {count - n_before} buildings ({time.time() - t:.0f}s)")
    log(f"  {count} buildings inside the city; building years: {age.stats}")
    log(f"  old town: {old.count}")
    log(f"  windows: {dict(styles)}")
    extra = lm.details(PAL, height_at)
    for ch, tri_verts, pal_i, year in extra:
        lod0.add(ch, tri_verts, pal_i, year)
        lod1.add(ch, tri_verts, pal_i, year)
        t = tri_verts.reshape(-1, 3, 3)[:, :, :2]
        u, v = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
        area = np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0])
        for tri in t[area > 0.02]:
            keep(tri)
    return lod0, lod1, count, (np.array(tops).reshape(-1, 5), lm.detail_tops, walls), keepout


POST = "#7c7f84"
SKY_GLASS = "#55636f"  # glazed skywalk: tinted glass ...
SKY_FRAME = "#d9d9d4"  # ... between a light deck edge and roof edge
SKY_ROOF = "#a9a8a3"


SKY_MAX_W = 8.0     # a skywalk is a narrow corridor: wider OSM bridges (Kaeser: 17 and 22 m, several storeys
SKY_MAX_AREA = 250  # over a road) are whole buildings and stay LoD2 buildings with windows


def _short_side(p):
    e = np.array(p.minimum_rotated_rectangle.exterior.coords)
    return min(np.hypot(*(e[1] - e[0])), np.hypot(*(e[2] - e[1])))


def skywalk_part(surfaces, tree, polys, low):
    """(OSM outline, bottom fraction) of the narrow building bridge (skywalk) that this LoD2 building is part
    of, else None."""
    roofs = [Polygon(r[0][:, :2]).buffer(0) for k, r in surfaces if k == "RoofSurface" and len(r[0]) >= 3]
    if not roofs:
        return None
    fp = shapely.union_all(roofs)
    if fp.is_empty or fp.area < 5:
        return None
    for i in tree.query(fp, predicate="intersects"):
        o = polys[i]
        if (o.intersection(fp).area > 0.5 * fp.area and o.area <= SKY_MAX_AREA and _short_side(o) <= SKY_MAX_W
                and _short_side(fp) <= SKY_MAX_W):
            return o, low[i]
    return None


def skywalk(lod0, lod1, ch, surfaces, zmin, outline, low, year=0):
    """Closed glazed corridor between two buildings: a box over the LoD2 part and the OSM outline together
    (LoD2 may stop halfway, OSM runs from wall to wall), from its storey (OSM levels, else 4 m under the
    top) to the LoD2 top, 0.6 m longer at both ends so it reaches into the walls. No posts."""
    roofs = [r for k, r in surfaces if k == "RoofSurface"]
    ztop = max(float(r[0][:, 2].max()) for r in roofs) if roofs else zmin + 4.0
    h = ztop - zmin
    z0 = zmin + h * low if low is not None else ztop - 4.0
    z0 = max(min(max(z0, ztop - 6.0), ztop - 3.0), zmin)
    fp = shapely.union_all([outline] + [Polygon(r[0][:, :2]).buffer(0) for r in roofs if len(r[0]) >= 3])
    rect = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:-1]
    e0, e1 = rect[1] - rect[0], rect[2] - rect[1]
    if np.linalg.norm(e0) < np.linalg.norm(e1):
        rect = np.roll(rect, -1, axis=0)
        e0 = e1
    u = e0 / np.linalg.norm(e0)
    rect = rect + np.array([-u, u, u, -u]) * 0.6  # rect[0]->rect[1] runs along u
    box = Polygon(rect)
    glass_i, frame_i, roof_i = PAL(hexrgb(SKY_GLASS), 0), PAL(hexrgb(SKY_FRAME), 0), PAL(hexrgb(SKY_ROOF), 0)
    for acc in (lod0, lod1):
        add_prism(acc, ch, box, z0, z0 + 0.7, frame_i, frame_i, year)          # deck edge
        add_prism(acc, ch, box, z0 + 0.7, ztop - 0.5, glass_i, glass_i, year)  # glass
        add_prism(acc, ch, box, ztop - 0.5, ztop, frame_i, roof_i, year)       # roof edge and roof
        bottom = np.column_stack([rect, np.full(4, z0)])
        if Polygon(rect).exterior.is_ccw:
            bottom = bottom[::-1]
        acc.add(ch, bottom[[0, 1, 2, 0, 2, 3]], frame_i, year)  # soffit, facing down


def canopy(acc, ch, surfaces, zmin, roof_i, year=0):
    """Open roofed structure: the LoD2 roof as a 0.35 m slab plus slim posts down to the ground (rows of
    posts along the long axis, two rows when wider than 6 m). False if the shape does not fit."""
    roofs = [r for k, r in surfaces if k == "RoofSurface"]
    if not roofs:
        return False
    fp = shapely.union_all([Polygon(r[0][:, :2]).buffer(0) for r in roofs if len(r[0]) >= 3])
    zlow = min(float(r[0][:, 2].min()) for r in roofs)
    if fp.is_empty or fp.area < 20 or zlow - zmin < 2.2:
        return False
    for rings in roofs:
        res = triangulate(rings)
        if res is None:
            continue
        verts, tris = res
        acc.add(ch, verts[tris.ravel()], roof_i, year)
        under = verts.copy()
        under[:, 2] -= 0.35
        acc.add(ch, under[tris[:, ::-1].ravel()], roof_i, year)
        o = rings[0]
        for k in range(len(o)):  # slab edge
            p, q = o[k], o[(k + 1) % len(o)]
            pd, qd = p - [0, 0, 0.35], q - [0, 0, 0.35]
            acc.add(ch, np.array([p, pd, qd, p, qd, q]), roof_i, year)
    rect = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:-1]
    e0, e1 = rect[1] - rect[0], rect[2] - rect[1]
    if np.linalg.norm(e0) < np.linalg.norm(e1):
        rect = np.roll(rect, -1, axis=0)
        e0, e1 = e1, e0
    L, W = np.linalg.norm(e0), np.linalg.norm(e1)
    u, v = e0 / L, e1 / W
    rows = [W / 2] if W <= 6 else [1.2, W - 1.2]
    n = max(1, int(round((L - 2) / 9.0)))
    post_i = PAL(hexrgb(POST), 0)
    for r in rows:
        for j in range(n + 1):
            x, y = rect[0] + u * (1.0 + (L - 2) * j / n) + v * r
            if not fp.buffer(-0.2).contains(shapely.points(x, y)):
                continue
            ztop = zlow - 0.35
            for rings in roofs:  # height of the roof slab above the post
                if Polygon(rings[0][:, :2]).buffer(0).contains(shapely.points(x, y)):
                    o = rings[0]
                    nrm = newell(o)
                    if abs(nrm[2]) > 1e-3:
                        ztop = float(o[0, 2] - (nrm[0] * (x - o[0, 0]) + nrm[1] * (y - o[0, 1])) / nrm[2]) - 0.35
            sq = np.array([[x - 0.15, y - 0.15], [x + 0.15, y - 0.15], [x + 0.15, y + 0.15], [x - 0.15, y + 0.15]])
            for k in range(4):
                p, q = sq[k], sq[(k + 1) % 4]
                a, b = [*p, zmin - SKIRT], [*q, zmin - SKIRT]
                c, d = [*q, ztop], [*p, ztop]
                acc.add(ch, np.array([a, b, c, a, c, d]), post_i, year)
    return True


DECK = 1.3
BRIDGE_TOP = "#80818a"   # road surface on the deck
BRIDGE_SIDE = "#b3ada2"  # concrete / sandstone edge and piers
# bridges stand from the 13th-century town on (time slider: not in 1056, when the valley is still open)
BRIDGE_YEAR = ages.TOWN_YEAR
BRIDGE_STONE = "#b5a685"  # short masonry bridges (Veste, Itz footbridges): abutments and piers


@functools.lru_cache(maxsize=1)
def _below_lines():
    """Roads (not on bridges) and waterways: where no bridge pier may stand."""
    _, ways, _, utm = load_osm()
    lines = []
    for nds, tags in ways.values():
        if (tags.get("highway") and tags.get("bridge") is None and tags.get("tunnel") is None) or \
                tags.get("waterway") in ("river", "stream", "canal") or tags.get("railway") == "rail":
            co = way_coords(utm, nds)
            if co is not None and len(co) >= 2:
                lines.append(LineString(co))
    return shapely.STRtree(lines), lines


def bridge(lod0, lod1, ch, surfaces, zmin, wall_i, roof_i, year=0):
    """Bridge deck: the LoD2 top surface as a DECK m slab, plus piers every ~20 m where the deck stands
    more than 3.5 m above the terrain and nothing runs below. False if there is no usable top."""
    roofs = [r for k, r in surfaces if k == "RoofSurface"]
    if not roofs:
        return False
    fp = shapely.union_all([Polygon(r[0][:, :2]).buffer(0) for r in roofs if len(r[0]) >= 3])
    if fp.is_empty or fp.area < 10:
        return False
    for rings in roofs:
        res = triangulate(rings)
        if res is None:
            continue
        verts, tris = res
        for acc in (lod0, lod1):
            acc.add(ch, verts[tris.ravel()], roof_i, year)
            under = verts.copy()
            under[:, 2] -= DECK
            acc.add(ch, under[tris[:, ::-1].ravel()], wall_i, year)
    for poly in getattr(fp, "geoms", [fp]):  # slab edges along the outline of the deck
        o = np.asarray(poly.exterior.coords)[:-1]
        z = np.array([_deck_z(roofs, x, y) for x, y in o])
        for k in range(len(o)):
            j = (k + 1) % len(o)
            p, q = [*o[k], z[k]], [*o[j], z[j]]
            pd, qd = [*o[k], z[k] - DECK], [*o[j], z[j] - DECK]
            for acc in (lod0, lod1):
                acc.add(ch, np.array([p, pd, qd, p, qd, q]), wall_i, year)
    rect = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:-1]
    e0, e1 = rect[1] - rect[0], rect[2] - rect[1]
    if np.linalg.norm(e0) < np.linalg.norm(e1):
        rect = np.roll(rect, -1, axis=0)
        e0, e1 = e1, e0
    L, W = np.linalg.norm(e0), np.linalg.norm(e1)
    u, v = e0 / L, e1 / W
    tree, lines = _below_lines()

    def block(c, du, dv):  # pier from the deck down into the ground, du x dv around c
        z = _deck_z(roofs, *c) - DECK
        zg = float(height_at(*c))
        if z - zg < 1.0:
            return
        ring = [c - u * du - v * dv, c + u * du - v * dv, c + u * du + v * dv, c - u * du + v * dv]
        for k in range(4):
            p, q = ring[k], ring[(k + 1) % 4]
            a, b = [*p, zg - 2.0], [*q, zg - 2.0]
            cc, d = [*q, z], [*p, z]
            for acc in (lod0, lod1):
                acc.add(ch, np.array([a, b, cc, a, cc, d]), wall_i, year)

    short = L < 45.0
    if short:
        wall_i = PAL(hexrgb(BRIDGE_STONE), 0)  # old stone bridges, not concrete
        # short bridges (castle bridges over a moat, footbridges): abutments at both ends carry the deck,
        # so it does not seem to float
        for t in (1.4, L - 1.4):
            block(rect[0] + u * t + v * W / 2, 1.4, W * 0.5)
    n = int(L // (12.0 if short else 20.0))
    if n < 1:
        return True
    inner = fp.buffer(-0.5)
    for j in range(1, n + 1):
        t = L * j / (n + 1)
        c = rect[0] + u * t + v * W / 2
        z = _deck_z(roofs, *c) - DECK
        zg = float(height_at(*c))
        if z - zg < (1.5 if short else 3.5):
            continue
        pier = Polygon([c - u * 0.6 - v * W * 0.3, c + u * 0.6 - v * W * 0.3, c + u * 0.6 + v * W * 0.3,
                        c - u * 0.6 + v * W * 0.3])
        if not inner.contains(pier.centroid):
            continue
        near = tree.query(pier.buffer(2.0 if short else 3.5), predicate="intersects")
        if len(near):
            continue
        block(c, 0.6 if not short else 0.9, W * 0.3 if not short else W * 0.45)
    return True


def _deck_z(roofs, x, y):
    """Height of the deck top at (x, y): plane of the containing (else nearest) top surface."""
    best = None
    pt = shapely.points(x, y)
    for rings in roofs:
        o = rings[0]
        if len(o) < 3:
            continue
        d = Polygon(o[:, :2]).buffer(0).distance(pt)
        if best is None or d < best[0]:
            best = (d, o)
    o = best[1]
    nrm = newell(o)
    if abs(nrm[2]) < 1e-3:
        return float(o[:, 2].max())
    return float(o[0, 2] - (nrm[0] * (x - o[0, 0]) + nrm[1] * (y - o[0, 1])) / nrm[2])


def add_prism(acc, ch, fp, z0, z1, wall_i, roof_i, year=0):
    if fp.is_empty or fp.geom_type != "Polygon":
        return
    ring = np.array(fp.exterior.coords)[:-1]
    if len(ring) < 3:
        return
    if Polygon(ring).exterior.is_ccw is False:
        ring = ring[::-1]
    tris = earcut.triangulate_float64(ring, np.array([len(ring)], dtype=np.uint32)).reshape(-1, 3)
    top = np.column_stack([ring, np.full(len(ring), z1)])
    # earcut keeps input orientation: CCW ring -> upward normal for (a, b, c)
    acc.add(ch, top[tris.ravel()], roof_i, year)
    a = np.column_stack([ring, np.full(len(ring), z0)])
    b = np.column_stack([np.roll(ring, -1, axis=0), np.full(len(ring), z0)])
    c = np.column_stack([np.roll(ring, -1, axis=0), np.full(len(ring), z1)])
    d = np.column_stack([ring, np.full(len(ring), z1)])
    quads = np.stack([a, b, c, a, c, d], axis=1).reshape(-1, 3)
    acc.add(ch, quads, wall_i, year)


# --------------------------------------------------------------------------- ground (OSM)
AREA_STYLES = [
    (lambda t: t.get("landuse") in ("farmland", "farmyard"), "#cfc98a", 1),
    (lambda t: t.get("landuse") in ("meadow", "grass", "village_green", "recreation_ground", "allotments", "orchard",
                                    "plant_nursery")
     or t.get("natural") in ("grassland", "scrub", "heath"), "#93bf63", 2),
    (lambda t: t.get("landuse") in ("residential",), "#d8d4c4", 2),
    (lambda t: t.get("landuse") in ("commercial", "retail", "industrial", "railway", "construction", "brownfield"),
     "#cfc8bb", 2),
    (lambda t: t.get("amenity") in ("school", "university", "hospital", "college", "kindergarten"), "#d9cfbd", 2),
    (lambda t: t.get("landuse") == "cemetery" or t.get("amenity") == "grave_yard", "#86ad6a", 3),
    (lambda t: t.get("leisure") in ("park", "garden", "playground", "golf_course"), "#89c160", 3),
    (lambda t: t.get("leisure") in ("pitch", "stadium", "track"), "#7fb65a", 4),
    (lambda t: t.get("landuse") == "forest" or t.get("natural") == "wood", "#4e8a3e", 4),
    (lambda t: t.get("amenity") == "parking" and t.get("parking") not in ("underground", "multi-storey"), "#a9a8a6", 5),
    (lambda t: t.get("highway") == "pedestrian" or t.get("place") == "square" or t.get("area:highway") == "pedestrian",
     "#cdb594", 6),
    (lambda t: t.get("natural") == "water" or t.get("waterway") == "riverbank" or t.get("landuse") in ("reservoir", "basin"),
     "#4b93c9", 7),
]
ROAD_W = {"motorway": 14, "trunk": 12, "primary": 11, "secondary": 9, "tertiary": 8, "unclassified": 6,
          "residential": 6, "living_street": 5, "service": 3.5, "pedestrian": 5, "track": 2.5,
          "footway": 2, "path": 1.6, "cycleway": 2, "steps": 2, "primary_link": 7, "secondary_link": 6,
          "tertiary_link": 6, "motorway_link": 8, "trunk_link": 8}
ROAD_C = {"pedestrian": "#cdb594", "footway": "#d9c9a6", "path": "#c8b68d", "steps": "#c2b08c",
          "track": "#b59d76", "cycleway": "#c9b9a1", "living_street": "#bdb3a2"}
ASPHALT = "#6f7079"  # main roads
ASPHALT_SIDE = {"residential": "#83848b", "unclassified": "#7e7f86", "service": "#8d8e94"}  # quieter, lighter
SIDEWALK = "#c3c1bb"  # light grey paving, cooler than the beige ground
SIDEWALK_W = 1.8
SIDEWALK_ROADS = ("primary", "secondary", "tertiary", "residential", "unclassified", "primary_link",
                  "secondary_link", "tertiary_link")
BASE = "#a9c47c"
WATER = "#4b93c9"


# Veste: the two inner courtyards are cobbled round their lawns (Bavarian orthophoto DOP20, Commons
# "Veste Coburg Innenhof-20240811-RM-*.jpg"); OSM maps the lanes (surface=sett) and some lawns, the rest is
# traced from the orthophoto. Their trees stand where the orthophoto shows the crowns (none in OSM).
VESTE_COURT = [(641116.6, 5569866.0), (641126.4, 5569880.0), (641143.2, 5569871.6), (641188.0, 5569870.2),
               (641216.0, 5569867.4), (641252.4, 5569868.2), (641269.2, 5569868.8), (641274.8, 5569857.6),
               (641272.0, 5569840.8), (641255.2, 5569832.4), (641238.4, 5569822.6), (641216.0, 5569814.2),
               (641199.2, 5569810.0), (641176.8, 5569818.4), (641140.4, 5569821.2), (641120.8, 5569826.8),
               (641112.4, 5569840.8)]
VESTE_LAWNS = [  # inner courtyard: the round lawn with the well and two trees, the lawn in the north-east corner
    [(641222, 5569862), (641230, 5569866), (641238, 5569864), (641244, 5569858), (641246, 5569850), (641243, 5569842),
     (641236, 5569837), (641228, 5569836), (641222, 5569838)],
    [(641250, 5569868), (641262, 5569868), (641265, 5569855), (641258, 5569840), (641250, 5569845)]]
VESTE_TREES = [(641157, 5569857, -1.9), (641135, 5569856, -1.3), (641143, 5569869, -1.3), (641133, 5569835, -1.2),
               (641163, 5569833, -1.6), (641176, 5569858, -0.9), (641231, 5569855, -1.2), (641236, 5569845, -1.5)]
VESTE_POLY = Polygon(VESTE_COURT)
SETT = ("sett", "cobblestone", "unhewn_cobblestone", "paving_stones")


def cobbled(hw, c, tags):
    """Cobbles: lanes in the old town, and the paved lanes of the Veste (OSM surface=sett)."""
    if altstadt.cobbled_way(hw, c):
        return True
    return tags.get("surface") in SETT and VESTE_POLY.buffer(25.0).contains(shapely.Point(np.asarray(c).mean(axis=0)))


def paving_chunk(tex, big, e0, n0):
    """Old town and Veste chunks: cobbles as a stone pattern (on pixels that are mostly cobbles)."""
    box = utm_box(e0, n0, e0 + CHUNK, n0 + CHUNK)
    if not (altstadt.POLY.intersects(box) or VESTE_POLY.intersects(box)):
        return tex
    key = np.array(altstadt.hexrgb(altstadt.COBBLE), dtype=np.uint8)
    cov = Image.fromarray((np.all(np.asarray(big) == key, axis=2) * 255).astype(np.uint8))
    cov = np.asarray(cov.resize((TEX_PX, TEX_PX), Image.Resampling.BOX)) >= 128
    a = np.asarray(tex).copy()
    a[cov] = key
    tex = altstadt.paving(Image.fromarray(a))
    return altstadt.markt_paving(tex, big, e0, n0, CHUNK)


MARKT_TREES = []  # OSM trees on the Marktplatz and Albertsplatz (UTM, scale), filled by ground_features()
SQUARE_TREE = {"Markt": 0.5, "Albertsplatz": 0.8}  # tree size per square (crowns in the aerial image)


def ground_features():
    """List of drawable features, each (bounds, draw_fn(draw, mask_draw, tf, scale))."""
    nodes, ways, rels, utm = load_osm()
    feats = []

    def add(coords_list, fn):
        allc = np.vstack(coords_list)
        feats.append(((allc[:, 0].min(), allc[:, 1].min(), allc[:, 0].max(), allc[:, 1].max()), fn))

    areas = []
    for refs, tags in ways.values():
        if refs[0] != refs[-1] or not tags:
            continue
        for pred, colr, layer in AREA_STYLES:
            if pred(tags):
                c = way_coords(utm, refs)
                if c is not None and len(c) >= 3:
                    areas.append((layer, colr, [c], [], tags))
                break
    for members, tags in rels.values():
        if tags.get("type") != "multipolygon":
            continue
        for pred, colr, layer in AREA_STYLES:
            if pred(tags):
                outers = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role != "inner"])
                inners = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role == "inner"])
                if outers:
                    areas.append((layer, colr, outers, inners, tags))
                break
    areas.append((2.5, altstadt.COBBLE, [np.array(VESTE_COURT)], [], {}))  # under the lawns
    areas += [(3, "#89c160", [np.array(r, dtype=float)], [], {}) for r in VESTE_LAWNS]
    areas.sort(key=lambda a: a[0])
    squares = {}
    for layer, colr, outers, inners, tags in areas:
        if layer == 6 and altstadt.cobbled_area(outers[0]):
            colr = altstadt.COBBLE  # squares in the old town: cobbles
            if tags.get("name") in altstadt.SQUARES and (tags.get("place") == "square" or tags.get("highway") == "pedestrian"):
                squares[tags["name"]] = outers  # drawn again on top of the paths, see below
        tv = 255 if (tags.get("landuse") == "forest" or tags.get("natural") == "wood") else \
            (70 if (tags.get("leisure") in ("park", "garden") or tags.get("landuse") == "cemetery") else 0)
        # lakes and rivers lie on top of parks and woods in OSM: no trees in the water (islands keep theirs)
        wet = layer == 7

        def fn(d, dm, tf, scale, outers=outers, inners=inners, colr=colr, tv=tv, wet=wet):
            for r in outers:
                d.polygon(tf(r), fill=colr)
                if dm is not None and tv:
                    dm.polygon(tf(r), fill=tv)
            for r in inners:
                d.polygon(tf(r), fill=BASE)
                if dm is not None and tv:
                    dm.polygon(tf(r), fill=0)
            if dm is not None and wet:
                water = Image.new("L", dm.mask_img.size, 0)
                wd = ImageDraw.Draw(water)
                for r in outers:
                    wd.polygon(tf(r), fill=255)
                for r in inners:
                    wd.polygon(tf(r), fill=0)
                dm.mask_img.paste(0, mask=water)
        add(outers, fn)

    for refs, tags in ways.values():
        ww = tags.get("waterway")
        if ww in ("river", "stream", "canal", "ditch", "drain"):
            c = way_coords(utm, refs)
            if c is not None:
                w = {"river": 14, "canal": 8, "stream": 4}.get(ww, 2)

                def fn(d, dm, tf, scale, c=c, w=w):
                    d.line(tf(c), fill=WATER, width=max(1, round(w * scale)), joint="curve")
                    if dm is not None:  # no trees in the stream
                        dm.line(tf(c), fill=0, width=max(1, round(w * scale)))
                add([c], fn)
    for refs, tags in ways.values():
        if tags.get("railway") in ("rail", "light_rail") and tags.get("tunnel") != "yes":
            c = way_coords(utm, refs)
            if c is not None:
                def fn(d, dm, tf, scale, c=c):
                    d.line(tf(c), fill="#7b6d62", width=max(1, round(4 * scale)))
                    if dm is not None:
                        dm.line(tf(c), fill=0, width=max(1, round(8 * scale)))
                add([c], fn)
    roads = []
    for refs, tags in ways.values():
        hw = tags.get("highway")
        if hw in ROAD_W and tags.get("tunnel") != "yes" and tags.get("area") != "yes":
            roads.append((ROAD_W[hw], hw, refs, tags))
    roads.sort(key=lambda r: r[0])
    # sidewalks: drawn first, under all roads. From the OSM sidewalk tags; untagged streets get them on
    # both sides where houses stand nearby (not on country roads); "separate" ones are drawn as footways
    bpolys = [shapely.Polygon(cc) for refs, tags in ways.values() if "building" in tags and refs[0] == refs[-1]
              and (cc := way_coords(utm, refs)) is not None and len(cc) >= 4]
    btree = STRtree(bpolys)
    for w, hw, refs, tags in roads:
        if hw not in SIDEWALK_ROADS or tags.get("bridge") == "yes":
            continue
        c = way_coords(utm, refs)
        if c is None or len(c) < 2 or cobbled(hw, c, tags):
            continue
        sw = tags.get("sidewalk") or tags.get("sidewalk:both")
        left, right = tags.get("sidewalk:left"), tags.get("sidewalk:right")
        if sw in ("both", "yes"):
            sides = (1, -1)
        elif sw in ("left", "right"):
            sides = (1,) if sw == "left" else (-1,)
        elif left or right:
            sides = tuple(sd for sd, v in ((1, left), (-1, right)) if v in ("yes", "both"))
        elif sw is None:
            mid = shapely.LineString(c).interpolate(0.5, normalized=True)
            sides = (1, -1) if len(btree.query(mid, predicate="dwithin", distance=35.0)) else ()
        else:
            sides = ()
        if not sides:
            continue
        line = shapely.LineString(c)
        off = w / 2 + SIDEWALK_W / 2
        parts = [line.offset_curve(sd * off, join_style="mitre", mitre_limit=2.0) for sd in sides]
        parts = [np.array(pp.coords) for pp in parts if not pp.is_empty and pp.geom_type == "LineString"]
        if not parts:
            continue

        def fn(d, dm, tf, scale, parts=parts):
            pw = SIDEWALK_W * scale
            if pw < 0.6:
                return
            for pp in parts:
                d.line(tf(pp), fill=SIDEWALK, width=max(1, round(pw)), joint="curve")
        add(parts, fn)
    for w, hw, refs, tags in roads:
        c = way_coords(utm, refs)
        if c is None:
            continue
        colr = ROAD_C.get(hw, ASPHALT_SIDE.get(hw, ASPHALT))
        if cobbled(hw, c, tags):
            colr = altstadt.COBBLE

        def fn(d, dm, tf, scale, c=c, w=w, colr=colr):
            pw = w * scale
            if pw < 0.6 and colr not in (ASPHALT, altstadt.COBBLE, *ASPHALT_SIDE.values()):
                return  # footpaths vanish at overview scale
            px = tf(c)
            d.line(px, fill=colr, width=max(1, round(pw)), joint="curve")
            if dm is not None:
                dm.line(px, fill=0, width=round(pw) + 2)
            if pw >= 5:
                r = pw / 2
                for x, y in (px[0], px[-1]):
                    d.ellipse([x - r, y - r, x + r, y + r], fill=colr)
        add([c], fn)
    # Marktplatz, Albertsplatz: their own paving patterns (altstadt.markt_paving), over the paths OSM draws
    # across them, and their small trees
    MARKT_TREES[:] = []
    for name, outers in squares.items():
        def fn(d, dm, tf, scale, outers=outers, colr=altstadt.SQUARES[name][0]):
            for r in outers:
                d.polygon(tf(r), fill=colr)
        add(outers, fn)
        mp = shapely.Polygon(outers[0])
        sc = -SQUARE_TREE.get(name, 0.5)  # negative: always leafy
        MARKT_TREES.extend((*utm[nid], sc) for nid, (lon, lat, tags) in nodes.items()
                           if tags.get("natural") == "tree" and nid in utm and mp.contains(shapely.Point(utm[nid])))
    MARKT_TREES.extend(VESTE_TREES)
    # building footprints: flat shapes on the ground (seen in the surroundings, where there are
    # no 3D buildings) and holes in the tree mask
    for refs, tags in ways.values():
        if "building" in tags and refs[0] == refs[-1]:
            c = way_coords(utm, refs)
            if c is not None and len(c) >= 3:
                def fn(d, dm, tf, scale, c=c):
                    d.polygon(tf(c), fill="#c7bdae")
                    if dm is not None:
                        dm.polygon(tf(c), fill=0)
                add([c], fn)
    # no scattered trees in the Veste courtyards: theirs are placed (VESTE_TREES)
    def fn(d, dm, tf, scale):
        if dm is not None:
            dm.polygon(tf(VESTE_COURT), fill=0)
    add([np.array(VESTE_COURT)], fn)
    log(f"  {len(feats)} ground features")
    return feats


def render_ground(feats, tree, e0, n0, size_m, px, with_mask):
    img = Image.new("RGB", (px, px) if isinstance(px, int) else px, BASE)
    w, h = img.size
    sx, sy = w / size_m[0], h / size_m[1]
    mask = Image.new("L", img.size, 0) if with_mask else None
    d = ImageDraw.Draw(img)
    dm = ImageDraw.Draw(mask) if mask is not None else None
    if dm is not None:
        dm.mask_img = mask  # for shapes with holes (lakes with islands)
    n_top = n0 + size_m[1]

    def tf(c):
        return [((x - e0) * sx, (n_top - y) * sy) for x, y in c]

    q = utm_box(e0 - 20, n0 - 20, e0 + size_m[0] + 20, n_top + 20)
    for k in sorted(tree.query(q)):
        feats[k][1](d, dm, tf, sx)
    return img, mask


# --------------------------------------------------------------------------- trees
def scatter_trees(mask_img, e0, n0, cellmask_fn, rng):
    """Jittered sampling of the forest/park mask (1 px = 1 m). Returns UTM (e, n, scale)."""
    m = np.asarray(mask_img)
    H, W = m.shape
    step = 8
    out = []
    for r in range(0, H, step):
        for c in range(0, W, step):
            rr = min(H - 1, r + rng.randrange(step))
            cc = min(W - 1, c + rng.randrange(step))
            v = m[rr, cc]
            if v == 0 or (v < 255 and rng.random() > v / 255):
                continue
            e, n = e0 + cc + 0.5, n0 + CHUNK - rr - 0.5
            if cellmask_fn(e, n):
                out.append((e, n, rng.uniform(0.75, 1.35)))
    return out


# --------------------------------------------------------------------------- terrain export
def rle(bits):
    out, cur, run = [], False, 0
    for b in bits:
        if bool(b) == cur:
            run += 1
        else:
            out.append(run)
            cur, run = bool(b), 1
    out.append(run)
    return out


def skirt_edges(grid, mask):
    """Boundary edges between inside and outside cells -> [x0, z0, y0, x1, z1, y1, ...] in dm."""
    ny, nx = mask.shape
    m = np.pad(mask, 1)
    out = []

    def vert(j, i):
        e = E0 + i * STEP
        n = N1 - j * STEP
        return [e - OX, -(n - OY), grid[j, i] - BASE_H]

    for j in range(ny):
        for i in range(nx):
            if not mask[j, i]:
                continue
            # neighbours in padded coords (j+1, i+1)
            if not m[j, i + 1]:  # north
                out.append(vert(j, i + 1) + vert(j, i))
            if not m[j + 2, i + 1]:  # south
                out.append(vert(j + 1, i) + vert(j + 1, i + 1))
            if not m[j + 1, i]:  # west
                out.append(vert(j, i) + vert(j + 1, i))
            if not m[j + 1, i + 2]:  # east
                out.append(vert(j + 1, i + 1) + vert(j, i + 1))
    return np.round(np.array(out) * 10).astype(int).ravel().tolist()


# --------------------------------------------------------------------------- labels
def labels(poly):
    nodes, ways, rels, utm = load_osm()
    out = []
    for lon, lat, tags in nodes.values():
        if tags.get("place") in ("suburb", "quarter", "village", "hamlet", "neighbourhood", "isolated_dwelling") \
                and tags.get("name"):
            e, n = to_utm(lon, lat)
            if tags["place"] == "isolated_dwelling":
                continue
            inside = bool(shapely.contains_xy(poly, e, n))
            if inside or (tags["place"] in ("village", "town", "suburb") and poly.distance(shapely.points(e, n)) < RING):
                y = float(height_at(e, n)) - BASE_H
                lab = {"name": tags["name"], "x": round(e - OX, 1), "y": round(y, 1), "z": round(-(n - OY), 1),
                       "kind": "place"}
                if not inside:
                    lab["out"] = 1  # neighbouring places, drawn fainter
                out.append(lab)
    return out


# --------------------------------------------------------------------------- main
def main():
    os.makedirs(os.path.join(OUT, "chunks"), exist_ok=True)
    poly = boundary_polygon()
    shapely.prepare(poly)
    grid, mask = terrain()
    chunks = [(i, j) for i in range(NCX) for j in range(NCY)
              if poly.intersects(utm_box(E0 + i * CHUNK, N0 + j * CHUNK, E0 + (i + 1) * CHUNK, N0 + (j + 1) * CHUNK))]
    log(f"{len(chunks)} chunks")

    log("buildings…")
    lod0, lod1, nbuild, roof_tops, keepout = load_buildings(poly)

    log("ground…")
    feats = ground_features()
    ftree = STRtree([utm_box(*b) for b, _ in feats])
    W, H = E1 - E0, N1 - N0
    ring_data, (RE0, RN0, RE1, RN1) = ring.build()
    with open(os.path.join(OUT, "ring.json"), "w") as f:
        json.dump(ring_data, f, separators=(",", ":"))
    ov_px = ((RE1 - RE0) // OVERVIEW_M_PER_PX, (RN1 - RN0) // OVERVIEW_M_PER_PX)
    ov, _ = render_ground(feats, ftree, RE0, RN0, (RE1 - RE0, RN1 - RN0), (ov_px[0] * 2, ov_px[1] * 2), False)
    ov = ov.resize(ov_px, Image.Resampling.BOX)
    ov.quantize(colors=96, method=Image.Quantize.MEDIANCUT).convert("RGB").save(os.path.join(OUT, "overview.png"), optimize=True)

    per = CHUNK // STEP
    rng = random.Random(42)
    stats = {}

    def inside_cell(e, n):
        i = int((e - E0) // STEP)
        j = int((N1 - n) // STEP)
        return 0 <= j < mask.shape[0] and 0 <= i < mask.shape[1] and bool(mask[j, i])

    for (i, j) in chunks:
        t = time.time()
        e0, n0 = E0 + i * CHUNK, N0 + j * CHUNK
        col0 = i * per
        row0 = (N1 - (n0 + CHUNK)) // STEP
        h = grid[row0:row0 + per + 1, col0:col0 + per + 1]
        cm = mask[row0:row0 + per, col0:col0 + per]
        _, tmask = render_ground(feats, ftree, e0, n0, (CHUNK, CHUNK), CHUNK, True)
        # no trees in buildings, monuments and arcades: keep the trunks 2 m away from them
        keep_img = Image.new("L", tmask.size, 255)
        kd = ImageDraw.Draw(keep_img)
        for poly_xy in keepout.get((i, j), ()):
            kd.polygon([(x - e0, n0 + CHUNK - y) for x, y in poly_xy], fill=0)
        tmask = ImageChops.darker(tmask, keep_img.filter(ImageFilter.MinFilter(5)))
        big, _ = render_ground(feats, ftree, e0, n0, (CHUNK, CHUNK), TEX_PX * TEX_SS, False)
        tex = big.resize((TEX_PX, TEX_PX), Image.Resampling.BOX)
        tex = paving_chunk(tex, big, e0, n0)
        tex = tex.quantize(colors=96, method=Image.Quantize.MEDIANCUT)
        tex.save(os.path.join(OUT, "chunks", f"g_{i}_{j}.png"), optimize=True)  # palette PNG: a third of the size
        trees = scatter_trees(tmask, e0, n0, inside_cell, rng)
        rng.shuffle(trees)
        # the small leafy trees on the Marktplatz and Albertsplatz (OSM); a negative scale tells the app: always leafy
        trees = [(e, n, sc) for e, n, sc in MARKT_TREES if e0 <= e < e0 + CHUNK and n0 <= n < n0 + CHUNK] + trees
        tarr = []
        if trees:
            te = np.array(trees)
            ty = height_at(te[:, 0], te[:, 1]) - BASE_H
            tarr = np.round(np.column_stack([(te[:, 0] - OX) * 10, ty * 10, -(te[:, 1] - OY) * 10, te[:, 2] * 100])
                            ).astype(int).ravel().tolist()
        c = {"h": np.clip(np.round((h - BASE_H) * 10), 0, None).astype(int).ravel().tolist(),
             "m": rle(cm.ravel()), "t": tarr}
        b1 = lod1.export((i, j))
        if b1:
            c["b"] = b1[0]
        with open(os.path.join(OUT, "chunks", f"c_{i}_{j}.json"), "w") as f:
            json.dump(c, f, separators=(",", ":"))
        b0 = lod0.export((i, j))
        if b0:
            with open(os.path.join(OUT, "chunks", f"b_{i}_{j}.json"), "w") as f:
                json.dump(b0[0], f, separators=(",", ":"))
        stats[f"{i}_{j}"] = {"b0": b0[1] if b0 else 0, "b1": b1[1] if b1 else 0, "t": len(trees)}
        log(f"  chunk {i},{j}: lod0 {stats[f'{i}_{j}']['b0']} lod1 {stats[f'{i}_{j}']['b1']} trees {len(trees)}"
            f" ({time.time() - t:.0f}s)")


    lm_labels = landmarks.labels(height_at, *roof_tops)
    lm_labels += history.build(height_at)  # walls, moats and lost gates for the time slider
    # landmark texts, tours and POIs are added by content.py (also run on its own after text edits)
    meta = {
        "crs": "EPSG:25832",
        "origin": [OX, OY, BASE_H],
        "bounds": [E0, N0, E1, N1],
        "outer": [RE0, RN0, RE1, RN1],
        "chunk": CHUNK,
        "nx": NCX,
        "ny": NCY,
        "step": STEP,
        "chunks": stats,
        "palette": PAL.items,
        "labels": lm_labels + labels(poly),
        "buildings": nbuild,
        "attribution": "Geodaten: © Bayerische Vermessungsverwaltung (CC BY 4.0) · Karte: © OpenStreetMap-Mitwirkende (ODbL)"
                       " · Fahrplan: gtfs.de / DELFI e.V. (CC BY 4.0)",
        # a new build gets a new version: browsers keep the chunks in their data cache per version (web/src/datacache.js)
        "version": time.strftime("%Y%m%d-%H%M%S"),
    }
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
    tot0 = sum(s["b0"] for s in stats.values())
    tot1 = sum(s["b1"] for s in stats.values())
    log(f"done: {nbuild} buildings, LOD0 {tot0} / LOD1 {tot1} triangles, "
        f"{sum(s['t'] for s in stats.values())} trees, {len(meta['labels'])} labels, {len(PAL.items)} colours")
    import content
    content.main()


if __name__ == "__main__":
    main()
