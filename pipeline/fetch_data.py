#!/usr/bin/env python3
"""Download all raw data for Coburg into data/raw (idempotent: existing files are kept).

  boundary   OSM relation 62717 (Stadt Coburg)                     -> coburg_boundary.osm
  lod2       LoD2 CityGML, 2 km tiles, Bayerische Vermessungsverw.  -> lod2/<E>_<N>.gml
  dgm1       1 m terrain GeoTIFF, 1 km tiles                        -> dgm1/<E>_<N>.tif
  osm        OSM API /map in adaptive bounding boxes                -> osm/<n>.osm
  gtfs       gtfs.de free feeds (fv, rv, nv)                        -> gtfs/<feed>.zip

Usage: python3 pipeline/fetch_data.py [boundary|lod2|dgm1|osm|gtfs ...]
"""
import concurrent.futures as cf
import os
import sys
import time
import urllib.error
import urllib.request

from geo import RAW, RING, boundary_polygon, to_wgs, utm_box

UA = {"User-Agent": "lowpoly-coburg-build/0.2"}


def get(url, path, timeout=300):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return "cached"
    tmp = path + ".part"
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    os.replace(tmp, path)
    return "ok"


def fetch_boundary():
    os.makedirs(RAW, exist_ok=True)
    print(get("https://api.openstreetmap.org/api/0.6/relation/62717/full", os.path.join(RAW, "coburg_boundary.osm")))


def tiles(size_km, buffer_m=0):
    poly = boundary_polygon().buffer(buffer_m)
    minx, miny, maxx, maxy = poly.bounds
    s = size_km * 1000
    out = []
    for e in range(int(minx // s) * s, int(maxx) + 1, s):
        for n in range(int(miny // s) * s, int(maxy) + 1, s):
            if poly.intersects(utm_box(e, n, e + s, n + s)):
                out.append((e // 1000, n // 1000))
    return out


def fetch_many(jobs, workers=4):
    with cf.ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(get, u, p): p for u, p in jobs}
        for f in cf.as_completed(futs):
            try:
                print(os.path.basename(futs[f]), f.result(), flush=True)
            except Exception as e:  # keep going, report at the end
                print("FAILED", futs[f], e, flush=True)


def fetch_lod2():
    d = os.path.join(RAW, "lod2")
    os.makedirs(d, exist_ok=True)
    fetch_many([(f"https://download1.bayernwolke.de/a/lod2/citygml/{e}_{n}.gml", os.path.join(d, f"{e}_{n}.gml"))
                for e, n in tiles(2, 300)])


def fetch_dgm1():
    d = os.path.join(RAW, "dgm1")
    os.makedirs(d, exist_ok=True)
    fetch_many([(f"https://download1.bayernwolke.de/a/dgm/dgm1/{e}_{n}.tif", os.path.join(d, f"{e}_{n}.tif"))
                for e, n in tiles(1, RING + 300)], workers=6)


def fetch_osm():
    """OSM API allows 50,000 nodes per /map call: start with ~1.5 km cells, split on HTTP 400."""
    d = os.path.join(RAW, "osm")
    os.makedirs(d, exist_ok=True)
    poly = boundary_polygon().buffer(RING + 400)
    minx, miny, maxx, maxy = poly.bounds
    queue = []
    step = 1500
    for e in range(int(minx), int(maxx) + 1, step):
        for n in range(int(miny), int(maxy) + 1, step):
            box = utm_box(e, n, e + step, n + step)
            if poly.intersects(box):
                queue.append((e, n, e + step, n + step))
    done = 0
    while queue:
        e0, n0, e1, n1 = queue.pop()
        name = os.path.join(d, f"c_{int(e0)}_{int(n0)}_{int(e1 - e0)}.osm")
        if os.path.exists(name):
            continue
        # the UTM square is slightly rotated against lon/lat: take all four corners plus a margin,
        # otherwise thin wedges between neighbouring cells are never downloaded
        corners = [to_wgs(x, y) for x in (e0 - 30, e1 + 30) for y in (n0 - 30, n1 + 30)]
        lon0, lat0 = min(c[0] for c in corners), min(c[1] for c in corners)
        lon1, lat1 = max(c[0] for c in corners), max(c[1] for c in corners)
        url = f"https://api.openstreetmap.org/api/0.6/map?bbox={lon0:.6f},{lat0:.6f},{lon1:.6f},{lat1:.6f}"
        for attempt in range(4):
            try:
                get(url, name, timeout=180)
                done += 1
                print("osm", os.path.basename(name), flush=True)
                break
            except urllib.error.HTTPError as err:
                if err.code in (400, 509) and (e1 - e0) > 200:  # too many nodes: split in four
                    h = (e1 - e0) / 2
                    queue += [(e0, n0, e0 + h, n0 + h), (e0 + h, n0, e1, n0 + h),
                              (e0, n0 + h, e0 + h, n1), (e0 + h, n0 + h, e1, n1)]
                    print("split", os.path.basename(name), flush=True)
                    break
                time.sleep(5 * (attempt + 1))
            except Exception as err:
                print("retry", os.path.basename(name), err, flush=True)
                time.sleep(5 * (attempt + 1))
        time.sleep(0.5)  # be polite to the OSM API
    print("osm cells:", done)


def fetch_gtfs():
    d = os.path.join(RAW, "gtfs")
    os.makedirs(d, exist_ok=True)
    fetch_many([(f"https://download.gtfs.de/germany/{f}/latest.zip", os.path.join(d, f"{f}.zip"))
                for f in ("fv_free", "rv_free", "nv_free")], workers=3)


if __name__ == "__main__":
    steps = sys.argv[1:] or ["boundary", "lod2", "dgm1", "osm", "gtfs"]
    for s in steps:
        print("==", s, flush=True)
        globals()["fetch_" + s]()
