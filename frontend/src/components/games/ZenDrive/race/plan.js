// What kind of race: the choices, and one word that holds them all, for a link.
import { VEHICLES } from '../sim/vehicles.js';
import { SKILL } from './driver.js';

export const CHOICES = { length: [2000, 5000, 10000], rivals: [3, 6, 11], level: Object.keys(SKILL) }, PLAN = { length: 5000, rivals: 3, level: 'steady', seed: 11 };
/** Whatever is missing or nonsense becomes the usual race. */
export const sane = p => { const out = { ...PLAN }; for (const k in CHOICES) if (CHOICES[k].includes(p?.[k])) out[k] = p[k]; if (Number.isInteger(p?.seed) && p.seed > 0 && p.seed < 1e9) out.seed = p.seed; return out; };
/** A race as one word for a link, and back: road, kilometres, others, level, vehicle. */
export const toWord = (p, vehicle) => [p.seed, p.length / 1000, p.rivals, p.level, vehicle].join('-');
export function fromWord(word) { const [seed, km, rivals, level, vehicle] = String(word ?? '').split('-'); return Object.hasOwn(VEHICLES, vehicle) ? { plan: sane({ seed: +seed, length: km * 1000, rivals: +rivals, level }), vehicle } : null; }
