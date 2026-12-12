#!/bin/sh
# Makes the printable riddle maps (web/public/raetselkarte/) and web/src/paper-rounds.json. See README.md.
set -e
cd "$(dirname "$0")"
export NODE_PATH="${NODE_PATH:-/opt/node-tools/node_modules}"
python3 osm.py        # OpenStreetMap around the old town -> cache
python3 meshes.py     # landmarks cut out of the built model
node render.mjs       # rendered with three.js (headless Chromium)
python3 sticker.py    # stickers with a white edge -> public/raetselkarte/img/
python3 routes.py     # walking routes
python3 pages.py      # pages + paper-rounds.json
node preview.mjs      # small pictures for the overview page
