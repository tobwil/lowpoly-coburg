#!/usr/bin/env python3
"""Buses and trains for Coburg from the gtfs.de free feeds (DELFI e.V., CC BY 4.0).

The free feeds have no shapes.txt, so the path between two consecutive stops is routed on the
OSM network (rails for trains, drivable roads for buses). Vehicles are later animated by
interpolating along these paths between the scheduled departure and arrival.

Output: web/public/data/transit.json
  routes  [{n: short name, t: "bus"|"rv"|"fv", a: agency}]
  heads   destination names
  paths   [{p: [x, z, y, ...] in dm (scene frame), v: [d0, d1, ...] visible distance ranges in m}]
  dates   service dates (YYYYMMDD, Europe/Berlin) covered, starting today
  trips   [[route, head, id index, date bitmask, path, t0, t1, seq_from, seq_to, ...], ...]  t in s after midnight
  ids     GTFS trip_id per trip (also written to rt-ids.json for the realtime function)
  stops   stop names
  ts      per trip: the stop (index into stops) at the end of each of its segments, for "next stop"
"""
import csv
import io
import json
import os
import sys
import time
import zipfile
from collections import defaultdict

import networkx as nx
import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString

from geo import BASE_H, OUT, OX, OY, RAW, boundary_polygon, to_utm
from osm import load_osm
from terrain import height_at

def _service_dates(n=8):
    """Today (Europe/Berlin) and the following days: realtime needs the real trip ids of each date."""
    import datetime
    import zoneinfo
    today = datetime.datetime.now(zoneinfo.ZoneInfo("Europe/Berlin")).date()
    if os.environ.get("TRANSIT_START"):
        today = datetime.datetime.strptime(os.environ["TRANSIT_START"], "%Y%m%d").date()
    return [(today + datetime.timedelta(days=k)).strftime("%Y%m%d") for k in range(n)]


DATES = _service_dates()
FEEDS = {"fv_free": "fv", "rv_free": "rv", "nv_free": "bus"}
SELECT_BUFFER = 5000  # m around the city: stops used for segments entering/leaving
RAIL_TYPES = {2} | set(range(100, 118)) | {109, 400, 401, 402, 403}
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def rows(z, name):
    return csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig"))


def hms(s):
    h, m, sec = s.split(":")
    return int(h) * 3600 + int(m) * 60 + int(sec)


def active_services(z):
    """service_id -> bitmask over DATES."""
    import datetime
    wd = [WEEKDAYS[datetime.datetime.strptime(d, "%Y%m%d").weekday()] for d in DATES]
    out = defaultdict(int)
    for r in rows(z, "calendar.txt"):
        for k, date in enumerate(DATES):
            if r["start_date"] <= date <= r["end_date"] and r[wd[k]] == "1":
                out[r["service_id"]] |= 1 << k
    pos = {d: k for k, d in enumerate(DATES)}
    for r in rows(z, "calendar_dates.txt"):
        k = pos.get(r["date"])
        if k is None:
            continue
        if r["exception_type"] == "1":
            out[r["service_id"]] |= 1 << k
        else:
            out[r["service_id"]] &= ~(1 << k)
    return {k: v for k, v in out.items() if v}


