import React, { useEffect, useRef } from 'react';
import { VEHICLES, VEHICLE_IDS, ratings } from '../sim/vehicles.js';

/** Step through the cars; each one drives in as you arrive at it. */
export function Garage({ game, vehicle, onPick, onClose }) {
  const v = VEHICLES[vehicle], i = VEHICLE_IDS.indexOf(vehicle), n = VEHICLE_IDS.length, next = useRef(null), step = d => onPick(VEHICLE_IDS[(i + d + n) % n]);
  useEffect(() => { next.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { for (const d of [1, -1]) game.prefetch(VEHICLE_IDS[(i + d + n) % n]); }, [game, i, n]);
  return (
    <section className="zd-panel zd-menu zd-garage" aria-label="Garage" onKeyDown={e => { const d = { ArrowRight: 1, ArrowLeft: -1, KeyD: 1, KeyA: -1 }[e.code]; if (d) { e.preventDefault(); step(d); } else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } }}>
      <header aria-live="polite"><h1 key={vehicle}>{v.name}</h1><p>{v.year}. {v.blurb}</p></header>
      <dl className="zd-ratings">{Object.entries(ratings(v)).map(([k, x]) => <div key={k}><dt>{k}</dt><dd aria-label={`${Math.round(x * 10)} out of 10`}><i style={{ '--v': x }} /></dd></div>)}</dl>
      <nav className="zd-garage-nav"><button type="button" onClick={() => step(-1)}>Previous</button><span aria-hidden="true">{VEHICLE_IDS.map(id => <i key={id} data-on={id === vehicle} />)}</span><button type="button" ref={next} onClick={() => step(1)}>Next</button><button type="button" className="zd-take" onClick={onClose}>Take this one</button></nav>
    </section>
  );
}
