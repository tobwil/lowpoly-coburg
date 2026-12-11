"""Record the tour narration with HeyGen text-to-speech (voice "tobias_pitch").

Run by hand when tour texts change (not part of the daily build):
  HEYGEN_API_KEY=... python tts.py            # all tours, German and English
  python tts.py --lang de --tour luther       # a subset
Only stops whose text changed are recorded again (hash of voice + language + text).
The kids version (tours_kids.json, keys like altstadt-k00-de) is recorded too: story, then the riddle.
Files go to web/public/audio/tours/, the list to pipeline/audio_manifest.json; content.py links them into tours.json.
"""
import argparse
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.join(HERE, "..", "web", "public", "audio", "tours")
MANIFEST = os.path.join(HERE, "audio_manifest.json")
API = "https://api.heygen.com/v3/models/audio/tts"
VOICE = {"name": "tobias_pitch", "id": "bab9f8533b7d43f0845a77712a8e9c03"}
# Spoken spelling for words the voice gets wrong; the text shown in the app stays as written.
PRONOUNCE = {
    "de": {"Veste": "Feste"},  # Veste Coburg: like "Feste", not "Weste"
    "en": {"Veste": "Fes-teh"},
}
# Speaking rate per recording kind ("adult"/"kids") and language; HeyGen allows 0.75 to 1.25.
# English came out about 10 % faster than German (syllables per second), so it is slowed down a little.
SPEED = {("kids", "en"): 0.9}
FORMAT = {"encoding": "mp3", "sample_rate_hertz": 44100, "bitrate_bps": 64000}


def post(body):
    key = os.environ.get("HEYGEN_API_KEY", "set-by-proxy")
    req = urllib.request.Request(API, data=json.dumps(body).encode(), method="POST",
                                 headers={"X-Api-Key": key, "Content-Type": "application/json"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)["data"]
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 5:
                time.sleep(4 * 2 ** attempt)
                continue
            raise SystemExit(f"HeyGen {e.code}: {e.read().decode()[:300]}")
        except urllib.error.URLError:
            if attempt < 5:
                time.sleep(4 * 2 ** attempt)
                continue
            raise


def spoken(text, lang):
    for word, say in PRONOUNCE.get(lang, {}).items():
        text = re.sub(rf"\b{word}\b", say, text)
    return text


RIDDLE = {"de": "Und jetzt dein Rätsel:", "en": "And now your riddle:"}


def kids_text(ks, lang):
    """what Hannes says at a stop in the kids version: the story, then the riddle question"""
    k = ks[lang]
    return f"{k['text']} {RIDDLE[lang]} {k['q']}"


def items(tours, kids):
    """(tour id, manifest key, language, text, kind) for every recording"""
    for tour in tours:
        for i, stop in enumerate(tour["stops"]):
            for lang in ["de", "en"]:
                yield tour["id"], f"{tour['id']}-{i:02d}-{lang}", lang, stop[lang], "adult"
        k = kids.get(tour["id"])
        if k:
            for i, ks in enumerate(k["stops"]):
                for lang in ["de", "en"]:
                    yield tour["id"], f"{tour['id']}-k{i:02d}-{lang}", lang, kids_text(ks, lang), "kids"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["de", "en"], action="append")
    ap.add_argument("--tour", action="append")
    args = ap.parse_args()
    langs = args.lang or ["de", "en"]
    tours = json.load(open(os.path.join(HERE, "tours.json"), encoding="utf-8"))["tours"]
    kids = json.load(open(os.path.join(HERE, "tours_kids.json"), encoding="utf-8"))["tours"]
    manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    os.makedirs(AUDIO, exist_ok=True)
    wanted = set()
    for tour_id, key, lang, text, kind in items(tours, kids):
        text = spoken(text, lang)
        speed = SPEED.get((kind, lang), 1.0)
        # the speed only enters the hash when it is set, so older recordings keep their names
        h = hashlib.sha1(json.dumps([VOICE["id"], lang, text, FORMAT] + ([speed] if speed != 1.0 else [])).encode()).hexdigest()[:10]
        fname = f"{key}-{h}.mp3"
        wanted.add(fname)
        have = manifest.get(key)
        if have and have["hash"] == h and os.path.exists(os.path.join(AUDIO, have["file"])):
            continue
        if lang not in langs or (args.tour and tour_id not in args.tour):
            if have:
                wanted.add(have["file"])  # keep the old recording until it is redone
            continue
        t0 = time.time()
        body = {"voice_id": VOICE["id"], "text": text, "language": lang, "output_format": FORMAT}
        if speed != 1.0:
            body["speed"] = speed
        data = post(body)
        with urllib.request.urlopen(data["audio_url"], timeout=120) as r, open(os.path.join(AUDIO, fname), "wb") as f:
            f.write(r.read())
        manifest[key] = {"hash": h, "file": fname, "duration": round(data["duration"], 1), "voice": VOICE["name"]}
        with open(MANIFEST, "w") as f:
            json.dump(manifest, f, indent=1, sort_keys=True)
        print(f"{key}: {data['duration']:.0f} s ({time.time() - t0:.0f} s)", flush=True)
    # drop recordings of texts that no longer exist
    for f in os.listdir(AUDIO):
        if f.endswith(".mp3") and f not in wanted:
            os.remove(os.path.join(AUDIO, f))
    manifest = {k: v for k, v in manifest.items() if v["file"] in wanted}
    with open(MANIFEST, "w") as f:
        json.dump(manifest, f, indent=1, sort_keys=True)
    total = sum(v["duration"] for v in manifest.values())
    print(f"{len(manifest)} recordings, {total / 60:.1f} min")


if __name__ == "__main__":
    main()
