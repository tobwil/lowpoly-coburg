import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { TouchGestures } from './touch.js';
import { World, fetchJSON, timeUniform } from './world.js';
import { Floodlights } from './floodlight.js';
import { Transit } from './transit.js';
import { Weather, SKY_DAY, ZEN_DAY } from './weather.js';
import { t, lang, setLang, onLang, applyStatic } from './i18n.js';
import { Sheet, h, ico } from './sheet.js';
import { ICON, poiColor, lmLabel, landmarkView, landmarksView, poiView, placesView, Parking, LandmarkVoice } from './places.js';
import { TourPlayer, toursListView, stopDistance, ARRIVE_M } from './tours.js';
import { hashFor, resolveHash } from './share.js';
import { Locator } from './locate.js';
import { History, TODAY, EPOCHS, existsIn, timeView, tt } from './timetravel.js';
import { Hints } from './hints.js';
import { Welcome } from './welcome.js';
import { setKidsOn, migrateBadges } from './kids.js';
import { paperView } from './paper.js';
import { teaserBlock } from './teaser.js';
import { newsBlock, newsView } from './news.js';
import { track } from './analytics.js';
import { Quality } from './quality.js';
import { setDataVersion } from './loader.js';
import { fingerprint } from './datacache.js';

applyStatic();
document.title = t('title');

const BASE = import.meta.env.BASE_URL + 'data/';
const START_RADIUS = 1500; // m around the start view that must be loaded before the loading screen goes
const SKY = SKY_DAY.clone();

// ---------------------------------------------------------------- renderer & scene
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// picture quality adapts to the device: see quality.js (and the "Leichter Modus" switch in the settings)
const quality = new Quality();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(SKY);

const scene = new THREE.Scene();
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 4500, 14000);

const camera = new THREE.PerspectiveCamera(38, 1, 4, 20000);
camera.position.set(-1350, 560, 1050);

const controls = new MapControls(camera, canvas);
controls.target.set(-150, 70, -60);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.minDistance = 20; // close enough for small fountains and figures
controls.maxDistance = 9000;
controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
controls.zoomToCursor = true;
const START_VIEW = { p: camera.position.clone(), g: controls.target.clone() };

const hemi = new THREE.HemisphereLight('#e4f0fb', '#b9aa8c', 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(quality.q.shadow, quality.q.shadow);
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- post-processing
// The scene renders into a target the size of the canvas; a full-screen pass adds the sky gradient,
// depth outlines and the sepia tone of the time slider.
let route = null; // walking route of the open tour (loaded with the first tour, see app.showRoute)
const rt = new THREE.WebGLRenderTarget(1, 1, {
  type: THREE.HalfFloatType,
  minFilter: THREE.NearestFilter,
  magFilter: THREE.NearestFilter,
  depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
});
const post = new THREE.ShaderMaterial({
  uniforms: {
    tColor: { value: rt.texture },
    tDepth: { value: rt.depthTexture },
    texel: { value: new THREE.Vector2() },
    near: { value: camera.near },
    far: { value: camera.far },
    edge: { value: 0.6 },
    sky: { value: new THREE.Color() },
    skyTop: { value: ZEN_DAY.clone() },
    // to find the direction of a sky pixel: how high above the horizon it is sets its colour
    invProj: { value: camera.projectionMatrixInverse },
    camWorld: { value: camera.matrixWorld },
    sepia: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor, tDepth;
    uniform vec2 texel;
    uniform float near, far, edge, sepia;
    uniform vec3 sky, skyTop;
    uniform mat4 invProj, camWorld;
    varying vec2 vUv;
    float lin(vec2 uv) {
      float z = texture2D(tDepth, uv).x;
      return near * far / (far - z * (far - near));
    }
    void main() {
      vec3 c = texture2D(tColor, vUv).rgb;
      // sky (nothing drawn there): a soft gradient from the hazy horizon (= fog colour) up to the zenith.
      // Rain and snow drawn over the sky keep their difference to the flat background colour.
      if (texture2D(tDepth, vUv).x > 0.999999) {
        vec4 v = invProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 dir = normalize(mat3(camWorld) * (v.xyz / v.w));
        float up = smoothstep(-0.04, 0.17, dir.y);
        c = mix(sky, skyTop, up) + (c - sky);
      }
      float d = lin(vUv);
      float diff = 0.0;
      diff += max(lin(vUv + vec2(texel.x, 0.0)) - d, 0.0);
      diff += max(lin(vUv - vec2(texel.x, 0.0)) - d, 0.0);
      diff += max(lin(vUv + vec2(0.0, texel.y)) - d, 0.0);
      diff += max(lin(vUv - vec2(0.0, texel.y)) - d, 0.0);
      float th = 1.2 + d * 0.035;
      float e = smoothstep(th, th * 1.6, diff);
      // no outline where the ground has already faded into the sky (edge of the surroundings)
      e *= smoothstep(0.02, 0.08, distance(c, sky));
      c *= 1.0 - edge * e * 0.42;
      // time slider: earlier centuries in a light engraving tone (linear colour space)
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(lum * 1.08, lum * 0.96, lum * 0.78), sepia);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
  depthTest: false,
  depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio, quality.q.dpr);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  rt.setSize(size.x, size.y);
  post.uniforms.texel.value.set(1 / size.x, 1 / size.y);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (route) route.resize(size.x, size.y, ratio);
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- sun
// sun: real position for the shown time (default) or the manual slider
const sunMode = { real: false, t: 0.42, ms: 0, night: false }; // live day/night is opt-in; night: the moon button
const sunReal = document.getElementById('sunReal');
sun.userData.dir = new THREE.Vector3(0.4, 0.7, 0.6).normalize();
document.getElementById('sun').addEventListener('input', (e) => {
  sunMode.real = false;
  sunMode.night = false;
  sunMode.t = e.target.value / 100;
  sunReal.setAttribute('aria-pressed', 'false');
});
sunReal.addEventListener('click', () => {
  sunMode.real = !sunMode.real;
  sunMode.night = false;
  sunReal.setAttribute('aria-pressed', String(sunMode.real));
});
// the moon button next to the zoom buttons: night with lit windows and landmarks, and back to day.
// "Day" is the slider's daylight, also when "live" shows the real night.
const nightBtn = document.getElementById('ctlNight');
function setNight(on) {
  sunMode.night = on;
  if (!on && sunMode.real) { sunMode.real = false; sunReal.setAttribute('aria-pressed', 'false'); }
  if (on) track('Nachtansicht', {});
}
nightBtn.addEventListener('click', () => setNight(!(weather && weather.night > 0.5)));
let nightShown = null;
function updateNightBtn() {
  const dark = !!weather && weather.night > 0.5;
  if (dark === nightShown) return;
  nightShown = dark;
  nightBtn.setAttribute('aria-pressed', String(dark));
  nightBtn.classList.toggle('on', dark);
}
let weather = null;
const wxEl = document.getElementById('wx');

function updateShadowCamera() {
  const dist = camera.position.distanceTo(controls.target);
  const r = THREE.MathUtils.clamp(dist * 0.9, 250, 1600);
  const cam = sun.shadow.camera;
  if (cam.right !== r) {
    // tight depth range around the target keeps shadow-map precision high (no acne stripes)
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = Math.max(1, 2000 - r * 1.5 - 300);
    cam.far = 2000 + r * 1.5 + 300;
    cam.updateProjectionMatrix();
  }
  const texel = (2 * r) / sun.shadow.mapSize.x;
  const t = controls.target;
  sun.target.position.set(Math.round(t.x / texel) * texel, t.y, Math.round(t.z / texel) * texel);
  sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 2000);
}

// ---------------------------------------------------------------- simulated clock (Europe/Berlin)
// the clock always shows the present: no fast-forward (the time slider covers history)
let simShift = 0; // only for automated tests (__app.setSim)
let simMs = Date.now();
let berlinOffset = 0;
function refreshOffset() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(simMs));
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  const wall = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  berlinOffset = wall - Math.floor(simMs / 1000) * 1000;
}
refreshOffset();
const ymd = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
function clockState() {
  const local = new Date(simMs + berlinOffset);
  const sec = local.getUTCHours() * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds() + local.getUTCMilliseconds() / 1000;
  const prev = new Date(local.getTime() - 86400000);
  return { sec, dow: local.getUTCDay(), today: ymd(local), yesterday: ymd(prev), local };
}
const clockWd = document.querySelector('#clock .wd'), clockHm = document.querySelector('#clock .hm');
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };

