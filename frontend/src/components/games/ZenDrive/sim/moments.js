// Surprises: things that happen while you drive by, once, here. This file decides when and where, and moves everything in
// them; gfx/moments.js only draws what it finds in `parts`. Nobody can learn when the next one comes, some are rare, and
// each has its own idea of a fitting place, hour and weather.
//
// Rules every one obeys (a robot checks them): it never pops up in view, but starts far off, or out of a tunnel, the water
// or the woods; whatever crosses the road is off it before a car needs to brake; and nothing ever comes at the car.
import { clamp, damp, lerp, mulberry32, smoothstep } from './noise.js';
import { TRACK } from './bridges.js';
import { MORE_MOMENTS, moreBuilders, DUSK } from './moreMoments.js';

export const WAIT = [75, 210]; // seconds between the end of one and the start of the next, at least and at most
/** Metres a driver needs to react and stop at v m/s, in the slowest-braking vehicle there is. */
export const stopping = v => v * 1.9 + v * v * 0.021;
const NEAR = [6, 9, 12, 15, 19, 24, 30, 38, 48]; // metres from the eye where a cliff's edge or a wall would hide what is below it
const FAR = v => clamp(v * 10.5, 520, 760), TAU = Math.PI * 2; // how far ahead most of them are set up

/** often: how likely against the others. where(c, s): does it fit here? Otherwise see `build`. */
export const MOMENTS = {
  train: { often: 0 }, // comes with every viaduct, not by chance
  birds: { often: 1, where: (c, s) => c.day > 0.3 && c.rain < 0.3 && c.open(s) },
  balloon: { often: 1.6, where: (c, s) => c.day > 0.6 && c.rain < 0.05 && c.wind < 1.4 && c.mist < 3 && c.meadow(s, -78, 26) },
  breakdown: { often: 0.04, where: (c, s) => c.open(s) && !c.rail(s) && c.straight(s) },
  sheep: { often: 0.5, where: (c, s) => c.day > 0.25 && (c.is(s, 'fields') || c.is(s, 'cliffs')) && c.open(s) && !c.rail(s) && c.straight(s) && Math.abs(c.hill(s, -24)) < 3.5 },
  deer: { often: 1.1, where: (c, s) => c.is(s, 'forest') && c.open(s) && !c.rail(s) },
  duster: { often: 1.6, where: (c, s) => c.day > 0.7 && c.rain < 0.05 && c.mist < 3 && c.is(s, 'fields') && c.is(s + 500, 'fields') && c.open(s) },
  whale: { often: 0.8, where: (c, s) => c.mist < 6 && c.sea(s, 70, 190) !== null },
  dolphins: { often: 10, where: (c, s) => c.mist < 6 && c.day > 0.2 && c.sea(s, 50, 130) !== null && c.sea(s + 120, 50, 150) !== null },
  wedding: { often: 14, where: (c, s) => c.day > 0.6 && c.rain < 0.05 && c.village(s) },
  ship: { often: 2.4, where: (c, s) => c.mist > 12 && c.sea(s, 120, 250) !== null },
  stars: { often: 0.2, when: 'night', where: c => c.day < 0.05 && c.cloud < 0.5 && c.rain === 0 },
  lanterns: { often: 0.35, when: 'night', where: (c, s) => c.day < 0.1 && c.rain < 0.05 && c.wind < 1.5 && (c.is(s, 'town') || c.meadow(s, -60, 14)) },
  airshow: { often: 0.5, where: (c, s) => !c.is(s, 'town') && !c.is(s + 500, 'town') && !c.is(s, 'forest') && c.day > 0.8 && c.cloud < 0.5 && c.rain === 0 && c.sea(s, 120, 420) !== null },
  kites: { often: 1.6, where: (c, s) => c.day > 0.6 && c.rain < 0.05 && c.mist < 3 && !c.is(s, 'forest') && !c.rail(s) && c.meadow(s, 24, 9) },
  ...MORE_MOMENTS,
};
export const KINDS = Object.keys(MOMENTS);
// Which side of the road: these are written for the land side but can as well be on the other; those belong to one.
const EITHER = ['balloon', 'lanterns', 'horses', 'parachutes', 'dustdevil', 'airship', 'visitor', 'geese', 'duster', 'sheep', 'deer', 'bear', 'bale'], LAND = ['beacons', 'paragliders', 'skiers', 'avalanche'], SEA = ['whale', 'dolphins', 'ship', 'airshow', 'kites', 'regatta', 'skier', 'galleon', 'submarine', 'trawler', 'kitesurf', 'helicopter', 'banner', 'starlings', 'drones'];
/** The sky a surprise needs: the hour and weather to set, and the same as its own rules see it. */
export const skyFor = kind => { const when = MOMENTS[kind].when, mist = kind === 'ship'; return { hour: when === 'night' ? 22.5 : when === 'dusk' ? DUSK : 15, weather: mist ? 'mist' : 'clear', sky: { night: when === 'night' ? 1 : when === 'dusk' ? 0.5 : 0, rain: 0, fog: mist ? 40 : 1, wind: 0.8, cloud: 0.3 } }; };

