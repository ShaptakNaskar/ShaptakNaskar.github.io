// The country changes as you travel, and never in the same order twice. A plan is a list of stretches of road drawn from
// the seed: same seed, same world. Everything else (height, land, trees, houses, overlooks) asks the plan.
//
// The rules: no country follows itself; only neighbours that make sense meet; a bridge needs open coast or a town at its
// ends; none is missing for too long; and somewhere among the cliffs, now and then, a low bay with a carnival in it.
//
// Every 6 to 10 km the road forks, always on calm cliffs. One way goes on as it was. The other goes through a tunnel and
// comes out in another country. Some tunnels lead to the city, which no other road does: a map of its own, made of
// districts, that goes on until a fork's tunnel is taken out of it. `turns` says what was chosen at each fork so far (1: the tunnel); after a tunnel the
// plan is drawn afresh, so a seed and its turns are a whole world.
import { lerp, mulberry32, smoothstep } from './noise.js';

const FIRST = 2400; // the first overlook
export const COUNTRIES = ['cliffs', 'forest', 'town', 'bridge', 'pass'];
/** Plain words, for the performance report only: the game itself never names a place. */
export const NAMES = { cliffs: 'Cliffs', forest: 'Forest', town: 'Town', bridge: 'Bridge', pass: 'Mountain pass', city: 'City' };
/** Which may follow which. No beach below a snowy pass, and no woods at a bridge: an overlook needs a view between them. */
export const NEXT = { cliffs: ['forest', 'town', 'bridge', 'pass'], forest: ['cliffs', 'town', 'pass'], town: ['cliffs', 'forest', 'bridge'], bridge: ['cliffs', 'town'], pass: ['cliffs', 'forest'], city: ['cliffs', 'town', 'forest'] };
export const LENGTH = { cliffs: [1100, 2600], forest: [1500, 2600], town: [1700, 3000], bridge: [820, 1060], pass: [5600, 6600], fair: [2600, 2750] };
export const CITY = { odds: 0.4, open: 424, taper: 100, due: 4700 }; // how often a tunnel leads there; metres from its start to where the road widens, and over how many; and from one fork to the first stretch that may have the next
/** The districts. Bends (radius, m, and how far one turns, rad) follow real city expressways: the tight inner ring of one, the
 *  straight harbour line of another. `fork`: there is room beside the road for a way out. */
export const DISTRICTS = {
  downtown: { length: [1900, 2700], ease: 120, radius: [430, 1000], turn: 0.42, fork: true, level: (s, n) => 15 + 2.5 * n(s / 700, 9.4) },
  harbour: { length: [2000, 2900], ease: 160, radius: [900, 2400], turn: 0.30, level: (s, n) => 10 + 1.2 * n(s / 600, 4.8) },
  neon: { length: [1700, 2500], ease: 60, radius: [170, 420], turn: 0.62, fork: true, level: (s, n) => 14 + 3 * n(s / 340, 17.3) },
  skyway: { length: [2200, 2700], ease: 130, radius: [450, 1300], turn: 0.50, level: (s, n) => 43 + 3 * n(s / 800, 27.1) },
};
export const OVERDUE = 10, FAIR_GAP = [10000, 16000, 26000]; // stretches a country may be missing before it is sent for. Metres since the last carnival: may come, comes with the next cliffs, and cliffs are sent for
export const FORK = { gap: [6000, 10000], calm: 770, portal: 330, straight: 570, half: 150, exit: 1010, tail: 1500 }; // metres from the split: where the road calms down before it, the tunnel begins, its straight begins (and half the length of that), it ends, and the last of the stretch
const EDGE = { forest: 260, town: 260, bridge: 60, pass: 700 }; // metres over which each arrives and leaves
const LEVEL = { forest: (s, n) => 41 + 9 * n(s / 420, 21.7), town: (s, n) => 8.6 + 1.1 * n(s / 260, 5.2), bridge: () => 27, pass: (s, n) => 158 + 9 * n(s / 520, 13.1), fair: (s, n) => 17 + 2 * n(s / 300, 31.3), fork: (s, n) => 27 + 7 * n(s / 2400, 44.1) }; // a fork is level: a crest there would lift a fast car off the road just as it has to turn

/** The one loop of 21 km the game had until 2026-12-27. The performance test still drives it, so reports can be compared. */
function classic(i) {
  const base = FIRST + 21000 * Math.floor(i / 6), at = (type, from, to, rise, fall) => ({ type, from: base + from, to: base + to, rise: rise?.map(v => base + v), fall: fall?.map(v => base + v) });
  return [at('cliffs', i < 6 ? -FIRST - 1e4 : 0, 5350), at('forest', 5350, 7250, [5000, 5700], [6500, 7300]), at('town', 7450, 9950, [6650, 7750], [9700, 10350]), at('bridge', 10250, 11150, [9750, 10400], [11050, 11800]), at('cliffs', 11150, 13900), at('pass', 13900, 20600, [13500, 16100], [18300, 20900])][i % 6];
}

