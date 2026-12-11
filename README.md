# Mini-Coburg

**Die Stadt in 3D entdecken.** (Repository: `lowpoly-coburg`)

**Live:** https://coburg-lowpoly.netlify.app (mit Echtzeit-Verspätungen)

Mini-Coburg ist eine Low-Poly-3D-Karte der ganzen Stadt Coburg als Diorama, im Browser. Gebäude, Gelände und Boden kommen aus offenen Daten. Busse und Züge fahren nach Fahrplan durch die Stadt. Die Idee stammt von der Low-Poly-Karte von Helsinki (helsinki.catjam.fi).

## Was drin ist

- **Stadtgebiet**: alle 48 km² innerhalb der Stadtgrenze (OSM-Relation 62717). Rundherum läuft ein 1,5 km breites Umland ohne 3D-Häuser weiter, entsättigt wie eine Landkarte, das nach außen in den Himmel verblasst. Eine gestrichelte Linie markiert die Stadtgrenze.
- **Gebäude**: rund 27.600 LoD2-Gebäude mit echten Dachformen. Fassaden- und Dachfarben stammen aus OSM-Tags, wo welche eingetragen sind. Sonst wählt die Pipeline sie aus einer Palette. Fenster zeichnet ein Shader (nur auf Wohn-, Gewerbe- und öffentlichen Gebäuden).
- **Altstadt** (`pipeline/altstadt.py`, Umriss etwa das Ensemble „Altstadt mit Vorstädten“): Ziegeldächer in wenigen nahen Rottönen statt zufälligem Schiefer, Fassadenfarben aus einer eigenen Altstadt-Palette (Nachbarhäuser nie gleich), schmale hohe Fenster auf 3-m-Geschossen über einem höheren Erdgeschoss mit Sockel, Schaufenster dort, wo OSM einen Laden kennt oder die Denkmalliste einen Laden nennt, Schleppgauben auf steilen Dächern und Schornsteine. Sichtbares Fachwerk nur an den Häusern, bei denen die Denkmalliste es als sichtbar beschreibt (`pipeline/altstadt_denkmal.json`, aus der Wikipedia-Liste der Baudenkmäler in Coburg); die meisten Fachwerkhäuser der Altstadt sind verputzt. Gassen und Plätze sind als Pflaster gezeichnet, die Bodentextur hat dort doppelte Auflösung.
- **Zwei Detailstufen**: In der Nähe werden die LoD2-Dächer geladen, weiter weg vereinfachte Klötze. Wahrzeichen (Veste, Moriz, Schlösser, Tore …) stehen auch in der fernen Stufe in voller Form mit allen Details, damit sie schon beim Start und aus der Ferne richtig aussehen. Beim Gelände ist es nah ein 10-m-Raster mit 0,5-m-Bodentextur (doppelt so fein gezeichnet und heruntergerechnet, damit Straßen und Wege glatte Kanten statt Treppenstufen haben), fern ein 20-m-Raster mit einer Übersichtstextur. Weil das 10-m-Raster den Boden glättet, senkt `pipeline/terrain.py` es an jedem Gebäude (und an den Arkaden) so weit ab, dass das Gelände nirgends über dem echten Boden (DGM1, tiefster Punkt im Umkreis von 2 m) am Wandfuß liegt; sonst sähen Häuser am Hang versunken aus. Abgesenkt werden dabei die Rasterpunkte, die über dem echten Boden liegen, also an Stütz- und Burgmauern die obere Seite hinter der Mauer, nicht der Platz davor. Brücken (ALKIS-Funktion 53001_1800) kommen im LoD2 als massive Klötze bis zum Boden; sie werden als 1,3 m starke Fahrbahnplatte mit Pfeilern gezeichnet (Pfeiler alle ~20 m, nur wo darunter keine Straße, Bahn und kein Fluss verläuft). Straßen mit Gehweg (OSM-Tag sidewalk, sonst an Wohnstraßen mit Häusern daneben) bekommen helle Gehwegstreifen; Wohn- und Nebenstraßen sind heller als Hauptstraßen. Bäume halten 2 m Abstand zu Gebäuden, Denkmälern und Wahrzeichen-Details. Fern werden nur 25 % der Bäume gezeichnet.
- **Wahrzeichen**: Farben und Formen nach Referenzfotos (Wikimedia Commons) und Maßen aus Wikipedia (`pipeline/landmarks.py`). Wo die LoD2-Hülle eine grobe Turmspitze hat, wird sie oberhalb des Schafts weggelassen und neu gebaut.
  - Marktplatz: Prinz-Albert-Denkmal (Granitsockel mit Bronzefigur) und die beiden Renaissance-Brunnen am Rathaus.
  - Denkmäler: Herzog Ernst I. auf dem Schlossplatz (Blick zum Hofgarten), Reiterdenkmal Ernst II. am oberen Rand des Schlossplatzes (5,4 m Bronze auf 6 m Granitsockel), Prinz Friedrich Josias auf dem Theaterplatz. Position aus OSM, Höhe aus dem Gelände.
  - Brunnen: Gurken-Alex-Brunnen in der Herrngasse (Granitstock mit drei Schalen, Bronzefigur mit Gurkeneimer; mit Schild und Text), Rückertbrunnen, Sturmsbrunnen und Ketschentorbrunnen (nicht in OSM, an Ketschengasse 40 gesetzt).
  - Rathaus: Dreiecksgiebel mit vergoldetem Relief und Uhr, roter Coburger Erker auf der Ostecke, helle Laterne mit Kupferhaube auf dem Dachreiter.
  - Stadthaus: die beiden roten Eckerker mit welschen Hauben (der östliche auf einer Säule), Fialen auf den Zwerchgiebeln.
  - St. Moriz: Nordturm (72 m) mit Achteck, Ecktürmchen, Glockengeschoss, Galerie, Turmstube, welscher Haube, doppelter Laterne und Kupferspitze; Südturm (42 m) mit Schieferhaube. Sandstein und Ziegeldach nach Luftbild.
  - Ehrenburg: Fialen an den Ecken und entlang der Front zum Schlossplatz, welsche Haube mit Laterne auf dem Hauptturm.
  - Veste: Sandsteinfarbe, einheitliche Ziegeldächer, Schieferdach auf dem Fürstenbau, Zwiebelhaube auf dem Blauen Turm.
  - Schloss Callenberg: hohe Zwiebelhaube mit Laterne auf dem Uhrturm (statt der LoD2-Pyramide).
  - Stadttore: Durchfahrt, Uhrgeschoss, welsche Haube und Laterne.
  - Arkaden (nach Coburg-Arkaden1.jpg): Pavillon mit drei offenen Rundbogenportalen, zwei Fenstern mit Giebelverdachung und Balustrade; links und rechts davon je eine Freitreppe, die vor der Mauer zu einem Podest hinaufführt und dahinter zur Terrasse zurückkehrt (OSM-Treppen); dann die Stützmauern mit Blendbögen (nur einen Ton dunkler, keine Öffnungen), Gesims, Balustrade und Rasen dahinter. Die Füße folgen dem Gelände.
  - Weitere Wahrzeichen in und außerhalb der Innenstadt, Farben nach Foto und je das typische Merkmal: Salvatorkirche (Dachreiter mit Laterne), Bürglaß-Schlösschen (Balkon auf vier Säulen), Casimirianum und Marstall (Giebelfialen), Reithalle (zinnenbekrönte Front mit Ecktürmchen), Münzmeisterhaus (Fachwerk über Laubengang), Kongresshaus Rosengarten (Glasfassade), Schloss Eichhof (Gauben). Landestheater, Palais Edinburgh, Naturkundemuseum und die Schlösser Hohenfels und Falkenegg bekommen Fensterreihen mit Rund-, Spitz- oder Rechteckfenstern je Geschoss.
  - Bahnhof: Farben nach Foto, Bahnhofsuhr. Bahnsteigdächer und andere Überdachungen (LoD2-Funktion 51009_1610, z. B. auch am ZOB) stehen als Dach auf Stützen statt als massiver Block.
