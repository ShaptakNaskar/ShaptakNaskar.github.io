// Draws the boards beside the road (sim/boards.js says where). Legs, backs and lamps join the mesh of their slice of road.
// The faces share one picture: every advert is drawn once into its own cell, in two channels: how much of a point is
// letters, how much is the second colour. The real colours come with each board (alpha 1.01 tells the last pass to leave the lettering alone, see post.js), so an advert costs next to nothing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ADVERTS } from '../sim/adverts.js';
import { FORMS } from '../sim/boards.js';
import { ART } from './boardArt.js';
import { APPLY_LIGHTS, HEADLIGHTS, V_WORLD, V_WORLD_POST } from './ground.js';
import { patch } from './shared.js';

const FACES = [['Board Poster', 'board_poster.woff2'], ['Board Slab', 'board_slab.woff2'], ['Board Script', 'board_script.woff2']], SIZE = 2048, BIG = [512, 204.8], SMALL = [256, 128];
/** Board, letters, second colour. Letters and second colour must both stand out from the board: the punch line may be cut out of either. */
export const COLOURS = [['#f3e9d2', '#1d1b1a', '#b3261a'], ['#12324a', '#f6f1e4', '#f2b632'], ['#f0b52b', '#1b1a18', '#8c1c13'], ['#0f4a3c', '#f4efdf', '#f3c14b'], ['#b22a1c', '#fff4dc', '#ffd05a'], ['#e7efe9', '#123a35', '#b8431c'], ['#2b2140', '#f7ecd8', '#ff9a6b'], ['#f2d9c6', '#2a2433', '#9c2f4d'], ['#16171a', '#f5efe2', '#e8a02e'], ['#cfe3ea', '#14283c', '#a8321f']];
const SIGNS = [['#0d4f8b', '#f7f4ea', '#f7f4ea'], ['#f4efe0', '#1c1b1a', '#1c1b1a'], ['#7c1f16', '#f8efdb', '#f8efdb'], ['#f0c33c', '#191816', '#191816'], ['#1f5138', '#f6f1e0', '#f6f1e0']];
const list = ADVERTS.map((a, i) => ({ ...a, i })), bigs = list.filter(a => !a.row), lines = list.filter(a => a.row).flatMap(a => a.say.map((say, line) => ({ i: a.i, line, say })));
const BIG_ROWS = Math.ceil(bigs.length / 4), TOP = BIG_ROWS * BIG[1], HIGH = Math.max(SIZE, Math.ceil((TOP + Math.ceil(lines.length / 8) * SMALL[1]) / 256) * 256);
const cells = new Map(); bigs.forEach((a, n) => cells.set(`${a.i}|0`, [(n % 4) * BIG[0], Math.floor(n / 4) * BIG[1], ...BIG])); lines.forEach((l, n) => cells.set(`${l.i}|${l.line}`, [(n % 8) * SMALL[0], TOP + Math.floor(n / 8) * SMALL[1], ...SMALL]));
/** Which colours an advert has: always the same ones, and its own if it brings them. */
const coloursOf = a => a.colours ?? (a.row ? SIGNS[a.i % SIGNS.length] : COLOURS[(a.i * 7) % COLOURS.length]);

