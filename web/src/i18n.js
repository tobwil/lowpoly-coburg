// UI language: German (default) and English. Choice order: ?lang=, saved choice, browser language.
const STR = {
  de: {
    title: 'Coburg · Low Poly',
    loading: 'Lade Coburg…',
    loadError: 'Fehler beim Laden: ',
    landmarks: 'Wahrzeichen', places: 'Orte', tours: 'Touren', arrival: 'Anreise', settings: 'Einstellungen', share: 'Teilen', about: 'Über', close: 'Schließen', back: 'Zurück',
    langSwitch: 'English', langShort: 'EN', langLabel: 'Switch to English',
    time: 'Zeit', now: 'jetzt', nowTitle: 'Zurück zur aktuellen Uhrzeit', sunL: 'Sonne', live: 'live',
    sunTitle: 'Sonnenstand, Tag und Nacht passend zur angezeigten Uhrzeit', pixel: 'Pixel', off: 'aus',
    names: 'Namen', traffic: 'Verkehr', liveWeather: 'Live-Wetter',
    bus1: '1 Bus', busN: '{n} Busse', train1: '1 Zug', trainN: '{n} Züge', realtime: 'Echtzeit', timetable: 'Fahrplan',
    rtTitle: 'Verspätungen von gtfs.de (DELFI e.V.), Stand {t}', ttTitle: 'Soll-Fahrplan',
    busesTitle: 'Busse unterwegs ({n})', trainsTitle: 'Züge in Coburg ({n})',
    noBuses: 'Gerade sind keine Busse unterwegs.', noTrains: 'Gerade ist kein Zug in Coburg unterwegs.',
    onTime: 'pünktlich', minLate: '+{n} Min', minEarly: '{n} Min', scheduled: 'nach Fahrplan', rtSuffix: ' (Echtzeit)',
    noInfo: 'Zu diesem Ort ist noch keine Beschreibung hinterlegt.', history: 'Geschichte', sources: 'Quellen: ',
    visit: 'Besuch', hours: 'Öffnungszeiten', prices: 'Eintritt', tickets: 'Tickets & Öffnungszeiten', website: 'Website',
    navigate: 'Route planen', checked: 'Stand {d}, Angaben ohne Gewähr', openNow: 'jetzt geöffnet', closedNow: 'jetzt geschlossen',
    phone: 'Telefon', address: 'Adresse', capacity: '{n} Stellplätze', free: '{n} frei', wheelchair: 'Rollstuhlgerecht',
    wcLimited: 'teilweise rollstuhlgerecht', wcNo: 'nicht rollstuhlgerecht', fee: 'kostenpflichtig', noFee: 'kostenlos',
    shown: '{n} angezeigt', all: 'Alle', showOnMap: 'Auf der Karte zeigen', filterHint: 'Kategorien wählen – sie erscheinen auch als Symbole auf der Karte.',
    cat_museum: 'Museen', cat_food: 'Gastronomie', cat_hotel: 'Hotels', cat_parking: 'Parkhäuser', cat_toilets: 'Toiletten', cat_info: 'Tourist-Info',
    one_museum: 'Museum', one_food: 'Gastronomie', one_hotel: 'Unterkunft', one_parking: 'Parkhaus', one_toilets: 'Toilette', one_info: 'Information',
    k_restaurant: 'Restaurant', k_cafe: 'Café', k_pub: 'Kneipe', k_bar: 'Bar', k_biergarten: 'Biergarten', k_fast_food: 'Imbiss', k_ice_cream: 'Eiscafé',
    k_hotel: 'Hotel', k_guest_house: 'Pension', k_hostel: 'Hostel', k_apartment: 'Ferienwohnung', k_motel: 'Motel',
    tourStart: 'Tour starten', tourStops: '{n} Stationen', stopOf: 'Station {i} von {n}', prev: 'Zurück', next: 'Weiter', finish: 'Tour beenden',
    listen: 'Vorlesen', pause: 'Pause', autoplay: 'Automatisch weiter', moreAbout: 'Mehr zu diesem Ort', tourDone: 'Ende der Tour – danke fürs Mitkommen!',
    toursIntro: 'Die Kamera fliegt von Station zu Station. Mit „Vorlesen“ werden die Texte gesprochen (Sprachausgabe des Geräts).',
    arrivalCar: 'Mit dem Auto', arrivalTrain: 'Mit Bahn und Bus', arrivalInfo: 'Vor Ort',
    parkingNoLive: 'Freie Plätze in Echtzeit: Für Coburg gibt es derzeit keine offene Schnittstelle. Sobald die Stadt solche Daten bereitstellt, erscheinen sie hier automatisch.',
    parkingLive: 'Freie Plätze in Echtzeit, Stand {t}',
    station: 'Coburg Hauptbahnhof', trainsNow: 'Züge jetzt', busesNow: 'Busse jetzt',
    trainText: 'Coburg liegt an der Schnellfahrstrecke Berlin–Erfurt–Nürnberg–München; ICE halten am Hauptbahnhof. Regionalzüge fahren u. a. nach Bamberg, Lichtenfels, Sonneberg und Bad Rodach.',
    busText: 'In der Stadt fahren die Busse der SÜC. Auf der Karte siehst du alle Busse und Züge, die gerade unterwegs sind.',
    shareTitle: 'Teilen', shareWhat: 'Link zu', shareStart: 'Startansicht der Karte', copy: 'Link kopieren', copied: 'Kopiert!', shareNative: 'Teilen…',
    qrHint: 'QR-Code für Plakate, Flyer oder Schilder vor Ort.', qrDownload: 'QR-Code als PNG',
    aboutTitle: 'Über diese Karte',
    aboutText: 'Ein begehbares Modell von ganz Coburg im Low-Poly-Stil – aus offenen Gebäude- und Geländedaten, mit Bussen und Zügen nach Fahrplan.',
    helpMouse: 'Maus: ziehen = verschieben · Rechtsklick ziehen = drehen · Mausrad = zoomen',
    helpTouch: 'Touch: ein Finger = verschieben · zwei Finger = drehen und zoomen',
    helpClick: 'Wahrzeichen, Orte und Fahrzeuge lassen sich anklicken.',
    dataTitle: 'Daten & Lizenzen', disclaimer: 'Öffnungszeiten und Preise ohne Gewähr – bitte vor dem Besuch auf den verlinkten Seiten prüfen.',
    credit: '© Daten', creditTitle: 'Datenquellen anzeigen',
    projectTitle: 'Projekt', projectText: 'Ein privates, nicht kommerzielles Open-Source-Projekt von Tobias Wilhelm.', sourceCode: 'Quellcode auf GitHub', license: 'MIT-Lizenz', imprint: 'Impressum', privacyPolicy: 'Datenschutz',
    following: '{name} → {head} · {status}',
    locate: 'Standort', locTitle: 'Eigenen Standort zeigen – nochmal tippen: Kamera folgt dir als Drohne',
    locOutside: 'Du bist gerade nicht in Coburg. Dein Standort erscheint, sobald du in der Stadt bist.',
    locDenied: 'Standortzugriff nicht erlaubt. Du kannst ihn in den Einstellungen des Browsers freigeben.',
    locUnavailable: 'Dein Standort ist gerade nicht verfügbar.', locUnsupported: 'In dieser Ansicht ist kein Standortzugriff möglich. Öffne die Karte direkt im Browser.',
    locFollow: 'Drohnenansicht: Die Kamera folgt dir. Verschieben beendet das Folgen.',
    privacy: 'Dein Standort wird nur auf deinem Gerät verwendet und nicht übertragen oder gespeichert.',
    youAreHere: 'Du bist da', distTo: '{d} entfernt, Richtung {dir}', fromYou: 'Entfernungen von deinem Standort',
    onSite: 'Bei Ankunft vorlesen', voiceCredit: 'Sprecherstimme: KI-generiert mit HeyGen.', nearStop: 'Du bist bei: {name}',
    dirs: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'],
    weekdays: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
    days: { Mo: 'Mo', Tu: 'Di', We: 'Mi', Th: 'Do', Fr: 'Fr', Sa: 'Sa', Su: 'So', PH: 'Feiertag' }, offWord: 'geschlossen',
  },
  en: {
    title: 'Coburg · Low Poly',
    loading: 'Loading Coburg…',
    loadError: 'Could not load: ',
    landmarks: 'Landmarks', places: 'Places', tours: 'Tours', arrival: 'Getting here', settings: 'Settings', share: 'Share', about: 'About', close: 'Close', back: 'Back',
    langSwitch: 'Deutsch', langShort: 'DE', langLabel: 'Auf Deutsch umschalten',
    time: 'Time', now: 'now', nowTitle: 'Back to the current time', sunL: 'Sun', live: 'live',
    sunTitle: 'Sun position, day and night matching the time shown', pixel: 'Pixels', off: 'off',
    names: 'Names', traffic: 'Traffic', liveWeather: 'Live weather',
    bus1: '1 bus', busN: '{n} buses', train1: '1 train', trainN: '{n} trains', realtime: 'live', timetable: 'timetable',
    rtTitle: 'Delays from gtfs.de (DELFI e.V.), as of {t}', ttTitle: 'Scheduled timetable',
    busesTitle: 'Buses running ({n})', trainsTitle: 'Trains in Coburg ({n})',
    noBuses: 'No buses are running right now.', noTrains: 'No trains in Coburg right now.',
    onTime: 'on time', minLate: '+{n} min', minEarly: '{n} min', scheduled: 'scheduled', rtSuffix: ' (live)',
    noInfo: 'No description for this place yet.', history: 'History', sources: 'Sources: ',
    visit: 'Visit', hours: 'Opening hours', prices: 'Admission', tickets: 'Tickets & opening hours', website: 'Website',
    navigate: 'Directions', checked: 'As of {d}, subject to change', openNow: 'open now', closedNow: 'closed now',
    phone: 'Phone', address: 'Address', capacity: '{n} spaces', free: '{n} free', wheelchair: 'Wheelchair accessible',
    wcLimited: 'partly wheelchair accessible', wcNo: 'not wheelchair accessible', fee: 'charges apply', noFee: 'free of charge',
    shown: '{n} shown', all: 'All', showOnMap: 'Show on map', filterHint: 'Pick categories – they also appear as icons on the map.',
    cat_museum: 'Museums', cat_food: 'Food & drink', cat_hotel: 'Hotels', cat_parking: 'Car parks', cat_toilets: 'Toilets', cat_info: 'Tourist info',
    one_museum: 'Museum', one_food: 'Food & drink', one_hotel: 'Accommodation', one_parking: 'Car park', one_toilets: 'Toilets', one_info: 'Information',
    k_restaurant: 'Restaurant', k_cafe: 'Café', k_pub: 'Pub', k_bar: 'Bar', k_biergarten: 'Beer garden', k_fast_food: 'Snack bar', k_ice_cream: 'Ice cream parlour',
    k_hotel: 'Hotel', k_guest_house: 'Guest house', k_hostel: 'Hostel', k_apartment: 'Holiday flat', k_motel: 'Motel',
    tourStart: 'Start tour', tourStops: '{n} stops', stopOf: 'Stop {i} of {n}', prev: 'Back', next: 'Next', finish: 'End tour',
    listen: 'Read aloud', pause: 'Pause', autoplay: 'Continue automatically', moreAbout: 'More about this place', tourDone: 'End of the tour – thanks for coming along!',
    toursIntro: 'The camera flies from stop to stop. “Read aloud” speaks the texts using your device’s voice.',
    arrivalCar: 'By car', arrivalTrain: 'By train and bus', arrivalInfo: 'In town',
    parkingNoLive: 'Live free spaces: Coburg does not offer an open data feed for this yet. As soon as the town provides one, the numbers will appear here automatically.',
    parkingLive: 'Live free spaces, as of {t}',
    station: 'Coburg main station', trainsNow: 'Trains now', busesNow: 'Buses now',
    trainText: 'Coburg lies on the high-speed line Berlin–Erfurt–Nuremberg–Munich; ICE trains stop at the main station. Regional trains run to Bamberg, Lichtenfels, Sonneberg and Bad Rodach, among others.',
    busText: 'Town buses are run by SÜC. The map shows every bus and train that is currently on its way.',
    shareTitle: 'Share', shareWhat: 'Link to', shareStart: 'Map start view', copy: 'Copy link', copied: 'Copied!', shareNative: 'Share…',
    qrHint: 'QR code for posters, flyers or signs on site.', qrDownload: 'QR code as PNG',
    aboutTitle: 'About this map',
    aboutText: 'An explorable low-poly model of the whole of Coburg – built from open building and terrain data, with buses and trains running to the timetable.',
    helpMouse: 'Mouse: drag = move · right-drag = rotate · wheel = zoom',
    helpTouch: 'Touch: one finger = move · two fingers = rotate and zoom',
    helpClick: 'Landmarks, places and vehicles can be clicked.',
    dataTitle: 'Data & licences', disclaimer: 'Opening hours and prices may change – please check the linked pages before your visit.',
    credit: '© Data', creditTitle: 'Show data sources',
    projectTitle: 'Project', projectText: 'A private, non-commercial open-source project by Tobias Wilhelm.', sourceCode: 'Source code on GitHub', license: 'MIT licence', imprint: 'Legal notice', privacyPolicy: 'Privacy',
    following: '{name} → {head} · {status}',
    locate: 'Location', locTitle: 'Show your location – tap again: the camera follows you like a drone',
    locOutside: 'You are not in Coburg right now. Your position will appear as soon as you are in town.',
    locDenied: 'Location access was not allowed. You can enable it in your browser settings.',
    locUnavailable: 'Your location is not available right now.', locUnsupported: 'Location is not available in this view. Open the map directly in your browser.',
    locFollow: 'Drone view: the camera follows you. Moving the map stops following.',
    privacy: 'Your location is only used on your device and is never sent or stored.',
    youAreHere: 'You are here', distTo: '{d} away, heading {dir}', fromYou: 'Distances from your location',
    onSite: 'Read aloud on arrival', voiceCredit: 'Narration voice: AI-generated with HeyGen.', nearStop: 'You are at: {name}',
    dirs: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    days: { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun', PH: 'public holidays' }, offWord: 'closed',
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
