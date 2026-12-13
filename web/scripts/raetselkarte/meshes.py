"""Step 2: cut the landmarks out of the built model (data/chunks/b_*.json) -> CACHE/lm/<slug>.json.
A landmark keeps the connected surface pieces that lie mostly inside its OSM footprint (or a circle around it),
so neighbouring houses that share a wall fall away."""
import json
import os
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely import contains_xy
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

from common import CACHE, OX, OY, data_file, load_json, slug

LANDMARKS = ['Rathaus', 'Stadthaus', 'Spitaltor', 'Judentor', 'Ketschentor', 'Schloss Ehrenburg', 'St. Moriz', 'Landestheater',
             'Veste Coburg', 'Münzmeisterhaus', 'Gymnasium Casimirianum', 'Palais Edinburgh', 'Bürglaß-Schlösschen', 'Salvatorkirche',
             'Naturkundemuseum']
# footprint from a circle (x radius of the label's fit circle) where OSM has no matching building outline
CIRCLE = {'Spitaltor': 1.45, 'Judentor': 1.6, 'Ketschentor': 1.9, 'Schloss Ehrenburg': 0.88, 'Veste Coburg': 1.0}
# (buffer around the OSM outline in m, share of a piece that must lie inside)
TUNE = {'St. Moriz': (2.0, 0.8), 'Münzmeisterhaus': (1.5, 0.8), 'Gymnasium Casimirianum': (2.0, 0.75)}
# only the front building along this line (scene x, z) and this deep, cut triangle by triangle: in OSM and in the model the
# Rathaus is one piece with its wings round the courtyard, which crowded the market square on paper (Tobias, 13.12.);
# it is drawn from the market side (render.AZ), so the cut faces stay behind
CLIP = {'Rathaus': ([(-586, 235.6), (-549, 250.5)], 16.0)}


def main():
    meta = load_json(data_file('meta.json'))
    feat = load_json(os.path.join(CACHE, 'features.json'))
    pal = np.array([p[:3] for p in meta['palette']], dtype=float)
    b0, b1 = meta['bounds'][0], meta['bounds'][1]
    polys = [pg for pg in (Polygon(b['p']).buffer(0) for b in feat['building'] if len(b['p']) >= 4) if pg.area > 4]
    tree = STRtree(polys)
    todo = {l['name']: l['fit'] for l in meta['labels'] if l['kind'] == 'landmark' and l['name'] in LANDMARKS}
    for name, (x, z, r) in feat['monuments'].items():
        todo[name] = [x, z, r]
        CIRCLE[name] = 1.0
    keys = set()
    for fx, fz, fr in todo.values():
        for dx in (-fr, fr):
            for dz in (-fr, fr):
                keys.add((int((fx + dx + OX - b0) // 1000), int((OY - fz - dz - b1) // 1000)))
    chunks = []
    for i, j in sorted(keys):
        if f'{i}_{j}' not in meta['chunks']:
            continue
        d = load_json(data_file(f'chunks/b_{i}_{j}.json'))
        chunks.append((np.array(d['p'], dtype=float).reshape(-1, 3) / 10.0, np.array(d['i']).reshape(-1, 3), np.array(d['c'])))
    os.makedirs(os.path.join(CACHE, 'lm'), exist_ok=True)
    for name, (fx, fz, fr) in todo.items():
        circ = Point(fx, fz).buffer(fr * 1.02)
        mine = [pg for pg in (polys[k] for k in tree.query(circ)) if pg.centroid.within(circ) or pg.intersection(circ).area > 0.6 * pg.area]
        buf, share_min = TUNE.get(name, (2.5, 0.6))
        zone = unary_union(mine).buffer(buf) if mine and name not in CIRCLE else Point(fx, fz).buffer(fr * CIRCLE.get(name, 1.0))
        tris, cols = [], []
        clip = LineString(CLIP[name][0]).buffer(CLIP[name][1], cap_style='flat') if name in CLIP else None
        for p, i, c in chunks:
            cen = p[i].mean(axis=1)
            sel = np.where((np.abs(cen[:, 0] - fx) < fr * 1.6 + 25) & (np.abs(cen[:, 2] - fz) < fr * 1.6 + 25))[0]
            if not len(sel):
                continue
            f = i[sel]
            a = coo_matrix((np.ones(f.size), (np.repeat(np.arange(len(f)), 3), f.ravel())), shape=(len(f), len(p))).tocsr()
            k, lab = connected_components(a @ a.T, directed=False)
            inside = contains_xy(zone, cen[sel, 0], cen[sel, 2]).astype(float)
            share = np.bincount(lab, weights=inside, minlength=k) / np.bincount(lab, minlength=k)
            keep = sel[share[lab] >= share_min]
            if clip is not None:
                keep = keep[contains_xy(clip, p[i[keep]].mean(axis=1)[:, 0], p[i[keep]].mean(axis=1)[:, 2])]
            tris.append(p[i[keep]]); cols.append(pal[c[i[keep][:, 0]]])
        t = np.concatenate(tris); c = np.concatenate(cols)
        with open(os.path.join(CACHE, 'lm', slug(name) + '.json'), 'w') as fh:
            json.dump({'name': name, 'c': [fx, fz, fr], 'p': np.round(t.reshape(-1), 2).tolist(), 'col': c.astype(int).reshape(-1).tolist()}, fh)
        print(name, len(t), 'triangles')


if __name__ == '__main__':
    main()
