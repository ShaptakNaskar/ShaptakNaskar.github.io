// The coupé: paint, glass, lamps, live instrument screen, moving parts.
import { CABINS, createCabin } from './cabin.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from './shared.js';
import { oneMesh } from './oneMesh.js';
import { HEADLIGHTS, APPLY_LIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { TACH } from '../sim/car.js';
import { HEAD } from './cameraRig.js';
import { clamp, damp } from '../sim/noise.js';

export const PAINTS = [
  { id: 'signal', name: 'Signal Red', a: [0.34, 0.004, 0.003], b: [0.012, 0.012, 0.013], trim: [0.16, 0.012, 0.008], rough: 0.30, metal: 0.35 },
  { id: 'fog', name: 'Sea Fog', a: [0.42, 0.45, 0.46], b: [0.020, 0.021, 0.023], trim: [0.20, 0.075, 0.025], rough: 0.36, metal: 0.72 },
  { id: 'pine', name: 'Pine', a: [0.016, 0.085, 0.052], b: [0.012, 0.013, 0.012], trim: [0.24, 0.13, 0.06], rough: 0.34, metal: 0.62 },
  { id: 'deep', name: 'Deep Water', a: [0.010, 0.055, 0.20], b: [0.012, 0.013, 0.016], trim: [0.30, 0.28, 0.25], rough: 0.32, metal: 0.62 },
  { id: 'sodium', name: 'Sodium', a: [0.80, 0.30, 0.018], b: [0.014, 0.013, 0.012], trim: [0.03, 0.03, 0.032], rough: 0.36, metal: 0.42 },
  { id: 'ink', name: 'Ink', a: [0.012, 0.012, 0.014], b: [0.010, 0.010, 0.011], trim: [0.14, 0.012, 0.010], rough: 0.25, metal: 0.60 },
];
/** More, for a full grid: told apart at a glance from the six above and from each other. */
export const RACE_PAINTS = [
  { id: 'chalk', name: 'Chalk', a: [0.86, 0.84, 0.78], b: [0.016, 0.016, 0.017], trim: [0.20, 0.02, 0.01], rough: 0.38, metal: 0.10 },
  { id: 'plum', name: 'Plum', a: [0.16, 0.018, 0.20], b: [0.013, 0.012, 0.014], trim: [0.30, 0.28, 0.25], rough: 0.32, metal: 0.55 },
  { id: 'shallows', name: 'Shallows', a: [0.05, 0.42, 0.50], b: [0.012, 0.014, 0.015], trim: [0.30, 0.28, 0.25], rough: 0.34, metal: 0.35 },
  { id: 'gorse', name: 'Gorse', a: [0.78, 0.62, 0.02], b: [0.014, 0.014, 0.012], trim: [0.03, 0.03, 0.032], rough: 0.36, metal: 0.20 },
  { id: 'thrift', name: 'Thrift', a: [0.72, 0.12, 0.26], b: [0.014, 0.012, 0.013], trim: [0.30, 0.28, 0.25], rough: 0.36, metal: 0.25 },
  { id: 'rust', name: 'Rust', a: [0.20, 0.050, 0.016], b: [0.013, 0.012, 0.012], trim: [0.24, 0.13, 0.06], rough: 0.40, metal: 0.45 },
];
export const paintOf = id => PAINTS.find(p => p.id === id) ?? RACE_PAINTS.find(p => p.id === id) ?? PAINTS[0];

// The Halcyon's yoke is raked 19.5 degrees back from its column, so it must turn
// about its own plane; spun about the column it wobbles like a dropped coin.
const YOKE = new THREE.Vector3(0, 0.943, 0.333).normalize();
const MASK = 'gl_FragColor.a=0.;'; // the motion-blur pass leaves alpha 0 sharp
const V = { vPars: V_WORLD, vPost: V_WORLD_POST, fPars: HEADLIGHTS };

function dashboard() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false;
  let last = '';
  function draw(kmh, rpm, gear, odo, clock) {
    const revs = clamp(rpm / TACH.redlineRPM, 0, 1.05), key = `${kmh}|${(revs * 60) | 0}|${gear}|${clock}`; if (key === last) return; last = key;
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.textBaseline = 'alphabetic';
    for (let i = 0; i < 60; i++) { const on = i / 60 < revs, hot = i > 51; g.fillStyle = on ? (hot ? '#ff4a24' : '#ffb257') : hot ? '#3a1009' : '#251a10'; g.fillRect(172 + i * 11.4, 56 - Math.sin(i / 59 * Math.PI) * 18, 7.4, 26); }
    g.fillStyle = '#fff1dc'; g.textAlign = 'center'; g.font = "700 118px 'Overpass Variable', sans-serif"; g.fillText(String(kmh), 512, 196);
    g.font = "600 24px 'Overpass Variable', sans-serif"; g.fillStyle = '#c99a68'; g.fillText('km/h', 512, 230);
    g.font = "700 64px 'Overpass Variable', sans-serif"; g.fillStyle = '#ffb257'; g.fillText(gear, 282, 180);
    g.font = "600 26px 'Overpass Variable', sans-serif"; g.fillStyle = '#c99a68'; g.fillText(clock, 742, 150); g.fillText(`${odo.toFixed(1)} km`, 742, 186);
    texture.needsUpdate = true;
  }
  draw(0, 800, 'P', 0, ''); return { texture, draw };
}

