// Finding out where the time goes, on the device that has the problem.
// The recorder always runs and costs next to nothing. The test drives by itself, then switches one thing off at a time.
// Safari does not report how long the graphics chip takes, so the test reads one pixel back after drawing: that makes
// the page wait until the work is really finished, and the wait is the measurement.
export const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0, pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; }, f1 = x => x.toFixed(1);

/** Summary of a run of frame times: average rate, the slowest 1 %, and how many frames missed their slot. */
export function digest(ms) { const slot = median(ms); return { frames: ms.length, fps: ms.length ? 1000 / mean(ms) : 0, low: ms.length ? 1000 / Math.max(pct(ms, 0.99), 1) : 0, worst: ms.length ? Math.max(...ms) : 0, late: ms.length ? ms.filter(x => x > Math.max(slot * 1.5, 20)).length / ms.length : 0 }; }

/** Keeps the last few seconds frame by frame and the last ten minutes by the second. */
export function createRecorder() {
  const frames = new Float32Array(180), seconds = [], dips = [], sum = { logic: 0, draw: 0, sound: 0, hud: 0 }; let at = 0, filled = 0, bucket = [], since = 0, clock = 0;
  return {
    frames, seconds, dips, get at() { return at; }, get filled() { return filled; }, cost: { logic: 0, draw: 0, sound: 0, hud: 0 }, recent() { return Array.from({ length: filled }, (_, i) => frames[(at - filled + i + 360) % 180]); },
    add(ms, cost, info) {
      frames[at] = ms; at = (at + 1) % 180; filled = Math.min(180, filled + 1); clock += ms; since += ms; bucket.push(ms); for (const k in sum) { sum[k] += cost[k]; this.cost[k] += (cost[k] - this.cost[k]) * 0.08; }
      if (ms > 34 && bucket.length > 3) { const big = Object.entries(cost).sort((a, b) => b[1] - a[1])[0]; dips.push({ t: Math.round(clock / 1000), ms: Math.round(ms), by: big[1] > ms * 0.4 ? `${big[0]} ${Math.round(big[1])} ms` : 'graphics or browser', road: info.built }); if (dips.length > 60) dips.shift(); }
      if (since >= 1000) { const n = bucket.length; seconds.push({ t: Math.round(clock / 1000), fps: Math.round(n * 1000 / since), worst: Math.round(Math.max(...bucket)), scale: info.scale, state: info.state, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / n).toFixed(1)])) }); if (seconds.length > 600) seconds.shift(); bucket = []; since = 0; for (const k in sum) sum[k] = 0; }
    },
  };
}

const wait = (game, count, each) => new Promise((done, fail) => { let n = 0; const off = game.on((type, data) => { if (type === 'state' && data.to !== 'drive') { off(); fail(new Error('stopped')); } else if (type === 'frame') { each?.(); if (++n >= count) { off(); done(); } } }); });
const lasting = async (game, ms, each) => { const end = performance.now() + ms; while (performance.now() < end) await wait(game, 1, each); };