const INK = '#f00', MARK = '#0f0', CUT = '#000', title = s => s.toLowerCase().replace(/(^|[\s-])\w/g, c => c.toUpperCase());
/** The largest letters in which these lines fill a box, one line under the other, each as high as the next. Returns the height of a capital. */
function fill(g, rows, x, y, w, h, face, colour, most = 1e9) {
  const say = face === 2 ? rows.map(title) : rows; g.font = `100px '${FACES[face][0]}', Impact, 'Arial Narrow', sans-serif`; g.textBaseline = 'alphabetic'; const cap = g.measureText('H').actualBoundingBoxAscent / 100, wide = Math.max(...say.map(s => g.measureText(s).width)) / 100, lead = 1.24, low = say.some(s => /,/.test(s)) ? 0.16 : face === 2 ? 0.3 : 0;
  const size = Math.min(w / wide, h / (cap * ((say.length - 1) * lead + 1 + low)), most / cap), C = cap * size, all = C * ((say.length - 1) * lead + 1); g.font = g.font.replace('100px', `${size}px`); g.fillStyle = colour; g.textAlign = 'center'; let base = y + (h - all - (face === 2 ? C * 0.2 : 0)) / 2 + C; for (const s of say) { g.fillText(s, x + w / 2, base); base += C * lead; } return C;
}
/** A headline in as many lines as make it largest. */
function broken(g, words, w, h, face) { let best = [words.join(' ')], top = 0; for (let m = 0; m < 1 << (words.length - 1); m++) { const rows = [words[0]]; for (let i = 1; i < words.length; i++) if (m & (1 << (i - 1))) rows.push(words[i]); else rows[rows.length - 1] += ` ${words[i]}`; if (rows.length > 3) continue; g.font = `100px '${FACES[face][0]}', Impact, sans-serif`; const wide = Math.max(...rows.map(r => g.measureText(face === 2 ? title(r) : r).width)), size = Math.min(w / wide, h / (rows.length * 95)); if (size > top) { top = size; best = rows; } } return best; }
function picture(g, name, x, y, size) {
  const k = size / 100, draw = colour => d => { g.fillStyle = colour; g.fill(new Path2D(d), 'evenodd'); }, line = colour => (d, w, round) => { g.strokeStyle = colour; g.lineWidth = w; g.lineCap = g.lineJoin = round ? 'round' : 'butt'; g.stroke(new Path2D(d)); };
  g.save(); g.translate(x, y); g.scale(k, k); ART[name]({ ink: draw(INK), mark: draw(MARK), cut: draw(CUT), inkLine: line(INK), markLine: line(MARK), cutLine: line(CUT) }); g.restore();
}
/** How high the capitals of the headline and of the punch line are, as shares of the board's height: the tests in the browser read this. */
export const sizes = new Map();
function drawBig(g, a, [x0, y0, W, H]) {
  const n = a.i, face = [0, 1, 0, 2][n % 4], style = n % 3, m = 9, words = a.say.slice(0, -1).join(' ').split(' '), punch = a.say[a.say.length - 1], left = n % 2 === 0, band = 60, art = a.art ? H - band - m * 2 - 6 : 0; let head, foot;
  g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.translate(x0, y0); g.fillStyle = CUT; g.fillRect(0, 0, W, H);
  if (style === 0) { // the punch line cut out of a band right across
    g.fillStyle = MARK; g.fillRect(m, H - band - m + 2, W - m * 2, band - 2); foot = fill(g, [punch], m + 12, H - band - m + 2, W - m * 2 - 24, band - 2, 0, CUT, 39);
  } else if (style === 1) { // a line round the edge
    g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(m - 1, m - 1, W - m * 2 + 2, H - m * 2 + 2); foot = fill(g, [punch], m + 14, H - band - m, W - m * 2 - 28, band - 8, 0, MARK, 40);
  } else { g.fillStyle = INK; g.fillRect(m, H - band - m, W - m * 2, 4); g.fillRect(m, H - m - 3, W - m * 2, 3); foot = fill(g, [punch], m + 8, H - band - m + 6, W - m * 2 - 16, band - 11, 0, INK, 40); }
  const y = m + 5, h = H - band - m * 2 - 17, w = W - m * 2 - 24 - (art ? art + 14 : 0), x = m + 12 + (left && art ? art + 14 : 0); if (art) picture(g, a.art, left ? m + 12 : W - m - 12 - art, y - 1, art);
  head = fill(g, broken(g, words, w, h, face), x, y, w, h, face, INK, 66); g.restore(); sizes.set(`${a.i}|0`, [head / H, foot / H]);
}
function drawSmall(g, l, [x0, y0, W, H]) {
  g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.translate(x0, y0); g.fillStyle = CUT; g.fillRect(0, 0, W, H); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 9); g.stroke();
  if (l.say) { const words = l.say.split(' '); sizes.set(`${l.i}|${l.line}`, [fill(g, broken(g, words, W - 44, H - 38, 0), 22, 18, W - 44, H - 36, 0, INK, 58) / H]); } g.restore();
}
function sheet() {
  const c = document.createElement('canvas'); c.width = SIZE; c.height = HIGH; const g = c.getContext('2d', { alpha: false }), t = new THREE.CanvasTexture(c); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const draw = () => { for (const a of bigs) drawBig(g, a, cells.get(`${a.i}|0`)); for (const l of lines) drawSmall(g, l, cells.get(`${l.i}|${l.line}`)); t.needsUpdate = true; }; return { t, draw, c };
}
let shared = null;
/** Loads the lettering and draws the sheet; once for the whole game. Without the fonts it is drawn in what the system has. */
export function readyBoards() {
  shared ??= (async () => { const s = sheet(); if (typeof FontFace !== 'undefined') await Promise.all(FACES.map(([name, file]) => { const f = new FontFace(name, `url(${import.meta.env?.BASE_URL ?? '/'}zendrive/${file})`); return f.load().then(() => document.fonts.add(f), () => {}); })); s.draw(); return s; })(); return shared;
}