export function createMoments({ road, terrain, seed = 1 }) {
  let dice = mulberry32((seed ^ 0x5bd1e995) >>> 0); const random = () => dice(), { regions } = road, f = {}, share = {}, count = {}; let wanted = null, look = 0, wait = 40 + random() * 70, now = null, sky = { night: 0, rain: 0, fog: 1, wind: 0.8, cloud: 0.3 }, passed = null, recent = [], others = [];
  /** World place of (s, d): d metres to the sea side; y: on the ground, or `up` above the road. */
  const spotAt = (s, d, up) => { road.at(Math.max(0, s), f); const x = f.x - Math.cos(f.heading) * d, z = f.z + Math.sin(f.heading) * d; return { x, z, y: up === undefined ? terrain.height(x, z) : f.y + up, heading: f.heading }; };
  // Some can happen on either side: then everything about them is laid out mirrored. `turned`: -1 while such a one is on.
  let turned = 1, tally = 0; const place = (s, d, up) => spotAt(s, d * turned, up);
  const deep = (s, d) => { const p = place(s, d); return p.y < -4.5; };
  const c = {
    get day() { return 1 - sky.night; }, get rain() { return sky.rain; }, get mist() { return sky.fog; }, get wind() { return sky.wind; }, get cloud() { return sky.cloud; },
    is: (s, name) => regions.name(s) === name, rail: s => terrain.hasRail(s) || terrain.hasRail(s - 16) || terrain.hasRail(s + 16), straight: s => Math.abs(road.at(s, f).curvature) < 1 / 260 && Math.abs(road.at(s + 40, f).curvature) < 1 / 260 && Math.abs(road.at(s - 60, f).curvature) < 1 / 260,
    /** Nothing else here: no bridge, village, lay-by, carnival or building at the road. */
    open: s => { for (const o of [-45, 0, 45]) { const g = regions.bridgeNear(s + o); if ((s + o > g.from - 40 && s + o < g.to + 40) || terrain.pulloff(s + o) > 0 || terrain.pier.mouth(s + o) || terrain.sites.near(s + o).some(p => Math.abs(p.s - s - o) < (p.half || 6) + 14) || terrain.railway(s + o, -19)) return false; } return !terrain.boards.by(s, 16) && !terrain.fields.village(s, 60) && regions.at(s, share).town < 0.3 && regions.at(s, share).pass < 0.5; },
    /** The same, but mountains and towns will do: for what is in the air or far up a slope. */
    clear: s => { for (const o of [-45, 0, 45]) { const g = regions.bridgeNear(s + o); if ((s + o > g.from - 60 && s + o < g.to + 60) || terrain.pier.mouth(s + o) || terrain.railway(s + o, -19)) return false; } return true; },
    /** How much higher the ground is d metres to the side than the road; and whether snow lies there. */
    hill: (s, d) => { const p = place(s, d); return p.y - road.at(Math.max(0, s), f).y; }, snow: s => regions.at(s, share).pass > 0.85 && road.at(Math.max(0, s), f).y > 112,
    /** Fairly level dry ground, r metres about, d to the side. */
    meadow: (s, d, r) => { if (!c.open(s)) return false; const y = place(s, d).y; if (y < 7) return false; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(place(s + a, d + b).y - y) > r * 0.32) return false; return true; },
    /** How far out the water is deep enough, between near and far; null if it is not. */
    sea: (s, near, far) => { const g = regions.bridgeNear(s); if (s > g.from - 200 && s < g.to + 200) return null; const p = terrain.pier.near(s); if (p && Math.abs(p.s - s) < 420) return null; for (let d = near; d <= far; d += 20) if (deep(s, d) && deep(s + 45, d) && deep(s - 45, d)) return d; return null; },
    village: s => { const v = terrain.fields.village(s); return !!v && Math.abs(v.s - s) < 40; },
  };
  const part = (k, more) => ({ k, x: 0, y: -400, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, sy: 1, a: 1, seed: random(), hidden: false, ...more });
  const set = (p, q, lift = 0) => { p.x = q.x; p.y = q.y + lift; p.z = q.z; };

  /** Is another car where something wants to cross, or too near and fast to stop for it? (They all try to: see `block`.) */
  const busy = s => others.some(o => { const to = (s - o.s) * o.dir; return to > -8 && to < 8 + o.v * o.v / 7.5 && o.v > 0.8; });
  /** Each returns { parts, update(dt, car, m) → true when over, sound? }. car: { s, v, d, x, z, dir }; `ahead` metres to go. */
  const build = {
    train(at, car) { // out of one tunnel, along the viaduct beside the car, and into the other
      const b = at.bridge, way = at.dir, inA = way > 0 ? b.from - TRACK.reach : b.to + TRACK.reach, outB = way > 0 ? b.to + TRACK.reach : b.from - TRACK.reach, n = 6, LONG = 19.2, cars = Array.from({ length: n }, (_, i) => part(i ? 'coach' : 'loco', { i })); let nose = inA - way * 6, v = clamp(Math.abs(car.v), 16, 74), t = 0;
      return { parts: cars, sound: { kind: 'train', at: cars[1] }, update(dt, now, m) {
        if (t < 1.1 && t + dt >= 1.1) m.say('horn'); t += dt; const lead = (nose - now.s) * way, want = 26 + 24 * Math.sin(t * 0.33 + 0.6), goal = clamp(Math.abs(now.v) + (want - lead) * 0.16, 15, 78); v += clamp(goal - v, -5 * dt, 5.5 * dt); nose += way * v * dt; let out = 0;
        cars.forEach((p, i) => { const s = nose - way * (LONG / 2 + i * LONG), A = place(s + way * 6.4, TRACK.d, TRACK.lift), B = place(s - way * 6.4, TRACK.d, TRACK.lift); p.x = (A.x + B.x) / 2; p.y = (A.y + B.y) / 2 + 0.05; p.z = (A.z + B.z) / 2; p.yaw = Math.atan2(A.x - B.x, A.z - B.z); p.pitch = -Math.atan2(A.y - B.y, Math.hypot(A.x - B.x, A.z - B.z)); const inside = Math.max((inA - s) * way, (s - outB) * way); p.hidden = inside > 26; p.under = inside > -9.7; if (!p.hidden) out++; });
        return (nose - outB) * way > 40 + n * LONG || (!out && t > 3); }, v: () => v };
    },
    birds(at) { // a flock on the verge that goes up as the car comes
      const flock = Array.from({ length: 26 }, () => { const side = random() < 0.5 ? -1 : 1; return part('bird', { ds: (random() - 0.5) * 26, d: side * (6.2 + random() * 5), go: 0, late: random() * 0.5, out: side, vx: 0, h: 0, u: 0, w: 0, flap: random() * TAU }); }); let up = false;
      return { parts: flock, sound: { kind: 'wings', at: flock[0] }, update(dt, car, m) { const ahead = m.ahead(at.s); if (!up && ahead < Math.max(80, car.v * 2.6)) { up = true; m.say('wings'); } let far = 0;
        for (const p of flock) { if (up) { p.late -= dt; if (p.late < 0) { p.go += dt; const k = Math.min(1, p.go / 1.2); p.h += (3.4 + 4.6 * k + p.seed * 1.6) * dt; p.w += p.out * (3 + 4 * k) * dt; p.u += car.dir * (4 + 9 * k) * dt; } } const q = place(at.s + p.ds + p.u, p.d + p.w); p.x = q.x; p.z = q.z; p.y = q.y + 0.12 + p.h; p.yaw = q.heading + (car.dir < 0 ? Math.PI : 0) - p.out * 0.5; p.flap += dt * (p.go > 0 ? 17 + p.seed * 6 : 0); p.wing = p.go > 0 ? Math.sin(p.flap) : -2; p.pitch = p.go > 0 ? -0.25 : 0; far = Math.max(far, p.h); }
        return far > 70 || ahead < -260; } };
    },
    balloon(at) { // it lies in the meadow, fills, stands up and leaves
      const q = place(at.s, -78), bag = part('balloon', { tone: Math.floor(random() * 4) }), basket = part('basket'), crew = Array.from({ length: 5 }, (_, i) => part('person', { a: i / 5 * TAU, wave: 0 })), flame = part('flame', { s: 0 }); let fill = 0.03, h = 0, t = 0, drift = 0;
      return { parts: [bag, basket, flame, ...crew], sound: { kind: 'burner', at: basket }, update(dt, car, m) { const ahead = m.ahead(at.s), eta = ahead / Math.max(car.v, 9); t += dt; fill = Math.max(fill, 1 - smoothstep(5.5, 15, eta)); if (ahead < 470 && t > 12) fill = Math.min(1, fill + dt * 0.12); const stand = smoothstep(0.35, 0.95, fill); if (fill > 0.99 && (eta < 6 || t > 24)) { h += dt * lerp(1.1, 3.4, Math.min(1, h / 12)); drift += dt * Math.min(1, h / 20) * 2.2; }
        const x = q.x + drift, y = q.y + h; bag.x = x + (1 - stand) * 7 * Math.sin(q.heading); bag.z = q.z + (1 - stand) * 7 * Math.cos(q.heading); bag.y = y + 0.4 + stand * 3.4; bag.s = 0.12 + 0.88 * fill ** 0.6; bag.sy = lerp(0.16, 1, stand) * Math.min(1, fill * 1.6 + 0.1); bag.yaw = q.heading; bag.pitch = 0; basket.x = x; basket.z = q.z; basket.y = y; const burn = Math.sin(t * 1.3) > 0.2 && fill > 0.3; flame.x = x; flame.z = q.z; flame.y = y + 2.6; flame.s = damp(flame.s, burn ? 1 : 0, 14, dt); bag.a = flame.s;
        crew.forEach((p, i) => { const g = place(at.s + Math.cos(p.a) * 4.4, -78 + Math.sin(p.a) * 4.4); set(p, g); p.yaw = p.a; p.wave = h > 1 ? 1 : 0; p.i = i; }); return ahead < -500 || h > 170; } };
    },
    breakdown(at, car) { // bonnet up, steam, and someone who waves you on
      const side = car.dir > 0 ? 1 : -1, d = side * 7.1, q = place(at.s, d), wreck = part('wreck', { yaw: q.heading + (side > 0 ? 0 : Math.PI) + 0.05, tone: Math.floor(random() * 5) }), who = part('person', { wave: 1, i: 1 }), other = part('person', { i: 2 }), steam = Array.from({ length: 6 }, (_, i) => part('puff', { t: i / 6 })), blink = part('blink'); set(wreck, q); set(who, place(at.s - side * 5.2, side * 8.1)); set(other, place(at.s + side * 2.4, side * 8.6)); who.yaw = q.heading + (side > 0 ? Math.PI : 0); other.yaw = wreck.yaw + 2.6;
      return { parts: [wreck, who, other, blink, ...steam], solids: [[wreck, 1.05, 1.2], [wreck, 1.05, -1.2], [who, 0.35, 0], [other, 0.35, 0]], update(dt, now, m) { const nose = 1.7; blink.x = wreck.x; blink.z = wreck.z; blink.y = wreck.y; blink.yaw = wreck.yaw; blink.a = (m.t * 1.35) % 1 < 0.5 ? 1 : 0; for (const p of steam) { p.t = (p.t + dt * 0.36) % 1; p.x = wreck.x + Math.sin(wreck.yaw) * nose + p.t * 0.9; p.z = wreck.z + Math.cos(wreck.yaw) * nose; p.y = wreck.y + 1 + p.t * 2.6; p.s = 0.3 + p.t * 1.5; p.a = Math.sin(p.t * Math.PI) * 0.5; } return m.ahead(at.s) < -190; } };
    },
    sheep(at) { // a flock is taken across, a dog behind it
      const flock = Array.from({ length: 13 }, (_, i) => part('sheep', { ds: (random() - 0.5) * 9, d: -9.5 - i * 0.85 - random() * 1.6, v: 0, bob: random() * TAU })), dog = part('dog', { ds: 0, d: -23, v: 0, bob: 0 }), man = part('person', { ds: 6, d: -8.6, i: 3, v: 0, stick: 1 }), all = [...flock, dog]; let begun = false, soon = false; // soon: the traffic is stopped for them a little before they start
      return { parts: [...all, man], block: () => (all.some(p => Math.abs(p.d) < 6.6) || (soon && all.some(p => p.d < 6.6)) ? at.s : null), update(dt, car, m) { const ahead = m.ahead(at.s), eta = (ahead - 12) / Math.max(car.v, 0.1), room = stopping(car.v) + 14; soon = ahead > -5 && ahead < Math.max(380, car.v * 20); if (!begun && ahead < Math.max(240, car.v * 13.5)) begun = true; const push = begun ? 1 : 0;
        for (const p of all) { const on = Math.abs(p.d) < 5.9, need = (6.4 - p.d) / 2.7, close = ahead < room + car.v * 1.5 && ahead > -9; let go = push * (p.k === 'dog' ? 2.9 : 2.5); if (ahead > -14 && !on && p.d < 0 && (eta < need + room / Math.max(car.v, 1) + 1.4 || ahead < 24) && car.v > 1.2) go = 0; if (!on && p.d < 0 && ((ahead > -14 && ahead < 16) || busy(at.s))) go = 0; if (on && close) go = 7.5; if (p.d > 13 + p.seed * 7) go = 0; p.v = damp(p.v, go, on && close ? 9 : 3, dt); p.d += p.v * dt; const q = place(at.s + p.ds + Math.sin(p.d * 0.4 + p.seed * 6) * 0.7, p.d); p.bob += p.v * dt * 3.4; set(p, q, Math.abs(Math.sin(p.bob)) * 0.07 * Math.min(1, p.v)); p.yaw = q.heading - Math.PI / 2 * turned + Math.sin(p.d * 0.5 + p.seed * 9) * 0.25; }
        set(man, place(at.s + man.ds, man.d)); man.yaw = road.at(at.s, f).heading - Math.PI / 2; man.wave = begun ? 0.5 : 0; return ahead < -170; } };
    },
    deer(at) { // three of them, across in a few bounds, well ahead
      const herd = Array.from({ length: 3 }, (_, i) => part('deer', { d: -30 - i * 7, ds: i * 3.4 + random() * 2, v: 0, leap: random(), stag: i === 0 ? 1 : 0 })); let gone = false, soon = false;
      return { parts: herd, block: () => (herd.some(p => Math.abs(p.d) < 7) || (soon && herd.some(p => p.d < 7)) ? at.s : null), update(dt, car, m) { const ahead = m.ahead(at.s), room = stopping(car.v) + 10, lead = room + car.v * 4.6 + 20; soon = ahead > -5 && ahead < lead + car.v * 8 + 60; if (!gone && ahead < lead) gone = true; let done = 0;
        for (const p of herd) { const cross = (7 - p.d) / 11.5, may = ahead - car.v * cross > room; let go = gone ? 11.5 : 0; if (p.d < -6.4 && ((!may && ahead > -20) || busy(at.s))) go = 0; p.v = damp(p.v, go, 5, dt); p.d += p.v * dt; p.leap += p.v * dt / 6.4; const q = place(at.s + p.ds, p.d), k = p.leap % 1; p.h = Math.sin(k * Math.PI) * 1.25 * Math.min(1, p.v / 6); set(p, q, p.h); p.pitch = Math.cos(k * Math.PI) * -0.3 * Math.min(1, p.v / 6); p.yaw = q.heading - Math.PI / 2 * turned; if (p.d > 46) { p.hidden = true; done++; } } return done === 3 || ahead < -190; } };
    },
    duster(at, car) { // low over the crops beside the road, spraying, then up and over
      const way = car.dir, side = -46, plane = part('duster'), trail = Array.from({ length: 64 }, () => part('puff', { t: 9, wide: 1 })); let u = 1250, drop = 0;
      return { parts: [plane, ...trail], sound: { kind: 'plane', at: plane }, update(dt, now, m) { u -= 47 * dt; const low = smoothstep(900, 430, u) * (1 - smoothstep(-40, -330, u)), over = smoothstep(-60, -420, u), s = at.s + way * u, A = place(s, lerp(side, 34, over), 0), B = place(s - way * 12, lerp(side, 34, smoothstep(-60, -420, u - 12)), 0), ground = place(s, lerp(side, 34, over)).y, h = lerp(95, Math.max(ground, A.y) - A.y + 7.5, low); plane.x = A.x; plane.z = A.z; plane.y = damp(plane.y < -300 ? A.y + h : plane.y, A.y + h, 2.6, dt); plane.yaw = Math.atan2(B.x - A.x, B.z - A.z); plane.roll = (over > 0 && over < 1 ? -0.7 : 0) * Math.sin(over * Math.PI) * way; plane.pitch = damp(plane.pitch, over > 0.02 && over < 0.9 ? -0.3 : 0, 2, dt);
        drop += dt; if (low > 0.9 && drop > 0.065) { drop = 0; const p = trail.reduce((a, b) => (b.t > a.t ? b : a)); p.t = 0; p.x0 = plane.x; p.y0 = plane.y - 1; p.z0 = plane.z; } for (const p of trail) { p.t += dt; const k = p.t / 4.2; p.a = k < 1 ? (1 - k) * 0.30 * Math.min(1, k * 14 + 0.25) : 0; p.hidden = k >= 1; p.s = 4.5 + k * 9; p.x = p.x0 ?? 0; p.z = p.z0 ?? 0; p.y = (p.y0 ?? -400) - k * 3.6; } return u < -1100 || (m.ahead(at.s) < -900 && u < -500); } };
    },
    whale(at) { // breathes, dives, and comes right out
      const d = at.d, w = part('whale'), foam = part('foam', { a: 0 }), spray = Array.from({ length: 10 }, () => part('puff', { a: 0, t: 1 })); let t = -1, jumps = 0;
      return { parts: [w, foam, ...spray], sound: { kind: 'splash', at: foam }, update(dt, car, m) { const ahead = m.ahead(at.s); if (t < 0 && ahead < d * 1.9 + car.v * 1.8) { t = 0; } const q = place(at.s + jumps * 24, d, 0); w.x = foam.x = q.x; w.z = foam.z = q.z; foam.y = 0.25; w.yaw = q.heading + 0.9; if (t < 0) { w.y = -14; w.hidden = true; foam.a = 0; return ahead < -400; } t += dt; w.hidden = false; const u = t / 3.6; w.y = -10 + Math.sin(Math.min(1, u) * Math.PI) * 14.5; w.pitch = lerp(-1.25, 0.95, smoothstep(0.15, 0.95, u)); w.roll = u * 1.1; const hit = smoothstep(0.80, 0.94, u) * (1 - smoothstep(1.05, 1.7, u)), rise = smoothstep(0.05, 0.16, u) * (1 - smoothstep(0.3, 0.6, u)); foam.a = Math.max(hit, rise * 0.6); foam.s = 5 + 13 * smoothstep(0.8, 1.6, u) + 4 * rise; if (u > 0.82 && u < 0.86 && !w.said) { w.said = true; m.say('splash'); spray.forEach((p, i) => { p.t = 0; p.dir = i / 10 * TAU; }); }
        for (const p of spray) { p.t = Math.min(1, p.t + dt / 1.5); p.a = p.t < 1 ? 0.75 * (1 - p.t) : 0; p.s = 2.2 + p.t * 4; p.x = q.x + Math.cos(p.dir ?? 0) * p.t * 11; p.z = q.z + Math.sin(p.dir ?? 0) * p.t * 11; p.y = 1 + Math.sin(p.t * Math.PI) * 7; } if (u > 1.75) { jumps++; t = -0.001; w.said = false; if (jumps >= 3 || ahead < -60) return true; } return ahead < -450; } };
    },
    dolphins(at) { // a pod that keeps the car company for a while
      const pod = Array.from({ length: 6 }, (_, i) => part('dolphin', { s: 1.45, off: i * 5.5 + random() * 4, side: random() * 16 - 8, ph: i * 0.21 + random() * 0.2 })), foam = pod.map(() => part('foam', { a: 0, s: 1.6 })); let t = -1, u = 0, v = 9;
      return { parts: [...pod, ...foam], update(dt, car, m) { const ahead = m.ahead(at.s); if (t < 0) { pod.forEach(p => { p.hidden = true; p.y = -9; }); if (ahead < at.d * 1.7 + 40 + car.v * 4.6) t = 0; return ahead < -300; } t += dt; v = damp(v, clamp(car.v * 0.8, 9, 19), 1.4, dt); u += v * dt * car.dir; let wet = 0; pod.forEach((p, i) => { const s = at.s + u - car.dir * p.off, k = (t * 0.52 + p.ph) % 1, up = k < 0.42 ? Math.sin(k / 0.42 * Math.PI) : 0, d = at.d + p.side, q = place(s, d, 0); if (terrain.height(q.x, q.z) > -2.6) { wet++; p.dry = true; } p.x = q.x; p.z = q.z; p.y = up > 0 ? -1.2 + up * 4 : -7; p.hidden = up <= 0 || !!p.dry; p.pitch = k < 0.42 ? lerp(-0.85, 0.85, k / 0.42) : 0; p.yaw = q.heading + (car.dir < 0 ? Math.PI : 0); const e = foam[i]; e.x = q.x; e.z = q.z; e.y = 0.2; e.a = k < 0.5 ? 0.8 * (1 - Math.abs(k - 0.40) / 0.12) : 0; e.a = clamp(e.a, 0, 0.7); e.hidden = e.a <= 0; }); return wet > 2 || t > 34 || m.ahead(at.s + u) < -260; } };
    },
    wedding(at) { // guests along the street, a couple, confetti and bells
      const v = terrain.fields.village(at.s), o = v ? v.s + v.at : at.s, side = v ? v.side : 1, guests = Array.from({ length: 24 }, (_, i) => part('person', { ds: (i % 12) * 1.5 - 8.2 + random() * 0.5, d: (i < 12 ? -1 : 1) * (6.35 + random() * 0.5), i, wave: random() < 0.7 ? 1 : 0, party: 1 })), pair = [part('person', { ds: -1, i: 90, wave: 1, bride: 1 }), part('person', { ds: 0, i: 91, wave: 1, groom: 1 })], paper = Array.from({ length: 70 }, () => part('confetti', { t: random() })), limo = part('wreck', { tone: 9, shut: 1 }); for (const p of guests) { set(p, place(o + p.ds, p.d)); p.yaw = road.at(o + p.ds, f).heading + (p.d < 0 ? -Math.PI / 2 : Math.PI / 2); } pair.forEach(p => { set(p, place(o + p.ds, side * 8)); p.yaw = road.at(o, f).heading + (side < 0 ? -Math.PI / 2 : Math.PI / 2); }); set(limo, place(o + 13, side * 7)); limo.yaw = road.at(o + 13, f).heading; let rung = 0;
      return { parts: [...guests, ...pair, limo, ...paper], solids: [[limo, 1.05, 1.2], [limo, 1.05, -1.2], ...[...guests, ...pair].map(p => [p, 0.3, 0])], sound: { kind: 'bells', at: pair[0] }, update(dt, car, m) { const ahead = m.ahead(o); rung -= dt; if (rung < 0 && Math.abs(ahead) < 330) { rung = 0.62; m.say('bell'); } const near = ahead < 60 + car.v * 2; for (const p of paper) { p.t += dt * 0.34; if (p.t > 1) { p.t = 0; p.on = near; p.ds = random() * 18 - 9; p.d = random() * 13 - 6.5; } const q = place(o + (p.ds ?? 0), p.d ?? 0, 0); p.hidden = !p.on; p.x = q.x + Math.sin(p.t * 9 + p.seed * 9) * 0.5; p.z = q.z; p.y = q.y + 0.1 + 5.2 * Math.sin(Math.min(1, p.t * 1.5 + 0.18) * Math.PI) ** 0.7 + 0.15; p.yaw = p.t * 12 + p.seed * 9; p.pitch = p.t * 17; } return ahead < -230; } };
    },
    ship(at, car) { // a big one in the fog, first only its horn
      const d = at.d + 30, hull = part('ship'), lamp = Array.from({ length: 3 }, (_, i) => part('glow', { i, s: 2.2 })); let u = 0, horn = 1.5, t = 0;
      return { parts: [hull, ...lamp], sound: { kind: 'ship', at: hull }, update(dt, now, m) { t += dt; u += 6 * dt * car.dir; const s = at.s + u, q = place(s, d, 0); hull.x = q.x; hull.z = q.z; hull.y = 0.3 * Math.sin(t * 0.4); hull.yaw = q.heading + (car.dir < 0 ? Math.PI : 0); hull.roll = Math.sin(t * 0.5) * 0.008; lamp.forEach((p, i) => { const o = [58, -46, -52][i], h = [15, 27, 9][i]; p.x = hull.x + Math.sin(hull.yaw) * o; p.z = hull.z + Math.cos(hull.yaw) * o; p.y = h; }); horn -= dt; if (horn < 0) { horn = 11; m.say('foghorn'); } return m.ahead(s) < -420; } };
    },
    stars() { // a shower of them
      const fall = Array.from({ length: 7 }, () => part('meteor', { t: 1, a: 0, az: 0, el: 0.4, lean: 1, long: 1, next: random() * 5 })); return { parts: fall, sky: true, update(dt, car, m) { for (const p of fall) { p.next -= dt; if (p.next < 0 && m.t < 32) { p.next = 2.5 + random() * 5; p.t = 0; p.long = 0.7 + random() * 0.6; p.az = car.yaw + (random() - 0.5) * 1.5; p.el = 0.26 + random() * 0.4; p.lean = (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.6); } p.t = Math.min(1, p.t + dt / p.long); const k = p.t, az = p.az + p.lean * k * 0.42, el = p.el - k * 0.2, R = 1500; p.a = p.t < 1 ? Math.sin(k * Math.PI) : 0; p.hidden = p.a <= 0; p.x = car.x + Math.sin(az) * Math.cos(el) * R; p.z = car.z + Math.cos(az) * Math.cos(el) * R; p.y = car.y + Math.sin(el) * R; p.az1 = az; p.s = 1; p.roll = Math.atan2(-0.2, -p.lean * 0.42); } return m.t > 38; } };
    },
    lanterns(at) { // one after another they let go
      const d = regions.name(at.s) === 'town' ? 27 : -60, all = Array.from({ length: 46 }, (_, i) => part('lantern', { ds: random() * 26 - 13, dd: random() * 20 - 10, h: 0, wait: i * 0.3 + random(), ph: random() * TAU, s: 0 })), folk = Array.from({ length: 9 }, (_, i) => part('person', { ds: random() * 20 - 10, dd: random() * 14 - 7, i, wave: 0.6 })); folk.forEach(p => { set(p, place(at.s + p.ds, d + p.dd)); p.yaw = random() * TAU; }); let t = 0;
      return { parts: [...all, ...folk], update(dt, car, m) { t += dt; for (const p of all) { const age = t - p.wait; if (age < 0) { p.hidden = true; continue; } p.hidden = false; p.s = smoothstep(0, 5, age); p.a = p.s; p.h += dt * lerp(0.5, 2.1, Math.min(1, age / 6)); const q = place(at.s + p.ds, d + p.dd); p.x = q.x + Math.sin(age * 0.5 + p.ph) * 1.4 + age * 0.35; p.z = q.z + Math.cos(age * 0.4 + p.ph) * 1.2; p.y = q.y + 1.6 + p.h; p.yaw = p.ph; } return m.ahead(at.s) < -420 || t > 95; } };
    },
    airshow(at, car) { // five of them in a wedge, trailing colour out over the sea
      const jets = [[0, 0], [-1, -1], [1, -1], [-2, -2], [2, -2]].map(([x, z], i) => part('jet', { ox: x * 13, oz: z * 12, i })), smoke = Array.from({ length: 230 }, () => part('puff', { t: 9, wide: 1 })); let u = 2300, drop = 0, k = 0; const way = car.dir;
      return { parts: [...jets, ...smoke], sound: { kind: 'jets', at: jets[0] }, update(dt, now) { u -= 92 * dt; const F = place(at.s0, 0, 0), roll = Math.sin(clamp((2300 - u) / 3400, 0, 1) * Math.PI) * 0.9, mid = (x => [F.x + Math.sin(F.heading) * way * x - Math.cos(F.heading) * (150 + 190 * smoothstep(900, -900, x)), F.y + 95 + 150 * smoothstep(300, -1100, x), F.z + Math.cos(F.heading) * way * x + Math.sin(F.heading) * (150 + 190 * smoothstep(900, -900, x))]), P = mid(u), Q = mid(u - 20), yaw = Math.atan2(Q[0] - P[0], Q[2] - P[2]), up = Math.atan2(Q[1] - P[1], 20); jets.forEach(j => { const cx = Math.cos(yaw), sx = Math.sin(yaw); j.x = P[0] + cx * j.ox * Math.cos(roll) + sx * j.oz; j.z = P[2] - sx * j.ox * Math.cos(roll) + cx * j.oz; j.y = P[1] - j.ox * Math.sin(roll); j.yaw = yaw; j.pitch = -up; j.roll = roll; }); void now;
        drop += dt; if (drop > 0.105 && u < 1700 && u > -1500) { drop = 0; for (const j of jets) { const p = smoke[k++ % smoke.length]; p.t = 0; p.x = j.x; p.y = j.y; p.z = j.z; p.tone = j.i % 3; } } for (const p of smoke) { p.t += dt; const g = p.t / 4.8; p.hidden = g >= 1; p.a = g < 1 ? 0.55 * (1 - g) : 0; p.s = 9 + g * 13; } return u < -2100; } };
    },
    kites(at) { // a windy cliff top
      const list = Array.from({ length: 5 }, (_, i) => ({ who: part('person', { ds: i * 7 - 14 + random() * 3, dd: random() * 9, i: i * 3, wave: 1, yaw: random() * 6 }), kite: part('kite', { tone: i, ph: random() * TAU, h: 17 + random() * 16, r: 9 + random() * 8 }), line: part('line') })); for (const { who } of list) set(who, place(at.s + who.ds, 22 + who.dd)); let t = 0;
      return { parts: list.flatMap(l => [l.who, l.kite, l.line]), update(dt, car, m) { t += dt; for (const { who, kite, line } of list) { const a = kite.ph + Math.sin(t * 0.5 + kite.ph) * 0.7, w = Math.sin(t * 1.1 + kite.ph * 3); kite.x = who.x + 11 + Math.cos(a) * kite.r * 0.5; kite.z = who.z + Math.sin(a) * kite.r; kite.y = who.y + kite.h + w * 2.4; kite.yaw = a; kite.roll = w * 0.5; kite.pitch = -0.6; line.x = who.x; line.y = who.y + 1.7; line.z = who.z; line.to = [kite.x, kite.y, kite.z]; } return m.ahead(at.s) < -230; } };
    },
  };

  Object.assign(build, moreBuilders({ place, set, part, road, terrain, random, busyVillage: s => { const v = terrain.fields.village(s); return { o: v ? v.s + v.at : s, side: v ? v.side : 1 }; } }));

  /** The same for a spot in the world, seen from s: in front, and no hill between. */
  function sees(s, dir, x, y, z, wide = 0.74) { const e = spotAt(s, dir * 1.95, 2.3), yaw = e.heading + (dir < 0 ? Math.PI : 0), dx = x - e.x, dz = z - e.z, fw = dx * Math.sin(yaw) + dz * Math.cos(yaw); if (fw <= 0 || Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) > fw * wide) return false; const far = Math.hypot(dx, dz), side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)); for (const o of [4.2, 12.6]) { const t = o / side; if (t < 1 && terrain.height(e.x + dx * t, e.z + dz * t) + 1.05 > e.y + (y - e.y) * t) return false; } for (const m of NEAR) { const t = m / far; if (t < 1 && terrain.height(e.x + dx * t, e.z + dz * t) + 0.85 > e.y + (y - e.y) * t) return false; } for (let k = 1; k < 9; k++) { const t = k / 9; if (terrain.height(e.x + dx * t, e.z + dz * t) > e.y + (y - e.y) * t) return false; } return true; } // near by there are walls, rails and grass as well
  /** Could anything of it show, in front and over the hills? Fences and walls do not count: a tall thing looks over them. */
  function exposed(car, x, y, z) { const e = spotAt(car.s, car.dir * 1.95, 2.4), yaw = e.heading + (car.dir < 0 ? Math.PI : 0), dx = x - e.x, dz = z - e.z, fw = dx * Math.sin(yaw) + dz * Math.cos(yaw); if (fw <= 0 || Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) > fw * 1.2) return false; for (let k = 1; k < 48; k++) { const t = k / 48; if (terrain.height(e.x + dx * t, e.z + dz * t) > e.y + (y - e.y) * t + 0.5) return false; } return true; }
  /** Would someone on the road see something `up` metres above (s, d) in good time? Tried from several distances on the way. */
  function visible(s, d, up, dir, from, need = from.length - 1) {
    const to = place(s, d); to.y = Math.max(to.y, 0) + up; let good = 0; for (const away of from) if (sees(s - dir * away, dir, to.x, to.y, to.z)) good++; return good >= need;
  }
  /** Look for a place for this kind, from `s` on in the way the car goes; if it does not care, first on the side that has had less. */
  function spot(kind, s, dir, v) {
    if (!EITHER.includes(kind)) return find(kind, s, dir, v); const was = turned, first = tally > 0 ? -1 : 1;
    for (const side of [first, -first]) { turned = side; const at = find(kind, s, dir, v); if (at) { turned = was; at.turned = side; return at; } } turned = was; return null;
  }
  function find(kind, s, dir, v) {
    if (kind === 'train') { const b = regions.bridgeNear(s + dir * 200); return b.kind === 'viaduct' ? { bridge: b, dir, s: (b.from + b.to) / 2 } : null; } const lead = { sheep: Math.max(560, v * 17.5), deer: Math.max(420, v * 11), stars: 0, airshow: 700, ship: 520, duster: 640, whale: 420 + v * 6, dolphins: 380 + v * 5, wedding: Math.max(640, v * 11), birds: FAR(v) * 0.8, balloon: Math.max(640, v * 16) }[kind] ?? MOMENTS[kind].lead?.(v) ?? FAR(v);
    for (let q = 0; q <= 420; q += 20) { const at = s + dir * (lead + q); if (at < 60) return null; if (MOMENTS[kind].where(c, at)) { const range = { whale: [70, 190], dolphins: [50, 130], ship: [120, 250], airshow: [120, 420] }[kind] ?? MOMENTS[kind].range; const d = range ? c.sea(at, ...range) : 0, look = { whale: [d, 3, [d * 1.9 + v * 1.4, d * 1.9, d * 1.9 - v * 1.2], 3], dolphins: [d, 1, [d * 1.7 + 40 + v * 3, d * 1.7 + 40 + v, d * 1.7], 3], ship: [d + 30, 13, [(d + 30) * 1.45 + v * 2.4, (d + 30) * 1.45 + v, (d + 30) * 1.45, (d + 30) * 1.45 - 25], 4], balloon: [-78, 9, [420, 300, 200, 140]], lanterns: [c.is(at, 'town') ? 27 : -60, 12, [400, 280, 180, 120]], kites: [24, 16, [380, 240, 140]], sheep: [0, 0.9, [Math.max(230, v * 9), stopping(v) + 60, stopping(v) + 20], 3], deer: [0, 1.2, [stopping(v) + v * 3 + 20, stopping(v) + v * 1.5 + 20, stopping(v) + 20], 3] }[kind] ?? MOMENTS[kind].look?.(d, v); if (look && !visible(at, look[0], look[1], dir, look[2], look[3])) continue;
      // What moves needs room to do it.
      if (kind === 'dolphins' && (!Array.from({ length: 23 }, (_, i) => i * 14 - 48).every(o => [-9, 0, 9].every(w => deep(at + dir * o, d + w))) || ![30, 80].every(o => visible(at + dir * o, d, 1, dir, [d * 1.7 + 30 + v * 2.4, d * 1.7 + 30 + v, d * 1.7, d * 1.5], 4)))) continue;
      if (kind === 'ship') { const far = d + 30, on = 6 * Math.max(0, (at - s) * dir - far * 1.5) / v; if (![on, on + 30, on + 60].every(o => deep(at + dir * o, far) && deep(at + dir * o, far - 14) && visible(at + dir * o, far, 13, dir, [far * 1.45 + v * 1.6, far * 1.45, far * 1.45 - 25], 3))) continue; }
      if (kind === 'airshow' && ![1400, 1050, 750, 480].every(gap => { const u = (gap + 25 * v) / (1 + v / 92), F = place(s, 0, 0), k = 150 + 190 * smoothstep(900, -900, u), a = F.heading, y = F.y + 90, x = F.x + Math.sin(a) * dir * u - Math.cos(a) * k, z = F.z + Math.cos(a) * dir * u + Math.sin(a) * k; return sees(s + dir * v * (2300 - u) / 92, dir, x, y, z, 0.8); })) return null;
      return { s: at, s0: s, d }; } } return null;
  }
  function start(kind, car, at) { turned = at.turned ?? 1; tally += turned < 0 || SEA.includes(kind) ? -1 : LAND.includes(kind) || EITHER.includes(kind) ? 1 : 0; count[kind] = (count[kind] ?? 0) + 1; now = { kind, t: 0, at, said: [], ahead: s => (s - now.car.s) * now.car.dir, say: w => now.said.push(w), car, ...build[kind](at, car) }; now.update(0, car, now);
    const [k, size] = MOMENTS[kind].big ?? []; if (k && now.parts.some(p => p.k === k && !p.hidden && Math.hypot(p.x - car.x, p.z - car.z) < size / 0.0095 && exposed(car, p.x, p.y + size * 0.45, p.z))) { now = null; count[kind]--; return null; } // it would appear in plain sight
    recent = [...recent, kind].slice(-6); return now; }
  const api = {
    get now() { return now; }, count, get wait() { return wait; }, kinds: KINDS,
    /** What a kind needs, without starting it: for tests and for the list of what could come next. */
    fits: (kind, car) => spot(kind, car.s, car.dir, car.v), sky(next) { sky = next; },
    /** Make one happen as soon as there is a place for it. */
    force(kind, car) { const at = spot(kind, car.s, car.dir, car.v); return at ? start(kind, { ...car }, at) : null; },
    /** This one next, as soon as there is a place for it. */
    want(kind) { wanted = kind; },
    /** Begin again as if nothing had been, the same way every time: for the performance test. */
    replay(n) { dice = mulberry32((seed * 31 + n * 7919 + 1) >>> 0); now = null; tally = 0; recent = []; for (const k in count) delete count[k]; },
    clear() { now = null; tally = 0; wait = 25 + random() * 60; passed = null; },
    /** car: { s, d, v, dir, x, y, z, yaw }. Returns what is going on, or null. */
    update(dt, car, weather, cars = []) {
      if (weather) sky = weather; others = cars; if (now) { now.said.length = 0; now.t += dt; now.car = car; if (now.update(dt, car, now)) { now = null; wait = lerp(WAIT[0], WAIT[1], random() ** 1.3); } return now; }
      // Every viaduct has its train, the first time you come to it.
      const b = regions.bridgeNear(car.s + car.dir * 200); if (b.kind === 'viaduct' && car.v > 7) { const mouth = car.dir > 0 ? b.from - TRACK.reach : b.to + TRACK.reach, gap = (mouth - car.s) * car.dir, key = b.from + car.dir; if (gap > 0 && gap < 34 + car.v * 1.5 && passed !== key) { passed = key; return start('train', car, { bridge: b, dir: car.dir, s: (b.from + b.to) / 2 }); } if (gap > 0 && gap < 900) return null; }
      if (wanted && wanted !== 'train') { look -= dt; if (car.v < 9 || look > 0) return null; look = 0.4; const at = spot(wanted, car.s, car.dir, car.v); if (!at) return null; const k = wanted, on = start(k, car, at); if (on) wanted = null; return on; }
      wait -= dt * (car.v > 5 ? 1 : 0); if (wait > 0) return null; const list = KINDS.filter(k => MOMENTS[k].often && !recent.slice(-3).includes(k)).map(k => [k, MOMENTS[k].often * (recent.includes(k) ? 0.3 : 1) / (1 + (count[k] ?? 0) * 0.55) * Math.exp(clamp(tally * 0.3, -1.2, 1.2) * (SEA.includes(k) ? 1 : LAND.includes(k) ? -1 : 0))]);
      // Try them in a weighted random order: what does not fit here gives way to the next.
      while (list.length) { let r = random() * list.reduce((a, [, w]) => a + w, 0), i = 0; while (i < list.length - 1 && (r -= list[i][1]) > 0) i++; const [k] = list.splice(i, 1)[0], at = spot(k, car.s, car.dir, car.v); const on = at && start(k, car, at); if (on) return on; } wait = 6; return null;
    },
    /** For traffic: where to stop, or null. */
    block() { return now?.block?.() ?? null; },
    /** Things to bump into, as { x, z, r }. */
    solids(x, z, out) { for (const [p, r, o] of now?.solids ?? []) { const X = p.x + Math.sin(p.yaw) * o, Z = p.z + Math.cos(p.yaw) * o; if (Math.abs(X - x) < 14 && Math.abs(Z - z) < 14) out.push({ x: X, z: Z, r }); } return out; },
  };
  return api;
}
