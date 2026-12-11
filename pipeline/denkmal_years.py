"""Building years from the list of listed buildings for the time slider -> denkmal_years.json.

Source: Wikipedia, "Liste der Baudenkmäler in Coburg" and its sub-pages (one per initial letter and
district), which give every listed building with coordinates, the D-number of the Bavarian State
Office for Monument Protection and a description. The year is the earliest year the description mentions (construction, "im Kern", or a first mention,
which also means a building stood there); renovations come later and are ignored that way.
Centuries ("im 16. Jahrhundert", "Mitte des 18. Jahrhunderts") count as a year in that century.
Rows without a D-number (streets, ensembles) are skipped. This is an estimate for drawing, not a
building history: when the text is ambiguous the year errs towards older.

Run by hand (needs network): python denkmal_years.py
"""
import json
import os
import re
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PAGES = ["A", "B", "C", "E", "F", "G", "H", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V",
         "W", "Z", "Neuses", "Beiersdorf", "Bertelsdorf", "Scheuerfeld", "Seidmannsdorf", "Creidlitz",
         "Cortendorf", "Ketschendorf", "Neu- und Neershof", "Festungshof", "Lützelbuch", "Wüstenahorn", "Rögen"]
UA = {"User-Agent": "lowpoly-coburg-build/1.0 (open data map)"}

YEAR = re.compile(r"(?<![\d.])(1[0-9]{3}|20[0-2][0-9])(?![\d])")
CENT = re.compile(r"(Anfang|Beginn|Mitte|Ende|ersten Hälfte|zweiten Hälfte|ersten Viertel|letzten Viertel)?\s*(?:des\s+|der\s+)?"
                  r"(\d{1,2})\.\s*(?:Jahrhunderts?|Jh\.)", re.I)
PART = {"anfang": 5, "beginn": 5, "ersten viertel": 10, "ersten hälfte": 25, "mitte": 50, "zweiten hälfte": 70,
        "letzten viertel": 85, "ende": 90}


def fetch(page):
    title = urllib.parse.quote(("Liste der Baudenkmäler in Coburg/" + page).replace(" ", "_"))
    url = f"https://de.wikipedia.org/w/index.php?title={title}&action=raw"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read().decode("utf-8")
        except Exception:
            time.sleep(10 * (attempt + 1))
    raise SystemExit("could not load " + page)


def clean(s):
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<[^>]+>|\{\{[^}]*\}\}|&shy;", "", s)
    return s.replace("&nbsp;", " ")


def years_in(text):
    out = [int(y) for y in YEAR.findall(text) if 1000 <= int(y) <= 2026]
    for part, c in CENT.findall(text):
        c = int(c)
        if 9 <= c <= 21:
            out.append((c - 1) * 100 + PART.get(part.lower().strip(), 30))
    return out


def year_of(desc):
    # renovations and conversions are described with the same verbs as the first building, so the
    # earliest year wins; that also covers "im Kern 15. Jahrhundert" with a later facade
    allyears = years_in(desc)
    return min(allyears) if allyears else None


def parse(text):
    out = []
    for row in text.split("\n|-"):
        m = re.search(r"NS=([\d.]+)\s*\|\s*EW=([\d.]+)", row)
        d = re.search(r"D-4-63-000-\d+", row)
        if not m or not d:
            continue
        cells = re.split(r"\n\|(?!-)", row)
        if len(cells) < 3:
            continue
        name = clean(cells[1].split("{{Coordinate")[0]).strip()
        desc = clean(cells[2].split("|", 1)[-1] if cells[2].startswith(" style") else cells[2]).strip()
        y = year_of(desc)
        if y is None:
            continue
        out.append({"d": d.group(0), "name": name, "lat": float(m.group(1)), "lon": float(m.group(2)), "year": y})
    return out


def main():
    items, seen = [], set()
    for p in PAGES:
        for it in parse(fetch(p)):
            if it["d"] in seen:
                continue
            seen.add(it["d"])
            items.append(it)
        time.sleep(2)
    items.sort(key=lambda x: x["d"])
    data = {"_quelle": "Wikipedia, Liste der Baudenkmäler in Coburg mit Teilseiten (Stand 12/2026); Baujahr aus der "
                       "Beschreibung geschätzt (denkmal_years.py)", "items": items}
    with open(os.path.join(HERE, "denkmal_years.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=0)
    print(len(items), "listed buildings with a year")


if __name__ == "__main__":
    main()
