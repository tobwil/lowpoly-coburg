// Floodlights at night: the landmarks, the market square and the Veste are lit in warm light from below,
// as in the real town. No real light sources (each would cost a shadow map and slow every phone down):
// the building and ground shaders add the light themselves, from a short list of "lit places" near the
// view (x, z, footprint radius, ground height, height of the building). Brightest at the foot of the
// wall, fading upwards, with a warm pool on the ground in front. Only at night, and only in the present.
import * as THREE from 'three';

const N = 16; // lit places at a time (nearest to the view; the Veste is always among them)

// shared by every material that takes the light (buildings, near and far ground)
const uniforms = {
  uFlA: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, -1, 0)) }, // x, z, radius, ground y
  uFlB: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, // height, square?, strength, -
  uFlCount: { value: 0 },
  uFlOn: { value: 0 },
};

const GLSL = /* glsl */ `
  #define FL_N ${N}
  uniform vec4 uFlA[FL_N];
  uniform vec4 uFlB[FL_N];
  uniform int uFlCount;
  uniform float uFlOn;
  varying vec3 vFlP;
  // walls: n = world normal; ground: n = (0, 1, 0)
  float floodlight(vec3 p, vec3 n, float ground) {
    float sum = 0.0;
    float wall = 1.0 - smoothstep(0.35, 0.75, abs(n.y));
    for (int i = 0; i < FL_N; i++) {
      if (i >= uFlCount) break;
      vec4 a = uFlA[i];
      vec4 b = uFlB[i];
      vec2 d = p.xz - a.xy;
      float dist = length(d);
      if (dist > a.z + 16.0) continue;
      float hgt = p.y - a.w;
      if (hgt > b.x * 1.2 + 4.0 || hgt < -40.0) continue;
      vec2 dir = dist > 0.5 ? d / dist : vec2(0.0);
      float reach, face;
      if (b.y > 0.5) {
        // a square: the facades around it face inwards, the middle (fountains, statues) is lit all round
        reach = 1.0 - smoothstep(a.z + 2.0, a.z + 14.0, dist);
        face = dist < a.z * 0.45 ? 1.0 : smoothstep(-0.1, 0.5, -dot(n.xz, dir));
      } else {
        // a building: the walls facing outwards, towards the lamps around it
        reach = 1.0 - smoothstep(a.z - 1.0, a.z + 4.0, dist);
        face = dist < 3.0 ? 1.0 : smoothstep(-0.3, 0.3, dot(n.xz, dir));
      }
      if (ground > 0.5) {
        // a pool of light on the ground: around the foot of a building, over the whole of a square
        float pool = b.y > 0.5 ? 1.0 - smoothstep(a.z * 0.55, a.z + 8.0, dist)
                               : (1.0 - smoothstep(a.z - 2.0, a.z + 8.0, dist));
        sum += b.z * pool * (1.0 - smoothstep(6.0, 25.0, abs(hgt))) * 0.3;
      } else {
        float up = mix(1.0, 0.22, sqrt(clamp(hgt / max(b.x, 6.0), 0.0, 1.0)));
        sum += b.z * up * reach * wall * face;
      }
    }
    return min(sum, 1.3);
  }
`;
const WARM = 'vec3(1.0, 0.74, 0.46)';

/** let a Lambert material take the floodlight; ground = true for terrain (no normals needed) */
export function addFloodlight(mat, ground = false) {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlP;' + (ground ? '' : '\nvarying vec3 vFlN;'))
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFlP = (modelMatrix * vec4(transformed, 1.0)).xyz;' + (ground ? '' : '\nvFlN = normalize(mat3(modelMatrix) * objectNormal);'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL + (ground ? '' : '\nvarying vec3 vFlN;'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uFlOn > 0.01 && uFlCount > 0) {
          float fl = floodlight(vFlP, ${ground ? 'vec3(0.0, 1.0, 0.0)' : 'normalize(vFlN)'}, ${ground ? '1.0' : '0.0'});
          totalEmissiveRadiance += diffuseColor.rgb * ${WARM} * fl * uFlOn * 0.85;
        }`);
  };
  mat.customProgramCacheKey = () => prevKey() + (ground ? '|flood-ground-v1' : '|flood-wall-v1');
  mat.needsUpdate = true;
  return mat;
}

/**
 * Which places are lit. Landmarks come with "fit" (circle around the footprint) and "t" (height above the
 * anchor); parks are left dark. Squares light the facades around them.
 */
const SQUARES = { Marktplatz: 18 };
const EXTRA = [
  // Schlossplatz between Ehrenburg, Arkaden and Landestheater (no landmark of its own)
  { name: 'Schlossplatz', x: -345, z: 128, r: 55, y: 52.5, h: 16, square: true, s: 0.75, year: 0 },
];
export class Floodlights {
  constructor() {
    this.places = [];
    this.timer = 0;
  }

  setLandmarks(list) {
    this.places = [];
    for (const lm of list) {
      if (!lm.fit || lm.kind === 'place') continue;
      const [x, z, r] = lm.fit;
      if (r > 160) continue; // parks (Hofgarten): no floodlight
      const square = lm.name in SQUARES;
      this.places.push({ lm, x, z, r: Math.max(r, lm.small ? 4 : 6), y: lm.y, h: square ? SQUARES[lm.name] : Math.max(lm.t || 12, 8),
        square, s: square ? 0.85 : /^Veste/.test(lm.name) ? 1.15 : lm.small ? 0.9 : 1, always: /^Veste/.test(lm.name) });
    }
    this.places.push(...EXTRA);
    this.timer = 0;
  }

  /** night: 0 by day … 1 at night; on: false in past eras (no floodlights back then) */
  update(dt, target, night, on, exists) {
    uniforms.uFlOn.value = on ? night : 0;
    if (!on || night < 0.01) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const list = this.places.filter((p) => !p.lm || exists(p.lm))
      .map((p) => ({ p, d: p.always ? -1 : Math.hypot(p.x - target.x, p.z - target.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, N);
    list.forEach(({ p }, i) => {
      uniforms.uFlA.value[i].set(p.x, p.z, p.r, p.y);
      uniforms.uFlB.value[i].set(p.h, p.square ? 1 : 0, p.s, 0);
    });
    uniforms.uFlCount.value = list.length;
  }
}
