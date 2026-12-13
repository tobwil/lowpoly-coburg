"""Year built for every building, so the time slider can hide what did not stand yet.

LoD2 has no building years, so they are estimated, in this order:
  1. landmarks: their own "built" year (landmarks.py)
  2. old town (Ensemble "Altstadt mit Vorstädten", altstadt.POLY): TOWN_YEAR (1200). Most houses there
     are medieval at their core (Denkmalliste, Ensemble Altstadt Coburg); where a house was rebuilt
     later, one stood on the same plot before. The planned town with its ring wall dates from the 13th
     century (Nöth, Höfe und Residenzen); the small settlement of 1056 and its church are modelled
     separately in history.py. Exception: houses on the filled-in moat in front of the inner wall
     (history.INNER), built after 1815 -> 1830.
  3. listed buildings outside the old town: the year from the Denkmalliste (denkmal_years.json),
     matched by its coordinates lying in or within 4 m of the footprint.
  4. zones for everything else:
       - old village cores (OSM place nodes of villages and hamlets, plus 50 m round listed buildings
         from before 1700): TOWN_YEAR, like the town (most villages are first recorded in the 12th to
         14th century)
       - built-up by about 1900 (70 m round listed buildings from up to 1905, and a 120 m ring round
         the old town): 1880, shown from the 1900 step on
       - everything else: 1950, shown only today
The zones are an approximation from where old listed buildings stand, not a historical survey.
"""
import json
import os

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

import altstadt
import history
from geo import to_utm
from osm import load_osm

HERE = os.path.dirname(os.path.abspath(__file__))
PLACE_R = {"village": 160.0, "suburb": 160.0, "hamlet": 90.0, "neighbourhood": 90.0, "isolated_dwelling": 40.0}
MOAT_YEAR = 1830
TOWN_YEAR = 1200  # old town and village cores: shown from the 1331 step on, not in 1056
ZONE_1900_YEAR = 1880
LATER = 1950


class Ages:
    def __init__(self):
        with open(os.path.join(HERE, "denkmal_years.json"), encoding="utf-8") as f:
            items = json.load(f)["items"]
        e, n = to_utm(np.array([i["lon"] for i in items]), np.array([i["lat"] for i in items]))
        self.pts = [Point(x, y) for x, y in zip(e, n)]
        self.years = np.array([i["year"] for i in items])
        self.tree = STRtree(self.pts)
        old = altstadt.POLY
        inner = Polygon(history.INNER)
        self.moat = inner.buffer(17.0).difference(inner.buffer(1.0))
        self.altstadt = old.difference(self.moat)
        outside = [p for p, y in zip(self.pts, self.years) if not old.contains(p)]
        oy = [y for p, y in zip(self.pts, self.years) if not old.contains(p)]
        cores = [p.buffer(50.0) for p, y in zip(outside, oy) if y <= 1700]
        nodes, ways, rels, utm = load_osm()
        for lon, lat, tags in nodes.values():
            r = PLACE_R.get(tags.get("place"))
            if r:
                cores.append(Point(*to_utm(lon, lat)).buffer(r, 12))
        self.cores = unary_union(cores)
        z1900 = [p.buffer(70.0, 8) for p, y in zip(self.pts, self.years) if y <= 1905] + [old.buffer(120.0)]
        self.z1900 = unary_union(z1900)
        for g in (self.moat, self.altstadt, self.cores, self.z1900):
            shapely.prepare(g)
        self.stats = {}

    def year(self, cx, cy, footprint=None):
        p = Point(cx, cy)
        if self.moat.contains(p):
            return self._count("moat", MOAT_YEAR)
        if self.altstadt.contains(p):
            return self._count("altstadt", TOWN_YEAR)
        area = footprint.buffer(4.0) if footprint is not None and footprint.is_valid else p.buffer(8.0)
        hits = self.tree.query(area, predicate="contains")
        if len(hits):
            return self._count("denkmal", int(self.years[hits].min()))
        if self.cores.contains(p):
            return self._count("core", TOWN_YEAR)
        if self.z1900.contains(p):
            return self._count("1900", ZONE_1900_YEAR)
        return self._count("later", LATER)

    def _count(self, k, y):
        self.stats[k] = self.stats.get(k, 0) + 1
        return y
