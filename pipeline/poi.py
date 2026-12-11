"""Points of interest for the visitor layer: museums, food, hotels, parking garages, toilets, tourist info.

Source is OpenStreetMap (ODbL); a few entries get curated visitor details from poi_extra.json
(opening hours and ticket links of Veste and Ehrenburg, checked against the official sites).
Output: data/out/poi.json
"""
import json
import os
import re

import numpy as np
import shapely

from geo import BASE_H, OUT, boundary_polygon, local_xz, to_wgs
from osm import load_osm, way_coords
from terrain import height_at

HERE = os.path.dirname(os.path.abspath(__file__))
CATS = ["museum", "food", "hotel", "parking", "toilets", "info"]
FOOD = {"restaurant", "cafe", "pub", "bar", "biergarten", "fast_food", "ice_cream"}
PRIVATE = {"private", "no", "permit", "customers", "employees", "residents"}


def category(t):
    if t.get("tourism") in ("museum", "gallery"):
        return "museum"
    if t.get("amenity") in FOOD:
        return "food"
    if t.get("tourism") in ("hotel", "guest_house", "hostel", "motel", "apartment"):
        return "hotel"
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


def street_index(ways, utm):
    """Named streets as sampled points, to name garages that carry no name."""
    pts, names = [], []
    for refs, t in ways.values():
        if t.get("highway") and t.get("name") and t.get("highway") not in ("footway", "path", "steps", "cycleway"):
            xy = way_coords(utm, refs)
            if xy is None:
                continue
            for p in xy:
                pts.append(p)
                names.append(t["name"])
    from scipy.spatial import cKDTree
    return cKDTree(np.array(pts)), names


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
    tree, snames = street_index(ways, utm)
    extra = json.load(open(os.path.join(HERE, "poi_extra.json")))

    items, slugs = [], set()
    for oid, c, t, e, n in raw:
        if e is None or not shapely.contains_xy(poly, e, n):
            continue
        name = t.get("name")
        if c == "parking":
            if t.get("access") in PRIVATE:
                continue
            if not name:
                _, k = tree.query([e, n])
                name = f"Parkhaus {snames[k]}" if t.get("parking") == "multi-storey" else f"Tiefgarage {snames[k]}"
        elif c == "toilets":
            if t.get("access") in PRIVATE:
                continue
            if not name:
                _, k = tree.query([e, n])
                name = f"WC {snames[k]}"
        elif not name or "schule" in name.lower():
            continue
        x, z = local_xz(e, n)
        y = float(height_at(e, n)) - BASE_H
        lon, lat = to_wgs(e, n)
        it = {"c": c, "n": name, "x": round(x, 1), "y": round(y, 1), "z": round(z, 1),
              "ll": [round(float(lat), 6), round(float(lon), 6)]}
        for key, tags in (("oh", ("opening_hours",)), ("w", ("website", "contact:website", "url")),
                          ("ph", ("phone", "contact:phone")), ("cu", ("cuisine",)), ("cap", ("capacity",)),
                          ("fee", ("fee",)), ("wc", ("wheelchair",)), ("op", ("operator",)),
                          ("ohu", ("opening_hours:url",)), ("ch", ("charge",))):
            for k in tags:
                if t.get(k):
                    it[key] = t[k].strip('"')
                    break
        if "w" in it and not re.fullmatch(r"https?://[^\s\"']+", it["w"]):
            del it["w"]
        a = address(t)
        if a:
            it["a"] = a
        if c == "food":
            it["k"] = t.get("amenity")
        if c == "hotel":
            it["k"] = t.get("tourism")
            if t.get("stars"):
                it["st"] = t["stars"]
        ex = extra.get(name)
        if ex:
            it.update(ex)
        it["osm"] = oid
        s = slugify(it["n"]) or oid
        if s in slugs:
            s = f"{s}-{oid}"
        slugs.add(s)
        it["id"] = s
        items.append(it)
    items.sort(key=lambda i: (CATS.index(i["c"]), i["n"]))
    with open(os.path.join(OUT, "poi.json"), "w") as f:
        json.dump({"cats": CATS, "items": items}, f, ensure_ascii=False, separators=(",", ":"))
    counts = {c: sum(1 for i in items if i["c"] == c) for c in CATS}
    print("poi:", len(items), counts)
    return items


if __name__ == "__main__":
    build()
