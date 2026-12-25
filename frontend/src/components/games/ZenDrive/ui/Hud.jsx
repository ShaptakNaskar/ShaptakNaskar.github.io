import React, { useEffect, useRef, useState } from 'react';
import { createHudModel } from './hudModel.js';
import { BOX, createRoadHud } from './hudRoad.js';
import { Keys } from './Keys.jsx';

const KEY = 'zendrive_learned';
const learned = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) ?? []); } catch { return new Set(); } };

/** Which one thing to teach right now, if any. Each is shown until done, once. */
function lesson(known, h, game, clock) {
  const v = game.car.motion.speed;
  if (!known.has('go')) return 'go'; if (!known.has('steer') && v > 5) return 'steer';
  if (!known.has('drift') && known.has('steer') && v > 17 && h.road.some(p => Math.abs(p.x) > 14 && p.z < 170)) return 'drift';
  if (!known.has('camera') && clock > 45) return 'camera'; if (!known.has('pause') && clock > 75) return 'pause'; return null;
}

export function Hud({ game, visible, settings, device }) {
  const canvas = useRef(null), live = useRef({}), [hint, setHint] = useState(null), { units, paint, cameraMotion } = settings;
  useEffect(() => { live.current = { ...live.current, units, visible, calm: cameraMotion < 0.3 }; }, [units, visible, cameraMotion]);
  // Repaint the little car once the real one has finished changing colour.
  useEffect(() => { live.current.car = game.portrait(); const t = setTimeout(() => { live.current.car = game.portrait(); }, 1100); return () => clearTimeout(t); }, [game, paint]);
  useEffect(() => {
    const c = canvas.current, g = c.getContext('2d'), h = createHudModel(), draw = createRoadHud(), known = learned(); let clock = 0, shown = null, asleep = 0, held = 0;
    const size = () => { const r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2); c.width = Math.max(1, Math.round(r.width * k)); c.height = Math.max(1, Math.round(r.height * k)); }, watch = new ResizeObserver(size); watch.observe(c); size();
    const learn = what => { if (known.has(what)) return; known.add(what); try { localStorage.setItem(KEY, JSON.stringify([...known])); } catch { /* private mode */ } };
    const off = game.on((type, data) => {
      if (type === 'impact') h.hit(data, game.car.impactSide); if (type === 'near') h.near(data.car.d > game.car.surface.lateral ? 1 : -1); if (type === 'camera') learn('camera'); if (type === 'state' && data.to === 'pause' && clock > 1) learn('pause'); if (type === 'state' && data.to === 'drive') clock = data.from === 'menu' ? 0 : clock;
      if (type !== 'frame') return; const o = live.current; asleep = o.visible ? 0 : asleep + data; if (asleep > 0.7) return; clock += data; h.update(data, game, { mph: o.units === 'mph' });
      g.setTransform(c.width / BOX.w, 0, 0, c.height / BOX.h, 0, 0); draw(g, h, { calm: o.calm, car: o.car, unit: o.units === 'mph' ? 'mph' : 'km/h', unitAlpha: Math.min(1, Math.max(0, 6 - clock)) });
      if (game.car.motion.speed > 6) learn('go'); if (Math.abs(game.car.motion.steer) > 0.5 && game.car.motion.speed > 5) learn('steer'); if (game.car.motion.drift) learn('drift');
      const want = clock > 1.4 ? lesson(known, h, game, clock) : null; held = want === shown ? 0 : held + data; if (want !== shown && held > 0.25) { shown = want; setHint(want); }
    });
    return () => { off(); watch.disconnect(); };
  }, [game]);
  return <div className="zd-hud" data-visible={visible} aria-hidden="true"><canvas ref={canvas} className="zd-strip" /><p className="zd-hint" data-on={!!hint && visible}>{hint && <Keys what={hint} device={device} />}</p></div>;
}
