// Every camera in the game. All of them blend into one another, so there is
// never a hard cut between the menu, driving, pausing and photographs.
import * as THREE from 'three';
import { origin } from './shared.js';
import { clamp, damp, lerp, smoothstep } from '../sim/noise.js';
import { U } from './shared.js';

export const DRIVE_CAMS = ['chase', 'far', 'cockpit', 'bonnet'];
const SHOTS = [ // orbit angle, elevation, distance, focus height, fov, drift
  { a: 0.70, e: 0.035, d: 8.6, h: 0.66, x: 0.55, fov: 30, w: 0.018 }, { a: 2.62, e: 0.13, d: 9.4, h: 0.75, x: -0.6, fov: 32, w: -0.016 },
  { a: 1.42, e: 0.045, d: 11, h: 0.8, x: 0.5, fov: 28, w: 0.012 }, { a: -2.52, e: 0.22, d: 10, h: 0.7, x: -0.7, fov: 34, w: 0.014 },
];
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);

/** Seen from the driver's seat the driver moves with the car, so the cabin hardly moves in the picture: this much of the body's own lean and dip is left, and the head takes the same. */
export const HEAD = 0.25;
export function createCameraRig(camera, groundAt) {
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), fromPos = new THREE.Vector3(), fromQuat = new THREE.Quaternion(), look = new THREE.Vector3(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), local = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const rig = { mode: 'menu', shot: 1, blend: 1, blendTime: 1, heading: 0, lag: 0, y: null, vy: 0, climb: 0, floor: 0, headPitch: 0, headRoll: 0, gaze: null, gazeRate: 0, pathRate: 0, glance: 0, rush: 0, straight: false, time: 0, shotTime: 0, shake: 0, side: 0, tilt: 0, within: false, lookBack: false, viewer: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 16, held: 0, found: false, since: 0, lost: 0, point: 0, kind: null }, orbit: { yaw: 0.6, pitch: 0.12, dist: 6, fov: 40, x: 0, y: 0 }, motionScale: 1, look: { yaw: 0, pitch: 0 }, pitchLag: 0 };
  const from = { angle: 0, radius: 1, height: 0, turn: new THREE.Quaternion(), rel: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 50 }, face = new THREE.Quaternion(), heart = new THREE.Vector3(), turn = new THREE.Quaternion(); let primed = false, carYaw = 0, queued = null;
  const inside = mode => mode === 'cockpit' || mode === 'bonnet', driving = mode => DRIVE_CAMS.includes(mode), shortest = a => Math.atan2(Math.sin(a), Math.cos(a));
  /** The rotation that looks straight at the car from p. */
  const facing = (p, out) => { heart.copy(rig.anchor); heart.y += 0.7; m.lookAt(p, heart, up); return out.setFromRotationMatrix(m); };

  /** Remember the present view as an orbit around the car, so blends arc around it. */
  function capture(seconds) {
    if (!rig.anchor) { rig.blend = 1; return; } from.rel.copy(camera.position).sub(rig.anchor); from.quat.copy(camera.quaternion); from.fov = camera.fov;
    from.angle = Math.atan2(from.rel.x, from.rel.z) - carYaw; from.radius = Math.hypot(from.rel.x, from.rel.z); from.height = from.rel.y; from.turn.copy(facing(camera.position, face)).invert().multiply(camera.quaternion);
    rig.blend = seconds > 0 ? 0 : 1; rig.blendTime = Math.max(seconds, 0.001);
  }
  /** Change camera; the current view eases into the new one. */
  function to(mode, seconds = 0.9) {
    queued = null; if (rig.mode === mode) { if (seconds === 0) { rig.blend = 1; rig.within = mode === 'cockpit'; } return; }
    // Between an orbit and a seat inside the car, always pass through the chase view.
    if (seconds > 0 && inside(mode) && !driving(rig.mode) && rig.mode !== 'viewer') { queued = [mode, 0.7]; mode = 'chase'; } else if (seconds > 0 && inside(rig.mode) && !driving(mode) && mode !== 'viewer') { queued = [mode, seconds]; mode = 'chase'; seconds = 0.55; }
    rig.straight = inside(rig.mode) || inside(mode) || mode === 'viewer' || rig.mode === 'viewer'; capture(seconds); rig.mode = mode; rig.shotTime = 0;
  }
  const aim = (p, t, roll = 0) => { m.lookAt(p, t, up); quat.setFromRotationMatrix(m); if (roll) quat.multiply(local.setFromEuler(eul.set(0, 0, roll))); };

  function update(dt, car, view) { // view: car position in render space
    const spec = car.spec, mo = car.motion, p = car.pose, kmh = mo.speed * 3.6, fast = smoothstep(20, 235, kmh); rig.time += dt; rig.shotTime += dt;
    rig.anchor = (rig.anchor ?? new THREE.Vector3()).set(view.x, view.y, view.z);
    carYaw = p.yaw; if (!primed) { rig.heading = p.yaw; primed = true; } if (queued && rig.blend >= 1) { const [mode, seconds] = queued; to(mode, seconds); }
    // Follow where the car is going more than where it points, so slides read.
    const travel = mo.speed > 4 && !mo.reverse ? Math.atan2(mo.vx, mo.vz) : p.yaw, dYaw = Math.atan2(Math.sin(travel - p.yaw), Math.cos(travel - p.yaw)), goal = p.yaw + clamp(dYaw, -0.9, 0.9) * 0.78; // in a drift the camera follows the road and the car hangs across it
    rig.heading += Math.atan2(Math.sin(goal - rig.heading), Math.cos(goal - rig.heading)) * (1 - Math.exp(-dt * lerp(5, 7.5, fast)));
    rig.lag = damp(rig.lag, clamp(mo.load / 9.81, -1.3, 1.1) * 0.46, 2.8, dt); rig.rush = damp(rig.rush, clamp(mo.load / 11, 0, 1) * (1 - fast * 0.5), 3, dt); rig.side = damp(rig.side, clamp(mo.lateralAcceleration / 19, -1.1, 1.1), 2.6, dt);
    rig.pitchLag = damp(rig.pitchLag, p.groundPitch, 2.8, dt); const seated = rig.mode === 'cockpit'; rig.headPitch = damp(rig.headPitch, p.groundPitch + p.pitch * (seated ? HEAD : 0.35), seated ? 11 : 7, dt); rig.headRoll = damp(rig.headRoll, seated ? p.groundRoll * 0.85 + p.roll * HEAD : p.groundRoll * 0.4 + p.roll * 0.12, seated ? 11 : 4, dt);
    // A driver's head follows the path, never the steering input: the cabin turns
    // around the eyes. It leaves a slide mostly out of the view, and glances into
    // the bend that is coming (view.bend: how far the road turns ahead, rad).
    { const rolling = mo.reverse ? 0 : smoothstep(3, 9, mo.speed), wide = seated ? 0.36 : 0.62, across = wide * Math.tanh(mo.slip * 0.85 / wide) * rolling /* from the seat never as far as the pillar */, goal = p.yaw - across; if (rig.gaze === null) { rig.gaze = goal; rig.gazeRate = 0; }
      rig.pathRate = damp(rig.pathRate, (mo.pathRate ?? 0) * rolling, 7, dt); rig.glance = damp(rig.glance, clamp((view.bend ?? 0) * 0.24, -0.10, 0.10) * rolling * rig.motionScale, 1.8, dt);
      for (let i = 0, h = dt / 4, w = seated ? 4.6 : 6.5; i < 4; i++) { rig.gazeRate += (w * w * shortest(goal - rig.gaze) + 2 * w * (rig.pathRate - rig.gazeRate)) * h; rig.gaze += rig.gazeRate * h; }
      const lag = shortest(rig.gaze - p.yaw); if (Math.abs(lag) > 0.75) rig.gaze = p.yaw + Math.sign(lag) * 0.75; }
    // Height rides a critically damped spring that knows the road's climb rate:
    // no lag on hills, and bumps move the car in the frame, not the frame itself.
    rig.climb = damp(rig.climb, clamp((view.y - (rig.lastY ?? view.y)) / Math.max(dt, 1e-3), -25, 25), 5, dt); rig.lastY = view.y;
    if (rig.y === null || Math.abs(rig.y - view.y) > 4) { rig.y = view.y; rig.vy = rig.climb = 0; }
    for (let i = 0, h = dt / 4, w = 7.5; i < 4; i++) { rig.vy += (w * w * (view.y - rig.y) + 2 * w * (rig.climb - rig.vy)) * h; rig.y += rig.vy * h; }
    // The only shake left is a brief, soft jolt from a real impact.
    rig.shake = Math.max(0, rig.shake - dt * 3.2);
    const t = rig.time, jolt = rig.shake * rig.shake * 0.045 * rig.motionScale, sx = Math.sin(t * 23) * jolt, sy = Math.sin(t * 29 + 1) * jolt;
    let fov = 50; const back = rig.lookBack ? Math.PI : 0;
    if (rig.mode === 'chase' || rig.mode === 'far') {
      const far = rig.mode === 'far', d = ((far ? 7.6 : 5.55) + spec.cam.d) * clamp(1.25 / camera.aspect, 1, 1.75) + rig.lag + fast * (far ? 0.5 : 0.35), h = (far ? 2.35 : 1.62) + spec.cam.h - fast * 0.22, a = rig.heading + back + rig.look.yaw;
      pos.set(view.x - Math.sin(a) * d + Math.cos(a) * rig.side * 0.22, rig.y + h + Math.sin(rig.pitchLag) * d * 0.85 + rig.look.pitch * 3, view.z - Math.cos(a) * d - Math.sin(a) * rig.side * 0.22);
      const low = Math.max(0, groundAt(pos.x, pos.z) + 0.6 - pos.y); rig.floor = damp(rig.floor, low, low > rig.floor ? 14 : 2.5, dt); pos.y += rig.floor;
      look.set(view.x + Math.sin(a) * 7, rig.y + (far ? 0.95 : 1.02) + spec.cam.h * 0.7 - Math.sin(rig.pitchLag) * 6, view.z + Math.cos(a) * 7);
      aim(pos, look, -rig.side * 0.007 * rig.motionScale); fov = lerp(far ? 50 : 54, far ? 70 : 80, fast * rig.motionScale) + rig.rush * 3.5 * rig.motionScale;
    } else if (rig.mode === 'cockpit' || rig.mode === 'bonnet') {
      const c = rig.mode === 'cockpit'; local.setFromEuler(eul.set(rig.headPitch, p.yaw + back, rig.headRoll + (p.lean ?? 0) * (back ? -1 : 1))); const seat = c ? spec.eye ?? spec.bonnet : spec.bonnet; v.set(seat[0] + (c ? rig.side * 0.035 : 0), seat[1], (back ? -Math.abs(seat[2]) - (c ? 0 : 0.6) : seat[2]) - rig.lag * 0.06).applyQuaternion(local); pos.set(view.x + v.x, view.y + v.y + (c ? (p.heave + (p.jolt ?? 0)) * HEAD : p.heave * 0.35), view.z + v.z);
      local.setFromEuler(eul.set(rig.headPitch, rig.gaze + rig.glance + back + rig.look.yaw, rig.headRoll)); v.set(0, (c ? -0.13 - (spec.eyeDown ?? 0) : -0.05) + rig.look.pitch, 1).applyQuaternion(local); aim(pos, look.copy(pos).add(v), -(p.lean ?? 0) * (back ? -1 : 1) * 0.36 * rig.motionScale); fov = lerp(c ? 62 : 60, c ? 74 : 80, fast * rig.motionScale);
    } else if (rig.mode === 'viewer') { // eye to the glass: a breath of movement, nothing more
      const w = rig.viewer, y = w.yaw + Math.sin(t * 0.9) * 0.0006, q = w.pitch - w.fov * Math.PI / 180 * 8 / 90 + Math.sin(t * 0.7 + 1) * 0.0006; // the eyepieces sit above centre, leaving room for words
      pos.set(w.x, w.y, w.z); look.set(w.x + Math.sin(y) * Math.cos(q), w.y + Math.sin(q), w.z + Math.cos(y) * Math.cos(q)); aim(pos, look); fov = w.fov;
    } else if (rig.mode === 'stop' && rig.stop) { // wherever the stop wants one to be, breathing a little
      const o = rig.stop; pos.set(o.eye.x - origin.x + 0.012 * Math.sin(t * 0.7), o.eye.y + 0.012 * Math.sin(t * 0.9), o.eye.z - origin.z); look.set(o.look.x - origin.x, o.look.y, o.look.z - origin.z); aim(pos, look); fov = o.fov * (camera.aspect < 1 ? 1.35 : 1);
    } else if (rig.mode === 'photo') {
      const o = rig.orbit, a = p.yaw + o.yaw; pos.set(view.x + Math.sin(a) * Math.cos(o.pitch) * o.dist, view.y + 0.7 + Math.sin(o.pitch) * o.dist + o.y, view.z + Math.cos(a) * Math.cos(o.pitch) * o.dist); const g = groundAt(pos.x, pos.z) + 0.22; if (pos.y < g) pos.y = g; look.set(view.x, view.y + 0.7 + o.y, view.z); aim(pos, look); v.set(1, 0, 0).applyQuaternion(quat); pos.addScaledVector(v, o.x); fov = o.fov;
    } else { // menu and pause: slow orbiting beauty shots
      const s = SHOTS[(rig.mode === 'pause' ? 1 : rig.shot) % SHOTS.length], a = p.yaw + s.a + s.w * rig.shotTime * 0.9; const wide = clamp(camera.aspect / 1.6, 0.62, 1.15), d = s.d / wide * 1.02 * clamp(spec.length / 4.4, 0.8, 2.1);
      pos.set(view.x + Math.sin(a) * d * Math.cos(s.e), view.y + s.h + Math.sin(s.e) * d + 0.05 * Math.sin(t * 0.3), view.z + Math.cos(a) * d * Math.cos(s.e)); const g = groundAt(pos.x, pos.z) + 0.3; if (pos.y < g) pos.y = g;
      look.set(view.x, view.y + s.h, view.z); aim(pos, look); if (camera.aspect > 1.15) { v.set(1, 0, 0).applyQuaternion(quat); pos.addScaledVector(v, -1.3 * clamp(spec.length / 4.4, 0.85, 2) * (rig.frame ?? 1)); } else pos.y -= 0.55; fov = s.fov * (camera.aspect < 1 ? 1.5 : 1);
    }
    if (rig.blend < 1) {
      rig.blend = Math.min(1, rig.blend + dt / rig.blendTime); const k = smoother(rig.blend);
      if (rig.straight) { fromPos.copy(rig.anchor).add(from.rel); fromPos.lerp(pos, k); fromPos.y += Math.sin(Math.PI * k) * 0.35; pos.copy(fromPos); quat.slerpQuaternions(from.quat, quat, k); }
      else { // swing around the car: angle, distance and height each ease, and the car keeps its place in frame
        turn.copy(facing(pos, face)).invert().multiply(quat); const dx = pos.x - view.x, dz = pos.z - view.z, end = Math.atan2(dx, dz) - p.yaw, angle = p.yaw + from.angle + shortest(end - from.angle) * k, radius = lerp(from.radius, Math.hypot(dx, dz), k), height = lerp(from.height, pos.y - view.y, k);
        pos.set(view.x + Math.sin(angle) * radius, view.y + height, view.z + Math.cos(angle) * radius); const g = groundAt(pos.x, pos.z) + 0.4; if (pos.y < g) pos.y = g; fromQuat.slerpQuaternions(from.turn, turn, k); quat.copy(facing(pos, face)).multiply(fromQuat);
      }
      fov = lerp(from.fov, fov, k);
    }
    // Under the roof or not: on its way in or out the camera decides what the car shows, not the key that was pressed.
    if (rig.blend >= 1) rig.within = rig.mode === 'cockpit'; else if (spec.eye) { const dx = pos.x - view.x, dz = pos.z - view.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = dx * c - dz * s - spec.eye[0], z = dx * s + dz * c - spec.eye[2], y = pos.y - view.y - spec.eye[1]; rig.within = spec.bike ? Math.hypot(x, y, z) < 0.55 : Math.abs(x) < 0.8 && z > -1.5 && z < 0.7 && y < (spec.headroom ?? 0.24); } else rig.within = false;
    camera.position.copy(pos); camera.quaternion.copy(quat); if (jolt > 1e-5 && rig.mode !== 'photo') { v.set(sx, sy, 0).applyQuaternion(quat); camera.position.add(v); }
    // uClear: through the glass, grass at your feet would fill the view, so it lies down.
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; } camera.near = rig.mode === 'cockpit' ? 0.12 : 0.25; U.uClear.value = rig.mode === 'viewer' ? 34 : 0; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  return Object.assign(rig, { to, update, showShot(s) { if (s === rig.shot) return; rig.straight = false; capture(2); rig.shot = s; rig.shotTime = 0; }, reset(yaw) { rig.heading = yaw; rig.y = null; rig.lastY = undefined; rig.floor = 0; rig.gaze = null; rig.pathRate = rig.glance = 0; } });
}
