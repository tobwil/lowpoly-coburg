"""Points of interest for the visitor layer: museums, parking garages, toilets, tourist info.
Restaurants, cafés and hotels are left out on purpose: the map is about sights and getting around.

Museums and information offices come from OpenStreetMap (ODbL); poi_extra.json adds checked visitor
details to them (opening hours, prices, ticket links). Parking and toilets come only from poi_curated.json,
checked against the operators' lists: OSM has many unnamed or private garages and toilets there, and
naming them after the nearest street invented places that do not exist.
Output: data/out/poi.json
"""
import json
import os
import re

import shapely
import shapely.ops

from geo import BASE_H, OUT, boundary_polygon, local_xz, to_utm, to_wgs
from osm import load_osm, way_coords
from terrain import height_at

HERE = os.path.dirname(os.path.abspath(__file__))
CATS = ["museum", "parking", "toilets", "info"]
CURATED_ONLY = {"parking", "toilets"}  # these categories are never taken from OSM


def category(t):
    if t.get("tourism") in ("museum", "gallery"):
        return "museum"
    if t.get("amenity") == "parking" and t.get("parking") in ("multi-storey", "underground"):
        return "parking"
    if t.get("amenity") == "toilets":
        return "toilets"
    if t.get("tourism") == "information" and t.get("information") in ("office", "visitor_centre"):
        return "info"
    return None


def slugify(s):
    s = s.lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss"), ("é", "e"), ("è", "e")):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def address(t):
    st, no = t.get("addr:street"), t.get("addr:housenumber")
    if not st:
        return None
    return f"{st} {no}" if no else st


def build():
    nodes, ways, rels, utm = load_osm()
    poly = boundary_polygon()
    raw = []
    for oid, (lon, lat, t) in nodes.items():
        c = category(t)
        if c:
            e, n = utm.get(oid, (None, None))
            raw.append((f"n{oid}", c, t, e, n))
    for oid, (refs, t) in ways.items():
        c = category(t)
        if c:
            xy = way_coords(utm, refs)
            if xy is not None and len(xy):
                e, n = xy.mean(axis=0)
                raw.append((f"w{oid}", c, t, float(e), float(n)))
    extra = json.load(open(os.path.join(HERE, "poi_extra.json")))
    curated = json.load(open(os.path.join(HERE, "poi_curated.json")))
    skip = set(curated["skip"])

    def place(c, name, e, n):
        x, z = local_xz(e, n)
        y = float(height_at(e, n)) - BASE_H
        lon, lat = to_wgs(e, n)
        return {"c": c, "n": name, "x": round(x, 1), "y": round(y, 1), "z": round(z, 1),
                "ll": [round(float(lat), 6), round(float(lon), 6)], "_utm": (e, n)}

    items, slugs = [], set()

    def add(it, key):
        s = slugify(it["n"]) or key
        if s in slugs:
            s = f"{s}-{key}"
        slugs.add(s)
        it["id"] = s
        items.append(it)

    for oid, c, t, e, n in raw:
        if c in CURATED_ONLY or e is None or not shapely.contains_xy(poly, e, n):
            continue
        name = t.get("name")
        if not name or name in skip or "schule" in name.lower():
            continue
        it = place(c, name, e, n)
        for key, tags in (("oh", ("opening_hours",)), ("w", ("website", "contact:website", "url")),
                          ("ph", ("phone", "contact:phone")), ("cap", ("capacity",)),
                          ("fee", ("fee",)), ("wc", ("wheelchair",)), ("op", ("operator",)),
                          ("ohu", ("opening_hours:url",)), ("ch", ("charge",))):
            for k in tags:
                if t.get(k):
                    it[key] = t[k].strip('"')
                    break
        for key in ("w", "ohu"):  # only plain web addresses become links (never javascript: or data:)
            if key in it and not re.fullmatch(r"https?://[^\s\"'<>]+", it[key]):
                del it[key]
        a = address(t)
        if a:
            it["a"] = a
        ex = extra.get(name)
        if ex:
            it.update(ex)
        it["osm"] = oid
        add(it, oid)

    for k, cur in enumerate(curated["items"]):
        e, n = to_utm(cur["ll"][1], cur["ll"][0])
        if not shapely.contains_xy(poly, e, n):
            raise ValueError(f"curated place outside the city: {cur['n']}")
        it = place(cur["c"], cur["n"], e, n)
        it.update({key: v for key, v in cur.items() if key not in ("c", "n", "ll")})
        if it.get("price") == "@garage":
            it["price"] = curated["garage_price"]
        add(it, it.get("osm") or f"c{k}")
    add_views(items, nodes, ways, utm)
    items.sort(key=lambda i: (CATS.index(i["c"]), i["n"]))
    with open(os.path.join(OUT, "poi.json"), "w") as f:
        json.dump({"cats": CATS, "items": items}, f, ensure_ascii=False, separators=(",", ":"))
    counts = {c: sum(1 for i in items if i["c"] == c) for c in CATS}
    print("poi:", len(items), counts)
    return items


def add_views(items, nodes, ways, utm):
    """"view": the compass heading (scene azimuth) the map's camera looks from when a place is opened,
    so it shows the front of the building it is in. Museums in a landmark share the landmark's view;
    others use the building's main entrance or the street of their address. Open places (car parks,
    toilets in a park) keep the visitor's heading."""
    import landmarks
    lms = []
    for lm in landmarks.LANDMARKS:
        fp = landmarks.footprint(*lm["osm"]) if lm["label"] else None
        if fp is not None and fp.geom_type == "Polygon":
            lms.append((fp.buffer(3.0), landmarks.front_view(lm["label"], fp, lm["osm"], nodes, ways, utm)))
    blds, ids = [], []
    for oid, (refs, t) in ways.items():
        if "building" in t:
            xy = way_coords(utm, refs)
            if xy is not None and len(xy) >= 3:
                blds.append(shapely.Polygon(xy).buffer(0))
                ids.append(oid)
    tree = shapely.STRtree(blds)
    for it in items:
        e, n = it.pop("_utm")
        pt = shapely.Point(e, n)
        view = next((v for area, v in lms if area.contains(pt)), None)
        if view is None:
            inside = [k for k in tree.query(pt.buffer(1.0)) if blds[k].distance(pt) < 1.0]
            near = [k for k in tree.query(pt.buffer(12.0)) if blds[k].distance(pt) < 12.0]
            if inside:
                k = min(inside, key=lambda k: blds[k].area)
                street = re.sub(r"\s*\d.*$", "", it.get("a", "")).strip() or None
                view = landmarks.front_view(None, blds[k], ("way", ids[k]), nodes, ways, utm, street)
            elif near:  # the point is in the street in front of the door: look from there at the house
                k = min(near, key=lambda k: blds[k].distance(pt))
                q = shapely.ops.nearest_points(blds[k], pt)[0]
                view = landmarks._scene_az(e - q.x, n - q.y)
        if view is not None:
            it["view"] = view


if __name__ == "__main__":
    build()
