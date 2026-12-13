// Era texts of the time slider, without browser dependencies: also read at build time (share pages).
export const TODAY = 9999;
export const EPOCHS = [1056, 1331, 1530, 1700, 1900, TODAY];

// Texts per epoch. "items": what the map shows differently. Keep them short: they are read on a phone.
export const ERA_TEXT = {
  1056: {
    de: {
      title: 'Coburg um 1056',
      lead: 'Zum ersten Mal steht der Name Coburg in einer Urkunde: Die polnische Königin Richeza schenkt 1056 ihren Besitz um Coburg dem Kölner Erzbischof Anno. Auf dem Berg steht eine Burg, im Tal eine kleine Siedlung. Eine Stadt gibt es noch nicht.',
      items: ['Auf dem Berg eine frühe Burg. Wie sie aussah, ist nicht überliefert; die Karte zeigt ein einfaches Modell mit Turm, Saal und Ringmauer',
        'Im Tal einige Höfe um eine erste Kirche, vermutlich dort, wo heute St. Moriz steht. 1075 heißt die Siedlung Truftelstat',
        'Keine Stadtmauer, kein Markt, kein Rathaus',
        '1074/75 gründen Benediktiner aus Saalfeld auf dem Berg eine Propstei; dabei werden Kapelle und Kornspeicher der Burg genannt',
        'Ringsum Wald und Felder. Die Dörfer der Umgebung werden meist erst später erwähnt'],
      note: 'Wie Coburg 1056 aussah, ist kaum überliefert. Burg, Kirche und Höfe sind einfache Modelle nach dem, was die Urkunden nennen; Lage und Zahl der Höfe sind geschätzt, die Felder nur angedeutet.',
    },
    en: {
      title: 'Coburg around 1056',
      lead: 'The name Coburg appears in a charter for the first time: in 1056 the Polish queen Richeza gives her lands around Coburg to Archbishop Anno of Cologne. A castle stands on the hill and a small settlement in the valley. There is no town yet.',
      items: ['An early castle on the hill. Nobody knows what it looked like; the map shows a simple model with a tower, a hall and a ring wall',
        'In the valley a few farmsteads round a first church, probably where St. Moriz stands today. In 1075 the settlement is called Truftelstat',
        'No town wall, no market, no town hall',
        'In 1074/75 Benedictine monks from Saalfeld found a priory on the hill; the record names the castle chapel and granary',
        'Forest and fields all around. Most villages nearby are only mentioned later'],
      note: 'Little is known about Coburg in 1056. Castle, church and farmsteads are simple models based on what the records name; where and how many farmsteads stood is estimated, and the fields are only hinted at.',
    },
    src: ['residenzen', 'coburg', 'veste', 'moriz'],
  },
  1331: {
    de: {
      title: 'Coburg um 1331',
      lead: 'Kaiser Ludwig der Bayer verleiht Coburg 1331 das Stadtrecht. Im 13. Jahrhundert ist eine planmäßig angelegte Stadt mit Ringmauer und Toren entstanden. Die Burg auf dem Berg gehört den Grafen von Henneberg, 1353 erben die Wettiner die Herrschaft.',
      items: ['Innere Stadtmauer mit Graben, Judentor, Spitaltor, Steintor und Inneres Ketschentor',
        'Vor den Toren wachsen Vorstädte. Die Ketschenvorstadt im Süden bekommt gerade ihre Mauer mit dem Ketschentor; 1321 wird die jüdische Vorstadt erstmals genannt',
        'Den Marktplatz gibt es noch nicht: Markt ist auf dem Kirchhof von St. Moriz. St. Moriz ist noch die kleinere romanische Kirche',
        'Noch nicht gebaut: Rathaus, Münzmeisterhaus, Heilig-Kreuz-Kirche, Ehrenburg. Wo später die Ehrenburg steht, liegt seit etwa 1250 das Franziskanerkloster'],
      note: 'Rekonstruktion, vereinfacht. Häuser zeigt die Karte in ihrer heutigen Form; die Veste war damals kleiner, die Kirche vor St. Moriz ist ein einfaches Modell.',
    },
    en: {
      title: 'Coburg around 1331',
      lead: 'In 1331 Emperor Louis the Bavarian grants Coburg its town charter. In the 13th century a planned town with a ring wall and gates has grown up. The castle on the hill belongs to the counts of Henneberg; in 1353 the Wettins inherit the lordship.',
      items: ['Inner town wall with moat, Judentor, Spitaltor, Steintor and inner Ketschentor',
        'Suburbs grow in front of the gates. The Ketschen suburb in the south is just getting its wall with the Ketschentor; the Jewish suburb is first named in 1321',
        'There is no market square yet: the market is held in the churchyard of St. Moriz, which is still the smaller Romanesque church',
        'Not built yet: town hall, Münzmeisterhaus, Holy Cross church, Ehrenburg. Where the Ehrenburg will stand, there has been a Franciscan friary since about 1250'],
      note: 'Simplified reconstruction. Houses are shown in their present form; the Veste was smaller then, and the church before St. Moriz is a simple model.',
    },
    src: ['residenzen', 'coburg', 'veste', 'moriz'],
  },
  1530: {
    de: {
      title: 'Coburg um 1530',
      lead: 'Eine kleine Stadt mit rund 2.000 Einwohnern, ganz von Mauer und Graben umschlossen. Vier Tore führen hinein, vor jedem liegt eine Vorstadt. 1530 wohnt Martin Luther ein halbes Jahr auf der Veste, während in Augsburg der Reichstag tagt.',
      items: ['Innere Stadtmauer mit Graben, im Süden eine zweite, äußere Mauer',
        'Steintor, Inneres Ketschentor, Äußeres Judentor, Hahntor und Kreuztor stehen noch',
        'Noch nicht gebaut: Ehrenburg (dort steht das Franziskanerkloster), Stadthaus, Casimirianum, Zeughaus, Hofgarten',
        'Rundherum Felder; Ketschendorf, Neuses, Cortendorf und die anderen Orte sind eigene Dörfer'],
    },
    en: {
      title: 'Coburg around 1530',
      lead: 'A small town of about 2,000 people, fully enclosed by wall and moat. Four gates lead in, each with a suburb in front. In 1530 Martin Luther lives at the Veste for half a year while the Imperial Diet meets in Augsburg.',
      items: ['Inner town wall with moat, and a second, outer wall in the south',
        'Steintor, inner Ketschentor, outer Judentor, Hahntor and Kreuztor still stand',
        'Not built yet: the Ehrenburg (the Franciscan friary stands there), Stadthaus, Casimirianum, Zeughaus, Hofgarten',
        'Fields all around; Ketschendorf, Neuses, Cortendorf and the other places are separate villages'],
    },
    src: ['lehfeldt', 'denkmal', 'liste', 'veste', 'coburg'],
  },
  1700: {
    de: {
      title: 'Coburg um 1700',
      lead: 'Coburg ist Residenzstadt. Herzog Johann Casimir hat um 1600 Kanzlei (heute Stadthaus), Gymnasium Casimirianum und Zeughaus bauen lassen. Herzog Albrecht legt 1680 den Hofgarten an, baut den Marstall und lässt ab 1690 die Ehrenburg als Barockschloss erneuern. Mauer, Gräben und Tore stehen noch vollständig.',
      items: ['Ehrenburg, Stadthaus, Casimirianum, Marstall und Salvatorkirche stehen',
        'Hofgarten als ummauerter Terrassengarten',
        'Mauer, Gräben und alle Tore wie um 1530'],
    },
    en: {
      title: 'Coburg around 1700',
      lead: 'Coburg is a ducal residence. Around 1600 Duke Johann Casimir built the chancellery (today’s Stadthaus), the Casimirianum grammar school and the arsenal. Duke Albrecht lays out the Hofgarten in 1680, builds the Marstall and from 1690 rebuilds the Ehrenburg as a Baroque palace. Walls, moats and gates are still complete.',
      items: ['Ehrenburg, Stadthaus, Casimirianum, Marstall and Salvator church stand',
        'Hofgarten as a walled terraced garden',
        'Walls, moats and all gates as around 1530'],
    },
    src: ['lehfeldt', 'denkmal', 'liste', 'hofgarten', 'coburg'],
  },
  1900: {
    de: {
      title: 'Coburg um 1900',
      lead: 'Die Befestigung ist verschwunden: Zwischen 1791 und 1859 fielen die meisten Tore, an Stelle der Gräben liegen Grünanlagen und der Schlossplatz. Die Ehrenburg hat ihre neugotische Fassade, es gibt das Hoftheater und seit 1858 die Eisenbahn. Gut 20.000 Menschen leben in der Stadt, die eng mit dem britischen Königshaus verwandt ist.',
      items: ['Erhalten sind nur Spitaltor, Judentor und das äußere Ketschentor',
        'Neu: Schlossplatz mit Arkaden, Landestheater, Reithalle, Palais Edinburgh, Bahnhof',
        'Die Stadt wächst nach Westen zum Bahnhof und entlang der Ausfallstraßen',
        'Ketschendorf, Cortendorf, Neuses und Wüstenahorn gehören erst ab 1934 zur Stadt',
        'Noch herzoglich: Erst nach der Volksabstimmung vom 30. November 1919 (rund 88 Prozent gegen Thüringen) kommt Coburg am 1. Juli 1920 zu Bayern'],
    },
    en: {
      title: 'Coburg around 1900',
      lead: 'The fortifications have gone: most gates fell between 1791 and 1859, and parks and the Schlossplatz have replaced the moats. The Ehrenburg has its neo-Gothic front, there is the court theatre and, since 1858, the railway. Some 20,000 people live in the town, which is closely related to the British royal family.',
      items: ['Only the Spitaltor, the Judentor and the outer Ketschentor survive',
        'New: Schlossplatz with the Arkaden, Landestheater, Reithalle, Palais Edinburgh, station',
        'The town grows west towards the station and along the main roads',
        'Ketschendorf, Cortendorf, Neuses and Wüstenahorn only join the town in 1934',
        'Still a duchy: only after the referendum of 30 November 1919 (around 88 per cent against Thuringia) does Coburg join Bavaria on 1 July 1920'],
    },
    src: ['lehfeldt', 'denkmal', 'liste', 'coburg', 'freistaat'],
  },
  [TODAY]: {
    de: { title: 'Coburg heute', lead: 'Die Stadt, wie sie heute ist, mit Bussen und Zügen nach Fahrplan.', items: [] },
    en: { title: 'Coburg today', lead: 'The town as it is today, with buses and trains running to the timetable.', items: [] },
    src: [],
  },
};