// ---------------------------------------------------------------- realtime (only where /api/realtime exists, e.g. on Netlify)
let rtState = 'off'; // off | live | error
let rtAt = 0;
async function pollRealtime() {
  try {
    const res = await fetch(new URL('api/realtime', location.href), { cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error(String(res.status));
    const data = await res.json();
    if (!data.trips) throw new Error('no data');
    if (transit) transit.setRealtime(data);
    rtState = 'live';
    rtAt = data.t * 1000;
    setTimeout(pollRealtime, 60000);
  } catch {
    // static hosting without the function: stay on the timetable, retry rarely
    if (rtState === 'live') rtState = 'error';
    setTimeout(pollRealtime, rtState === 'off' ? 600000 : 120000);
  }
}
// live delays only make sense while the clock shows (roughly) the present
const isLiveTime = () => Math.abs(simMs - Date.now()) < 20 * 60000;

// ---------------------------------------------------------------- labels and map markers
const labelsEl = document.getElementById('labels');
const labels = [];
const RANK = { landmark: 0, poi: 1, place: 2 };
function addLabel(text, pos, kind, cls, onClick, extra = {}) {
  const el = document.createElement('div');
  el.className = 'label ' + cls;
  el.textContent = text;
  el.addEventListener('click', (e) => { if (!gestures.justDragged()) onClick(e); }); // a drag that starts on a sign moves the map
  labelsEl.appendChild(el);
  const l = { el, pos, kind, ...extra };
  labels.push(l);
  return l;
}
function addLandmarkLabels(list) {
  for (const lm of list) {
    if (lm.kind === 'place') {
      addLabel(lm.name, new THREE.Vector3(lm.x, lm.y + 12, lm.z), 'place', 'place' + (lm.out ? ' out' : ''),
        () => flyTo(lm, 700));
    } else {
      // "t": height of the highest roof point (or tower cap) above the anchor; the stem ends 1 m above
      // it, at "tx"/"tz" where that point is (the tower of a church, not the middle of its nave)
      const lift = lm.t != null ? lm.t + 1 : 40;
      lm.label = addLabel(lmLabel(lm), new THREE.Vector3(lm.tx ?? lm.x, lm.y + lift, lm.tz ?? lm.z), 'landmark', '',
        () => app.showLandmark(lm), { lm });
    }
  }
}
function addPoiMarkers(list) {
  for (const p of list) {
    const l = addLabel(ICON[p.c], new THREE.Vector3(p.x, p.y + 7, p.z), 'poi', 'poi', () => app.showPoi(p), { cat: p.c, item: p });
    l.el.style.borderColor = poiColor(p.c);
    l.el.style.color = poiColor(p.c);
    l.el.title = p.n;
    l.w = 26;
    p.label = l;
  }
}
let selected = null;
function select(item) {
  if (selected && selected.label) selected.label.el.classList.remove('sel');
  selected = item;
  if (item && item.label) item.label.el.classList.add('sel');
}
const showNames = () => document.getElementById('showLabels').checked;
document.getElementById('showLabels').addEventListener('change', () => {
  for (const l of labels) if (l.kind !== 'poi') l.el.classList.add('hidden');
});
const tmp = new THREE.Vector3();
const placed = [];
// a sign whose building is behind a hill would float in the sky: walk the line of sight over the
// terrain (cheap height lookups, refreshed a few times a second per sign)
const occTmp = new THREE.Vector3();
function behindHill(l, now) {
  if (!world) return false;
  if (l.occAt && now - l.occAt < 250) return l.occ;
  l.occAt = now;
  const a = camera.position, len = a.distanceTo(l.pos);
  const n = THREE.MathUtils.clamp(Math.round(len / 40), 8, 48);
  let occ = false;
  for (let i = 1; i < n && !occ; i++) {
    const k = i / n;
    if (len * (1 - k) < 30) break; // the last metres are the building itself
    occTmp.lerpVectors(a, l.pos, k);
    const g = world.heightAt(occTmp.x, occTmp.z);
    occ = g !== null && g > occTmp.y + 2;
  }
  return (l.occ = occ);
}
// the screen edges that are hidden (notch in landscape, window bars): signs keep clear of them
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px)';
document.body.append(safeProbe);
const safe = { l: 0, r: 0, at: -1 };
function safeEdges() {
  if (safe.at !== window.innerWidth) {
    const cs = getComputedStyle(safeProbe);
    safe.l = parseFloat(cs.paddingLeft) || 0; safe.r = parseFloat(cs.paddingRight) || 0; safe.at = window.innerWidth;
  }
  return safe;
}
function updateLabels() {
  const w = window.innerWidth, h = window.innerHeight;
  const se = safeEdges();
  const camDist = camera.position.distanceTo(controls.target);
  const names = showNames();
  const now = performance.now();
  const cands = [];
  for (const l of labels) {
    if (l.kind === 'poi' ? !activeCats.has(l.cat) : !names) { l.el.classList.add('hidden'); continue; }
    if (l.lm && !existsIn(l.lm, app.year)) { l.el.classList.add('hidden'); continue; }
    if (l.kind === 'poi' && app.year !== TODAY) { l.el.classList.add('hidden'); continue; }
    tmp.copy(l.pos).project(camera);
    const dist = camera.position.distanceTo(l.pos);
    const range = l.kind === 'place' ? (camDist > 700 && dist < 9000) : l.kind === 'poi' ? (dist < 2600 || l.item === selected) : dist < 4200;
    if (range && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && (l === (selected && selected.label) || !behindHill(l, now))) {
      cands.push({ l, dist, x: Math.round((tmp.x * 0.5 + 0.5) * w), y: Math.round((-tmp.y * 0.5 + 0.5) * h) });
    } else {
      l.el.classList.add('hidden');
    }
  }
  // declutter: selected first, then landmarks, points of interest, place names; nearest first
  const sel = selected && selected.label;
  cands.sort((a, b) => (a.l === sel ? -1 : b.l === sel ? 1 : RANK[a.l.kind] - RANK[b.l.kind] || a.dist - b.dist));
  placed.length = 0;
  const overlaps = (r, p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0;
  for (const c of cands) {
    if (!c.l.w) c.l.w = c.l.el.offsetWidth || c.l.el.textContent.length * 7 + 16;
    const lift = c.l.kind === 'place' ? 0 : c.l.kind === 'poi' ? 8 : 14;
    const hgt = c.l.kind === 'poi' ? 28 : 24;
    // a sign at the edge of the screen moves in so that it can be read; its stem keeps pointing at the building
    let x = c.x, dx = 0;
    if (c.l.kind !== 'poi') {
      const half = c.l.w / 2, m = 6;
      x = Math.min(Math.max(c.x, half + m + se.l), w - half - m - se.r);
      dx = THREE.MathUtils.clamp(c.x - x, -(half - 6), half - 6);
      if (Math.abs(c.x - x - dx) > 1) { c.l.el.classList.add('hidden'); continue; } // the building is off screen
    }
    const r = { x0: x - c.l.w / 2 - 3, x1: x + c.l.w / 2 + 3, y0: c.y - lift - hgt, y1: c.y - lift + 2 };
    // never under the buttons, the title or the open panel; never on top of a sign nearer to the camera
    const hit = obstacles.some((p) => overlaps(r, p)) || (c.l !== sel && placed.some((p) => overlaps(r, p)));
    c.l.el.classList.toggle('hidden', hit);
    if (hit) continue;
    placed.push(r);
    c.l.el.style.transform = `translate(${x}px, ${c.y - lift}px) translate(-50%, -100%)`;
    if (c.l.dx !== dx) { c.l.dx = dx; c.l.el.style.setProperty('--dx', dx + 'px'); }
    c.l.el.style.zIndex = String(c.l === sel ? 30000 : 20000 - Math.round(c.dist));
  }
}
// what the signs must keep clear of: bars, buttons and the open panel (measured a few times a second, not per frame)
const obstacles = [];
const OBSTACLE_IDS = ['title', 'tools', 'era', 'dock', 'mapctl', 'sheet', 'credit', 'hint'];
function measureObstacles() {
  obstacles.length = 0;
  for (const id of OBSTACLE_IDS) {
    const el = document.getElementById(id);
    if (!el || el.hidden || el.classList.contains('hidden') || el.classList.contains('folded')) continue;
    const b = el.getBoundingClientRect();
    if (b.width && b.height) obstacles.push({ x0: b.left - 2, x1: b.right + 4, y0: b.top - 2, y1: b.bottom + 4 });
  }
}

// ---------------------------------------------------------------- camera flights
let flight = null;
const CLEAR = { room: 4.5, above: 1.5, sight: 160, step: 1.5, tilt: 0.06, maxTilt: 1.45, far: 600, ease: 4 };
// hand: the visitor moved the camera since the last automatic flight; phi: polar angle that flight ended with
const camCtl = { hand: false, phi: null };
const _off = new THREE.Vector3();
const _sph = new THREE.Spherical();
const _q = new THREE.Vector3();
const _try = new THREE.Vector3();
// "reduce motion" in the system settings: no slow orbit during tours, camera jumps instead of long flights
const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const flightDur = (travel) => (reduceMotion.matches ? 0.01 : 1.3 + Math.min(2.2, travel / 1800));
const flightArc = (travel) => (reduceMotion.matches ? 0 : Math.min(900, travel * 0.22));
function orbit(on) {
  controls.autoRotate = on && !reduceMotion.matches;
  controls.autoRotateSpeed = 0.35;
}
function flyTo(p, dist, opts = {}) {
  const point = p.isVector3 ? p.clone() : new THREE.Vector3(p.x, p.y, p.z);
  const offset = camera.position.clone().sub(controls.target);
  if (opts.pitch !== undefined) {
    // keep the viewing direction, set a pleasant elevation angle
    const az = opts.az !== undefined ? opts.az : Math.atan2(offset.x, offset.z);
    offset.set(Math.sin(az) * Math.cos(opts.pitch), Math.sin(opts.pitch), Math.cos(az) * Math.cos(opts.pitch));
  }
  // portrait screens see less sideways: step back a little (framed flights have measured the screen already)
  if (camera.aspect < 1 && !opts.framed) dist *= Math.min(1.7, 1 / Math.sqrt(camera.aspect));
  offset.setLength(dist);
  const travel = controls.target.distanceTo(point);
  orbit(false);
  camCtl.hand = false; // an automatic view again: free sight to the target counts (keepOutOfBuildings)
  camCtl.phi = null;
  flight = {
    t: 0, dur: flightDur(travel), arc: flightArc(travel), orbit: !!opts.orbit,
    fromT: controls.target.clone(), toT: point, fromP: camera.position.clone(), toP: point.clone().add(offset),
  };
}
// keep what the camera looks at in the free part of the screen, not behind the open panel
const sheetEl = document.getElementById('sheet');
let sheetPressed = false;
sheetEl.addEventListener('pointerdown', () => { sheetPressed = true; });
for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => { sheetPressed = false; });
const topBars = ['title', 'tools', 'era'].map((id) => document.getElementById(id));
const dockEl = document.getElementById('dock');
const viewShift = { x: 0, y: 0, tx: 0, ty: 0 };
const LABEL_ROOM = 30; // room above a framed landmark for its sign
/** The part of the screen (CSS px) the map can be seen in: without the open panel (side panel on wide
 *  screens, bottom sheet on phones), the title bar and buttons at the top and the dock at the bottom. */
function freeRect() {
  const w = window.innerWidth, hh = window.innerHeight;
  const f = { x0: 0, y0: 0, x1: w, y1: hh };
  if (!sheet.open) return f;
  const r = sheetEl.getBoundingClientRect();
  if (r.left > w * 0.45) f.x1 = r.left;
  else if (r.top > hh * 0.3) f.y1 = r.top;
  for (const el of topBars) {
    const b = el && !el.hidden ? el.getBoundingClientRect() : null;
    if (b && b.height && b.bottom < hh * 0.4 && b.left < f.x1) f.y0 = Math.max(f.y0, b.bottom);
  }
  const d = dockEl.getBoundingClientRect();
  if (d.height && d.top > hh * 0.6) f.y1 = Math.min(f.y1, d.top);
  f.y0 = Math.min(f.y0 + LABEL_ROOM, f.y1 - 60);
  return f;
}
function measureShift() {
  viewShift.tx = 0; viewShift.ty = 0;
  if (!sheet.open) return;
  const f = freeRect();
  viewShift.tx = window.innerWidth / 2 - (f.x0 + f.x1) / 2;
  viewShift.ty = window.innerHeight / 2 - (f.y0 + f.y1) / 2;
}
/** Fly so that the whole landmark sits in the middle of the free part of the screen, seen from its
 *  front. The pipeline gives "t" (height of the highest roof above the anchor) and "fit" (smallest
 *  circle around the footprint); together they make a cylinder, and the camera steps back until all of
 *  it fits the free area. "view" is the compass heading towards the main front. */
const FRAME_PITCH = [0.5, 0.75]; // radians: over the roofs in front, low enough to see the front, not the roof
const SMALL_PITCH = 0.38; // at least 22 degrees; the pipeline raises it ("pitch") until the view clears the roofs
const SMALL_DIST = [26, 70];
let framedLm = null; // the landmark the camera has framed, until the visitor moves the map themselves
function frameLandmark(lm) {
  framedLm = lm;
  const h = lm.t != null ? lm.t : 20;
  const [cx, cz, fr] = lm.fit || [lm.x, lm.z, 20];
  const r = Math.min(fr, 300); // large parks: show the heart of them, not the whole district
  const centre = new THREE.Vector3(cx, lm.y + h / 2, cz);
  // elevation: as now, but steep enough to see over the roofs in front
  const off = camera.position.clone().sub(controls.target);
  // small landmarks (fountains, figures): from low down, out of the lane the pipeline found most open
  // houses in lanes: the pipeline's "pitch" looks over the row of houses across the lane at the front
  const pitch = lm.small ? Math.max(lm.pitch || 0, SMALL_PITCH) : lm.pitch != null ? lm.pitch : THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(off.y / off.length(), -1, 1)), ...FRAME_PITCH);
  // compass heading: towards the main front and entrance ("view" from the pipeline), else keep the current one
  const az = lm.view != null ? lm.view : Math.atan2(off.x, off.z);
  const back = new THREE.Vector3(Math.sin(az) * Math.cos(pitch), Math.sin(pitch), Math.cos(az) * Math.cos(pitch));
  const fwd = back.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  // the free area as view angles (the view is shifted so that its centre is where the camera looks)
  measureShift();
  const f = freeRect();
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / window.innerHeight / 1.1; // 10 % margin
  const tanX = tanV * (f.x1 - f.x0), tanY = tanV * (f.y1 - f.y0);
  // nearest distance at which every point of the cylinder lies inside the free area
  let dist = 0;
  const p = new THREE.Vector3();
  for (let k = 0; k < 16; k++) {
    for (const y of [-h / 2, h / 2]) {
      p.set(Math.cos(k * Math.PI / 8) * r, y, Math.sin(k * Math.PI / 8) * r);
      const depth = p.dot(fwd);
      dist = Math.max(dist, depth + Math.abs(p.dot(right)) / tanX, depth + Math.abs(p.dot(up)) / tanY);
    }
  }
  const near = lm.small ? SMALL_DIST : lm.pitch != null ? [70, 3000] : [170, 3000];
  flyTo(centre, THREE.MathUtils.clamp(dist, ...near), { pitch, az, framed: true });
}
function applyShift(dt) {
  const k = Math.min(1, dt * 5);
  viewShift.x += (viewShift.tx - viewShift.x) * k;
  viewShift.y += (viewShift.ty - viewShift.y) * k;
  const w = window.innerWidth, hh = window.innerHeight;
  if (Math.abs(viewShift.x) < 0.5 && Math.abs(viewShift.y) < 0.5 && !viewShift.tx && !viewShift.ty) {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
  } else camera.setViewOffset(w, hh, viewShift.x, viewShift.y, w, hh);
}
function stepFlight(dt) {
  flight.t = Math.min(1, flight.t + dt / flight.dur);
  const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
  controls.target.lerpVectors(flight.fromT, flight.toT, k);
  camera.position.lerpVectors(flight.fromP, flight.toP, k);
  camera.position.y += Math.sin(Math.PI * k) * flight.arc; // lift over hills on long flights
  if (flight.t >= 1) {
    if (flight.orbit) orbit(true);
    // the angle this flight chose: a house in the way makes the view steeper only for as long as it is in the way
    if (!flight.key) camCtl.phi = _sph.setFromVector3(_off.subVectors(camera.position, controls.target)).phi;
    flight = null;
  }
}
// any manual camera move stops the slow tour orbit
canvas.addEventListener('pointerdown', () => { orbit(false); framedLm = null; camCtl.hand = true; });
canvas.addEventListener('wheel', () => { orbit(false); framedLm = null; camCtl.hand = true; }, { passive: true });
// zoom towards the mouse only where it points at the ground nearby: with the mouse on the sky or the
// far horizon, each turn of the wheel carried the camera kilometres towards the horizon (out of the town)
window.addEventListener('wheel', (e) => {
  if (e.target !== canvas) return;
  const hit = gestures.planeAt(e.clientX, e.clientY, controls.target.y);
  controls.zoomToCursor = !!hit && hit.distanceTo(camera.position) < 3 * camera.position.distanceTo(controls.target);
}, { capture: true, passive: true });

