// Sky, light and precipitation: real sun position for Coburg plus live weather from /api/weather (Open-Meteo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LAT = 50.258, LON = 10.964;
const RAD = Math.PI / 180;

/** Approximate solar azimuth (from north, clockwise) and elevation in radians. */
export function solarPosition(ms) {
  const d = ms / 86400000 - 10957.5; // days since J2000.0
  const g = ((357.529 + 0.98560028 * d) % 360) * RAD;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const H = (gmst * 15 + LON) * RAD - ra;
  const lat = LAT * RAD;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
  return { az: (az + 2 * Math.PI) % (2 * Math.PI), el };
}

const WMO = {
  0: 'klar', 1: 'heiter', 2: 'wolkig', 3: 'bedeckt', 45: 'Nebel', 48: 'Raureifnebel',
  51: 'Niesel', 53: 'Niesel', 55: 'Niesel', 56: 'gefr. Niesel', 57: 'gefr. Niesel',
  61: 'Regen', 63: 'Regen', 65: 'starker Regen', 66: 'Eisregen', 67: 'Eisregen',
  71: 'Schnee', 73: 'Schnee', 75: 'starker Schnee', 77: 'Schneegriesel',
  80: 'Schauer', 81: 'Schauer', 82: 'starke Schauer', 85: 'Schneeschauer', 86: 'Schneeschauer',
  95: 'Gewitter', 96: 'Gewitter', 99: 'Gewitter',
};

const WMO_EN = {
  0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'freezing fog',
  51: 'drizzle', 53: 'drizzle', 55: 'drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'showers', 81: 'showers', 82: 'heavy showers', 85: 'snow showers', 86: 'snow showers',
  95: 'thunderstorm', 96: 'thunderstorm', 99: 'thunderstorm',
};

// The sky is a gradient (drawn in the post pass of main.js): the horizon colour is also the fog colour, so
// distant hills fade into it; the zenith colour is the top of the sky. Day: a soft haze over a calm blue.
const SKY_DAY = new THREE.Color('#c9dbe0');
const SKY_GREY = new THREE.Color('#bfc5c8');
const SKY_FOG = new THREE.Color('#c9cdcf');
const SKY_DUSK = new THREE.Color('#efb488');
const SKY_NIGHT = new THREE.Color('#1b2436');
const ZEN_DAY = new THREE.Color('#6d9cc4');
const ZEN_GREY = new THREE.Color('#98a2ab');
const ZEN_DUSK = new THREE.Color('#7b87b0');
const ZEN_NIGHT = new THREE.Color('#070b17');
export { SKY_DAY, ZEN_DAY };
const SUN_DAY = new THREE.Color('#fff3dc');
const SUN_LOW = new THREE.Color('#ffb36b');
const MOON = new THREE.Color('#a9bde0');
const NIGHT_SKYLIGHT = new THREE.Color('#7084ac');
const NIGHT_GROUND = new THREE.Color('#3b3a46');

