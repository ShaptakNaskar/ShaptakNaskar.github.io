// Analogue instruments. One engine; each car brings its own face, drawn from the dash modelled inside it.
import { TACH } from '../sim/car.js';
import { VEHICLES } from '../sim/vehicles.js';
import { CLUSTERS, angleAt, createNeedle, drums, swing } from './dashModel.js';
import { signed } from './distance.js';
import { drawViewer } from './viewerIcon.js';

export const DASH = { w: 620, h: 300 };
export const hasDash = id => id in FACES;
export const dashSize = id => ({ w: FACES[id].w ?? DASH.w, h: FACES[id].h ?? DASH.h, small: !!FACES[id].w });
export const redline = id => TACH.redlineRPM * VEHICLES[id].engine.rev / 1000;

const at = (d, a, r) => [d.x + Math.sin(a) * r, d.y - Math.cos(a) * r];
const steps = (s, by) => Array.from({ length: Math.round(s.max / by) + 1 }, (_, i) => i * by);
function ticks(g, d, s, by, r0, r1, width, colour) { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); for (const v of steps(s, by)) { const a = angleAt(s, v); g.moveTo(...at(d, a, r0)); g.lineTo(...at(d, a, r1)); } g.stroke(); }
/** Numerals sit a fixed gap from the ticks whatever their width: r is where the nearest edge goes, inside or outside the scale. */
function numerals(g, d, s, r, font, colour, outside = false) { g.font = font; g.fillStyle = g.strokeStyle = colour; g.lineWidth = 0.7; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (const v of steps(s, s.label)) { const m = g.measureText(String(v)), a = angleAt(s, v), h = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent, u = Math.abs(Math.sin(a)), w = Math.abs(Math.cos(a)), reach = Math.min(m.width / 2 / Math.max(u, 1e-3), h / 2 / Math.max(w, 1e-3)) * 0.6 + (u * m.width / 2 + w * h / 2) * 0.4, [x, y] = at(d, a, outside ? r + reach : r - reach); g.fillText(String(v), x, y + h / 2); g.strokeText(String(v), x, y + h / 2); } }
function band(g, d, s, a, b, r, width, colour) { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.arc(d.x, d.y, r, angleAt(s, a) - Math.PI / 2, angleAt(s, b) - Math.PI / 2); g.stroke(); }
function text(g, s, x, y, font, colour, align = 'center') { g.font = font; g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }
function shape(g, pts, r) { g.beginPath(); const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; if (!i) g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.arcTo(b[0], b[1], c[0], c[1], r); } g.closePath(); }
/** A tapered pointer with a soft drop shadow, so it stands off the dial. */
function pointer(g, d, a, { tail, tip, w0, w1, colour, lift = 2.5 }) { const s = Math.sin(a), c = Math.cos(a), path = o => { g.beginPath(); for (const [r, w] of [[tail, -w0], [tip, -w1], [tip, w1], [tail, w0]]) g.lineTo(d.x + s * r + c * w + o, d.y - c * r + s * w + o * 1.4); g.closePath(); }; if (lift) { path(lift); g.fillStyle = 'rgb(0 0 0 / .42)'; g.fill(); } path(0); g.fillStyle = colour; g.fill(); }
function hub(g, d, r, inner, outer) { const k = g.createRadialGradient(d.x - r * 0.3, d.y - r * 0.4, 0, d.x, d.y, r); k.addColorStop(0, inner); k.addColorStop(1, outer); g.fillStyle = k; g.beginPath(); g.arc(d.x, d.y, r, 0, 7); g.fill(); }
/** Number, small unit and the overlook symbol, set as one centred line. */
function reading(g, [num, unit], x, y, { font, small, colour, icon = 0, gap = 6 }) { g.font = font; const a = g.measureText(num).width; g.font = small; const b = g.measureText(unit).width, all = icon + (icon ? gap : 0) + a + gap * 0.8 + b; let l = x - all / 2; if (icon) { g.fillStyle = colour; drawViewer(g, l + icon / 2, y - icon * 0.44, icon / 68); l += icon + gap; } text(g, num, l, y, font, colour, 'left'); g.strokeStyle = colour; g.lineWidth = 0.7; g.strokeText(num, l, y); text(g, unit, l + a + gap * 0.8, y, small, colour, 'left'); }

