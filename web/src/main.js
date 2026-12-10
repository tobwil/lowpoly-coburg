import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { World, fetchJSON } from './world.js';
import { Transit } from './transit.js';
import { Weather } from './weather.js';

const BASE = import.meta.env.BASE_URL + 'data/';
const SKY = new THREE.Color('#9fc6dd');

// ---------------------------------------------------------------- renderer & scene
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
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
controls.minDistance = 50;
controls.maxDistance = 9000;
controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
controls.zoomToCursor = true;

const hemi = new THREE.HemisphereLight('#e4f0fb', '#b9aa8c', 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- pixel post-processing
// The scene renders into a low-resolution target; a full-screen pass adds depth outlines
// and the canvas is upscaled with nearest-neighbour filtering (CSS image-rendering: pixelated).
let pixelSize = 2;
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
    edge: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor, tDepth;
    uniform vec2 texel;
    uniform float near, far, edge;
    varying vec2 vUv;
    float lin(vec2 uv) {
      float z = texture2D(tDepth, uv).x;
      return near * far / (far - z * (far - near));
    }
    void main() {
      vec3 c = texture2D(tColor, vUv).rgb;
      float d = lin(vUv);
      float diff = 0.0;
      diff += max(lin(vUv + vec2(texel.x, 0.0)) - d, 0.0);
      diff += max(lin(vUv - vec2(texel.x, 0.0)) - d, 0.0);
      diff += max(lin(vUv + vec2(0.0, texel.y)) - d, 0.0);
      diff += max(lin(vUv - vec2(0.0, texel.y)) - d, 0.0);
      float th = 1.2 + d * 0.035;
      float e = smoothstep(th, th * 1.6, diff);
      c *= 1.0 - edge * e * 0.42;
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
  const ratio = pixelSize === 1 ? Math.min(window.devicePixelRatio, 2) : 1 / pixelSize;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  rt.setSize(size.x, size.y);
  post.uniforms.texel.value.set(1 / size.x, 1 / size.y);
  post.uniforms.edge.value = pixelSize === 1 ? 0.6 : 1;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
document.getElementById('pixel').addEventListener('change', (e) => {
  pixelSize = Number(e.target.value);
  resize();
});

// ---------------------------------------------------------------- sun
// sun: real position for the shown time (default) or the manual slider
const sunMode = { real: true, t: 0.3, ms: 0 };
const sunReal = document.getElementById('sunReal');
sun.userData.dir = new THREE.Vector3(0.4, 0.7, 0.6).normalize();
document.getElementById('sun').addEventListener('input', (e) => {
  sunMode.real = false;
  sunMode.t = e.target.value / 100;
  sunReal.setAttribute('aria-pressed', 'false');
});
sunReal.addEventListener('click', () => {
  sunMode.real = !sunMode.real;
  sunReal.setAttribute('aria-pressed', String(sunMode.real));
});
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
let simMs = Date.now();
let speed = 1;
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
const WEEKDAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const ymd = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
function clockState() {
  const local = new Date(simMs + berlinOffset);
  const sec = local.getUTCHours() * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds() + local.getUTCMilliseconds() / 1000;
  const prev = new Date(local.getTime() - 86400000);
  return { sec, dow: local.getUTCDay(), today: ymd(local), yesterday: ymd(prev), local };
}
for (const b of document.querySelectorAll('#speed button')) {
  b.addEventListener('click', () => {
    speed = Number(b.dataset.s);
    document.querySelectorAll('#speed button').forEach((x) => x.classList.toggle('on', x === b));
  });
}
document.getElementById('now').addEventListener('click', () => {
  simMs = Date.now();
  refreshOffset();
});
const clockEl = document.getElementById('clock');
const statusEl = document.getElementById('status');
const vbtns = document.getElementById('vbtns');
const btnBus = document.getElementById('btnBus');
const btnTrain = document.getElementById('btnTrain');
const rtstateEl = document.getElementById('rtstate');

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
const isLiveTime = () => speed === 1 && Math.abs(simMs - Date.now()) < 20 * 60000;

// ---------------------------------------------------------------- labels
const labelsEl = document.getElementById('labels');
const labels = [];
function addLabels(list) {
  for (const lm of list) {
    const el = document.createElement('div');
    el.className = 'label' + (lm.kind === 'place' ? ' place' : '');
    el.textContent = lm.name;
    const pos = new THREE.Vector3(lm.x, lm.y + (lm.kind === 'place' ? 12 : 40), lm.z);
    el.addEventListener('click', () => {
      flyTo(new THREE.Vector3(lm.x, lm.y, lm.z), lm.kind === 'place' ? 700 : 380);
      if (lm.kind !== 'place') showInfo(lm);
    });
    labelsEl.appendChild(el);
    labels.push({ el, pos, kind: lm.kind });
  }
}
// ---------------------------------------------------------------- landmark info card (Wikipedia intro)
const infoEl = document.getElementById('info');
const infoTitle = document.getElementById('infoTitle');
const infoText = document.getElementById('infoText');
const infoSrc = document.getElementById('infoSrc');
const wikiCache = new Map();
let infoFor = null;
function paragraphs(text) {
  return text.split(/\n+/).filter((t) => t.trim()).map((t) => {
    const p = document.createElement('p');
    p.textContent = t.trim();
    return p;
  });
}
function fillInfo(lm, w) {
  infoText.replaceChildren();
  if (!(w && w.x)) {
    infoText.textContent = lm.wiki ? 'Keine Beschreibung erreichbar.' : 'Zu diesem Ort ist noch keine Beschreibung hinterlegt.';
  } else {
    infoText.append(...paragraphs(w.x));
    if (w.h) {
      const h = document.createElement('h3');
      h.textContent = 'Geschichte';
      infoText.append(h, ...paragraphs(w.h));
    }
  }
  infoText.scrollTop = 0;
  infoSrc.replaceChildren();
  if (w && w.u) {
    const a = document.createElement('a');
    a.href = w.u;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = 'Weiterlesen auf Wikipedia';
    infoSrc.append(a, ' · Text: Wikipedia, CC BY-SA 4.0');
  }
}
async function showInfo(lm) {
  infoFor = lm;
  infoTitle.textContent = lm.name;
  infoEl.classList.remove('hidden');
  if (!lm.wiki) return fillInfo(lm, lm.info || null);
  if (wikiCache.has(lm.wiki)) return fillInfo(lm, wikiCache.get(lm.wiki));
  infoText.textContent = 'Lade Beschreibung…';
  infoSrc.replaceChildren();
  let w = null;
  try {
    const res = await fetch(new URL('api/wiki?t=' + encodeURIComponent(lm.wiki), location.href));
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) w = await res.json();
  } catch {
    // static hosting without the function
  }
  if (w && w.x) wikiCache.set(lm.wiki, w);
  else w = lm.info || null; // no function (static hosting): text baked in at build time
  if (infoFor === lm) fillInfo(lm, w);
}
document.getElementById('infoClose').addEventListener('click', () => { infoEl.classList.add('hidden'); infoFor = null; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && infoFor) { infoEl.classList.add('hidden'); infoFor = null; } });

