"""Visitor content on top of the built map: landmark texts (DE/EN), share ids, guided tours, POIs.

Runs after build.py and only rewrites small files, so texts can be edited without rebuilding the city:
  python content.py
"""
import json
import os

import poi
import tourpaths
from geo import OUT, OX, OY, to_wgs

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def load_manifest():
    """recorded narration (tts.py): manifest key → file, duration"""
    p = os.path.join(HERE, "audio_manifest.json")
    return json.load(open(p)) if os.path.exists(p) else {}


def recording(manifest, key, folder):
    """{"f": path below the site root, "d": seconds} when the recording exists, else None"""
    m = manifest.get(key)
    if m and os.path.exists(os.path.join(OUT, "..", "audio", folder, m["file"])):
        return {"f": f"audio/{folder}/" + m["file"], "d": m["duration"]}
    return None


def landmark_info(lab, texts, manifest):
    t = texts.get(lab["name"])
    if not t:
        return
    info = {"x": t["lead"], "h": t.get("history", ""), "s": t.get("sources", [])}
    en = t.get("en")
    if en:
        info["en"] = {k: v for k, v in (("n", en.get("name")), ("x", en.get("lead")), ("h", en.get("history"))) if v}
    # the card read aloud (tts.py): {"de": {"f", "d"}, "en": ...}
    audio = {lang: r for lang in ("de", "en") if (r := recording(manifest, f"lm-{poi.slugify(lab['name'])}-{lang}", "landmarks"))}
    if audio:
        info["a"] = audio
    lab["info"] = info


def kids_stop(tid, ks):
    """the "kids" part of a stop: riddle and badge, and the further riddle levels ("levels") when there are any"""
    for lang in ("de", "en"):
        if not 0 <= ks["ok"] < len(ks[lang]["a"]):
            raise SystemExit(f"tours_kids {tid} {ks['lm']}: answer index out of range")
    out = {"icon": ks["icon"], "ok": ks["ok"], "de": ks["de"], "en": ks["en"]}
    for lv, L in ks.get("levels", {}).items():
        for lang in ("de", "en"):
            if not 0 <= L["ok"] < len(L[lang]["a"]) or ("pics" in L and len(L["pics"]) != len(L[lang]["a"])):
                raise SystemExit(f"tours_kids {tid} {ks['lm']} level {lv}: answers, pictures or index do not match")
        out.setdefault("levels", {})[lv] = dict(L)
    return out


def kids_tour(k):
    """the "kids" part of a tour: title, intro and the closing riddle ("finale") when there is one"""
    out = {"de": k["de"], "en": k["en"]}
    if k.get("finale"):
        out["finale"] = dict(k["finale"])
    return out


def add_kids(tours, kids):
    """Kinderfassung (tours_kids.json): per tour a title/intro and, per stop, text, riddle and badge."""
    for tour in tours:
        k = kids.get(tour["id"])
        if not k:
            continue
        if len(k["stops"]) != len(tour["stops"]):
            raise SystemExit(f"tours_kids {tour['id']}: {len(k['stops'])} stops, tour has {len(tour['stops'])}")
        tour["kids"] = kids_tour(k)
        if "before" in k:
            tour["before"] = k["before"]
        for stop, ks in zip(tour["stops"], k["stops"]):
            if ks["lm"] != stop["lm"]:
                raise SystemExit(f"tours_kids {tour['id']}: {ks['lm']} where the tour has {stop['lm']}")
            stop["kids"] = kids_stop(tour["id"], ks)


def kids_only_tours(kids):
    """Tours that exist only for children ("only": "kids" in tours_kids.json). They get the same shape as
    the others, so share pages, SEO pages and the MCP server need no special case: title, intro and the
    text of each stop are the kids version, the stop's "kids" part holds riddle and badge."""
    out = []
    for tid, k in kids.items():
        if k.get("only") != "kids":
            continue
        tour = {"id": tid, "only": "kids", "de": k["de"], "en": k["en"], "kids": kids_tour(k), "stops": []}
        if k.get("year"):
            tour["year"] = k["year"]
        if "before" in k:
            tour["before"] = k["before"]
        for ks in k["stops"]:
            stop = {"lm": ks["lm"], "de": ks["de"]["text"], "en": ks["en"]["text"], "kids": kids_stop(tid, ks)}
            if ks.get("d"):
                stop["d"] = ks["d"]
            tour["stops"].append(stop)
        out.append(tour)
    return out