- **Busse und Züge**: Stadtbus, Regionalbusse, RB/RE und ICE aus den gtfs.de-Feeds, für die nächsten 8 Tage mit den echten Fahrt-IDs. Die Wege zwischen den Halten werden über das OSM-Straßen- bzw. Gleisnetz geroutet. Die Uhr läuft immer in Echtzeit (Europe/Berlin); einen Zeitraffer gibt es nicht mehr, Geschichte zeigt die Zeitreise. Ein Klick auf ein Fahrzeug zeigt Linie, Ziel und Verspätung.
- **Echtzeit**: Die Netlify-Funktion `/api/realtime` (`web/netlify/functions/realtime.mts`) liest den bundesweiten GTFS-Realtime-Feed von gtfs.de, filtert ihn auf die Coburger Fahrten (`data/rt-ids.json`) und liefert die Verspätungen. Das CDN hält die Antwort eine Minute, daher wird der Feed höchstens etwa einmal pro Minute geladen. Die App verschiebt die Fahrzeuge um die gemeldeten Verspätungen und blendet ausgefallene Fahrten aus. Ohne die Funktion (z. B. als reine statische Seite) läuft sie nach Soll-Fahrplan.
- **Fahrzeugliste**: Ein Klick auf „Busse“ oder „Züge“ zeigt alle Fahrzeuge, die gerade unterwegs sind. Ein Eintrag fliegt zum Fahrzeug und folgt ihm, bis man die Karte verschiebt.
- **Wetter und Tageszeit**: Optional (standardmäßig aus): Das aktuelle Wetter kommt von Open-Meteo (`/api/weather`, 10 Minuten im Cache): Regen, Schnee, Wolken, Nebel, Wind. Der Knopf „live“ bei „Sonne“ stellt Sonnenstand, Tag und Nacht passend zur Uhrzeit ein (standardmäßig aus, dann gilt der Regler).
- **Nachtbeleuchtung**: Nachts (Knopf „live“ bei „Sonne“) werden die Wahrzeichen, der Marktplatz, der Schlossplatz und die Veste warm von unten angestrahlt, mit einem Lichtschein auf dem Boden davor. Das sind keine echten Lichtquellen, sondern ein Zusatz im Gebäude- und Bodenshader (`web/src/floodlight.js`) für die 16 nächstgelegenen Orte (die Veste immer), deshalb kostet es auch auf dem Handy kaum Leistung. In früheren Epochen der Zeitreise bleibt es dunkel.
- **Wahrzeichen-Infos**: Die Schilder stehen knapp über dem höchsten Dachpunkt des Gebäudes (aus LoD2), auf Plätzen und in Parks etwas über dem Boden. Ein Klick auf eine Beschriftung zeigt eine Kurzbeschreibung mit Geschichte und Quellen. Die Texte sind recherchiert und in eigenen Worten verfasst (`pipeline/landmark_texts.json`); sie werden mit der Karte ausgeliefert, nicht live geladen.
- **Deutsch und Englisch**: Umschalter oben rechts (DE/EN). Die Sprache wird gemerkt und sonst aus der Browsersprache gewählt; `?lang=en` erzwingt Englisch. Alle Wahrzeichen-Texte, Touren und Bedienelemente gibt es in beiden Sprachen.
- **Suche und Orte mit Filtern** („Orte“): Oben eine Suche über Wahrzeichen, Museen, Parken, Toiletten, Touren und Stadtteile, darunter die wichtigsten Wahrzeichen als Schnellwahl. Dazu Museen, Parken, Toiletten und Tourist-Info (`pipeline/poi.py`), mit Adresse, Öffnungszeiten samt „jetzt geöffnet/geschlossen“, Preisen bzw. Tarifen, Website, Telefon und Routenlink. Aktive Kategorien erscheinen als Symbole auf der Karte. Museen und Infostellen kommen aus OpenStreetMap und bekommen geprüfte Öffnungszeiten und Preise aus `pipeline/poi_extra.json`. Parkplätze und öffentliche Toiletten stehen nur in `pipeline/poi_curated.json`, geprüft an den Listen der Betreiber (Wohnbau Stadt Coburg, CEB); namenlose OSM-Einträge werden nicht mehr übernommen, weil daraus Orte entstanden, die es nicht gibt. Stand 11.12.2026; die Angaben sollten vor jeder Saison geprüft werden.
- **Geführte Touren** („Touren“): Altstadt, Auf Luthers Spuren, Die Herzöge, Coburg und das britische Königshaus (`pipeline/tours.json`). Die Übersicht zeigt alle Stationen und die Länge des Fußwegs; ein Klick auf eine Station startet die Tour dort. Die Kamera fliegt von Station zu Station, und der Fußweg zwischen den Stationen ist entlang der Straßen und Wege auf der Karte eingezeichnet (blau der Weg zur nächsten Station, gestrichelt der Rest; wo Häuser davor stehen, ist er verdeckt). `pipeline/tourpaths.py` routet ihn über das OSM-Wegenetz und wählt für jede Station einen gemeinsamen Punkt an einem der nahen Wege so, dass die ganze Tour am kürzesten ist (keine Schleifen zum nächstgelegenen Seitenweg). „Vorlesen“ spricht den Text mit der Sprachausgabe des Geräts, „Automatisch weiter“ spielt die Tour durch.
- **Zeitreise** („Zeitreise“ in der unteren Leiste): Coburg um 1530, 1700, 1900 und heute. Gebäude, die es noch nicht gab, verschwinden (Baujahr je Wahrzeichen in `pipeline/landmarks.py`, als Attribut in den Kacheln, ausgeblendet im Shader). Stadtmauer, Gräben, verschwundene Tore und Türme baut `pipeline/history.py` nach Lehfeldts Kunstdenkmäler-Inventar von 1906 (`history.json`, mit Von-bis-Jahr). Busse und Züge fahren nur in der Gegenwart. Link direkt in eine Epoche: `#zeit-1530`. Alle übrigen Häuser bekommen ein geschätztes Baujahr (`pipeline/ages.py`): Altstadt mit Vorstädten und alte Dorfkerne stehen immer, Baudenkmäler ab ihrem Baujahr aus der Liste der Baudenkmäler (`denkmal_years.py` → `denkmal_years.json`), die übrige Bebauung um 1900 nach der Lage alter Baudenkmäler, alles andere nur heute. Frühere Formen heutiger Gebäude sind nicht modelliert.
- **Standort und Drohnenansicht** („Standort“): zeigt die eigene GPS-Position mit Genauigkeitskreis (liegt auf dem Gelände, Häuser darin bleiben sichtbar) und Blickrichtung (Kompass). Die Kamera folgt wie eine Drohne und dreht sich mit der Blickrichtung; Verschieben beendet das Folgen. Auf Touren erscheinen Entfernung, Richtung und eine Linie zur nächsten Station; wer bis auf etwa 35 m an eine Station herankommt, bekommt sie automatisch geöffnet und vorgelesen. Die Position bleibt auf dem Gerät und wird nicht übertragen. Im Claude-Artifact ist der Standort wegen der Einbettung nicht verfügbar.
- **Erzählte Touren mit Sprecherstimme**: Die Tourtexte sind als Erzählung geschrieben (Luther, Herzöge, Königshäuser, Persönlichkeiten). `pipeline/tts.py` vertont sie mit HeyGen (Stimme „tobias_pitch“, ein KI-Klon von Tobias Wilhelms eigener Stimme, Deutsch und Englisch) nach `web/public/audio/tours/`. Es nimmt nur geänderte Texte neu auf; ohne Aufnahme fällt der Player auf die Sprachausgabe des Geräts zurück. Die Stimme ist als KI-generiert gekennzeichnet.
- **Wahrzeichen zum Anhören**: Jedes Wahrzeichen-Fenster hat einen Knopf „Vorlesen“, der Name, Beschreibung und Geschichte aus `pipeline/landmark_texts.json` in derselben Stimme vorliest, auch außerhalb der Touren. `tts.py` nimmt sie nach `web/public/audio/landmarks/` auf (nur diese: `python tts.py --tour landmarks`) und schreibt Jahreszahlen, Abkürzungen und Herrschernamen dabei für die Stimme aus (`LM_SPOKEN`); `content.py` hängt sie als `info.a` an die Wahrzeichen in `meta.json`. Es läuft immer nur eine Stimme: Tour und Wahrzeichen pausieren sich gegenseitig.
- **Anreise**: Parkhäuser mit Stellplatzzahl, Bahn und Bus, Tourist-Information. Für freie Plätze in Echtzeit gibt es in Coburg derzeit keine offene Schnittstelle. Die Funktion `/api/parking` (`web/netlify/functions/parking.mts`) ist dafür vorbereitet: Sobald `PARKING_FEED_URL` in Netlify gesetzt ist, zeigt die Karte die freien Plätze automatisch an.
- **Teilen und QR-Codes**: Jedes Wahrzeichen, jeder Ort und jede Tour hat einen eigenen Link, der direkt mit offener Infokarte startet, z. B. `#schloss-ehrenburg` (kurz `#ehrenburg`), `#veste-coburg`, `#tour-royals`, `#poi-tourist-information-coburg`. Der Teilen-Dialog zeigt den Link, einen QR-Code und lädt ihn als PNG mit Beschriftung herunter (für Schilder und Flyer).
- **Bedienung auf allen Geräten**: Eine Leiste unten (Orte, Touren, Anreise) und ein Panel, das auf breiten Bildschirmen rechts und auf Tablets und Handys als Blatt von unten erscheint. Die Kamera rückt das gewählte Ziel in den freien Teil des Bildschirms.
- **Optik**: Pixel-Look mit niedriger Renderauflösung und Kantenlinien, Schatten.

