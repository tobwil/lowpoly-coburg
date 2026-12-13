// Time slider ("Zeitreise"): Coburg around 1056, 1331, 1530, 1700, 1900 and today.
// Buildings carry the year they were built (see world.js); walls, moats and lost gates come from
// history.json (pipeline/history.py) with a from/until year per part.
import * as THREE from 'three';
import { t, pick } from './i18n.js';
import { h } from './sheet.js';
import { fetchJSON, timeUniform } from './world.js';
import { TODAY, EPOCHS, ERA_TEXT as TEXT } from './eras.js';

export { TODAY, EPOCHS };

const SRC = {
  lehfeldt: ['Lehfeldt/Voss: Bau- und Kunstdenkmäler Thüringens, Heft XXXII, Coburg (1906)', 'https://digital.ub.uni-paderborn.de/download/pdf/8215490.pdf'],
  denkmal: ['Bayer. Landesamt für Denkmalpflege: Baudenkmäler Coburg, Ensemble Altstadt', 'https://geodaten.bayern.de/denkmal_static_data/externe_denkmalliste/pdf/denkmalliste_merge_463000.pdf'],
  coburg: ['Wikipedia: Coburg', 'https://de.wikipedia.org/wiki/Coburg'],
  veste: ['Wikipedia: Veste Coburg', 'https://de.wikipedia.org/wiki/Veste_Coburg'],
  hofgarten: ['Wikipedia: Hofgarten (Coburg)', 'https://de.wikipedia.org/wiki/Hofgarten_(Coburg)'],
  freistaat: ['Wikipedia: Freistaat Coburg (Volksabstimmung 1919, Vereinigung mit Bayern 1920)', 'https://de.wikipedia.org/wiki/Freistaat_Coburg'],
  residenzen: ['Stefan Nöth: Coburg, in: Höfe und Residenzen im spätmittelalterlichen Reich (Residenzen-Kommission der Akademie der Wissenschaften zu Göttingen, 2003)', 'https://adw-goe.de/fileadmin/forschungsprojekte/resikom/dokumente/pdfs/HBI/C_2_Coburg.pdf'],
  moriz: ['Wikipedia: Morizkirche (Coburg)', 'https://de.wikipedia.org/wiki/Morizkirche_(Coburg)'],
  liste: ['Wikipedia: Liste der Baudenkmäler in Coburg (Baujahre)', 'https://de.wikipedia.org/wiki/Liste_der_Baudenkm%C3%A4ler_in_Coburg'],
};

const STR = {
  de: {
    timeTravel: 'Zeitreise', today: 'heute',
    ttIntro: 'Wähle eine Epoche. Gebäude, die es noch nicht gab, verschwinden; Stadtmauer, Gräben und verschwundene Tore erscheinen, ganz früh auch Burg und Höfe.',
    ttNote: 'Rekonstruktion, vereinfacht. Gebäude, die es damals schon gab, zeigt die Karte in ihrer heutigen Form. Welche Häuser schon standen, ist geschätzt: Altstadt, Vorstädte und alte Dorfkerne bleiben stehen, Baudenkmäler erscheinen ab ihrem Baujahr, die übrige Bebauung um 1900 nach der Lage alter Baudenkmäler.',
    ttBack: 'zurück nach heute', ttBadge: 'Coburg um {y}',
  },
  en: {
    timeTravel: 'Time travel', today: 'today',
    ttIntro: 'Pick an era. Buildings that did not exist yet disappear; town wall, moats and lost gates appear, and in the earliest eras castle and farmsteads.',
    ttNote: 'Simplified reconstruction. Buildings that already existed are shown in their present form. Which houses stood is estimated: the old town, its suburbs and old village centres stay, listed buildings appear from their construction date, and other buildings around 1900 follow where old listed buildings stand.',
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
      if (app.year !== TODAY) body.append(h('div', { class: 'sec small muted', text: l.note || tt('ttNote') }));
      const s = srcList(tx.src);
      if (s) body.append(s);
    },
  };
}