// Safari's own pinch would zoom the whole page when it starts on the map: the map zooms instead
for (const ev of ['gesturestart', 'gesturechange']) document.getElementById('map').addEventListener(ev, (e) => e.preventDefault(), { passive: false });
// iPad/iPhone Safari can stay zoomed into the page (after a small text field, or a pinch on a panel
// or the start page). The map is then cut off at every edge, and since a pinch on the map moves the
// map, there is no way back. Touching the map, closing the keyboard, the start page or turning the
// device sets the page back to its normal size.
const vpMeta = document.querySelector('meta[name="viewport"]');
const vpBase = vpMeta ? vpMeta.content : '';
let unzoomTimer = 0;
function pageZoomed() {
  const vv = window.visualViewport;
  return !!vv && (vv.scale > 1.01 || Math.abs(vv.offsetLeft) > 1 || window.scrollX !== 0 || window.scrollY !== 0);
}
function unzoomPage() {
  if (!pageZoomed()) return;
  window.scrollTo(0, 0);
  if (!vpMeta || unzoomTimer) return;
  // a new maximum scale makes Safari fit the page to the screen again; afterwards pinching is allowed again
  vpMeta.content = vpBase + ', maximum-scale=1';
  unzoomTimer = setTimeout(() => { vpMeta.content = vpBase; unzoomTimer = 0; }, 400);
}
document.getElementById('map').addEventListener('pointerdown', unzoomPage, { passive: true });
document.addEventListener('focusout', (e) => {
  if (e.target.matches && e.target.matches('input, select, textarea')) setTimeout(() => { if (!document.activeElement || !document.activeElement.matches('input, select, textarea')) unzoomPage(); }, 300);
});
window.addEventListener('orientationchange', () => setTimeout(unzoomPage, 500));
// ?vp shows what the browser reports about the visible area (for reports like "cut off on the iPad")
if (new URLSearchParams(location.search).has('vp')) {
  const box = h('pre', { style: 'position:fixed;z-index:99;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;padding:8px 10px;background:#000c;color:#fff;font:12px/1.4 monospace;pointer-events:none' });
  document.body.append(box);
  const probe = h('div', { style: 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)' });
  document.body.append(probe);
  const show = () => {
    const vv = window.visualViewport || {};
    const cs = getComputedStyle(probe);
    box.textContent = [
      `inner ${innerWidth}×${innerHeight}  client ${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`,
      `screen ${screen.width}×${screen.height}  dpr ${devicePixelRatio}`,
      `visual ${Math.round(vv.width)}×${Math.round(vv.height)}  scale ${(vv.scale || 0).toFixed(3)}  off ${Math.round(vv.offsetLeft)},${Math.round(vv.offsetTop)}`,
      `scroll ${scrollX},${scrollY}  safe t${cs.paddingTop} r${cs.paddingRight} b${cs.paddingBottom} l${cs.paddingLeft}`,
    ].join('\n');
  };
  show();
  window.addEventListener('resize', show);
  if (window.visualViewport) { visualViewport.addEventListener('resize', show); visualViewport.addEventListener('scroll', show); }
  setInterval(show, 1000);
}
// fingers on the phone: the gestures of the usual map apps (see touch.js)
const gestures = new TouchGestures({
  el: document.getElementById('map'), canvas, camera, controls,
  heightAt: (x, z) => (world ? world.heightAt(x, z) : null),
  onStart: () => { flight = null; orbit(false); framedLm = null; camCtl.hand = true; },
  onTurn: () => { if (loc) loc.alignHeading = false; },
  animate: (toT, toP) => {
    flight = { t: 0, dur: reduceMotion.matches ? 0.01 : 0.32, arc: 0, orbit: false, key: true, fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP };
  },
});

// ---------------------------------------------------------------- map controls without gestures (keyboard and the +/−/compass buttons)
const KEY_STEP = { pan: 0.18, turn: THREE.MathUtils.degToRad(20), tilt: THREE.MathUtils.degToRad(8), zoom: 1.35 };
const UP = new THREE.Vector3(0, 1, 0);
/** one step of the camera: in, out, left, right, fwd, back, turnL, turnR, tiltUp, tiltDown, compass (north means the camera looks north) */
function moveCamera(action) {
  orbit(false);
  framedLm = null;
  camCtl.hand = true;
  // continue from where a running step ends, so holding a key (or tapping fast) keeps going
  const fromT = controls.target.clone(), fromP = camera.position.clone();
  const toT = flight && flight.key ? flight.toT.clone() : fromT.clone();
  const toP = flight && flight.key ? flight.toP.clone() : fromP.clone();
  const off = toP.clone().sub(toT);
  const dist = off.length();
  let dur = 0.28;
  if (action === 'in' || action === 'out') {
    off.setLength(THREE.MathUtils.clamp(dist * (action === 'in' ? 1 / KEY_STEP.zoom : KEY_STEP.zoom), controls.minDistance, controls.maxDistance));
  } else if (action === 'compass') {
    // turned map → back to north; already north (or flying there) → a quarter turn, so it also rotates the view
    const az = Math.atan2(off.x, off.z);
    const north = Math.abs(az) < THREE.MathUtils.degToRad(3);
    off.applyAxisAngle(UP, north ? -Math.PI / 2 : -az);
    dur = 0.6;
    if (loc) loc.alignHeading = false;
  } else if (action === 'turnL' || action === 'turnR') {
    off.applyAxisAngle(UP, (action === 'turnL' ? -1 : 1) * KEY_STEP.turn);
    if (loc) loc.alignHeading = false;
  } else if (action === 'tiltUp' || action === 'tiltDown') {
    const polar = THREE.MathUtils.clamp(Math.acos(off.y / dist) + (action === 'tiltUp' ? -1 : 1) * KEY_STEP.tilt, 0.05, controls.maxPolarAngle);
    const az = Math.atan2(off.x, off.z);
    off.set(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(dist);
  } else {
    // move over the ground: "fwd" goes where the camera looks
    const fwd = new THREE.Vector3(-off.x, 0, -off.z).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const step = Math.max(20, dist * KEY_STEP.pan);
    const move = action === 'fwd' ? fwd : action === 'back' ? fwd.negate() : action === 'right' ? right : right.negate();
    toT.addScaledVector(move, step);
    if (follow) stopFollow();
    if (loc && loc.state === 'follow') loc.setState('shown');
  }
  flight = { t: 0, dur: reduceMotion.matches ? 0.01 : dur, arc: 0, orbit: false, key: true, fromT, toT, fromP, toP: toT.clone().add(off) };
}
// keyboard on the focused map: arrows move, Shift + arrows rotate and tilt, + and - zoom
const KEYS = { ArrowUp: ['fwd', 'tiltUp'], ArrowDown: ['back', 'tiltDown'], ArrowLeft: ['left', 'turnL'], ArrowRight: ['right', 'turnR'] };
canvas.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key;
  const action = KEYS[k] ? KEYS[k][e.shiftKey ? 1 : 0]
    : (k === '+' || k === '=' || k === 'PageUp') ? 'in' : (k === '-' || k === '_' || k === 'PageDown') ? 'out' : null;
  if (!action) return;
  e.preventDefault();
  moveCamera(action);
});
// buttons for one finger, a mouse without wheel or a touchpad (zoom and rotate without two-finger gestures)
const ctlEl = document.getElementById('mapctl');
const compassBtn = document.getElementById('ctlCompass');
const needle = compassBtn.querySelector('.needle');
document.getElementById('ctlIn').addEventListener('click', () => moveCamera('in'));
document.getElementById('ctlOut').addEventListener('click', () => moveCamera('out'));
const facesNorth = () => { const hd = app.viewHeading(); return Math.min(hd, 360 - hd) < 3; };
compassBtn.addEventListener('click', () => moveCamera('compass'));
let needleDeg = NaN, compassNorth = null;
function updateCompass() {
  const hd = Math.round(app.viewHeading());
  if (hd !== needleDeg) { needleDeg = hd; needle.style.transform = `rotate(${-hd}deg)`; }
  const north = facesNorth();
  if (north !== compassNorth) {
    compassNorth = north;
    compassBtn.dataset.tAria = north ? 'ctlTurn' : 'ctlNorth';
    compassBtn.dataset.tTitle = compassBtn.dataset.tAria;
    compassBtn.setAttribute('aria-label', t(compassBtn.dataset.tAria));
    compassBtn.title = t(compassBtn.dataset.tAria);
  }
}
// keep the buttons out from under the open panel: left of a side panel, above a bottom sheet
function placeMapControls() {
  ctlEl.style.removeProperty('--ctl-r');
  ctlEl.style.removeProperty('--ctl-b');
  ctlEl.classList.remove('squeezed');
  if (!sheet.open) return;
  const s = sheetEl.getBoundingClientRect(), c = ctlEl.getBoundingClientRect();
  if (!s.width || !(c.left < s.right && c.right > s.left && c.top < s.bottom && c.bottom > s.top)) return;
  if (s.left > window.innerWidth * 0.45) { ctlEl.style.setProperty('--ctl-r', `${Math.round(window.innerWidth - s.left + 10)}px`); return; }
  // above the panel; a panel pulled up high leaves no room below the bar at the top: then the buttons
  // step aside (fingers still zoom) instead of lying over the info and settings buttons
  let top = 0;
  for (const el of topBars) {
    const b = el && !el.hidden ? el.getBoundingClientRect() : null;
    if (b && b.height && b.right > c.left && b.left < c.right) top = Math.max(top, b.bottom);
  }
  if (s.top - 10 - c.height < top + 6) ctlEl.classList.add('squeezed');
  else ctlEl.style.setProperty('--ctl-b', `${Math.round(window.innerHeight - s.top + 10)}px`);
}
// ---------------------------------------------------------------- vehicle picking
const tip = document.getElementById('tip');
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let transit = null;
function pick(ev) {
  if (!transit || !transit.visible) return null;
  pointer.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(Object.values(transit.meshes), false);
  if (!hits.length) return null;
  const m = hits[0].object;
  const info = m.userData.info[hits[0].instanceId];
  return info ? transit.describe(m.userData.mode, info) : null;
}
function showTip(ev, info) {
  if (!info) { tip.classList.add('hidden'); return; }
  tip.replaceChildren();
  const b = document.createElement('b');
  b.textContent = info.name;
  tip.append(b, ` → ${info.head}`);
  const status = info.live ? statusText(info) + t('rtSuffix') : t('scheduled');
  if (info.next) tip.append(document.createElement('br'), t(info.atStop ? 'atStop' : 'nextStop', { s: stopName(info.next) }));
  tip.append(document.createElement('br'), [info.agency, status].filter(Boolean).join(' · '));
  // next to the pointer, but always inside the screen (phones: a tap near the right edge)
  tip.style.left = '0px';
  tip.style.top = '0px';
  tip.classList.remove('hidden');
  const w = tip.offsetWidth, ht = tip.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > W - 8) x = Math.max(8, Math.min(ev.clientX - 14 - w, W - 8 - w));
  if (y + ht > H - 8) y = Math.max(8, ev.clientY - 14 - ht);
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}
let lastMove = 0;
canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerType !== 'mouse' || ev.buttons) return;
  const now = performance.now();
  if (now - lastMove < 80) return;
  lastMove = now;
  const info = pick(ev);
  canvas.style.cursor = info ? 'pointer' : '';
  showTip(ev, info);
});
let downAt = null;
canvas.addEventListener('pointerdown', (ev) => { downAt = [ev.clientX, ev.clientY]; });
canvas.addEventListener('pointerup', (ev) => {
  if (!downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 6) return;
  showTip(ev, pick(ev));
});
let weatherPolling = false;
function enableWeather(on) {
  if (!weather) return;
  weather.enabled = on;
  if (on && !weatherPolling) {
    weatherPolling = true;
    weather.poll(location.href);
  }
}
document.getElementById('showWeather').addEventListener('change', (e) => {
  enableWeather(e.target.checked);
  try { localStorage.setItem('coburg-weather', e.target.checked ? '1' : '0'); } catch { /* storage unavailable */ }
});
// buses and trains run only in the present (the timetable is today's)
// the bus list (and a bus being followed) shows them even with the switch off
const vehiclesOpen = () => sheet.stack.some((v) => v.key === 'vehicles');
function applyTraffic() {
  const on = (document.getElementById('showTraffic').checked || vehiclesOpen() || !!follow) && app.year === TODAY;
  if (transit) transit.setVisible(on);
  if (!on) tip.classList.add('hidden');
  if (!on && follow) stopFollow();
}
document.getElementById('showTraffic').addEventListener('change', applyTraffic);

