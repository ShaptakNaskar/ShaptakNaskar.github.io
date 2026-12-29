// Boards beside the road: where each one stands and which advert is on it. Big billboards on two legs, and rows of small
// signs with one line on each. gfx/boards.js draws them. Everything follows from the seed, and no advert returns before all
// have been.
//
// A board only stands where it can be read: for two seconds at 100 km/h, from the driver's seat, with no hill in between.
// d: metres to the sea side of the road's middle, as everywhere in sim. Trees keep out of the way (`reserved`).
import { ADVERTS } from './adverts.js';
import { mulberry32 } from './noise.js';
import { HALF_WIDTH } from './road.js';

export const FORMS = {
  // w, h: the face. d: its middle from the road's. low: its lower edge above the road. from, to: metres before it, where it is read. need: metres of road that takes
  big: { w: 14, h: 5.6, d: 21, low: 2.7, from: 105, to: 26, need: 56, legs: [-4.7, 0, 4.7], r: 0.32 },
  sea: { w: 11.5, h: 4.6, d: 17.5, low: 2.5, from: 95, to: 22, need: 56, legs: [-3.8, 3.8], r: 0.32 },
  row: { w: 3.7, h: 1.85, d: HALF_WIDTH + 3.1, low: 1.35, from: 62, to: 12, need: 38, legs: [-1.35, 1.35], r: 0.12, gap: 52 },
};
/** Metres from one advert to the next: two to three and a half minutes at 100 km/h. More often was too much (user). */
const GAP = [3300, 5600], FIRST = -200, NONE = [], EYE = 1.95, AIM = 70;

