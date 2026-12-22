// Streaming world: terrain, ground textures, buildings (2 LODs) and trees in 1 km chunks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addFloodlight } from './floodlight.js';
import { addFields } from './fields.js';
import { loadChunk } from './loader.js';

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

export async function fetchJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

// ---------------------------------------------------------------- materials
// Time slider: buildings carry the year they were built (aYear, 0 = always there); the shader moves
// every vertex of a building that did not stand yet out of view, so nothing has to be reloaded.
// One uniform object shared by all building materials and their shadow (depth) materials.
export const timeUniform = { value: 9999 };
const HIDE_LATER = `
  if (aYear > uYear) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`;

export function makeBuildingDepthMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = timeUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aYear;\nuniform float uYear;')
      .replace('#include <project_vertex>', '#include <project_vertex>' + HIDE_LATER);
  };
  mat.customProgramCacheKey = () => 'building-depth-year-v1';
  return mat;
}

export function makeBuildingMaterial() {
  // Real per-face normals (no derivative tricks) and window coordinates precomputed per vertex
  // as small numbers relative to each wall: stays stable on GPUs with low float precision.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = timeUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWin;\nattribute float aEave;\nvarying vec4 vWin;\nvarying float vEave;\nattribute float aYear;\nuniform float uYear;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWin = aWin;\nvEave = aEave;' + HIDE_LATER);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vWin;\nvarying float vEave;\nuniform float uNight;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float winGlow = 0.0;
        if (vWin.z > 0.5) {
          // windows by building type (pipeline/fenster.py): x along the wall from its start, y above the
          // building's ground, z style, w wall length; vEave = eaves line of this wall above the ground.
          // Axes are spread evenly over each wall with solid corners, rows stop under the eaves, a gable gets
          // at most one attic window in the middle.
          // 1 houses, 2-5 old town (3/5 shop windows below, 4/5 visible half-timbering), 6 large buildings, 7 towers,
          // 8 offices with ribbon windows (one glass band per storey, thin mullions)
          float st = floor(vWin.z + 0.5);
          float L = vWin.w, u = vWin.x, v = vWin.y;
          float old = step(1.5, st) * step(st, 5.5);
          float big = step(5.5, st) * step(st, 6.5);
          float tower = step(6.5, st) * step(st, 7.5);
          float ribbon = step(7.5, st);
          float shop = old * mod(st, 2.0);
          float fw = old * step(3.5, st);
          float fade = 1.0 - smoothstep(300.0, 850.0, length(vViewPosition));
          float S = mix(mix(3.0, 2.8, old), 3.4, big);   // axis spacing
          float M = mix(mix(1.2, 1.0, old), 1.6, big);   // solid corner
          float W = mix(mix(1.15, 0.95, old), 1.4, big); // window width
          float avail = max(L - 2.0 * M, 0.0);
          float n = avail < 0.6 * S ? 1.0 : floor(avail / S + 0.5) + 1.0;
          float k, c, P;
          if (tower > 0.5) {
            W = 0.6;
            n = L < 7.0 ? 1.0 : 2.0;
            k = clamp(floor(u / L * n), 0.0, n - 1.0);
            c = L * (k + 0.5) / n;
            P = L / n;
          } else if (n > 1.5) {
            P = avail / (n - 1.0);
            k = clamp(floor((u - M) / P + 0.5), 0.0, n - 1.0);
            c = M + k * P;
          } else {
            k = 0.0; c = L * 0.5; P = min(L, S);
          }
          float du = u - c;
          float axis = step(abs(du), W * 0.5) * step(W + 0.6, L);
          // storeys: old town 3.6 m ground floor + 3 m, houses 2.9 m, large buildings 3.7 m, towers every 7 m
          float gf = old * (1.0 - step(3.6, v));
          float F = mix(mix(2.9, 3.0, old), 3.7, big);
          float v0 = old * 3.6;
          float fv = mod(v - v0, F);
          float s0 = mix(mix(0.9, 0.8, old), 1.0, big), s1 = mix(mix(2.25, 2.35, old), 2.9, big);
          if (tower > 0.5) { F = 7.0; v0 = 3.5; fv = mod(v - v0, F); s0 = 0.0; s1 = 1.2; }
          float row = floor((v - v0) / F);
          float underEave = step(v - fv + s1, vEave - 0.3) * step(0.0, v - v0);
          float upper = axis * step(s0, fv) * step(fv, s1) * underEave;
          // attic window in a gable: middle axis only, one row above the eaves line
          float attic = (1.0 - big) * (1.0 - tower) * step(5.0, L) * step(abs(c - L * 0.5), L * 0.2 + 0.01)
                      * step(vEave + 0.8, v) * step(v, vEave + 1.8) * step(abs(du), min(W, 0.9) * 0.5);
          float lower = mix(axis * step(1.2, v) * step(v, 2.7),
                            step(abs(du), P * 0.43) * step(0.35, v) * step(v, 2.9) * step(2.0, L), shop);
          lower *= step(3.3, vEave);
          float w = max(mix(upper, lower, gf), attic);
          if (ribbon > 0.5) {
            // storeys of 3.6 m, glass from 0.9 m to 2.8 m over the whole wall but 0.4 m at the corners
            F = 3.6;
            fv = mod(v, F);
            row = floor(v / F);
            float band = step(0.9, fv) * step(fv, 2.8) * step(0.4, u) * step(u, L - 0.4) * step(2.0, L)
                       * step(v - fv + 2.8, vEave - 0.3);
            float mull = step(0.69, abs(mod(u, 1.5) - 0.75));  // 0.12 m frame every 1.5 m
            w = band * (1.0 - mull);
            k = floor(u / 4.5);
          }
          // plinth, and the band above shop windows (old town)
          diffuseColor.rgb *= 1.0 - 0.18 * old * (1.0 - step(0.55, v)) * fade;
          diffuseColor.rgb *= 1.0 - 0.25 * shop * step(3.0, v) * (1.0 - step(3.4, v)) * fade;
          if (fw > 0.5 && gf < 0.5) {
            float fu = du / P + 0.5;
            float a = (du + W * 0.5) / W, b = (fv - 0.15) / 0.6;
            float inBr = step(0.0, a) * step(a, 1.0) * step(0.0, b) * step(b, 1.0);
            float timber = max(max(step(fv, 0.12), step(abs(fv - 0.78), 0.04)),
                               max(step(abs(abs(du) - W * 0.5 - 0.05), 0.05), step(abs(abs(du) - P * 0.5), 0.05)));
            timber = max(timber, inBr * max(step(abs(a - b), 0.09), step(abs(a + b - 1.0), 0.09)));
            timber *= 1.0 - w;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.085, 0.045), clamp(timber, 0.0, 1.0) * fade);
          }
          vec2 id = vec2(k + floor(L * 7.31), row + floor(vEave * 3.7));
          float rnd = fract(sin(id.x * 12.9898 + id.y * 78.233) * 43758.5453);
          float lit = step(0.82, rnd);
          vec3 glass = mix(vec3(0.09, 0.11, 0.14), vec3(0.5, 0.42, 0.25), lit * 0.35 + shop * gf * 0.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, w * fade * 0.7);
          // at night about a quarter of the windows glow (also far away, where the window pattern fades out)
          float on = max(step(0.74, rnd), shop * gf) * uNight * (1.0 - tower * 0.7);
          winGlow = on * mix(0.08 * (1.0 - tower), w * 0.8, fade);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * winGlow * 0.9;`,
      );
    sh.uniforms.uNight = { value: 0 };
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'building-win-v6';
  return mat;
}

// ---------------------------------------------------------------- trees
function makeTreeGeometries() {
  const paint = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(hex);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    return g;
  };
  const trunk = () => paint(new THREE.CylinderGeometry(0.35, 0.5, 3.4, 5).translate(0, 1.2, 0), '#5a4536');
  return {
    conifer: mergeGeometries([
      trunk(),
      paint(new THREE.ConeGeometry(2.8, 6.5, 6).translate(0, 5.6, 0), '#ffffff'),
      paint(new THREE.ConeGeometry(2.0, 5.0, 6).translate(0, 8.4, 0), '#ffffff'),
    ]),
    leafy: mergeGeometries([
      trunk(),
      paint(new THREE.IcosahedronGeometry(3.3, 0).scale(1, 1.08, 1).translate(0, 5.8, 0), '#ffffff'),
    ]),
  };
}
const TREE_COLS = ['#4f7f3a', '#5e8f3f', '#3f6e36', '#6d9a45', '#557f2f', '#7ea54e'].map((h) => new THREE.Color(h));

// once a buffer is on the graphics card, the copy in JS memory is not needed any more
// (nothing reads the city's geometry back; after a lost WebGL context the page reloads, see main.js)
function dropAfterUpload() { this.array = null; }
function releaseArrays(g) {
  for (const a of Object.values(g.attributes)) a.onUpload(dropAfterUpload);
  if (g.index) g.index.onUpload(dropAfterUpload);
}

// heights of the buildings on a grid over one chunk, for keeping the camera out of them (main.js):
// one byte per cell, metres above the grid's base, rounded up; 0 = no building
function roofGrid(P, idx, x0, z0, size, cell) {
  const n = Math.ceil(size / cell);
  const g = new Uint8Array(n * n);
  let ymin = Infinity;
  for (let k = 1; k < P.length; k += 3) if (P[k] < ymin) ymin = P[k];
  if (!isFinite(ymin)) return null;
  const base = Math.floor(ymin * 0.1) - 1;
  const put = (x, z, y) => {
    const c = Math.floor((x - x0) / cell), r = Math.floor((z - z0) / cell);
    if (c < 0 || r < 0 || c >= n || r >= n) return;
    const v = Math.min(255, Math.max(1, Math.ceil(y - base)));
    if (v > g[r * n + c]) g[r * n + c] = v;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = P[a] * 0.1, ay = P[a + 1] * 0.1, az = P[a + 2] * 0.1;
    const bx = P[b] * 0.1, by = P[b + 1] * 0.1, bz = P[b + 2] * 0.1;
    const cx = P[c] * 0.1, cy = P[c + 1] * 0.1, cz = P[c + 2] * 0.1;
    const top = Math.max(ay, by, cy);
    const ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az;
    const det = ux * vz - uz * vx;
    // every corner and the edges count (walls are lines seen from above)
    for (const [px, py, pz, qx, qy, qz] of [[ax, ay, az, bx, by, bz], [bx, by, bz, cx, cy, cz], [cx, cy, cz, ax, ay, az]]) {
      const steps = Math.max(1, Math.ceil(Math.hypot(qx - px, qz - pz) / (cell * 0.5)));
      // a vertical edge (x/z the same at both ends) stands for its top
      const flat = steps === 1 && Math.hypot(qx - px, qz - pz) < 0.01;
      for (let s = 0; s <= steps; s++) put(px + (qx - px) * s / steps, pz + (qz - pz) * s / steps, flat ? Math.max(py, qy) : py + (qy - py) * s / steps);
    }
    if (Math.abs(det) < 1e-6) continue;
    // the inside: cell centres in the triangle, at the height of its plane there
    const c0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / cell)), c1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell));
    const r0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / cell)), r1 = Math.min(n - 1, Math.floor((Math.max(az, bz, cz) - z0) / cell));
    for (let r = r0; r <= r1; r++) {
      const pz = z0 + (r + 0.5) * cell - az;
      for (let cc = c0; cc <= c1; cc++) {
        const px = x0 + (cc + 0.5) * cell - ax;
        const l1 = (px * vz - pz * vx) / det, l2 = (ux * pz - uz * px) / det;
        if (l1 < -0.01 || l2 < -0.01 || l1 + l2 > 1.01) continue;
        const y = Math.min(top, ay + (by - ay) * l1 + (cy - ay) * l2);
        const v = Math.min(255, Math.max(1, Math.ceil(y - base)));
        if (v > g[r * n + cc]) g[r * n + cc] = v;
      }
    }
  }
  return { g, n, x0, z0, cell, base };
}

// ---------------------------------------------------------------- world
export class World {
  /**
   * opts.handheld: phone or tablet. Ground pictures of the near detail then load at half size while
   * the camera is far out (they cover only a few hundred pixels then) and at full size once it comes
   * close, and fewer detailed chunks are kept around.
   */
  constructor(scene, renderer, meta, base, opts = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.meta = meta;
    this.base = base;
    this.chunks = new Map();
    this.queue = [];
    this.active = 0;
    this.handheld = !!opts.handheld;
    this.q = { near: 1, farTrees: 1 }; // from the quality level (quality.js)
    this.camDist = 1000;
    this.buildingMat = addFloodlight(makeBuildingMaterial());
    this.buildingDepthMat = makeBuildingDepthMaterial();
    this.treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.treeGeo = makeTreeGeometries();
    this.texLoader = new THREE.TextureLoader();
    // palette -> linear colours + window flag
    // (old-town styles 2-5 also carry the building's ground height, see pipeline/altstadt.py)
    this.pal = meta.palette.map(([r, g, b, w, base]) => [srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255), w, base || 0]);
    // the same colours as 16-bit numbers: the colour buffer of the buildings takes half the memory
    this.pal16 = this.pal.map((c) => [Math.round(c[0] * 65535), Math.round(c[1] * 65535), Math.round(c[2] * 65535)]);
    const [E0, N0, E1, N1] = meta.bounds;
    this.size = [E1 - E0, N1 - N0];
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
  }

  /**
   * Load the city chunks, nearest to focus() first (the camera target, asked again for every chunk).
   * Resolves `nearReady` once all chunks within nearR of the start are in: that is enough for the
   * first picture, so the loading screen can go while the rest streams in. The near detail
   * (buildings b_, ground textures g_) waits until then, so it does not slow down the first picture.
   */
  async init(onProgress, focus = () => ({ x: 0, z: 0 }), nearR = Infinity) {
    const { meta, base } = this;
    let nearDone;
    this.nearReady = new Promise((r) => { nearDone = r; });
    this.hold = true;
    this.overview = await this.texLoader.loadAsync(base + 'overview.png');
    this.overview.colorSpace = THREE.SRGBColorSpace;
    this.overview.channel = 1;
    this.overview.anisotropy = this.maxAniso;
    this.overviewMat = addFields(addFloodlight(new THREE.MeshLambertMaterial({ map: this.overview, flatShading: true }), true), timeUniform);
    // the loading bar: the overview picture and the ring around the town count for a fifth, the near chunks for the rest
    onProgress(0.12);
    const ring = await fetchJSON(base + 'ring.json');
    onProgress(0.2);
    this.scene.add(this.makeRing(ring), this.makeBoundaryLine(ring.boundary));

    const keys = Object.keys(meta.chunks);
    const dist = (key, f) => { const [i, j] = key.split('_').map(Number); const c = this.chunkCenter(i, j); return Math.hypot(c.x - f.x, c.z - f.z); };
    const start = focus();
    const near = new Set(keys.filter((k) => dist(k, start) < nearR));
    if (!near.size) near.add(keys.reduce((a, b) => (dist(b, start) < dist(a, start) ? b : a)));
    let nearLeft = near.size;
    const left = new Set(keys);
    const next = () => {
      const f = focus();
      let best = null, bd = Infinity;
      for (const k of left) { const d = dist(k, f) - (near.has(k) ? 1e6 : 0); if (d < bd) { bd = d; best = k; } }
      left.delete(best);
      return best;
    };
    const load = async (key) => {
      const [i, j] = key.split('_').map(Number);
      const data = await loadChunk('c', base + `chunks/c_${key}.json`);
      this.addChunk(key, i, j, data);
      if (near.has(key)) {
        onProgress(0.2 + 0.8 * (near.size - --nearLeft) / near.size);
        if (!nearLeft) { this.hold = false; this.pump(); nearDone(); }
      }
    };
    // a few parallel requests
    const run = async () => { while (left.size) await load(next()); };
    await Promise.all([run(), run(), run(), run(), run(), run()]);
  }

  /** is the chunk at scene x/z part of the city but not loaded yet? */
  pending(x, z) {
    const { meta } = this;
    const [E0, N0] = meta.bounds;
    const [OX, OY] = meta.origin;
    const i = Math.floor((x + OX - E0) / meta.chunk), j = Math.floor((OY - z - N0) / meta.chunk);
    const key = `${i}_${j}`;
    return !!meta.chunks[key] && !this.chunks.has(key);
  }

  /** terrain height (scene y) at scene x/z inside the city chunks, or null outside */
  heightAt(x, z) {
    const { meta } = this;
    const [E0, N0] = meta.bounds;
    const [OX, OY] = meta.origin;
    const e = x + OX, n = OY - z;
    const i = Math.floor((e - E0) / meta.chunk), j = Math.floor((n - N0) / meta.chunk);
    const ch = this.chunks.get(`${i}_${j}`);
    if (!ch) return null;
    const nv = meta.chunk / meta.step + 1;
    const fc = (e - (E0 + i * meta.chunk)) / meta.step;
    const fr = (N0 + (j + 1) * meta.chunk - n) / meta.step;
    const c = Math.min(nv - 2, Math.floor(fc)), r = Math.min(nv - 2, Math.floor(fr));
    const tx = fc - c, ty = fr - r, h = ch.data.h;
    const a = h[r * nv + c], b = h[r * nv + c + 1], d = h[(r + 1) * nv + c], f = h[(r + 1) * nv + c + 1];
    // same triangles as terrainGeometry (near mesh), so markers sit exactly on the ground
    let v;
    if ((r + c) % 2) v = tx + ty <= 1 ? a + (b - a) * tx + (d - a) * ty : f + (d - f) * (1 - tx) + (b - f) * (1 - ty);
    else v = ty >= tx ? a + (d - a) * ty + (f - d) * tx : a + (b - a) * tx + (f - b) * ty;
    return v * 0.1;
  }

  roofGridFor(ch, d, cell) {
    const [E0, N0] = this.meta.bounds;
    const [OX, OY] = this.meta.origin;
    const c = this.meta.chunk;
    return roofGrid(d.p, d.i, E0 + ch.i * c - OX, OY - (N0 + (ch.j + 1) * c), c, cell);
  }

  /**
   * highest building (scene y) within r metres of scene x/z, -Infinity where there is none.
   * Uses the buildings that are drawn there: the detailed ones near the camera, else the simple ones.
   */
  roofAt(x, z, r = 0) {
    const { meta } = this;
    const [E0, N0] = meta.bounds;
    const [OX, OY] = meta.origin;
    let top = -Infinity;
    for (const [dx, dz] of r ? [[0, 0], [-r, -r], [r, -r], [-r, r], [r, r]] : [[0, 0]]) {
      const e = x + dx + OX, n = OY - z - dz;
      const ch = this.chunks.get(`${Math.floor((e - E0) / meta.chunk)}_${Math.floor((n - N0) / meta.chunk)}`);
      if (!ch) continue;
      const R = ch.lod0 && ch.lod0.visible && ch.roof0 ? ch.roof0 : ch.roof1;
      if (!R) continue;
      // all cells of the square around x/z that fall into this chunk
      const c0 = Math.max(0, Math.floor((x - r - R.x0) / R.cell)), c1 = Math.min(R.n - 1, Math.floor((x + r - R.x0) / R.cell));
      const r0 = Math.max(0, Math.floor((z - r - R.z0) / R.cell)), r1 = Math.min(R.n - 1, Math.floor((z + r - R.z0) / R.cell));
      for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
        const v = R.g[rr * R.n + cc];
        if (v && R.base + v > top) top = R.base + v;
      }
    }
    return top;
  }

  chunkCenter(i, j) {
    const [E0, N0] = this.meta.bounds;
    const [OX, OY] = this.meta.origin;
    const c = this.meta.chunk;
    return new THREE.Vector3(E0 + (i + 0.5) * c - OX, 0, -(N0 + (j + 0.5) * c - OY));
  }

  addChunk(key, i, j, data) {
    // only the heights stay with the chunk (ground lookups, near terrain); the rest becomes meshes
    const ch = { key, i, j, data: { h: data.h }, center: this.chunkCenter(i, j), near: false, lod0: null, lod0State: 'none', tex: null, texState: 'none', texSize: 0, gen: 0, farFor: 0 };
    ch.cells = decodeRLE(data.m, (this.meta.chunk / this.meta.step) ** 2);
    const h = data.h;
    let ymax = 0;
    for (let k = 0; k < h.length; k++) if (h[k] > ymax) ymax = h[k];
    ch.center.y = ymax * 0.05;
    ch.terrainFar = new THREE.Mesh(this.terrainGeometry(ch, 2), this.overviewMat);
    ch.terrainFar.receiveShadow = true;
    this.scene.add(ch.terrainFar);
    if (data.b) {
      ch.lod1 = this.buildingMesh(data.b);
      ch.roof1 = this.roofGridFor(ch, data.b, 4);
      this.scene.add(ch.lod1);
    }
    ch.trees = this.treeMeshes(data.t);
    ch.trees.forEach((m) => this.scene.add(m));
    this.setTreeDensity(ch, 0.25);
    this.chunks.set(key, ch);
  }

  // terrain mesh for one chunk; s = cells per quad (1 = 10 m, 2 = 20 m)
  terrainGeometry(ch, s) {
    const { meta } = this;
    const n = meta.chunk / meta.step; // cells per side
    const nv = n + 1;
    const [E0, N0] = meta.bounds;
    const [OX, OY] = meta.origin;
    const [RE0, RN0, RE1, RN1] = meta.outer;
    const RW = RE1 - RE0, RH = RN1 - RN0;
    const e0 = E0 + ch.i * meta.chunk;
    const nTop = N0 + (ch.j + 1) * meta.chunk;
    const h = ch.data.h;
    const pos = [], uv = [], uv1 = [], idx = [];
    const vmap = new Map();
    const vert = (r, c, drop = 0) => {
      const k = (r * nv + c) * 2 + (drop ? 1 : 0);
      let id = vmap.get(k);
      if (id !== undefined) return id;
      id = pos.length / 3;
      const e = e0 + c * meta.step;
      const nn = nTop - r * meta.step;
      pos.push(e - OX, h[r * nv + c] * 0.1 - drop, -(nn - OY));
      uv.push(c / n, r / n); // ground pictures are uploaded top row first (flipY off, see loadTexture)
      uv1.push((e - RE0) / RW, (nn - RN0) / RH);
      vmap.set(k, id);
      return id;
    };
    const inside = (r0, c0) => {
      for (let r = r0; r < Math.min(r0 + s, n); r++)
        for (let c = c0; c < Math.min(c0 + s, n); c++) if (ch.cells[r * n + c]) return true;
      return false;
    };
    const blocks = n / s;
    const inc = new Uint8Array(blocks * blocks);
    for (let br = 0; br < blocks; br++)
      for (let bc = 0; bc < blocks; bc++) inc[br * blocks + bc] = inside(br * s, bc * s) ? 1 : 0;
    for (let br = 0; br < blocks; br++) {
      for (let bc = 0; bc < blocks; bc++) {
        if (!inc[br * blocks + bc]) continue;
        const r = br * s, c = bc * s;
        const a = vert(r, c), b = vert(r, c + s), d = vert(r + s, c), e = vert(r + s, c + s);
        if ((br + bc) % 2) idx.push(a, d, b, b, d, e);
        else idx.push(a, d, e, a, e, b);
        // short skirts on chunk borders hide cracks between LODs
        const edges = [];
        if (br === 0) edges.push([r, c + s, r, c]);
        if (br === blocks - 1) edges.push([r + s, c, r + s, c + s]);
        if (bc === 0) edges.push([r, c, r + s, c]);
        if (bc === blocks - 1) edges.push([r + s, c + s, r, c + s]);
        for (const [r1, c1, r2, c2] of edges) {
          const p = vert(r1, c1), q = vert(r2, c2), pd = vert(r1, c1, 4), qd = vert(r2, c2, 4);
          idx.push(p, pd, q, q, pd, qd);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    releaseArrays(g);
    return g;
  }

  // surrounding land: coarse terrain, desaturated like a map and fading into the sky at its edge
  makeRing(r) {
    const { meta } = this;
    const [OX, OY] = meta.origin;
    const [RE0, RN0, RE1, RN1] = meta.outer;
    const RW = RE1 - RE0, RH = RN1 - RN0;
    const cells = decodeRLE(r.m, (r.w - 1) * (r.h - 1));
    const pos = [], uv1 = [], out = [], idx = [];
    const vmap = new Int32Array(r.w * r.h).fill(-1);
    const vert = (j, i) => {
      const k = j * r.w + i;
      if (vmap[k] >= 0) return vmap[k];
      const e = r.e0 + i * r.step, n = r.n1 - j * r.step;
      vmap[k] = pos.length / 3;
      pos.push(e - OX, r.hm[k] * 0.1, -(n - OY));
      uv1.push((e - RE0) / RW, (n - RN0) / RH);
      out.push(r.d[k] / 250);
      return vmap[k];
    };
    for (let j = 0; j < r.h - 1; j++) {
      for (let i = 0; i < r.w - 1; i++) {
        if (!cells[j * (r.w - 1) + i]) continue;
        const a = vert(j, i), b = vert(j, i + 1), c = vert(j + 1, i), d = vert(j + 1, i + 1);
        if ((i + j) % 2) idx.push(a, c, b, b, c, d);
        else idx.push(a, c, d, a, d, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mat = new THREE.MeshLambertMaterial({ map: this.overview, flatShading: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aOut;\nvarying float vOut;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvOut = aOut;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vOut;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // muted, lighter "map" colours outside the city
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * 0.75 + 0.22, 0.55 * smoothstep(0.0, 0.04, vOut));`,
        )
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
          #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(0.3, 0.97, vOut));
          #endif`,
        );
    };
    mat.customProgramCacheKey = () => 'ring-v1';
    addFields(mat, timeUniform);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // dashed line along the city boundary
  makeBoundaryLine(b) {
    const pts = [];
    for (let k = 0; k < b.length; k += 3) pts.push(new THREE.Vector3(b[k] * 0.1, b[k + 2] * 0.1, b[k + 1] * 0.1));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#fbf6ec', dashSize: 18, gapSize: 12, transparent: true, opacity: 0.85 }));
    line.computeLineDistances();
    return line;
  }

  buildingMesh(d) {
    // expand to one vertex per triangle corner: flat normals and per-wall window coordinates
    const idx = d.i;
    const nt = idx.length / 3;
    const pos = new Float32Array(nt * 9);
    const nrm = new Int8Array(nt * 9); // normalised: -127..127 stands for -1..1
    const col = new Uint16Array(nt * 9); // normalised: 0..65535 stands for 0..1 (linear colour)
    const win = new Float32Array(nt * 12);
    const eave = new Float32Array(nt * 3);
    const year = new Float32Array(nt * 3);
    const Y = d.y;
    const P = d.p;
    const nv = P.length / 3;
    // walls with windows: triangles that share a vertex and face the same way belong to one wall (the
    // tiles share vertices within a building); per wall the shader needs its length and eaves line
    const tn = new Float32Array(nt * 2); // horizontal unit normal per wall triangle
    const isWall = new Uint8Array(nt);
    const parent = new Int32Array(nt);
    const find = (t) => { while (parent[t] !== t) { parent[t] = parent[parent[t]]; t = parent[t]; } return t; };
    const own1 = new Int32Array(nv).fill(-1), own2 = new Int32Array(nv).fill(-1);
    for (let t = 0; t < nt; t++) {
      parent[t] = t;
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      const pc = this.pal[d.c[a]];
      if (!pc[3]) continue;
      const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2];
      const fx = P[c * 3] - P[a * 3], fy = P[c * 3 + 1] - P[a * 3 + 1], fz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const ln = Math.hypot(nx, ny, nz) || 1;
      if (Math.abs(ny / ln) >= 0.3) continue;
      const hl = Math.hypot(nx, nz) || 1;
      tn[t * 2] = nx / hl; tn[t * 2 + 1] = nz / hl;
      isWall[t] = 1;
      for (const vi of [a, b, c]) {
        for (const own of [own1, own2]) {
          const o = own[vi];
          if (o < 0) { own[vi] = t; break; }
          if (tn[o * 2] * tn[t * 2] + tn[o * 2 + 1] * tn[t * 2 + 1] > 0.995) {
            const ra = find(o), rb = find(t);
            if (ra !== rb) parent[rb] = ra;
            break;
          }
        }
      }
    }
    // per wall: along-axis extent, then the top at both ends (the lower one is the eaves line)
    const wall = new Map(); // root -> [tx, tz, umin, umax, top at the start, top at the end, top]
    const uOf = (w, vi) => (P[vi * 3] * w[0] + P[vi * 3 + 2] * w[1]) * 0.1;
    for (let t = 0; t < nt; t++) {
      if (!isWall[t]) continue;
      const r = find(t);
      let w = wall.get(r);
      if (!w) { w = [-tn[r * 2 + 1], tn[r * 2], Infinity, -Infinity, -Infinity, -Infinity, -Infinity]; wall.set(r, w); }
      for (let k = 0; k < 3; k++) {
        const vi = idx[t * 3 + k];
        const u = uOf(w, vi);
        if (u < w[2]) w[2] = u;
        if (u > w[3]) w[3] = u;
        if (P[vi * 3 + 1] * 0.1 > w[6]) w[6] = P[vi * 3 + 1] * 0.1;
      }
    }
    for (let t = 0; t < nt; t++) {
      if (!isWall[t]) continue;
      const w = wall.get(find(t));
      const tol = 0.3 + 0.05 * (w[3] - w[2]);
      for (let k = 0; k < 3; k++) {
        const vi = idx[t * 3 + k];
        const u = uOf(w, vi), y = P[vi * 3 + 1] * 0.1;
        if (u <= w[2] + tol && y > w[4]) w[4] = y;
        if (u >= w[3] - tol && y > w[5]) w[5] = y;
      }
    }
    for (let t = 0; t < nt; t++) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      const ax = P[a * 3] * 0.1, ay = P[a * 3 + 1] * 0.1, az = P[a * 3 + 2] * 0.1;
      const bx = P[b * 3] * 0.1, by = P[b * 3 + 1] * 0.1, bz = P[b * 3 + 2] * 0.1;
      const cx = P[c * 3] * 0.1, cy = P[c * 3 + 1] * 0.1, cz = P[c * 3 + 2] * 0.1;
      let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const ln = Math.hypot(nx, ny, nz) || 1;
      nx /= ln; ny /= ln; nz /= ln;
      const pc = this.pal[d.c[a]], p16 = this.pal16[d.c[a]];
      const o = t * 9;
      pos.set([ax, ay, az, bx, by, bz, cx, cy, cz], o);
      if (Y) year.fill(Y[a], t * 3, t * 3 + 3);
      const qx = Math.round(nx * 127), qy = Math.round(ny * 127), qz = Math.round(nz * 127);
      for (let k = 0; k < 3; k++) {
        nrm[o + k * 3] = qx; nrm[o + k * 3 + 1] = qy; nrm[o + k * 3 + 2] = qz;
        col[o + k * 3] = p16[0]; col[o + k * 3 + 1] = p16[1]; col[o + k * 3 + 2] = p16[2];
      }
      if (isWall[t]) {
        // u along the wall from its start, v above the building's ground (palette), style, wall length
        const w = wall.get(find(t));
        const L = w[3] - w[2], base = pc[4], st = pc[3];
        // gable (both ends lower than the top): the eaves line is the lower end; a stepped or sloping
        // top that reaches its highest point at one end counts as a full-height wall
        const ev = (Math.max(w[4], w[5]) > w[6] - 0.3 ? w[6] : Math.min(w[4], w[5])) - base;
        const q = t * 12;
        win.set([uOf(w, a) - w[2], ay - base, st, L, uOf(w, b) - w[2], by - base, st, L, uOf(w, c) - w[2], cy - base, st, L], q);
        eave.fill(ev, t * 3, t * 3 + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    g.setAttribute('aWin', new THREE.BufferAttribute(win, 4));
    g.setAttribute('aEave', new THREE.BufferAttribute(eave, 1));
    g.setAttribute('aYear', new THREE.BufferAttribute(year, 1));
    g.computeBoundingSphere();
    releaseArrays(g);
    const mesh = new THREE.Mesh(g, this.buildingMat);
    mesh.customDepthMaterial = this.buildingDepthMat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  treeMeshes(raw) {
    if (!raw || !raw.length) return [];
    const n = raw.length / 4;
    const groups = { conifer: [], leafy: [] };
    for (let k = 0; k < n; k++) {
      const h = Math.sin(k * 12.9898 + raw[k * 4] * 0.078233) * 43758.5453;
      // a negative scale marks the trees on the Marktplatz and Albertsplatz: always leafy
      (raw[k * 4 + 3] > 0 && h - Math.floor(h) < 0.35 ? groups.conifer : groups.leafy).push(k);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const out = [];
    for (const [kind, list] of Object.entries(groups)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(this.treeGeo[kind], this.treeMat, list.length);
      list.forEach((k, idx) => {
        const sc = Math.abs(raw[k * 4 + 3]) * 0.01;
        p.set(raw[k * 4] * 0.1, raw[k * 4 + 1] * 0.1 - 0.6, raw[k * 4 + 2] * 0.1);
        q.setFromAxisAngle(up, (k * 2.399) % (Math.PI * 2));
        s.set(sc, sc * (0.9 + ((k * 7) % 5) * 0.06), sc);
        im.setMatrixAt(idx, m4.compose(p, q, s));
        im.setColorAt(idx, TREE_COLS[(k * 31 + idx) % TREE_COLS.length]);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.userData.total = list.length;
      out.push(im);
    }
    return out;
  }

  setTreeDensity(ch, f) {
    // tree order is shuffled in the pipeline, so any prefix is an even sample
    for (const im of ch.trees) im.count = Math.max(0, Math.round(im.userData.total * f));
  }

  // ---------------------------------------------------------------- streaming
  // Near the view target each chunk gets its detail: buildings with roofs and windows (b_) and the ground
  // picture at full resolution (g_). Detail that has been far away for a while is given back, so a long
  // flight across the city does not pile up hundreds of megabytes on the graphics card (this is what made
  // phones drop the page when switching apps). It comes back from the browser's data cache when needed.
  update(target, camDist, dt = 0.3) {
    this.camDist = camDist;
    const near = THREE.MathUtils.clamp(camDist * 1.05, 950, 2000) * this.q.near;
    const keep = near * 1.4 + 400; // beyond this, detail is given back after a while
    const texSize = this.texSizeFor(camDist);
    const want = [];
    let nearCount = 0;
    const holding = [];
    for (const ch of this.chunks.values()) {
      const d = Math.hypot(ch.center.x - target.x, ch.center.z - target.z);
      ch.dist = d;
      const isNear = d < near;
      if (isNear) nearCount++;
      if (isNear !== ch.near) {
        ch.near = isNear;
        this.applyLOD(ch);
      }
      if (isNear && ch.lod0State === 'none' && this.meta.chunks[ch.key].b0) want.push([d, ch, 'lod0']);
      // the ground picture: missing, or (phones, after zooming in) only there at half size
      if (isNear && (ch.texState === 'none' || (ch.texState === 'ready' && ch.texSize && (!texSize || texSize > ch.texSize)))) want.push([d, ch, 'tex']);
      if (!isNear && this.hasDetail(ch)) {
        holding.push(ch);
        ch.farFor = d > keep ? ch.farFor + dt : 0;
        if (ch.farFor > 20) this.dropDetail(ch);
      }
    }
    // a budget for detail outside the near circle: the farthest goes first
    const budget = nearCount + (this.handheld ? 2 : 8);
    let held = nearCount + holding.length;
    if (held > budget) {
      holding.sort((x, y) => y.dist - x.dist);
      for (const ch of holding) { if (held <= budget) break; if (this.hasDetail(ch)) { this.dropDetail(ch); held--; } }
    }
    want.sort((x, y) => x[0] - y[0]);
    this.queue = want;
    this.pump();
  }

  /** edge length for ground pictures (0 = as delivered, 2000 px): phones far out use half */
  texSizeFor(camDist) {
    return this.handheld && camDist > 900 ? 1024 : 0;
  }

  hasDetail(ch) {
    return !!(ch.lod0 || ch.terrainNear || ch.lod0State === 'loading' || ch.texState === 'loading');
  }

  /** give the chunk's detail back (buildings b_, near terrain and its picture); the simple version stays */
  dropDetail(ch) {
    ch.gen++; // answers still on the way for this chunk are thrown away
    if (ch.lod0) { this.scene.remove(ch.lod0); ch.lod0.geometry.dispose(); ch.lod0 = null; }
    ch.roof0 = null;
    if (ch.terrainNear) {
      this.scene.remove(ch.terrainNear);
      ch.terrainNear.geometry.dispose();
      ch.nearMat.dispose();
      ch.tex.dispose();
      ch.terrainNear = ch.nearMat = ch.tex = null;
    }
    ch.lod0State = 'none';
    ch.texState = 'none';
    ch.texSize = 0;
    ch.farFor = 0;
    this.applyLOD(ch);
  }

  /** the page went to the background: keep only the detail around the view (less memory, so the
   *  phone is less likely to drop the page while another app is open) */
  trim() {
    for (const ch of this.chunks.values()) if (!ch.near && this.hasDetail(ch)) this.dropDetail(ch);
  }

  setQuality(q) {
    this.q = q;
    for (const ch of this.chunks.values()) this.applyLOD(ch);
  }

  /** a ground picture as a texture: decoded (and on phones scaled) in the loader worker */
  async loadTexture(url, size) {
    let img;
    try {
      img = await loadChunk('img', url, size ? { size } : {});
    } catch (e) {
      // no createImageBitmap: the classic way (decoded on the main thread when uploaded)
      const tex = await this.texLoader.loadAsync(url);
      tex.flipY = false;
      return tex;
    }
    const tex = new THREE.Texture(img);
    tex.flipY = false; // an ImageBitmap is uploaded as it is; the near terrain's uv counts from the top
    tex.needsUpdate = true;
    // the decoded picture lives on the graphics card now: free the copy in memory
    tex.onUpdate = () => { if (img.close) img.close(); };
    return tex;
  }

  pump() {
    if (this.hold) return; // the city chunks around the start come first
    while (this.active < 4 && this.queue.length) {
      const [, ch, what] = this.queue.shift();
      const gen = ch.gen;
      if (what === 'lod0') {
        if (ch.lod0State !== 'none') continue;
        ch.lod0State = 'loading';
        this.active++;
        loadChunk('b', this.base + `chunks/b_${ch.key}.json`)
          .then((d) => {
            if (ch.gen !== gen) return;
            ch.lod0 = this.buildingMesh(d);
            ch.roof0 = this.roofGridFor(ch, d, 2);
            ch.lod0State = 'ready';
            this.scene.add(ch.lod0);
            this.applyLOD(ch);
          })
          .catch((e) => { console.warn(e); if (ch.gen === gen) ch.lod0State = 'none'; })
          .finally(() => { this.active--; this.pump(); });
      } else {
        if (ch.texState === 'loading') continue;
        const size = this.texSizeFor(this.camDist);
        if (ch.texState === 'ready' && !(ch.texSize && (!size || size > ch.texSize))) continue;
        const had = ch.texState;
        ch.texState = 'loading';
        this.active++;
        this.loadTexture(this.base + `chunks/g_${ch.key}.png`, size)
          .then((tex) => {
            if (ch.gen !== gen) { tex.dispose(); return; }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = this.maxAniso;
            if (ch.terrainNear) {
              // a sharper picture for a chunk that already has one: swap it in place
              const old = ch.tex;
              ch.nearMat.map = tex;
              ch.nearMat.needsUpdate = true;
              old.dispose();
            } else {
              ch.nearMat = addFields(addFloodlight(new THREE.MeshLambertMaterial({ map: tex, flatShading: true }), true), timeUniform);
              ch.terrainNear = new THREE.Mesh(this.terrainGeometry(ch, 1), ch.nearMat);
              ch.terrainNear.receiveShadow = true;
              this.scene.add(ch.terrainNear);
            }
            ch.tex = tex;
            ch.texSize = size;
            ch.texState = 'ready';
            this.applyLOD(ch);
          })
          .catch((e) => { console.warn(e); if (ch.gen === gen) ch.texState = had === 'ready' && ch.tex ? 'ready' : 'none'; })
          .finally(() => { this.active--; this.pump(); });
      }
    }
  }

  applyLOD(ch) {
    const near = ch.near;
    const hasNearTerrain = near && ch.terrainNear;
    ch.terrainFar.visible = !hasNearTerrain;
    if (ch.terrainNear) ch.terrainNear.visible = !!hasNearTerrain;
    const hasLod0 = near && ch.lod0;
    if (ch.lod1) ch.lod1.visible = !hasLod0;
    if (ch.lod0) ch.lod0.visible = !!hasLod0;
    this.setTreeDensity(ch, near ? 1 : 0.25 * this.q.farTrees);
  }

  get busy() {
    return this.active > 0 || this.queue.length > 0;
  }
}

function decodeRLE(runs, total) {
  const out = new Uint8Array(total);
  let pos = 0, val = 0;
  for (const r of runs) {
    if (val) out.fill(1, pos, pos + r);
    pos += r;
    val ^= 1;
  }
  return out;
}