// ---------------------------------------------------------------- quality level, memory, coming back
// One level of quality.js at a time; the parts it sets: resolution, shadow map size and how often it
// is redrawn, rain drops, the near-detail radius, far trees and the view distance.
let shadowEvery = 1;
let frameNo = 0;
function applyQuality(q) {
  if (sun.shadow.mapSize.x !== q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } // made again at the new size
  }
  shadowEvery = q.shadowEvery;
  // redrawing the shadows only every n-th frame: they follow a moving view a moment later
  renderer.shadowMap.autoUpdate = shadowEvery === 1;
  renderer.shadowMap.needsUpdate = true;
  if (weather) weather.dropScale = q.rain;
  if (world) world.setQuality({ near: q.near, farTrees: q.farTrees });
  resize();
}
quality.onChange((q) => applyQuality(q));
const liteEl = document.getElementById('liteMode');
liteEl.checked = quality.lite;
liteEl.addEventListener('change', () => {
  quality.setLite(liteEl.checked);
});

// Where the visitor was: camera, era, open panel and tour stop. Saved when the page goes to the
// background; if the phone drops the page from memory meanwhile (or the graphics context is lost),
// the reload puts everything back as it was instead of starting over.
const VIEW_KEY = 'coburg-view';
function saveView() {
  if (!mapReady) return;
  const root = sheet.root, cur = sheet.current;
  const v = {
    t: Date.now(),
    p: camera.position.toArray().map((x) => Math.round(x * 10) / 10),
    g: controls.target.toArray().map((x) => Math.round(x * 10) / 10),
    year: app.year,
    root: root ? root.key : null,
    hash: cur && cur.share && cur.key !== 'share' ? hashFor(cur.share()) : '',
    tour: tours.tour ? [tours.tour.id, tours.i] : null,
  };
  try { sessionStorage.setItem(VIEW_KEY, JSON.stringify(v)); } catch { /* storage unavailable */ }
}
function takeSavedView() {
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null');
    sessionStorage.removeItem(VIEW_KEY);
    // only a fresh one, and only if the address still points where the visitor was (not a new link)
    if (!v || Date.now() - v.t > 30 * 60e3) return null;
    if (location.hash && location.hash !== '#' + v.hash) return null;
    return v;
  } catch { return null; }
}
const resumed = takeSavedView();
if (resumed) {
  camera.position.fromArray(resumed.p);
  controls.target.fromArray(resumed.g);
}
/** after the map is up: open what was open (without flying, the camera is already there) */
function restoreView(v) {
  if (v.year && v.year !== app.year) { app.setYear(v.year); clearTimeout(eraCountTimer); } // not counted again
  const tour = v.tour && app.tours.find((x) => x.id === v.tour[0]);
  if (tour) { tours.start(tour, v.tour[1], { resume: true }); return; }
  const r = v.hash ? resolveHash(app, '#' + v.hash) : null;
  if (r && r.kind === 'lm') { app.showLandmark(r.item, { keepCamera: true, resume: true }); return; }
  if (r && r.kind === 'poi') { select(r.item); sheet.show(poiView(app, r.item), { root: true }); return; }
  const views = { ...dockViews, settings: () => settingsView, about: () => aboutView };
  if (v.root && views[v.root]) sheet.show(views[v.root](), { root: true });
}

let lostTimer = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    saveView();
    // less memory while another app is in front: the phone is less likely to drop the page.
    // The shadow map and the near detail further out come back by themselves.
    if (world) world.trim();
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    rt.setSize(1, 1);
  } else {
    resize();
    renderer.shadowMap.needsUpdate = true;
    if (contextLost) lostTimer = setTimeout(() => location.reload(), 2500);
  }
});
window.addEventListener('pagehide', saveView);
// the graphics context can be taken away (memory pressure, GPU reset): the city's buffers are no
// longer in JS memory (world.js), so instead of rebuilding them here the page reloads where it was
let contextLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  saveView();
  if (document.visibilityState === 'visible') lostTimer = setTimeout(() => location.reload(), 2500);
});
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); saveView(); location.reload(); });

