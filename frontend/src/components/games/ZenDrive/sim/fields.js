// The countryside: a patchwork of fields on both sides of the road, and the villages the road runs through. This file only
// knows what is where; gfx/farmland.js and gfx/village.js build it, gfx/world.js colours the ground.
// Local measure: s along the road, d metres to its side (+ is towards the sea).
import { hash2, mulberry32 } from './noise.js';

/** What grows, or stands, in a field. rgb: colour from afar. rows: how much of it is in furrows. */
export const CROPS = {
  pasture: { rgb: [0.085, 0.150, 0.030], rows: 0, share: 3 }, wheat: { rgb: [0.420, 0.300, 0.085], rows: 0.55, share: 2.2 }, plough: { rgb: [0.120, 0.070, 0.042], rows: 1, share: 1.2 },
  rape: { rgb: [0.560, 0.470, 0.030], rows: 0.2, share: 0.9 }, lavender: { rgb: [0.200, 0.110, 0.330], rows: 1, share: 0.6 }, hay: { rgb: [0.330, 0.290, 0.105], rows: 0.3, share: 1.2 },
  vines: { rgb: [0.120, 0.130, 0.045], rows: 1, share: 0.8 }, orchard: { rgb: [0.095, 0.145, 0.035], rows: 0, share: 1 }, greens: { rgb: [0.060, 0.170, 0.070], rows: 1, share: 0.9 },
  maize: { rgb: [0.110, 0.170, 0.030], rows: 0.6, share: 0.9 }, poppies: { rgb: [0.250, 0.110, 0.045], rows: 0, share: 0.4 }, copse: { rgb: [0.045, 0.070, 0.022], rows: 0, share: 0.8 }, sunflowers: { rgb: [0.330, 0.250, 0.030], rows: 0.6, share: 0.5 },
};
const NAMES = Object.keys(CROPS), TOTAL = NAMES.reduce((a, n) => a + CROPS[n].share, 0);
export const BORDERS = ['hedge', 'wall', 'hedge', 'fence', 'wall', 'none', 'hedge'];
const TIERS = [9.4, 74, 162, 285, 450, 680, 1000, 1500], LONG = 132; // metres from the road where one row of fields ends and the next begins; how long a field is, roughly

// Villages. A plan is put together from parts, and no two in one world share more than half of them.
export const CENTRES = ['green', 'market', 'crossroads', 'churchyard', 'terrace', 'manor', 'pond'], CHURCHES = ['spire', 'tower', 'bellcote', 'round', 'dome', 'stave', 'ruined'], PIECES = ['well', 'cross', 'fountain', 'statue', 'clock', 'oak', 'maypole', 'pump'];
export const STYLES = ['stone', 'timbered', 'whitewash', 'brick', 'painted'], ROOFS = ['slate', 'thatch', 'tile', 'hipped'];