document.getElementById('showLabels').addEventListener('change', (e) => {
  labelsEl.style.display = e.target.checked ? '' : 'none';
});
const tmp = new THREE.Vector3();
const placed = [];
function updateLabels() {
  if (labelsEl.style.display === 'none') return;
  const w = window.innerWidth, h = window.innerHeight;
  const camDist = camera.position.distanceTo(controls.target);
  const cands = [];
  for (const l of labels) {
    tmp.copy(l.pos).project(camera);
    const dist = camera.position.distanceTo(l.pos);
    const range = l.kind === 'place' ? (camDist > 700 && dist < 9000) : dist < 4200;
    if (range && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1) {
      cands.push({ l, dist, x: Math.round((tmp.x * 0.5 + 0.5) * w), y: Math.round((-tmp.y * 0.5 + 0.5) * h) });
    } else {
      l.el.classList.add('hidden');
    }
  }
  // declutter: nearest first, skip labels that would overlap an already placed one
  cands.sort((a, b) => (a.l.kind === b.l.kind ? a.dist - b.dist : a.l.kind === 'place' ? 1 : -1));
  placed.length = 0;
  for (const c of cands) {
    if (!c.l.w) c.l.w = c.l.el.offsetWidth || c.l.el.textContent.length * 7 + 16;
    const lift = c.l.kind === 'place' ? 0 : 14;
    const r = { x0: c.x - c.l.w / 2 - 4, x1: c.x + c.l.w / 2 + 4, y0: c.y - lift - 24, y1: c.y - lift + 2 };
    const hit = placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0);
    c.l.el.classList.toggle('hidden', hit);
    if (hit) continue;
    placed.push(r);
    c.l.el.style.transform = `translate(${c.x}px, ${c.y - lift}px) translate(-50%, -100%)`;
    c.l.el.style.zIndex = String(20000 - Math.round(c.dist));
  }
}