## Daten und Lizenzen

| Daten | Quelle | Lizenz |
|---|---|---|
| LoD2-Gebäude (CityGML), DGM1-Gelände | Bayerische Vermessungsverwaltung, geodaten.bayern.de/opengeodata | CC BY 4.0 |
| Straßen, Flächen, Gewässer, Namen, Stadtgrenze | © OpenStreetMap-Mitwirkende | ODbL |
| Fahrplan (fv_free, rv_free, nv_free) | gtfs.de / DELFI e.V. | CC BY 4.0 |
| Wetter | Open-Meteo | CC BY 4.0 |
| Texte zu Wahrzeichen und Touren | eigene Zusammenfassungen von Tobias Wilhelm, Quellen je Text (v. a. Wikipedia) | CC BY 4.0 |
| Orte (Museen, Parken, …) | © OpenStreetMap-Mitwirkende, ergänzt um Angaben der offiziellen Seiten (Coburg Marketing, Wohnbau Stadt Coburg, CEB) | ODbL |

Die Rohdaten (etwa 1,4 GB) und die erzeugten Kacheln sind nicht im Repository. Beides lässt sich jederzeit neu erzeugen.

## Lizenz, Impressum, Datenschutz

- **Quellcode**: [Apache License 2.0](LICENSE). Wer den Code weitergibt oder darauf aufbaut, muss die [NOTICE](NOTICE)-Datei mitliefern und „Tobias Wilhelm, Mini-Coburg“ mit Link zum Projekt nennen.
- **Inhalte** (Texte zu Wahrzeichen und Orten, Tour- und Kindertexte, Arbeitsblätter, Vorschaubilder): [CC BY 4.0](LICENSE-CONTENT.md), Namensnennung „Tobias Wilhelm, Mini-Coburg“.
- **Sprecherstimme und Audios** (`web/public/audio/`): Die Stimme ist Tobias Wilhelms eigene, als KI-Stimme nachgebildet. Ausgenommen, alle Rechte vorbehalten; keine Weiterverwendung, kein Training oder Klonen.
- **Daten Dritter** (Geodaten, OSM, Fahrplan, Wetter): eigene Lizenzen, siehe Tabelle oben.

