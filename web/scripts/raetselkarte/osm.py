"""Step 1: OpenStreetMap around the old town and the Veste -> CACHE/features.json (local coordinates).
Buildings, streets with names, parks/woods/water (also multipolygons) and the monument positions."""
import json
import os
import time
import urllib.error
import urllib.request

from lxml import etree
from pyproj import Transformer
from shapely.geometry import LineString
from shapely.ops import linemerge, polygonize

from common import CACHE, MONUMENTS, OX, OY

CELLS = ["10.9595,50.2533,10.9715,50.2598", "10.9715,50.2533,10.9835,50.2598",
         "10.9595,50.2598,10.9715,50.2662", "10.9715,50.2598,10.9835,50.2662"]


def fetch():
    files = []
    for k, bbox in enumerate(CELLS):
        path = os.path.join(CACHE, f'osm_{k}.osm')
        if not os.path.exists(path):
            for attempt in range(6):
                try:
                    req = urllib.request.Request(f'https://api.openstreetmap.org/api/0.6/map?bbox={bbox}', headers={'User-Agent': 'minicoburg-raetselkarte'})
                    with urllib.request.urlopen(req, timeout=180) as r, open(path, 'wb') as f:
                        f.write(r.read())
                    break
                except urllib.error.HTTPError as e:  # 429: too many requests, wait and try again
                    print('osm', bbox, e.code); time.sleep(15 * (attempt + 1))
            time.sleep(2)
        files.append(path)
    return files


def main():
    t = Transformer.from_crs(4326, 25832, always_xy=True)
    nodes, ways, rels = {}, {}, []
    for f in fetch():
        for _, el in etree.iterparse(f, tag=("node", "way", "relation")):
            tags = {c.get("k"): c.get("v") for c in el.findall("tag")}
            if el.tag == "node":
                nodes[el.get("id")] = (float(el.get("lon")), float(el.get("lat")))
            elif el.tag == "way":
                ways[el.get("id")] = ([c.get("ref") for c in el.findall("nd")], tags)
            else:
                rels.append(([(m.get("ref"), m.get("role")) for m in el.findall("member") if m.get("type") == "way"], tags))
            el.clear()
    ids = list(nodes)
    xs, ys = t.transform([nodes[i][0] for i in ids], [nodes[i][1] for i in ids])
    loc = {i: (round(x - OX, 1), round(OY - y, 1)) for i, x, y in zip(ids, xs, ys)}
    out = {"building": [], "highway": [], "green": [], "wood": [], "water": [], "river": [], "monuments": {}}
    for name, (nid, r) in MONUMENTS.items():
        if str(nid) in loc:
            out["monuments"][name] = [*loc[str(nid)], r]

    def kind_of(tags):
        if tags.get("leisure") in ("park", "garden", "playground") or tags.get("landuse") in ("grass", "meadow", "village_green", "cemetery"):
            return "green"
        if tags.get("landuse") == "forest" or tags.get("natural") == "wood":
            return "wood"
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            return "water"
        return None

    for refs, tags in ways.values():
        pts = [loc[r] for r in refs if r in loc]
        if len(pts) < 2:
            continue
        if "building" in tags:
            out["building"].append({"p": pts, "n": tags.get("name", "")})
        elif "highway" in tags and tags.get("area") != "yes":
            out["highway"].append({"p": pts, "t": tags["highway"], "n": tags.get("name", "")})
        elif kind_of(tags):
            out[kind_of(tags)].append({"p": pts})
        elif tags.get("waterway") in ("river", "stream", "canal"):
            out["river"].append({"p": pts, "t": tags["waterway"]})
    for members, tags in rels:
        if tags.get("type") != "multipolygon":
            continue
        kind = "building" if "building" in tags else kind_of(tags)
        if not kind:
            continue
        lines = [LineString([loc[r] for r in ways[ref][0] if r in loc]) for ref, role in members
                 if role == "outer" and ref in ways and sum(r in loc for r in ways[ref][0]) > 1]
        for pg in polygonize(linemerge(lines) if lines else []):
            p = [(round(x, 1), round(y, 1)) for x, y in pg.exterior.coords]
            out[kind].append({"p": p, "n": tags.get("name", "")} if kind == "building" else {"p": p})
    with open(os.path.join(CACHE, 'features.json'), 'w') as f:
        json.dump(out, f)
    print({k: len(v) for k, v in out.items()})


if __name__ == '__main__':
    main()