// ---------------------------------------------------------------- main loop
// ---------------------------------------------------------------- the camera stays out of the houses
// Turning, zooming, flying, keys and fingers all end in the frame loop, so the check runs there, on the
// final camera pose: the camera may not stand in a building (the near plane is 4 m away, so it keeps that
// much room); it rises over the roofs instead. Views the app chose itself (after a flight, the slow tour
// orbit) also keep free sight to the target: close up, a house in the way makes the view a little steeper
// (same distance), the way a camera crane would, and it sinks back to the chosen angle once the house has
// passed. A view set by hand (fingers, mouse, keys) keeps its angle, as in the map apps: a house may then
// hide the target, but the camera never ratchets up to a view straight down that cannot be tilted back.
// (CLEAR, camCtl: see the camera flights above)
function camFree(p) {
  return world.roofAt(p.x, p.z, CLEAR.room) < p.y - CLEAR.above;
}
function sightFree(p, t, dist) {
  if (dist > CLEAR.sight) return true;
  // from the target outwards; the building the target belongs to (a tower's middle) does not count
  let out = false;
  for (let s = 0; s < dist; s += CLEAR.step) {
    _q.lerpVectors(t, p, s / dist);
    const inside = world.roofAt(_q.x, _q.z) > _q.y + 0.3;
    if (!out) { out = !inside; continue; }
    if (inside) return false;
  }
  return true;
}
function liftOverRoofs(p) {
  const top = world.roofAt(p.x, p.z, CLEAR.room);
  if (top > p.y - CLEAR.above) p.y = top + CLEAR.above;
}
// The camera's target stays over the town (the area of the city chunks) and at a sensible height:
// panning and zooming can push it to the edge but not beyond, where only fog is left to see.
const TARGET_Y = [-60, 400]; // scene y: below the Itz valley floor to above the hills
const _shiftIn = new THREE.Vector3();
function cityBox() {
  const [E0, N0, E1, N1] = meta.bounds;
  const [OX, OY] = meta.origin;
  return { x0: E0 - OX, x1: E1 - OX, z0: OY - N1, z1: OY - N0 };
}
function viewBroken() {
  const p = camera.position, t = controls.target;
  return ![p.x, p.y, p.z, t.x, t.y, t.z].every(Number.isFinite);
}
function outsideCity() {
  if (viewBroken()) return true;
  const b = cityBox(), t = controls.target;
  return t.x < b.x0 || t.x > b.x1 || t.z < b.z0 || t.z > b.z1 || t.y < TARGET_Y[0] || t.y > TARGET_Y[1];
}
function resetView() {
  camera.position.copy(START_VIEW.p);
  controls.target.copy(START_VIEW.g);
}
function keepInCity() {
  if (!meta) return;
  if (viewBroken()) { resetView(); return; }
  const b = cityBox(), t = controls.target;
  _shiftIn.set(
    THREE.MathUtils.clamp(t.x, b.x0, b.x1) - t.x,
    THREE.MathUtils.clamp(t.y, TARGET_Y[0], TARGET_Y[1]) - t.y,
    THREE.MathUtils.clamp(t.z, b.z0, b.z1) - t.z,
  );
  if (_shiftIn.lengthSq() === 0) return;
  t.add(_shiftIn);
  camera.position.add(_shiftIn);
}
function keepOutOfBuildings(dt) {
  if (!world) return;
  const p = camera.position, t = controls.target;
  _off.subVectors(p, t);
  const dist = _off.length();
  if (dist > CLEAR.far) return;
  // during a flight (its end view is chosen free already) and for a view set by hand: only over the roofs
  if (flight || camCtl.hand) { liftOverRoofs(p); return; }
  // automatic view: from the chosen angle, only as much steeper as the sight to the target needs
  _sph.setFromVector3(_off);
  const cur = _sph.phi;
  const base = camCtl.phi != null ? camCtl.phi : cur;
  let want = null;
  for (let phi = base; phi > Math.max(0.02, base - CLEAR.maxTilt); phi -= CLEAR.tilt) {
    _sph.phi = phi;
    _try.setFromSpherical(_sph).add(t);
    if (camFree(_try) && sightFree(_try, t, dist)) { want = phi; break; }
  }
  if (want !== null && Math.abs(want - cur) > 1e-4) {
    // smoothly, not in steps (the orbit passes houses one after the other)
    _sph.phi = cur + (want - cur) * Math.min(1, dt * CLEAR.ease);
    p.copy(_try.setFromSpherical(_sph).add(t));
  }
  // nothing free on the way up (a tall tower right behind), or still on the way: at least above the roofs
  liftOverRoofs(p);
}

