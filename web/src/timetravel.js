// Time slider ("Zeitreise"): Coburg around 1530, 1700, 1900 and today.
// Buildings carry the year they were built (see world.js); walls, moats and lost gates come from
// history.json (pipeline/history.py) with a from/until year per part.
import * as THREE from 'three';
import { t, pick } from './i18n.js';
import { h } from './sheet.js';
import { fetchJSON, timeUniform } from './world.js';

export const TODAY = 9999;
export const EPOCHS = [1530, 1700, 1900, TODAY];

const SRC = {
  lehfeldt: ['Lehfeldt/Voss: Bau- und Kunstdenkmäler Thüringens, Heft XXXII, Coburg (1906)', 'https://digital.ub.uni-paderborn.de/download/pdf/8215490.pdf'],
  denkmal: ['Bayer. Landesamt für Denkmalpflege: Baudenkmäler Coburg, Ensemble Altstadt', 'https://geodaten.bayern.de/denkmal_static_data/externe_denkmalliste/pdf/denkmalliste_merge_463000.pdf'],
  coburg: ['Wikipedia: Coburg', 'https://de.wikipedia.org/wiki/Coburg'],
  veste: ['Wikipedia: Veste Coburg', 'https://de.wikipedia.org/wiki/Veste_Coburg'],
  hofgarten: ['Wikipedia: Hofgarten (Coburg)', 'https://de.wikipedia.org/wiki/Hofgarten_(Coburg)'],
};

// Texts per epoch. "items": what the map shows differently. Keep them short: they are read on a phone.
const TEXT = {
  1530: {
    de: {
      title: 'Coburg um 1530',
      lead: 'Eine kleine Stadt mit rund 2.000 Einwohnern, ganz von Mauer und Graben umschlossen. Vier Tore führen hinein, vor jedem liegt eine Vorstadt. 1530 wohnt Martin Luther ein halbes Jahr auf der Veste, während in Augsburg der Reichstag tagt.',
      items: ['Innere Stadtmauer mit Graben, im Süden eine zweite, äußere Mauer',
        'Steintor, Inneres Ketschentor, Äußeres Judentor, Hahntor und Kreuztor stehen noch',
        'Noch nicht gebaut: Ehrenburg (dort steht das Franziskanerkloster), Stadthaus, Casimirianum, Zeughaus, Hofgarten'],
    },
    en: {
      title: 'Coburg around 1530',
      lead: 'A small town of about 2,000 people, fully enclosed by wall and moat. Four gates lead in, each with a suburb in front. In 1530 Martin Luther lives at the Veste for half a year while the Imperial Diet meets in Augsburg.',
      items: ['Inner town wall with moat, and a second, outer wall in the south',
        'Steintor, inner Ketschentor, outer Judentor, Hahntor and Kreuztor still stand',
        'Not built yet: the Ehrenburg (the Franciscan friary stands there), Stadthaus, Casimirianum, Zeughaus, Hofgarten'],
    },
    src: ['lehfeldt', 'denkmal', 'veste', 'coburg'],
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
    src: ['lehfeldt', 'denkmal', 'hofgarten', 'coburg'],
  },
  1900: {
    de: {
      title: 'Coburg um 1900',
      lead: 'Die Befestigung ist verschwunden: Zwischen 1791 und 1859 fielen die meisten Tore, an Stelle der Gräben liegen Grünanlagen und der Schlossplatz. Die Ehrenburg hat ihre neugotische Fassade, es gibt das Hoftheater und seit 1858 die Eisenbahn. Gut 20.000 Menschen leben in der Stadt, die eng mit dem britischen Königshaus verwandt ist.',
      items: ['Erhalten sind nur Spitaltor, Judentor und das äußere Ketschentor',
        'Neu: Schlossplatz mit Arkaden, Landestheater, Reithalle, Palais Edinburgh, Bahnhof',
        'Ketschendorf, Cortendorf, Neuses und Wüstenahorn gehören erst ab 1934 zur Stadt'],
    },
    en: {
      title: 'Coburg around 1900',
      lead: 'The fortifications have gone: most gates fell between 1791 and 1859, and parks and the Schlossplatz have replaced the moats. The Ehrenburg has its neo-Gothic front, there is the court theatre and, since 1858, the railway. Some 20,000 people live in the town, which is closely related to the British royal family.',
      items: ['Only the Spitaltor, the Judentor and the outer Ketschentor survive',
        'New: Schlossplatz with the Arkaden, Landestheater, Reithalle, Palais Edinburgh, station',
        'Ketschendorf, Cortendorf, Neuses and Wüstenahorn only join the town in 1934'],
    },
    src: ['lehfeldt', 'denkmal', 'coburg'],
  },
  [TODAY]: {
    de: { title: 'Coburg heute', lead: 'Die Stadt, wie sie heute ist, mit Bussen und Zügen nach Fahrplan.', items: [] },
    en: { title: 'Coburg today', lead: 'The town as it is today, with buses and trains running to the timetable.', items: [] },
    src: [],
  },
};

