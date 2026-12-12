// Buses and trains moving along pre-routed paths according to the GTFS timetable,
// shifted by live delays from /api/realtime when that is available (Netlify deployment).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MODES = {
  bus: { cars: 1, len: 12, gap: 0, color: '#f2c12e' },
  rv: { cars: 3, len: 22, gap: 1.2, color: '#d0342c' },
  fv: { cars: 7, len: 25, gap: 1, color: '#f4f4f2' },
};
const MAX = { bus: 220, rv: 120, fv: 60 };
const SEG = 5; // path, t0, t1, seq_from, seq_to

function paint(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const arr = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}

// vehicle bodies point along +z; white parts take the instance colour, dark parts stay dark
function busGeometry() {
  return mergeGeometries([
    paint(new THREE.BoxGeometry(2.5, 1.2, 12).translate(0, 0.95, 0), '#ffffff'),
    paint(new THREE.BoxGeometry(2.52, 1.0, 11.4).translate(0, 2.05, 0.1), '#20252c'),
    paint(new THREE.BoxGeometry(2.5, 0.35, 12).translate(0, 2.72, 0), '#ffffff'),
    paint(new THREE.BoxGeometry(2.3, 0.3, 3).translate(0, 3.0, -2), '#bfc3c7'),
  ]);
}
function carGeometry(len, fv) {
  return mergeGeometries([
    paint(new THREE.BoxGeometry(2.9, 0.5, len).translate(0, 0.9, 0), '#3b3e43'),
    paint(new THREE.BoxGeometry(2.9, 1.2, len).translate(0, 1.75, 0), '#ffffff'),
    paint(new THREE.BoxGeometry(2.92, 0.8, len - 1.5).translate(0, 2.75, 0), '#1d2228'),
    paint(new THREE.BoxGeometry(2.9, 0.5, len).translate(0, 3.4, 0), fv ? '#ffffff' : '#e8e8e6'),
    paint(new THREE.BoxGeometry(2.92, 0.22, len).translate(0, 1.4, 0), fv ? '#c8102e' : '#ffffff'),
  ]);
}

/** Delay (s) at a stop from GTFS-RT stop updates sorted by sequence; later stops inherit the last known delay. */
function delayAt(u, seq, arrival) {
  let best = null;
  for (const x of u) {
    if (x[0] > seq) break;
    if (x[0] === seq) {
      const v = arrival ? (x[1] ?? x[2]) : (x[2] ?? x[1]);
      return v ?? (best ?? 0);
    }
    best = x[2] ?? x[1] ?? best;
  }
  return best ?? 0;
}

