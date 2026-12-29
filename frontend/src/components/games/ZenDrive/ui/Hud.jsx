import React, { useEffect, useRef, useState } from 'react';
import { createHudModel } from './hudModel.js';
import { BOX, createRoadHud } from './hudRoad.js';
import { Keys } from './Keys.jsx';
import { drawStop } from './stopIcon.js';
import { setAhead } from './dashes.js';
import { STOPS } from '../sim/stops.js';
import { CONTROLS } from './controls.js';
import { createDash, dashSize, hasDash } from './dashes.js';
import { far } from './distance.js';

const KEY = 'zendrive_learned';
const learned = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) ?? []); } catch { return new Set(); } };

/** Which one thing to teach right now, if any. Each is shown until done, once. */
function lesson(known, h, game, clock) {
  const v = game.car.motion.speed; if (game.stuck > 2.5) return 'reset'; // however often it has been shown
  if (!known.has('go')) return 'go'; if (!known.has('steer') && v > 5) return 'steer';
  if (!known.has('drift') && known.has('steer') && v > 17 && h.road.some(p => Math.abs(p.x) > 14 && p.z < 170)) return 'drift';
  if (!known.has('cruise') && !game.cruise && h.steady > 6 && known.has('steer')) return 'cruise'; if (!known.has('reset') && h.dirt > 0.9 && v < 4 && clock > 8) return 'reset';
  if (!known.has('camera') && clock > 45) return 'camera'; if (!known.has('pause') && clock > 75) return 'pause'; return null;
}

export function Hud({ game, visible, settings, device }) {
  const canvas = useRef(null), icon = useRef(null), stop = useRef(null), trip = useRef(null), live = useRef({}), [hint, setHint] = useState(null), { units, paint, vehicle, cameraMotion } = settings, dash = settings.dash === 'analogue' && hasDash(vehicle);
  useEffect(() => { live.current = { ...live.current, units, visible, calm: cameraMotion < 0.3, dash: dash ? vehicle : null }; }, [units, visible, cameraMotion, dash, vehicle]);
  // Repaint the little car once the real one has finished changing colour.
  useEffect(() => { live.current.car = game.portrait(); const t = setTimeout(() => { live.current.car = game.portrait(); }, 1100); return () => clearTimeout(t); }, [game, paint, vehicle]);
  useEffect(() => {
    const c = canvas.current, g = c.getContext('2d'), h = createHudModel(), draw = createRoadHud(), cluster = createDash(), known = learned(); let clock = 0, sign = null, shown = null, asleep = 0, held = 0; const say = (ref, text) => { if (ref.current && ref.current.textContent !== text) ref.current.textContent = text; };
    const size = () => { const r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); c.width = Math.max(1, Math.round(r.width * k)); c.height = Math.max(1, Math.round(r.height * k)); }, watch = new ResizeObserver(size); watch.observe(c); size();
    const learn = what => { if (known.has(what)) return; known.add(what); try { localStorage.setItem(KEY, JSON.stringify([...known])); } catch { /* private mode */ } };
    const off = game.on((type, data) => {
      if (type === 'impact') h.hit(data, game.car.impactSide); if (type === 'near') h.near(data.car.d > game.car.surface.lateral ? 1 : -1); if (type === 'camera') learn('camera'); if (type === 'cruise' && data) learn('cruise'); if (type === 'reset' && clock > 1) learn('reset'); if (type === 'state' && data.to === 'pause' && clock > 1) learn('pause'); if (type === 'state' && data.to === 'drive') clock = data.from === 'menu' ? 0 : clock;
      if (type !== 'frame' || game.bare) return; const o = live.current; asleep = o.visible ? 0 : asleep + data; if (asleep > 0.7) return; clock += data; h.update(data, game, { mph: o.units === 'mph' });
      if (o.dash && game.cabin) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); } // from the seat the real ones are in front of you
      else if (o.dash) { const k = c.width / dashSize(o.dash).w; g.setTransform(k, 0, 0, k, 0, 0); cluster(g, o.dash, h, data, { mph: o.units === 'mph', night: game.night ?? 0, k }); }
      else { g.setTransform(c.width / BOX.w, 0, 0, c.height / BOX.h, 0, 0); draw(g, h, { calm: o.calm, car: o.car, unit: o.units === 'mph' ? 'mph' : 'km/h', unitAlpha: Math.min(1, Math.max(0, 6 - clock)) }); }
      if (h.stop !== sign) { sign = h.stop; setAhead(sign); const i = icon.current, q = i.getContext('2d'); q.clearRect(0, 0, i.width, i.height); q.fillStyle = '#fbf4e6'; drawStop(q, sign, 32, 31, 0.7); }
      const mph = o.units === 'mph'; say(stop, far(h.overlook, mph)); say(trip, `${(h.trip / (mph ? 1609.34 : 1000)).toFixed(1)} ${mph ? 'mi' : 'km'}`);
      if (game.car.motion.speed > 6) learn('go'); if (Math.abs(game.car.motion.steer) > 0.5 && game.car.motion.speed > 5) learn('steer'); if (game.car.motion.drift) learn('drift');
      const want = clock > 1.4 ? (game.parkedAt !== null && game.parkedAt !== undefined && clock > 2.5 && game.overlooksReady && (game.stats.trip > 30 || known.has('go')) ? 'look' : lesson(known, h, game, clock)) : null; held = want === shown ? 0 : held + data; if (want !== shown && held > 0.25) { shown = want; setHint(want); }
    });
    return () => { off(); watch.disconnect(); };
  }, [game]);
  return <div className="zd-hud" data-visible={visible} aria-hidden="true"><canvas ref={canvas} className={dash ? 'zd-strip zd-dash' : 'zd-strip'} style={dash ? { aspectRatio: `${dashSize(vehicle).w} / ${dashSize(vehicle).h}` } : undefined} /><div className="zd-facts" hidden={dash}><span className="zd-sign"><canvas ref={icon} width="64" height="64" /><b ref={stop} /></span><span className="zd-trip" ref={trip} /></div><p className="zd-hint" data-on={!!hint && visible}>{hint && (hint === 'look' && (game.parkedAt ?? null) !== null && game.overlooks.get(game.parkedAt ?? 0).stop !== 'coin' ? <><kbd>{CONTROLS.look[device]}</kbd> to {STOPS[game.overlooks.get(game.parkedAt).stop].does}</> : <Keys what={hint} device={device} />)}{hint === 'look' && device !== 'touch' && <> &nbsp; <Keys what="stop" device={device} /></>}</p></div>;
}
