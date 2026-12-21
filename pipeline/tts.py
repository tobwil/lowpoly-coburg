"""Record the tour narration with HeyGen text-to-speech (voice "tobias_pitch").

Run by hand when tour texts change (not part of the daily build):
  HEYGEN_API_KEY=... python tts.py            # all tours, German and English
  python tts.py --lang de --tour luther       # a subset
Only stops whose text changed are recorded again (hash of voice + language + text).
The kids version (tours_kids.json, keys like altstadt-k00-de) is recorded too: story, then the riddle.
Every landmark card is recorded as well (landmark_texts.json: name, description, history; keys like lm-hahntor-de),
so the "Read aloud" button works outside the tours too:  python tts.py --tour landmarks
Kids-only tours (tours_kids.json, "only": "kids") are recorded like the kids versions; Hannes' congratulations on
the special certificates (tours_kids.json "certs", keys like hannes-gold-de):  python tts.py --tour certs
Files go to web/public/audio/tours/ and web/public/audio/landmarks/, the list to pipeline/audio_manifest.json;
content.py links them into tours.json and meta.json.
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
AUDIO_ROOT = os.path.join(HERE, "..", "web", "public", "audio")
DIRS = ("tours", "landmarks")
MANIFEST = os.path.join(HERE, "audio_manifest.json")
API = "https://api.heygen.com/v3/models/audio/tts"
VOICE = {"name": "tobias_pitch", "id": "bab9f8533b7d43f0845a77712a8e9c03"}
# Spoken spelling for words the voice gets wrong; the text shown in the app stays as written.
PRONOUNCE = {
    # Veste Coburg: like "Feste", not "Weste"; Globe: English, one syllable; St. Moriz: like "Moritz", not "Moriß";
    # (Globe) Theatre: English, not "Te-a-ter"; HUK(-Coburg): one word like "hook", not spelled H-U-K;
    # Torturm: "Tor-Turm" with the stress on "Tor", not "Tortur-m" (the voice stresses it like "Tortur");
    # Callenberg: like "Kallenberg" (the German voice says "Kollenberg"; English already says it with K);
    # Turner (gymnasts, Reithalle): German "Turner", not the English name (the voice said "Törner");
    # Ruggaber (Egon, Gurken-Alex-Brunnen): German "Ruggaber", the voice read it as English "Rugger-ber"
    # Czinkenwerd, Vischergasse (old names of the Albertsplatz): spoken as they were meant, "Zinken-", "Fischer-"
    # Rittersteich (pond at the Rosenauer Burg): "Ritters Teich", not "Ritter-Schteich" (the voice reads "st" as "scht")
    # Hauptpost: German "Post" with a short o, the voice said it like the English "post" (long "Pohst")
    # Actien(-Bierbrauerei) (Hofbrauhaus): the old spelling of "Aktien", spoken as such
    # Goebel (porcelain, Rödental): German "Göbel", oe is the umlaut
    # Kiliansturm (town wall, Ernstplatz): "Kilians Turm", not "Kilian-Schturm" (the voice reads "st" as "scht")
    "de": {"Veste": "Feste", "Globe": "Glohb", "Moriz": "Moritz", "Theatre": "Thiäter", "HUK": "Huhk", "Torturm": "Tor-Turm", "Callenberg": "Kallenberg", "Callenberger": "Kallenberger", "Turner": "Turrner", "Ruggaber": "Ruckgaber", "Czinkenwerd": "Zinkenwerd", "Vischergasse": "Fischergasse", "Rittersteich": "Ritters-Teich", "Hauptpost": "Hauptposst", "Actien": "Aktien", "Goebel": "Göbel", "Kiliansturm": "Kilians-Turm"},
    "en": {"Veste": "Fes-teh", "Moriz": "Moritz", "HUK": "Hook", "Czinkenwerd": "Tsinkenvehrt", "Vischergasse": "Fishergasse", "Rittersteich": "Ritters-Teich", "Actien": "Aktien", "Kiliansturm": "Kilians-Turm"},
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


# Landmark cards are written to be read on screen: dates, abbreviations and regnal numbers are spelled out
# for the voice (only for the landmark recordings, so the tour recordings keep their names and hashes).
LM_SPOKEN = {
    "de": [
        (r"(\d{3,4})–(\d{2,4})", r"\1 bis \2"),
        (r"(?<=\w)–(?=\w)", " – "),
        (r" × ", " mal "),
        (r"\bSt\.[- ]", "Sankt "),
        (r"\bden Herzögen Ernst I\. und Ernst II\.", "den Herzögen Ernst dem Ersten und Ernst dem Zweiten"),
        (r"\bunter Herzog Ernst I\.", "unter Herzog Ernst dem Ersten"),
        (r"\bErnsts I\.", "Ernsts des Ersten"),
        (r"\bErnsts II\.", "Ernsts des Zweiten"),
        (r"\bErnst I\.", "Ernst der Erste"),
        (r"\bErnst II\.", "Ernst der Zweite"),
        (r"(\d) km\b", r"\1 Kilometer"),
        (r"\bDM\b", "D-Mark"),
        (r"\b(\d\d)(\d\d)/(\d\d)\b", r"\1\2 bis \1\3"),  # 1865/66
        (r"\b(\d)/(\d+a)\b", r"\1 und \2"),  # Albertsplatz 5/5a
        (r"\bNr\. (?=\d)", "Nummer "),
        (r"\bZar Alexander I\.", "Zar Alexander der Erste"),
        (r" & ", " und "),  # Miller & Hetzel (Brauerei Scheidmantel)
    ],
    "en": [
        (r"(\d{3,4})–(\d{2,4})", r"\1 to \2"),
        (r"(?<=\w)–(?=\w)", " to "),
        (r" × ", " by "),
        (r"\bSt\.?[- ](?=[A-Z])", "Saint "),
        (r"\bErnst I\b", "Ernst the First"),
        (r"\bErnst II\b", "Ernst the Second"),
        (r"(\d) km\b", r"\1 kilometres"),
        (r"\bDM\b", "Deutschmarks"),
        (r"\b(\d\d)(\d\d)/(\d\d)\b", r"\1\2 to \1\3"),
        (r"\b(\d)/(\d+a)\b", r"\1 and \2"),
        (r"\bNo\. (?=\d)", "Number "),
        (r" & ", " and "),
        (r"\bAlexander I\b", "Alexander the First"),
    ],
}


def slugify(s):
    """the landmark id, as poi.slugify (content.py) makes it"""
    s = s.lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss"), ("é", "e"), ("è", "e")):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def landmark_text(name, t, lang):
    """what the voice reads for a landmark card: its name, the description, then the history"""
    loc = t if lang == "de" else t.get("en", {})
    title = re.sub(r"\s*\((.*)\)\s*$", r", \1", loc.get("name") or name)
    text = " ".join(x.strip() for x in (title + ".", loc.get("lead", ""), loc.get("history", "")) if x.strip())
    for pat, say in LM_SPOKEN[lang]:
        text = re.sub(pat, say, text)
    return text


RIDDLE = {"de": "Und jetzt dein Rätsel:", "en": "And now your riddle:"}


def kids_text(ks, lang):
    """what Hannes says at a stop in the kids version: the story, then the riddle question"""
    k = ks[lang]
    return f"{k['text']} {RIDDLE[lang]} {k['q']}"


def items(tours, kids, landmarks, certs=None):
    """(group, manifest key, language, text, kind, folder) for every recording; group: a tour id, landmarks
    or certs (Hannes' congratulations on the special certificates)"""
    # tours that exist only in the kids version ("only": "kids") come after the others
    tours = list(tours) + [{"id": tid, "stops": []} for tid, k in kids.items() if k.get("only") == "kids"]
    for tour in tours:
        for i, stop in enumerate(tour["stops"]):
            for lang in ["de", "en"]:
                yield tour["id"], f"{tour['id']}-{i:02d}-{lang}", lang, stop[lang], "adult", "tours"
        k = kids.get(tour["id"])
        if k:
            for i, ks in enumerate(k["stops"]):
                for lang in ["de", "en"]:
                    yield tour["id"], f"{tour['id']}-k{i:02d}-{lang}", lang, kids_text(ks, lang), "kids", "tours"
    for key, c in (certs or {}).items():
        if not key.startswith("_"):
            for lang in ["de", "en"]:
                yield "certs", f"hannes-{key}-{lang}", lang, c[lang]["say"], "kids", "tours"
    for name, t in landmarks.items():
        if name.startswith("_"):
            continue
        for lang in ["de", "en"]:
            yield "landmarks", f"lm-{slugify(name)}-{lang}", lang, landmark_text(name, t, lang), "adult", "landmarks"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=["de", "en"], action="append")
    ap.add_argument("--tour", action="append")
    args = ap.parse_args()
    langs = args.lang or ["de", "en"]
    tours = json.load(open(os.path.join(HERE, "tours.json"), encoding="utf-8"))["tours"]
    kids_file = json.load(open(os.path.join(HERE, "tours_kids.json"), encoding="utf-8"))
    kids, certs = kids_file["tours"], kids_file.get("certs", {})
    landmarks = json.load(open(os.path.join(HERE, "landmark_texts.json"), encoding="utf-8"))
    manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    for d in DIRS:
        os.makedirs(os.path.join(AUDIO_ROOT, d), exist_ok=True)
    wanted = set()
    for tour_id, key, lang, text, kind, folder in items(tours, kids, landmarks, certs):
        AUDIO = os.path.join(AUDIO_ROOT, folder)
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
    for d in DIRS:
        for f in os.listdir(os.path.join(AUDIO_ROOT, d)):
            if f.endswith(".mp3") and f not in wanted:
                os.remove(os.path.join(AUDIO_ROOT, d, f))
    manifest = {k: v for k, v in manifest.items() if v["file"] in wanted}
    with open(MANIFEST, "w") as f:
        json.dump(manifest, f, indent=1, sort_keys=True)
    total = sum(v["duration"] for v in manifest.values())
    print(f"{len(manifest)} recordings, {total / 60:.1f} min")


if __name__ == "__main__":
    main()