export function createFields({ road, seed = 1 }) {
  const { regions } = road, share = {}, cuts = new Map(), villages = [];
  const cut = (side, tier, j) => j * LONG + (hash2(j * 7 + tier, side * 13 + 5, seed) - 0.5) * 78;
  function draw(side, tier, j) { let r = hash2(j * 11 + tier * 3, side * 17 + 29, seed + 91) * TOTAL; for (const n of NAMES) if ((r -= CROPS[n].share) <= 0) return n; return 'pasture'; }
  /** The field that covers (s, d): its row, number, crop and bounds. No village in it, and no thought for whether this is countryside. */
  function plot(s, d) {
    const side = d < 0 ? -1 : 1, a = Math.abs(d); let tier = 0; while (tier < TIERS.length - 1 && a >= TIERS[tier + 1]) tier++; if (a < TIERS[0] || a >= TIERS.at(-1)) return null;
    let j = Math.floor(s / LONG); if (s < cut(side, tier, j)) j--; else if (s >= cut(side, tier, j + 1)) j++; const key = (j * 32 + tier * 2 + (side > 0 ? 1 : 0)); let p = cuts.get(key);
    if (!p) { let crop = draw(side, tier, j); if (crop === draw(side, tier, j - 1)) crop = NAMES[(NAMES.indexOf(crop) + 1 + Math.floor(hash2(j, tier + side, seed + 5) * (NAMES.length - 1))) % NAMES.length]; if (tier === 0 && crop === 'copse') crop = 'pasture'; // no wood right at the road: that is what the forest is for
      p = { side, tier, j, crop, from: cut(side, tier, j), to: cut(side, tier, j + 1), near: TIERS[tier], far: TIERS[tier + 1] ?? TIERS[tier], front: BORDERS[Math.floor(hash2(j, tier * 5 + side, seed + 17) * BORDERS.length)], end: BORDERS[Math.floor(hash2(j, tier * 5 + side, seed + 23) * BORDERS.length)], seed: Math.floor(hash2(j * 3 + side, tier, seed + 41) * 1e9) }; cuts.set(key, p); if (cuts.size > 4000) cuts.delete(cuts.keys().next().value); }
    return p;
  }
  const inside = s => regions.at(s, share).fields;

  /** Villages of every stretch of countryside as far as `s`, in order. */
  let done = 0;
  function survey(s) {
    regions.index(s + 9000); for (; done < regions.list.length - 1 && regions.list[done].from < s + 9000; done++) {
      const p = regions.list[done]; if (p.type !== 'fields') continue; const n = Math.max(1, Math.round((p.to - p.from) / 2500)), r = mulberry32((seed ^ 0x7f4a7c15) + done * 7919);
      for (let i = 0; i < n; i++) {
        const half = 105 + r() * 75, c = p.from + 700 + (p.to - p.from - 1400) * ((i + 0.5) / n) + (r() - 0.5) * 260; let best = null, top = 1e9; for (let q = -160; q <= 160; q += 20) { let bend = 0; for (let o = -half; o <= half; o += 20) bend = Math.max(bend, Math.abs(road.at(c + q + o, {}).curvature)); const score = bend * 1000 + Math.abs(q) / 160; if (score < top) { top = score; best = c + q; } } // on the straightest piece nearby
        let plan, tries = 0; do { const one = l => l[Math.floor(r() * l.length)]; plan = { centre: one(CENTRES), church: one(CHURCHES), piece: one(PIECES), style: one(STYLES), roof: one(ROOFS) }; tries++; } while (tries < 200 && villages.some((v, k) => { const same = ['centre', 'church', 'piece', 'style', 'roof'].filter(q => v[q] === plan[q]).length; return same > 2 || (k > villages.length - 4 && (v.centre === plan.centre || v.church === plan.church)); }) );
        const v = { ...plan, s: best, half, side: r() < 0.6 ? -1 : 1, n: villages.length, seed: Math.floor(r() * 1e9), at: (r() - 0.5) * half * 0.7 }; villages.push(v);
      }
    }
  }
  /** The village at s, or within `reach` metres of it, or null. */
  function village(s, reach = 0) { if (!regions.index) return null; survey(s); for (let i = villages.length - 1; i >= 0; i--) { const v = villages[i]; if (Math.abs(v.s - s) < v.half + reach) return v; if (v.s < s - 2000) break; } return null; }
  /** How deep a village is: its houses, yards and lanes. */
  const deep = 74;
  /** The field at (s, d) for the ground's colour, or null: outside the countryside, or where people live. */
  function crop(s, d) { const p = plot(s, d); return p && !(Math.abs(d) < deep && village(s, 6)) ? p : null; }

  const layouts = new Map();
  /** Everything in a village and where: { what, s, d, turn, ... }. `turn` 0 faces the road from inland, PI from the sea side. */
  function layout(v) {
    if (layouts.has(v)) return layouts.get(v); const r = mulberry32(v.seed), items = [], trees = [], paved = [], C = v.side, O = v.s + v.at, face = d => (d < 0 ? 0 : Math.PI), put = (what, ds, d, more) => { const it = { what, s: O + ds, d, turn: face(d), seed: Math.floor(r() * 1e9), ...more }; items.push(it); return it; }, tree = (ds, d, sp = 2, size = 0.8 + 0.35 * r()) => trees.push([O + ds, d, sp, size]);
    const room = { green: 34, market: 25, crossroads: 6, churchyard: 24, terrace: 9, manor: 15, pond: 27 }[v.centre], back = 40 + 8 * r();
    if (v.centre === 'green') { put('piece', 0, C * 24, { kind: v.piece }); put('church', 6 - 12 * r(), C * 56); for (const e of [-24, 24]) put('house', e, C * 52, { l: 10 }); for (const [a, b] of [[-26, 14], [26, 14], [-27, 34], [27, 35], [-9, 38], [12, 13]]) tree(a, C * b); for (const e of [-1, 1]) put('bench', e * 6, C * 20); }
    if (v.centre === 'market') { paved.push([-22, 22, 5, 42]); put('hall', -3, C * 27); put('piece', 13, C * 17, { kind: v.piece }); for (let i = 0; i < 6; i++) put('stall', -16 + (i % 3) * 8 + (i > 2 ? 3 : 0), C * (i > 2 ? 40 : 13.5)); put('church', -10 + 20 * r(), C * 62); for (const e of [-1, 1]) put('house', e * 21, C * 50, { l: 9 }); }
    if (v.centre === 'crossroads') { paved.push([-3.4, 3.4, -deep, deep]); put('piece', 9, C * 10.5, { kind: v.piece }); put('signpost', -5.4, -C * 7.4); for (const side of [-1, 1]) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) if (r() < 0.86) put('house', e * (9.5 + 2 * r()), side * (30 + i * 15), { turn: e < 0 ? Math.PI / 2 : -Math.PI / 2, l: 9 + 3 * r() }); }
    if (v.centre === 'churchyard') { put('church', 2, C * 31); put('graves', -13, C * 22); put('graves', 15, C * 38); put('yard', 0, C * 30, { w: 46, l: 42 }); for (const [a, b] of [[-19, 15], [19, 16], [-18, 46], [18, 47]]) tree(a, C * b, 1, 0.9); put('piece', -4, -C * 9.6, { kind: v.piece }); }
    if (v.centre === 'terrace') { put('piece', 0, C * 11, { kind: v.piece }); for (const e of [-1, 1]) tree(e * 7, C * 13); }
    if (v.centre === 'manor') { put('gate', 0, C * 9); paved.push([-2.4, 2.4, C > 0 ? 5 : -58, C > 0 ? 58 : -5]); put('manor', 0, C * 66); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) tree(e * 7, C * (16 + i * 7.4), 2, 0.75); put('piece', 0, C * 48, { kind: 'fountain' }); }
    if (v.centre === 'pond') { put('pond', 0, C * 26, { w: 15 + 4 * r() }); put('piece', -20, C * 14, { kind: v.piece }); for (const [a, b] of [[-19, 34], [20, 30], [17, 15]]) tree(a, C * b); for (const e of [-1, 1]) put('bench', e * 11, C * 12); put('house', -10, C * 58, { l: 11 }); put('house', 12, C * 57, { l: 10 }); }
    if (!['green', 'market', 'churchyard'].includes(v.centre)) put('church', (r() < 0.5 ? -1 : 1) * v.half * (0.42 + 0.2 * r()), -C * 40);
    const church = items.find(i => i.what === 'church'), rows = v.centre === 'terrace'; let pub = false, shop = false;
    for (const side of [-C, C]) for (let at = -v.half + 8 - v.at; at < v.half - 8 - v.at;) { // along the street
      const l = rows ? 6.6 : 8 + 4.5 * r(), mid = at + l / 2, gap = rows ? (r() < 0.2 ? 6 : 0.02) : 3 + 7 * r() ** 1.6; at += l + gap; if ((side === C && Math.abs(mid) < room + l / 2) || (v.centre === 'crossroads' && Math.abs(mid) < 5 + l / 2)) continue; const d = side * ((rows ? 12.8 : 13.4 + 3.4 * r()));
      if (Math.sign(church.d) === side && Math.abs(O + mid - church.s) < 9 && Math.abs(church.d) < 52) { put('yard', mid, side * 12, { w: 6, l }); continue; }
      const what = !pub && side === -C && mid > -14 ? 'pub' : !shop && r() < 0.25 ? 'shop' : 'house'; if (what === 'pub') pub = true; if (what === 'shop') shop = true; put(what, mid, d, { l, row: rows, own: r() < 0.3 ? STYLES[Math.floor(r() * STYLES.length)] : null }); if (!rows && r() < 0.5) put('front', mid, side * 8.1, { l });
      if (!rows && r() < 0.38 && !(side === C && Math.abs(mid) < room + 16)) put(r() < 0.75 ? 'house' : 'shed', mid + 3, side * back, { l: 9 }); else if (r() < 0.4) tree(mid, side * (30 + 14 * r()), 2);
    }
    for (let i = 0; i < 3; i++) put('car', (r() - 0.5) * v.half * 1.5, (r() < 0.5 ? -1 : 1) * 6.6); for (let a = -v.half + 14, i = 0; a < v.half - 8; a += 34, i++) put('lamp', a - v.at, (i % 2 ? 1 : -1) * 6.4); if (r() < 0.45) for (let i = -2; i <= 2; i++) put('bunting', i * 14, 0); put('box', room + 4, C * 7.2);
    const out = { items, trees, paved: paved.map(([a, b, c, e]) => (c < 0 && e > 0 ? [O + a, O + b, c, e] : [O + a, O + b, C * c, C * e].map((q, i, l) => (i < 2 ? q : i === 2 ? Math.min(l[2], l[3]) : Math.max(l[2], l[3]))))) }; layouts.set(v, out); return out;
  }
  /** 0 to 1: trodden or cobbled ground in a village. */
  function paved(s, d) { const v = village(s, 4); if (!v || Math.abs(d) > deep + 4) return 0; let k = Math.abs(d) < 10 ? 0.8 : Math.abs(d) < 52 ? 0.22 : 0; for (const [a, b, c, e] of layout(v).paved) if (s > a - 1 && s < b + 1 && d > c - 1 && d < e + 1) k = 1; return k; }
  return { plot, crop, inside, village, villages, survey, layout, paved, deep, TIERS };
}