Impressum und Datenschutzerklärung liegen als statische Seiten in `web/public/impressum.html` und `web/public/datenschutz.html`. Sie sind unten in der Karte und im Fenster „Über“ verlinkt. Wer neue externe Dienste oder Speicherungen einbaut, muss die Datenschutzerklärung anpassen.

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
- `pipeline/terrain.py`: DGM1-Kacheln → 10-m-Raster (an Gebäuden auf den echten Boden abgesenkt) und Zellmaske innerhalb der Stadtgrenze
- `pipeline/build.py`: LoD2 → Gebäude in zwei Detailstufen, OSM → Bodentexturen und Bäume
- `pipeline/ring.py`: Umland (grobes Gelände, Abstand zur Stadtgrenze, Grenzlinie)
- `pipeline/landmark_texts.json`: recherchierte Beschreibungen der Wahrzeichen mit Quellen
- `pipeline/content.py`: Texte, Share-IDs, Touren und Orte; läuft am Ende von `build.py` und lässt sich nach Textänderungen allein ausführen (`python content.py`), ohne die Stadt neu zu bauen
- `pipeline/poi.py`, `pipeline/poi_extra.json`, `pipeline/poi_curated.json`: Museen und Infostellen aus OSM plus geprüfte Besucherdaten; Parken und Toiletten nur aus der geprüften Liste
- `pipeline/tours.json`: Touren (Stationen verweisen auf Wahrzeichen, Texte DE/EN)
- `pipeline/tts.py`, `pipeline/audio_manifest.json`: Vertonung der Touren und Wahrzeichen mit HeyGen (von Hand, `HEYGEN_API_KEY` nötig)
- `pipeline/landmarks.py`: Farben, Zusatzgeometrie, Baujahr und Beschriftung der Wahrzeichen
- `pipeline/history.py`: Stadtmauer, Gräben und verschwundene Tore für die Zeitreise
- `pipeline/ages.py`, `pipeline/denkmal_years.py`: geschätztes Baujahr je Gebäude für die Zeitreise
- `web/src/timetravel.js`: Zeitreise-Panel, Epochentexte, Ebene mit Mauer und Toren
- `pipeline/transit.py`: GTFS-Fahrten im Stadtgebiet, Routing auf dem OSM-Netz, Sichtbarkeit innerhalb der Stadt
- `web/src/world.js`: Streaming der 1-km-Kacheln und Detailstufen, Fenster-Shader
- `web/src/transit.js`: Fahrzeuge nach Fahrplan, Wagenzüge folgen dem Weg
- `web/src/main.js`: Szene, Pixel-Nachbearbeitung, Uhr, Beschriftungen, Kameraflüge, Verknüpfung der Ansichten
- `web/src/i18n.js`: Oberflächentexte DE/EN
- `web/src/sheet.js`: das eine Panel (Seitenpanel bzw. Blatt von unten) mit Zurück-Stapel
- `web/src/places.js`, `web/src/oh.js`: Wahrzeichen- und Ortskarten, Filter, Anreise, Öffnungszeiten-Auswertung
- `web/src/tours.js`: Tour-Player mit Aufnahmen bzw. Sprachausgabe, Auslösung bei Ankunft
- `web/src/locate.js`: GPS, Kompass, Positionsmarker, Drohnenkamera
- `web/src/share.js`: Links, Hash-Auflösung, QR-Codes

