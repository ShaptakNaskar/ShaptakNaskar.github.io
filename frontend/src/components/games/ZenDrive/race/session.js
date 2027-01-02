// A race in the game: brings the other cars, puts everyone on the grid, draws them, and gives the road back afterwards.
// The rules are in race.js. Loaded only when somebody opens Race.
import { origin } from '../gfx/shared.js';
import { PAINTS, RACE_PAINTS, paintOf } from '../gfx/carModel.js';
import { mulberry32 } from '../sim/noise.js';
import { VEHICLES } from '../sim/vehicles.js';
import { START_S } from '../sim/terrain.js';
import { weld } from './weld.js';
import { createGate } from './gate.js';
import { createRace, roadFor } from './race.js';
import { SKILL } from './driver.js';
import { PLAN } from './plan.js';

export * from './plan.js';
const LOOK = { x: 0, y: 0, z: 0, lights: 0, glow: 1, dash: 1, contact: 0.8, cockpit: false, see: null, lite: true, dark: 0 }, KEY = 'zendrive_races', rest = () => new Promise(r => setTimeout(r));
const book = () => { try { const b = JSON.parse(localStorage.getItem(KEY)); return b && typeof b === 'object' ? b : {}; } catch { return {}; } }, page = (p, vehicle) => `${p.seed}|${p.length}|${p.curves ?? PLAN.curves}|${vehicle}`;
export function bestTime(plan, vehicle) { const t = book()[page(plan, vehicle)]; return Number.isFinite(t) && t > 0 ? t : null; }
function keepBest(plan, vehicle, t) { const was = bestTime(plan, vehicle); if (was !== null && was <= t) return false; try { const b = book(); b[page(plan, vehicle)] = Math.round(t * 1000) / 1000; localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private mode */ } return true; }

/** host: what the engine lends, see `lend` there. */
export function createSession(host) {
  const { game, scene } = host, vehicle = game.vehicle, models = []; let gone = false, gates = [], coming = Promise.resolve();
  const order = (seed, mine) => { const r = mulberry32(seed ^ 0x6d2b79f5), mix = list => list.filter(p => p.id !== mine).map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]); return [...mix(PAINTS), ...mix(RACE_PAINTS)]; };

  const session = {
    /** Enough cars for so many others. Those already here stay. */
    bring(n) { coming = coming.then(async () => { while (models.length < n && !gone) { const m = await host.build(vehicle); m.update(game.car, 1, { ...LOOK }); weld(m, host.shades()); m.casts = []; m.root.traverse(o => { if (o.isMesh && o.castShadow) { m.casts.push(o); o.castShadow = host.shades(); } }); await host.ready(m.root); if (gone) m.dispose(); else models.push(m); await rest(); } }); return coming; },
    plan: { ...PLAN }, vehicle, curves: roadFor(VEHICLES[vehicle]), rules: null, told: -9, since: 0, best: null, record: false,
    /** Everybody to the grid, on whatever road the game now has. */
    line() {
      const { plan } = session, paints = order(plan.seed, game.settings.paint), rules = createRace({ road: game.road, terrain: game.terrain, vehicle, near: START_S + 150, length: plan.length, rivals: plan.rivals, skill: SKILL[plan.level], seed: plan.seed, player: game.car, names: paints.map(p => p.name), solids: host.solids, wetness: () => game.car.wetness });
      session.clear(); session.rules = rules; session.told = -9; session.since = 0; session.record = false; session.best = bestTime(plan, vehicle);
      rules.field.forEach((e, i) => { if (e.player) { e.paint = paintOf(game.settings.paint); return; } e.paint = paints[i % paints.length]; e.model = models[i]; e.model.setPaint(e.paint.id, true); scene.add(e.model.root); });
      gates = [[rules.start, 'START'], [rules.finish, 'FINISH']].map(([s, word]) => { const g = createGate({ road: game.road, terrain: game.terrain, s, word }); scene.add(g.group); return g; });
      return rules.mine;
    },
    controls: (input, dt) => session.rules.controls(input, dt),
    touch(m, spec) { const { rules } = session, hit = rules.touch(rules.mine, m, spec); session.side = rules.touch.side; return hit; },
    update(dt) {
      const { rules } = session, me = rules.mine, was = me.end; rules.update(dt); for (const e of rules.field) if (!e.player) e.car.grime = 0;
      const count = Math.ceil(-rules.time); if (count !== session.told && count <= 3) { if (game.testing) { /* nobody is watching the lights */ } else if (count > 0) host.emit('count', count); else if (session.told > 0) host.emit('count', 0); session.told = count; }
      if (was === null && me.end !== null && !game.testing) { session.record = keepBest(session.plan, vehicle, me.end); host.emit('finish', me.rank); } if (me.end !== null) session.since += dt;
    },
    /** view: as for the player's own car. The others always wear their lighter shape: three more full cars would be a hundred draw commands. */
    draw(dt, view, camera) {
      gates.forEach(g => g.place()); if (!session.rules) return; const e = camera.matrixWorld.elements;
      for (const r of session.rules.field) { if (r.player) continue; const p = r.car.pose, x = p.x - origin.x, y = p.ground + p.lift, z = p.z - origin.z, dx = x - e[12], dz = z - e[14], ahead = -(dx * e[8] + dz * e[10]), far = Math.hypot(dx, dz); r.model.root.visible = far < 1500 && ahead > -14; if (r.model.root.visible && host.shades()) { const on = far < 62; if (r.model.shading !== on) { r.model.shading = on; for (const o of r.model.casts) o.castShadow = on; } } // further off there is no shadow map
        if (r.model.root.visible) r.model.update(r.car, dt, { ...view, x, y, z, cockpit: false, see: null, lite: true }); }
    },
    clear() { gates.forEach(g => { scene.remove(g.group); g.dispose(); }); gates = []; models.forEach(m => scene.remove(m.root)); session.rules = null; },
    dispose() { gone = true; session.clear(); models.forEach(m => m.dispose()); models.length = 0; },
  };
  return session;
}