export class Transit {
  constructor(scene, data) {
    this.data = data;
    this.routes = data.routes.map((r) => ({ ...r, a: r.a.replace(/^\d+\s+/, '') }));
    this.paths = data.paths.map((p) => {
      const n = p.p.length / 3;
      const xyz = new Float32Array(n * 3);
      const cum = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        xyz[k * 3] = p.p[k * 3] * 0.1; // x
        xyz[k * 3 + 1] = p.p[k * 3 + 2] * 0.1; // y
        xyz[k * 3 + 2] = p.p[k * 3 + 1] * 0.1; // z
        if (k) cum[k] = cum[k - 1] + Math.hypot(xyz[k * 3] - xyz[k * 3 - 3], xyz[k * 3 + 2] - xyz[k * 3 - 1]);
      }
      return { xyz, cum, len: cum[n - 1], vis: p.v };
    });
    this.dates = data.dates;
    // stop names for "next stop" (transit.json from before December 2026 has none)
    this.stopNames = data.stops || null;
    this.trips = data.trips.map((t, i) => {
      const s = t.slice(4);
      return { r: t[0], h: t[1], id: data.ids[t[2]], mask: t[3], s, t0: s[1], t1: s[s.length - SEG + 2], e: data.ts ? data.ts[i] : null };
    });
    this.rt = null; // { t, trips: {"id|date": {c, u}} }
    this.rtCache = new Map();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.meshes = {
      bus: new THREE.InstancedMesh(busGeometry(), mat, MAX.bus),
      rv: new THREE.InstancedMesh(carGeometry(MODES.rv.len, false), mat, MAX.rv),
      fv: new THREE.InstancedMesh(carGeometry(MODES.fv.len, true), mat, MAX.fv),
    };
    for (const [mode, m] of Object.entries(this.meshes)) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.userData.mode = mode;
      m.userData.info = [];
      const c = new THREE.Color(MODES[mode].color);
      for (let k = 0; k < MAX[mode]; k++) m.setColorAt(k, c);
      scene.add(m);
    }
    this._p = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3(1, 1, 1);
    this._e = new THREE.Euler();
    this.visible = true;
    this.live = false;
    this.active = [];
    this.fresh = true;
    this.labels = new BusLabels(scene, this.routes);
  }

  setVisible(v) {
    // just switched on: the vehicle list is not computed yet (update() clears this)
    if (v && !this.visible) this.fresh = true;
    this.visible = v;
    for (const m of Object.values(this.meshes)) m.visible = v;
    this.labels.group.visible = v;
  }

  setRealtime(rt) {
    this.rt = rt;
    this.rtCache.clear();
  }

  /** Index into data.dates for a service date; outside the covered range fall back to the same weekday. */
  dateIndex(ymd) {
    const k = this.dates.indexOf(ymd);
    if (k >= 0) return k;
    const wd = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay();
    const want = wd(ymd);
    return this.dates.findIndex((d) => wd(d) === want);
  }

  /** Segment times for a trip on a date: scheduled, or shifted by live delays. null = cancelled. */
  times(trip, ymd) {
    if (!this.live || !this.rt) return trip.s;
    const key = trip.id + '|' + ymd;
    let out = this.rtCache.get(key);
    if (out !== undefined) return out;
    const r = this.rt.trips[key];
    if (!r) out = trip.s;
    else if (r.c) out = null;
    else {
      out = trip.s.slice();
      for (let k = 0; k < out.length; k += SEG) {
        out[k + 1] += delayAt(r.u, out[k + 3], false);
        out[k + 2] = Math.max(out[k + 1], out[k + 2] + delayAt(r.u, out[k + 4], true));
      }
      out.live = true;
    }
    this.rtCache.set(key, out);
    return out;
  }

  // point + direction at distance d along path pi (clamped); returns false if outside the city
  sample(pi, d, out, dir) {
    const p = this.paths[pi];
    d = Math.min(Math.max(d, 0), p.len);
    const { cum, xyz } = p;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1;
    const f = (d - cum[lo]) / seg;
    const a = lo * 3, b = hi * 3;
    out.set(xyz[a] + (xyz[b] - xyz[a]) * f, xyz[a + 1] + (xyz[b + 1] - xyz[a + 1]) * f, xyz[a + 2] + (xyz[b + 2] - xyz[a + 2]) * f);
    dir.set(xyz[b] - xyz[a], xyz[b + 1] - xyz[a + 1], xyz[b + 2] - xyz[a + 2]);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    const v = p.vis;
    for (let k = 0; k < v.length; k += 2) if (d >= v[k] - 2 && d <= v[k + 1] + 2) return true;
    return false;
  }

  // head position of a trip at time t (s): segment index k and distance d along its path
  locate(s, t) {
    for (let k = 0; k < s.length; k += SEG) {
      const t0 = s[k + 1], t1 = s[k + 2];
      if (t < t0) {
        // dwelling at the stop before this segment: end of the previous segment
        if (k === 0) return { k: 0, d: 0 };
        return { k: k - SEG, d: this.paths[s[k - SEG]].len };
      }
      if (t <= t1) {
        const p = this.paths[s[k]];
        const f = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
        // ease in/out a little so vehicles accelerate from stops
        const e = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
        return { k, d: p.len * e };
      }
    }
    return null;
  }

  // place a car "back" metres behind the head, following previous segments if needed
  placeBehind(s, loc, back, out, dir) {
    let k = loc.k, d = loc.d - back;
    while (d < 0 && k >= SEG) {
      k -= SEG;
      d += this.paths[s[k]].len;
    }
    return this.sample(s[k], d, out, dir);
  }

  /** today/yesterday: service dates YYYYMMDD; sec: seconds after midnight today; live: apply realtime */
  update(today, yesterday, sec, live) {
    if (!this.visible) return;
    this.live = live;
    const counts = { bus: 0, rv: 0, fv: 0 };
    let liveCount = 0;
    // one entry per visible vehicle (trip), for the vehicle list and for following
    const active = [];
    for (const m of Object.values(this.meshes)) m.userData.info.length = 0;
    const consider = [[today, this.dateIndex(today), sec], [yesterday, this.dateIndex(yesterday), sec + 86400]];
    for (const [ymd, di, t] of consider) {
      if (di < 0) continue;
      const bit = 2 ** di;
      for (const trip of this.trips) {
        if (!(Math.floor(trip.mask / bit) & 1)) continue;
        // generous window: delays can push a trip past its scheduled end
        if (t < trip.t0 - 120 || t > trip.t1 + 3600) continue;
        const s = this.times(trip, ymd);
        if (!s || t > s[s.length - SEG + 2]) continue;
        const loc = this.locate(s, t);
        if (!loc) continue;
        const route = this.routes[trip.r];
        const mode = route.t;
        const cfg = MODES[mode];
        const mesh = this.meshes[mode];
        let placed = false;
        for (let c = 0; c < cfg.cars; c++) {
          if (counts[mode] >= MAX[mode]) break;
          const back = c * (cfg.len + cfg.gap) + cfg.len / 2;
          if (!this.placeBehind(s, loc, back, this._p, this._d)) continue;
          // yaw from heading, pitch from slope (setFromUnitVectors can flip vehicles upside down)
          this._e.set(-Math.asin(THREE.MathUtils.clamp(this._d.y, -1, 1)), Math.atan2(this._d.x, this._d.z), 0, 'YXZ');
          this._q.setFromEuler(this._e);
          this._m.compose(this._p, this._q, this._s);
          const idx = counts[mode]++;
          mesh.setMatrixAt(idx, this._m);
          const info = { trip, s, loc, t };
          mesh.userData.info[idx] = info;
          if (!placed) active.push({ trip, mode, info, pos: this._p.clone() });
          placed = true;
        }
        if (placed && s.live) liveCount++;
      }
    }
    for (const [mode, m] of Object.entries(this.meshes)) {
      m.count = counts[mode];
      m.instanceMatrix.needsUpdate = true;
    }
    this.counts = counts;
    this.liveCount = liveCount;
    this.active = active;
    this.fresh = false;
  }

  describe(mode, info) {
    const { trip, s, loc } = info;
    const r = this.routes[trip.r];
    const name = mode === 'bus' ? `Bus ${r.n}` : r.n;
    let delay = null;
    if (s.live) {
      // current delay: interpolate between departure and arrival shift of the current segment
      const k = loc.k;
      const d0 = s[k + 1] - trip.s[k + 1];
      const d1 = s[k + 2] - trip.s[k + 2];
      const f = this.paths[s[k]].len ? loc.d / this.paths[s[k]].len : 1;
      delay = Math.round((d0 + (d1 - d0) * f) / 60);
    }
    // the stop at the end of the current segment: the next one, or the one the vehicle stands at
    let next = '', atStop = false;
    if (trip.e && this.stopNames) {
      const i = trip.e[loc.k / SEG];
      if (i != null) next = this.stopNames[i] || '';
      atStop = loc.d >= this.paths[s[loc.k]].len - 0.5;
    }
    return { name, line: r.n, head: this.data.heads[trip.h] || '', agency: r.a, live: !!s.live, delay, next, atStop };
  }

  /** line numbers over the buses nearest to the camera */
  updateLabels(camera, viewH, skip) {
    if (!this.visible) return;
    this.labels.update(this.active, camera, viewH, skip);
  }
}

