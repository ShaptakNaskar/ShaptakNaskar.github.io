// The mechanics of an instrument: scales and needles. Pure, so every reading can be checked without pixels.
import { clamp } from '../sim/noise.js';

/** Angle in radians, clockwise from straight up. A needle rests on its stops, never past them. */
export const angleAt = (scale, value) => scale.from + (scale.to - scale.from) * clamp(value / scale.max, 0, 1);
export const createNeedle = settle => ({ x: 0, v: 0, settle });
/** Critically damped, solved exactly: it has weight, arrives without overshoot, and ignores frame rate. */
export function swing(n, target, dt) { const w = 1 / n.settle, d = n.x - target, c = n.v + w * d, e = Math.exp(-w * dt); n.x = target + (d + c * dt) * e; n.v = (n.v - w * c * dt) * e; return n.x; }
/** Odometer drums, most significant first: the last turns all the time, the rest only as it passes nine. */
export function drums(value, cells) { const out = []; let carry = 0; for (let i = 0; i < cells; i++) { const t = value * 10 / 10 ** i, base = Math.floor(t + 1e-6) % 10, roll = i === 0 ? Math.max(0, t - Math.floor(t + 1e-6)) : carry; out.unshift({ digit: base, roll }); carry = base === 9 ? roll : 0; } return out; }

const D = Math.PI / 180, span = a => ({ from: -a * D, to: a * D });
/** What each car can read. Speeds clear its top speed; revs clear its own redline, in thousands. */
export const CLUSTERS = {
  phoenix: { settle: { speed: 0.11, rev: 0.07 }, speed: { kmh: { max: 240, label: 60, tick: 20, ...span(120) }, mph: { max: 160, label: 40, tick: 20, ...span(120) } }, rev: { max: 7, label: 1, tick: 1, ...span(120) } },
  saba: { settle: { speed: 0.065, rev: 0.04 }, speed: { kmh: { max: 320, label: 80, tick: 20, ...span(118) }, mph: { max: 200, label: 40, tick: 10, ...span(118) } }, rev: { max: 10, label: 2, tick: 1, ...span(118) } },
  tiara: { settle: { speed: 0.075, rev: 0.045 }, speed: { kmh: { max: 240, label: 60, tick: 20, ...span(112) }, mph: { max: 160, label: 40, tick: 20, ...span(112) } }, rev: { max: 9, label: 3, tick: 1, ...span(112) } },
  lasley: { settle: { speed: 0.12, rev: 0.08 }, speed: { kmh: { max: 180, label: 60, tick: 20, ...span(125) }, mph: { max: 120, label: 40, tick: 10, ...span(125) } }, rev: { max: 8, label: 2, tick: 1, ...span(125) } },
  bokaroo: { settle: { speed: 0.12, rev: 0.08 }, speed: { kmh: { max: 160, label: 40, tick: 20, ...span(128) }, mph: { max: 100, label: 20, tick: 10, ...span(128) } }, rev: { max: 6, label: 2, tick: 1, ...span(120) } },
  rally: { settle: { speed: 0.055, rev: 0.03 }, speed: { kmh: { max: 240, label: 60, tick: 20, ...span(120) }, mph: { max: 160, label: 40, tick: 20, ...span(120) } }, rev: { max: 9, label: 3, tick: 1, ...span(120) } },
  scrambler: { settle: { speed: 0.10, rev: 0.06 }, speed: { kmh: { max: 200, label: 40, tick: 20, ...span(125) }, mph: { max: 120, label: 40, tick: 10, ...span(125) } }, rev: { max: 9, label: 3, tick: 1, ...span(125) } },
  bus: { settle: { speed: 0.13, rev: 0.09 }, speed: { kmh: { max: 160, label: 40, tick: 20, ...span(130) }, mph: { max: 100, label: 20, tick: 10, ...span(130) } }, rev: { max: 3, label: 1, tick: 0.5, ...span(115) } },
  halcyon: { settle: { speed: 0.05, rev: 0.032 }, speed: { kmh: { max: 320, label: 80, tick: 20, ...span(47) }, mph: { max: 200, label: 40, tick: 10, ...span(47) } }, rev: { max: 8, label: 2, tick: 1, ...span(42) } },
};
