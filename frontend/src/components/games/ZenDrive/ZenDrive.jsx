import { VEHICLES } from './sim/vehicles.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '@fontsource-variable/overpass';
import { createAudio } from './audio/audio.js';
import { createInput } from './input.js';
import { addOdometer, loadSettings, newSeed, openingHour, readDrive, readOdometer, saveDrive, saveSettings } from './settings.js';
import { Hud } from './ui/Hud.jsx';
import { MainMenu } from './ui/MainMenu.jsx';
import { RaceHud, RaceResult, RaceSetup } from './ui/Race.jsx';
import { createMenuNav } from './ui/menuNav.js';
import { PauseMenu } from './ui/PauseMenu.jsx';
import { PhotoMode } from './ui/PhotoMode.jsx';
import { SettingsDialog } from './ui/SettingsDialog.jsx';
import { Viewer } from './ui/Viewer.jsx';
import { Stop } from './ui/Stop.jsx';
import { Meter, TestPanel } from './ui/Performance.jsx';
import { NowPlaying } from './ui/NowPlaying.jsx';
import { TouchControls } from './ui/TouchControls.jsx';
import './ui/zendrive.css';

const webgl = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

export default function ZenDrive() {
  const canvas = useRef(null), root = useRef(null), game = useRef(null), sound = useRef(null), controls = useRef(null), invited = useRef(null), dialog = useRef(null), navigate = useNavigate();
  const [settings, setSettings] = useState(loadSettings), live = useRef(null); live.current ??= { ...settings }; // a copy: the performance test changes the engine's settings, and the screen must not follow
  const [screen, setScreen] = useState('loading'), [load, setLoad] = useState({ p: 0, text: 'Starting' }), [error, setError] = useState(null), [ready, setReady] = useState(null), [device, setDevice] = useState('keyboard'), [song, setSong] = useState(null), [test, setTest] = useState(null), [changing, setChanging] = useState(null), [racing, setRacing] = useState(false), [setup, setSetup] = useState(false);

  useEffect(() => {
    let gone = false, engine = null, saved = 0; const input = createInput(), audio = createAudio(live.current, s => { if (!gone) setSong(s && { ...s }); }); controls.current = input; sound.current = audio; input.onDevice = d => setDevice(d);
    const unlock = () => audio.unlock(); addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
    const nav = createMenuNav({ root: () => root.current, dialog: () => dialog.current, onBack: () => { if (engine?.state === 'pause' || engine?.midway) engine.setState('drive'); } }), inMenu = () => engine && !['drive', 'viewer', 'stop'].includes(engine.state), press = e => { if (inMenu()) nav.key(e, input.typed(e)); }, release = e => { if (inMenu()) nav.release(e); };
    input.inMenu = () => !!inMenu() || !!dialog.current?.open;
    addEventListener('keydown', press, true); addEventListener('keyup', release, true);
    const commit = () => { if (!engine || engine.race) return; const d = engine.stats.trip - saved; if (d > 1) { addOdometer(d); saved = engine.stats.trip; } saveDrive(engine, live.current); };
    const hidden = () => { if (document.hidden) { commit(); if (engine?.state === 'drive') engine.setState('pause'); audio.suspend(); } else audio.resume(); }; document.addEventListener('visibilitychange', hidden); addEventListener('pagehide', commit);
    const timer = setInterval(commit, 5000), failed = e => { if (!gone) { console.error(e); setError(e.message || 'Something went wrong.'); } };
    (async () => {
      if (!webgl()) throw new Error('This browser has 3D graphics (WebGL 2) turned off. Turn on hardware acceleration, or try another browser.');
      const { createEngine } = await import('./engine.js'); if (gone) return;
      // No drive to go on with: another world every visit.
      const earlier = readDrive(live.current); if (!earlier) { live.current.seed = newSeed(); saveSettings(live.current); }
      const made = await createEngine(canvas.current, { settings: live.current, hour: openingHour(live.current), earlier, input, audio, onProgress: (p, text) => !gone && setLoad({ p, text }), onError: failed });
      if (!made) return; if (gone) { made.dispose(); return; } engine = made; game.current = made; saved = made.stats.trip; if (import.meta.env.DEV) window.__ZD = made;
      let padPause = 0;
      made.on((type, data) => {
        if (type === 'level') setChanging(data); if (type === 'race') { setRacing(data); setSetup(false); } if (type === 'count') audio.count(data); if (type === 'finish') setTimeout(() => { if (!gone && made.race && made.state === 'drive') made.setState('result'); }, 2200);
        if (type === 'camera' && !made.testing) { const v = { ...live.current, camera: data }; live.current.camera = data; setSettings(v); saveSettings(v); }
        if (type === 'state') { setScreen(data.to); input.flush(); if (data.from === 'drive') commit(); if (data.to === 'menu' || data.from === 'menu') saved = made.stats.trip; }
        else if (type === 'impact') audio.impact(data); else if (type === 'launch' || type === 'burst') { const s = made.places.state; audio.shell(type, Math.hypot(data.x - s.x, data.z - s.z, data.y), data.big); } else if (type === 'landing') audio.landing(data); else if (type === 'splash') audio.splash(); else if (type === 'thunder') audio.thunder(data); else if (type === 'honk') audio.horn(data.car, made); else if (type === 'near') audio.whoosh(); else if (type === 'moment') audio.moment(data, made); else if (type === 'horn') audio.beep(made); else if (type === 'snap') audio.shutter(); else if (type === 'song') audio.nextSong(); else if (type === 'sighted') audio.chime(); else if (type === 'cruise') audio.tick();
        else if (type === 'frame') {
          if (input.take('song') && live.current.tunes === 'songs') audio.nextSong(); // on every screen, before anything clears the keys
          if (input.take('meter')) { const m = ['off', 'fps', 'full'], v = { ...live.current, meter: m[(m.indexOf(live.current.meter) + 1) % 3] }; live.current.meter = v.meter; setSettings(v); saveSettings(v); }
          if (made.state === 'drive') {
            if (input.take('camera')) { made.cycleCamera(); audio.tick(); } if (input.take('pause')) { made.setState('pause'); audio.tick(); } if (input.take('photo')) made.openPhoto(); if (input.take('look') && made.openViewer()) audio.tick(); if (input.take('horn')) audio.beep(made); if (input.take('stop') && made.openStop()) audio.tick(); if (input.take('reset')) made.resetCar(); if (input.take('cruise')) made.toggleCruise(); if (input.take('lights')) { made.toggleLights(); audio.tick(); }
            if (input.take('gearUp') && live.current.transmission === 'manual') made.car.shift(1); if (input.take('gearDown') && live.current.transmission === 'manual') made.car.shift(-1); if (input.take('hud')) { const v = { ...live.current, hud: !live.current.hud }; live.current.hud = v.hud; setSettings(v); }
            padPause += data; if (padPause > 0.11) { padPause = 0; const m = made.car.motion, off = made.car.surface.offroad && m.speed > 3, slip = m.skid > 1.05 && m.speed > 4; if (off) input.rumble((0.10 + m.speed * 0.006) * (0.4 + 0.6 * (made.car.surface.dirt ?? 1)) + Math.min(0.25, Math.abs(made.car.pose.jolt ?? 0) * 5), 130, 0.35); else if (slip) input.rumble(0.08, 120, 0.28); else if (m.rpm > 6900) input.rumble(0, 110, 0.12); }
          } else if (made.state === 'viewer') { if (input.take('look') || input.take('pause')) { made.closeViewer(); audio.tick(); } else input.flush(); }
          else if (made.state === 'stop') { if (input.take('look') || input.take('handbrake')) made.tapStop(); if (input.take('pause')) { made.leaveStop(); audio.tick(); } input.flush(); }
          else if (input.take('pause') && !dialog.current?.open) { if (made.state === 'pause' || made.state === 'photo' || made.midway) { made.setState(made.state === 'photo' && made.photoFrom === 'pause' ? 'pause' : 'drive'); audio.tick(); } } else if (made.state !== 'photo') input.flush();
          const mv = input.menu; if (inMenu() && (mv.x || mv.y || mv.ok || mv.back)) nav.pad(mv);
        }
      });
      made.run(); setReady(made); setScreen('menu'); { const word = new URLSearchParams(location.search).get('race'); if (word) { const r = (await made.openRace()).fromWord(word); if (r && !gone) { if (r.vehicle !== live.current.vehicle && await made.setVehicle(r.vehicle)) { setSettings({ ...live.current }); saveSettings(live.current); } invited.current = r.plan; setSetup(true); } } } // somebody sent a race
    })().catch(failed);
    return () => { gone = true; commit(); clearInterval(timer); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); removeEventListener('keydown', press, true); removeEventListener('keyup', release, true); removeEventListener('pagehide', commit); document.removeEventListener('visibilitychange', hidden); game.current = null; engine?.dispose(); audio.dispose(); input.dispose(); if (import.meta.env.DEV) delete window.__ZD; };
  }, []);

  const change = useCallback((patch, structural) => {
    Object.assign(live.current, patch); const next = { ...live.current }; setSettings(next); saveSettings(next); sound.current?.apply(); const g = game.current; if (!g) return;
    if (patch.paint) g.setPaint(patch.paint); if (patch.vehicle) g.setVehicle(patch.vehicle); if (patch.weather) g.setWeather(patch.weather, g.state === 'menu'); if (patch.traffic) g.setTraffic(patch.traffic); if ('curves' in patch) { if (!g.race) g.rebuild(live.current.seed, live.current.curves); } else if (structural) g.applySettings(); g.syncSettings();
  }, []);
  const go = useCallback(s => { sound.current?.tick(s === 'drive' ? 'go' : ''); game.current?.setState(s); }, []);
  const drive = useCallback(async anew => {
    // iPhones forget the tilt permission between visits and only grant it from a tap, and this is one.
    if (live.current.tilt && !controls.current.tilt.on) controls.current.tilt.start().then(r => { if (r !== 'on') change({ tilt: false }); });
    await sound.current?.unlock(); sound.current?.ignite(); const query = import.meta.env.DEV ? new URLSearchParams(location.search) : null, asked = query?.get('car'), bridge = query?.get('bridge'), surprise = query?.get('surprise'); if (anew) { live.current.seed = newSeed(); saveSettings(live.current); } if (asked in VEHICLES && asked !== live.current.vehicle) { await game.current?.setVehicle(asked); change({ vehicle: asked }); } if (['hanging', 'arch', 'truss', 'causeway', 'covered', 'viaduct'].includes(bridge)) game.current?.toBridge(bridge); else if (surprise) game.current?.toSurprise(surprise); else if (['stop', 'place', 'scene', 'advert', 'hour', 'inside'].some(k => query?.has(k))) game.current?.toTry({ stop: query.get('stop'), place: query.get('place'), advert: query.get('advert'), scene: query.get('scene') ?? (query.has('inside') ? 'mountain' : null), hour: query.has('hour') ? +query.get('hour') : NaN, inside: query.has('inside') }); else if (anew) game.current?.begin(); else game.current?.setState('drive'); }, [change]);
  const home = useCallback(() => { game.current.toLastOverlook(); }, []);
  const measure = useCallback(async kind => {
    const g = game.current; if (!g || g.testing) return; dialog.current?.close(); setTest({ p: 0, words: 'Starting' }); let shown = 0;
    try { const r = await g.performanceTest((p, words) => { const now = performance.now(); if (now - shown > 200) { shown = now; setTest({ p, words }); } }, kind); setTest({ done: r }); } catch (e) { setTest(e.message === 'stopped' ? null : { failed: e.message }); }
  }, []);
  const race = useCallback(async plan => { await sound.current?.unlock(); sound.current?.ignite(); game.current?.startRace(plan); }, []), leaveRace = useCallback(() => { game.current?.leaveRace(); }, []);
  const photo = useCallback(() => { game.current.openPhoto(); }, []);

  if (error) return <main className="zd zd-fail"><h1>The road is closed</h1><p>{error}</p><div><button type="button" onClick={() => location.reload()}>Try again</button><button type="button" onClick={() => navigate('/games')}>Back to games</button></div></main>;
  return (
    <main ref={root} className="zd" data-race={racing || undefined} data-screen={screen} data-device={device} onPointerDownCapture={e => { root.current.removeAttribute('data-nav'); if (e.pointerType === 'touch') controls.current?.finger(!['menu', 'pause', 'loading'].includes(screen)); }}>
      <canvas ref={canvas} className="zd-canvas" aria-label="ZenDrive. A coastal road seen from behind a sports car." />
      {screen === 'loading' && <Loading {...load} />}
      {ready && <>
        <Hud game={ready} visible={screen === 'drive' && settings.hud} settings={settings} device={device} />
        {screen === 'menu' && setup && <RaceSetup key={settings.vehicle} game={ready} invited={invited.current} onStart={race} onClose={() => setSetup(false)} />}
        {racing && <RaceHud game={ready} mph={settings.units === 'mph'} visible={screen === 'drive'} />}
        {racing && screen === 'result' && <RaceResult game={ready} onAgain={() => race(ready.race.plan)} onOther={() => race({ ...ready.race.plan, seed: newSeed() })} onLeave={leaveRace} />}
        {screen === 'menu' && !setup && <MainMenu onRace={() => setSetup(true)} game={ready} settings={settings} odometer={readOdometer()} onDrive={drive} onChange={change} onSettings={() => dialog.current.showModal()} onLeave={() => navigate('/games')} onTick={() => sound.current?.tick()} />}
        {screen === 'pause' && <PauseMenu racing={racing} onRestart={() => race(ready.race.plan)} onQuitRace={leaveRace} game={ready} settings={settings} device={device} onResume={() => go('drive')} onPhoto={photo} onSettings={() => dialog.current.showModal()} onHome={home} onLeave={() => navigate('/games')} song={settings.tunes === 'songs' ? song : null} onNextSong={() => sound.current?.nextSong()} />}
        <NowPlaying song={settings.tunes === 'songs' && settings.music > 0.001 ? song : null} visible={(screen === 'drive' && settings.hud) || (screen === 'menu' && device !== 'touch')} device={device} onNext={() => sound.current?.nextSong()} />
        {screen === 'photo' && <PhotoMode game={ready} onShutter={() => sound.current?.shutter()} onExit={() => go(ready.photoFrom === 'pause' ? 'pause' : 'drive')} />}
        {screen === 'stop' && <Stop game={ready} device={device} onLeave={() => ready.leaveStop()} />}
        {screen === 'viewer' && <Viewer game={ready} settings={settings} device={device} onBack={() => ready.closeViewer()} />}
        {screen === 'drive' && device === 'touch' && !test && <TouchControls game={ready} input={controls} tilt={settings.tilt} onTilt={v => change({ tilt: v })} onPause={() => go('pause')} onCamera={() => ready.cycleCamera()} />}
        <SettingsDialog ref={dialog} racing={racing} input={controls} settings={settings} changing={changing} onChange={change} onTest={measure} />
        {settings.meter !== 'off' && !test && <Meter game={ready} full={settings.meter === 'full'} />}
        {test && <TestPanel test={test} onStop={() => ready.setState('pause')} onClose={() => setTest(null)} />}
      </>}
    </main>
  );
}

function Loading({ p, text }) {
  return <div className="zd-loading" role="status"><h1>zendrive</h1><div className="zd-loadline" style={{ '--p': p }}><i /></div><p>{text}</p></div>;
}
