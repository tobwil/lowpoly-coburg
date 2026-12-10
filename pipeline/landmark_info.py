#!/usr/bin/env python3
"""Short descriptions of the landmarks from the German Wikipedia (CC BY-SA 4.0).

Takes the article from the OSM wikipedia=* tag where there is one, otherwise from WIKI below,
fetches the summary (intro paragraph) and caches it in data/work/wiki.json. build.py attaches
the texts to the labels in meta.json; the app shows them with a link to the full article.
Slow on purpose (Wikimedia rate limits): reruns only fetch what is missing.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from geo import WORK
from landmarks import LABEL_ONLY, LANDMARKS
from osm import load_osm

CACHE = os.path.join(WORK, "wiki.json")
UA = {"User-Agent": "lowpoly-coburg-build/0.3 (https://github.com/tobwil/lowpoly-coburg; landmark descriptions)"}

# label -> German Wikipedia article (used when OSM has no wikipedia tag)
WIKI = {
    "Schloss Ehrenburg": "Schloss Ehrenburg",
    "St. Moriz": "Morizkirche (Coburg)",
    "Rathaus": "Rathaus Coburg",
    "Stadthaus": "Stadthaus (Coburg)",
    "Veste Coburg": "Veste Coburg",
    "Spitaltor": "Spitaltor (Coburg)",
    "Judentor": "Judentor (Coburg)",
    "Ketschentor": "Ketschentor",
    "Schloss Callenberg": "Schloss Callenberg",
    "Marktplatz": "Marktplatz (Coburg)",
    "Landestheater": "Landestheater Coburg",
    "Hofgarten": "Hofgarten (Coburg)",
    "Kongresshaus Rosengarten": "Kongresshaus Rosengarten",
    "Salvatorkirche": "Salvatorkirche (Coburg)",
    "Bürglaß-Schlösschen": "Bürglaß-Schlösschen",
    "Gymnasium Casimirianum": "Gymnasium Casimirianum",
    "Palais Edinburgh": "Palais Edinburgh",
    "Marstall": "Marstall (Coburg)",
    "Reithalle": "Reithalle (Coburg)",
    "Münzmeisterhaus": "Münzmeisterhaus",
    "Naturkundemuseum": "Naturkunde-Museum Coburg",
    "Arkaden": "Arkaden (Coburg)",
    "Schloss Hohenfels": "Schloss Hohenfels (Coburg)",
    "Schloss Falkenegg": "Schloss Falkenegg",
    "Schloss Eichhof": "Schloss Eichhof",
    "Bahnhof Coburg": "Bahnhof Coburg",
}


def osm_titles():
    nodes, ways, rels, _ = load_osm()
    out = {}
    for lm in LANDMARKS:
        kind, oid = lm["osm"]
        tags = (nodes if kind == "node" else ways if kind == "way" else rels).get(oid, (None, {}))[-1]
        wp = tags.get("wikipedia", "")
        if wp.startswith("de:"):
            out[lm["label"]] = wp[3:]
    for label, (kind, oid) in LABEL_ONLY:
        tags = (ways if kind == "way" else rels).get(oid, (None, {}))[-1]
        wp = tags.get("wikipedia", "")
        if wp.startswith("de:"):
            out[label] = wp[3:]
    return out


def summary(title):
    url = "https://de.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"))
    for wait in (0, 30, 90, 240):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                d = json.load(r)
            if d.get("type") == "disambiguation":
                return None
            return {"title": d.get("title"), "text": d.get("extract", ""),
                    "url": d.get("content_urls", {}).get("desktop", {}).get("page")}
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            print("  retry", title, e.code, file=sys.stderr, flush=True)
        except Exception as e:  # network hiccup
            print("  retry", title, e, file=sys.stderr, flush=True)
    raise RuntimeError("rate limited: " + title)


def main():
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    titles = {**WIKI, **osm_titles()}
    for label, title in titles.items():
        if label in cache:
            continue
        try:
            info = summary(title)
        except RuntimeError as e:
            print(" ", e, "- run again later", file=sys.stderr, flush=True)
            break
        cache[label] = info
        print(f"  {label}: {'ok' if info else 'kein Artikel'} ({title})", file=sys.stderr, flush=True)
        os.makedirs(WORK, exist_ok=True)
        json.dump(cache, open(CACHE, "w"), ensure_ascii=False, indent=1)
        time.sleep(8)
    print(f"{sum(1 for v in cache.values() if v)} descriptions cached", file=sys.stderr)


if __name__ == "__main__":
    main()
