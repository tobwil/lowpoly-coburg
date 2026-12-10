"""Load the OSM cells in data/raw/osm into plain dicts (deduplicated), with UTM coordinates."""
import functools
import glob
import os
import xml.etree.ElementTree as ET

import numpy as np

from geo import RAW, to_utm


@functools.lru_cache(maxsize=1)
def load_osm():
    nodes, ways, rels = {}, {}, {}
    for path in sorted(glob.glob(os.path.join(RAW, "osm", "*.osm"))):
        for _, el in ET.iterparse(path):
            tag = el.tag
            if tag not in ("node", "way", "relation"):
                continue
            oid = int(el.get("id"))
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            if tag == "node":
                if oid not in nodes:
                    nodes[oid] = (float(el.get("lon")), float(el.get("lat")), tags)
            elif tag == "way":
                if oid not in ways:
                    ways[oid] = ([int(n.get("ref")) for n in el.findall("nd")], tags)
            else:
                members = [(m.get("type"), int(m.get("ref")), m.get("role")) for m in el.findall("member")]
                if oid not in rels or len(members) > len(rels[oid][0]):
                    rels[oid] = (members, tags)
            el.clear()
    ids = np.fromiter(nodes.keys(), dtype=np.int64, count=len(nodes))
    lon = np.fromiter((v[0] for v in nodes.values()), dtype=np.float64, count=len(nodes))
    lat = np.fromiter((v[1] for v in nodes.values()), dtype=np.float64, count=len(nodes))
    e, n = to_utm(lon, lat)
    utm = dict(zip(ids.tolist(), zip(e.tolist(), n.tolist())))
    return nodes, ways, rels, utm


def way_coords(utm, refs):
    pts = [utm[r] for r in refs if r in utm]
    if len(pts) < 2:
        return None
    return np.array(pts)


def assemble_rings(utm, ways, way_ids):
    """Join member ways of a multipolygon into closed rings (best effort)."""
    segs = [list(ways[w][0]) for w in way_ids if w in ways]
    rings = []
    while segs:
        cur = segs.pop()
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for k, s in enumerate(segs):
                if s[0] == cur[-1]:
                    cur += s[1:]
                elif s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s[:-1] + cur
                elif s[0] == cur[0]:
                    cur = s[::-1][:-1] + cur
                else:
                    continue
                segs.pop(k)
                changed = True
                break
        c = way_coords(utm, cur)
        if c is not None and len(c) >= 3:
            rings.append(c)
    return rings