const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
/** Seven-segment characters, slightly slanted. Returns the width used. */
function segments(g, str, x, y, h, colour, ghost) { const w = h * 0.52, t = h * 0.13, k = h / 2; let l = 0; g.save(); g.transform(1, 0, -0.08, 1, x, y); for (const ch of str) { if (ch === '.') { g.fillStyle = colour; g.fillRect(l - t * 0.75, h - t, t, t); l += t * 0.9; continue; } const on = ch === 'R' ? 'eg' : ch === 'N' ? 'ceg' : SEG[+ch], S = { a: [t, 0, w - 2 * t, t], b: [w - t, t * 0.7, t, k - t], c: [w - t, k + t * 0.3, t, k - t], d: [t, h - t, w - 2 * t, t], e: [0, k + t * 0.3, t, k - t], f: [0, t * 0.7, t, k - t], g: [t, k - t / 2, w - 2 * t, t] }; for (const s in S) { g.fillStyle = on.includes(s) ? colour : ghost; g.fillRect(l + S[s][0], S[s][1], S[s][2], S[s][3]); } l += w + t * 1.3; } g.restore(); return l; }

const FACES = {
  // 1971: walnut, one big chrome speedometer with the small rev counter tucked beside it, and drums.
  // Drawn for its real size, about a sixth of the screen's width: five numbers, a thick pointer, no fine print.
  phoenix: {
    w: 330, h: 236, speed: { x: 218, y: 113 }, rev: { x: 58, y: 65 }, font: ['Dash Jost', 'dash_jost.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#b4f0d6' : '#f6f2e6', F = n => `600 ${n}px "Dash Jost", sans-serif`, wood = g.createLinearGradient(0, 0, 0, 236); wood.addColorStop(0, lit ? '#2c150b' : '#7a4424'); wood.addColorStop(0.5, lit ? '#1e0e07' : '#5a2f17'); wood.addColorStop(1, lit ? '#130804' : '#3c1d0d');
      g.fillStyle = '#0b0a09'; g.beginPath(); g.roundRect(0, 0, 330, 236, 15); g.fill(); g.save(); g.beginPath(); g.roundRect(4, 4, 322, 228, 11); g.clip(); g.fillStyle = wood; g.fillRect(0, 0, 330, 236);
      for (let i = 0; i < 46; i++) { const y0 = i * 5.4 - 4, k = Math.sin(i * 12.9898) * 43758.5453, r = k - Math.floor(k); g.strokeStyle = r > 0.5 ? `rgb(20 7 2 / ${0.12 + r * 0.28})` : `rgb(214 140 82 / ${lit ? 0.03 : 0.05 + r * 0.13})`; g.lineWidth = 0.9 + r * 2; g.beginPath(); for (let x = 0; x <= 330; x += 15) g.lineTo(x, y0 + Math.sin(x * 0.009 + r * 4) * 6 + Math.sin(x * 0.03 + i * 0.35) * 2); g.stroke(); } g.restore();
      const well = (x, y, r, rim) => { g.fillStyle = 'rgb(0 0 0 / .5)'; g.beginPath(); g.arc(x + 1.5, y + 4, r + rim + 1, 0, 7); g.fill(); const c = g.createLinearGradient(x, y - r - rim, x, y + r + rim); [[0, '#fbfaf4'], [0.3, '#a5a49e'], [0.48, '#3f4040'], [0.56, '#d6d5cd'], [1, '#6d6b66']].forEach(([t, k]) => c.addColorStop(t, k)); g.fillStyle = c; g.beginPath(); g.arc(x, y, r + rim, 0, 7); g.fill(); if (lit) { g.fillStyle = 'rgb(5 8 12 / .62)'; g.fill(); } const b = g.createRadialGradient(x, y - r * 0.5, 0, x, y, r); b.addColorStop(0, lit ? '#0e1a19' : '#1f2528'); b.addColorStop(1, '#0a0d0f'); g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      const S = this.speed, R = this.rev; well(S.x, S.y, 102, 6); ticks(g, S, speed, speed.tick, 91, 99, 3, ink); ticks(g, S, speed, speed.label, 84, 99, 5.5, ink); numerals(g, S, speed, 80, F(33), ink); text(g, mph ? 'mph' : 'km/h', S.x, S.y - 23, F(15), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 94, F(17), ink);
      well(R.x, R.y, 47, 5); band(g, R, rev, red, rev.max, 40, 9, '#e2472e'); ticks(g, R, rev, rev.tick, 35, 45, 3.4, ink);
      g.fillStyle = lit ? '#4a2610' : '#5f3215'; g.strokeStyle = lit ? '#cbbfa9' : '#f3ead8'; g.lineWidth = 2; g.beginPath(); g.roundRect(9, 187, 142, 41, 6); g.fill(); g.stroke();
    },
    live(g, { speed, rev, lit, trip, stop, gear, refused }) { const S = this.speed, R = this.rev, F = n => `600 ${n}px "Dash Jost", sans-serif`, ink = lit > 0.5 ? '#c9f4e0' : '#f6f2e6';
      const cells = drums(trip, 4), w = 19, hh = 27, x0 = S.x - w * 2, y0 = S.y + 53; g.save(); g.beginPath(); g.rect(x0, y0, w * 4, hh); g.clip(); cells.forEach((c, i) => { const last = i === 3; g.fillStyle = last ? '#e9e3d2' : '#050607'; g.fillRect(x0 + i * w, y0, w - 1, hh); const y = y0 + 22 - c.roll * hh, k = last ? '#101010' : ink; text(g, String(c.digit), x0 + i * w + w / 2 - 0.5, y, F(25), k); if (c.roll > 0.01) text(g, String((c.digit + 1) % 10), x0 + i * w + w / 2 - 0.5, y + hh, F(25), k); }); g.restore();
      text(g, gear, 58, 171, F(58), refused ? '#ff5a3c' : ink); reading(g, stop, 80, 219, { font: F(33), small: F(22), colour: '#fbf3e2', icon: 28, gap: 6 });
      const yellow = lit > 0.5 ? '#ffd15c' : '#f6c63f'; pointer(g, R, rev, { tail: -10, tip: 41, w0: 3.6, w1: 1.9, colour: yellow, lift: 2 }); hub(g, R, 7, '#5b5c5c', '#0c0d0e'); pointer(g, S, speed, { tail: -20, tip: 94, w0: 5.6, w1: 2.4, colour: yellow }); hub(g, S, 13, '#5b5c5c', '#0c0d0e'); },
  },
  // 1995: one moulded lens, red pointers, and olive liquid-crystal windows that glow amber at night. As in the car.
  saba: {
    w: 330, h: 212, speed: { x: 224, y: 101 }, rev: { x: 80, y: 80 }, font: ['Dash Barlow', 'dash_barlow.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#a9ecff' : '#f2f7f8', F = n => `600 ${n}px "Dash Barlow", sans-serif`, outer = [[16, 1], [314, 1], [329, 32], [300, 211], [30, 211], [1, 32]], inner = [[22, 8], [308, 8], [321, 33], [294, 204], [36, 204], [9, 33]];
      const hood = g.createLinearGradient(0, 0, 0, 212); hood.addColorStop(0, lit ? '#1b1a19' : '#5d5954'); hood.addColorStop(1, lit ? '#0f0e0e' : '#38352f'); shape(g, outer, 15); g.fillStyle = hood; g.fill(); shape(g, inner, 12); const k = g.createLinearGradient(0, 8, 0, 204); k.addColorStop(0, '#040607'); k.addColorStop(0.5, lit ? '#07100f' : '#0e1614'); k.addColorStop(1, '#050707'); g.fillStyle = k; g.fill();
      const S = this.speed, R = this.rev; ticks(g, S, speed, speed.tick, 76, 85, 3, ink); ticks(g, S, speed, speed.label, 70, 85, 5.5, ink); numerals(g, S, speed, 66, F(32), ink); text(g, mph ? 'mph' : 'km/h', S.x, S.y - 20, F(16), ink);
      for (let i = 0; i < 3; i++) { const a = red + (rev.max - red) * i / 3; band(g, R, rev, a, a + (rev.max - red) / 5, 51, 12, '#ff3524'); } ticks(g, R, rev, rev.tick, 45, 57, 3.6, ink);
      for (const [x, y, w, hh] of [[36, 155, 142, 42], [188, 155, 106, 42], [65, 103, 30, 42]]) { g.fillStyle = '#000'; g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, hh + 4, 4); g.fill(); g.fillStyle = lit ? '#e0a63a' : '#bdb15c'; g.beginPath(); g.roundRect(x, y, w, hh, 3); g.fill(); }
    },
    live(g, { speed, rev, lit, trip, stop, gear, unit, refused }) { const S = this.speed, R = this.rev, F = n => `600 ${n}px "Dash Barlow", sans-serif`, ink = '#141204', ghost = 'rgb(30 24 0 / .06)';
      const line = (x, y, h, num, u, icon) => { const w = [...num].reduce((s, c) => s + h * (c === '.' ? 0.117 : 0.689), 0); g.font = F(h * 0.76); const lead = icon ? 32 : 0, all = lead + w + 4 + g.measureText(u).width; let l = x - all / 2; if (icon) { g.fillStyle = ink; drawViewer(g, l + 13, y + h * 0.48, 0.38); l += lead; } segments(g, num, l + 2, y, h, ink, ghost); text(g, u, l + w + 5, y + h, F(h * 0.76), ink, 'left'); };
      line(107, 161, 30, ...stop, true); line(241, 164, 25, trip.toFixed(1), unit, false); segments(g, gear, 71, 109, 30, refused ? '#c01808' : ink, ghost);
      const colour = lit > 0.5 ? '#ff5a3c' : '#ff3a22'; for (const [d, a, tip, r, w] of [[R, rev, 53, 10, 3.4], [S, speed, 80, 14, 4.6]]) { pointer(g, d, a, { tail: 5, tip, w0: w, w1: w * 0.45, colour }); hub(g, d, r, '#2b2f2f', '#060707'); } },
  },
  // The concept car: its wedge of black glass, with two pointers sweeping one horizon.
  halcyon: {
    w: 330, h: 202, speed: { x: 165, y: 200 }, rev: { x: 165, y: 200 }, font: ['Dash Michroma', 'dash_michroma.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#ffc98a' : '#fff1dc', amber = lit ? '#ffa23c' : '#ffb257', F = n => `400 ${n}px "Dash Michroma", sans-serif`, outer = [[42, 1], [288, 1], [329, 201], [1, 201]], inner = [[48, 8], [282, 8], [320, 194], [10, 194]];
      const rim = g.createLinearGradient(0, 0, 0, 202); rim.addColorStop(0, lit ? '#1d1a19' : '#5a5654'); rim.addColorStop(0.25, lit ? '#121010' : '#2a2726'); rim.addColorStop(1, '#141212'); shape(g, outer, 14); g.fillStyle = rim; g.fill(); shape(g, inner, 10); const k = g.createRadialGradient(165, 210, 30, 165, 210, 210); k.addColorStop(0, '#120a05'); k.addColorStop(1, '#050506'); g.fillStyle = k; g.fill();
      const S = this.speed, R = this.rev; band(g, S, speed, 0, speed.max, 180, 2.4, amber); ticks(g, S, speed, speed.tick, 164, 180, 3.4, amber); ticks(g, S, speed, speed.label, 156, 180, 6.5, ink); numerals(g, S, speed, 150, F(23), ink); text(g, mph ? 'mph' : 'km/h', 165, 96, F(12), ink);
      band(g, R, rev, 0, red, 88, 4, amber); band(g, R, rev, red, rev.max, 86, 12, '#ff4a24'); ticks(g, R, rev, 2, 80, 91, 3.6, amber);
    },
    live(g, { speed, rev, trip, stop, gear, unit, lit, refused }) { const S = this.speed, R = this.rev, F = n => `400 ${n}px "Dash Michroma", sans-serif`, ink = lit > 0.5 ? '#ffd7a6' : '#fff1dc';
      pointer(g, R, rev, { tail: 62, tip: 93, w0: 3.6, w1: 3, colour: '#ffe0b0', lift: 0 }); pointer(g, S, speed, { tail: 112, tip: 181, w0: 6, w1: 3.6, colour: '#ff6a2b', lift: 0 }); text(g, gear, 165, 187, F(36), refused ? '#ff5a3c' : ink);
      reading(g, stop, 78, 187, { font: F(23), small: F(14), colour: ink, icon: 25, gap: 5 }); reading(g, [trip.toFixed(1), unit], 257, 187, { font: F(18), small: F(13), colour: ink, gap: 5 }); },
  },
};

