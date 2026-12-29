// The inside of a car, for whoever sits in it. A cabin is a handful of shapes in one mesh; what each of them is made of
// (grained plastic, woven cloth, stitched leather, satin metal, a lit window) travels with it, so all of it is one draw.
// The instruments are a picture on a pane of glass, the same picture the corner of the screen shows from outside.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { createDash, dashSize } from '../ui/dashes.js';
import { BOKAROO } from './cabins/bokaroo.js';
import { BUS } from './cabins/bus.js';
import { HALCYON } from './cabins/halcyon.js';
import { LASLEY } from './cabins/lasley.js';
import { PHOENIX } from './cabins/phoenix.js';
import { RALLY } from './cabins/rally.js';
import { SABA } from './cabins/saba.js';
import { SCRAMBLER } from './cabins/scrambler.js';
import { TIARA } from './cabins/tiara.js';

export const CABINS = { halcyon: HALCYON, tiara: TIARA, phoenix: PHOENIX, saba: SABA, lasley: LASLEY, bokaroo: BOKAROO, rally: RALLY, bus: BUS, scrambler: SCRAMBLER };
/** What things are made of: [colour, roughness, metalness, pattern]. Patterns: 1 grain, 2 cloth, 3 dots, 4 brushed, 5 lit, 6 leather, 7 engine-turned, 8 pleated. */
const V3 = THREE.Vector3;

export function cabinKit() {
  const parts = [], k = { parts, shade: 1,
    put(g, [c, rough, metal = 0, kind = 0], ao = 1) { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, col = new Float32Array(n * 3), mat = new Float32Array(n * 4); for (let i = 0; i < n; i++) { col.set(c, i * 3); mat.set([rough, metal, kind, ao * k.shade], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); parts.push(g); return g; },
    /** A box with soft edges; turn: [x, y, z] in radians. */
    box(w, h, d, x, y, z, m, { r = 0.006, turn, ao } = {}) { const g = new RoundedBoxGeometry(w, h, d, r > 0.012 ? 3 : r > 0.0035 ? 2 : 1, Math.min(r, w / 2.05, h / 2.05, d / 2.05)); if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]); return k.put(g.translate(x, y, z), m, ao); },
    /** A rod from a to b, round or flat. */
    rod(a, b, r, m, { flat = 1, n = 12, ao } = {}) { const A = new V3(...a), B = new V3(...b), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, l, n).scale(1, 1, flat); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B.clone().sub(A).normalize())); A.add(B).multiplyScalar(0.5); return k.put(g.translate(A.x, A.y, A.z), m, ao); },
    /** Turned on a lathe about an axis that points at the driver (-z), leaning by `lean`. */
    turned(pts, x, y, z, m, { lean = 0, n = 24, ao } = {}) { return k.put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).rotateX(-Math.PI / 2 + lean).translate(x, y, z), m, ao); },
    /** A profile of [z, y] points, smoothed, drawn out along x; bow: how much further forward the ends are. */
    sweep(pts, x0, x1, m, { n = 28, bow = 0, fine = 44, ao } = {}) {
      const curve = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new V3(0, y, z)), false, 'centripetal'), row = curve.getPoints(fine), P = [], I = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; for (const p of row) P.push(x, p.y, p.z + bow * x * x); }
      const w = row.length; for (let i = 0; i < n; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j, b = a + w; I.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return k.put(g, m, ao);
    },
    /** A frame: a rounded opening in a rounded block, drawn out along z. */
    frame([w, h, r], [iw, ih, ir, up = 0], depth, x, y, z, m, { ao, bevel = 0.005 } = {}) {
      if (Math.abs(up) + ih / 2 + bevel * 2 >= h / 2 || iw / 2 + bevel * 2 >= w / 2) throw new Error('cabin: the opening of a frame must lie inside it, or it is filled in');
      const round = (s, w, h, r, y = 0) => { const a = w / 2, b = h / 2; s.moveTo(-a + r, y - b); s.lineTo(a - r, y - b); s.quadraticCurveTo(a, y - b, a, y - b + r); s.lineTo(a, y + b - r); s.quadraticCurveTo(a, y + b, a - r, y + b); s.lineTo(-a + r, y + b); s.quadraticCurveTo(-a, y + b, -a, y + b - r); s.lineTo(-a, y - b + r); s.quadraticCurveTo(-a, y - b, -a + r, y - b); return s; };
      const s = round(new THREE.Shape(), w - bevel * 2, h - bevel * 2, r), hole = round(new THREE.Path(), iw + bevel * 2, ih + bevel * 2, ir, up); s.holes.push(hole); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 }); return k.put(g.translate(x, y, z), m, ao);
    },
    /** The leather or metal hood over a cluster: an arch, open below, drawn out along z. */
    arch([w, h], [iw, ih], depth, x, y, z, m, { ao, bevel = 0.004 } = {}) {
      const s = new THREE.Shape(), a = w / 2 - bevel, b = iw / 2 + bevel, H = h - bevel, J = ih + bevel; s.moveTo(-a, 0); s.bezierCurveTo(-a, H * 0.80, -a * 0.66, H, 0, H); s.bezierCurveTo(a * 0.66, H, a, H * 0.80, a, 0); s.lineTo(b, 0); s.bezierCurveTo(b, J * 0.80, b * 0.66, J, 0, J); s.bezierCurveTo(-b * 0.66, J, -b, J * 0.80, -b, 0); s.closePath(); return k.put(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 20 }).translate(x, y, z), m, ao);
    },
    merge() { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); parts.length = 0; return g; },
  }; return k;
}