// ---------------------------------------------------------------- line numbers over the buses
const LABEL_MAX = 36; // the nearest buses only; further away they would cover the town
const LABEL_FAR = 1600; // m
const LABEL_PX = 18; // height on screen, CSS pixels

/** A sign with the line number, in the yellow of the buses; one texture per line, shared by its sprites. */
function lineTexture(n) {
  const c = document.createElement('canvas');
  const H = 48, pad = 12;
  const g = c.getContext('2d');
  const font = 'bold 34px ui-monospace, Menlo, Consolas, monospace';
  g.font = font;
  const w = Math.ceil(g.measureText(n).width) + pad * 2 + 6;
  c.width = w;
  c.height = H + 10; // room for the little pointer under the sign
  g.font = font;
  g.fillStyle = '#1d2228';
  g.fillRect(0, 0, w, H);
  g.beginPath();
  g.moveTo(w / 2 - 8, H); g.lineTo(w / 2 + 8, H); g.lineTo(w / 2, H + 10); g.closePath();
  g.fill();
  g.fillStyle = '#f2c12e';
  g.fillRect(3, 3, w - 6, H - 6);
  g.fillStyle = '#1d2228';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(n, w / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, aspect: w / c.height };
}

class BusLabels {
  constructor(scene, routes) {
    this.routes = routes;
    this.group = new THREE.Group();
    this.group.name = 'busLabels';
    scene.add(this.group);
    this.mats = new Map(); // line -> { mat, aspect }
    this.sprites = [];
    this._v = new THREE.Vector3();
  }

