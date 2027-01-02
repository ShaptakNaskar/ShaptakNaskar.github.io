// Arcade handling. The car has a course (where it is going) and a slide angle
// (how far the nose points away from that), and the driver controls both
// directly. Tyres are not simulated: steering sets how fast the path bends,
// drifting is a mode with its own rules, and weight is something you see in
// the body and camera, never something the steering has to fight.
//
// Rules of the drift: speed stays, steering shapes the line, the exit is clean.
// Metres, seconds, radians; +yaw turns left; steer +1 is right. Run at 120 Hz.
import { clamp, lerp, smoothstep } from './noise.js';
import { chooseGear, wouldOverRev } from './drivetrain.js';

const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (v, target, seconds, dt) => target + (v - target) * Math.exp(-dt / seconds);

export const HANDLING = {
  topSpeed: 255 / 3.6, launch: 9.8, brake: 12.0, coast: 1.4,
  grip: 1.68, gripFast: 1.36, heft: 0.055, // cornering in g (town vs flat out), steering turn-in weight
  lock: 0.62, wheelbase: 2.8,
  gears: [0.235, 0.375, 0.53, 0.69, 0.85, 1.03], // share of top speed at the redline
  drift: { minSpeed: 10, grip: 1.56, angle: 0.46, into: 0.22, out: 0.30 },
};

const LOOSE = { grip: 0.74, top: 0.62, pull: 0.80 }; // what gravel and grass leave you with

const PLAIN = { grip: 1, pull: 1, drag: 1 };

/** Every value the car keeps between steps starts here. One left out turns into NaN and quietly breaks a rule. */
export function createMotion({ x = 0, z = 0, y = 0, yaw = 0 } = {}) {
  return { x, z, y, yaw, vx: 0, vz: 0, vy: 0, yawRate: 0, pathRate: 0, steer: 0, throttle: 0, brake: 0, rpm: 0, gear: 1, shiftTime: 0, autoCooldown: 0,
    distance: 0, speed: 0, slip: 0, drift: 0, driftTime: 0, driftOut: 0, swing: 0, kick: 0, grounded: true, longAcceleration: 0, lateralAcceleration: 0, wheelAngle: 0, turning: 0, tapped: 0, pinned: 0, refused: 0, flying: 0, brakeTap: 0, driftFrom: 0, demand: 0, engaged: 1, clutch: 0, load: 0, skid: 0, reverse: false, restReady: true, held: 0 };
}

export function shiftGear(m, direction, H = HANDLING) {
  const next = clamp(m.gear + direction, 1, H.gears.length); if (next === m.gear) return false;
  if (H.drive) { if (m.shiftTime > 0) return false; if (direction < 0 && wouldOverRev(H.drive, m.speed, next)) { m.refused = 0.45; return false; } } // the box will not take a gear that would burst the engine
  m.gear = next; m.shiftTime = H.drive?.shift ?? 0.09; m.autoCooldown = H.drive ? 0.55 + H.drive.shift : 0.35; return true;
}