export class Weather {
  constructor(scene, sun, hemi, renderer, buildingMat) {
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;
    this.renderer = renderer;
    this.buildingMat = buildingMat;
    this.data = null; // last /api/weather answer
    this.enabled = true; // "Wetter" switch: off = always a fair day
    this.sky = new THREE.Color(); // horizon (and fog)
    this.zenith = new THREE.Color(); // top of the sky
    this.night = 0;
    this._dir = new THREE.Vector3();
    // precipitation: rain streaks (line segments) and snow flakes (points), kept around the view target
    this.maxDrops = 7000;
    this.dropScale = 1;
    const pos = new Float32Array(this.maxDrops * 6);
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: '#dfe6ec', transparent: true, opacity: 0.32, fog: false, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.maxDrops * 3), 3));
    this.snow = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.rain.visible = this.snow.visible = false;
    scene.add(this.rain, this.snow);
    this.drops = new Float32Array(this.maxDrops * 4); // local x, y, z, phase
    for (let k = 0; k < this.maxDrops; k++) {
      this.drops[k * 4] = Math.random() - 0.5;
      this.drops[k * 4 + 1] = Math.random();
      this.drops[k * 4 + 2] = Math.random() - 0.5;
      this.drops[k * 4 + 3] = Math.random() * Math.PI * 2;
    }
    // a few low-poly clouds for partly cloudy skies
    this.clouds = this.makeClouds();
    scene.add(this.clouds);
  }

  makeClouds() {
    const parts = [];
    const puff = (x, y, z, r) => {
      const g = new THREE.IcosahedronGeometry(r, 0).scale(1, 0.55, 1).translate(x, y, z);
      g.deleteAttribute('uv');
      return g;
    };
    const geo = mergeGeometries([puff(0, 0, 0, 90), puff(80, -10, 20, 70), puff(-75, -12, -15, 65), puff(20, 18, -40, 60)]);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#f4f5f6', flatShading: true, fog: true }), 60);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.cloudSeeds = Array.from({ length: 60 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 0.9, Math.random()]);
    return mesh;
  }

  async poll(base) {
    try {
      const res = await fetch(new URL('api/weather', base), { cache: 'no-store' });
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error(String(res.status));
      const d = await res.json();
      if (d.error || d.code === undefined) throw new Error(d.error || 'no data');
      this.data = d;
      setTimeout(() => this.poll(base), 10 * 60000);
    } catch {
      setTimeout(() => this.poll(base), this.data ? 5 * 60000 : 30 * 60000);
    }
  }

  summary(lang = 'de') {
    const d = this.data;
    if (!d) return '';
    return `${Math.round(d.temp)} °C ${(lang === 'en' ? WMO_EN : WMO)[d.code] ?? ''}`.trim();
  }

  word(lang = 'de') { return this.data ? (lang === 'en' ? WMO_EN : WMO)[this.data.code] ?? '' : ''; }

  /** a weather symbol for the one-line title on phones (moon instead of sun at night) */
  icon(hour = 12) {
    const c = this.data ? this.data.code : null;
    if (c === null || c === undefined) return '';
    const night = this.night > 0.5 || hour < 6 || hour >= 20;
    if (c <= 1) return night ? '🌙' : '☀️';
    if (c === 2) return night ? '☁️' : '⛅';
    if (c === 3) return '☁️';
    if (c === 45 || c === 48) return '🌫️';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return '🌨️';
    if (c >= 95) return '⛈️';
    return '🌧️';
  }

  /** Conditions in 0..1: cloud cover, rain, snow, fog. */
  conditions() {
    const d = this.data;
    if (!d || this.enabled === false) return { cloud: 0, rain: 0, snow: 0, fog: 0, wind: 8, windDir: 240 };
    const code = d.code;
    const snowy = d.snow > 0 || [71, 73, 75, 77, 85, 86].includes(code);
    const wet = d.rain > 0 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    const intensity = Math.min(1, Math.max(d.precip || 0, wet || snowy ? 0.15 : 0) / 2.5);
    return {
      cloud: (d.cloud ?? 0) / 100,
      rain: wet && !snowy ? Math.max(0.12, intensity) : 0,
      snow: snowy ? Math.max(0.15, intensity) : 0,
      fog: code === 45 || code === 48 ? 1 : 0,
      wind: d.wind ?? 0,
      windDir: d.windDir ?? 240,
    };
  }

  /**
   * Update light and sky. sunMode: {night: true} is night, {real: true, ms} uses the real sun position at ms,
   * otherwise {t} is the manual slider (0 = morning … 1 = evening).
   */
  apply(sunMode, camDist, fog) {
    const c = this.conditions();
    let az, el;
    if (sunMode.night) { az = 0; el = -20 * RAD; } // the night view (moon button): deep night, whatever the time
    else if (sunMode.real) ({ az, el } = solarPosition(sunMode.ms));
    else {
      az = (90 + 180 * sunMode.t) * RAD; // east → south → west
      el = (8 + 50 * Math.sin(Math.PI * sunMode.t)) * RAD;
    }
    const sinEl = Math.sin(el);
    const day = THREE.MathUtils.smoothstep(sinEl, -0.12, 0.08); // 0 night … 1 day (with twilight)
    const low = 1 - THREE.MathUtils.smoothstep(sinEl, 0.05, 0.35); // warm light near the horizon
    this.night = 1 - day;
    const overcast = Math.max(c.cloud * 0.85, c.fog, c.rain > 0 || c.snow > 0 ? 0.9 : 0);

    // light direction: the sun by day, a high "moon" by night so shadows still read
    if (sinEl > -0.05) {
      this._dir.set(Math.sin(az) * Math.cos(el), Math.max(sinEl, 0.06), -Math.cos(az) * Math.cos(el)).normalize();
    } else {
      this._dir.set(0.35, 0.8, 0.45).normalize();
    }
    this.sun.userData.dir = this._dir;
    const sunCol = this.sun.color.copy(SUN_DAY).lerp(SUN_LOW, low * 0.85);
    if (day < 0.5) sunCol.lerp(MOON, 1 - day * 2);
    // night: a bright moon and a bluish sky light, so that walls, roofs and streets still read apart
    // (clouds dim it less than the sun: the town's own glow lights the clouds from below)
    this.sun.intensity = THREE.MathUtils.lerp(0.45 * (1 - 0.35 * overcast), (1.4 + 1.2 * Math.max(sinEl, 0)) * (1 - 0.82 * overcast), day);
    this.sun.shadow.intensity = THREE.MathUtils.lerp(0.55, 1, day) * (1 - 0.75 * overcast);
    this.hemi.intensity = THREE.MathUtils.lerp(0.6, 1.35 - 0.15 * overcast, day);
    this.hemi.color.set('#e4f0fb').lerp(NIGHT_SKYLIGHT, 1 - day);
    this.hemi.groundColor.set('#b9aa8c').lerp(NIGHT_GROUND, 1 - day);

    // sky colour (also used for fog and the clear colour)
    this.sky.copy(SKY_DAY).lerp(SKY_GREY, overcast).lerp(SKY_FOG, c.fog * 0.8);
    // reddish sky only right around sunrise/sunset
    const dusk = 1 - THREE.MathUtils.smoothstep(sinEl, 0.0, 0.1);
    this.sky.lerp(SKY_DUSK, dusk * day * (1 - overcast) * 0.4);
    this.sky.lerp(SKY_NIGHT, 1 - day);
    this.zenith.copy(ZEN_DAY).lerp(ZEN_GREY, overcast).lerp(SKY_FOG, c.fog * 0.8);
    this.zenith.lerp(ZEN_DUSK, dusk * day * (1 - overcast) * 0.5);
    this.zenith.lerp(ZEN_NIGHT, 1 - day);
    this.scene.background = this.sky;
    fog.color.copy(this.sky);
    const thick = Math.max(c.fog, overcast * 0.35, c.rain * 0.5, c.snow * 0.7);
    fog.near = THREE.MathUtils.lerp(1800 + camDist * 0.9, 150 + camDist * 0.2, thick);
    fog.far = THREE.MathUtils.lerp(7000 + camDist * 2.2, 1400 + camDist * 1.2, thick);
    this.renderer.setClearColor(this.sky);

    // lit windows at night
    if (this.buildingMat.userData.shader) this.buildingMat.userData.shader.uniforms.uNight.value = this.night;
    this.cond = c;
  }

  /** Precipitation lives in a box around the camera, so one looks *through* the rain. */
  update(dt, cam, simDt) {
    const c = this.cond || this.conditions();
    // wind: meteorological direction = where it comes FROM; scene x = east, -z = north
    const w = (c.wind / 3.6) * 0.35;
    const wx = -Math.sin(c.windDir * RAD) * w, wz = Math.cos(c.windDir * RAD) * w;
    this.updateClouds(c, wx, wz, simDt);

    // dropScale: fewer drops on devices that struggle (quality.js)
    const rainN = c.rain ? Math.round(this.maxDrops * this.dropScale * Math.min(1, 0.25 + c.rain)) : 0;
    const snowN = c.snow ? Math.round(this.maxDrops * this.dropScale * Math.min(1, 0.25 + c.snow)) : 0;
    this.rain.visible = rainN > 0;
    this.snow.visible = snowN > 0;
    if (!rainN && !snowN) return;
    const R = 70; // half width of the box around the camera (m)
    const H = 90; // height of the box
    const d = this.drops;
    const wrap = (v) => v - Math.floor(v); // 0..1
    if (rainN) {
      const speed = 8.5; // m/s
      const p = this.rainGeo.attributes.position.array;
      const len = 1.3;
      const sx = wx / speed, sz = wz / speed; // slant per metre of fall
      for (let k = 0; k < rainN; k++) {
        d[k * 4 + 1] = wrap(d[k * 4 + 1] - (speed * dt) / H);
        // drift with the wind relative to the camera, wrapped inside the box
        d[k * 4] = wrap(d[k * 4] + (wx * dt) / (2 * R));
        d[k * 4 + 2] = wrap(d[k * 4 + 2] + (wz * dt) / (2 * R));
        const x = cam.x + (wrap(d[k * 4] - cam.x / (2 * R)) - 0.5) * 2 * R;
        const z = cam.z + (wrap(d[k * 4 + 2] - cam.z / (2 * R)) - 0.5) * 2 * R;
        const y = cam.y - H * 0.6 + d[k * 4 + 1] * H;
        p[k * 6] = x; p[k * 6 + 1] = y; p[k * 6 + 2] = z;
        p[k * 6 + 3] = x - sx * len; p[k * 6 + 4] = y + len; p[k * 6 + 5] = z - sz * len;
      }
      this.rainGeo.setDrawRange(0, rainN * 2);
      this.rainGeo.attributes.position.needsUpdate = true;
    }
    if (snowN) {
      const speed = 1.1;
      const p = this.snowGeo.attributes.position.array;
      const t = performance.now() / 1000;
      for (let k = 0; k < snowN; k++) {
        d[k * 4 + 1] = wrap(d[k * 4 + 1] - (speed * dt) / H);
        d[k * 4] = wrap(d[k * 4] + (wx * 0.6 * dt) / (2 * R));
        d[k * 4 + 2] = wrap(d[k * 4 + 2] + (wz * 0.6 * dt) / (2 * R));
        const sway = Math.sin(t * 0.7 + d[k * 4 + 3]) * 0.6;
        p[k * 3] = cam.x + (wrap(d[k * 4] - cam.x / (2 * R)) - 0.5) * 2 * R + sway;
        p[k * 3 + 1] = cam.y - H * 0.6 + d[k * 4 + 1] * H;
        p[k * 3 + 2] = cam.z + (wrap(d[k * 4 + 2] - cam.z / (2 * R)) - 0.5) * 2 * R;
      }
      this.snowGeo.setDrawRange(0, snowN);
      this.snowGeo.attributes.position.needsUpdate = true;
    }
  }

  updateClouds(c, wx, wz, simDt) {
    // individual clouds only for partly cloudy skies; overcast is shown by the grey sky
    const amount = c.fog || c.rain || c.snow || c.cloud < 0.15 || c.cloud > 0.8 ? 0 : c.cloud;
    const n = Math.round(60 * amount);
    const m = this.clouds;
    m.count = n;
    if (!n) return;
    this.cloudT = (this.cloudT || 0) + simDt;
    const span = 16000;
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const [a, b, sc, h] = this.cloudSeeds[k];
      const x = ((((a * span + wx * 4 * this.cloudT) % span) + span) % span) - span / 2;
      const z = ((((b * span + wz * 4 * this.cloudT) % span) + span) % span) - span / 2;
      p.set(x, 650 + h * 250, z);
      s.set(sc, sc, sc);
      m.setMatrixAt(k, mat.compose(p, q, s));
    }
    m.instanceMatrix.needsUpdate = true;
    m.material.color.set('#f4f5f6').lerp(new THREE.Color('#b9bec4'), Math.min(1, c.cloud * 0.8)).lerp(SKY_NIGHT, this.night * 0.8);
  }
}
