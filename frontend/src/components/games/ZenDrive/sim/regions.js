// The country changes as you travel, and never in the same order twice. A plan is a list of stretches of road drawn from
// the seed: same seed, same world. Everything else (height, land, trees, houses, overlooks) asks the plan.
//
// The rules: no country follows itself; only neighbours that make sense meet; a bridge needs open coast or a town at its
// ends; none is missing for too long; and somewhere among the cliffs, now and then, a low bay with a carnival in it.
import { lerp, mulberry32, smoothstep } from './noise.js';

const FIRST = 2400; // the first overlook
export const COUNTRIES = ['cliffs', 'forest', 'town', 'bridge', 'pass'];
/** Plain words, for the performance report only: the game itself never names a place. */
export const NAMES = { cliffs: 'Cliffs', forest: 'Forest', town: 'Town', bridge: 'Bridge', pass: 'Mountain pass' };
/** Which may follow which. No beach below a snowy pass, and no woods at a bridge: an overlook needs a view between them. */
export const NEXT = { cliffs: ['forest', 'town', 'bridge', 'pass'], forest: ['cliffs', 'town', 'pass'], town: ['cliffs', 'forest', 'bridge'], bridge: ['cliffs', 'town'], pass: ['cliffs', 'forest'] };
export const LENGTH = { cliffs: [1100, 2600], forest: [1500, 2600], town: [1700, 3000], bridge: [820, 1060], pass: [5600, 7200], fair: [2800, 3300] };
export const OVERDUE = 10, FAIR_GAP = [10000, 16000, 26000]; // stretches a country may be missing before it is sent for. Metres since the last carnival: may come, comes with the next cliffs, and cliffs are sent for
const EDGE = { forest: 260, town: 260, bridge: 60, pass: 700 }; // metres over which each arrives and leaves
const LEVEL = { forest: (s, n) => 41 + 9 * n(s / 420, 21.7), town: (s, n) => 8.6 + 1.1 * n(s / 260, 5.2), bridge: () => 27, pass: (s, n) => 158 + 9 * n(s / 520, 13.1), fair: (s, n) => 17 + 2 * n(s / 300, 31.3) };

/** The one loop of 21 km the game had until 2026-12-27. The performance test still drives it, so reports can be compared. */
function classic(i) {
  const base = FIRST + 21000 * Math.floor(i / 6), at = (type, from, to, rise, fall) => ({ type, from: base + from, to: base + to, rise: rise?.map(v => base + v), fall: fall?.map(v => base + v) });
  return [at('cliffs', i < 6 ? -FIRST - 1e4 : 0, 5350), at('forest', 5350, 7250, [5000, 5700], [6500, 7300]), at('town', 7450, 9950, [6650, 7750], [9700, 10350]), at('bridge', 10250, 11150, [9750, 10400], [11050, 11800]), at('cliffs', 11150, 13900), at('pass', 13900, 20600, [13500, 16100], [18300, 20900])][i % 6];
}

