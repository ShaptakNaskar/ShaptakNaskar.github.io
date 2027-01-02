// Uniforms and helpers shared by every material in the world.
import * as THREE from 'three';
import { mulberry32 } from '../sim/noise.js';

export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uKeyColor: { value: new THREE.Color() },
  uNight: { value: 0 }, uWet: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, 0.45) },
  uNoise: { value: null }, uSky: { value: null }, uAmbient: { value: new THREE.Color() },
  uCarPos: { value: new THREE.Vector3() }, uCarDir: { value: new THREE.Vector3(0, 0, 1) },
  uGust: { value: 1 }, uClear: { value: 0 }, uOver: { value: 0 }, uFlash: { value: 0 }, uRain: { value: 0 }, uBolt: { value: new THREE.Vector2() }, uLampOn: { value: 0 }, uLampAt: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLampTo: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  uCarSize: { value: new THREE.Vector4(2.2, 0.66, 2.35, 1.1) },
  uHead: { value: 0 }, uTail: { value: 0 }, uCloud: { value: 0.45 }, uHaze: { value: 1 },
};

/** Render space is world space minus a multiple of 1024 m, so tiling
 *  textures stay continuous while floats stay small on long drives. */
/** phase: what a tunnel has left over. Textures lie in render space, so it must keep its remainder when it moves. */
export const origin = { x: 0, z: 0, phase: 0 };
export const ORIGIN_STEP = 1024;

/** Patch a built-in material: { vPars, vMain, vPost, fPars, fMap, fNormal, fRough, fEmissive, fEnd, defines }. */
/** Weak graphics chips get shorter shaders: `#ifdef LITE` in the ground, and no sharp reflections on land. Changing it
 *  needs `needsUpdate` on every material. */
export const LITE = { on: false };
/** Two levels of detail share the changeover: each pixel belongs to one or the other, by the same random pattern, and
 *  the share moves over with distance. Together they always cover everything, so nothing pops and nothing shows through. */
export const MELT = 'float zdGrain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n';
/** Lite reads the shadow map once, already smoothed over four texels by the chip, not at five scattered places. On the
 *  road and the land (`soft`) that shows as steps along the edge of the car's shadow, so there it is still five, but with the
 *  mip level given, which lets Direct3D skip them all where no shadow reaches (see post.js). */
const SHADOWS = THREE.ShaderChunk.shadowmap_pars_fragment;
const ONE_TAP = SHADOWS.replace(/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0[\s\S]*?\) \* 0\.2;/, 'shadow = textureLod( shadowMap, shadowCoord.xyz, 0. );');
const FIVE_TAPS = SHADOWS.replace(/texture\( shadowMap, (vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \)) \)/g, 'textureLod( shadowMap, $1, 0. )');
const DULL = () => THREE.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getIBLRadiance\([^;]*;/, '');
export function patch(material, key, p) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, U, p.uniforms);
    const v = (a, b, after = true) => { if (b) shader.vertexShader = shader.vertexShader.replace(a, after ? `${a}\n${b}` : `${b}\n${a}`); };
    const f = (a, b, after = true) => { if (b) shader.fragmentShader = shader.fragmentShader.replace(a, after ? `${a}\n${b}` : `${b}\n${a}`); };
    v('#include <common>', SAFE_STEP + (p.vPars ?? '')); v('#include <beginnormal_vertex>', p.vNormal); v('#include <begin_vertex>', p.vMain); v('#include <project_vertex>', p.vPost);
    f('#include <common>', SAFE_STEP + COMMON + (p.fPars ?? '')); f('#include <map_fragment>', p.fMap); f('#include <normal_fragment_maps>', p.fNormal);
    f('#include <roughnessmap_fragment>', p.fRough); f('#include <metalnessmap_fragment>', p.fMetal); f('#include <emissivemap_fragment>', p.fEmissive); f('#include <lights_fragment_end>', p.fLight);
    f('#include <opaque_fragment>', p.fEnd);
    shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', (LITE.on && !p.soft) || p.oneTap ? ONE_TAP : FIVE_TAPS);
    if (LITE.on) { shader.fragmentShader = `#define LITE\n${shader.fragmentShader}`; shader.vertexShader = `#define LITE\n${shader.vertexShader}`; if (p.dull) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', DULL()); }
    if (p.replace) for (const [a, b] of p.replace) shader.fragmentShader = shader.fragmentShader.replace(a, b);
  };
  material.customProgramCacheKey = () => (LITE.on ? `${key}-lite` : key);
  return material;
}

