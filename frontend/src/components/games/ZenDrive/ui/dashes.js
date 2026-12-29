// Analogue instruments. One engine; each car brings its own face, drawn from the dash modelled inside it.
import { TACH } from '../sim/car.js';
import { VEHICLES } from '../sim/vehicles.js';
import { CLUSTERS, angleAt, createNeedle, drums, swing } from './dashModel.js';
import { signed } from './distance.js';
import { drawStop } from './stopIcon.js';

let ahead = 'coin'; // what the next stop is for
const drawViewer = (g, x, y, k) => drawStop(g, ahead, x, y, k); export const setAhead = kind => { ahead = kind; };

export const hasDash = id => id in FACES;
export const dashSize = id => ({ w: FACES[id].w, h: FACES[id].h });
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

/** A round instrument in a bright bezel. */
function chromeWell(g, x, y, r, rim, lit, [top, edge], metal = ['#fbfaf4', '#a5a49e', '#3f4040', '#d6d5cd', '#6d6b66']) { g.fillStyle = 'rgb(0 0 0 / .5)'; g.beginPath(); g.arc(x + 1.5, y + 4, r + rim + 1, 0, 7); g.fill(); const c = g.createLinearGradient(x, y - r - rim, x, y + r + rim); metal.forEach((k, i) => c.addColorStop([0, 0.3, 0.48, 0.56, 1][i], k)); g.fillStyle = c; g.beginPath(); g.arc(x, y, r + rim, 0, 7); g.fill(); if (lit) { g.fillStyle = 'rgb(5 8 12 / .62)'; g.fill(); } const b = g.createRadialGradient(x, y - r * 0.5, 0, x, y, r); b.addColorStop(0, top); b.addColorStop(1, edge); g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
/** Rolling odometer drums; the last, in reversed colours, is tenths. */
function drumRow(g, trip, x, y, w, h, font, ink, [bg, lastInk, lastBg] = ['#050607', '#101010', '#e9e3d2']) { const base = y + h * 0.815; g.save(); g.beginPath(); g.rect(x, y, w * 4, h); g.clip(); drums(trip, 4).forEach((c, i) => { const last = i === 3, k = last ? lastInk : ink, cx = x + i * w + w / 2 - 0.5; g.fillStyle = last ? lastBg : bg; g.fillRect(x + i * w, y, w - 1, h); text(g, String(c.digit), cx, base - c.roll * h, font, k); if (c.roll > 0.01) text(g, String((c.digit + 1) % 10), cx, base - c.roll * h + h, font, k); }); g.restore(); }
const face = (name, weight) => n => `${weight} ${n}px "${name}", sans-serif`;
const T83 = face('Dash Chakra', 700), T67 = face('Dash Josefin', 700), T4X4 = face('Dash Oswald', 600), RALLY = face('Dash Saira', 700), BUS = face('Dash B612', 700);
const screw = (g, x, y, r, a, lit) => { g.fillStyle = lit ? '#3b3d3e' : '#a9abab'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgb(0 0 0 / .7)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - Math.cos(a) * r * 0.75, y - Math.sin(a) * r * 0.75); g.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75); g.stroke(); };

