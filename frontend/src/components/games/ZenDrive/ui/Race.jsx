import React, { useEffect, useRef, useState } from 'react';
import { newSeed } from '../settings.js';

const ORDINAL = ['', '1st', '2nd', '3rd'], nth = n => ORDINAL[n] ?? `${n}th`;
const lap = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
const rgb = p => `rgb(${p.a.map(v => Math.round(255 * Math.min(1, v * 1.25) ** (1 / 2.2))).join(' ')})`;

/** Before: what kind of race, and the door to the grid. */
export function RaceSetup({ game, onStart, onClose }) {
  const first = useRef(null), [ready, setReady] = useState(null), [error, setError] = useState(false), [seed, setSeed] = useState(() => game.raceSeed ?? null);
  useEffect(() => { let gone = false; game.openRace().then(r => { if (gone) return; setReady(r); setSeed(s => s ?? r.plan.seed); }, e => { console.warn('The race could not be opened', e); if (!gone) setError(true); }); return () => { gone = true; }; }, [game]);
  useEffect(() => { if (ready) first.current?.focus({ preventScroll: true }); }, [ready]);
  const best = ready && seed ? ready.best(seed) : null;
  return (
    <section className="zd-panel zd-menu zd-race-setup" aria-label="Race">
      <header><h1>Race</h1><p>Five kilometres of bends, three others, all in the same car as you.</p></header>
      <nav>
        <button type="button" ref={first} className="zd-primary" disabled={!ready} onClick={() => onStart(seed)}>{error ? 'The race could not be loaded' : ready ? 'To the grid' : 'Bringing the others'}</button>
        <button type="button" disabled={!ready} onClick={() => setSeed(newSeed())}>Another road <small>No. {seed ?? ''}</small></button>
        {best && <p className="zd-race-best">Your best here: {lap(best)}</p>}
        <button type="button" onClick={onClose}>Back</button>
      </nav>
    </section>
  );
}

/** During: place, gaps, time and what is left. Small, and written straight to the page, without React. */
export function RaceHud({ game, mph, visible }) {
  const place = useRef(null), time = useRef(null), left = useRef(null), front = useRef(null), back = useRef(null), big = useRef(null);
  useEffect(() => {
    let clock = 1, shown = 0; const say = (r, t) => { if (r.current && r.current.textContent !== t) r.current.textContent = t; };
    const off = game.on((type, data) => {
      if (type === 'count' && big.current) { big.current.textContent = data || 'Go'; big.current.dataset.on = '1'; shown = data ? 9 : 1.1; }
      const r = game.race?.rules; if (type !== 'frame' || !r) return; if (shown > 0 && game.state === 'drive') { shown -= data; if (shown <= 0) delete big.current.dataset.on; }
      clock += data; if (clock < 0.1) return; clock = 0; const me = r.mine, a = r.order[me.place - 2], b = r.order[me.place], gap = (o, sign) => { const g = o && r.gap(me, o); return !o || g === null || r.time < 3 ? '' : `${sign}${g.toFixed(1)}  ${o.name}`; };
      say(place, `${me.place}/${r.field.length}`); say(time, lap(Math.max(0, me.end ?? r.time))); const m = Math.max(0, r.finish - Math.max(me.s, r.start)); say(left, mph ? `${(m / 1609.34).toFixed(1)} mi` : m < 1000 ? `${Math.ceil(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`); say(front, gap(a, '−')); say(back, gap(b, '+'));
    });
    return off;
  }, [game, mph]);
  return <div className="zd-race" data-visible={visible}><div className="zd-race-bar"><b ref={place} /><span ref={time} /><span ref={left} /></div><div className="zd-race-gaps"><span ref={front} /><span ref={back} /></div><b className="zd-race-count" ref={big} role="status" /></div>;
}

/** After. The others may still be on their way; the list fills in as they come. */
export function RaceResult({ game, onAgain, onOther, onLeave }) {
  const first = useRef(null), [, tick] = useState(0), { rules: r, record, best } = game.race; useEffect(() => { first.current?.focus({ preventScroll: true }); const t = setInterval(() => tick(n => n + 1), 300); return () => clearInterval(t); }, []);
  if (!r) return null; const me = r.mine;
  return (
    <section className="zd-panel zd-menu zd-race-result" aria-label="Result">
      <header><h1>{me.rank === 1 ? 'You won' : `You came ${nth(me.rank)}`}</h1><p>{record ? best ? `Your best time on this road, by ${(best - me.end).toFixed(2)} s.` : 'Your first time on this road.' : `Your best here is ${lap(best)}.`}</p></header>
      <ol className="zd-race-list">{r.order.map(e => <li key={e.i} data-me={e.player || undefined}><b>{e.place}</b><i style={{ background: rgb(e.paint) }} /><span>{e.name}</span><em>{e.end === null ? 'on the way' : e.place === 1 ? lap(e.end) : `+${(e.end - r.order[0].end).toFixed(2)}`}</em></li>)}</ol>
      <nav>
        <button type="button" ref={first} className="zd-primary" onClick={onAgain}>Race again</button>
        <button type="button" onClick={onOther}>Another road</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </nav>
    </section>
  );
}
