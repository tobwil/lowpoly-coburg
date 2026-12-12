# Rätselkarte (printable riddle maps)

Makes `web/public/raetselkarte/`: three rounds through Coburg for kids to print (A4), each with a map and riddle sheets,
and `web/src/paper-rounds.json` for the app (solution word → certificate, `web/src/paper.js`).

| round | page | stations | word |
|---|---|---|---|
| Kleine Stadtrunde | `klein.html` | 6, loop | HANNES |
| Große Stadtrunde | `gross.html` | 9, loop | STADTTORE |
| Abenteuer bis zur Veste | `veste.html` | 6, one way, landscape map | RITTER |

Rounds, words, texts and layout tweaks are in `rounds.py`. The riddles come from the kids' version of the old-town tour
(`pipeline/tours_kids.json`); Hannes' lines on paper are word-for-word excerpts. Every page also holds a birthday version
(`#geburtstag&name=…&alter=…`, switched by `raetsel.js`; the name never leaves the browser).

`raetsel.css`, `raetsel.js`, `fonts/` (Fredoka, SIL OFL) are written by hand; everything else in the folder is generated.

## Run

```sh
pip install -r pipeline/requirements.txt   # shapely, networkx, scipy, pillow
(cd web && npm ci)                         # three.js for render.mjs
web/scripts/raetselkarte/run.sh
```

Needs Playwright with Chromium (`NODE_PATH` to it, default `/opt/node-tools/node_modules`). The model data (`meta.json`,
`tours.json`, `chunks/b_*.json`) is read from `web/public/data` if it was built, else from https://minicoburg.de/data
(`RK_DATA` to choose). Downloads are cached in `RK_CACHE` (default `/tmp/raetselkarte`). OpenStreetMap comes from the
OSM API (`api.openstreetmap.org/api/0.6/map`), data © OpenStreetMap contributors, ODbL.

Steps: `osm.py` → `meshes.py` (landmarks cut out of the model by footprint, connected parts only, so neighbour houses
fall away) → `render.mjs` (orthographic, from the south, 55° from above, statues 30°) → `sticker.py` (white edge) →
`routes.py` (shortest walk over OSM footpaths between the stops of the digital old-town tour) → `pages.py` → `preview.mjs`.

Check after a change: print preview in Chrome (two pages; three for the big round), and that every riddle sheet fits
(the cards shrink to their text, the solution box must stay on the page).
