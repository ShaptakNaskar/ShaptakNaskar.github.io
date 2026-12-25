// Steering by tilting the phone. Works held upright, laid back or flat, in any screen rotation.
import { clamp } from './sim/noise.js';

const D = Math.PI / 180;
/** How far the right edge of the screen dips below the left, in degrees. beta and gamma as the browser reports them. */
export function tiltOf(beta, gamma, angle = 0) {
  const b = beta * D, g = gamma * D, a = angle * D, upX = -Math.cos(b) * Math.sin(g), upY = Math.sin(b); // which way is up, seen from the phone
  return Math.asin(clamp(-(upX * Math.cos(a) - upY * Math.sin(a)), -1, 1)) / D;
}
/** Degrees off centre to steering: a little slack in the middle, gentle at first, full lock at 28. */
export const steerFrom = degrees => { const k = clamp((Math.abs(degrees) - 1.8) / 26, 0, 1); return Math.sign(degrees) * k ** 1.25; };

export function createTilt() {
  let centre = null, turned = 0, heard = false, value = 0; const tilt = { on: false, steer: 0 };
  const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;
  const move = e => {
    if (e.beta === null || e.gamma === null || e.beta === undefined) return; heard = true; const a = angle(), now = tiltOf(e.beta, e.gamma, a);
    if (centre === null || a !== turned) { centre = clamp(now, -25, 25); turned = a; value = 0; } // however it is being held right now is straight ahead
    value += (steerFrom(now - centre) - value) * 0.45; tilt.steer = value;
  };
  tilt.centre = () => { centre = null; };
  tilt.stop = () => { tilt.on = false; tilt.steer = value = 0; removeEventListener('deviceorientation', move); };
  /** Must be called straight from a tap: iPhones only ask for permission then. Resolves to 'on', 'blocked' or 'missing'. */
  tilt.start = async () => {
    const O = window.DeviceOrientationEvent; if (!O) return 'missing';
    try { if (O.requestPermission && await O.requestPermission() !== 'granted') return 'blocked'; } catch { return 'blocked'; }
    tilt.stop(); heard = false; centre = null; addEventListener('deviceorientation', move); tilt.on = true; await new Promise(r => setTimeout(r, 900)); if (!heard) { tilt.stop(); return 'missing'; } return 'on';
  };
  return tilt;
}
