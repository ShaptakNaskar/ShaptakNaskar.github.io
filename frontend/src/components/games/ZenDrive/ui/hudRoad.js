// The HUD is one strip of the real road, running out from under the player.
// Speed is painted on it like lane lettering; the car sits on it at its true
// position and angle; the bends are the ones really coming. Nothing is a label.
import { REACH, STEPS, along } from './hudModel.js';
import { drawViewer } from './viewerIcon.js';
import { clamp, lerp, smoothstep } from '../sim/noise.js';

export const BOX = { w: 480, h: 440 };
const IVORY = '#fbf4e6', SODIUM = '#ffb043', HOT = '#ff5130', TAIL = '#ff3322', INK = '#0b0d10';
// One true perspective: width falls in a straight line from the foot to the horizon.
const CX = 244, CAR_Y = 212, FOOT = 440, SKY = 6, WIDE = 74, EYE = 46;
const squash = z => EYE / (Math.max(z, 0) + EYE), rise = z => CAR_Y - (1 - squash(z)) * (CAR_Y - SKY);
const ivory = a => `rgba(251,244,230,${a})`, tarmac = a => `rgba(17,19,22,${a})`;

/** Fine grit, so paint looks laid on stone rather than printed on glass. */
function makeWear() {
  const c = document.createElement('canvas'); c.width = 480; c.height = 440; const g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) { g.fillStyle = tarmac(0.10 + r() * 0.30); const d = 0.5 + r() ** 4 * 1.3; g.fillRect(r() * 480, 230 + r() * 200, d, d); } return c;
}