let world = null;
let historyLayer = null; // walls and lost gates for the time slider
const floods = new Floodlights(); // landmarks lit at night
let streamTimer = 0;
let clockTimer = 0;
const timer = new THREE.Timer();
let lastWelcomeDraw = 0;
function frame() {
  timer.update();
  const rawDt = timer.getDelta();
  const dt = Math.min(rawDt, 0.1);
  if (contextLost) { requestAnimationFrame(frame); return; }
  // frame rate counts only while the map is drawn every frame (not behind the start page)
  quality.frame(rawDt, mapReady && !welcome.isOpen && document.visibilityState === 'visible');
  simMs = Date.now() + simShift;
  if (flight) stepFlight(dt);
  else if (gestures.update(dt) && follow) stopFollow();
  applyShift(dt);
  controls.update();
  keepInCity();
  // never inside a hill: orbiting low on a slope could put the camera below the ground
  const groundY = world ? world.heightAt(camera.position.x, camera.position.z) : null;
  if (groundY !== null && camera.position.y < groundY + 4) camera.position.y = groundY + 4;
  keepOutOfBuildings(dt);
  const camDist = camera.position.distanceTo(controls.target);
  if (weather) {
    sunMode.ms = simMs;
    weather.apply(sunMode, camDist, scene.fog);
    // the lowest quality levels see a little less far
    scene.fog.near *= quality.q.view;
    scene.fog.far *= quality.q.view;
    weather.update(dt, camera.position, dt);
    floods.update(dt, controls.target, weather.night, app.year === TODAY, (lm) => existsIn(lm, app.year));
  }
  streamTimer -= dt;
  if (world && streamTimer <= 0) {
    world.update(controls.target, camDist);
    streamTimer = 0.3;
  }
  const cs = clockState();
  clockTimer -= dt;
  if (clockTimer <= 0) {
    clockTimer = 0.25;
    const hh = String(cs.local.getUTCHours()).padStart(2, '0');
    const mm = String(cs.local.getUTCMinutes()).padStart(2, '0');
    // phones show one line, "MiniCoburg · 19:52 · 3 °C 🌧": the weekday and the weather word hide there (style.css)
    setText(clockWd, t('weekdays')[cs.dow] + ' ');
    setText(clockHm, `${hh}:${mm}`);
    if (weather) {
      const on = !!(weather.data && weather.enabled);
      const key = on ? weather.summary(lang) + '|' + weather.icon(cs.local.getUTCHours()) : '';
      if (wxEl.dataset.k !== key) {
        wxEl.dataset.k = key;
        wxEl.replaceChildren(...(on ? [h('span', { class: 'sep', text: ' · ' }), h('span', { class: 'wxt' }, String(Math.round(weather.data.temp)), h('span', { class: 'u1', text: ' °C' }), h('span', { class: 'u2', 'aria-hidden': 'true', text: '°' })), ' ',
          h('span', { class: 'wxw', text: weather.word(lang) }), h('span', { class: 'wxi', 'aria-hidden': 'true', text: weather.icon(cs.local.getUTCHours()) })] : []));
      }
    }
    listTimer -= 0.25;
    // not while a finger or the mouse is down on the list: the tap would land on a replaced button
    if (listTimer <= 0 && !sheetPressed && sheet.current && sheet.current.key === 'vehicles') { sheet.render(); listTimer = 2; }
    if (Math.random() < 0.02) refreshOffset();
    measureShift();
    measureObstacles();
  }
  if (transit) {
    const fresh = transit.fresh;
    transit.update(cs.today, cs.yesterday, cs.sec, rtState === 'live' && isLiveTime());
    // the bus list opened with the switch off: fill it now, not with the next refresh
    if (fresh && !transit.fresh && sheet.current && sheet.current.key === 'vehicles') sheet.render();
    // the followed bus has its own sign with the destination
    transit.updateLabels(camera, window.innerHeight, follow && follow.trip);
  }
  updateFollow(dt);
  if (loc) {
    if (flight && loc.state === 'follow' && loc.hasFix) {
      // keep the flight heading for your current position
      const off = flight.toP.clone().sub(flight.toT);
      flight.toT.copy(loc.pos);
      flight.toP.copy(loc.pos).add(off);
    }
    loc.update(dt, camera, controls, !flight);
    updateGuide();
  }
  updateShadowCamera();
  post.uniforms.sky.value.copy(scene.background);
  if (weather) post.uniforms.skyTop.value.copy(weather.zenith);
  // ease the engraving tone in and out when the era changes
  post.uniforms.sepia.value += ((app.year === TODAY ? 0 : 0.55) - post.uniforms.sepia.value) * Math.min(1, dt * 4);
  // behind the start page the map only needs a picture now and then (shaders ready, tiles uploaded)
  const nowMs = performance.now();
  if (!welcome.isOpen || nowMs - lastWelcomeDraw > 500) {
    lastWelcomeDraw = nowMs;
    if (shadowEvery > 1 && frameNo++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    updateLabels();
    updateCompass();
    updateNightBtn();
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- vehicle list + follow
const followEl = document.getElementById('follow');
let follow = null; // { trip, lost }
let listTimer = 0;

function statusText(d) {
  if (!d.live) return t('timetable');
  if (d.delay > 0) return t('minLate', { n: d.delay });
  if (d.delay < 0) return t('minEarly', { n: d.delay });
  return t('onTime');
}
function vehicleItems(mode) {
  if (!transit) return [];
  return transit.active
    .filter((a) => (mode === 'bus' ? a.mode === 'bus' : a.mode !== 'bus'))
    .map((a) => ({ a, d: transit.describe(a.mode, a.info) }))
    .sort((x, y) => x.d.name.localeCompare(y.d.name, 'de', { numeric: true }) || x.d.head.localeCompare(y.d.head, 'de'));
}
// "Coburg Theaterplatz" → "Theaterplatz": inside the town the town name says nothing
function stopName(n) {
  const m = /^Coburg[,\s]+(.+)$/.exec(n || '');
  return m ? m[1] : n || '';
}
function vehicleButton(a, d, extra) {
  return h('button', {
    class: follow && follow.trip === a.trip ? 'on' : null,
    'data-fk': 'veh-' + a.trip.id,
    title: [d.agency, d.live ? t('realtime') : t('scheduled')].filter(Boolean).join(' · '),
    on: { click: () => startFollow(a.trip, true) },
  }, ...extra);
}
function rtSource() {
  const live = rtState === 'live' && isLiveTime();
  return h('p', { class: 'muted small', style: 'margin:8px 12px 0',
    text: live ? t('rtTitle', { t: new Date(rtAt).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'de-DE') }) : t('ttTitle') });
}
/** Buses live: every bus running now, grouped by line, with destination, next stop and delay */
function busesView() {
  return {
    key: 'vehicles',
    mode: 'bus',
    title: () => t('busesLiveTitle', { n: vehicleItems('bus').length }),
    render(body) {
      if (app.year !== TODAY) {
        body.append(h('p', { class: 'sec muted', text: t('busesOnlyToday') }));
        return;
      }
      const items = vehicleItems('bus');
      // one short line on top: on phones the list opens half high after a tap, the lines should show there
      body.append(h('p', { class: 'sec small muted', style: 'margin:0', text: t('busesLiveIntro') }));
      if (!items.length && transit && !transit.fresh) body.append(h('p', { class: 'sec muted', text: t('noBuses') }));
      const lines = new Map();
      for (const it of items) {
        if (!lines.has(it.d.line)) lines.set(it.d.line, []);
        lines.get(it.d.line).push(it);
      }
      for (const [line, list] of lines) {
        const sec = h('section', { class: 'busline', 'aria-label': t('busLine', { n: line }) });
        const agencies = [...new Set(list.map((x) => x.d.agency).filter(Boolean))].join(', ');
        sec.append(h('h3', null,
          h('span', { class: 'lineno', text: line }), ' ',
          h('span', { class: 'cnt', text: list.length === 1 ? t('busLineOne') : t('busLineCount', { n: list.length }) }),
          agencies ? h('span', { class: 'ag', text: agencies }) : null));
        const ul = h('ul', { class: 'list blist' });
        for (const { a, d } of list) {
          ul.append(h('li', null, vehicleButton(a, d, [
            h('span', { class: 'nm' }, h('span', { class: 'sr-only', text: t('busLine', { n: line }) + ' ' }), ico('→ '), stopName(d.head)),
            h('span', { class: 'rt' + (d.live && d.delay > 2 ? ' late' : ''), text: statusText(d) }),
            d.next ? h('span', { class: 'sub', text: t(d.atStop ? 'atStop' : 'nextStop', { s: stopName(d.next) }) }) : null,
          ])));
        }
        sec.append(ul);
        body.append(sec);
      }
      body.append(rtSource());
      if (!document.getElementById('showTraffic').checked) body.append(h('p', { class: 'muted small', style: 'margin:6px 12px 0', text: t('busesLiveMap') }));
    },
  };
}
function vehiclesView(mode) {
  if (mode === 'bus') return busesView();
  return {
    key: 'vehicles',
    mode,
    title: () => t('trainsLiveTitle', { n: vehicleItems(mode).length }),
    render(body) {
      if (app.year !== TODAY) {
        body.append(h('p', { class: 'sec muted', text: t('trainsOnlyToday') }));
        return;
      }
      const items = vehicleItems(mode);
      body.append(h('p', { class: 'sec small muted', style: 'margin:0', text: t('trainsLiveIntro') }));
      const ul = h('ul', { class: 'list vlist' });
      if (!items.length && transit && !transit.fresh) ul.append(h('li', { class: 'empty', text: t('noTrains') }));
      for (const { a, d } of items) {
        ul.append(h('li', null, vehicleButton(a, d, [
          h('span', { class: 'nm', text: d.name }),
          h('span', { class: 'hd' }, ico('→ '), stopName(d.head)),
          h('span', { class: 'rt' + (d.live && d.delay > 2 ? ' late' : ''), text: statusText(d) }),
          d.next ? h('span', { class: 'sub', text: t(d.atStop ? 'atStop' : 'nextStop', { s: stopName(d.next) }) }) : null])));
      }
      // where the times come from (this used to sit in the title box)
      body.append(ul, rtSource());
      if (!document.getElementById('showTraffic').checked) body.append(h('p', { class: 'muted small', style: 'margin:6px 12px 0', text: t('trainsLiveMap') }));
    },
  };
}
function openVehicles(mode, push = false) {
  const cur = sheet.current;
  if (!push && cur && cur.key === 'vehicles' && cur.mode === mode && sheet.stack.length === 1) return sheet.close();
  sheet.show(vehiclesView(mode), { root: !push });
  listTimer = 2;
}

function startFollow(trip, fromList = false) {
  if (loc && loc.state === 'follow') loc.setState('shown');
  follow = { trip, lost: 0 };
  // phones: the list folds down to its title bar so the bus is in view (a tap on the bar opens it again)
  if (fromList && SMALL.matches) sheet.setMini(true);
  const e = transit.active.find((x) => x.trip === trip);
  if (e) flyTo(e.pos, 230);
  // screen readers: what the map now rides along with
  if (e && fromList) { const d = transit.describe(e.mode, e.info); sheet.announce(t('following', { name: d.name, head: stopName(d.head), status: statusText(d) })); }
  if (sheet.current && sheet.current.key === 'vehicles') sheet.render();
}
function stopFollow() {
  if (!follow) return;
  follow = null;
  followEl.classList.add('hidden');
  if (sheet.current && sheet.current.key === 'vehicles') sheet.render();
  applyTraffic();
}
function updateFollow(dt) {
  if (!follow || !transit) return;
  const e = transit.active.find((x) => x.trip === follow.trip);
  if (!e) {
    // ended its trip or left the city
    follow.lost += dt;
    if (follow.lost > 3) stopFollow();
    return;
  }
  follow.lost = 0;
  if (flight) {
    // keep flying towards the moving vehicle
    const off = flight.toP.clone().sub(flight.toT);
    flight.toT.copy(e.pos);
    flight.toP.copy(e.pos).add(off);
  } else {
    const delta = e.pos.clone().sub(controls.target);
    controls.target.add(delta);
    camera.position.add(delta);
  }
  const d = transit.describe(e.mode, e.info);
  followEl.textContent = t('following', { name: d.name, head: d.head, status: statusText(d) });
  tmp.copy(e.pos).setY(e.pos.y + 9).project(camera);
  const visible = tmp.z < 1 && Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1;
  followEl.classList.toggle('hidden', !visible);
  if (visible) {
    const x = Math.round((tmp.x * 0.5 + 0.5) * window.innerWidth);
    const y = Math.round((-tmp.y * 0.5 + 0.5) * window.innerHeight);
    followEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
}
// panning (left drag / one finger) ends following; zoom and rotate keep it
canvas.addEventListener('pointermove', (ev) => {
  if (follow && downAt && (ev.buttons & 1) && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 6) stopFollow();
});

// ---------------------------------------------------------------- parts loaded later
// The share sheet (with the QR code library) and the tour route (three's fat-line addons) are not
// needed for the first picture, so they come as separate files: fetched shortly after the start and
// at the latest when first used. After a new deploy an open page may ask for files that are gone;
// then it reloads once to get the current version.
const lazy = {};
function lazyPart(load) {
  let p = null;
  return () => (p ||= load().then((m) => {
    try { sessionStorage.removeItem('coburg-reloaded'); } catch { /* storage unavailable */ }
    Object.assign(lazy, m);
  }).catch((e) => {
    p = null;
    try {
      if (!sessionStorage.getItem('coburg-reloaded')) { sessionStorage.setItem('coburg-reloaded', '1'); location.reload(); }
    } catch { /* storage unavailable */ }
    throw e;
  }));
}
const loadShareSheet = lazyPart(() => import('./share-sheet.js'));
const loadRoute = lazyPart(() => import('./route.js'));

// ---------------------------------------------------------------- visitor features: sheet, places, tours, share, settings
const sheet = new Sheet();
const activeCats = new Set();
const parking = new Parking();
let meta = null;
function defaultCats() { if (!activeCats.size) { activeCats.add('museum'); activeCats.add('info'); } }
let eraCountTimer = 0;
// statistics: links to other sites (routes, museums, tickets), counted by host name only
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || !/^https?:/.test(a.href)) return;
  const host = new URL(a.href).hostname;
  if (host !== location.hostname) track('Link nach außen', { ziel: /google\.[a-z.]+$/.test(host) && a.href.includes('/maps') ? 'Google Maps' : host.replace(/^www\./, '') });
}, { capture: true });
const app = {
  sheet, flyTo, select, orbit, parking, activeCats,
  landmarks: [], lmByName: new Map(), pois: [], poiCats: [], tours: [],
  target: () => controls.target,
  here: () => (loc && loc.hasFix ? loc.fix : controls.target),
  get loc() { return loc; },
  // compass direction the camera looks at, degrees clockwise from north
  viewHeading: () => { const d = controls.target.clone().sub(camera.position); return (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360; },
  berlinNow: () => { const n = Date.now(); return new Date(n + berlinOffsetAt(n)); },
  arrivalOpen: false,
  // getting here & parking: a section of the places view (it used to be a dock button of its own)
  showArrival() {
    defaultCats();
    app.arrivalOpen = true;
    sheet.show(placesView(app), { root: true });
  },
  toggleCat(c) { if (activeCats.has(c)) activeCats.delete(c); else activeCats.add(c); hints.next(); },
  goTo: (go) => goTo(go),
  openVehicles,
  // null while unknown (buses hidden, timetable not loaded yet)
  vehicleCount: (mode) => (transit && transit.visible && !transit.fresh ? vehicleItems(mode).length : null),
  year: TODAY,
  setYear(y) {
    if (y === app.year) return;
    app.year = y;
    timeUniform.value = y;
    if (historyLayer) historyLayer.setYear(y);
    applyTraffic();
    const badge = document.getElementById('era');
    badge.hidden = y === TODAY;
    document.getElementById('eraText').textContent = tt('ttBadge', { y });
    if (sheet.current && sheet.current.key === 'time') sheet.render();
    // statistics: the era someone stays on, not every step while dragging the slider
    clearTimeout(eraCountTimer);
    if (y !== TODAY) eraCountTimer = setTimeout(() => track('Zeitreise', { jahr: String(y) }), 1500);
    setHash(sheet.current && sheet.current.share && sheet.current.key !== 'share' ? hashFor(sheet.current.share()) : '');
  },
  showTime(y) {
    // links may name any year: snap to the nearest era of the slider
    if (y != null) app.setYear(EPOCHS.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a)));
    sheet.show(timeView(app), { root: true });
  },
  showLandmark(lm, opts = {}) {
    // a lost gate opens the latest era it stood in; a newer building brings you back to today
    if (!existsIn(lm, app.year)) app.setYear([...EPOCHS].reverse().find((y) => existsIn(lm, y)) ?? TODAY);
    select(lm);
    if (!opts.resume) track('Wahrzeichen', { id: lm.id });
    // open the panel first: the camera frames the landmark in the space the panel leaves free
    sheet.show(landmarkView(app, lm), { root: !opts.push });
    if (!opts.keepCamera) frameLandmark(lm);
  },
  showPoi(p, opts = {}) {
    // "view": towards the front of the building the place is in (pipeline), seen at a facade-friendly angle
    flyTo(new THREE.Vector3(p.x, p.y, p.z), p.view != null ? 150 : 260, p.view != null ? { pitch: 0.6, az: p.view } : {});
    activeCats.add(p.c);
    select(p);
    track('Ort', { art: p.c, id: p.id });
    sheet.show(poiView(app, p), { root: !opts.push });
  },
  startTour(tour, i = 0, opts = {}) { tours.start(tour, i, opts); },
  toast(key, vars) { toast(key, vars); },
  // the camera as a shareable view: what it looks at, distance, compass heading and pitch in degrees
  currentView() {
    const off = camera.position.clone().sub(controls.target);
    const d = off.length();
    return { x: controls.target.x, y: controls.target.y, z: controls.target.z, d, h: app.viewHeading(), p: THREE.MathUtils.radToDeg(Math.asin(off.y / d)), year: app.year };
  },
  showView(v) {
    const y = v.year && v.year !== TODAY ? EPOCHS.reduce((a, b) => (Math.abs(b - v.year) < Math.abs(a - v.year) ? b : a)) : TODAY;
    app.setYear(y);
    const hd = THREE.MathUtils.degToRad(v.h), p = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(v.p, 8, 89));
    const d = THREE.MathUtils.clamp(v.d, controls.minDistance, controls.maxDistance);
    const toT = new THREE.Vector3(v.x, v.y, v.z);
    const toP = toT.clone().add(new THREE.Vector3(-Math.sin(hd) * Math.cos(p), Math.sin(p), Math.cos(hd) * Math.cos(p)).multiplyScalar(d));
    const travel = controls.target.distanceTo(toT);
    orbit(false);
    flight = { t: 0, dur: flightDur(travel), arc: flightArc(travel), orbit: false, fromT: controls.target.clone(), toT, fromP: camera.position.clone(), toP };
  },
  // a picture of the 3D view as it is on screen (map labels are HTML and not part of it)
  snapshot() {
    try {
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
      const src = renderer.domElement;
      const s = src.width < 1200 ? Math.ceil(1200 / src.width) : 1; // small screens (lite mode): scale up
      const c = document.createElement('canvas');
      c.width = src.width * s; c.height = src.height * s;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0, c.width, c.height);
      return c;
    } catch (e) { console.warn('snapshot', e); return null; }
  },
  showRoute(tour, i) {
    routeWant = tour ? [tour, i] : null;
    if (route) { applyRoute(); return; }
    if (tour && world) loadRoute().then(() => { route ||= new lazy.TourRoute(scene, world); resize(); applyRoute(); }).catch((e) => console.warn('route', e));
  },
};
const hints = new Hints(app);
const tours = new TourPlayer(app);
app.tourPlayer = tours;
app.lmVoice = new LandmarkVoice(app);
let routeWant = null; // the last tour and stop asked for while the route code was still loading
function applyRoute() {
  if (!routeWant) { route.hide(); return; }
  const [tour, i] = routeWant;
  const stopY = (k) => { const lm = tour.stops[k] && app.lmByName.get(tour.stops[k].lm); return lm ? lm.y : 0; };
  route.show(tour, i, stopY);
}
// handle for debugging and automated tests
window.__app = { camera, controls, sun, renderer, app, tours, gestures, frameLandmark, quality, get loc() { return loc; }, get world() { return world; }, get transit() { return transit; }, get weather() { return weather; }, setSim: (ms) => { simShift = ms - Date.now(); simMs = ms; refreshOffset(); } };
// Europe/Berlin offset for an arbitrary instant (opening hours use real time, not the simulated clock)
function berlinOffsetAt(ms) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const g = (k) => Number(p.find((x) => x.type === k).value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ms / 1000) * 1000;
}

