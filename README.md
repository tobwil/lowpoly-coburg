# lowpoly-coburg

Low-Poly-3D-Karte der ganzen Stadt Coburg als Diorama, im Browser. Gebäude, Gelände und Boden kommen aus offenen Daten. Busse und Züge fahren nach Fahrplan durch die Stadt. Die Idee stammt von der Low-Poly-Karte von Helsinki (helsinki.catjam.fi).

## Was drin ist

- **Stadtgebiet**: alle 48 km² innerhalb der Stadtgrenze (OSM-Relation 62717), entlang der Grenze ausgeschnitten wie ein Modell auf einer Platte.
- **Gebäude**: rund 27.600 LoD2-Gebäude mit echten Dachformen. Fassaden- und Dachfarben stammen aus OSM-Tags, wo welche eingetragen sind. Sonst wählt die Pipeline sie aus einer Palette. Fenster zeichnet ein Shader (nur auf Wohn-, Gewerbe- und öffentlichen Gebäuden).
- **Zwei Detailstufen**: In der Nähe werden die LoD2-Dächer geladen, weiter weg vereinfachte Klötze. Beim Gelände ist es nah ein 10-m-Raster mit 1-m-Bodentextur, fern ein 20-m-Raster mit einer Übersichtstextur. Fern werden nur 25 % der Bäume gezeichnet.
- **Wahrzeichen**:
  - Ehrenburg, St. Moriz, Rathaus, Stadthaus und Veste bekommen Farben nach Referenzfotos.
  - Ehrenburg bekommt dazu Ziertürmchen.
  - Das Rathaus bekommt den Coburger Erker und eine Kupferhaube auf dem Dachreiter.
  - Das Stadthaus bekommt seine beiden Eckerker.
- **Busse und Züge**: Stadtbus, Regionalbusse, RB/RE und ICE aus den gtfs.de-Feeds, für einen Werktag, einen Samstag und einen Sonntag. Die Wege zwischen den Halten werden über das OSM-Straßen- bzw. Gleisnetz geroutet. Die Uhr läuft in Echtzeit (Europe/Berlin) oder im Zeitraffer. Ein Klick auf ein Fahrzeug zeigt Linie und Ziel.
- **Optik**: Pixel-Look mit niedriger Renderauflösung und Kantenlinien, Schatten und einstellbarem Sonnenstand.

## Daten und Lizenzen

| Daten | Quelle | Lizenz |
|---|---|---|
| LoD2-Gebäude (CityGML), DGM1-Gelände | Bayerische Vermessungsverwaltung, geodaten.bayern.de/opengeodata | CC BY 4.0 |
| Straßen, Flächen, Gewässer, Namen, Stadtgrenze | © OpenStreetMap-Mitwirkende | ODbL |
| Fahrplan (fv_free, rv_free, nv_free) | gtfs.de / DELFI e.V. | CC BY 4.0 |

Die Rohdaten (etwa 1,4 GB) und die erzeugten Kacheln sind nicht im Repository. Beides lässt sich jederzeit neu erzeugen.

## Bauen

```bash
pip install numpy lxml pyproj shapely mapbox-earcut tifffile imagecodecs pillow scipy networkx
```

```bash
cd pipeline
python3 fetch_data.py   # lädt Stadtgrenze, LoD2, DGM1, OSM (über die OSM-API, kachelweise) und GTFS nach data/raw
python3 terrain.py      # Geländeraster + Stadtmaske (data/work/terrain.npz)
python3 transit.py      # Busse und Züge -> web/public/data/transit.json (~1 min)
python3 build.py        # Kacheln, Texturen, Bäume, Wahrzeichen -> web/public/data (~1,5 min)
```

```bash
cd web
npm install
npx vite build          # statische Seite in web/dist
npx vite preview        # lokal ansehen
```

## Aufbau

- `pipeline/geo.py`: Gebiet, Kachelraster, Koordinaten (EPSG:25832, Szenen-Ursprung in der Altstadt)
- `pipeline/terrain.py`: DGM1-Kacheln → 10-m-Raster und Zellmaske innerhalb der Stadtgrenze
- `pipeline/build.py`: LoD2 → Gebäude in zwei Detailstufen, OSM → Bodentexturen und Bäume, Diorama-Rand
- `pipeline/landmarks.py`: Farben, Zusatzgeometrie und Beschriftung der Wahrzeichen
- `pipeline/transit.py`: GTFS-Fahrten im Stadtgebiet, Routing auf dem OSM-Netz, Sichtbarkeit innerhalb der Stadt
- `web/src/world.js`: Streaming der 1-km-Kacheln und Detailstufen, Fenster-Shader
- `web/src/transit.js`: Fahrzeuge nach Fahrplan, Wagenzüge folgen dem Weg
- `web/src/main.js`: Szene, Pixel-Nachbearbeitung, Uhr, Beschriftungen, Bedienung

## Grenzen

- Der Verkehr folgt dem Soll-Fahrplan. Echtzeit (GTFS-RT von gtfs.de, wie im Projekt `bahnimprove`) bräuchte einen eigenen Server, der den Feed abholt.
- Feiertage werden nicht berücksichtigt. Gezeigt werden die Fahrpläne von Mittwoch, Samstag und Sonntag aus dem aktuellen Feed.
- Die Gebäudefarben sind meist geschätzt. LoD2 enthält nur Formen, keine Farben.