let flight = null;
function flyTo(point, dist) {
  const offset = camera.position.clone().sub(controls.target);
  offset.setLength(dist);
  flight = { t: 0, fromT: controls.target.clone(), toT: point.clone(), fromP: camera.position.clone(), toP: point.clone().add(offset) };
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
  let status = 'nach Fahrplan';
  if (info.live) status = info.delay > 0 ? `+${info.delay} Min (Echtzeit)` : info.delay < 0 ? `${info.delay} Min (Echtzeit)` : 'pünktlich (Echtzeit)';
  tip.append(document.createElement('br'), [info.agency, status].filter(Boolean).join(' · '));
  tip.style.left = ev.clientX + 14 + 'px';
  tip.style.top = ev.clientY + 14 + 'px';
  tip.classList.remove('hidden');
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
document.getElementById('showWeather').addEventListener('change', (e) => {
  if (weather) weather.enabled = e.target.checked;
  try { localStorage.setItem('coburg-weather', e.target.checked ? '1' : '0'); } catch { /* storage unavailable */ }
});
document.getElementById('showTraffic').addEventListener('change', (e) => {
  if (transit) transit.setVisible(e.target.checked);
  if (!e.target.checked) tip.classList.add('hidden');
});

// ---------------------------------------------------------------- main loop
let world = null;
let streamTimer = 0;
let clockTimer = 0;
const timer = new THREE.Timer();
function frame() {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  simMs += dt * 1000 * speed;
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / 1.4);
    const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
    controls.target.lerpVectors(flight.fromT, flight.toT, k);
    camera.position.lerpVectors(flight.fromP, flight.toP, k);
    if (flight.t >= 1) flight = null;
  }
  controls.update();
  const camDist = camera.position.distanceTo(controls.target);
  if (weather) {
    sunMode.ms = simMs;
    weather.apply(sunMode, camDist, scene.fog);
    weather.update(dt, camera.position, dt * speed);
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
    clockEl.textContent = `${WEEKDAY[cs.dow]} ${hh}:${mm}`;
    if (transit && transit.counts) {
      vbtns.hidden = false;
      const nb = transit.counts.bus, nt = countTrains();
      btnBus.textContent = nb === 1 ? '1 Bus' : `${nb} Busse`;
      btnTrain.textContent = nt === 1 ? '1 Zug' : `${nt} Züge`;
      rtstateEl.textContent = rtState === 'live' && isLiveTime() ? ' · Echtzeit' : ' · Fahrplan';
    }
    if (weather) wxEl.textContent = weather.summary && weather.enabled ? ' · ' + weather.summary : '';
    statusEl.title = rtState === 'live' ? 'Verspätungen von gtfs.de (DELFI e.V.), Stand ' + new Date(rtAt).toLocaleTimeString('de-DE') : 'Soll-Fahrplan';
    listTimer -= 0.25;
    if (listMode && listTimer <= 0) { renderList(); listTimer = 2; }
    if (Math.random() < 0.02) refreshOffset();
  }
  if (transit) transit.update(cs.today, cs.yesterday, cs.sec, rtState === 'live' && isLiveTime());
  updateFollow(dt);
  updateShadowCamera();
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
  updateLabels();
  requestAnimationFrame(frame);
}
function countTrains() {
  // count trips, not cars
  return transit.active.filter((a) => a.mode !== 'bus').length;
}

// ---------------------------------------------------------------- vehicle list + follow
const vehiclesEl = document.getElementById('vehicles');
const vlist = document.getElementById('vlist');
const vtitle = document.getElementById('vtitle');
const followEl = document.getElementById('follow');
let listMode = null; // 'bus' | 'train'
let listTimer = 0;
let follow = null; // { trip, lost }