/** The faces. Where the picture is magnified its soft edges are drawn sharp again, so letters stay crisp right up to the board. */
export function createBoardMaterial() {
  const uniforms = { tBoard: { value: null } }; readyBoards().then(s => { uniforms.tBoard.value = s.t; });
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.62 }), 'zd-board', { uniforms, vPars: `${V_WORLD} attribute vec2 aCell;attribute vec4 aBoard;attribute vec3 aInk,aMark;varying vec2 vCell;varying vec4 vBoard;varying vec3 vInk,vMark;`, vPost: `${V_WORLD_POST} vCell=aCell;vBoard=aBoard;vInk=aInk;vMark=aMark;`, fPars: `${HEADLIGHTS} varying vec2 vCell;varying vec4 vBoard;varying vec3 vInk,vMark;uniform sampler2D tBoard;`,
    fMap: `vec2 bx=dFdx(vCell),by=dFdy(vCell),bt=.25*(texture2D(tBoard,vCell+.125*bx+.375*by,-1.).rg+texture2D(tBoard,vCell-.125*bx-.375*by,-1.).rg+texture2D(tBoard,vCell+.375*bx-.125*by,-1.).rg+texture2D(tBoard,vCell-.375*bx+.125*by,-1.).rg);vec2 bd=fwidth(vCell)*vec2(${SIZE}.,${HIGH}.);float bk=clamp(1./max(max(bd.x,bd.y),1e-4),1.,8.);bt=clamp((bt-.5)*bk+.5,0.,1.);float bs=max(bt.x+bt.y,1.);bt/=bs;float bw=texture2D(uNoise,vWp.xz/7.+vWp.y*.13).r;diffuseColor.rgb=(vBoard.rgb*(1.-bt.x-bt.y)+vInk*bt.x+vMark*bt.y)*(.86+.20*bw);`,
    fRough: 'roughnessFactor=mix(roughnessFactor,.35,uWet*.7);', fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(uNight*vBoard.a+uAmbient*.35*(1.-uNight));', fLight: APPLY_LIGHTS, fEnd: 'gl_FragColor.a=1.01;' });
}

const STEEL = [0.26, 0.27, 0.28], BACK = [0.15, 0.155, 0.16], WOOD = [0.24, 0.17, 0.11], LAMP = [0.5, 0.05, 2], TRIM = [0.55, 0.55, 0.53], c3 = new THREE.Color(), linear = h => c3.set(h).toArray();
const coloured = (g, c) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
/** One side of a board. The reader looks along +z before it is turned, so +x is on their left. */
function face(o, line, back) {
  const A = list[o.advert], [x, y, w, h] = cells.get(`${o.advert}|${line}`), pad = 1.5, u0 = (x + pad) / SIZE, u1 = (x + w - pad) / SIZE, v0 = (y + pad) / HIGH, v1 = (y + h - pad) / HIGH, W = o.w / 2, H = o.h / 2, z = back ? 0.1 : -0.1, g = new THREE.BufferGeometry(), k = coloursOf(A).map(linear), rep = v => new THREE.BufferAttribute(new Float32Array(Array.from({ length: 6 }, () => v).flat()), v.length);
  const p = back ? [[-W, H, u0, v0], [-W, -H, u0, v1], [W, -H, u1, v1], [W, H, u1, v0]] : [[W, H, u0, v0], [W, -H, u0, v1], [-W, -H, u1, v1], [-W, H, u1, v0]], six = [0, 1, 2, 0, 2, 3].map(i => p[i]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(six.flatMap(q => [q[0], q[1], z]), 3)); g.setAttribute('normal', rep([0, 0, back ? 1 : -1])); g.setAttribute('aCell', new THREE.Float32BufferAttribute(six.flatMap(q => [q[2], q[3]]), 2)); g.setAttribute('aBoard', rep([...k[0], o.form === 'row' ? 0.07 : 0.2])); g.setAttribute('aInk', rep(k[1])); g.setAttribute('aMark', rep(k[2])); return g;
}
/** Every board in the slice of road from s0 to s1: { main, faces, solids }, or null. Heights in the world; x and z less (ox, oz). */
export function boards({ terrain, s0, s1, ox, oz, solids }) {
  const here = terrain.boards.between(s0, s1); if (!here.length) return null; const main = [], faces = [];
  for (const o of here) {
    const F = FORMS[o.form], row = o.form === 'row', mid = o.y + o.h / 2, set = g => g.rotateY(o.turn).translate(o.x - ox, mid, o.z - oz), box = (w, h, d, x, y, z, c) => main.push(set(coloured(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c))), W = o.w, H = o.h;
    faces.push(set(face(o, o.line, false)), set(face(o, o.back, true))); box(W, H, 0.16, 0, 0, 0, BACK); const t = row ? 0.05 : 0.14; for (const e of [-1, 1]) { box(W + t * 2, t, 0.3, 0, e * (H + t) / 2, 0, row ? WOOD : TRIM); box(t, H, 0.3, e * (W + t) / 2, 0, 0, row ? WOOD : TRIM); }
    for (const l of o.legs) { const top = row ? H / 2 : -H / 2 + 0.1, foot = l.y - mid - 0.4, z = row ? 0.17 : 0; box(row ? 0.1 : 0.42, top - foot, row ? 0.1 : 0.42, l.l, (top + foot) / 2, z, row ? WOOD : STEEL); solids.push({ x: l.x, z: l.z, r: F.r }); }
    if (!row) { box(W * 0.94, 0.07, 0.75, 0, -H / 2 - 0.2, -0.75, STEEL); for (let i = -1; i <= 1; i++) { box(0.07, 0.07, 1.5, i * W * 0.32, -H / 2 - 0.27, -0.85, STEEL); box(1.1, 0.14, 0.3, i * W * 0.32, -H / 2 - 0.1, -1.55, LAMP); } } // where the painter stands, and the lamps
  }
  const one = l => { const g = mergeGeometries(l); l.forEach(x => x.dispose()); g.computeBoundingSphere(); return g; }; return { main: one(main), faces: one(faces) };
}
export const layout = { cells, SIZE, HIGH, coloursOf, list };
