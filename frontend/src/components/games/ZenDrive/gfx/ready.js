// Shaders for another level of detail, made while the present one goes on being drawn.
// Lite has its own version of nearly every shader. Windows takes 5 to 10 seconds to translate them all, and whoever draws
// with one that is not ready waits for it: the whole game stood still. So each material gets a twin that is never drawn.
// The renderer translates the twins in the background, and finds the finished shaders under the same key at the change.
import * as THREE from 'three';
import { LITE, quad } from './shared.js';

const pause = ms => new Promise(done => setTimeout(done, ms)), EMPTY = new THREE.Scene(), SHARE = 5; // ms of work between two breaths

/** A material like `m`, for the other level. It shares everything with the first, but the renderer keeps its own notes on it. */
function twin(m, lite) {
  const t = Object.create(m); if (!m.userData.lite) return t;
  t.defines = { ...m.defines }; if (lite) t.defines.LITE = ''; else delete t.defines.LITE; return t; // the full-screen passes carry the switch themselves
}

/** passes: materials of full-screen passes, drawn without any lamps. gone(): true when nobody wants this any more. Resolves when all is ready. */
export async function readyShaders(renderer, scene, camera, lite, passes, gone = () => false) {
  const twins = new Map(), jobs = new Map(), of = m => { if (!twins.has(m)) twins.set(m, twin(m, lite)); return twins.get(m); };
  scene.traverse(o => { if (!o.material || !(o.isMesh || o.isPoints || o.isLine)) return; for (const m of [o.material].flat()) { if (!jobs.has(m)) jobs.set(m, []); jobs.get(m).push(Object.create(o, { material: { value: of(m) } })); } });
  const compile = (goods, target) => { const was = LITE.on; LITE.on = lite; try { renderer.compile({ traverse: f => goods.forEach(f), traverseVisible() {} }, camera, target); } finally { LITE.on = was; } };
  compile(passes.map(m => Object.create(quad, { material: { value: of(m) } })), EMPTY);
  let since = performance.now(); const breathe = async () => { if (performance.now() - since > SHARE) { await pause(4); since = performance.now(); } };
  for (const goods of jobs.values()) { if (gone()) return; compile(goods, scene); await breathe(); } // a few at a time: handing them over costs a little as well
  const programs = new Set([...twins.values()].flatMap(t => [...(renderer.properties.get(t).programs?.values() ?? [])])), until = performance.now() + 60000;
  while (programs.size && performance.now() < until) { if (gone()) return; for (const p of programs) if (p.isReady()) { programs.delete(p); p.getUniforms(); p.getAttributes(); await breathe(); if (gone()) return; } if (programs.size) await pause(30); } // the first questions to a shader take a moment too
}