  material(line) {
    let m = this.mats.get(line);
    if (!m) {
      const { tex, aspect } = lineTexture(line);
      // over the bus roofs and in front of houses (a bus in a narrow street still shows where it is); unlit, so readable at night
      m = { mat: new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, depthWrite: false, fog: false }), aspect };
      this.mats.set(line, m);
    }
    return m;
  }

  update(active, camera, viewH, skip) {
    const cam = camera.position;
    const near = [];
    for (const a of active) {
      if (a.mode !== 'bus' || a.trip === skip) continue;
      const d = a.pos.distanceTo(cam);
      if (d < LABEL_FAR) near.push({ a, d });
    }
    near.sort((x, y) => x.d - y.d);
    const n = Math.min(near.length, LABEL_MAX);
    // sizeAttenuation off: scale is in clip space, so the sign keeps its size on screen
    const sy = (LABEL_PX * 2) / Math.max(1, viewH) / camera.projectionMatrix.elements[5];
    // signs that would overlap on screen (buses waiting together at Theaterplatz) stack upwards
    const placed = [];
    const W = viewH * camera.aspect;
    for (let i = 0; i < n; i++) {
      let sp = this.sprites[i];
      if (!sp) {
        sp = new THREE.Sprite();
        sp.center.set(0.5, 0);
        sp.renderOrder = 5;
        this.sprites.push(sp);
        this.group.add(sp);
      }
      const { a } = near[i];
      const m = this.material(this.routes[a.trip.r].n);
      sp.material = m.mat;
      sp.position.copy(a.pos).setY(a.pos.y + 4.2);
      sp.scale.set(sy * m.aspect, sy, 1);
      this._v.copy(sp.position).project(camera);
      const x = (this._v.x * 0.5 + 0.5) * W, y = (-this._v.y * 0.5 + 0.5) * viewH;
      const w = LABEL_PX * m.aspect;
      let lift = 0;
      for (let again = true, k = 0; again && k < 12; k++) {
        again = false;
        for (const p of placed) {
          if (Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - (y - lift)) < LABEL_PX) { lift = y - p.y + LABEL_PX + 1; again = true; }
        }
      }
      placed.push({ x, y: y - lift, w });
      sp.center.set(0.5, -lift / LABEL_PX);
      sp.visible = this._v.z < 1;
    }
    for (let i = n; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}