const controlsEl = document.getElementById('controls');
const parkedEl = document.getElementById('parked');
const settingsView = {
  key: 'settings',
  title: () => t('settings'),
  render(body) { body.append(controlsEl); },
  leave() { parkedEl.append(controlsEl); },
};
// a "Show" button in What's new: close the menu, then go there (the night view keeps the panel closed)
const newsGo = (go) => {
  if (go === 'film') { // the film is further down in this same menu
    sheet.show(aboutView, { root: true });
    requestAnimationFrame(() => { const f = document.getElementById('aboutFilm'); if (f) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    return;
  }
  sheet.close();
  goTo(go);
};
const aboutView = {
  key: 'about',
  title: () => t('aboutTitle'),
  render(body) {
    body.append(
      h('div', { class: 'sec prose' }, h('p', { text: t('aboutText') })),
      newsBlock(() => sheet.show(newsView(newsGo)), newsGo),
      // the credit line of the map folds into this menu on phones: sources, imprint and privacy right at the top
      h('div', { class: 'sec' }, h('button', { class: 'btn', on: { click: () => { sheet.close(); welcome.open(); } }, text: t('wHome') })),
      h('div', { class: 'sec', id: 'aboutFilm' }, h('h3', { text: t('tvTitle') }), teaserBlock({ where: 'Über', cls: 'insheet' })),
      h('div', { class: 'sec small legal' },
        h('button', { class: 'link', on: { click: () => document.getElementById('aboutData').scrollIntoView({ block: 'start', behavior: 'smooth' }) }, text: t('dataTitle') }), ' · ',
        h('a', { href: 'impressum.html', text: t('imprint') }), ' · ',
        h('a', { href: 'datenschutz.html', text: t('privacyPolicy') })),
      h('div', { class: 'sec' }, h('ul', { class: 'lines' }, h('li', { text: t('helpMouse') }), h('li', { text: t('helpTouch') }), h('li', { text: t('helpKeys') }), h('li', { text: t('helpClick') }), h('li', { text: t('privacy') })),
        h('p', { style: 'margin:8px 0 0' }, h('button', { class: 'btn', on: { click: () => sheet.show(landmarksView(app)) }, text: t('lmListBtn') }))),
      h('div', { class: 'sec small', id: 'aboutData' }, h('h3', { text: t('dataTitle') }),
        h('p', { style: 'margin:0 0 6px', text: (meta ? meta.attribution : '') + ' · Wetter/Weather: Open-Meteo (CC BY 4.0)' }),
        h('p', { class: 'muted', style: 'margin:0', text: t('disclaimer') })),
      h('div', { class: 'sec small' }, h('h3', { text: t('projectTitle') }),
        h('p', { style: 'margin:0 0 6px', text: t('notOfficial') + ' ' + t('projectText') }),
        h('p', { style: 'margin:0' },
          h('a', { href: 'https://github.com/tobwil/lowpoly-coburg', target: '_blank', rel: 'noopener', text: t('sourceCode') }), ' · ',
          h('a', { href: 'https://github.com/tobwil/lowpoly-coburg#lizenz-impressum-datenschutz', target: '_blank', rel: 'noopener', text: t('license') }), ' · ',
          h('a', { href: t('textHref'), text: t('textPages') }), ' · ',
          h('a', { href: t('aiHref'), text: t('aiPages') }), ' · ',
          h('a', { href: 'impressum.html', text: t('imprint') }), ' · ',
          h('a', { href: 'datenschutz.html', text: t('privacyPolicy') }))),
    );
  },
};
document.getElementById('btnSettings').addEventListener('click', () => sheet.toggle(settingsView));
document.getElementById('btnAbout').addEventListener('click', () => sheet.toggle(aboutView));
document.getElementById('btnHome').addEventListener('click', () => { sheet.close(); welcome.open(); });
document.getElementById('creditBtn').addEventListener('click', () => sheet.show(aboutView, { root: true }));
document.getElementById('btnShare').addEventListener('click', () => {
  if (sheet.section && sheet.section.key === 'share') return sheet.dismiss();
  const cur = sheet.current;
  const target = cur && cur.share ? cur.share() : null;
  loadShareSheet().then(() => sheet.show(lazy.shareView(app, target), { root: !cur || !cur.share })).catch((e) => console.warn('share', e));
});
sheet.onShare = (target) => loadShareSheet().then(() => sheet.show(lazy.shareView(app, target))).catch((e) => console.warn('share', e));
const dockViews = { places: () => placesView(app), tours: () => toursListView(app), time: () => timeView(app) };
for (const b of document.querySelectorAll('#dock button[data-view]')) {
  b.addEventListener('click', () => {
    if (b.dataset.view === 'places') { defaultCats(); app.placesQuery = ''; }
    sheet.toggle(dockViews[b.dataset.view]());
  });
}
document.getElementById('eraBack').addEventListener('click', () => app.setYear(TODAY));
document.getElementById('era').querySelector('.eraOpen').addEventListener('click', () => sheet.toggle(timeView(app)));
document.getElementById('btnLang').addEventListener('click', () => setLang(lang === 'de' ? 'en' : 'de'));
// skip link: the map as a list, for screen readers and keyboard use
document.getElementById('skipList').addEventListener('click', () => sheet.show(landmarksView(app), { root: true }));

// sources, imprint and privacy: on phones and tablets the line shows at the start and then folds into
// the info menu ("Über", where all of it is), so it does not cover the map
const creditEl = document.getElementById('credit');
const SMALL = window.matchMedia('(max-width: 899px)');
let creditTimer = 0;
function collapseCredit() {
  clearTimeout(creditTimer);
  creditTimer = setTimeout(() => { if (SMALL.matches && !creditEl.contains(document.activeElement)) creditEl.classList.add('folded'); }, 12000);
}
SMALL.addEventListener('change', () => { if (!SMALL.matches) creditEl.classList.remove('folded'); });

// keep buttons, selection and the address bar in step with what the sheet shows
function setHash(hash) {
  const want = hash ? '#' + hash : '';
  if (location.hash === want) return;
  try { history.replaceState(null, '', want || location.pathname + location.search); } catch { /* sandboxed */ }
}
sheet.onChange(() => { placeMapControls(); measureObstacles(); applyTraffic(); });
if (window.ResizeObserver) new ResizeObserver(() => placeMapControls()).observe(sheetEl);
window.addEventListener('resize', placeMapControls);
// the sheet on phones was pulled up or let down: frame the landmark again in the space left
sheet.onPeek(() => {
  const cur = sheet.current;
  if (framedLm && cur && cur.key === 'landmark' && cur.item === framedLm) frameLandmark(framedLm);
});
sheet.onChange(() => {
  measureShift();
  const root = sheet.section, cur = sheet.current; // above a running tour: what was opened on top of it
  for (const b of document.querySelectorAll('#dock button[data-view]')) b.setAttribute('aria-expanded', String(!!root && root.key === b.dataset.view));
  document.getElementById('btnSettings').setAttribute('aria-expanded', String(!!root && root.key === 'settings'));
  document.getElementById('btnAbout').setAttribute('aria-expanded', String(!!root && root.key === 'about'));
  document.getElementById('btnShare').setAttribute('aria-expanded', String(!!cur && cur.key === 'share'));
  if (!cur || (cur.key !== 'landmark' && cur.key !== 'poi' && cur.key !== 'tour' && cur.key !== 'share')) select(null);
  if (cur && cur.item && (cur.key === 'landmark' || cur.key === 'poi')) select(cur.item);
  setHash(cur && cur.share && cur.key !== 'share' ? hashFor(cur.share()) : '');
  if (!cur && introLater) { introLater = false; hints.intro(); } else if (!cur) hints.next(); // symbols on the map for the first time: what they mean
});

function openHash(first) {
  const r = resolveHash(app, location.hash);
  if (!r) return;
  if (first === true) { // arrived with a shared link: which kind of target (no camera coordinates)
    const it = r.item;
    track('Geteilter Link', { art: r.kind, id: r.kind === 'time' ? String(it) : it && it.id ? String(it.id) : r.kind });
  }
  if (r.kind === 'view') { sheet.close(); app.showView(r.item); }
  else if (r.kind === 'time') app.showTime(r.item);
  else if (r.kind === 'lm') app.showLandmark(r.item);
  else if (r.kind === 'poi') app.showPoi(r.item);
  else if (r.kind === 'tour') app.startTour(r.item);
  else if (r.kind === 'arrival') app.showArrival();
  else if (r.kind === 'paper') sheet.show(paperView(app), { root: true });
}
window.addEventListener('hashchange', openHash);

onLang(() => {
  track('Sprache', { sprache: lang });
  compassNorth = null; // relabel the compass button
  tours.stopSpeech(); // the recording is in the old language
  document.title = t('title');
  for (const lm of app.landmarks) if (lm.label) { lm.label.el.textContent = lmLabel(lm); lm.label.w = 0; }
  document.getElementById('eraText').textContent = tt('ttBadge', { y: app.year });
  clockTimer = 0;
  sheet.render();
  hints.refresh();
});

// ---------------------------------------------------------------- live location (GPS) and drone view
let loc = null;
const btnLocate = document.getElementById('btnLocate');
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(key, vars) {
  // shown first, filled a moment later: screen readers announce a status that changes, not one that appears
  toastEl.hidden = false;
  toastEl.textContent = '';
  setTimeout(() => { toastEl.textContent = t(key, vars); }, 60);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 6000);
}
let followHint = false;
let locRender = 0;
function setupLocator() {
  loc = new Locator({
    scene, world, meta,
    onMessage: toast,
    onState(s) {
      btnLocate.dataset.state = s;
      btnLocate.setAttribute('aria-pressed', String(s === 'follow' || s === 'shown'));
      if (s === 'follow') {
        stopFollow();
        orbit(false);
        if (!followHint) { followHint = true; toast('locFollow'); }
      }
      if (sheet.current && (sheet.current.key === 'tour' || sheet.current.key === 'places')) sheet.render();
    },
    onFirstFix() {
      flyTo(loc.pos, 160, { pitch: 0.75 });
    },
    onUpdate() {
      tours.onLocation();
      const now = performance.now();
      if (now - locRender > 3000 && sheet.current && (sheet.current.key === 'tour' || sheet.current.key === 'places')) {
        locRender = now;
        sheet.render();
      }
    },
  });
  if (!loc.supported) btnLocate.title = t('locUnsupported');
}
btnLocate.addEventListener('click', () => {
  if (!loc) return;
  if (loc.state === 'off') track('Standort'); // only that it was switched on, never the position
  if (loc.state === 'shown' && loc.hasFix) {
    loc.alignHeading = true;
    const d = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target), 120, 400);
    flyTo(loc.pos, d, { pitch: 0.75 });
    loc.setState('follow');
    return;
  }
  loc.toggle();
});
// moving the map yourself ends following; rotating yourself stops turning with the compass
const pointers = new Set();
canvas.addEventListener('pointerdown', (ev) => {
  pointers.add(ev.pointerId);
  if (loc && (pointers.size > 1 || ev.button === 2)) loc.alignHeading = false;
});
const dropPointer = (ev) => pointers.delete(ev.pointerId);
canvas.addEventListener('pointerup', dropPointer);
canvas.addEventListener('pointercancel', dropPointer);
canvas.addEventListener('pointermove', (ev) => {
  if (!loc || loc.state !== 'follow' || pointers.size !== 1 || !(ev.buttons & 1) || !downAt) return;
  if (Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 10) loc.setState('shown');
});