const flakes = { ...V, fPars: `${HEADLIGHTS} varying vec2 vFl;`, vPars: `${V_WORLD} varying vec2 vFl;`, vMain: 'vFl=uv;', fNormal: 'vec2 fl=texture2D(uNoise,vFl*vec2(9.)).ag-.5;float fd=distance(cameraPosition,vWp);normal=normalize(normal+vec3(fl*.13*smoothstep(12.,2.,fd),0.));', fLight: APPLY_LIGHTS, fEnd: `gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(3.2));${MASK}` };
/** Metallic paint under clear lacquer. */
export const makePaint = o => patch(new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.025, side: THREE.DoubleSide, ...o }), 'zd-paint', flakes);
/** Tinted glass that keeps its reflections at full strength. */
export const makeGlass = (tint = 0.42) => patch(new THREE.MeshStandardMaterial({ color: 0x020303, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 'zd-glass', {
  ...V, fPars: `${HEADLIGHTS} uniform float uTint;`, uniforms: { uTint: { value: tint } }, fEnd: 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.);gl_FragColor=vec4(min(outgoingLight,vec3(40.))*(.75+fr),clamp(uTint+fr*.5,0.,.96));',
});
/** What a car is covered in after a while off the road. */
export const MUD = new THREE.Color(0.17, 0.115, 0.065);
const AXIS = new THREE.Vector3(0, 0, 1), turned = new THREE.Quaternion(), top = new THREE.Vector3();
/** A car going over turns about its middle, not about the ground between its wheels, and lies on its side as wide as it is. From inside it is not shown. */
export function rollOver(root, p, view) {
  const r = p.tumble; if (!r || view.cockpit) return; root.position.add(top.set(0, 0.6, 0).applyQuaternion(root.quaternion)); root.quaternion.multiply(turned.setFromAxisAngle(AXIS, r)); root.position.sub(top.set(0, 0.6, 0).applyQuaternion(root.quaternion)); root.position.y += 0.42 * Math.abs(Math.sin(r)) + 0.05 * (1 - Math.cos(r));
}
/** Soft contact shadow so a car sits on the road under any light. */
export function makeContact(width, length) {
  const cs = document.createElement('canvas'); cs.width = 64; cs.height = 128; const g = cs.getContext('2d'), im = g.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = Math.max(0, Math.abs(x / 63 - 0.5) * 2 - 0.55) / 0.45, v = Math.max(0, Math.abs(y / 127 - 0.5) * 2 - 0.74) / 0.26, d = clamp(1 - Math.hypot(u, v), 0, 1); im.data[(y * 64 + x) * 4 + 3] = 235 * d * d * (3 - 2 * d); } g.putImageData(im, 0, 0);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cs), color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })); contact.position.y = 0.03; contact.renderOrder = 5; return contact;
}

