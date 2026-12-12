"""Step 5: walking routes of the paper rounds over the OSM footpaths -> CACHE/routes.json.
The stations stand where the stops of the digital old-town tour (data/tours.json) stand."""
import json
import math
import os

import networkx as nx

from common import CACHE, data_file, load_json
from rounds import ROUNDS, TOUR_ORDER

# walking cost per kind of way (lower = preferred)
WALK = {"pedestrian": 0.8, "footway": 0.9, "living_street": 0.9, "steps": 1.0, "path": 1.0, "track": 1.1, "residential": 1.0,
        "service": 1.05, "unclassified": 1.0, "cycleway": 1.1, "tertiary": 1.15, "secondary": 1.3, "primary": 1.5,
        "tertiary_link": 1.2, "secondary_link": 1.3, "primary_link": 1.5}


def main():
    feat = load_json(os.path.join(CACHE, 'features.json'))
    tour = next(t for t in load_json(data_file('tours.json')) if t['id'] == 'altstadt')
    path = tour['path']  # segment k leads from stop k to stop k + 1
    mark = dict(zip(TOUR_ORDER, [(path[0][0], path[0][1])] + [(s[-2], s[-1]) for s in path]))
    g = nx.Graph()
    for r in feat['highway']:
        f = WALK.get(r['t'])
        if not f:
            continue
        pts = [tuple(p) for p in r['p']]
        for a, b in zip(pts, pts[1:]):
            g.add_edge(a, b, weight=f * math.dist(a, b), d=math.dist(a, b))
    g = g.subgraph(max(nx.connected_components(g), key=len)).copy()
    nodes = list(g.nodes)

    def near(p):
        return min(nodes, key=lambda n: (n[0] - p[0]) ** 2 + (n[1] - p[1]) ** 2)

    out = {}
    for key, rd in ROUNDS.items():
        seq = rd['stops'] + ([rd['stops'][0]] if rd['loop'] else [])
        segs, total = [], 0
        for a, b in zip(seq, seq[1:]):
            way = nx.shortest_path(g, near(mark[a]), near(mark[b]), weight='weight')
            total += sum(g[u][v]['d'] for u, v in zip(way, way[1:]))
            segs.append([mark[a]] + way + [mark[b]])
        out[key] = {'stops': seq, 'pts': [mark[s] for s in seq], 'segs': segs, 'len': round(total)}
        print(key, len(rd['stops']), 'stations', round(total), 'm')
    with open(os.path.join(CACHE, 'routes.json'), 'w') as f:
        json.dump(out, f)


if __name__ == '__main__':
    main()
