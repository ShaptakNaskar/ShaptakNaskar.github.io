// Keyboard, every connected gamepad, and touch, merged into one snapshot.
import { clamp, damp } from './sim/noise.js';
import { createTilt } from './tilt.js';

export const KEYS = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], handbrake: ['Space'], lookBack: ['KeyB'],
  camera: ['KeyC'], pause: ['Escape'], photo: ['KeyP'], reset: ['KeyR'], cruise: ['KeyK'], lights: ['KeyL'], look: ['KeyV'], horn: ['KeyF'], stop: ['KeyG'], gearUp: ['KeyE'], gearDown: ['KeyQ'], hud: ['KeyH'], song: ['KeyN'], meter: ['F3'],
};
const KNOWN = new Set(Object.values(KEYS).flat());
const PAD = { camera: 3, horn: 10, pause: 9, reset: 8, handbrake: 0, lookBack: 11, cruise: 2, lights: 12, look: 1, stop: 14, gearUp: 5, gearDown: 4, photo: 15, song: 13 };
const dead = (v, d = 0.1) => Math.abs(v) < d ? 0 : Math.sign(v) * ((Math.abs(v) - d) / (1 - d)) ** 1.35;

// What Steam types on the desktop when a gamepad is used: stick and D-pad, A, B and the two small buttons.
const TYPED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'Escape', 'Tab', 'PageUp', 'PageDown']);
/** Gamepads worth reading. Some keyboards say they are one too, for a volume knob. */
const pads = () => [...(navigator.getGamepads?.() ?? [])].filter(g => g?.connected && g.axes.length > 1 && g.buttons.length > 3);

/** A phone or tablet, not a handheld computer: those have a touch screen as well, but always a mouse of some kind. */
const FINGERS = () => /Android|iPhone|iPad/.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

