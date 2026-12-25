import React, { useCallback, useEffect, useRef, useState } from 'react';

const W = 600, H = 132, HORIZON = 84, AMP = 60;
const y = h => HORIZON - Math.sin((h - 6) / 12 * Math.PI) * AMP * (Math.sin((h - 6) / 12 * Math.PI) > 0 ? 1 : 0.55);
const x = h => ((h + 24 - 3) % 24) / 24 * W; // the strip runs from 3 am to 3 am, so evening sits near the middle
const path = Array.from({ length: 97 }, (_, i) => { const h = (3 + i / 4) % 24, px = i / 96 * W; return `${i ? 'L' : 'M'}${px.toFixed(1)} ${y(h).toFixed(1)}`; }).join('');
const label = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const name = h => h < 5 ? 'Night' : h < 7 ? 'Dawn' : h < 11 ? 'Morning' : h < 15 ? 'Midday' : h < 17 ? 'Afternoon' : h < 18.2 ? 'Golden hour' : h < 19.4 ? 'Dusk' : 'Night';

/** Drag the sun across the sky and the whole coast follows it, live. */
export function TimeArc({ game, hour, onChange }) {
  const svg = useRef(null), [h, setH] = useState(hour), value = useRef(hour), dragging = useRef(false);
  const set = useCallback((v, done) => { v = ((v % 24) + 24) % 24; value.current = v; setH(v); game.setHour(v, !done); if (done) onChange(v); }, [game, onChange]);
  const from = e => { const r = svg.current.getBoundingClientRect(); return (Math.min(0.9999, Math.max(0, (e.clientX - r.left) / r.width)) * 24 + 3) % 24; };
  useEffect(() => { const el = svg.current, f = e => set(value.current + e.detail * 0.5, true); el.addEventListener('zd-nudge', f); return () => el.removeEventListener('zd-nudge', f); }, [set]);
  const up = Math.sin((h - 6) / 12 * Math.PI) > 0;
  return (
    <div className="zd-time">
      <div className="zd-time-read"><b>{label(h)}</b><span>{name(h)}</span></div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label="Time of day" aria-valuemin={0} aria-valuemax={24} aria-valuenow={+h.toFixed(2)} aria-valuetext={`${label(h)}, ${name(h)}`}
        onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); set(from(e)); }} onPointerMove={e => dragging.current && set(from(e))} onPointerUp={e => { dragging.current = false; set(from(e), true); }} onPointerCancel={() => { dragging.current = false; }}
        onKeyDown={e => { const d = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 2, PageDown: -2 }[e.key]; if (d) { e.preventDefault(); set(value.current + d, true); } }}>
        <line x1="0" x2={W} y1={HORIZON} y2={HORIZON} className="zd-horizon" /><path d={path} className="zd-sunpath" />
        {[6, 12, 18, 0].map(t => <text key={t} x={x(t)} y={H - 4}>{t}</text>)}
        <circle cx={x(h)} cy={y(h)} r="22" className="zd-sunhit" />{up ? <circle cx={x(h)} cy={y(h)} r="9" className="zd-sun" /> : <path className="zd-moon" transform={`translate(${x(h)} ${y(h)})`} d="M4 -8A9 9 0 1 0 4 8A7 7 0 1 1 4 -8Z" />}
      </svg>
    </div>
  );
}
