// The route of the full performance test: one world that has everything, and where in it to look. Always the same, so two
// computers, or one on two days, can be compared.
import { KINDS, skyFor } from './moments.js';

export const TOUR = { seed: 156, curves: 'normal', reach: 42000 };
const BRIDGE_NAMES = { hanging: 'Hanging bridge', arch: 'Stone arch bridge', truss: 'Steel truss bridge', causeway: 'Sea causeway', covered: 'Covered bridge', viaduct: 'Railway viaduct' };
export const SURPRISES = { train: 'Train', birds: 'Birds', balloon: 'Balloon', breakdown: 'Breakdown', sheep: 'Sheep', deer: 'Deer', duster: 'Crop duster', whale: 'Whale', dolphins: 'Dolphins', wedding: 'Wedding', ship: 'Ship in the mist', stars: 'Shooting stars', lanterns: 'Lanterns', airshow: 'Air show', kites: 'Kites', regatta: 'Yacht race', skier: 'Water-skier', galleon: 'Tall ship', submarine: 'Submarine', trawler: 'Trawler', kitesurf: 'Kite surfers', geese: 'Geese', paragliders: 'Paragliders', airship: 'Airship', parachutes: 'Parachutes', helicopter: 'Helicopter', banner: 'Banner plane', starlings: 'Starlings', drones: 'Drone show', visitor: 'Visitor', horses: 'Horses', marathon: 'Marathon', band: 'Marching band', skiers: 'Skiers', avalanche: 'Avalanche', bear: 'Bears', bale: 'Runaway bale', beacons: 'Beacons', dustdevil: 'Dust devil', filming: 'Film crew' };

/** Countryside, a village, one bridge of each kind and a carnival: { name, s } to start from. */
export function sights({ road, terrain }) {
  const R = road.regions; R.index(TOUR.reach); terrain.fields.survey(TOUR.reach); const v = terrain.fields.villages[0], list = [];
  if (v) list.push({ name: 'Countryside', s: v.s - v.half - 620 }, { name: 'Village', s: v.s - v.half - 10 });
  for (const kind in BRIDGE_NAMES) { const b = R.list.find(p => p.kind === kind && p.from > 1500 && p.to < TOUR.reach); if (b) list.push({ name: BRIDGE_NAMES[kind], s: b.from + Math.min(60, (b.to - b.from) * 0.1) }); }
  return list;
}
export function carnival({ road, terrain }) { const f = road.regions.list.find(p => p.fair && p.from > 1500 && p.to < TOUR.reach); return f ? terrain.pier.nearest((f.from + f.to) / 2).s - 210 : null; }

// Seconds from its beginning to the moment worth looking at. In this world they were looked up: from there it is in the picture for the next six seconds.
const WHEN = { whale: 18, dolphins: 22, beacons: 8, skier: 24.5, avalanche: 33.5, galleon: 36, train: 1.5, birds: 3, balloon: 10.5, breakdown: 16.5, sheep: 25.5, deer: 8, duster: 25.5, wedding: 29.5,
  ship: 25.5, stars: 4, lanterns: 5.5, airshow: 10.5, kites: 3, regatta: 21, submarine: 31.5, trawler: 29, kitesurf: 12.5, geese: 7.5, paragliders: 18, airship: 31, parachutes: 10.5, helicopter: 21.5,
  banner: 30.5, starlings: 16, drones: 18, visitor: 11.5, horses: 22, marathon: 12.5, band: 22, skiers: 21.5, bear: 29, bale: 18.5, dustdevil: 6.5, filming: 26.5 };

/** Start a surprise and let it run, unseen, until a car at v m/s would be at the best place to see it. Returns that place, or null. */
export function stageSurprise({ road, moments, kind, v = 25 }) {
  const { sky } = skyFor(kind), f = {}, car = s => { road.at(s, f); return { s, d: 1.95, v, dir: 1, x: f.x - Math.cos(f.heading) * 1.95, y: f.y, z: f.z + Math.sin(f.heading) * 1.95, yaw: f.heading }; }; moments.clear(); moments.replay(KINDS.indexOf(kind)); moments.sky(sky);
  let s = null, now = null; if (kind === 'train') { const b = road.regions.list.find(p => p.kind === 'viaduct' && p.from > 1500); if (b) { s = b.from - 180; now = moments.force(kind, car(s)); } }
  else for (let at = 2000; at < TOUR.reach - 2000 && !now; at += kind === 'wedding' ? 60 : 240) if (moments.fits(kind, { s: at, d: 1.95, v, dir: 1 })) { s = at; now = moments.force(kind, car(at)); }
  if (!now) return null; for (let t = 0; t < WHEN[kind]; t += 1 / 30) { s += v / 30; if (!moments.update(1 / 30, car(s), sky)) return null; }
  return s;
}
export { KINDS, skyFor };