const FACES = {
  // 1971: walnut, one big chrome speedometer with the small rev counter tucked beside it, and drums.
  // Drawn for its real size, about a sixth of the screen's width: five numbers, a thick pointer, no fine print.
  phoenix: {
    w: 330, h: 236, bug: 100, speed: { x: 218, y: 113 }, rev: { x: 58, y: 65 }, font: ['Dash Jost', 'dash_jost.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#b4f0d6' : '#f6f2e6', F = n => `600 ${n}px "Dash Jost", sans-serif`, wood = g.createLinearGradient(0, 0, 0, 236); wood.addColorStop(0, lit ? '#2c150b' : '#7a4424'); wood.addColorStop(0.5, lit ? '#1e0e07' : '#5a2f17'); wood.addColorStop(1, lit ? '#130804' : '#3c1d0d');
      g.fillStyle = '#0b0a09'; g.beginPath(); g.roundRect(0, 0, 330, 236, 15); g.fill(); g.save(); g.beginPath(); g.roundRect(4, 4, 322, 228, 11); g.clip(); g.fillStyle = wood; g.fillRect(0, 0, 330, 236);
      for (let i = 0; i < 46; i++) { const y0 = i * 5.4 - 4, k = Math.sin(i * 12.9898) * 43758.5453, r = k - Math.floor(k); g.strokeStyle = r > 0.5 ? `rgb(20 7 2 / ${0.12 + r * 0.28})` : `rgb(214 140 82 / ${lit ? 0.03 : 0.05 + r * 0.13})`; g.lineWidth = 0.9 + r * 2; g.beginPath(); for (let x = 0; x <= 330; x += 15) g.lineTo(x, y0 + Math.sin(x * 0.009 + r * 4) * 6 + Math.sin(x * 0.03 + i * 0.35) * 2); g.stroke(); } g.restore();
      const well = (x, y, r, rim) => chromeWell(g, x, y, r, rim, lit, [lit ? '#0e1a19' : '#1f2528', '#0a0d0f']);
      const S = this.speed, R = this.rev; well(S.x, S.y, 102, 6); ticks(g, S, speed, speed.tick, 91, 99, 3, ink); ticks(g, S, speed, speed.label, 84, 99, 5.5, ink); numerals(g, S, speed, 77, F(26), ink); text(g, mph ? 'mph' : 'km/h', S.x - 4, S.y + 40, F(15), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 94, F(17), ink);
      well(R.x, R.y, 47, 5); band(g, R, rev, red, rev.max, 40, 9, '#e2472e'); ticks(g, R, rev, rev.tick, 35, 45, 3.4, ink);
      g.fillStyle = lit ? '#4a2610' : '#5f3215'; g.strokeStyle = lit ? '#cbbfa9' : '#f3ead8'; g.lineWidth = 2; g.beginPath(); g.roundRect(9, 187, 142, 41, 6); g.fill(); g.stroke();
    },
    live(g, { speed, rev, lit, trip, stop, gear, refused }) { const S = this.speed, R = this.rev, F = n => `600 ${n}px "Dash Jost", sans-serif`, ink = lit > 0.5 ? '#c9f4e0' : '#f6f2e6';
      drumRow(g, trip, S.x - 38, S.y + 53, 19, 27, F(25), ink);
      text(g, gear, 58, 171, F(58), refused ? '#ff5a3c' : ink); reading(g, stop, 80, 219, { font: F(33), small: F(22), colour: '#fbf3e2', icon: 28, gap: 6 });
      const yellow = lit > 0.5 ? '#ffd15c' : '#f6c63f'; pointer(g, R, rev, { tail: -10, tip: 41, w0: 3.6, w1: 1.9, colour: yellow, lift: 2 }); hub(g, R, 7, '#5b5c5c', '#0c0d0e'); pointer(g, S, speed, { tail: -20, tip: 94, w0: 5.6, w1: 2.4, colour: yellow }); hub(g, S, 13, '#5b5c5c', '#0c0d0e'); },
  },
  // 1983: no needles at all. Glowing tubes behind smoked glass: the speed in figures, the revs climbing the engine's own
  // power curve, as the digital options of those years had them. Tubes glow the same by day and by night.
  tiara: {
    w: 330, h: 155, bug: 0, digital: true, font: ['Dash Chakra', 'dash_chakra.woff2'], bars: 34,
    bar(i) { const u = i / 33, top = 101 - 61 * Math.sin(Math.min(1, u * 1.12) * Math.PI / 2) ** 1.5 + (u > 0.9 ? (u - 0.9) * 46 : 0), x = 20 + u * 289; return [u, x, top]; },
    face(g, { mph, red, rev }) {
      const k = g.createLinearGradient(0, 0, 0, 155); k.addColorStop(0, '#24272a'); k.addColorStop(1, '#0c0d0f'); g.fillStyle = k; g.beginPath(); g.roundRect(0, 0, 330, 155, 12); g.fill(); g.fillStyle = '#030605'; g.beginPath(); g.roundRect(7, 7, 316, 141, 7); g.fill();
      g.strokeStyle = 'rgb(92 245 200 / .06)'; g.lineWidth = 0.7; g.beginPath(); for (let x = 18; x < 316; x += 9.8) { g.moveTo(x, 13); g.lineTo(x, 142); } g.stroke();
      for (let i = 0; i < this.bars; i++) { const [u, x, top] = this.bar(i); g.fillStyle = u * rev.max >= red ? 'rgb(255 74 52 / .20)' : 'rgb(90 200 175 / .09)'; this.tube(g, x, top); }
      for (let v = 0; v <= rev.max; v++) text(g, String(v), 23 + v / rev.max * 289, 121, T83(10), v >= red ? '#ff4a34' : 'rgb(150 240 215 / .8)'); segments(g, '888', 24, 20, 46, 'rgb(90 200 175 / .07)', 'transparent'); text(g, mph ? 'mph' : 'km/h', 133, 32, T83(13), '#5cf5c8', 'left');
      g.strokeStyle = '#5cf5c8'; g.lineWidth = 1.3; g.beginPath(); g.roundRect(279, 126, 27, 18, 3); g.stroke(); },
    tube(g, x, top, wide = 0) { g.beginPath(); g.moveTo(x - wide, 109 + wide); g.lineTo(x + 6 + wide, 109 + wide); g.lineTo(x + 7 + wide, top - wide); g.lineTo(x + 1 - wide, top + 0.8 - wide); g.closePath(); g.fill(); },
    live(g, { now, red, trip, stop, gear, unit, refused, cruise, hot }) { const G = '#5cf5c8', on = now.rev / now.max;
      for (const wide of [1.6, 0]) for (let i = 0; i < this.bars; i++) { const [u, x, top] = this.bar(i); if (u > on || on < 0.02) break; const c = u * now.max >= red ? '255 74 52' : u > 0.74 ? '255 194 74' : '92 245 200'; g.fillStyle = `rgb(${c} / ${wide ? 0.22 : 1})`; this.tube(g, x, top, wide); }
      const v = String(now.shown), x = 24 + (3 - v.length) * (46 * 0.52 + 46 * 0.13 * 1.35); segments(g, v, x, 20, 46, G, 'transparent'); if (cruise) text(g, 'SET', 133, 48, T83(11), '#ffc24a', 'left');
      g.fillStyle = '#ffc24a'; drawViewer(g, 25, 136, 0.21); const w = segments(g, stop[0], 38, 127, 15, '#ffc24a', 'transparent'); text(g, stop[1], 42 + w, 142, T83(10), '#ffc24a', 'left'); const q = segments(g, trip.toFixed(1), 150, 127, 15, G, 'transparent'); text(g, unit, 154 + q, 142, T83(10), G, 'left'); text(g, gear, 292.5, 141, T83(17), refused || hot ? '#ff5a3c' : G); },
    // The same tubes as they sit in the car, set out for the opening of the wheel: its rim would hide the corners.
    seat: {
      bar(i) { const u = i / 33; return [u, 24 + u * 276, 121 - 52 * Math.sin(Math.min(1, u * 1.12) * Math.PI / 2) ** 1.4]; },
      tube(g, x, top, wide = 0) { g.fillRect(x - wide, top - wide, 6 + wide * 2, 124 - top + wide * 2); },
      face(g, { mph, red, rev }) { g.fillStyle = '#030605'; g.fillRect(0, 0, 330, 155); g.strokeStyle = 'rgb(92 245 200 / .05)'; g.lineWidth = 0.8; g.beginPath(); for (let x = 5; x < 330; x += 10) { g.moveTo(x, 0); g.lineTo(x, 155); } g.stroke();
        for (let i = 0; i < 34; i++) { const [u, x, top] = this.bar(i); g.fillStyle = u * rev.max >= red ? 'rgb(255 74 52 / .22)' : 'rgb(90 200 175 / .10)'; this.tube(g, x, top); } for (let v = 0; v <= rev.max; v++) text(g, String(v), 27 + v / rev.max * 276, 137, T83(12), v >= red ? '#ff4a34' : 'rgb(150 240 215 / .85)');
        segments(g, '888', 122, 8, 50, 'rgb(90 200 175 / .06)', 'transparent'); text(g, mph ? 'mph' : 'km/h', 218, 25, T83(13), '#5cf5c8', 'left'); },
      live(g, { now, red, trip, stop, gear, unit, refused, cruise, hot }) { const G = '#5cf5c8', on = now.rev / now.max; for (const wide of [1.5, 0]) for (let i = 0; i < 34; i++) { const [u, x, top] = this.bar(i); if (u > on || on < 0.02) break; const c = u * now.max >= red ? '255 74 52' : u > 0.74 ? '255 194 74' : '92 245 200'; g.fillStyle = `rgb(${c} / ${wide ? 0.22 : 1})`; this.tube(g, x, top, wide); }
        const v = String(now.shown); segments(g, v, 122 + (3 - v.length) * 50 * 0.6955, 8, 50, G, 'transparent'); if (cruise) text(g, 'SET', 100, 25, T83(12), '#ffc24a', 'right');
        g.fillStyle = '#ffc24a'; drawViewer(g, 68, 47, 0.23); text(g, `${stop[0]} ${stop[1]}`, 79, 53, T83(14), '#ffc24a', 'left'); text(g, gear, 232, 58, T83(30), refused || hot ? '#ff5a3c' : G); text(g, `${trip.toFixed(1)} ${unit}`, 165, 152, T83(11), 'rgb(92 245 200 / .85)'); },
    },
  },
  // 1967: one round clock in the middle of the car with a cream face, and two little ones beside it.
  // The openings are in the car but their faces are blank, so the faces are drawn from the period.
  lasley: {
    w: 330, h: 226, bug: 96, speed: { x: 165, y: 101 }, rev: { x: 44, y: 101 }, font: ['Dash Josefin', 'dash_josefin.woff2'],
    face(g, { lit, speed, rev, mph, red }) { const ink = lit ? '#04211c' : '#1b1712', cream = lit ? ['#8fd9c0', '#4d9c86'] : ['#fbf3dc', '#e2d5b2'], F = T67, S = this.speed, R = this.rev;
      const k = g.createLinearGradient(0, 40, 0, 164); k.addColorStop(0, lit ? '#17201d' : '#4f6a5c'); k.addColorStop(1, lit ? '#0a100e' : '#2b3d34'); g.fillStyle = '#0a0c0b'; g.beginPath(); g.roundRect(0, 44, 330, 114, 57); g.fill(); g.fillStyle = k; g.beginPath(); g.roundRect(3, 47, 324, 108, 54); g.fill(); g.strokeStyle = lit ? '#50544f' : '#d9d8cd'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(7, 51, 316, 100, 50); g.stroke();
      chromeWell(g, S.x, S.y, 93, 7, lit, cream); ticks(g, S, speed, speed.tick, 80, 89, 2.8, ink); ticks(g, S, speed, speed.label, 74, 89, 5, ink); numerals(g, S, speed, 68, F(28), ink); text(g, mph ? 'mph' : 'km/h', S.x - 4, S.y + 40, F(16), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 89, F(14), ink);
      chromeWell(g, R.x, R.y, 36, 5, lit, cream); band(g, R, rev, red, rev.max, 30, 8, '#c5301c'); ticks(g, R, rev, 1, 26, 34, 3, ink); chromeWell(g, 286, 101, 36, 5, lit, cream);
      g.fillStyle = lit ? '#4a2610' : '#5f3215'; g.strokeStyle = lit ? '#cbbfa9' : '#f3ead8'; g.lineWidth = 2; g.beginPath(); g.roundRect(182, 185, 144, 39, 6); g.fill(); g.stroke(); },
    live(g, { speed, rev, lit, trip, stop, gear, refused }) { const F = T67, S = this.speed, R = this.rev, ink = lit > 0.5 ? '#04211c' : '#1b1712', hand = lit > 0.5 ? '#0a1512' : '#14110d';
      drumRow(g, trip, S.x - 38, S.y + 51, 19, 26, F(25), '#f6f2e6', ['#12100d', '#f6f2e6', '#a5281a']); text(g, gear, 286, 118, F(50), refused ? '#d02a12' : ink); reading(g, stop, 254, 216, { font: F(34), small: F(22), colour: '#fbf3e2', icon: 28, gap: 6 });
      pointer(g, R, rev, { tail: -8, tip: 31, w0: 3.2, w1: 1.6, colour: hand, lift: 1.5 }); hub(g, R, 6, '#6d6c68', '#171614'); pointer(g, S, speed, { tail: -22, tip: 84, w0: 5, w1: 2, colour: hand }); hub(g, S, 12, '#8d8c86', '#1d1c1a'); },
  },
  // 1967: painted metal, screws, chrome rings, and a rev counter somebody bolted on later. The grey panel is the car's own.
  bokaroo: {
    w: 330, h: 218, bug: 101, speed: { x: 111, y: 109 }, rev: { x: 268, y: 60 }, font: ['Dash Oswald', 'dash_oswald.woff2'],
    face(g, { lit, speed, rev, mph, red }) { const ink = lit ? '#ffe7a8' : '#f7f5ec', F = T4X4, S = this.speed, R = this.rev;
      const k = g.createLinearGradient(0, 0, 0, 218); k.addColorStop(0, lit ? '#24272a' : '#8d949a'); k.addColorStop(1, lit ? '#121416' : '#555c62'); g.fillStyle = '#0c0d0e'; g.beginPath(); g.roundRect(0, 0, 330, 218, 7); g.fill(); g.fillStyle = k; g.beginPath(); g.roundRect(3, 3, 324, 212, 5); g.fill();
      for (let i = 0; i < 900; i++) { const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.531, x = (a - Math.floor(a)) * 324 + 3, y = (b - Math.floor(b)) * 212 + 3; g.fillStyle = i % 2 ? 'rgb(255 255 255 / .055)' : 'rgb(0 0 0 / .10)'; g.fillRect(x, y, 2.4, 1.8); } // hammered paint
      screw(g, 317, 206, 5, 0.7, lit); screw(g, 13, 13, 5, 2.1, lit); screw(g, 13, 205, 5, 0.2, lit);
      chromeWell(g, S.x, S.y, 97, 6, lit, [lit ? '#1d1a12' : '#1a1c1d', '#070808']); ticks(g, S, speed, speed.tick, 84, 94, 4, ink); ticks(g, S, speed, speed.label, 78, 94, 7, ink); numerals(g, S, speed, 71, F(26), ink); text(g, mph ? 'mph' : 'km/h', S.x - 4, S.y + 40, F(15), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 93, F(13), ink);
      g.fillStyle = lit ? '#1a1b1c' : '#2b2d2f'; g.fillRect(R.x - 9, R.y + 44, 18, 16); chromeWell(g, R.x, R.y, 46, 5, lit, ['#15171a', '#050606'], ['#3c3e40', '#26282a', '#0c0d0e', '#2f3133', '#121314']); band(g, R, rev, red, rev.max, 40, 9, '#e0301c'); ticks(g, R, rev, 1, 34, 44, 4, ink);
      g.fillStyle = '#0d0e0f'; for (const [x, y, w, h] of [[188, 172, 126, 40], [245, 118, 46, 51]]) { g.beginPath(); g.roundRect(x, y, w, h, 3); g.fill(); } },
    live(g, { speed, rev, lit, trip, stop, gear, refused }) { const F = T4X4, S = this.speed, R = this.rev, ink = lit > 0.5 ? '#ffe7a8' : '#f7f5ec';
      drumRow(g, trip, S.x - 38, S.y + 53, 19, 27, F(24), ink); text(g, gear, 268, 162, F(46), refused ? '#ff4a2c' : ink); reading(g, stop, 251, 205, { font: F(33), small: F(22), colour: '#fff4d8', icon: 28, gap: 7 });
      pointer(g, R, rev, { tail: -10, tip: 41, w0: 3.8, w1: 2, colour: '#ff5a26', lift: 2 }); hub(g, R, 7, '#55585a', '#0d0e0f'); pointer(g, S, speed, { tail: -22, tip: 89, w0: 5.4, w1: 3, colour: '#ffffff' }); hub(g, S, 14, '#6a6d70', '#101112'); },
  },
  // 1983, but the model has no cabin at all: designed from works rally cars of the time. Bare aluminium, rivets,
  // a shift light, and labels punched on tape.
  rally: {
    w: 330, h: 206, bug: 94, speed: { x: 225, y: 101 }, rev: { x: 66, y: 66 }, font: ['Dash Saira', 'dash_saira.woff2'],
    face(g, { lit, speed, rev, mph, red }) { const ink = lit ? '#ffb0a0' : '#ffffff', F = RALLY, S = this.speed, R = this.rev;
      const k = g.createLinearGradient(0, 0, 330, 206); k.addColorStop(0, lit ? '#2a2c2e' : '#d3d6d8'); k.addColorStop(0.45, lit ? '#1b1d1e' : '#a9adb0'); k.addColorStop(0.55, lit ? '#25282a' : '#c4c8ca'); k.addColorStop(1, lit ? '#131415' : '#8b9093'); g.fillStyle = '#101112'; g.beginPath(); g.roundRect(0, 0, 330, 206, 5); g.fill(); g.fillStyle = k; g.beginPath(); g.roundRect(2, 2, 326, 202, 4); g.fill();
      for (let y = 3; y < 203; y += 1.6) { const a = Math.sin(y * 91.7) * 9871.3, r = a - Math.floor(a); g.fillStyle = `rgb(${r > 0.5 ? '255 255 255' : '0 0 0'} / ${0.03 + r * 0.05})`; g.fillRect(2, y, 326, 1); } for (const [x, y] of [[11, 11], [319, 11], [11, 195], [319, 195]]) { g.fillStyle = lit ? '#4b4e50' : '#f2f4f5'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.strokeStyle = 'rgb(0 0 0 / .4)'; g.lineWidth = 1; g.stroke(); }
      const black = ['#2f3133', '#1c1e1f', '#090a0a', '#262829', '#0d0e0e']; chromeWell(g, S.x, S.y, 90, 6, lit, ['#141516', '#040405'], black); ticks(g, S, speed, speed.tick, 77, 87, 4, ink); ticks(g, S, speed, speed.label, 70, 87, 7, ink); numerals(g, S, speed, 63, F(28), ink); text(g, mph ? 'mph' : 'km/h', S.x - 4, S.y + 37, F(15), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 86, F(13), ink);
      chromeWell(g, R.x, R.y, 53, 5, lit, ['#141516', '#040405'], black); band(g, R, rev, red, rev.max, 47, 10, '#ff2d18'); ticks(g, R, rev, 1, 40, 51, 4, ink);
      g.fillStyle = '#0d0e0e'; g.beginPath(); g.roundRect(84, 121, 40, 40, 3); g.fill(); g.fillStyle = '#b3170f'; g.fillRect(7, 163, 126, 36); g.fillStyle = 'rgb(255 255 255 / .16)'; g.fillRect(7, 163, 126, 2); },
    live(g, { speed, rev, trip, stop, gear, refused, hot }) { const F = RALLY, S = this.speed, R = this.rev;
      drumRow(g, trip, S.x - 38, S.y + 47, 19, 27, F(26), '#101010', ['#f3f1e8', '#ffffff', '#d2200f']); text(g, gear, 104, 156, F(42), refused ? '#ff4a2c' : '#ffffff'); reading(g, stop, 70, 193, { font: F(35), small: F(24), colour: '#ffffff', icon: 27, gap: 6 });
      g.fillStyle = hot ? '#ff2a12' : '#3a0d08'; g.beginPath(); g.arc(28, 142, 11, 0, 7); g.fill(); g.strokeStyle = '#0c0d0d'; g.lineWidth = 3; g.stroke(); if (hot) { g.fillStyle = 'rgb(255 70 40 / .28)'; g.beginPath(); g.arc(28, 142, 19, 0, 7); g.fill(); }
      pointer(g, R, rev, { tail: -10, tip: 47, w0: 4, w1: 2, colour: '#ffd400', lift: 2 }); hub(g, R, 8, '#4c4f51', '#0b0c0c'); pointer(g, S, speed, { tail: -20, tip: 83, w0: 5.4, w1: 2.6, colour: '#ffd400' }); hub(g, S, 13, '#4c4f51', '#0b0c0c'); },
  },
  // 1974: two clocks on a polished clamp, and a luggage label for the overlook. The model has a bare handlebar.
  scrambler: {
    w: 330, h: 206, bug: 93, speed: { x: 106, y: 101 }, rev: { x: 262, y: 70 }, font: ['Dash Josefin', 'dash_josefin.woff2'],
    face(g, { lit, speed, rev, mph, red }) { const ink = lit ? '#ffd9a0' : '#fbf6ea', F = T67, S = this.speed, R = this.rev, k = g.createLinearGradient(0, 60, 0, 150); [[0, lit ? '#3a3b3c' : '#e6e7e6'], [0.35, lit ? '#1d1e1f' : '#8f9291'], [0.5, lit ? '#121313' : '#4c4f4f'], [0.62, lit ? '#2b2c2d' : '#c3c5c4'], [1, lit ? '#141515' : '#6b6e6d']].forEach(([t, c]) => k.addColorStop(t, c)); g.fillStyle = 'rgb(0 0 0 / .45)'; g.beginPath(); g.roundRect(20, 68, 296, 58, 28); g.fill(); g.fillStyle = k; g.beginPath(); g.roundRect(20, 64, 296, 56, 28); g.fill();
      chromeWell(g, S.x, S.y, 91, 7, lit, [lit ? '#1a1510' : '#1c1d1d', '#070707']); ticks(g, S, speed, speed.tick, 78, 87, 2.8, ink); ticks(g, S, speed, speed.label, 72, 87, 5, ink); numerals(g, S, speed, 66, F(26), ink); text(g, mph ? 'mph' : 'km/h', S.x - 6, S.y + 38, F(15), ink); text(g, mph ? 'mi' : 'km', S.x, S.y + 86, F(14), ink);
      chromeWell(g, R.x, R.y, 58, 6, lit, [lit ? '#1a1510' : '#1c1d1d', '#070707']); band(g, R, rev, red, rev.max, 51, 9, '#e2472e'); ticks(g, R, rev, 1, 45, 55, 3.2, ink);
      g.fillStyle = 'rgb(0 0 0 / .4)'; g.beginPath(); g.roundRect(184, 160, 144, 42, 6); g.fill(); g.fillStyle = lit ? '#5a3216' : '#8a5327'; g.beginPath(); g.roundRect(183, 157, 144, 42, 6); g.fill(); g.setLineDash([5, 4]); g.strokeStyle = lit ? '#a9804f' : '#e9cfa0'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(187, 161, 136, 34, 4); g.stroke(); g.setLineDash([]); },
    live(g, { speed, rev, lit, trip, stop, gear, refused }) { const F = T67, S = this.speed, R = this.rev, ink = lit > 0.5 ? '#ffd9a0' : '#fbf6ea';
      drumRow(g, trip, S.x - 38, S.y + 48, 19, 26, F(25), ink); reading(g, stop, 255, 189, { font: F(33), small: F(21), colour: '#fff6e2', icon: 27, gap: 6 });
      pointer(g, R, rev, { tail: 21, tip: 51, w0: 3.4, w1: 1.8, colour: '#ff7a2a', lift: 2 }); hub(g, R, 21, '#2b2c2c', '#0c0d0d'); text(g, gear, R.x, R.y + 12, F(34), refused ? '#ff4a2c' : ink);
      pointer(g, S, speed, { tail: -20, tip: 82, w0: 4.6, w1: 2, colour: '#ff7a2a' }); hub(g, S, 12, '#6d6f6e', '#151616'); },
  },
  // The bus has seats and a wheel but no gauges, so this is a coach maker's panel: one big plain dial, a green
  // band to keep the diesel in, and the next stop on a destination display.
  bus: {
    w: 330, h: 212, bug: 97, speed: { x: 107, y: 106 }, rev: { x: 264, y: 58 }, font: ['Dash B612', 'dash_b612.woff2'],
    face(g, { lit, speed, rev, mph, red }) { const ink = lit ? '#d8ecff' : '#ffffff', F = BUS, S = this.speed, R = this.rev;
      const k = g.createLinearGradient(0, 0, 0, 212); k.addColorStop(0, lit ? '#1f2224' : '#6d7376'); k.addColorStop(1, lit ? '#0f1112' : '#3f4447'); g.fillStyle = k; g.beginPath(); g.roundRect(0, 0, 330, 212, 22); g.fill(); g.strokeStyle = 'rgb(255 255 255 / .16)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(1.5, 1.5, 327, 209, 21); g.stroke(); g.fillStyle = lit ? '#0a0b0c' : '#24282a'; g.beginPath(); g.arc(S.x, S.y, 101, 0, 7); g.fill();
      g.fillStyle = '#0a0b0c'; g.beginPath(); g.arc(S.x, S.y, 95, 0, 7); g.fill(); g.strokeStyle = lit ? '#33393c' : '#8c9396'; g.lineWidth = 2; g.beginPath(); g.arc(S.x, S.y, 95, 0, 7); g.stroke(); ticks(g, S, speed, speed.tick, 82, 91, 3.5, ink); ticks(g, S, speed, speed.label, 76, 91, 6.5, ink); numerals(g, S, speed, 69, F(23), ink); text(g, mph ? 'mph' : 'km/h', S.x - 9, S.y + 40, F(14), ink);
      g.fillStyle = '#0a0b0c'; g.beginPath(); g.arc(R.x, R.y, 49, 0, 7); g.fill(); g.strokeStyle = lit ? '#33393c' : '#8c9396'; g.lineWidth = 2; g.stroke(); band(g, R, rev, red * 0.42, red * 0.72, 42, 9, '#35b45a'); band(g, R, rev, red, rev.max, 42, 9, '#ef3a22'); ticks(g, R, rev, 0.5, 37, 46, 3.4, ink);
      g.fillStyle = '#050504'; g.strokeStyle = lit ? '#2b2f31' : '#22272a'; g.lineWidth = 4; g.beginPath(); g.roundRect(182, 163, 142, 41, 4); g.fill(); g.stroke(); },
    live(g, { speed, rev, trip, stop, gear, unit, lit, refused }) { const F = BUS, S = this.speed, R = this.rev, amber = '#ffb52e';
      reading(g, [trip.toFixed(1), unit], S.x, S.y + 72, { font: F(21), small: F(14), colour: lit > 0.5 ? '#d8ecff' : '#ffffff', gap: 5 }); text(g, gear, 264, 151, F(40), refused ? '#ff4a2c' : '#ffffff'); reading(g, stop, 253, 195, { font: F(30), small: F(19), colour: amber, icon: 27, gap: 6 });
      g.fillStyle = 'rgb(5 5 4 / .5)'; for (let x = 185; x < 322; x += 3) g.fillRect(x, 165, 0.7, 37); for (let y = 166; y < 202; y += 3) g.fillRect(184, y, 138, 0.7);
      pointer(g, R, rev, { tail: -9, tip: 42, w0: 3.6, w1: 2, colour: '#ff7a1c', lift: 1.5 }); hub(g, R, 8, '#4a4e50', '#0c0d0e'); pointer(g, S, speed, { tail: -20, tip: 87, w0: 5.2, w1: 2.8, colour: '#ff7a1c' }); hub(g, S, 15, '#4a4e50', '#0c0d0e'); },
  },
  // 1995: one moulded lens, red pointers, and olive liquid-crystal windows that glow amber at night. As in the car.
  saba: {
    w: 330, h: 212, bug: 87, speed: { x: 227, y: 101 }, rev: { x: 74, y: 72 }, font: ['Dash Barlow', 'dash_barlow.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#a9ecff' : '#f2f7f8', F = n => `600 ${n}px "Dash Barlow", sans-serif`, outer = [[16, 1], [314, 1], [329, 32], [300, 211], [30, 211], [1, 32]], inner = [[22, 8], [308, 8], [321, 33], [294, 204], [36, 204], [9, 33]];
      const hood = g.createLinearGradient(0, 0, 0, 212); hood.addColorStop(0, lit ? '#1b1a19' : '#5d5954'); hood.addColorStop(1, lit ? '#0f0e0e' : '#38352f'); shape(g, outer, 15); g.fillStyle = hood; g.fill(); shape(g, inner, 12); const k = g.createLinearGradient(0, 8, 0, 204); k.addColorStop(0, '#040607'); k.addColorStop(0.5, lit ? '#07100f' : '#0e1614'); k.addColorStop(1, '#050707'); g.fillStyle = k; g.fill();
      const S = this.speed, R = this.rev; ticks(g, S, speed, speed.tick, 76, 85, 3, ink); ticks(g, S, speed, speed.label, 70, 85, 5.5, ink); numerals(g, S, speed, 63, F(25), ink); text(g, mph ? 'mph' : 'km/h', S.x - 4, S.y + 38, F(15), ink);
      for (let i = 0; i < 3; i++) { const a = red + (rev.max - red) * i / 3; band(g, R, rev, a, a + (rev.max - red) / 5, 45, 10, '#ff3524'); } ticks(g, R, rev, rev.tick, 40, 50, 3.4, ink);
      for (const [x, y, w, hh] of [[36, 155, 142, 42], [188, 155, 106, 42], [59, 101, 30, 42]]) { g.fillStyle = '#000'; g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, hh + 4, 4); g.fill(); g.fillStyle = lit ? '#e0a63a' : '#bdb15c'; g.beginPath(); g.roundRect(x, y, w, hh, 3); g.fill(); }
    },
    live(g, { speed, rev, lit, trip, stop, gear, unit, refused }) { const S = this.speed, R = this.rev, F = n => `600 ${n}px "Dash Barlow", sans-serif`, ink = '#141204', ghost = 'rgb(30 24 0 / .06)';
      const line = (x, y, h, num, u, icon) => { const w = [...num].reduce((s, c) => s + h * (c === '.' ? 0.117 : 0.689), 0); g.font = F(h * 0.76); const lead = icon ? 32 : 0, all = lead + w + 4 + g.measureText(u).width; let l = x - all / 2; if (icon) { g.fillStyle = ink; drawViewer(g, l + 13, y + h * 0.48, 0.38); l += lead; } segments(g, num, l + 2, y, h, ink, ghost); text(g, u, l + w + 5, y + h, F(h * 0.76), ink, 'left'); };
      line(107, 161, 30, ...stop, true); line(241, 164, 25, trip.toFixed(1), unit, false); segments(g, gear, 65, 107, 30, refused ? '#c01808' : ink, ghost);
      const colour = lit > 0.5 ? '#ff5a3c' : '#ff3a22'; for (const [d, a, tip, r, w] of [[R, rev, 47, 9, 3.2], [S, speed, 80, 13, 4.4]]) { pointer(g, d, a, { tail: 5, tip, w0: w, w1: w * 0.45, colour }); hub(g, d, r, '#2b2f2f', '#060707'); } },
  },
  // The concept car: its wedge of black glass, with two pointers sweeping one horizon.
  halcyon: {
    w: 330, h: 202, bug: 183, speed: { x: 165, y: 200 }, rev: { x: 165, y: 200 }, font: ['Dash Michroma', 'dash_michroma.woff2'],
    face(g, { lit, speed, rev, mph, red }) {
      const ink = lit ? '#ffc98a' : '#fff1dc', amber = lit ? '#ffa23c' : '#ffb257', F = n => `400 ${n}px "Dash Michroma", sans-serif`, outer = [[42, 1], [288, 1], [329, 201], [1, 201]], inner = [[48, 8], [282, 8], [320, 194], [10, 194]];
      const rim = g.createLinearGradient(0, 0, 0, 202); rim.addColorStop(0, lit ? '#1d1a19' : '#5a5654'); rim.addColorStop(0.25, lit ? '#121010' : '#2a2726'); rim.addColorStop(1, '#141212'); shape(g, outer, 14); g.fillStyle = rim; g.fill(); shape(g, inner, 10); const k = g.createRadialGradient(165, 210, 30, 165, 210, 210); k.addColorStop(0, '#120a05'); k.addColorStop(1, '#050506'); g.fillStyle = k; g.fill();
      const S = this.speed, R = this.rev; band(g, S, speed, 0, speed.max, 180, 2.4, amber); ticks(g, S, speed, speed.tick, 164, 180, 3.4, amber); ticks(g, S, speed, speed.label, 156, 180, 6.5, ink); numerals(g, S, speed, 147, F(17), ink); text(g, mph ? 'mph' : 'km/h', 165, 97, F(12), ink);
      band(g, R, rev, 0, red, 88, 4, amber); band(g, R, rev, red, rev.max, 86, 12, '#ff4a24'); ticks(g, R, rev, 2, 80, 91, 3.6, amber);
    },
    live(g, { speed, rev, trip, stop, gear, unit, lit, refused }) { const S = this.speed, R = this.rev, F = n => `400 ${n}px "Dash Michroma", sans-serif`, ink = lit > 0.5 ? '#ffd7a6' : '#fff1dc';
      pointer(g, R, rev, { tail: 62, tip: 93, w0: 3.6, w1: 3, colour: '#ffe0b0', lift: 0 }); pointer(g, S, speed, { tail: 112, tip: 181, w0: 6, w1: 3.6, colour: '#ff6a2b', lift: 0 }); text(g, gear, 165, 187, F(36), refused ? '#ff5a3c' : ink);
      reading(g, stop, 78, 187, { font: F(23), small: F(14), colour: ink, icon: 25, gap: 5 }); reading(g, [trip.toFixed(1), unit], 257, 187, { font: F(18), small: F(13), colour: ink, gap: 5 }); },
  },
};