def load_feed(feed, kind, poly, big):
    z = zipfile.ZipFile(os.path.join(RAW, "gtfs", feed + ".zip"))
    sid, lon, lat, names = [], [], [], {}
    for r in rows(z, "stops.txt"):
        names[r["stop_id"]] = r["stop_name"]
        sid.append(r["stop_id"])
        lon.append(float(r["stop_lon"]))
        lat.append(float(r["stop_lat"]))
    e, n = to_utm(np.array(lon), np.array(lat))
    near = shapely.contains_xy(big, e, n)
    ins = shapely.contains_xy(poly, e, n)
    stops = {s: (float(a), float(b), bool(c)) for s, a, b, c in zip(sid, e, n, ins)}
    near_ids = {s for s, k in zip(sid, near) if k}
    routes = {r["route_id"]: r for r in rows(z, "routes.txt")}
    agencies = {r["agency_id"]: r["agency_name"] for r in rows(z, "agency.txt")}
    services = active_services(z)
    trips = {}
    for r in rows(z, "trips.txt"):
        if r["service_id"] in services:
            trips[r["trip_id"]] = (r["route_id"], r["service_id"])
    log(f"{feed}: {len(near_ids)} stops near Coburg, {len(trips)} active trips")
    kept = {}
    t = time.time()

    def flush(tid, lst):
        # keep stops near the city plus their direct neighbours (segments entering/leaving)
        if not lst or not any(r[3] in near_ids for r in lst):
            return
        lst.sort()
        keep = set()
        for k, r in enumerate(lst):
            if r[3] in near_ids:
                keep.update((k - 1, k, k + 1))
        sel = [lst[k] for k in sorted(keep) if 0 <= k < len(lst)]
        kept[tid] = (sel, lst[-1][3])

    with z.open("stop_times.txt") as fh:
        reader = csv.reader(io.TextIOWrapper(fh, "utf-8-sig"))
        hdr = next(reader)
        ti, ai, di, si, qi = (hdr.index(c) for c in ("trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"))
        hi = hdr.index("stop_headsign") if "stop_headsign" in hdr else None
        cur, buf = None, []
        for row in reader:
            tid = row[ti]
            if tid != cur:
                flush(cur, buf)
                cur, buf = tid, []
            if tid not in trips:
                continue
            buf.append((int(row[qi]), hms(row[ai]), hms(row[di]), row[si], row[hi] if hi is not None else ""))
        flush(cur, buf)
    log(f"  stop_times scanned in {time.time() - t:.0f}s, {len(kept)} trips touch the area")
    out = []
    for tid, (lst, last_stop) in kept.items():
        if len(lst) < 2 or not any(stops[s[3]][2] for s in lst):
            continue
        route = routes[trips[tid][0]]
        rtype = int(route["route_type"])
        mode = kind
        if kind == "bus" and rtype in RAIL_TYPES:
            mode = "rv"
        name = (route["route_short_name"] or route["route_long_name"] or "").strip()
        head = next((s[4] for s in lst if s[4]), "") or names.get(last_stop, "")
        out.append({"id": tid, "mode": mode, "name": name, "agency": agencies.get(route["agency_id"], ""),
                    "head": head, "days": services[trips[tid][1]],
                    "stops": [(s[3], s[1], s[2], s[0], names.get(s[3], "")) for s in lst]})
    return out, stops


# ---------------------------------------------------------------- routing on OSM
DRIVE = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary",
         "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street",
         "service", "busway", "road", "pedestrian"}


