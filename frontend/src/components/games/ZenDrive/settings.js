// Saved preferences. Anything unreadable or out of range falls back safely.
export const DEFAULTS = {
  quality: 'high', adaptive: true, brightness: 1, motionBlur: 1, cameraMotion: 1, units: 'kmh', hud: true, dash: 'road', tilt: false, tunes: 'songs', meter: 'off',
  master: 0.8, effects: 0.8, ambience: 0.8, music: 0.55, transmission: 'automatic', paint: 'signal', vehicle: 'halcyon', hour: 17.75, timeFlow: 1, seed: 21, curves: 'normal', weather: 'changing', traffic: 'normal',
};
const KEY = 'zendrive_v2', LIFETIME = 'zendrive_odo';
const RANGE = { brightness: [0.7, 1.4], motionBlur: [0, 1], cameraMotion: [0, 1], master: [0, 1], effects: [0, 1], ambience: [0, 1], music: [0, 1], hour: [0, 24], timeFlow: [0, 6], seed: [1, 1e9] };
const CHOICE = { quality: ['low', 'medium', 'high'], units: ['kmh', 'mph'], dash: ['road', 'analogue'], tunes: ['songs', 'calm'], meter: ['off', 'fps', 'full'], transmission: ['automatic', 'manual'], vehicle: ['halcyon', 'tiara', 'phoenix', 'saba', 'lasley', 'bokaroo', 'rally', 'bus', 'scrambler'], paint: ['signal', 'fog', 'pine', 'deep', 'sodium', 'ink'], curves: ['easy', 'normal', 'windy'], weather: ['changing', 'clear', 'cloudy', 'mist', 'rain', 'storm'], traffic: ['none', 'light', 'normal', 'busy'] };

export function sanitize(raw) {
  const out = { ...DEFAULTS }; if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(DEFAULTS)) { const v = raw[k];
    if (RANGE[k]) { if (typeof v === 'number' && Number.isFinite(v) && v >= RANGE[k][0] && v <= RANGE[k][1]) out[k] = v; } else if (CHOICE[k]) { if (CHOICE[k].includes(v)) out[k] = v; } else if (typeof v === typeof DEFAULTS[k]) out[k] = v; }
  return out;
}
export function loadSettings() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or corrupt */ }
  const s = sanitize(raw);
  if (!raw && typeof matchMedia === 'function') { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { s.motionBlur = 0; s.cameraMotion = 0.25; } if (matchMedia('(pointer: coarse)').matches) s.quality = 'medium'; }
  return s;
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** Lifetime distance in metres. Reads the original game's odometer formats too. */
export function readOdometer() {
  try { const v = JSON.parse(localStorage.getItem(LIFETIME)); if (typeof v === 'number' && v >= 0) return v; if (v && Number.isFinite(v.total) && v.total >= 0) return v.total; } catch { /* unreadable */ }
  return 0;
}
export function addOdometer(metres) {
  if (!(metres > 0)) return; try { const raw = JSON.parse(localStorage.getItem(LIFETIME) ?? 'null'); if (raw && typeof raw === 'object') { raw.total = (Number(raw.total) || 0) + metres; raw.zen = (Number(raw.zen) || 0) + metres; localStorage.setItem(LIFETIME, JSON.stringify(raw)); } else localStorage.setItem(LIFETIME, JSON.stringify({ total: (Number(raw) || 0) + metres, zen: metres })); } catch { /* unreadable */ }
}
