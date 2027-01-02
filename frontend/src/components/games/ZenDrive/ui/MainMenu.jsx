import React, { useEffect, useRef, useState } from 'react';
import { PAINTS } from '../gfx/carModel.js';
import { VEHICLES } from '../sim/vehicles.js';
import { FullScreen } from './FullScreen.jsx';
import { Garage } from './Garage.jsx';
import { SKY_NAMES } from '../sim/weather.js';
import { TimeArc } from './TimeArc.jsx';

const css = p => `rgb(${p.a.map(v => Math.round(255 * Math.min(1, v * 1.25) ** (1 / 2.2))).join(' ')})`;

export function MainMenu({ game, settings, odometer, onRace, onDrive, onChange, onSettings, onLeave, onTick }) {
  const first = useRef(null), [paint, setPaint] = useState(false), [sky, setSky] = useState(false), [garage, setGarage] = useState(false), current = PAINTS.find(p => p.id === settings.paint);
  // In the middle of a drive, and on the next visit too, this screen is the last overlook with the car parked at it.
  const midway = game.midway, far = m => settings.units === 'mph' ? `${(m / 1609.34).toFixed(1)} mi` : `${(m / 1000).toFixed(1)} km`;
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  if (garage) return <Garage game={game} vehicle={settings.vehicle} onPick={vehicle => { onChange({ vehicle }); onTick(); }} onClose={() => { setGarage(false); game.showShot(1); onTick(); }} />;
  return (
    <section className="zd-panel zd-menu" aria-label={midway ? 'At the overlook' : 'Main menu'}>
      <header><h1>zendrive <sup>beta</sup></h1><p>Somewhere to go. Nothing to chase.</p></header>
      <nav>
        <button type="button" ref={first} className="zd-primary" onClick={() => onDrive()}>{midway ? <>Continue <small>{far(game.stats.trip)}</small></> : 'Drive'}</button>
        {midway && <button type="button" onClick={() => onDrive(true)}>New drive</button>}
        <button type="button" onClick={() => { onRace(); onTick(); }}>Race</button>
        <button type="button" onClick={() => { setGarage(true); setPaint(false); game.showShot(0); onTick(); }}>Garage <small>{VEHICLES[settings.vehicle].name}</small></button>
        <button type="button" aria-expanded={paint} onClick={() => { setPaint(v => !v); onTick(); game.showShot(paint ? 1 : 0); }}>Paint <small>{current.name}</small></button>
        {paint && <div className="zd-paints" role="group" aria-label="Paint colour">{PAINTS.map(p => <button key={p.id} type="button" aria-pressed={p.id === settings.paint} aria-label={p.name} title={p.name} style={{ '--c': css(p) }} onClick={() => { onChange({ paint: p.id }); onTick(); }} />)}</div>}
        <button type="button" aria-expanded={sky} onClick={() => { setSky(v => !v); onTick(); }}>Weather <small>{SKY_NAMES[settings.weather]}</small></button>
        {sky && <div className="zd-skies" role="group" aria-label="Weather">{Object.entries(SKY_NAMES).map(([id, name]) => <button key={id} type="button" aria-pressed={id === settings.weather} onClick={() => { onChange({ weather: id }); onTick(); }}>{name}</button>)}</div>}
        <button type="button" onClick={onSettings}>Settings</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </nav>
      <FullScreen />
      <TimeArc game={game} hour={game.hour} onChange={hour => onChange({ hour })} />
      {odometer > 100 && <p className="zd-odo">{(odometer / 1000).toFixed(1)} km driven so far</p>}
    </section>
  );
}