def kids_extras(kids_file, manifest):
    """kids.json: the special certificates across all kids tours (bronze, silver, gold) with Hannes' recorded
    congratulations; small, loaded by the app next to tours.json."""
    certs = {}
    for key, c in kids_file.get("certs", {}).items():
        if key.startswith("_"):
            continue
        certs[key] = {"n": c["n"], "de": {"title": c["de"]["title"]}, "en": {"title": c["en"]["title"]}}
        audio = {lang: r for lang in ("de", "en") if (r := recording(manifest, f"hannes-{key}-{lang}", "tours"))}
        if audio:
            certs[key]["audio"] = audio
    with open(os.path.join(OUT, "kids.json"), "w", encoding="utf-8") as f:
        json.dump({"certs": certs}, f, ensure_ascii=False, separators=(",", ":"))
    print("kids certificates:", ", ".join(f"{k} ({len(v.get('audio', {}))} recordings)" for k, v in certs.items()))


def main():
    meta_path = os.path.join(OUT, "meta.json")
    with open(meta_path, encoding="utf-8") as f:
        meta = json.load(f)
    texts = load("landmark_texts.json")
    manifest = load_manifest()
    names = set()
    n_lm_audio = 0
    for lab in meta["labels"]:
        if lab.get("kind") == "place":
            continue
        landmark_info(lab, texts, manifest)
        n_lm_audio += len(lab.get("info", {}).get("a", {}))
        lab["id"] = poi.slugify(lab["name"])
        lon, lat = to_wgs(lab["x"] + OX, OY - lab["z"])
        lab["ll"] = [round(float(lat), 6), round(float(lon), 6)]
        names.add(lab["name"])
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
    print("landmark audio files:", n_lm_audio)

    tours = load("tours.json")["tours"]
    kids_file = load("tours_kids.json")
    add_kids(tours, kids_file["tours"])
    tours += kids_only_tours(kids_file["tours"])
    for tour in tours:
        for stop in tour["stops"]:
            if stop["lm"] not in names:
                raise SystemExit(f"tour {tour['id']}: unknown landmark {stop['lm']}")
    # recorded narration (tts.py): attach files that exist and match the current text
    n_audio = 0
    for tour in tours:
        for i, stop in enumerate(tour["stops"]):
            for lang in ("de", "en"):
                r = recording(manifest, f"{tour['id']}-{i:02d}-{lang}", "tours")
                if r:
                    stop.setdefault("audio", {})[lang] = r
                    n_audio += 1
                r = recording(manifest, f"{tour['id']}-k{i:02d}-{lang}", "tours")
                if "kids" in stop and r:
                    stop["kids"].setdefault("audio", {})[lang] = r
                    n_audio += 1
                # riddle levels: the story alone, then the question of the level (tts.py); level 1 also its hint
                if "kids" in stop and stop["kids"].get("levels"):
                    ks = stop["kids"]
                    r = recording(manifest, f"{tour['id']}-k{i:02d}-s-{lang}", "tours")
                    if r:
                        ks.setdefault("story", {})[lang] = r
                    for lv, L in ks["levels"].items():
                        for part, field in (("", "audio"), ("h", "hintAudio")):
                            r = recording(manifest, f"{tour['id']}-k{i:02d}-l{lv}{part}-{lang}", "tours")
                            if r:
                                L.setdefault(field, {})[lang] = r
                                n_audio += 1
        fin = tour.get("kids", {}).get("finale")
        if fin:
            for lang in ("de", "en"):
                r = recording(manifest, f"{tour['id']}-fin-{lang}", "tours")
                if r:
                    fin.setdefault("audio", {})[lang] = r
    print("tour audio files:", n_audio)
    kids_extras(kids_file, manifest)
    tourpaths.add_paths(tours, meta["labels"])
    with open(os.path.join(OUT, "tours.json"), "w", encoding="utf-8") as f:
        json.dump(tours, f, ensure_ascii=False, separators=(",", ":"))
    print("tours:", ", ".join(f"{t['id']} ({len(t['stops'])})" for t in tours))
    poi.build()


if __name__ == "__main__":
    main()
