// Builds public/zendrive/lod/<car>.bin, the lighter shapes for Lite (gfx/thin.js), from the models as the game itself makes them.
// Needs the dev server, playwright-core and meshoptimizer: node build-lods.mjs http://localhost:5302 <out folder> [car ...]
import { chromium } from 'playwright-core'; import { MeshoptSimplifier as S } from 'meshoptimizer'; import { writeFileSync, mkdirSync } from 'node:fs';
await S.ready; const [url, out, ...only] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const cars = only.length ? only.filter(x => !['trees', 'traffic'].includes(x)) : ['halcyon', 'tiara', 'phoenix', 'saba', 'lasley', 'bokaroo', 'rally', 'scrambler', 'bus'];
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', args: ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage();
await p.goto(`${url}/zendrive-dev.html?seed=7&q=low&t=none&h=15`); await p.waitForFunction(() => window.ready); const enc = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
for (const id of cars) {
  const parts = await p.evaluate(async id => { g.state = 'menu'; if (!await g.setVehicle(id)) throw new Error(id); await new Promise(r => setTimeout(r, 3200)); const { bodies } = await import('/src/components/games/ZenDrive/gfx/thin.js'); let root; g.scene.traverse(o => { if (o.name === 'car') root = o; });
    const s = a => { let t = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); };
    return bodies(root).map(m => { const q = m.geometry, n = q.attributes.position.count; return { name: m.name, pos: s(new Float32Array(q.attributes.position.array)), nor: s(new Float32Array(q.attributes.normal.array)), wheel: q.attributes.skinIndex && /^(wheel|caliper)/.test(m.name) ? Array.from({ length: n }, (_, i) => q.attributes.skinIndex.getX(i)) : null, ix: s(q.index ? Uint32Array.from(q.index.array) : Uint32Array.from({ length: n }, (_, i) => i)), n }; }); }, id);
  const read = (t, T) => { const u = Buffer.from(t, 'base64'); return new T(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); }, MOST = id === 'halcyon' ? 15000 : 9000; let words, was, now;
  // How far a surface may move, in metres. The skin stays true; what is behind glass or under the car may be rough. If that is not enough, all but the skin gets rougher.
  for (let more = 1; more < 9; more *= 1.6) {
    words = [0x4c4f445a, parts.length]; was = now = 0; const tell = [];
    for (const q of parts) {
      const ix = read(q.ix, Uint32Array), pos = read(q.pos, Float32Array), nor = read(q.nor, Float32Array), tris = ix.length / 3; was += tris; let res = ix;
      if (q.wheel) for (let i = 0; i < q.n; i++) pos[i * 3] += q.wheel[i] * 10; // four wheels lie in one place until their bones move them
      const skin = /paint|frame|lid|helmet/.test(q.name), small = /light|lamp|tail|signal|mirror|visor/.test(q.name), hidden = id === 'halcyon' && /interior|mat|trim|steer|boss|mech|dash|disc|caliper|tread/.test(q.name), err = small ? 0.004 : (skin ? 0.003 * Math.sqrt(more) : (hidden ? 0.03 : 0.012) * more);
      if (tris > 40 && !(small && tris < 1000)) [res] = S.simplifyWithAttributes(ix, pos, 3, nor, 3, skin || /black|trim/.test(q.name) ? [0.25, 0.25, 0.25] : [0.02, 0.02, 0.02], null, 0, err, small ? ['ErrorAbsolute'] : ['ErrorAbsolute', 'Prune']); if (!res.length) res = ix.subarray(0, 3);
      now += res.length / 3; words.push(q.n, res.length, ...res); tell.push(`${q.name} ${tris}->${res.length / 3}`);
    }
    if (process.env.TELL) console.log(more.toFixed(1), tell.join(', ')); if (now <= MOST) break;
  }
  writeFileSync(`${out}/${id}.bin`, enc(Uint32Array.from(words))); console.log(id, Math.round(was), '->', Math.round(now), 'triangles,', Math.round(words.length * 4 / 1024), 'KB');
}
if (!only.length || only.includes('traffic')) { // both levels of every kind, in the order of trafficModel.js
  await p.goto(`${url}/zendrive-dev.html?seed=7&q=low&t=normal&h=15`); await p.waitForFunction(() => window.ready && g.trafficReady);
  const parts = await p.evaluate(async () => { const s = a => { let t = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }, { MODELS } = await import('/src/components/games/ZenDrive/sim/traffic.js'); return Object.keys(MODELS).flatMap(t => [0, 1].map(l => { const q = g.scene.getObjectByName(`traffic-${t}-${l}`).geometry, a = q.attributes; return { name: `${t}-${l}`, l, n: a.position.count, pos: s(a.position.array), nor: s(a.normal.array), kind: s(a.aKind.array), ix: s(Uint32Array.from(q.index.array)) }; })); });
  const read = (t, T) => { const u = Buffer.from(t, 'base64'); return new T(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); }, words = [0x4c4f445a, parts.length], tell = [];
  for (const q of parts) { const ix = read(q.ix, Uint32Array), nor = read(q.nor, Float32Array), kind = read(q.kind, Float32Array), extra = new Float32Array(q.n * 6); for (let i = 0; i < q.n; i++) for (let c = 0; c < 3; c++) { extra[i * 6 + c] = nor[i * 3 + c]; extra[i * 6 + 3 + c] = kind[i * 3 + c]; }
    let res, err = q.l ? 0.015 : 0.006; do { [res] = S.simplifyWithAttributes(ix, read(q.pos, Float32Array), 3, extra, 6, q.l ? [0.01, 0.01, 0.01, 0.2, 0.2, 0.2] : [0.03, 0.03, 0.03, 0.5, 0.5, 0.5], null, 0, err, ['ErrorAbsolute', 'Prune']); err *= 1.35; } while (res.length / 3 > (q.l ? 700 : 3000) && err < (q.l ? 0.16 : 0.035)); words.push(q.n, res.length, ...res); tell.push(`${q.name} ${ix.length / 3}->${res.length / 3}`); }
  writeFileSync(`${out}/traffic.bin`, enc(Uint32Array.from(words))); console.log(tell.join(', '));
}
if (!only.length || only.includes('trees')) { // the bark only: leaves are cards already
  const parts = await p.evaluate(async () => { const s = a => { let t = ''; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }; return ['pine-mid', 'cypress-mid', 'oak-mid', 'bush-near'].map(n => { const q = g.scene.getObjectByName(`${n}-bark`).geometry; return { name: n, n: q.attributes.position.count, pos: s(new Float32Array(q.attributes.position.array)), nor: s(new Float32Array(q.attributes.normal.array)), uv: s(new Float32Array(q.attributes.uv.array)), ix: s(Uint32Array.from(q.index.array)) }; }); });
  const read = (t, T) => { const u = Buffer.from(t, 'base64'); return new T(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); }, words = [0x4c4f445a, parts.length];
  for (const q of parts) { // the picture of the bark counts as well, or it is smeared along the trunk
    const ix = read(q.ix, Uint32Array), nor = read(q.nor, Float32Array), uv = read(q.uv, Float32Array), extra = new Float32Array(q.n * 5); for (let i = 0; i < q.n; i++) { for (let c = 0; c < 3; c++) extra[i * 5 + c] = nor[i * 3 + c]; for (let c = 0; c < 2; c++) extra[i * 5 + 3 + c] = uv[i * 2 + c]; }
    const [res] = S.simplifyWithAttributes(ix, read(q.pos, Float32Array), 3, extra, 5, [0.02, 0.02, 0.02, 0.4, 0.4], null, 0, q.name === 'bush-near' ? 0.02 : 0.05, ['ErrorAbsolute']); words.push(q.n, res.length, ...res); console.log(q.name, ix.length / 3, '->', res.length / 3); }
  writeFileSync(`${out}/trees.bin`, enc(Uint32Array.from(words)));
}
await b.close();