export function createRoadHud() {
  const wear = makeWear(), P = Array.from({ length: STEPS + 1 }, () => [0, 0, 0]), text = { value: -1, str: '0' };
  return function draw(g, h, { calm = false, car = null, unit = '', unitAlpha = 0 } = {}) {
    g.clearRect(0, 0, BOX.w, BOX.h); const HALF = h.half ?? 4.7, open = h.open, dirt = h.dirt, grow = 1 + open * 0.16;
    // Strip geometry: straight under the numerals, then the real bends to the horizon.
    // The strip narrows with true distance on both sides of the car.
    const near = y => WIDE * grow * (1 + (y - CAR_Y) / (CAR_Y - SKY)), beyond = Math.max(0, Math.abs(h.lateral) - HALF), shift = Math.sign(h.lateral) * (Math.min(Math.abs(h.lateral), HALF) + 5.2 * Math.tanh(beyond / 8)); // far off the road eases toward the edge of the drawing
    h.road.forEach((p, i) => { const k = squash(p.z), w = WIDE * grow * k; P[i][0] = CX + 190 * Math.tanh(p.x * w / HALF / 190); P[i][1] = rise(p.z); P[i][2] = w; });
    const outline = () => { g.beginPath(); g.moveTo(CX - near(FOOT), FOOT); for (const [x, y, w] of P) g.lineTo(x - w, y); for (let i = STEPS; i >= 0; i--) g.lineTo(P[i][0] + P[i][2], P[i][1]); g.lineTo(CX + near(FOOT), FOOT); g.closePath(); };
    outline(); const tar = g.createLinearGradient(0, FOOT, 0, SKY); tar.addColorStop(0, tarmac(0)); tar.addColorStop(0.07, tarmac(0.84)); tar.addColorStop(0.40, tarmac(0.84)); tar.addColorStop(0.7, tarmac(0.56)); tar.addColorStop(1, tarmac(0)); g.fillStyle = tar; g.fill();

    // Centre line, rolling past at the real pace; it smears solid before it can flicker.
    const solid = smoothstep(16, 34, h.metres ?? 0), phase = (h.travel ?? 0) % 24;
    for (let i = 0; i < STEPS; i++) { const z = along(i) + phase, on = z % 24 < 12 ? 1 : solid * 0.75, [x0, y0, w0] = P[i], [x1, y1, w1] = P[i + 1]; if (y0 > CAR_Y - 44) continue; g.fillStyle = ivory(lerp(0.75, 0.15, i / STEPS) * on); g.beginPath(); g.moveTo(x0 - w0 * 0.045, y0); g.lineTo(x0 + w0 * 0.045, y0); g.lineTo(x1 + w1 * 0.045, y1); g.lineTo(x1 - w1 * 0.045, y1); g.fill(); }

    // Road edges are the rev counter: sodium light climbs both of them to the horizon.
    // Each edge is one continuous path, so the glow is light and not a row of beads.
    const total = STEPS + 9, path = (side, upto) => { g.beginPath(); g.moveTo(CX + side * near(FOOT), FOOT); for (let j = 1; j <= Math.min(9, Math.ceil(upto)); j++) { const q = Math.min(j, upto), y = FOOT - q / 9 * (FOOT - CAR_Y); g.lineTo(CX + side * near(y), y); } for (let j = 10; j <= Math.ceil(upto); j++) { const i = Math.min(j - 9, STEPS), t = j > upto ? 1 - (j - upto) : 1, a = P[i - 1], b = P[i]; g.lineTo(lerp(a[0] + side * a[2], b[0] + side * b[2], t), lerp(a[1], b[1], t)); } };
    const fadeUp = (rgb, a, hot) => { const q = g.createLinearGradient(0, FOOT, 0, SKY); q.addColorStop(0, `rgba(${rgb},0)`); q.addColorStop(0.09, `rgba(${rgb},${a})`); if (hot > 0.04) { /* red pours down both edges from the horizon to your feet */ q.addColorStop(clamp(0.88 - hot * 0.78, 0.1, 0.88), `rgba(${rgb},${a})`); q.addColorStop(clamp(0.89 - hot * 0.76, 0.12, 0.89), `rgba(255,81,48,${a})`); q.addColorStop(0.9, `rgba(255,81,48,${a * 0.9})`); q.addColorStop(1, 'rgba(255,81,48,0)'); } else { q.addColorStop(0.85, `rgba(${rgb},${a * 0.8})`); q.addColorStop(1, `rgba(${rgb},0)`); } return q; };
    g.lineCap = 'butt'; g.lineJoin = 'round'; g.globalAlpha = 1 - 0.55 * dirt; // off the road, the road itself fades back
    const dim = fadeUp('251,244,230', 0.5, 0), core = fadeUp('255,184,84', 1, h.red), mid = fadeUp('255,160,50', 0.26, h.red), soft = fadeUp('255,150,40', 0.13, h.red);
    for (const side of [-1, 1]) { path(side, total); g.strokeStyle = dim; g.lineWidth = 2.6; g.stroke(); if (h.rev > 0.01) { path(side, h.rev * total); g.strokeStyle = soft; g.lineWidth = 22 + 16 * h.red + 20 * h.launch; g.stroke(); g.strokeStyle = mid; g.lineWidth = 11; g.stroke(); g.strokeStyle = core; g.lineWidth = 4.6 + 3.4 * h.red + 2.6 * h.launch; g.stroke(); } }
    g.globalAlpha = 1;

    // Everyone else on the road: tail lamps going your way, headlamps coming at you.
    for (const o of h.others) { const i = clamp(Math.max(o.z, 0) / REACH, 0, 0.999) ** (1 / 1.6) * STEPS, a = i | 0, t = i - a, w = lerp(P[a][2], P[a + 1][2], t), y = o.z < 0 ? CAR_Y - o.z * 9 : lerp(P[a][1], P[a + 1][1], t), x = lerp(P[a][0], P[a + 1][0], t) + clamp(o.d, -HALF * 1.9, HALF * 1.9) * w / HALF, bw = Math.max(2.4, o.half * w / HALF), bl = Math.max(3.4, bw * o.length / o.half * 0.30 * lerp(1, 0.62, i / STEPS)), fade = o.z < 0 ? clamp(1 + o.z / 14, 0, 1) * 0.6 : lerp(1, 0.45, i / STEPS); g.globalAlpha = bw > 5 ? fade : 0; g.fillStyle = INK; g.beginPath(); g.roundRect(x - bw - 1.5, y - bl - 1.5, bw * 2 + 3, bl * 2 + 3, bw * 0.5); g.fill(); g.globalAlpha = fade; g.fillStyle = 'rgb(176 181 183)'; g.beginPath(); g.roundRect(x - bw, y - bl, bw * 2, bl * 2, bw * 0.45); g.fill(); g.fillStyle = o.dir > 0 ? TAIL : '#fff3cf'; g.globalAlpha = fade * (o.dir > 0 ? 0.65 + 0.35 * o.braking : 1); const lh = Math.max(1.6, bl * 0.22); g.fillRect(x - bw, y + bl - lh, bw * 0.7, lh); g.fillRect(x + bw * 0.3, y + bl - lh, bw * 0.7, lh); g.globalAlpha = 1; }

    // The next overlook, once it is on the drawn road: its sign, on the verge, where it really is.
    if (h.overlook < REACH) { const i = clamp(h.overlook / REACH, 0, 0.999) ** (1 / 1.6) * STEPS, a = i | 0, t = i - a, x = lerp(P[a][0], P[a + 1][0], t) + lerp(P[a][2], P[a + 1][2], t), y = lerp(P[a][1], P[a + 1][1], t), k = lerp(1.05, 0.5, i / STEPS); g.save(); g.translate(x + 26 * k, y); g.scale(k, k); g.fillStyle = 'rgb(108 58 26)'; g.strokeStyle = IVORY; g.lineWidth = 2.6; g.beginPath(); g.roundRect(-19, -46, 38, 38, 6); g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 0); g.stroke(); g.fillStyle = IVORY; drawViewer(g, 0, -28, 0.36); g.restore(); }

    // The car stands on the same tilted ground as the road, so everything around it is foreshortened too.
    const carX = CX + shift * WIDE * grow / HALF, unitPx = 21 * grow * (car ? Math.min(1, 6.2 / car.length) : 1), flat = car?.squash ?? 0.61, course = h.heading - h.angle, half = (car?.half ?? 1) * 0.8, tail = (car?.length ?? 4.4) * 0.30;
    const ground = (u, v) => { const k = EYE / Math.max(v * 1.25 + EYE, 9); return [carX + u * unitPx * k, CAR_Y - v * unitPx * flat * lerp(1, k, 0.6)]; };
    if (beyond > 0.2) { const a = Math.min(1, beyond / 2.5) * 0.62, pool = g.createRadialGradient(0, 0, 8, 0, 0, 74); pool.addColorStop(0, tarmac(a)); pool.addColorStop(0.5, tarmac(a * 0.7)); pool.addColorStop(1, tarmac(0)); g.save(); g.translate(carX, CAR_Y + 6); g.scale(1, 0.72); g.fillStyle = pool; g.fillRect(-80, -80, 160, 160); g.restore(); }
    // Tyre tracks lie where they were laid: rubber in a slide, flattened grass off the road.
    if (h.tracks.some(t => t.on)) { g.lineCap = g.lineJoin = 'round'; for (const side of [-1, 1]) { const laid = h.tracks.map(t => { const cs = Math.cos(t.turn), sn = Math.sin(t.turn), a = side * half; return [...ground(t.u + a * cs + sn * tail, t.v + a * sn - cs * tail), t.on]; }); for (const hot of [false, true]) { // one unbroken stroke each, fading with distance from the car
        const q = g.createRadialGradient(carX, CAR_Y, 10, carX, CAR_Y, 225), rgb = hot ? '255,176,67' : '251,244,230', a0 = hot ? 0.5 + 0.45 * h.hold : 0.38; q.addColorStop(0, `rgba(${rgb},${a0})`); q.addColorStop(1, `rgba(${rgb},0)`); g.strokeStyle = q; g.lineWidth = hot ? 3.4 + 7 * h.hold : 2.2; g.beginPath(); let pen = false; for (const [x, y, on] of laid) { const mine = hot ? on > 0.75 : on > 0.2 && on < 0.75; if (mine && y < FOOT) { g[pen ? 'lineTo' : 'moveTo'](x, y); pen = true; } else pen = false; } g.stroke(); } } g.globalAlpha = 1; }
    // The slide: a fan of light on the ground, opened between where the car is going and where it points.
    if (open > 0.03) { const rad = (3.6 + 1.5 * h.hold) * open, arc = []; for (let i = 0; i <= 14; i++) { const a = course + (h.heading - course) * i / 14; arc.push(ground(-Math.sin(a) * rad, Math.cos(a) * rad)); } const fan = g.createRadialGradient(carX, CAR_Y, 12, carX, CAR_Y, rad * unitPx); fan.addColorStop(0, 'rgba(255,176,67,0)'); fan.addColorStop(1, `rgba(255,176,67,${0.30 + 0.65 * h.hold})`); g.fillStyle = fan; g.beginPath(); g.moveTo(carX, CAR_Y); for (const q of arc) g.lineTo(...q); g.closePath(); g.fill(); g.strokeStyle = IVORY; g.lineWidth = 2.4 + 4 * h.hold; g.lineCap = g.lineJoin = 'round'; g.beginPath(); arc.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.stroke(); }

    // Speed, painted for the driver behind: tall letters, worn by traffic.
    const v = Math.round(h.speed); if (v !== text.value) { text.value = v; text.str = String(v); } const lean = calm ? 0 : -h.lean * 0.09;
    g.save(); g.translate(CX, 392); g.transform(1, 0, lean, 1.36, 0, 0); g.font = `800 ${v > 99 ? 104 : 118}px 'Overpass Variable', Overpass, sans-serif`; g.textAlign = 'center'; g.letterSpacing = '-5px'; g.fillStyle = IVORY; g.fillText(text.str, 0, 0); if (h.exit > 0) { g.globalAlpha = Math.min(1, h.exit * 1.5) * h.exitPower; g.fillStyle = SODIUM; g.fillText(text.str, 0, 0); } g.restore();
    g.save(); outline(); g.clip(); g.drawImage(wear, 0, 0); g.restore();

    // Clean exit: a wave of light released up the road.
    if (h.exit > 0) { const t = 1 - h.exit, head = (1 - (1 - t) ** 2) * (STEPS + 4), tail = 5 + 7 * h.exitPower; for (let i = 0; i < STEPS; i++) { const k = calm ? h.exit * 0.5 : clamp(1 - Math.abs(i - head) / tail, 0, 1); if (k <= 0) continue; const [x0, y0, w0] = P[i], [x1, y1, w1] = P[i + 1]; g.globalAlpha = k * Math.min(1, h.exit * 2.2) * 0.95; g.fillStyle = i % 4 < 2 ? IVORY : SODIUM; g.beginPath(); g.moveTo(x0 - w0, y0); g.lineTo(x0 + w0, y0); g.lineTo(x1 + w1, y1 - 0.5); g.lineTo(x1 - w1, y1 - 0.5); g.fill(); } g.globalAlpha = 1; }
    if (h.impact > 0.01) { const t = 1 - h.impact, c = h.impactSide > 0 ? 0 : Math.PI, r = 48 + (calm ? 14 : 34 * t), strong = Math.min(1, h.impact * 1.7); g.strokeStyle = TAIL; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.globalAlpha = strong * (1 - i * 0.26); g.lineWidth = (13 - i * 3.4) * (0.35 + 0.65 * h.impact); g.beginPath(); g.arc(carX, CAR_Y, r + i * 13, c - 0.7 + i * 0.1, c + 0.7 - i * 0.1); g.stroke(); } g.globalAlpha = 1; }

    if (h.brush > 0.01) { const c = h.brushSide > 0 ? 0 : Math.PI; g.strokeStyle = SODIUM; g.lineCap = 'round'; g.lineWidth = 5; g.globalAlpha = h.brush; g.beginPath(); g.arc(carX, CAR_Y, 44 + (calm ? 0 : 14 * (1 - h.brush)), c - 0.9, c + 0.9); g.stroke(); g.globalAlpha = 1; }

    // The car itself: the nearest of 32 real renders, nudged the last few degrees.
    g.save(); g.translate(carX, CAR_Y); g.save(); g.scale(1, flat); g.rotate(-h.heading); const sl = (car?.length ?? 4.4) * unitPx * 0.55, sw = (car?.half ?? 1) * unitPx * 1.25, sh = g.createRadialGradient(0, 0, 0, 0, 0, 1); sh.addColorStop(0.45, 'rgba(0,0,0,.62)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.scale(sw, sl); g.fillStyle = sh; g.fillRect(-1, -1, 2, 2); g.restore();
    if (car) { const step = Math.PI * 2 / car.frames, i = Math.round(h.heading / step), rest = h.heading - i * step, f = ((i % car.frames) + car.frames) % car.frames, d = car.span * unitPx; g.save(); g.rotate(-rest * 0.8); g.drawImage(car, (f % car.cols) * car.cell, Math.floor(f / car.cols) * car.cell, car.cell, car.cell, -d / 2, -d / 2, d, d); g.restore(); }
    if (h.reverse) { g.fillStyle = IVORY; for (let i = 0; i < 2; i++) { const [x, y] = ground(Math.sin(h.heading) * (3.6 + i * 1.3), -Math.cos(h.heading) * (3.6 + i * 1.3)); g.globalAlpha = 0.95 - i * 0.4; g.save(); g.translate(x - carX, y - CAR_Y); g.scale(1, flat); g.rotate(-h.heading); g.beginPath(); g.moveTo(-12, -6); g.lineTo(12, -6); g.lineTo(0, 9); g.fill(); g.restore(); } g.globalAlpha = 1; }
    if (h.brake > 0.05) { const back = (car?.length ?? 4.4) * 0.5, seen = clamp(Math.cos(h.heading) * 1.6, 0, 1); for (const side of [-1, 1]) { const a = side * (car?.half ?? 1) * 0.72, [x, y] = ground(a * Math.cos(h.heading) + Math.sin(h.heading) * back, a * Math.sin(h.heading) - Math.cos(h.heading) * back), gl = g.createRadialGradient(x - carX, y - CAR_Y - 11, 0, x - carX, y - CAR_Y - 11, 15); gl.addColorStop(0, `rgba(255,70,45,${0.95 * h.brake * seen})`); gl.addColorStop(0.3, `rgba(255,45,30,${0.45 * h.brake * seen})`); gl.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = gl; g.fillRect(x - carX - 15, y - CAR_Y - 26, 30, 30); } }
    g.restore(); g.globalAlpha = 1;

    // Gears are kerb stones. A change throws the new one outward, then it settles.
    for (let i = 0; i < h.gears; i++) { const y = 408 - i * 23, now = !h.reverse && i === h.gear - 1, on = !h.reverse && i < h.gear, x = CX + near(y) + 12, kick = now ? (calm ? 0.4 : 1) * h.shift ** 1.5 : 0, w = 9 + (now ? 9 + 44 * kick : 0), hh = 14 + 5 * kick; g.globalAlpha = 0.45; g.fillStyle = INK; g.fillRect(x - 1.5, y - hh - 1.5, w + 3, hh + 3); g.globalAlpha = on ? (now ? 1 : 0.85) : 0.32; g.fillStyle = now ? (h.red > 0.5 || h.refused ? HOT : SODIUM) : IVORY; g.fillRect(x, y - hh, w, hh); if (now) { g.globalAlpha = 0.22 + 0.3 * kick; g.fillRect(x - 5, y - hh - 5, w + 10, hh + 10); } } g.globalAlpha = 1;

    if (unitAlpha > 0.01) { g.globalAlpha = unitAlpha; g.fillStyle = IVORY; g.font = "700 19px 'Overpass Variable', sans-serif"; g.letterSpacing = '0px'; g.textAlign = 'center'; g.fillText(unit, CX, 418); g.globalAlpha = 1; }

    // A stop line closes across the road as you brake; a held speed is a steady bar.
    const bar = near(414) - 10; if (h.brake > 0.02) { g.fillStyle = TAIL; g.globalAlpha = 0.6 + 0.4 * h.brake; const w = bar * h.brake; g.fillRect(CX - bar, 408, w, 9); g.fillRect(CX + bar - w, 408, w, 9); g.globalAlpha = 0.22 * h.brake; g.fillRect(CX - bar, 401, w, 23); g.fillRect(CX + bar - w, 401, w, 23); g.globalAlpha = 1; }
    else if (h.cruise > 0.02) { g.fillStyle = SODIUM; g.globalAlpha = h.cruise; g.fillRect(CX - bar * h.cruise, 411, bar * 2 * h.cruise, 5); g.fillRect(CX - bar, 399, 5, 17); g.fillRect(CX + bar - 5, 399, 5, 17); g.globalAlpha = 1; }
  };
}