const PARS = /* glsl */`${HEADLIGHTS} varying vec3 vCol,vAt,vN; varying vec4 vMat; uniform vec3 uGlowAt,uGlow,uRoom; uniform float uGlowTop; float gBump;
  vec2 zdFace(){vec3 n=abs(vN);return n.y>.62?vAt.xz:n.x>.62?vAt.zy:vAt.xy;}
  vec3 zdBump(vec3 N,float h){vec3 p=-vViewPosition,dx=dFdx(p),dy=dFdy(p),a=cross(dy,N),b=cross(N,dx);float d=dot(dx,a);vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(d)*N-g);}`;
/** One material for everything but the glass. */
function cabinMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide });
  return patch(m, 'zd-cabin', { uniforms, vPars: `${V_WORLD} attribute vec3 color; attribute vec4 aMat; varying vec3 vCol,vAt,vN; varying vec4 vMat; uniform mat4 uSeat;`, vPost: `${V_WORLD_POST} vCol=color;vMat=aMat;vec4 zs=uSeat*modelMatrix*vec4(transformed,1.);vAt=zs.xyz;vN=normalize(mat3(uSeat)*mat3(modelMatrix)*normal);`, fPars: PARS,
    fMap: `{vec2 q=zdFace();gBump=0.;vec3 c=vCol;float near=smoothstep(1.3,.35,length(vViewPosition)),A=texture2D(uNoise,q*5.).r,B=texture2D(uNoise,q*13.+.3).g,S=texture2D(uNoise,q*vec2(2.,60.)).r;
      if(vMat.z>.5&&vMat.z<1.5||vMat.z>5.5&&vMat.z<6.5){float g=A*.55+B*.45;gBump=g*.00022*near;c*=.90+.20*g;}
      else if(vMat.z>1.5&&vMat.z<2.5){float t=sin(q.x*1300.)*sin(q.y*1300.);vec2 s=abs(fract(q*24.)-.5);float line=smoothstep(.44,.48,max(s.x,s.y));c*=.92+.08*t*near;c*=1.+.32*line;vec2 r=abs(fract(q*6.)-.5);c=mix(c,vec3(.13,.030,.026),smoothstep(.484,.492,max(r.x,r.y))*.6);}
      else if(vMat.z>2.5&&vMat.z<3.5){vec2 s=fract(q*115.)-.5;c*=1.-.35*smoothstep(.22,.12,length(s))*near;}
      else if(vMat.z>3.5&&vMat.z<4.5){c*=.90+.20*S;}
      else if(vMat.z>6.5&&vMat.z<7.5){vec2 w=q*58.;float row=floor(w.y);w.x+=.5*mod(row,2.);vec2 e=fract(w)-.5;float a=atan(e.y,e.x),s=.5+.5*cos(a*2.+.7);c*=mix(.9,(.55+.75*s)*(1.-.45*smoothstep(.40,.56,length(e))),smoothstep(1.3,.5,length(vViewPosition)));}
      else if(vMat.z>7.5){float s=abs(fract((abs(vN.y)>.62||abs(vN.z)>.62?vAt.x:vAt.z)*26.)-.5);c*=1.-.42*smoothstep(.40,.5,s);gBump=-.0011*smoothstep(.30,.5,s)*near;}
      diffuseColor.rgb=c;}`,
    fNormal: 'if(gBump!=0.)normal=zdBump(normal,gBump);', fRough: 'roughnessFactor=vMat.x;', fMetal: 'metalnessFactor=vMat.y;',
    // Lit from the instruments by night, and by what little a cabin lamp and the sky give.
    fEmissive: '{vec3 d=uGlowAt-vAt;float l=length(d);float f=(.35+.65*max(0.,dot(vN,d/max(l,.001))))/(1.+l*l*95.)*smoothstep(uGlowTop+.02,uGlowTop-.03,vAt.y);totalEmissiveRadiance+=vCol*(uGlow*f+uRoom*(.45+.55*max(0.,vN.y)));if(vMat.z>4.5&&vMat.z<5.5)totalEmissiveRadiance+=vCol*(1.5-.9*uNight);}',
    fLight: `${APPLY_LIGHTS} reflectedLight.indirectDiffuse*=vMat.w*.72;reflectedLight.indirectSpecular*=vMat.w*mix(.55,1.,vMat.y);`, fEnd: 'gl_FragColor.a=0.;' });
}