const STR = {
  de: {
    timeTravel: 'Zeitreise', today: 'heute',
    ttIntro: 'Wähle eine Epoche. Gebäude, die es noch nicht gab, verschwinden; Stadtmauer, Gräben und verschwundene Tore erscheinen.',
    ttNote: 'Rekonstruktion, vereinfacht. Gebäude, die es damals schon gab, zeigt die Karte in ihrer heutigen Form. Häuser außerhalb der Altstadt sind in dieser Fassung noch nicht nach Baujahr ausgeblendet.',
    ttBack: 'zurück nach heute', ttBadge: 'Coburg um {y}',
  },
  en: {
    timeTravel: 'Time travel', today: 'today',
    ttIntro: 'Pick an era. Buildings that did not exist yet disappear; town wall, moats and lost gates appear.',
    ttNote: 'Simplified reconstruction. Buildings that already existed are shown in their present form. Houses outside the old town are not yet hidden by building date in this version.',
    ttBack: 'back to today', ttBadge: 'Coburg around {y}',
  },
};
export function tt(key, vars) {
  const s = pick({ de: STR.de[key], en: STR.en[key] }) ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k]) : s;
}

/** Walls, moats and lost gates: one mesh, each triangle visible from its "from" year until its "to" year. */
export class History {
  constructor(scene) {
    this.scene = scene;
    this.mesh = null;
  }

  async load(url) {
    const d = await fetchJSON(url);
    const cols = d.cols.map((hex) => new THREE.Color(hex));
    let n = 0;
    for (const p of d.parts) n += p.p.length / 3;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), span = new Float32Array(n * 2);
    let k = 0;
    for (const p of d.parts) {
      const c = cols[p.c];
      for (let i = 0; i < p.p.length; i += 3, k++) {
        pos[k * 3] = p.p[i] * 0.1; pos[k * 3 + 1] = p.p[i + 1] * 0.1; pos[k * 3 + 2] = p.p[i + 2] * 0.1;
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        span[k * 2] = p.f; span[k * 2 + 1] = p.t;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSpan', new THREE.BufferAttribute(span, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const hide = `
      if (uYear < aSpan.x || uYear >= aSpan.y) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`;
    const patch = (sh) => {
      sh.uniforms.uYear = timeUniform;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aSpan;\nuniform float uYear;')
        .replace('#include <project_vertex>', '#include <project_vertex>' + hide);
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = patch;
    mat.customProgramCacheKey = () => 'history-v1';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = patch;
    depth.customProgramCacheKey = () => 'history-depth-v1';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.visible = timeUniform.value < TODAY;
    this.scene.add(this.mesh);
  }

  setYear(y) {
    if (this.mesh) this.mesh.visible = y < TODAY;
  }
}

/** Is a landmark label (with optional "from"/"to" years) there in year y? */
export function existsIn(lm, y) {
  if (lm.from && y < lm.from) return false;
  if (lm.to && y >= lm.to) return false;
  return true;
}

function srcList(keys) {
  if (!keys.length) return null;
  return h('div', { class: 'sec small muted' }, h('div', { text: t('sources') }),
    h('ul', { class: 'lines' }, keys.map((k) => h('li', null, h('a', { href: SRC[k][1], target: '_blank', rel: 'noopener', text: SRC[k][0] })))));
}

/** The panel: era buttons, what you see, sources */
export function timeView(app) {
  return {
    key: 'time',
    title: () => tt('timeTravel'),
    share: () => (app.year === TODAY ? { kind: 'start' } : { kind: 'time', id: 'zeit-' + app.year, name: tt('ttBadge', { y: app.year }) }),
    render(body) {
      const seg = h('div', { class: 'seg era', role: 'group', 'aria-label': tt('timeTravel') });
      for (const y of EPOCHS) {
        const b = h('button', { class: y === app.year ? 'on' : '', 'aria-pressed': String(y === app.year), text: y === TODAY ? tt('today') : String(y) });
        b.addEventListener('click', () => app.setYear(y));
        seg.append(b);
      }
      body.append(h('div', { class: 'sec' }, h('p', { class: 'muted', style: 'margin:0 0 10px', text: tt('ttIntro') }), seg));
      const tx = TEXT[app.year];
      const l = pick({ de: tx.de, en: tx.en });
      const sec = h('div', { class: 'sec prose' }, h('h3', { text: l.title }), h('p', { text: l.lead }));
      if (l.items.length) sec.append(h('ul', { class: 'lines' }, l.items.map((s) => h('li', { text: s }))));
      body.append(sec);
      if (app.year !== TODAY) body.append(h('div', { class: 'sec small muted', text: tt('ttNote') }));
      const s = srcList(tx.src);
      if (s) body.append(s);
    },
  };
}