export function createBoards({ road, terrain, seed = 1 }) {
  const { regions } = road, random = mulberry32(seed ^ 0x1b873593), list = [], blocks = new Map(), share = {}, bare = !['random', 'forks'].includes(regions.layout); let mark = FIRST, deck = [], side = 1;
  const spot = (s, d, lift = 0) => { const f = road.at(s, {}); return { x: f.x - Math.cos(f.heading) * d, z: f.z + Math.sin(f.heading) * d, y: f.y + f.bank * d + lift, heading: f.heading }; };
  /** Is this ground free of everything else? sign: 1 towards the sea, -1 inland. reach: metres along the road that are needed on either side. */
  function free(s, sign, reach) {
    const b = regions.bridgeNear(s), wide = (b.kind === 'viaduct' ? 230 : 70) + reach; if ((s > b.from - wide && s < b.to + wide) || regions.inFork(s, 520, 1480) || terrain.fields.village(s, 45 + reach)) return false;
    for (const p of terrain.sites.near(s)) { const away = Math.abs(p.s - s) - reach; if (away < (p.side === -sign ? (p.half || p.clear?.[1] || 0) + 32 + (p.sea ? 60 : 0) : 18)) return false; }
    if (sign > 0) for (const o of [0, 90, 180, 270, 340]) if (terrain.pulloff(s + o) > 0) return false; // the way to a stop has its own signs
    if (terrain.pulloff(s) > 0 || terrain.pulloff(s - 45) > 0) return false; const fair = regions.fairNear(s); return !(sign > 0 && fair && s > fair.from - 300 && s < fair.to + 300);
  }
  /** Metres of road, before the board, from which the whole of it is in view. */
  function seen(o) {
    const F = FORMS[o.form]; let m = 0; for (let k = F.to; k < F.from; k += 6) {
      const e = spot(o.s - k, EYE, 1.15), look = road.at(o.s - k, {}).heading; let ok = true;
      for (const q of [-1, 1]) { const x = o.x + Math.cos(o.turn) * q * o.w * 0.5, z = o.z - Math.sin(o.turn) * q * o.w * 0.5, a = Math.atan2(x - e.x, z - e.z) - look; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.66) { ok = false; break; }
        for (let t = 0.14; t < 0.99 && ok; t += 0.12) if (terrain.height(e.x + (x - e.x) * t, e.z + (z - e.z) * t) > e.y + (o.y + 0.2 - e.y) * t) ok = false; if (!ok) break; }
      if (ok) m += 6; } return m;
  }
  /** One board at s, or null if it cannot stand or be read there. */
  function stand(form, s, sign) {
    const F = FORMS[form], c = spot(s, F.d * sign), from = spot(s - AIM, EYE), turn = Math.atan2(c.x - from.x, c.z - from.z), base = road.at(s, {}).y; let high = -1e9, low = 1e9;
    const legs = F.legs.map(l => { const x = c.x + Math.cos(turn) * l, z = c.z - Math.sin(turn) * l, y = terrain.drawn(x, z); high = Math.max(high, y); low = Math.min(low, y); return { x, z, y, l }; });
    for (const l of [-0.5, 0.5]) high = Math.max(high, terrain.drawn(c.x + Math.cos(turn) * l * F.w, c.z - Math.sin(turn) * l * F.w)); // nor may its ends be in the hillside
    const y = Math.max(base + F.low, high + (form === 'row' ? 1.1 : 1.3)); if (low < 4 || low < base - (form === 'row' ? 1.6 : 7) || y > base + F.low + (form === 'row' ? 0.9 : 4.5)) return null;
    if (terrain.railway(s, F.d * sign) || terrain.pier.reserved(c.x, c.z) || (form !== 'row' && terrain.sites.reserved(s, c.x, c.z))) return null;
    const o = { form, s, d: F.d * sign, sign, x: c.x, y, z: c.z, turn, w: F.w, h: F.h, legs }; return seen(o) >= F.need ? o : null;
  }
  /** Would a pole at (s, d), close to the road's edge, stand in front of a small sign? Then it is left out (gfx/dress.js). */
  const hides = (s, d) => near(s).some(o => o.form === 'row' && o.sign === Math.sign(d) && s > o.s - 62 && s < o.s + 3);
  /** The arrows in bends stand every 20 m; a small sign goes between them. */
  const between = s => (Math.abs(s - Math.round(s / 20) * 20) > 2.6 ? s : s + 5.4);
  /** An advert at s, as one board or a row of them. */
  function put(advert, s, sign) {
    const A = ADVERTS[advert]; if (!A.row) { const w = regions.at(s, share); if (w.town > 0.2 || !free(s, sign, 8)) return null; const o = stand(sign > 0 ? 'sea' : 'big', s, sign); return o && [Object.assign(o, { advert, line: 0, back: 0 })]; }
    const n = A.say.length, out = []; if (!free(s + (n - 1) * FORMS.row.gap / 2, sign, (n - 1) * FORMS.row.gap / 2 + 6)) return null;
    for (let i = 0; i < n; i++) { const o = stand('row', between(s + i * FORMS.row.gap), sign); if (!o || terrain.pulloff(o.s) > 0) return null; out.push(Object.assign(o, { advert, line: i, back: n - 1 - i })); } return out; // whoever comes the other way reads the backs, in order as well
  }
  function grow() {
    if (!deck.length) { deck = ADVERTS.map((_, i) => i); for (let i = deck.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [deck[i], deck[k]] = [deck[k], deck[i]]; } }
    const want = mark + GAP[0] + (GAP[1] - GAP[0]) * random() ** 1.3, big = deck.find(i => !ADVERTS[i].row), small = deck.find(i => ADVERTS[i].row), next = deck[0], ways = [next, next === big ? small : big].filter(i => i !== undefined);
    for (let off = 0; off < 420; off += 14) for (const i of ways) for (const sign of [side, -side]) { const set = put(i, Math.round(want + off), sign); if (!set) continue; list.push(...set); deck.splice(deck.indexOf(i), 1); side = random() < 0.72 ? -sign : sign; mark = set[set.length - 1].s; return; }
    mark = want + 420 - GAP[0]; // nowhere here
  }
  /** Every board that can matter around s. */
  function near(s) {
    if (bare || !(s > 0)) return NONE; const b = Math.floor(s / 256); let l = blocks.get(b); if (l) return l;
    while (mark < b * 256 + 1500) grow(); l = list.filter(o => o.s > b * 256 - 60 && o.s < b * 256 + 400); if (!l.length) l = NONE; blocks.set(b, l); return l;
  }
  /** Kept free: the ground a board stands on, and for tall things (trees) also what lies between it and its readers. d: metres to the sea side. */
  function reserved(s, d, tall = true) {
    for (const o of near(s)) { const v = s - o.s, u = d * o.sign, F = FORMS[o.form], out = Math.abs(o.d) + F.w / 2; if (u < HALF_WIDTH || v > 5 || v < -F.from) continue; if (v > -5 && u < out + 2 && u > Math.abs(o.d) - F.w / 2 - 2) return true; if (tall && u < out * (1 + v / F.from) + 3.5) return true; } return false;
  }
  /** Is there a board within r metres along the road? */
  const by = (s, r) => near(s).some(o => Math.abs(o.s - s) < r);
  const inside = (s0, s1) => { near(s0); return near(s1).concat(near(s0)).filter((o, i, a) => o.s >= s0 && o.s < s1 && a.indexOf(o) === i); };
  return { near, reserved, hides, by, between: inside, seen, list, get mark() { return mark; } };
}
