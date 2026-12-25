import React, { useEffect, useRef, useState } from 'react';
import { digest } from '../perf.js';

/** Frame rate, or everything: a graph of the last three seconds and what the scripts cost. Drawn four times a second. */
export function Meter({ game, full }) {
  const line = useRef(null), graph = useRef(null), more = useRef(null);
  useEffect(() => { let clock = 1; return game.on((type, dt) => {
    if (type !== 'frame') return; clock += dt; if (clock < 0.25) return; clock = 0; const R = game.recorder, d = digest(R.recent()); if (line.current) line.current.textContent = full ? `${Math.round(d.fps)} fps   slowest ${Math.round(d.low)}` : `${Math.round(d.fps)} fps`;
    if (!full || !graph.current) return; const c = graph.current, g = c.getContext('2d'); g.clearRect(0, 0, 180, 50); R.recent().forEach((ms, i) => { const h = Math.min(50, ms * 1.2); g.fillStyle = ms > 34 ? '#ff5a3c' : ms > 20 ? '#ffb52e' : '#7ddc8a'; g.fillRect(i, 50 - h, 1, h); }); g.fillStyle = 'rgb(255 255 255 / .5)'; g.fillRect(0, 50 - 20, 180, 1);
    const k = R.cost; more.current.textContent = `logic ${k.logic.toFixed(1)}  draw ${k.draw.toFixed(1)}  hud ${k.hud.toFixed(1)}  sound ${k.sound.toFixed(1)} ms\n${game.post.width}x${game.post.height}  scale ${game.dynamicScale.toFixed(1)}\n${game.draws} draws  ${Math.round(game.triangles / 1000)}k triangles`;
  }); }, [game, full]);
  return <div className="zd-meter" data-full={full} aria-hidden="true"><b ref={line} />{full && <><canvas ref={graph} width="180" height="50" /><pre ref={more} /></>}</div>;
}

export function TestPanel({ test, onStop, onClose }) {
  const [note, setNote] = useState(''), box = useRef(null);
  if (!test.done && !test.failed) return <div className="zd-testing" role="status"><p>Measuring. Hands off for a moment. <b>{test.words}</b></p><div className="zd-loadline"><i style={{ '--p': test.p }} /></div><button type="button" onClick={onStop}>Stop</button></div>;
  const text = test.done?.text ?? '', copy = async () => { try { await navigator.clipboard.writeText(text); setNote('Copied. Paste it in a message.'); } catch { box.current.focus(); box.current.select(); setNote('Select all, then copy.'); } }, share = async () => { try { await navigator.share({ title: 'ZenDrive performance report', text }); } catch { /* closed the sheet */ } };
  return (
    <div className="zd-result" role="dialog" aria-label="Performance report">
      <h2>{test.failed ? 'The test could not finish' : 'Where a frame goes'}</h2>{test.failed ? <p>{test.failed}</p> : <>
        <dl>{test.done.lines.map(([k, v, hot]) => <div key={k} data-hot={hot}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p>Each line is the time saved by going without it. A smooth 60 a second leaves 16.7 ms for a whole frame.</p><textarea ref={box} readOnly value={text} rows={5} aria-label="Full report" /></>}
      <div className="zd-result-buttons">{!test.failed && <button type="button" className="zd-solid" onClick={copy}>Copy the report</button>}{!test.failed && typeof navigator.share === 'function' && <button type="button" onClick={share}>Share</button>}<button type="button" onClick={onClose}>Close</button></div><p role="status">{note}</p>
    </div>
  );
}
