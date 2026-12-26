"""Step 6: the printable pages -> public/raetselkarte/<round>.html (map + riddle sheets) and web/src/paper-rounds.json.
Each page holds the normal and the birthday version; raetsel.js switches between them (body.bday) and fills in the name."""
import html
import json
import math
import os
import random
from collections import defaultdict

from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.ops import linemerge

from common import CACHE, OUT, REPO, WEB, data_file, load_json, slug
from rounds import BIG, DECO, GO, HINT, ROUNDS, SAY, SHORTNAME, STATION_STICKER

esc = html.escape
FOOT = ('Karte: © OpenStreetMap-Mitwirkende (ODbL) · Wahrzeichen: MiniCoburg-Modell, Geodaten © Bayerische Vermessungsverwaltung '
        '(CC BY 4.0) · Texte: Tobias Wilhelm, MiniCoburg (CC BY 4.0)')
RW = {"primary": 3.4, "secondary": 3.2, "tertiary": 2.8, "unclassified": 2.3, "residential": 2.3, "living_street": 2.3, "pedestrian": 2.6,
      "service": 1.4, "footway": 1.0, "path": 1.0, "steps": 1.0, "cycleway": 1.0, "primary_link": 2.5, "secondary_link": 2.5,
      "tertiary_link": 2.2}
PAST = ['#fbe3d6', '#fcf0c8', '#e0edf7', '#f9dfe6', '#ebe5f6', '#fdeedd']  # pastel house colours
OTHER = 'BCEFGHIKLOPRSTW'  # letters for the wrong answers


def d_of(p, close=False):
    return "M" + " L".join(f"{x:.1f},{z:.1f}" for x, z in p) + ("Z" if close else "")


def short(n):
    return SHORTNAME.get(n, n)