/** The screens are painted in main memory, so the graphics chip never has to stop for them. */
const SCREEN = { alpha: false, willReadFrequently: true };

/** A flat piece of the instruments' sheet, facing the driver: a disc for a dial, a rectangle for a plate or a screen.
    at: its middle; tilt: how far it leans back toward the eye; uv: [middle x, middle y, radius] or [x, y, w, h] on the sheet. */
function pane({ at: [x, y, z], r, w, h, tilt = 0, uv }, box) {
  const g = r ? new THREE.CircleGeometry(r, 40) : new THREE.PlaneGeometry(w, h ?? w * uv[3] / uv[2]), a = g.attributes.uv, [x0, y0, bw, bh] = r ? [uv[0] - uv[2], uv[1] - uv[2], uv[2] * 2, uv[2] * 2] : uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, (x0 + bw * a.getX(i)) / box.w, (y0 + bh * (1 - a.getY(i))) / box.h); return g.toNonIndexed().rotateY(Math.PI).rotateX(tilt).translate(x, y, z);
}

/** Everything one sees from the seat of this car. body: what it is built into; steer: the group that turns with the wheel, on its mount. */
export function createCabin(id, { body, steer, mount }) {
  const C = CABINS[id], uniforms = { uSeat: { value: new THREE.Matrix4() }, uGlowAt: { value: new V3(...C.screens[0].at) }, uGlowTop: { value: C.hood ?? 9 }, uGlow: { value: new V3() }, uRoom: { value: new V3() } }, material = cabinMaterial(uniforms), root = new THREE.Group(), meshes = []; root.name = 'cabin'; body.add(root);
  const add = (build, parent, name) => { if (!build) return; const k = cabinKit(); build(k); const m = new THREE.Mesh(k.merge(), material); m.name = name; m.receiveShadow = true; m.castShadow = false; parent.add(m); meshes.push(m); };
  add(C.build, root, 'cabin-body'); if (steer) { add(C.wheel, steer, 'cabin-wheel'); add(C.column, mount, 'cabin-column'); } const home = mount?.position.y; // from the seat the wheel stands a little lower, clear of the dials
  const box = dashSize(id, true), W = 1024, k = W / box.w, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = Math.round(box.h * k); const g = canvas.getContext('2d', SCREEN), texture = new THREE.CanvasTexture(canvas), draw = createDash(); texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
  const parts = C.screens.map(s => pane(s, box)), glass = mergeGeometries(parts); parts.forEach(p => p.dispose()); const lit = patch(new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), 'zd-cabin-screen', { // four looks at a sharper copy instead of one at a blurred one; alpha below nought tells post.js to leave the lettering alone
    fMap: '{vec2 u=vMapUv,x=dFdx(u),y=dFdy(u);diffuseColor.rgb=diffuse*.25*(texture2D(map,u+.125*x+.375*y,-1.1).rgb+texture2D(map,u-.125*x-.375*y,-1.1).rgb+texture2D(map,u+.375*x-.125*y,-1.1).rgb+texture2D(map,u-.375*x+.125*y,-1.1).rgb);}', fEnd: 'gl_FragColor.a=-1.;' }), screen = new THREE.Mesh(glass, lit); screen.name = 'cabin-screen'; root.add(screen); meshes.push(screen);
  const [byDay, byNight] = C.level ?? [0.80, 0.62]; let wait = 0, since = 0;
  /** see: what the instruments show { speed, rpm, gear, ... }; seated: someone is looking. */
  function update(dt, seated, see, night) {
    for (const m of meshes) m.visible = seated; root.visible = seated; if (mount) mount.position.y = home - (seated ? C.lower ?? 0 : 0); if (!seated) return; body.updateMatrixWorld(true); uniforms.uSeat.value.copy(body.matrixWorld).invert(); uniforms.uGlow.value.set(...C.glow).multiplyScalar(0.03 + night * 0.42); uniforms.uRoom.value.set(0.055, 0.050, 0.046).multiplyScalar(night * (C.room ?? 1)); lit.color.setScalar(byDay + (byNight - byDay) * night);
    wait -= dt; since += dt; if (wait > 0 || !see) return; wait = see.lite ? 1 / 20 : 1 / 30; g.setTransform(k, 0, 0, k, 0, 0); draw(g, id, see, since, { mph: see.mph, night, k, seat: true }); since = 0; texture.needsUpdate = true;
  }
  return { root, update, dispose() { meshes.forEach(m => { m.geometry.dispose(); m.parent?.remove(m); }); material.dispose(); lit.dispose(); texture.dispose(); body.remove(root); } };
}
