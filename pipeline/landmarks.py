"""Landmarks: colours taken from reference photos, extra low-poly details on top of the LoD2 shells,
and the labels shown in the map.

Reference photos (Wikimedia Commons): Coburg-Schloß_Ehrenburg.jpg, Coburg-Rathaus-2020.jpg (Störfix,
CC BY-SA 3.0 DE), Coburg-Stadthaus.jpg (Guido Radig, CC BY 3.0), Coburg-Stadthaus1.jpg,
Coburg-Marktplatz-Brunnen.jpg, Coburg-Marktplatz-Brunnen-W.jpg, Coburg-Bahnhof1.jpg,
Morizkirche_Coburg_20180820_01.jpg, Moritzkirche_Coburg_Luftbild-20240811-RM-164447.jpg. Only used to
pick colours and proportions; nothing from the photos ends up in the map. Heights from Wikipedia
(St. Moriz: north tower 72 m, south tower 42 m).
"""
import math

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from geo import BASE_H, OX, OY, to_utm
from osm import assemble_rings, load_osm, way_coords

MARKT = (640039.0, 5569198.0)  # centre of the market square (OSM way 23290009)

# key, label, OSM footprint, colours, detail generator
LANDMARKS = [
    # neo-gothic front on the Schlossplatz: pinnacles on the pavilion corners and along the square,
    # main tower with a slate welsche Haube and lantern (LoD2 has a plain pyramid there)
    {"key": "ehrenburg", "built": 1543, "label": "Schloss Ehrenburg", "osm": ("relation", 5541544),
     "wall": "#e4dac3", "roof": "#5a5e66", "caps": [{"at": (640226.7, 5569169.8), "style": "welsch"}]},
    # grey-beige sandstone, orange tile roofs; both west towers are rebuilt above the square shafts
    # (towers: approximate UTM centre, height from Wikipedia), see details_moriz
    {"key": "moriz", "built": 1380, "label_from": 0, "label": "St. Moriz", "osm": ("way", 368306188),
     "wall": "#b5a991", "roof": "#b05a3e",
     "towers": [{"at": (640135.8, 5569090.2), "height": 72.0}, {"at": (640133.7, 5569072.0), "height": 42.0}]},
    {"key": "rathaus", "built": 1414, "label": "Rathaus", "osm": ("way", 359569707),
     "wall": "#eef0f1", "roof": "#7a4a3d",
     # Rococo front (Coburg-Rathaus-2020.jpg, Tobias' photos 13.12.): the market front is dressed by
     # details_rathaus_front; the side fronts: grey ground floor, light blue fields, white pilasters
     "openings": {"storey": 4.2, "spacing": 2.9, "trim": "#f3efe6", "ground": True, "ground_shape": "round",
                  "min_len": 3.0, "off": 0.22, "skip_toward": MARKT},
     "paint": {"spacing": 2.9, "plinth": ("#a9acaf", 4.6), "field": "#b8cbee", "pilasters": "#f4f2ee",
               "cornice": "#d8b75c", "min_len": 3.0, "skip_toward": MARKT}},
    {"key": "stadthaus", "built": 1597, "label": "Stadthaus", "osm": ("way", 39224062),
     "wall": "#f1ede6", "roof": "#43464d",
     # Renaissance front (Coburg-Stadthaus.jpg): paired windows in red-painted sandstone frames
     "openings": {"storey": 4.9, "spacing": 5.6, "trim": "#b5473b", "pair": True, "pediment": True,
                  "ground": True, "ground_shape": "round", "bands": "#b5473b", "gable_windows": True}},
    # Veste (Veste_Coburg_Luftbild-20240811-RM-163947.jpg): weathered grey-beige sandstone, red-brown tile
    # roofs, slate onion on the round Blauer Turm (LoD2: a low dome). The one slate roof is the Hohes Haus
    # (Bavarian orthophoto DOP20, Commons "Veste Coburg - Hohes Haus.jpg"). The buildings round the two
    # courtyards each get their own zone (LoD2 building under the point; "footprint_normals": the walls
    # facing the courtyards are found from the ground outlines, not from the middle of the whole castle).
    # Photos: Commons Category:Veste Coburg and its sub-categories (Innenhof-20240811-RM-*, Herzoginbau,
    # Kongressbau, Steinerne Kemenate, Lutherkapelle, Gästehaus).
    {"key": "veste", "built": 1225, "label_from": 0, "label": "Veste Coburg", "osm": ("way", 28077969), "wall": "#cdb892", "roof": "#a9553b",
     "footprint_normals": True,
     "roof_at": [((641153.7, 5569809.5), "#4f535b")],
     "caps": [{"at": (641107.0, 5569850.0), "style": "onion_plain"}, {"at": (641224.2, 5569818.5), "style": "helm"},
              {"at": (641120.5, 5569887.9), "style": "helm"}],
     # the curtain walls and towers are almost closed (Veste_Coburg photos): a few small windows high up
     "openings": {"storey": 3.6, "spacing": 7.5, "min_top": 462.0, "max_rows": 2, "trim": "#ddd1b8",
                  "skip_toward": (641185.0, 5569848.0), "skip_cos": 0.2},  # not on the courtyard side
     "zones": [
         # Hohes Haus: slate roof, stepped west gable, oriel turrets with slate spires on the corners,
         # four regular window rows over a ground floor with two arched doors
         {"at": (641153.7, 5569809.5), "bldg": True, "roof": "#4f535b",
          "openings": {"storey": 3.3, "spacing": 3.1, "max_rows": 5, "trim": "#dbcfb5"},
          "stepped_gables": {"trim": "#d4c8ad", "steps": 6, "min_rise": 3.0},
          "oriel_turrets": {"mid_toward": (641153.0, 5569700.0)}},
         # Herzoginbau (west): plain sandstone, rows of small windows, a long row of dormers
         {"at": (641129.7, 5569869.0), "bldg": True,
          "openings": {"storey": 3.2, "spacing": 3.4, "max_rows": 4, "trim": "#dbcfb5"}, "dormers": {"spacing": 4.2}},
         # Carl-Eduard-Bau (north, today Kongressbau): sandstone, regular rows, round-arched portal
         {"at": (641155.8, 5569882.9), "bldg": True,
          "openings": {"storey": 3.4, "spacing": 3.0, "max_rows": 4, "trim": "#dbcfb5"}, "dormers": {"spacing": 4.2}},
         # Steinerne Kemenate (between the courtyards): ochre render, sandstone corners and paired windows
         {"at": (641199.1, 5569866.0), "bldg": True,
          "paint": {"field": "#dcc27e", "corners": "#b8a684", "plinth": ("#b8a684", 1.0)},
          "openings": {"storey": 3.4, "spacing": 3.6, "pair": True, "max_rows": 3, "trim": "#b9ab8d", "off": 0.1},
          "dormers": {"spacing": 4.0}},
         # Fürstenbau (north side of the inner courtyard): timber-framed upper storeys towards the court
         {"at": (641226.0, 5569878.0), "r": 15.0,
          "fachwerk": {"stone": "#cdb892", "storey": 3.0, "arcades": 0, "toward": (641226.0, 5569850.0)},
          "openings": {"storey": 3.4, "spacing": 3.6, "max_rows": 3, "trim": "#dbcfb5",
                       "skip_toward": (641226.0, 5569850.0), "skip_cos": 0.5}},
         # Lutherkapelle, the gabled wing of the Fürstenbau into the inner courtyard: tall pointed windows
         {"at": (641249.0, 5569865.0), "r": 7.0,
          "openings": {"storey": 7.0, "spacing": 3.2, "shape": "pointed", "trim": "#d4c8ad", "max_rows": 1}},
         # south range by the Bulgarenturm and the guest house (east): sandstone, window rows
         {"at": (641229.7, 5569820.9), "bldg": True,
          "openings": {"storey": 3.3, "spacing": 3.4, "max_rows": 3, "trim": "#dbcfb5"}},
         {"at": (641261.1, 5569839.1), "bldg": True,
          "openings": {"storey": 3.2, "spacing": 2.8, "max_rows": 4, "trim": "#dbcfb5"}, "dormers": {"spacing": 4.2}},
     ]},
    # city gate towers: square shaft with a pointed-arch passage, (chamfered) octagonal clock storey,
    # slate "welsche Haube", open lantern, small cap and gilded ball. The LoD2 shell above the shaft is
    # replaced by a cleaner low-poly version measured from that shell (see details_gate).
    {"key": "spitaltor", "built": 1250, "label": "Spitaltor", "osm": ("way", 23262611), "wall": "#b9a891", "roof": "#4c4f57",
     "gate": {"arch_w": 3.6, "arch_h": 5.4, "pointed": True, "clock": "drum", "windows": 4, "slits": 0,
              "split": (0.28, 0.74, 0.91), "haube": "welsch"}},
    {"key": "judentor", "built": 1200, "label": "Judentor", "osm": ("way", 23397411), "wall": "#cdbb9c", "roof": "#4c4f57",
     "gate": {"arch_w": 3.1, "arch_h": 4.3, "pointed": True, "clock": "dormer", "windows": 0, "slits": 0,
              "storey_windows": 2, "split": (0.0, 0.5, 0.78), "haube": "judentor", "lantern": "open"}},
    {"key": "ketschentor", "built": 1320, "label": "Ketschentor", "osm": ("way", 23707203), "wall": "#b3a18b", "roof": "#4c4f57",
     "gate": {"arch_w": 3.4, "arch_h": 4.8, "pointed": False, "clock": "drum", "windows": 0, "slits": 2,
              "split": (0.41, 0.71, 0.88), "haube": "dome"}},
    # Arkaden (1840s, Schlossplatz east side): sandstone terrace with two nine-bay pier arcades (OSM walls)
    # either side of a portico with three round-arched portals; balustrade on the roof terrace
    {"key": "arkaden", "built": 1843, "label": "Arkaden", "osm": ("way", 372704754), "wall": "#d5c5a2", "roof": "#c4b590",
     "no_windows": True, "wings": [372703238, 372703239]},
    # station building (1911-23, "late-baroque palace" style): light sandstone render, grey roofs
    # (Tobias' photos 13.12.): cream render, sandstone plinth and corners, red-brown tile roofs
    {"key": "bahnhof", "built": 1858, "label": None, "osm": ("way", 48659538), "wall": "#ebe4d2", "roof": "#9b5843",
     "openings": {"storey": 5.0, "spacing": 3.2, "trim": "#d9ccab", "min_len": 3.0, "off": 0.22},
     "paint": {"spacing": 3.2, "plinth": ("#c4b28c", 0.9), "corners": "#cdbb92", "cornice": "#d4c49e", "min_len": 3.0}},
    # neo-gothic castle: light walls, slate roofs, square clock tower with a tall onion dome and lantern
    {"key": "callenberg", "built": 1122, "label": "Schloss Callenberg", "osm": ("node", 5362979095), "wall": "#ece7dc",
     "roof": "#50545c", "caps": [{"at": (636996.3, 5571301.8), "style": "onion"}],
     "openings": {"storey": 3.8, "spacing": 2.6, "trim": "#f6f3ec"}},
    # ---- further landmarks: colours from the photos named, plus their most characteristic feature
    # Landestheater (LandestheaterCO.jpg): yellow sandstone, slate roof
    {"key": "theater", "built": 1837, "label": "Landestheater", "osm": ("way", 106392393), "wall": "#cfba92", "roof": "#5b5e66",
     "openings": {"storey": 5.2, "spacing": 3.4, "shape": "round", "ground": True},
     # the pedimented front looks down the Schlossplatz (south-east gable, see the DOP aerial)
     "classic_front": ((640262.0, 5569267.0), "#d9c7a0")},
    # Kongresshaus Rosengarten (Coburg-Kongresszentrum.jpg): white steel-and-glass building, flat roofs
    {"key": "rosengarten", "built": 1962, "label": "Kongresshaus Rosengarten", "osm": ("way", 28317194), "wall": "#eef0ee",
     "roof": "#c3c6c4", "curtain_wall": True},
    # St. Salvator (Coburg-Salvatorkirche.jpg): yellow render, slate roof, roof turret with lantern and haube
    {"key": "salvator", "built": 1660, "label": "Salvatorkirche", "osm": ("way", 338286608), "wall": "#e2d29c", "roof": "#55585f",
     "dachreiter": True},
    # Bürglaß-Schlösschen (Coburg-Buerglass-Schloss.jpg): yellow, red tiles, balcony on four white columns
    {"key": "buerglass", "built": 1200, "label_from": 1794, "label": "Bürglaß-Schlösschen", "osm": ("way", 254993676), "wall": "#e0bc62",
     # the balcony stands before the middle risalit of the east front, towards the street (not the
     # nearest street, which is the lane to the south)
     "roof": "#ad4632", "portico": (640230.0, 5569415.0), "dormers": True,
     # white-framed windows on the yellow render (two storeys), dormers on the roof, white lisenes
     "openings": {"storey": 3.9, "spacing": 3.0, "trim": "#f4f1ea", "off": 0.22},
     "paint": {"spacing": 3.0, "plinth": ("#ab9c80", 0.8), "corners": "#f3f0e8"}},
    # Casimirianum (Coburg-Casimirianum.jpg): ochre sandstone, tile roof, Renaissance gables with pinnacles
    {"key": "casimir", "built": 1601, "label": "Gymnasium Casimirianum", "osm": ("way", 23696949), "wall": "#c9aa7c",
     "roof": "#94493a", "gable_pinnacles": "#d9c6a0",
     # three storeys of paired cross windows in dark frames on light sandstone surrounds
     "openings": {"storey": 4.2, "spacing": 3.3, "trim": "#e0cfa8", "glass": "#26292f"}},
    # Palais Edinburgh (Edinburgh-Palais.jpg): light sandstone, slate roof
    {"key": "edinburgh", "built": 1845, "label": "Palais Edinburgh", "osm": ("way", 28279152), "wall": "#dccfb4", "roof": "#56595f",
     # the seven-axis Schlossplatz front is dressed by details_edinburgh; the long sides keep plain rows
     "openings": {"storey": 4.0, "spacing": 2.7, "pediment": True, "bands": "#e6dcc6", "trim": "#efe8d6",
                  "skip_toward": (640262.0, 5569267.0)}},
    # Marstall (Coburg-Hinterm-Marstall1.jpg): ochre render over a sandstone ground floor, slate roof
    {"key": "marstall", "built": 1685, "label": "Marstall", "osm": ("way", 48701287), "wall": "#e2c27f", "roof": "#56595f",
     "no_windows": True},  # windows, gables, brick fronts: details_marstall
    # Reithalle (Coburg-Schlossplatz3.jpg): neo-gothic sandstone, crenellated front with two turrets
    {"key": "reithalle", "built": 1852, "label": "Reithalle", "osm": ("way", 28315970), "wall": "#ab9a7e", "roof": "#5a5d64",
     "turrets": (640290.0, 5569280.0), "no_windows": True},
    # Münzmeisterhaus (Coburg-Ketschengasse7.jpg): sandstone arcade ground floor, timber frame above
    # three storeys: red sandstone ground floor with six round arches to the lane, two jutting
    # half-timbered storeys with rows of windows, steep tile roof with dormers
    {"key": "muenz", "built": 1444, "label": "Münzmeisterhaus", "osm": ("way", 90531828), "wall": "#f2eee4", "roof": "#8e4a38",
     "fachwerk": {"stone": "#9a7a62", "arcades": 4, "storey": 3.0, "jetty": 0.25, "ground": 4.2},
     "front_street": "Ketschengasse", "no_windows": True},
    # Naturkundemuseum (Hofgartenmai_34.jpg): cream render, red tile roofs
    {"key": "natur", "built": 1912, "label": "Naturkundemuseum", "osm": ("way", 28315237), "wall": "#efe6c9", "roof": "#b2503a",
     "openings": {"storey": 3.8, "spacing": 2.6, "trim": "#f7f2e4"},
     "tower_crown": ("belvedere", "#efe6c9")},
    # Schloss Hohenfels (Coburg-Schloss-Hohenfels.jpg): Italianate villa in light sandstone, slate roofs
    {"key": "hohenfels", "built": 1837, "label": "Schloss Hohenfels", "osm": ("way", 366969978), "wall": "#d3c19e", "roof": "#585b62",
     "openings": {"storey": 3.8, "spacing": 2.4, "shape": "round"}, "eave_balustrade": "#c9b791"},
    # Schloss Falkenegg (Coburg-Schloss-Falkenegg.jpg): red brick with sandstone trim, slate roofs
    {"key": "falkenegg", "built": 1847, "label": "Schloss Falkenegg", "osm": ("way", 276706516), "wall": "#b25c44", "roof": "#4c4f56",
     "openings": {"storey": 3.4, "spacing": 2.4, "shape": "pointed", "trim": "#dccbaa"},
     "tower_crown": ("crenel", "#d6c6a4", (638628.5, 5570822.8, 3.4))},
    # Schloss Eichhof (Coburg-Schloss-Eichhof1.jpg): light render and slate cladding, brown tile hip roof
    # Eichhof (photo): upper storey clad in grey slate, steep hip roof with dormers
    {"key": "eichhof", "built": 1676, "label": "Schloss Eichhof", "osm": ("way", 95071692), "wall": "#8f9399", "roof": "#7a4838",
     "openings": {"storey": 3.2, "spacing": 2.4, "trim": "#f1ede4", "off": 0.22}, "dormers": True,
     "paint": {"spacing": 2.4, "plinth": ("#e4dccb", 3.4)}},
    # Hof-Apotheke (Coburg-Hofapotheke1-3.jpg; de.wikipedia Hof-Apotheke (Coburg)): Markt 15 on the corner of
    # the Steingasse, front house first named in the mid-15th century, a pharmacy since 1543; bare grey-beige
    # sandstone since 1911, steep red tile roof. Windows, arches, dormers, figures, oriel: details_hofapo
    {"key": "hofapo", "built": 1450, "label": "Hof-Apotheke", "osm": ("way", 359569727), "wall": "#ae9e84",
     "roof": "#b4553b", "no_windows": True},
    # Globe Coburg (Coburg-Globe-2023-11.jpg; de.wikipedia Globe_Coburg): round theatre of 2023, 36 m
    # across and 18 m high, wrapped in vertical grey glulam slats on a steel frame with thin ring bands,
    # a glazed foyer behind the slats above the entrance and a flat light concrete entrance block
    {"key": "globe", "built": 2023, "label": "Globe Coburg", "osm": ("way", 1007650924), "wall": "#767a7f",
     "roof": "#8e9195", "no_windows": True,
     "drum": {"front": (639918.2, 5568024.1), "slat": "#a8abad", "glass": "#5f7a89", "portal": "#d2cfc9",
              "portal_half": 24.0, "portal_depth": 4.6, "portal_h": 5.7, "glass_half": 26.0, "bands": (5.7, 9.6, 13.5)}},
    # ---- from the list of listed buildings (Tobias 14.12.: the ten "must" buildings and the Albertsplatz)
    # Heilig-Kreuz-Kirche (Coburg-Heiligkreuzkirche.jpg, -1.jpg): late Gothic hall church of 1401-07/1413,
    # grey-beige sandstone with buttresses, one steep red tile roof with rows of small dormers, a slate roof
    # turret with clock and welsche Haube where the choir meets the nave; pointed windows (fenster.py)
    {"key": "heiligkreuz", "built": 1407, "label": "Heilig-Kreuz-Kirche", "osm": ("way", 368308113), "wall": "#bba98c",
     "roof": "#a9543b", "dormers": True,
     "dachreiter": {"at": (640034.3, 5569933.8), "clock": True}},
    # St. Augustin (Coburg-st-Augustin.jpg): neo-Gothic catholic church of 1855-60 below the Festungsberg,
    # yellow sandstone, slate roofs, west tower with a tall slate spire, pinnacles on the gable corners
    {"key": "augustin", "built": 1860, "label": "St. Augustin", "osm": ("way", 368298998), "wall": "#cdb78f",
     "roof": "#52565e", "gable_pinnacles": "#d8c6a0"},
    # Zeughaus (Coburg-Herrngasse11.jpg): Renaissance arsenal of 1618-21, white render with red sandstone
    # window frames, corner quoins and bands, stepped and scrolled gables (like the Stadthaus)
    {"key": "zeughaus", "built": 1621, "label": "Zeughaus", "osm": ("way", 374197106), "wall": "#f1ede6", "roof": "#a3523c",
     "openings": {"storey": 3.8, "spacing": 3.2, "trim": "#b5473b", "pediment": True, "ground": True,
                  "ground_shape": "round", "bands": "#b5473b", "gable_windows": True, "off": 0.22},
     "paint": {"spacing": 3.2, "corners": "#b5473b", "min_len": 3.0},
     "stepped_gables": {"trim": "#b5473b", "steps": 5, "pinnacles": True}},
    # Lutherschule (Coburg-Lutherschule-2012.jpg): neo-Gothic girls' school of 1860-62 by Julius Martinet,
    # yellow sandstone ashlar, slate roof with small dormers, stepped (crenellated) gables on the two wings
    # towards the Albertsplatz, a recessed middle with a three-arched porch
    {"key": "luther", "built": 1862, "label": "Lutherschule", "osm": ("way", 48703287), "wall": "#d6c29b", "roof": "#4f525a",
     "openings": {"storey": 4.0, "spacing": 2.9, "trim": "#e3d4b2", "ground": True, "off": 0.22},
     "stepped_gables": {"trim": "#e3d4b2", "steps": 7}, "dormers": True},
    # Albertsplatz 5/5a (Coburg-Albertsplatz5a.jpg): neo-Gothic row of 1874-80 on the old wall line, cream
    # render, slate roofs, stepped wall dormers, a five-storey crenellated tower at the east end (where the
    # inner Ketschentor stood). Part of the square, so no sign of its own.
    {"key": "albert5", "built": 1880, "label": None, "osm": ("way", 768253981), "wall": "#ebe2c8", "roof": "#55585f",
     "openings": {"storey": 3.6, "spacing": 2.6, "trim": "#f5f0e2", "off": 0.22},
     "stepped_gables": {"trim": "#f5f0e2", "steps": 4}, "parapet": {"colour": "#f1ead6"}},
    # Eckardtsturm (Coburg-Eckardtsturm.jpg): neo-Gothic lookout tower of 1873 on the Eckardtsberg, 21 m,
    # grey sandstone ashlar, rusticated base with a pointed portal, arrow slits, crenellated top
    {"key": "eckardt", "built": 1873, "label": "Eckardtsturm", "osm": ("way", 385887643), "wall": "#b3a996", "roof": "#8f8a80",
     "no_windows": True, "parapet": {"colour": "#b3aa98"}},
    # Bismarckturm (de.wikipedia Bismarckturm (Coburg)): 16 m pylon of 1901 on the Himmelsacker, grey-white
    # sandstone, three-quarter columns on the corners, two-step podium, stepped top
    {"key": "bismarck", "built": 1901, "label": "Bismarckturm", "osm": ("node", 701389541, 9.0), "wall": "#cbc6b8",
     "roof": "#b9b4a6", "no_windows": True},
    # ehemalige Hauptpost (Coburg-Hindenburgstr-6.jpg, Hauptpost Coburg Hof.jpg): Neue Sachlichkeit of
    # 1929-31, white render, wide flush windows, POST over three arched doors, stair tower with sun clocks,
    # parcel hall with a glass band behind: all in details_post
    {"key": "post", "built": 1931, "label": "Ehemalige Hauptpost", "osm": ("way", 93465592), "wall": "#efece4", "roof": "#8c8f93",
     "no_windows": True},
    # Schloss Ketschendorf (Schloß-Ketschendorf-1.jpg, -2.jpg): neo-Gothic rebuild of 1868 for Rosine Stoltz,
    # red brick with grey sandstone trim, round corner towers raised above the roofs with corbelled
    # crenellated crowns, stepped middle gable
    {"key": "ketschendorf", "built": 1868, "label": "Schloss Ketschendorf", "osm": ("way", 28159595), "wall": "#bf6a54",
     "roof": "#55585f", "openings": {"storey": 3.6, "spacing": 2.8, "trim": "#d9d5cb", "off": 0.22},
     "tower_crown": ("crenel", "#d5d1c6"), "stepped_gables": {"trim": "#d5d1c6", "steps": 5, "pinnacles": True}},
    # Herzogliches Mausoleum (Coburg-Mausoleum.jpg): Romanesque-revival basilica of 1853-58 on the Friedhof am
    # Glockenberg, beige sandstone, round-arched windows, three-arched porch and a cross on the west gable
    {"key": "mausoleum", "built": 1858, "label": "Herzogliches Mausoleum", "osm": ("way", 284003788), "wall": "#c9b597",
     "roof": "#6b6a68"},
    # Rosenauer Burg (Coburg-Rosenauer-Burg1.jpg): sandstone ground floor of the moated house of 1434,
    # upper storey and gables in timber frame (1671), steep tile roof with dormers
    {"key": "rosenau", "built": 1434, "label": "Rosenauer Burg", "osm": ("way", 28159007), "wall": "#f0ebe0",
     "roof": "#8e4a38", "fachwerk": {"stone": "#a48d70", "arcades": 0, "storey": 3.0, "jetty": 0.0, "ground": 3.6},
     "no_windows": True, "dormers": True},
    # town wall towers: Hexenturm (Coburg-Hexenturm-02.jpg), round sandstone tower of about 1200 with a
    # crenellated top; Hirtenturm (Coburg-Ernstplatz-3.jpg), the round five-storey tower of Ernstplatz 3
    # (1865/66) on the medieval tower; Lichtensteinturm (Casimirstraße 11), neo-Gothic house by Hans
    # Rothbart on the core of an early 13th-century tower
    {"key": "hexenturm", "built": 1200, "label_from": 1610, "label": "Hexenturm", "osm": ("way", 417058731), "wall": "#ac9f86", "roof": "#8e4a38",
     "no_windows": True, "parapet": {"colour": "#b3a68e"}},
    {"key": "hirtenturm", "built": 1866, "label": "Hirtenturm", "osm": ("way", 1164371148), "wall": "#cdc2aa", "roof": "#8e4a38",
     "openings": {"storey": 3.4, "spacing": 2.6, "trim": "#dcd3be", "off": 0.22},
     # the round tower rises a storey above the house roofs (LoD2 stops at the eaves)
     "tower_crown": ("crenel", "#d4cab3", (639864.2, 5569137.3, 3.7))},
    {"key": "lichtenstein", "built": 1220, "label_from": 1597, "label": "Lichtensteinturm", "osm": ("way", 338309577),
     "wall": "#c4b598", "roof": "#4f535b", "openings": {"storey": 3.4, "spacing": 2.6, "trim": "#d7cbb0", "off": 0.22},
     "parapet": {"colour": "#cbbfa4", "at": [(640113.1, 5568880.9, 7.5)]}, "stepped_gables": {"trim": "#d7cbb0", "steps": 4}},
    # ---- Hochschule Coburg (Tobias 15.12.: both sites)
    # Campus Design (Coburg-Hofbrauhaus.jpg; Liste der Baudenkmäler in Coburg, Am Hofbräuhaus 1): brewery of the
    # Actien-Bierbrauerei of 1858 by Georg Rothbart, light sandstone ashlar, four storeys of plain windows,
    # grey standing-seam roof (new after the fire of 1999) with skylights and the old ventilation cap, the
    # name on the east front over a glass canopy and an outside stair; the university since 1999
    {"key": "hofbrau", "built": 1858, "label": "Hofbrauhaus (Campus Design)", "osm": ("way", 366942622), "wall": "#d9cfb6",
     "roof": "#868b91", "openings": {"storey": 4.1, "spacing": 3.3, "trim": "#e7dfcb", "glass": "#3b3335", "off": 0.22},
     "paint": {"spacing": 3.3, "plinth": ("#c2b597", 1.0), "corners": "#cfc3a5", "min_len": 3.0}},
    # Braumeisterhaus (Coburg-Am-Hofbräuhaus3.jpg; Am Hofbräuhaus 3): 1885, red brick with sandstone frames and
    # cornices on a rough ashlar base, triangular gables, red tile roof; part of the campus, so no sign
    {"key": "braumeister", "built": 1885, "label": None, "osm": ("way", 366942623), "wall": "#c0644a", "roof": "#b5573b",
     "openings": {"storey": 3.6, "spacing": 3.0, "trim": "#ddd3ba", "off": 0.22},
     "paint": {"spacing": 3.0, "plinth": ("#d3c9b0", 1.8), "min_len": 3.0}},
    # Campus Friedrich Streib (Coburg-Hochschule.jpg): built from 1960 on the hill below Schloss Hohenfels,
    # ochre-yellow render, flat roofs, long rows of white windows. The whole campus is one landmark (OSM
    # area), only the multi-storey car park of 2016 keeps its bare concrete.
    {"key": "hochschule", "built": 1960, "label": "Hochschule Coburg", "osm": ("way", 42673243), "wall": "#e6c873",
     "roof": "#8f9296", "skip": (624666486,), "campus": True,
     "openings": {"storey": 3.5, "spacing": 2.2, "trim": "#f3f0ea", "ground": True, "off": 0.22}},
    # Ehemalige Brauerei Scheidmantel (Rosenauer Straße 98/100, Cortendorf; Co-Scheidmantelbrauerei-2019-01.jpg,
    # Co-Scheidmantelbrauerei3.jpg): historicist red brick buildings with sandstone trims, 1884-1921. The
    # five-storey malt house of 1902 with the kiln tower (round chimney with a double cap, details_scheidmantel)
    # stands by the street; the free-standing octagonal boiler-house chimney on a sandstone base beside it
    {"key": "scheidmantel", "built": 1902, "label": "Ehemalige Brauerei Scheidmantel", "osm": ("way", 835756720),
     "wall": "#a9543e", "roof": "#5f6369",
     "openings": {"storey": 3.4, "spacing": 2.7, "shape": "round", "trim": "#dccfb2", "off": 0.0}},
    # the lower brewery halls towards the Itz (malt floors, ice cellars, the malt barn with the drinks shop
    # at no. 100: LoD2 merges them into one shell)
    {"key": "scheid_hallen", "built": 1884, "label": None, "osm": ("way", 835756723), "wall": "#ad5a43", "roof": "#6a6d72",
     "openings": {"storey": 3.6, "spacing": 4.0, "shape": "round", "trim": "#dccfb2", "max_rows": 1, "off": 0.0}},
    # Porzellanfabrik Cortendorf (Mühlenweg 6): founded 1890 on the site of the Friedrichsmühle, Julius
    # Griesbach from 1891; rebuilt 1923-37 by Richard Teufel in the style of the Neue Sachlichkeit:
    # ochre-yellow render, rows of white windows, red-brown tile hipped roofs, the tall stair tower.
    # Goebel from 1973, empty after 1995, the Kulturfabrik with studios and events since 2022
    {"key": "porzellan", "built": 1890, "label": "Porzellanfabrik Cortendorf (Kulturfabrik)", "osm": ("way", 90528512),
     "wall": "#e8cf82", "roof": "#985039",
     "openings": {"storey": 3.8, "spacing": 2.8, "trim": "#f4f1e8", "ground": True, "off": 0.0}},
]
LABEL_ONLY = [
    ("Marktplatz", ("way", 23290009), 1400),  # laid out in the early 15th century (market before: churchyard of St. Moriz)
    ("Hofgarten", ("relation", 5736706), 1680),
    ("Albertsplatz", ("way", 417058692), 1862),  # named and built round 1860-62 (paving: altstadt.albert_pattern)
]
# small landmarks (fountains, figures) on an OSM node: sign this far (m) above the ground, framed close up
SMALL_LABELS = [
    ("Gurken-Alex-Brunnen", 257040510, 1986, 4.5),
]
# Year each landmark was built ("built", hides its building before that in the time slider; sources in
# landmark_texts.json). Earlier buildings on the same spot (the Franciscan friary before the Ehrenburg,
# the first station before 1914) are not modelled, except the early castle on the Veste hill and the church
# before today's St. Moriz (history.py). "label_from": the name only applies from then on (0: always, for
# the Veste and St. Moriz, whose forerunners stand in the 1056 and 1331 eras).
# Years: Veste first named 1225, St. Moriz Gothic choir about 1380, Rathaus first named 1414, Judentor
# early 13th c., Spitaltor 13th/14th c., Ketschentor with the Ketschen suburb's wall in the early 14th c.,
# Callenberg named 1122; Bürglaß: houses of the old town stood there (13th c. town).
STATIONS_FROM = {"Coburg": 1858, "Coburg Nord": 2005, "Coburg-Neuses": 1892}

RED = "#c4553a"
SLATE = "#464950"
COPPER = "#6fa595"
WHITE = "#f1ede6"


def hexrgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def footprint(kind, oid, radius=40.0):
    nodes, ways, rels, utm = load_osm()
    if kind == "node":
        lon, lat, _ = nodes[oid]
        return Point(*to_utm(lon, lat)).buffer(radius, 16)
    if kind == "way":
        c = way_coords(utm, ways[oid][0])
        return Polygon(c) if c is not None and len(c) >= 3 else None
    members = rels[oid][0]
    outer = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role != "inner"])
    inner = assemble_rings(utm, ways, [r for t, r, role in members if t == "way" and role == "inner"])
    if not outer:
        return None
    big = max(outer, key=lambda r: Polygon(r).area)
    return Polygon(big, [r for r in inner if Polygon(big).contains(Polygon(r))])


# --------------------------------------------------------------------------- primitives (UTM, z up)
def _tri(out, a, b, c):
    out.append((a, b, c))


def ngon(cx, cy, r, n, rot=0.0):
    return [(cx + r * math.cos(rot + 2 * math.pi * k / n), cy + r * math.sin(rot + 2 * math.pi * k / n)) for k in range(n)]


def prism(out, ring, z0, z1, cap=True):
    n = len(ring)
    for k in range(n):
        (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
        _tri(out, (x0, y0, z0), (x1, y1, z0), (x1, y1, z1))
        _tri(out, (x0, y0, z0), (x1, y1, z1), (x0, y0, z1))
    if cap:
        cx = sum(p[0] for p in ring) / n
        cy = sum(p[1] for p in ring) / n
        for k in range(n):
            (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
            _tri(out, (cx, cy, z1), (x0, y0, z1), (x1, y1, z1))


def pyramid(out, ring, z0, h):
    n = len(ring)
    cx = sum(p[0] for p in ring) / n
    cy = sum(p[1] for p in ring) / n
    for k in range(n):
        (x0, y0), (x1, y1) = ring[k], ring[(k + 1) % n]
        _tri(out, (x0, y0, z0), (x1, y1, z0), (cx, cy, z0 + h))


def lathe(out, cx, cy, profile, n, rot=0.0):
    """profile: [(radius, z), ...] bottom to top; radius 0 closes the top."""
    for (r0, z0), (r1, z1) in zip(profile[:-1], profile[1:]):
        a = ngon(cx, cy, max(r0, 1e-3), n, rot)
        b = ngon(cx, cy, max(r1, 1e-3), n, rot)
        for k in range(n):
            p0, p1 = a[k], a[(k + 1) % n]
            q0, q1 = b[k], b[(k + 1) % n]
            _tri(out, (*p0, z0), (*p1, z0), (*q1, z1))
            if r1 > 1e-3:
                _tri(out, (*p0, z0), (*q1, z1), (*q0, z1))


def obox(out, c, u, v, w, d0, d1, z0, z1, top=True):
    """Box centred on point c, width w along unit u, from d0 to d1 along unit v."""
    c, u, v = np.array(c), np.array(u), np.array(v)
    pts = [c - u * w / 2 + v * d0, c + u * w / 2 + v * d0, c + u * w / 2 + v * d1, c - u * w / 2 + v * d1]
    prism(out, [tuple(p) for p in pts], z0, z1, cap=top)


def pinnacle(out, x, y, z, s=1.0):
    sq = ngon(x, y, 0.55 * s, 4, math.pi / 4)
    prism(out, sq, z, z + 1.1 * s, cap=False)
    pyramid(out, sq, z + 1.1 * s, 3.2 * s)


# --------------------------------------------------------------------------- per-building analysis
class Shell:
    """What the LoD2 shell tells us about a landmark: ground, eaves, ridge, wall vertices."""

    def __init__(self, surfaces):
        self.surfaces = surfaces
        walls = [r[0] for k, r in surfaces if k == "WallSurface"]
        roofs = [r[0] for k, r in surfaces if k == "RoofSurface"]
        self.wall_pts = np.vstack(walls) if walls else np.zeros((0, 3))
        self.roof_pts = np.vstack(roofs) if roofs else np.zeros((0, 3))
        self.ground = float(self.wall_pts[:, 2].min()) if len(self.wall_pts) else 0.0
        self.inside = None  # optional: union of the LoD2 ground outlines, for the true outward side of walls
        self.bldgs = []  # optional: (ground outline, surfaces) per LoD2 building, for zones by building
        self.eave = float(self.roof_pts[:, 2].min()) if len(self.roof_pts) else self.ground + 10
        self.top = float(self.roof_pts[:, 2].max()) if len(self.roof_pts) else self.ground + 12

    def wall_top_near(self, x, y, r=1.6):
        if not len(self.wall_pts):
            return None
        d = np.hypot(self.wall_pts[:, 0] - x, self.wall_pts[:, 1] - y)
        sel = self.wall_pts[d < r]
        return float(sel[:, 2].max()) if len(sel) else None


def facade(fp):
    """Front edge of a footprint facing the market square: (a, b, outward normal)."""
    rect = fp.minimum_rotated_rectangle
    pts = np.array(rect.exterior.coords)[:-1]
    best = None
    for k in range(4):
        a, b = pts[k], pts[(k + 1) % 4]
        mid = (a + b) / 2
        d = math.hypot(mid[0] - MARKT[0], mid[1] - MARKT[1])
        if best is None or d < best[0]:
            best = (d, a, b)
    _, a, b = best
    u = (b - a) / np.linalg.norm(b - a)
    nrm = np.array([u[1], -u[0]])
    c = np.array(fp.centroid.coords[0])
    if np.dot((a + b) / 2 - c, nrm) < 0:
        nrm = -nrm
    return a, b, u, nrm


def facade_eave(sh, a, b, u):
    """Eave height along the front: low roof vertices close to the facade line."""
    if not len(sh.roof_pts):
        return sh.eave
    nrm = np.array([u[1], -u[0]])
    rel = sh.roof_pts[:, :2] - a
    along = rel @ u
    off = np.abs(rel @ nrm)
    L = float(np.linalg.norm(b - a))
    sel = sh.roof_pts[(off < 3.0) & (along > -1) & (along < L + 1)]
    if len(sel) < 3:
        return sh.eave
    return float(np.percentile(sel[:, 2], 15))


def shell_front(sh, toward=MARKT):
    """Front of the LoD2 shell (not the OSM outline, which can be larger): corners a, b of the edge of
    the shell's minimum rectangle that is closest to `toward`, unit u (a -> b), outward normal."""
    low = sh.wall_pts[sh.wall_pts[:, 2] < sh.ground + 1.5]
    hull = shapely.MultiPoint(low[:, :2]).convex_hull
    rect = np.array(hull.minimum_rotated_rectangle.exterior.coords)[:-1]
    c = np.array(hull.centroid.coords[0])
    best = None
    for k in range(4):
        a, b = rect[k], rect[(k + 1) % 4]
        d = math.hypot(*((a + b) / 2 - np.asarray(toward)))
        if best is None or d < best[0]:
            best = (d, a, b)
    _, a, b = best
    u = (b - a) / np.linalg.norm(b - a)
    nrm = np.array([u[1], -u[0]])
    if np.dot((a + b) / 2 - c, nrm) < 0:
        nrm = -nrm
    return a, b, u, nrm


def welsch_cap(out, x, y, r, z, h, n=8, rot=math.pi / 8):
    """Small slate "welsche Haube": flared foot, belly, waist, knob, then a needle spire. Returns the tip."""
    lathe(out, x, y, [(r * 1.12, z), (r * 1.08, z + h * 0.12), (r * 0.8, z + h * 0.3), (r * 0.36, z + h * 0.44),
                      (r * 0.42, z + h * 0.52), (r * 0.2, z + h * 0.62), (0.0, z + h)], n, rot)
    return z + h


def erker(parts, x, y, z0, z1, r, body_col, face, cap_h=None, support=None, storeys=2):
    """Polygonal oriel (Coburger Erker): corbel, storeys with light cornices and windows facing out
    (`face`: outward unit vector), slate welsche Haube with a needle spire and a gilded ball."""
    _, body = parts(body_col)
    _, trim = parts("#ece4d2")
    _, slate = parts(SLATE)
    _, dark = parts("#2b2c30")
    _, gold = parts("#d4ad4c")
    n, rot = 8, math.pi / 8
    ring = ngon(x, y, r, n, rot)
    prism(body, ring, z0, z1, cap=False)
    lathe(body, x, y, [(0.35, z0 - 2.4), (r * 0.8, z0 - 0.9), (r * 1.06, z0)], n, rot)  # corbel
    if support is not None:  # column down to the street
        prism(body, ngon(x, y, 0.38, 8), support - 1.0, z0 - 2.3, cap=False)
    h = (z1 - z0) / storeys
    for k in range(storeys + 1):  # cornices
        zc = z0 + k * h
        lathe(trim, x, y, [(r * 1.0, zc - 0.25), (r * 1.08, zc - 0.25), (r * 1.08, zc + 0.05), (r * 1.0, zc + 0.05)], n, rot)
    for k in range(n):  # windows on the faces that look away from the wall
        a, b = np.array(ring[k]), np.array(ring[(k + 1) % n])
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        if np.dot(nrm, face) < -0.1:
            continue
        w = np.linalg.norm(b - a)
        for j in range(storeys):
            zb = z0 + j * h + h * 0.28
            _face_quad(dark, (a + b) / 2, u, w * 0.28, zb, zb + h * 0.5, 0.14, nrm)
    tip = welsch_cap(slate, x, y, r, z1 + 0.05, cap_h or r * 3.2)
    lathe(gold, x, y, [(0.05, tip - 0.6), (0.22, tip - 0.35), (0.05, tip - 0.1)], 6)


def corner_erker_pos(corner, inward, nrm, r):
    """Oriel set diagonally on a building corner: about three quarters stand out of the walls."""
    return corner + nrm * r * 0.4 - inward * r * 0.1


# --------------------------------------------------------------------------- detail generators
def details_ehrenburg(fp, sh, parts):
    """Schlossplatz front (Coburg-Schloß-Ehrenburg.jpg): pinnacles on the corners of the outer walls and
    a row of small ones along the eaves facing the square (north), not around the courtyard; the main
    tower gets its welsche Haube with lantern instead of the LoD2 pyramid."""
    stone, out_s = parts("wall")
    ring = np.array(fp.exterior.coords)[:-1]
    ring = np.array(Polygon(ring).simplify(0.8).exterior.coords)[:-1] if len(ring) > 4 else ring
    ring = _ccw(ring)
    n = len(ring)
    tops = [sh.wall_top_near(x, y) or sh.eave for x, y in ring]
    for k in range(n):
        p0, p1 = ring[k], ring[(k + 1) % n]
        pinnacle(out_s, p0[0], p0[1], tops[k], 1.25)
        d = p1 - p0
        L = float(np.linalg.norm(d))
        if L < 1e-6 or -d[0] / L < 0.7:  # CCW ring: an edge running west faces north (the Schlossplatz)
            continue
        steps = int(L // 5.5)
        for s_ in range(1, steps):
            f = s_ / steps
            x, y = p0 + d * f
            z = sh.wall_top_near(x, y, 2.5) or (tops[k] * (1 - f) + tops[(k + 1) % n] * f)
            pinnacle(out_s, x, y, z, 0.6)
    lm = next(x for x in LANDMARKS if x["key"] == "ehrenburg")
    for t in cap_tops(lm, sh.surfaces):
        for x, y in np.array(t["poly"].simplify(1.0).exterior.coords)[:-1]:
            pinnacle(out_s, x, y, t["z"], 1.0)
        tower_haube(parts, t["poly"], t["z"], t["style"])


def details_rathaus(fp, sh, parts):
    """Rococo market front (Coburg-Rathaus-2020.jpg): pediment with gilded relief and clock over the
    centre bays, the red "Coburger Erker" on the east corner, open lantern with a copper bell on the roof."""
    a, b, u, nrm = shell_front(sh)
    L = float(np.linalg.norm(b - a))
    eave = facade_eave(sh, a, b, u)
    # --- Coburger Erker: east corner, from the first floor to just above the eaves
    east, west = (a, b) if a[0] > b[0] else (b, a)
    inward = (west - east) / np.linalg.norm(west - east)
    r = 1.7
    pos = corner_erker_pos(east, inward, nrm, r)
    erker(parts, pos[0], pos[1], sh.ground + 4.2, eave + 1.2, r, "#c45a3c", nrm, cap_h=6.0, storeys=3)
    # --- pediment over the centre bays (photo: about a third of the front, height 0.33 of its base)
    _, cream = parts("#efe6cf")
    _, gold = parts("#cfa64a")
    _, roof = parts("#7a4a3d")
    _, white = parts("#f4f1ea")
    _, dark = parts("#2b2c30")
    mid = (a + b) / 2
    W = L * 0.34
    H = W * 0.33
    o = mid + nrm * 0.25
    pl, pr, top = o - u * W / 2, o + u * W / 2, (*o, eave + H)
    zb = eave - 0.3
    _tri(cream, (*pl, zb), (*pr, zb), top)
    _tri(cream, (*pr, zb), (*pl, zb), top)
    ins = o + nrm * 0.06
    _tri(gold, (*(ins - u * W * 0.36), zb + 0.55), (*(ins + u * W * 0.36), zb + 0.55), (*ins, eave + H * 0.8))
    back = -nrm * 6.0
    for p0 in (pl, pr):  # two roof planes running back into the main roof
        q0 = p0 + back
        _tri(roof, (*(p0 + nrm * 0.25), zb), top, (*(o + back), eave + H))
        _tri(roof, (*(p0 + nrm * 0.25), zb), (*(o + back), eave + H), (*q0, zb))
        _tri(roof, (*(o + back), eave + H), top, (*(p0 + nrm * 0.25), zb))
        _tri(roof, (*q0, zb), (*(o + back), eave + H), (*(p0 + nrm * 0.25), zb))
    # St. Mauritius on the apex (since 1752; "Bratwurstmännle": his staff is said to give the length
    # of a Coburg bratwurst), on a small plinth, facing the square
    _, statue = parts("#8a857b")
    prism(cream, ngon(o[0], o[1], 0.45, 4, math.atan2(u[1], u[0]) + math.pi / 4), eave + H - 0.4, eave + H + 0.35, cap=True)
    _saint(statue, _Frame(o[0], o[1], eave + H + 0.35, nrm, 1.5), staff=True)
    zc, rc = eave + H * 0.36, H * 0.2
    pts = [(*(o + nrm * 0.1 + u * rc * math.cos(t)), zc + rc * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
    for j in range(8):
        _tri(white, (*(o + nrm * 0.1), zc), pts[j], pts[(j + 1) % 8])
    _face_quad(dark, o + nrm * 0.13, u, 0.06, zc, zc + rc * 0.75, 0.0, nrm)
    _face_quad(dark, o + nrm * 0.13 + u * rc * 0.28, u, rc * 0.28, zc - 0.05, zc + 0.05, 0.0, nrm)
    # --- roof turret (Dachreiter): the LoD2 shell has its body; light open lantern + copper bell + spire
    _, light = parts("#e6e3dc")
    _, copper = parts(COPPER)
    top_pts = sh.roof_pts[sh.roof_pts[:, 2] > sh.top - 0.5]
    cx, cy = top_pts[:, 0].mean(), top_pts[:, 1].mean()
    hull = shapely.MultiPoint(top_pts[:, :2]).convex_hull
    rr = min(2.0, max(1.2, math.sqrt(max(hull.area, 1.0)) / 2)) if hull.geom_type == "Polygon" else 1.7
    z = sh.top
    if hull.geom_type != "Polygon" or hull.area > 40:  # no turret in the shell: add a base
        prism(dark, ngon(cx, cy, 1.9, 4, math.atan2(u[1], u[0]) + math.pi / 4), z - 1.5, z + 1.2, cap=True)
        z += 1.2
    n, rot = 8, math.pi / 8
    lring = ngon(cx, cy, rr * 0.85, n, rot)
    prism(light, lring, z, z + 3.0, cap=False)
    for k in range(n):
        p0, p1 = np.array(lring[k]), np.array(lring[(k + 1) % n])
        uu = (p1 - p0) / np.linalg.norm(p1 - p0)
        _arch(dark, (p0 + p1) / 2, uu, np.array([uu[1], -uu[0]]), np.linalg.norm(p1 - p0) * 0.55, 2.1, z + 0.5, 0.05, pointed=False, k=2)
    lathe(light, cx, cy, [(rr * 0.95, z + 3.0), (rr * 0.95, z + 3.3)], n, rot)
    lathe(copper, cx, cy, [(rr * 0.95, z + 3.3), (rr * 0.92, z + 4.2), (rr * 0.45, z + 5.2), (rr * 0.25, z + 5.6)], n, rot)
    prism(light, ngon(cx, cy, rr * 0.25, n, rot), z + 5.6, z + 6.4, cap=False)
    lathe(copper, cx, cy, [(rr * 0.32, z + 6.4), (0.0, z + 8.6)], n, rot)


def details_stadthaus(fp, sh, parts):
    """White front with red trim (Coburg-Stadthaus1.jpg): the LoD2 shell has the three gabled dormers.
    Adds the two red corner oriels (the east one on a column) with slate hauben, and pinnacles on the
    gable tops."""
    a, b, u, nrm = shell_front(sh)
    eave = facade_eave(sh, a, b, u)
    east, west = (a, b) if a[0] > b[0] else (b, a)
    for corner, other in ((east, west), (west, east)):
        inward = (other - corner) / np.linalg.norm(other - corner)
        pos = corner_erker_pos(corner, inward, nrm, 1.9)
        erker(parts, pos[0], pos[1], sh.ground + 4.4, eave + 0.2, 1.9, "#b8452f", nrm, cap_h=6.2,
              support=sh.ground if corner is east else None, storeys=2)
    # pinnacles on the gable tops of the dormers (roof apexes close to the front)
    _, red = parts("#b8452f")
    rel = sh.roof_pts[:, :2] - a
    near = sh.roof_pts[(np.abs(rel @ nrm) < 3.5) & (sh.roof_pts[:, 2] > eave + 4.0)]
    L = float(np.linalg.norm(b - a))
    apex = {}
    for p in near:
        k = int(((p[:2] - a) @ u) // 3.0)
        if 0 < (p[:2] - a) @ u < L and (k not in apex or p[2] > apex[k][2]):
            apex[k] = p
    for k, p in apex.items():
        if (k - 1 in apex and apex[k - 1][2] > p[2]) or (k + 1 in apex and apex[k + 1][2] > p[2]):
            continue  # not a local top
        pinnacle(red, p[0], p[1], p[2], 0.55)


# --------------------------------------------------------------------------- city gates
def shaft_top(surfaces):
    """Height of the flat platform on top of a gate's square shaft (the largest horizontal roof
    polygon with something built above it), or None. Everything above is rebuilt by details_gate."""
    best = None
    for kind, rings in surfaces:
        r = rings[0]
        if kind != "RoofSurface" or len(r) < 3 or np.ptp(r[:, 2]) > 0.15:
            continue
        a = Polygon(r[:, :2]).area
        if a > 20 and (best is None or a > best[0]):
            best = (a, float(r[:, 2].mean()))
    if best is None:
        return None
    zmax = max(float(r[0][:, 2].max()) for _, r in surfaces)
    return best[1] if zmax > best[1] + 3 else None


def lathe_ring(out, ring, c, profile):
    """Like lathe, but every level is the (CCW) ring scaled about c: keeps chamfered-square plans."""
    ring = np.asarray(ring, dtype=np.float64)
    c = np.asarray(c, dtype=np.float64)
    n = len(ring)
    for (s0, z0), (s1, z1) in zip(profile[:-1], profile[1:]):
        a = c + (ring - c) * max(s0, 1e-3)
        b = c + (ring - c) * max(s1, 1e-3)
        for k in range(n):
            p0, p1 = a[k], a[(k + 1) % n]
            q0, q1 = b[k], b[(k + 1) % n]
            _tri(out, (*p0, z0), (*p1, z0), (*q1, z1))
            if s1 > 1e-3:
                _tri(out, (*p0, z0), (*q1, z1), (*q0, z1))


def _ccw(ring):
    ring = np.asarray(ring, dtype=np.float64)
    return ring if Polygon(ring).exterior.is_ccw else ring[::-1]


def _hull(pts):
    h = shapely.MultiPoint(pts[:, :2]).convex_hull
    return h if h.geom_type == "Polygon" else None


def passage_axis(fp):
    """Unit vector of the street that runs through the gate (OSM highway crossing the footprint)."""
    from shapely.geometry import LineString
    nodes, ways, rels, utm = load_osm()
    best = None
    for nds, tags in ways.values():
        if "highway" not in tags:
            continue
        c = way_coords(utm, nds)
        if c is None or len(c) < 2:
            continue
        line = LineString(c)
        if not line.intersects(fp):
            continue
        seg = line.intersection(fp.buffer(3.0))
        L = seg.length
        if L > 0 and (best is None or L > best[0]):
            g = np.array(seg.coords if seg.geom_type == "LineString" else max(seg.geoms, key=lambda q: q.length).coords)
            best = (L, g[-1] - g[0])
    if best is None:
        rect = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:-1]
        d = rect[1] - rect[0]
    else:
        d = best[1]
    return d / np.linalg.norm(d)


def _face_quad(out, c, u, half_w, z0, z1, off_n, nrm):
    """Flat quad in the facade plane: centred at c (on the wall), width along u, raised off_n along nrm."""
    o = np.asarray(c) + nrm * off_n
    a, b = o - u * half_w, o + u * half_w
    _tri(out, (*a, z0), (*b, z0), (*b, z1))
    _tri(out, (*a, z0), (*b, z1), (*a, z1))


def _arch(out, c, u, nrm, w, h, z0, off, pointed=True, k=4):
    """Filled (pointed) arch outline in a facade plane: straight jambs, then arcs to the apex."""
    o = np.asarray(c) + nrm * off
    spring = z0 + h - (w * 0.62 if pointed else w * 0.5)
    pts = [(-w / 2, z0), (w / 2, z0), (w / 2, spring)]
    R = w * 0.75 if pointed else w / 2
    for j in range(1, k + 1):  # right arc: centre at (-(R - w/2), spring) for a pointed arch
        t = j / k
        if pointed:
            ang = math.acos((w / 2 + (R - w / 2)) / R) * (1 - t) + math.acos((R - w / 2) / R) * t
            x, z = -(R - w / 2) + R * math.cos(ang), spring + R * math.sin(ang)
        else:
            ang = math.pi / 2 * t
            x, z = (w / 2) * math.cos(ang), spring + (w / 2) * math.sin(ang)
        pts.append((x, min(z, z0 + h)))
    # jambs as one quad, the head as horizontal strips between the left and right arc points: wide
    # triangles, because the tiles store positions to 0.1 m and long thin fan triangles then show seams
    q = [(-w / 2, z0), (w / 2, z0), (w / 2, spring), (-w / 2, spring)]
    for a_, b_, c_ in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
        _tri(out, (*(o + u * a_[0]), a_[1]), (*(o + u * b_[0]), b_[1]), (*(o + u * c_[0]), c_[1]))
    right = pts[2:]
    for (xa, za), (xb, zb) in zip(right[:-1], right[1:]):
        pa, pb, ma, mb = o + u * xa, o + u * xb, o - u * xa, o - u * xb
        _tri(out, (*ma, za), (*pa, za), (*pb, zb))
        if abs(xb) > 1e-3:
            _tri(out, (*ma, za), (*pb, zb), (*mb, zb))


def details_gate(fp, sh, parts, key):
    cfg = next(lm for lm in LANDMARKS if lm["key"] == key)["gate"]
    _, wall = parts("wall")
    _, stone = parts("#d8ccb4")          # cornices, arch surround (lighter dressed sandstone)
    _, slate = parts("#4f535b")
    _, dark = parts("#26272b")
    _, white = parts("#f4f1ea")
    _, gold = parts("#d4ad4c")
    zs = shaft_top(sh.surfaces)
    if zs is None:
        return
    wp = sh.wall_pts
    # --- measure the LoD2 shell: shaft, clock storey ("drum"), lantern, top
    # shaft corners: tops of the walls that end at the platform (attached wings are lower)
    sw_ = [r[0] for k, r in sh.surfaces if k == "WallSurface" and abs(r[0][:, 2].max() - zs) < 0.4
           and r[0][:, 2].min() < zs - 3]
    shaft = _hull(np.vstack(sw_)) if sw_ else None
    upper = [r[0] for k, r in sh.surfaces if k == "WallSurface" and r[0][:, 2].min() > zs - 0.3]
    if shaft is None or not upper:
        return
    drum_w = [r for r in upper if r[:, 2].min() < zs + 0.5]
    lant_w = [r for r in upper if r[:, 2].min() >= zs + 0.5]
    c = np.array(shaft.centroid.coords[0])
    top = sh.top
    if drum_w:
        dpts = np.vstack(drum_w)
        drum = _hull(dpts)
        zd1 = float(dpts[:, 2].max())
    else:
        drum, zd1 = None, zs
    if lant_w:
        lpts = np.vstack(lant_w)
        zl0, zl1 = float(lpts[:, 2].min()), float(lpts[:, 2].max())
        lr = max(0.9, min(2.2, math.sqrt(_hull(lpts).area / 2.83) if _hull(lpts) is not None else 1.4))
        lc = lpts[:, :2].mean(axis=0)
    else:
        zl0 = zd1 + 3.0
        zl1, lr, lc = zl0 + 3.0, 1.4, c
    if drum is None or drum.area < 4:
        drum = shaft.buffer(-0.6, join_style=2)
    drum_ring = _ccw(np.array(drum.simplify(0.3).exterior.coords)[:-1])
    # The LoD2 shell gets the overall height right but splits the top oddly (its "lantern" walls
    # include the neck of the Haube). Heights above the platform follow the reference photos instead
    # ("split": tops of clock storey, Haube and lantern as fractions of platform-to-cap), e.g.
    # Ketschentor (south side): clock storey 41 %, Haube 30 %, lantern 17 %, cap 12 %.
    span = top - zs
    f1, f2, f3 = cfg["split"]
    zd1, zl0, zl1 = zs + span * f1, zs + span * f2, zs + span * f3
    haube_z0 = zd1
    c_d = np.array(Polygon(drum_ring).centroid.coords[0])
    lc = c_d
    lr = max(0.9, math.sqrt(Polygon(drum_ring).area) / 2 * 0.43)

    # --- shaft: cornice at the platform, arch passage on both street faces, windows / slits
    srect = np.array(shaft.minimum_rotated_rectangle.exterior.coords)[:-1]
    d = passage_axis(fp)
    faces = []
    for k in range(4):
        a, b = srect[k], srect[(k + 1) % 4]
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        mid = (a + b) / 2
        if np.dot(mid - c, nrm) < 0:
            nrm = -nrm
        near = wp[np.hypot(wp[:, 0] - mid[0], wp[:, 1] - mid[1]) < 3.0]
        g = float(near[:, 2].min()) if len(near) else sh.ground
        faces.append((mid, u, nrm, float(np.linalg.norm(b - a)), g))
    lathe_ring(stone, _ccw(srect), c, [(1.0, zs - 0.9), (1.07, zs - 0.5), (1.07, zs), (1.0, zs)])
    for mid, u, nrm, L, g in faces:
        street = abs(np.dot(nrm, d)) > 0.7
        if street:
            _arch(stone, mid, u, nrm, cfg["arch_w"] + 0.9, cfg["arch_h"] + 0.5, g, 0.12, cfg["pointed"])
            _arch(dark, mid, u, nrm, cfg["arch_w"], cfg["arch_h"], g, 0.22, cfg["pointed"])
            for j in range(cfg["slits"]):
                z = g + cfg["arch_h"] + 3.5 + j * 4.0
                _face_quad(dark, mid, u, 0.16, z, z + 1.3, 0.16, nrm)
            n_win = cfg["windows"] if np.dot(nrm, np.array([0.0, -1.0])) > 0.5 else min(cfg["windows"], 3)
            z_lo = g + cfg["arch_h"] + 2.0
            for j in range(n_win):
                z = z_lo + (zs - 2.0 - z_lo) * (j + 0.5) / n_win - 0.7
                _face_quad(dark, mid, u, 0.45, z, z + 1.4, 0.16, nrm)
        if cfg.get("storey_windows"):  # Judentor: two windows per side in the top storey
            for x in (-L * 0.22, L * 0.22):
                _face_quad(dark, mid + u * x, u, 0.45, zs - 3.4, zs - 2.0, 0.16, nrm)
            if street and np.dot(nrm, -d) > 0.7:  # pointed window above the passage (town side)
                _arch(dark, mid, u, nrm, 0.9, 2.2, g + cfg["arch_h"] + 2.6, 0.16, True, k=2)

    # --- clock storey (Spitaltor, Ketschentor): drum walls with a cornice and clocks to the street
    if cfg["clock"] == "drum":
        prism(wall, drum_ring, zs, zd1, cap=False)
        lathe_ring(stone, drum_ring, c, [(1.0, zd1 - 0.5), (1.08, zd1 - 0.2), (1.08, zd1 + 0.15), (1.0, zd1 + 0.15)])
        zc = zs + (zd1 - zs) * 0.55
        rclk = min(1.1, (zd1 - zs) * 0.28)
        for sgn in (1, -1):
            # the drum face whose outward normal is closest to the street axis
            best = None
            n = len(drum_ring)
            for k in range(n):
                a, b = drum_ring[k], drum_ring[(k + 1) % n]
                u = (b - a) / np.linalg.norm(b - a)
                nrm = np.array([u[1], -u[0]])
                score = np.dot(nrm, d * sgn)
                if best is None or score > best[0]:
                    best = (score, (a + b) / 2, u, nrm)
            _, mid, u, nrm = best
            pts3 = [(*(mid + nrm * 0.07 + u * rclk * math.cos(2 * math.pi * j / 8 + math.pi / 8)),
                     zc + rclk * math.sin(2 * math.pi * j / 8 + math.pi / 8)) for j in range(8)]
            ctr = (*(mid + nrm * 0.07), zc)
            for j in range(8):
                _tri(white, ctr, pts3[j], pts3[(j + 1) % 8])
            hand = mid + nrm * 0.1
            _face_quad(dark, hand, u, 0.08, zc, zc + rclk * 0.8, 0.0, nrm)
            _face_quad(dark, hand + u * rclk * 0.3, u, rclk * 0.3, zc - 0.06, zc + 0.06, 0.0, nrm)
        # side windows of the clock storey
        for sgn in (1, -1):
            perp = np.array([-d[1], d[0]]) * sgn
            best = max(((np.dot(np.array([(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k])[1],
                                         -(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k])[0]]) /
                                np.linalg.norm(drum_ring[(k + 1) % len(drum_ring)] - drum_ring[k]), perp), k)
                         for k in range(len(drum_ring))))
            k = best[1]
            a, b = drum_ring[k], drum_ring[(k + 1) % len(drum_ring)]
            u = (b - a) / np.linalg.norm(b - a)
            _face_quad(dark, (a + b) / 2, u, 0.4, zc - 0.9, zc + 0.9, 0.06, np.array([u[1], -u[0]]))

    # --- welsche Haube: flared foot, convex belly, concave waist up to the lantern
    hz = zl0 - haube_z0
    lr_s = lr / max(math.sqrt(Polygon(drum_ring).area) / 2, 0.5)  # lantern radius as ring scale
    lo = max(lr_s, 0.28)
    if cfg["haube"] == "welsch":  # flared foot over the cornice, belly, pinched neck, small flare
        prof = [(1.14, haube_z0 + 0.1), (1.04, haube_z0 + hz * 0.1), (1.06, haube_z0 + hz * 0.3),
                (0.92, haube_z0 + hz * 0.5), (0.62, haube_z0 + hz * 0.68), (lo * 1.05, haube_z0 + hz * 0.82),
                (lo * 1.3, haube_z0 + hz * 0.9), (lo * 1.1, zl0)]
    elif cfg["haube"] == "judentor":  # broad belly flush with the shaft, long neck to the lantern
        s0 = max(math.sqrt(Polygon(_ccw(srect)).area) / max(math.sqrt(Polygon(drum_ring).area), 0.5), 1.0)
        prof = [(s0 * 0.97, haube_z0 + 0.1), (s0 * 1.0, haube_z0 + hz * 0.2), (s0 * 0.98, haube_z0 + hz * 0.4),
                (s0 * 0.8, haube_z0 + hz * 0.62), (lo * 1.4, haube_z0 + hz * 0.82), (lo * 1.05, zl0)]
    else:  # Ketschentor: steep sides rounding over into a dome
        prof = [(1.03, haube_z0 + 0.15), (1.03, haube_z0 + hz * 0.25), (0.96, haube_z0 + hz * 0.55),
                (0.74, haube_z0 + hz * 0.8), (lo * 1.25, haube_z0 + hz * 0.93), (lo, zl0)]
    lathe_ring(slate, drum_ring, c_d, prof)
    if cfg["clock"] == "dormer":  # Judentor: curved clock gable (Uhrengaube) on both street sides
        _, red = parts("#b8432f")
        half = math.sqrt(Polygon(_ccw(srect)).area) / 2
        for side in (d, -d):
            nrm = side
            u = np.array([-nrm[1], nrm[0]])
            base = c_d + nrm * (half + 0.3)
            w = half * 0.52
            ztop = haube_z0 + hz * 0.62
            obox(wall, base, u, nrm, w, -1.8, 0.0, haube_z0 + 0.1, ztop, top=False)
            # pointed, slightly swept gable roof over the clock
            a0, b0_ = base - u * (w / 2 + 0.15), base + u * (w / 2 + 0.15)
            apex = base + nrm * 0.05
            for p0, p1 in ((a0, apex), (apex, b0_)):
                _tri(slate, (*(p0 + nrm * 0.12), ztop), (*(p1 + nrm * 0.12), ztop + (1.5 if p1 is apex else 0)),
                     (*(p1 - nrm * 1.3), ztop + (1.5 if p1 is apex else 0)))
                _tri(slate, (*(p0 + nrm * 0.12), ztop + (1.5 if p0 is apex else 0)), (*(p1 + nrm * 0.12), ztop + (1.5 if p1 is apex else 0)),
                     (*(p0 - nrm * 1.3), ztop + (1.5 if p0 is apex else 0)))
            zc = haube_z0 + hz * 0.36
            rclk = min(w * 0.42, 0.85)
            for col, rr, off in ((white, rclk, 0.04), (red, rclk * 0.6, 0.07)):
                pts3 = [(*(base + nrm * off + u * rr * math.cos(2 * math.pi * q / 8)), zc + rr * math.sin(2 * math.pi * q / 8))
                        for q in range(8)]
                for q in range(8):
                    _tri(col, (*(base + nrm * off), zc), pts3[q], pts3[(q + 1) % 8])
            _face_quad(dark, base + nrm * 0.1, u, 0.06, zc, zc + rclk * 0.75, 0.0, nrm)

    # --- lantern: dark core, light posts, cornice; then a small curved cap and the gilded ball
    n = 8
    rot = math.pi / 8
    # slate-clad lantern with tall arched openings
    lring = ngon(lc[0], lc[1], lr, n, rot)
    if cfg.get("lantern") == "open":  # Judentor: open belfry, light posts around a dark core
        _, post = parts("#9fb0a8")
        prism(dark, ngon(lc[0], lc[1], lr * 0.8, n, rot), zl0, zl1, cap=False)
        for k in range(n):
            a = rot + 2 * math.pi * k / n
            prism(post, ngon(lc[0] + lr * math.cos(a), lc[1] + lr * math.sin(a), 0.2, 4, math.pi / 4), zl0, zl1, cap=False)
        lring = []
    else:
        prism(slate, lring, zl0, zl1, cap=False)
    for k in range(len(lring)):
        a, b = np.array(lring[k]), np.array(lring[(k + 1) % n])
        u = (b - a) / np.linalg.norm(b - a)
        nrm = np.array([u[1], -u[0]])
        h = zl1 - zl0
        _arch(dark, (a + b) / 2, u, nrm, np.linalg.norm(b - a) * 0.55, h * 0.72, zl0 + h * 0.12, 0.05, pointed=False, k=2)
    lathe(slate, lc[0], lc[1], [(lr * 1.12, zl1), (lr * 1.12, zl1 + 0.25)], n, rot)  # lantern eave
    z0 = zl1 + 0.25
    capz = max(top - z0, 1.0)
    lathe(slate, lc[0], lc[1], [(lr * 1.12, z0), (lr * 0.95, z0 + capz * 0.35), (lr * 0.55, z0 + capz * 0.7),
                                (0.15, z0 + capz)], n, rot)
    zt = z0 + capz
    lathe(gold, lc[0], lc[1], [(0.1, zt), (0.1, zt + 0.5), (0.48, zt + 0.85), (0.48, zt + 1.15), (0.1, zt + 1.5),
                               (0.06, zt + 1.5), (0.0, zt + 3.0)], 6)

# --------------------------------------------------------------------------- St. Moriz
def tower_shafts(lm, surfaces):
    """Square west towers of a church: for each configured tower the shaft outline and the height where
    the LoD2 shaft walls end. Everything above is rebuilt (see details_moriz)."""
    out = []
    walls = [r[0] for k, r in surfaces if k == "WallSurface"]
    if not walls:
        return out
    ground = min(float(w[:, 2].min()) for w in walls)
    for t in lm.get("towers", []):
        x, y = t["at"]
        # walls standing on the ground within ~7 m of the tower centre: the shaft
        shaft = [w for w in walls if w[:, 2].min() < ground + 3 and np.hypot(*(w[:, :2].mean(axis=0) - (x, y))) < 6.0
                 and np.ptp(w[:, 2]) > 20]
        if not shaft:
            continue
        zt = float(max(w[:, 2].max() for w in shaft))
        # outline at that height: shaft wall tops plus the roof edges (flat platform or foot of the roof)
        pts = np.vstack(shaft + [r[0] for k, r in surfaces if k == "RoofSurface"])
        top = pts[(np.abs(pts[:, 2] - zt) < 0.5) & (np.hypot(pts[:, 0] - x, pts[:, 1] - y) < 8.0)]
        hull = _hull(top) if len(top) >= 3 else None
        if hull is None or hull.area < 25:
            continue
        out.append({"poly": hull, "z": zt, "ground": ground, "height": t["height"]})
    return out


def roof_override(lm, ground_rings):
    """Roof colour for one LoD2 building of a landmark when a configured point lies inside it."""
    for (x, y), col in lm.get("roof_at", []):
        for g in ground_rings:
            if len(g) >= 3 and Polygon(g[:, :2]).buffer(0).contains(Point(x, y)):
                return hexrgb(col)
    return None


def cap_tops(lm, surfaces):
    """Tower tops whose LoD2 roof (a plain pyramid) is replaced by a proper Haube: outline and height
    of the tower walls near the configured point."""
    out = []
    walls = [r[0] for k, r in surfaces if k == "WallSurface"]
    for t in lm.get("caps", []):
        x, y = t["at"]
        near = [w for w in walls if np.hypot(*(w[:, :2].mean(axis=0) - (x, y))) < 6.0]
        if not near:
            continue
        zmax = max(float(w[:, 2].max()) for w in near)
        hi = [w for w in near if w[:, 2].max() > zmax - 1.5]
        zt = float(np.median([w[:, 2].max() for w in hi]))
        pts = np.vstack(hi)
        hull = _hull(pts[pts[:, 2] > zt - 0.6])
        if hull is None or hull.area < 9:
            continue
        out.append({"poly": hull, "z": zt, "style": t["style"]})
    return out


def cuts(lm, surfaces):
    """Regions of a landmark's LoD2 shell that build.py leaves out because a detail generator rebuilds
    them: [(polygon or None for the whole building, z, mode)]."""
    if lm.get("gate"):
        z = shaft_top(surfaces)
        return [(None, z, "gate")] if z is not None else []
    tb = turret_base(lm, surfaces)
    return ([(t["poly"].buffer(1.2), t["z"], "tower") for t in tower_shafts(lm, surfaces)]
            + [(t["poly"].buffer(0.8), t["z"], "tower") for t in cap_tops(lm, surfaces)]
            + ([(Point(*tb[0]).buffer(2.6), tb[1] + 0.25, "tower")] if tb else []))


def tower_haube(parts, poly, z, style):
    """Haube for a square tower top: cornice, slate onion (Callenberg) or welsche Haube (Ehrenburg),
    open lantern, small cap, needle and gilded ball. Proportions from the reference photos."""
    _, light = parts("#d8ccb4")
    _, slate = parts("#43464d")
    _, dark = parts("#26272b")
    _, gold = parts("#d4ad4c")
    c = np.array(poly.centroid.coords[0])
    h = math.sqrt(poly.area) / 2
    rot = math.pi / 8
    lathe(light, c[0], c[1], [(h * 1.0, z - 0.5), (h * 1.12, z - 0.3), (h * 1.12, z + 0.1), (h * 0.98, z + 0.1)], 8, rot)
    if style == "helm":  # Veste: steep red tiled spire (Spitzhelm) with four small dormers and a ball
        _, red = parts("#a24a33")
        H = h * 2 * 1.8
        lathe(red, c[0], c[1], [(h * 1.08, z + 0.1), (h * 0.62, z + H * 0.4), (0.0, z + H)], 8, rot)
        for k in range(4):
            a = math.pi / 4 + math.pi / 2 * k
            d = np.array([math.cos(a), math.sin(a)])
            q = c + d * h * 0.85
            obox(red, q, (-d[1], d[0]), d, h * 0.35, -h * 0.3, 0.0, z + H * 0.12, z + H * 0.22)
            pyramid(red, [tuple(q + np.array([-d[1], d[0]]) * sgn * h * 0.175 + d * dd) for sgn, dd in
                          ((-1, -h * 0.3), (1, -h * 0.3), (1, 0.0), (-1, 0.0))], z + H * 0.22, h * 0.2)
        lathe(gold, c[0], c[1], [(0.05, z + H - 0.2), (0.22, z + H + 0.05), (0.05, z + H + 0.3), (0.0, z + H + 1.0)], 6)
        return
    if style == "onion_plain":  # no lantern: onion, knob and needle
        H = h * 2 * 0.95
        lathe(slate, c[0], c[1], [(h * 0.98, z + 0.1), (h * 1.1, z + H * 0.2), (h * 1.0, z + H * 0.42), (h * 0.55, z + H * 0.68),
                                  (h * 0.16, z + H * 0.9), (h * 0.22, z + H * 0.95), (0.0, z + H * 1.2)], 12, rot)
        zz = z + H * 1.2
        lathe(gold, c[0], c[1], [(0.06, zz - 0.6), (0.3, zz - 0.3), (0.06, zz), (0.0, zz + 1.2)], 6)
        return
    if style == "onion":
        H = h * 2 * 1.35
        prof = [(h * 0.95, z + 0.1), (h * 1.08, z + H * 0.16), (h * 1.02, z + H * 0.34), (h * 0.62, z + H * 0.6),
                (h * 0.22, z + H * 0.8), (h * 0.18, z + H * 0.84)]
    else:
        H = h * 2 * 1.0
        prof = [(h * 1.1, z + 0.1), (h * 1.1, z + H * 0.14), (h * 0.95, z + H * 0.36), (h * 0.55, z + H * 0.62),
                (h * 0.3, z + H * 0.8), (h * 0.27, z + H * 0.84)]
    lathe(slate, c[0], c[1], prof, 8, rot)
    zl, lr = prof[-1][1], max(prof[-1][0], 0.45)
    lh = H * 0.16
    prism(dark, ngon(c[0], c[1], lr * 0.8, 8, rot), zl, zl + lh, cap=False)
    for k in range(8):
        a = rot + 2 * math.pi * k / 8
        prism(light, ngon(c[0] + lr * math.cos(a), c[1] + lr * math.sin(a), 0.14, 4), zl, zl + lh, cap=False)
    zz = zl + lh
    lathe(slate, c[0], c[1], [(lr * 1.2, zz), (lr * 1.1, zz + H * 0.05), (lr * 0.5, zz + H * 0.13), (0.1, zz + H * 0.18)], 8, rot)
    zz += H * 0.18
    lathe(gold, c[0], c[1], [(0.08, zz), (0.32, zz + 0.3), (0.08, zz + 0.6), (0.0, zz + 2.0)], 6)


def is_cut(kind, ring, cut_list):
    for poly, z, mode in cut_list:
        if mode == "gate":
            if ring[:, 2].min() > z + (0.1 if kind == "RoofSurface" else -0.3):
                return True
            continue
        c = ring[:, :2].mean(axis=0)
        if not poly.contains(Point(c[0], c[1])):
            continue
        if kind == "WallSurface" and ring[:, 2].min() > z - 0.3:
            return True
        if kind == "RoofSurface" and ring[:, 2].min() > z - 0.2 and ring[:, 2].max() > z + 0.3:
            return True
    return False


def details_moriz(fp, sh, parts):
    """Double-tower west front (Morizkirche_Coburg_20180820_01.jpg, aerial photo 2024): the north tower
    turns octagonal above the square shaft: corner turrets with pinnacles, belfry with tall traceried
    windows, gallery, tower room, slate welsche Haube, double lantern, copper needle (72 m). The south
    "Rabenturm" (42 m) stops at the start of the octagon under a slate bell with a small lantern."""
    lm = next(x for x in LANDMARKS if x["key"] == "moriz")
    _, stone = parts("wall")
    _, light = parts("#c9bda4")
    _, slate = parts("#4a4d55")
    _, dark = parts("#2b2c30")
    _, copper = parts(COPPER)
    _, gold = parts("#d4ad4c")
    for t in tower_shafts(lm, sh.surfaces):
        zs, z_top = t["z"], t["ground"] + t["height"]
        ring = _ccw(np.array(t["poly"].minimum_rotated_rectangle.exterior.coords)[:-1])
        c = np.array(t["poly"].centroid.coords[0])
        half = math.sqrt(Polygon(ring).area) / 2
        rot = math.atan2(*(ring[1] - ring[0])[::-1])  # side direction of the square shaft
        lathe_ring(light, ring, c, [(1.0, zs - 0.6), (1.05, zs - 0.4), (1.05, zs), (1.0, zs)])  # cornice
        prism(stone, [tuple(p) for p in ring], zs - 0.05, zs, cap=True)  # platform
        if t["height"] > 55:  # ---- north tower
            r8 = half * 0.86
            o8 = ngon(c[0], c[1], r8, 8, rot + math.pi / 8)
            span = z_top - zs
            z1 = zs + span * 0.33  # belfry
            z2 = z1 + span * 0.04  # gallery
            z3 = z2 + span * 0.15  # tower room
            z4 = z3 + span * 0.2   # haube
            prism(stone, o8, zs, z1, cap=False)
            for k in range(8):
                p0, p1 = np.array(o8[k]), np.array(o8[(k + 1) % 8])
                uu = (p1 - p0) / np.linalg.norm(p1 - p0)
                nn = np.array([uu[1], -uu[0]])
                wl = np.linalg.norm(p1 - p0)
                if k % 2 == 0:  # tall traceried belfry windows on the main faces
                    _arch(dark, (p0 + p1) / 2, uu, nn, wl * 0.42, (z1 - zs) * 0.62, zs + (z1 - zs) * 0.22, 0.05, True)
                _face_quad(dark, (p0 + p1) / 2, uu, wl * 0.16, z2 + (z3 - z2) * 0.35, z2 + (z3 - z2) * 0.7, 0.14, nn)
            # corner turrets on the shaft corners, each with a pinnacle
            for p in ring:
                q = c + (p - c) * 0.86
                sq = ngon(q[0], q[1], half * 0.17, 8, math.pi / 8)
                prism(stone, sq, zs, zs + (z1 - zs) * 0.62, cap=False)
                pinnacle(light, q[0], q[1], zs + (z1 - zs) * 0.62, 0.9)
            # gallery with a parapet, then the tower room
            lathe(light, c[0], c[1], [(r8, z1 - 0.3), (r8 * 1.12, z1), (r8 * 1.12, z2), (r8 * 1.08, z2)], 8, rot + math.pi / 8)
            r_room = r8 * 0.9
            prism(stone, ngon(c[0], c[1], r_room, 8, rot + math.pi / 8), z2, z3, cap=False)
            lathe(light, c[0], c[1], [(r_room, z3 - 0.4), (r_room * 1.08, z3 - 0.4), (r_room * 1.08, z3), (r_room, z3)], 8, rot + math.pi / 8)
            # welsche Haube
            hz = z4 - z3
            lathe(slate, c[0], c[1], [(r_room * 1.1, z3), (r_room * 1.12, z3 + hz * 0.12), (r_room * 0.98, z3 + hz * 0.35),
                                      (r_room * 0.6, z3 + hz * 0.65), (r_room * 0.34, z3 + hz * 0.88), (r_room * 0.3, z4)], 8, rot + math.pi / 8)
            # double lantern: open stage, small haube, second open stage, cap
            lr = r_room * 0.3
            zz = z4
            for stage, (lh, ch) in enumerate(((span * 0.075, span * 0.035), (span * 0.055, span * 0.04))):
                prism(dark, ngon(c[0], c[1], lr * 0.8, 8, rot + math.pi / 8), zz, zz + lh, cap=False)
                for k in range(8):
                    ang = rot + math.pi / 8 + 2 * math.pi * k / 8
                    prism(light, ngon(c[0] + lr * math.cos(ang), c[1] + lr * math.sin(ang), 0.16, 4), zz, zz + lh, cap=False)
                zz += lh
                lathe(slate, c[0], c[1], [(lr * 1.2, zz), (lr * 1.05, zz + ch * 0.4), (lr * 0.55, zz + ch * 0.8), (lr * 0.45, zz + ch)], 8, rot + math.pi / 8)
                zz += ch
                lr *= 0.72
            lathe(copper, c[0], c[1], [(lr * 0.7, zz), (0.0, z_top - 0.8)], 8)
            lathe(gold, c[0], c[1], [(0.06, z_top - 1.4), (0.3, z_top - 1.1), (0.06, z_top - 0.8), (0.0, z_top)], 6)
        else:  # ---- south tower: just the start of the octagon under a slate bell
            r8 = half * 0.95
            span = z_top - zs
            hz = span * 0.62
            lathe(slate, c[0], c[1], [(r8 * 1.08, zs), (r8 * 1.08, zs + hz * 0.1), (r8 * 0.95, zs + hz * 0.38),
                                      (r8 * 0.6, zs + hz * 0.72), (r8 * 0.25, zs + hz * 0.95), (r8 * 0.2, zs + hz)], 8, rot + math.pi / 8)
            zl = zs + hz
            prism(dark, ngon(c[0], c[1], r8 * 0.2, 8), zl, zl + span * 0.12, cap=False)
            lathe(slate, c[0], c[1], [(r8 * 0.26, zl + span * 0.12), (0.0, z_top - 0.4)], 8)
            lathe(gold, c[0], c[1], [(0.05, z_top - 0.9), (0.22, z_top - 0.65), (0.0, z_top)], 6)


# --------------------------------------------------------------------------- Arkaden
def balustrade(out, p0, p1, z, h=1.0, step=1.0):
    """Stone balustrade from p0 to p1 standing on height z: posts and a hand rail."""
    p0, p1 = np.asarray(p0, dtype=np.float64), np.asarray(p1, dtype=np.float64)
    L = float(np.linalg.norm(p1 - p0))
    if L < 0.5:
        return
    u = (p1 - p0) / L
    v = np.array([-u[1], u[0]])
    obox(out, (p0 + p1) / 2, u, v, L, -0.16, 0.16, z + h - 0.16, z + h)
    obox(out, (p0 + p1) / 2, u, v, L, -0.2, 0.2, z, z + 0.12)
    for k in range(int(L // step) + 1):
        c = p0 + u * min(k * step + 0.1, L - 0.1)
        prism(out, ngon(c[0], c[1], 0.1, 4, math.atan2(u[1], u[0]) + math.pi / 4), z + 0.12, z + h - 0.16, cap=False)


def _slab(out, a, b, za0, za1, zb0, zb1, half):
    """Box from 2D point a to b, half width `half`, bottom/top za0/za1 at a and zb0/zb1 at b (sloped rails)."""
    a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
    u = (b - a) / max(np.linalg.norm(b - a), 1e-6)
    v = np.array([-u[1], u[0]]) * half
    ring = [(a - v, za0, za1), (b - v, zb0, zb1), (b + v, zb0, zb1), (a + v, za0, za1)]
    for k in range(4):
        (p, z0, z1), (q, w0, w1) = ring[k], ring[(k + 1) % 4]
        _tri(out, (*p, z0), (*q, w0), (*q, w1))
        _tri(out, (*p, z0), (*q, w1), (*p, z1))
    for zi in (2, 1):
        _tri(out, (*ring[0][0], ring[0][zi]), (*ring[1][0], ring[1][zi]), (*ring[2][0], ring[2][zi]))
        _tri(out, (*ring[0][0], ring[0][zi]), (*ring[2][0], ring[2][zi]), (*ring[3][0], ring[3][zi]))


def sloped_balustrade(out, p0, z0, p1, z1, h=1.0, step=1.0):
    """Balustrade on a stair: hand rail and plinth follow the slope from (p0, z0) to (p1, z1)."""
    p0, p1 = np.asarray(p0, dtype=np.float64), np.asarray(p1, dtype=np.float64)
    L = float(np.linalg.norm(p1 - p0))
    if L < 0.5:
        return
    u = (p1 - p0) / L
    _slab(out, p0, p1, z0 + h - 0.16, z0 + h, z1 + h - 0.16, z1 + h, 0.16)
    _slab(out, p0, p1, z0 - 0.3, z0 + 0.12, z1 - 0.3, z1 + 0.12, 0.2)
    for k in range(int(L // step) + 1):
        t = min(k * step + 0.1, L - 0.1)
        c = p0 + u * t
        z = z0 + (z1 - z0) * t / L
        prism(out, ngon(c[0], c[1], 0.1, 4, math.atan2(u[1], u[0]) + math.pi / 4), z + 0.12, z + h - 0.16, cap=False)


def _flight(out, start, u, nrm, n0, n1, length, z0, z1, base, riser=0.22):
    """Straight stair: treads from `start` along u (length m), between offsets n0..n1 along nrm,
    rising from z0 to z1; every step is a solid block down to `base`."""
    steps = max(2, int(math.ceil(abs(z1 - z0) / riser)))
    run = length / steps
    for k in range(steps):
        c = np.asarray(start) + u * run * (k + 0.5)
        obox(out, c, u, nrm, run + 0.02, n0, n1, base, z0 + (z1 - z0) * (k + 1) / steps)


def details_arkaden(fp, sh, parts):
    """Coburg-Arkaden1.jpg: a sandstone retaining wall between the Schlossplatz and the Hofgarten. The
    LoD2 shell is only the pavilion in the middle: three open round-arched portals between two windows
    with pediments, balustrade on top. North and south of it a staircase climbs along the wall to a
    landing and turns back up to the terrace; then the two long walls with blind arches (OSM walls).
    The arches are blind, so they are only a shade darker than the wall. Feet follow the terrain mesh."""
    from terrain import height_at as mesh_at
    lm = next(x for x in LANDMARKS if x["key"] == "arkaden")
    _, stone = parts("wall")
    _, light = parts("#e2d5b6")
    _, blind = parts("#bba985")
    _, dark = parts("#3a352f")
    _, glass = parts("#4a4f57")
    _, grass = parts("#89c160")
    g = sh.ground
    H = max(sh.top - g, 5.0)
    top = g + H - 1.0                     # terrace level behind the walls (foot of the balustrades)
    west = (sh.wall_pts[:, 0].min() - 100, sh.wall_pts[:, 1].mean())
    a, b, u, nrm = shell_front(sh, toward=west)
    L = float(np.linalg.norm(b - a))
    mid = (a + b) / 2
    gf = float(mesh_at(*(mid + nrm * 2.0)))
    gf = min(gf, g)
    # pavilion: plinth down to the terrain, three portals, two windows with pediments, steps in front
    obox(stone, mid, u, nrm, L, -0.5, 0.05, gf - 1.0, g + 0.3, top=False)
    obox(light, mid, u, nrm, L * 0.5, 0.0, 1.2, gf - 1.0, g + 0.15)
    obox(light, mid, u, nrm, L * 0.46, 0.0, 0.8, g + 0.15, g + 0.3)
    for k in (-1, 0, 1):
        c = mid + u * k * L * 0.13
        _arch(light, c, u, nrm, 3.0, H * 0.62, g + 0.3, 0.15, pointed=False, k=4)
        _arch(dark, c, u, nrm, 2.3, H * 0.58, g + 0.3, 0.27, pointed=False, k=4)
    for k in (-1, 1):
        c = mid + u * k * L * 0.33
        _face_quad(light, c, u, 0.95, g + 1.4, g + 1.4 + H * 0.42, 0.14, nrm)
        _face_quad(glass, c, u, 0.7, g + 1.6, g + 1.4 + H * 0.4, 0.24, nrm)
        zp = g + 1.6 + H * 0.42
        o = c + nrm * 0.24
        _tri(light, (*(o - u * 1.15), zp), (*(o + u * 1.15), zp), (*o, zp + 0.8))
        for s in (-1, 1):  # pilasters between window and portals
            obox(light, c + u * s * L * 0.085, u, nrm, 0.6, 0.0, 0.25, g + 0.3, g + H - 1.3)
    rect = _ccw(np.array(_hull(sh.wall_pts).minimum_rotated_rectangle.exterior.coords)[:-1])
    lathe_ring(light, rect, np.array(_hull(sh.wall_pts).centroid.coords[0]),
               [(1.0, sh.top - 0.6), (1.02, sh.top - 0.4), (1.02, sh.top), (1.0, sh.top)])
    for k in range(4):
        balustrade(light, rect[k], rect[(k + 1) % 4], sh.top)
    # the two wings: staircase next to the pavilion, then the long wall with blind arches
    nodes, ways, rels, utm = load_osm()
    for wid in lm.get("wings", []):
        if wid not in ways:
            continue
        line = way_coords(utm, ways[wid][0])
        if line is None or len(line) < 3:
            continue
        line = np.asarray(line, dtype=np.float64)
        p0, p1 = line[0], line[-2]           # the wall; its last short leg runs along the stairs
        s0, s1 = line[-2], line[-1]
        Lw = float(np.linalg.norm(p1 - p0))
        uw = (p1 - p0) / Lw
        nw = np.array([uw[1], -uw[0]])
        if nw[0] > 0:  # outward normal towards the Schlossplatz (west)
            nw = -nw
        depth = 10.0
        feet = [float(mesh_at(*(p0 + uw * Lw * t + nw * 1.0))) for t in np.linspace(0, 1, 9)]
        base = min(min(feet), g) - 2.0
        obox(stone, (p0 + p1) / 2, uw, -nw, Lw, 0.0, depth, base, top + 0.0, top=False)
        obox(grass, (p0 + p1) / 2, uw, -nw, Lw, 0.6, depth, top - 0.05, top - 0.05)        # lawn behind
        obox(light, (p0 + p1) / 2, uw, -nw, Lw + 0.3, -0.25, 0.6, top - 0.3, top)          # cornice / walk
        bays = max(3, int(round(Lw / 5.0)))
        bay = Lw / bays
        for k in range(bays):
            c = p0 + uw * bay * (k + 0.5)
            zf = min(float(mesh_at(*(c + nw * 1.0))), g + 1.0)
            obox(light, p0 + uw * bay * k, uw, nw, 0.9, 0.0, 0.1, zf - 0.5, top - 0.3)      # pier strips
            _arch(light, c, uw, nw, bay * 0.74, top - 0.6 - zf, zf, 0.12, pointed=False, k=5)
            _arch(blind, c, uw, nw, bay * 0.62, top - 0.9 - zf, zf, 0.2, pointed=False, k=5)
        balustrade(light, p0 + nw * 0.05, p1 + nw * 0.05, top)
        # staircase between the wall end and the pavilion (OSM steps 28294914 / 28294917)
        us = (s1 - s0) / np.linalg.norm(s1 - s0)
        reach = float(np.linalg.norm(s1 - s0)) + max(0.0, min(3.0, fp.exterior.distance(Point(*s1)) - 0.5))
        ns = np.array([us[1], -us[0]])
        if np.dot(ns, nw) < 0:
            ns = -ns
        sc = s0 + us * reach / 2
        zf = min(float(mesh_at(*(s0 + ns * 1.5))), g + 1.0)
        zl = zf + (top - zf) * 0.5
        land = 2.0
        run = reach - land
        _flight(stone, s0, us, ns, 0.0, 1.9, run, zf, zl, zf - 1.0)                          # up towards the pavilion
        obox(stone, s0 + us * (reach - land / 2), us, ns, land, -2.0, 1.9, zf - 1.0, zl)     # landing
        _flight(stone, s0 + us * (reach - land), -us, ns, -2.0, -0.3, run, zl, top, zf - 1.0)  # and back up
        obox(stone, s0 + us * (reach - land) / 2, us, ns, reach - land, -0.3, 0.0, zf - 1.0, zl + 1.0)  # wall between
        obox(stone, sc, us, -ns, reach, 2.0, depth, zf - 1.0, top, top=False)               # terrace behind
        obox(grass, sc, us, -ns, reach, 2.0, depth, top - 0.05, top - 0.05)
        sloped_balustrade(light, s0 + ns * 1.85, zf, s0 + us * run + ns * 1.85, zl)
        balustrade(light, s0 + us * run + ns * 1.85, s0 + us * reach + ns * 1.85, zl)
        balustrade(light, s0 + us * reach + ns * 1.85, s0 + us * reach - ns * 2.0, zl)


# --------------------------------------------------------------------------- generic features
def street_point(fp, max_d=60.0):
    """Closest point on a street (not a footpath) to the footprint: where the main front looks."""
    from shapely.geometry import LineString
    from shapely.ops import nearest_points
    nodes, ways, rels, utm = load_osm()
    c = fp.centroid
    best = None
    for nds, tags in ways.values():
        if tags.get("highway") not in ("primary", "secondary", "tertiary", "residential", "unclassified",
                                       "living_street", "pedestrian", "service"):
            continue
        co = way_coords(utm, nds)
        if co is None or len(co) < 2:
            continue
        ln = LineString(co)
        d = ln.distance(fp)
        if d < max_d and (best is None or d < best[0]):
            best = (d, nearest_points(ln, c)[0])
    return (best[1].x, best[1].y) if best else (c.x, c.y - 50.0)


def _walls(sh):
    """Vertical LoD2 wall rings with their outward normal, along-direction, length and ground."""
    c = sh.wall_pts[:, :2].mean(axis=0)
    ins = getattr(sh, "inside", None)
    out = []
    for kind, rings in sh.surfaces:
        r = rings[0]
        if kind != "WallSurface" or len(r) < 3:
            continue
        xy = r[:, :2]
        d = xy.max(axis=0) - xy.min(axis=0)
        if np.hypot(*d) < 2.5:
            continue
        i, j = np.unravel_index(np.argmax(np.linalg.norm(xy[:, None] - xy[None], axis=2)), (len(xy), len(xy)))
        u = (xy[j] - xy[i]) / max(np.linalg.norm(xy[j] - xy[i]), 1e-6)
        n = np.array([u[1], -u[0]])
        mid = xy.mean(axis=0)
        side = None
        if ins is not None:  # courtyards (Veste): the side away from the building's own ground outline
            fwd, back = (bool(shapely.contains_xy(ins, *(mid + s * n * 0.7))) for s in (1, -1))
            if fwd != back:
                side = back
        if side is None:
            side = np.dot(mid - c, n) >= 0
        if not side:
            n = -n
        t = (xy - xy[i]) @ u
        out.append({"a": xy[i] + u * t.min(), "u": u, "n": n, "L": float(np.ptp(t)), "z0": float(r[:, 2].min()),
                    "z1": float(r[:, 2].max()), "ring": r})
    return out


def _beam(out, p, u, n, x0, z0, x1, z1, w, off=0.2):
    """Straight beam in a facade plane from (x0, z0) to (x1, z1) (x along u from p), width w."""
    d = np.array([x1 - x0, z1 - z0])
    d /= max(np.linalg.norm(d), 1e-6)
    q = np.array([-d[1], d[0]]) * w / 2
    o = np.asarray(p) + n * off  # clear of the wall and of quads below it (no z-fighting)
    pts = [(x0 - q[0], z0 - q[1]), (x1 - q[0], z1 - q[1]), (x1 + q[0], z1 + q[1]), (x0 + q[0], z0 + q[1])]
    v = [(*(o + u * x), z) for x, z in pts]
    _tri(out, v[0], v[1], v[2])
    _tri(out, v[0], v[2], v[3])


def fachwerk(parts, sh, front_pt, cfg=None):
    """Timber frame on the upper floors (dark posts, rails, St. Andrew's crosses, windows with light
    frames between the posts) over a sandstone ground floor; on the street front the ground floor opens
    in round-arched arcades (Lauben) and each upper storey juts out a little over the one below.
    cfg (dict, optional): "stone" colour, "arcades" count on the front, "storey" height, "jetty" (m)."""
    cfg = cfg if isinstance(cfg, dict) else {}
    _, wood = parts("#3f2c22")
    _, stone = parts(cfg.get("stone", "#b3a184"))
    _, dark = parts("#2f2b27")
    _, glass = parts("#2c2f36")
    _, frame = parts("#efe9dc")
    a, b, uf, nf = shell_front(sh, toward=front_pt)
    zg = sh.ground
    storey = cfg.get("storey", 2.9)
    only = cfg.get("toward")  # timber frame only on the walls that face this point (Veste: the courtyard)
    for w in _walls(sh):
        if w["L"] < 3.0:
            continue
        if only is not None:
            d = np.asarray(only) - (w["a"] + w["u"] * w["L"] / 2)
            if np.dot(w["n"], d) < 0.5 * np.linalg.norm(d):
                continue
        r = w["ring"]
        t = (r[:, :2] - w["a"]) @ w["u"]
        ends = [r[t < w["L"] * 0.1][:, 2].max(), r[t > w["L"] * 0.9][:, 2].max()]
        top = float(min(ends))  # eaves line of this wall (a gable's triangle above stays plain)
        g0 = max(w["z0"], zg)
        ground_top = g0 + cfg.get("ground", 3.8)
        front = np.dot(w["n"], nf) > 0.9 and w["L"] > 8
        _face_quad(stone, w["a"] + w["u"] * w["L"] / 2, w["u"], w["L"] / 2, w["z0"], ground_top, 0.12, w["n"])
        if top - ground_top < 2.0:
            continue
        n_post = max(2, int(round(w["L"] / 1.3)))
        xs = np.linspace(0.1, w["L"] - 0.1, n_post + 1)
        zs = list(np.arange(ground_top, top - 0.5, storey)) + [top - 0.15]
        jet = cfg.get("jetty", 0.0) if front else 0.0
        for k, z in enumerate(zs[:-1]):
            off = jet * (k + 1)  # the storey's frame stands this far out from the wall
            if off > 0:  # the jutting storey: a light infill slab with a dark sill beam below
                obox(frame, w["a"] + w["u"] * w["L"] / 2, w["u"], w["n"], w["L"], 0.0, off, z, min(zs[k + 1], top - 0.15))
                _beam(wood, w["a"] + w["n"] * off, w["u"], w["n"], 0.0, z + 0.1, w["L"], z + 0.1, 0.32)
        for k, z in enumerate(zs):
            off = jet * (k + 1 if k < len(zs) - 1 else k)
            pa = w["a"] + w["n"] * off
            _beam(wood, pa, w["u"], w["n"], 0.0, z, w["L"], z, 0.24)
            if k == len(zs) - 1:
                continue
            z2 = min(zs[k + 1], top - 0.15)
            for x in xs:
                _beam(wood, pa, w["u"], w["n"], x, z, x, z2, 0.18)
            for j in range(len(xs) - 1):
                if (j + k) % 3 == 1:  # Andreaskreuz in every third panel
                    _beam(wood, pa, w["u"], w["n"], xs[j], z, xs[j + 1], z2, 0.14)
                    _beam(wood, pa, w["u"], w["n"], xs[j], z2, xs[j + 1], z, 0.14)
                elif z2 - z > 2.0:  # windows in the other panels
                    c = pa + w["u"] * (xs[j] + xs[j + 1]) / 2
                    hw = (xs[j + 1] - xs[j]) * 0.36
                    _face_quad(frame, c, w["u"], hw + 0.1, z + 0.75, z + 2.15, 0.14, w["n"])
                    _face_quad(glass, c, w["u"], hw, z + 0.85, z + 2.05, 0.28, w["n"])
        if cfg.get("arcades") == 0:  # no arcades (Rosenauschlösschen): small windows in the stone ground floor
            for j in range(max(1, int(w["L"] // 3.4))):
                c = w["a"] + w["u"] * w["L"] * (j + 0.5) / max(1, int(w["L"] // 3.4))
                _face_quad(frame, c, w["u"], 0.5, g0 + 1.2, g0 + 2.5, 0.2, w["n"])
                _face_quad(glass, c, w["u"], 0.4, g0 + 1.3, g0 + 2.4, 0.3, w["n"])
            continue
        # arcades on the street front
        if front:
            nb = cfg.get("arcades") or max(3, int(round(w["L"] / 4.0)))
            for j in range(nb):
                c = w["a"] + w["u"] * w["L"] * (j + 0.5) / nb
                _arch(dark, c, w["u"], w["n"], w["L"] / nb * 0.72, ground_top - g0 - 0.6, g0, 0.28, pointed=False, k=3)


def gable_pinnacles(parts, sh, colour):
    """Pinnacles on the apex and the two feet of every gable (wall rings rising well above the eaves)."""
    _, col = parts(colour)
    seen = []
    for w in _walls(sh):
        r = w["ring"]
        if w["z1"] - sh.eave < 2.5:
            continue
        apex = r[np.argmax(r[:, 2])]
        pts = [apex]
        t = (r[:, :2] - w["a"]) @ w["u"]
        for sel in (t < w["L"] * 0.15, t > w["L"] * 0.85):
            if sel.any():
                cand = r[sel]
                pts.append(cand[np.argmax(cand[:, 2])])
        for p in pts:
            if any(np.hypot(p[0] - q[0], p[1] - q[1]) < 1.5 for q in seen):
                continue
            seen.append(p)
            pinnacle(col, p[0], p[1], p[2], 0.7 if p is apex else 0.5)


def front_turrets(parts, sh, toward):
    """Reithalle (Coburg-Schlossplatz3.jpg, Coburg-Reithalle-03.jpg): the tower-like centre of the west
    gable (the highest LoD2 front wall) between two slim octagonal turrets with a set-off, corbelled
    crenellated crowns and flag poles; a crenellated screen wall rising above the gable; a broad pointed
    portal with white doors and iron hinges, the horse-head roundel, three lancets under a hood mould,
    the coat of arms, and the memorial plaques beside the turrets."""
    _, wall = parts("wall")
    _, dark = parts("#2b2a2c")
    _, trim = parts("#c7b796")
    _, door = parts("#ebe7dc")
    _, plaque = parts("#eeebe4")
    _, iron = parts("#3a3b3f")
    hull = _hull(sh.wall_pts)
    c = np.array(hull.centroid.coords[0])
    to = np.asarray(toward) - c
    to /= np.linalg.norm(to)
    front = [w for w in _walls(sh) if w["n"] @ to > 0.8]
    if not front:
        return
    cw = max(front, key=lambda w: (w["z1"], w["L"]))  # the tower-like centre: highest front wall
    u, n = cw["u"], cw["n"]
    off = max(float((w["a"] - cw["a"]) @ n) for w in front)
    p0 = cw["a"] + n * max(off, 0.0)
    p1 = p0 + u * cw["L"]
    L = cw["L"]
    allf = np.vstack([w["ring"] for w in front])
    tt = (allf[:, :2] - p0) @ u
    FL, F0 = float(np.ptp(tt)), float(tt.min())  # whole front, for the plaques
    g, top = sh.ground, sh.top
    h = top - g
    # turrets on the corners of the centre: octagonal, a set-off at 45 % of the height, corbelled crown
    for p in (p0, p1):
        q = p + n * 0.25
        zs = g + h * 0.45
        prism(wall, ngon(q[0], q[1], 1.05, 8, math.pi / 8), g - 1.0, zs, cap=True)
        lathe(trim, q[0], q[1], [(1.12, zs - 0.15), (1.12, zs + 0.1), (0.85, zs + 0.45)], 8, math.pi / 8)
        prism(wall, ngon(q[0], q[1], 0.85, 8, math.pi / 8), zs, top + 1.3, cap=True)
        lathe(wall, q[0], q[1], [(0.85, top + 1.3), (1.12, top + 1.75), (1.12, top + 2.45), (0.95, top + 2.45)], 8, math.pi / 8)
        for k in range(8):
            ang = math.pi / 8 + 2 * math.pi * k / 8 + math.pi / 8
            if k % 2 == 0:
                m = q + np.array([math.cos(ang), math.sin(ang)]) * 1.0
                prism(wall, ngon(m[0], m[1], 0.28, 4, ang + math.pi / 4), top + 2.45, top + 3.05, cap=True)
        lathe(iron, q[0], q[1], [(0.06, top + 2.45), (0.05, top + 4.4), (0.12, top + 4.5), (0.0, top + 4.8)], 4)
    # screen wall between the turrets, with merlons, rising above the gable
    zt = top - 0.4
    mid = (p0 + p1) / 2 + n * 0.1
    obox(wall, mid, u, n, L - 1.6, -0.9, 0.0, g - 1.0, zt)
    k = int((L - 2.0) // 0.9)
    for j in range(k):
        if j % 2 == 0:
            m = p0 + u * (1.0 + 0.45 + j * 0.9) + n * 0.1
            hi = 1.0 if abs(j - (k - 1) / 2) < 1.6 else 0.7  # the middle merlons stand higher
            obox(wall, m, u, n, 0.55, -0.9, 0.0, zt, zt + hi)
    # portal: pointed, on a stepped frame, white doors with iron hinges
    _arch(trim, mid, u, n, 4.2, min(6.2, h * 0.42), g, 0.12, pointed=True, k=4)
    _arch(door, mid, u, n, 3.1, min(5.3, h * 0.36), g, 0.25, pointed=True, k=4)
    _face_quad(iron, mid, u, 0.05, g, g + min(5.3, h * 0.36) - 0.3, 0.35, n)
    for zz in (g + 0.7, g + 1.7, g + 2.7):
        for sg in (-1, 1):
            _face_quad(iron, mid + u * sg * 0.75, u, 0.5, zz, zz + 0.2, 0.35, n)
    # horse-head roundel
    zr = g + h * 0.5
    for ring_r, col, off_ in ((0.95, trim, 0.12), (0.7, dark, 0.25), (0.4, trim, 0.38)):
        pts = [mid + u * math.cos(2 * math.pi * k / 10) * ring_r for k in range(10)]
        zs_ = [zr + math.sin(2 * math.pi * k / 10) * ring_r for k in range(10)]
        for k in range(10):
            a1, a2 = pts[k] + n * off_, pts[(k + 1) % 10] + n * off_
            _tri(col, (*(mid + n * off_), zr), (*a1, zs_[k]), (*a2, zs_[(k + 1) % 10]))
            _tri(col, (*(mid + n * off_), zr), (*a2, zs_[(k + 1) % 10]), (*a1, zs_[k]))
    # three lancets under a rectangular hood mould
    zw = g + h * 0.62
    hw = h * 0.17
    for dx in (-1.2, 0.0, 1.2):
        _arch(trim, mid + u * dx, u, n, 1.0, hw + 0.3, zw - 0.15, 0.12, pointed=True, k=3)
        _arch(dark, mid + u * dx, u, n, 0.72, hw, zw, 0.25, pointed=True, k=3)
    zh = zw + hw + 0.6
    _beam(trim, mid, u, n, -2.2, zh, 2.2, zh, 0.28, off=0.16)
    for sg in (-1, 1):
        _beam(trim, mid, u, n, sg * 2.2, zh, sg * 2.2, zh - 0.9, 0.28, off=0.16)
    # coat of arms under the merlons
    zs_ = zt - 1.9
    sh_ = [(-0.45, zs_ + 0.9), (0.45, zs_ + 0.9), (0.45, zs_ + 0.3), (0.0, zs_ - 0.2), (-0.45, zs_ + 0.3)]
    _extrude(trim, mid, u, n, sh_, 0.0, 0.16)
    # memorial plaques on the gable beside the turrets
    for x, z0_, w_ in ((F0 + FL * 0.12, g + 3.0, 1.3), (F0 + FL * 0.83, g + 3.4, 1.2), (F0 + FL * 0.9, g + 3.4, 1.0), (F0 + FL * 0.88, g + 2.2, 0.8)):
        _face_quad(plaque, p0 + u * x - n * max(off, 0.0), u, w_ / 2, z0_, z0_ + 0.75, 0.15, n)


def details_reithalle(fp, sh, parts):
    """Reithalle (Coburg-Reithalle-01.jpg, Reithalle_in_Coburg.jpg): buttresses with sloped set-offs along
    both long walls (in LoD2 only shallow steps between the wall pieces), stone coping and kneelers on the
    gables, three small lancets high in the east gable."""
    _, wall = parts("wall")
    _, trim = parts("#c7b796")
    _, dark = parts("#2b2a2c")
    c, ax, Lb, t0 = _long_axis(sh)
    g, eave = sh.ground, sh.eave
    walls = _walls(sh)
    for side in (-1, 1):
        nv = np.array([ax[1], -ax[0]]) * side
        pieces = [w for w in walls if w["n"] @ nv > 0.9 and w["L"] > 2.5]
        if not pieces:
            continue
        span = []
        for w in pieces:
            t = sorted(float((q - c) @ ax) for q in (w["a"], w["a"] + w["u"] * w["L"]))
            span.append((t[0], t[1], float((w["a"] - c) @ nv)))
        span.sort()
        face = max(s[2] for s in span)
        bt = [(a[1] + b[0]) / 2 for a, b in zip(span[:-1], span[1:]) if b[0] - a[1] > 0.2]
        if len(bt) < 3:  # no steps in LoD2: even bays
            lo, hi = span[0][0], span[-1][1]
            bt = [lo + (hi - lo) * j / 7 for j in range(1, 7)]
        for t in bt:
            p = c + ax * t + nv * face
            zm, zt = g + (eave - g) * 0.45, eave - 0.9
            for d, z0, z1 in ((0.95, g - 1.0, zm), (0.65, zm, zt)):
                obox(wall, p, ax, nv, 0.9, -0.2, d, z0, z1)
                # sloped set-off back to the wall
                a_, b_ = p - ax * 0.45, p + ax * 0.45
                _tri(trim, (*(a_ + nv * d), z1), (*(b_ + nv * d), z1), (*(b_ - nv * 0.2), z1 + d * 0.9))
                _tri(trim, (*(a_ + nv * d), z1), (*(b_ - nv * 0.2), z1 + d * 0.9), (*(a_ - nv * 0.2), z1 + d * 0.9))
                _tri(trim, (*(a_ + nv * d), z1), (*(a_ - nv * 0.2), z1 + d * 0.9), (*(a_ - nv * 0.2), z1))
                _tri(trim, (*(b_ + nv * d), z1), (*(b_ - nv * 0.2), z1), (*(b_ - nv * 0.2), z1 + d * 0.9))
    # gables: coping along the rakes, kneelers at the feet; lancets in the east gable
    for w in walls:
        if abs(w["n"] @ ax) < 0.8 or w["z1"] < eave + 3.0 or w["L"] < 10.0:
            continue
        r = w["ring"]
        apex = r[np.argmax(r[:, 2])]
        t = (r[:, :2] - w["a"]) @ w["u"]
        for sel in (t < w["L"] * 0.1, t > w["L"] * 0.9):
            foot = r[sel][np.argmax(r[sel][:, 2])]
            _limb(trim, [*(foot[:2] + w["n"] * 0.15), foot[2] + 0.2], [*(apex[:2] + w["n"] * 0.15), apex[2] + 0.25], 0.32, 0.32, 4)
            obox(trim, foot[:2] + w["n"] * 0.1, w["u"], w["n"], 0.9, -0.5, 0.35, foot[2] - 0.6, foot[2] + 0.35)
        mid = w["a"] + w["u"] * float((apex[:2] - w["a"]) @ w["u"])
        zl = eave + 0.3
        for dx in (-0.9, 0.0, 0.9):
            _arch(trim, mid + w["u"] * dx, w["u"], w["n"], 0.75, 2.1, zl - 0.1, 0.12, pointed=True, k=3)
            _arch(dark, mid + w["u"] * dx, w["u"], w["n"], 0.5, 1.9, zl, 0.25, pointed=True, k=3)


def turret_base(lm, surfaces):
    """Roof turret that LoD2 models as a cluster of small roof faces above the ridge (Heilig-Kreuz-Kirche):
    (point, height where it leaves the main roof) for the configured position, or None."""
    dr = lm.get("dachreiter")
    if not isinstance(dr, dict) or "at" not in dr:
        return None
    x, y = dr["at"]
    roofs = [r[0] for k, r in surfaces if k == "RoofSurface"]
    small = [r for r in roofs if np.hypot(*np.ptp(r[:, :2], axis=0)) < 1.6 and np.hypot(*(r[:, :2].mean(axis=0) - (x, y))) < 3.0]
    big = [r for r in roofs if np.hypot(*np.ptp(r[:, :2], axis=0)) >= 1.6
           and (np.hypot(r[:, 0] - x, r[:, 1] - y) < 6.0).any()]
    if not small or not big:
        return None
    return (x, y), float(max(r[:, 2].max() for r in big))  # the main ridge under the turret


def dachreiter(parts, sh, frac=None, at=None, clock=False):
    """Salvatorkirche: roof turret on the west end of the ridge: slate base, open lantern, welsche Haube."""
    _, slate = parts("#4f525a")
    _, light = parts("#dcd3bd")
    _, dark = parts("#26272b")
    _, gold = parts("#d4ad4c")
    ridge = sh.roof_pts[sh.roof_pts[:, 2] > sh.top - 0.4]
    if not len(ridge):
        return
    w = ridge[np.argmin(ridge[:, 0])][:2]
    e = ridge[np.argmax(ridge[:, 0])][:2]
    d = e - w
    p = w + d / max(np.linalg.norm(d), 1e-6) * 2.2 if np.linalg.norm(d) > 4 else (w + e) / 2
    if frac is not None:  # further along the ridge from its west end
        p = w + d * frac
    z, rise = sh.top, 1.0
    if at is not None:  # in place of the LoD2 turret (turret_base): on the ridge, a taller slate base
        p, z, rise = np.array(at[0]), at[1], 2.6
        d = np.array([1.0, 0.0]) if np.linalg.norm(d) < 1e-6 else d
    prism(slate, ngon(p[0], p[1], 1.25, 4, math.pi / 4 + math.atan2(d[1], d[0])), z - 2.0, z + rise, cap=True)
    tip = z + rise
    if clock:  # clock faces on the four sides of the base
        _, face = parts("#efece4")
        for k in range(4):
            ang = math.atan2(d[1], d[0]) + k * math.pi / 2
            nn = np.array([math.cos(ang), math.sin(ang)])
            _face_quad(face, p + nn * 0.88, np.array([-nn[1], nn[0]]), 0.42, tip - 1.5, tip - 0.66, 0.02, nn)
    prism(dark, ngon(p[0], p[1], 0.75, 8, math.pi / 8), tip, tip + 2.0, cap=False)
    for k in range(8):
        ang = math.pi / 8 + 2 * math.pi * k / 8
        prism(light, ngon(p[0] + 0.9 * math.cos(ang), p[1] + 0.9 * math.sin(ang), 0.12, 4), tip, tip + 2.0, cap=False)
    zz = welsch_cap(slate, p[0], p[1], 0.95, tip + 2.0, 3.6)
    lathe(gold, p[0], p[1], [(0.05, zz - 0.6), (0.2, zz - 0.35), (0.05, zz - 0.1)], 6)


def portico(parts, sh, front_pt):
    """Bürglaß-Schlösschen: balcony on four white columns in front of the centre of the street front."""
    _, white = parts("#f3f0e8")
    _, dark = parts("#2b2c30")
    a, b, u, n = shell_front(sh, toward=front_pt)
    mid = (a + b) / 2
    off = float(np.max((sh.wall_pts[:, :2] - a) @ n))
    base = mid + n * max(off, 0.0)
    g = float(sh.wall_pts[np.hypot(sh.wall_pts[:, 0] - base[0], sh.wall_pts[:, 1] - base[1]) < 6][:, 2].min()) \
        if (np.hypot(sh.wall_pts[:, 0] - base[0], sh.wall_pts[:, 1] - base[1]) < 6).any() else sh.ground
    zt = g + 3.8
    for k in range(4):
        q = base + u * (-2.6 + k * 1.733) + n * 2.6
        lathe(white, q[0], q[1], [(0.3, g), (0.24, g + 0.3), (0.21, zt - 0.3), (0.3, zt)], 8)
    obox(white, base, u, n, 6.4, 0.0, 3.1, zt, zt + 0.35)
    c0, c1 = base - u * 3.1 + n * 3.0, base + u * 3.1 + n * 3.0  # wrought-iron railing
    for p0, p1 in ((base - u * 3.1, c0), (c0, c1), (c1, base + u * 3.1)):
        balustrade(dark, p0, p1, zt + 0.35, h=1.0, step=0.5)


# --------------------------------------------------------------------------- Marstall and Reithalle
def _extrude(out, o, u, n, poly, d0, d1):
    """Convex polygon [(x along u, z), ...] in a facade plane through o, extruded from d0 to d1 along n."""
    o = np.asarray(o, dtype=np.float64)
    m = len(poly)
    f = [(*(o + u * x + n * d1), z) for x, z in poly]
    b = [(*(o + u * x + n * d0), z) for x, z in poly]
    for k in range(1, m - 1):  # front and back faces (fans)
        _tri(out, f[0], f[k], f[k + 1])
        _tri(out, b[0], b[k + 1], b[k])
    for k in range(m):
        k2 = (k + 1) % m
        _tri(out, f[k], b[k], b[k2])
        _tri(out, f[k], b[k2], f[k2])


def _long_axis(sh):
    """Centre, unit vector of the long axis (pointing north), its length, and the along-axis start."""
    hull = _hull(sh.wall_pts)
    rect = np.array(hull.minimum_rotated_rectangle.exterior.coords)[:-1]
    L, k = max((float(np.linalg.norm(rect[(k + 1) % 4] - rect[k])), k) for k in range(4))
    u = (rect[(k + 1) % 4] - rect[k]) / L
    if u[1] < 0:
        u = -u
    c = np.array(hull.centroid.coords[0])
    t = (sh.wall_pts[:, :2] - c) @ u
    return c, u, float(np.ptp(t)), float(t.min())


def _wall_top(w):
    """Eaves line of a wall: the lower of its two ends (gables and wall dormers rise above it)."""
    r = w["ring"]
    t = (r[:, :2] - w["a"]) @ w["u"]
    return float(min(r[t < w["L"] * 0.1][:, 2].max(), r[t > w["L"] * 0.9][:, 2].max()))


MARSTALL_WINGS = (24.0, 68.0)  # m from the south gable: south wing (7 axes) | middle wing (13 axes) | north wing
MARSTALL_AXIS = 3.4  # window axis spacing


def details_marstall(fp, sh, parts):
    """Marstall (Coburg-Schlossplatz2.jpg, Coburg-Hinterm-Marstall1.jpg, Coburg-Marstall.jpg; Wikipedia:
    106 m long, 15 m high, three two-storey wings under a mansard roof). North and south wings: sandstone
    ground floor with rusticated corners, ochre upper floor, green shutters; the middle wing towards the
    Hofgarten and the east front in red brick with sandstone frames. Neo-Renaissance show gables on both
    ends (three windows, scrolls, obelisks, aedicule), a five-axis centre bay with a wall dormer on the
    west front, five round-arched carriage gates in the north wing, an arched passage in the south wing,
    small slate dormers along the roof."""
    _, stone = parts("#d9d0bb")
    _, brick = parts("#a4513d")
    _, glass = parts("#2c2f36")
    _, shutter = parts("#3e5a42")
    _, wall = parts("wall")
    _, slate = parts("roof")
    _, dark = parts("#2a2b2f")
    c, ax, Lb, t0 = _long_axis(sh)
    east = np.array([ax[1], -ax[0]])
    S, N = MARSTALL_WINGS
    g = sh.ground
    z1 = g + 4.9  # floor line: top of the sandstone ground floor

    def along(p):
        return float((np.asarray(p) - c) @ ax) - t0

    def axes(t_a, t_b):
        """Window axes (along-axis positions) of the wing grid between t_a and t_b."""
        out = []
        for lo, hi, n_ax in ((0.0, S, 7), (S, N, 13), (N, Lb, max(1, round((Lb - N) / MARSTALL_AXIS)))):
            for j in range(n_ax):
                t = lo + (hi - lo) * (j + 0.5) / n_ax
                if t_a + 0.9 < t < t_b - 0.9:
                    out.append(t)
        return out

    def window(p, u, n, z, ww, h, shutters=False, seg=False):
        _face_quad(stone, p, u, ww / 2 + 0.2, z - 0.25, z + h + 0.2, 0.25, n)
        if seg:  # segmental head: a flat arch above the frame
            _arch(stone, p, u, n, ww + 0.4, 0.55, z + h + 0.1, 0.25, pointed=False, k=3)
        _face_quad(glass, p, u, ww / 2, z, z + h, 0.35, n)
        _face_quad(stone, p, u, ww / 2 + 0.3, z - 0.35, z - 0.15, 0.4, n)  # sill
        if shutters:
            for sg in (-1, 1):
                _face_quad(shutter, p + u * sg * (ww / 2 + 0.38), u, 0.33, z - 0.05, z + h + 0.05, 0.35, n)

    def obelisk(p, z, s=1.0):
        q = ngon(p[0], p[1], 0.32 * s, 4, math.pi / 4 + math.atan2(ax[1], ax[0]))
        prism(stone, q, z, z + 0.5 * s, cap=True)
        pyramid(stone, ngon(p[0], p[1], 0.22 * s, 4, math.pi / 4 + math.atan2(ax[1], ax[0])), z + 0.5 * s, 1.9 * s)

    passage = []
    walls = _walls(sh)
    eave = float(np.median([_wall_top(w) for w in walls if abs(w["n"] @ ax) < 0.3]))
    for w in walls:
        u, n = w["u"], w["n"]
        top = _wall_top(w)
        mid = w["a"] + u * w["L"] / 2
        gable = abs(n @ ax) > 0.7
        if gable:
            # ---------------------------------------------------------------- show gable
            north = n @ ax > 0
            W = w["L"]
            # sandstone ground floor, rusticated corners, cornices
            _face_quad(stone, mid, u, W / 2, g - 0.5, z1, 0.15, n)
            for sg in (-1, 1):
                for k in range(int((z1 - g) / 0.55)):
                    wq = 1.0 if k % 2 == 0 else 0.65
                    q = mid + u * sg * (W / 2 - wq / 2 + 0.1)
                    obox(stone, q, u, n, wq, 0.0, 0.3, g + k * 0.55 + 0.04, g + (k + 1) * 0.55 - 0.04)
                q = mid + u * sg * (W / 2 - 0.3)
                obox(stone, q, u, n, 0.7, 0.0, 0.3, z1, eave)  # corner pilasters
            obox(stone, mid, u, n, W + 0.3, -0.2, 0.3, z1 - 0.1, z1 + 0.25)
            obox(stone, mid, u, n, W + 0.8, -0.2, 0.55, eave - 0.45, eave)
            obox(stone, mid, u, n, W + 0.5, -0.2, 0.4, eave - 0.9, eave - 0.6)
            for dx in (-W * 0.3, 0.0, W * 0.3):
                p = mid + u * dx
                if north and dx == 0.0:  # portal with fanlight
                    _face_quad(stone, p, u, 1.05, g, g + 3.7, 0.25, n)
                    _face_quad(dark, p, u, 0.75, g, g + 2.6, 0.35, n)
                    _face_quad(glass, p, u, 0.75, g + 2.75, g + 3.4, 0.35, n)
                else:
                    window(p, u, n, g + 1.2, 1.15, 2.3, seg=north)
                window(p, u, n, z1 + 0.9, 1.2, 2.5, shutters=True)
            # the show gable above the eaves: body with three windows, scrolls, obelisks, aedicule
            Wb, Hb = min(W * 0.62, 7.4), 5.0
            zb = eave
            _extrude(wall, mid, u, n, [(-Wb / 2, zb), (Wb / 2, zb), (Wb / 2, zb + Hb), (-Wb / 2, zb + Hb)], -3.0, 0.05)
            for sg in (-1, 1):  # pilasters on the body
                obox(stone, mid + u * sg * (Wb / 2 - 0.25), u, n, 0.5, 0.0, 0.3, zb, zb + Hb)
            for dx in (-Wb / 3, 0.0, Wb / 3):
                p = mid + u * dx
                _face_quad(stone, p, u, 0.75, zb + 0.95, zb + 3.55, 0.2, n)
                _face_quad(glass, p, u, 0.52, zb + 1.15, zb + 3.3, 0.32, n)
                obox(stone, p, u, n, 1.7, 0.0, 0.45, zb + 3.55, zb + 3.8)  # window cornice
            obox(stone, mid, u, n, Wb + 0.6, -3.0, 0.4, zb + Hb, zb + Hb + 0.35)
            for sg in (-1, 1):
                # scroll: a quarter disc from the body down to the eaves cornice
                R = min(1.9, (W - Wb) / 2 - 0.3)
                pts = [(sg * Wb / 2, zb)]
                for k in range(7):
                    a = math.pi / 2 * k / 6
                    pts.append((sg * (Wb / 2 + R * math.cos(a)), zb + R * math.sin(a)))
                pts.append((sg * Wb / 2, zb + R))
                if sg < 0:
                    pts = pts[::-1]
                _extrude(stone, mid, u, n, pts, -0.4, 0.05)
                obelisk(mid + u * sg * (W / 2 - 0.35) + n * 0.15, eave, 1.0)
                obelisk(mid + u * sg * (Wb / 2 - 0.1) + n * 0.15, zb + Hb + 0.35, 0.8)
            # aedicule on top: two small pilasters, a curved pediment and a finial
            za = zb + Hb + 0.35
            _extrude(wall, mid, u, n, [(-1.3, za), (1.3, za), (1.3, za + 2.0), (-1.3, za + 2.0)], -0.8, 0.0)
            _face_quad(stone, mid, u, 0.5, za + 0.4, za + 1.6, 0.15, n)
            for sg in (-1, 1):
                obox(stone, mid + u * sg * 1.15, u, n, 0.35, -0.8, 0.2, za, za + 2.0)
            arc = [(-1.6, za + 2.0)] + [(1.6 * math.cos(math.pi * (1 - k / 8)), za + 2.0 + 0.9 * math.sin(math.pi * k / 8)) for k in range(1, 8)] + [(1.6, za + 2.0)]
            _extrude(stone, mid, u, n, arc, -0.9, 0.25)
            obelisk(mid + n * 0.0, za + 2.85, 0.6)
            continue
        if abs(n @ ax) > 0.3 or w["L"] < 2.0:
            continue
        # -------------------------------------------------------------------- long fronts
        west = n @ east < 0
        ua = 1.0 if u @ ax > 0 else -1.0
        ta = along(w["a"]) if ua > 0 else along(w["a"] + u * w["L"])
        tb = ta + w["L"]

        def pos(t):
            return w["a"] + u * ((t - along(w["a"])) * ua)

        def span(lo, hi):
            lo, hi = max(lo, ta), min(hi, tb)
            return (lo, hi) if hi - lo > 0.3 else None

        # brick: the middle wing on the west front, north and middle wings on the east front
        for lo, hi in ((S, N),) if west else ((S, Lb + 1.0),):
            sp = span(lo, hi)
            if sp:
                p = (pos(sp[0]) + pos(sp[1])) / 2
                _face_quad(brick, p, u, (sp[1] - sp[0]) / 2, g + 0.8, top - 0.5, 0.15, n)
                _face_quad(stone, p, u, (sp[1] - sp[0]) / 2, g - 0.5, g + 0.8, 0.15, n)
        for lo, hi in ((-1.0, S), (N, Lb + 1.0)) if west else ((-1.0, S),):
            sp = span(lo, hi)
            if sp:  # sandstone ground floor under the ochre upper floor
                p = (pos(sp[0]) + pos(sp[1])) / 2
                _face_quad(stone, p, u, (sp[1] - sp[0]) / 2, g - 0.5, z1, 0.15, n)
        # string course and the double eaves cornice
        obox(stone, mid, u, n, w["L"] + 0.2, -0.2, 0.3, z1 - 0.1, z1 + 0.25)
        obox(stone, mid, u, n, w["L"] + 0.4, -0.2, 0.55, top - 0.45, top)
        obox(stone, mid, u, n, w["L"] + 0.3, -0.2, 0.4, top - 0.9, top - 0.6)
        wing = lambda t: 0 if t < S else 1 if t < N else 2  # noqa: E731
        risalit = west and w["z1"] > eave + 1.5  # the centre bay's wall dormer (LoD2 gable above the eaves)
        for t in axes(ta, tb):
            p, k = pos(t), wing(t)
            shut = k != 1 and west
            if west and k == 2:
                pass  # north wing: carriage gates instead, below
            elif west and k == 0 and not passage:  # south wing: arched passage in the first axis
                passage.append(t)
                _arch(stone, p, u, n, 3.2, 4.3, g, 0.25, pointed=False, k=5)
                _arch(dark, p, u, n, 2.5, 3.9, g, 0.35, pointed=False, k=5)
            else:
                window(p, u, n, g + 1.2, 1.15, 2.2)
            window(p, u, n, z1 + 0.9, 1.2, 2.5, shutters=shut)
        if west and span(N, Lb):  # north wing: five round-arched gates with keystones
            lo, hi = span(N, Lb)
            for j in range(5):
                t = N + (Lb - N) * (j + 0.5) / 5
                if lo + 1.5 < t < hi - 1.5:
                    p = pos(t)
                    _arch(stone, p, u, n, 3.4, 4.3, g, 0.25, pointed=False, k=5)
                    _arch(dark, p, u, n, 2.8, 3.95, g, 0.35, pointed=False, k=5)
                    obox(stone, p, u, n, 0.45, 0.0, 0.45, g + 3.75, g + 4.45)
                if j < 4:
                    q = N + (Lb - N) * (j + 1) / 5
                    if lo + 0.8 < q < hi - 0.8:
                        window(pos(q), u, n, g + 2.5, 0.9, 1.1)
        if risalit:
            # five-axis centre bay: pilasters, cornice and the decorated wall dormer with its name plate
            ts = axes(ta, tb)
            if len(ts) > 1:  # pilasters between the window axes
                d = ts[1] - ts[0]
                for q in [ts[0] - d / 2] + [(x + y) / 2 for x, y in zip(ts[:-1], ts[1:])] + [ts[-1] + d / 2]:
                    obox(stone, pos(q), u, n, 0.55, 0.0, 0.35, g + 0.8, top - 0.45)
            Wd = min(w["L"] * 0.45, 6.0)
            zd = top
            _extrude(brick, mid, u, n, [(-Wd / 2, zd), (Wd / 2, zd), (Wd / 2, zd + 2.6), (-Wd / 2, zd + 2.6)], -2.5, 0.05)
            for sg in (-1, 1):  # scrolls over the rest of the LoD2 gable
                R = min(2.2, (w["L"] - Wd) / 2 - 0.2)
                pts = [(sg * Wd / 2, zd)] + [(sg * (Wd / 2 + R * math.cos(math.pi / 2 * k / 6)), zd + R * math.sin(math.pi / 2 * k / 6))
                                            for k in range(7)]
                _extrude(stone, mid, u, n, pts if sg > 0 else pts[::-1], -0.4, 0.08)
            _face_quad(stone, mid, u, 1.6, zd + 0.7, zd + 1.6, 0.2, n)  # "MARSTALL"
            _face_quad(dark, mid, u, 1.3, zd + 0.95, zd + 1.35, 0.32, n)
            obox(stone, mid, u, n, Wd + 0.5, -2.5, 0.35, zd + 2.6, zd + 2.9)
            for sg in (-1, 1):
                obox(stone, mid + u * sg * (Wd / 2 - 0.2), u, n, 0.45, 0.0, 0.3, zd, zd + 2.6)
                obelisk(mid + u * sg * (w["L"] / 2 - 0.3) + n * 0.15, top, 0.9)
                obelisk(mid + u * sg * (Wd / 2 - 0.2) + n * 0.15, zd + 2.9, 0.7)
            arc = [(-1.5, zd + 2.9)] + [(1.5 * math.cos(math.pi * (1 - k / 8)), zd + 2.9 + 1.0 * math.sin(math.pi * k / 8)) for k in range(1, 8)] + [(1.5, zd + 2.9)]
            _extrude(stone, mid, u, n, arc, -0.8, 0.25)
            obelisk(mid, zd + 3.9, 0.6)
            continue
        # dormers on the lower roof slope, every other axis, clear of gables and the centre bay
        for i, t in enumerate(axes(ta, tb)):
            if i % 2 or t < 4.0 or t > Lb - 4.0:
                continue
            p = pos(t) - n * 0.9
            zt = top + 1.9
            obox(slate, p, u, n, 1.4, -1.8, 0.0, top - 0.2, zt)
            _face_quad(stone, p, u, 0.5, top + 0.35, zt - 0.2, 0.12, n)
            _face_quad(glass, p, u, 0.36, top + 0.5, zt - 0.35, 0.24, n)
            a_, b_ = p - u * 0.85 + n * 0.15, p + u * 0.85 + n * 0.15
            back, ap = -n * 1.95, zt + 0.7
            m_ = p + n * 0.15
            _tri(slate, (*a_, zt), (*(a_ + back), zt), (*(m_ + back), ap))
            _tri(slate, (*a_, zt), (*(m_ + back), ap), (*m_, ap))
            _tri(slate, (*b_, zt), (*m_, ap), (*(m_ + back), ap))
            _tri(slate, (*b_, zt), (*(m_ + back), ap), (*(b_ + back), zt))
            _tri(slate, (*a_, zt), (*m_, ap), (*b_, zt))


_BLD = []


def _party_wall(mid, nrm, gap=1.5):
    """True if another OSM building stands right in front of this wall (UTM midpoint, outward normal)."""
    if not _BLD:
        nodes, ways, rels, utm = load_osm()
        polys = []
        for nds, tags in ways.values():
            if "building" in tags:
                c = way_coords(utm, nds)
                if c is not None and len(c) >= 3:
                    polys.append(Polygon(c).buffer(0))
        _BLD.append((shapely.STRtree(polys), polys))
    tree, polys = _BLD[0]
    p = Point(*(np.asarray(mid) + np.asarray(nrm) * gap))
    q = Point(*(np.asarray(mid) - np.asarray(nrm) * 1.0))  # inside this building
    # a building that holds both sides is this landmark itself (its OSM outline can reach a few metres
    # beyond the LoD2 wall, e.g. the market fronts of Rathaus and Stadthaus), not a neighbour
    return any(polys[k].contains(p) and not polys[k].contains(q) for k in tree.query(p))


def _wall_height_at(w, x):
    """Top of a wall (its LoD2 ring) at distance x along it: catches gables and wall dormers."""
    r = w["ring"]
    t = (r[:, :2] - w["a"]) @ w["u"]
    try:
        poly = Polygon(np.c_[t, r[:, 2]]).buffer(0)
        cut = poly.intersection(LineString([(x, r[:, 2].min() - 1), (x, r[:, 2].max() + 1)]))
        return float(cut.bounds[3]) if not cut.is_empty else None
    except Exception:
        return None


def _faces(w, pt, k=0.8):
    """True if wall w looks at the point pt (a front that a detail generator dresses itself); k: cosine of
    the widest angle that still counts."""
    if pt is None:
        return False
    d = np.asarray(pt, dtype=np.float64) - (w["a"] + w["u"] * w["L"] / 2)
    return float(np.dot(d, w["n"])) > k * float(np.linalg.norm(d))


def _on_wall(sh, w, face, x, ww, z, h):
    """True if a window (centre x along wall w, width ww, from z up h) sits on the wall itself and nothing of
    the same building stands in front of it: LoD2 walls are not always rectangles (a lower wing cuts into the
    bottom, a step in the eaves), and a window row laid out from the ground to the eaves would otherwise
    float in the air or in front of a lower roof (Porzellanfabrik Cortendorf, Tobias 15.12.)."""
    try:
        if not face.contains(shapely.box(x - ww / 2, z + h * 0.5, x + ww / 2, z + h)):
            return False
    except Exception:
        return True
    p = w["a"] + w["u"] * x + w["n"] * 0.8
    rz = _roof_z(sh, float(p[0]), float(p[1]))
    return rz is None or rz < z + h * 0.5


def openings(parts, sh, cfg):
    """Window rows on every outer wall: one row per storey from the ground to the eaves line of the wall,
    evenly spaced, round-arched (Italianate / classicist fronts), pointed (neo-gothic) or square, each on a
    light stone surround. cfg: storey height, spacing, shape ("round" / "pointed" / "square"), optional
    `ground` (taller ground-floor openings, e.g. the Landestheater's arcade), `ground_shape` (their shape),
    `pair` (two windows per bay in one surround), `pediment` (small gable over each upper window),
    `bands` (colour of string courses at every storey line), `gable_windows` (a row in the gables and
    wall dormers above the eaves) and window colour."""
    _, glass = parts(cfg.get("glass", "#2c2f36"))
    _, trim = parts(cfg.get("trim", "#ece4d2"))
    _, band = parts(cfg.get("bands") or cfg.get("trim", "#ece4d2"))
    storey, sp = cfg.get("storey", 3.8), cfg.get("spacing", 2.8)
    shape = cfg.get("shape", "square")
    pair = cfg.get("pair", False)

    dz = cfg.get("off", 0.0)  # windows on painted fronts (facade_paint) stand this much further out

    def window(c, u, n, ww, z_w, h, shp, ped=False):
        offs = (-ww * 0.27, ww * 0.27) if pair else (0.0,)
        wi = ww * 0.42 if pair else ww
        if shp == "square":
            _face_quad(trim, c, u, ww / 2 + 0.15, z_w - 0.15, z_w + h + 0.15, 0.12 + dz, n)
            for o in offs:
                _face_quad(glass, c + u * o, u, wi / 2, z_w, z_w + h, 0.22 + dz, n)
        else:
            _arch(trim, c, u, n, ww + 0.3, h + 0.3, z_w - 0.15, 0.12 + dz, pointed=shp == "pointed", k=3)
            for o in offs:
                _arch(glass, c + u * o, u, n, wi, h, z_w, 0.22 + dz, pointed=shp == "pointed", k=3)
        if ped:  # small triangular gable over the window
            o = np.asarray(c) + n * (0.16 + dz)
            a, b = o - u * (ww / 2 + 0.3), o + u * (ww / 2 + 0.3)
            zt = z_w + h + 0.2
            _tri(trim, (*a, zt), (*b, zt), (*o, zt + 0.55))

    for w in _walls(sh):
        if w["L"] < cfg.get("min_len", 4.0) or _faces(w, cfg.get("skip_toward"), cfg.get("skip_cos", 0.8)):
            continue
        # wall against a neighbour: no windows (they would flicker in its wall)
        if any(_party_wall(w["a"] + w["u"] * w["L"] * f, w["n"], gap) for f in (0.2, 0.5, 0.8) for gap in (0.6, 1.5)):
            continue
        r = w["ring"]
        t = (r[:, :2] - w["a"]) @ w["u"]
        top = float(min(r[t < w["L"] * 0.1][:, 2].max(), r[t > w["L"] * 0.9][:, 2].max()))
        face = Polygon(np.c_[t, r[:, 2]]).buffer(0.05)
        g0 = max(w["z0"], sh.ground - 0.5)
        if top - g0 < 2.5 or top < cfg.get("min_top", -1e9):
            continue
        nb = max(1, int(w["L"] // sp))
        z = g0 + 0.9
        row = 0
        rows = 0
        while g0 + 0.9 + rows * storey + storey * 0.55 < top - 0.3:
            rows += 1
        first = max(0, rows - cfg.get("max_rows", rows))  # castles: windows only in the upper storeys
        while z + storey * 0.55 < top - 0.3:
            if row < first:
                z += storey
                row += 1
                continue
            tall = row == 0 and cfg.get("ground")
            h = (storey * 0.72 if tall else storey * 0.5)
            ww = sp * (0.55 if tall else 0.38) * (1.7 if pair and not tall else 1.0)
            z_w = g0 + 0.1 if tall else z
            shp = cfg.get("ground_shape", shape) if tall else shape
            for j in range(nb):
                c = w["a"] + w["u"] * w["L"] * (j + 0.5) / nb
                if _on_wall(sh, w, face, w["L"] * (j + 0.5) / nb, ww, z_w, h):
                    window(c, w["u"], w["n"], ww, z_w, h, shp, cfg.get("pediment") and not tall)
            if cfg.get("bands") and row > 0:  # string course under the row
                _beam(band, w["a"], w["u"], w["n"], 0.0, z - 0.45, w["L"], z - 0.45, 0.22, off=0.14 + dz)
            z += storey
            row += 1
        if cfg.get("gable_windows"):
            # gables / wall dormers above the eaves: a row where the wall stands at least 3.5 m higher
            for j in range(max(1, int(w["L"] // 2.4))):
                x = w["L"] * (j + 0.5) / max(1, int(w["L"] // 2.4))
                hx = _wall_height_at(w, x)
                if hx is None or hx - top < 3.5:
                    continue
                k0 = int(x // sp)  # one window (pair) per bay, in its middle
                xc = w["L"] * (min(k0, nb - 1) + 0.5) / nb
                if abs(x - xc) > 1.2:
                    continue
                zg = top + 0.7
                hg = min(storey * 0.45, hx - zg - 1.2)
                if hg > 0.8:
                    window(w["a"] + w["u"] * xc, w["u"], w["n"], sp * 0.38 * (1.7 if pair else 1.0), zg, hg, "square")


def curtain_wall(parts, sh):
    """Kongresshaus Rosengarten: steel-and-glass front, glazing between slim white mullions."""
    _, glass = parts("#8fa6b4")
    _, white = parts("#f4f5f3")
    for w in _walls(sh):
        if w["L"] < 3.0 or w["z1"] - w["z0"] < 3.0:
            continue
        r = w["ring"]
        t = (r[:, :2] - w["a"]) @ w["u"]
        top = float(min(r[t < w["L"] * 0.1][:, 2].max(), r[t > w["L"] * 0.9][:, 2].max()))
        g0 = max(w["z0"], sh.ground - 0.5)
        _face_quad(glass, w["a"] + w["u"] * w["L"] / 2, w["u"], w["L"] / 2 - 0.3, g0 + 0.3, top - 0.6, 0.12, w["n"])
        for z in np.arange(g0 + 3.4, top - 1.0, 3.4):  # floor bands
            _beam(white, w["a"], w["u"], w["n"], 0.3, z, w["L"] - 0.3, z, 0.35)
        for x in np.arange(0.3, w["L"], 1.6):  # mullions
            _beam(white, w["a"], w["u"], w["n"], x, g0 + 0.3, x, top - 0.6, 0.14)


def dormers(parts, sh, spacing=4.5, own_eaves=False):
    """Schloss Eichhof: gabled dormers along the long eaves of the hip roof. own_eaves (Veste): each wall's
    own eaves line counts, not the lowest roof edge of the building (wings on a slope have lower roofs)."""
    _, wall = parts("wall")
    _, roof = parts("roof")
    _, glass = parts("#2c2f36")
    for w in _walls(sh):
        if own_eaves:
            if w["L"] < 8.0 or w["z1"] - _wall_top(w) > 1.0:  # not gables
                continue
            z = float(_wall_top(w))
            if not len(sh.roof_pts) or sh.top - z < 3.5:  # a roof high enough above this eaves line
                continue
        elif w["L"] < 8.0 or w["z1"] - sh.eave > 1.0:  # eaves walls only, not gables
            continue
        else:
            z = float(w["z1"])
        k = max(1, int((w["L"] - 4.0) // spacing))
        for j in range(k):
            x = 2.0 + (w["L"] - 4.0) * (j + 0.5) / k
            c = w["a"] + w["u"] * x - w["n"] * 0.5
            zt, ap = z + 2.0, z + 2.8
            obox(wall, c, w["u"], w["n"], 1.4, -2.6, 0.0, z - 0.3, zt)
            _face_quad(glass, c, w["u"], 0.4, z + 0.5, zt - 0.2, 0.1, w["n"])
            a, b = c - w["u"] * 0.85 + w["n"] * 0.2, c + w["u"] * 0.85 + w["n"] * 0.2
            back = -w["n"] * 3.0
            top_f, top_b = (*(c + w["n"] * 0.2), ap), (*(c + back), ap)
            _tri(roof, (*a, zt), (*(a + back), zt), top_b)
            _tri(roof, (*a, zt), top_b, top_f)
            _tri(roof, (*b, zt), top_f, top_b)
            _tri(roof, (*b, zt), top_b, (*(b + back), zt))
            _tri(wall, (*a, zt), top_f, (*b, zt))


def oriel_turrets(parts, sh, cfg):
    """Hohes Haus of the Veste (Commons "Veste Coburg - Hohes Haus.jpg", Veste_Coburg_Luftbild-20240811):
    small octagonal oriel turrets corbelled out at the corners of the long eaves, two storeys of stone
    under a steep slate spire with a ball; cfg "mid_toward": also one in the middle of the eaves wall that
    looks at this point (the south front)."""
    _, stone = parts("wall")
    _, slate = parts("#4f535b")
    _, glass = parts("#2c2f36")
    _, gold = parts("#c9a54a")
    cfg = cfg if isinstance(cfg, dict) else {}
    low = sh.wall_pts[sh.wall_pts[:, 2] < sh.eave + 0.5]
    hull = shapely.MultiPoint(low[:, :2]).convex_hull
    rect = np.array(hull.minimum_rotated_rectangle.exterior.coords)[:-1]
    c = rect.mean(axis=0)
    top = sh.eave
    spots = []
    for k in range(4):  # the corners of the main block
        d = rect[k] - c
        spots.append((rect[k] + d / np.linalg.norm(d) * 0.3, d / np.linalg.norm(d)))
    if cfg.get("mid_toward") is not None:
        k = min(range(4), key=lambda k: np.hypot(*((rect[k] + rect[(k + 1) % 4]) / 2 - cfg["mid_toward"])))
        m = (rect[k] + rect[(k + 1) % 4]) / 2
        d = (m - c) / np.linalg.norm(m - c)
        spots.append((m + d * 0.9, d))
    for p, n in spots:
        r = 1.1
        z0, z1 = top - 4.2, top + 1.0
        lathe(stone, p[0], p[1], [(0.3, z0 - 1.1), (r * 0.8, z0 - 0.3), (r, z0)], 8, math.pi / 8)  # corbel
        lathe(stone, p[0], p[1], [(r, z0), (r, z1), (r * 1.12, z1), (r * 1.12, z1 + 0.3)], 8, math.pi / 8)
        for k in range(2):  # a small window in each storey, facing out
            c = p + n * r * 0.93
            u = np.array([-n[1], n[0]])
            _face_quad(glass, c, u, 0.3, z0 + 0.6 + k * 2.3, z0 + 1.6 + k * 2.3, 0.08, n)
        lathe(slate, p[0], p[1], [(r * 1.15, z1 + 0.3), (r * 0.5, z1 + 2.6), (0.0, z1 + 5.2)], 8, math.pi / 8)
        lathe(gold, p[0], p[1], [(0.04, z1 + 5.1), (0.16, z1 + 5.3), (0.0, z1 + 5.5)], 6)


def eave_balustrade(parts, sh, colour):
    """Stone balustrade with a cornice along the eaves of flat or low-pitched classicist roofs
    (Hohenfels, Edinburgh) or the parapets of a neo-gothic castle (Callenberg)."""
    _, col = parts(colour)
    for w in _walls(sh):
        if w["L"] < 4.0 or w["z1"] - w["z0"] < 5.0:
            continue
        r = w["ring"]
        t = (r[:, :2] - w["a"]) @ w["u"]
        top = float(min(r[t < w["L"] * 0.1][:, 2].max(), r[t > w["L"] * 0.9][:, 2].max()))
        if top < sh.eave - 1.0:  # only along the main eaves, not on low annexes
            continue
        a, b = w["a"], w["a"] + w["u"] * w["L"]
        obox(col, (a + b) / 2, w["u"], w["n"], w["L"] + 0.4, -0.1, 0.35, top - 0.35, top)  # cornice
        balustrade(col, a + w["n"] * 0.15, b + w["n"] * 0.15, top, h=0.9, step=0.6)


def round_towers(sh, r_min=1.5, r_max=6.0):
    """Round towers in the LoD2 shell: clusters of at least six short, tall wall facets whose centres
    lie on a circle. Returns (centre, radius, top height) for each."""
    facets = []
    for kind, rings in sh.surfaces:
        r = rings[0]
        if kind != "WallSurface" or len(r) < 3:
            continue
        if np.hypot(*np.ptp(r[:, :2], axis=0)) < 2.6 and np.ptp(r[:, 2]) > 5.0:
            facets.append((r[:, :2].mean(axis=0), float(r[:, 2].max())))
    out = []
    if not facets:
        return out
    C = np.array([f[0] for f in facets])
    comp = list(range(len(facets)))  # connected components of neighbouring facets (< 2.2 m apart)

    def root(k):
        while comp[k] != k:
            comp[k] = comp[comp[k]]
            k = comp[k]
        return k
    for a in range(len(facets)):
        for b in range(a + 1, len(facets)):
            if np.hypot(*(C[a] - C[b])) < 1.7:
                comp[root(a)] = root(b)
    groups = {}
    for k in range(len(facets)):
        groups.setdefault(root(k), []).append(k)
    for grp in groups.values():
        if len(grp) < 6:
            continue
        pts = np.unique(np.round(C[grp], 1), axis=0)
        if len(pts) < 5:
            continue
        for _ in range(4):  # least-squares circle (Kasa fit), dropping facets off the circle
            A = np.c_[2 * pts, np.ones(len(pts))]
            sol = np.linalg.lstsq(A, (pts ** 2).sum(axis=1), rcond=None)[0]
            cen = sol[:2]
            rad = np.hypot(*(pts - cen).T)
            keep = np.abs(rad - np.median(rad)) < 0.4
            if keep.all() or keep.sum() < 6:
                break
            pts = pts[keep]
        if len(pts) < 6 or not (r_min <= rad.mean() <= r_max) or rad.std() > 0.15 * rad.mean():
            continue
        out.append((cen, float(rad.mean()) + 0.15, max(facets[k][1] for k in grp)))
    return out


def tower_crown(parts, sh, style, colour, at=None):
    """Tops for the round towers: "crenel" corbelled parapet with merlons (Falkenegg),
    "dome" small slate dome with a lantern and knob (Naturkundemuseum)."""
    _, col = parts(colour)
    _, slate = parts("#4c4f56")
    _, gold = parts("#c9a54a")
    towers = round_towers(sh)
    if at is not None:  # tower given by hand (centre x, y and radius): top from the walls around it
        x, y, r = at
        d = np.hypot(sh.wall_pts[:, 0] - x, sh.wall_pts[:, 1] - y)
        near = sh.wall_pts[(d > r - 0.8) & (d < r + 0.8)]
        towers = [(np.array([x, y]), r + 0.1, float(near[:, 2].max()))] if len(near) else []
    elif style in ("dome", "belvedere"):
        towers = [t for t in towers if t[1] < 4.0]  # the slim turret, not the wide bay
    for c, r, z in towers:
        if style == "crenel":  # brick shaft raised a storey above the roofs, corbelled stone cornice
            _, brick = parts("wall")
            n = 16
            zt = z + 3.6
            prism(brick, ngon(c[0], c[1], r, n), z - 1.0, zt, cap=False)
            lathe(col, c[0], c[1], [(r, zt - 0.2), (r + 0.25, zt), (r + 0.45, zt + 0.35), (r + 0.45, zt + 1.2),
                                    (r + 0.2, zt + 1.2), (r + 0.2, zt + 0.5), (0.0, zt + 0.5)], n)
            for k in range(n):  # corbels under the cornice
                ang = 2 * math.pi * (k + 0.5) / n
                d = np.array([math.cos(ang), math.sin(ang)])
                obox(col, c + d * (r + 0.1), (-d[1], d[0]), d, 0.25, -0.1, 0.3, zt - 0.6, zt)
        elif style == "belvedere":  # glazed lookout storey with slim mullions under a flat cap (Hofgartenmai_34.jpg)
            _, glass = parts("#46525c")
            _, dark = parts("#55595f")
            n = 12
            lathe(col, c[0], c[1], [(r, z - 0.3), (r + 0.2, z), (r + 0.2, z + 0.25), (r * 0.92, z + 0.25)], n)
            prism(glass, ngon(c[0], c[1], r * 0.92, n), z + 0.25, z + 2.2, cap=False)
            for k in range(n):
                ang = 2 * math.pi * k / n
                d = np.array([math.cos(ang), math.sin(ang)])
                obox(col, c + d * r * 0.93, (-d[1], d[0]), d, 0.18, -0.08, 0.08, z + 0.25, z + 2.2)
            lathe(dark, c[0], c[1], [(r * 0.92, z + 2.2), (r + 0.25, z + 2.25), (r + 0.25, z + 2.55), (r * 0.6, z + 2.8),
                                     (0.0, z + 2.9)], n)
        else:
            lathe(col, c[0], c[1], [(r, z - 0.3), (r + 0.2, z), (r + 0.2, z + 0.3), (r, z + 0.3)], 12)
            lathe(slate, c[0], c[1], [(r, z + 0.3), (r * 0.95, z + 0.3 + r * 0.45), (r * 0.6, z + 0.3 + r * 0.85),
                                      (r * 0.32, z + 0.3 + r * 1.0)], 12)
            zl = z + 0.3 + r * 1.0
            lathe(col, c[0], c[1], [(r * 0.32, zl), (r * 0.32, zl + 0.9), (r * 0.4, zl + 1.0)], 8)
            lathe(slate, c[0], c[1], [(r * 0.4, zl + 1.0), (r * 0.25, zl + 1.5), (0.0, zl + 1.8)], 8)
            lathe(gold, c[0], c[1], [(0.05, zl + 1.75), (0.18, zl + 1.95), (0.0, zl + 2.3)], 6)


def stepped_gables(parts, sh, cfg):
    """Stepped gables (Treppengiebel) on every gable and wall dormer that rises well above its own eaves
    line: blocks whose width follows the LoD2 gable outline, so each step stands out above the roof
    slope, with a stone coping and optional pinnacles on the step ends (Zeughaus, Lutherschule, Albertsplatz,
    Ketschendorf). cfg: trim (coping colour), steps (number of steps), pinnacles, min_rise (m)."""
    _, wall = parts("wall")
    _, trim = parts(cfg.get("trim", "#e3d4b2"))
    n_st = cfg.get("steps", 5)
    for w in _walls(sh):
        r = w["ring"]
        top = _wall_top(w)
        if w["z1"] - top < cfg.get("min_rise", 2.5):
            continue
        t = (r[:, :2] - w["a"]) @ w["u"]
        try:
            poly = Polygon(np.c_[t, r[:, 2]]).buffer(0)
        except Exception:
            continue
        h = (w["z1"] - top) / n_st
        for k in range(n_st):
            zb = top + k * h
            cut = poly.intersection(LineString([(-1.0, zb + 0.05), (w["L"] + 1.0, zb + 0.05)]))
            if cut.is_empty:
                continue
            t0, _, t1, _ = cut.bounds
            if t1 - t0 < 0.6:
                continue
            last = k == n_st - 1
            zt = zb + h + (0.6 if last else 0.0)
            c = w["a"] + w["u"] * (t0 + t1) / 2
            obox(wall, c, w["u"], w["n"], t1 - t0, -0.6, 0.12, zb, zt)
            obox(trim, c, w["u"], w["n"], t1 - t0 + 0.12, -0.66, 0.2, zt, zt + 0.18)
            if cfg.get("pinnacles"):
                ends = [(t0 + t1) / 2] if last else [t0, t1]
                for te in ends:
                    if 0.3 < te < w["L"] - 0.3 or last:
                        p = w["a"] + w["u"] * te
                        pinnacle(trim, p[0], p[1], zt + 0.18, 0.42 if last else 0.32)


def parapet(parts, sh, cfg):
    """Crenellated parapet (merlons on a corbelled stone band) along the flat tops of towers and flat roofs
    (Eckardtsturm, Hexenturm, the round towers of the Hirtenturm and Lichtensteinturm). Every LoD2 wall
    facet with a level top counts, so round towers of short facets get a merlon per facet; walls under the
    eaves of a pitched roof are left out. cfg: colour, optional "at" [(x, y, r), ...] to limit it to towers,
    "min_h" (m above the ground)."""
    _, col = parts(cfg.get("colour", "#c9bfa8"))
    R = sh.roof_pts
    regions = cfg.get("at")
    zmin = sh.ground + cfg.get("min_h", 8.0)
    rounds = [t for t in round_towers(sh) if t[2] > zmin and (not regions or any(
        np.hypot(*(t[0] - (x, y))) < rr for x, y, rr in regions))]
    for c, r, z in rounds:  # round towers: a ring of merlons on a corbelled band
        if not regions and len(R) and ((np.hypot(*(R[:, :2] - c).T) < r * 0.4) & (R[:, 2] > z + 0.8)).any():
            continue  # a pointed roof on the tower, no parapet
        if len(R):  # widen the band over the eaves of a flat tower roof
            d = np.hypot(*(R[:, :2] - c).T)
            eave = R[(d < r + 1.5) & (np.abs(R[:, 2] - z) < 0.8)]
            if len(eave):
                r = max(r, float(np.hypot(*(eave[:, :2] - c).T).max()) - 0.25)
        lathe(col, c[0], c[1], [(r - 0.1, z - 0.55), (r + 0.35, z - 0.3), (r + 0.35, z + 0.4), (r - 0.2, z + 0.4),
                                (r - 0.2, z + 0.1), (0.0, z + 0.1)], 16)
        k = max(6, int(round(2 * math.pi * r / 1.3)))
        for m in range(k):
            ang = 2 * math.pi * m / k
            d = np.array([math.cos(ang), math.sin(ang)])
            obox(col, c + d * (r + 0.07), (-d[1], d[0]), d, min(0.75, 2 * math.pi * r / k * 0.55), -0.27, 0.28, z + 0.4, z + 1.25)
    for kind, rings in sh.surfaces:
        r = rings[0]
        if kind != "WallSurface" or len(r) < 3:
            continue
        z1 = float(r[:, 2].max())
        hi = r[r[:, 2] > z1 - 0.25]
        if len(hi) < 2 or z1 < zmin:
            continue
        i, j = np.unravel_index(np.argmax(np.linalg.norm(hi[:, None, :2] - hi[None, :, :2], axis=2)), (len(hi), len(hi)))
        a, b = hi[i][:2], hi[j][:2]
        L = float(np.linalg.norm(b - a))
        if L < 0.8:
            continue
        mid = (a + b) / 2
        if regions and not any(np.hypot(*(mid - (x, y))) < rr for x, y, rr in regions):
            continue
        if any(np.hypot(*(mid - c)) < r + 1.0 for c, r, _ in rounds):
            continue
        u = (b - a) / L
        n = np.array([u[1], -u[0]])
        if len(R):
            near = R[np.hypot(*(R[:, :2] - mid).T) < 4.0]
            if len(near):
                if not regions and (near[:, 2] > z1 + 0.8).any():
                    continue  # eaves of a pitched roof
                if np.dot(near[:, :2].mean(axis=0) - mid, n) > 0:
                    n = -n
        elif regions:
            x, y, _ = next((x, y, rr) for x, y, rr in regions if np.hypot(*(mid - (x, y))) < rr)
            if np.dot(mid - (x, y), n) < 0:
                n = -n
        c = mid
        obox(col, c, u, n, L + 0.25, -0.1, 0.35, z1 - 0.55, z1 + 0.15)  # corbelled band
        k = max(1, int(round(L / 1.3)))
        for m in range(k):
            p = a + u * L * (m + 0.5) / k
            obox(col, p, u, n, min(0.75, L / k * 0.55), -0.2, 0.35, z1 + 0.15, z1 + 1.05)
        obox(col, c, u, n, L + 0.25, -0.2, 0.35, z1 + 0.15, z1 + 0.4)  # low wall between the merlons


def zwerchhaus(parts, sh, spacing=10.0):
    """Fürstenbau of the Veste (Veste.jpg): Renaissance wall dormers (Zwerchhäuser) rising from the
    eaves of the long walls, each a storey high with a stepped gable, pinnacles on the steps and a
    small slate roof running back into the main roof; windows in the dormer storey."""
    _, wall = parts("wall")
    _, roof = parts("roof")
    _, glass = parts("#2c2f36")
    R = sh.roof_pts
    cand = []
    for w in _walls(sh):
        if w["L"] < 7.0 or w["z1"] - w["z0"] < 6.0 or w["z1"] < sh.ground + 10.0 or not len(R):
            continue
        z = float(w["z1"])
        m = w["a"] + w["u"] * w["L"] / 2
        d = R[:, :2] - m
        eave = (np.hypot(*d.T) < w["L"] / 2 + 1.0) & (np.abs(R[:, 2] - z) < 0.6)
        inward = (d @ -w["n"] > 1.5) & (d @ -w["n"] < 10.0) & (np.abs(d @ w["u"]) < w["L"] / 2 + 1.0) & (R[:, 2] > z + 1.0)
        if not eave.any() or not inward.any():  # not the eaves of a pitched roof
            continue
        cand.append(w)
    zmax = max((w["z1"] for w in cand), default=0.0)
    for w in cand:
        z = float(w["z1"])
        if z < zmax - 4.0:  # only the main eaves, not lower annexes
            continue
        k = max(1, int(w["L"] // spacing))
        for j in range(k):
            x = w["L"] * (j + 0.5) / k
            c = w["a"] + w["u"] * x
            W, H, D = min(4.4, w["L"] * 0.6), 3.2, 4.0
            obox(wall, c, w["u"], w["n"], W, -D, 0.05, z - 0.5, z + H)
            for st in range(3):  # stepped gable
                ws = W * (1 - (st + 1) / 4)
                z0 = z + H + st * 0.9
                obox(wall, c, w["u"], w["n"], ws, -0.5, 0.05, z0, z0 + 0.9)
                for sg in (-1, 1):
                    q = c + w["u"] * sg * ws / 2 + w["n"] * 0.0
                    pinnacle(wall, q[0], q[1], z0, 0.35)
            pinnacle(wall, c[0], c[1], z + H + 2.7, 0.45)
            for sg in (-1, 1):  # windows
                _face_quad(glass, c + w["u"] * sg * 1.0, w["u"], 0.45, z + 0.4, z + 2.2, 0.14, w["n"])
            # small saddle roof back into the main roof
            a = c - w["u"] * W / 2 - w["n"] * 0.5
            b = c + w["u"] * W / 2 - w["n"] * 0.5
            back = -w["n"] * (D - 0.5)
            ap = z + H + 2.0
            m = c - w["n"] * 0.5
            _tri(roof, (*a, z + H), (*(a + back), z + H), (*(m + back), ap))
            _tri(roof, (*a, z + H), (*(m + back), ap), (*m, ap))
            _tri(roof, (*b, z + H), (*m, ap), (*(m + back), ap))
            _tri(roof, (*b, z + H), (*(m + back), ap), (*(b + back), z + H))


def classic_front(parts, sh, front_pt, colour):
    """Landestheater (LandestheaterCO.jpg): on the front towards the Schlossplatz a rusticated ground
    floor with a row of deep round-arched portals and a flight of steps, cornices between the floors,
    pilasters, and a moulded pediment along the front gable with an acroterion."""
    _, stone = parts(colour)
    _, dark = parts("#2a2b2f")
    a, b, u, nrm = shell_front(sh, toward=front_pt)
    L = float(np.linalg.norm(b - a))
    off = float(np.max((sh.wall_pts[:, :2] - a) @ nrm))
    a, b = a + nrm * off, b + nrm * off
    mid = (a + b) / 2
    g = sh.ground
    near = sh.wall_pts[np.abs((sh.wall_pts[:, :2] - a) @ nrm) < 0.8]
    top = float(near[:, 2].max()) if len(near) else sh.top
    eave = float(np.median(near[:, 2][near[:, 2] < top - 3])) if (near[:, 2] < top - 3).any() else sh.eave
    for z in (g + 5.0, g + 10.2, eave):  # cornices
        obox(stone, mid, u, nrm, L + 0.6, -0.1, 0.45, z - 0.35, z)
    for k in range(9):  # pilasters
        q = a + u * (L * k / 8)
        obox(stone, q, u, nrm, 0.6, 0.0, 0.25, g + 5.0, eave - 0.35)
    nb = 7
    for k in range(nb):  # arcade portals
        q = a + u * (L * (k + 0.5) / nb)
        _arch(dark, q, u, nrm, L / nb * 0.6, 4.2, g + 0.4, 0.4, pointed=False, k=4)
    for st in range(3):  # steps
        obox(stone, mid, u, nrm, L * 0.8, 0.0, 1.6 - st * 0.5, g - 0.6, g + 0.15 * (st + 1))
    # pediment cornice along the gable above the eaves
    gab = near[near[:, 2] > eave + 0.5]
    if len(gab):
        apex = gab[np.argmax(gab[:, 2])]
        ap = np.array(apex[:2]) + nrm * 0.0
        pa = (a + nrm * 0.0, eave)
        for end in (a, b):
            p0, p1 = np.array([*end, eave]), np.array([*ap, apex[2]])
            _limb(stone, p0 + [*(nrm * 0.25), 0.15], p1 + [*(nrm * 0.25), 0.15], 0.3, 0.3, 4)
        lathe(stone, ap[0] + nrm[0] * 0.2, ap[1] + nrm[1] * 0.2, [(0.5, apex[2]), (0.35, apex[2] + 0.8), (0.0, apex[2] + 1.2)], 4)


def _arc_band(out, c, r, a0, a1, z0, z1, step=math.radians(4)):
    """Vertical band on a circle (centre c, radius r) from angle a0 to a1, facing out."""
    n = max(1, int(math.ceil((a1 - a0) / step)))
    for k in range(n):
        t0, t1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        p0 = (c[0] + r * math.cos(t0), c[1] + r * math.sin(t0))
        p1 = (c[0] + r * math.cos(t1), c[1] + r * math.sin(t1))
        _tri(out, (*p0, z0), (*p1, z0), (*p1, z1))
        _tri(out, (*p0, z0), (*p1, z1), (*p0, z1))


def _sector(out, c, r0, r1, a0, a1, z0, z1, step=math.radians(4)):
    """Closed block shaped like a slice of a ring (top, outer and inner face, both ends)."""
    n = max(1, int(math.ceil((a1 - a0) / step)))
    ang = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    pt = lambda r, t: (c[0] + r * math.cos(t), c[1] + r * math.sin(t))
    for t0, t1 in zip(ang[:-1], ang[1:]):
        o0, o1, i0, i1 = pt(r1, t0), pt(r1, t1), pt(r0, t0), pt(r0, t1)
        _tri(out, (*o0, z0), (*o1, z0), (*o1, z1))
        _tri(out, (*o0, z0), (*o1, z1), (*o0, z1))
        _tri(out, (*i1, z0), (*i0, z0), (*i0, z1))
        _tri(out, (*i1, z0), (*i0, z1), (*i1, z1))
        _tri(out, (*i0, z1), (*o0, z1), (*o1, z1))
        _tri(out, (*i0, z1), (*o1, z1), (*i1, z1))
    for t, flip in ((a0, False), (a1, True)):
        a, b = pt(r0, t), pt(r1, t)
        if flip:
            a, b = b, a
        _tri(out, (*a, z0), (*a, z1), (*b, z1))
        _tri(out, (*a, z0), (*b, z1), (*b, z0))


def drum(parts, sh, cfg):
    """Round building wrapped in vertical slats (Globe Coburg): slats on a frame in front of the wall,
    thin ring bands, a glazed sector above the entrance and a curved entrance block. Centre and radius
    are fitted to the LoD2 drum (the OSM outline is a few metres off)."""
    _, slat = parts(cfg["slat"])
    _, glass = parts(cfg["glass"])
    _, portal = parts(cfg["portal"])
    _, dark = parts("#3a4048")
    top = sh.top
    pts = sh.wall_pts[sh.wall_pts[:, 2] > top - 0.3][:, :2]
    m = pts.mean(axis=0)
    d = np.hypot(*(pts - m).T)
    pts = pts[d > 0.6 * d.max()]  # the outer wall, not the ring roof around the open middle
    A = np.c_[2 * pts, np.ones(len(pts))]
    sol = np.linalg.lstsq(A, (pts ** 2).sum(axis=1), rcond=None)[0]
    c = sol[:2]
    R = float(math.sqrt(sol[2] + c @ c))
    g = sh.ground
    fx, fy = cfg["front"]
    af = math.atan2(fy - c[1], fx - c[0])
    ph = math.radians(cfg["portal_half"])
    pz = g + cfg["portal_h"]
    # entrance block (covers the LoD2 one), doors either side of the closed middle with the name
    _sector(portal, c, R - 0.3, R + cfg["portal_depth"] + 0.15, af - ph - 0.01, af + ph + 0.01, g - 0.3, pz + 0.12)
    ro = R + cfg["portal_depth"] + 0.27
    for s0, s1 in ((-0.85, -0.25), (0.25, 0.85)):
        _arc_band(glass, c, ro, af + ph * s0, af + ph * s1, g + 0.05, g + 4.2)
    _arc_band(dark, c, ro + 0.01, af - ph * 0.17, af + ph * 0.17, g + 2.4, g + 2.8)  # lettering
    # glazed foyer behind the slats, above the entrance
    gh = math.radians(cfg["glass_half"])
    _arc_band(glass, c, R + 0.12, af - gh, af + gh, pz + 0.2, top - 0.7)
    # ring bands of the steel frame
    for h in cfg["bands"]:
        lathe(slat, c[0], c[1], [(R + 0.25, g + h - 0.08), (R + 0.95, g + h - 0.08), (R + 0.95, g + h + 0.08), (R + 0.25, g + h + 0.08)], 72)
    # slats: about one per metre, standing a little above the roof edge
    n = int(round(2 * math.pi * (R + 0.6) / 1.0))
    for k in range(n):
        t = 2 * math.pi * k / n
        u = np.array([-math.sin(t), math.cos(t)])
        v = np.array([math.cos(t), math.sin(t)])
        off = abs((t - af + math.pi) % (2 * math.pi) - math.pi)
        z0 = pz + 0.12 if off < ph + 0.02 else g + 0.3
        obox(slat, c, u, v, 0.18, R + 0.45, R + 0.85, z0, top + 0.45)


# --------------------------------------------------------------------------- painted fronts, dormers, pediments
PAINT_OFF = (0.12, 0.2, 0.26)  # in front of the wall: colour field / centre section / strips and lisenes;
                               # windows on painted fronts use openings "off" 0.22 so they stay in front


def _outer_walls(sh, min_len=4.0):
    """Walls that face the street: long enough and not against a neighbour (the test openings uses)."""
    out = []
    for w in _walls(sh):
        if w["L"] < min_len:
            continue
        if any(_party_wall(w["a"] + w["u"] * w["L"] * f, w["n"], gap) for f in (0.2, 0.5, 0.8) for gap in (0.6, 1.5)):
            continue
        out.append(w)
    return out


def _front_wall(walls, toward, min_len=6.0):
    """The wall of `walls` that looks at the point `toward` and lies closest to it."""
    best = None
    for w in walls:
        if w["L"] < min_len:
            continue
        mid = w["a"] + w["u"] * w["L"] / 2
        d = np.asarray(toward, dtype=np.float64) - mid
        dist = float(np.linalg.norm(d))
        if np.dot(d, w["n"]) < 0.5 * dist:
            continue
        if best is None or dist < best[0]:
            best = (dist, w)
    return best[1] if best else None


def facade_paint(parts, sh, cfg):
    """Painted and stone-dressed fronts as flat layers in front of the LoD2 walls: a plinth or ground-floor
    band, a coloured field above it, lighter pilaster strips between the window bays (the bays openings
    uses), corner lisenes, a cornice under the eaves and a differently coloured centre section on the main
    front. cfg: "spacing" (bay width, as in openings), "plinth" (colour, height), "field", "pilasters",
    "corners", "cornice" (colours), "centre" (point the front looks at, width as a share of it, colour)."""
    sp = cfg.get("spacing", 3.0)
    f0, f1, f2 = PAINT_OFF
    walls = [w for w in _outer_walls(sh, cfg.get("min_len", 4.0)) if not _faces(w, cfg.get("skip_toward"))]
    centre = None
    if cfg.get("centre"):
        pt, frac, colour = cfg["centre"]
        fw = _front_wall(walls, pt)
        if fw is not None:
            centre = (fw, frac, colour)
    for w in walls:
        top = _wall_top(w)
        g0 = max(w["z0"], sh.ground - 0.5)
        if top - g0 < 2.5:
            continue
        mid = w["a"] + w["u"] * w["L"] / 2
        zp = g0
        if cfg.get("plinth"):
            col, h = cfg["plinth"]
            _, pc = parts(col)
            zp = min(g0 + h, top - 0.5)
            _face_quad(pc, mid, w["u"], w["L"] / 2, w["z0"] - 0.3, zp, f0, w["n"])
        if cfg.get("field"):
            _, fc = parts(cfg["field"])
            _face_quad(fc, mid, w["u"], w["L"] / 2, zp, top, f0, w["n"])
        if centre is not None and w is centre[0]:
            _, cc = parts(centre[2])
            _face_quad(cc, mid, w["u"], w["L"] * centre[1] / 2, zp, top, f1, w["n"])
        nb = max(1, int(w["L"] // sp))
        if cfg.get("pilasters"):
            _, pc = parts(cfg["pilasters"])
            for k in range(1, nb):
                _face_quad(pc, w["a"] + w["u"] * w["L"] * k / nb, w["u"], 0.4, zp, top, f2, w["n"])
        if cfg.get("corners"):
            _, kc = parts(cfg["corners"])
            for x in (0.35, w["L"] - 0.35):
                _face_quad(kc, w["a"] + w["u"] * x, w["u"], 0.35, w["z0"] - 0.3, top, f2, w["n"])
        if cfg.get("cornice"):
            _, cc = parts(cfg["cornice"])
            obox(cc, mid, w["u"], w["n"], w["L"] + 0.3, -0.1, 0.45, top - 0.5, top)


def _roof_z(sh, x, y):
    """Height of the LoD2 roof over (x, y): the highest roof face there, None beside the roof."""
    if not hasattr(sh, "_roofs"):
        sh._roofs = []
        for kind, rings in sh.surfaces:
            r = rings[0]
            if kind != "RoofSurface" or len(r) < 3:
                continue
            poly = Polygon(r[:, :2]).buffer(0)
            if poly.area < 0.5:
                continue
            coef = np.linalg.lstsq(np.c_[r[:, 0], r[:, 1], np.ones(len(r))], r[:, 2], rcond=None)[0]
            sh._roofs.append((poly, coef))
    p = Point(x, y)
    zs = [c[0] * x + c[1] * y + c[2] for poly, c in sh._roofs if poly.contains(p)]
    return max(zs) if zs else None


def roof_dormer(parts, sh, w, x, setback, W=1.6, H=1.9, cap="gable", wall_col="wall", roof_col="roof",
                trim=None, glass="#2c2f36"):
    """Dormer on the roof above wall w, x along it, its front `setback` m behind the wall line, reaching back
    until it meets the roof: cheeks and front in the wall colour, a window (in a light frame if `trim`),
    cap "gable" (saddle roof with a little gable), "hip" (low hipped cap, the segment-headed dormers of the
    Rathaus) or "oculus" (small round window under a hipped cap)."""
    u, n = w["u"], w["n"]
    p = w["a"] + u * x - n * setback
    z = _roof_z(sh, *p)
    if z is None:
        return
    zb = _roof_z(sh, *(p - n * 1.0))
    slope = max(0.35, (zb - z) if zb is not None else 1.0)
    D = min(8.0, (H + 0.4) / slope + 0.5)  # deep enough to end inside the roof
    _, wc = parts(wall_col)
    _, rc = parts(roof_col)
    _, gc = parts(glass)
    obox(wc, p, u, n, W, -D, 0.0, z - 0.4, z + H)
    if cap == "oculus":
        zc, rr = z + H * 0.5, min(W, H) * 0.3
        if trim:
            _, tc = parts(trim)
            ring = [(*(p + n * 0.08 + u * rr * 1.35 * math.cos(t)), zc + rr * 1.35 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)[:-1]]
            for j in range(10):
                _tri(tc, (*(p + n * 0.08), zc), ring[j], ring[(j + 1) % 10])
        ring = [(*(p + n * 0.16 + u * rr * math.cos(t)), zc + rr * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)[:-1]]
        for j in range(10):
            _tri(gc, (*(p + n * 0.16), zc), ring[j], ring[(j + 1) % 10])
    else:
        if trim:
            _, tc = parts(trim)
            _face_quad(tc, p, u, W * 0.32 + 0.12, z + 0.25, z + H - 0.15, 0.08, n)
        _face_quad(gc, p, u, W * 0.32, z + 0.35, z + H - 0.25, 0.16, n)
    ov = 0.15
    a, b = p - u * (W / 2 + ov) + n * ov, p + u * (W / 2 + ov) + n * ov
    back = -n * (D + ov)
    zt = z + H
    ap = zt + (W * 0.45 if cap == "gable" else W * 0.3)
    m_f = p + n * ov if cap == "gable" else p - n * min(0.5, D / 3)
    top_f, top_b = (*m_f, ap), (*(p + back), ap)
    _tri(rc, (*a, zt), (*(a + back), zt), top_b)
    _tri(rc, (*a, zt), top_b, top_f)
    _tri(rc, (*b, zt), top_f, top_b)
    _tri(rc, (*b, zt), top_b, (*(b + back), zt))
    if cap == "gable":
        _tri(wc, (*a, zt), top_f, (*b, zt))
    else:  # hipped front
        _tri(rc, (*a, zt), (*b, zt), top_f)


def _pediment(face, trim, roof, o, u, n, W, zb, H, back=5.0):
    """Triangular pediment standing on a front at the base height zb (o: middle of its base on the wall
    face, u along the front, n outward): face, a moulded cornice along the base and the raking edges, and
    two roof planes running back into the main roof."""
    pl, pr, top = o - u * W / 2, o + u * W / 2, (*o, zb + H)
    _tri(face, (*pl, zb), (*pr, zb), top)
    _tri(face, (*pr, zb), (*pl, zb), top)
    obox(trim, o, u, n, W + 0.5, -0.2, 0.4, zb - 0.4, zb)
    for end in (pl, pr):
        out_dir = (end - o) / max(np.linalg.norm(end - o), 1e-6)
        _limb(trim, [*(end + n * 0.2 + out_dir * 0.25), zb], [*(o + n * 0.2), zb + H + 0.15], 0.24, 0.24, 4)
    ob = o - n * back
    for p0 in (pl, pr):
        q0 = p0 - n * back
        _tri(roof, (*(p0 + n * 0.25), zb), top, (*ob, zb + H))
        _tri(roof, (*(p0 + n * 0.25), zb), (*ob, zb + H), (*q0, zb))
        _tri(roof, (*ob, zb + H), top, (*(p0 + n * 0.25), zb))
        _tri(roof, (*q0, zb), (*ob, zb + H), (*(p0 + n * 0.25), zb))


def _balcony(stone, iron, o, u, n, W, D, z, consoles=4):
    """Stone balcony slab on consoles at height z in front of a wall (o on the wall face), iron railing."""
    obox(stone, o, u, n, W, 0.0, D, z - 0.3, z)
    for k in range(consoles):
        q = o + u * W * ((k + 0.5) / consoles - 0.5)
        obox(stone, q, u, n, 0.3, 0.0, D * 0.8, z - 0.9, z - 0.3)
    c0, c1 = o - u * W / 2 + n * (D - 0.1), o + u * W / 2 + n * (D - 0.1)
    for p0, p1 in ((o - u * W / 2, c0), (c0, c1), (c1, o + u * W / 2)):
        balustrade(iron, p0, p1, z, h=1.0, step=0.45)


def _merged_front(sh, toward, walls=None):
    """The front looking at `toward` as one line over all wall rings in its plane (LoD2 often splits a front
    at gables and pilasters): start point, unit u along it, outward n, length, ground and eaves."""
    walls = walls if walls is not None else _outer_walls(sh, 2.0)
    fw = _front_wall(walls, toward, min_len=2.0)
    if fw is None:
        return None
    nf = fw["n"]
    ref = fw["a"]
    sel = [w for w in walls if np.dot(w["n"], nf) > 0.95 and abs(np.dot(w["a"] - ref, nf)) < 1.5 and w["z0"] < sh.ground + 3.0]
    u = fw["u"]
    ts = [t for w in sel for t in (np.dot(w["a"] - ref, u), np.dot(w["a"] + w["u"] * w["L"] - ref, u))]
    t0, t1 = min(ts), max(ts)
    plane = max(np.dot(w["a"] - ref, nf) for w in sel)
    a = ref + u * t0 + nf * plane
    top = float(np.median([_wall_top(w) for w in sel]))
    return {"a": a, "u": u, "n": nf, "L": t1 - t0, "g": sh.ground, "top": top, "walls": sel}


def _pilasters(sh, f, depth=0.3):
    """Pilasters or lisenes that the LoD2 model has on a merged front f: vertical strips of wall standing
    at least `depth` m out of it. [(start, end along the front, how far out)] sorted along the front."""
    P = sh.wall_pts
    off = (P[:, :2] - f["a"]) @ f["n"]
    t = (P[:, :2] - f["a"]) @ f["u"]
    sel = (off > depth) & (off < 2.0) & (t > 0.3) & (t < f["L"] - 0.3) & (P[:, 2] > f["g"] + 5.0)
    ts = np.sort(np.unique(np.round(t[sel], 2)))
    out = []
    k = 0
    while k + 1 < len(ts):
        if ts[k + 1] - ts[k] < 1.2:  # the two edges of one pilaster
            m = sel & (np.abs(t - ts[k]) < 0.05)
            out.append((float(ts[k]), float(ts[k + 1]), float(off[m].max())))
            k += 2
        else:
            k += 1
    return out


def front_windows(parts, f, axes, rows, trim="#ece4d2", glass="#2c2f36", off=0.22, skip=()):
    """Window rows on a merged front f (see _merged_front), `axes` evenly spaced bays. rows: dicts with
    z (sill above the ground), h, w (width), shape ("square" / "round" / "seg"), hood (None, "cornice",
    "tri", "seg": straight, triangular or segmental hood over the window) and optional "only" (bays)."""
    _, tc = parts(trim)
    _, gc = parts(glass)
    u, n = f["u"], f["n"]
    xs = list(axes) if isinstance(axes, (list, tuple)) else [f["L"] * (j + 0.5) / axes for j in range(axes)]
    for r in rows:
        for j, x in enumerate(xs):
            if j in skip or (r.get("only") is not None and j not in r["only"]):
                continue
            c = f["a"] + u * x
            z0, h, ww = f["g"] + r["z"], r["h"], r["w"]
            if r.get("shape", "square") == "square":
                _face_quad(tc, c, u, ww / 2 + 0.16, z0 - 0.16, z0 + h + 0.16, off, n)
                _face_quad(gc, c, u, ww / 2, z0, z0 + h, off + 0.1, n)
            else:
                _arch(tc, c, u, n, ww + 0.32, h + 0.32, z0 - 0.16, off, pointed=False, k=3)
                _arch(gc, c, u, n, ww, h, z0, off + 0.1, pointed=False, k=3)
            hood = r.get("hood")
            o = np.asarray(c) + n * (off + 0.04)
            zt = z0 + h + 0.25
            if hood == "cornice":
                obox(tc, o, u, n, ww + 0.6, 0.0, 0.25, zt, zt + 0.2)
            elif hood == "tri":
                obox(tc, o, u, n, ww + 0.6, 0.0, 0.25, zt, zt + 0.15)
                _tri(tc, (*(o + n * 0.25 - u * (ww / 2 + 0.3)), zt + 0.15), (*(o + n * 0.25 + u * (ww / 2 + 0.3)), zt + 0.15), (*(o + n * 0.25), zt + 0.75))
            elif hood == "seg":
                obox(tc, o, u, n, ww + 0.6, 0.0, 0.25, zt, zt + 0.15)
                pts = [(*(o + n * 0.25 + u * (ww / 2 + 0.3) * math.cos(t)), zt + 0.15 + 0.45 * math.sin(t)) for t in np.linspace(0, math.pi, 7)]
                for k in range(6):
                    _tri(tc, (*(o + n * 0.25), zt + 0.15), pts[k], pts[k + 1])


def details_rathaus_front(fp, sh, parts):
    """Rathaus market front after the 1750 Rococo remodelling (Coburg-Rathaus-2020.jpg, Tobias' photos 13.12.):
    grey ground floor with round-arched windows, above it twelve window axes on a white front with light
    blue fields and white pilasters, the four middle axes in yellow under the pediment, gilded cornice;
    balcony on four red columns over the main door; dormers in two rows (windows below, oculi above);
    the octagonal turret under the lantern clad in slate."""
    f = _merged_front(sh, MARKT)
    if f is None:
        return
    a, u, n, L, g, top = f["a"], f["u"], f["n"], f["L"], f["g"], f["top"]
    f0, f1, f2 = PAINT_OFF
    mid = a + u * L / 2
    _, grey = parts("#a9acaf")
    _, blue = parts("#b8cbee")
    _, white = parts("#f4f2ee")
    _, yellow = parts("#eed98a")
    _, gold = parts("#d8b75c")
    _, red = parts("#b8533a")
    _, iron = parts("#2b2c30")
    _, stone = parts("#d9d6cf")
    zg = g + 4.6  # top of the grey ground floor
    _face_quad(grey, mid, u, L / 2, g - 0.3, zg, f0, n)
    _face_quad(blue, mid, u, L / 2, zg, top, f0, n)
    # the risalit's four pilasters stand out of the LoD2 front (about 0.55 m): the yellow centre between
    # the outer two, its four windows in the three fields between them, four axes on each wing
    pil = _pilasters(sh, f)
    if len(pil) == 4:
        r0, r1 = pil[0][0], pil[-1][1]
        f_mid = [(pil[k][1] + pil[k + 1][0]) / 2 for k in range(3)]
        w_mid = pil[1][1], pil[2][0]
        xs = ([r0 * (j + 0.5) / 4 for j in range(4)] + [f_mid[0], w_mid[0] + (w_mid[1] - w_mid[0]) * 0.27,
              w_mid[0] + (w_mid[1] - w_mid[0]) * 0.73, f_mid[2]] + [r1 + (L - r1) * (j + 0.5) / 4 for j in range(4)])
        for x0, x1, d in pil:
            _face_quad(grey, a + u * (x0 + x1) / 2, u, (x1 - x0) / 2 + 0.02, zg, top, d + 0.12, n)
    else:
        r0, r1 = L * 4 / 12, L * 8 / 12
        xs = [L * (j + 0.5) / 12 for j in range(12)]
    bay = L / 12
    _face_quad(yellow, a + u * (r0 + r1) / 2, u, (r1 - r0) / 2, zg, top, f1, n)
    for k in range(5):  # white pilasters on the wings, between the window axes
        for x in (r0 * k / 4, r1 + (L - r1) * k / 4):
            _face_quad(white, a + u * x, u, 0.4, zg, top, f2, n)
    axes = xs
    obox(gold, mid, u, n, L + 0.3, -0.1, 0.4, top - 0.6, top)  # gilded cornice
    obox(stone, mid, u, n, L + 0.3, -0.1, 0.35, zg - 0.25, zg + 0.1)  # cornice over the ground floor
    rows = [{"z": 5.3, "h": 2.3, "w": 1.35, "hood": "cornice"},
            {"z": 9.5, "h": 2.3, "w": 1.35, "hood": "seg"},
            {"z": 13.5, "h": 2.0, "w": 1.35, "hood": "cornice"},
            {"z": 0.6, "h": 3.0, "w": 1.9, "shape": "round", "only": [1, 2, 4, 7, 9, 10, 11]},
            {"z": 0.2, "h": 3.4, "w": 1.6, "shape": "round", "only": [0]}]
    front_windows(parts, f, axes, rows, trim="#f1ead2")
    # main door between the columns
    _, door = parts("#5a3a2a")
    _arch(stone, mid, u, n, 2.3, 3.9, g, f2 + 0.05, pointed=False, k=3)
    _arch(door, mid, u, n, 1.8, 3.5, g, f2 + 0.12, pointed=False, k=3)
    # balcony on four red columns (Tuscan, red sandstone) over the main door
    D = 2.2
    zb = g + 4.9
    for s in (-1.5, -0.5, 0.5, 1.5):
        q = mid + u * s * bay * 0.95 + n * (D - 0.35)
        lathe(red, q[0], q[1], [(0.34, g), (0.28, g + 0.35), (0.24, zb - 0.6), (0.34, zb - 0.3), (0.34, zb)], 8)
        q2 = mid + u * s * bay * 0.95 + n * 0.25
        obox(red, q2, u, n, 0.55, 0.0, 0.2, g, zb - 0.3)  # pilaster behind
    _balcony(stone, iron, mid + n * f2, u, n, r1 - r0 + 0.4, D, zb, consoles=0)
    obox(red, mid, u, n, r1 - r0 + 0.4, 0.0, D, zb - 0.6, zb - 0.3)  # architrave over the columns
    # dormers: four with segmental heads beside the pediment, four oculi above
    wf = {"a": a, "u": u, "n": n, "L": L}
    for x in (0.09, 0.23, 0.77, 0.91):
        roof_dormer(parts, sh, wf, L * x, 1.6, W=1.7, H=2.1, cap="hip", wall_col="#f1efe9", roof_col="roof", trim="#f4f2ee")
    for x in (0.2, 0.4, 0.6, 0.8):
        roof_dormer(parts, sh, wf, L * x, 7.0, W=1.2, H=1.2, cap="hip", wall_col="#f1efe9", roof_col="roof")
    # side walls: a row of dormers each
    for w in _outer_walls(sh, 10.0):
        if np.dot(w["n"], n) > 0.5 or np.dot(w["n"], n) < -0.5:
            continue
        k = max(1, int((w["L"] - 3.0) // 4.5))
        for j in range(k):
            roof_dormer(parts, sh, w, 1.5 + (w["L"] - 3.0) * (j + 0.5) / k, 1.6, W=1.6, H=2.0, cap="hip",
                        wall_col="#f1efe9", roof_col="roof", trim="#f4f2ee")
    # slate cladding of the turret body under the lantern
    _, slate = parts(SLATE)
    top_pts = sh.roof_pts[sh.roof_pts[:, 2] > sh.top - 0.5]
    cx, cy = top_pts[:, 0].mean(), top_pts[:, 1].mean()
    d = np.hypot(sh.wall_pts[:, 0] - cx, sh.wall_pts[:, 1] - cy)
    body = sh.wall_pts[(d < 3.0) & (sh.wall_pts[:, 2] > top + 3.0)]
    if len(body) >= 4:
        r = float(np.hypot(body[:, 0] - cx, body[:, 1] - cy).max()) + 0.12
        prism(slate, ngon(cx, cy, r / math.cos(math.pi / 8), 8, math.pi / 8), float(body[:, 2].min()) - 0.3, sh.top - 0.05, cap=False)


def details_edinburgh(fp, sh, parts):
    """Palais Edinburgh (Edinburgh-Palais.jpg): Schlossplatz front of seven axes, rusticated corner lisenes,
    string courses, ground-floor windows under straight hoods, the piano nobile with segmental hoods and
    a balcony on consoles over the three middle axes, the top floor with straight hoods, a heavy cornice,
    and a Baroque-style attic aedicula with two windows over the middle."""
    f = _merged_front(sh, (640262.0, 5569267.0))
    if f is None:
        return
    a, u, n, L, g, top = f["a"], f["u"], f["n"], f["L"], f["g"], f["top"]
    mid = a + u * L / 2
    _, stone = parts("#e6dcc6")
    _, iron = parts("#2b2c30")
    _, wall = parts("wall")
    _, roof = parts("roof")
    _, glass = parts("#2c2f36")
    f0, f1, f2 = PAINT_OFF
    axes = 7
    bay = L / axes
    rows = [{"z": 1.1, "h": 2.3, "w": bay * 0.48, "hood": "cornice"},
            {"z": 5.4, "h": 2.6, "w": bay * 0.48, "hood": "seg"},
            {"z": 9.6, "h": 2.0, "w": bay * 0.48, "hood": "cornice"}]
    front_windows(parts, f, axes, rows, trim="#efe8d6")
    for z in (g + 4.7, g + 9.0):
        obox(stone, mid, u, n, L + 0.3, -0.1, 0.35, z - 0.3, z)
    obox(stone, mid, u, n, L + 0.5, -0.1, 0.6, top - 0.8, top)  # main cornice
    for x in (0.4, L - 0.4, bay * 2, bay * 5):  # corner lisenes and the pilasters of the middle
        _face_quad(stone, a + u * x, u, 0.4, g - 0.3, top - 0.8, f2, n)
    _balcony(stone, iron, mid + n * 0.1, u, n, bay * 3.0, 1.0, g + 5.1)
    # attic aedicula: two windows, a curved gable, on the front of the roof over the middle
    Wa, Ha = bay * 2.2, 3.0
    obox(wall, mid - n * 0.2, u, n, Wa, -3.5, 0.0, top - 0.3, top + Ha)
    for s in (-1, 1):
        _face_quad(stone, mid - n * 0.2 + u * s * (Wa / 2 - 0.25), u, 0.25, top, top + Ha, 0.1, n)
        c = mid - n * 0.2 + u * s * Wa * 0.2
        _face_quad(stone, c, u, 0.5, top + 0.4, top + 2.3, 0.08, n)
        _face_quad(glass, c, u, 0.36, top + 0.5, top + 2.2, 0.16, n)
    _pediment(wall, stone, roof, mid - n * 0.2, u, n, Wa + 0.3, top + Ha, 1.1, back=3.5)


def details_buerglass(fp, sh, parts):
    """Bürglaß-Schlösschen (Coburg-Buerglass-Schloss.jpg): the three-storey middle risalit of the east front
    ends in a triangular pediment with a white cornice."""
    walls = _outer_walls(sh, 4.0)
    east = [w for w in walls if w["n"][0] > 0.9]
    if not east:
        return
    ris = max(east, key=lambda w: _wall_top(w))
    if _wall_top(ris) < sh.eave + 2.0:
        return
    _, wall = parts("wall")
    _, white = parts("#f3f0e8")
    _, roof = parts("roof")
    o = ris["a"] + ris["u"] * ris["L"] / 2 + ris["n"] * 0.05
    _pediment(wall, white, roof, o, ris["u"], ris["n"], ris["L"] + 0.2, _wall_top(ris), ris["L"] * 0.3, back=4.0)
    _, glass = parts("#2c2f36")
    obox(white, o, ris["u"], ris["n"], ris["L"] + 0.4, -0.1, 0.35, sh.eave - 0.4, sh.eave)  # cornice across


BAHNHOF_ENTRANCE = (639555.0, 5569706.0)  # middle of the curved entrance block (Tobias' photo 13.12.)
BAHNHOF_PAVILION = (639555.0, 5569668.0)  # south pavilion with the temple front and the clock


def details_bahnhof(fp, sh, parts):
    """Coburg station (1914, Tobias' photos 13.12.): cream render with sandstone dressings; the entrance
    block in sandstone with three round windows in its attic and a flat canopy over the doors; the
    station clock on the attic of the south pavilion with its temple front."""
    _, sand = parts("#cdbb92")
    _, white = parts("#f4f1ea")
    _, dark = parts("#2b2c30")
    _, trim = parts("#c7bda8")
    _, glass = parts("#2c2f36")
    f0, f1, f2 = PAINT_OFF
    walls = _outer_walls(sh, 2.5)
    east = np.array([0.97, 0.24])
    # entrance block: sandstone dressing on its walls, oculi, canopy
    ent = [w for w in walls if np.hypot(*(w["a"] + w["u"] * w["L"] / 2 - BAHNHOF_ENTRANCE)) < 9.0 and np.dot(w["n"], east) > 0.3]
    for w in ent:
        _face_quad(sand, w["a"] + w["u"] * w["L"] / 2, w["u"], w["L"] / 2, w["z0"] - 0.3, _wall_top(w), f0, w["n"])
    if ent:
        fw = max(ent, key=lambda w: np.dot(w["a"], east))
        u, n = fw["u"], fw["n"]
        base = fw["a"] + u * fw["L"] / 2
        plane = max(np.dot(w["a"] - base, n) for w in ent)
        o = base + n * max(plane, 0.0)
        top = max(_wall_top(w) for w in ent)
        g = sh.ground
        for s in (-3.2, 0.0, 3.2):  # three round windows in the attic
            c = o + u * s
            zc = top - 1.4
            ring = [(*(c + n * f1 + u * 0.75 * math.cos(t)), zc + 0.55 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
            inner = [(*(c + n * (f1 + 0.08) + u * 0.5 * math.cos(t)), zc + 0.36 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
            for j in range(12):
                _tri(white, (*(c + n * f1), zc), ring[j], ring[(j + 1) % 12])
                _tri(glass, (*(c + n * (f1 + 0.08)), zc), inner[j], inner[(j + 1) % 12])
        obox(sand, o, u, n, 12.0, -0.1, 0.5, top - 0.5, top)  # attic cornice
        obox(dark, o, u, n, 11.0, 0.0, 3.2, g + 3.6, g + 3.85)  # flat canopy over the doors
        for s in (-5.0, 5.0):
            _limb(dark, [*(o + u * s + n * 3.0), g + 3.85], [*(o + u * s * 0.9 + n * 0.2), g + 5.6], 0.06, 0.06, 4)
        for s in (-3.0, 0.0, 3.0):  # doors
            _face_quad(dark, o + u * s, u, 1.0, g, g + 3.0, f2, n)
    # clock: on the attic of the south pavilion, facing the forecourt
    pav = [w for w in walls if np.hypot(*(w["a"] + w["u"] * w["L"] / 2 - BAHNHOF_PAVILION)) < 14.0 and np.dot(w["n"], east) > 0.9]
    if pav:
        w = max(pav, key=lambda w: w["z1"])
        o = w["a"] + w["u"] * w["L"] / 2 + w["n"] * (f2 + 0.05)
        zc, rc = w["z1"] - 1.5, 1.0
        pts = [(*(o + w["u"] * rc * math.cos(t)), zc + rc * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
        ring2 = [(*(o - w["n"] * 0.04 + w["u"] * rc * 1.25 * math.cos(t)), zc + rc * 1.25 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]
        for j in range(12):
            _tri(trim, (*(o - w["n"] * 0.04), zc), ring2[j], ring2[(j + 1) % 12])
            _tri(white, (*o, zc), pts[j], pts[(j + 1) % 12])
        _face_quad(dark, o + w["n"] * 0.03, w["u"], 0.07, zc, zc + rc * 0.75, 0.0, w["n"])
        _face_quad(dark, o + w["n"] * 0.03 + w["u"] * rc * 0.3, w["u"], rc * 0.3, zc - 0.06, zc + 0.06, 0.0, w["n"])


def details_muenz(fp, sh, parts):
    """Münzmeisterhaus (Coburg-Ketschengasse7.jpg): two half-timbered wall dormers (Zwerchhäuser) on the
    lane front, the big one two storeys high, the small one a single storey, each with a gable."""
    front = _nearest_street(fp, load_osm()[1], load_osm()[3], "Ketschengasse")[0] or street_point(fp)
    walls = [w for w in _walls(sh) if w["L"] > 8.0]
    dirv = np.asarray(front, dtype=np.float64) - sh.wall_pts[:, :2].mean(axis=0)
    dirv /= max(np.linalg.norm(dirv), 1e-6)
    walls = [w for w in walls if np.dot(w["n"], dirv) > 0.8]  # the street point can lie on the wall itself
    if not walls:
        return
    fw = max(walls, key=lambda w: w["L"])
    _, wood = parts("#3f2c22")
    _, frame = parts("#efe9dc")
    _, glass = parts("#2c2f36")
    _, roof = parts("roof")
    u, n = fw["u"], fw["n"]
    top = _wall_top(fw)
    jet = 0.75  # the top storey's frame stands this far out (fachwerk jetty)
    for x, W, storeys in ((fw["L"] * 0.64, 6.4, 2), (fw["L"] * 0.17, 4.2, 1)):
        c = fw["a"] + u * x + n * jet
        H = 2.6 * storeys
        z0 = top - 0.2
        zr = _roof_z(sh, *(c - n * 3.0))
        D = 6.0 if zr is None else min(9.0, max(3.5, 3.0 * (H + 1.5) / max(0.5, zr - z0)))
        obox(frame, c, u, n, W, -D, 0.0, z0, z0 + H)
        xs = np.linspace(-W / 2 + 0.1, W / 2 - 0.1, max(3, int(round(W / 1.3))) + 1)
        for k in range(storeys + 1):
            _beam(wood, c - u * 0, u, n, -W / 2, z0 + 2.6 * k, W / 2, z0 + 2.6 * k, 0.24, off=0.08)
        for k in range(storeys):
            za, zb = z0 + 2.6 * k, z0 + 2.6 * (k + 1)
            for xx in xs:
                _beam(wood, c, u, n, xx, za, xx, zb, 0.18, off=0.08)
            for j in range(len(xs) - 1):
                if (j + k) % 3 == 1:
                    _beam(wood, c, u, n, xs[j], za, xs[j + 1], zb, 0.14, off=0.09)
                    _beam(wood, c, u, n, xs[j], zb, xs[j + 1], za, 0.14, off=0.09)
                else:
                    cc = c + u * (xs[j] + xs[j + 1]) / 2
                    hw = (xs[j + 1] - xs[j]) * 0.34
                    _face_quad(frame, cc, u, hw + 0.08, za + 0.7, za + 2.1, 0.1, n)
                    _face_quad(glass, cc, u, hw, za + 0.8, za + 2.0, 0.2, n)
        # gable with king post and struts, saddle roof back into the main roof
        zt, ap = z0 + H, z0 + H + W * 0.55
        _tri(frame, (*(c - u * W / 2), zt), (*(c + u * W / 2), zt), (*c, ap))
        _beam(wood, c, u, n, 0.0, zt, 0.0, ap - 0.2, 0.2, off=0.08)
        _beam(wood, c, u, n, -W / 4, zt, 0.0, zt + (ap - zt) * 0.55, 0.16, off=0.09)
        _beam(wood, c, u, n, W / 4, zt, 0.0, zt + (ap - zt) * 0.55, 0.16, off=0.09)
        ov = 0.3
        a, b = c - u * (W / 2 + ov) + n * ov, c + u * (W / 2 + ov) + n * ov
        back = -n * (D + ov)
        tf, tb = (*(c + n * ov), ap + 0.15), (*(c + back), ap + 0.15)
        _tri(roof, (*a, zt - 0.1), (*(a + back), zt - 0.1), tb)
        _tri(roof, (*a, zt - 0.1), tb, tf)
        _tri(roof, (*b, zt - 0.1), tf, tb)
        _tri(roof, (*b, zt - 0.1), tb, (*(b + back), zt - 0.1))


HOFAPO_GASSE = (640082.0, 5569158.0)  # in the Steingasse, south of the Hof-Apotheke


def _madonna(stone, gold, fr):
    """Gothic Madonna (about 1500) on the corner of the Hof-Apotheke: standing on the crescent moon,
    long robe, the Child on her right arm, crowned; about 1.5 m."""
    fr.limb(gold, (-0.24, 0.04, 0.03), (0.24, 0.04, 0.03), 0.06, 0.06, 5)  # crescent moon
    fr.limb(stone, (0, 0, 0.05), (0, 0, 1.05), 0.27, 0.19, 8)  # robe
    fr.limb(stone, (0, 0, 1.05), (0, 0, 1.3), 0.19, 0.15, 8)  # bodice
    fr.blob(stone, (0, 0, 1.3), 0.19, 0.11, 0.06)  # shoulders
    fr.blob(stone, (0, 0.02, 1.42), 0.085, 0.09, 0.1, 8, 4)  # head
    fr.limb(gold, (0, 0.01, 1.5), (0, 0.01, 1.58), 0.08, 0.1, 6)  # crown
    fr.limb(stone, (-0.17, 0, 1.25), (-0.16, 0.14, 1.02), 0.05, 0.045)  # arm carrying the Child
    fr.blob(stone, (-0.12, 0.17, 1.1), 0.09, 0.08, 0.13)  # the Child
    fr.blob(stone, (-0.12, 0.18, 1.27), 0.06, 0.06, 0.065, 6, 3)
    fr.limb(stone, (0.17, 0, 1.25), (0.08, 0.14, 1.05), 0.05, 0.045)  # left hand on the Child


def _christophorus(stone, dark, fr):
    """St. Christopher (about 1510, 1.5 m) over the side door in the Steingasse: striding giant with a
    staff, the Christ Child on his shoulder."""
    for sd in (-1, 1):
        fr.limb(stone, (sd * 0.09, sd * 0.06, 0.02), (sd * 0.08, 0.0, 0.62), 0.07, 0.09)  # legs, striding
    fr.limb(stone, (0, 0, 0.55), (0, 0, 0.85), 0.2, 0.18, 8)  # tunic, tucked up
    fr.limb(stone, (0, 0, 0.85), (0, 0, 1.22), 0.18, 0.2, 8)  # chest
    fr.blob(stone, (0, 0, 1.22), 0.24, 0.12, 0.07)
    fr.blob(stone, (0, 0.03, 1.36), 0.09, 0.1, 0.11, 8, 4)  # head with beard
    fr.limb(stone, (-0.22, 0, 1.2), (-0.3, 0.12, 1.0), 0.055, 0.05)  # right arm on the staff
    fr.limb(dark, (-0.32, 0.16, 0.0), (-0.3, 0.14, 1.55), 0.035, 0.03, 5)  # staff
    fr.limb(stone, (0.22, 0, 1.2), (0.22, 0.05, 1.38), 0.05, 0.045)  # left arm up to the Child
    fr.blob(stone, (0.17, -0.02, 1.38), 0.07, 0.06, 0.1)  # the Child on the shoulder
    fr.blob(stone, (0.17, -0.02, 1.52), 0.055, 0.055, 0.06, 6, 3)


def _lane_windows(glass, trim, w, xs, rows, top_at, ww=1.0, h=1.5):
    """Square windows on a lane wall w at the given distances xs, sills `rows` (absolute z), only where
    the wall reaches at least 0.6 m over the window head (gables)."""
    for x in xs:
        for z in rows:
            hx = top_at(x)
            if hx is None or hx < z + h + 0.6:
                continue
            c = w["a"] + w["u"] * x
            _face_quad(trim, c, w["u"], ww / 2 + 0.14, z - 0.14, z + h + 0.14, 0.18, w["n"])
            _face_quad(glass, c, w["u"], ww / 2, z, z + h, 0.28, w["n"])


def details_hofapo(fp, sh, parts):
    """Hof-Apotheke, Markt 15 (Coburg-Hofapotheke1-3.jpg, Störfix, CC BY-SA 3.0; de.wikipedia Hof-Apotheke
    (Coburg)): bare sandstone since 1911. Market front: two round arches (door, shop window) under the
    sign, two storeys of three green windows in red and ochre Gothic painting with flower boxes, six small
    dormers in three rows (3, 2, 1). On the corner to the Steingasse the Madonna under a copper hood, behind
    her the gilded rectangular oriel on a corbel. Along the Steingasse: the Vorderhaus gable, the middle
    building with two green arched gates and the pointed side door with St. Christopher, then the back
    house, rebuilt above its old ground floor and rendered light."""
    f = _merged_front(sh, MARKT)
    s = _merged_front(sh, HOFAPO_GASSE)  # LoD2 splits the lane front at the back house
    if f is None or s is None:
        return
    a, u, n, L, g = f["a"], f["u"], f["n"], f["L"], f["g"]
    if np.dot(u, s["n"]) > 0:  # x = 0 at the corner to the Steingasse
        a, u = a + u * L, -u
    sa, su, sn, sL = s["a"], s["u"], s["n"], s["L"]
    if np.dot(su, n) > 0:  # along the lane from the corner eastwards
        sa, su = sa + su * sL, -su
    sw = {"a": sa, "u": su, "n": sn, "L": sL}

    def lane_top(x):
        p = sa + su * x
        hs = []
        for w in s["walls"]:
            t = float(np.dot(p - w["a"], w["u"]))
            if -0.05 <= t <= w["L"] + 0.05:
                h = _wall_height_at(w, min(max(t, 0.01), w["L"] - 0.01))
                if h is not None:
                    hs.append(h)
        return max(hs) if hs else None

    _, glass = parts("#2c2f36")
    _, green = parts("#3f6e5c")
    _, red = parts("#9e5444")  # the Gothic painting is faded: muted red and ochre on the stone
    _, ochre = parts("#bb9a62")
    _, gold = parts("#c9a24a")
    _, light = parts("#cdbd9d")  # dressed sandstone of arches and consoles
    _, flower = parts("#c8323a")
    _, copper = parts("#5f8f78")
    _, slate = parts(SLATE)
    _, figure = parts("#b9b09f")
    _, cream = parts("#e6dcc2")
    _, white = parts("#f0ece2")
    _, door = parts("#4a3326")
    _, board = parts("#ebe4cc")

    # ---- market front
    xs = [L * 0.2, L * 0.5, L * 0.8]
    rows = [(5.6, 1.75), (9.3, 1.75)]
    ww = 1.25
    for zs, h in rows:
        z0 = g + zs
        _beam(red, a, u, n, 0.4, z0 - 0.95, L - 0.4, z0 - 0.95, 0.16, off=0.12)  # painted band under the row
        for x in xs:
            c = a + u * x
            _face_quad(red, c, u, ww / 2 + 0.45, z0 - 0.55, z0 + h + 0.55, 0.13, n)  # painted Gothic frame
            _face_quad(ochre, c, u, ww / 2 + 0.33, z0 - 0.43, z0 + h + 0.43, 0.15, n)
            _face_quad(red, c, u, 0.1, z0 + h + 0.43, z0 + h + 0.95, 0.13, n)  # little finial over the window
            _face_quad(green, c, u, ww / 2 + 0.15, z0 - 0.15, z0 + h + 0.15, 0.2, n)
            _face_quad(glass, c, u, ww / 2, z0, z0 + h, 0.3, n)
            _face_quad(green, c, u, 0.05, z0, z0 + h, 0.34, n)  # mullion
            obox(green, c + n * 0.18, u, n, ww + 0.2, 0.0, 0.35, z0 - 0.4, z0 - 0.08)  # flower box
            obox(flower, c + n * 0.2, u, n, ww + 0.05, 0.0, 0.33, z0 - 0.08, z0 + 0.18)
    for x in (L * 0.35, L * 0.65):  # painted pinnacle strips between the axes
        _beam(red, a, u, n, x, g + 4.8, x, g + 12.4, 0.16, off=0.12)
    # ground floor: shop window (lane side) and door under round arches, sign board between them
    for x, wa in ((L * 0.27, 2.5), (L * 0.73, 2.7)):
        c = a + u * x
        _arch(light, c, u, n, wa + 0.6, 3.9, g - 0.2, 0.12, pointed=False, k=4)
        _arch(glass, c, u, n, wa, 3.6, g, 0.2, pointed=False, k=4)
        zs = g + 3.6 - wa / 2  # springing line: transom, and the fanlight grille as rays
        _beam(green, a, u, n, x - wa / 2, zs, x + wa / 2, zs, 0.14, off=0.26)
        for ang in (math.pi / 4, math.pi / 2, 3 * math.pi / 4):
            _beam(green, a, u, n, x, zs, x + wa * 0.47 * math.cos(ang), zs + wa * 0.47 * math.sin(ang), 0.07, off=0.27)
    cb = a + u * L * 0.5
    _face_quad(gold, cb, u, 1.7, g + 4.05, g + 4.75, 0.14, n)
    _face_quad(board, cb, u, 1.6, g + 4.12, g + 4.68, 0.18, n)
    _face_quad(green, cb, u, 1.2, g + 4.3, g + 4.5, 0.22, n)  # the lettering "Hof-Apotheke"

    # dormers: 3, 2, 1 for the three attic storeys (Oelenheinz 1911)
    for setback, H, W, fr_ in ((1.1, 1.5, 1.15, (0.2, 0.5, 0.8)), (3.1, 1.35, 1.05, (0.35, 0.65)), (4.9, 1.15, 0.95, (0.5,))):
        for t in fr_:
            roof_dormer(parts, sh, {"a": a, "u": u, "n": n}, L * t, setback, W=W, H=H, cap="gable",
                        wall_col="#e6dfd0", trim="#f2eee6")

    # ---- corner: Madonna under her copper hood
    d = n + sn
    d /= np.linalg.norm(d)
    cp = a + d * 0.45
    lathe(light, *cp, [(0.12, g + 3.7), (0.3, g + 4.4), (0.36, g + 4.75), (0.0, g + 4.76)], 8)  # console
    _madonna(figure, gold, _Frame(cp[0], cp[1], g + 4.75, d, 1.0))
    lathe(copper, *cp, [(0.5, g + 6.55), (0.42, g + 6.75), (0.0, g + 7.9)], 6, math.pi / 6)  # hood
    _limb(copper, (*a, g + 6.6), (*cp, g + 6.6), 0.04, 0.04, 4)
    lathe(gold, *cp, [(0.05, g + 7.85), (0.12, g + 7.98), (0.0, g + 8.15)], 6)

    # ---- oriel on the Steingasse gable, just behind the Madonna
    oc, W, D = sa + su * 2.4, 1.7, 0.85
    z0, z1 = g + 4.7, g + 8.3
    obox(light, oc, su, sn, W * 0.75, 0.0, D * 0.75, z0 - 0.7, z0)  # corbel in steps
    obox(light, oc, su, sn, W * 0.4, 0.0, D * 0.45, z0 - 1.5, z0 - 0.7)
    _limb(gold, (*(oc + sn * 0.2), z0 - 1.5), (*(oc + sn * 0.15), z0 - 1.95), 0.15, 0.03, 6)
    obox(light, oc, su, sn, W, 0.0, D, z0, z1)
    obox(light, oc, su, sn, W + 0.2, 0.0, D + 0.12, z1, z1 + 0.25)  # cornice
    # faces: front and both sides; gilded tracery panels below, leaded windows above
    for fc, fu, fn, fw in ((oc + sn * D, su, sn, W), (oc - su * W / 2 + sn * D / 2, sn, -su, D), (oc + su * W / 2 + sn * D / 2, sn, su, D)):
        _face_quad(red, fc, fu, fw / 2 - 0.08, z0 + 0.1, z0 + 1.4, 0.02, fn)
        _face_quad(gold, fc, fu, fw / 2 - 0.2, z0 + 0.22, z0 + 1.28, 0.05, fn)
        _face_quad(gold, fc, fu, fw / 2 - 0.08, z0 + 1.55, z1 - 0.2, 0.02, fn)
        _face_quad(glass, fc, fu, fw / 2 - 0.2, z0 + 1.65, z1 - 0.3, 0.05, fn)
    zt = z1 + 0.25  # lean-to cap with a gilded cresting
    p0, p1 = oc - su * (W / 2 + 0.1) + sn * (D + 0.12), oc + su * (W / 2 + 0.1) + sn * (D + 0.12)
    w0, w1 = oc - su * (W / 2 + 0.1), oc + su * (W / 2 + 0.1)
    _tri(slate, (*p0, zt), (*p1, zt), (*w1, zt + 0.9))
    _tri(slate, (*p0, zt), (*w1, zt + 0.9), (*w0, zt + 0.9))
    _tri(slate, (*p0, zt), (*w0, zt + 0.9), (*w0, zt))
    _tri(slate, (*p1, zt), (*w1, zt), (*w1, zt + 0.9))
    for k in range(6):
        q = p0 + (p1 - p0) * (k + 0.5) / 6 + sn * 0.02
        _tri(gold, (*(q - su * 0.14), zt), (*(q + su * 0.14), zt), (*q, zt + 0.32))

    # ---- Steingasse front
    _lane_windows(glass, green, sw, (6.2, 9.6), (g + 5.6, g + 9.3), lane_top, 1.1, 1.6)  # Vorderhaus
    _lane_windows(glass, green, sw, (4.0, 8.6), (g + 14.6,), lane_top, 0.8, 1.2)  # its gable
    _lane_windows(glass, green, sw, (6.3,), (g + 17.4,), lane_top, 0.6, 0.9)
    # middle building: two green round-arched gates, a small arched window, the pointed side door
    for x in (13.6, 16.6):
        c = sa + su * x
        _arch(light, c, su, sn, 2.0, 2.95, g - 0.2, 0.12, pointed=False, k=4)
        _arch(green, c, su, sn, 1.7, 2.75, g, 0.2, pointed=False, k=4)
        for o in (-0.42, 0.0, 0.42):
            _beam(light, sa, su, sn, x + o, g + 0.2, x + o, g + 2.3, 0.06, off=0.24)
    c = sa + su * 11.0
    _arch(light, c, su, sn, 1.0, 1.75, g + 1.6, 0.12, pointed=False, k=3)
    _arch(glass, c, su, sn, 0.75, 1.55, g + 1.7, 0.2, pointed=False, k=3)
    c = sa + su * 19.8
    _arch(light, c, su, sn, 1.7, 3.2, g - 0.2, 0.12, pointed=True, k=4)
    _arch(door, c, su, sn, 1.3, 2.9, g, 0.2, pointed=True, k=4)
    for o in (-0.55, 0.55):  # twisted columns of the 17th-century door
        _limb(light, (*(c + su * o + sn * 0.3), g), (*(c + su * o + sn * 0.3), g + 2.2), 0.09, 0.09, 6)
    ck = sa + su * 21.0 + sn * 0.45  # St. Christopher on a console to the right of the door
    lathe(light, *ck, [(0.1, g + 2.5), (0.28, g + 3.0), (0.34, g + 3.3), (0.0, g + 3.31)], 8)
    _christophorus(figure, door, _Frame(ck[0], ck[1], g + 3.3, sn, 1.0))
    lathe(copper, *ck, [(0.45, g + 5.0), (0.38, g + 5.15), (0.0, g + 6.0)], 6, math.pi / 6)
    _lane_windows(glass, green, sw, (13.6, 16.6), (g + 5.2, g + 8.4), lane_top, 0.9, 1.3)
    # back house: light render above the old sandstone ground floor, white windows
    x0, x1 = 22.4, sL - 0.05
    for k in range(int((x1 - x0) / 0.5)):
        xa, xb = x0 + k * 0.5, min(x1, x0 + (k + 1) * 0.5)
        ht = [lane_top(xa + 0.01), lane_top(xb - 0.01)]
        if None in ht:
            continue
        za, zb = ht[0] - 0.15, ht[1] - 0.15
        if min(za, zb) < g + 4.0:
            continue
        pa, pb = sa + su * xa + sn * 0.12, sa + su * xb + sn * 0.12
        _tri(cream, (*pa, g + 3.4), (*pb, g + 3.4), (*pb, zb))
        _tri(cream, (*pa, g + 3.4), (*pb, zb), (*pa, za))
    _lane_windows(glass, white, sw, (24.2, 26.8, 29.4), (g + 4.8, g + 8.0), lane_top, 1.0, 1.45)


def _zone_surfaces(sh, zn):
    """Surfaces of one part of a larger landmark: within "r" of the point "at", or (with "bldg": True and
    the LoD2 buildings known) all surfaces of the LoD2 building(s) whose ground outline holds the point."""
    (zx, zy) = zn["at"]
    if zn.get("bldg") and sh.bldgs:
        p = Point(zx, zy)
        return [s for g, surfs in sh.bldgs if g.buffer(0.3).contains(p) for s in surfs]
    return [(k, rg) for k, rg in sh.surfaces if np.hypot(*(rg[0][:, :2].mean(axis=0) - (zx, zy))) < zn["r"]]


def details_features(fp, sh, parts, lm):
    if lm.get("zwerchhaus"):
        zwerchhaus(parts, sh)
    if lm.get("classic_front"):
        classic_front(parts, sh, lm["classic_front"][0], lm["classic_front"][1])
    for zn in lm.get("zones", []):  # features for one building of a larger landmark
        sub = _zone_surfaces(sh, zn)
        if sub:
            zp = (lambda col, win=0, _z=zn: parts(_z[col], win) if col in ("roof", "wall") and col in _z else parts(col, win))
            zsh = Shell(sub)
            zsh.inside, zsh.bldgs = sh.inside, sh.bldgs
            details_features(fp, zsh, zp, zn)
    if lm.get("tower_crown"):
        tower_crown(parts, sh, *lm["tower_crown"])
    if lm.get("eave_balustrade"):
        eave_balustrade(parts, sh, lm["eave_balustrade"])
    if lm.get("paint"):
        facade_paint(parts, sh, lm["paint"])
    if lm.get("openings"):
        rest = sh
        if lm.get("zones"):  # buildings with their own zone get their own windows
            taken = {id(rg) for z in lm["zones"] if z.get("openings") for _, rg in _zone_surfaces(sh, z)}
            keep = [(k, rg) for k, rg in sh.surfaces if id(rg) not in taken]
            rest = Shell(keep) if keep else None
            if rest is not None:
                rest.inside, rest.bldgs = sh.inside, sh.bldgs
        if rest is not None:
            openings(parts, rest, lm["openings"])
    if lm.get("curtain_wall"):
        curtain_wall(parts, sh)
    if lm.get("drum"):
        drum(parts, sh, lm["drum"])
    if lm.get("dormers"):
        dc = lm["dormers"]
        if isinstance(dc, dict):
            dormers(parts, sh, dc.get("spacing", 4.5), own_eaves=True)
        else:
            dormers(parts, sh)
    if lm.get("oriel_turrets"):
        oriel_turrets(parts, sh, lm["oriel_turrets"])
    if lm.get("fachwerk"):
        front = lm.get("front_street")
        fp_front = _nearest_street(fp, load_osm()[1], load_osm()[3], front)[0] if front else None
        if isinstance(lm["fachwerk"], dict) and lm["fachwerk"].get("toward") is not None:
            fp_front = tuple(lm["fachwerk"]["toward"])
        fachwerk(parts, sh, fp_front or street_point(fp), lm["fachwerk"])
    if lm.get("gable_pinnacles"):
        gable_pinnacles(parts, sh, lm["gable_pinnacles"])
    if lm.get("turrets"):
        front_turrets(parts, sh, lm["turrets"])
    if lm.get("dachreiter"):
        dr = lm["dachreiter"]
        if isinstance(dr, dict):
            tb = turret_base(lm, sh.surfaces)
            if tb:
                dachreiter(parts, sh, at=tb, clock=dr.get("clock", False))
        else:
            dachreiter(parts, sh, dr if isinstance(dr, float) else None)
    if lm.get("stepped_gables"):
        stepped_gables(parts, sh, lm["stepped_gables"])
    if lm.get("parapet"):
        parapet(parts, sh, lm["parapet"])
    if lm.get("portico"):
        pt = lm["portico"]
        portico(parts, sh, pt if isinstance(pt, tuple) else street_point(fp))


# --------------------------------------------------------------------------- market square furniture
MONUMENTS = [
    # Prinz-Albert-Denkmal (1865, bronze by W. Theed on a granite pedestal), faces the Rathaus
    {"kind": "statue", "pose": "albert", "osm": 257040514, "built": 1865, "face": "rathaus", "stone": "#77746f", "steps": "#8c8983",
     "pedestal": 4.3, "figure": 3.0, "width": 2.1},
    # Renaissance box fountains beside the Rathaus: octagonal basin, column with a lion
    # (16th century, exact year not known; the market square itself was laid out in the early 15th)
    {"kind": "brunnen", "osm": 252301632, "built": 1500},
    {"kind": "brunnen", "osm": 252301631, "built": 1500},
    # Herzog-Ernst-I.-Denkmal on the Schlossplatz (1849, Schwanthaler): bronze on a light stone
    # pedestal, looking towards the Hofgarten (east); proportions from Coburg-Schloß-Ehrenburg.jpg
    {"kind": "statue", "pose": "ernst1", "osm": 309791358, "built": 1849, "face": (1.0, 0.0), "stone": "#cdc2aa", "steps": "#bdb29b",
     "pedestal": 4.6, "figure": 3.2, "width": 2.3},
    # Herzog-Ernst-II.-Denkmal at the top of the Schlossplatz (1899, Eberlein): 5.4 m bronze rider on a
    # 6 m pedestal clad in blue granite, facing down to the Schlossplatz (west)
    {"kind": "rider", "osm": 310723868, "built": 1899, "face": (-1.0, 0.0), "stone": "#5d6670", "steps": "#717880",
     "pedestal": 6.0, "figure": 5.4, "width": 3.4},
    # Prinz-Friedrich-Josias-Denkmal on the Theaterplatz (1904, August Sommer)
    {"kind": "statue", "pose": "josias", "osm": 256703053, "built": 1904, "face": (0.0, -1.0), "stone": "#8f8b84", "steps": "#a19d95",
     "pedestal": 3.6, "figure": 2.8, "width": 1.9},
    # Gurken-Alex-Brunnen in the Herrngasse (1986, column E. Ruggaber, bronze H. Kohler): tapering granite
    # stock with three round basins at different heights, on top the small bronze street vendor Alexander
    # Otto with his gherkin bucket (Gurken-Alex-Brunnen_Coburg_23072025.jpg)
    {"kind": "gurken", "osm": 257040510, "built": 1986, "face": (0.0, -1.0)},
    # Rückertbrunnen (column c. 1680): wide round sandstone basin with pilasters, column with St. Mauritius
    {"kind": "saeule", "osm": 3946900937, "built": 1680, "basin": 2.5, "figure": "#6e6a62"},
    # Sturmsbrunnen, upper Ketschengasse (1900): square stock with volutes and lion masks, small round bowl,
    # lion with the town arms on a column
    {"kind": "sturms", "osm": 564874967, "built": 1900, "face": (-1.0, 0.0)},
    # Ketschentorbrunnen (Säumarktbrunnen, 1657 basin, classicist obelisk) in the lower Ketschengasse in
    # front of no. 40 (not mapped in OSM: placed on the street beside the house's address node)
    {"kind": "obelisk", "street_of": (3931455254, "Ketschengasse"), "built": 1657},
]


def _pedestal(stone, steps, x, y, rot, g, w, H):
    """Two steps, plinth, die and cornice, square, total height H above the ground g."""
    sq = lambda r, z0, z1, col: prism(col, ngon(x, y, r * math.sqrt(2), 4, rot), z0, z1, cap=True)  # r: half width
    sq(w * 1.24, g - 1.0, g + H * 0.07, steps)
    sq(w * 0.98, g + H * 0.07, g + H * 0.14, steps)
    sq(w * 0.62, g + H * 0.14, g + H * 0.3, stone)
    sq(w * 0.5, g + H * 0.3, g + H * 0.9, stone)
    sq(w * 0.62, g + H * 0.9, g + H, stone)


def _person(b, fr, pose):
    """Standing bronze figure, height 1 in the frame's scale (fr.s = figure height in metres).
    pose "albert": Garter robes, long cloak to the ground, right hand at the chest, left on the hilt.
    pose "ernst1": uniform with a long cloak over the shoulders, right arm forward and down, left on
    the sword. pose "josias": field marshal with tricorn and cloak, right arm stretched out pointing,
    baton in the lowered left hand, legs apart (Coburg_Prinz_Josias_Denkmal.jpg)."""
    wide = 0.07 if pose == "josias" else 0.05
    for sd in (-1, 1):
        fr.blob(b, (sd * wide, 0.03, 0.02), 0.035, 0.07, 0.025, 6, 3)  # shoes
        fr.limb(b, (sd * wide, 0, 0.03), (sd * (wide - 0.005), 0.01, 0.28), 0.032, 0.04)  # lower leg / boot
        fr.limb(b, (sd * (wide - 0.005), 0.01, 0.28), (sd * 0.045, 0, 0.5), 0.04, 0.05)  # thigh
    fr.limb(b, (0, 0, 0.47), (0, 0, 0.62), 0.085, 0.08, 8)  # hips / coat skirt
    fr.limb(b, (0, 0, 0.62), (0, 0, 0.82), 0.08, 0.1, 8)  # chest
    fr.blob(b, (0, 0, 0.82), 0.13, 0.065, 0.035)  # shoulders
    fr.limb(b, (0, 0, 0.84), (0, 0.005, 0.88), 0.028, 0.028)
    fr.blob(b, (0, 0.01, 0.93), 0.052, 0.058, 0.065, 8, 4)  # head
    if pose == "albert":  # robe to the ground and a wide cloak behind
        fr.limb(b, (0, 0, 0.02), (0, 0, 0.5), 0.13, 0.09, 8)
        fr.limb(b, (0, -0.05, 0.02), (0, -0.03, 0.82), 0.16, 0.12, 8)
        fr.limb(b, (-0.12, 0, 0.8), (-0.12, 0.05, 0.62), 0.03, 0.028)
        fr.limb(b, (-0.12, 0.05, 0.62), (-0.03, 0.1, 0.68), 0.028, 0.025)  # right hand at the chest
        fr.limb(b, (0.12, 0, 0.8), (0.14, 0.02, 0.6), 0.03, 0.028)
        fr.limb(b, (0.14, 0.02, 0.6), (0.12, 0.06, 0.48), 0.028, 0.025)
        fr.limb(b, (0.12, 0.1, 0.52), (0.1, -0.1, 0.4), 0.012, 0.012, 4)  # sword hilt and scabbard
    elif pose == "ernst1":
        fr.limb(b, (0, -0.06, 0.08), (0, -0.03, 0.82), 0.15, 0.12, 8)  # long cloak
        fr.limb(b, (-0.12, 0, 0.8), (-0.15, 0.06, 0.6), 0.03, 0.028)
        fr.limb(b, (-0.15, 0.06, 0.6), (-0.16, 0.14, 0.5), 0.028, 0.025)
        fr.limb(b, (0.12, 0, 0.8), (0.14, 0.0, 0.6), 0.03, 0.028)
        fr.limb(b, (0.14, 0.0, 0.6), (0.12, 0.04, 0.48), 0.028, 0.025)
        fr.limb(b, (0.11, 0.06, 0.5), (0.13, -0.08, 0.2), 0.012, 0.012, 4)  # sword
    else:  # josias
        fr.limb(b, (0.03, -0.07, 0.25), (0, -0.03, 0.82), 0.13, 0.11, 8)  # cloak blowing back
        fr.limb(b, (-0.12, 0, 0.8), (-0.24, 0.1, 0.86), 0.03, 0.027)  # right arm pointing
        fr.limb(b, (-0.24, 0.1, 0.86), (-0.35, 0.2, 0.92), 0.027, 0.022)
        fr.limb(b, (-0.35, 0.2, 0.92), (-0.39, 0.24, 0.94), 0.012, 0.008, 4)  # finger
        fr.limb(b, (0.12, 0, 0.8), (0.15, 0.02, 0.62), 0.03, 0.028)
        fr.limb(b, (0.15, 0.02, 0.62), (0.16, 0.06, 0.48), 0.028, 0.025)
        fr.limb(b, (0.16, 0.0, 0.47), (0.19, 0.16, 0.5), 0.014, 0.014, 4)  # baton
        fr.limb(b, (0, 0.01, 0.985), (0, 0.01, 1.02), 0.1, 0.06, 3)  # tricorn
        fr.limb(b, (0.02, 0.0, 1.0), (0.03, -0.01, 1.08), 0.01, 0.004, 4)  # plume


def _standing(bronze, x, y, f, z, h, pose="ernst1"):
    _person(bronze, _Frame(x, y, z, f, h), pose)


def _rider(bronze, x, y, f, z, h):
    """Equestrian statue, total height h (Reiterdenkmal Ernst II.): horse at a calm walk with one
    foreleg raised, head up, rider in uniform with helmet, reins in the left hand."""
    fr = _Frame(x, y, z, f, h / 1.0)
    # horse (all in fractions of h): barrel, chest, croup, neck, head, legs, tail
    fr.blob(bronze, (0, 0.02, 0.42), 0.1, 0.27, 0.11, 10, 5)
    fr.blob(bronze, (0, 0.22, 0.44), 0.095, 0.1, 0.11, 8, 4)
    fr.blob(bronze, (0, -0.2, 0.45), 0.1, 0.1, 0.1, 8, 4)
    fr.limb(bronze, (0, 0.27, 0.48), (0, 0.36, 0.68), 0.065, 0.045, 8)  # neck
    fr.limb(bronze, (0, 0.35, 0.7), (0, 0.46, 0.6), 0.045, 0.028, 8)  # head
    for sd in (-1, 1):
        fr.limb(bronze, (sd * 0.02, 0.33, 0.73), (sd * 0.025, 0.31, 0.77), 0.012, 0.004, 4)  # ears
    legs = [(-0.055, 0.2, None), (0.055, 0.22, "raised"), (-0.055, -0.2, None), (0.055, -0.22, None)]
    for sd, fw, st in legs:
        top = (sd, fw, 0.36)
        if st == "raised":
            knee = (sd, fw + 0.08, 0.24)
            hoof = (sd, fw + 0.06, 0.15)
        else:
            knee = (sd, fw + (0.01 if fw > 0 else -0.03), 0.18)
            hoof = (sd, fw, 0.01)
        fr.limb(bronze, top, knee, 0.03, 0.022)
        fr.limb(bronze, knee, hoof, 0.022, 0.02)
        fr.blob(bronze, hoof, 0.022, 0.03, 0.015, 6, 3)
    fr.limb(bronze, (0, -0.28, 0.48), (0, -0.34, 0.2), 0.03, 0.015, 6)  # tail
    # rider
    for sd in (-1, 1):
        fr.limb(bronze, (sd * 0.07, -0.02, 0.55), (sd * 0.11, 0.06, 0.4), 0.035, 0.03)  # thighs over the flanks
        fr.limb(bronze, (sd * 0.11, 0.06, 0.4), (sd * 0.11, 0.03, 0.26), 0.028, 0.024)  # boots
    fr.limb(bronze, (0, -0.03, 0.55), (0, -0.02, 0.77), 0.06, 0.065, 8)  # torso
    fr.blob(bronze, (0, -0.02, 0.77), 0.085, 0.045, 0.028)
    fr.blob(bronze, (0, -0.01, 0.83), 0.034, 0.038, 0.042, 8, 4)  # head
    fr.limb(bronze, (0, -0.01, 0.86), (0, -0.01, 0.91), 0.036, 0.006, 6)  # spiked helmet
    fr.limb(bronze, (-0.075, -0.02, 0.76), (-0.1, 0.05, 0.62), 0.02, 0.017)  # right arm resting
    fr.limb(bronze, (0.075, -0.02, 0.76), (0.07, 0.08, 0.64), 0.02, 0.017)  # left arm with the reins
    fr.limb(bronze, (0.06, 0.1, 0.65), (0.0, 0.4, 0.63), 0.004, 0.004, 3)


def _on_street(node_id, street):
    """Point on the named street closest to an address node (for fountains OSM does not map)."""
    from shapely.ops import nearest_points
    nodes, ways, rels, utm = load_osm()
    if node_id not in nodes:
        return None
    lon, lat, _ = nodes[node_id]
    p = Point(*to_utm(lon, lat))
    best = None
    for nds, tags in ways.values():
        if tags.get("highway") and tags.get("name") == street:
            co = way_coords(utm, nds)
            if co is None or len(co) < 2:
                continue
            ln = shapely.LineString(co)
            d = ln.distance(p)
            if best is None or d < best[0]:
                best = (d, nearest_points(ln, p)[0])
    return (best[1].x, best[1].y) if best else None


def _limb(out, p0, p1, r0, r1, n=6):
    """Frustum between two 3D points (arms, legs, handles), closed at both ends."""
    p0, p1 = np.asarray(p0, dtype=np.float64), np.asarray(p1, dtype=np.float64)
    a = p1 - p0
    L = np.linalg.norm(a)
    if L < 1e-6:
        return
    a /= L
    t = np.array([1.0, 0.0, 0.0]) if abs(a[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
    u = np.cross(a, t)
    u /= np.linalg.norm(u)
    v = np.cross(a, u)
    ang = [2 * math.pi * k / n for k in range(n)]
    r0_ = [p0 + (u * math.cos(q) + v * math.sin(q)) * r0 for q in ang]
    r1_ = [p1 + (u * math.cos(q) + v * math.sin(q)) * r1 for q in ang]
    for k in range(n):
        k2 = (k + 1) % n
        _tri(out, r0_[k], r0_[k2], r1_[k2])
        _tri(out, r0_[k], r1_[k2], r1_[k])
        _tri(out, p0, r0_[k2], r0_[k])
        _tri(out, p1, r1_[k], r1_[k2])


def _blob(out, c, rx, ry, rz, n=8, m=4):
    """Low-poly ellipsoid (heads, bellies, boots), axis-aligned in the frame of c's caller."""
    c = np.asarray(c, dtype=np.float64)
    rings = []
    for i in range(1, m):
        ph = math.pi * i / m
        rings.append([c + np.array([rx * math.sin(ph) * math.cos(2 * math.pi * k / n),
                                    ry * math.sin(ph) * math.sin(2 * math.pi * k / n), rz * math.cos(ph)])
                      for k in range(n)])
    top, bot = c + [0, 0, rz], c - [0, 0, rz]
    for k in range(n):
        k2 = (k + 1) % n
        _tri(out, top, rings[0][k], rings[0][k2])
        _tri(out, bot, rings[-1][k2], rings[-1][k])
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            _tri(out, a[k], b[k], b[k2])
            _tri(out, a[k], b[k2], a[k2])


class _Frame:
    """Figure-local coordinates: (side, forward, up) in metres, scaled, around a base point."""

    def __init__(self, x, y, z, f, s=1.0):
        self.o = np.array([x, y, z], dtype=np.float64)
        f = np.asarray(f, dtype=np.float64)
        f = f / np.linalg.norm(f)
        self.f = np.array([f[0], f[1], 0.0])
        self.l = np.array([-f[1], f[0], 0.0])  # the figure's left
        self.s = s

    def __call__(self, a, b, c):
        return self.o + (self.l * a + self.f * b) * self.s + np.array([0, 0, c * self.s])

    def blob(self, out, c, rx, ry, rz, n=8, m=4):
        """Ellipsoid in the local frame: rx along the figure's side, ry forward, rz up."""
        tmp = []
        _blob(tmp, (0, 0, 0), rx * self.s, ry * self.s, rz * self.s, n, m)
        cc = self(*c)
        R = np.stack([self.l, self.f, [0, 0, 1.0]], axis=1)
        for t in tmp:
            _tri(out, *(cc + R @ np.asarray(v, dtype=np.float64) for v in t))

    def limb(self, out, a, b, r0, r1, n=6):
        _limb(out, self(*a), self(*b), r0 * self.s, r1 * self.s, n)


def _gurken_alex(bronze, dark, fr):
    """Bronze of the gherkin seller Alexander Otto, about 1.15 m: big bald head with round glasses,
    open jacket over a waistcoat, trousers, heavy boots; the right hand carries the gherkin bucket,
    the left is raised high and offers a gherkin."""
    for sd in (-1, 1):
        fr.blob(bronze, (sd * 0.09, 0.05, 0.05), 0.065, 0.12, 0.05)  # boots
        fr.limb(bronze, (sd * 0.085, 0.0, 0.06), (sd * 0.09, 0.0, 0.46), 0.065, 0.08)  # trouser legs
    fr.limb(bronze, (0, 0, 0.36), (0, 0, 0.86), 0.2, 0.16, 8)  # jacket, wide at the hem
    fr.blob(bronze, (0, 0.06, 0.6), 0.16, 0.16, 0.19)  # belly under the waistcoat
    for sd in (-1, 1):  # open lapels
        fr.limb(bronze, (sd * 0.08, 0.17, 0.4), (sd * 0.09, 0.12, 0.84), 0.03, 0.03, 4)
    fr.blob(bronze, (0, 0, 0.84), 0.2, 0.11, 0.06)  # shoulders
    fr.limb(bronze, (0, 0, 0.86), (0, 0.01, 0.93), 0.05, 0.05)  # neck
    fr.blob(bronze, (0, 0.01, 1.03), 0.1, 0.11, 0.125, 10, 5)  # large bald head
    fr.blob(bronze, (0, 0.115, 1.01), 0.022, 0.03, 0.03, 6, 3)  # nose
    for sd in (-1, 1):
        fr.blob(bronze, (sd * 0.1, 0.0, 1.03), 0.02, 0.03, 0.04, 6, 3)  # ears
        fr.limb(dark, (sd * 0.045, 0.1, 1.04), (sd * 0.045, 0.125, 1.04), 0.03, 0.03, 8)  # round glasses
    fr.limb(dark, (-0.015, 0.12, 1.045), (0.015, 0.12, 1.045), 0.006, 0.006, 4)
    # right arm hanging, bucket with handle
    fr.limb(bronze, (-0.19, 0, 0.82), (-0.23, 0.02, 0.62), 0.05, 0.045)
    fr.limb(bronze, (-0.23, 0.02, 0.62), (-0.24, 0.05, 0.46), 0.045, 0.04)
    fr.blob(bronze, (-0.24, 0.05, 0.44), 0.03, 0.035, 0.035, 6, 3)
    fr.limb(bronze, (-0.26, 0.06, 0.18), (-0.26, 0.06, 0.36), 0.1, 0.125, 10)  # bucket
    fr.limb(dark, (-0.26, 0.06, 0.355), (-0.26, 0.06, 0.365), 0.115, 0.115, 10)  # contents
    fr.limb(bronze, (-0.38, 0.06, 0.36), (-0.24, 0.05, 0.45), 0.008, 0.008, 4)  # handle
    fr.limb(bronze, (-0.14, 0.06, 0.36), (-0.24, 0.05, 0.45), 0.008, 0.008, 4)
    # left arm raised forward and up, hand holding the gherkin
    fr.limb(bronze, (0.19, 0, 0.82), (0.29, 0.12, 0.84), 0.05, 0.045)
    fr.limb(bronze, (0.29, 0.12, 0.84), (0.35, 0.2, 1.0), 0.045, 0.04)
    fr.blob(bronze, (0.36, 0.21, 1.03), 0.035, 0.03, 0.04, 6, 3)
    fr.limb(bronze, (0.36, 0.21, 1.04), (0.38, 0.25, 1.17), 0.028, 0.02)  # the gherkin


def _fountain_gurken(parts, m, x, y, g, yr):
    """Gurken-Alex-Brunnen (Gurken-Alex-Brunnen_Coburg_23072025.jpg): tapering square granite stock
    with a round cover slab, one larger bowl in front and two smaller ones either side at other
    heights, the bronze figure (about as tall as the stock) on top."""
    _, gran = parts("#aaa59b", year=yr)
    _, gran_d = parts("#8f8a81", year=yr)
    _, water = parts("#5f7f8f", year=yr)
    _, bronze = parts("#646b68", year=yr)
    _, dark = parts("#2f3433", year=yr)
    S = 1.35  # a little larger than life so it reads on the map
    fr = _Frame(x, y, g, m["face"], S)
    c = np.array([x, y])
    rot = math.atan2(fr.f[1], fr.f[0]) + math.pi / 4
    lathe(gran_d, x, y, [(1.0 * S, g - 0.8), (1.0 * S, g + 0.03), (0.0, g + 0.03)], 12)  # round paving ring
    lathe(gran, x, y, [(0.36 * S, g), (0.3 * S, g + 1.15 * S), (0.0, g + 1.15 * S)], 4, rot)  # stock
    zt = g + 1.15 * S
    lathe(gran, x, y, [(0.45 * S, zt), (0.47 * S, zt + 0.05 * S), (0.47 * S, zt + 0.12 * S), (0.0, zt + 0.12 * S)], 12)
    for (a, b, z, r) in ((0.0, 0.42, 0.55, 0.3), (-0.42, 0.05, 0.85, 0.22), (0.42, -0.02, 0.72, 0.22)):
        q = fr(a, b, z)
        lathe(gran, q[0], q[1], [(r * 0.5 * S, q[2] - 0.22 * S), (r * S, q[2] - 0.02 * S), (r * S, q[2] + 0.06 * S),
                                 (r * 0.85 * S, q[2] + 0.06 * S), (0.0, q[2] - 0.02 * S)], 10)
        prism(water, ngon(q[0], q[1], r * 0.84 * S, 10), q[2], q[2] + 0.045 * S, cap=True)
        if b > 0.3:  # spout from the stock
            fr.limb(gran_d, (a, 0.28, 0.95), (a, 0.36, 0.92), 0.03, 0.025, 4)
    _gurken_alex(bronze, dark, _Frame(x, y, zt + 0.12 * S, m["face"], S))


def _saint(bronze, fr, staff=False):
    """Standing armoured saint (St. Mauritius) with a sword in the right hand and the lion shield on
    the left arm, about 1.7 m. staff=True: the raised marshal's staff of the "Bratwurstmännle" on the
    Rathaus gable instead of the sword."""
    for sd in (-1, 1):
        fr.blob(bronze, (sd * 0.1, 0.04, 0.04), 0.07, 0.12, 0.05)
        fr.limb(bronze, (sd * 0.1, 0, 0.05), (sd * 0.09, 0, 0.8), 0.07, 0.09)
    fr.limb(bronze, (0, 0, 0.65), (0, 0, 0.95), 0.22, 0.17, 8)  # skirt of the armour
    fr.limb(bronze, (0, 0, 0.95), (0, 0, 1.38), 0.17, 0.2, 8)  # breastplate
    fr.blob(bronze, (0, 0, 1.38), 0.25, 0.13, 0.07)
    fr.blob(bronze, (0, 0.01, 1.53), 0.1, 0.11, 0.12, 8, 4)  # head
    fr.limb(bronze, (0, 0, 1.6), (0, 0, 1.68), 0.11, 0.06)  # helmet
    if staff:  # right arm raised to the side, staff held upright above the shoulder
        fr.limb(bronze, (-0.24, 0, 1.36), (-0.42, 0.08, 1.52), 0.055, 0.05)
        fr.limb(bronze, (-0.44, 0.09, 1.25), (-0.46, 0.1, 1.95), 0.03, 0.03, 4)
    else:
        fr.limb(bronze, (-0.24, 0, 1.36), (-0.3, 0.12, 1.08), 0.055, 0.05)  # right arm with sword
        q = (-0.3, 0.16, 1.05)
        fr.limb(bronze, (-0.3, 0.16, 0.3), q, 0.02, 0.02, 4)
        fr.limb(bronze, (-0.4, 0.16, 1.05), (-0.2, 0.16, 1.05), 0.02, 0.02, 4)  # cross-guard
    fr.limb(bronze, (0.24, 0, 1.36), (0.28, 0.14, 1.12), 0.055, 0.05)  # left arm
    fr.limb(bronze, (0.3, 0.2, 0.75), (0.3, 0.24, 1.25), 0.2, 0.17, 8)  # shield (flat disc on edge)


def _lion(stone, fr, shield=None):
    """Seated heraldic lion holding a shield in front of it (fountain columns)."""
    fr.blob(stone, (0, -0.08, 0.22), 0.18, 0.24, 0.2)  # haunches
    fr.limb(stone, (0, -0.02, 0.25), (0, 0.06, 0.62), 0.15, 0.13, 8)  # upright body
    fr.blob(stone, (0, 0.08, 0.7), 0.17, 0.15, 0.15, 8, 4)  # mane
    fr.blob(stone, (0, 0.18, 0.72), 0.08, 0.08, 0.07, 6, 3)  # muzzle
    for sd in (-1, 1):
        fr.limb(stone, (sd * 0.09, 0.08, 0.5), (sd * 0.08, 0.22, 0.05), 0.045, 0.04)  # front legs
    fr.limb(stone, (0.1, -0.25, 0.1), (0.2, -0.3, 0.45), 0.03, 0.02, 4)  # tail
    if shield is not None:
        fr.limb(shield, (0, 0.2, 0.42), (0, 0.27, 0.42), 0.17, 0.17, 6)  # shield, upright disc


def _fountain_saeule(parts, m, x, y, g, yr):
    """Rückertbrunnen (Coburg-Rueckertstr-Brunnen.jpg): low round sandstone basin with pilasters and
    a moulded rim, central baluster column with carved block and capital, St. Mauritius on top."""
    _, sand = parts("#b3aa98", year=yr)
    _, sand_d = parts("#9d9584", year=yr)
    _, water = parts("#5f7f8f", year=yr)
    _, fig = parts(m.get("figure", "#6e6a62"), year=yr)
    R = m.get("basin", 2.5)
    n = 20
    lathe(sand_d, x, y, [(R + 0.15, g - 1.0), (R + 0.15, g + 0.1), (R + 0.2, g + 0.1)], n)
    lathe(sand, x, y, [(R + 0.05, g + 0.1), (R, g + 0.75), (R + 0.14, g + 0.85), (R + 0.14, g + 1.0),
                       (R - 0.22, g + 1.0)], n)
    prism(water, ngon(x, y, R - 0.22, n), g + 0.1, g + 0.85, cap=True)
    for k in range(10):  # pilasters
        a = 2 * math.pi * (k + 0.5) / 10
        q = (x + math.cos(a) * (R + 0.04), y + math.sin(a) * (R + 0.04))
        prism(sand_d, ngon(q[0], q[1], 0.17, 4, a + math.pi / 4), g + 0.1, g + 0.8, cap=False)
    prism(sand_d, ngon(x, y, 0.55, 4, math.pi / 4), g + 0.8, g + 1.5, cap=True)  # foot block
    lathe(sand, x, y, [(0.4, g + 1.5), (0.32, g + 1.8), (0.3, g + 2.4)], 8, math.pi / 8)
    prism(sand_d, ngon(x, y, 0.45, 4, math.pi / 4), g + 2.4, g + 3.1, cap=True)  # carved block
    lathe(sand, x, y, [(0.3, g + 3.1), (0.26, g + 3.6), (0.4, g + 3.8), (0.46, g + 3.95), (0.0, g + 3.95)], 8)
    _saint(fig, _Frame(x, y, g + 3.95, (0.0, -1.0), 1.0))


def _fountain_sturms(parts, m, x, y, g, yr):
    """Sturmsbrunnen (Coburg-Ketschengasse13-Brunnen.jpg): square stock flanked by dolphin volutes with
    lion masks, round bowl in front, slim column with a lion holding the town arms on top."""
    _, sand = parts("#a39d90", year=yr)
    _, sand_d = parts("#8d877b", year=yr)
    _, water = parts("#5f7f8f", year=yr)
    _, arms = parts("#b8ae96", year=yr)
    fr = _Frame(x, y, g, m["face"], 1.0)
    rot = math.atan2(fr.f[1], fr.f[0]) + math.pi / 4
    prism(sand_d, ngon(x, y, 0.95 * math.sqrt(2), 4, rot), g - 0.8, g + 0.12, cap=True)
    prism(sand, ngon(x, y, 0.45 * math.sqrt(2), 4, rot), g + 0.12, g + 1.9, cap=True)
    lathe(sand, x, y, [(0.62, g + 1.9), (0.62, g + 2.05), (0.5, g + 2.1)], 4, rot)
    for sd in (-1, 1):  # dolphin volutes
        fr.blob(sand_d, (sd * 0.55, 0.05, 0.35), 0.16, 0.3, 0.22)
        fr.limb(sand_d, (sd * 0.55, 0.2, 0.45), (sd * 0.5, 0.05, 0.9), 0.12, 0.06)
    fr.blob(sand_d, (0, 0.46, 1.25), 0.17, 0.05, 0.17)  # lion mask with the spout
    fr.limb(sand_d, (0, 0.48, 1.12), (0, 0.75, 0.95), 0.025, 0.02, 4)
    q = fr(0, 0.95, 0)
    lathe(sand, q[0], q[1], [(0.15, g + 0.12), (0.18, g + 0.35), (0.55, g + 0.65), (0.6, g + 0.8),
                             (0.5, g + 0.8), (0.0, g + 0.7)], 12)
    prism(water, ngon(q[0], q[1], 0.5, 12), g + 0.7, g + 0.76, cap=True)
    lathe(sand, x, y, [(0.3, g + 2.1), (0.2, g + 2.25), (0.18, g + 2.9), (0.3, g + 3.0), (0.3, g + 3.1)], 8)
    _lion(sand, _Frame(x, y, g + 3.1, m["face"], 1.0), arms)


def _fountain_obelisk(parts, m, x, y, g, yr):
    """Ketschentorbrunnen (Coburg-Saeumarktbrunnen.jpg): large octagonal sandstone basin with a
    moulded rim, classicist obelisk on a square plinth with a lion-mask spout."""
    _, sand = parts("#a9a291", year=yr)
    _, sand_d = parts("#948d7d", year=yr)
    _, water = parts("#5f7f8f", year=yr)
    lathe(sand_d, x, y, [(2.3, g - 1.0), (2.3, g + 0.1), (2.4, g + 0.1)], 8, math.pi / 8)
    lathe(sand, x, y, [(2.22, g + 0.1), (2.2, g + 0.85), (2.32, g + 0.95), (2.32, g + 1.1), (1.98, g + 1.1)], 8, math.pi / 8)
    prism(water, ngon(x, y, 1.98, 8, math.pi / 8), g + 0.1, g + 0.9, cap=True)
    prism(sand_d, ngon(x, y, 0.75, 4, math.pi / 4), g + 0.85, g + 1.5, cap=True)
    lathe(sand, x, y, [(0.62, g + 1.5), (0.68, g + 1.6), (0.55, g + 1.75), (0.5, g + 2.0)], 4, math.pi / 4)
    lathe(sand, x, y, [(0.42, g + 2.0), (0.3, g + 5.3), (0.0, g + 5.8)], 4, math.pi / 4)
    fr = _Frame(x, y, g, (0.0, -1.0), 1.0)
    fr.blob(sand_d, (0, 0.4, 2.4), 0.16, 0.06, 0.16)  # lion mask
    fr.limb(sand_d, (0, 0.44, 2.3), (0, 0.9, 1.0), 0.025, 0.02, 4)  # water jet


FOUNTAINS = {"gurken": _fountain_gurken, "saeule": _fountain_saeule, "sturms": _fountain_sturms,
             "obelisk": _fountain_obelisk}


def _markt_brunnen(parts, x, y, g, m, yr=0):
    """Renaissance box fountains on the Marktplatz (Coburg-Marktplatz-Brunnen-W/O.jpg): tall octagonal
    sandstone trough with framed panels and corner pilasters under a heavy rim, a baluster stock with
    rings, a slim column and the heraldic lion with the town shield on top; spout pipe to the trough."""
    _, sand = parts("#c3bcae", year=yr)
    _, sand_d = parts("#a9a193", year=yr)
    _, water = parts("#5f7f8f", year=yr)
    _, metal = parts("#3c3f40", year=yr)
    R, rot = 2.1, math.pi / 8
    lathe(sand_d, x, y, [(R + 0.15, g - 1.0), (R + 0.15, g + 0.12), (R + 0.22, g + 0.12)], 8, rot)
    lathe(sand, x, y, [(R, g + 0.12), (R, g + 1.0), (R + 0.12, g + 1.08), (R + 0.12, g + 1.22), (R - 0.2, g + 1.22)], 8, rot)
    prism(water, ngon(x, y, R - 0.2, 8, rot), g + 0.12, g + 1.1, cap=True)
    for k in range(8):
        a0, a1 = rot + 2 * math.pi * k / 8, rot + 2 * math.pi * (k + 1) / 8
        p0 = np.array([x + R * math.cos(a0), y + R * math.sin(a0)])
        p1 = np.array([x + R * math.cos(a1), y + R * math.sin(a1)])
        u = (p1 - p0) / np.linalg.norm(p1 - p0)
        n = np.array([u[1], -u[0]])
        if np.dot((p0 + p1) / 2 - (x, y), n) < 0:
            n = -n
        L = float(np.linalg.norm(p1 - p0))
        _face_quad(sand_d, (p0 + p1) / 2, u, L * 0.32, g + 0.35, g + 0.85, 0.04, n)  # framed panel
        prism(sand_d, ngon(p0[0], p0[1], 0.13, 4, a0 + math.pi / 4), g + 0.12, g + 1.0, cap=False)  # pilaster
    prism(sand_d, ngon(x, y, 0.42, 4, math.pi / 4), g + 1.0, g + 1.6, cap=True)
    lathe(sand, x, y, [(0.3, g + 1.6), (0.36, g + 1.75), (0.22, g + 2.0), (0.32, g + 2.35), (0.36, g + 2.6),
                       (0.2, g + 2.9), (0.17, g + 3.6), (0.28, g + 3.75), (0.3, g + 3.85), (0.0, g + 3.85)], 10)
    for k in range(4):  # spout pipes
        a = math.pi / 2 * k + math.pi / 4
        _limb(metal, (x + 0.3 * math.cos(a), y + 0.3 * math.sin(a), g + 1.45),
              (x + 0.95 * math.cos(a), y + 0.95 * math.sin(a), g + 1.35), 0.03, 0.03, 4)
    _, arms = parts("#d2c9b5", year=yr)
    _lion(sand, _Frame(x, y, g + 3.85, (0.0, -1.0), 1.0), arms)


def monument_details(parts, height_at, rathaus_fp):
    """[(utm x, y, palette index, triangles)] for the monuments and fountains in MONUMENTS."""
    nodes, ways, rels, utm = load_osm()
    out = []
    for m in MONUMENTS:
        if "street_of" in m:
            xy = _on_street(*m["street_of"])
            if xy is None:
                continue
            x, y = xy
        else:
            if m["osm"] not in nodes:
                continue
            lon, lat, _ = nodes[m["osm"]]
            x, y = to_utm(lon, lat)
        g = float(height_at(x, y))
        yr = m.get("built", 0)
        if m["kind"] in FOUNTAINS:
            FOUNTAINS[m["kind"]](parts, m, x, y, g, yr)
        elif m["kind"] in ("statue", "rider"):
            _, stone = parts(m["stone"], year=yr)
            _, steps = parts(m["steps"], year=yr)
            _, bronze = parts("#4d5f55", year=yr)
            if m["face"] == "rathaus":
                f = np.array(rathaus_fp.centroid.coords[0]) - (x, y) if rathaus_fp is not None else np.array([0.0, -1.0])
            else:
                f = np.array(m["face"], dtype=np.float64)
            f /= np.linalg.norm(f)
            rot = math.atan2(f[1], f[0]) + math.pi / 4
            _pedestal(stone, steps, x, y, rot, g, m["width"], m["pedestal"])
            if m["kind"] == "statue":
                _standing(bronze, x, y, f, g + m["pedestal"], m["figure"], m.get("pose", "ernst1"))
            else:
                _rider(bronze, x, y, f, g + m["pedestal"], m["figure"])
        else:
            _markt_brunnen(parts, x, y, g, m, yr)
        out.append((x, y))
    return out


def details_callenberg(fp, sh, parts):
    lm = next(x for x in LANDMARKS if x["key"] == "callenberg")
    for t in cap_tops(lm, sh.surfaces):
        tower_haube(parts, t["poly"], t["z"], t["style"])


VESTE_COURT_C = (641185.0, 5569848.0)  # between the two courtyards
VESTE_WELL = (641230.0, 5569863.0)  # well house in the inner courtyard (DOP20: small hipped roof by the tree)
VESTE_CISTERN = (641127.5, 5569842.0)  # cistern south of the Herzoginbau (de.wikipedia Veste Coburg)
VESTE_SEQUOIA = (641219.0, 5569777.3)  # Mammutbaum by the gate, natural monument (OSM node 10601800441)


def details_veste(fp, sh, parts):
    """Veste Coburg: tower caps; the covered timber wall walks on the courtyard side of the curtain walls
    (their red lean-to roofs are in LoD2, the open timber gallery under them is not); the well house in the
    inner courtyard, the Renaissance cistern in the outer one and the giant sequoia at the gate."""
    from terrain import height_at as mesh_at
    lm = next(x for x in LANDMARKS if x["key"] == "veste")
    for t in cap_tops(lm, sh.surfaces):
        tower_haube(parts, t["poly"], t["z"], t["style"])
    _veste_galleries(parts, sh)
    _veste_well(parts, *VESTE_WELL, float(mesh_at(*VESTE_WELL)))
    _veste_cistern(parts, *VESTE_CISTERN, float(mesh_at(*VESTE_CISTERN)))
    _sequoia(parts, *VESTE_SEQUOIA, float(mesh_at(*VESTE_SEQUOIA)))


def _veste_galleries(parts, sh):
    """Wall walks (Veste_Coburg_Zisterne photos, Innenhof-20240811-RM-170809): under the lean-to roof of a
    curtain wall an open timber gallery juts out over the courtyard: posts, a rail, St. Andrew's crosses
    and brackets down to the wall, dark shade behind. Curtain walls = long, thin LoD2 buildings."""
    _, wood = parts("#6b4a33")
    _, shade = parts("#3a302a")
    for g, surfs in sh.bldgs or []:
        if 2 * g.area / g.length > 5.0 or g.length / 2 < 15.0:  # mean width, length: thin and long only
            continue
        one = Shell(surfs)
        one.inside = sh.inside
        roofs = one.roof_pts
        if not len(roofs):
            continue
        for w in _walls(one):
            top = _wall_top(w)
            if w["L"] < 4.0 or w["z1"] - top > 1.0 or not _faces(w, VESTE_COURT_C, 0.0):
                continue
            if top - w["z0"] < 4.0:
                continue
            # only where the lean-to roof hangs over this wall (roof points just above the eaves line)
            near = roofs[(np.abs((roofs[:, :2] - w["a"]) @ w["n"]) < 3.5) & (roofs[:, 2] > top + 0.3)]
            if not len(near):
                continue
            z1 = top - 0.1
            z0 = z1 - 2.1
            out = 0.7
            o = w["a"] + w["n"] * out
            _face_quad(shade, w["a"] + w["u"] * w["L"] / 2, w["u"], w["L"] / 2 - 0.1, z0, z1, 0.15, w["n"])
            obox(wood, w["a"] + w["u"] * w["L"] / 2, w["u"], w["n"], w["L"] - 0.2, 0.0, out + 0.15, z0 - 0.25, z0)  # floor
            _beam(wood, o, w["u"], w["n"], 0.1, z0 + 1.0, w["L"] - 0.1, z0 + 1.0, 0.12, off=0.12)  # rail
            _beam(wood, o, w["u"], w["n"], 0.1, z1 - 0.1, w["L"] - 0.1, z1 - 0.1, 0.18, off=0.12)  # wall plate
            k = max(1, int(round(w["L"] / 1.8)))
            xs = np.linspace(0.15, w["L"] - 0.15, k + 1)
            for j, x in enumerate(xs):
                _beam(wood, o, w["u"], w["n"], x, z0, x, z1, 0.16, off=0.14)  # post
                p = w["a"] + w["u"] * x
                _limb(wood, (*(p + w["n"] * 0.1), z0 - 1.3), (*(p + w["n"] * (out + 0.1)), z0 - 0.15), 0.08, 0.08, 4)  # bracket
                if j < k and j % 2 == 0:  # St. Andrew's cross under the rail
                    _beam(wood, o, w["u"], w["n"], x, z0, xs[j + 1], z0 + 1.0, 0.09, off=0.13)
                    _beam(wood, o, w["u"], w["n"], x, z0 + 1.0, xs[j + 1], z0, 0.09, off=0.13)


def _veste_well(parts, x, y, g):
    """Well house over the oldest well of the Veste (Commons "Brunnen (Veste Coburg).jpg"): round sandstone
    curb, four timber posts, a hipped roof of red-brown tiles with wide eaves and a small finial."""
    _, stone = parts("#bcab8c")
    _, dark = parts("#232427")
    _, wood = parts("#5a3e2b")
    _, roof = parts("#8f4733")
    lathe(stone, x, y, [(1.25, g - 0.5), (1.25, g + 0.8), (1.4, g + 0.8), (1.4, g + 0.95), (0.0, g + 0.95)], 10)
    lathe(dark, x, y, [(0.95, g + 0.96), (0.0, g + 0.97)], 10)
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = (x + sx * 1.15, y + sy * 1.15)
            prism(wood, ngon(*q, 0.14, 4, math.pi / 4), g + 0.9, g + 2.9)
    obox(wood, (x, y), (1.0, 0.0), (0.0, 1.0), 2.7, -1.35, 1.35, g + 2.75, g + 2.95)  # beam frame
    sq = ngon(x, y, 2.75, 4, math.pi / 4)  # eaves 1.95 m out from the centre
    pyramid(roof, sq, g + 2.95, 2.0)
    prism(roof, sq, g + 2.8, g + 2.95, cap=False)
    lathe(wood, x, y, [(0.08, g + 4.8), (0.12, g + 5.2), (0.0, g + 5.4)], 6)


def _veste_cistern(parts, x, y, g):
    """Cistern of the outer courtyard (Commons Coburg-Veste-Zisternenschacht-westl-Innenhof.jpg): round
    sandstone curb, three columns with a Renaissance canopy: entablature, a curved hood and a knob."""
    _, stone = parts("#b7aa92")
    _, light = parts("#c9bda4")
    _, dark = parts("#232427")
    lathe(stone, x, y, [(1.1, g - 0.5), (1.1, g + 0.85), (1.22, g + 0.85), (1.22, g + 1.0), (0.0, g + 1.0)], 10)
    lathe(dark, x, y, [(0.85, g + 1.01), (0.0, g + 1.02)], 10)
    for k in range(3):
        a = math.pi / 2 + k * 2 * math.pi / 3
        q = (x + 1.05 * math.cos(a), y + 1.05 * math.sin(a))
        lathe(light, *q, [(0.22, g + 0.9), (0.22, g + 1.15), (0.14, g + 1.3), (0.12, g + 2.6), (0.2, g + 2.75),
                          (0.2, g + 2.9)], 8)
    lathe(light, x, y, [(1.35, g + 2.9), (1.35, g + 3.25), (1.45, g + 3.25), (1.45, g + 3.4), (1.2, g + 3.4)], 12)
    lathe(stone, x, y, [(1.2, g + 3.4), (1.0, g + 3.8), (0.55, g + 4.15), (0.2, g + 4.3), (0.0, g + 4.32)], 12)
    lathe(light, x, y, [(0.12, g + 4.3), (0.22, g + 4.5), (0.12, g + 4.7), (0.0, g + 4.75)], 8)


def _sequoia(parts, x, y, g):
    """The giant sequoia by the Veste gate (Commons "Mammutbaum - Veste Coburg.jpg"): a slim, dense dark
    green cone some 30 m tall on a red-brown trunk, its crown reaching low down."""
    _, bark = parts("#7a4a32")
    _, dark = parts("#2f4a2b")
    _, mid = parts("#3b5a33")
    lathe(bark, x, y, [(1.0, g - 0.5), (0.8, g + 3.0), (0.45, g + 26.0), (0.0, g + 30.0)], 7)
    for k, (r, z0, h, col) in enumerate(((4.6, 3.0, 10.0, dark), (4.0, 9.0, 9.5, mid), (3.2, 15.0, 8.5, dark),
                                         (2.3, 21.0, 7.5, mid), (1.3, 26.0, 6.5, dark))):
        lathe(col, x, y, [(r * 0.55, g + z0), (r, g + z0 + 1.2), (0.0, g + z0 + h)], 7, k * 0.45)


# --------------------------------------------------------------------------- towers and buildings from the
# list of listed buildings (Tobias 14.12.)
def _disc(out, c, u, n, r, z, off, k=12):
    """Flat round disc in a facade plane (clock faces, rose windows)."""
    o = np.asarray(c) + n * off
    pts = [(*(o + u * r * math.cos(2 * math.pi * j / k)), z + r * math.sin(2 * math.pi * j / k)) for j in range(k)]
    for j in range(k):
        _tri(out, (*o, z), pts[j], pts[(j + 1) % k])


def _square_tower(sh):
    """Centre, the four outer walls (sorted by their normal's angle) and top of a square LoD2 tower shaft."""
    walls = [w for w in _walls(sh) if w["z0"] < sh.ground + 1.0 and w["L"] > 3.0]
    if not walls:
        return None, [], sh.top
    top = max(_wall_top(w) for w in walls)
    shaft = [w for w in walls if _wall_top(w) > top - 0.5]
    c = np.mean([w["a"] + w["u"] * w["L"] / 2 for w in shaft], axis=0)
    return c, sorted(shaft, key=lambda w: math.atan2(w["n"][1], w["n"][0])), top


def details_bismarck(fp, sh, parts):
    """Bismarckturm (de.wikipedia Bismarckturm (Coburg)): square pylon of grey-white sandstone on a two-step
    podium (11.5 and 8.9 m square, 0.8 m each), heavy three-quarter columns on the four edges, a plain
    entablature with an echinus under the stepped top (LoD2), the bronze imperial eagle in a yellow sandstone
    panel on the east side towards the town, the door with twelve steps on the west, light slits north and
    south."""
    _, stone = parts("wall")
    _, step = parts("#bdb7a8")
    _, yellow = parts("#d6bf86")
    _, bronze = parts("#5d5a44")
    _, dark = parts("#2e2f31")
    c, walls, top = _square_tower(sh)
    if c is None:
        return
    w0 = max(walls, key=lambda w: w["L"])
    u, v = w0["u"], w0["n"]
    g = sh.ground
    for size, z0 in ((11.5, g - 0.6), (8.9, g + 0.8)):  # podium steps
        obox(step, c, u, v, size, -size / 2, size / 2, z0, z0 + 0.8 + (0.6 if z0 < g else 0.0))
    half = max(w["L"] for w in walls) / 2
    z_c0, z_c1 = g + 3.2, top - 1.3
    for sx in (-1, 1):  # three-quarter columns on the edges
        for sy in (-1, 1):
            q = c + u * sx * (half - 0.1) + v * sy * (half - 0.1)
            lathe(stone, q[0], q[1], [(0.72, g + 1.6), (0.72, z_c0), (0.58, z_c0 + 0.3), (0.55, z_c1 - 0.4),
                                      (0.7, z_c1 - 0.1), (0.7, z_c1)], 10)
    obox(stone, c, u, v, 2 * half + 0.5, -half - 0.25, half + 0.25, top - 1.3, top - 0.15)  # entablature
    obox(step, c, u, v, 2 * half + 0.8, -half - 0.4, half + 0.4, top - 0.15, top + 0.1)
    for w in walls:
        m = w["a"] + w["u"] * w["L"] / 2
        if w["n"][0] > 0.7:  # east: eagle in a yellow panel
            _face_quad(yellow, m, w["u"], 1.5, top - 7.5, top - 3.6, 0.12, w["n"])
            _face_quad(bronze, m, w["u"], 0.9, top - 6.9, top - 4.6, 0.2, w["n"])
            _tri(bronze, (*(m + w["n"] * 0.2 - w["u"] * 1.3), top - 4.9), (*(m + w["n"] * 0.2 + w["u"] * 1.3), top - 4.9),
                 (*(m + w["n"] * 0.2), top - 4.2))
        elif w["n"][0] < -0.7:  # west: door with the steps up to it
            _arch(dark, m, w["u"], w["n"], 1.3, 2.4, g + 1.6, 0.12, pointed=False, k=3)
            for k in range(4):
                obox(step, m + w["n"] * (0.5 + k * 0.45), w["u"], w["n"], 1.8, 0.0, 0.5, g + 1.6 - (k + 1) * 0.4, g + 1.6 - k * 0.4)
        else:  # light slits
            _face_quad(dark, m, w["u"], 0.12, top - 9.0, top - 6.0, 0.12, w["n"])


def details_eckardt(fp, sh, parts):
    """Eckardtsturm (Coburg-Eckardtsturm.jpg, west front): square tower of grey sandstone ashlar, a
    projecting rusticated base storey with a pointed portal, arrow slits on every side, on the west a
    Gothic window under a small canopy, the crenellated top (parapet)."""
    _, stone = parts("#9d9381")
    _, dark = parts("#2f2e2c")
    _, trim = parts("#b9b09e")
    c, walls, top = _square_tower(sh)
    if c is None:
        return
    g = sh.ground
    for w in walls:
        m = w["a"] + w["u"] * w["L"] / 2
        obox(stone, m, w["u"], w["n"], w["L"] + 0.6, -0.4, 0.3, g - 0.5, g + 4.2)  # rusticated base
        obox(trim, m, w["u"], w["n"], w["L"] + 0.6, -0.4, 0.38, g + 4.0, g + 4.35)
        for zs in (g + 7.0, g + 11.0):  # arrow slits
            _face_quad(dark, m, w["u"], 0.1, zs, zs + 1.2, 0.08, w["n"])
        if w["n"][0] < -0.7:  # west: portal and the Gothic window
            _arch(trim, m, w["u"], w["n"], 1.9, 3.1, g, 0.34, pointed=True, k=3)
            _arch(dark, m, w["u"], w["n"], 1.4, 2.7, g, 0.4, pointed=True, k=3)
            zw = top - 5.5
            _arch(trim, m, w["u"], w["n"], 1.4, 2.4, zw - 0.2, 0.1, pointed=True, k=3)
            _arch(dark, m, w["u"], w["n"], 0.9, 1.9, zw, 0.16, pointed=True, k=3)
            obox(trim, m, w["u"], w["n"], 1.8, 0.0, 0.5, zw - 0.6, zw - 0.3)  # sill on corbels
            _tri(trim, (*(m + w["n"] * 0.45 - w["u"] * 0.95), zw + 2.3), (*(m + w["n"] * 0.45 + w["u"] * 0.95), zw + 2.3),
                 (*(m + w["n"] * 0.45), zw + 3.3))  # canopy


def details_mausoleum(fp, sh, parts):
    """Herzogliches Mausoleum (Coburg-Mausoleum.jpg): Romanesque-revival basilica; on the east gable towards
    the cemetery path a porch with three round arches between pillars and a flight of steps, a round-arched
    frieze under the gable and a cross on its apex."""
    _, wall = parts("wall")
    _, roof = parts("roof")
    _, dark = parts("#2b2a29")
    _, trim = parts("#d5c4a6")
    ws = [w for w in _walls(sh) if w["n"][0] > 0.8 and w["L"] > 6.0]
    if not ws:
        return
    w = max(ws, key=lambda w: w["z1"])
    m = w["a"] + w["u"] * w["L"] / 2
    u, n = w["u"], w["n"]
    g = sh.ground
    W, D, H = w["L"] - 0.4, 3.4, 6.2
    obox(wall, m, u, n, W, 0.0, D, g - 0.3, g + H)  # porch
    a, b = m - u * (W / 2 + 0.2) + n * D, m + u * (W / 2 + 0.2) + n * D
    for p, q in ((a, b),):  # low pitched roof of the porch
        a0, b0 = m - u * (W / 2 + 0.2), m + u * (W / 2 + 0.2)
        _tri(roof, (*a0, g + H), (*a, g + H), (*(m + n * D), g + H + 1.6))
        _tri(roof, (*a0, g + H), (*(m + n * D), g + H + 1.6), (*m, g + H + 1.6))
        _tri(roof, (*b0, g + H), (*m, g + H + 1.6), (*(m + n * D), g + H + 1.6))
        _tri(roof, (*b0, g + H), (*(m + n * D), g + H + 1.6), (*b, g + H))
    _tri(wall, (*a, g + H), (*b, g + H), (*(m + n * D), g + H + 1.6))  # porch gable
    for j in (-1, 0, 1):
        c = m + u * j * W / 3.2 + n * D
        _arch(dark, c, u, n, 2.0, 4.0, g + 0.2, 0.02, pointed=False, k=4)
    for k in range(5):  # steps
        obox(trim, m + n * (D + 0.4 * k), u, n, W * 0.8, 0.0, 0.42, g - 0.3 - (k + 1) * 0.18, g - k * 0.18)
    r = w["ring"]
    apex = r[np.argmax(r[:, 2])]
    q = np.array(apex[:2]) + n * 0.1
    obox(trim, q, u, n, 0.22, -0.11, 0.11, apex[2], apex[2] + 2.0)  # cross
    obox(trim, q, u, n, 1.1, -0.11, 0.11, apex[2] + 1.2, apex[2] + 1.42)
    top = _wall_top(w)
    for k in range(9):  # round-arched frieze up the gable edges
        f = (k + 0.5) / 9
        for sgn in (-1, 1):
            x = sgn * (w["L"] / 2) * (1 - f)
            z = top + (apex[2] - top) * f
            _face_quad(trim, m + u * x, u, 0.25, z - 0.55, z - 0.25, 0.1, n)
    _disc(trim, m, u, n, 1.1, top + 1.6, 0.1)  # round window in the gable


POST_FRONT = np.array([-0.789, 0.614])  # outward normal of the Hindenburgstraße front (looks west-north-west)
POST_STOREYS = (0.9, 4.4, 7.7, 11.0, 14.3)  # window sills above the ground: ground floor and four upper floors


def _post_normal(sh, w):
    """Outward normal of a wall of the post complex: _walls guesses it from the shell's centre, which fails
    in the corners of the L-shaped plan; the roof goes on (higher than the wall's middle) on the inner side."""
    mid = w["a"] + w["u"] * w["L"] / 2
    zm = (w["z0"] + _wall_top(w)) / 2
    inner = [(_roof_z(sh, *(mid + w["n"] * s * 1.2)) or -1e9) > zm for s in (1, -1)]
    return -w["n"] if inner[0] and not inner[1] else w["n"]


def _post_window(glass, frame, c, u, n, W, z0, H, panes, off=0.2, transom=True):
    """Window of the Neue Sachlichkeit: flush, white frame, slim mullions, a transom under the top lights."""
    _face_quad(frame, c, u, W / 2 + 0.12, z0 - 0.12, z0 + H + 0.12, off, n)
    _face_quad(glass, c, u, W / 2, z0, z0 + H, off + 0.1, n)
    for k in range(1, panes):
        x = -W / 2 + W * k / panes
        _beam(frame, c, u, n, x, z0, x, z0 + H, 0.09, off=off + 0.2)
    if transom:
        _beam(frame, c, u, n, -W / 2, z0 + H * 0.72, W / 2, z0 + H * 0.72, 0.08, off=off + 0.2)


# block letters for names on fronts: strokes (x0, z0, x1, z1) in a unit box
STROKES = {"P": [(0, 0, 0, 1), (0, 1, 1, 1), (1, 1, 1, 0.5), (1, 0.5, 0, 0.5)],
           "O": [(0, 0, 0, 1), (0, 1, 1, 1), (1, 1, 1, 0), (1, 0, 0, 0)],
           "S": [(1, 1, 0, 1), (0, 1, 0, 0.5), (0, 0.5, 1, 0.5), (1, 0.5, 1, 0), (1, 0, 0, 0)],
           "T": [(0, 1, 1, 1), (0.5, 1, 0.5, 0)],
           "H": [(0, 0, 0, 1), (1, 0, 1, 1), (0, 0.5, 1, 0.5)],
           "F": [(0, 0, 0, 1), (0, 1, 1, 1), (0, 0.5, 0.75, 0.5)],
           "B": [(0, 0, 0, 1), (0, 1, 0.8, 1), (0.8, 1, 0.8, 0.5), (0, 0.5, 1, 0.5), (1, 0.5, 1, 0), (1, 0, 0, 0)],
           "R": [(0, 0, 0, 1), (0, 1, 1, 1), (1, 1, 1, 0.5), (1, 0.5, 0, 0.5), (0.4, 0.5, 1, 0)],
           "A": [(0, 0, 0, 1), (0, 1, 1, 1), (1, 1, 1, 0), (0, 0.5, 1, 0.5)],
           "U": [(0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1)],
           "C": [(1, 1, 0, 1), (0, 1, 0, 0), (0, 0, 1, 0)],
           "G": [(1, 1, 0, 1), (0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 1, 0.5), (1, 0.5, 0.5, 0.5)]}


def _post_letters(out, c, r, n, z, h, text, step, off=0.3):
    """Block letters in a facade plane (STROKES; a space leaves a gap), centred at c, r pointing to the
    reader's right."""
    w, b = h * 0.55, 0.15
    for k, ch in enumerate(text):
        x0 = (k - (len(text) - 1) / 2) * step - w / 2
        for xa, za, xb, zb in STROKES.get(ch, ()):
            _beam(out, c, r, n, x0 + xa * w, z + za * h, x0 + xb * w, z + zb * h, b, off=off)


def _post_sun(gold, face, dark, c, u, n, z, R=0.75):
    """The tower clock: white dial with dark hands in a golden sun with twelve rays."""
    o = np.asarray(c) + n * 0.3
    for j in range(12):
        a = 2 * math.pi * j / 12
        d = np.array([math.cos(a), math.sin(a)])
        e = np.array([-d[1], d[0]]) * 0.17
        p0, p1, p2 = d * R * 0.95 + e, d * R * 0.95 - e, d * R * 1.75
        _tri(gold, *[(*(o + u * q[0]), z + q[1]) for q in (p0, p1, p2)])
    _disc(gold, c, u, n, R * 1.05, z, 0.32)
    _disc(face, c, u, n, R * 0.85, z, 0.38)
    _beam(dark, c, u, n, 0.0, z, 0.0, z + R * 0.7, 0.09, off=0.44)
    _beam(dark, c, u, n, 0.0, z, R * 0.5, z - R * 0.15, 0.09, off=0.44)


def details_post(fp, sh, parts):
    """Ehemalige Hauptpost (Coburg-Hindenburgstr-6.jpg, Hauptpost Coburg Hof.jpg; Robert Simm 1929-31):
    white flush front with wide white-framed windows on five floors, pairs of narrow vents in the attic,
    a dark sheet-metal eave, three round-arched doors under the letters POST, a granite plinth. The stair
    tower at the north end rises above the roof with a flat cap, a flag pole and the sun clock on two sides.
    Behind it the low parcel hall: grey render below, a glass band between dark brown metal above, the
    loading bays under a canopy on the yard side and ridge lights on the roof."""
    _, frame = parts("#f6f5f0")
    _, glass = parts("#39404a")
    _, dark = parts("#2d2e32")
    _, plinth = parts("#a7a49c")
    _, vent = parts("#55585e")
    _, gold = parts("#c9a03c")
    _, face = parts("#f4f1ea")
    _, grey = parts("#cdc8bd")
    _, brown = parts("#4b3b34")
    _, red = parts("#8a3b2e")
    _, door = parts("#6a2c28")
    _, light = parts("#e2ded4")
    _, ramp = parts("#b3aea4")
    _, zinc = parts("#a9adb1")
    g = sh.ground
    walls = []
    for w in _walls(sh):
        if w["L"] < 2.5:
            continue
        n = _post_normal(sh, w)
        if np.dot(n, w["n"]) < 0:  # keep a, u, n right-handed after the flip
            w = {**w, "a": w["a"] + w["u"] * w["L"], "u": -w["u"]}
        w["n"] = n
        w["top"] = _wall_top(w)
        if any(_party_wall(w["a"] + w["u"] * w["L"] * f, n, gap) for f in (0.2, 0.5, 0.8) for gap in (0.6, 1.5)):
            continue
        walls.append(w)
    if not walls:
        return
    tower_z = sh.top
    # the front: LoD2 splits it into several slightly kinked rings; measure it as one strip along u
    U = np.array([POST_FRONT[1], -POST_FRONT[0]])  # along the front, south to north (the reader's left)
    front = [w for w in walls if np.dot(w["n"], POST_FRONT) > 0.95 and w["z0"] < g + 1.0 and w["top"] > g + 15.0]
    O = min((w["a"] if np.dot(w["u"], U) > 0 else w["a"] + w["u"] * w["L"] for w in front), key=lambda p: float(p @ U))
    segs = []
    for w in front:
        a, u = (w["a"], w["u"]) if np.dot(w["u"], U) > 0 else (w["a"] + w["u"] * w["L"], -w["u"])
        segs.append((float((a - O) @ U), w["L"], a, u, w))
    segs.sort(key=lambda s: s[0])

    def at(x):
        """point on the front x m north of its south corner, the wall's direction and normal"""
        for t0, L, a, u, w in segs:
            if x <= t0 + L + 0.05:
                return a + u * (x - t0), u, w["n"]
        t0, L, a, u, w = segs[-1]
        return a + u * (x - t0), u, w["n"]

    towers = [s for s in segs if s[4]["z1"] > tower_z - 0.5]
    x_t = towers[0][0] if towers else segs[-1][0] + segs[-1][1]  # tower front starts here
    x_end = segs[-1][0] + segs[-1][1]
    caps = [r[0] for k, r in sh.surfaces if k == "RoofSurface" and r[0][:, 2].min() > tower_z - 0.3]
    if caps:  # LoD2's tower ring also takes in a piece of the main front: the shaft starts at its cap
        x_t = max(x_t, min(float((p - O) @ U) for p in caps[0][:, :2]))
    top = min(s[4]["top"] for s in segs if s[0] < x_t)
    # main front: 11 window axes, the ground floor with three arched doors under POST
    nax = max(1, round(x_t / 3.7))
    sp = x_t / nax
    door_ax = round(x_t - 16.6) / sp  # the doors stand about 16 m south of the tower
    door_ax = int(min(nax - 2, max(1, door_ax)))
    xd = (door_ax + 0.5) * sp
    for j in range(nax):
        xc = (j + 0.5) * sp
        c, u, n = at(xc)
        for k, zs in enumerate(POST_STOREYS):
            if k == 0 and abs(xc - xd) < sp * 1.2:
                continue
            _post_window(glass, frame, c, u, n, 2.7 if k == 0 else 2.4, g + zs, 2.0 if k == 0 else 1.6, 4 if k == 0 else 3)
        for o in (-0.45, 0.45):  # attic vents
            _face_quad(vent, c + u * o, u, 0.11, top - 1.55, top - 0.75, 0.2, n)
    c, u, n = at(xd)
    R = -u  # text runs to the reader's right, i.e. south
    for k in (-1, 0, 1):
        cc = c + R * k * 2.1
        _arch(light, cc, u, n, 1.95, 3.45, g + 0.25, 0.18, pointed=False, k=4)
        _arch(dark, cc, u, n, 1.55, 3.2, g + 0.3, 0.3, pointed=False, k=4)
        _extrude(ramp, cc, u, n, [(-1.2, g - 0.2), (1.2, g - 0.2), (1.2, g + 0.3), (-1.2, g + 0.3)], 0.0, 1.2)
    _post_letters(dark, c, R, n, g + 3.9, 0.75, "POST", 2.1)
    # granite plinth and dark eave along the whole front
    for t0, L, a, u, w in segs:
        _beam(plinth, a, u, w["n"], 0.0, g - 0.1, L, g - 0.1, 1.2, off=0.16)
        if t0 < x_t - 0.5:
            _beam(dark, a, u, w["n"], 0.0, w["top"] - 0.05, min(L, x_t - t0), w["top"] - 0.05, 0.3, off=0.4)
    # the tower: a column of small stair windows, the flat cap, the clocks, a flag pole
    tw = [w for w in walls if w["z1"] > tower_z - 0.5 and w["top"] > tower_z - 6.0 and w["L"] > 3.0]
    tfront = next((w for w in tw if np.dot(w["n"], POST_FRONT) > 0.95), None)
    if tfront is not None:
        xm = (x_t + x_end) / 2
        c, u, n = at(xm)
        _face_quad(light, c + u * 1.6, u, 0.85, g - 0.1, g + 2.6, 0.18, n)  # the tower door
        _face_quad(dark, c + u * 1.6, u, 0.6, g, g + 2.4, 0.28, n)
        # the sun sits on the part of the front that rises above the main roof (under the tower's cap)
        xs = float((caps[0][:, :2].mean(axis=0) - O) @ U) if caps else xm
        cs, us, ns = at(min(max(xs, x_t + 1.8), x_end - 1.8))
        _post_sun(gold, face, dark, cs, us, ns, tower_z - 2.2)
    side = max((w for w in tw if abs(np.dot(w["n"], POST_FRONT)) < 0.4), key=lambda w: w["L"], default=None)
    if side is not None:
        _post_sun(gold, face, dark, side["a"] + side["u"] * side["L"] / 2, side["u"], side["n"], tower_z - 2.2)
    for kind, rings in sh.surfaces:
        r = rings[0]
        if kind == "RoofSurface" and len(r) >= 3 and r[:, 2].min() > tower_z - 0.3:
            cap = Polygon(r[:, :2]).buffer(0.35, join_style=2)
            if cap.geom_type == "Polygon":
                prism(dark, list(cap.exterior.coords)[:-1], tower_z - 0.1, tower_z + 0.3)
                cx, cy = cap.centroid.x, cap.centroid.y
                prism(zinc, ngon(cx, cy, 0.07, 6), tower_z + 0.3, tower_z + 7.5)
    # all other walls
    done = {id(w) for w in front + tw}
    for w in walls:
        if id(w) in done:
            continue
        L, n, u, a = w["L"], w["n"], w["u"], w["a"]
        depth = float((a + u * L / 2 - O) @ POST_FRONT)  # behind the front line (negative)
        hall = depth < -13.0 and w["z1"] < g + 10.5
        if hall and w["z0"] > g + 4.0:  # upper floor of the parcel hall: glass band in dark metal
            _face_quad(brown, a + u * L / 2, u, L / 2, w["z0"] + 0.05, w["top"], 0.18, n)
            k = max(1, round(L / 1.6))
            _face_quad(red, a + u * L / 2, u, L / 2 - 0.3, w["z0"] + 0.9, w["top"] - 1.0, 0.28, n)
            for j in range(k):
                _face_quad(glass, a + u * L * (j + 0.5) / k, u, L / k / 2 - 0.1, w["z0"] + 0.98, w["top"] - 1.08, 0.36, n)
            continue
        if hall and w["top"] > g + 8.0:  # yard side: loading bays under a canopy, the glass band above
            zc = g + 4.6
            _face_quad(brown, a + u * L / 2, u, L / 2, zc, w["top"], 0.18, n)
            _face_quad(red, a + u * L / 2, u, L / 2 - 0.3, zc + 0.9, w["top"] - 1.0, 0.28, n)
            k = max(1, round(L / 1.6))
            for j in range(k):
                _face_quad(glass, a + u * L * (j + 0.5) / k, u, L / k / 2 - 0.1, zc + 0.98, w["top"] - 1.08, 0.36, n)
            _face_quad(grey, a + u * L / 2, u, L / 2, g - 0.2, zc, 0.18, n)
            _extrude(brown, a, u, n, [(0.0, zc - 0.1), (L, zc - 0.1), (L, zc + 0.5), (0.0, zc + 0.5)], 0.1, 2.6)
            _extrude(ramp, a, u, n, [(0.3, g - 0.3), (L - 0.3, g - 0.3), (L - 0.3, g + 1.0), (0.3, g + 1.0)], 0.1, 2.2)
            nb = max(1, round(L / 3.8))
            for j in range(nb):
                c = a + u * L * (j + 0.5) / nb
                _face_quad(door, c, u, L / nb / 2 - 0.55, g + 1.0, zc - 0.6, 0.28, n)
                _face_quad(glass, c, u, L / nb / 2 - 0.85, g + 2.4, zc - 0.9, 0.38, n)
                _face_quad(light, c + u * L / nb / 2, u, 0.35, g + 1.0, zc - 0.1, 0.32, n)
            continue
        if hall:  # ground floor of the hall: grey render, a row of windows
            _face_quad(grey, a + u * L / 2, u, L / 2, g - 0.2, w["top"] - 0.05, 0.16, n)
            k = int(L // 4.2)
            for j in range(k):
                _post_window(glass, red, a + u * L * (j + 0.5) / k, u, n, 2.4, g + 1.7, 1.5, 3, off=0.26)
            continue
        if w["L"] < 3.0:
            continue
        rows = [z for z in POST_STOREYS if g + z > w["z0"] + 0.4 and g + z + 1.6 < w["top"] - 0.6]
        if w["top"] < g + 12.0:  # the lower north wing: three floors
            rows = [z for z in (1.0, 3.9, 6.6) if g + z > w["z0"] + 0.4 and g + z + 1.4 < w["top"] - 0.4]
        k = max(1, round(L / 3.6))
        for j in range(k):
            c = a + u * L * (j + 0.5) / k
            for zs in rows:
                _post_window(glass, frame, c, u, n, 2.0, g + zs, 1.5 if w["top"] < g + 12.0 else 1.6, 3)
            if w["top"] > g + 15.0:
                for o in (-0.45, 0.45):
                    _face_quad(vent, c + u * o, u, 0.11, w["top"] - 1.55, w["top"] - 0.75, 0.2, n)
        _beam(dark, a, u, n, 0.0, w["top"] - 0.05, L, w["top"] - 0.05, 0.3, off=0.4)
    # ridge lights on the hall roof (the saw-tooth row behind the glass band)
    hall_roof = [r[0] for k, r in sh.surfaces if k == "RoofSurface" and abs(r[0][:, 2].mean() - (g + 9.5)) < 0.6
                 and float((r[0][:, :2].mean(axis=0) - O) @ POST_FRONT) < -13.0]
    for r in hall_roof:
        poly = Polygon(r[:, :2]).buffer(-1.5)
        if poly.is_empty or poly.geom_type != "Polygon":
            continue
        zr = float(r[:, 2].max())
        # along the hall's long side (the yard front, normal like the hall's long walls)
        ax = np.array([POST_FRONT[1], -POST_FRONT[0]])
        cr = np.array(poly.centroid.coords[0])
        ts = (np.array(poly.exterior.coords) - cr) @ ax
        ns = (np.array(poly.exterior.coords) - cr) @ POST_FRONT
        for j in range(5):
            off = ns.min() + (ns.max() - ns.min()) * (j + 0.5) / 5
            p0, p1 = cr + POST_FRONT * off + ax * (ts.min() + 1.0), cr + POST_FRONT * off + ax * (ts.max() - 1.0)
            _slab(zinc, p0, p1, zr, zr + 0.2, zr, zr + 0.2, 1.0)
            for q0, q1 in ((p0, p1),):
                v = POST_FRONT * 1.0
                a0, a1, b0, b1 = q0 - v, q1 - v, q0 + v, q1 + v
                _tri(zinc, (*a0, zr + 0.2), (*a1, zr + 0.2), (*q1, zr + 1.1))
                _tri(zinc, (*a0, zr + 0.2), (*q1, zr + 1.1), (*q0, zr + 1.1))
                _tri(zinc, (*b1, zr + 0.2), (*b0, zr + 0.2), (*q0, zr + 1.1))
                _tri(zinc, (*b1, zr + 0.2), (*q0, zr + 1.1), (*q1, zr + 1.1))
                _tri(zinc, (*a0, zr + 0.2), (*q0, zr + 1.1), (*b0, zr + 0.2))
                _tri(zinc, (*a1, zr + 0.2), (*b1, zr + 0.2), (*q1, zr + 1.1))


HOFBRAU_FRONT = np.array([1.0, 0.0])  # the long east front towards the Itz valley (name, canopy, stair)


def details_hofbrau(fp, sh, parts):
    """Hofbrauhaus, Campus Design (Coburg-Hofbrauhaus.jpg): on the grey standing-seam roof rows of flat
    skylights and the round ventilation cap of the old brewery near the north end of the ridge; on the east
    front the name HOFBRAUHAUS COBURG between the second and third floor, a glass canopy over the entrance
    and the outside stair that climbs along the front to it."""
    _, glass = parts("#4d6170")
    _, frame = parts("#b9bdc1")
    _, brick = parts("#a4553f")
    _, dark = parts("#3a3c40")
    _, letters = parts("#6a5f52")
    _, stone = parts("#cbbf9f")
    _, rail = parts("#55585d")
    for kind, rings in sh.surfaces:
        r = rings[0]
        if kind != "RoofSurface" or len(r) < 3:
            continue
        nrm = np.cross(r[1] - r[0], r[2] - r[0])
        if np.linalg.norm(nrm) < 1e-6:
            continue
        nrm = nrm / np.linalg.norm(nrm)
        if nrm[2] < 0:
            nrm = -nrm
        if nrm[2] > 0.97 or nrm[2] < 0.3:  # flat or (almost) vertical pieces
            continue
        u = np.array([-nrm[1], nrm[0], 0.0])
        u /= np.linalg.norm(u)  # along the eave
        v = np.cross(nrm, u)  # up the slope
        o = r.mean(axis=0)
        st = np.column_stack([(r - o) @ u, (r - o) @ v])
        if np.ptp(st[:, 0]) < 14 or np.ptp(st[:, 1]) < 4:
            continue
        t0 = st[:, 1].min() + np.ptp(st[:, 1]) * 0.45
        poly = Polygon(st)
        x = st[:, 0].min() + 4.0
        while x < st[:, 0].max() - 4.0:
            if poly.contains(Polygon([(x - 1.3, t0 - 0.9), (x + 1.3, t0 - 0.9), (x + 1.3, t0 + 0.9), (x - 1.3, t0 + 0.9)])):
                for col, hw, hh, off in ((frame, 1.3, 0.9, 0.12), (glass, 1.1, 0.72, 0.16)):
                    c = o + u * x + v * t0 + nrm * off
                    q = [c - u * hw - v * hh, c + u * hw - v * hh, c + u * hw + v * hh, c - u * hw + v * hh]
                    _tri(col, tuple(q[0]), tuple(q[1]), tuple(q[2]))
                    _tri(col, tuple(q[0]), tuple(q[2]), tuple(q[3]))
            x += 6.5
    # ventilation cap on the ridge of the main roof (the largest roof plane), towards its north end
    roofs = [rg[0] for k, rg in sh.surfaces if k == "RoofSurface" and len(rg[0]) >= 3]
    main = max(roofs, key=lambda r: np.ptp(r[:, 0]) + np.ptp(r[:, 1]), default=None)
    if main is not None:
        top = main[main[:, 2] > main[:, 2].max() - 0.3]
        p = top[top[:, 1].argmax()] * 0.8 + top[top[:, 1].argmin()] * 0.2
        x, y, z = float(p[0]), float(p[1]), float(main[:, 2].max())
        prism(brick, ngon(x, y, 1.0, 10), z - 1.0, z + 1.6)
        for k in range(4):  # louvred rings, wider at the bottom
            rr = 1.45 - 0.12 * k
            prism(dark, ngon(x, y, rr, 12), z + 1.6 + 0.55 * k, z + 1.75 + 0.55 * k)
            prism(brick, ngon(x, y, 0.75, 10), z + 1.75 + 0.55 * k, z + 2.15 + 0.55 * k, cap=False)
        prism(dark, ngon(x, y, 1.1, 12), z + 3.8, z + 4.0)
        pyramid(dark, ngon(x, y, 0.5, 8), z + 4.0, 0.5)
    # the east front: the longest run of walls facing east, at its middle the entrance
    front = [w for w in _walls(sh) if np.dot(w["n"], HOFBRAU_FRONT) > 0.95 and w["z1"] - w["z0"] > 12.0]
    if not front:
        return
    xf = max(float(w["a"][0]) for w in front)  # the outer face (inner walls of the annex face east as well)
    front = [w for w in front if float(w["a"][0]) > xf - 1.0]
    ys = [float(w["a"][1] + w["u"][1] * t) for w in front for t in (0.0, w["L"])]
    y0, y1 = min(ys), max(ys)
    g = sh.ground
    n3 = np.array([1.0, 0.0])
    R = np.array([0.0, 1.0])  # the reader's right on an east front is north
    ym = (y0 + y1) / 2
    c = np.array([xf, ym])
    _post_letters(letters, c, R, n3, g + 11.6, 0.7, "HOFBRAUHAUS COBURG", 0.72, off=0.3)
    # entrance at the first floor under a glass canopy on two thin rods
    zd = g + 3.0
    obox(frame, c + R * 1.5, R, n3, 4.2, 0.0, 2.4, zd + 2.7, zd + 2.85)
    obox(glass, c + R * 1.5, R, n3, 4.0, 0.05, 2.3, zd + 2.86, zd + 2.9)
    for k in (-1.8, 1.8):
        _beam(rail, c + R * (1.5 + k), R, n3, 0.0, zd + 2.85, 0.0, zd + 4.2, 0.06, off=0.3)
    obox(stone, c + R * 1.5, R, n3, 4.2, 0.0, 2.4, zd - 0.3, zd)  # landing
    _face_quad(frame, c + R * 1.5, R, 1.0, zd, zd + 2.5, 0.5, n3)  # glass door in a light frame
    _face_quad(glass, c + R * 1.5, R, 0.85, zd, zd + 2.35, 0.54, n3)
    # the stair runs south from the landing down along the front, between low stone cheek walls
    steps = 12
    for k in range(steps):
        zt = zd - (k + 1) * (zd - g) / steps
        m = c + R * (-0.6 - 0.32 * k - 0.16)
        obox(stone, m, R, n3, 0.32, 0.0, 2.0, g - 0.3, zt + (zd - g) / steps)
    run = 0.32 * steps
    for side in (0.0, 2.0):
        a = c + R * -0.6 + n3 * side
        b = c + R * (-0.6 - run) + n3 * side
        _tri(stone, (*a, zd + 0.9), (*b, g + 0.9), (*b, g))
        _tri(stone, (*a, zd + 0.9), (*b, g), (*a, g))


SCHEID_CHIMNEY = (641335.8, 5571076.4)  # OSM node 12377598248 (man_made=chimney, brick)


def details_scheidmantel(fp, sh, parts):
    """Brauerei Scheidmantel (Co-Scheidmantelbrauerei-2019-01.jpg): on the square kiln tower of the malt
    house a round brick chimney with a cornice and a double sheet-metal cap; beside the building the
    free-standing octagonal boiler-house chimney on a high sandstone base."""
    _, brick = parts("#9c4a36")
    _, stone = parts("#cdbf9f")
    _, metal = parts("#4a4d52")
    roofs = [rg[0] for k, rg in sh.surfaces if k == "RoofSurface" and len(rg[0]) >= 3]
    if roofs:
        ztop = max(float(r[:, 2].max()) for r in roofs)
        top = np.vstack([r for r in roofs if r[:, 2].max() > ztop - 1.5])
        x, y = (float(v) for v in top[:, :2].mean(axis=0))
        lathe(brick, x, y, [(1.25, ztop - 0.5), (1.25, ztop + 4.2), (0.0, ztop + 4.2)], 12)
        lathe(stone, x, y, [(1.45, ztop + 3.6), (1.45, ztop + 4.0), (0.0, ztop + 4.0)], 12)
        lathe(metal, x, y, [(1.55, ztop + 4.2), (1.0, ztop + 4.9), (0.75, ztop + 4.9), (0.75, ztop + 5.8),
                            (1.15, ztop + 5.8), (0.5, ztop + 6.6), (0.0, ztop + 6.9)], 12)
    cx, cy = SCHEID_CHIMNEY
    g = sh.ground
    prism(stone, ngon(cx, cy, 2.3, 8, math.pi / 8), g - 0.5, g + 5.5)
    prism(stone, ngon(cx, cy, 2.55, 8, math.pi / 8), g + 5.5, g + 6.0)
    lathe(brick, cx, cy, [(1.75, g + 6.0), (1.05, g + 35.0), (1.3, g + 35.2), (1.3, g + 36.0), (0.0, g + 36.0)], 8, math.pi / 8)


DETAILS = {"ehrenburg": details_ehrenburg, "veste": details_veste,
           "rathaus": lambda fp, sh, parts: (details_rathaus(fp, sh, parts), details_rathaus_front(fp, sh, parts)), "stadthaus": details_stadthaus,
           "moriz": details_moriz, "bahnhof": details_bahnhof, "arkaden": details_arkaden,
           "spitaltor": lambda fp, sh, parts: details_gate(fp, sh, parts, "spitaltor"),
           "judentor": lambda fp, sh, parts: details_gate(fp, sh, parts, "judentor"),
           "ketschentor": lambda fp, sh, parts: details_gate(fp, sh, parts, "ketschentor"),
           "callenberg": details_callenberg, "marstall": details_marstall,
           "reithalle": details_reithalle, "edinburgh": details_edinburgh,
           "buerglass": details_buerglass, "muenz": details_muenz, "hofapo": details_hofapo,
           "bismarck": details_bismarck, "eckardt": details_eckardt, "mausoleum": details_mausoleum,
           "post": details_post, "hofbrau": details_hofbrau, "scheidmantel": details_scheidmantel}


# --------------------------------------------------------------------------- interface used by build.py
class Landmarks:
    def __init__(self):
        self.items = []
        for lm in LANDMARKS:
            fp = footprint(*lm["osm"])
            if fp is None:
                print("landmark footprint missing:", lm["key"])
                continue
            fpb = fp.buffer(2.0)
            for oid in lm.get("skip", ()):  # buildings inside a campus area that keep their own look
                sk = footprint("way", oid)
                if sk is not None:
                    fpb = fpb.difference(sk.buffer(1.0))
            self.items.append({**lm, "fp": fp, "fpb": fpb,
                               "wall": hexrgb(lm["wall"]) if lm["wall"] else None,
                               "roof": hexrgb(lm["roof"]) if lm["roof"] else None,
                               "surfaces": [], "ch": None})
        self.detail_tops = {}  # label -> (x, y, z) highest point of the added details (caps, pinnacles)

    def match(self, e, n):
        p = Point(e, n)
        for it in self.items:
            if it["fpb"].contains(p):
                return it
        return None

    def replaces_canopy(self, e, n):
        """True for a LoD2 canopy (roof on posts) in front of a landmark whose porch is modelled (the
        Bürglaß balcony on columns): the plain slab would stand in the middle of it."""
        p = Point(e, n)
        return any(it.get("portico") and it["fp"].buffer(6.0).contains(p) for it in self.items)

    def collect(self, it, surfaces, ch, ground=None):
        it["surfaces"] += surfaces
        if ground:
            try:
                g = Polygon(max(ground, key=len)[:, :2]).buffer(0)
            except Exception:
                g = None
            if g is not None and not g.is_empty:
                it.setdefault("bldgs", []).append((g, surfaces))
        if it["ch"] is None:
            it["ch"] = ch

    def details(self, pal, height_at=None):
        """[(chunk, triangle vertices (n*3, 3) in UTM, palette index)]"""
        out = []
        rathaus = next((it for it in self.items if it["key"] == "rathaus"), None)
        if height_at is not None and rathaus is not None and rathaus["ch"] is not None:
            buckets = {}

            def parts(colour, win=0, year=0):
                idx = pal(hexrgb(colour), win)
                return idx, buckets.setdefault((idx, year), [])

            monument_details(parts, height_at, rathaus["fp"])
            for (idx, yr), tris in buckets.items():
                if tris:
                    out.append((rathaus["ch"], np.array(tris, dtype=np.float64).reshape(-1, 3), idx, yr))
            print(f"  monuments and fountains: {sum(len(t) for t in buckets.values())} detail triangles")
        for it in self.items:
            gen = DETAILS.get(it["key"])
            if not it["surfaces"]:
                continue
            sh = Shell(it["surfaces"])
            if it.get("footprint_normals") and it.get("bldgs"):
                sh.inside = shapely.union_all([g for g, _ in it["bldgs"]])
                shapely.prepare(sh.inside)
                sh.bldgs = it["bldgs"]
            buckets = {}

            def parts(colour, win=0, it=it):
                rgb = it[colour] if colour in ("wall", "roof") else hexrgb(colour)
                idx = pal(rgb, win)
                return idx, buckets.setdefault(idx, [])

            if gen:
                gen(it["fp"], sh, parts)
            details_features(it["fp"], sh, parts, it)
            if not any(buckets.values()):
                continue
            for idx, tris in buckets.items():
                if tris:
                    verts = np.array(tris, dtype=np.float64).reshape(-1, 3)
                    out.append((it["ch"], verts, idx, built(it)))
                    hi = verts[verts[:, 2].argmax()]
                    if hi[2] > self.detail_tops.get(it["label"], (0, 0, -1e9))[2]:
                        self.detail_tops[it["label"]] = (float(hi[0]), float(hi[1]), float(hi[2]))
            print(f"  landmark {it['key']}: {sum(len(t) for t in buckets.values())} detail triangles")
        return out


def built(lm):
    """Year a landmark's building went up (0 = before the earliest step of the time slider)."""
    return int(lm.get("built", 0)) if lm else 0


def labels(height_at, tops=None, detail_tops=None, walls=None):
    """Label anchors. "t" is how far the highest roof (or tower cap) rises above the anchor, so the
    map can put the sign just above the building instead of at a fixed height. "from": the year the
    landmark exists from (time slider), left out when it was always there. "view": the compass
    direction (scene azimuth, radians) the camera looks from when the landmark is clicked, so that
    it shows the main front with the entrance."""
    out = []
    nodes, ways, rels, utm = load_osm()
    items = [(lm["label"], lm["osm"], lm.get("label_from", built(lm))) for lm in LANDMARKS if lm["label"]]
    items += [(n, o, y) for n, o, y in LABEL_ONLY]
    campus = {lm["label"] for lm in LANDMARKS if lm.get("campus")}
    for name, osm, year in items:
        fp = footprint(*osm)
        if fp is not None:
            lab = _label(name, fp, height_at, "landmark", tops, (detail_tops or {}).get(name), name in campus)
            if name in FRONT or name not in {n for n, _, _ in LABEL_ONLY}:  # parks: keep the heading
                view = front_view(name, fp, osm, nodes, ways, utm)
                if view is not None:
                    lab["view"] = view
                    if walls and fp.geom_type == "Polygon" and lab.get("fit", [0, 0, 99])[2] < 40:
                        # houses in lanes: a little along the lane if the house across it hides the front
                        g = float(height_at(fp.centroid.x, fp.centroid.y))
                        opts = [(front_pitch(fp, view + math.radians(o), g, lab.get("t", 12.0), walls), o)
                                for o in range(-60, 61, 15)]
                        pitch, o = min(opts, key=lambda po: po[0] + 0.3 * math.radians(abs(po[1])))
                        lab["view"] = round(math.atan2(math.sin(view + math.radians(o)), math.cos(view + math.radians(o))), 3)
                        lab["pitch"] = pitch
                if name in FRONT_PITCH:
                    lab["pitch"] = FRONT_PITCH[name]
            if year:
                lab["from"] = year
            out.append(lab)
    for name, nid, year, t in SMALL_LABELS:
        if nid in nodes:
            lon, lat, _ = nodes[nid]
            e, n = to_utm(lon, lat)
            lab = _label(name, Point(e, n), height_at, "landmark")
            lab["t"] = t
            lab["fit"] = [lab["x"], lab["z"], 6.0]
            # framed close up and from low down: from the front of the figure, or the most open side of the lane
            mon = next((m for m in MONUMENTS if m.get("osm") == nid), {})
            face = mon.get("face") if isinstance(mon.get("face"), tuple) else None
            lab["small"] = True
            lab["view"], lab["pitch"] = _open_view(e, n, float(height_at(e, n)), walls, face)
            if year:
                lab["from"] = year
            out.append(lab)
    for lon, lat, tags in nodes.values():
        if tags.get("railway") == "station" and tags.get("name", "").startswith("Coburg"):
            e, n = to_utm(lon, lat)
            name = "Bahnhof " + tags["name"]
            lab = _label(name, Point(e, n), height_at, "landmark", tops)
            lab["from"] = STATIONS_FROM.get(tags["name"], 1858)
            view = front_view(name, Point(e, n), None, nodes, ways, utm)
            if view is not None:
                lab["view"] = view
            out.append(lab)
    return out


# Where people stand to see a landmark's main front (UTM east, north): squares, the street in front of
# a gate on the town side, the forecourt of a station. Others: the OSM main entrance, else the street.
MARKT = (640039.0, 5569194.5)
SCHLOSSPLATZ = (640262.0, 5569267.0)
FRONT = {
    "Schloss Ehrenburg": SCHLOSSPLATZ,     # north wing with the gate faces the Schlossplatz
    "Rathaus": MARKT, "Stadthaus": MARKT,
    "Landestheater": SCHLOSSPLATZ, "Palais Edinburgh": SCHLOSSPLATZ, "Arkaden": SCHLOSSPLATZ,
    "Spitaltor": MARKT, "Judentor": MARKT, "Ketschentor": MARKT,  # seen from the old town
    "Gymnasium Casimirianum": (640100.0, 5568990.0),  # from the south of the Kirchhof, the tower of St. Moriz to the side
    "Veste Coburg": MARKT,               # the side the town sees
    "Schloss Callenberg": (637018.0, 5570900.0),  # from the south, towards Coburg
    "Bahnhof Coburg": (639612.0, 5569728.0),  # Bahnhofsplatz, the station hall faces east
    "Münzmeisterhaus": "Ketschengasse",
    "Hof-Apotheke": MARKT,  # the market front with the two arches; the Madonna on the corner to the right  # Ketschengasse 7, the half-timbered front with the oriel
    "Marktplatz": (640039.0, 5569260.0),  # from the Stadthaus side across the square to the Rathaus
    "Globe Coburg": (639935.0, 5567985.0),  # the entrance block faces south-south-east (Coburg-Globe-2023-11.jpg)
    "Naturkundemuseum": (640880.0, 5569478.0),  # from the Hofgarten in the south-east: dome on the left, the town behind (Tobias, 12.12.)
    "Bismarckturm": (638640.0, 5568996.0),  # the east side with the eagle faces the town
    "Schloss Ketschendorf": (640781.0, 5567440.0),  # the south front with the loggia towards the park
    "Albertsplatz": (640003.0, 5568998.0),  # from the Ketschengasse: fountain field, Lutherschule behind, the row on the right
    "Hofbrauhaus (Campus Design)": (639650.0, 5568672.0),  # the east front with the name and the stair, seen from the bridge
    "Hochschule Coburg": (639120.0, 5569790.0),  # from the south, the town side of the campus
    "Ehemalige Brauerei Scheidmantel": (641262.0, 5571072.0),  # from the Rosenauer Straße: the chimney left, the malt house with the kiln tower
    "Porzellanfabrik Cortendorf (Kulturfabrik)": (641935.0, 5571205.0),  # the long south-west front with the stair towers
}
# Elevation angle (radians) for a few landmarks that look best from lower down than the map's usual 29-43 degrees
FRONT_PITCH = {"Naturkundemuseum": 0.32,  # over the Hofgarten trees, the town up to the horizon behind
               "Hof-Apotheke": 0.32,  # across the open market square: the front, not just its roof
               "Albertsplatz": 0.55}  # the square with its houses, not only its paving
STREETS = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"}


def _scene_az(de, dn):
    """Map camera azimuth for a camera standing in direction (de, dn) (UTM) of what it looks at."""
    return round(math.atan2(de, -dn), 3)


def _nearest_street(fp, ways, utm, name=None, reach=600.0):
    """Point on the nearest street to a footprint (UTM), and how far it is: any proper street (not a
    footpath, service road or railway), or only the ways with this name (squares and lanes too)."""
    c = fp.centroid
    best = None
    for nds, tags in ways.values():
        if name is not None:
            if tags.get("name") != name or "highway" not in tags:
                continue
        elif tags.get("highway") not in STREETS:
            continue
        if not nds or nds[0] not in utm:
            continue
        x, y = utm[nds[0]]
        if abs(x - c.x) > reach or abs(y - c.y) > reach:
            continue
        cc = way_coords(utm, nds)
        if cc is None or len(cc) < 2:
            continue
        line = LineString(cc)
        d = line.distance(fp)
        if best is None or d < best[0]:
            best = (d, line)
    if best is None:
        return None, None
    q = best[1].interpolate(best[1].project(c))
    return (q.x, q.y), best[0]


def front_view(name, fp, osm, nodes, ways, utm, street=None):
    """Compass heading (scene azimuth) from which the camera sees the main front. In this order: a
    standpoint or street from FRONT, the OSM main entrance, the street of the address (OSM addr:street,
    or the one given), other OSM entrances, the nearest street."""
    c = fp.centroid
    target = FRONT.get(name)
    if isinstance(target, str):
        target, _ = _nearest_street(fp, ways, utm, target)
    tags = {}
    ent = []
    if osm is not None and osm[0] == "way" and osm[1] in ways:
        tags = ways[osm[1]][1]
        ent = [nodes[nd] for nd in ways[osm[1]][0] if nd in nodes and nodes[nd][2].get("entrance")]
    main = [x for x in ent if x[2].get("entrance") == "main"]
    if target is None and main:
        target = tuple(np.array([to_utm(lon, lat) for lon, lat, _ in main]).mean(0))
    street = street or tags.get("addr:street")
    if target is None and street:
        q, d = _nearest_street(fp, ways, utm, street)
        if q is not None and d < 40.0:  # "Park 6" is an address, not the lane in front of the door
            target = q
    if target is None and ent:
        target = tuple(np.array([to_utm(lon, lat) for lon, lat, _ in ent]).mean(0))
    if target is None:
        target, _ = _nearest_street(fp, ways, utm)
    if target is None:
        return None
    de, dn = target[0] - c.x, target[1] - c.y
    if math.hypot(de, dn) < 1.0:
        return None
    return _scene_az(de, dn)


def front_pitch(fp, view, ground, t, walls, reach=80.0):
    """Elevation angle at which the camera, looking from "view", sees the front of a house over the
    row of houses across the lane: from where the view passes the opposite roofs it still reaches the
    middle of the front. Wide squares give a low angle, narrow lanes a steeper one."""
    de, dn = math.sin(view), -math.cos(view)
    c = fp.centroid
    ring = np.asarray(fp.exterior.coords)
    s0 = float(((ring[:, 0] - c.x) * de + (ring[:, 1] - c.y) * dn).max())  # the front, along the view
    half = min(max(math.sqrt(fp.area) / 2, 4.0), 15.0)
    lane = LineString([(c.x + de * (s0 + 0.5), c.y + dn * (s0 + 0.5)),
                       (c.x + de * (s0 + reach), c.y + dn * (s0 + reach))]).buffer(half, cap_style="flat")
    x0, y0, x1, y1 = lane.bounds
    mid = 0.4 * min(t, 20.0)
    pitch = 0.45
    for xy, top in walls:
        if xy[:, 0].max() < x0 or xy[:, 0].min() > x1 or xy[:, 1].max() < y0 or xy[:, 1].min() > y1 or len(xy) < 3:
            continue
        poly = Polygon(xy).buffer(0)
        if poly.is_empty or not poly.intersects(lane) or poly.intersection(fp).area > 0.3 * poly.area:
            continue
        cut = np.asarray(poly.intersection(lane).envelope.exterior.coords) if poly.intersection(lane).area > 0.5 else None
        if cut is None:
            continue
        d = float(((cut[:, 0] - c.x) * de + (cut[:, 1] - c.y) * dn).min()) - s0
        pitch = max(pitch, math.atan2(top - ground - mid, max(d, 2.0)))
    return round(min(pitch, 0.85), 3)


def _open_view(e, n, ground, walls, face=None, reach=45.0):
    """How the map's camera frames a small landmark between the houses: the compass direction (scene
    azimuth) and the elevation angle at which the view passes over the first house in a 5 m wide
    lane. Lower angles win; in front of the figure (face, UTM east/north) counts extra."""
    near = []
    for xy, top in walls or []:
        if np.abs(xy[:, 0] - e).min() < reach + 30 and np.abs(xy[:, 1] - n).min() < reach + 30 and len(xy) >= 3:
            poly = Polygon(xy).buffer(0)
            if not poly.is_empty and poly.distance(Point(e, n)) < reach:
                near.append((poly, top - ground))
    here = Point(e, n)
    best = None
    for k in range(24):
        a = 2 * math.pi * k / 24
        de, dn = math.sin(a), -math.cos(a)  # scene azimuth a: camera at x = sin a, z = cos a, and north is -z
        lane = LineString([(e + 1.5 * de, n + 1.5 * dn), (e + reach * de, n + reach * dn)]).buffer(2.5, cap_style="flat")
        pitch = 0.35
        for poly, h in near:
            if poly.intersects(lane):
                d = max(here.distance(poly.intersection(lane)), 1.5)
                pitch = max(pitch, math.atan2(h + 1.5 - 2.0, d))  # over the roof, seen from 2 m up the landmark
        front = (de * face[0] + dn * face[1]) if face else 0.0
        score = pitch - 0.12 * front
        if best is None or score < best[0]:
            best = (score, a, pitch)
    return round(best[1], 3), round(min(best[2], 1.1), 3)


OPEN_T = 8.0  # squares and parks: the sign floats this far above the ground
TOP_SLACK = 3.0  # m: roofs this close to the highest one are as good a place for the sign


def roof_top(geom, tops, detail_top=None, near_xy=None, campus=False):
    """Where a sign stands on a landmark: (x, y, z in UTM) of its highest roof point, or None for open
    spaces (squares, parks) where buildings cover only a small part of the area. tops: per building
    centre x, y, highest roof z and its x, y; detail_top: highest point of the added details (tower
    caps, pinnacles). Roofs within TOP_SLACK of the highest count as high enough, and of those the one
    nearest to near_xy wins, so a long flat building keeps its sign in the middle while a church gets
    it on its tower. campus: a large area that is built up all over (the sign on its roofs all the same)."""
    if tops is None or not len(tops):
        return None
    area = geom.buffer(3.0) if geom.geom_type != "Point" else geom.buffer(25.0)
    x0, y0, x1, y1 = area.bounds
    near = tops[(tops[:, 0] >= x0) & (tops[:, 0] <= x1) & (tops[:, 1] >= y0) & (tops[:, 1] <= y1)]
    inside = near[shapely.contains_xy(area, near[:, 0], near[:, 1])] if len(near) else near
    if not len(inside) or (geom.area > 40000 and not campus):
        return None
    cands = [(float(r[3]), float(r[4]), float(r[2])) for r in inside]
    if detail_top is not None:
        cands.append(detail_top)
    zmax = max(c[2] for c in cands)
    high = [c for c in cands if c[2] >= zmax - TOP_SLACK]
    if near_xy is None:
        return max(high, key=lambda c: c[2])
    return min(high, key=lambda c: math.hypot(c[0] - near_xy[0], c[1] - near_xy[1]))


def _label(name, geom, height_at, kind, tops=None, detail_top=None, campus=False):
    c = geom.representative_point() if geom.geom_type == "Polygon" else geom
    e, n = c.x, c.y
    ground = float(height_at(e, n))
    lab = {"name": name, "x": round(e - OX, 1), "y": round(ground - BASE_H, 1), "z": round(-(n - OY), 1), "kind": kind}
    if geom.geom_type == "Polygon":
        # smallest circle around the footprint (scene x, z, radius): the map frames the whole landmark with it
        fc = shapely.minimum_bounding_circle(geom).centroid
        lab["fit"] = [round(fc.x - OX, 1), round(-(fc.y - OY), 1), round(float(shapely.minimum_bounding_radius(geom)), 1)]
    if tops is not None:
        top = roof_top(geom, tops, detail_top, (e, n), campus)
        lab["t"] = round(max(top[2] - ground, 2.0), 1) if top is not None else OPEN_T
        # The sign stands on the highest point (a church tower, a castle keep), not at "x"/"z" somewhere
        # in the footprint: at the height of a 72 m tower but above the nave it hung in the empty sky.
        if top is not None and math.hypot(top[0] - e, top[1] - n) > 1.0:
            lab["tx"], lab["tz"] = round(top[0] - OX, 1), round(-(top[1] - OY), 1)
    return lab
