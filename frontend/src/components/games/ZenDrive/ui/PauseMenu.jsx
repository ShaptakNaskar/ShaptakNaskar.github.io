import React, { useEffect, useRef } from 'react';
import { FullScreen } from './FullScreen.jsx';
import { Keys } from './Keys.jsx';
import { START_S } from '../sim/terrain.js';

const time = s => { const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min` : `${Math.floor(s)} s`; };

/** Distance to the next pull-off on the sea side. */
function overlook(game, mph) { const s = game.car.surface.s; let k = Math.max(0, Math.floor((s - START_S) / 4200)), v = game.terrain.viewpoint(k); while (v.s <= s + 12) v = game.terrain.viewpoint(++k); const m = v.s - s; return mph ? `${(m / 1609.34).toFixed(1)} mi` : m < 1000 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`; }

export function PauseMenu({ game, settings, device, racing, onRestart, onQuitRace, onResume, onPhoto, onSettings, onHome, onLeave, song, onNextSong }) {
  const first = useRef(null), mph = settings.units === 'mph', s = game.stats; useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className="zd-panel zd-menu zd-pause" aria-label="Paused">
      <header><h1>{racing ? 'Paused' : 'Pulled over'}</h1><dl><div><dt>Time of day</dt><dd>{game.view.clock}</dd></div>{racing ? <div><dt>Place</dt><dd>{game.race?.rules?.mine.place} of {game.race?.rules?.field.length}</dd></div> : <div><dt>Next overlook</dt><dd>{overlook(game, mph)}</dd></div>}<div><dt>Gear</dt><dd>{game.car.motion.reverse ? 'R' : game.car.motion.gear}</dd></div><div><dt>Driven</dt><dd>{(s.trip / (mph ? 1609.34 : 1000)).toFixed(1)} {mph ? 'mi' : 'km'}</dd></div><div><dt>Driving for</dt><dd>{time(s.time)}</dd></div><div><dt>Fastest</dt><dd>{Math.round(s.top * (mph ? 2.237 : 3.6))} {mph ? 'mph' : 'km/h'}</dd></div></dl></header>
      <nav>
        <button type="button" ref={first} className="zd-primary" onClick={onResume}>{racing ? 'Keep racing' : 'Keep driving'}</button>
        {racing && <button type="button" onClick={onRestart}>Start again</button>}
        <button type="button" onClick={onPhoto}>Take a photo</button>
        {song && <button type="button" onClick={onNextSong}>Next song <small>{song.title}</small></button>}
        <button type="button" onClick={onSettings}>Settings</button>
        {racing ? <button type="button" onClick={onQuitRace}>Leave the race</button> : <><button type="button" onClick={onHome}>Back to the last overlook</button>
        <button type="button" onClick={onLeave}>Leave</button></>}
      </nav>
      <FullScreen />
      <ul className="zd-reminders">{['go', 'slow', 'steer', 'drift', 'camera', 'cruise', 'reset'].map(k => <li key={k}><Keys what={k} device={device} /></li>)}</ul>
    </section>
  );
}
