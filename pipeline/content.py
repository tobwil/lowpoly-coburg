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


def add_kids(tours, kids):
    """Kinderfassung (tours_kids.json): per tour a title/intro and, per stop, text, riddle and badge."""
    for tour in tours:
        k = kids.get(tour["id"])
        if not k:
            continue
        if len(k["stops"]) != len(tour["stops"]):
            raise SystemExit(f"tours_kids {tour['id']}: {len(k['stops'])} stops, tour has {len(tour['stops'])}")
        tour["kids"] = {"de": k["de"], "en": k["en"]}
        for stop, ks in zip(tour["stops"], k["stops"]):
            if ks["lm"] != stop["lm"]:
                raise SystemExit(f"tours_kids {tour['id']}: {ks['lm']} where the tour has {stop['lm']}")
            for lang in ("de", "en"):
                if not 0 <= ks["ok"] < len(ks[lang]["a"]):
                    raise SystemExit(f"tours_kids {tour['id']} {ks['lm']}: answer index out of range")
            stop["kids"] = {"icon": ks["icon"], "ok": ks["ok"], "de": ks["de"], "en": ks["en"]}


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
    add_kids(tours, load("tours_kids.json")["tours"])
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
    print("tour audio files:", n_audio)
    tourpaths.add_paths(tours, meta["labels"])
    with open(os.path.join(OUT, "tours.json"), "w", encoding="utf-8") as f:
        json.dump(tours, f, ensure_ascii=False, separators=(",", ":"))
    print("tours:", ", ".join(f"{t['id']} ({len(t['stops'])})" for t in tours))
    poi.build()


if __name__ == "__main__":
    main()
