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


def _snap_at(G, p, k):
    """Temporary node where the way edges[k] passes closest to p; returns (node, distance)."""
    g, utm, edges, _ = G
    u, v, line = edges[k]
    pt = shapely.points(p[0], p[1])
    d = line.project(pt)
    q = line.interpolate(d)
    key = ("snap", round(q.x, 1), round(q.y, 1))
    if key not in g:
        w = g[u][v]["weight"] / max(line.length, 1e-6)
        g.add_edge(key, u, weight=max(d * w, 0.01))
        g.add_edge(key, v, weight=max((line.length - d) * w, 0.01))
        utm[key] = (q.x, q.y)
    return key, float(shapely.distance(pt, q))


def snap(G, p, extra=25.0, n=8):
    """Candidate start/end points: the nearest way and the other ways at most `extra` m further away.
    A stop's point lies inside its building, and the single nearest way is often a side path that the
    route can only reach with a detour (a V-shaped loop at the end); the router picks the best one."""
    _, _, edges, tree = G
    pt = shapely.points(p[0], p[1])
    hit = tree.query_nearest(pt, max_distance=SNAP_MAX)
    if not len(hit):
        return []
    d0 = float(shapely.distance(pt, edges[int(hit[0])][2]))
    near = tree.query(pt, predicate="dwithin", distance=d0 + extra)
    near = sorted((float(shapely.distance(pt, edges[int(k)][2])), int(k)) for k in near)[:n]
    return [_snap_at(G, p, k) for _, k in near]


def route(G, stops):
    """One walking line per leg through all stops [(e, n), ...]. Each stop gets a single point on a way
    (so legs meet), chosen together with the legs so that the whole tour is shortest (Viterbi over the
    candidates from snap()). Returns a list of [(e, n), ...] or None per leg."""
    g, utm, _, _ = G
    cands = [snap(G, p) for p in stops]
    if any(not c for c in cands):
        return [None] * (len(stops) - 1)
    best = [{k: (d, None) for k, d in cands[0]}]  # node -> (cost, previous node)
    paths = []  # per leg: {(prev, node): path}
    for i in range(1, len(stops)):
        cur, legp = {}, {}
        reach = 3 * float(np.hypot(*np.subtract(stops[i], stops[i - 1]))) + 600  # no detours beyond that
        for pk, (pc, _) in best[-1].items():
            dist, pth = nx.single_source_dijkstra(g, pk, cutoff=reach, weight="weight")
            for k, d in cands[i]:
                if k in dist and (k not in cur or pc + dist[k] + d < cur[k][0]):
                    cur[k] = (pc + dist[k] + d, pk)
                    legp[(pk, k)] = pth[k]
        if not cur:
            return [None] * (len(stops) - 1)
        best.append(cur)
        paths.append(legp)
    node = min(best[-1], key=lambda k: best[-1][k][0])
    out = []
    for i in range(len(stops) - 1, 0, -1):
        prev = best[i][node][1]
        pts = [utm[n] for n in paths[i - 1][(prev, node)]]
        out.append(list(LineString(pts).simplify(1.0).coords) if len(pts) >= 2 else None)
        node = prev
    return out[::-1]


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
        pts_all = [(by_name[st["lm"]]["x"] + OX, OY - by_name[st["lm"]]["z"]) for st in tour["stops"]]
        for k, pts in enumerate(route(G, pts_all)):
            if pts is None:
                print(f"  tour {tour['id']}: no walking route {tour['stops'][k]['lm']} -> {tour['stops'][k + 1]['lm']}")
                legs.append([])
                n_fail += 1
                continue
            xy = np.array(pts)
            flat = np.column_stack([xy[:, 0] - OX, -(xy[:, 1] - OY)]).round(1).ravel().tolist()
            legs.append(flat)
            n_ok += 1
        tour["path"] = legs
    print(f"tour paths: {n_ok} legs routed, {n_fail} without route")
