// Almost everything you hear is synthesised here: engine, road, wind, surf, birds,
// crickets and a slow generative score that follows the time of day.
import { ENGINE_WORKLET } from './engineWorklet.js';
import { clamp, damp, lerp, smoothstep } from '../sim/noise.js';
import { createRadio } from './radio.js';
import { TACH } from '../sim/car.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/`;
const midi = n => 440 * 2 ** ((n - 69) / 12);
// Four-bar chord cycles (MIDI). Bright by day, open and minor after dark.
const DAY = [[50, 57, 61, 66, 69], [47, 54, 57, 62, 69], [43, 50, 59, 62, 66], [45, 52, 59, 61, 64]], NIGHT = [[42, 49, 57, 61, 64], [38, 50, 57, 61, 66], [45, 52, 56, 59, 64], [40, 52, 56, 59, 66]];
const SCALE = [0, 2, 4, 6, 7, 9, 11];

/**
 * How hard the engine sounds like it is working. Holding a speed takes little throttle, but an engine at high revs is
 * loud whatever the pedal is doing, so revs count as well. Off the gas it still hums as it slows the car.
 */
export function heardLoad(throttle, revs) { const r = clamp((revs - 0.12) / 0.8, 0, 1), fed = smoothstep(0, 0.12, throttle); return clamp(1 - (1 - throttle) ** 2 * (1 - (0.16 + 0.26 * fed) * r), 0, 1); }

/**
 * 1D compliant driveline spring-damper + redline limiter bounce.
 * `x` is the flywheel-to-wheels twist; `v = dx/dt` is the RPM ripple heard as throttle-stomp judder,
 * lift-off shunt, and clutch-engagement ring.
 */
export function createDriveline() { return { x: 0, v: 0, prevClutch: 0, prevGear: 1, lim: 0, limCut: 0 }; }
export function stepDriveline(d, dt, { rpm, redline, throttle, pedal, gear, clutch, speed, reverse, stiff = 1 }) {
  const h = clamp(dt, 0, 0.05);
  if (speed <= 1.5 || reverse || h <= 0) {
    const k = Math.exp(-h * 18); d.x *= k; d.v *= k; d.prevClutch = clutch ? 1 : 0; d.prevGear = gear || 1; d.lim = 0; d.limCut = 0;
    return { rpmScale: 1, thrBoost: 0, limCut: 0 };
  }
  const g = clamp(gear || 1, 1, 6), lashGain = (0.00105 - 0.00010 * (g - 1)) * stiff, wn = (54 + 5.5 * (g - 1)) * (0.9 + 0.1 * stiff);
  const zeta = clamp(0.24 - 0.015 * (g - 1) - 0.03 * (stiff - 1), 0.15, 0.34);
  if (d.prevClutch && !clutch) {
    const up = g >= d.prevGear;
    d.v += (up ? -1 : 1) * (0.042 - 0.004 * (g - 1)) * stiff;
    if (up) d.x = Math.max(d.x, (0.72 * clamp(pedal, 0, 1) + 0.28 * clamp(throttle, 0, 1) - 0.24) * lashGain * 0.75);
  }
  d.prevClutch = clutch ? 1 : 0; if (!clutch) d.prevGear = g;
  const torque = clutch ? 0 : (0.72 * clamp(pedal, 0, 1) + 0.28 * clamp(throttle, 0, 1)) - 0.24, eq = torque * lashGain;
  const sub = 8, sh = h / sub, dead = Math.max(lashGain * 0.25, 1e-5);
  for (let i = 0; i < sub; i++) {
    const k = wn * wn * (0.78 + 0.44 * Math.min(1, Math.abs(d.x) / dead));
    d.v += (-k * (d.x - eq) - 2 * zeta * wn * d.v) * sh; d.x += d.v * sh;
  }
  const osc = clamp(d.v, -0.055, 0.055);
  if (!clutch && throttle > 0.35 && rpm >= redline * 0.978) {
    d.lim += h * 17; const f = d.lim - Math.floor(d.lim);
    d.limCut = f < 0.45 ? 1 : Math.max(0, 1 - (f - 0.45) / 0.25);
  } else { d.lim = 0; d.limCut = Math.max(0, d.limCut - h * 18); }
  return { rpmScale: 1 + osc - 0.024 * d.limCut, thrBoost: clamp(osc * 3.5, -0.22, 0.22), limCut: d.limCut };
}

