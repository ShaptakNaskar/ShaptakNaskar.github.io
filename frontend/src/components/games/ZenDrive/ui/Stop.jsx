import React, { useEffect, useRef, useState } from 'react';
import { CONTROLS } from './controls.js';
import { STOPS } from '../sim/stops.js';

const TAU = Math.PI * 2;
const noise = (a, b, s) => { const v = Math.sin(a * 127.1 + b * 311.7 + s * 0.013) * 43758.5; return v - Math.floor(v); };
/** Through the eyepiece: what the telescope finds. Night: moon, ringed planet, comet, double star, spiral. Day: the sun and its spots. */
function drawSky(g, w, h, q, t) {
  const R = Math.min(w, h) * 0.44, cx = w / 2, cy = h / 2, x = cx + q.x * R * 1.6, y = cy + q.y * R * 1.6, n = q.day ? 0 : 1 + q.n % 5; g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip(); g.fillStyle = q.day ? '#1c0d03' : '#070b16'; g.fillRect(0, 0, w, h);
  if (!q.day) for (let i = 0; i < 130; i++) { const a = noise(i, q.n, q.seed), b = noise(i, q.n + 9, q.seed), m = noise(i, 3, q.seed); g.fillStyle = `rgb(${200 + 55 * m} ${210 + 30 * b} 255 / ${0.25 + 0.6 * m * m})`; g.beginPath(); g.arc(cx + (a - 0.5) * 2.3 * R + q.x * R * 1.6, cy + (b - 0.5) * 2.3 * R + q.y * R * 1.6, R * (0.002 + 0.005 * m * m), 0, TAU); g.fill(); }
  const ball = (r, light, dark) => { const s = g.createRadialGradient(x - r * 0.35, y - r * 0.3, r * 0.1, x, y, r); s.addColorStop(0, light); s.addColorStop(1, dark); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  if (n === 0) { const r = R * 0.62; ball(r, '#ffd98a', '#d9701c'); g.fillStyle = 'rgb(70 25 5 / .75)'; for (let i = 0; i < 7; i++) { const a = noise(i, q.n, q.seed) * TAU, d = r * 0.7 * noise(i, q.n + 4, q.seed), k = R * (0.012 + 0.03 * noise(i, 7, q.seed)); g.beginPath(); g.ellipse(x + Math.cos(a) * d + ((t * 1.2) % 8), y + Math.sin(a) * d * 0.6, k, k * 0.7, 0, 0, TAU); g.fill(); } }
  if (n === 1) { const r = R * 0.66; ball(r, '#f3efe2', '#a9a596'); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); for (let i = 0; i < 46; i++) { const a = noise(i, 1, 5) * TAU, d = r * Math.sqrt(noise(i, 2, 5)), k = r * (0.02 + 0.10 * noise(i, 3, 5) ** 3); g.fillStyle = 'rgb(95 92 84 / .30)'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, k, 0, TAU); g.fill(); g.strokeStyle = 'rgb(255 252 240 / .4)'; g.lineWidth = r * 0.006; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, k, 0.4, 3.2); g.stroke(); } for (const [a, b, k] of [[-0.3, -0.25, 0.3], [0.12, -0.36, 0.2], [0.3, 0.02, 0.24], [-0.42, 0.2, 0.18]]) { g.fillStyle = 'rgb(84 84 82 / .42)'; g.beginPath(); g.ellipse(x + a * r, y + b * r, k * r, k * r * 0.8, a, 0, TAU); g.fill(); } g.fillStyle = 'rgb(5 8 15 / .86)'; g.beginPath(); g.arc(x + r * 0.62, y, r * 1.12, 0, TAU); g.arc(x, y, r * 2, 0, TAU, true); g.fill('evenodd'); g.restore(); g.save(); g.globalCompositeOperation = 'destination-over'; g.restore(); }
  if (n === 2) { const r = R * 0.2, ring = side => { g.save(); g.translate(x, y); g.rotate(-0.32); for (const [k, c] of [[2.35, 'rgb(214 190 142 / .85)'], [2.05, 'rgb(168 140 96 / .9)'], [1.72, 'rgb(232 214 172 / .8)']]) { g.strokeStyle = c; g.lineWidth = r * 0.2; g.beginPath(); g.ellipse(0, 0, r * k, r * k * 0.3, 0, side ? 0 : Math.PI, side ? Math.PI : TAU); g.stroke(); } g.restore(); }; ring(0); ball(r, '#f6e2b4', '#a87c40'); ring(1); g.fillStyle = '#fff4d8'; for (const k of [3.4, -4.1, 5]) { g.beginPath(); g.arc(x + r * k, y - r * k * 0.25, R * 0.007, 0, TAU); g.fill(); } }
  if (n === 3) { for (let i = 0; i < 60; i++) { const u = i / 60, a = -2.5 + 0.10 * Math.sin(t * 0.4 + u * 5) * u; g.fillStyle = `rgb(150 205 255 / ${0.09 * (1 - u)})`; g.beginPath(); g.arc(x + Math.cos(a) * u * R * 1.1, y + Math.sin(a) * u * R * 0.7, R * (0.02 + 0.13 * u), 0, TAU); g.fill(); } ball(R * 0.035, '#ffffff', '#a9d8ff'); }
  if (n === 4) for (const [a, c, k] of [[-0.10, '#8fc0ff', 0.045], [0.10, '#ffb25e', 0.06]]) { const X = x + Math.cos(t * 0.25) * a * R, Y = y + Math.sin(t * 0.25) * a * R, s = g.createRadialGradient(X, Y, 0, X, Y, R * k * 4); s.addColorStop(0, '#fff'); s.addColorStop(0.18, c); s.addColorStop(1, 'transparent'); g.fillStyle = s; g.fillRect(X - R, Y - R, 2 * R, 2 * R); }
  if (n === 5) { for (let i = 0; i < 520; i++) { const u = i / 520, a = u * 9 + (i % 2) * Math.PI + t * 0.02, d = R * 0.62 * u + (noise(i, 1, 2) - 0.5) * R * 0.13; g.fillStyle = `rgb(${190 + 60 * (1 - u)} ${190 + 20 * noise(i, 4, 1)} ${210 + 40 * u} / ${0.5 * (1 - u * 0.7)})`; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5, R * 0.007, 0, TAU); g.fill(); } const s = g.createRadialGradient(x, y, 0, x, y, R * 0.2); s.addColorStop(0, 'rgb(255 240 205 / .9)'); s.addColorStop(1, 'transparent'); g.fillStyle = s; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  g.restore(); const v = g.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.01); v.addColorStop(0, 'transparent'); v.addColorStop(1, '#04060a'); g.fillStyle = v; g.beginPath(); g.arc(cx, cy, R * 1.02, 0, TAU); g.fill();
}