def build_graph(kind):
    nodes, ways, _, utm = load_osm()
    g = nx.Graph()
    for refs, tags in ways.values():
        if kind == "rail":
            ok = tags.get("railway") in ("rail", "light_rail") and tags.get("service") not in ("yard",)
        else:
            ok = tags.get("highway") in DRIVE and tags.get("access") not in ("private", "no") \
                and tags.get("service") not in ("parking_aisle", "driveway")
        if not ok:
            continue
        for a, b in zip(refs[:-1], refs[1:]):
            if a in utm and b in utm:
                pa, pb = utm[a], utm[b]
                w = ((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) ** 0.5
                if kind == "bus" and tags.get("highway") in ("service", "pedestrian"):
                    w *= 1.6  # prefer real streets over service lanes
                g.add_edge(a, b, weight=w)
    ids = np.array(list(g.nodes))
    xy = np.array([utm[i] for i in ids])
    edges = [(u, v, LineString([utm[u], utm[v]])) for u, v in g.edges]
    etree = shapely.STRtree([e[2] for e in edges])
    log(f"graph {kind}: {g.number_of_nodes()} nodes, {g.number_of_edges()} edges")
    return g, ids, xy, cKDTree(xy), dict(utm), edges, etree


STATS = defaultdict(int)


def snap(G, p, max_d=250.0):
    """Project a stop onto the nearest network edge and insert it there as a temporary node,
    so paths start and end on the track/road instead of at the platform or kerb."""
    g, ids, xy, tree, utm, edges, etree = G
    pt = shapely.points(p[0], p[1])
    k = int(etree.query_nearest(pt, max_distance=max_d)[0]) if len(etree.query_nearest(pt, max_distance=max_d)) else -1
    if k < 0:
        return None
    u, v, line = edges[k]
    d = line.project(pt)
    q = line.interpolate(d)
    key = ("snap", round(q.x, 1), round(q.y, 1))
    if key not in g:
        g.add_edge(key, u, weight=max(d, 0.01))
        g.add_edge(key, v, weight=max(line.length - d, 0.01))
        utm[key] = (q.x, q.y)
    return key


def route_path(G, a, b, poly=None):
    """Shortest path on the OSM graph between the stops snapped onto it. A stop far outside the
    covered network is reached via the network exit that minimises (path length + straight
    distance to the stop)."""
    g, ids, xy, tree, utm, edges, etree = G
    straight = [tuple(a), tuple(b)]
    sa, sb = snap(G, a), snap(G, b)
    if sa is None and sb is None:
        STATS["straight"] += 1
        return straight
    try:
        if sa is not None and sb is not None:
            path = nx.bidirectional_dijkstra(g, sa, sb, weight="weight")[1]
            pts = [utm[n] for n in path]
        else:
            src, far = (sa, b) if sa is not None else (sb, a)
            dist, paths = nx.single_source_dijkstra(g, src, weight="weight")
            # leave the network only outside the city, and never cut across it on the straight remainder
            cost = sorted(dist, key=lambda nd: dist[nd] + ((utm[nd][0] - far[0]) ** 2 + (utm[nd][1] - far[1]) ** 2) ** 0.5)
            best = None
            for nd in cost[:400]:
                x, y = utm[nd]
                if poly is not None and shapely.contains_xy(poly, x, y):
                    continue
                if poly is not None and LineString([(x, y), tuple(far)]).intersection(poly).length > 40:
                    continue
                best = nd
                break
            if best is None:
                STATS["no-exit"] += 1
                return None
            path = paths[best]
            pts = [utm[n] for n in path] + [tuple(far)]  # far end is outside the city anyway
            if sa is None:
                pts = pts[::-1]
            STATS["exit"] += 1
    except nx.NetworkXNoPath:
        STATS["straight"] += 1
        return straight
    if len(pts) < 2:
        pts = [pts[0], pts[0]]
    line = LineString(pts)
    direct = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
    if direct > 50 and line.length > 3.2 * direct + 300:
        STATS["straight"] += 1
        return straight
    STATS["routed"] += 1
    return pts


def finish_path(pts, poly, rail, etree=None):
    """Simplify, densify, attach heights, compute inside-city distance ranges."""
    line = LineString(pts).simplify(1.5)
    if line.length < 1:
        line = LineString(pts)
    n = max(2, int(line.length // 10) + 1)
    d = np.linspace(0, line.length, n)
    xy = np.array([line.interpolate(x).coords[0] for x in d])
    y = height_at(xy[:, 0], xy[:, 1]) - BASE_H
    if rail and len(y) > 5:  # rails run on embankments/bridges: smooth the profile
        k = min(15, len(y) // 2 * 2 - 1)
        pad = np.pad(y, k // 2, mode="edge")
        y = np.convolve(pad, np.ones(k) / k, mode="valid")
    inside = shapely.contains_xy(poly, xy[:, 0], xy[:, 1])
    if etree is not None:
        # only show vehicles where they really are on a road / track
        pts_ = shapely.points(xy[:, 0], xy[:, 1])
        (qi, _), dd = etree.query_nearest(pts_, return_distance=True)
        near = np.zeros(len(xy), bool)
        near[qi] = dd < 15
        inside &= near
    vis = []
    k = 0
    while k < len(inside):
        if inside[k]:
            s = k
            while k + 1 < len(inside) and inside[k + 1]:
                k += 1
            vis += [round(float(d[s]), 1), round(float(d[k]), 1)]
        k += 1
    p = np.column_stack([xy[:, 0] - OX, -(xy[:, 1] - OY), y + (0.4 if rail else 0.2)])
    return {"p": np.round(p * 10).astype(int).ravel().tolist(), "v": vis}


def main():
    poly = boundary_polygon()
    big = poly.buffer(SELECT_BUFFER)
    trips, stops = [], {}
    for feed, kind in FEEDS.items():
        t, s = load_feed(feed, kind, poly, big)
        trips += t
        stops.update({(feed, k): v for k, v in s.items()})
        for tr in t:
            tr["feed"] = feed
    log(f"{len(trips)} trips in total")

    graphs = {"rail": build_graph("rail"), "bus": build_graph("bus")}
    path_index, paths = {}, []
    route_index, routes = {}, []
    head_index, heads = {}, []
    ids, records = [], []
    stop_index, stop_names, trip_stops = {}, [], []
    t = time.time()
    for tr in trips:
        rail = tr["mode"] != "bus"
        key_r = (tr["name"], tr["mode"], tr["agency"])
        if key_r not in route_index:
            route_index[key_r] = len(routes)
            routes.append({"n": tr["name"], "t": tr["mode"], "a": tr["agency"]})
        if tr["head"] not in head_index:
            head_index[tr["head"]] = len(heads)
            heads.append(tr["head"])
        # [route, head, trip id index, date mask, (path, t0, t1, seq_from, seq_to) ...]
        rec = [route_index[key_r], head_index[tr["head"]], len(ids), tr["days"]]
        st = tr["stops"]
        ends = []
        for (sa, _, dep, qa, _), (sb, arr, _, qb, nb) in zip(st[:-1], st[1:]):
            a = stops[(tr["feed"], sa)]
            b = stops[(tr["feed"], sb)]
            if not (a[2] or b[2]):
                # both ends outside: only keep if the straight line crosses the city
                if not LineString([a[:2], b[:2]]).intersects(poly):
                    continue
            ka = (round(a[0]), round(a[1]))
            kb = (round(b[0]), round(b[1]))
            pk = ("rail" if rail else "bus", ka, kb)
            if pk not in path_index:
                pts = route_path(graphs[pk[0]], a[:2], b[:2], poly)
                fp = finish_path(pts, poly, rail, graphs[pk[0]][6]) if pts else {"v": []}
                if not fp["v"]:
                    path_index[pk] = -1
                else:
                    path_index[pk] = len(paths)
                    paths.append(fp)
            pi = path_index[pk]
            if pi >= 0 and arr >= dep:
                rec += [pi, dep, arr, qa, qb]
                if nb not in stop_index:
                    stop_index[nb] = len(stop_names)
                    stop_names.append(nb)
                ends.append(stop_index[nb])
        if len(rec) > 4:
            ids.append(tr["id"])
            records.append(rec)
            trip_stops.append(ends)
    log(f"routed {len(paths)} paths in {time.time() - t:.0f}s: {dict(STATS)}")
    for k, d in enumerate(DATES):
        log(f"  {d}: {sum(1 for r in records if r[3] >> k & 1)} trips")
    out = {"routes": routes, "heads": heads, "paths": paths, "dates": DATES, "trips": records, "ids": ids,
           "stops": stop_names, "ts": trip_stops, "source": "Fahrplan: gtfs.de / DELFI e.V. (CC BY 4.0)"}
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "transit.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    # trip ids for the realtime function (it filters the nationwide GTFS-RT feed to these)
    with open(os.path.join(OUT, "rt-ids.json"), "w") as f:
        json.dump(ids, f, separators=(",", ":"))
    log("transit.json", os.path.getsize(os.path.join(OUT, "transit.json")) // 1024, "KB,", len(ids), "trips")


if __name__ == "__main__":
    main()
