"""The paper rounds: stations, solution words, texts and small layout choices.
The riddles are those of the kids' version of the old-town tour (pipeline/tours_kids.json)."""

# order of the stops in the digital old-town tour (data/tours.json, id 'altstadt')
TOUR_ORDER = ['Marktplatz', 'Judentor', 'Spitaltor', 'Landestheater', 'Schloss Ehrenburg', 'St. Moriz', 'Gymnasium Casimirianum',
              'Münzmeisterhaus', 'Ketschentor', 'Hofgarten', 'Veste Coburg']

# One letter per station spells the solution word. It is also what the app takes for the certificate (web/src/paper.js).
ROUNDS = {
    'klein': dict(title='Kleine Stadtrunde', en='Little town round', word='HANNES', time='ca. 1 Stunde', loop=True,
                  sub='6 Stationen · Rundweg ab Marktplatz',
                  stops=['Marktplatz', 'Spitaltor', 'Landestheater', 'Schloss Ehrenburg', 'St. Moriz', 'Münzmeisterhaus'],
                  pad=58, lside={'Marktplatz': 'l', 'Spitaltor': 'l', 'Münzmeisterhaus': 'l'}),
    'gross': dict(title='Große Stadtrunde', en='Big town round', word='STADTTORE', time='ca. 1½ Stunden', loop=True,
                  sub='9 Stationen · Rundweg ab Marktplatz',
                  stops=['Marktplatz', 'Judentor', 'Spitaltor', 'Landestheater', 'Schloss Ehrenburg', 'St. Moriz',
                         'Gymnasium Casimirianum', 'Ketschentor', 'Münzmeisterhaus'],
                  pad=30, lside={'Judentor': 'l', 'Münzmeisterhaus': 'l', 'Gymnasium Casimirianum': 'l', 'Marktplatz': 'r'}),
    'veste': dict(title='Abenteuer bis zur Veste', en='Adventure up to the Veste', word='RITTER', time='ca. 1½ Stunden', loop=False,
                  sub='6 Stationen · bergauf bis zur Burg',
                  stops=['Marktplatz', 'Spitaltor', 'Landestheater', 'Schloss Ehrenburg', 'Hofgarten', 'Veste Coburg'],
                  pad=22, lside={'Marktplatz': 'l'}, shift=(-8, 4), ex=1.6, big={'Veste Coburg': 0.8}, bubble='left:62mm;top:5mm;bottom:auto'),
}

SHORTNAME = {'Gymnasium Casimirianum': 'Casimirianum', 'Schloss Ehrenburg': 'Ehrenburg'}

# Hannes on paper: word-for-word excerpts of the kids' texts (the full text is read aloud in the app)
SAY = {
    'Marktplatz': "Siehst du den Mann auf dem hohen Sockel? Das ist Prinz Albert. Und riechst du das? Bratwurst! Die wird hier über etwas ganz Besonderem gegrillt.",
    'Judentor': "Vor diesem Tor wohnten vor langer Zeit jüdische Familien. Vor etwa 90 Jahren gaben die Nationalsozialisten dem Tor einen anderen Namen. Nach dem Krieg bekam es seinen alten Namen zurück. So erinnern wir uns bis heute.",
    'Spitaltor': "Das hier ist mein Zuhause! Ganz oben im Turm wohnte der Türmer mit seiner Familie. Tag und Nacht schaute er über die Dächer. Damals waren viele Häuser aus Holz, und ein Feuer war sehr gefährlich.",
    'Landestheater': "Das große Haus vor dir ist das Landestheater. Herzog Ernst der Zweite liebte Musik über alles. Er schrieb sogar selbst Stücke, in denen gesungen wird.",
    'Schloss Ehrenburg': "Hier wohnten die Herzöge von Coburg. Früher lebten sie oben auf der Burg. Doch dort oben war es zugig.",
    'St. Moriz': "Hier steht St. Moriz, die älteste Kirche der Stadt. Schau dir die beiden Türme an! Fällt dir etwas auf?",
    'Gymnasium Casimirianum': "Herzog Johann Casimir hat diese Schule vor über 400 Jahren gegründet. Damals konnten nur wenige Kinder lange zur Schule gehen.",
    'Münzmeisterhaus': "Hier wohnte der Münzmeister. Er stellte Münzen her. Unten öffnen sich Bögen zur Gasse. Zähl mal die Bögen!",
    'Ketschentor': "Das Ketschentor bewachte den Süden der Stadt. Der Turm ist ungefähr 700 Jahre alt. Seitdem wurde immer wieder an ihm gebaut.",
    'Hofgarten': "Vor etwa 350 Jahren ließ Herzog Albrecht hier einen Garten anlegen. Später machte man daraus einen Park mit geschwungenen Wegen.",
    'Veste Coburg': "Geschafft! Wir sind ganz oben auf der Veste. Mit Waffen hat niemand die Burg je erobert. Nur einmal wurde sie überlistet.",
}
# tips that work better on paper than the app's
HINT = {'Münzmeisterhaus': "Stell dich vor das Haus und zähl unten die runden Öffnungen."}

# landmark stickers drawn at their place (name in meta.json labels or MONUMENTS) and their sticker file
STATION_STICKER = {'Marktplatz': 'rathaus', 'Judentor': 'judentor', 'Spitaltor': 'spitaltor', 'Landestheater': 'landestheater',
                   'Schloss Ehrenburg': 'schloss-ehrenburg', 'St. Moriz': 'st-moriz', 'Gymnasium Casimirianum': 'gymnasium-casimirianum',
                   'Münzmeisterhaus': 'muenzmeisterhaus', 'Ketschentor': 'ketschentor', 'Veste Coburg': 'veste-coburg'}
# at the market square the Rathaus (its front building only, meshes.CLIP), Albert and the Stadthaus
DECO = ['Stadthaus', 'Rathaus', 'Gymnasium Casimirianum', 'Judentor', 'Ketschentor', 'Spitaltor', 'Landestheater', 'Schloss Ehrenburg',
        'St. Moriz', 'Münzmeisterhaus', 'Palais Edinburgh', 'Bürglaß-Schlösschen', 'Salvatorkirche', 'Veste Coburg', 'Naturkundemuseum',
        'Albert-Denkmal', 'Ernst-I-Denkmal', 'Ernst-II-Denkmal', 'Josias-Denkmal', 'Gurken-Alex']
# slim towers and small monuments are drawn bigger than the map scale, or nobody would see them
BIG = {'Spitaltor': 1.7, 'Judentor': 1.7, 'Ketschentor': 1.6, 'Albert-Denkmal': 3.4, 'Ernst-I-Denkmal': 2.4, 'Ernst-II-Denkmal': 2.4,
       'Josias-Denkmal': 2.4, 'Gurken-Alex': 2.4}

# hand-written directions where the names along the way say little (paths in the park)
GO = {('veste', 3): 'über Rückertstraße, Hinterm Marstall und Festungsstraße hinauf',
      ('veste', 4): 'auf dem Weg durch den Hofgarten bergauf'}