export function createRegions(seed = 1, layout = 'random') {
  const random = mulberry32(seed ^ 0x3c6ef372), list = [], missing = { cliffs: 1, forest: 1, town: 1, bridge: 1, pass: 1 }; let fairless = 6000 + random() * 14000, cursor = 0;
  const pick = ([a, b]) => Math.round(a + (b - a) * random());

  function choose(now) {
    const ways = NEXT[now], late = COUNTRIES.filter(c => c !== now && missing[c] >= OVERDUE).sort((a, b) => missing[b] - missing[a])[0];
    if (late) return ways.includes(late) ? late : ways.filter(c => NEXT[c].includes(late))[0]; // straight there, or by the one step that leads to it
    if (now !== 'cliffs' && fairless > FAIR_GAP[2]) return 'cliffs';
    // No favour for whatever has been away longest: that alone let a guesser who knew the last three stretches win too often.
    const weight = ways.map(c => (c === 'pass' ? 0.6 : c === 'cliffs' ? 0.85 : 1)); let r = random() * weight.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ways.length; i++) if ((r -= weight[i]) <= 0) return ways[i]; return ways[ways.length - 1];
  }
  function grow() {
    const i = list.length, last = list[i - 1]; if (layout === 'classic') { list.push(classic(i)); return; }
    if (!last) { const type = random() < 0.62 ? 'cliffs' : 'town', to = FIRST + pick([1200, 2800]); missing[type] = 0; list.push(type === 'town' ? { type, from: -20000, to, rise: [-20000, -19000], fall: [to - 250, to + 850] } : { type, from: -20000, to }); return; }
    const type = choose(last.type), gap = type === 'cliffs' || last.type === 'cliffs' ? 0 : last.type === 'bridge' ? 500 : type === 'bridge' ? 300 : 200, from = last.to + gap;
    for (const c of COUNTRIES) missing[c]++; missing[type] = 0; const fair = type === 'cliffs' && (fairless > FAIR_GAP[1] || (fairless > FAIR_GAP[0] && random() < 0.5)), to = from + pick(LENGTH[fair ? 'fair' : type]); fairless = fair ? 0 : fairless + to - last.to;
    const slope = { forest: [[from - 350, from + 350], [to - 750, to + 50]], town: [[last.type === 'bridge' ? last.to - 100 : from - 800, from + 300], [to - 250, to + 850]], bridge: [[from - 500, from + 150], [to - 100, to + 650]], pass: [[from - 400, from + 2200], [to - 2300, to + 300]], cliffs: fair ? [[from, from + 1000], [to - 1000, to]] : [] }[type];
    list.push({ type, fair, from, to, rise: slope[0], fall: slope[1] });
  }
  /** The stretch at s; a gap between two belongs to the one before it. */
  function index(s) {
    while (!list.length || list[list.length - 1].to < s + 9000 || list.length < 4) grow();
    let i = Math.min(cursor, list.length - 1); if (!(list[i].from <= s && s < list[i + 1].from)) { let lo = 0, hi = list.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid].from <= s) lo = mid; else hi = mid; } i = lo; } cursor = i; return i;
  }
  /** How much of each country there is at arc length s, each 0 to 1. What is left over is cliffs. */
  function at(s, out = {}) {
    const i = index(s); out.forest = out.town = out.bridge = out.pass = 0;
    for (let j = i > 0 ? i - 1 : 0; j <= i + 1; j++) { const p = list[j], k = EDGE[p.type]; if (k && s > p.from && s < p.to) out[p.type] = Math.max(out[p.type], smoothstep(p.from, p.from + k, s) * (1 - smoothstep(p.to - k, p.to, s))); }
    return out;
  }
  const share = {};
  function name(s) { at(s, share); let best = 'cliffs', top = 0.5; for (const k in EDGE) if (share[k] > top) { top = share[k]; best = k; } return best; }
  /** Height of the road, given what it would be on the plain cliffs. */
  function height(s, cliffs, noise) {
    const i = index(s); let h = cliffs;
    for (let j = Math.max(0, i - 2); j <= i + 2; j++) { const p = list[j]; if (p?.rise && s > p.rise[0] && s < p.fall[1]) h = lerp(h, LEVEL[p.fair ? 'fair' : p.type](s, noise), smoothstep(p.rise[0], p.rise[1], s) * (1 - smoothstep(p.fall[0], p.fall[1], s))); }
    return h;
  }
  const NONE = { from: -1e9, to: -1e9 };
  /** The bridge at or beside s: arc lengths of its two ends. Far away if there is none near. */
  function bridgeNear(s) { const i = index(s); let best = NONE, d = 1e9; for (let j = Math.max(0, i - 2); j <= i + 2; j++) { const p = list[j]; if (p?.type !== 'bridge') continue; const away = Math.max(p.from - s, s - p.to, 0); if (away < d) { d = away; best = p; } } return best; }
  /** The carnival's bay nearest to s, however far, as the stretch of road a pier may start from. */
  function fairNear(s) {
    if (layout === 'classic') return CLASSIC_FAIR; let best = null, d = 1e9; index(s + 40000);
    for (const p of list) { if (!p.fair) continue; const away = Math.abs((p.from + p.to) / 2 - s); if (away < d) { d = away; best = p; } } return best && (best.site ??= { from: best.from + 1000, to: best.to - 1000 });
  }
  /** Nowhere to stop for the view: in the woods, or on a bridge. */
  function shut(s) { const b = bridgeNear(s); return at(s, share).forest > 0.02 || (s > b.from - 150 && s < b.to + 150); }
  /** Arc length of the middle of the nth stretch of a kind. */
  function find(type, n = 0) { for (let i = 0; ; i++) { while (list.length <= i) grow(); if (list[i].type === type && list[i].to > FIRST && n-- === 0) return (Math.max(list[i].from, 0) + list[i].to) / 2; } }
  return { layout, at, name, height, bridgeNear, fairNear, shut, find, index, list };
}
const CLASSIC_FAIR = { from: 3400, to: 5000 };