export function stepMotion(m, input, tach, surface, dt, transmission = 'automatic', H = HANDLING, loose = LOOSE) {
  const D = H.drift, steerIn = clamp(input.steer || 0, -1, 1), gas = clamp(input.throttle || 0, 0, 1), stop = clamp(input.brake || 0, 0, 1), hand = !!input.handbrake;
  const forwardX = Math.sin(m.yaw), forwardZ = Math.cos(m.yaw), along = m.vx * forwardX + m.vz * forwardZ, speed0 = Math.hypot(m.vx, m.vz);

  // Reverse: stop, then press the brake again, or just keep holding it for a moment.
  m.held = speed0 < 0.4 && stop > 0.3 && !gas ? m.held + dt : 0; if (speed0 < 0.4) { if (!stop || m.held > 0.3) m.restReady = true; if (m.reverse && gas && !stop) m.reverse = false; else if (!m.reverse && m.restReady && stop && !gas) m.reverse = true; } else if (!m.reverse && along > 1) m.restReady = false;
  const backing = m.reverse || along < -0.4, throttle = m.reverse ? stop : stop ? 0 : gas, brake = m.reverse ? gas : stop;
  m.throttle = approach(m.throttle, throttle, 0.05, dt); m.brake = approach(m.brake, brake, 0.04, dt);
  const fast = smoothstep(18, 62, speed0), turningIn = Math.abs(steerIn) > Math.abs(m.steer) && steerIn * m.steer >= 0;
  m.steer = approach(m.steer, steerIn, turningIn ? 0.045 + 0.065 * fast : 0.05, dt);

  // Work in course + slide angle. Signed speed is negative when backing up.
  let u = backing ? -speed0 : speed0; const dir = u < 0 ? -1 : 1;
  let course = speed0 > 0.6 ? Math.atan2(m.vx * dir, m.vz * dir) : m.yaw, slide = wrap(m.yaw - course); const turn = -m.steer;
  // dirt: how much of the car stands on loose ground, 0 to 1. At 0 every term below is exactly what it is on tarmac.
  const dirt = surface.dirt ?? (surface.offroad ? 1 : 0), firm = 1 - dirt, soil = surface.soil ?? PLAIN, grip = (1 + (Math.min(1.05, loose.grip * soil.grip) - 1) * dirt) * (1 - clamp((surface.slide || 0) * 2.6, 0, 0.35)), air = !m.grounded;

  // How far a slide may borrow the road's own bend: full on the tarmac while
  // roughly following it, fading to nothing off-road or when facing away.
  const borrow = backing ? 0 : firm * smoothstep(1.1, 0.6, Math.abs(wrap(course - (surface.heading || 0)))) * smoothstep(9, 5, Math.abs(surface.lateral || 0)) * 0.68, bend = surface.curvature || 0;

  // --- Drift state -----------------------------------------------------------
  // The handbrake alone is a brake. It starts a slide only when a turn is clearly being held, not on a small correction.
  const want = Math.sign(steerIn); m.turning = Math.abs(steerIn) > 0.5 ? (m.turning * want > 0 ? m.turning : 0) + want * dt : 0; m.tapped = hand ? 0.3 : Math.max(0, m.tapped - dt); const meant = m.tapped > 0 && Math.abs(m.turning) > 0.14; // a quick tap is remembered while the turn builds
  if (!m.drift && !air && !backing && speed0 > D.minSpeed && Math.abs(steerIn) > 0.3 && (meant || (stop > 0.5 && gas > 0.5) || (m.brakeTap > 0 && gas > 0.5 && Math.abs(steerIn) > 0.6))) { m.drift = -want; m.driftTime = 0; m.driftOut = 0; m.driftFrom = speed0; m.tapped = 0; }
  // Lift onto the brake, then back on the gas while turning: the classic flick.
  m.brakeTap = stop > 0.4 && Math.abs(steerIn) > 0.4 && speed0 > 16 ? 0.28 : Math.max(0, m.brakeTap - dt);
  if (m.drift) {
    m.driftTime += dt; let into = turn * m.drift; // 1 steering into the slide, -1 out of it
    // Full lock the other way with the power on: the tail swings through and the slide goes on to that side. Easing off, or only a little lock, ends it.
    m.swing = into < -0.6 && Math.abs(steerIn) > 0.85 && gas > 0.4 && !air && speed0 > D.minSpeed * 0.8 ? m.swing + dt : 0; if (m.swing > 0.07) { m.drift = -m.drift; into = -into; m.swing = 0; m.driftOut = 0; m.driftTime = 0.3; }
    const leaving = !m.swing && (!hand || Math.abs(steerIn) < 0.15) && ((into < 0.12 && !(into > -0.3 && gas > 0.5 && borrow > 0.4 && bend * m.drift > 1 / 420)) || speed0 < D.minSpeed * 0.75 || (stop > 0.6 && gas < 0.3)); m.driftOut = leaving ? m.driftOut + dt * (into < -0.5 ? 1.5 : 1) : 0;
    m.flying = air ? m.flying + dt : 0; if (m.driftOut > 0.26 || speed0 < 6 || m.flying > 0.35) { // going light over a crest does not end a slide; a real jump does
      if (m.driftTime > 0.8 && gas > 0.4 && speed0 > 9) m.kick = Math.min(1, m.driftTime / 2.2); m.drift = 0; }
  }

  // --- Path --------------------------------------------------------------------
  // Subtle simcade weight transfer: lifting or light trail-braking loads the front tyres for sharper turn-in,
  // while flooring the throttle at high speed widens the line slightly.
  const transfer = 1 + 0.07 * clamp(m.brake + (1 - m.throttle) * 0.45, 0, 1) - 0.04 * m.throttle * smoothstep(22, 55, speed0);
  const lateral = G * lerp(H.grip, H.gripFast, smoothstep(30, 68, speed0)) * grip * transfer * (surface.wild ? 0.12 + 0.88 * surface.hold : 1), tight = Math.abs(u) * Math.tan(H.lock) / H.wheelbase, limit = lateral / Math.max(speed0, 1);
  let pathGoal, slideGoal, stiffness, damping;
  if (m.drift) {
    const into = turn * m.drift, shape = into >= 0 ? lerp(0.62, 1.12, into) : lerp(0.62, 0.10, -into);
    const free = m.drift * shape * Math.min(D.grip * G * grip / speed0, 1.9), edge = surface.lateral || 0, follow = bend * speed0 + m.drift * into * 0.85 * G * grip / speed0
      + wrap((surface.heading || 0) - course) * 1.3 + Math.sign(edge) * Math.max(0, Math.abs(edge) - 2) * 0.12; // settle along the road, not across it
    pathGoal = lerp(free, clamp(follow, -limit, limit), borrow); slideGoal = m.drift * (D.angle + (into > 0 ? D.into : D.out) * into + (hand ? 0.12 : 0)) * lerp(1.08, 0.80, fast); stiffness = 7; damping = 0.92;
  } else {
    // Softened limit: gentle inputs are proportional, full lock is all the grip there is.
    pathGoal = turn * tight * limit / Math.hypot(tight, limit); if (hand && speed0 > 3) pathGoal *= 0.8;
    // The nose leads into a corner by a few degrees, then the path follows it.
    slideGoal = backing ? 0 : turn * (0.030 + (0.045 + 0.09 * m.throttle) * dirt) * smoothstep(5, 18, speed0) * (1 + 0.5 * m.brake); stiffness = lerp(14, 8, clamp(Math.abs(slide) * 3, 0, 1)); damping = 1;
  }
  // Loose ground has a say of its own: a car on a slope works its way down it, and two wheels in the grass tug it that way.
  if (dirt > 0 && !backing && speed0 > 2) pathGoal += clamp(-(surface.cross || 0) * G * 0.30 * dirt / Math.max(speed0, 7), -0.25, 0.25) + (surface.tug || 0) * 0.055 * smoothstep(5, 20, speed0);
  let slideRate = m.yawRate - m.pathRate;
  if (air) { pathGoal = 0; m.pathRate = approach(m.pathRate, 0, 0.05, dt); slideRate = approach(slideRate, 0, 1.2, dt); }
  else { m.pathRate = approach(m.pathRate, pathGoal * dir * dir, m.drift ? 0.13 : (H.heft ?? 0.055) + 0.035 * dirt, dt); slideRate += (stiffness * stiffness * wrap(slideGoal - slide) - 2 * damping * stiffness * slideRate) * dt; }
  const settle = smoothstep(0.2, 2.5, speed0); slide = wrap(slide + slideRate * dt) * (settle < 1 ? 1 - (1 - settle) * 0.2 : 1); course += m.pathRate * dt;

  // --- Engine and gears. Cars without a `drive` still use the older, simpler box ---
  m.shiftTime = Math.max(0, m.shiftTime - dt); m.autoCooldown = Math.max(0, m.autoCooldown - dt); m.refused = Math.max(0, m.refused - dt);
  // Spinning wheels reach the redline before the road does. An automatic changes up for that too.
  m.pinned = m.drift && m.throttle > 0.3 && m.rpm > tach.redlineRPM * 0.955 ? m.pinned + dt : 0; const box = H.drive, share = speed0 / H.topSpeed, revs = share / H.gears[m.gear - 1];
  if (m.reverse) m.gear = 1; else if (box) { if (transmission === 'automatic' && (!m.autoCooldown || m.pinned > 0.25 || box.road(speed0, m.gear) > 1.02 || (!m.shiftTime && m.gear > 1 && box.road(speed0, m.gear) < 0.12))) { const go = chooseGear(box, m, speed0, throttle, dt, brake); if ((m.drift ? m.pinned > 0.25 || (go < 0 && box.road(speed0, m.gear + go) < 0.5) : go) && shiftGear(m, m.drift && m.pinned > 0.25 ? 1 : go, H) && go < 0 && !throttle) m.autoCooldown = box.shift + 0.1; } } else if (transmission === 'automatic' && !m.autoCooldown) { if (m.gear < H.gears.length && (m.drift ? m.pinned > 0.25 : revs > 0.96)) shiftGear(m, 1, H); else if (m.gear > 1 && share / H.gears[m.gear - 2] < (m.drift ? 0.6 : throttle > 0.6 ? 0.74 : 0.52)) shiftGear(m, -1, H); }
  const lugging = transmission === 'manual' ? lerp(0.55, 1, smoothstep(0.12, 0.5, revs)) : 1, limiter = m.gear < H.gears.length || revs > 1.01 ? 1 - smoothstep(0.995, 1.03, revs) : 1; m.clutch = m.shiftTime > 0 ? 1 : 0;
  m.engaged = m.clutch ? 0 : approach(m.engaged, 1, 0.05, dt); // the clutch comes back in over a tenth of a second, not as a kick
  const slipRevs = clamp(0.30 + 0.42 * m.throttle, 0, 1) * (1 - smoothstep(0.1, 0.5, revs)), spin = m.drift ? 0.10 + 0.12 * Math.abs(slide) : 0;
  if (box) { const road = box.road(speed0, m.gear), held = box.slip(m.gear, m.throttle), want = Math.max(road + spin * m.throttle, held); m.rpm = approach(m.rpm || tach.idleRPM, clamp(want, box.idle, 1.06) * tach.redlineRPM, m.clutch ? 0.07 : road > held && !m.drift ? 0.008 : 0.045, dt); }
  else m.rpm = approach(m.rpm || tach.idleRPM, clamp(Math.max(revs + spin * m.throttle, slipRevs * m.throttle) * tach.redlineRPM, tach.idleRPM, tach.redlineRPM * 1.03), m.clutch ? 0.07 : 0.045, dt);

  // --- Speed -------------------------------------------------------------------------
  const top = H.topSpeed * (1 + (loose.top - 1) * dirt), looser = loose.pull * soil.pull, pull = H.launch * (1 + (looser - 1) * dirt) * Math.max(-0.6 * firm, 1 - (speed0 / top) ** 1.55) * (m.shiftTime > 0 ? 0.35 : 1) * lugging * limiter; let a = 0;
  const cap = H.launch * (1 + (looser - 1) * dirt), rawPush = box ? box.push(speed0, m.gear, m.throttle) * (dirt && m.throttle ? 1 + (looser * Math.max(0, 1 - (speed0 / (H.topSpeed * loose.top)) ** 1.55) - 1) * dirt : 1) : 0;
  // Smooth tyre-traction knee in low gears: feels the torque curve build without hurting top-gear pull.
  const push = box ? (rawPush > 0 ? rawPush / (1 + (rawPush / Math.max(cap, 0.1)) ** 4) ** 0.25 : rawPush) * m.engaged - box.resist(speed0) - H.coast * 0.6 * (1 - m.throttle) * smoothstep(0, 1, speed0) * (1 - smoothstep(3, 10, speed0)) : 0;
  if (!air) {
    a = m.reverse ? -m.throttle * 6 * clamp((9 - speed0) / 2, 0, 1) : box ? (dir < 0 ? m.throttle * pull : push) : m.throttle * pull; const drag = (box && !m.reverse && dir > 0 ? 0 : H.coast * (1 - m.throttle) * smoothstep(0, 4, speed0) + 0.0011 * speed0 * speed0 * (1 - m.throttle)) + (dirt ? dirt * (H.brake * 0.10 * Math.min(1.3, soil.drag) * (1 - Math.exp(-Math.max(0, speed0 - H.topSpeed * loose.top) / 14)) + ((1 - m.throttle) * (1.4 - loose.top) + 0.5 * Math.max(0, soil.drag - 1)) * smoothstep(0, 4, speed0)) : 0); // rolling through it: it wears speed away, and never grabs
    const scrub = m.drift ? 0.9 + 3.4 * Math.max(0, Math.abs(slide) - 0.5) + (1 - m.throttle) * 3.2 : Math.abs(m.steer) ** 2 * 0.9 * smoothstep(10, 30, speed0), foot = m.brake * H.brake * (1 - 0.38 * dirt) * (m.drift ? 0.45 : 1), pull2 = hand ? (m.drift ? 2.6 : H.brake * 0.78 * (1 - 0.3 * dirt)) : 0, bite = (hand && !m.drift && foot ? Math.max(foot, pull2) + 0.15 * Math.min(foot, pull2) : foot + pull2) * (surface.wild ? 0.25 + 0.75 * surface.hold : 1);
    if (m.drift && a > 0) a *= 1 - smoothstep(4, 13, speed0 - m.driftFrom); // a slide keeps its speed; it is not a way to gain a lot of it
    a -= dir * (drag + scrub); if (m.kick > 0) { a += 5.5 * m.kick * smoothstep(1, 0.8, share); m.kick = Math.max(0, m.kick - dt * 1.6); }
    if (!surface.wild) a -= G * 0.55 * clamp(surface.grade || 0, -0.5, 0.5) * (speed0 > 0.5 || throttle ? 1 : 0); else if (a * dir > 0) a *= surface.hold; /* on a slope the tyres can only push as hard as they hold */ const hold = bite + (throttle ? 0 : 0.6); const next = u + (a - dir * bite) * dt;
    if (!throttle && next * dir <= 0 && hold > 0) { a = -u / dt; u = 0; } else { u = next; a -= dir * bite; }
  }
  const yaw = course + slide; m.vx = Math.sin(course) * u; m.vz = Math.cos(course) * u; m.yaw += wrap(yaw - m.yaw); m.yawRate = m.pathRate + slideRate; if (Math.abs(u) < 0.05) { m.yawRate = m.pathRate = 0; }

  m.speed = Math.abs(u); m.slip = slide; m.x += m.vx * dt; m.z += m.vz * dt; m.distance += m.speed * dt;
  m.longAcceleration = a; m.load = approach(m.load, air ? 0 : a, 0.05, dt); m.lateralAcceleration = -m.pathRate * u;
  // Front wheels point down the road: into a corner, or opposite lock in a slide.
  m.wheelAngle = approach(m.wheelAngle, clamp(m.drift || Math.abs(slide) > 0.12 ? -slide * 0.95 + turn * 0.12 : turn * lerp(0.55, 0.10, smoothstep(4, 45, m.speed)), -0.62, 0.62), 0.05, dt);
  m.skid = air || m.speed < 3 ? 0 : Math.max(m.drift ? 1.1 + Math.abs(slide) * 1.1 : Math.abs(slide) > 0.2 ? 1.25 : 0, hand ? 1.4 : 0, m.brake > 0.85 && m.speed > 9 ? 1.12 : 0, m.throttle > 0.9 && m.speed < 9 && !m.reverse ? 1.2 : 0, Math.abs(m.steer) > 0.95 && m.speed > 24 ? 1.0 : 0);

  // Suspension: contact, gravity, and the road's own rise and fall. Off the tarmac contact.js does this.
  if (surface.wild) return;
  const height = surface.height || 0, compression = height + 0.12 - m.y; m.grounded = compression > -0.08;
  const spring = m.grounded ? Math.max(0, compression * 100 - (m.vy - (surface.rise || 0)) * 12) : 0; m.vy += (spring - G) * dt; m.y += m.vy * dt; if (m.y < height - 0.03) { m.y = height - 0.03; m.vy = surface.rise < 0 ? Math.max(surface.rise, surface.rise - (m.vy - surface.rise) * 0.12) : Math.max(0, m.vy * -0.12); } // off the road as it falls away, not as if it were level: that threw cars into the air on steep bends
}
