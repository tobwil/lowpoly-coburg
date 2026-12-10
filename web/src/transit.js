// Buses and trains moving along pre-routed paths according to the GTFS timetable.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MODES = {
  bus: { cars: 1, len: 12, gap: 0, color: '#f2c12e', label: 'Bus' },
  rv: { cars: 3, len: 22, gap: 1.2, color: '#d0342c', label: '' },
  fv: { cars: 7, len: 25, gap: 1, color: '#f4f4f2', label: '' },
};
const MAX = { bus: 220, rv: 120, fv: 60 };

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
    this.days = {};
    for (const [key, trips] of Object.entries(data.days)) {
      this.days[key] = trips.map((t) => ({ r: t[0], h: t[1], s: t.slice(2), t0: t[4], t1: t[t.length - 1] }));
    }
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
  }

  setVisible(v) {
    this.visible = v;
    for (const m of Object.values(this.meshes)) m.visible = v;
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

  // position of a trip at time t (s): [pathIndex, distance] of the head, plus previous segment for trailing cars
  locate(trip, t) {
    const s = trip.s;
    for (let k = 0; k < s.length; k += 3) {
      const t0 = s[k + 1], t1 = s[k + 2];
      if (t < t0) {
        // dwelling at the stop before this segment: end of the previous segment
        if (k === 0) return { k: 0, d: 0 };
        return { k: k - 3, d: this.paths[s[k - 3]].len };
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
  placeBehind(trip, loc, back, out, dir) {
    let k = loc.k, d = loc.d - back;
    while (d < 0 && k >= 3) {
      k -= 3;
      d += this.paths[trip.s[k]].len;
    }
    return this.sample(trip.s[k], d, out, dir);
  }

  update(dayKey, prevKey, sec) {
    if (!this.visible) return;
    const counts = { bus: 0, rv: 0, fv: 0 };
    for (const m of Object.values(this.meshes)) m.userData.info.length = 0;
    const consider = [[this.days[dayKey], sec], [this.days[prevKey], sec + 86400]];
    for (const [trips, t] of consider) {
      if (!trips) continue;
      for (const trip of trips) {
        if (t < trip.t0 - 60 || t > trip.t1) continue;
        const loc = this.locate(trip, t);
        if (!loc) continue;
        const route = this.routes[trip.r];
        const mode = route.t;
        const cfg = MODES[mode];
        const mesh = this.meshes[mode];
        for (let c = 0; c < cfg.cars; c++) {
          if (counts[mode] >= MAX[mode]) break;
          const back = c * (cfg.len + cfg.gap) + cfg.len / 2;
          if (!this.placeBehind(trip, loc, back, this._p, this._d)) continue;
          // yaw from heading, pitch from slope (setFromUnitVectors can flip vehicles upside down)
          this._e.set(-Math.asin(THREE.MathUtils.clamp(this._d.y, -1, 1)), Math.atan2(this._d.x, this._d.z), 0, 'YXZ');
          this._q.setFromEuler(this._e);
          this._m.compose(this._p, this._q, this._s);
          const idx = counts[mode]++;
          mesh.setMatrixAt(idx, this._m);
          mesh.userData.info[idx] = trip;
        }
      }
    }
    for (const [mode, m] of Object.entries(this.meshes)) {
      m.count = counts[mode];
      m.instanceMatrix.needsUpdate = true;
    }
    this.counts = counts;
  }

  describe(mode, trip) {
    const r = this.routes[trip.r];
    const name = mode === 'bus' ? `Bus ${r.n}` : r.n;
    return { name, head: this.data.heads[trip.h] || '', agency: r.a };
  }
}