// GLSL leaves smoothstep undefined when edge0 > edge1; this version is not.
export const SAFE_STEP = 'float zdStep(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\nvec2 zdStep(vec2 a,vec2 b,vec2 x){vec2 t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n#define smoothstep(a,b,x) zdStep(a,b,x)\n';
export const COMMON = /* glsl */`
uniform float uTime,uNight,uWet,uHead,uTail,uCloud,uHaze,uGust,uOver,uFlash,uRain,uLampOn; uniform vec4 uLampAt[4],uLampTo[4]; uniform vec2 uBolt; uniform vec4 uCarSize; // lamp z, lamp y, tail z, half width
 uniform vec3 uSunDir,uSunColor,uKeyDir,uKeyColor,uAmbient,uCarPos,uCarDir; uniform vec2 uWind; uniform sampler2D uNoise,uSky;
`;

export const SKY_LOOKUP = /* glsl */`
vec2 skyUV(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.x,d.z)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));}
// Overcast is one grey lid, brightest near the horizon; haze and reflections inherit it.
vec3 skyLookup(vec3 d){vec3 s=textureLod(uSky,skyUV(d),0.).rgb;return mix(s,uAmbient*mix(1.05,.60,smoothstep(0.,.75,d.y)),uOver*.95)+vec3(.55,.68,1.)*uFlash*mix(.75,.085,uNight)*smoothstep(.9,-.2,d.y);}
`;

export const FULLSCREEN = 'out vec2 vUv;void main(){vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(vUv*2.-1.,1.,1.);}';

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
export const quad = new THREE.Mesh(tri); const cam = new THREE.Camera(), scene = new THREE.Scene();
quad.frustumCulled = false; scene.add(quad);
export function fullscreen(renderer, material, target, clear = false) {
  quad.material = material; renderer.setRenderTarget(target);
  const auto = renderer.autoClear; renderer.autoClear = clear; renderer.render(scene, cam); renderer.autoClear = auto;
}
export function pass(fragmentShader, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
}

/** Tileable noise: R fbm, G fbm (other seed), B billowy, A white. */
export function makeNoiseTexture(size = 512) {
  const data = new Uint8Array(size * size * 4), random = mulberry32(99);
  const layer = (cells, salt) => { const g = new Float32Array(cells * cells); const r = mulberry32(cells * 31 + salt); for (let i = 0; i < g.length; i++) g[i] = r(); return g; };
  const field = (salt, octaves, base, billow) => {
    const out = new Float32Array(size * size); let amp = 0.5;
    for (let o = 0; o < octaves; o++) {
      const cells = base << o, g = layer(cells, salt + o), k = cells / size;
      for (let y = 0; y < size; y++) {
        const fy = y * k, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * cells, r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < size; x++) {
          const fx = x * k, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
          const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx, v = a + (b - a) * sy;
          out[y * size + x] += (billow ? 1 - Math.abs(v * 2 - 1) : v) * amp;
        }
      }
      amp *= 0.5;
    }
    let lo = Infinity, hi = -Infinity; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
    return out;
  };
  const r = field(1, 6, 4, false), g = field(50, 5, 8, false), b = field(90, 5, 6, true);
  for (let i = 0; i < size * size; i++) { data[i * 4] = r[i] * 255; data[i * 4 + 1] = g[i] * 255; data[i * 4 + 2] = b[i] * 255; data[i * 4 + 3] = random() * 255; }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LITE.on ? 1 : 4; t.needsUpdate = true;
  return t;
}
