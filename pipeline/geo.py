"""Shared geography helpers: paths, CRS transforms, the Coburg city boundary."""
import functools
import os
import xml.etree.ElementTree as ET

from pyproj import Transformer
from shapely.geometry import LineString, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
WORK = os.path.join(ROOT, "data", "work")
OUT = os.path.join(ROOT, "web", "public", "data")

_to_utm = Transformer.from_crs(4326, 25832, always_xy=True)
_to_wgs = Transformer.from_crs(25832, 4326, always_xy=True)


def to_utm(lon, lat):
    return _to_utm.transform(lon, lat)


def to_wgs(e, n):
    return _to_wgs.transform(e, n)


def utm_box(e0, n0, e1, n1):
    return box(e0, n0, e1, n1)


@functools.lru_cache(maxsize=1)
def boundary_polygon():
    """City of Coburg (OSM relation 62717) as a shapely polygon in EPSG:25832."""
    root = ET.parse(os.path.join(RAW, "coburg_boundary.osm")).getroot()
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.iter("node")}
    ways = {w.get("id"): [nd.get("ref") for nd in w.iter("nd")] for w in root.iter("way")}
    rel = next(r for r in root.iter("relation") if r.get("id") == "62717")
    lines = []
    for m in rel.iter("member"):
        if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("ref") in ways:
            pts = [to_utm(*nodes[r]) for r in ways[m.get("ref")] if r in nodes]
            if len(pts) >= 2:
                lines.append(LineString(pts))
    polys = list(polygonize(linemerge(lines)))
    poly = unary_union(polys)
    if poly.geom_type == "MultiPolygon":
        poly = max(poly.geoms, key=lambda p: p.area)
    return Polygon(poly.exterior)


# ---------------------------------------------------------------- area & scene frame
CHUNK = 1000  # metres per streaming chunk
E0, E1 = 634000, 648000  # city boundary bbox snapped to chunks
N0, N1 = 5565000, 5574000
NCX, NCY = (E1 - E0) // CHUNK, (N1 - N0) // CHUNK
OX, OY = 640600.0, 5569400.0  # scene origin (Altstadt)
BASE_H = 250.0  # metres above sea level mapped to y = 0
TERRAIN_STEP = 10  # metres between terrain vertices


def local_xz(e, n):
    return e - OX, -(n - OY)

RING = 1500  # metres of surrounding land ("Umland") shown around the city, without buildings