/** One button, the whole screen of it. Any pedal drives on. */
export function Stop({ game, device, onLeave }) {
  const sky = useRef(null), gauge = useRef(null), count = useRef(null), drag = useRef(null), [print, setPrint] = useState(null), [used, setUsed] = useState(false), kind = game.play?.kind, hold = STOPS[kind]?.hold;
  useEffect(() => { let clock = 0; return game.on((type, data) => {
    if (type === 'snap') game.capture().then(b => { if (b) setPrint(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); }); });
    if (type !== 'frame' || !game.play) return; const p = game.play; clock += data; if (p.did && !used) setUsed(true);
    if (sky.current && p.sky) { const c = sky.current, k = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } drawSky(c.getContext('2d'), w, h, p.sky, clock); }
    if (gauge.current) { gauge.current.style.scale = `${p.gauge ?? 0} 1`; gauge.current.parentElement.style.opacity = p.gauge > 0.01 ? 1 : 0; } if (count.current) { const n = p.count ? String(p.count) : ''; if (count.current.textContent !== n) count.current.textContent = n; }
  }); }, [game, used]);
  useEffect(() => () => { if (print) URL.revokeObjectURL(print); }, [print]);
  if (!kind) return null; const free = game.play.steers;
  const down = e => { if (e.target.closest('button, a')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX, e.clientY, 0]; game.pressStop(true); }, move = e => { if (!drag.current || !free) return; const [x, y] = drag.current; game.nudgeStop((x - e.clientX) * 0.09, (e.clientY - y) * 0.09); drag.current = [e.clientX, e.clientY]; }, up = () => { drag.current = null; game.pressStop(false); };
  return (
    <section className="zd-at-stop" aria-label={STOPS[kind].does} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {kind === 'stars' && <canvas ref={sky} aria-hidden="true" />}
      <p className="zd-stop-hint" data-used={used}><kbd>{device === 'touch' ? (hold ? 'Hold' : 'Tap') : CONTROLS.look[device]}</kbd> {device !== 'touch' && hold ? 'hold to ' : ''}{STOPS[kind].does}</p>
      <b className="zd-stop-count" ref={count} aria-live="polite" /><i className="zd-stop-gauge" aria-hidden="true"><i ref={gauge} /></i>
      {print && <figure className="zd-print"><img src={print} alt="The picture just taken" /><a href={print} download="zendrive.png">Keep it</a></figure>}
      <button type="button" className="zd-viewer-back" onClick={onLeave}>Drive on</button>
    </section>
  );
}
