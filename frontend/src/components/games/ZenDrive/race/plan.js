// What kind of race: the choices, and one word that holds them all, for a link.
import { VEHICLES } from '../sim/vehicles.js';
import { SKILL } from './driver.js';

export const CHOICES = { length: [2000, 5000, 10000], rivals: [3, 6, 11], level: Object.keys(SKILL), curves: ['easy', 'normal', 'windy', 'tight'] }, PLAN = { length: 5000, rivals: 3, level: 'steady', curves: 'windy', seed: 11 };
/** Whatever is missing or nonsense becomes the usual race. `fallback` supplies the vehicle's default road when none is chosen. */
export const sane = (p, fallback) => { const out = { ...PLAN, ...(CHOICES.curves.includes(fallback) ? { curves: fallback } : null) }; for (const k in CHOICES) if (CHOICES[k].includes(p?.[k])) out[k] = p[k]; if (Number.isInteger(p?.seed) && p.seed > 0 && p.seed < 1e9) out.seed = p.seed; return out; };
/** A race as one word for a link, and back: road, kilometres, others, level, curves, vehicle. */
export const toWord = (p, vehicle) => [p.seed, p.length / 1000, p.rivals, p.level, p.curves ?? PLAN.curves, vehicle].join('-');
export function fromWord(word) {
  const parts = String(word ?? '').split('-');
  if (parts.length === 5) { const [seed, km, rivals, level, vehicle] = parts; return Object.hasOwn(VEHICLES, vehicle) ? { plan: sane({ seed: +seed, length: km * 1000, rivals: +rivals, level }), vehicle } : null; }
  const [seed, km, rivals, level, curves, vehicle] = parts;
  return Object.hasOwn(VEHICLES, vehicle) ? { plan: sane({ seed: +seed, length: km * 1000, rivals: +rivals, level, curves }), vehicle } : null;
}
