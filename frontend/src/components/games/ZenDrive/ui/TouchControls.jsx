import React, { useEffect, useRef, useState } from 'react';
import { clamp } from '../sim/noise.js';

const TROUBLE = { blocked: 'Tilt is blocked. Close this tab, open the game again, and tap Allow.', missing: 'This device has no tilt sensor the game can read.' };

export function TouchControls({ game, input, tilt: wanted, onTilt, onPause, onCamera }) {
  const knob = useRef(null), start = useRef(null), t = () => input.current.touch, [parked, setParked] = useState(false), [cruise, setCruise] = useState(false), [note, setNote] = useState(null);
  useEffect(() => game.on(type => { if (type === 'frame') { setParked(game.parkedAt !== null && game.parkedAt !== undefined && !!game.overlooksReady); setCruise(!!game.cruise); } }), [game]);
  useEffect(() => { input.current.tilt.centre(); }, [input]); // back from the menu: however it is held now is straight ahead
  useEffect(() => { if (!note) return undefined; const x = setTimeout(() => setNote(null), 5000); return () => clearTimeout(x); }, [note]);
  const hold = key => { const set = (e, v) => { if (v) e.currentTarget.setPointerCapture(e.pointerId); t()[key] = key === 'handbrake' ? !!v : v; e.currentTarget.dataset.on = v ? '1' : ''; }; return { onPointerDown: e => set(e, 1), onPointerUp: e => set(e, 0), onPointerCancel: e => set(e, 0), onContextMenu: e => e.preventDefault() }; };
  const steer = e => { if (start.current === null) return; const d = clamp((e.clientX - start.current) / 78, -1, 1); t().steer = Math.sign(d) * Math.abs(d) ** 1.4; knob.current.style.translate = `${d * 58}px 0`; }, stop = () => { start.current = null; t().steer = 0; knob.current.style.translate = ''; };
  const flip = async () => { if (wanted) { input.current.tilt.stop(); onTilt(false); return; } const r = await input.current.tilt.start(); if (r === 'on') onTilt(true); else setNote(TROUBLE[r]); };
  const hold_speed = () => { game.toggleCruise(); if (!game.cruise && !cruise) setNote('Drive a little faster, then tap Cruise to hold that speed.'); };
  return (
    <div className="zd-touch">
      {wanted ? <p className="zd-tilting">Tilt to steer</p> : <div className="zd-steer" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); start.current = r.left + r.width / 2; steer(e); }} onPointerMove={steer} onPointerUp={stop} onPointerCancel={stop}><i ref={knob} /></div>}
      <div className="zd-pedals"><button type="button" className="zd-brake" {...hold('handbrake')}>Drift</button><button type="button" className="zd-brake" {...hold('brake')}>Brake</button><button type="button" className="zd-gas" {...hold('throttle')}>Go</button></div>
      <div className="zd-extras">{parked && <button type="button" className="zd-look" onClick={() => game.openViewer()}>{game.parkedAt !== null && game.parkedAt !== undefined && game.overlooks.get(game.parkedAt).stop !== 'coin' ? 'Stop' : 'Look'}</button>}{parked && <button type="button" className="zd-stop" onClick={() => game.openStop()}>Garage</button>}<button type="button" className="zd-tilt" aria-pressed={!!wanted} onClick={flip}>Tilt</button><button type="button" className="zd-cruise" aria-pressed={cruise} onClick={hold_speed}>Cruise</button><button type="button" className="zd-reset" onClick={() => game.resetCar()}>Reset</button></div>
      <div className="zd-touch-top"><button type="button" onClick={onCamera}>Camera</button><button type="button" onClick={onPause}>Pause</button></div>
      {note && <p className="zd-note" role="status">{note}</p>}
    </div>
  );
}
