// Ground of the early eras (time slider 1056 and 1331): fields instead of today's streets and estates.
// The ground texture shows the town of today; before 1500 everything outside the settlement of the time
// is painted over with strips of fields (an open-field pattern, not a historical map). Water and forest
// keep their colour. Settlement: 1056 the farmsteads round St. Moriz (a village green), from 1200 the old
// town with its suburbs (three circles round the Ensemble "Altstadt mit Vorstädten").
// Scene coordinates: x = east, z = south (see pipeline/geo.py), metres from the Altstadt origin.
const GLSL = `
if (uYear < 1500.0) {
  vec2 p = vFdP.xz;
  float town = 0.0, green = 0.0;
  if (uYear < 1200.0) green = 1.0 - smoothstep(55.0, 125.0, distance(p, vec2(-440.0, 321.0)));
  else town = max(max(1.0 - smoothstep(250.0, 310.0, distance(p, vec2(-540.0, 250.0))),
                      1.0 - smoothstep(110.0, 170.0, distance(p, vec2(-490.0, -260.0)))),
                  1.0 - smoothstep(60.0, 110.0, distance(p, vec2(-470.0, -430.0))));
  vec3 c = diffuseColor.rgb;
  float water = step(c.r + 0.15, c.b) * step(c.g + 0.08, c.b);
  float forest = step(c.r + 0.015, c.g) * step(c.g, 0.25);
  // blocks of about 230 m, each cut into strips 16-38 m wide, running one way or the other
  vec2 q = vec2(p.x * 0.94 + p.y * 0.34, -p.x * 0.34 + p.y * 0.94);
  vec2 blk = floor(q / 230.0);
  float hb = fract(sin(dot(blk, vec2(41.3, 17.9))) * 24634.63);
  float sw = 16.0 + 22.0 * hb;
  float u = hb < 0.5 ? q.x : q.y;
  float v = hb < 0.5 ? q.y : q.x;
  float strip = floor(u / sw);
  float seg = floor(v / (90.0 + 120.0 * hb));
  float h = fract(sin(dot(blk + vec2(strip * 3.1, seg + strip * 31.0), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 f = h < 0.22 ? vec3(0.79, 0.74, 0.53) : h < 0.42 ? vec3(0.66, 0.71, 0.46) : h < 0.62 ? vec3(0.73, 0.75, 0.51)
         : h < 0.8 ? vec3(0.62, 0.66, 0.44) : vec3(0.71, 0.63, 0.47);
  f *= 1.0 - 0.06 * step(0.94, fract(u / sw));
  f = mix(f, vec3(0.66, 0.69, 0.47), green);
  f = pow(f, vec3(2.2));
  diffuseColor.rgb = mix(c, f, (1.0 - town) * (1.0 - water) * (1.0 - forest));
}
`;

/** Ground material: fields in the early eras. */
export function addFields(mat, yearUniform) {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uYear = yearUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFdP;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFdP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uYear;\nvarying vec3 vFdP;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + GLSL);
  };
  mat.customProgramCacheKey = () => prevKey() + '|fields-v1';
  mat.needsUpdate = true;
  return mat;
}