export function createDash() {
  const faces = new Map(), fonts = new Map(); let speed = null, rev = null, was = null;
  const font = ([name, file], done) => { if (fonts.has(name) || typeof FontFace === 'undefined') return; const f = new FontFace(name, `url(${import.meta.env?.BASE_URL ?? '/'}zendrive/${file})`); fonts.set(name, f); f.load().then(() => { document.fonts.add(f); done(); }, () => {}); };
  function face(id, lit, mph, k) { const key = `${id}|${lit}|${mph}|${k.toFixed(3)}`; let c = faces.get(key); if (c) return c; if (faces.size > 5) faces.clear(); c = document.createElement('canvas'); const box = dashSize(id); c.width = Math.ceil(box.w * k); c.height = Math.ceil(box.h * k); const g = c.getContext('2d'), C = CLUSTERS[id]; g.scale(k, k); FACES[id].face(g, { lit, mph, speed: C.speed[mph ? 'mph' : 'kmh'], rev: C.rev, red: redline(id) }); faces.set(key, c); return c; }
  /** Draws into this car's own box (dashSize), already scaled by k. */
  function draw(g, id, h, dt, { mph, night, k }) {
    const F = FACES[id], C = CLUSTERS[id], S = C.speed[mph ? 'mph' : 'kmh']; font(F.font, () => faces.clear()); if (was !== id) { was = id; speed = createNeedle(C.settle.speed); rev = createNeedle(C.settle.rev); speed.x = h.speed; rev.x = h.rpm / 1000; }
    swing(speed, h.speed, dt); swing(rev, h.rpm / 1000, dt); const box = dashSize(id); g.clearRect(0, 0, box.w, box.h); g.globalAlpha = 1; g.drawImage(face(id, 0, mph, k), 0, 0, box.w, box.h); if (night > 0.01) { g.globalAlpha = Math.min(1, night); g.drawImage(face(id, 1, mph, k), 0, 0, box.w, box.h); g.globalAlpha = 1; }
    draw.angles = { speed: angleAt(S, speed.x), rev: angleAt(C.rev, rev.x) }; F.live(g, { lit: night, speed: draw.angles.speed, rev: draw.angles.rev, trip: h.trip / (mph ? 1609.34 : 1000), unit: mph ? 'mi' : 'km', stop: signed(h.overlook, mph), refused: h.refused, gear: h.reverse ? 'R' : h.gear ? String(h.gear) : 'N' });
  }
  return draw;
}