export function createCarModel(assets) {
  const root = new THREE.Group(), body = new THREE.Group(), dash = dashboard(), std = THREE.MeshStandardMaterial; root.name = 'car'; root.add(body);
  const end = MASK, ao = { aoMap: assets.carAO, aoMapIntensity: 0.95 };
  assets.carAO.channel = 1;
  // UVs are needed even though paint uses no texture map.
  const M = {
    paint1: makePaint({}), paint2: makePaint({ clearcoatRoughness: 0.05 }),
    black: patch(new std({ color: 0x08080a, roughness: 0.5, side: THREE.DoubleSide, ...ao }), 'zd-c1', { ...V, fLight: APPLY_LIGHTS, fEnd: end }),
    trim: patch(new std({ roughness: 0.55, side: THREE.DoubleSide, normalMap: assets.weave, ...ao }), 'zd-c2', { ...V, fEnd: end }),
    mirror: patch(new std({ color: 0xffffff, roughness: 0.02, metalness: 1 }), 'zd-c3', { ...V, fEnd: end }),
    caliper: patch(new std({ color: 0xa31208, roughness: 0.35, metalness: 0.2 }), 'zd-c1', { ...V, fLight: APPLY_LIGHTS, fEnd: end }),
    disc: patch(new std({ color: 0x8f8f92, roughness: 0.32, metalness: 0.95, side: THREE.DoubleSide }), 'zd-c1b', { ...V, fEnd: end }),
    rim: patch(new std({ color: 0x101113, roughness: 0.32, metalness: 0.8 }), 'zd-c1b', { ...V, fEnd: end }),
    rimface: patch(new std({ color: 0xb9bcc0, roughness: 0.14, metalness: 1 }), 'zd-c1b', { ...V, fEnd: end }),
    tyreside: patch(new std({ color: 0x0c0c0d, roughness: 0.72 }), 'zd-c1b', { ...V, fEnd: end }),
    tyretread: patch(new std({ color: 0x0d0d0e, roughness: 0.88, normalMap: assets.tread }), 'zd-c4', { ...V, fEnd: end }),
    headlight: patch(new std({ color: 0x050505, emissive: 0xdcebff, emissiveIntensity: 0, roughness: 0.3 }), 'zd-c1b', { ...V, fEnd: end }),
    brakelight: patch(new std({ color: 0x140202, emissive: 0xff0a05, emissiveIntensity: 0, roughness: 0.25 }), 'zd-c1b', { ...V, fEnd: end }),
    signal: patch(new std({ color: 0x120702, emissive: 0xff7a12, emissiveIntensity: 0, roughness: 0.25 }), 'zd-c1b', { ...V, fEnd: end }),
    dash: patch(new std({ color: 0x030303, emissive: 0xffffff, emissiveMap: dash.texture, emissiveIntensity: 1, roughness: 0.35 }), 'zd-c5', { ...V, fEnd: end }),
    glass: makeGlass(),
  };
  const weave = M.trim.normalMap; weave.repeat.set(200, 400); M.tyretread.normalMap.repeat.set(1, 4);
  M.interior1 = patch(new std({ color: 0x0a0a0b, roughness: 0.7, side: THREE.DoubleSide, ...ao }), 'zd-c1', { ...V, fLight: APPLY_LIGHTS, fEnd: end }); M.interior2 = M.interior1; M.mat = M.interior1;
  M.mech = M.black; M.hardware = patch(new std({ color: 0x8a8c90, roughness: 0.4, metalness: 0.9 }), 'zd-c1b', { ...V, fEnd: end });

  const steer = Object.assign(new THREE.Group(), { name: 'steering' }), hubs = {}, wheels = [], all = [], add = (parent, geometry, mat, name) => { const m = new THREE.Mesh(geometry, M[mat] ?? M.black); m.name = name; m.castShadow = mat !== 'glass'; m.receiveShadow = mat !== 'glass'; if (mat === 'glass') m.renderOrder = 970; else all.push(m); parent.add(m); return m; };
  const parts = {}; assets.car.scene.updateMatrixWorld(true);
  assets.car.scene.traverse(o => { if (!o.isMesh) return; const [group, mat] = (o.name.includes('__') ? o.name : o.parent.name).split('__'); const src = o.geometry, g = new THREE.BufferGeometry();
    for (const n of Object.keys(src.attributes)) { const a = src.attributes[n], arr = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(n === 'uv2' ? 'uv1' : n, new THREE.BufferAttribute(arr, a.itemSize)); }
    g.setIndex(src.index); g.applyMatrix4(o.matrixWorld); (parts[group] ??= {})[mat] = g; });
  const mounts = assets.car.parser.json.extras?.mounts ?? assets.car.userData.mounts;
  const cabin = []; for (const [mat, g] of Object.entries(parts.body)) { const m = add(body, g, mat, `body-${mat}`); if (['interior1', 'interior2', 'mat', 'trim', 'dash'].includes(mat)) { m.castShadow = false; cabin.push(m); } }
  const steerMount = new THREE.Group(); steerMount.applyMatrix4(new THREE.Matrix4().fromArray(mounts.steer)); steerMount.add(steer); body.add(steerMount); 
  // The round boss turns on the column; everything outside it turns with the yoke.
  const boss = new THREE.Group(); steerMount.add(boss);
  for (const [mat, g] of Object.entries(parts.steer)) { const a = g.attributes.position, inner = [], outer = [], ix = g.index; for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; (t.every(v => Math.hypot(a.getX(v), a.getZ(v)) < 0.076) ? inner : outer).push(...t); }
    for (const [list, home, tag] of [[inner, boss, 'boss'], [outer, steer, 'steer']]) if (list.length) { const part = g.clone(); part.setIndex(list); (parts[tag === 'boss' ? 'bossParts' : 'yokeParts'] ??= {})[mat] = part; add(home, part, mat, `${tag}-${mat}`).castShadow = false; } }
  // Four wheels of six materials would be 24 draw commands. Each material is one mesh instead, whose vertices follow the
  // hub or the spinning wheel they belong to, the way a skin follows its bones.
  const carriers = [], pieces = {}; ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].forEach((id, i) => { const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.fromArray(mounts[id]); hub.add(spin); root.add(hub); hubs[id] = hub; carriers.push(spin, hub);
    for (const [mat, g] of Object.entries(parts[i % 2 ? 'wheel_R' : 'wheel_L'])) (pieces[mat] ??= []).push([g, i * 2]); (pieces.caliper ??= []).push([parts[`caliper_${id}`].caliper, i * 2 + 1]); wheels.push({ hub, spin, y: mounts[id][1], front: i < 2 }); });
  const frame = new THREE.Skeleton(carriers, carriers.map(() => new THREE.Matrix4())), asOne = [];
  for (const [mat, list] of Object.entries(pieces)) {
    const g = mergeGeometries(list.map(([from, n]) => { const c = from.clone(), k = c.attributes.position.count, at = new Uint16Array(k * 4), w = new Float32Array(k * 4); for (let i = 0; i < k; i++) { at[i * 4] = n; w[i * 4] = 1; } c.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); c.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return c; }));
    const m = new THREE.SkinnedMesh(g, M[mat] ?? M.black); m.name = mat === 'caliper' ? 'caliper' : `wheel-${mat}`; m.bind(frame, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = mat === 'tyreside' || mat === 'rimface'; root.add(m); all.push(m); asOne.push(g); // tyre wall and rim make the whole shadow of a wheel
  }

  const contact = makeContact(2.75, 5.3); root.add(contact);

  // Lite draws all of it but the glass as one mesh (oneMesh.js), except from the seat, where other parts come and go.
  const casts = all.map(m => m.castShadow); let one = null, joined = false;
  const join = shape => { if (!one) { one = oneMesh({ shape, parts: all.map((mesh, i) => ({ mesh, casts: casts[i] })), ao: assets.carAO, lit: [M.paint1, M.paint2, M.black, M.caliper, M.interior1], dark: [M.dash] }); one.mesh.visible = false; root.add(one.mesh); } };
  const show = on => { if (on && !one) return; if (on !== joined) { joined = on; one.mesh.visible = on; for (const m of all) { m.visible = !on; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = !on; } root.traverse(o => { if (o.name === 'shadow') o.castShadow = !on; }); } };
  const lamp = { head: 0, tail: 0 }, target = { a: new THREE.Color(), b: new THREE.Color(), t: new THREE.Color() }, soiled = new THREE.Color(), clean = { rough: 0.3, metal: 0.3 };
  function setPaint(id, instant) { const p = paintOf(id); target.a.setRGB(...p.a); target.b.setRGB(...p.b); target.t.setRGB(...p.trim); clean.rough = p.rough; clean.metal = p.metal; M.paint2.roughness = 0.3; M.paint2.metalness = 0.5; if (instant) { M.paint1.color.copy(target.a); M.paint2.color.copy(target.b); M.trim.color.copy(target.t); } }
  setPaint('signal', true);
  const eul = new THREE.Euler(0, 0, 0, 'YXZ'), yoke = new THREE.Group(), stand = new THREE.Group(), { at, tilt, turns } = CABINS.halcyon.steer; stand.position.fromArray(at); stand.rotation.x = tilt; stand.add(yoke); body.add(stand);
  const seat = createCabin('halcyon', { body, steer: yoke, mount: stand }), little = [...body.children.filter(c => c.name === 'body-dash'), steerMount]; // from the seat, a wheel and a screen of its own
  function update(car, dt, view) {
    const p = car.pose, m = car.motion, k = 1 - Math.exp(-dt * 7); const soil = (car.grime ?? 0); M.paint1.color.lerp(soiled.copy(target.a).lerp(MUD, soil * 0.62), k); M.paint2.color.lerp(soiled.copy(target.b).lerp(MUD, soil * 0.62), k); M.paint1.roughness = clean.rough + (0.85 - clean.rough) * soil; M.paint1.metalness = clean.metal * (1 - soil); M.trim.color.lerp(target.t, k);
    root.position.set(view.x, view.y, view.z); root.quaternion.setFromEuler(eul.set(p.groundPitch, p.yaw, p.groundRoll)); rollOver(root, p, view); // sit on the ground plane
    const sway = view.cockpit ? HEAD : 1; body.rotation.set((p.pitch + (p.joltPitch ?? 0)) * sway, 0, (p.roll + (p.joltRoll ?? 0)) * sway); body.position.y = (p.heave + (p.jolt ?? 0)) * sway;
    wheels.forEach((w, i) => { w.hub.position.y = w.y - 0.004 + car.wheels[i].travel; w.hub.rotation.y = w.front ? m.wheelAngle : 0; w.spin.rotation.x = car.wheels[i].spin; });
    steer.quaternion.setFromAxisAngle(YOKE, -m.steer * 1.15); boss.rotation.y = -m.steer * 1.15;
    lamp.head = damp(lamp.head, view.lights, 9, dt); lamp.tail = damp(lamp.tail, car.braking ? 1 : 0, car.braking ? 40 : 14, dt);
    M.headlight.emissiveIntensity = 1.6 + lamp.head * view.glow * 7; M.brakelight.emissiveIntensity = lamp.head * view.glow * 0.7 + lamp.tail * (3 + view.glow * 5); M.signal.emissiveIntensity = lamp.head * view.glow * 0.25;
    M.dash.emissiveIntensity = view.dash; contact.material.opacity = view.contact;
    M.glass.side = THREE.DoubleSide; M.glass.visible = true;
    if (joined) one.read(); for (const c of little) c.visible = !view.cockpit && !joined; yoke.rotation.z = m.steer * turns; seat.update(dt, !!view.cockpit, view.see, view.dark ?? 0);
    for (const c of body.children) if (c.name === 'body-glass') c.visible = !view.cockpit;
  }
  function dispose() { seat.dispose(); one?.dispose(); asOne.forEach(g => g.dispose()); frame.dispose(); Object.values(parts).forEach(o => Object.values(o).forEach(g => g.dispose())); new Set(Object.values(M)).forEach(x => x.dispose()); dash.texture.dispose(); contact.geometry.dispose(); contact.material.map.dispose(); contact.material.dispose(); }
  void cabin;
  return { root, body, lamp, cabin: seat, setPaint, update, join, joined: show, dispose, hubs };
}
