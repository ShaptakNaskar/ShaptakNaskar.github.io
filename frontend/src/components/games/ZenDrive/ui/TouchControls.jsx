import React, { useEffect, useRef, useState } from 'react';
import { clamp } from '../sim/noise.js';

export function TouchControls({ game, input, onPause, onCamera }) {
  const knob = useRef(null), start = useRef(null), t = () => input.current.touch, [parked, setParked] = useState(false);
  useEffect(() => game.on(type => { if (type === 'frame') setParked(game.parkedAt !== null && game.parkedAt !== undefined && !!game.overlooksReady); }), [game]);
  const hold = key => { const set = (e, v) => { if (v) e.currentTarget.setPointerCapture(e.pointerId); t()[key] = key === 'handbrake' ? !!v : v; e.currentTarget.dataset.on = v ? '1' : ''; }; return { onPointerDown: e => set(e, 1), onPointerUp: e => set(e, 0), onPointerCancel: e => set(e, 0), onContextMenu: e => e.preventDefault() }; };
  const steer = e => { if (start.current === null) return; const d = clamp((e.clientX - start.current) / 78, -1, 1); t().steer = Math.sign(d) * Math.abs(d) ** 1.4; knob.current.style.translate = `${d * 58}px 0`; }, stop = () => { start.current = null; t().steer = 0; knob.current.style.translate = ''; };
  return (
    <div className="zd-touch">
      <div className="zd-steer" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); start.current = r.left + r.width / 2; steer(e); }} onPointerMove={steer} onPointerUp={stop} onPointerCancel={stop}><i ref={knob} /></div>
      <div className="zd-pedals"><button type="button" className="zd-brake" {...hold('handbrake')}>Drift</button><button type="button" className="zd-brake" {...hold('brake')}>Brake</button><button type="button" className="zd-gas" {...hold('throttle')}>Go</button></div>
      <div className="zd-touch-top">{parked && <button type="button" onClick={() => game.openViewer()}>Look</button>}<button type="button" onClick={onCamera}>Camera</button><button type="button" onClick={onPause}>Pause</button></div>
    </div>
  );
}
