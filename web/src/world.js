// Streaming world: terrain, ground textures, buildings (2 LODs) and trees in 1 km chunks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addFloodlight } from './floodlight.js';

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
      .replace('#include <common>', '#include <common>\nattribute vec3 aWin;\nvarying vec3 vWin;\nattribute float aYear;\nuniform float uYear;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWin = aWin;' + HIDE_LATER);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWin;\nuniform float uNight;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float winGlow = 0.0;
        if (vWin.z > 1.5) {
          // old town (pipeline/altstadt.py): 3.6 m ground floor with plinth, 3 m upper floors, narrow tall windows;
          // style 3/5 shop windows below, 4/5 visible half-timbering above
          float st = floor(vWin.z + 0.5);
          float shop = mod(st, 2.0);
          float fw = step(3.5, st);
          float fade = 1.0 - smoothstep(300.0, 850.0, length(vViewPosition));
          float v = vWin.y;
          float fu = fract(vWin.x / 2.6);
          float gf = 1.0 - step(3.6, v);
          float fv = mod(v - 3.6, 3.0);
          float upper = step(0.31, fu) * step(fu, 0.69) * step(0.8, fv) * step(fv, 2.35);
          float lower = mix(step(0.31, fu) * step(fu, 0.69) * step(1.2, v) * step(v, 2.7),
                            step(0.07, fu) * step(fu, 0.93) * step(0.35, v) * step(v, 2.9), shop);
          float w = mix(upper, lower, gf);
          // plinth, and the band above shop windows
          diffuseColor.rgb *= 1.0 - 0.18 * (1.0 - step(0.55, v)) * fade;
          diffuseColor.rgb *= 1.0 - 0.25 * shop * step(3.0, v) * (1.0 - step(3.4, v)) * fade;
          if (fw > 0.5 && gf < 0.5) {
            float a = (fu - 0.31) / 0.38, b = (fv - 0.15) / 0.6;
            float inBr = step(0.0, a) * step(a, 1.0) * step(0.0, b) * step(b, 1.0);
            float timber = max(max(step(fv, 0.12), step(abs(fv - 0.78), 0.04)),
                               max(step(abs(fu - 0.29), 0.018) + step(abs(fu - 0.71), 0.018), step(fu, 0.02) + step(0.98, fu)));
            timber = max(timber, inBr * max(step(abs(a - b), 0.09), step(abs(a + b - 1.0), 0.09)));
            timber *= 1.0 - w;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.085, 0.045), clamp(timber, 0.0, 1.0) * fade);
          }
          vec2 id = vec2(floor(vWin.x / 2.6), floor((v - 3.6) / 3.0));
          float rnd = fract(sin(id.x * 12.9898 + id.y * 78.233) * 43758.5453);
          float lit = step(0.82, rnd);
          vec3 glass = mix(vec3(0.09, 0.11, 0.14), vec3(0.5, 0.42, 0.25), lit * 0.35 + shop * gf * 0.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, w * fade * 0.7);
          float on = max(step(0.74, rnd), shop * gf) * uNight;
          winGlow = on * mix(0.08, w * 0.8, fade);
        } else if (vWin.z > 0.5) {
          vec2 cell = vWin.xy / vec2(3.0, 3.1);
          vec2 f = fract(cell);
          float w = step(0.3, f.x) * step(f.x, 0.7) * step(0.28, f.y) * step(f.y, 0.72);
          float fade = 1.0 - smoothstep(300.0, 850.0, length(vViewPosition));
          vec2 id = floor(cell);
          float rnd = fract(sin(id.x * 12.9898 + id.y * 78.233) * 43758.5453);
          float lit = step(0.82, rnd);
          vec3 glass = mix(vec3(0.09, 0.11, 0.14), vec3(0.5, 0.42, 0.25), lit * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, w * fade * 0.6);
          // at night about half of the windows glow (also far away, where the grid fades out)
          float on = step(0.74, rnd) * uNight;
          winGlow = on * mix(0.08, w * 0.8, fade);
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
  mat.customProgramCacheKey = () => 'building-win-v4';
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

// ---------------------------------------------------------------- world
export class World {
  constructor(scene, renderer, meta, base) {
    this.scene = scene;
    this.renderer = renderer;
    this.meta = meta;
    this.base = base;
    this.chunks = new Map();
    this.queue = [];
    this.active = 0;
    this.buildingMat = addFloodlight(makeBuildingMaterial());
    this.buildingDepthMat = makeBuildingDepthMaterial();
    this.treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.treeGeo = makeTreeGeometries();
    this.texLoader = new THREE.TextureLoader();
    // palette -> linear colours + window flag
    // (old-town styles 2-5 also carry the building's ground height, see pipeline/altstadt.py)
    this.pal = meta.palette.map(([r, g, b, w, base]) => [srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255), w, base || 0]);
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
    this.overviewMat = addFloodlight(new THREE.MeshLambertMaterial({ map: this.overview, flatShading: true }), true);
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
      const data = await fetchJSON(base + `chunks/c_${key}.json`);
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

  chunkCenter(i, j) {
    const [E0, N0] = this.meta.bounds;
    const [OX, OY] = this.meta.origin;
    const c = this.meta.chunk;
    return new THREE.Vector3(E0 + (i + 0.5) * c - OX, 0, -(N0 + (j + 0.5) * c - OY));
  }

  addChunk(key, i, j, data) {
    const ch = { key, i, j, data, center: this.chunkCenter(i, j), near: false, lod0: null, lod0State: 'none', tex: null, texState: 'none' };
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
      uv.push(c / n, 1 - r / n);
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
    const nrm = new Float32Array(nt * 9);
    const col = new Float32Array(nt * 9);
    const win = new Float32Array(nt * 9);
    const year = new Float32Array(nt * 3);
    const Y = d.y;
    const P = d.p;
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
      const pc = this.pal[d.c[a]];
      const o = t * 9;
      pos.set([ax, ay, az, bx, by, bz, cx, cy, cz], o);
      if (Y) year.fill(Y[a], t * 3, t * 3 + 3);
      nrm.set([nx, ny, nz, nx, ny, nz, nx, ny, nz], o);
      for (let k = 0; k < 3; k++) { col[o + k * 3] = pc[0]; col[o + k * 3 + 1] = pc[1]; col[o + k * 3 + 2] = pc[2]; }
      if (pc[3] && Math.abs(ny) < 0.3) {
        // horizontal axis along the wall; coordinates relative to the first corner, phase kept modulo the window grid
        let tx = -nz, tz = nx;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const ua = ax * tx + az * tz;
        if (pc[3] >= 2) {
          // old town: 2.6 m window axes, height measured from the building's ground
          const u0 = ((ua % 2.6) + 2.6) % 2.6;
          const U = (x, z) => x * tx + z * tz - ua + u0;
          const st = pc[3];
          win.set([u0, ay - pc[4], st, U(bx, bz), by - pc[4], st, U(cx, cz), cy - pc[4], st], o);
        } else {
          const u0 = ((ua % 3.0) + 3.0) % 3.0;
          const v0 = (((ay - 0.9) % 3.1) + 3.1) % 3.1;
          const U = (x, z) => x * tx + z * tz - ua + u0;
          win.set([u0, v0, 1, U(bx, bz), by - ay + v0, 1, U(cx, cz), cy - ay + v0, 1], o);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aWin', new THREE.BufferAttribute(win, 3));
    g.setAttribute('aYear', new THREE.BufferAttribute(year, 1));
    g.computeBoundingSphere();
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
      (h - Math.floor(h) < 0.35 ? groups.conifer : groups.leafy).push(k);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const out = [];
    for (const [kind, list] of Object.entries(groups)) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(this.treeGeo[kind], this.treeMat, list.length);
      list.forEach((k, idx) => {
        const sc = raw[k * 4 + 3] * 0.01;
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
  update(target, camDist) {
    const near = THREE.MathUtils.clamp(camDist * 1.05, 950, 2000);
    const want = [];
    for (const ch of this.chunks.values()) {
      const d = Math.hypot(ch.center.x - target.x, ch.center.z - target.z);
      const isNear = d < near;
      if (isNear !== ch.near) {
        ch.near = isNear;
        this.applyLOD(ch);
      }
      if (isNear && ch.lod0State === 'none' && this.meta.chunks[ch.key].b0) want.push([d, ch, 'lod0']);
      if (isNear && ch.texState === 'none') want.push([d, ch, 'tex']);
    }
    want.sort((a, b) => a[0] - b[0]);
    this.queue = want;
    this.pump();
  }

  pump() {
    if (this.hold) return; // the city chunks around the start come first
    while (this.active < 4 && this.queue.length) {
      const [, ch, what] = this.queue.shift();
      if (what === 'lod0') {
        if (ch.lod0State !== 'none') continue;
        ch.lod0State = 'loading';
        this.active++;
        fetchJSON(this.base + `chunks/b_${ch.key}.json`)
          .then((d) => {
            ch.lod0 = this.buildingMesh(d);
            ch.lod0State = 'ready';
            this.scene.add(ch.lod0);
            this.applyLOD(ch);
          })
          .catch((e) => { console.warn(e); ch.lod0State = 'none'; })
          .finally(() => { this.active--; this.pump(); });
      } else {
        if (ch.texState !== 'none') continue;
        ch.texState = 'loading';
        this.active++;
        this.texLoader.loadAsync(this.base + `chunks/g_${ch.key}.png`)
          .then((tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = this.maxAniso;
            ch.tex = tex;
            ch.texState = 'ready';
            ch.nearMat = addFloodlight(new THREE.MeshLambertMaterial({ map: tex, flatShading: true }), true);
            ch.terrainNear = new THREE.Mesh(this.terrainGeometry(ch, 1), ch.nearMat);
            ch.terrainNear.receiveShadow = true;
            this.scene.add(ch.terrainNear);
            this.applyLOD(ch);
          })
          .catch((e) => { console.warn(e); ch.texState = 'none'; })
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
    this.setTreeDensity(ch, near ? 1 : 0.25);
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
