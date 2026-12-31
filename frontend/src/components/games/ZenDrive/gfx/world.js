// Streams the world in 64 m slices along the road. Every slice is a pure
// function of its index, so driving back finds exactly the same place.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { origin, ORIGIN_STEP } from './shared.js';
import { clamp, hash2, lerp, mulberry32, smoothstep } from '../sim/noise.js';
import { HALF_WIDTH } from '../sim/road.js';
import { FORK } from '../sim/regions.js';
import { createDressMaterial, createPool, dress } from './dress.js';
import { createLive, tint } from './sites.js';
import { farmland } from './farmland.js';
import { village } from './village.js';
import { CROPS } from '../sim/fields.js';
import { portalFace } from './tube.js';
import { gantry, roadsideSign } from './signs.js';
import { boards, createBoardMaterial } from './boards.js';
import { FAR, STILL, createStillMaterial, easyLand, easySea, fuse } from './easy.js';
import { RAIL_OFFSET } from '../sim/car.js';
import { CHUNK, COLUMNS, ROW, ROWS, columnAt } from '../sim/lattice.js';

export { CHUNK };

const SEA_COLUMNS = COLUMNS.filter(c => c < -14).length, INLET_COLUMNS = COLUMNS.filter(c => c < 960).length; // under a bridge the sea goes on inland, up its valley
const BESIDE = COLUMNS.filter(c => Math.abs(c) < 25); // the same spacing again around a second road

const color = (geo, r, g, b) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = g; a[i * 3 + 2] = b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
const box = (w, h, d, x, y, z, c) => color(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);

function propGeometries() {
  const WHITE = [0.72, 0.72, 0.70], BLACK = [0.03, 0.03, 0.03], WOOD = [0.13, 0.095, 0.07], STEEL = [0.45, 0.46, 0.47];
  const post = mergeGeometries([box(0.12, 1.05, 0.05, 0, 0.42, 0, WHITE), box(0.125, 0.2, 0.055, 0, 0.74, 0, BLACK), box(0.05, 0.13, 0.062, 0, 0.74, 0, [9, 8.4, 6.6])]);
  const eye = mergeGeometries([box(0.11, 0.022, 0.1, 0, 0.008, 0, [0.4, 0.4, 0.38]), box(0.085, 0.014, 0.106, 0, 0.013, 0, [9.2, 6.4, 1.8])]);
  const cyl = new THREE.CylinderGeometry(0.11, 0.17, 9, 7).toNonIndexed().translate(0, 3.9, 0); const pole = [color(mergeVertices(cyl), ...WOOD), box(2.1, 0.12, 0.12, 0, 7.75, 0, WOOD)];
  for (const x of [-0.92, 0.35, 0.92]) pole.push(color(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 6).translate(x, 7.9, 0), 0.32, 0.36, 0.34));
  const chevron = [box(0.07, 1.6, 0.07, 0, 0.6, 0.03, STEEL), box(0.66, 0.8, 0.025, 0, 1.35, 0, BLACK)];
  const arrow = new THREE.Shape([[-0.2, 0.36], [0.02, 0.36], [0.25, 0], [0.02, -0.36], [-0.2, -0.36], [0.03, 0]].map(p => new THREE.Vector2(...p)));
  chevron.push(color(new THREE.ShapeGeometry(arrow).rotateY(Math.PI).translate(0, 1.35, -0.016), 9.3, 6.9, 0.9));
  const rail = box(0.09, 0.85, 0.13, 0, 0.33, 0, STEEL);
  return { post, eye, pole: mergeGeometries(pole.map(g => g.index ? g : mergeVertices(g))), chevron: mergeGeometries(chevron), railPost: rail };
}

function boulder(seed) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, r = mulberry32(seed), planes = [];
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, y = r() * 1.6 - 0.8, k = Math.sqrt(1 - y * y); planes.push([Math.cos(a) * k, y, Math.sin(a) * k, 0.6 + r() * 0.3]); }
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [a, b, c, d] of planes) { const e = v.x * a + v.y * b + v.z * c - d; if (e > 0) v.addScaledVector(new THREE.Vector3(a, b, c), -e * 0.9); } p.setXYZ(i, v.x * 1.15, v.y * 0.8, v.z); }
  g.computeVertexNormals(); return g;
}

const RAIL_PROFILE = [[0, 0.44], [0.055, 0.47], [0.055, 0.53], [0, 0.575], [0, 0.605], [0.055, 0.65], [0.055, 0.71], [0, 0.74]];

const REACH = { eyes: 320, railEyes: 520, posts: 520, chevron: 640, chevronFlip: 640, railPosts: 260, rocks: 700, poles: 1000, wires: 700, rail: 1300, dressFine: 620, stillFine: 620, boards: 1700, pools: 420, fire: 700, smoke: 1100 };