// dashed line from you to the current tour stop
const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]),
  new THREE.LineDashedMaterial({ color: '#2f6fd0', dashSize: 6, gapSize: 4, depthTest: false, transparent: true, opacity: 0.9 }));
guide.renderOrder = 899;
guide.frustumCulled = false;
guide.visible = false;
scene.add(guide);
function updateGuide() {
  const stop = tours.tour && tours.tour.stops[tours.i];
  const lm = stop && app.lmByName.get(stop.lm);
  if (!lm || !loc.hasFix || stopDistance(loc, lm) < ARRIVE_M) { guide.visible = false; return; }
  const p = guide.geometry.attributes.position;
  p.setXYZ(0, loc.pos.x, loc.pos.y + 1.5, loc.pos.z);
  p.setXYZ(1, lm.x, lm.y + 1.5, lm.z);
  p.needsUpdate = true;
  guide.geometry.computeBoundingSphere();
  guide.computeLineDistances();
  guide.visible = true;
}

// ---------------------------------------------------------------- start page and loading screen
const loadingEl = document.getElementById('loading');
const progressEl = document.getElementById('progress');
const barEl = document.getElementById('bar');
const barBox = barEl.parentElement;
let mapReady = false;
let startGo = null; // what the visitor chose on the start page, done once the map is there
let introLater = false;
function setProgress(f) {
  const p = Math.round(f * 100);
  progressEl.textContent = p + ' %';
  barEl.style.width = p + '%';
  barBox.setAttribute('aria-valuenow', String(p));
  welcome.setProgress(f);
}
const welcome = new Welcome((go) => {
  startGo = go;
  track('Startseite', { knopf: String(go).startsWith('lm:') ? 'Wahrzeichen' : { map: 'Karte', tours: 'Touren', kids: 'Kinder', time: 'Zeitreise', night: 'Nacht' }[go] || String(go) });
  unzoomPage(); // a pinch on the start page must not leave the map zoomed in
  if (mapReady) mapShown();
  else loadingEl.focus({ preventScroll: true }); // the loading screen is what is left: let it be read
});
if (!resumed && Welcome.wanted()) welcome.open();
// the map is visible: the choice from the start page, then the one-time hints
function mapShown() {
  const go = startGo;
  startGo = null;
  if (go && go !== 'map') introLater = goTo(go); // how to move the map: once the panel is closed, not on top of it
  else if (go === 'map' && (loadingEl.contains(document.activeElement) || document.activeElement === document.body)) {
    canvas.focus({ preventScroll: true });
  }
  if (!introLater) hints.intro();
  collapseCredit();
}
/** the start page's buttons and the hint card "Things to do here": true if a panel opened */
function goTo(go) {
  if (go === 'tours' || go === 'kids') {
    setKidsOn(go === 'kids');
    sheet.show(toursListView(app), { root: true });
    return true;
  }
  if (go === 'time') { app.showTime(1056); return true; } // from the first mention on: the slider leads forward
  if (go === 'night') {
    setNight(true);
    // the market square and the palace, as in the start page's picture
    const lm = app.landmarks.find((l) => l.id === 'marktplatz');
    if (lm) frameLandmark(lm);
    return false;
  }
  if (go === 'landmarks') { sheet.show(landmarksView(app), { root: true }); return true; }
  if (go === 'film') { sheet.show(aboutView, { root: true }); return true; }
  if (go.startsWith('lm:')) {
    const lm = app.landmarks.find((l) => l.id === go.slice(3));
    if (lm) { app.showLandmark(lm); return true; }
  }
  return false;
}

async function main() {
  resize();
  const metaRes = await fetch(BASE + 'meta.json');
  if (!metaRes.ok) throw new Error('meta.json ' + metaRes.status);
  const metaText = await metaRes.text();
  meta = JSON.parse(metaText);
  // the chunks are kept in the browser per data version (a new build has a new meta.json)
  setDataVersion(meta.version || fingerprint(metaText));
  // a view saved outside the town (from before the camera was kept over it) starts at the usual view
  if (resumed && outsideCity()) resetView();
  world = new World(scene, renderer, meta, BASE, { handheld: quality.handheld });
  historyLayer = new History(scene);
  resize();
  weather = new Weather(scene, sun, hemi, renderer, world.buildingMat);
  applyQuality(quality.q);
  // live weather is opt-in; fetched only once someone switches it on
  weather.enabled = false;
  try {
    if (localStorage.getItem('coburg-weather') === '1') document.getElementById('showWeather').checked = true;
  } catch { /* storage unavailable */ }
  if (document.getElementById('showWeather').checked) enableWeather(true);
  frame();
  const extrasP = Promise.all([
    fetchJSON(BASE + 'poi.json').catch(() => ({ cats: [], items: [] })),
    fetchJSON(BASE + 'tours.json').catch(() => []),
    fetchJSON(BASE + 'kids.json').catch(() => ({})), // special certificates of the kids tours (Hannes' congratulations)
  ]);
  // The loading screen waits only for the city around the start view (about 3 of 11 MB); the
  // outer chunks, the near detail, buses and trains and the time-travel walls follow behind it.
  const allP = world.init(setProgress, () => controls.target, START_RADIUS);
  await Promise.race([world.nearReady, allP]);
  app.landmarks = meta.labels.filter((l) => l.kind !== 'place');
  for (const lm of app.landmarks) app.lmByName.set(lm.name, lm);
  floods.setLandmarks(app.landmarks);
  app.districts = meta.labels.filter((l) => l.kind === 'place');
  addLandmarkLabels(meta.labels);
  const [poi, tourList, kidsExtra] = await extrasP;
  // only categories the app knows (food and hotels are left out, even from an older poi.json)
  app.pois = poi.items.filter((p) => ICON[p.c]);
  app.poiCats = poi.cats.filter((c) => ICON[c]);
  app.tours = tourList;
  migrateBadges(app); // tours that got new stops: stored badges move to the new stop numbers
  app.kidsExtra = kidsExtra;
  addPoiMarkers(app.pois);
  setupLocator();
  setProgress(1);
  mapReady = true;
  welcome.setProgress(1, true);
  loadingEl.classList.add('done');
  if (resumed) restoreView(resumed);
  else openHash(true);
  if (!welcome.isOpen) mapShown();
  parking.poll();
  const historyP = historyLayer.load(BASE + 'history.json').catch((e) => console.warn('history', e));
  fetchJSON(BASE + 'transit.json')
    .then((d) => { transit = new Transit(scene, d); applyTraffic(); pollRealtime(); })
    .catch((e) => console.warn('transit', e));
  // fetch the parts that are left out of the start bundle once the map is up, so they are there when tapped
  setTimeout(() => { loadRoute().catch(() => {}); loadShareSheet().catch(() => {}); }, 1500);
  await Promise.all([allP.catch((e) => console.warn('chunks', e)), historyP]);
}

main().catch((err) => {
  console.error(err);
  loadingEl.replaceChildren(h('p', { class: 'err', role: 'alert', text: t('loadError') + err.message }));
  welcome.close();
});