export function createInput() {
  const held = new Set(), actions = new Set(), prev = new Map(); let device = 'keyboard', pad = null, padAt = -1e9, onDevice = () => {}, inMenu = () => false;
  const state = { throttle: 0, brake: 0, steer: 0, handbrake: false, lookBack: false, lookX: 0, lookY: 0, act: false }, touch = { active: false, steer: 0, throttle: 0, brake: 0, handbrake: false, act: false }, menu = { x: 0, y: 0, ok: false, back: false }, tilt = createTilt();
  const switchTo = d => { if (device !== d) { device = d; onDevice(d); } }, typing = e => e.target?.closest?.('input, select, textarea, dialog, [role=slider]'), on = list => list.some(k => held.has(k)); let keySteer = 0, enabled = true;
  const typed = e => TYPED.has(e.code) && (performance.now() - padAt < 120 || pads().some(g => g.buttons.some(b => b.pressed) || (g.mapping === 'standard' && Math.max(Math.abs(g.axes[0]), Math.abs(g.axes[1])) > 0.3)));
  const down = e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if ((e.code === 'KeyN' || e.code === 'F3') && !e.repeat && enabled) { e.preventDefault(); actions.add(e.code === 'F3' ? 'meter' : 'song'); return; } if (e.target?.closest?.('dialog') || (typing(e) && e.code !== 'Escape')) return; // dialogs handle their own Esc
    if (!enabled) return; if (typed(e)) { if (KNOWN.has(e.code)) e.preventDefault(); return; } const known = Object.values(KEYS).some(l => l.includes(e.code)); if (!known) return; if (e.target?.closest?.('button') && e.code === 'Space') return; e.preventDefault(); switchTo('keyboard'); if (!e.repeat) { held.add(e.code); for (const [a, l] of Object.entries(KEYS)) if (l.includes(e.code)) actions.add(a); } };
  const up = e => held.delete(e.code), blur = () => { held.clear(); touch.steer = touch.throttle = touch.brake = 0; touch.handbrake = false; };
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);

  function update(dt) {
    let p = { steer: 0, throttle: 0, brake: 0, handbrake: false, lookX: 0, lookY: 0, lookBack: false, act: false }; menu.x = menu.y = 0; menu.ok = menu.back = false;
    // Handhelds report the same pad several times, so read all and keep the strongest.
    for (const g of pads()) { const b = i => g.buttons[i]?.value ?? 0, s = dead(g.axes[0] ?? 0, 0.09); let live = false;
      if (Math.abs(s) > Math.abs(p.steer)) p.steer = s; p.throttle = Math.max(p.throttle, b(7)); p.brake = Math.max(p.brake, b(6)); p.handbrake ||= b(0) > 0.5; const lx = dead(g.axes[2] ?? 0, 0.16), ly = dead(g.axes[3] ?? 0, 0.16); if (Math.abs(lx) > Math.abs(p.lookX)) p.lookX = lx; if (Math.abs(ly) > Math.abs(p.lookY)) p.lookY = ly; p.lookBack ||= b(11) > 0.5; p.act ||= b(1) > 0.5 || b(0) > 0.5;
      g.buttons.forEach((x, i) => { const k = `${g.index}:${i}`, was = prev.get(k); if (x.pressed && !was) { live = true; for (const [a, n] of Object.entries(PAD)) if (n === i && !(a === 'song' && inMenu())) actions.add(a); if (i === 0) menu.ok = true; if (i === 1) menu.back = true; if (i === 12) menu.y = -1; if (i === 13) menu.y = 1; if (i === 14) menu.x = -1; if (i === 15) menu.x = 1; } prev.set(k, x.pressed); });
      for (const [ax, key] of [[0, 'x'], [1, 'y']]) { const k = `${g.index}:a${ax}`, val = Math.abs(g.axes[ax] ?? 0) > 0.6 ? Math.sign(g.axes[ax]) : 0; if (val && prev.get(k) !== val) menu[key] = val; prev.set(k, val); }
      if (live || Math.abs(s) > 0.2 || b(7) > 0.1 || b(6) > 0.1) { switchTo('gamepad'); pad = g; padAt = performance.now(); for (const k of TYPED) held.delete(k); } }
    const want = (on(KEYS.right) ? 1 : 0) - (on(KEYS.left) ? 1 : 0); keySteer = want ? damp(keySteer, want, 26, dt) : damp(keySteer, 0, 30, dt); if (Math.abs(keySteer) < 0.004) keySteer = 0;
    // Tilt only for whoever drives by touch: handhelds have the sensor too, and it would steer behind a gamepad's or keyboard's back.
    state.steer = clamp(p.steer || touch.steer || keySteer || (device === 'touch' ? tilt.steer : 0), -1, 1); state.throttle = Math.max(p.throttle, touch.throttle, on(KEYS.throttle) ? 1 : 0); state.brake = Math.max(p.brake, touch.brake, on(KEYS.brake) ? 1 : 0); state.handbrake = p.handbrake || touch.handbrake || on(KEYS.handbrake); state.lookBack = p.lookBack || on(KEYS.lookBack); state.lookX = p.lookX; state.lookY = p.lookY; state.act = p.act || touch.act || on(KEYS.look) || on(KEYS.handbrake);
  }
  return {
    state, touch, tilt, menu, update, take(a) { const had = actions.has(a); actions.delete(a); return had; }, flush() { actions.clear(); }, get device() { return device; }, set onDevice(f) { onDevice = f; }, /** Says whether a menu is open: D-pad down moves through it then, and leaves the song alone. */ set inMenu(f) { inMenu = f; }, typed, get pad() { return pads()[0]?.id ?? null; }, useTouch() { switchTo('touch'); touch.active = true; },
    /** A finger on the screen. In a menu that says nothing about how someone will drive, unless a finger is all there is. */
    finger(driving) { if (performance.now() - padAt < 2500) return; if (driving || (!pads().length && FINGERS())) this.useTouch(); }, set enabled(v) { enabled = v; if (!v) blur(); },
    rumble(strength, ms = 120, weak = strength) { if (device !== 'gamepad') return; pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strength, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch?.(() => {}); },
    dispose() { tilt.stop(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); },
  };
}
