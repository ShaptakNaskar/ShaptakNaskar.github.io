// Finding out where the time goes, on the device that has the problem.
// The recorder always runs and costs next to nothing. The test drives by itself, then switches one thing off at a time.
// Safari does not report how long the graphics chip takes, so the test reads one pixel back after drawing: that makes
// the page wait until the work is really finished, and the wait is the measurement.
import { NAMES } from './sim/regions.js';
import { TOUR, SURPRISES, KINDS, sights, carnival, skyFor, stageSurprise } from './sim/tour.js';
export const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; }, f1 = x => x.toFixed(1);

/** Summary of a run of frame times: average rate, the slowest 1 %, and how many frames missed their slot. */
export function digest(ms) { const slot = median(ms); return { frames: ms.length, fps: ms.length ? 1000 / mean(ms) : 0, low: ms.length ? 1000 / Math.max(pct(ms, 0.99), 1) : 0, worst: ms.length ? Math.max(...ms) : 0, late: ms.length ? ms.filter(x => x > Math.max(slot * 1.5, 20)).length / ms.length : 0 }; }

/** Keeps the last few seconds frame by frame and the last ten minutes by the second. */
export function createRecorder() {
  const frames = new Float32Array(180), seconds = [], dips = [], sum = { logic: 0, draw: 0, sound: 0, hud: 0 }; let at = 0, filled = 0, bucket = [], since = 0, clock = 0, had = null;
  return {
    frames, seconds, dips, get at() { return at; }, get filled() { return filled; }, cost: { logic: 0, draw: 0, sound: 0, hud: 0 }, recent() { return Array.from({ length: filled }, (_, i) => frames[(at - filled + i + 360) % 180]); },
    add(ms, cost, info) {
      frames[at] = ms; at = (at + 1) % 180; filled = Math.min(180, filled + 1); clock += ms; since += ms; bucket.push(ms); for (const k in sum) { sum[k] += cost[k]; this.cost[k] += (cost[k] - this.cost[k]) * 0.08; }
      // What arrived shows up in this frame's numbers or, when the graphics chip did the waiting, in the one before.
      const now = [info.programs ?? 0, info.textures ?? 0, info.built ?? 0], fresh = had ? [now[0] - had[0], now[1] - had[1], now[2] || had[2]] : [0, 0, 0]; had = now;
      if (ms > 25 && ms < 2000 && ms > median(this.recent().slice(-30)) * 1.6 && bucket.length > 3) { const big = Object.entries(cost).sort((a, b) => b[1] - a[1])[0], why = []; if (fresh[0] > 0) why.push(`${fresh[0]} new shader${fresh[0] > 1 ? 's' : ''}`); if (fresh[1] > 0) why.push(`${fresh[1]} new texture${fresh[1] > 1 ? 's' : ''}`); if (fresh[2]) why.push('new road'); if (big[1] > ms * 0.4) why.push(`${big[0]} ${Math.round(big[1])} ms`); dips.push({ t: Math.round(clock / 1000), ms: Math.round(ms), by: why.join(', ') || 'graphics or browser' }); if (dips.length > 1000) dips.shift(); }
      if (since >= 1000) { const n = bucket.length; seconds.push({ t: Math.round(clock / 1000), fps: Math.round(n * 1000 / since), worst: Math.round(Math.max(...bucket)), scale: info.scale, state: info.state, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / n).toFixed(1)])) }); if (seconds.length > 600) seconds.shift(); bucket = []; since = 0; for (const k in sum) sum[k] = 0; }
    },
  };
}

const wait = (game, count, each, anywhere) => new Promise((done, fail) => { let n = 0; const off = game.on((type, data) => { if (!anywhere && type === 'state' && data.to !== 'drive') { off(); fail(new Error('stopped')); } else if (type === 'frame') { each?.(); if (++n >= count) { off(); done(); } } }); });
const lasting = async (game, ms, each) => { const end = performance.now() + ms; while (performance.now() < end) await wait(game, 1, each); };

/** The test always drives the old loop of 21 km (`classic` in sim/regions.js), where every landscape has its place. Every run uses these, whatever the player has chosen, so two phones, or one phone on two days, can be compared. */
export const BENCH = { quality: 'medium', adaptive: false, motionBlur: 1, brightness: 1, cameraMotion: 1, vehicle: 'halcyon', paint: 'signal', traffic: 'normal', weather: 'clear', hour: 15, timeFlow: 0, seed: 21, curves: 'normal', hud: true, dash: 'road', transmission: 'automatic' };
const PLACES = { cliffs: 3600, forest: 7900, town: 10000, bridge: 12700, pass: 17800 }; // well inside each, with room to drive
const START = 5200, SPEED = 25, FAST = 64; // 90 and 230 km/h. From START the road turns through 175 degrees in 900 m, down to a 134 m radius

