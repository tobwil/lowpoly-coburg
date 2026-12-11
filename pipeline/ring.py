"""The surrounding land ("Umland") around the city: a coarse terrain mesh up to RING metres beyond
the city boundary, without 3D buildings. The app desaturates it and lets it fade into the sky, so
the city has no hard edge.

ring.json
  e0, n1, step, w, h     grid origin (NW corner, UTM), spacing and size
  h                      heights in dm above BASE_H, row-major from north
  d                      distance outside the city per vertex, 0..250 (= 0..RING m), 0 inside
  m                      RLE cell mask (cells to draw: not fully inside the city, within the ring)
  boundary               city boundary as [x, z, y] in dm (scene frame), simplified
"""
import glob
import math
import os

import numpy as np
import shapely
import tifffile
from scipy import ndimage

from geo import BASE_H, OX, OY, RAW, RING, boundary_polygon

STEP = 40


def outer_bounds():
    minx, miny, maxx, maxy = boundary_polygon().buffer(RING).bounds
    return (math.floor(minx / 100) * 100, math.floor(miny / 100) * 100,
            math.ceil(maxx / 100) * 100, math.ceil(maxy / 100) * 100)


def ring_grid():
    E0, N0, E1, N1 = outer_bounds()
    nx = (E1 - E0) // STEP + 1
    ny = (N1 - N0) // STEP + 1
    grid = np.full((ny, nx), np.nan, dtype=np.float32)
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
        if i0 > i1 or j0 > j1:
            continue
        rows = y0 - (N1 - np.arange(j0, j1 + 1) * STEP)
        cols = E0 + np.arange(i0, i1 + 1) * STEP - x0
        # 9x9 m mean around each sample for a calm, low-poly surface
        blur = ndimage.uniform_filter(arr, size=9, mode="nearest")
        grid[j0:j1 + 1, i0:i1 + 1] = blur[np.ix_(rows, cols)]
    missing = np.isnan(grid)
    if missing.any():
        idx = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
        grid = grid[tuple(idx)]
    return grid, (E0, N0, E1, N1)


def rle(bits):
    out, cur, run = [], False, 0
    for b in bits:
        if bool(b) == cur:
            run += 1
        else:
            out.append(run)
            cur, run = bool(b), 1
    out.append(run)
    return out


def build():
    poly = boundary_polygon()
    grid, (E0, N0, E1, N1) = ring_grid()
    ny, nx = grid.shape
    jj, ii = np.mgrid[0:ny, 0:nx]
    ex = E0 + ii * STEP
    ny_ = N1 - jj * STEP
    dist = shapely.distance(poly, shapely.points(ex.ravel(), ny_.ravel())).reshape(ex.shape)
    d8 = np.clip(np.round(dist / RING * 250), 0, 250).astype(int)
    # cells: drawn unless fully inside the city (the detailed city terrain covers those)
    inner = poly.buffer(-STEP * 0.75)
    shapely.prepare(inner)
    cx = E0 + (ii[:-1, :-1] + 0.5) * STEP
    cy = N1 - (jj[:-1, :-1] + 0.5) * STEP
    inside = shapely.contains_xy(inner, cx.ravel(), cy.ravel()).reshape(cx.shape)
    cdist = shapely.distance(poly, shapely.points(cx.ravel(), cy.ravel())).reshape(cx.shape)
    cells = (~inside) & (cdist < RING + STEP)
    # sink the ring a little so the detailed city terrain wins where both overlap
    hq = np.clip(np.round((grid - BASE_H - 0.8) * 10), 0, None).astype(int)
    b = poly.simplify(15).exterior.coords
    bx = np.array([c[0] for c in b])
    by = np.array([c[1] for c in b])
    from terrain import height_at  # city grid is finer near the boundary
    bh = height_at(bx, by) - BASE_H + 1.2
    boundary = np.round(np.column_stack([(bx - OX) * 10, -(by - OY) * 10, bh * 10])).astype(int).ravel().tolist()
    return {
        "e0": E0, "n1": N1, "step": STEP, "w": int(nx), "h": int(ny),
        "hm": hq.ravel().tolist(), "d": d8.ravel().tolist(), "m": rle(cells.ravel()),
        "boundary": boundary,
    }, (E0, N0, E1, N1)
