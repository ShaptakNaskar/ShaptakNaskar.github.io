// Someone else at the wheel. A driver sees the road, its own car and the cars around it, and answers with the same four
// things a player has: throttle, brake, steer and handbrake. Nothing here may touch the car itself; that is the whole rule.
import { clamp, damp, lerp, mulberry32, smoothstep } from '../sim/noise.js';
import { HALF_WIDTH } from '../sim/road.js';
import { holdAt, speeds } from './line.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** How well they drive. corner, brake: how much of the car they dare to use; line: how close to the best way; slips: mistakes in a kilometre. */
export const SKILL = {
  gentle: { corner: 0.60, brake: 0.44, line: 0.45, react: [0.35, 0.75], slips: 0.45, nerve: 0.35 },
  steady: { corner: 0.725, brake: 0.58, line: 0.70, react: [0.25, 0.55], slips: 0.35, nerve: 0.55 },
  quick: { corner: 0.81, brake: 0.72, line: 0.86, react: [0.18, 0.36], slips: 0.20, nerve: 0.8 },
  fearless: { corner: 0.985, brake: 0.97, line: 1, react: [0.10, 0.20], slips: 0.05, nerve: 1 },
};

export function createDriver({ car, way, skill = SKILL.steady, seed = 1, lane = 0 }) {
  const random = mulberry32(seed ^ 0x2545f491), H = car.spec.handling, own = { corner: skill.corner * (0.99 + random() * 0.02), brake: skill.brake * (0.97 + random() * 0.06) }, path = way.own(skill.line), fast = speeds(path, H, own.corner, own.brake, way.care), plain = speeds(way.middle, H, Math.min(0.99, own.corner + 0.12 * skill.nerve), Math.min(0.97, own.brake + 0.12 * skill.nerve), way.care);
  const out = { throttle: 0, brake: 0, steer: 0, handbrake: true }, me = { off: lane - path.at(car.surface.s ?? way.from), slide: 0, side: 0, chase: null, late: 0, slip: 0, nextSlip: 0, back: 0, stuck: 0, lost: 0, out: 0, wait: lerp(...skill.react, random()), passing: 0, state: 'grid' }, phase = random() * 9;
  const slipIn = () => (1000 / Math.max(skill.slips, 1e-3)) * (0.4 + random() * 1.2); me.nextSlip = (car.surface.s ?? way.from) + slipIn();
  const half = car.spec.halfWidth, long = car.spec.length;

  /** Who is in the way, and which way round them. Sets the strip of road that is free (lo to hi) and the speed it allows. */
  function look(others, s, d, v, want, dt) {
    const room = way.room(s + v * 0.5); let lo = -room, hi = room, cap = Infinity, ahead = null, near = 1e9; const beside = [];
    for (const o of others) { const gap = o.s - s, body = (long + o.length) / 2, need = half + o.half + 0.4; if (Math.abs(gap) < body + 0.8) beside.push(o); else if (gap > 0 && gap - body < near && gap - body < 7 + v * 1.25 && (want > o.v - 0.5 || gap - body < 6)) { near = gap - body; ahead = o; } void need; }
    for (const o of beside) { const need = half + o.half + 0.4; if (o.d > d) hi = Math.min(hi, o.d - need); else lo = Math.max(lo, o.d + need); }
    me.passing = Math.max(0, me.passing - dt);
    if (ahead) {
      const need = half + ahead.half + 0.45, left = ahead.d - need, right = ahead.d + need, closing = v - ahead.v, fits = { [-1]: left >= lo - 0.05, 1: right <= hi + 0.05 };
      // Round them on the side with more room, by choice the inside of the next bend; once chosen it is kept for a while.
      if (me.chase !== ahead || !me.side || !fits[me.side]) { const inside = -Math.sign(way.read(way.middle.bend, s + 30 + v)), score = k => (fits[k] ? (k > 0 ? hi - right : left - lo) + (k === inside ? 1.2 : 0) + (Math.sign(d - ahead.d) === k ? 1.5 : 0) : -1e9), k = score(1) >= score(-1) ? 1 : -1; me.chase = ahead; me.side = score(k) > -1e8 ? k : 0; }
      const clear = Math.abs(d - ahead.d) >= need - 0.25, soon = near < 3.5 + v * 0.11 + Math.max(0, closing) * 1.25; // close up on the best line first: whoever pulls out early loses the way and never gets there
      if (me.side && soon) { if (me.side > 0) lo = Math.max(lo, Math.min(right, hi)); else hi = Math.min(hi, Math.max(left, lo)); me.passing = 0.8; }
      if (!clear) cap = Math.max(0, ahead.v + (near - (2.4 - 1.4 * skill.nerve) - Math.max(0, closing) * 0.3) * 1.7); // not through them: no faster than leaves room to brake
    } else { me.chase = null; me.side = 0; }
    return { lo, hi, cap, squeezed: lo > hi };
  }

  /** others: the rest of the field as { s, d, v, half, length }. until: where to come to a halt, once the race is over. */
  function drive(dt, others, go, until = null) {
    const m = car.motion, q = car.surface, s = q.s ?? way.from, d = q.lateral ?? 0, v = m.speed;
    if (!go) { out.throttle = out.brake = out.steer = 0; out.handbrake = true; return out; }
    if (me.wait > 0) { me.wait -= dt; return out; } out.handbrake = false; me.state = 'race';
    const wet = 1 - clamp((q.slide || 0) * 2.6, 0, 0.35), astray = Math.abs(d) > HALF_WIDTH + 0.4, course = v > 2 && !m.reverse ? Math.atan2(m.vx, m.vz) : m.yaw;
    if (s > me.nextSlip) { me.nextSlip = s + slipIn(); me.slip = 0.9 + random() * 0.9; me.late = 0.06 + random() * 0.13; } me.slip = Math.max(0, me.slip - dt); // too fast into something, once in a while
    const e0 = s + v * 0.07, away = Math.abs(d - path.at(s)), share = clamp((away - 0.6) / 2.4, 0, 1); let want = lerp(way.read(fast, e0), way.read(plain, e0), share) * Math.sqrt(wet) * (me.slip ? 1 + me.late : 1);
    const see = look(others, s, d, v, want, dt); if (see.squeezed) want *= 0.94;
    // Where to be, a little ahead: the best way as far as they can hold it, within what is free.
    const reach = clamp(v * 0.5, 5, 30), best = path.at(s), soonest = path.at(s + v * 0.45), goal = soonest + 0.45 * (1 - skill.line) * Math.sin(s * 0.021 + phase), spot = see.squeezed ? (see.lo + see.hi) / 2 : clamp(goal, see.lo, see.hi);
    const turn = (spot - soonest - me.off) * (me.passing ? 3 : 1.6), rate = clamp(turn, -5, 5) * smoothstep(1, 12, v); me.slide = damp(me.slide, rate, 7, dt); me.off += me.slide * dt;
    const edge = way.room(s + v * 0.2), aim = clamp(best + me.off, -edge, edge), error = d - aim, psi = wrap(course - (path.turn(s) - clamp(me.slide / Math.max(v, 6), -0.3, 0.3))); // to the right is plus; a heading to the left is plus
    let bend = path.curve(s + v * 0.12) + error / (reach * reach) - 2 * psi / reach;
    me.out = astray ? me.out + dt : 0; if (astray) { me.off = clamp(me.off, -way.most - best, way.most - best); want = Math.min(want, 17); bend = clamp(bend, -0.05, 0.05); } const facing = Math.cos(m.yaw - q.heading);
    if (facing < 0.3) { want = Math.min(want, 9); let side = -Math.sign(wrap(m.yaw - q.heading) || 1); if (facing < -0.5 && side * d > 1.5) side = -side; bend = side * 0.16; } // turned round: come about, slowly, and not into the rail they are beside
    // Full lock and still on the way out: too fast, and the road is about to end. Lifting is what tightens it.
    let lift = false; const brink = HALF_WIDTH - half * 0.5 - 0.7 * way.gorge(s), drift = -Math.sin(course - q.heading) * v, soon = d + drift * 0.5 - 0.125 * v * (m.pathRate - v * (q.curvature || 0)); if (!astray && Math.abs(soon) > brink && soon * drift > 0) { lift = true; if (Math.abs(soon) > brink + 0.5) want = Math.min(want, v - 1.2 * (Math.abs(soon) - brink)); }
    want = Math.min(want, see.cap); if (until !== null) want = Math.min(want, Math.sqrt(Math.max(0, 2 * 5 * (until - s))), 32);
    // The wheel: the sum in sim/arcade.js turned round, from the bend wanted to the lock that gives it.
    const tight = Math.max(v, 0.5) * Math.tan(H.lock) / H.wheelbase, limit = holdAt(H, v) * wet / Math.max(v, 1); out.steer = clamp(-(bend * v) * Math.hypot(tight, limit) / (tight * limit), -1, 1);
    const over = v - want; out.brake = over > 0.5 ? clamp(0.25 + over * 0.45, 0, 1) : 0; out.throttle = over > 0.5 || lift ? 0 : over > -0.4 ? 0.55 : 1;
    if (until !== null && until - s < 3) { out.throttle = 0; out.brake = v > 0.3 ? 1 : 0; out.handbrake = v < 1.5; return out; }
    if (m.brakeTap > 0 && Math.abs(out.steer) > 0.5) out.throttle = Math.min(out.throttle, 0.45); // brake, lock and then the pedal again would start a slide
    // Against something and going nowhere: back off it with the wheel the other way, then try again.
    if (me.back > 0) { me.back -= dt; out.throttle = 0; out.brake = 1; out.handbrake = false; out.steer = -out.steer; if (me.back <= 0) me.stuck = 0; return out; }
    me.stuck = v < 0.8 && want > 3 ? me.stuck + dt : Math.max(0, me.stuck - dt * 2); if (me.stuck > 1.2) { me.back = 1.5; me.stuck = 0; me.lost += 1; } else if (v > 12 && !astray) me.lost = 0;
    return out;
  }
  return { drive, me, own, skill, path };
}
