"""Terrain grid from DGM1 tiles + the city-boundary cell mask.

grid[j, i]  height (m a.s.l.) at E0 + i*STEP, N1 - j*STEP        (j = 0 is the north edge)
mask[j, i]  True if the STEP x STEP cell with that NW corner lies inside the city boundary

The 10 m grid smooths the ground. Next to buildings it can then rise above the real ground and swallow
the bottom of the walls (on slopes, at terraces and retaining walls). carve() lowers the grid there until
the terrain mesh, exactly as the browser triangulates it, lies at or below the DGM1 ground around every
LoD2 building and around the arcade wings (the lowest ground within 2 m, so walls on steps are not buried).
"""
import functools
import glob
import math
import os

import numpy as np
import shapely
import tifffile
from lxml import etree
from scipy import ndimage

from geo import E0, E1, N0, N1, RAW, TERRAIN_STEP as STEP, WORK, boundary_polygon

CACHE = os.path.join(WORK, "terrain.npz")


def _build():
    nx = (E1 - E0) // STEP + 1
    ny = (N1 - N0) // STEP + 1
    grid = np.full((ny, nx), np.nan, dtype=np.float32)
    r = 2  # 5x5 m averaging window
    tiles = {}
    for path in glob.glob(os.path.join(RAW, "dgm1", "*.tif")):
        with tifffile.TiffFile(path) as tf:
            page = tf.pages[0]
            arr = page.asarray()
            tie = page.tags[33922].value
        x0, y0 = int(round(tie[3])), int(round(tie[4]))
        # lowest ground within 2 m: where a building or wall stands on a step (Veste, terraces), the
        # foot of the wall is on the lower level, and the terrain must not ramp up its face
        tiles[(x0, y0)] = ndimage.minimum_filter(arr, size=5, mode="nearest")
        h, w = arr.shape
        i0 = max(0, math.ceil((x0 - E0) / STEP))
        i1 = min(nx - 1, (x0 + w - 1 - E0) // STEP)
        j0 = max(0, math.ceil((N1 - y0) / STEP))
        j1 = min(ny - 1, (N1 - (y0 - h + 1)) // STEP)
        for j in range(j0, j1 + 1):
            row = y0 - (N1 - j * STEP)
            rs, re_ = max(row - r, 0), min(row + r + 1, h)
            for i in range(i0, i1 + 1):
                col = E0 + i * STEP - x0
                grid[j, i] = arr[rs:re_, max(col - r, 0):min(col + r + 1, w)].mean()
    missing = np.isnan(grid)
    if missing.any():
        idx = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
        grid = grid[tuple(idx)]
    grid = carve(grid, tiles)
    # cell mask: cell centre inside the city
    jj, ii = np.mgrid[0:ny - 1, 0:nx - 1]
    cx = E0 + ii * STEP + STEP / 2
    cy = N1 - jj * STEP - STEP / 2
    poly = boundary_polygon()
    shapely.prepare(poly)
    mask = shapely.contains_xy(poly, cx.ravel(), cy.ravel()).reshape(cx.shape)
    os.makedirs(WORK, exist_ok=True)
    np.savez_compressed(CACHE, grid=grid, mask=mask)
    return grid, mask


@functools.lru_cache(maxsize=1)
def terrain():
    if os.path.exists(CACHE):
        d = np.load(CACHE)
        return d["grid"], d["mask"]
    return _build()


def mesh_weights(e, n, shape):
    """Grid vertices (j, i) and weights of the terrain triangle under each point, with the same diagonals
    as the browser mesh (world.js terrainGeometry: cells with odd row+col split NE-SW, the others NW-SE)."""
    e = np.asarray(e, dtype=np.float64)
    n = np.asarray(n, dtype=np.float64)
    fx = (e - E0) / STEP
    fy = (N1 - n) / STEP
    i = np.clip(np.floor(fx).astype(int), 0, shape[1] - 2)
    j = np.clip(np.floor(fy).astype(int), 0, shape[0] - 2)
    tx = np.clip(fx - i, 0, 1)
    ty = np.clip(fy - j, 0, 1)
    z = np.zeros_like(tx)
    odd = (i + j) % 2 == 1
    # corners: a (j, i), b (j, i+1), d (j+1, i), e (j+1, i+1)
    lo = tx + ty <= 1
    wa = np.where(odd, np.where(lo, 1 - tx - ty, z), np.where(ty >= tx, 1 - ty, 1 - tx))
    wb = np.where(odd, np.where(lo, tx, 1 - ty), np.where(ty >= tx, z, tx - ty))
    wd = np.where(odd, np.where(lo, ty, 1 - tx), np.where(ty >= tx, ty - tx, z))
    we = np.where(odd, np.where(lo, z, tx + ty - 1), np.where(ty >= tx, tx, ty))
    J = np.stack([j, j, j + 1, j + 1], -1)
    I = np.stack([i, i + 1, i, i + 1], -1)
    return J, I, np.stack([wa, wb, wd, we], -1)


def mesh_height(grid, e, n):
    J, I, W = mesh_weights(e, n, grid.shape)
    return (grid[J, I] * W).sum(-1)


def height_at(e, n):
    """Terrain height (m a.s.l.) on the rendered mesh triangles, vectorised."""
    grid, _ = terrain()
    return mesh_height(grid, e, n)


def _dgm_at(tiles, e, n):
    out = np.full(e.shape, np.nan)
    for (x0, y0), arr in tiles.items():
        h, w = arr.shape
        m = (e >= x0) & (e < x0 + w) & (n <= y0) & (n > y0 - h)
        if m.any():
            out[m] = arr[np.clip((y0 - n[m]).astype(int), 0, h - 1), np.clip((e[m] - x0).astype(int), 0, w - 1)]
    return out


def _carve_samples():
    """Points along every LoD2 footprint and the arcade wings, 0.3, 1.5 and 3.5 m outside (every 1.5 m)."""
    import landmarks
    from osm import load_osm, way_coords
    ns = {"gml": "http://www.opengis.net/gml", "bldg": "http://www.opengis.net/citygml/building/1.0"}
    rings = []
    for path in sorted(glob.glob(os.path.join(RAW, "lod2", "*.gml"))):
        for _, bel in etree.iterparse(path, tag="{%s}Building" % ns["bldg"], huge_tree=True):
            for gs in bel.iter("{%s}GroundSurface" % ns["bldg"]):
                for lr in gs.iter("{%s}LinearRing" % ns["gml"]):
                    pl = lr.find("gml:posList", ns)
                    txt = pl.text.split() if pl is not None else " ".join(p.text for p in lr.findall("gml:pos", ns)).split()
                    v = np.array(txt, dtype=np.float64).reshape(-1, 3)[:, :2]
                    if len(v) >= 3:
                        rings.append(shapely.Polygon(v))
            bel.clear()
            while bel.getprevious() is not None:
                del bel.getparent()[0]
    _, ways, _, utm = load_osm()
    for lm in landmarks.LANDMARKS:
        for wid in lm.get("wings", []):
            if wid in ways and (c := way_coords(utm, ways[wid][0])) is not None and len(c) >= 2:
                # the arcade block as landmarks.details_arkaden builds it: from the wall 6 m back into the slope
                p0, p1 = np.array(c[0]), np.array(c[-1])
                u = (p1 - p0) / np.linalg.norm(p1 - p0)
                nw = np.array([u[1], -u[0]])
                if nw[0] > 0:
                    nw = -nw
                rings.append(shapely.Polygon([p0, p1, p1 - nw * 6.0, p0 - nw * 6.0]))
    pts = []
    for g in rings:
        g = g.buffer(0) if not g.is_valid else g
        if g.is_empty or g.area < 4:
            continue
        for part in getattr(g, "geoms", [g]):
            for off in (0.3, 1.5, 3.5):  # at the foot of the wall and a little further out
                ring = part.buffer(off, join_style=2).exterior
                d = np.arange(0, ring.length, 1.5)
                pts.append(shapely.get_coordinates(shapely.line_interpolate_point(ring, d)))
    return np.vstack(pts)


def carve(grid, tiles, tol=0.15, max_drop=15.0):
    pts = _carve_samples()
    inb = (pts[:, 0] > E0) & (pts[:, 0] < E0 + (grid.shape[1] - 1) * STEP) & \
          (pts[:, 1] < N1) & (pts[:, 1] > N1 - (grid.shape[0] - 1) * STEP)
    pts = pts[inb]
    real = _dgm_at(tiles, pts[:, 0], pts[:, 1])
    ok = ~np.isnan(real)
    pts, real = pts[ok], real[ok]
    J, I, W = mesh_weights(pts[:, 0], pts[:, 1], grid.shape)
    g = grid.astype(np.float64)
    orig = g.copy()
    for it in range(80):
        ex = (g[J, I] * W).sum(-1) - real - tol
        bad = ex > 0.02
        if not bad.any():
            break
        # smallest change that fixes each point on its own, the largest request per vertex wins. The
        # vertices standing above the point's real ground cause the excess, so they are lowered: at a
        # retaining wall that is the upper side (hidden behind the wall), not the square in front of it
        Wb = W[bad]
        r = Wb * np.maximum(g[J[bad], I[bad]] - real[bad, None], 0.0)
        r = np.where(r.sum(-1, keepdims=True) > 1e-6, r, Wb)
        k = ex[bad, None] * r / (Wb * r).sum(-1, keepdims=True)
        low = np.zeros_like(g)
        np.maximum.at(low, (J[bad], I[bad]), k)
        g = np.maximum(g - low, orig - max_drop)
    ex = (g[J, I] * W).sum(-1) - real
    drop = orig - g
    print(f"carve: {len(pts)} samples, {int((drop > 0.05).sum())} vertices lowered (max {drop.max():.1f} m), "
          f"terrain above ground > 0.5 m at {(ex > 0.5).mean() * 100:.1f} % of the samples after {it + 1} rounds")
    return g.astype(np.float32)


if __name__ == "__main__":
    g, m = _build()
    print(g.shape, float(g.min()), float(g.max()), int(m.sum()), "cells inside =", m.sum() * STEP * STEP / 1e6, "km2")