/** first: nothing is built nearer than this along the world. After a tunnel there is no land behind its hill. */
export function createWorld({ road, terrain, materials, seed, vegetation, first = 0 }) {
  const regionsAt = road.regions.at;
  const root = new THREE.Group(); root.name = 'world';
  const solids = new Map(), chunks = new Map(), geo = propGeometries(), boulders = [boulder(3), boulder(8)], pool = {};
  const dressed = createDressMaterial(), painted = createBoardMaterial(), still = createStillMaterial(), pool0 = createPool(), alive = createLive(), country = {};
  const wireMat = new THREE.LineBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: 0.55 });
  const RN = ROWS + 3, PLAIN = COLUMNS.length, ROOM = RN * (PLAIN + BESIDE.length), H = new Float32Array(ROOM), PX = new Float32Array(ROOM), LAT = new Float32Array(ROOM), PULL = new Float32Array(ROOM), AT = new Float32Array(ROOM), info = {}, f = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();

  let lastHere = null; const landIndex = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < PLAIN - 1; c++) { const a = r * PLAIN + c, b = a + PLAIN; if ((r + c) % 2) landIndex.push(a, b, a + 1, a + 1, b, b + 1); else landIndex.push(a, b + 1, a + 1, a, b, b + 1); }

  function instanced(key, geometry, material, list, ox, oz, cast) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length); mesh.name = key;
    list.forEach(([x, y, z, ry, s = 1, rx = 0, rz = 0], i) => { q.setFromEuler(e.set(rx, ry, rz, 'YXZ')); m4.compose(v.set(x - ox, y, z - oz), q, Array.isArray(s) ? sc.set(...s) : sc.setScalar(s)); mesh.setMatrixAt(i, m4); });
    mesh.castShadow = !!cast; mesh.receiveShadow = true; mesh.computeBoundingSphere(); return mesh;
  }

  function* buildLand(ci, group, ox, oz) {
    const z0 = ci * CHUNK, sFrom = road.sAtZ(z0), sTo = road.sAtZ(z0 + CHUNK), two = terrain.spur(sFrom) ?? terrain.spur(sTo), k0 = two?.fork, zSplit = k0 ? two.road.at(k0.s, {}).z : 0, zIn = k0 ? two.road.at(k0.s + FORK.portal, {}).z + 26 : 0;
    // Beside a second road the land needs the same fine columns again. They are sorted in among the others, row by row.
    const beside = !!k0 && z0 + CHUNK > zSplit && z0 < zIn, CN = beside ? PLAIN + BESIDE.length : PLAIN, spurAt = {}, row = new Float32Array(CN), mouths = terrain.portals(sFrom - 70, sTo + 70), last = beside && z0 + CHUNK >= zIn;
    for (let r = 0; r < RN; r++) {
      if (r && r % 4 === 0) yield;
      const z = z0 + (r - 1) * ROW; road.at(road.sAtZ(z), f); const cx = f.x, sec = 1 / Math.cos(f.heading);
      for (let c = 0; c < PLAIN; c++) row[c] = cx + columnAt(c, sec);
      if (beside) { two.road.at(z <= zSplit ? k0.s : two.road.sAtZ(z), spurAt); const sx = z <= zSplit ? cx : spurAt.x; for (let c = 0; c < BESIDE.length; c++) row[PLAIN + c] = sx + BESIDE[c] * sec; row.sort(); }
      for (let c = 0; c < CN; c++) { const k = r * CN + c, x = row[c]; PX[k] = x; H[k] = terrain.height(x, z, info); LAT[k] = Math.min(Math.abs(info.lateral), info.spur ?? 99) * Math.sign(info.lateral || 1); PULL[k] = info.pull; AT[k] = info.s; }
      // Where the extra columns end, the edge has to be the edge the next slice draws.
      if (last && r >= ROWS + 1) for (let c = 0; c < PLAIN - 1; c++) { const o = COLUMNS[c], n = COLUMNS[c + 1], a = cx + o * lerp(sec, 1, smoothstep(12, 90, Math.abs(o))), b = cx + n * lerp(sec, 1, smoothstep(12, 90, Math.abs(n))), ha = terrain.height(a, z), hb = terrain.height(b, z); for (let q = 0; q < CN; q++) if (row[q] > a + 0.01 && row[q] < b - 0.01) H[r * CN + q] = lerp(ha, hb, (row[q] - a) / (b - a)); }
    }
    yield; const sMid = road.sAtZ(z0 + CHUNK / 2), yard = terrain.sites.near(sMid).length > 0; regionsAt(sMid, country); const n = (ROWS + 1) * CN, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), mask = new Float32Array(n * 3), field = new Uint8Array(n * 4), farm = country.fields > 0 || regionsAt(sFrom, {}).fields > 0 || regionsAt(sTo, {}).fields > 0, there = {};
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c < CN; c++) {
      const k = (r + 1) * CN + c, i = r * CN + c, z = z0 + r * ROW; let cl = c ? k - 1 : k, cr = c < CN - 1 ? k + 1 : k; if (beside) { while (cl > (r + 1) * CN && PX[k] - PX[cl] < 0.5) cl--; while (cr < (r + 2) * CN - 1 && PX[cr] - PX[k] < 0.5) cr++; } const up = k + CN, dn = k - CN;
      pos[i * 3] = PX[k] - ox; pos[i * 3 + 1] = H[k]; pos[i * 3 + 2] = z - oz;
      const gx = (H[cr] - H[cl]) / (PX[cr] - PX[cl]), gz = (H[up] - H[dn] - gx * (PX[up] - PX[dn])) / (2 * ROW), l = Math.hypot(gx, 1, gz);
      nor[i * 3] = -gx / l; nor[i * 3 + 1] = 1 / l; nor[i * 3 + 2] = -gz / l;
      const d = LAT[k], a = Math.abs(d);
      mask[i * 3] = Math.max(1 - smoothstep(HALF_WIDTH + 0.4, HALF_WIDTH + 2.6, a), PULL[k] * (d > 0 ? 1 - smoothstep(HALF_WIDTH + 12, HALF_WIDTH + 16, d) : 0));
      if (yard) mask[i * 3] = Math.max(mask[i * 3], terrain.sites.paved(sMid, PX[k], z) * 0.92);
      mask[i * 3 + 1] = d > 0 ? smoothstep(4, 40, d) * 0.45 : 0.2 * smoothstep(120, 500, H[k]); mask[i * 3 + 2] = d < 0 || country.forest ? vegetation.forest(PX[k], z, a, H[k]) : 0; if (country.forest) mask[i * 3 + 1] *= 1 - country.forest; if (country.pass) mask[i * 3 + 1] = lerp(mask[i * 3 + 1], -1, country.pass * smoothstep(96, 150, H[k])); if (country.town) mask[i * 3] = Math.max(mask[i * 3], country.town * smoothstep(75, 45, a) * (d < 0 ? 0.55 : 0));
    }
    if (farm) { yield; for (let i = 0; i < n; i++) { const k = i + CN, w = regionsAt(AT[k], there).fields; if (w <= 0) continue; const d = LAT[k]; mask[i * 3] = Math.max(mask[i * 3], terrain.fields.paved(AT[k], d) * w); mask[i * 3 + 1] *= 1 - 0.75 * w; const p = terrain.fields.crop(AT[k], d), dry = 1 - terrain.bay(AT[k]) * (d > 0 ? 1 : 0); const steep = 1 - nor[i * 3 + 1], tame = (1 - smoothstep(0.07, 0.17, steep)) * (1 - smoothstep(75, 130, H[k])); if (!p || H[k] < 5.5 || tame <= 0.02) continue; const c = CROPS[p.crop], v = 215 + (p.seed % 41); field[i * 4] = Math.sqrt(c.rgb[0]) * v; field[i * 4 + 1] = Math.sqrt(c.rgb[1]) * v; field[i * 4 + 2] = Math.sqrt(c.rgb[2]) * v; field[i * 4 + 3] = 255 * w * dry * tame * (0.5 + 0.5 * c.rows); mask[i * 3 + 2] = p.crop === 'copse' ? 0.9 * w : mask[i * 3 + 2] * (1 - w * tame); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(mask, 3)); g.setAttribute('aField', new THREE.BufferAttribute(field, 4, true)); g.setIndex(beside || mouths.length ? openings(CN, mouths, z0) : landIndex); g.computeBoundingSphere(); if (!beside && !mouths.length) g.userData.grid = { parts: [[0, CN]], seaward: SEA_COLUMNS };
    const land = new THREE.Mesh(g, materials.land); land.receiveShadow = true; land.name = 'land'; land.renderOrder = 50; group.add(land); // after whatever stands in front of it, so its costly shading is not done and then covered

    // Sea shares the land's seaward grid, so depth (and foam) is exact per vertex.
    const wet = !beside && [sFrom, sMid, sTo].some(s => { const b = road.regions.bridgeNear(s); return s > b.from && s < b.to; }), W = (wet ? INLET_COLUMNS : SEA_COLUMNS) + 1, sp = new Float32Array((ROWS + 1) * W * 3), sd = new Float32Array((ROWS + 1) * W), sn = new Float32Array((ROWS + 1) * W * 3), si = [];
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c < W; c++) {
      const i = r * W + c, k = (r + 1) * CN + Math.max(0, c - 1); sp[i * 3] = c ? PX[k] - ox : PX[k] - ox - 40000; sp[i * 3 + 2] = z0 + r * ROW - oz; sd[i] = c ? -H[k] : 30; sn[i * 3 + 1] = 1;
      if (r < ROWS && c < W - 1) { const b = i + W; if (!(sd[i] < -3 && c && H[k + 1] > 3) && !(wet && c > SEA_COLUMNS && Math.min(H[k], H[k + 1], H[k + CN], H[k + CN + 1]) > 1.5)) si.push(i, b, i + 1, i + 1, b, b + 1); }
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(sn, 3)); sg.setAttribute('aDepth', new THREE.BufferAttribute(sd, 1)); sg.setIndex(si); sg.computeBoundingSphere(); if (!beside && !wet) sg.userData.grid = { parts: [[0, W]] };
    const sea = new THREE.Mesh(sg, materials.sea); sea.name = 'sea'; sea.renderOrder = 950; sea.receiveShadow = false; group.add(sea);
  }

  /** The land's triangles, without those that stand where a tunnel opens. */
  const mouthAt = {};
  function openings(CN, mouths, z0) {
    const ix = [], where = mouths.map(p => Array.from({ length: (ROWS + 1) * CN }, (_, i) => { const x = PX[i + CN], z = z0 + Math.floor(i / CN) * ROW; p.road.project(x, z, mouthAt); return Math.abs(mouthAt.lateral) < 11 && Math.abs(mouthAt.s - p.s) < 10 ? (d => (d > 1.15 ? 1 : d < -1.15 ? -1 : 2))((mouthAt.s - p.s) * p.way) : 0; })); // 2: in the metre or so where the land goes up
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < CN - 1; c++) { const a = r * CN + c, b = a + CN, q = [a, b, a + 1, b + 1]; if (where.some(w => q.some(i => w[i] === 2) || (q.some(i => w[i] > 0) && q.some(i => w[i] < 0)))) continue; if ((r + c) % 2) ix.push(a, b, a + 1, a + 1, b, b + 1); else ix.push(a, b + 1, a + 1, a, b, b + 1); } return ix;
  }
  /** Tarmac of the second road, from the split to its tunnel, without the part that lies on the first. */
  function buildSpur(ci, group, ox, oz) {
    const p = terrain.spur(road.sAtZ(ci * CHUNK)) ?? terrain.spur(road.sAtZ((ci + 1) * CHUNK)); if (!p) return; const { fork } = p, B = p.road, s0 = Math.max(fork.s + 2, B.sAtZ(ci * CHUNK)), s1 = Math.min(fork.s + FORK.portal + 0.6, B.sAtZ((ci + 1) * CHUNK)); if (s1 - s0 < 0.5) return;
    const cross = [-HALF_WIDTH - 0.55, -HALF_WIDTH, -1.95, 0, 1.95, HALF_WIDTH, HALF_WIDTH + 0.55], K = cross.length, rows = Math.max(2, Math.ceil((s1 - s0) / 2)), base = Math.floor(s0 / 768) * 768, pos = [], nor = [], rd = [], idx = [], g = {};
    for (let r = 0; r <= rows; r++) { B.at(lerp(s0, s1, r / rows), f); road.at(road.sAtZ(f.z), g); const c = Math.cos(f.heading), sn = Math.sin(f.heading), edge = (f.x - g.x) * fork.side - HALF_WIDTH + 0.12; // how far the first road's edge is from this one's middle, on the inner side
      for (let k = 0; k < K; k++) { let d = cross[k]; if (d * fork.side > edge) d = edge * fork.side; const out = Math.abs(d) > HALF_WIDTH; pos.push(f.x - c * d - ox, f.y + f.bank * clamp(d, -HALF_WIDTH, HALF_WIDTH) - (out ? 0.22 : 0), f.z + sn * d - oz); const up = new THREE.Vector3(c * f.bank - sn * f.grade, 1, -sn * f.bank - c * f.grade).normalize(); nor.push(up.x, up.y, up.z); rd.push(d, f.s - base, 0); if (r < rows && k < K - 1) { const a = r * K + k, b = a + K; idx.push(a, a + 1, b, a + 1, b + 1, b); } } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('aRoad', new THREE.Float32BufferAttribute(rd, 3)); q.setIndex(idx); q.computeBoundingSphere(); const mesh = new THREE.Mesh(q, materials.road); mesh.receiveShadow = true; mesh.name = 'road'; group.add(mesh);
  }
  /** Tunnel mouths, and for now a plain sign: which way goes on, which way goes through. */
  function buildFork(s0, s1, ox, oz) {
    const out = [], set = (list, x, y, z, turn) => list.forEach(g => out.push(g.rotateY(turn).translate(x - ox, y, z - oz))), box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
    for (const p of terrain.portals(s0, s1)) { const at = p.road.at(p.s, {}); set(portalFace(tint), at.x, at.y, at.z, at.heading + (p.way > 0 ? 0 : Math.PI)); }
    const k = road.regions.forkNear(s0); if (!k || k.taken) return out; const INK = [0.03, 0.03, 0.03], BOARD = [0.60, 0.42, 0.05], POST = [0.30, 0.31, 0.32];
    // What the main road comes to next is still this country; behind the tunnel it is whatever that road's own plan says.
    const ways = () => [{ country: road.regions.name(k.s + 1300), side: 0, through: false }, { country: terrain.spur(k.s + 10).road.regions.name(k.s + FORK.exit + 420), side: -k.side, through: true }];
    for (const d of [-420, -100]) { const s = k.s + d; if (s < s0 || s >= s1) continue; const f1 = road.at(s, {}), over = d > -200, lat = over ? 0 : HALF_WIDTH + 4.6, x = f1.x - Math.cos(f1.heading) * lat, z = f1.z + Math.sin(f1.heading) * lat; set(over ? gantry(ways(), HALF_WIDTH) : roadsideSign(ways()), x, over ? f1.y : terrain.height(x, z), z, f1.heading); if (over) for (const e of [-1, 1]) solids.get(Math.floor(z / CHUNK))?.push({ x: x + Math.cos(f1.heading) * e * (HALF_WIDTH + 2.4), z: z - Math.sin(f1.heading) * e * (HALF_WIDTH + 2.4), r: 0.3 }); }
    { const p = terrain.spur(k.s + 60), s = k.s + 142; if (p && s >= s0 && s < s1) { const a = road.at(s, {}), b = p.road.at(p.road.sAtZ(a.z), {}), x = (a.x + b.x) / 2, z = a.z, y = terrain.height(x, z); set([box(2.2, 1.6, 0.1, 0, 1.7, 0, BOARD), box(0.14, 2, 0.14, -0.8, 0.4, 0.12, POST), box(0.14, 2, 0.14, 0.8, 0.4, 0.12, POST), ...[-1, 1].flatMap(e => [tint(new THREE.BoxGeometry(0.2, 0.9, 0.05).rotateZ(e * 0.8).translate(e * 0.55, 1.95, -0.09), INK), tint(new THREE.BoxGeometry(0.2, 0.9, 0.05).rotateZ(-e * 0.8).translate(e * 0.55, 1.45, -0.09), INK)])], x, y, z, a.heading); } }
    return out;
  }

  function buildRoad(ci, group, ox, oz) {
    let s0 = road.sAtZ(ci * CHUNK); const s1 = road.sAtZ((ci + 1) * CHUNK); if (road.tunnel(s1)) return; { const k = road.tunnel(s0); if (k) s0 = k.s + FORK.exit - 0.6; } // inside a tunnel the tube has its own floor
    const rows = Math.max(2, Math.ceil((s1 - s0) / 2)), base = Math.floor(s0 / 768) * 768;
    const cross = [-HALF_WIDTH - 0.55, -HALF_WIDTH, -1.95, 0, 1.95, HALF_WIDTH, HALF_WIDTH + 0.55], W = cross.length, pos = [], nor = [], rd = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      road.at(lerp(s0, s1, r / rows), f); const c = Math.cos(f.heading), sn = Math.sin(f.heading), solid = Math.abs(f.curvature) > 0.0035 ? 1 : 0;
      for (let k = 0; k < W; k++) {
        const d = cross[k], out = Math.abs(d) > HALF_WIDTH; pos.push(f.x - c * d - ox, f.y + f.bank * clamp(d, -HALF_WIDTH, HALF_WIDTH) - (out ? 0.22 : 0), f.z + sn * d - oz);
        const up = new THREE.Vector3(c * f.bank - sn * f.grade, 1, -sn * f.bank - c * f.grade).normalize(); nor.push(up.x, up.y, up.z); rd.push(d, f.s - base, solid);
        if (r < rows && k < W - 1) { const a = r * W + k, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(rd, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, materials.road); mesh.receiveShadow = true; mesh.name = 'road'; group.add(mesh);
    const at = (s, d, lift = 0) => { road.at(s, f); const x = f.x - Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d; return [x, (Math.abs(d) <= HALF_WIDTH ? f.y + f.bank * d : terrain.height(x, z)) + lift, z, f.heading]; };
    const every = (step, fn) => { for (let i = Math.ceil(s0 / step); i * step < s1; i++) fn(i * step, i); }, free = (s, d, m) => { road.at(s, f); terrain.height(f.x - Math.cos(f.heading) * d, f.z + Math.sin(f.heading) * d, info); return (info.spur ?? 99) > HALF_WIDTH + m; };

    const eyes = []; every(12, s => { eyes.push(at(s + 8, 0)); }); { const es = instanced('eyes', geo.eye, materials.props, eyes, ox, oz); if (es) group.add(es); };
    const posts = []; every(48, s => { if (terrain.onBridge(s) || terrain.fields.village(s, 4)) return; if (!terrain.sites.mouth(s, 1) && free(s, -HALF_WIDTH - 1.15, 1)) posts.push(at(s, -HALF_WIDTH - 1.15)); if (!terrain.hasRail(s) && !terrain.pier.mouth(s) && terrain.pulloff(s) < 0.01 && free(s, HALF_WIDTH + 1.15, 1)) posts.push(at(s, HALF_WIDTH + 1.15)); }); const pm = instanced('posts', geo.post, materials.props, posts, ox, oz, true); if (pm) group.add(pm);
    const signs = []; every(20, s => { road.at(s, f); const k = f.curvature; if (Math.abs(k) > 1 / 135) { const side = k > 0 ? 1 : -1; const p = at(s, side * (HALF_WIDTH + 1.9)); if (terrain.pulloff(s) < 0.01 && !terrain.sites.mouth(s, side > 0 ? -1 : 1)) signs.push([p[0], p[1], p[2], p[3] + side * -0.18, side > 0 ? [-1, 1, 1] : 1]); } });
    // Mirroring flips winding, so left- and right-hand signs are separate geometry.
    const flip = signs.filter(a => Array.isArray(a[4])), keep = signs.filter(a => !Array.isArray(a[4]));
    for (const [list, name] of [[flip, 'chevronFlip'], [keep, 'chevron']]) { const s = instanced(name, geo[name], materials.props, list.map(a => a.slice(0, 4)), ox, oz, true); if (s) group.add(s); }

    // W-beam guard rail with sunken ends.
    const rp = [], rn = [], rc = [], ri = [], railPosts = []; let run = false;
    const n = Math.max(1, Math.round((s1 - s0) / 4)), P = RAIL_PROFILE.length;
    for (let r = 0; r <= n; r++) {
      const s = lerp(s0, s1, r / n), on = terrain.hasRail(s) || terrain.hasRail(s - 4) || terrain.hasRail(s + 4);
      if (!on) { run = false; continue; }
      const [x, y, z, h] = at(s, RAIL_OFFSET + 0.06), c = Math.cos(h), sn = Math.sin(h), end = terrain.hasRail(s) ? 0 : 0.42;
      if (terrain.hasRail(s)) railPosts.push([x - c * 0.13, y, z + sn * 0.13, h]);
      const b = rp.length / 3;
      for (let k = 0; k < P; k++) { const [o, u] = RAIL_PROFILE[k], a = RAIL_PROFILE[Math.max(0, k - 1)], d = RAIL_PROFILE[Math.min(P - 1, k + 1)], nx = d[1] - a[1], ny = -(d[0] - a[0]), l = Math.hypot(nx, ny); rp.push(x + c * o - ox, y + u - end, z - sn * o - oz); rn.push(c * nx / l, ny / l, -sn * nx / l); rc.push(0.55, 0.56, 0.57); if (run && k) ri.push(b + k - 1, b + k, b - P + k - 1, b + k, b - P + k, b - P + k - 1); }
      run = true;
    }
    if (ri.length) {
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g2.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); g2.setIndex(ri); g2.computeBoundingSphere();
      const rail = new THREE.Mesh(g2, materials.metal); rail.castShadow = rail.receiveShadow = true; rail.name = 'rail'; group.add(rail); { const rs = instanced('railPosts', geo.railPost, materials.metal, railPosts, ox, oz, true); if (rs) group.add(rs); };
      const marks = []; every(12, s => { if (terrain.hasRail(s)) { const p = at(s, RAIL_OFFSET - 0.02, 0.585); marks.push([...p, 0.8]); } }); const mk = instanced('railEyes', geo.railEye, materials.props, marks, ox, oz); if (mk) group.add(mk);
    }

    // Telegraph line on the land side: it carries the eye and sells speed.
    const poles = [], wires = [], spot = s => { const a = at(s, -HALF_WIDTH - 7.2); a[1] -= 0.4; return a; };
    every(46, s => {
      if (terrain.onBridge(s - 20) || terrain.onBridge(s + 66) || regionsAt(s, country).pass > 0.5 || !free(s, -HALF_WIDTH - 7.2, 3) || !free(s + 46, -HALF_WIDTH - 7.2, 3) || terrain.fields.village(s, 12) || terrain.fields.village(s + 46, 12) || terrain.railway(s, -15) || terrain.railway(s + 46, -15)) return; // none over the water or the pass
      const a = spot(s), b = spot(s + 46); poles.push([a[0], a[1], a[2], a[3]]); solids.get(ci).push({ x: a[0], z: a[2], r: 0.16 });
      for (const o of [-0.92, 0.35, 0.92]) for (let k = 0; k < 9; k++) for (const t of [k / 9, (k + 1) / 9]) { const sag = 4 * 0.95 * t * (1 - t), ax = a[0] + Math.cos(a[3]) * o, az = a[2] - Math.sin(a[3]) * o, bx = b[0] + Math.cos(b[3]) * o, bz = b[2] - Math.sin(b[3]) * o; wires.push(lerp(ax, bx, t) - ox, lerp(a[1], b[1], t) + 7.97 - sag, lerp(az, bz, t) - oz); }
    });
    const po = instanced('poles', geo.pole, materials.props, poles, ox, oz, true); if (po) group.add(po);
    if (wires.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); w.computeBoundingSphere(); const l = new THREE.LineSegments(w, wireMat); l.name = 'wires'; l.renderOrder = 960; group.add(l); }
  }

  function buildRocks(ci, group, ox, oz) {
    const r = mulberry32(ci * 7919 + seed), lists = [[], []], z0 = ci * CHUNK;
    for (let i = 0; i < 46; i++) {
      const z = z0 + r() * CHUNK, sea = r() < 0.72; road.at(road.sAtZ(z), f); const o = sea ? -(20 + r() * 150) : 9 + r() ** 2 * 190, x = f.x + o, h = terrain.height(x, z, info), size = r(); if (terrain.pier.reserved(x, z) || terrain.railway(info.s, info.lateral) || terrain.sites.reserved(info.s, x, z) || terrain.boards.reserved(info.s, info.lateral, size > 0.7)) continue;
      const s = sea ? 0.35 + 2.6 * size ** 3 : 0.25 + 1.7 * size ** 4;
      if (Math.min(Math.abs(info.lateral), info.spur ?? 99) < HALF_WIDTH + 3.5 + s || (info.pull > 0 && info.lateral > 0 && info.lateral < 22)) continue;
      if (regionsAt(info.s, country).fields > 0.3 && !(sea && h < 9)) continue; const slope = Math.abs(terrain.height(x + 1.5, z) - h) / 1.5; if (sea ? h > 9 || h < -1.6 : slope < 0.25 && r() > 0.22) continue;
      if (s > 0.7 && h > 0.4) solids.get(ci).push({ x, z, r: s * 0.85 }); lists[i % 2].push([x, h - s * 0.18, z, r() * 6.28, [s * (0.8 + r() * 0.6), s * (0.7 + r() * 0.5), s], (r() - 0.5) * 0.7, (r() - 0.5) * 0.7]);
    }
    lists.forEach((l, i) => { const m = instanced('rocks', boulders[i], materials.rock, l, ox, oz, true); if (m) group.add(m); });
  }

  geo.chevronFlip = geo.chevron.clone().scale(-1, 1, 1); { const ix = geo.chevronFlip.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }
  geo.railEye = mergeGeometries([box(0.03, 0.09, 0.03, 0, 0, 0, [0.2, 0.2, 0.2]), box(0.07, 0.09, 0.034, 0.02, 0, 0, [9, 8.2, 6.2])]);
  void pool;

  // Building a slice takes several milliseconds, much more on a phone, so while driving it is spread over about ten
  // frames. Nothing shared (`f`, `info`) may be relied on across a `yield`; the height arrays belong to the one job.
  let job = null;
  function* build(ci) {
    const z = ci * CHUNK; road.at(road.sAtZ(z), f);
    const ox = Math.round(f.x / 64) * 64, oz = z, group = new THREE.Group(); group.userData = { ox, oz };
    solids.set(ci, []); yield* buildLand(ci, group, ox, oz); yield; buildRoad(ci, group, ox, oz); buildSpur(ci, group, ox, oz); { const faces = buildFork(road.sAtZ(z), road.sAtZ(z + CHUNK), ox, oz); if (faces.length) { const m = new THREE.Mesh(mergeGeometries(faces.map(g => g.index ? g.toNonIndexed() : g)), dressed); m.geometry.computeBoundingSphere(); m.name = 'dress'; m.castShadow = m.receiveShadow = true; group.add(m); } } yield; const built = yield* dress({ road, terrain, seed, s0: road.sAtZ(z), s1: road.sAtZ(z + CHUNK), ox, oz, solids: solids.get(ci) }), more = [yield* farmland({ road, terrain, seed, s0: road.sAtZ(z), s1: road.sAtZ(z + CHUNK), ox, oz, solids: solids.get(ci) }), yield* village({ road, terrain, s0: road.sAtZ(z), s1: road.sAtZ(z + CHUNK), ox, oz, solids: solids.get(ci) })].filter(Boolean); for (const e of more) for (const [name, g] of [['dress', e.main], ['dressFine', e.fine]]) if (g) { g.computeBoundingSphere(); const m = new THREE.Mesh(g, dressed); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m); } if (built) for (const [name, g] of [['dress', built.main], ['dressFine', built.fine], ['dressOpen', built.airy]]) if (g) { g.computeBoundingSphere(); const m = new THREE.Mesh(g, dressed); m.name = name; m.castShadow = name !== 'dressOpen'; m.receiveShadow = true; group.add(m); } const lamps = [built, ...more].flatMap(e => e?.pools ?? []), moving = [built, ...more].flatMap(e => e?.live ?? []); if (lamps.length) { const m = new THREE.InstancedMesh(pool0.geometry, pool0.material, lamps.length); lamps.forEach((p, i) => m.setMatrixAt(i, m4.makeTranslation(...p))); m.name = 'pools'; m.renderOrder = 3; m.computeBoundingSphere(); group.add(m); }
    { const b = boards({ terrain, s0: road.sAtZ(z), s1: road.sAtZ(z + CHUNK), ox, oz, solids: solids.get(ci) }); if (b) for (const [name, g, mat] of [['dress', b.main, dressed], ['boards', b.faces, painted]]) { const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = name === 'dress'; m.receiveShadow = true; group.add(m); } }
    if (moving.length) for (const [kind, o] of Object.entries(alive.kinds)) { const l = moving.filter(a => a[0] === kind); if (!l.length) continue; const m = instanced(kind, o.geometry, o.material, l.map(a => a.slice(1)), 0, 0, o.shadow); m.receiveShadow = false; if (o.material.transparent) m.renderOrder = 965; group.add(m); } yield; buildRocks(ci, group, ox, oz); yield; const trees = vegetation.plant(ci);
    group.position.set(ox - origin.x, 0, oz - origin.z); group.updateMatrixWorld(true);
    group.traverse(o => { if (o !== group) o.matrixAutoUpdate = false; });
    if (lite) yield* ease(group, true); root.add(group); const chunk = { ci, group, trees, block: null }; chunks.set(ci, chunk);
    const b = blocks.get(Math.floor(ci / BLOCK)); if (b) { strip(chunk); chunk.block = b; b.left.add(ci); }
  }
  const finish = () => { while (!job.steps.next().done); job = null; };

  // Six neighbouring slices share their meshes: the same triangles for about a sixth of the draw commands, which is
  // what keeps a phone's processor busy.
  const BLOCK = 6, blocks = new Map(), kind = o => o.isInstancedMesh ? `${o.name}|${o.geometry.uuid}` : o.name;
  const free = o => { const e = o.userData.easy; if (e) { for (const g of new Set([e.full, e.near, e.far])) g.dispose(); } else if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); };
  // --- Lite (easy.js): the same stretch once more, lighter. The full one stays beside it, unseen, for the other levels.
  let lite = false;
  function* ease(group, slice) {
    if (group.userData.eased) return; for (const o of [...group.children]) if (o.geometry.userData.grid && !o.userData.easy) { o.userData.easy = { full: o.geometry, ...yield* (o.name === 'land' ? easyLand : easySea)(o.geometry) }; yield; }
    if (slice) return; group.userData.eased = true; for (const name in STILL) { const list = group.children.filter(o => STILL[name].includes(o.name)); if (!list.length) continue; const m = yield* fuse(list, still); m.name = name; m.visible = false; group.add(m); m.updateMatrixWorld(true); yield; } if (lite) dressAs(group);
  }
  { const seed = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['aTone', 4]]) seed.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k)); const m = new THREE.Mesh(seed, still); m.name = 'still-shader'; m.visible = false; m.receiveShadow = true; root.add(m); } // so that its shader is made with the others
  // The same for whatever stands only here and there: without this the first street lamp, camp fire or film screen stops the game while its shader is made.
  { const one = new THREE.PlaneGeometry(0.01, 0.01), add = (m, name) => { m.name = `${name}-shader`; m.visible = false; m.receiveShadow = !/pools|fire|smoke|screen/.test(name); m.castShadow = false; root.add(m); }; geo.shaderOnly = color(one, 1, 1, 1);
    add(new THREE.InstancedMesh(one, pool0.material, 1), 'pools'); for (const [k, o] of Object.entries(alive.kinds)) { const m = new THREE.InstancedMesh(one, o.material, 1); add(m, k); m.receiveShadow = false; } add(new THREE.Mesh(one, dressed), 'dress'); add(new THREE.Mesh(one, painted), 'boards'); add(new THREE.InstancedMesh(one, materials.props, 1), 'props'); add(new THREE.InstancedMesh(one, materials.rock, 1), 'rock'); for (const m of [new THREE.Mesh(one, materials.metal), new THREE.InstancedMesh(one, materials.metal, 1)]) add(m, 'metal'); }
  const merged = new Set(Object.values(STILL).flat());
  /** Show a stretch the way the level wants it. Which parts are near enough to be seen is for `reach`. */
  function dressAs(group) { const on = lite && group.userData.eased; for (const o of group.children) { if (merged.has(o.name)) o.userData.off = on; else if (STILL[o.name]) o.userData.off = !on; if (o.userData.off !== undefined) o.visible = !o.userData.off; } }
  function setLite(on) { if (on === lite) return; lite = on; for (const c of [...chunks.values(), ...blocks.values()]) dressAs(c.group); lastHere = null; }
  function strip(c) { for (const o of [...c.group.children]) { c.group.remove(o); free(o); } }
  function* join(bi) { // one kind of thing per frame; the slices stay in view until all of it is ready
    const list = Array.from({ length: BLOCK }, (_, i) => chunks.get(bi * BLOCK + i)); if (list.some(c => !c || c.block)) return;
    const { ox, oz } = list[0].group.userData, group = new THREE.Group(), block = { bi, group, left: new Set(list.map(c => c.ci)) }, kinds = new Map(); group.userData = { ox, oz };
    for (const c of list) for (const o of c.group.children) { const k = kind(o); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push([o, c.group.userData.ox - ox, c.group.userData.oz - oz]); }
    for (const from of kinds.values()) {
      const first = from[0][0]; let m;
      if (first.isInstancedMesh) {
        m = new THREE.InstancedMesh(first.geometry, first.material, from.reduce((n, [o]) => n + o.count, 0)); let at = 0;
        for (const [o, dx, dz] of from) { const a = m.instanceMatrix.array; a.set(o.instanceMatrix.array, at * 16); for (let i = 0; i < o.count; i++, at++) { a[at * 16 + 12] += dx; a[at * 16 + 14] += dz; } } m.computeBoundingSphere();
      } else { const g = mergeGeometries(from.map(([o, dx, dz]) => { const f = o.userData.easy?.full ?? o.geometry, c = f.clone(); c.userData = {}; return c.translate(dx, 0, dz); })); g.computeBoundingSphere(); const grids = from.map(([o]) => (o.userData.easy?.full ?? o.geometry).userData.grid); if (grids.every(Boolean)) { let at = 0; g.userData = { grid: { ...grids[0], parts: from.map(([o], i) => { const first = at; at += o.geometry.attributes.position.count; return [first, grids[i].parts[0][1]]; }) } }; } else g.userData = {}; m = new first.constructor(g, first.material); }
      m.name = first.name; m.renderOrder = first.renderOrder; m.castShadow = first.castShadow; m.receiveShadow = first.receiveShadow; m.matrixAutoUpdate = false; group.add(m); yield;
    }
    if (list.some(c => chunks.get(c.ci) !== c)) { group.children.forEach(free); return; } // one was dropped meanwhile
    if (lite) yield* ease(group); if (list.some(c => chunks.get(c.ci) !== c)) { group.children.forEach(free); return; }
    list.forEach(c => { strip(c); c.block = block; }); group.position.set(ox - origin.x, 0, oz - origin.z); group.updateMatrixWorld(true); root.add(group); blocks.set(bi, block); reach(group, bi * BLOCK, bi * BLOCK + BLOCK - 1);
  }
  // Small roadside things stop drawing long before they stop being visible.
  function reach(group, a, b) { const away = Math.max(a - lastHere, lastHere - b, 0) * CHUNK; for (const o of group.children) { const limit = REACH[o.name], e = o.userData.easy; if (o.userData.off) o.visible = false; else if (limit) o.visible = away <= limit; if (e) o.geometry = lite ? (away > FAR ? e.far : e.near) : e.full; } }
  function drop(ci) {
    const c = chunks.get(ci), b = c.block; root.remove(c.group);
    strip(c); chunks.delete(ci); solids.delete(ci); vegetation.uproot(ci);
    if (b) { b.left.delete(ci); if (!b.left.size) { root.remove(b.group); b.group.children.forEach(free); blocks.delete(b.bi); } }
  }

  // Past the last slice of coast the sea simply carries on, inland as well: from the pass the eye clears the coastline, and
  // any gap there shows as a slanting cut in the horizon.
  const wings = new THREE.BufferGeometry(); wings.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3)); wings.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); wings.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(8).fill(30), 1)); wings.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const farSea = new THREE.Mesh(wings, materials.sea); farSea.name = 'far-sea'; farSea.renderOrder = 949; farSea.frustumCulled = false; root.add(farSea); let ends = '';
  function stretch(here) {
    let a = here, b = here; while (chunks.has(a - 1)) a--; while (chunks.has(b + 1)) b++; const key = `${a}|${b}|${origin.x}|${origin.z}`; if (key === ends) return; ends = key; const p = wings.attributes.position;
    [[a * CHUNK, -1], [(b + 1) * CHUNK, 1]].forEach(([z, dir], w) => { road.at(road.sAtZ(z), f); const x = f.x + 40000, y = f.x - 40000; [[x, z], [y, z], [x, z + dir * 40000], [y, z + dir * 40000]].forEach(([px, pz], i) => p.setXYZ(w * 4 + i, px - origin.x, 0, pz - origin.z)); }); p.needsUpdate = true;
  }
  /** Keep the world built around z; at most `budget` new slices per call. It starts on a whole block, or the slices behind the
   *  car could never be joined. */
  function update(carZ, { ahead = 3200, behind = 640, budget = 1 } = {}) {
    const lo = Math.max(Math.floor((carZ - behind) / CHUNK / BLOCK) * BLOCK, Math.floor(first / CHUNK)), hi = Math.floor((carZ + ahead) / CHUNK), here = Math.floor(carZ / CHUNK); let built = 0;
    for (const ci of chunks.keys()) if (ci < lo - 2 || ci > hi + 2) { drop(ci); break; }
    const next = () => { for (let r = 0; r <= hi - here + 1; r++) for (const ci of r ? [here + r, here - r] : [here]) if (ci >= Math.max(0, lo) && ci <= hi && !chunks.has(ci)) return ci; return null; }; let done = false;
    if (budget > 1) { if (job) { finish(); built++; } while (built < budget) { const ci = next(); if (ci === null) break; job = { steps: build(ci) }; finish(); built++; } done = built > 0; if (!built) for (const ci of chunks.keys()) { const j = join(Math.floor(ci / BLOCK)); while (!j.next().done); } }
    else { if (!job) { const ci = next(); if (ci !== null) job = { steps: build(ci) }; } if (job) { built = 1; if (job.steps.next().done) { job = null; done = true; } } else for (const [ci, c] of chunks) if (!c.block && Array.from({ length: BLOCK }, (_, i) => chunks.get(Math.floor(ci / BLOCK) * BLOCK + i)).every(q => q && !q.block)) { job = { steps: join(Math.floor(ci / BLOCK)) }; break; }
      if (!job && lite) for (const b of blocks.values()) if (!b.group.userData.eased) { job = { steps: ease(b.group) }; break; } }
    if (here !== lastHere || done) { lastHere = here; for (const c of chunks.values()) if (!c.block) reach(c.group, c.ci, c.ci); for (const b of blocks.values()) reach(b.group, b.bi * BLOCK, b.bi * BLOCK + BLOCK - 1); }
    stretch(here); return built;
  }
  /** Every piece of land, to be sent to the graphics chip one by one. */
  const pieces = () => [...new Set([...chunks.values()].map(c => (c.block ?? c).group))].flatMap(g => g.children);
  /** Put every slice where render space now is. */
  function settle() { for (const c of [...chunks.values(), ...blocks.values()]) { c.group.position.set(c.group.userData.ox - origin.x, 0, c.group.userData.oz - origin.z); c.group.updateMatrixWorld(true); } if (lastHere !== null) stretch(lastHere); }
  /** Move render space so coordinates near the car stay small. True if it moved. */
  function rebase(x, z) {
    const nx = Math.round(x / ORIGIN_STEP) * ORIGIN_STEP, nz = Math.round((z - origin.phase) / ORIGIN_STEP) * ORIGIN_STEP + origin.phase;
    if (Math.abs(x - origin.x) < ORIGIN_STEP * 0.75 && Math.abs(z - origin.z) < ORIGIN_STEP * 0.75) return false;
    origin.x = nx; origin.z = nz; settle(); return true;
  }
  /** All land gone, to make room; the materials stay, or the next land would have to compile them again. */
  function* clear() { job = null; farSea.visible = false; root.visible = false; for (const ci of [...chunks.keys()]) { drop(ci); yield; } }
  function dispose() { for (const ci of [...chunks.keys()]) drop(ci); wings.dispose(); Object.values(geo).forEach(g => g.dispose()); boulders.forEach(g => g.dispose()); wireMat.dispose(); dressed.dispose(); painted.dispose(); still.dispose(); pool0.geometry.dispose(); alive.dispose(); }
  function near(x, z, reach, out) { const c = Math.floor(z / CHUNK); for (let i = c - 1; i <= c + 1; i++) for (const o of solids.get(i) ?? []) if (Math.abs(o.x - x) < reach && Math.abs(o.z - z) < reach) out.push(o); return out; }
  return { root, chunks, blocks, near, setLite, update, rebase, settle, clear, pieces, get busy() { return !!job; }, dispose };
}
void hash2;