/** The whole test. `hooks` come from the engine; `say(progress, words)` moves the bar. Resolves to { lines, text }. */
export async function runTest(game, hooks, say) {
  const { renderer, scene, quality, post, key, resize, settings } = hooks, gl = renderer.getContext(), before = { s: game.car.surface.s, lateral: game.car.surface.lateral, hour: game.hour, flow: game.timeFlow, scale: game.dynamicScale, camera: game.camera, cruise: game.cruise, history: game.recorder.seconds.slice(-120), dips: game.recorder.dips.slice(-20) }, kept = { ...quality }, runs = {}, lines = [];
  const place = (hour, sky) => { game.goTo(5200, 1.95); game.setHour(hour, true); game.setWeather(sky, true); const m = game.car.motion; m.gear = 3; m.vx = Math.sin(m.yaw) * 25; m.vz = Math.cos(m.yaw) * 25; m.speed = 25; };
  const drive = async (name, ms, from, to) => { const list = [], cost = { logic: 0, draw: 0, sound: 0, hud: 0 }; let n = 0; await lasting(game, 1500); const end = performance.now() + ms; await lasting(game, ms, () => { list.push(game.frameMs); for (const k in cost) cost[k] += game.cost[k]; n++; say(from + (to - from) * (1 - (end - performance.now()) / ms), name); }); for (const k in cost) cost[k] /= n; runs[name] = { ...digest(list), cost, draws: game.draws, triangles: game.triangles }; };
  const hide = names => { const saved = []; scene.traverse(o => { let p = o, hit = false; while (p) { if (names.includes(p.name)) { hit = true; break; } p = p.parent; } if (hit && o.isMesh) { saved.push([o, o.layers.mask]); o.layers.mask = 0; } }); return () => saved.forEach(([o, m]) => { o.layers.mask = m; }); };
  const block = async () => { const list = []; await wait(game, 2); await wait(game, 4, () => list.push(game.gpuMs)); return median(list); };
  // A chip changes speed as it warms and rests, by more than most of these effects cost. So each one is switched on
  // and off three times and only neighbours are compared; the middle difference is the answer. Each frame is drawn
  // several times over, because a chip with time to spare slows down until every setting looks the same.
  const trial = async off => { const gaps = [], on = []; let before2 = await block(); for (let i = 0; i < 3; i++) { const back = off(); let ms; try { ms = await block(); } finally { back(); } const after = await block(); gaps.push((before2 + after) / 2 - ms); on.push(after); before2 = after; } return { saved: median(gaps), whole: median(on) }; };
  const size = (scale, samples) => () => { const old = [game.dynamicScale, quality.samples]; game.dynamicScale = scale; if (samples !== undefined) quality.samples = samples; resize(); return () => { [game.dynamicScale, quality.samples] = old; resize(); }; };
  const TRIALS = [
    ['Nothing (size of the error)', () => () => {}],
    ['Smooth edges (MSAA)', quality.samples && size(1, 0)], ['Corner shading (AO)', post.ao && (() => { post.ao = false; return () => { post.ao = true; }; })], ['Motion blur', quality.blur && (() => { quality.blur = false; return () => { quality.blur = true; }; })],
    ['Shadows', () => { renderer.shadowMap.autoUpdate = false; return () => { renderer.shadowMap.autoUpdate = true; }; }], ['Grass', () => hide(['grass'])], ['Trees and bushes', () => hide(['vegetation', 'far-trees'])], ['Sea', () => hide(['sea', 'far-sea'])], ['Traffic', () => hide(['traffic'])], ['Your vehicle', () => hide(['car'])], ['Land', () => hide(['land'])], ['Half the resolution', size(0.5)],
  ].filter(t => t[1]);
  try {
    game.recorder.dips.length = 0; game.testing = true; game.timeFlow = 0; game.cruise = 0; game.dynamicScale = 1; resize(); game.setState('drive'); game.camera = 0; game.rig.to('chase', 0);
    game.autopilot = () => { const m = game.car.motion, q = game.car.surface, f = game.road.at((q.s ?? 5200) + 10 + m.speed * 0.6, {}), e = Math.atan2(Math.sin(f.heading - m.yaw), Math.cos(f.heading - m.yaw)); return { throttle: Math.max(0, Math.min(1, (25 - m.speed) * 0.5 + 0.2)), brake: 0, steer: Math.max(-1, Math.min(1, -e * 3 - ((q.lateral ?? 1.95) - 1.95) * 0.06)), handbrake: false, lookBack: false, lookX: 0, lookY: 0 }; };
    place(15, 'clear'); await drive('Day, clear', 10000, 0.02, 0.28); place(22.5, 'storm'); await drive('Night, storm', 7000, 0.30, 0.50);
    place(15, 'clear'); await wait(game, 30); game.autopilot = () => ({ throttle: 0, brake: 1, steer: 0, handbrake: false, lookBack: false, lookX: 0, lookY: 0 }); await lasting(game, 2500); // stand still, so every trial draws the same picture
say(0.52, 'Warming up'); game.repeat = 6; { // push hard until the chip has reached full speed and stayed there
      const start = performance.now(), seen = []; while (performance.now() - start < 14000) { seen.push(await block()); const k = seen.slice(-6); if (performance.now() - start > 6000 && k.length === 6 && Math.max(...k) < Math.min(...k) * 1.12) break; }
      game.repeat = Math.max(2, Math.min(10, Math.round(60 / Math.max(seen.at(-1), 1)))); await wait(game, 10);
    }
    const first = await block(), table = [];
    for (const [i, [name, off]] of TRIALS.entries()) { say(0.55 + 0.42 * i / TRIALS.length, i ? `Without: ${name.toLowerCase()}` : 'Checking the error'); const t = await trial(off); table.push([name, t.saved, t.whole]); }
    const last = await block(), times = game.repeat, info = gl.getExtension('WEBGL_debug_renderer_info'), W = post.width, H = post.height; const error = Math.max(0.2, Math.abs(table[0][1])); table.sort((a, b) => b[1] / b[2] - a[1] / a[2]); say(1, 'Done');
    lines.push(['A whole frame, day', `${f1(first)} ms`, first > 16.7]); for (const [n, d, w] of table.filter(t => !t[0].startsWith('Nothing')).slice(0, 5)) lines.push([n, d <= error ? 'too little to measure' : `${f1(d)} ms, ${Math.round(d / w * 100)}%`, d > w * 0.2]);
    const R = ([n, r]) => `${n}: ${f1(r.fps)} fps, slowest 1% ${f1(r.low)}, worst ${Math.round(r.worst)} ms, late ${f1(r.late * 100)}% | script ms: logic ${f1(r.cost.logic)} draw ${f1(r.cost.draw)} sound ${f1(r.cost.sound)} hud ${f1(r.cost.hud)} | ${r.draws} draws ${Math.round(r.triangles / 1000)}k triangles`;
    const H2 = before.history.filter(s => s.state === 'drive'), text = ['ZenDrive performance report 1', new Date().toISOString().slice(0, 16), navigator.userAgent, `screen ${innerWidth}x${innerHeight} at ${devicePixelRatio}, drawing ${W}x${H}, detail ${settings.quality}, samples ${kept.samples}, cores ${navigator.hardwareConcurrency ?? '?'}`, `gpu ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`, `vehicle ${game.vehicle}`, '', ...Object.entries(runs).map(R), '', `finished frame ${f1(first)} ms at the start, ${f1(last)} ms at the end, each drawn ${times} times`, 'saved by switching off, ms (and share of the frame then):', ...table.map(([n, d, w]) => `  ${n}: ${f1(d)} of ${f1(w)} (${Math.round(d / w * 100)}%)`), '', `before the test, resolution scale ${before.scale.toFixed(2)}`, H2.length ? `played (fps/worst/scale per 10 s): ${H2.filter((_, i) => i % 10 === 0).map(s => `${s.fps}/${s.worst}/${s.scale}`).join(' ')}` : 'played: not yet', `dips in the test: ${game.recorder.dips.slice(-25).map(d => `${d.t}s ${d.ms}ms ${d.by}${d.road ? ' +road' : ''}`).join('; ') || 'none'}`, before.dips.length ? `dips before it: ${before.dips.map(d => `${d.t}s ${d.ms}ms ${d.by}${d.road ? ' +road' : ''}`).join('; ')}` : 'dips before it: none'].join('\n');
    return { lines, text, runs, first };
  } finally {
    game.repeat = 0; game.autopilot = null; game.testing = false; Object.assign(quality, kept); renderer.shadowMap.autoUpdate = true; void key; post.ao = kept.ao; game.dynamicScale = before.scale; game.timeFlow = before.flow; game.camera = before.camera; resize(); game.setHour(before.hour, true); game.setWeather(settings.weather, true); game.goTo(before.s, before.lateral); if (game.state === 'drive') game.setState('pause');
  }
}