export function createRegions(seed = 1, layout = 'random', turns = []) {
  let random = mulberry32(seed ^ 0x3c6ef372); const forks = [], cities = [], list = [], missing = { cliffs: 1, forest: 1, town: 1, bridge: 1, pass: 1 }; let fairless = 6000 + random() * 14000, cursor = 0, lastFork = FIRST - random() * 1800, reach = FORK.gap[1] - 800 - 50; // reach: how far from one fork a stretch may end, so that the next still fits
  const pick = ([a, b]) => Math.round(a + (b - a) * random());

  function choose(now) {
    const since = list[list.length - 1].to - lastFork, ways = NEXT[now].filter(c => (c === 'cliffs' ? true : since + 500 + LENGTH[c][1] <= reach)), late = COUNTRIES.filter(c => c !== now && missing[c] >= OVERDUE).sort((a, b) => missing[b] - missing[a])[0];
    if (late) { const way = ways.includes(late) ? late : ways.filter(c => NEXT[c].includes(late))[0]; if (way) return way; } // straight there, or by the one step that leads to it
    if (now !== 'cliffs' && since + 500 <= 4830 && (fairless > FAIR_GAP[1] || (fairless > FAIR_GAP[0] && random() < 0.5))) return 'cliffs';
    // No favour for whatever has been away longest: that alone let a guesser who knew the last three stretches win too often.
    const weight = ways.map(c => (c === 'pass' ? 1.1 : c === 'cliffs' ? 0.85 : 1)); if (fairless > FAIR_GAP[0] && ways.length > 1) ways.forEach((c, i) => { if (c === 'pass') weight[i] = 0; }); // too long: it leaves no room for a carnival's bay before the next fork
    let r = random() * weight.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ways.length; i++) if ((r -= weight[i]) <= 0) return ways[i]; return ways[ways.length - 1];
  }
  /** Does the tunnel of fork n, on the coast, lead to the city? Often, and by the third at the latest. */
  function uptown(n) {
    let dry = 0, there = false; for (let i = 0; i <= n; i++) { if (turns[i] !== 1) continue; if (there) { there = false; dry = 0; continue; } const luck = mulberry32((seed ^ 0x1b873593) + 6151 * (i + 1) + turns.slice(0, i).reduce((a, t, j) => a + t * 769 * (j + 1), 0))(); there = luck < CITY.odds || dry >= 2; dry++; } return there;
  }
  /** The next stretch of the city. The first is always downtown: its towers fill the mouth of the tunnel. */
  function block(last) {
    const from = last.to, since = from - lastFork, first = last.type !== 'city'; if (first) cities.push({ from, to: Infinity }); const due = !first && since >= CITY.due, ago = d => { const i = list.findLastIndex(p => p.district === d); return Math.min(6, i < 0 ? 2 + list.filter(p => p.district && p.from >= cities.at(-1).from).length : list.length - i); };
    // The longer a district has not been seen the likelier it is, so none stays away, and still nobody can tell what is next.
    const ways = Object.keys(DISTRICTS).filter(d => d !== last.district && (!due || DISTRICTS[d].fork)), late = ways.find(d => ago(d) >= 6), odds = ways.map(d => ago(d) ** 1.5); let r = random() * odds.reduce((a, b) => a + b, 0), pickd = ways.length - 1; for (let i = 0; i < ways.length; i++) if ((r -= odds[i]) <= 0) { pickd = i; break; }
    const district = first ? 'downtown' : late ?? ways[pickd], taken = due && turns[forks.length] === 1;
    const fork = due ? { n: forks.length, s: Math.round((from + 900 + random() * 500) / 2) * 2, side: -1, taken, city: true } : null, to = fork ? Math.round(fork.s + (taken ? FORK.exit - 420 : FORK.tail + random() * 300)) : from + pick(DISTRICTS[district].length);
    if (fork) { forks.push(fork); lastFork = fork.s; if (taken) { cities.at(-1).to = fork.s; random = mulberry32((seed ^ 0x51ed270b) + 7919 * (fork.n + 1) + turns.slice(0, fork.n).reduce((a, t, i) => a + t * 104729 * (i + 1), 0)); fairless = Math.min(fairless, 9000); } }
    list.push({ type: 'city', district, fair: false, fork, from, to, rise: [from - 350, from + 350], fall: taken ? [to - 200, to + 800] : [to + 400, to + 900] });
  }
  function grow() {
    const i = list.length, last = list[i - 1]; if (layout === 'classic') { list.push(classic(i)); return; }
    if (!last) { const type = random() < 0.62 ? 'cliffs' : 'town', to = FIRST + pick([1200, 2800]); missing[type] = 0; list.push(type === 'town' ? { type, from: -20000, to, rise: [-20000, -19000], fall: [to - 250, to + 850] } : { type, from: -20000, to }); return; }
    if (cities.at(-1)?.to === Infinity || (last.fork?.taken && last.type !== 'city' && uptown(last.fork.n))) { block(last); return; }
    const type = choose(last.type), gap = last.fork?.taken && type === 'bridge' ? 620 : type === 'cliffs' || last.type === 'cliffs' ? 0 : last.type === 'bridge' ? 500 : type === 'bridge' ? 300 : 200, from = last.to + gap;
    for (const c of COUNTRIES) missing[c]++; missing[type] = 0; const since = from - lastFork, parts = type === 'cliffs' && since > 4830, fair = type === 'cliffs' && !parts && (fairless > FAIR_GAP[1] || (fairless > FAIR_GAP[0] && random() < 0.5)), off = parts ? Math.max(FORK.gap[0] - since, 800) + random() * Math.min(500, reach - Math.max(since, FORK.gap[0] - 800)) : 0, tail = parts ? random() * 300 : 0, taken = parts && turns[forks.length] === 1, to = parts ? Math.round(from + off + (taken ? FORK.exit - 420 : FORK.tail + tail)) : from + pick(LENGTH[fair ? 'fair' : type]); fairless = fair ? 0 : fairless + to - last.to;
    const slope = { forest: [[from - 350, from + 350], [to - 750, to + 50]], town: [[last.type === 'bridge' ? last.to - 100 : from - 800, from + 300], [to - 250, to + 850]], bridge: [[from - 500, from + 150], [to - 100, to + 650]], pass: [last.fork?.taken ? [from + 450, from + 3000] : [from - 400, from + 2200], [to - 2300, to + 300]], cliffs: fair ? [[from, from + 1000], [to - 1000, to]] : [] }[type];
    const fork = parts ? { n: forks.length, s: Math.round((from + off) / 2) * 2, side: random() < 0.5 ? 1 : -1, taken } : null; if (fork) { forks.push(fork); lastFork = fork.s; if (taken) random = mulberry32((seed ^ 0x51ed270b) + 7919 * (fork.n + 1) + turns.slice(0, fork.n).reduce((a, t, i) => a + t * 104729 * (i + 1), 0)); }
    if (last.fork?.taken && slope[0] && type !== 'pass') slope[0] = slope[0].map((v, i) => Math.max(v, last.fork.s + [600, 1000][i])); // nothing before the split may know where the tunnel leads
    if (fork) { slope[0] = [fork.s - 790, fork.s - 170]; slope[1] = [fork.s + 1050, fork.s + 1690]; }
    list.push({ type, fair, fork, from, to, rise: slope[0], fall: slope[1] });
  }
  /** The stretch at s; a gap between two belongs to the one before it. */
  function index(s) {
    while (!list.length || list[list.length - 1].to < s + 12000 || list.length < 4) grow();
    let i = Math.min(cursor, list.length - 1); if (!(list[i].from <= s && s < list[i + 1].from)) { let lo = 0, hi = list.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid].from <= s) lo = mid; else hi = mid; } i = lo; } cursor = i; return i;
  }
  /** How much of each country there is at arc length s, each 0 to 1. What is left over is cliffs. */
  function at(s, out = {}) {
    const i = index(s); out.forest = out.town = out.bridge = out.pass = 0; out.city = urban(s);
    for (let j = i > 0 ? i - 1 : 0; j <= i + 1; j++) { const p = list[j], k = EDGE[p.type]; if (k && s > p.from && s < p.to) out[p.type] = Math.max(out[p.type], smoothstep(p.from, p.from + k, s) * (1 - smoothstep(p.to - k, p.to, s))); }
    return out;
  }
  /** The fork nearest to s, or null: only cliffs have them. */
  function forkNear(s) { const i = index(s); let best = null, d = 4000; for (let j = Math.max(0, i - 2); j <= i + 2; j++) { const k = list[j]?.fork; if (k && Math.abs(k.s - s) < d) { d = Math.abs(k.s - s); best = k; } } return best; }
  /** 1 where the two roads run beside each other: the coast stands well back there. */
  function parting(s) { const k = forkNear(s); return k ? smoothstep(k.s - 420, k.s - 160, s) * (1 - (k.taken ? smoothstep(k.s + 420, k.s + 640, s) : smoothstep(k.s + 1000, k.s + 1300, s))) : 0; }
  const through = turns.includes(1), known = s => { if (s + 4000 > (list.at(-1)?.to ?? -1)) index(s); };
  /** 0 on the coast, 1 in the city. */
  function urban(s) { if (!through) return 0; known(s); let u = 0; for (const c of cities) if (s > c.from && s < c.to + 590) u = Math.max(u, smoothstep(c.from, c.from + 260, s) * (c.to === Infinity ? 1 : 1 - smoothstep(c.to + 330, c.to + 590, s))); return u; }
  /** 0 on an ordinary road, 1 where it has six lanes. The road out of the city is an ordinary one from the split on. */
  function wide(s) { if (!through) return 0; known(s); for (const c of cities) if (s > c.from + CITY.open && s < c.to) return smoothstep(c.from + CITY.open, c.from + CITY.open + CITY.taper, s); return 0; }
  /** Metres of extra lane on the right, for those about to leave the city: it opens before the split and becomes the way out. */
  function slip(s) { if (!through || wide(s) < 1) return 0; const k = forkNear(s), d = k ? s - k.s : 1e9; return k?.city && !k.taken && d > -200 && d < 128 ? 4 * smoothstep(-200, -100, d) : 0; }
  const share = {};
  function name(s) { at(s, share); if (share.city > 0.5) return 'city'; let best = 'cliffs', top = 0.5; for (const k in EDGE) if (share[k] > top) { top = share[k]; best = k; } return best; }
  /** Height of the road, given what it would be on the plain cliffs. */
  function height(s, cliffs, noise) {
    const i = index(s); let h = cliffs;
    for (let j = Math.max(0, i - 2); j <= i + 2; j++) { const p = list[j]; if (p?.rise && s > p.rise[0] && s < p.fall[1]) h = lerp(h, (p.district ? DISTRICTS[p.district].level : LEVEL[p.fork ? 'fork' : p.fair ? 'fair' : p.type])(s, noise), smoothstep(p.rise[0], p.rise[1], s) * (1 - smoothstep(p.fall[0], p.fall[1], s))); }
    return h;
  }
  /** How much of each district there is at s, adding up to 1. Outside the city: nothing. */
  function quarter(s, out = {}) {
    out.downtown = out.harbour = out.neon = out.skyway = 0; if (!through) return out; const i = index(s);
    for (let j = Math.max(0, i - 1); j <= i + 1; j++) { const p = list[j]; if (!p.district) continue; const first = !list[j - 1]?.district, last = p.fork?.taken; out[p.district] += (first ? 1 : smoothstep(p.from - 150, p.from + 150, s)) * (last ? 1 : 1 - smoothstep(p.to - 150, p.to + 150, s)); }
    return out;
  }
  const NONE = { from: -1e9, to: -1e9 };
  /** The bridge at or beside s: arc lengths of its two ends. Far away if there is none near. */
  function bridgeNear(s) { const i = index(s); let best = NONE, d = 1e9; for (let j = Math.max(0, i - 2); j <= i + 2; j++) { const p = list[j]; if (p?.type !== 'bridge') continue; const away = Math.max(p.from - s, s - p.to, 0); if (away < d) { d = away; best = p; } } return best; }
  /** The carnival's bay nearest to s, however far, as the stretch of road a pier may start from. */
  function fairNear(s) {
    if (layout === 'classic') return CLASSIC_FAIR; if (!Number.isFinite(s)) s = FIRST; let best = null, d = 1e9;
    for (let far = 40000; !best; far += 20000) { if (far > 40000 && cities.at(-1)?.to === Infinity) return NOWHERE; index(s + far); for (const p of list) { if (!p.fair) continue; const away = Math.abs((p.from + p.to) / 2 - s); if (away < d) { d = away; best = p; } } } // there is always another, if one goes far enough
    return (best.site ??= { from: best.from + 1000, to: best.to - 1000 });
  }
  /** Nowhere to stop for the view: in the woods, or on a bridge. */
  function shut(s) { const b = bridgeNear(s); return at(s, share).forest > 0.02 || (s > b.from - 150 && s < b.to + 150) || inFork(s, 430, 1450); }
  function inFork(s, before, after) { const k = forkNear(s); return !!k && s > k.s - before && s < k.s + after; }
  /** Arc length of the middle of the nth stretch of a kind. */
  function find(type, n = 0) { for (let i = 0; ; i++) { while (list.length <= i) grow(); if (list[i].type === type && list[i].to > FIRST && n-- === 0) return (Math.max(list[i].from, 0) + list[i].to) / 2; } }
  return { layout, turns, forks, cities, wide, slip, forkNear, inFork, parting, at, quarter, name, height, bridgeNear, fairNear, shut, find, index, list };
}
const CLASSIC_FAIR = { from: 3400, to: 5000 }, NOWHERE = { from: 0, to: 200 }; // there is none in the city: the last one lies where the world begins, out of sight
