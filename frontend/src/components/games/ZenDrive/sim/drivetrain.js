// Engine, clutch, gears, wheels, in that order. Bogging, engine braking and the rev limit
// all come from the same few lines, so no gear needs a rule of its own.
//
// Engine speed is a share of the redline (1 = redline). Forces are accelerations, m/s2.
import { clamp, lerp, smoothstep } from './noise.js';

/**
 * ratios: gearbox ratios, first to top. torque: [engine speed, share of peak torque] points.
 * force: acceleration from peak torque in top gear. shift: seconds with no pull while changing gear.
 * overTop: road speed at the redline in top gear, as a share of top speed.
 */
export function makeDrive({ ratios, torque, force, shift, idle = 800 / 7200, overTop = 1.03, friction = [0.10, 0.06, 0.12], roll = 0.15 }, topSpeed) {
  const last = ratios.at(-1), step = ratios.map(r => r / last), gears = step.map(r => overTop / r); // share of top speed at the redline, per gear
  const pull = x => { if (x <= torque[0][0]) return torque[0][1]; for (let i = 1; i < torque.length; i++) if (x <= torque[i][0]) { const [a, p] = torque[i - 1], [b, q] = torque[i]; return p + (q - p) * (x - a) / (b - a); } return torque.at(-1)[1]; };
  // An engine near idle has little to give: too few firing strokes, and the clutch would only drag it down.
  const lug = x => lerp(0.15, 1, smoothstep(0.08, 0.34, x)), rub = v => { const x = Math.min(v, 1.1); return friction[0] + friction[1] * x + friction[2] * x * x; };
  const air = (force * pull(1 / overTop) - roll) / topSpeed ** 2; // air resistance that makes top speed come out right
  return { gears, step, shift, idle, roll, air,
    /** Engine speed the road asks for in this gear. */
    road: (speed, gear) => speed / (topSpeed * gears[gear - 1]),
    /** Lowest engine speed the driver can hold by slipping the clutch. A tall gear is too heavy to let it rise. */
    slip: (gear, gas) => idle + (0.42 - idle) * (step[gear - 1] / step[0]) ** 3 * gas,
    /** Push at the wheels. At the rev limit the fuel is cut, and a cut engine is a brake. */
    push(speed, gear, gas) {
      const road = this.road(speed, gear), x = Math.max(road, this.slip(gear, gas)), fed = gas * (1 - smoothstep(1.0, 1.015, road));
      return force * step[gear - 1] * (fed * pull(x) * lug(x) - (1 - fed) * rub(road) * smoothstep(idle, idle + 0.08, road));
    },
    resist: speed => roll + air * speed * speed };
}

/** Automatic: how many gears to go up or down. Changes follow how hard you ask, with a wide gap between up and down so it never hunts. */
export function chooseGear(drive, m, speed, gas, dt, brake = 0) {
  m.demand = gas > m.demand ? gas : m.demand + (gas - m.demand) * (1 - Math.exp(-dt / 1.1)); // quick to ask, slow to give up
  const x = drive.road(speed, m.gear), up = 0.56 + 0.41 * m.demand, down = 0.27 + 0.42 * m.demand;
  if (m.gear < drive.gears.length && x > (gas > 0.1 ? up : 0.985)) return 1; // off the gas it holds the gear, for engine braking
  // Down: straight to the gear the speed calls for, past as many as it takes. On the gas no gear that is nearly used up; off it
  // the revs are kept alive, higher the harder one brakes, so that the right gear is in before it is wanted, and first at a stop.
  const floor = gas > 0.1 ? down : 0.24 + 0.16 * brake, most = gas > 0.1 ? Math.min(up - 0.07, 0.74) : 0.8; let g = m.gear; while (g > 1 && drive.road(speed, g) < floor && drive.road(speed, g - 1) < most) g--;
  return g - m.gear;
}
export const wouldOverRev = (drive, speed, gear) => clamp(gear, 1, drive.gears.length) === gear && drive.road(speed, gear) > 1.01;
