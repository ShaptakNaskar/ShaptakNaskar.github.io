import React, { useEffect, useRef, useState } from 'react';
import { Keys } from './Keys.jsx';

/** Two eyepieces and a patient sea. Find what the weathervane promised. */
export function Viewer({ game, settings, device, onBack }) {
  const [found, setFound] = useState(null), held = useRef(null), drag = useRef(null);
  useEffect(() => game.on((type, data) => { if (type === 'sighted') setFound(data); else if (type === 'frame' && held.current) held.current.style.strokeDashoffset = 1 - (game.rig.viewer.found ? 1 : game.rig.viewer.held); }), [game]);
  const next = found ? game.overlooks.get(found.n + 1).s - game.car.surface.s : 0, mph = settings.units === 'mph', away = `${(next / (mph ? 1609.34 : 1000)).toFixed(1)} ${mph ? 'miles' : 'km'}`;
  return (
    <section className="zd-viewer" aria-label="Coin viewer" onPointerDown={e => { if (e.target.closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX, e.clientY]; }} onPointerMove={e => { if (!drag.current) return; game.nudgeViewer(-(e.clientX - drag.current[0]), -(e.clientY - drag.current[1])); drag.current = [e.clientX, e.clientY]; }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <svg viewBox="0 0 160 90" aria-hidden="true">
        <defs><mask id="zd-eyes" maskUnits="userSpaceOnUse" x="-400" y="-20" width="960" height="130"><rect x="-400" y="-20" width="960" height="130" fill="#fff" /><circle cx="62" cy="37" r="33" fill="#000" /><circle cx="98" cy="37" r="33" fill="#000" /></mask><filter id="zd-soft" filterUnits="userSpaceOnUse" x="-400" y="-20" width="960" height="130"><feGaussianBlur stdDeviation=".9" /></filter></defs>
        <g filter="url(#zd-soft)"><rect x="-400" y="-20" width="960" height="130" fill="#06080a" mask="url(#zd-eyes)" /></g>
        <circle cx="80" cy="37" r="9" fill="none" stroke="rgb(247 240 227 / .35)" strokeWidth=".35" /><circle ref={held} cx="80" cy="37" r="9" fill="none" stroke="#ffb65c" strokeWidth=".7" pathLength="1" strokeDasharray="1" strokeDashoffset="1" transform="rotate(-90 80 37)" />
      </svg>
      {found ? <div className="zd-found" role="status"><h2>{found.name}</h2><p>{found.line}</p><p>The next viewer is {away} up the road.</p></div> : <p className="zd-viewer-hint"><span><Keys what="sweep" device={device} /></span>{device !== 'touch' && <span><Keys what="back" device={device} /></span>}</p>}
      <button type="button" className="zd-viewer-back" onClick={onBack}>Step away</button>
    </section>
  );
}
