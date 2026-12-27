// Traffic at a fork. Where the side road leaves to the left, cars come out of the tunnel and join, and wait if there is no
// gap; where it leaves to the right, some of those ahead turn off into it. (The other two would have to cross the main road.)
// Once the player is on the side road it has ordinary traffic both ways, and that goes with them through the tunnel.
import { FORK } from './regions.js';
import { mulberry32 } from './noise.js';
import { createTraffic } from './traffic.js';

const HOLD = 78, JOIN = 16, GIVE = 104; // metres after the split: where a car waits for a gap, where the two roads are one again, and where one on the main road stops to let it in

export function createTurning({ fork, road, seed, level }) {
  const side = createTraffic({ road, seed: seed + fork.n * 131 + 7, level, from: fork.s + (fork.city ? 150 : JOIN - 2) }), random = mulberry32((seed ^ 0x6d2b79f5) + fork.n * 977), seen = new Map(); let next = 2 + random() * 6; side.quiet = true; side.share = 0.55;
  // OFF: where one who leaves changes roads. From six lanes only the outer one does, where the way out lies right over it.
  // Those who are joining and those already there see each other, before they share a lane.
  const OFF = fork.city ? 106 : JOIN, spot = {}, joining = [], there = [], NOBODY = [], close = c => c.s > fork.s - 60 && c.s < fork.s + 190;
  return Object.assign(side, {
    fork,
    /** main: the traffic of the road that stays. player: where the player is on this side road, `far` if on the other one. */
    turn(dt, main, player, far, dark, wet) {
      if (far) {
        side.quiet = true; side.to = fork.s + FORK.portal + 230; next -= dt; const near = player.s > fork.s - 900 && player.s < fork.s + 420;
        if (fork.side > 0 && main && near && next <= 0 && level !== 'none' && main.cars.length) { next = 9 + random() * 16; side.enter(fork.s + FORK.portal + 190, -1); }
        joining.length = there.length = 0; if (main) { for (const c of side.cars) if (c.dir < 0 && c.s < fork.s + HOLD - 2) joining.push(c); for (const o of main.cars) if (o.dir < 0 && close(o)) there.push(o); main.merging = c => (c.dir < 0 && close(c) ? joining : NOBODY); side.merging = c => (c.dir < 0 && c.s < fork.s + HOLD - 2 ? there : NOBODY); }
        let asked = false; if (main) for (let i = side.cars.length - 1; i >= 0; i--) { const c = side.cars[i], d = c.s - fork.s; if (c.dir > 0) continue;
          if (d < HOLD + 45 && d > HOLD - 3) { const need = (d - JOIN) / (c.v * 0.55 + 4) + 1.5, kept = main.cars.reduce((a, o) => (o.dir < 0 && o.hold !== null && o.s > o.hold - 2 ? Math.min(a, o.s) : a), Infinity), gap = main.cars.every(o => o.dir > 0 || o.s >= kept || o.s < fork.s - 30 - Math.max(0, 9 - o.v) * 4 || o.s > fork.s + 40 + Math.max(o.v, 13) * need) && !(player.v < 0 && Math.abs(player.s - fork.s) < 60); c.hold = gap ? null : fork.s + HOLD; c.waited = c.v < 1 ? (c.waited ?? 0) + dt : c.waited ?? 0; if (c.waited > 3) asked = true; } else { c.hold = null; if (d <= HOLD - 3 && c.waited > 3) asked = true; } // still being let in, until it has joined
          if (d <= JOIN) { side.cars.splice(i, 1); c.hold = null; main.cars.push(c); } }
        // Someone who has waited a while is let in: the next driver with room to stop gently leaves a gap.
        if (main) { let kind = null; for (const o of main.cars) if (o.dir < 0) { if (asked && o.s > fork.s + GIVE + 6 + (o.hold !== null ? 0 : o.v * o.v / 4) && (!kind || o.s < kind.s)) kind = o; } for (const o of main.cars) if (o.dir < 0) o.hold = o === kind || (asked && o.hold !== null && o.s > o.hold) ? fork.s + GIVE : null; asked = false; }
      } else { joining.length = 0; side.merging = null; side.quiet = player.s < fork.s + FORK.portal + 90; side.to = Infinity; for (const c of side.cars) c.hold = null; } // the mouth is out of sight by then
      side.update(dt, far ? { s: player.s, lateral: 60, v: player.v } : player, dark, wet);
      if (far && main && fork.side < 0) for (let i = main.cars.length - 1; i >= 0; i--) { const c = main.cars[i], d = c.s - fork.s; if (c.dir < 0 || c.stunned > 0) continue; if (d < -120 && d > -420 && !seen.has(c.id)) seen.set(c.id, random() < 0.4); if (d >= OFF && d < OFF + 12 && seen.get(c.id) && (!fork.city || c.id % 3 === 2) && side.clearAt(c.s, 1)) { seen.delete(c.id); main.cars.splice(i, 1); if (fork.city) { road.project(c.x, c.z, spot); c.s = spot.s; c.d = c.base = spot.lateral; c.baseV = 0; } side.cars.push(c); } }
    },
  });
}
