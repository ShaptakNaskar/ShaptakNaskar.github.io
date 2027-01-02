import React, { useEffect, useRef, useState } from 'react';
import { newSeed } from '../settings.js';

const ORDINAL = ['', '1st', '2nd', '3rd'], nth = n => ORDINAL[n] ?? `${n}th`;
const lap = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
const rgb = p => `rgb(${p.a.map(v => Math.round(255 * Math.min(1, v * 1.25) ** (1 / 2.2))).join(' ')})`;

const KEY = 'zendrive_race_plan', WORDS = { gentle: 'Gentle', steady: 'Steady', quick: 'Quick', fearless: 'Fearless' }, ONES = { 3: 'Three', 6: 'Six', 11: 'Eleven' }, ROADS = { easy: 'Sweeping', normal: 'Mixed', windy: 'Twisty', tight: 'Tight' };
const readPlan = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
/** The address of a race: whoever opens it gets the same road, the same others and the same vehicle. */
function CopyLink({ word }) {
  const [said, setSaid] = useState('');
  const copy = async () => { const to = `${location.origin}${location.pathname}?race=${word}`; try { await navigator.clipboard.writeText(to); setSaid('copied'); } catch { setSaid(to); } };
  return <button type="button" onClick={copy}>Copy a link to this race <small role="status">{said}</small></button>;
}
const Row = ({ label, value, options, onPick, say }) => <div className="zd-race-row" role="group" aria-label={label}><span>{label}</span>{options.map(o => <button key={o} type="button" aria-pressed={o === value} onClick={() => onPick(o)}>{say(o)}</button>)}</div>;

/** Before: what kind of race, and the door to the grid. */
export function RaceSetup({ game, invited, onStart, onClose }) {
  const first = useRef(null), [api, setApi] = useState(null), [plan, setPlan] = useState(null), [ready, setReady] = useState(0), [error, setError] = useState(false), many = plan?.rivals;
  useEffect(() => { let gone = false; game.openRace().then(r => { if (gone) return; setApi(r); setPlan(r.sane(invited ?? readPlan(), r.curves)); }, e => { console.warn('The race could not be opened', e); if (!gone) setError(true); }); return () => { gone = true; }; }, [game, invited]);
  useEffect(() => { if (!api || !many) return undefined; let gone = false; api.bring(many).then(() => { if (!gone) setReady(n => Math.max(n, many)); }, () => { if (!gone) setError(true); }); return () => { gone = true; }; }, [api, many]);
  const open = !!plan && ready >= plan.rivals; useEffect(() => { if (open && !document.activeElement?.closest?.('.zd-race-setup')) first.current?.focus({ preventScroll: true }); }, [open]);
  const pick = patch => setPlan(p => { const n = { ...p, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* private mode */ } return n; }), best = plan && api.best(plan);
  return (
    <section className="zd-panel zd-menu zd-race-setup" aria-label="Race">
      <header><h1>Race</h1><p>{invited ? 'You have been sent this one. Everybody drives the same vehicle.' : 'From here to there, all in the same vehicle as you.'}</p></header>
      <nav>
        <button type="button" ref={first} className="zd-primary" disabled={!open} onClick={() => onStart(plan)}>{error ? 'The race could not be loaded' : open ? 'To the grid' : 'Bringing the others'}</button>
        {plan && <><Row label="Distance" value={plan.length} options={api.CHOICES.length} say={v => `${v / 1000} km`} onPick={length => pick({ length })} /><Row label="Others" value={plan.rivals} options={api.CHOICES.rivals} say={v => ONES[v]} onPick={rivals => pick({ rivals })} /><Row label="Drivers" value={plan.level} options={api.CHOICES.level} say={v => WORDS[v]} onPick={level => pick({ level })} /><Row label="Road" value={plan.curves} options={api.CHOICES.curves} say={v => ROADS[v]} onPick={curves => pick({ curves })} />
          <button type="button" onClick={() => pick({ seed: newSeed() })}>Another road <small>No. {plan.seed}{best ? `, your best ${lap(best)}` : ''}</small></button><CopyLink key={api.word(plan)} word={api.word(plan)} /></>}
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
      <ol className="zd-race-list" data-many={r.field.length > 5 || undefined}>{r.order.map(e => <li key={e.i} data-me={e.player || undefined}><b>{e.place}</b><i style={{ background: rgb(e.paint) }} /><span>{e.name}</span><em>{e.end === null ? 'on the way' : e.place === 1 ? lap(e.end) : `+${(e.end - r.order[0].end).toFixed(2)}`}</em></li>)}</ol>
      <nav>
        <button type="button" ref={first} className="zd-primary" onClick={onAgain}>Race again</button>
        <button type="button" onClick={onOther}>Another road</button>
        <button type="button" onClick={onLeave}>Leave</button>
      </nav>
    </section>
  );
}