class Page:
    def __init__(self, key, feat, route, labels):
        self.key, self.rd, self.feat, self.R, self.labels = key, ROUNDS[key], feat, route, labels
        rd = self.rd
        allp = [p for s in route['segs'] for p in s]
        x0, x1 = min(p[0] for p in allp), max(p[0] for p in allp)
        z0, z1 = min(p[1] for p in allp), max(p[1] for p in allp)
        self.portrait = (z1 - z0) > (x1 - x0) * 0.9
        pw, ph = (210, 297) if self.portrait else (297, 210)
        self.MW, self.MH = pw - 16, ph - 50
        pad = rd['pad']
        s = self.s = min((self.MW - 2 * pad) / (x1 - x0), (self.MH - 2 * pad) / (z1 - z0))  # mm per metre
        w, h = self.MW / s, self.MH / s
        sh = rd.get('shift', (0, 0))  # move the content in the frame (mm, right / up)
        self.vx = (x0 + x1) / 2 - w / 2 - sh[0] / s
        self.vz = (z0 + z1) / 2 - h / 2 + sh[1] / s
        self.w, self.h = w, h
        self.view = Polygon([(self.vx, self.vz), (self.vx + w, self.vz), (self.vx + w, self.vz + h), (self.vx, self.vz + h)]).buffer(40)
        self.stops = rd['stops']
        self.rnd = random.Random(3)

    def mm(self, v):  # mm on paper -> metres
        return v / self.s

    def lw(self, v):
        return f'{self.mm(v):.2f}'

    def to_mm(self, p):
        return (p[0] - self.vx) * self.s, (p[1] - self.vz) * self.s

    def svg_open(self, cls=''):
        return (f'<svg{cls} viewBox="{self.vx:.1f} {self.vz:.1f} {self.w:.1f} {self.h:.1f}" width="{self.MW}mm" height="{self.MH}mm" '
                f'xmlns="http://www.w3.org/2000/svg" aria-hidden="true">')

    def base_map(self):
        feat, mm, lw, rnd, view = self.feat, self.mm, self.lw, self.rnd, self.view
        svg = [self.svg_open(), f'<rect x="{self.vx:.1f}" y="{self.vz:.1f}" width="{self.w:.1f}" height="{self.h:.1f}" fill="#e6f0cc"/>']
        greens = []
        for f in feat['wood'] + feat['green']:
            try:
                pg = Polygon(f['p']).buffer(0)
            except Exception:
                continue
            if not pg.intersects(view):
                continue
            greens.append(pg)
            svg.append(f'<path d="{d_of(f["p"], 1)}" fill="#cfe3a4" stroke="#9cbc6b" stroke-width="{lw(0.3)}"/>')
        for f in feat['water']:
            svg.append(f'<path d="{d_of(f["p"], 1)}" fill="#a9d6ee" stroke="#6fb2d6" stroke-width="{lw(0.4)}"/>')
        for f in feat['river']:
            svg.append(f'<path d="{d_of(f["p"])}" fill="none" stroke="#a9d6ee" stroke-width="{lw(3.2)}" stroke-linecap="round"/>')
        roads = [r for r in feat['highway'] if r['t'] in RW and len(r['p']) > 1 and LineString(r['p']).intersects(view)]
        roads.sort(key=lambda r: RW[r['t']])
        for r in roads:
            svg.append(f'<path d="{d_of(r["p"])}" fill="none" stroke="#5a4636" stroke-width="{lw(RW[r["t"]] + 0.7)}" '
                       f'stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>')
        for r in roads:
            col = '#fff6e3' if r['t'] != 'pedestrian' else '#fbe7bf'
            svg.append(f'<path d="{d_of(r["p"])}" fill="none" stroke="{col}" stroke-width="{lw(RW[r["t"]])}" '
                       f'stroke-linecap="round" stroke-linejoin="round"/>')
        for b in feat['building']:
            try:
                pg = Polygon(b['p'])
            except Exception:
                continue
            if not pg.is_valid or not pg.intersects(view):
                continue
            svg.append(f'<path d="{d_of(b["p"], 1)}" fill="{PAST[rnd.randrange(len(PAST))]}" stroke="#8a7060" '
                       f'stroke-width="{lw(0.25)}" stroke-linejoin="round"/>')
        # cartoon trees in parks and woods
        trees = []
        for pg in greens:
            pg = pg.intersection(view)
            if pg.is_empty:
                continue
            minx, miny, maxx, maxy = pg.bounds
            inner = pg.buffer(-mm(1.5))
            for _ in range(min(int(pg.area / (mm(5.5) ** 2)), 400)):
                p = Point(rnd.uniform(minx, maxx), rnd.uniform(miny, maxy))
                if inner.contains(p) and all((p.x - t[0]) ** 2 + (p.y - t[1]) ** 2 > mm(4.2) ** 2 for t in trees):
                    trees.append((p.x, p.y))
        for x, z in sorted(trees, key=lambda t: t[1]):
            r = mm(rnd.uniform(1.9, 2.5))
            svg.append(f'<rect x="{x - mm(0.35):.1f}" y="{z:.1f}" width="{mm(0.7):.1f}" height="{mm(1.6):.1f}" fill="#8a5a3b"/>'
                       f'<circle cx="{x:.1f}" cy="{z - mm(0.6):.1f}" r="{r:.1f}" fill="{rnd.choice(["#7fb85a", "#8cc265", "#74ad52"])}" '
                       f'stroke="#3f6b2c" stroke-width="{lw(0.3)}"/>'
                       f'<circle cx="{x - r * .3:.1f}" cy="{z - mm(0.6) - r * .35:.1f}" r="{r * .3:.1f}" fill="#fff" opacity=".25"/>')
        street_labels, route_labels = self.street_names(roads)
        svg += street_labels
        svg.append('</svg>')
        self.route_labels = route_labels
        return '\n'.join(svg)

    def street_names(self, roads):
        """names along the streets; the streets of the route in bold beside the red line (they go into the route layer)"""
        mm = self.mm
        byname = defaultdict(list)
        inner = self.view.buffer(-40)
        for r in roads:
            if r.get('n') and r['t'] not in ('footway', 'path', 'steps', 'cycleway'):
                ls = LineString(r['p']).intersection(inner)
                if ls.geom_type == 'LineString' and not ls.is_empty:
                    byname[r['n']].append(ls)
        route_ls = [LineString(sg) for sg in self.R['segs']]
        on_route = {nm for nm, lss in byname.items()
                    if any(l.distance(rl) < 3 and l.intersection(rl.buffer(4)).length > 15 for l in lss for rl in route_ls)}
        other, mine = [], []
        for i, (nm, lss) in enumerate(sorted(byname.items())):
            if nm == 'Markt':
                continue
            mg = linemerge(MultiLineString(lss))
            parts = list(mg.geoms) if mg.geom_type == 'MultiLineString' else [mg]
            ls = max(parts, key=lambda l: l.length)
            if nm in on_route:
                near = [p for p in parts if any(p.distance(rl) < 4 for rl in route_ls)]
                if near:
                    ls = max(near, key=lambda l: l.length)
            fs = 2.9 if nm in on_route else 2.3
            need = mm(len(nm) * fs * 0.55 + 4)
            if ls.length < need and nm in on_route:
                fs = 2.4
                need = mm(len(nm) * fs * 0.55 + 2)
            if ls.length < need:
                continue
            c = list(ls.coords)
            if c[-1][0] < c[0][0]:
                c = c[::-1]
            target = mine if nm in on_route else other
            pid = f'{self.key}-st{i}'
            col = '#3a2c22' if nm in on_route else '#7d6a5a'
            dy = mm(fs * 0.35) - (mm(3.3) if nm in on_route else 0)
            target.append(f'<path id="{pid}" d="{d_of(c)}" fill="none"/>')
            target.append(f'<text font-family="Fredoka" font-weight="{600 if nm in on_route else 400}" font-size="{mm(fs):.1f}" '
                          f'fill="{col}" stroke="#fff6e3" stroke-width="{mm(0.9):.1f}" paint-order="stroke" dy="{dy:.1f}">'
                          f'<textPath href="#{pid}" startOffset="50%" text-anchor="middle">{esc(nm)}</textPath></text>')
        return other, mine

    def route_layer(self):
        lw, mm = self.lw, self.mm
        svg = [self.svg_open(' class="route"')]
        for seg in self.R['segs']:
            svg.append(f'<path d="{d_of(seg)}" fill="none" stroke="#fff" stroke-width="{lw(3.4)}" stroke-linecap="round" '
                       f'stroke-linejoin="round" opacity=".95"/>')
        for seg in self.R['segs']:  # dots like on a board game
            svg.append(f'<path d="{d_of(seg)}" fill="none" stroke="#e4572e" stroke-width="{lw(1.9)}" stroke-linecap="round" '
                       f'stroke-linejoin="round" stroke-dasharray="0 {lw(3.2)}"/>')
        for seg in self.R['segs']:  # arrow in walking direction
            ls = LineString(seg)
            if ls.length < mm(30):
                continue
            a, b = ls.interpolate(ls.length / 2 - mm(1)), ls.interpolate(ls.length / 2 + mm(1))
            ang = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
            svg.append(f'<g transform="translate({b.x:.1f},{b.y:.1f}) rotate({ang:.0f})"><path d="M{mm(1.8):.1f},0 '
                       f'L{-mm(1.6):.1f},{-mm(1.9):.1f} L{-mm(0.6):.1f},0 L{-mm(1.6):.1f},{mm(1.9):.1f}Z" fill="#e4572e" stroke="#fff" '
                       f'stroke-width="{lw(0.4)}"/></g>')
        svg += self.route_labels
        svg.append('</svg>')
        return '\n'.join(svg)

    def overlay(self):
        """3D landmark stickers on their footprint, station fields, start and finish"""
        out, items = [], []
        ex = self.rd.get('ex', 1.1)
        station = {STATION_STICKER.get(n) for n in self.stops}
        for n in DECO:
            f = slug(n)
            fx, fz, _ = self.labels[n]
            px, py = self.to_mm((fx, fz))
            if not (-30 < px < self.MW + 30 and -30 < py < self.MH + 50):
                continue
            m = load_json(os.path.join(CACHE, 'sticker', f + '.json'))
            k = self.s / m['ppm'] * ex * self.rd.get('big', {}).get(n, BIG.get(n, 1))
            items.append((fz, f, px, py, m, k))
        for fz, f, px, py, m, k in sorted(items):
            out.append(f'<img class="stk{" st" if f in station else ""}" src="img/{f}.webp" alt="" style="left:{px - m["ax"] * k:.1f}mm;'
                       f'top:{py - m["ay"] * k:.1f}mm;width:{m["w"] * k:.1f}mm;height:{m["h"] * k:.1f}mm">')
        lside = self.rd.get('lside', {})
        for i, name in enumerate(self.stops, 1):
            px, py = self.to_mm(self.R['pts'][i - 1])
            out.append(f'<div class="field" style="left:{px - 4.5:.1f}mm;top:{py - 4.5:.1f}mm">{i}'
                       f'<span class="nm {lside.get(name, "r")}">{esc(short(name))}</span></div>')
        spx, spy = self.to_mm(self.R['pts'][0])
        loop = self.rd['loop']
        out.append(f'<div class="flag" style="left:{spx + 3:.1f}mm;top:{spy - 14:.1f}mm">🚩 {"START &amp; ZIEL" if loop else "START"}</div>')
        if not loop:
            ex_, ey = self.to_mm(self.R['pts'][-1])
            out.append(f'<div class="flag" style="left:{ex_ - 30:.1f}mm;top:{ey + 6:.1f}mm">🏁 ZIEL</div>')
        return ''.join(out)

    def directions(self, k, named):
        segs = self.R['segs']
        if k >= len(segs):
            return ''
        ls = LineString(segs[k])
        names = []
        for d in range(0, int(ls.length), 8):
            p = ls.interpolate(d)
            best = min(named, key=lambda t: t[1].distance(p))
            if best[1].distance(p) < 4 and best[0] not in names:
                names.append(best[0])
        names = [n for n in names if n != 'Markt'] or names
        nxt = self.R['stops'][k + 1]
        dest = 'zurück zum Marktplatz' if (self.rd['loop'] and k == len(segs) - 1) else f'zu Station {k + 2}: {short(nxt)}'
        via = ' und '.join(names) if len(names) <= 2 else ', '.join(names[:-1]) + ' und ' + names[-1]
        via = GO.get((self.key, k)) or (f'über {via}' if names else '')
        via = via + ' ' if via else ''
        return (f'<p class="go">➜ <b>Weiter:</b> {esc(via)}{esc(dest)} <span>(ca. {round(ls.length / 10) * 10} m)</span></p>')

    def sheets(self, riddles):
        word = self.rd['word']
        rnd = random.Random(11)
        named = [(r['n'], LineString(r['p'])) for r in self.feat['highway'] if r.get('n') and len(r['p']) > 1]
        cards = []
        for i, name in enumerate(self.stops, 1):
            st = riddles[name]
            d = st['de']
            row = []
            for j in range(3):
                if j == st['ok']:
                    row.append(word[i - 1])
                else:
                    c = rnd.choice(OTHER)
                    while c == word[i - 1] or c in row:
                        c = rnd.choice(OTHER)
                    row.append(c)
            opts = ''.join(f'<li><span class="box"></span><span class="opt">{esc(a)}</span><span class="let">{row[j]}</span></li>'
                           for j, a in enumerate(d['a']))
            cards.append(f'<div class="card"><div class="ch"><span class="no">{i}</span><span class="nm">{esc(short(name))}</span>'
                         f'<span class="badge"><span class="ico">{st["icon"]}</span><small>{esc(d["badge"])}</small></span></div>'
                         f'<p class="say"><b>Hannes:</b> „{esc(SAY[name])}“</p><p class="q">{esc(d["q"])}</p><ul>{opts}</ul>'
                         f'{self.directions(i - 1, named)}<p class="hint">Tipp: {esc(HINT.get(name, d["hint"]))}</p></div>')
        boxes = ''.join(f'<span class="wb"><small>{i}</small></span>' for i in range(1, len(word) + 1))
        final = (f'<div class="final"><div class="row"><div><h3>🗝️ Lösungswort</h3><p>Trag die Buchstaben der richtigen Antworten '
                 f'der Reihe nach ein:</p><div class="word">{boxes}</div></div><div>'
                 f'<p class="big n">Gib das Wort in <b>MiniCoburg</b> ein und hol dir deine <b>Urkunde</b>!<br>'
                 f'<span class="url">minicoburg.de → Touren → Lösungswort eingeben</span></p>'
                 f'<p class="n">Diese Runde hat geschafft: ____________________</p>'
                 f'<p class="big b">Sagt das Wort <span class="bParents">den Eltern</span> ganz leise ins Ohr. '
                 f'Sie wissen, wo der <b>Schatz</b> versteckt ist! 🎁</p><p class="b">Team: ________________ Zeit: ___ : ___</p>'
                 f'</div></div></div>')
        per = 6
        groups = [cards[k:k + per] for k in range(0, len(cards), per)]
        pages = []
        for k, g in enumerate(groups):
            last = k == len(groups) - 1
            no = f' {k + 1}' if len(groups) > 1 else ''
            pages.append(f'<section class="page p riddles"><h2>Rätselblatt{no}<small>Kreuze an, merk dir den Buchstaben und male das '
                         f'Abzeichen aus!</small></h2><div class="grid">{"".join(g)}{final if last else ""}</div></section>')
        return pages

    def html(self, riddles):
        rd, R = self.rd, self.R
        km = f'{R["len"] / 1000:.1f}'.replace('.', ',')
        sub_n = f'Mit Türmer Hannes · {rd["sub"]} · {km} km · {rd["time"]}'
        sub_b = f'{rd["title"]} mit Türmer Hannes · {rd["sub"]} · {rd["time"]}'
        head = (f'<header><div class="ttl"><h1><span class="n">{esc(rd["title"])}</span><span class="b bTitle">Schatzsuche zum Geburtstag'
                f'</span></h1><p><span class="n">{esc(sub_n)}</span><span class="b">{esc(sub_b)}</span></p></div>'
                f'<div class="brand">MiniCoburg<small>minicoburg.de</small></div></header>')
        bubble = ('<span class="n">Hallo, ich bin <b>Hannes</b>, der Türmer vom Spitaltor! Folge den <b class="red">roten Punkten</b>. '
                  'An jedem gelben Feld wartet ein Rätsel.</span>'
                  '<span class="b">Hallo, ich bin <b>Hannes</b>! Heute zeige ich <b class="bName">dem Geburtstagskind</b> und euch meine '
                  'Stadt. Folgt den <b class="red">roten Punkten</b> und sammelt die Buchstaben. Das Lösungswort führt zum <b>Schatz</b>!</span>')
        scale_m = round(self.mm(20) / 10) * 10
        mp = (f'<section class="page {"p" if self.portrait else "l"}"><div class="lin">{head}'
              f'<div class="map" style="width:{self.MW}mm;height:{self.MH}mm" role="img" aria-label="Karte der Runde mit {len(self.stops)} '
              f'Stationen: {esc(", ".join(short(n) for n in self.stops))}">'
              f'{self.base_map()}{self.overlay()}{self.route_layer()}'
              f'<div class="bubble" style="{rd.get("bubble", "")}">{bubble}</div><div class="compass">N<span>▲</span></div>'
              f'<div class="scale"><i style="width:{scale_m * self.s:.1f}mm"></i>{scale_m} m</div></div>'
              f'<footer>{esc(FOOT)}</footer></div></section>')
        others = ''.join(f'<a href="{k}.html"{" aria-current=page" if k == self.key else ""}>{esc(v["title"])}</a>'
                         for k, v in ROUNDS.items())
        bar = (f'<div class="bar" role="region" aria-label="Druckeinstellungen"><a class="back" href="./">← Alle Runden</a>'
               f'<nav aria-label="Runden">{others}</nav>'
               f'<label class="chk"><input type="checkbox" id="bday"> Für einen Kindergeburtstag</label>'
               f'<span class="bonly"><label>Name <input id="bname" maxlength="20" autocomplete="off" placeholder="z. B. Mia"></label>'
               f'<label>Alter <input id="bage" type="number" min="3" max="16" inputmode="numeric" placeholder="9"></label></span>'
               f'<button id="print" type="button">Drucken</button>'
               f'<p class="tip">Zwei Seiten A4 (bei der großen Runde drei). Am besten farbig drucken, „Seite anpassen“ aus.</p></div>')
        return (f'<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
                f'<title>{esc(rd["title"])} · Rätselkarte · MiniCoburg</title>'
                f'<meta name="description" content="Rätselkarte zum Ausdrucken: {esc(rd["title"])} durch Coburg mit Türmer Hannes, '
                f'{len(self.stops)} Stationen mit Rätseln und Lösungswort. Auch als Schatzsuche zum Kindergeburtstag.">'
                f'<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="raetsel.css"></head>'
                f'<body data-round="{self.key}">{bar}<main class="sheets">{mp}{"".join(self.sheets(riddles))}</main>'
                f'<script src="raetsel.js"></script></body></html>')