function statusText(d) {
  if (!d.live) return 'Fahrplan';
  if (d.delay > 0) return `+${d.delay} Min`;
  if (d.delay < 0) return `${d.delay} Min`;
  return 'pünktlich';
}

function openList(mode) {
  listMode = listMode === mode ? null : mode;
  btnBus.setAttribute('aria-expanded', String(listMode === 'bus'));
  btnTrain.setAttribute('aria-expanded', String(listMode === 'train'));
  vehiclesEl.classList.toggle('hidden', !listMode);
  if (listMode) {
    vlist.scrollTop = 0;
    renderList();
    listTimer = 2;
  }
}
btnBus.addEventListener('click', () => openList('bus'));
btnTrain.addEventListener('click', () => openList('train'));
document.getElementById('vclose').addEventListener('click', () => openList(listMode));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && listMode) openList(listMode); });

function renderList() {
  if (!transit || !listMode) return;
  const items = transit.active
    .filter((a) => (listMode === 'bus' ? a.mode === 'bus' : a.mode !== 'bus'))
    .map((a) => ({ a, d: transit.describe(a.mode, a.info) }))
    .sort((x, y) => x.d.name.localeCompare(y.d.name, 'de', { numeric: true }) || x.d.head.localeCompare(y.d.head, 'de'));
  vtitle.textContent = listMode === 'bus' ? `Busse unterwegs (${items.length})` : `Züge in Coburg (${items.length})`;
  const keep = vlist.scrollTop;
  vlist.replaceChildren();
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = listMode === 'bus' ? 'Gerade sind keine Busse unterwegs.' : 'Gerade ist kein Zug in Coburg unterwegs.';
    vlist.append(li);
    return;
  }
  for (const { a, d } of items) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    if (follow && follow.trip === a.trip) b.classList.add('on');
    const ln = document.createElement('span'); ln.className = 'ln'; ln.textContent = d.name;
    const hd = document.createElement('span'); hd.className = 'hd'; hd.textContent = '→ ' + d.head;
    const st = document.createElement('span'); st.className = 'st' + (d.live && d.delay > 2 ? ' late' : ''); st.textContent = statusText(d);
    b.append(ln, hd, st);
    b.title = [d.agency, d.live ? 'Echtzeit' : 'nach Fahrplan'].filter(Boolean).join(' · ');
    b.addEventListener('click', () => startFollow(a.trip));
    li.append(b);
    vlist.append(li);
  }
  vlist.scrollTop = keep;
}

function startFollow(trip) {
  follow = { trip, lost: 0 };
  const e = transit.active.find((x) => x.trip === trip);
  if (e) flyTo(e.pos, 230);
  renderList();
}
function stopFollow() {
  if (!follow) return;
  follow = null;
  followEl.classList.add('hidden');
  renderList();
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
  followEl.textContent = `${d.name} → ${d.head} · ${statusText(d)}`;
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

window.__app = { camera, controls, sun, hemi, renderer, openList, startFollow, setSim: (ms) => { simMs = ms; refreshOffset(); }, get weather() { return weather; }, get follow() { return follow; }, get world() { return world; }, get transit() { return transit; } };

async function main() {
  resize();
  const progress = document.getElementById('progress');
  const meta = await fetchJSON(BASE + 'meta.json');
  document.getElementById('attribution').textContent = meta.attribution + ' · Wetter: Open-Meteo (CC BY 4.0)';
  world = new World(scene, renderer, meta, BASE);
  weather = new Weather(scene, sun, hemi, renderer, world.buildingMat);
  try {
    if (localStorage.getItem('coburg-weather') === '0') {
      weather.enabled = false;
      document.getElementById('showWeather').checked = false;
    }
  } catch { /* storage unavailable */ }
  weather.poll(location.href);
  frame();
  const transitP = fetchJSON(BASE + 'transit.json').then((d) => { transit = new Transit(scene, d); });
  await world.init((f) => { progress.textContent = Math.round(f * 100) + '%'; });
  addLabels(meta.labels);
  await transitP;
  pollRealtime();
  document.getElementById('loading').classList.add('done');
}

main().catch((err) => {
  console.error(err);
  document.getElementById('loading').innerHTML = '';
  const d = document.createElement('div');
  d.textContent = 'Fehler beim Laden: ' + err.message;
  document.getElementById('loading').appendChild(d);
});
