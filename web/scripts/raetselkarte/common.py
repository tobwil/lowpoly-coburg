"""Shared settings for the printable riddle maps (Rätselkarte). See README.md."""
import json
import os
import re
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.abspath(os.path.join(HERE, '..', '..'))
REPO = os.path.dirname(WEB)
OUT = os.path.join(WEB, 'public', 'raetselkarte')
CACHE = os.environ.get('RK_CACHE', '/tmp/raetselkarte')
# built data of the site (meta.json, tours.json, chunks/b_*.json): the local build if there is one, else the live site
LOCAL_DATA = os.path.join(WEB, 'public', 'data')
DATA = os.environ.get('RK_DATA') or (LOCAL_DATA if os.path.exists(os.path.join(LOCAL_DATA, 'meta.json')) else 'https://minicoburg.de/data')
OX, OY = 640600.0, 5569400.0  # local origin of the model (x = east, z = south, metres)
os.makedirs(CACHE, exist_ok=True)

# small monuments (OSM node -> footprint radius in m); positions are read from the OSM data
MONUMENTS = {'Albert-Denkmal': (257040514, 3.2), 'Ernst-I-Denkmal': (309791358, 3.4), 'Ernst-II-Denkmal': (310723868, 5.0),
             'Josias-Denkmal': (256703053, 3.0), 'Gurken-Alex': (257040510, 2.5)}


def data_file(name):
    """a file of the built site data, cached"""
    dst = os.path.join(CACHE, 'data', name)
    if not os.path.exists(dst):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if DATA.startswith('http'):
            req = urllib.request.Request(f'{DATA}/{name}', headers={'User-Agent': 'minicoburg-raetselkarte'})
            with urllib.request.urlopen(req, timeout=120) as r, open(dst, 'wb') as f:
                f.write(r.read())
        else:
            with open(os.path.join(DATA, name), 'rb') as s, open(dst, 'wb') as f:
                f.write(s.read())
    return dst


def load_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def slug(name):
    n = name.lower().replace('ü', 'ue').replace('ä', 'ae').replace('ö', 'oe').replace('ß', 'ss')
    return re.sub('[^a-z]+', '-', n).strip('-')