def index_html(routes):
    cards = []
    for key, rd in ROUNDS.items():
        km = f'{routes[key]["len"] / 1000:.1f}'.replace('.', ',')
        kind = 'Rundweg ab dem Marktplatz' if rd['loop'] else 'vom Marktplatz bergauf bis zur Burg'
        cards.append(f'<li class="round"><a href="{key}.html"><img src="img/vorschau-{key}.jpg" alt="" width="400" '
                     f'height="{566 if ROUNDS[key]["loop"] else 283}" loading="lazy"><h2>{esc(rd["title"])}</h2></a>'
                     f'<p>{len(rd["stops"])} Stationen · {km} km · {esc(rd["time"])}<br>{kind}</p>'
                     f'<p class="st">{esc(" → ".join(short(n) for n in rd["stops"]))}</p>'
                     f'<p class="links"><a class="btn" href="{key}.html">Ansehen und drucken</a> '
                     f'<a href="{key}.html#geburtstag">als Geburtstags-Schatzsuche</a></p></li>')
    return f"""<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rätselkarte zum Ausdrucken · MiniCoburg</title>
<meta name="description" content="Kinder-Rätselkarten für Coburg zum Ausdrucken: drei Runden mit Türmer Hannes, Rätseln an jeder Station und Lösungswort. Auch als Schatzsuche zum Kindergeburtstag.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="raetsel.css"></head>
<body class="index"><header class="bar"><a class="back" href="/">← zur Karte</a></header>
<main class="intro">
<h1>Rätselkarte zum Ausdrucken</h1>
<p class="lead">Druck dir eine Runde aus und geh mit <b>Türmer Hannes</b> auf Rätseljagd durch Coburg. Die Wahrzeichen stehen als kleine 3D-Bilder auf der Karte, die roten Punkte zeigen den Weg. An jeder Station wartet eine Frage, und die richtigen Antworten ergeben ein Lösungswort.</p>
<ul class="rounds">{"".join(cards)}</ul>
<section><h2>Für den Kindergeburtstag</h2>
<ol><li>Runde aussuchen und „Ansehen und drucken“ öffnen.</li>
<li>Das Häkchen <b>„Für einen Kindergeburtstag“</b> setzen, Name und Alter eintragen. Dann heißt die Karte zum Beispiel „Schatzsuche zu Mias 9. Geburtstag“.</li>
<li>Für jedes Team eine Karte und ein Rätselblatt drucken.</li>
<li>Den Schatz verstecken. Am Ziel sagen die Kinder das Lösungswort den Eltern ins Ohr und erfahren, wo der Schatz liegt.</li></ol>
<p class="muted">Name und Alter bleiben in deinem Browser und stehen nur auf dem Papier.</p></section>
<section><h2>Mit der Schulklasse</h2>
<p>Für Schulklassen und Kitas gibt es die Seite <a href="/schule/">Mit der Klasse auf Tour</a>: Tour und Rätsel-Stufe wählen und für jede Gruppe einen QR-Code drucken.</p></section>
<section><h2>Lösungswort einlösen</h2>
<p>Wer das Lösungswort hat, gibt es in MiniCoburg ein und bekommt eine Urkunde mit allen Abzeichen: <a href="/#loesungswort">Lösungswort eingeben</a> (oder in der Karte unter Touren).</p></section>
<section><h2>Gut zu wissen</h2>
<ul><li>Gedacht für Kinder von etwa 7 bis 11 Jahren, immer mit einem Erwachsenen: Einige Wege führen über Straßen.</li>
<li>Der Weg zur Veste ist steil und hat Stufen. Festes Schuhwerk hilft, mit Kinderwagen geht es nicht.</li>
<li>Farbig drucken auf A4. Im Druckfenster „Seite anpassen“ ausschalten, Ränder auf „Keine“ oder „Standard“.</li></ul></section>
<footer class="foot">{esc(FOOT)} · Schrift Fredoka (SIL Open Font License, <a href="fonts/OFL.txt">Lizenz</a>) · <a href="/impressum.html">Impressum</a> · <a href="/datenschutz.html">Datenschutz</a></footer>
</main></body></html>"""


