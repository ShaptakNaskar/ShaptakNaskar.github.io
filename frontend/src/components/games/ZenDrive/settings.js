// Saved preferences. Anything unreadable or out of range falls back safely.
export const DEFAULTS = {
  quality: 'high', adaptive: true, brightness: 1, motionBlur: 1, cameraMotion: 1, units: 'kmh', hud: true, dash: 'road', camera: 'chase', tilt: false, tunes: 'songs', meter: 'off',
  master: 0.8, effects: 0.8, ambience: 0.8, music: 0.55, transmission: 'automatic', paint: 'signal', vehicle: 'halcyon', hour: 17.75, timeFlow: 1, seed: 21, curves: 'normal', weather: 'changing', traffic: 'normal',
};
const KEY = 'zendrive_v2', LIFETIME = 'zendrive_odo';
const RANGE = { brightness: [0.7, 1.4], motionBlur: [0, 1], cameraMotion: [0, 1], master: [0, 1], effects: [0, 1], ambience: [0, 1], music: [0, 1], hour: [0, 24], timeFlow: [0, 6], seed: [1, 1e9] };
const CHOICE = { quality: ['lite', 'low', 'medium', 'high'], units: ['kmh', 'mph'], dash: ['road', 'analogue'], camera: ['chase', 'far', 'cockpit', 'bonnet'], tunes: ['songs', 'calm'], meter: ['off', 'fps', 'full'], transmission: ['automatic', 'manual'], vehicle: ['halcyon', 'tiara', 'phoenix', 'saba', 'lasley', 'bokaroo', 'rally', 'bus', 'scrambler'], paint: ['signal', 'fog', 'pine', 'deep', 'sodium', 'ink'], curves: ['easy', 'normal', 'windy'], weather: ['changing', 'clear', 'cloudy', 'mist', 'rain', 'storm'], traffic: ['none', 'light', 'normal', 'busy'] };

export function sanitize(raw) {
  const out = { ...DEFAULTS }; if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(DEFAULTS)) { const v = raw[k];
    if (RANGE[k]) { if (typeof v === 'number' && Number.isFinite(v) && v >= RANGE[k][0] && v <= RANGE[k][1]) out[k] = v; } else if (CHOICE[k]) { if (CHOICE[k].includes(v)) out[k] = v; } else if (typeof v === typeof DEFAULTS[k]) out[k] = v; }
  return out;
}
/** A first guess from the name of the graphics chip. Safari only ever says "Apple GPU". The player can change it. */
export function suggestQuality(gpu = '', touch = false) {
  if (/swiftshader|llvmpipe|basic render|softpipe/i.test(gpu) || /intel/i.test(gpu) && /\bu?hd graphics/i.test(gpu)) return 'lite';
  if (/mali|adreno|powervr/i.test(gpu) || /intel/i.test(gpu) && /iris/i.test(gpu)) return 'low';
  return touch ? 'medium' : 'high';
}
function graphicsName() {
  try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return name; } catch { return ''; }
}
export function loadSettings() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or corrupt */ }
  const s = sanitize(raw);
  if (!raw && typeof matchMedia === 'function') { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { s.motionBlur = 0; s.cameraMotion = 0.25; } s.quality = suggestQuality(graphicsName(), matchMedia('(pointer: coarse)').matches); }
  return s;
}
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** A world of its own. */
export const newSeed = () => 1 + Math.floor(Math.random() * 999999998);

const DRIVE = 'zendrive_drive';
/** The last overlook passed and the trip as it stood there, so the drive can be taken up again: kept only for the same road. */
export function readDrive(s) {
  try { const d = JSON.parse(localStorage.getItem(DRIVE)), ok = (v, a, b) => typeof v === 'number' && v >= a && v <= b; if (d && d.seed === s.seed && d.curves === s.curves && ok(d.s, 0, 1e7) && ok(d.trip, 300, 1e7) && ok(d.top, 0, 200) && ok(d.time, 0, 1e8) && ok(d.hour, 0, 24)) return { ...d, turns: Array.isArray(d.turns) ? d.turns.slice(0, 500).map(t => (t === 1 ? 1 : 0)) : [] }; } catch { /* unreadable */ }
  return null;
}
/** The hour the menu opens at: where the last drive had got to, unless another was chosen since. */
export function openingHour(s) { const d = readDrive(s); return d && d.set === s.hour ? d.hour : s.hour; }
export function saveDrive(game, s) {
  if (game.testing || game.race || (game.state === 'menu' && !game.midway) || !(game.stats.trip >= 300) || !game.mark) return; const { s: at, trip, top, time, turns } = game.mark;
  try { localStorage.setItem(DRIVE, JSON.stringify({ s: at, trip, top, time, hour: game.hour, set: s.hour, seed: s.seed, curves: s.curves, turns })); } catch { /* private mode */ }
}

/** Lifetime distance in metres. Reads the original game's odometer formats too. */
export function readOdometer() {
  try { const v = JSON.parse(localStorage.getItem(LIFETIME)); if (typeof v === 'number' && v >= 0) return v; if (v && Number.isFinite(v.total) && v.total >= 0) return v.total; } catch { /* unreadable */ }
  return 0;
}
export function addOdometer(metres) {
  if (!(metres > 0)) return; try { const raw = JSON.parse(localStorage.getItem(LIFETIME) ?? 'null'); if (raw && typeof raw === 'object') { raw.total = (Number(raw.total) || 0) + metres; raw.zen = (Number(raw.zen) || 0) + metres; localStorage.setItem(LIFETIME, JSON.stringify(raw)); } else localStorage.setItem(LIFETIME, JSON.stringify({ total: (Number(raw) || 0) + metres, zen: metres })); } catch { /* unreadable */ }
}
