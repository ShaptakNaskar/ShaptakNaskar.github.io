import React, { useRef, useState } from 'react';

export function PhotoMode({ game, onShutter, onExit }) {
  const [fov, setFov] = useState(40), [saved, setSaved] = useState(0), points = useRef(new Map()), spread = useRef(0);
  const zoom = k => game.orbit({ zoom: k });
  const move = e => {
    const p = points.current.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.current.size > 1) { const [a, b] = [...points.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (spread.current) zoom(spread.current / d); spread.current = d; }
    else if (e.buttons & 2 || e.shiftKey) game.orbit({ x: -dx * 0.006, y: dy * 0.006 }); else game.orbit({ yaw: -dx * 0.005, pitch: dy * 0.004 });
  };
  const shoot = async () => { onShutter(); const blob = await game.capture(); if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `zendrive-${game.view.clock.replace(':', '')}-${Date.now() % 1e6}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); setSaved(n => n + 1); };
  const drop = e => { points.current.delete(e.pointerId); spread.current = 0; };
  return (
    <section className="zd-photo" aria-label="Photo mode">
      <div className="zd-photo-stage" onContextMenu={e => e.preventDefault()} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onWheel={e => zoom(Math.exp(e.deltaY * 0.001))} />
      {saved > 0 && <i className="zd-flash" key={saved} />}
      <div className="zd-panel zd-photo-bar">
        <label>Lens <input type="range" min="14" max="75" value={fov} aria-valuetext={`${fov} degrees`} onChange={e => { const v = +e.target.value; game.orbit({ fov: v }); setFov(v); }} /></label>
        <button type="button" className="zd-primary" onClick={shoot}>Save photo</button><button type="button" onClick={onExit}>Done</button>
        <p>Drag to orbit, scroll to move closer, Shift-drag to reframe</p>
      </div>
    </section>
  );
}
