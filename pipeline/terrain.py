"""Terrain grid from DGM1 tiles + the city-boundary cell mask.

grid[j, i]  height (m a.s.l.) at E0 + i*STEP, N1 - j*STEP        (j = 0 is the north edge)
mask[j, i]  True if the STEP x STEP cell with that NW corner lies inside the city boundary
"""
import functools
import glob
import math
import os

import numpy as np
import shapely
import tifffile
from scipy import ndimage

from geo import E0, E1, N0, N1, RAW, TERRAIN_STEP as STEP, WORK, boundary_polygon

CACHE = os.path.join(WORK, "terrain.npz")


def _build():
    nx = (E1 - E0) // STEP + 1
    ny = (N1 - N0) // STEP + 1
    grid = np.full((ny, nx), np.nan, dtype=np.float32)
    r = 2  # 5x5 m averaging window
    for path in glob.glob(os.path.join(RAW, "dgm1", "*.tif")):
        with tifffile.TiffFile(path) as tf:
            page = tf.pages[0]
            arr = page.asarray()
            tie = page.tags[33922].value
        x0, y0 = int(round(tie[3])), int(round(tie[4]))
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


def height_at(e, n):
    """Bilinear terrain height (m a.s.l.), vectorised."""
    grid, _ = terrain()
    e = np.asarray(e, dtype=np.float64)
    n = np.asarray(n, dtype=np.float64)
    fx = (e - E0) / STEP
    fy = (N1 - n) / STEP
    i = np.clip(np.floor(fx).astype(int), 0, grid.shape[1] - 2)
    j = np.clip(np.floor(fy).astype(int), 0, grid.shape[0] - 2)
    tx = np.clip(fx - i, 0, 1)
    ty = np.clip(fy - j, 0, 1)
    a, b = grid[j, i], grid[j, i + 1]
    c, d = grid[j + 1, i], grid[j + 1, i + 1]
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty


if __name__ == "__main__":
    g, m = _build()
    print(g.shape, float(g.min()), float(g.max()), int(m.sum()), "cells inside =", m.sum() * STEP * STEP / 1e6, "km2")
