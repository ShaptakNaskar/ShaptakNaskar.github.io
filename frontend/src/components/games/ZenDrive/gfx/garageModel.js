// Any car from the garage: loaded when first wanted, then driven through the
// same interface as the Halcyon (root, lamp, setPaint, update, dispose).
import * as THREE from 'three';
import { splitWheel } from './wheelFix.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { patch } from './shared.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { MUD, PAINTS, makeContact, makeGlass, makePaint, rollOver } from './carModel.js';
import { damp } from '../sim/noise.js';
import { HEAD } from './cameraRig.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/`, MASK = 'gl_FragColor.a=0.;', V = { vPars: V_WORLD, vPost: V_WORLD_POST, fPars: HEADLIGHTS };

export async function loadGarageModel(id, spec) {
  const loader = new GLTFLoader().setPath(BASE).setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader().setPath(BASE), tex = async (k, srgb) => { const t = await textures.loadAsync(`car_${id}_${k}.webp`); t.flipY = false; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const [gltf, colour, rough, bumps] = await Promise.all([loader.loadAsync(`car_${id}.glb`), tex('a', true), tex('m'), tex('n')]), info = gltf.parser.json.extras, root = new THREE.Group(), body = new THREE.Group(), glow = { value: new THREE.Vector3() }; root.name = 'car'; root.add(body);
  const maps = { map: colour, roughnessMap: rough, metalnessMap: rough, normalMap: bumps, roughness: 1, metalness: 1, side: THREE.DoubleSide };
  const M = { paint: makePaint({}), glass: makeGlass(spec.eye ? 0.5 : 0.93), trim: patch(new THREE.MeshStandardMaterial(maps), 'zd-g1', { ...V, fLight: APPLY_LIGHTS, fEnd: MASK }), wheel: patch(new THREE.MeshStandardMaterial(maps), 'zd-g1', { ...V, fLight: APPLY_LIGHTS, fEnd: MASK }),
    lamps: patch(new THREE.MeshStandardMaterial({ map: colour, roughness: 0.12, metalness: 0, side: THREE.DoubleSide }), 'zd-g2', { fPars: `${HEADLIGHTS} varying vec3 vLamp; uniform vec3 uGlow;`, vPars: `${V_WORLD} attribute vec3 color; varying vec3 vLamp;`, vPost: `${V_WORLD_POST} vLamp=color;`, uniforms: { uGlow: glow }, fEmissive: 'totalEmissiveRadiance+=vLamp.r*uGlow.x*vec3(1.,.93,.80)+vLamp.g*uGlow.y*vec3(1.,.045,.025)+vLamp.b*uGlow.z*vec3(1.,.42,.05);', fLight: APPLY_LIGHTS, fEnd: MASK }) };
  gltf.scene.updateMatrixWorld(true); const wheels = [], geometries = []; let steer = null; const mount = new THREE.Group();
  gltf.scene.traverse(o => { if (!o.isMesh) return; const key = /^(paint|trim|glass|lamps|steer|wheel_\d)$/.test(o.name) ? o.name : o.parent.name, g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'color']) { const a = o.geometry.attributes[n]; if (!a) continue; const k = n === 'uv' ? 2 : 3, arr = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) arr[i * k + c] = a.getComponent(i, c); g.setAttribute(n, new THREE.BufferAttribute(arr, k)); } g.setIndex(o.geometry.index); g.attributes.position.applyMatrix4(o.matrixWorld); g.attributes.normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(o.matrixWorld)); geometries.push(g);
    const kind = key.startsWith('wheel') ? 'wheel' : key === 'steer' ? 'trim' : key, mesh = new THREE.Mesh(g, M[kind]); mesh.name = `body-${key}`; mesh.castShadow = mesh.receiveShadow = kind !== 'glass'; if (kind === 'glass') mesh.renderOrder = 970;
    if (kind === 'wheel') { const i = +key.at(-1), hub = new THREE.Group(), spin = new THREE.Group(); hub.position.fromArray(info.hubs[i]); spin.add(mesh); hub.add(spin); root.add(hub); { const { wheel, stray } = splitWheel(g.attributes.position, g.index, spec.wheelRadius * 1.25); if (stray.length) { const rest = g.clone(); rest.setIndex(stray); g.setIndex(wheel); geometries.push(rest); const m = new THREE.Mesh(rest, M.trim); m.name = 'body-trim-stray'; m.castShadow = m.receiveShadow = true; m.position.fromArray(info.hubs[i]); body.add(m); } } wheels[i] = { hub, spin, y: info.hubs[i][1] }; } else if (key === 'steer') { steer = new THREE.Group(); steer.name = 'steering'; mount.position.fromArray(info.steer.c); mount.rotation.x = info.steer.tilt; g.applyMatrix4(new THREE.Matrix4().makeRotationX(-info.steer.tilt)); // lay the rim flat, so turning it is a spin about its column
      steer.add(mesh); mount.add(steer); body.add(mount); } else body.add(mesh); });
  const contact = makeContact(spec.halfWidth * 2.65, spec.length * 1.2); root.add(contact); const lamp = { head: 0, tail: 0 }, target = new THREE.Color(), soiled = new THREE.Color(), clean = { rough: 0.3, metal: 0.3 }, eul = new THREE.Euler(0, 0, 0, 'YXZ'), glass = body.children.find(m => m.name === 'body-glass');
  function setPaint(pid, instant) { const p = PAINTS.find(x => x.id === pid) ?? PAINTS[0]; target.setRGB(...p.a); clean.rough = p.rough; clean.metal = p.metal; if (instant) M.paint.color.copy(target); }
  function update(car, dt, view) {
    const p = car.pose, m = car.motion; M.paint.color.lerp(soiled.copy(target).lerp(MUD, (car.grime ?? 0) * 0.62), 1 - Math.exp(-dt * 7)); M.paint.roughness = clean.rough + (0.85 - clean.rough) * (car.grime ?? 0); M.paint.metalness = clean.metal * (1 - (car.grime ?? 0)); root.position.set(view.x, view.y, view.z); root.quaternion.setFromEuler(eul.set(p.groundPitch, p.yaw, p.groundRoll)); rollOver(root, p, view); const sway = view.cockpit ? HEAD : 1; body.rotation.set((p.pitch + (p.joltPitch ?? 0)) * sway, 0, (p.roll + (p.joltRoll ?? 0)) * sway); body.position.y = (p.heave + (p.jolt ?? 0)) * sway;
    wheels.forEach((w, i) => { w.hub.position.y = w.y - 0.004 + car.wheels[i].travel; w.hub.rotation.y = i < 2 ? m.wheelAngle : 0; w.spin.rotation.x = car.wheels[i].spin; }); if (steer) steer.rotation.z = m.steer * 1.9;
    lamp.head = damp(lamp.head, view.lights, 9, dt); lamp.tail = damp(lamp.tail, car.braking ? 1 : 0, car.braking ? 40 : 14, dt); glow.value.set(0.25 + lamp.head * view.glow * 5, lamp.head * view.glow * 0.6 + lamp.tail * (2.2 + view.glow * 3.5), lamp.head * view.glow * 0.18); contact.material.opacity = view.contact; if (glass) glass.visible = !view.cockpit;
  }
  return { root, body, lamp, setPaint, update, dispose() { geometries.forEach(g => g.dispose()); Object.values(M).forEach(x => x.dispose()); [colour, rough, bumps].forEach(t => t.dispose()); contact.geometry.dispose(); contact.material.map.dispose(); contact.material.dispose(); } };
}