export function createDash() {
  const faces = new Map(), fonts = new Map(); let speed = null, rev = null, was = null, tick = 0, shown = 0;
  const font = ([name, file], done) => { if (fonts.has(name) || typeof FontFace === 'undefined') return; const f = new FontFace(name, `url(${import.meta.env?.BASE_URL ?? '/'}zendrive/${file})`); fonts.set(name, f); f.load().then(() => { document.fonts.add(f); done(); }, () => {}); };
  function face(id, lit, mph, k, seat) { const key = `${seat}|${id}|${lit}|${mph}|${k.toFixed(3)}`; let c = faces.get(key); if (c) return c; if (faces.size > 5) faces.clear(); c = document.createElement('canvas'); const box = dashSize(id); c.width = Math.ceil(box.w * k); c.height = Math.ceil(box.h * k); const g = c.getContext('2d'), C = CLUSTERS[id]; g.scale(k, k); ((seat && FACES[id].seat) || FACES[id]).face(g, { lit, mph, speed: C.speed[mph ? 'mph' : 'kmh'], rev: C.rev, red: redline(id) }); faces.set(key, c); return c; }
  /** Draws into this car's own box (dashSize), already scaled by k. */
  function draw(g, id, h, dt, { mph, night, k, seat = false }) {
    const car = FACES[id], F = (seat && car.seat) || car, C = CLUSTERS[id], S = C.speed[mph ? 'mph' : 'kmh']; font(car.font, () => faces.clear()); if (was !== id) { was = id; speed = createNeedle(C.settle.speed); rev = createNeedle(C.settle.rev); speed.x = h.speed; rev.x = h.rpm / 1000; }
    swing(speed, h.speed, dt); swing(rev, h.rpm / 1000, dt); const box = dashSize(id); g.clearRect(0, 0, box.w, box.h); g.globalAlpha = 1; g.drawImage(face(id, 0, mph, k, seat), 0, 0, box.w, box.h); if (night > 0.01) { g.globalAlpha = Math.min(1, night); g.drawImage(face(id, 1, mph, k, seat), 0, 0, box.w, box.h); g.globalAlpha = 1; }
    if (h.cruise > 0.05 && !car.digital) { const a = angleAt(S, h.cruiseAt), d = F.speed, n = 9 * h.cruise; g.fillStyle = '#ffb52e'; g.strokeStyle = 'rgb(0 0 0 / .75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(...at(d, a, F.bug - 13)); g.lineTo(...at(d, a - n / F.bug, F.bug + 3)); g.lineTo(...at(d, a + n / F.bug, F.bug + 3)); g.closePath(); g.stroke(); g.fill(); } // the held speed, marked on the scale
    tick += dt; if (tick > 0.13 || Math.abs(speed.x - shown) > 9) { tick = 0; shown = speed.x; } // figures change a few times a second, or nobody could read them
    draw.angles = { speed: angleAt(S, speed.x), rev: angleAt(C.rev, rev.x) }; F.live(g, { now: { rev: rev.x, max: C.rev.max, shown: Math.max(0, Math.round(shown)) }, red: redline(id), cruise: h.cruise > 0.05, lit: night, speed: draw.angles.speed, rev: draw.angles.rev, trip: h.trip / (mph ? 1609.34 : 1000), unit: mph ? 'mi' : 'km', stop: signed(h.overlook, mph), refused: h.refused, hot: h.red > 0.5, gear: h.reverse ? 'R' : h.gear ? String(h.gear) : 'N' });
  }
  return draw;
}
