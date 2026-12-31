import React, { useEffect, useState } from 'react';

const now = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null, able = () => !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);

/** Fills the screen and back. Not shown where the browser cannot do it, as on an iPhone. */
export function FullScreen() {
  const [on, setOn] = useState(() => !!now()), [asked, setAsked] = useState(false);
  useEffect(() => { const f = () => { setOn(!!now()); setAsked(false); }, all = ['fullscreenchange', 'webkitfullscreenchange']; all.forEach(k => document.addEventListener(k, f)); return () => all.forEach(k => document.removeEventListener(k, f)); }, []);
  if (!able()) return null;
  const flip = async () => {
    if (now()) { navigator.keyboard?.unlock?.(); await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document); return; }
    // Browsers only allow this straight after a tap, a click or a key, and to them a gamepad button is none of those.
    const main = document.querySelector('.zd'); try { await (main.requestFullscreen ?? main.webkitRequestFullscreen).call(main, { navigationUI: 'hide' }); navigator.keyboard?.lock?.(['Escape'])?.catch?.(() => {}); } catch { setAsked(true); }
  };
  return <button type="button" className="zd-full" aria-pressed={on} data-asked={asked || undefined} onClick={flip}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={on ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'} /></svg><span>{asked ? 'Tap here, or press F11' : on ? 'Leave full screen' : 'Full screen'}</span></button>;
}