## Tägliche Aktualisierung (GitHub Action → Netlify)

gtfs.de vergibt bei jedem neuen Fahrplanstand neue `trip_id`s. Deshalb baut `.github/workflows/refresh.yml` die Daten jeden Morgen neu und veröffentlicht die Seite auf Netlify. Die Geodaten bleiben eine Woche im Actions-Cache.

Damit die Action veröffentlichen kann, braucht das Repository zwei Secrets (Settings → Secrets and variables → Actions):

| Secret | Wert |
|---|---|
| `NETLIFY_AUTH_TOKEN` | Personal Access Token aus Netlify (User settings → Applications) |
| `NETLIFY_SITE_ID` | `f9239552-7c62-4c1c-ae99-82f3d519d918` (Projekt `coburg-lowpoly`) |

Ohne die Secrets baut die Action trotzdem und überspringt nur das Veröffentlichen.

## Grenzen

- Echtzeit gibt es nur, solange die Fahrt-IDs zum aktuellen gtfs.de-Stand passen. Ohne die tägliche Action passen sie nach etwa einer Woche nicht mehr, und die Karte fällt auf den Soll-Fahrplan zurück.
- Der Echtzeit-Feed enthält nur Fahrten, für die gerade Meldungen vorliegen. Die übrigen fahren nach Plan.
- Öffnungszeiten aus OSM sind so aktuell wie die OSM-Einträge. Die Auswertung „jetzt geöffnet“ versteht die üblichen Formen und berücksichtigt keine Feiertage.
- Die Sprachausgabe der Touren hängt von den Stimmen ab, die auf dem Gerät installiert sind.
- Die Gebäudefarben sind meist geschätzt. LoD2 enthält nur Formen, keine Farben.