def main():
    feat = load_json(os.path.join(CACHE, 'features.json'))
    routes = load_json(os.path.join(CACHE, 'routes.json'))
    meta = load_json(data_file('meta.json'))
    labels = {l['name']: l['fit'] for l in meta['labels'] if l.get('kind') == 'landmark' and l.get('fit')}
    labels.update(feat['monuments'])
    kids = load_json(os.path.join(REPO, 'pipeline', 'tours_kids.json'))['tours']['altstadt']['stops']
    riddles = {s['lm']: s for s in kids}
    os.makedirs(OUT, exist_ok=True)
    app = {}
    for key, rd in ROUNDS.items():
        pg = Page(key, feat, routes[key], labels)
        with open(os.path.join(OUT, key + '.html'), 'w', encoding='utf-8') as f:
            f.write(pg.html(riddles))
        print(key, 'portrait' if pg.portrait else 'landscape', round(pg.s, 3), 'mm/m', routes[key]['len'], 'm')
        assert len(rd['word']) == len(rd['stops'])
        app[key] = {'word': rd['word'], 'stops': rd['stops'], 'de': rd['title'], 'en': rd['en'], 'len': routes[key]['len']}
    with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(index_html(routes))
    with open(os.path.join(WEB, 'src', 'paper-rounds.json'), 'w', encoding='utf-8') as f:
        json.dump(app, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    main()
