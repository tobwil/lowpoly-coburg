"""Walking routes for the guided tours: the way between two stops along the OSM footpath and street
network (lanes, footpaths, steps, the paths through the Hofgarten), as shown on the map."""
import glob
import os

import networkx as nx
import numpy as np
import shapely
from shapely.geometry import LineString

from geo import OX, OY, RAW
from osm import load_osm

# ways a pedestrian can use; big roads count a little longer so quiet lanes win when it is close
WALK = {"pedestrian": 0.85, "footway": 0.9, "living_street": 0.9, "steps": 1.0, "path": 1.0, "track": 1.1,
        "residential": 1.0, "service": 1.05, "unclassified": 1.0, "cycleway": 1.1, "tertiary": 1.1,
        "secondary": 1.2, "primary": 1.3, "tertiary_link": 1.2, "secondary_link": 1.3, "primary_link": 1.3,
        "corridor": 1.0}
NO = ("no", "private")
SNAP_MAX = 300.0


def walk_graph():
    nodes, ways, _, utm = load_osm()
    g = nx.Graph()
    for refs, tags in ways.values():
        f = WALK.get(tags.get("highway"))
        if f is None or tags.get("foot") in NO or tags.get("area") == "yes":
            continue
        if tags.get("access") in NO and tags.get("foot") not in ("yes", "designated", "permissive"):
            continue
        for a, b in zip(refs[:-1], refs[1:]):
            if a in utm and b in utm:
                pa, pb = utm[a], utm[b]
                g.add_edge(a, b, weight=f * ((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) ** 0.5)
    # keep the largest connected piece only (stray paths inside courtyards etc.)
    g = g.subgraph(max(nx.connected_components(g), key=len)).copy()
    edges = [(u, v, LineString([utm[u], utm[v]])) for u, v in g.edges]
    return g, dict(utm), edges, shapely.STRtree([e[2] for e in edges])


def snap(G, p):
    """Put a point onto the nearest way as a temporary node (so a route starts in front of the building)."""
    g, utm, edges, tree = G
    pt = shapely.points(p[0], p[1])
    hit = tree.query_nearest(pt, max_distance=SNAP_MAX)
    if not len(hit):
        return None
    u, v, line = edges[int(hit[0])]
    d = line.project(pt)
    q = line.interpolate(d)
    key = ("snap", round(q.x, 1), round(q.y, 1))
    if key not in g:
        w = g[u][v]["weight"] / max(line.length, 1e-6)
        g.add_edge(key, u, weight=max(d * w, 0.01))
        g.add_edge(key, v, weight=max((line.length - d) * w, 0.01))
        utm[key] = (q.x, q.y)
    return key


def leg(G, a, b):
    """[(e, n), ...] walking from a to b, or None"""
    g, utm, _, _ = G
    sa, sb = snap(G, a), snap(G, b)
    if sa is None or sb is None:
        return None
    try:
        path = nx.bidirectional_dijkstra(g, sa, sb, weight="weight")[1]
    except nx.NetworkXNoPath:
        return None
    pts = [utm[n] for n in path]
    if len(pts) < 2:
        return None
    return list(LineString(pts).simplify(1.0).coords)


def add_paths(tours, labels):
    """tour["path"]: one flat list [x0, z0, x1, z1, ...] (scene coordinates) per leg between stops."""
    if not glob.glob(os.path.join(RAW, "osm", "*.osm")):
        print("tour paths: no OSM data, skipped")
        return
    G = walk_graph()
    by_name = {lab["name"]: lab for lab in labels}
    n_ok = n_fail = 0
    for tour in tours:
        legs = []
        for s0, s1 in zip(tour["stops"][:-1], tour["stops"][1:]):
            a, b = by_name[s0["lm"]], by_name[s1["lm"]]
            pts = leg(G, (a["x"] + OX, OY - a["z"]), (b["x"] + OX, OY - b["z"]))
            if pts is None:
                print(f"  tour {tour['id']}: no walking route {s0['lm']} -> {s1['lm']}")
                legs.append([])
                n_fail += 1
                continue
            xy = np.array(pts)
            flat = np.column_stack([xy[:, 0] - OX, -(xy[:, 1] - OY)]).round(1).ravel().tolist()
            legs.append(flat)
            n_ok += 1
        tour["path"] = legs
    print(f"tour paths: {n_ok} legs routed, {n_fail} without route")
