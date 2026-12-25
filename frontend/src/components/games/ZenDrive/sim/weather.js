// Weather as a few eased numbers. The sky, road, sound and tyres all read these,
// so they always agree. Fronts take time to arrive and the road takes longer to dry.
import { clamp, damp, mulberry32 } from './noise.js';

// cloud: cover · over: how much the sky is one grey lid · fog: haze density ·
// rain: rate · wind: gusts · storm: chance of lightning.
export const SKIES = {
  clear: { cloud: 0.30, over: 0, fog: 1, rain: 0, wind: 0.8, storm: 0 },
  cloudy: { cloud: 0.95, over: 0.62, fog: 2.2, rain: 0, wind: 1.3, storm: 0 },
  mist: { cloud: 0.8, over: 0.86, fog: 48, rain: 0, wind: 0.35, storm: 0 },
  rain: { cloud: 1, over: 0.90, fog: 6.5, rain: 0.68, wind: 1.7, storm: 0 },
  storm: { cloud: 1, over: 1, fog: 8.5, rain: 1, wind: 2.9, storm: 1 },
};
export const SKY_NAMES = { changing: 'Changing', clear: 'Clear', cloudy: 'Cloudy', mist: 'Mist', rain: 'Rain', storm: 'Storm' };
// Where the weather can turn next. Storms only build out of rain, and clear through cloud.
const NEXT = { clear: ['clear', 'cloudy', 'cloudy', 'mist'], cloudy: ['clear', 'clear', 'rain', 'rain', 'mist'], mist: ['clear', 'cloudy'], rain: ['cloudy', 'cloudy', 'storm'], storm: ['rain', 'rain', 'cloudy'] };

export function createWeather({ mode = 'clear', seed = 1 } = {}) {
  const random = mulberry32(seed ^ 0x1f123bb5), w = { mode, sky: 'clear', ...SKIES.clear, wet: 0, flash: 0, boltAt: 0, boltSeed: 0, thunder: null };
  let left = 0, nextBolt = 6, flashes = [];
  const begin = sky => { w.sky = sky; left = sky === 'storm' ? 60 + random() * 60 : 80 + random() * 130; };
  /** Choose a sky, or 'changing' to let it wander. `now` skips the transition. */
  w.set = (next, now = false) => { w.mode = next in SKIES || next === 'changing' ? next : 'clear'; begin(w.mode === 'changing' ? w.sky : w.mode); if (w.mode === 'changing') left = Math.min(left, 50); if (now) { Object.assign(w, SKIES[w.sky]); w.wet = SKIES[w.sky].rain > 0 ? 1 : 0; } };
  w.update = dt => {
    if (w.mode === 'changing' && (left -= dt) <= 0) { const options = NEXT[w.sky]; begin(options[Math.floor(random() * options.length)]); }
    const goal = SKIES[w.sky], front = goal.rain > w.rain ? 0.16 : 0.12; for (const k of ['cloud', 'over', 'wind', 'storm']) w[k] = damp(w[k], goal[k], front, dt);
    w.fog = Math.exp(damp(Math.log(w.fog), Math.log(goal.fog), front, dt)); // haze is felt in ratios
    // Rain waits for the cloud to close over, and stops before it opens.
    w.rain = damp(w.rain, w.over > 0.55 ? goal.rain : 0, 0.22, dt); if (w.rain < 0.004 && goal.rain === 0) w.rain = 0;
    w.wet = clamp(w.wet + (w.rain > 0.05 ? w.rain * 0.075 : -0.013) * dt, 0, 1);
    // Lightning: at most two soft pulses, never closer than five seconds.
    w.thunder = null; nextBolt -= dt * (w.storm > 0.6 ? 1 : 0);
    if (nextBolt <= 0) { nextBolt = 5 + random() * 11; const far = random(), power = 1 - far * 0.65; w.boltSeed = random() * 1000; w.boltAt = random() * Math.PI * 2; flashes = [{ t: 0, p: power }, { t: -0.42 - random() * 0.2, p: power * 0.55 }]; w.thunder = { delay: 0.5 + far * 4.2, power }; }
    w.flash = 0; for (const f of flashes) { f.t += dt; if (f.t > 0) w.flash = Math.max(w.flash, f.p * Math.min(1, f.t * 14) * Math.exp(-Math.max(0, f.t - 0.07) * 6.5)); } flashes = flashes.filter(f => f.t < 1);
    return w;
  };
  w.set(mode, true); return w;
}