/**
 * kind 'quick': the same road on Low, Medium and High, at 90 and at 230 km/h, a night storm, then each effect switched off in turn.
 * kind 'full': all there is, on the level the player uses: every country and bridge by day and by night, a village, a carnival, storm,
 * mist, busy traffic and every surprise. 'places' is only its first part, the five old countries, to compare with older reports.
 * kind 'lite': on Lite, whatever the player uses, in the four scenes that are heaviest on a weak chip: each thing switched off in turn.
 * kind 'heat': the same lap eight times over. No browser tells a page the temperature, but one fixed piece of work,
 * timed at the start of every lap, takes longer as a hot chip slows itself down, and that is what matters here.
 */
export async function runTest(game, hooks, say, kind = 'quick') {
  const { renderer, scene, quality, post, resize, settings, restore, U } = hooks, gl = renderer.getContext(), mine = { ...settings }, before = { turns: game.road.options.turns, state: game.state, s: game.car.surface.s, lateral: game.car.surface.lateral, hour: game.hour, camera: game.camera, scale: game.dynamicScale, trip: { ...game.stats }, history: game.recorder.seconds.slice(-300), dips: game.recorder.dips.slice(-24) }, runs = [], lines = [], began = performance.now(), device = [];
  const switches = [], missed = [], framed = [], scenes = [];
  /** Change the level and note how long the picture stood still meanwhile. Two frames go by first, so that building the road before it does not count. */
  const detail = async level => { await wait(game, 2, undefined, true); const was = settings.quality, t = performance.now(), seen = []; settings.quality = level; const off = game.on(type => { if (type === 'frame') seen.push(game.frameMs); }); try { const ready = game.applySettings(); game.timeFlow = 0; await ready; const took = performance.now() - t; await new Promise(done => setTimeout(done, 700)); if (was !== level) switches.push(`${was} to ${level} after ${f1(took / 1000)} s, longest pause ${Math.round(Math.max(0, ...seen))} ms`); } finally { off(); } };
  const place = (hour, sky, speed = SPEED, from = START, keep = false) => { game.still = speed === 0; game.goTo(from, 1.95, keep); game.setHour(hour, true); game.setWeather(sky, true); const m = game.car.motion; m.gear = speed > 40 ? 6 : 3; m.vx = Math.sin(m.yaw) * speed; m.vz = Math.cos(m.yaw) * speed; m.speed = speed; };
  // The car is carried along its lane, not driven, so every run covers the same ground and never touches a rail.
  const carry = speed => () => { const m = game.car.motion, q = game.car.surface, f = game.road.at((q.s ?? START) + speed / 60, {}), h = f.heading + ((q.lateral ?? 1.95) - 1.95) * 0.02; m.yaw = h; m.vx = Math.sin(h) * speed; m.vz = Math.cos(h) * speed; m.speed = speed; m.yawRate = m.pathRate = 0; return { throttle: 0.6, brake: 0, steer: 0, handbrake: false, lookBack: false, lookX: 0, lookY: 0 }; };
  // Held in place, not braked: the brake means reverse once a car has stopped.
  const stand = () => { const m = game.car.motion; m.vx = m.vz = m.speed = m.yawRate = m.pathRate = 0; return { throttle: 0, brake: 0, steer: 0, handbrake: true, lookBack: false, lookX: 0, lookY: 0 }; };
  // Timed pictures must not change by themselves: the car is put down at rest and traffic is frozen (`game.still`), or
  // someone pulls up behind and fills the camera half way through. The report says so if the picture changed anyway.
  const seen = { draws: [Infinity, 0], triangles: [Infinity, 0] }, look = () => { for (const k in seen) { const v = Math.round(game[k] / (game.repeat || 1)); seen[k][0] = Math.min(seen[k][0], v); seen[k][1] = Math.max(seen[k][1], v); } };
  const block = async () => { const list = []; await wait(game, 2); await wait(game, 4, () => list.push(game.gpuMs)); return median(list); };
  const drive = async (name, ms, from, to, settle = 2500) => { const list = [], cost = { logic: 0, draw: 0, sound: 0, hud: 0 }, peak = { logic: 0, draw: 0 }; let n = 0; await lasting(game, settle); game.recorder.dips.length = 0; const end = performance.now() + ms; await lasting(game, ms, () => { list.push(game.frameMs); for (const k in cost) cost[k] += game.cost[k]; for (const k in peak) peak[k] = Math.max(peak[k], game.cost[k]); n++; say(from + (to - from) * (1 - (end - performance.now()) / ms), name); }); for (const k in cost) cost[k] /= n; const run = { name, ...digest(list), cost, peak, draws: game.draws, triangles: game.triangles, kmh: Math.round(game.car.motion.speed * 3.6), size: `${post.width}x${post.height}`, dips: game.recorder.dips.map(d => `${d.ms}ms ${d.by}`) }; runs.push(run); return run; };
  /** Stand still and time finished frames, drawn several times over so the chip cannot idle at a low speed. */
  const settleChip = async (least, most) => { const t0 = performance.now(), seen = []; game.repeat = 6; while (performance.now() - t0 < most) { seen.push(await block()); const k = seen.slice(-6); if (performance.now() - t0 > least && k.length === 6 && Math.max(...k) < Math.min(...k) * 1.12) break; } game.repeat = Math.max(2, Math.min(10, Math.round(60 / Math.max(seen.at(-1), 1)))); await wait(game, 10); };
  const hide = names => () => { const saved = []; scene.traverse(o => { let p = o, hit = false; while (p) { if (names.includes(p.name)) { hit = true; break; } p = p.parent; } if (hit && o.isMesh) { saved.push([o, o.layers.mask]); o.layers.mask = 0; } }); return () => saved.forEach(([o, m]) => { o.layers.mask = m; }); };
  const swap = (from, key, value, after) => () => { const old = from[key]; from[key] = value; after?.(); return () => { from[key] = old; after?.(); }; };
  // A chip changes speed as it warms and rests, by more than most of these effects cost. So each one is switched on
  // and off three times and only neighbours are compared; the middle difference is the answer.
  const trial = async off => { const gaps = [], on = []; let left = await block(); look(); for (let i = 0; i < 3; i++) { const back = off(); let ms; try { ms = await block(); } finally { back(); } const right = await block(); look(); gaps.push((left + right) / 2 - ms); on.push(right); left = right; } return { saved: median(gaps), whole: median(on) }; };
  const NOTHING = 'Nothing (size of the error)', TRIALS = [
    ['Smooth edges (MSAA)', swap(quality, 'samples', 0, resize)], ['Corner shading (AO)', swap(post, 'ao', false)], ['Motion blur', swap(quality, 'blur', false)], ['Shadows', swap(renderer.shadowMap, 'autoUpdate', false)], ['Grass', hide(['grass'])], ['Trees and bushes', hide(['vegetation', 'far-trees'])], [NOTHING, () => () => {}],
    ['Sea', hide(['sea', 'far-sea'])], ['Traffic', hide(['traffic'])], ['Your vehicle', hide(['car'])], ['Land', hide(['land'])], ['Three quarters of the pixels', swap(game, 'dynamicScale', 0.866, resize)], ['A quarter of the pixels', swap(game, 'dynamicScale', 0.5, resize)],
  ].filter(t => !game.phone || !t[0].startsWith('Smooth')); // phones have none to switch off
  // For what is a number in a shader and not a thing in the scene. The engine sets these afresh every frame, so this has the last word.
  const zero = (...names) => () => { game.without = () => { for (const n of names) U[n].value = 0; }; return () => { game.without = null; }; };
  const LITE_TRIALS = [
    ['Three quarters of the pixels', swap(game, 'dynamicScale', 0.866, resize)], ['A quarter of the pixels', swap(game, 'dynamicScale', 0.5, resize)], ['Glow', swap(quality, 'mips', 1, resize)], ['Shadows', swap(renderer.shadowMap, 'autoUpdate', false)],
    ['All trees, bushes and grass', hide(['vegetation', 'far-trees'])], ['Far trees', hide(['far-trees'])], ['Grass', hide(['grass'])], [NOTHING, () => () => {}], ['Land', hide(['land'])], ['Road', hide(['road'])], ['Sea', hide(['sea', 'far-sea'])], ['Sky', hide(['sky'])], ['Buildings, rails and posts', hide(['dress', 'dressFine', 'dressOpen', 'rail', 'railPosts', 'poles', 'posts', 'still', 'stillFine', 'boards'])], ['Traffic', hide(['traffic'])], ['Your vehicle', hide(['car'])],
    ['Light of all cars', zero('uHead', 'uTail', 'uLampOn'), 'night'], ['Light of other cars', zero('uLampOn'), 'night'], ['Rain in the air', hide(['rain']), 'storm'], ['Wet ground', zero('uWet'), 'storm'],
  ];
  let watcher = null; try { if (globalThis.PressureObserver) { watcher = new PressureObserver(r => { const v = r.at(-1).state; if (device.at(-1)?.[1] !== v) device.push([Math.round((performance.now() - began) / 1000), v]); }); await watcher.observe('cpu', { sampleInterval: 2000 }); } } catch { watcher = null; } // Chrome only, and only some machines
  let awake = null; try { awake = await navigator.wakeLock?.request('screen'); } catch { awake = null; } // or a phone locks itself half way
  let power = ''; try { const b = await navigator.getBattery?.(); if (b) power = `, battery ${Math.round(b.level * 100)}%${b.charging ? ' charging' : ''}`; } catch { /* not told */ }

  try {
    say(0, 'Setting everything to the same start'); game.testing = true; game.cruise = 0; Object.assign(settings, BENCH, { vehicle: mine.vehicle, paint: mine.paint }); if (mine.vehicle !== BENCH.vehicle) await game.setVehicle(BENCH.vehicle); game.setPaint(BENCH.paint); game.rebuild(BENCH.seed, BENCH.curves, 'classic');
    game.setTraffic(BENCH.traffic); await detail('medium'); game.setState('drive'); game.camera = 0; game.rig.to('chase', 0); game.autopilot = carry(SPEED); const table = [], probes = [];
    if (kind === 'heat') {
      const LAPS = 8, LAP = 27000; say(0.01, 'Warming up'); place(15, 'clear', 0); game.autopilot = stand; await lasting(game, 2000); await settleChip(4000, 9000); const times = game.repeat;
      for (let i = 0; i < LAPS; i++) { place(15, 'clear', 0); game.autopilot = stand; await lasting(game, 1500); game.repeat = times; await wait(game, 4); probes.push(await block()); look(); game.repeat = 0; place(15, 'clear'); game.autopilot = carry(SPEED); await drive(`Lap ${i + 1}`, LAP, 0.02 + 0.96 * i / LAPS, 0.02 + 0.96 * (i + 1) / LAPS); }
      const a = probes[0], z = median(probes.slice(-2)), slower = z / a - 1; lines.push(['Same work, fresh', `${f1(a)} ms`, false], ['Same work, after 4 minutes', `${f1(z)} ms`, slower > 0.15], ['Slowed by heat', slower < 0.05 ? 'not noticeably' : `${Math.round(slower * 100)}%`, slower > 0.15], ['First lap', `${Math.round(runs[0].fps)} fps, ${runs[0].dips.length} stutters`, false], ['Last lap', `${Math.round(runs.at(-1).fps)} fps, ${runs.at(-1).dips.length} stutters`, runs.at(-1).fps < runs[0].fps * 0.93]);
    } else if (kind === 'lite') {
      await detail('lite'); const SCENES = [['Forest, night', PLACES.forest, 22.5, 'clear'], ['Cliffs, night', PLACES.cliffs, 22.5, 'clear'], ['Forest, day', PLACES.forest, 15, 'clear'], ['Forest, storm at night', PLACES.forest, 22.5, 'storm']];
      for (const [i, [name, from, hour, sky]] of SCENES.entries()) {
        const p = k => 0.01 + 0.98 * (i + k) / SCENES.length, list = LITE_TRIALS.filter(t => !t[2] || (t[2] === 'night' && hour > 20) || t[2] === sky);
        // Driving first, whole and with a quarter of the pixels: the real rate, and whether pixels are what holds it back.
        for (const [k, [what, off]] of [['', () => () => {}], [', a quarter of the pixels', swap(game, 'dynamicScale', 0.5, resize)]].entries()) { const back = off(); try { place(hour, sky, SPEED, from); game.autopilot = carry(SPEED); await drive(`${name}${what}`, 4000, p(0.02 + k * 0.12), p(0.12 + k * 0.12), 1500); } finally { back(); } }
        place(hour, sky, 0, from); game.autopilot = stand; await lasting(game, 2000); say(p(0.26), 'Warming up'); await settleChip(3000, 7000); seen.draws = [Infinity, 0]; seen.triangles = [Infinity, 0];
        const whole = await block(), ask = game.askMs, rows = []; for (const [k, [what, off]] of list.entries()) { say(p(0.32 + 0.68 * k / list.length), what === NOTHING ? `${name}: checking the error` : `${name}, without: ${what.toLowerCase()}`); const t = await trial(off); rows.push([what, t.saved, t.whole]); } game.repeat = 0;
        const error = Math.max(0.2, Math.abs(rows.find(r => r[0] === NOTHING)[1])), best = rows.filter(r => r[0] !== NOTHING && !/pixels/.test(r[0])).sort((a, b) => b[1] - a[1]); rows.sort((a, b) => b[1] - a[1]);
        scenes.push({ name, whole, ask, rows, error, draws: [...seen.draws], triangles: [...seen.triangles] }); lines.push([name, `${Math.round(runs.at(-2).fps)} fps, ${Math.round(runs.at(-1).fps)} with a quarter of the pixels`, runs.at(-2).fps < 57], [`${name}, a finished frame`, `${f1(whole)} ms`, whole > 14]); for (const [n, d] of best.slice(0, 3)) lines.push([`Without: ${n.toLowerCase()}`, d <= error ? 'too little to measure' : `saves ${f1(d)} ms`, false]);
      }
    } else if (kind === 'places' || kind === 'full') {
      // Every country by day and by night, on the player's own level, since that is where they saw it slow down. `full` goes on
      // in another world, with everything the coast has: each kind of bridge, a village, a carnival, bad weather and every surprise.
      const t0 = performance.now(), whole = kind === 'full' ? 600e3 : 125e3, at = (more = 0) => Math.min(0.99, (performance.now() - t0 + more) / whole), DAY = ['day', 15, 'clear'], NIGHT = ['night', 22.5, 'clear'], groups = new Map(); await detail(mine.quality);
      const look = async (group, name, from, skies, { ms = 7000, settle = 1800, frame = true, keep = false } = {}) => {
        if (frame) { place(skies[0][1], skies[0][2], 0, from); game.autopilot = stand; await lasting(game, 1500); if (!table.length) { say(0.01, 'Warming up'); await settleChip(4000, 9000); } else game.repeat = 6; await wait(game, 4); const t = await block(); game.repeat = 0; table.push([skies.length === 1 && skies[0][0] !== 'night' ? `${name}, ${skies[0][0]}` : name, t]); }
        for (const [when, hour, sky] of skies) { place(hour, sky, SPEED, from, keep); game.autopilot = carry(SPEED); const run = await drive(when ? `${name}, ${when}` : name, ms, at(settle), at(settle + ms), settle); run.group = group; if (!groups.has(group)) groups.set(group, []); groups.get(group).push(run); }
      };
      for (const [key, from] of Object.entries(PLACES)) await look('Landscapes', NAMES[key], from, [DAY, NIGHT]);
      if (kind === 'full') {
        await look('Weather', 'Forest', PLACES.forest, [['storm at night', 22.5, 'storm']], { ms: 5000 }); await look('Weather', 'Cliffs', PLACES.cliffs, [['mist', 15, 'mist']], { ms: 5000 }); await look('Weather', 'Cliffs', PLACES.cliffs, [['dusk', 18.6, 'clear']], { ms: 5000, frame: false });
        game.setTraffic('busy'); await look('Weather', 'Town', PLACES.town, [['busy traffic', 15, 'clear']], { ms: 5000, frame: false }); game.setTraffic(BENCH.traffic);
        say(at(), 'Building another coast'); game.rebuild(TOUR.seed, TOUR.curves); await wait(game, 5);
        for (const { name, s } of sights(game)) await look(/bridge|causeway|viaduct/i.test(name) ? 'Bridges' : 'Landscapes', name, s, [DAY, NIGHT], { ms: 4500, settle: 1200 });
        const fair = carnival(game); if (fair !== null) await look('Landscapes', 'Carnival', fair, [['night', 22.5, 'clear']], { ms: 7000, settle: 1200 });
        // Each surprise is started out of sight and left to run until the car would be close, then the car is put there.
        game.staging = true; for (const which of KINDS) { const { hour, weather } = skyFor(which), s = stageSurprise({ road: game.road, moments: game.moments, kind: which, v: SPEED }); if (s === null) { missed.push(SURPRISES[which]); continue; } await look('Surprises', SURPRISES[which], s, [['', hour, weather]], { ms: 5000, settle: 700, frame: false, keep: true }); if (!game.moments.now && which !== 'deer') missed.push(`${SURPRISES[which]} (over early)`); } game.staging = false;
        // Races last: everybody else is a whole car with its own engine, tyres and driver, not traffic on rails.
        for (const rivals of [3, 11]) { say(at(), 'Calling the others to the grid'); await game.stageRace({ rivals }); game.setHour(15, true); game.setWeather('clear', true); await lasting(game, 3600); const run = await drive(`Race, ${rivals + 1} cars`, 7000, at(1500), at(8500), 1500); run.group = 'Races'; if (!groups.has('Races')) groups.set('Races', []); groups.get('Races').push(run); } await game.stageRace(null);
      }
      // A screen shows no more than its own rate, so the rate alone hides which place is heavy. The time to finish a frame does not.
      const fine = q => q.fps >= 57 && q.dips.length <= 2, typical = median(table.map(r => r[1])), short = q => `${Math.round(q.fps)} fps, ${q.dips.length} stutter${q.dips.length === 1 ? '' : 's'}`, good = runs.filter(fine).length;
      if (kind === 'full') {
        lines.push(['Smooth', `${good} of ${runs.length} scenes`, good < runs.length]); for (const [g, list] of groups) { const low = Math.min(...list.map(q => q.fps)), n = list.reduce((a, q) => a + q.dips.length, 0); lines.push([g, `${list.filter(fine).length} of ${list.length} smooth, slowest ${Math.round(low)} fps, ${n} stutter${n === 1 ? '' : 's'}`, list.some(q => !fine(q))]); }
        for (const q of runs.filter(q => !fine(q)).sort((a, b) => a.fps - b.fps).slice(0, 6)) lines.push([q.name, short(q), true]); for (const [n, ms] of [...table].sort((a, b) => b[1] - a[1]).slice(0, 3)) lines.push([`${n}, a finished frame`, `${f1(ms)} ms`, ms > 14]); if (missed.length) lines.push(['Did not happen', missed.join(', '), true]);
      } else lines.push(...table.map(([n, ms]) => [`${n}, a finished frame`, `${f1(ms)} ms${ms > typical * 1.15 ? `, ${Math.round((ms / typical - 1) * 100)}% more than usual` : ''}`, ms > 14]), ...runs.map(q => [q.name, short(q), !fine(q)]));
      framed.push(...table.splice(0));
    } else {
      const count = q => [`${Math.round(q.fps)} fps, ${q.dips.length} stutter${q.dips.length === 1 ? '' : 's'}`, q.fps < 57 || q.dips.length > 2];
      for (const [i, [level, name]] of [['lite', 'Lite'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].entries()) {
        const p = i * 0.09; await detail(level);
        for (const [k, [what, speed]] of [['', SPEED], [', fast', FAST]].entries()) { place(15, 'clear', speed); game.autopilot = carry(speed); const run = await drive(`${name}${what}`, 8000, 0.01 + p + k * 0.045, 0.05 + p + k * 0.045, k ? 1500 : 3000); lines.push([`${name}${what}`, ...count(run)]); }
      }
      // What a timed picture cannot see: the last pass to the screen, the page laid over it, and the chip's own pace.
      // So these are measured by driving, on Medium, over the same ground, with the plain run first, in the middle and last.
      await detail('medium'); const bare = on => () => { const page = document.querySelector('.zd'); game.bare = on; page?.toggleAttribute('data-bare', on); return () => { game.bare = false; page?.removeAttribute('data-bare'); }; }, plain = () => () => {};
      for (const [i, [name, off]] of [['plain', plain], ['instruments hidden', bare(true)], [quality.match ? 'canvas at full size' : 'canvas at picture size', swap(quality, 'match', !quality.match, resize)], ['plain again', plain], ['a quarter of the pixels', swap(game, 'dynamicScale', 0.5, resize)], ['shadows still', swap(renderer.shadowMap, 'autoUpdate', false)], ['no trees, grass or traffic', hide(['vegetation', 'far-trees', 'grass', 'traffic'])], ['plain, last', plain]].entries()) {
        const back = off(); try { place(15, 'clear'); game.autopilot = carry(SPEED); const run = await drive(`Medium, ${name}`, 5000, 0.37 + i * 0.028, 0.39 + i * 0.028, 1200); if (name === 'instruments hidden') lines.push(['Instruments hidden', ...count(run)]); } finally { back(); }
      }
      await detail('medium'); place(22.5, 'storm'); game.autopilot = carry(SPEED); await drive('Medium, night storm', 7000, 0.60, 0.64);
      place(15, 'clear', 0); game.autopilot = stand; await lasting(game, 2500); say(0.65, 'Warming up'); await settleChip(6000, 14000); probes.push(await block()); for (const [i, [name, off]] of TRIALS.entries()) { say(0.67 + 0.22 * i / TRIALS.length, name === NOTHING ? 'Checking the error' : `Without: ${name.toLowerCase()}`); const t = await trial(off); table.push([name, t.saved, t.whole]); probes.push(t.whole); }
      // Last, while the phone is hot: the first Medium run once more, then the same with automatic resolution on.
      const say2 = q => `${Math.round(q.fps)} fps, ${q.dips.length} stutter${q.dips.length === 1 ? '' : 's'}`; game.repeat = 0; place(15, 'clear'); game.autopilot = carry(SPEED); const again = await drive('Medium, again', 8000, 0.90, 0.94, 1500);
      game.governor.reset(); game.steps = []; game.governed = true; place(15, 'clear'); say(0.95, 'Automatic'); await lasting(game, 14000); place(15, 'clear'); const auto = await drive('Automatic', 8000, 0.97, 0.99, 1500); auto.name = `Automatic, settled at ${game.dynamicScale.toFixed(2)}`; game.governed = false; game.dynamicScale = 1; resize();
      // Lite and Low ran first, on a cool phone; what matters more is how they do on a hot one.
      for (const [i, [level, name]] of [['low', 'Low, hot'], ['lite', 'Lite, hot']].entries()) { await detail(level); place(15, 'clear'); game.autopilot = carry(SPEED); const run = await drive(name, 7000, 0.98 + i * 0.01, 0.985 + i * 0.01, 1500); lines.push([name, ...count(run)]); } await detail('medium');
      lines.push(['Medium, again', say2(again), again.fps < 57], ['Automatic resolution', `${say2(auto)}`, auto.fps < 57]);
      const error = Math.max(0.2, Math.abs(table.find(t => t[0] === NOTHING)[1])); lines.push(['A finished frame, Medium', `${f1(probes[0])} ms`, probes[0] > 14]); table.sort((a, b) => b[1] / b[2] - a[1] / a[2]); for (const [n, d, w] of table.filter(t => t[0] !== NOTHING && !t[0].startsWith('A quarter')).slice(0, 3)) lines.push([`Without: ${n.toLowerCase()}`, d <= error ? 'too little to measure' : `saves ${f1(d)} ms, ${Math.round(d / w * 100)}%`, false]);
    }
    say(1, 'Done'); const info = gl.getExtension('WEBGL_debug_renderer_info'), change = Object.keys(BENCH).filter(k => mine[k] !== undefined && mine[k] !== BENCH[k] && !['paint', 'hour'].includes(k)).map(k => `${k} ${mine[k]}`), played = before.history.filter(x => x.state === 'drive');
    const text = [`ZenDrive performance report 10, ${kind}${framed.length ? `, on ${mine.quality}` : kind === 'lite' ? ', on lite' : ''}`, new Date().toISOString().slice(0, 16), navigator.userAgent, `screen ${innerWidth}x${innerHeight} at ${devicePixelRatio}, cores ${navigator.hardwareConcurrency ?? '?'}${power}`, `gpu ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}${game.phone ? ', phone' : ''}, samples ${quality.samples}`, `automatic resolution: ${kind !== 'quick' ? 'not tested' : game.steps?.join(', ') || 'changed nothing'}`, `fixed settings: Halcyon, clear, ${framed.length || scenes.length ? '15:00 and 22:30' : '15:00'}, normal traffic, seed 21${kind === 'full' ? ` and ${TOUR.seed}` : ''}, automatic resolution off${kind === 'quick' ? `; fast is ${Math.round(FAST * 3.6)} km/h` : ''}`, '',
      ...runs.flatMap(q => [`${q.name} (${q.kmh} km/h): ${f1(q.fps)} fps, slowest 1% ${f1(q.low)}, worst ${Math.round(q.worst)} ms, late ${f1(q.late * 100)}%, at ${q.size} | script ms: logic ${f1(q.cost.logic)} draw ${f1(q.cost.draw)} sound ${f1(q.cost.sound)} hud ${f1(q.cost.hud)}, worst logic ${f1(q.peak.logic)} draw ${f1(q.peak.draw)} | ${q.draws} draws ${Math.round(q.triangles / 1000)}k triangles`, ...(q.dips.length ? [`  ${q.dips.length} stutters (${q.dips.filter(d => /new road/.test(d)).length} with new road, ${q.dips.filter(d => /new (shader|texture)/.test(d)).length} with shaders or textures, ${q.dips.filter(d => /(logic|draw|hud|sound) \d/.test(d)).length} with slow scripts), worst: ${[...q.dips].sort((a, b) => parseInt(b) - parseInt(a)).slice(0, 10).join('; ')}`] : [])]), '',
      ...scenes.flatMap(q => [`${q.name}, standing still: a finished frame ${f1(q.whole)} ms, of which ${f1(q.ask)} are scripts asking for it | ${q.draws.join(' to ')} draws, ${q.triangles.map(t => Math.round(t / 1000)).join(' to ')}k triangles${q.draws[1] - q.draws[0] > 6 || q.triangles[1] > q.triangles[0] * 1.04 ? ' (IT CHANGED: do not trust the times below)' : ' (steady)'}`, '  saved by switching off, ms (and share of the frame then); what was hidden behind it is drawn instead:', ...q.rows.map(([n, d, w]) => `  ${n}: ${f1(d)} of ${f1(w)} (${Math.round(d / w * 100)}%)`), '']),
      ...(scenes.length ? [] : [framed.length ? `a finished frame, ms: ${framed.map(([n, ms]) => `${n} ${f1(ms)}`).join(', ')}${missed.length ? `\ndid not happen: ${missed.join(', ')}` : ''}` : `same work, ms, in order: ${probes.map(f1).join(' ')}`]), ...(framed.length || scenes.length ? [] : [`the picture while timing: ${seen.draws.join(' to ')} draws, ${seen.triangles.map(t => Math.round(t / 1000)).join(' to ')}k triangles${seen.draws[1] - seen.draws[0] > 6 || seen.triangles[1] > seen.triangles[0] * 1.04 ? ' (IT CHANGED: do not trust the times above and below)' : ' (steady)'}`]), ...(table.length ? ['saved by switching off, ms (and share of the frame then):', ...table.map(([n, d, w]) => `  ${n}: ${f1(d)} of ${f1(w)} (${Math.round(d / w * 100)}%)`)] : []), ...(switches.length ? [`changing level: ${switches.join('; ')}`] : []), ...(device.length ? [`processor pressure: ${device.map(d => `${d[0]}s ${d[1]}`).join(', ')}`] : ['processor pressure: this browser does not say']), '',
      `your own settings: ${change.join(', ') || 'the same'}; resolution scale ${before.scale.toFixed(2)}`, played.length ? `played (fps/worst/scale per 10 s): ${played.filter((_, i) => i % 10 === 0).map(x => `${x.fps}/${x.worst}/${x.scale}`).join(' ')}` : 'played: not yet', `stutters while playing: ${before.dips.map(d => `${d.t}s ${d.ms}ms ${d.by}`).join('; ') || 'none'}`].join('\n');
    return { lines, text, runs, probes };
  } finally { // everything the player had, exactly as it was
    awake?.release?.().catch(() => {}); watcher?.disconnect?.(); game.repeat = 0; game.without = null; game.autopilot = null; await game.stageRace(null); renderer.shadowMap.autoUpdate = true; Object.assign(settings, mine); if (game.vehicle !== mine.vehicle) { settings.vehicle = game.vehicle; await game.setVehicle(mine.vehicle); } Object.assign(settings, mine); game.setPaint(mine.paint); game.rebuild(mine.seed, mine.curves, undefined, before.turns); game.setTraffic(mine.traffic); game.staging = false; await game.applySettings(); game.dynamicScale = before.scale; resize(); game.setWeather(mine.weather, true); game.setHour(before.hour, true); game.camera = before.camera; game.goTo(before.s, before.lateral); Object.assign(game.stats, before.trip); game.testing = game.governed = game.still = game.bare = false; game.recorder.dips.splice(0, Infinity, ...before.dips); restore?.(); if (game.state === 'drive') game.setState('pause');
  }
}
