// UI language: German (default) and English. Choice order: ?lang=, saved choice, browser language.
const STR = {
  de: {
    title: 'MiniCoburg – die Stadt in 3D entdecken',
    loading: 'Lade Coburg…',
    loadError: 'Fehler beim Laden: ',
    landmarks: 'Wahrzeichen', places: 'Orte', tours: 'Touren', timeTravel: 'Zeitreise', ttBack: 'zurück nach heute', settings: 'Einstellungen', share: 'Teilen', about: 'Über', close: 'Schließen', back: 'Zurück', sheetMore: 'Mehr anzeigen', sheetLess: 'Weniger anzeigen',
    langSwitch: 'English', langShort: 'EN', langLabel: 'EN – Switch to English',
    sunL: 'Sonne', live: 'live',
    sunTitle: 'Sonnenstand, Tag und Nacht passend zur angezeigten Uhrzeit', pixel: 'Pixel', off: 'aus',
    names: 'Namen', traffic: 'Busse & Züge', liveWeather: 'Live-Wetter',
    liteMode: 'Leichter Modus', liteHint: 'Für ältere Handys: läuft flüssiger, etwas weniger scharf',
    realtime: 'Echtzeit', timetable: 'Fahrplan',
    rtTitle: 'Verspätungen von gtfs.de (DELFI e.V.), Stand {t}', ttTitle: 'Soll-Fahrplan',
    noBuses: 'Gerade sind keine Busse unterwegs.', noTrains: 'Gerade ist kein Zug in Coburg unterwegs.',
    busesLive: 'Busse live', busesLiveTitle: 'Busse live ({n})', busesLiveSub: 'Welche Linie gerade wo fährt, mit Verspätung',
    busesLiveCount: '{n} unterwegs', busesLiveIntro: 'Tippe auf einen Bus: Die Karte fliegt hin und fährt mit.',
    busLine: 'Linie {n}', busLineCount: '{n} Busse', busLineOne: '1 Bus', nextStop: 'Nächster Halt: {s}', atStop: 'Hält an: {s}',
    busesLiveMap: 'Solange die Liste offen ist, zeigt die Karte die Busse, auch wenn „Busse & Züge“ in den Einstellungen aus ist.',
    busesOnlyToday: 'Busse fahren nur in der Gegenwart. Schließe die Zeitreise, um sie zu sehen.',
    trainsLive: 'Züge live', trainsLiveTitle: 'Züge live ({n})', trainsLiveSub: 'Wo die Züge gerade sind, mit Verspätung',
    trainsLiveIntro: 'Tippe auf einen Zug: Die Karte fliegt hin und fährt mit.',
    trainsLiveMap: 'Solange die Liste offen ist, zeigt die Karte die Züge, auch wenn „Busse & Züge“ in den Einstellungen aus ist.',
    trainsOnlyToday: 'Züge fahren nur in der Gegenwart. Schließe die Zeitreise, um sie zu sehen.',
    onTime: 'pünktlich', minLate: '+{n} Min', minEarly: '{n} Min', scheduled: 'nach Fahrplan', rtSuffix: ' (Echtzeit)',
    noInfo: 'Zu diesem Ort ist noch keine Beschreibung hinterlegt.', history: 'Geschichte', sources: 'Quellen: ',
    visit: 'Besuch', hours: 'Öffnungszeiten', prices: 'Eintritt', rates: 'Tarif', tickets: 'Tickets & Öffnungszeiten', website: 'Website',
    navigate: 'Route planen', checked: 'Stand {d}, Angaben ohne Gewähr', openNow: 'jetzt geöffnet', closedNow: 'jetzt geschlossen',
    phone: 'Telefon', address: 'Adresse', capacity: '{n} Stellplätze', free: '{n} frei', wheelchair: 'Rollstuhlgerecht',
    wcLimited: 'teilweise rollstuhlgerecht', wcNo: 'nicht rollstuhlgerecht', fee: 'kostenpflichtig', noFee: 'kostenlos',
    shown: '{n} angezeigt', all: 'Alle', showOnMap: 'Auf der Karte zeigen', filterHint: 'Kategorien wählen – sie erscheinen auch als Symbole auf der Karte.',
    cat_museum: 'Museen', cat_parking: 'Parken', cat_toilets: 'Toiletten', cat_info: 'Tourist-Info',
    one_museum: 'Museum', one_parking: 'Parkplatz', one_toilets: 'Toilette', one_info: 'Information',
    tourStart: 'Tour starten', tourStops: '{n} Stationen', tourWalk: '{n} Stationen · etwa {d} km zu Fuß', stopOf: 'Station {i} von {n}', prev: 'Zurück', next: 'Weiter', finish: 'Tour beenden',
    listen: 'Vorlesen', pause: 'Pause', autoplay: 'Automatisch weiter', moreAbout: 'Mehr zu diesem Ort', backToTour: 'Zurück zur Tour · Station {i}', tourDone: 'Ende der Tour – danke fürs Mitkommen!',
    toursIntro: 'Die Kamera fliegt von Station zu Station, eine Stimme erzählt die Geschichte dazu. Vor Ort führt dich dein Standort.',
    kidsMode: 'Für Kinder', kidsModeHint: 'Türmer Hannes erzählt, an jeder Station wartet ein Rätsel.', kidsNarrator: 'Türmer Hannes erzählt',
    riddle: 'Rätsel', riddleWrong: 'Nicht ganz. Tipp: {hint}', riddleRight: 'Richtig! Du hast ein Abzeichen bekommen:', badgeHave: 'Abzeichen gesammelt:',
    badges: 'Mein Abzeichen-Heft', badgeCount: '{n} von {m} Abzeichen', badgesIntro: 'Für jedes gelöste Rätsel bekommst du ein Abzeichen. Hast du alle, gibt es die Türmer-Urkunde. Gespeichert wird nur auf diesem Gerät.',
    badgeMissing: 'noch offen', certTitle: 'Türmer-Urkunde', certName: 'Dein Name für die Urkunde', certDownload: 'Urkunde herunterladen', certPrint: 'Urkunde drucken',
    certBy: 'Türmer Hannes vom Spitaltor bestätigt:', certAnon: 'Ein mutiges Kind', certDid: 'hat den Rundgang „{tour}“ gemeistert', certAll: 'und alle {n} Abzeichen gesammelt.', certSign: 'Hannes, Türmer', certSignSub: 'Türmer vom Spitaltor', certSeal: 'TÜRMER · SPITALTOR · COBURG · ', certReady: 'Du hast alle Abzeichen! Hol dir deine Urkunde.',
    paperTitle: 'Rätselkarte', paperOpen: 'Rätselkarte zum Ausdrucken', paperWordBtn: 'Lösungswort eingeben', paperIntro: 'Drei Runden durch die Altstadt zum Ausdrucken, auch als Schatzsuche zum Kindergeburtstag. Unterwegs ergeben die Antworten ein Lösungswort. Gib es hier ein, dann bekommst du die Urkunde.', paperWordLabel: 'Lösungswort von der Rätselkarte', paperCheck: 'Prüfen', paperWrong: 'Das passt noch nicht. Schau noch mal auf deine Buchstaben!', paperDone: 'Schon geschafft', paperGerman: '',
    badgesReset: 'Abzeichen löschen', badgesResetAsk: 'Alle Abzeichen dieser Tour löschen?',
    arrivalSec: 'Anreise & Parken', arrivalSub: 'Parkhäuser, Bahn und Bus, Tourist-Info',
    arrivalCar: 'Mit dem Auto', arrivalTrain: 'Mit Bahn und Bus', arrivalInfo: 'Vor Ort',
    parkingNoLive: 'Freie Plätze in Echtzeit: Für Coburg gibt es derzeit keine offene Schnittstelle. Sobald die Stadt solche Daten bereitstellt, erscheinen sie hier automatisch.',
    parkingLive: 'Freie Plätze in Echtzeit, Stand {t}',
    station: 'Coburg Hauptbahnhof', trainsNow: 'Züge live', busesNow: 'Busse live',
    trainText: 'Coburg liegt an der Schnellfahrstrecke Berlin–Erfurt–Nürnberg–München; ICE halten am Hauptbahnhof. Regionalzüge fahren u. a. nach Bamberg, Lichtenfels, Sonneberg und Bad Rodach.',
    busText: 'In der Stadt fahren die Busse der SÜC. Auf der Karte siehst du alle Busse und Züge, die gerade unterwegs sind.',
    shareTitle: 'Teilen', shareWhat: 'Was möchtest du teilen?', shareStart: 'Startansicht der Karte', copy: 'Link kopieren', copied: 'Kopiert!', shareNative: 'Teilen…',
    qrHint: 'QR-Code für Plakate, Flyer oder Schilder vor Ort.', qrDownload: 'QR-Code als PNG',
    shareView: 'Diese Ansicht (genau dieser Blick)', shareFriends: 'An Freunde schicken', shareFriendsHint: 'Per WhatsApp, Signal, E-Mail oder in sozialen Netzwerken.', shareCardIs: 'So erscheint der Link dort:', shareSend: 'Schicken…', shareSigns: 'QR-Code für Schilder und Flyer', sharePreview: 'Vorschau des Links', shareCardText: 'Coburg als begehbares 3D-Modell: Wahrzeichen, Touren, Zeitreise.', shareEras: 'Zeitreise', sharePic: 'Bild dieser Ansicht', sharePicHint: 'Ein Foto der 3D-Ansicht, so wie du sie gerade siehst.', picShare: 'Bild teilen…', picSave: 'Bild speichern', shareNote: 'Teilen läuft über dein Gerät. Die Karte zählt und verfolgt nichts.',
    badgeShare: 'Abzeichen teilen', certShare: 'Urkunde teilen', badgeOf: 'Abzeichen der Kinder-Tour', badgeBrag: 'Ich habe in Coburg das Abzeichen „{b}“ gesammelt!', certBrag: 'Ich habe die Türmer-Urkunde der Kinder-Tour „{tour}“ in Coburg bekommen!',
    aboutTitle: 'Über MiniCoburg',
    aboutText: 'MiniCoburg ist ganz Coburg als kleines 3D-Modell zum Entdecken: Wahrzeichen mit Geschichte zum Lesen und Anhören, vier Audio-Touren, Rätseltouren für Kinder, eine Zeitreise bis 1530 und die Stadt bei Nacht, dazu Museen, Parken und Busse und Züge nach Fahrplan. Gebaut im Low-Poly-Stil aus offenen Gebäude- und Geländedaten.',
    helpMouse: 'Maus: ziehen = verschieben · Rechtsklick ziehen = drehen · Mausrad = zoomen',
    helpTouch: 'Touch: ein Finger = verschieben · zwei Finger = drehen und zoomen',
    helpClick: 'Wahrzeichen, Orte und Fahrzeuge lassen sich anklicken.',
    helpKeys: 'Tastatur: Tab springt von Knopf zu Knopf, Esc schließt das Fenster. Auf der Karte: Pfeiltasten verschieben, Umschalt + Pfeiltasten drehen und neigen, + und − zoomen.',
    mapLabel: '3D-Karte von Coburg', navTools: 'Werkzeuge', navDock: 'Hauptmenü',
    ctlGroup: 'Kartensteuerung', ctlIn: 'Hineinzoomen', ctlOut: 'Herauszoomen', ctlNorth: 'Karte nach Norden ausrichten', ctlTurn: 'Karte drehen',
    mapKeys: 'Pfeiltasten verschieben die Karte, Umschalt + Pfeiltasten drehen und neigen, Plus und Minus zoomen. Alle Wahrzeichen gibt es auch als Liste.',
    introTitle: 'So bewegst du die Karte', hintOk: 'Verstanden',
    gPan: 'Ein Finger: verschieben', gPinch: 'Zwei Finger spreizen: zoomen', gTurn: 'Zwei Finger drehen: drehen',
    gTilt: 'Zwei Finger hoch/runter: kippen', gDouble: 'Doppeltipp: näher heran', gSign: 'Namen antippen: Geschichte, auch vorgelesen', gSignMouse: 'Namen anklicken: Geschichte, auch vorgelesen',
    mPan: 'Ziehen: verschieben', mTurn: 'Rechte Maustaste ziehen: drehen und kippen', mZoom: 'Mausrad: zoomen',
    introKeys: 'Mit der Tastatur: Pfeiltasten verschieben, Umschalt + Pfeiltasten drehen, + und − zoomen.',
    legendTitle: 'Symbole auf der Karte', legendFoot: 'Tippe auf ein Symbol für Öffnungszeiten und Preise. Welche Symbole erscheinen, wählst du unter „Orte“.',
    searchPh: 'Suche: Veste, Museum, Tour…', searchLabel: 'Wahrzeichen, Orte und Touren durchsuchen', searchNone: 'Nichts gefunden. Versuch es mit einem anderen Namen.', searchCount: '{n} Treffer',
    allLandmarks: 'Alle', one_landmark: 'Wahrzeichen', one_tour: 'Tour', one_district: 'Stadtteil',
    skipList: 'Wahrzeichen als Liste (statt 3D-Karte)', skipText: 'Alle Inhalte als Textseiten', textHref: '/entdecken/', textPages: 'Alle Inhalte als Text', aiPages: 'Für KI-Assistenten (MCP)', aiHref: '/ki/', lmListBtn: 'Alle Wahrzeichen als Liste',
    lmListIntro: 'Alle Wahrzeichen der 3D-Karte als Liste. Ein Klick öffnet Beschreibung und Geschichte, die Karte fliegt mit.',
    badgeSlot: '{i}. {name}: {badge}',
    dataTitle: 'Daten & Lizenzen', disclaimer: 'Öffnungszeiten und Preise ohne Gewähr – bitte vor dem Besuch auf den verlinkten Seiten prüfen.',
    credit: '© Daten', creditTitle: 'Datenquellen anzeigen',
    projectTitle: 'Projekt', projectText: 'Ein nicht kommerzielles Open-Source-Projekt von Tobias Wilhelm.', notOfficial: 'MiniCoburg ist ein privates Projekt und kein Angebot der Stadt Coburg oder des Freistaats Bayern.', sourceCode: 'Quellcode auf GitHub', license: 'Lizenzen (Apache 2.0, CC BY 4.0)', imprint: 'Impressum', privacyPolicy: 'Datenschutz',
    following: '{name} → {head} · {status}',
    locate: 'Standort', locTitle: 'Eigenen Standort zeigen – nochmal tippen: Kamera folgt dir als Drohne',
    locOutside: 'Du bist gerade nicht in Coburg. Dein Standort erscheint, sobald du in der Stadt bist.',
    locDenied: 'Standortzugriff nicht erlaubt. Du kannst ihn in den Einstellungen des Browsers freigeben.',
    locUnavailable: 'Dein Standort ist gerade nicht verfügbar.', locUnsupported: 'In dieser Ansicht ist kein Standortzugriff möglich. Öffne die Karte direkt im Browser.',
    locFollow: 'Drohnenansicht: Die Kamera folgt dir. Verschieben beendet das Folgen.',
    privacy: 'Dein Standort wird nur auf deinem Gerät verwendet und nicht übertragen oder gespeichert.',
    youAreHere: 'Du bist da', distTo: '{d} entfernt, Richtung {dir}', fromYou: 'Entfernungen von deinem Standort',
    onSite: 'Bei Ankunft vorlesen', voiceCredit: 'Stimme: Tobias Wilhelm (KI-generiert mit HeyGen).', nearStop: 'Du bist bei: {name}', nearStopTap: 'Du bist bei: {name}. Tippe auf „Vorlesen“.',
    dirs: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'],
    weekdays: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    days: { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertag' }, offWord: 'geschlossen',
    // start page (welcome.js): a short story in five chapters, then the map
    wKicker: 'Coburg in 3D', wTitle: 'Die ganze Stadt. Ganz im Kleinen.',
    wLead: 'Coburg als begehbares 3D-Modell: drehen, zoomen, entdecken. Kostenlos im Browser, ohne Anmeldung.',
    wScroll: 'Was dich erwartet', wHeroAlt: 'Die Veste Coburg auf ihrem Berg als 3D-Modell',
    c1K: 'Wahrzeichen', c1T: 'Über 30 Wahrzeichen, Stein für Stein', c1X: 'Veste, Ehrenburg, Rathaus und Stadttore, nach Fotos und Maßen nachgebaut. Tipp eins an, dann fliegt die Karte hin und erzählt seine Geschichte, auf Wunsch auch vorgelesen.', c1Card: '{name} auf der Karte zeigen', c1Swipe: 'Zum Blättern wischen', c1Prev: 'Vorherige Wahrzeichen', c1Next: 'Weitere Wahrzeichen',
    c2K: 'Zeitreise', c2T: 'So sah Coburg um 1530 aus', c2X: 'Zieh am Regler: Stadtmauer, Graben und die verschwundenen Tore kommen zurück. Dazu gibt es 1700, 1900 und heute.', c2Go: 'Zeitreise starten', c2Slider: 'Vergleich: 1530 links, heute rechts', c2Now: 'heute', c2Alt: 'Die Altstadt um 1530 mit Mauer und Toren', c2AltNow: 'Die Altstadt heute',
    c3K: 'Audio-Touren', c3T: 'Vier Rundgänge zum Anhören', c3X: 'Die Kamera fliegt von Station zu Station, eine Stimme erzählt. Vor Ort führt dich dein Standort und liest bei Ankunft vor.', c3Play: 'Hör mal rein', c3Go: 'Touren ansehen', c3Stops: '{n} Stationen',
    c4K: 'Für Kinder', c4T: 'Türmer Hannes zeigt Kindern seine Stadt', c4X: 'Hannes wohnt oben im Spitaltor. An jeder Station erzählt er und stellt ein Rätsel. Für jede Lösung gibt es ein Abzeichen und am Ende eine Urkunde zum Ausdrucken.', c4Play: 'Hannes zuhören', c4Go: 'Rätsel starten',
    c5K: 'Tag und Nacht', c5T: 'Abends gehen die Lichter an', c5X: 'Mit „live“ zeigt die Karte Sonne und Uhrzeit wie gerade in Coburg, auf Wunsch auch das Wetter. Nachts leuchten Fenster und Wahrzeichen.', c5Alt: 'Marktplatz und Schloss Ehrenburg bei Nacht',
    wEnd: 'Bereit für den Rundflug?', wStop: 'Anhalten',
    wMore: 'Außerdem: Museen, Parken, Toiletten und Tourist-Info mit Öffnungszeiten, Anreise mit Bahn und Bus, Busse und Züge nach Fahrplan.',
    tvPlay: 'Film abspielen, {d} Minuten, mit Ton', tvWatch: 'Film ansehen', tvLabel: 'Film: Coburger Geschichte to go', tvCut: 'Fassung', tvShort: 'Kurz', tvLong: 'Lang', tvText: 'Text zum Video', tvGerman: '', tvMusic: 'Musik: „Five Armies“ von Kevin MacLeod (incompetech.com), CC BY 4.0. Stimme: Tobias Wilhelm (KI-generiert mit HeyGen).', tvKick: 'Der Film', tvTitle: 'Coburger Geschichte to go', tvShare: 'Film', tvShareHint: 'Coburger Geschichte in zweieinhalb Minuten: Die Stadt wächst von 1056 bis heute, von Luther bis Bratwurst.', tvSend: 'Video schicken…',
    fFilm: 'Der Film', fLm: 'Wahrzeichen', fTime: 'Zeitreise', fTours: 'Audio-Touren', fKids: 'Für Kinder', fNight: 'Tag und Nacht', fFaq: 'Fragen & Antworten', c5Go: 'Nachts ansehen', faqT: 'Gut zu wissen',
    oFilm: 'Coburgs Geschichte in zweieinhalb Minuten', oLm: 'Über 30 Bauten, ihre Geschichte auch zum Anhören', oTime: 'Die Stadt um 1530, 1700 und 1900', oTours: 'Vier Rundgänge, zu Hause oder vor Ort', oKids: 'Rätseltour mit Türmer Hannes', oNight: 'Abends gehen die Lichter an', oFaq: 'Kosten, Handy, Standort und mehr',
    featTitle: 'Das kannst du hier', featLm: 'Wahrzeichen: Geschichte zum Lesen und Anhören', featTours: 'Audio-Tour: eine Stimme führt dich', featKids: 'Rätseltour für Kinder mit Türmer Hannes', featTime: 'Zeitreise: Coburg um 1530', featNight: 'Coburg bei Nacht', featFilm: 'Film: Coburger Geschichte to go', featOk: 'Selbst umschauen', ctlNight: 'Nachtansicht', ctlDay: 'Tagansicht',
    wOpen: 'Karte öffnen', wLoadingBg: 'Die Karte lädt schon im Hintergrund: {p}', wReady: 'Die Karte ist bereit.', wHome: 'Startseite zeigen', homeBtn: 'MiniCoburg, Startseite zeigen',
  },
  en: {
    title: 'MiniCoburg – explore the town in 3D',
    loading: 'Loading Coburg…',
    loadError: 'Could not load: ',
    landmarks: 'Landmarks', places: 'Places', tours: 'Tours', timeTravel: 'Time travel', ttBack: 'back to today', settings: 'Settings', share: 'Share', about: 'About', close: 'Close', back: 'Back', sheetMore: 'Show more', sheetLess: 'Show less',
    langSwitch: 'Deutsch', langShort: 'DE', langLabel: 'DE – Auf Deutsch umschalten',
    sunL: 'Sun', live: 'live',
    sunTitle: 'Sun position, day and night matching the time shown', pixel: 'Pixels', off: 'off',
    names: 'Names', traffic: 'Buses & trains', liveWeather: 'Live weather',
    liteMode: 'Light mode', liteHint: 'For older phones: smoother, a little less sharp',
    realtime: 'live', timetable: 'timetable',
    rtTitle: 'Delays from gtfs.de (DELFI e.V.), as of {t}', ttTitle: 'Scheduled timetable',
    noBuses: 'No buses are running right now.', noTrains: 'No trains in Coburg right now.',
    busesLive: 'Buses live', busesLiveTitle: 'Buses live ({n})', busesLiveSub: 'Which line is where right now, with delays',
    busesLiveCount: '{n} running', busesLiveIntro: 'Tap a bus: the map flies there and rides along.',
    busLine: 'Line {n}', busLineCount: '{n} buses', busLineOne: '1 bus', nextStop: 'Next stop: {s}', atStop: 'At stop: {s}',
    busesLiveMap: 'While this list is open the map shows the buses, even with “Buses & trains” switched off in the settings.',
    busesOnlyToday: 'Buses only run in the present. Leave time travel to see them.',
    trainsLive: 'Trains live', trainsLiveTitle: 'Trains live ({n})', trainsLiveSub: 'Where the trains are now, with delays',
    trainsLiveIntro: 'Tap a train: the map flies there and rides along.',
    trainsLiveMap: 'While this list is open the map shows the trains, even with “Buses & trains” switched off in the settings.',
    trainsOnlyToday: 'Trains only run in the present. Leave time travel to see them.',
    onTime: 'on time', minLate: '+{n} min', minEarly: '{n} min', scheduled: 'scheduled', rtSuffix: ' (live)',
    noInfo: 'No description for this place yet.', history: 'History', sources: 'Sources: ',
    visit: 'Visit', hours: 'Opening hours', prices: 'Admission', rates: 'Rates', tickets: 'Tickets & opening hours', website: 'Website',
    navigate: 'Directions', checked: 'As of {d}, subject to change', openNow: 'open now', closedNow: 'closed now',
    phone: 'Phone', address: 'Address', capacity: '{n} spaces', free: '{n} free', wheelchair: 'Wheelchair accessible',
    wcLimited: 'partly wheelchair accessible', wcNo: 'not wheelchair accessible', fee: 'charges apply', noFee: 'free of charge',
    shown: '{n} shown', all: 'All', showOnMap: 'Show on map', filterHint: 'Pick categories – they also appear as icons on the map.',
    cat_museum: 'Museums', cat_parking: 'Car parks', cat_toilets: 'Toilets', cat_info: 'Tourist info',
    one_museum: 'Museum', one_parking: 'Car park', one_toilets: 'Toilets', one_info: 'Information',
    tourStart: 'Start tour', tourStops: '{n} stops', tourWalk: '{n} stops · about {d} km on foot', stopOf: 'Stop {i} of {n}', prev: 'Back', next: 'Next', finish: 'End tour',
    listen: 'Read aloud', pause: 'Pause', autoplay: 'Continue automatically', moreAbout: 'More about this place', backToTour: 'Back to the tour · stop {i}', tourDone: 'End of the tour – thanks for coming along!',
    toursIntro: 'The camera flies from stop to stop while a voice tells the story. On site your location guides you.',
    kidsMode: 'For kids', kidsModeHint: 'Hannes the watchman tells the story, and a riddle waits at every stop.', kidsNarrator: 'Hannes the watchman tells',
    riddle: 'Riddle', riddleWrong: 'Not quite. Hint: {hint}', riddleRight: 'Correct! You got a badge:', badgeHave: 'Badge collected:',
    badges: 'My badge book', badgeCount: '{n} of {m} badges', badgesIntro: 'For every riddle you solve you get a badge. Collect them all to get the watchman’s certificate. They are only saved on this device.',
    badgeMissing: 'still to find', certTitle: 'Watchman’s Certificate', certName: 'Your name for the certificate', certDownload: 'Download certificate', certPrint: 'Print certificate',
    certBy: 'Hannes, the watchman of the Spitaltor, confirms:', certAnon: 'A brave kid', certDid: 'has mastered the walk “{tour}”', certAll: 'and collected all {n} badges.', certSign: 'Hannes, watchman', certSignSub: 'Watchman of the Spitaltor', certSeal: 'WATCHMAN · SPITALTOR · COBURG · ', certReady: 'You have all the badges! Get your certificate.',
    paperTitle: 'Riddle map', paperOpen: 'Printable riddle map', paperWordBtn: 'Enter solution word', paperIntro: 'Three walks through the old town to print out, also as a treasure hunt for a kids’ birthday party. Along the way the answers spell a solution word. Type it in here to get your certificate.', paperWordLabel: 'Solution word from the riddle map', paperCheck: 'Check', paperWrong: 'Not quite yet. Look at your letters again!', paperDone: 'Already done', paperGerman: 'The printed maps are in German for now.',
    badgesReset: 'Delete badges', badgesResetAsk: 'Delete all badges of this tour?',
    arrivalSec: 'Getting here & parking', arrivalSub: 'Car parks, train and bus, tourist info',
    arrivalCar: 'By car', arrivalTrain: 'By train and bus', arrivalInfo: 'In town',
    parkingNoLive: 'Live free spaces: Coburg does not offer an open data feed for this yet. As soon as the town provides one, the numbers will appear here automatically.',
    parkingLive: 'Live free spaces, as of {t}',
    station: 'Coburg main station', trainsNow: 'Trains live', busesNow: 'Buses live',
    trainText: 'Coburg lies on the high-speed line Berlin–Erfurt–Nuremberg–Munich; ICE trains stop at the main station. Regional trains run to Bamberg, Lichtenfels, Sonneberg and Bad Rodach, among others.',
    busText: 'Town buses are run by SÜC. The map shows every bus and train that is currently on its way.',
    shareTitle: 'Share', shareWhat: 'What would you like to share?', shareStart: 'Map start view', copy: 'Copy link', copied: 'Copied!', shareNative: 'Share…',
    qrHint: 'QR code for posters, flyers or signs on site.', qrDownload: 'QR code as PNG',
    shareView: 'This view (exactly what you see)', shareFriends: 'Send to friends', shareFriendsHint: 'By WhatsApp, Signal, email or on social media.', shareCardIs: 'This is how the link will look there:', shareSend: 'Send…', shareSigns: 'QR code for signs and flyers', sharePreview: 'Link preview', shareCardText: 'Coburg as an explorable 3D model: landmarks, tours, time travel.', shareEras: 'Time travel', sharePic: 'Picture of this view', sharePicHint: 'A picture of the 3D view, just as you see it now.', picShare: 'Share picture…', picSave: 'Save picture', shareNote: 'Sharing runs through your device. The map counts and tracks nothing.',
    badgeShare: 'Share badge', certShare: 'Share certificate', badgeOf: 'Badge of the kids’ tour', badgeBrag: 'I collected the badge “{b}” in Coburg!', certBrag: 'I got the watchman’s certificate of the kids’ tour “{tour}” in Coburg!',
    aboutTitle: 'About MiniCoburg',
    aboutText: 'MiniCoburg is the whole of Coburg as a small 3D model to explore: landmarks with their story to read and to listen to, four audio tours, riddle tours for kids, time travel back to 1530 and the town at night, plus museums, parking and buses and trains running to the timetable. Built low-poly from open building and terrain data.',
    helpMouse: 'Mouse: drag = move · right-drag = rotate · wheel = zoom',
    helpTouch: 'Touch: one finger = move · two fingers = rotate and zoom',
    helpClick: 'Landmarks, places and vehicles can be clicked.',
    helpKeys: 'Keyboard: Tab moves between buttons, Esc closes the panel. On the map: arrow keys move, Shift + arrow keys rotate and tilt, + and − zoom.',
    mapLabel: '3D map of Coburg', navTools: 'Tools', navDock: 'Main menu',
    ctlGroup: 'Map controls', ctlIn: 'Zoom in', ctlOut: 'Zoom out', ctlNorth: 'Face north', ctlTurn: 'Rotate map',
    mapKeys: 'Arrow keys move the map, Shift + arrow keys rotate and tilt, plus and minus zoom. All landmarks are also available as a list.',
    introTitle: 'How to move the map', hintOk: 'Got it',
    gPan: 'One finger: move', gPinch: 'Pinch: zoom', gTurn: 'Twist two fingers: rotate',
    gTilt: 'Two fingers up/down: tilt', gDouble: 'Double tap: zoom in', gSign: 'Tap a name: its story, also read aloud', gSignMouse: 'Click a name: its story, also read aloud',
    mPan: 'Drag: move', mTurn: 'Right-drag: rotate and tilt', mZoom: 'Mouse wheel: zoom',
    introKeys: 'With the keyboard: arrow keys move, Shift + arrow keys rotate, + and − zoom.',
    legendTitle: 'Symbols on the map', legendFoot: 'Tap a symbol for opening hours and prices. Choose which symbols appear under “Places”.',
    searchPh: 'Search: Veste, museum, tour…', searchLabel: 'Search landmarks, places and tours', searchNone: 'Nothing found. Try another name.', searchCount: '{n} results',
    allLandmarks: 'All', one_landmark: 'Landmark', one_tour: 'Tour', one_district: 'District',
    skipList: 'Landmarks as a list (instead of the 3D map)', skipText: 'All content as text pages', textHref: '/en/explore/', textPages: 'All content as text', aiPages: 'For AI assistants (MCP)', aiHref: '/en/ai/', lmListBtn: 'All landmarks as a list',
    lmListIntro: 'All landmarks of the 3D map as a list. Selecting one opens its description and history, and the map flies along.',
    badgeSlot: '{i}. {name}: {badge}',
    dataTitle: 'Data & licences', disclaimer: 'Opening hours and prices may change – please check the linked pages before your visit.',
    credit: '© Data', creditTitle: 'Show data sources',
    projectTitle: 'Project', projectText: 'A non-commercial open-source project by Tobias Wilhelm.', notOfficial: 'MiniCoburg is a private project and not a service of the City of Coburg or the Free State of Bavaria.', sourceCode: 'Source code on GitHub', license: 'Licences (Apache 2.0, CC BY 4.0)', imprint: 'Legal notice', privacyPolicy: 'Privacy',
    following: '{name} → {head} · {status}',
    locate: 'Location', locTitle: 'Show your location – tap again: the camera follows you like a drone',
    locOutside: 'You are not in Coburg right now. Your position will appear as soon as you are in town.',
    locDenied: 'Location access was not allowed. You can enable it in your browser settings.',
    locUnavailable: 'Your location is not available right now.', locUnsupported: 'Location is not available in this view. Open the map directly in your browser.',
    locFollow: 'Drone view: the camera follows you. Moving the map stops following.',
    privacy: 'Your location is only used on your device and is never sent or stored.',
    youAreHere: 'You are here', distTo: '{d} away, heading {dir}', fromYou: 'Distances from your location',
    onSite: 'Read aloud on arrival', voiceCredit: 'Voice: Tobias Wilhelm (AI-generated with HeyGen).', nearStop: 'You are at: {name}', nearStopTap: 'You are at: {name}. Tap “Read aloud”.',
    dirs: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    days: { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun', PH: 'public holidays' }, offWord: 'closed',
    wKicker: 'Coburg in 3D', wTitle: 'The whole town. In miniature.',
    wLead: 'Coburg as a 3D model you can walk through: turn, zoom, discover. Free in your browser, no sign-up.',
    wScroll: 'What awaits you', wHeroAlt: 'Veste Coburg fortress on its hill as a 3D model',
    c1K: 'Landmarks', c1T: 'More than 30 landmarks, stone by stone', c1X: 'The fortress, Ehrenburg Palace, the town hall and the gates, rebuilt from photos and measurements. Tap one and the map flies there and tells its story, read aloud if you like.', c1Card: 'Show {name} on the map', c1Swipe: 'Swipe to browse', c1Prev: 'Previous landmarks', c1Next: 'More landmarks',
    c2K: 'Time travel', c2T: 'Coburg around 1530', c2X: 'Drag the slider: the town wall, the moat and the lost gates come back. There are also 1700, 1900 and today.', c2Go: 'Start time travel', c2Slider: 'Comparison: 1530 on the left, today on the right', c2Now: 'today', c2Alt: 'The old town around 1530 with wall and gates', c2AltNow: 'The old town today',
    c3K: 'Audio tours', c3T: 'Four walks to listen to', c3X: 'The camera flies from stop to stop while a voice tells the story. On site your location guides you and the story plays when you arrive.', c3Play: 'Have a listen', c3Go: 'See the tours', c3Stops: '{n} stops',
    c4K: 'For kids', c4T: 'Hannes the watchman shows kids his town', c4X: 'Hannes lives at the top of the Spitaltor. At every stop he tells a story and asks a riddle. Each answer earns a badge, and at the end there is a certificate to print.', c4Play: 'Listen to Hannes', c4Go: 'Start the riddles',
    c5K: 'Day and night', c5T: 'In the evening the lights come on', c5X: 'With “live” the map shows the sun and the time just as they are in Coburg, and the weather if you like. At night windows and landmarks light up.', c5Alt: 'Market square and Ehrenburg Palace at night',
    wEnd: 'Ready to fly over Coburg?', wStop: 'Stop',
    wMore: 'Also: museums, parking, toilets and tourist information with opening hours, getting here by train and bus, buses and trains by timetable.',
    tvPlay: 'Play the film, {d} minutes, with sound', tvWatch: 'Watch the film', tvLabel: 'Film: Coburg history to go', tvCut: 'Version', tvShort: 'Short', tvLong: 'Long', tvText: 'Transcript', tvGerman: 'The film is in German, with German subtitles.', tvMusic: 'Music: “Five Armies” by Kevin MacLeod (incompetech.com), CC BY 4.0. Voice: Tobias Wilhelm (AI-generated with HeyGen).', tvKick: 'The film', tvTitle: 'Coburg history to go', tvShare: 'Film', tvShareHint: 'Coburg history in two and a half minutes: watch the town grow from 1056 to today, from Luther to bratwurst (in German).', tvSend: 'Send video…',
    fFilm: 'The film', fLm: 'Landmarks', fTime: 'Time travel', fTours: 'Audio tours', fKids: 'For kids', fNight: 'Day and night', fFaq: 'Questions & answers', c5Go: 'See it at night', faqT: 'Good to know',
    oFilm: 'Coburg’s history in two and a half minutes (German)', oLm: 'More than 30 buildings, their stories to listen to', oTime: 'The town around 1530, 1700 and 1900', oTours: 'Four walks, at home or on site', oKids: 'A riddle tour with Hannes the watchman', oNight: 'In the evening the lights come on', oFaq: 'Cost, phones, location and more',
    featTitle: 'Things to do here', featLm: 'Landmarks: their stories to read and hear', featTours: 'Audio tour: a voice guides you', featKids: 'Riddle tour for kids with Hannes the watchman', featTime: 'Time travel: Coburg around 1530', featNight: 'Coburg at night', featFilm: 'Film: Coburg history to go', featOk: 'Look around myself', ctlNight: 'Night view', ctlDay: 'Day view',
    wOpen: 'Open the map', wLoadingBg: 'The map is already loading in the background: {p}', wReady: 'The map is ready.', wHome: 'Show the start page', homeBtn: 'MiniCoburg, show the start page',
  },
};

function initial() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && STR[q]) return q;
  try {
    const s = localStorage.getItem('coburg-lang');
    if (s && STR[s]) return s;
  } catch { /* storage unavailable */ }
  return (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
}

export let lang = initial();
const listeners = [];

export function t(key, vars) {
  let s = STR[lang][key] ?? STR.de[key] ?? key;
  if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : ''));
  return s;
}

export function onLang(fn) { listeners.push(fn); }

export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-title]')) el.title = t(el.dataset.tTitle);
  for (const el of root.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  for (const el of root.querySelectorAll('[data-t-href]')) el.setAttribute('href', t(el.dataset.tHref));
  // the language switch speaks the other language (screen readers pick the matching voice)
  for (const el of root.querySelectorAll('[data-t-other]')) el.lang = lang === 'de' ? 'en' : 'de';
}

export function setLang(l) {
  if (!STR[l] || l === lang) return;
  lang = l;
  try { localStorage.setItem('coburg-lang', l); } catch { /* storage unavailable */ }
  applyStatic();
  for (const fn of listeners) fn(l);
}

// pick the language variant of a {de, en} object (or return plain values unchanged)
export function pick(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && ('de' in v || 'en' in v)) return v[lang] ?? v.de;
  return v;
}