export function createAudio(settings, onSong = () => {}) {
  const radio = createRadio(onSong); let tuned = false;
  let ctx = null, ready = false, disposed = false, nodes = null; const smooth = { skid: 0, surf: 0.3, off: 0, scrape: 0, wind: 0 }, driveline = createDriveline();
  let nextChord = 0, chordIndex = 0, nextNote = 0, nextGull = 4, nextChirp = 0, noteWalk = 9, lastGear = 1;

  function noiseBuffer(seconds, pink) { const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let p0 = 0, p1 = 0, p2 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (pink) { p0 = 0.99765 * p0 + w * 0.099; p1 = 0.963 * p1 + w * 0.2965; p2 = 0.57 * p2 + w * 1.0527; d[i] = (p0 + p1 + p2 + w * 0.1848) * 0.16; } else d[i] = w; } const n = 4000; for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n); } return b; }
  function reverb(seconds, decay) { const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; l += ((Math.random() * 2 - 1) - l) * (0.6 - 0.5 * t); d[i] = l * (1 - t) ** decay; } } const n = ctx.createConvolver(); n.buffer = b; return n; }
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  function bed(buffer, type, freq, q, to, rate = 1) { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const p = ctx.createStereoPanner(), g = gain(0, to); s.connect(f).connect(p).connect(g); s.start(0, Math.random() * 3); return { s, f, g, p }; }

  // Real recordings, for the cars that have one. Fetched the first time that car makes a sound; until it is here, or if
  // it cannot be had, the synthesised engine plays alone.
  // While developing, `?engine=off` plays the synthesised engine alone.
  const asked = import.meta.env?.DEV ? new URLSearchParams(location.search).get('engine') : null, version = name => (!name || asked === 'off' ? null : name);
  const recordings = new Map(); let lastEngine = null, hush = 0; // hush: the engine steps back for a moment when the car lands
  function record(name) {
    lastEngine = name ?? null; if (!nodes?.engine) return; if (!name) { nodes.engine.port.postMessage(null); return; }
    if (!recordings.has(name)) recordings.set(name, (async () => {
      const get = async type => { const r = await fetch(`${BASE}engines/${name}.${type}`); if (!r.ok) throw new Error(`No recording for ${name}`); return r; };
      const [meta, sound] = await Promise.all([get('json').then(r => r.json()), get('flac').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b))]);
      return { samples: sound.getChannelData(0).slice(), scale: sound.length / meta.length, levels: meta.levels, off: meta.off, idle: meta.idle, gain: meta.gain };
    })());
    recordings.get(name).then(r => { if (!disposed && lastEngine === name) nodes.engine.port.postMessage(r); }, () => { recordings.delete(name); if (lastEngine === name) nodes.engine.port.postMessage(null); });
  }

  /** Browsers only allow sound after a gesture, so this runs on the first one. */
  async function unlock() {
    if (disposed) return; radio.bless(); if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new AudioContext({ latencyHint: 'interactive' }); const master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 3.5; master.attack.value = 0.006; master.release.value = 0.22; const out = gain(0, ctx.destination); master.connect(out);
    const effects = gain(settings.effects, master), world = gain(settings.ambience * 0.65, master), music = gain(settings.music, master), pink = noiseBuffer(6, true), white = noiseBuffer(4, false), room = reverb(4.2, 2.6), wet = gain(0.5, music); room.connect(wet);
    // Rushing air and rubber are felt low down. Two poles at 1.1 kHz plus a shelf
    // keep every noise layer out of the 2-5 kHz range where hiss hurts.
    const soft = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1100; soft.Q.value = 0.4; shelf.type = 'highshelf'; shelf.frequency.value = 1600; shelf.gain.value = -14; soft.connect(shelf).connect(effects);
    const gentle = ctx.createBiquadFilter(); gentle.type = 'highshelf'; gentle.frequency.value = 1500; gentle.gain.value = -13; gentle.connect(world);
    const url = URL.createObjectURL(new Blob([ENGINE_WORKLET], { type: 'text/javascript' })); let engine = null;
    try { await ctx.audioWorklet.addModule(url); if (disposed) return; engine = new AudioWorkletNode(ctx, 'zen-engine', { outputChannelCount: [2], numberOfInputs: 0 }); } catch { engine = null; } finally { URL.revokeObjectURL(url); }
    if (disposed) return;
    const engineGain = gain(0, effects); engine?.connect(engineGain);
    nodes = { out, master, effects, world, music, room, engine, engineGain, white,
      wind: bed(pink, 'lowpass', 300, 0.3, soft), buffet: bed(pink, 'lowpass', 110, 0.5, soft, 0.6), tyre: bed(pink, 'lowpass', 240, 0.4, soft, 0.9), gravel: bed(pink, 'bandpass', 620, 0.5, soft, 1.2), skid: bed(white, 'bandpass', 640, 3.2, soft), skid2: bed(white, 'bandpass', 930, 4.5, soft), scrape: bed(white, 'bandpass', 2700, 3.5, effects, 0.8),
      surf: bed(pink, 'lowpass', 620, 0.3, world, 0.8), wash: bed(white, 'bandpass', 2400, 0.4, world, 0.7), breeze: bed(pink, 'bandpass', 900, 0.4, world, 0.6), rain: bed(pink, 'lowpass', 900, 0.2, gentle, 1.15), drum: bed(pink, 'bandpass', 420, 0.6, world, 1.4), spray: bed(pink, 'lowpass', 760, 0.3, soft, 1.3), pass: bed(pink, 'lowpass', 420, 0.5, soft, 0.9), hum: bed(pink, 'bandpass', 105, 3.5, soft, 0.8) };
    { // A tunnel answers everything the car does. It is only wired in while there is a tunnel: an echo costs a phone's processor even in silence.
      const echo = reverb(1.9, 2.2); for (let c = 0; c < 2; c++) { const d = echo.buffer.getChannelData(c); for (const [ms, a] of [[17 + c * 4, 0.55], [31 - c * 3, 0.42], [52 + c * 5, 0.30]]) d[Math.round(ctx.sampleRate * ms / 1000)] += a; } const mud = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), back = gain(0, master); mud.type = 'highpass'; mud.frequency.value = 90; air.type = 'lowpass'; air.frequency.value = 1500; air.Q.value = 0.3; echo.connect(mud).connect(air).connect(back); nodes.echo = { node: echo, g: back, on: false, rest: 0 }; nodes.bore = bed(pink, 'bandpass', 128, 1.6, soft, 0.7); }
    { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = gain(0, effects), p = ctx.createStereoPanner(); o.type = o2.type = 'sawtooth'; o.frequency.value = 84; o2.frequency.value = 85.3; f.type = 'lowpass'; f.frequency.value = 420; o.connect(f); o2.connect(f); f.connect(p).connect(g); o.start(); o2.start(); nodes.drone = { o, o2, f, g, p }; nodes.roll = bed(pink, 'lowpass', 340, 0.4, effects, 0.7); clack = 0; } // for whatever comes by: see surprises()
    record(lastEngine); nodes.surf.p.pan.value = 0.35; nodes.wash.p.pan.value = 0.45; out.gain.setTargetAtTime(settings.master, ctx.currentTime, 0.5); nextChord = ctx.currentTime + 1.2; nextNote = ctx.currentTime + 6; nodes.radio = gain(0.36, music); radio.connect(ctx, nodes.radio); { const p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), g = gain(0, f); f.type = 'lowpass'; f.frequency.value = 800; f.connect(p); p.connect(world); nodes.fair = { g, f, p, crowd: bed(pink, 'bandpass', 520, 0.7, world, 1.3) }; } ready = true;
  }

  // The carousel's organ: a waltz of its own, sixteen bars, played by oscillators into one place in the world.
  const WALTZ = [[67, 72, 76], [79, 76, 72], [74, 77, 81], [79, 0, 74], [71, 74, 79], [77, 74, 71], [72, 76, 79], [76, 0, 72], [81, 79, 77], [76, 77, 81], [79, 76, 72], [76, 0, 67], [74, 76, 77], [79, 77, 74], [72, 76, 72], [72, 0, 0]], BASS = [48, 48, 53, 53, 55, 55, 48, 48, 53, 53, 48, 48, 55, 55, 48, 48], BEAT = 0.355; let organAt = 0, organStep = 0;
  function pipe(n, t, length, level, type) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = midi(n) * (1 + (n % 3 - 1) * 0.0015); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.018); g.gain.setValueAtTime(level, t + length * 0.7); g.gain.linearRampToValueAtTime(0, t + length); o.connect(g).connect(nodes.fair.g); o.start(t); o.stop(t + length + 0.02); }
  function fairground(t, game, quiet) {
    const s = game.places?.state, F = nodes.fair, d = s?.near ?? 1e9, close = 1 / (1 + (d / 60) ** 2), set = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k); let pan = 0; if (d < 900) { const e = game.camera3.matrixWorld.elements, dx = game.places.middle.x - s.x, dz = game.places.middle.z - s.z, l = Math.hypot(dx, dz) || 1; pan = clamp((dx * e[0] + dz * e[2]) / l, -1, 1) * Math.min(1, d / 60) * 0.7; }
    set(F.g.gain, quiet * (d < 900 ? 1.75 * close + 0.05 * smoothstep(900, 300, d) : 0)); set(F.f.frequency, 500 + 2600 * Math.sqrt(close)); set(F.p.pan, pan); set(F.crowd.g.gain, quiet * 0.55 * smoothstep(110, 25, d)); set(nodes.radio.gain, 0.36 * (1 - 0.88 * smoothstep(190, 70, d)));
    if (d > 900 || !quiet) { organAt = 0; return; } if (organAt < t) organAt = t + 0.05;
    while (organAt < t + 0.25) { const bar = Math.floor(organStep / 3) % 16, k = organStep % 3, n = WALTZ[bar][k], root = BASS[bar]; if (n) { pipe(n, organAt, BEAT * 0.92, 0.075, 'square'); pipe(n + 12, organAt, BEAT * 0.6, 0.035, 'triangle'); } if (k === 0) pipe(root - 12, organAt, BEAT * 0.8, 0.16, 'triangle'); else for (const q of [4, 7]) pipe(root + q + (bar === 4 || bar === 5 || bar === 12 || bar === 13 ? 0 : 0), organAt, BEAT * 0.42, 0.045, 'triangle'); organStep++; organAt += BEAT; }
  }
  /** A shell going up or bursting `d` metres away. Sound takes its time: three seconds for a kilometre. */
  function shell(kind, d, big) {
    if (!ready || d > 3200) return; const late = d / 343, k = clamp(260 / (d + 60), 0.03, 1.1) * settings.effects;
    setTimeout(() => { if (disposed || ctx.state !== 'running') return; if (kind === 'launch') { thump(k * 0.22, 85, 0.16, 0.5); return; } thump(k * (big ? 0.85 : 0.55), big ? 44 : 62, big ? 0.75 : 0.42, 0.7); setTimeout(() => ready && thump(k * 0.14, 50, 0.9, 0.9), 210 + d * 0.12);
      if (big) for (let i = 0; i < 16; i++) setTimeout(() => ready && ctx.state === 'running' && thump(k * 0.05 * (1 - i / 18), 95 + Math.random() * 60, 0.05, 1.4), 520 + i * 70 + Math.random() * 60); }, late * 1000);
  }

  function voice(freq, t, length, level, kind) {
    const g = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.7; g.connect(p); p.connect(nodes.music); const send = ctx.createGain(); send.gain.value = kind === 'key' ? 0.9 : 0.55; p.connect(send).connect(nodes.room);
    const stop = t + length + 0.2, osc = (type, f, detune, a) => { const o = ctx.createOscillator(), k = ctx.createGain(); o.type = type; o.frequency.value = f; o.detune.value = detune; k.gain.value = a; o.connect(k); o.start(t); o.stop(stop); return [o, k]; };
    if (kind === 'pad') { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(900, t + length * 0.45); f.frequency.linearRampToValueAtTime(240, t + length); f.connect(g); for (const [a, b, c] of [['sawtooth', -7, 0.24], ['sawtooth', 6, 0.24], ['triangle', 0, 0.5]]) osc(a, freq, b, c)[1].connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + length * 0.35); g.gain.linearRampToValueAtTime(0, t + length); }
    else { // felt piano: sines with fast-dying partials and a soft hammer
      for (const [m, a, d] of [[1, 1, 1], [2.001, 0.34, 0.55], [3.004, 0.12, 0.3], [4.01, 0.05, 0.2]]) { const [, k] = osc('sine', freq * m, 0, 0); k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(a, t + 0.012); k.gain.exponentialRampToValueAtTime(0.0008, t + length * d); k.connect(g); } g.gain.value = level; }
    setTimeout(() => { g.disconnect(); p.disconnect(); send.disconnect(); }, (stop - ctx.currentTime + 1) * 1000);
  }
  function score(t, night, intensity) {
    if (settings.music <= 0.001) { nextChord = Math.max(nextChord, t); nextNote = Math.max(nextNote, t + 1); return; }
    const set = night > 0.5 ? NIGHT : DAY; if (t > nextChord - 0.3) { const chord = set[chordIndex++ % 4], at = Math.max(nextChord, t + 0.02); chord.forEach((n, i) => voice(midi(n), at + i * 0.09, 11.4, i ? 0.028 : 0.05, 'pad')); nextChord = at + 8.4; }
    if (t > nextNote - 0.1) { const root = 74, phrase = 1 + Math.floor(Math.random() * 3); let at = Math.max(nextNote, t + 0.03); for (let i = 0; i < phrase; i++) { noteWalk = clamp(noteWalk + Math.round((Math.random() - 0.5) * 5), 2, 15); const n = root - 12 + SCALE[noteWalk % 7] + 12 * Math.floor(noteWalk / 7) - (night > 0.5 ? 5 : 0); voice(midi(n), at, 4.2, 0.075 * (0.6 + Math.random() * 0.5), 'key'); at += [0.525, 1.05, 1.575][Math.floor(Math.random() * 3)]; } nextNote = at + lerp(3.6, 1.3, intensity) + Math.random() * 3; }
  }
  function gull(t) { const cries = 2 + Math.floor(Math.random() * 3), pan = Math.random() * 0.8, level = 0.012 + Math.random() * 0.02; for (let i = 0; i < cries; i++) { const at = t + i * (0.34 + Math.random() * 0.1), o = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = 'triangle'; m.frequency.value = 38; mg.gain.value = 110; m.connect(mg).connect(o.frequency); o.frequency.setValueAtTime(1100, at); o.frequency.linearRampToValueAtTime(1720, at + 0.07); o.frequency.exponentialRampToValueAtTime(920, at + 0.3); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0002, at + 0.32); p.pan.value = pan; o.connect(g).connect(p).connect(nodes.world); g.connect(nodes.room); o.start(at); m.start(at); o.stop(at + 0.4); m.stop(at + 0.4); } }
  function chirp(t, level) { const pan = Math.random() * 1.6 - 1, f = 4100 + Math.random() * 500; for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), at = t + i * 0.055; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + 0.012); g.gain.linearRampToValueAtTime(0, at + 0.04); p.pan.value = pan; o.connect(g).connect(p).connect(nodes.world); o.start(at); o.stop(at + 0.06); } }
  function thump(level, freq = 70, time = 0.18, noise = 0.5) { if (!ready) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(freq * 1.8, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + time); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + time); o.connect(g).connect(nodes.effects); o.start(t); o.stop(t + time + 0.02); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), k = ctx.createGain(); s.buffer = nodes.white; f.type = 'lowpass'; f.frequency.value = freq * 22; k.gain.setValueAtTime(level * noise, t); k.gain.exponentialRampToValueAtTime(0.0005, t + time * 0.6); s.connect(f).connect(k).connect(nodes.effects); s.start(t, Math.random() * 2, time); }

  /** What is heard of a surprise while it lasts: a rumble, a drone, wheels over rail joints. Nothing above about 900 Hz. */
  let clack = 0, bells = 0; const LOUD = { train: [0.95, 330, 0, 84, 260], plane: [0.10, 300, 0.30, 92, 420], jets: [0.85, 520, 0.05, 120, 900], burner: [0.55, 700, 0, 60, 60], ship: [0.16, 130, 0.10, 41, 200], motor: [0.10, 210, 0.16, 56, 260], heli: [0.42, 150, 0.16, 36, 240], hum: [0, 100, 0.20, 62, 300] };
  function surprises(dt, game, m, quiet) {
    const now = game.moments?.now, q = now?.sound, L = LOUD[q?.kind], t = ctx.currentTime, set = (p, v, k = 0.12) => p.setTargetAtTime(v, t, k); if (!L || !q.at || q.at.y < -200) { set(nodes.roll.g.gain, 0, 0.4); set(nodes.drone.g.gain, 0, 0.4); return; }
    const dx = q.at.x - m.x, dz = q.at.z - m.z, d = Math.hypot(dx, dz, q.at.y - m.y), near = 1 / (1 + (d / (q.kind === 'ship' ? 190 : q.kind === 'jets' ? 230 : q.kind === 'motor' || q.kind === 'heli' ? 90 : 62)) ** 1.7), pan = clamp(-Math.sin(Math.atan2(dx, dz) - m.yaw), -0.8, 0.8) * Math.min(1, d / 25), on = quiet * near * (q.kind === 'burner' ? q.at.y > -200 && now.parts[2].s > 0.4 ? 1 : 0 : 1) * (q.at.under ? 0.4 : 1);
    set(nodes.roll.g.gain, L[0] * on * 0.6); set(nodes.roll.f.frequency, L[1]); set(nodes.roll.p.pan, pan); set(nodes.drone.g.gain, L[2] * on * 0.5); set(nodes.drone.f.frequency, L[4]); set(nodes.drone.p.pan, pan); const last = q.d ?? d, shift = clamp(1 - (d - last) / Math.max(dt, 0.008) / 343, 0.8, 1.25); q.d = d; q.bend = damp(q.bend ?? 1, shift, 4, dt); set(nodes.drone.o.frequency, L[3] * q.bend); set(nodes.drone.o2.frequency, L[3] * 1.016 * q.bend);
    if (q.kind === 'train') { clack -= dt * (now.v?.() ?? 20); if (clack < 0 && on > 0.08) { clack = 19.2; for (const w of [0, 0.075]) setTimeout(() => thump(0.20 * on * settings.effects, 105, 0.07, 1.1), w * 1000 + Math.random() * 6); } }
  }
  // Real recordings for the stops, fetched when one comes near. Until one is here, or if it cannot be had, the made-up sound plays.
  const TAPES = { sheep: ['sheep-a', 'sheep-b', 'sheep-c', 'sheep-d', 'sheep-e'], foghorn: ['foghorn', 'shiphorn'], hydrophone: ['whale-a', 'whale-b', 'whale-c', 'whale-d', 'whale-e', 'whale-f', 'under', 'seal'], campfire: ['fire'], gulls: ['gull'] }, tapes = new Map(); let hearth = null;
  function fetchTapes(kind) { for (const n of TAPES[kind] ?? []) if (!tapes.has(n)) { tapes.set(n, null); fetch(`${BASE}sounds/${n}.mp3`).then(q => { if (!q.ok) throw new Error(n); return q.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)).then(b => { tapes.set(n, b); }, () => { tapes.delete(n); }); } }
  /** Play one. from, long: a part of it. Returns false if it is not there. */
  function tape(name, t, { level = 0.6, rate = 1, pan = 0, from = 0, long, loop = false, dark = 0 } = {}) {
    const b = tapes.get(name); if (!b) return false; const o = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.buffer = b; o.playbackRate.value = rate; o.loop = loop; p.pan.value = clamp(pan, -0.8, 0.8); g.gain.setValueAtTime(loop ? 0 : level, t); if (loop) g.gain.linearRampToValueAtTime(level, t + 1.5); if (long) { g.gain.setValueAtTime(level, t + long - 0.25); g.gain.linearRampToValueAtTime(0, t + long); }
    let last = o; if (dark) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dark; o.connect(f); last = f; } last.connect(g).connect(p).connect(nodes.effects); o.start(t, from); if (long) o.stop(t + long); return loop ? { o, g } : true;
  }
  /** How much of the radio and of the wind and waves is left at a stop: what one came for has to be heard. */
  const HUSH = { sheep: [0, 0.22], hydrophone: [0, 0.35], foghorn: [0, 0.25], bell: [0, 0.3], hide: [0, 0.5], gulls: [0.2, 0.45], campfire: [0.3, 0.35], spring: [0.35, 0.4], stones: [0.35, 0.45], lantern: [0.6, 0.6], kite: [0.6, 0.8], rainbarn: [0.35, 1] };
  /** One soft note that may glide, and one breath of filtered noise: the small sounds of the stops are made of these. */
  function note(t, f0, f1, len, level, pan = 0, type = 'sine', attack = 0.01) { const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0003, t + len); o.connect(g).connect(p).connect(nodes.effects); o.start(t); o.stop(t + len + 0.05); }
  function breath(t, f, len, level, pan = 0, q = 0.8, attack = 0.02) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = nodes.white; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0003, t + len); s.connect(b).connect(g).connect(p).connect(nodes.effects); s.start(t, Math.random()); s.stop(t + len + 0.05); }
  const SMALL = {
    foghorn: (t, p) => tape('foghorn', t, { level: 1, pan: p * 0.4 }) || blow([73.4, 110, 146.8], 3.4, 0.4, 330, p),
    click: (t, p) => breath(t, 1500, 0.05, 0.16, p, 2, 0.002), creak: (t, p) => { note(t, 190, 260, 0.3, 0.035, p, 'sawtooth', 0.05); note(t + 0.25, 240, 170, 0.35, 0.03, p, 'sawtooth', 0.05); }, rustle: (t, p) => { for (let i = 0; i < 4; i++) breath(t + i * 0.07, 1300 + 200 * i, 0.12, 0.10, p, 0.7); },
    whale: (t, p) => tape(`whale-${'abcdef'[Math.floor(Math.random() * 6)]}`, t, { level: 1.5, pan: p, rate: 1 + Math.random() * 0.25 }), seal: (t, p) => tape('seal', t, { level: 0.9, pan: -p }),
    sizzle: (t, p) => breath(t, 1900, 1.5, 0.07, p, 0.6, 0.15), bellhop: (t, p) => { note(t, 1320, 1310, 0.9, 0.06, p); note(t, 1980, 1970, 0.5, 0.02, p); }, crackle: (t, p, k, n) => { for (let i = 0; i < (n ? 2 : 9); i++) breath(t + Math.random() * 0.5, 900 + Math.random() * 900, 0.05, 0.10, p, 1.5, 0.002); }, hum: (t, p) => { note(t, 88, 96, 8.4, 0.05, p, 'triangle', 0.6); breath(t, 520, 8.4, 0.05, p, 0.6, 0.6); }, brush: (t, p) => breath(t, 700, 0.7, 0.12, p, 0.6, 0.25),
    thunder: (t, p) => { breath(t, 90, 3.4, 0.5, p, 0.5, 0.2); }, purr: (t, p) => { for (let i = 0; i < 26; i++) note(t + i * 0.045 + Math.floor(i / 13) * 0.25, 74, 62, 0.05, 0.10, p, 'triangle', 0.008); }, whoosh: (t, p) => breath(t, 620, 0.6, 0.13, p, 0.7, 0.2), flap: (t, p) => { for (let i = 0; i < 4; i++) breath(t + i * 0.09, 420, 0.08, 0.14, p, 0.8, 0.01); }, puff: (t, p) => breath(t, 900, 0.5, 0.10, p, 0.5, 0.12),
    plop: (t, p, k, n = 1) => { const f = 300 * 2 ** (Math.min(n, 14) / 12); note(t, f, f * 2.1, 0.13, 0.13, p, 'sine', 0.005); breath(t, 1100, 0.12, 0.05, p, 0.8, 0.005); }, bigbell: (t, p, k, n = 0) => { const v = 0.32 * 0.55 ** n, f = 196; for (const [q, a, l] of [[0.5, 0.7, 5.5], [1, 1, 4.2], [1.2, 0.5, 3], [1.5, 0.3, 2.2], [2, 0.3, 1.7]]) note(t, f * q, f * q * 0.998, l, v * a, p * 1.4 > 0.9 ? 0.9 : p, 'sine', n ? 0.06 : 0.008); },
    gull: (t, p) => { if (!tape('gull', t, { level: 0.8, dark: 3200, pan: p, from: [2.0, 7.0, 5.5, 8.5][Math.floor(Math.random() * 4)], long: 1.6 + Math.random(), rate: 0.94 + Math.random() * 0.14 })) gull(t + 0.02); }, baa: (t, p, k, n = 0) => { if (!tape(TAPES.sheep[n % 5], t, { level: 0.7, pan: p * 1.6, rate: 0.86 + 0.36 * ((n * 7) % 17) / 17 })) fetchTapes('sheep'); }, shiphorn: (t, p, k, n = 1) => tape('shiphorn', t, { level: 0.5 + 0.09 * Math.min(n, 5), pan: p, rate: 0.9, dark: 700 + 260 * Math.min(n, 5) }) || blow([55, 82.4].map(f => f * (n > 4 ? 1.12 : 1)), 2.6, 0.10 + 0.015 * Math.min(n, 5), 260, p),
  };
  /** A long low note or chord with a soft start: horns. */
  function blow(notes, length, level, cut, pan = 0) { const t = ctx.currentTime + 0.02, f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = cut; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.14); g.gain.setValueAtTime(level, t + length); g.gain.exponentialRampToValueAtTime(0.0004, t + length + 0.9); f.connect(g).connect(p).connect(nodes.effects); g.connect(nodes.room); for (const n of notes) for (const e of [1, 1.004]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = n * e; o.connect(f); o.start(t); o.stop(t + length + 1); } }

  // In a race the nearest of the others is heard as well: the same engine at its own revs, from where it is, higher as it
  // comes and lower as it goes.
  let other = null; const heard = {};
  function rival(t, game, on) {
    const r = game.race?.rules, me = game.car.motion; if (!r || !nodes.engine) { if (other) { other.g.gain.setTargetAtTime(0, t, 0.1); other.name = undefined; } return false; }
    if (!other) { const n = new AudioWorkletNode(ctx, 'zen-engine', { outputChannelCount: [2], numberOfInputs: 0 }), p = ctx.createStereoPanner(), g = gain(0, nodes.effects); n.connect(p).connect(g); other = { n, p, g, name: undefined }; }
    let best = null, d = 1e9; for (const e of r.field) { if (e.player) continue; const k = Math.hypot(e.car.motion.x - me.x, e.car.motion.z - me.z); if (k < d) { d = k; best = e; } } if (!best) return false;
    const e = best.car.spec.engine, m = best.car.motion, name = version(e.recording); if (other.name !== name) { other.name = name; const now = name && recordings.get(name); if (now) now.then(x => { if (!disposed && other.name === name) other.n.port.postMessage(x); }, () => {}); else if (name) other.name = undefined; else other.n.port.postMessage(null); }
    const set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), q = other.n.parameters, dx = m.x - me.x, dz = m.z - me.z, away = (dx * (m.vx - me.vx) + dz * (m.vz - me.vz)) / Math.max(d, 3); set(q.get('rpm'), clamp(m.rpm, 700, TACH.redlineRPM * 1.1) * e.rev * clamp(1 - away / 340, 0.8, 1.25), 0.03); for (const k of ['cyl', 'size', 'rough', 'whine']) set(q.get(k), e[k], 0.001); set(q.get('load'), heardLoad(m.throttle, m.rpm / TACH.redlineRPM), 0.04); set(q.get('thr'), m.throttle, 0.04); set(q.get('cabin'), 0.25);
    heard.pan = clamp(-Math.sin(Math.atan2(dx, dz) - me.yaw) * smoothstep(1, 8, d), -0.75, 0.75); set(other.p.pan, heard.pan, 0.08); set(other.g.gain, on ? (0.30 + 0.14 * m.throttle) / (1 + (d / 11) ** 2) : 0, 0.08); return true;
  }
  const LOUDLY = [1, 1];
  function update(dt, game, rig, U) {
    if (!ready || ctx.state !== 'running') return; const t = ctx.currentTime, m = game.car.motion, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), v = m.speed, fast = clamp(v / 66, 0, 1), inside = rig.mode === 'cockpit' ? 1 : 0, active = game.state === 'drive' || game.state === 'result', still = game.state === 'pause' || game.state === 'photo', night = U.uNight.value;
    rival(t, game, active);
    if (nodes.engine) {
      const p = nodes.engine.parameters, e = game.car.spec.engine, take = version(e.recording); if (take !== lastEngine) record(take);
      const stiff = clamp(0.55 + (game.car.spec.handling.launch / 14) * 0.65, 0.6, 1.25);
      const dl = stepDriveline(driveline, active ? dt : 0, { rpm: m.rpm, redline: TACH.redlineRPM, throttle: m.throttle, pedal: game.car.input?.throttle ?? m.throttle, gear: m.gear, clutch: m.clutch, speed: active ? m.speed : 0, reverse: m.reverse, stiff });
      const baseLoad = active ? m.clutch ? 0.12 : heardLoad(m.throttle, m.rpm / TACH.redlineRPM) : 0;
      const effLoad = clamp(baseLoad * (1 - 0.65 * dl.limCut) + dl.thrBoost * 0.35, 0, 1);
      const effThr = active ? (m.clutch ? 0.08 : clamp(m.throttle * (1 - 0.85 * dl.limCut) + dl.thrBoost, 0, 1)) : 0;
      set(p.get('rpm'), clamp(m.rpm * dl.rpmScale, 700, TACH.redlineRPM * 1.12) * e.rev, 0.005); set(p.get('cyl'), e.cyl, 0.001); set(p.get('size'), e.size, 0.001); set(p.get('rough'), e.rough); set(p.get('whine'), e.whine); set(p.get('load'), effLoad, 0.015); set(p.get('thr'), effThr, 0.012); set(p.get('cabin'), inside, 0.2); set(nodes.engineGain.gain, active ? (0.68 + 0.28 * m.throttle) * (1 - hush) : still ? 0 : 0.0, hush ? 0.015 : active ? 0.08 : 0.5);
    }
    if (active && m.gear !== lastGear) { lastGear = m.gear; if (v > 2) thump(0.06 * settings.effects, 95, 0.07, 0.8); }
    hush = Math.max(0, hush - dt * 1.8); const touch = m.grounded ? 1 : 0, under = game.car.surface, dusty = under.soil?.dust ?? 1; // stones rattle, grass only swishes
    const quiet = still ? 0 : 1, parked = game.parkedAt ?? game.viewing, spot = parked === null || parked === undefined ? null : game.overlooks.plan(parked), hushed = (game.state === 'stop' && HUSH[game.play?.kind]) || LOUDLY; if (spot) fetchTapes(spot); { const kind = game.state === 'stop' ? game.play?.kind : null, bed = { campfire: 'fire', hydrophone: 'under' }[kind]; if (bed && !hearth) hearth = tape(bed, t, { level: 0.55, loop: true }) || null; else if (!bed && hearth) { const h = hearth; hearth = null; h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0, t, 0.3); h.o.stop(t + 2); } if (hearth && kind === 'hydrophone') set(hearth.g.gain, 0.9 * Math.min(1, (game.play.gauge ?? 0) * 3), 0.25); } /* under water: heard as far as the microphone is down */ fairground(t, game, active ? 1 : 0); smooth.skid = damp(smooth.skid, smoothstep(0.92, 1.7, m.skid) * smoothstep(3, 9, v) * (game.car.surface.offroad ? 0.15 : 1), 14, dt); smooth.off = damp(smooth.off, under.gravel ? 1 : under.dirt ?? (under.offroad ? 1 : 0), 9, dt); smooth.scrape = damp(smooth.scrape, game.car.scrape, 16, dt);
    // In a tunnel the car comes back off the walls, and the world outside goes quiet.
    const deep = game.deep ?? 0, E = nodes.echo; if (deep > 0.01) E.rest = t + 2.4; if (E.on !== t < E.rest) { E.on = !E.on; if (E.on) nodes.effects.connect(E.node); else nodes.effects.disconnect(E.node); } set(E.g.gain, quiet * deep * 1.25, 0.12); set(nodes.world.gain, settings.ambience * 0.65 * (1 - 0.94 * deep) * hushed[1] * (game.play?.kind === 'hydrophone' ? 1 - 0.94 * (game.play.gauge ?? 0) : 1), 0.35); set(nodes.bore.g.gain, quiet * deep * (0.10 + 0.55 * fast), 0.2); set(nodes.bore.f.frequency, 105 + 70 * fast, 0.2);
    const gust = 0.82 + 0.18 * Math.sin(t * 0.9 + Math.sin(t * 0.37) * 3);
    set(nodes.wind.g.gain, quiet * gust * fast ** 1.6 * (inside ? 0.26 : 0.42), 0.25); set(nodes.wind.f.frequency, 240 + fast * 330 * gust, 0.25); set(nodes.buffet.g.gain, quiet * fast ** 1.7 * (inside ? 0.7 : 0.45), 0.2); set(nodes.tyre.g.gain, quiet * touch * Math.min(1, v / 26) * 0.34 * (1 - smooth.off * 0.7) * (inside ? 1.25 : 1)); set(nodes.tyre.f.frequency, 170 + fast * 190); set(nodes.gravel.g.gain, quiet * touch * smooth.off * Math.min(1, v / 12) * (under.gravel ? 0.75 : 0.42 + 0.33 * dusty)); set(nodes.gravel.f.frequency, (under.gravel ? 480 : 300 + 180 * dusty) + fast * 420, 0.15);
    set(nodes.skid.g.gain, quiet * smooth.skid * 0.42, 0.06); set(nodes.skid2.g.gain, quiet * smooth.skid * 0.16, 0.06); set(nodes.skid.f.frequency, 600 + fast * 160 + Math.sin(t * 9) * 18); set(nodes.skid2.f.frequency, 880 + fast * 200 + Math.sin(t * 7) * 22); set(nodes.scrape.g.gain, quiet * smooth.scrape * 0.5, 0.02);
    // Surf swells in sets, and gets louder as the cliff edge comes nearer.
    const swell = 0.55 + 0.45 * Math.sin(t * 0.52 + Math.sin(t * 0.13) * 2), away = inside ? 0.55 : 1, near = 1 - clamp((game.shore ?? 40) / 170, 0, 0.8); set(nodes.surf.g.gain, away * near * (0.20 + 0.42 * swell) * (1 - fast * 0.55), 0.3); set(nodes.wash.g.gain, away * near * 0.05 * smoothstep(0.55, 1, swell) * (1 - fast * 0.7), 0.4); set(nodes.breeze.g.gain, 0.10 + 0.05 * Math.sin(t * 0.21), 0.5); const side = Math.cos(rig.mode === 'chase' ? 0 : 0) * 0.35; set(nodes.surf.p.pan, side, 0.3);
    // Rain stays below the band that hurts; under a roof it drums instead of hissing.
    const wx = game.weather, r = wx ? wx.rain : 0; set(nodes.rain.g.gain, r * (inside ? 0.20 : 0.55), 0.4); set(nodes.rain.f.frequency, inside ? 520 : 820 + 200 * r, 0.4); set(nodes.drum.g.gain, r * (inside ? 0.85 : 0.12), 0.4); set(nodes.spray.g.gain, quiet * (wx ? wx.wet : 0) * (1 - deep) * Math.min(1, v / 30) * 0.24, 0.2);
    surprises(dt, game, m, quiet);
    let close = null, best = 60; if (!still) for (const c of game.nearby ?? game.traffic?.cars ?? []) { const d = Math.hypot(c.x - m.x, c.z - m.z); if (d < best) { best = d; close = c; } } const by = close ? (1 - best / 60) ** 2.2 : 0, rel = close ? Math.abs(close.v * close.dir - v) : 0; set(nodes.pass.g.gain, by * Math.min(1, rel / 38) * 0.95, 0.05); set(nodes.pass.f.frequency, 260 + rel * 9, 0.08); set(nodes.hum.g.gain, by * 0.9, 0.08); if (close) { const a = Math.atan2(close.x - m.x, close.z - m.z) - m.yaw; set(nodes.pass.p.pan, clamp(-Math.sin(a), -0.85, 0.85), 0.06); set(nodes.hum.p.pan, clamp(-Math.sin(a), -0.7, 0.7), 0.06); }
    if (t > nextGull) { nextGull = t + 7 + Math.random() * 16; if (night < 0.2 && r < 0.1 && deep < 0.1) gull(t + 0.05); } if (t > nextChirp) { nextChirp = t + 0.22 + Math.random() * 0.5; if (night > 0.4 && r < 0.1 && deep < 0.1) chirp(t + 0.02, 0.010 * night * (1 - fast * 0.8)); }
    // Songs from the first drive on, or from the first press of N; the game's own quiet music before that, by choice, or if no song will play.
    if (game.state !== 'menu') tuned = true; const songs = tuned && settings.tunes === 'songs' && settings.music > 0.001 && radio.working; radio.update(dt, songs, night); if (songs) { nextChord = Math.max(nextChord, t + 0.5); nextNote = Math.max(nextNote, t + 2); } else score(t, night, fast);
    set(nodes.music.gain, settings.music * (still ? 0.75 : 1) * hushed[0], hushed[0] < 1 ? 0.7 : 0.9);
  }
  return {
    unlock, update, get running() { return ready && ctx.state === 'running'; }, shell, landing: v => { if (!ready) return; const k = Math.min(0.75, 0.10 + v * 0.11) * settings.effects; thump(k, 58, 0.26, 0.5); thump(k * 0.8, 125, 0.13, 1.2); hush = Math.min(0.25, v * 0.05); }, // the weight, and the knock of the suspension, which is the part a phone can play
     impact: s => thump(clamp(s / 8, 0.15, 0.9), 64, 0.26, 0.9),
    tick(kind) { if (!ready) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(kind === 'go' ? 523 : 784, t); if (kind === 'go') o.frequency.setValueAtTime(784, t + 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + (kind === 'go' ? 0.4 : 0.09)); o.connect(g).connect(nodes.master); o.start(t); o.stop(t + 0.45); },
    ignite() { if (!ready) return; for (let i = 0; i < 5; i++) setTimeout(() => thump(0.10, 88, 0.09, 1), i * 95); },
    thunder({ delay, power }) { if (!ready) return; const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nodes.white; s.playbackRate.value = 0.35; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(90 + 320 * power, t); f.frequency.exponentialRampToValueAtTime(55, t + 4.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * power, t + 0.05 + (1 - power) * 0.5); for (let i = 1; i < 6; i++) g.gain.linearRampToValueAtTime(power * (0.65 - i * 0.1) * (0.5 + Math.random() * 0.8), t + i * 0.42); g.gain.exponentialRampToValueAtTime(0.0006, t + 5.6); s.connect(f).connect(g).connect(nodes.world); g.connect(nodes.room); s.start(t, Math.random()); s.stop(t + 5.8); },
    horn(c, game) { if (!ready) return; const t = ctx.currentTime, m = game.car.motion, d = Math.hypot(c.x - m.x, c.z - m.z), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), g = ctx.createGain(), base = (c.type === 'boxtruck' ? 233 : c.type === 'mini' ? 440 : 349) * (0.97 + (c.id % 7) * 0.01), level = 0.16 / (1 + d / 55); p.pan.value = clamp(-Math.sin(Math.atan2(c.x - m.x, c.z - m.z) - m.yaw), -0.8, 0.8); f.type = 'lowpass'; f.frequency.value = 1500; g.gain.setValueAtTime(0, t); for (const [a, b] of [[0, 0.16], [0.26, 1.1]]) { g.gain.linearRampToValueAtTime(level, t + a + 0.02); g.gain.setValueAtTime(level, t + b); g.gain.linearRampToValueAtTime(0, t + b + 0.05); } for (const k of [1, 1.26]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * k * 1.05, t); o.frequency.linearRampToValueAtTime(base * k * 0.95, t + 1.1); o.connect(f); o.start(t); o.stop(t + 1.25); } f.connect(g).connect(p).connect(nodes.effects); },
    chime() { if (!ready) return; const t = ctx.currentTime; [74, 78, 81, 86].forEach((n, i) => voice(midi(n), t + i * 0.13, 3.4, 0.09, 'key')); },
    /** The lights: three low, one high. */
    count(n) { if (ready) note(ctx.currentTime, n ? 392 : 784, n ? 392 : 784, n ? 0.22 : 0.6, 0.13); },
    whoosh() { thump(0.22, 60, 0.3, 1.4); },
    /** One sound of a surprise: `say` is which, `at` where. */
    /** The player's own horn. */
    beep(game) { if (!ready) return; const k = clamp(1.45 - (game.car.spec.mass ?? 1.4) * 0.3, 0.6, 1.4); blow([370 * k, 466 * k], 0.32, 0.11, 1100); },
    moment({ say, at, n }, game) {
      if (!ready || !at) return; const m = game.car.motion, dx = at.x - m.x, dz = at.z - m.z, d = Math.hypot(dx, dz), pan = clamp(-Math.sin(Math.atan2(dx, dz) - m.yaw), -0.8, 0.8), k = 1 / (1 + d / 130), t = ctx.currentTime;
      if (SMALL[say] && (say !== 'foghorn' || game.state === 'stop')) { SMALL[say](t, pan, k, n); return; }
      if (say === 'horn') { blow([277, 330, 415], 0.7, 0.05 + 0.10 * k, 850, pan); setTimeout(() => ready && blow([277, 330, 415], 1.5, 0.05 + 0.10 * k, 850, pan), 1050); } else if (say === 'foghorn') blow([73.4, 110, 146.8], 3.4, 0.10 + 0.16 * k, 330, pan);
      else if (say === 'bell') { const n = [74, 71, 67, 69][bells++ % 4]; for (const [q, a, l] of [[0.5, 0.5, 3.6], [1, 1, 2.6], [1.19, 0.5, 1.8], [2, 0.22, 1]]) { const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.frequency.value = midi(n - 12) * q; p.pan.value = pan; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.10 * k * a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0003, t + l); o.connect(g).connect(p).connect(nodes.effects); o.start(t); o.stop(t + l + 0.05); } } else if (say === 'splash') { thump(0.9 * k, 46, 0.7, 1.7); } else if (say === 'drum') thump(0.55 * k * k, 62, 0.24, 0.35); else if (say === 'snare') thump(0.22 * k * k, 150, 0.09, 1.6); else if (say === 'hoof') thump(0.16 * k * (0.7 + 0.6 * Math.random()), 74 + Math.random() * 22, 0.07, 0.9); else if (say === 'rumble') thump(0.75 * k, 34, 1.3, 1.1); else if (say === 'goose') blow([392 + Math.random() * 50], 0.07, 0.035 * k, 760, pan); else if (say === 'wings') for (let i = 0; i < 16; i++) setTimeout(() => ready && thump(0.05 * (1 - i / 18), 150 + Math.random() * 60, 0.05, 1.5), i * 58 + Math.random() * 24); },
    splash() { thump(0.7, 48, 0.6, 1.6); },
    shutter() { thump(0.12, 420, 0.05, 1.4); },
    apply() { if (!ready) return; const t = ctx.currentTime; nodes.out.gain.setTargetAtTime(settings.master, t, 0.1); nodes.effects.gain.setTargetAtTime(settings.effects, t, 0.1); nodes.world.gain.setTargetAtTime(settings.ambience * 0.65, t, 0.1); },
    suspend() { radio.hush(true); ctx?.suspend(); }, resume() { radio.hush(false); ctx?.resume(); }, nextSong() { if (tuned) radio.next(); else tuned = true; }, get song() { return radio.song; }, dispose() { disposed = true; radio.dispose(); ready = false; ctx?.close(); },
  };
}
