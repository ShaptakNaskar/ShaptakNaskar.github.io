import React, { useEffect, useState } from 'react';
import { SKY_NAMES } from '../sim/weather.js';

const Range = ({ label, value, onChange, min = 0, max = 1, step = 0.05, show = v => `${Math.round(v * 100)}%` }) => <label className="zd-row"><span>{label}</span><input type="range" {...{ min, max, step, value }} aria-valuetext={show(value)} onChange={e => onChange(+e.target.value)} onInput={e => onChange(+e.target.value)} /><output>{show(value)}</output></label>;
const Choice = ({ label, name, value, options, onChange, note }) => <fieldset className="zd-row"><legend>{label}</legend><div>{options.map(([v, t]) => <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{t}</span></label>)}</div>{note && <small>{note}</small>}</fieldset>;

/** Says whether the browser lets the game see a gamepad: Steam often keeps it to itself. */
function Pad({ input }) {
  const [id, setId] = useState(null); useEffect(() => { const t = setInterval(() => setId(input.current?.pad ?? null), 500); return () => clearInterval(t); }, [input]);
  return <p className="zd-credit" role="status">{id ? <>Controller: {id.replace(/\s*\((STANDARD GAMEPAD )?.*$/i, '')}.</> : 'Controller: none seen yet. Press one of its buttons. If Steam is running it may be holding on to it: start the browser from Steam, or choose the Gamepad template for the Desktop Layout in Steam’s controller settings.'}</p>;
}

export function SettingsDialog({ ref, racing, input, settings: s, changing, onChange, onTest }) {
  return (
    <dialog ref={ref} className="zd-settings" aria-labelledby="zd-settings-title" closedby="any">
      <header><h1 id="zd-settings-title">Settings</h1><form method="dialog"><button autoFocus>Done</button></form></header>
      <div className="zd-settings-body">
        <section><h2>Drive</h2>
          {!racing && <Choice label="Road" name="curves" value={s.curves} options={[['easy', 'Sweeping'], ['normal', 'Mixed'], ['windy', 'Twisty']]} onChange={v => onChange({ curves: v })} note="Changing the road starts you back at the overlook." />}
          <Choice label="Weather" name="weather" value={s.weather} options={Object.entries(SKY_NAMES)} onChange={v => onChange({ weather: v })} />
          {!racing && <Choice label="Traffic" name="traffic" value={s.traffic} options={[['none', 'None'], ['light', 'Light'], ['normal', 'Normal'], ['busy', 'Busy']]} onChange={v => onChange({ traffic: v })} />}
          <Choice label="Gearbox" name="gearbox" value={s.transmission} options={[['automatic', 'Automatic'], ['manual', 'Manual']]} onChange={v => onChange({ transmission: v })} note={s.transmission === 'manual' ? 'Shift with Q and E, or the shoulder buttons.' : null} />
          <Choice label="Speed in" name="units" value={s.units} options={[['kmh', 'km/h'], ['mph', 'mph']]} onChange={v => onChange({ units: v })} />
          <Choice label="Instruments" name="dash" value={s.dash} options={[['road', 'Road strip'], ['analogue', 'Analogue dash']]} onChange={v => onChange({ dash: v })} />
          <Range label="Passing of time" value={s.timeFlow} max={6} step={0.5} show={v => v ? `${v} min per second`.replace('1 min per', '1 min per') : 'Stopped'} onChange={v => onChange({ timeFlow: v })} /></section>
        <section><h2>Picture</h2>
          <Choice label="Detail" name="quality" value={s.quality} options={[['lite', 'Lite'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} onChange={v => onChange({ quality: v }, true)} note={changing ? 'Getting it ready. The first time takes a few seconds, and you can go on driving.' : null} />
          <label className="zd-row zd-check"><span>Adjust resolution to stay smooth</span><input type="checkbox" checked={s.adaptive} onChange={e => onChange({ adaptive: e.target.checked }, true)} /></label>
          <Range label="Brightness" value={s.brightness} min={0.7} max={1.4} onChange={v => onChange({ brightness: v })} />
          <Range label="Motion blur" value={s.motionBlur} onChange={v => onChange({ motionBlur: v })} /><Range label="Camera shake and tilt" value={s.cameraMotion} onChange={v => onChange({ cameraMotion: v })} />
          <Choice label="Performance" name="meter" value={s.meter} options={[['off', 'Hidden'], ['fps', 'Frame rate'], ['full', 'Everything']]} onChange={v => onChange({ meter: v })} />
          {!racing && <div className="zd-tests"><button type="button" className="zd-test-button" onClick={() => onTest('quick')}>Performance test, 4 minutes</button><button type="button" className="zd-test-button" onClick={() => onTest('full')}>Full test of everything, 10 minutes</button><button type="button" className="zd-test-button" onClick={() => onTest('lite')}>What is slow on Lite, 3 minutes</button><button type="button" className="zd-test-button" onClick={() => onTest('heat')}>Heat test, 5 minutes</button></div>}<p className="zd-credit">Drives by itself with its own fixed settings, then puts yours back and gives you a report to copy. Nothing is sent anywhere.</p></section>
        <section><h2>Sound</h2>
          <Range label="Overall" value={s.master} onChange={v => onChange({ master: v })} /><Range label="Car" value={s.effects} onChange={v => onChange({ effects: v })} /><Range label="Coast" value={s.ambience} onChange={v => onChange({ ambience: v })} /><Range label="Music" value={s.music} onChange={v => onChange({ music: v })} />
          <Choice label="On the road" name="tunes" value={s.tunes} options={[['songs', 'Songs'], ['calm', 'Quiet music']]} onChange={v => onChange({ tunes: v })} /></section>
        <section className="zd-keys"><h2>Controls</h2><Pad input={input} /><dl>{[['W S A D or arrows', 'Drive'], ['Space', 'Drift: tap it while steering'], ['C', 'Camera'], ['B', 'Look back'], ['K', 'Cruise'], ['L', 'Headlights'], ['P', 'Photo'], ['N', 'Next song'], ['F3', 'Performance'], ['R', 'Back on the road'], ['H', 'Hide the instruments']].map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
          <p className="zd-credit">Car based on “Car Concept” by Eric Chadwick and Unity Fan, CC BY 4.0, modified. Other cars by Daniel Zhabotinsky, and the bus by own.guest. The scrambler is by kreems and its rider by savounited. All CC BY 4.0, modified. Ground textures from Poly Haven (CC0). Trees grown with ez-tree (MIT). Overlook sights by Connlan_Immure, JinnMx, cddtreborn, masterjack20, compost the second, naticelliers and Berk Gedik, CC BY 4.0, modified. Songs by Kevin MacLeod (incompetech.com), CC BY 4.0, shortened in file size and levelled: Chill Wave, Newer Wave, I Feel You, Cold Funk, Dream Culture, Space 1990-B, Night in Venice, Ethernight Club. Engine recordings, all cut into loops and levelled: Tiara GT from a Honda F20C recorded by Tyler Riddle, CC BY 3.0 (Wikimedia Commons); Halcyon from recordings by jerry.berumen and ikbenraar (Freesound, CC BY 4.0); Phoenix 455 from pastori666 (CC BY 4.0), VacekH and FFKoenigsegg20012017 (CC0, Freesound); MV6 Rallye from SkyernAklea (Freesound, CC BY 4.0); Saba V12 from cheesepuff, Heigh-hoo and victormalloy (Freesound, CC0); Bokaroo from deleted_user_1995570 and jodybruchon (Freesound, CC0); Lasley from lovretta (Freesound, CC0); Scrambler 19 from valeriocn, demodave and martian (Freesound, CC0); Town Bus from a MAN SG 220 by Work With Sounds / Technical Museum of Slovenia (Wikimedia Commons, CC BY 4.0). Sounds at the stops: sheep by earthcalling (public domain), foghorn of East Brother Island by Elwood P. Dowd, fire by Dma62 and herring gull by Sonothèque ADVL (CC0), ship’s siren by Work With Sounds / Museum of Municipal Engineering (CC BY 4.0), humpback whales and harbor seal from the U.S. National Park Service, Glacier Bay, and under water by Thomas Bresson (CC BY 4.0); all cut and levelled. Type: Overpass, Jost, Michroma, Barlow, Chakra Petch, Josefin Sans, Oswald, Saira, B612, Anton, Alfa Slab One and Lobster (OFL).</p></section>
      </div>
    </dialog>
  );
}
