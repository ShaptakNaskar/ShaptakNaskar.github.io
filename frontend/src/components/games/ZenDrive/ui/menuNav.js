// Arrow keys and gamepads move through whatever menu is open. No framework, so the choosing can be tested alone.

/** Index of the box to go to from box `i`, or -1. Boxes are { left, top, right, bottom }; the nearest one that way, and what lines up comes first. */
export function towards(boxes, i, x, y) {
  const a = boxes[i]; let best = -1, least = Infinity; if (!a) return -1;
  boxes.forEach((b, k) => {
    if (k === i) return; const gone = x > 0 ? b.left - a.right : x < 0 ? a.left - b.right : y > 0 ? b.top - a.bottom : a.top - b.bottom; if (gone < -6) return;
    const aside = x ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), score = Math.max(0, gone) + aside * (x ? 40 : 3) + (x ? 0 : Math.abs(b.left - a.left) * 0.02); if (score < least) { least = score; best = k; }
  });
  return best;
}

/** Steam types keys for a gamepad on the desktop, so one press can arrive twice: as a button and as a key. The second is dropped. */
export function createEcho(ms = 300) { let what = null, from = null, at = -1e9; return (kind, source, now) => { if (kind === what && source !== from && now - at < ms) return true; what = kind; from = source; at = now; return false; }; }

const OPEN = '.zd-result, .zd-panel', PARTS = 'button, a[href], input, select, [role=slider]', slides = e => !!e?.matches?.('input[type=range], [role=slider]');
export const STEPS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };

/** onBack: what B does when no dialog or garage is there to close. */
export function createMenuNav({ root, dialog, onBack }) {
  const echo = createEcho(), scope = () => (dialog()?.open ? dialog() : document.querySelector(OPEN)), parts = s => [...s.querySelectorAll(PARTS)].filter(e => !e.disabled && e.getClientRects().length);
  const go = e => { if (!e) return; root()?.setAttribute('data-nav', ''); const near = e.type === 'radio' && document.activeElement?.name !== e.name ? e.closest('fieldset')?.querySelector('input:checked') ?? e : e; near.focus({ preventScroll: true, focusVisible: true }); near.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  function step(x, y, keys) {
    const s = scope(); if (!s) return false; const now = document.activeElement, all = parts(s), i = all.indexOf(now); if (i < 0) { go(s.querySelector('.zd-primary') ?? all[0]); return true; }
    if (x && s.matches('.zd-garage')) { if (keys) return false; s.querySelectorAll('.zd-garage-nav button')[x > 0 ? 1 : 0]?.click(); return true; }
    if (x && slides(now)) { if (keys) return false; if (now.matches('input')) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, v = +now.value + x * 2 * (+now.step || 1); set.call(now, v); now.dispatchEvent(new Event('input', { bubbles: true })); } else now.dispatchEvent(new CustomEvent('zd-nudge', { detail: x, bubbles: true })); return true; }
    const k = towards(all.map(e => e.getBoundingClientRect()), i, x, y); if (k >= 0) go(all[k]); else if (y) go(all[(i + y + all.length) % all.length]); return true;
  }
  function choose() { const s = scope(), now = document.activeElement; if (!s) return false; if (!s.contains(now)) { go(s.querySelector('.zd-primary') ?? parts(s)[0]); return true; } if (slides(now)) return true; now.click(); return true; }
  return {
    /** From a gamepad, once a frame. */
    pad(mv, t = performance.now()) {
      if (mv.back) { echo('back', 'pad', t); if (dialog()?.open) dialog().close(); else if (document.querySelector('.zd-garage')) document.querySelector('.zd-take')?.click(); else onBack(); return; }
      if (mv.ok) { if (!echo('ok', 'pad', t)) choose(); return; }
      if (mv.x || mv.y) { const x = mv.y ? 0 : mv.x; if (!echo(`${x},${mv.y}`, 'pad', t)) step(x, mv.y, false); }
    },
    /** From the keyboard. `typed`: a gamepad is being pressed right now, so Steam typed this and the button itself does the work. */
    key(e, typed, t = performance.now()) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('textarea, input[type=text]') || !scope()) return; const to = STEPS[e.code], ok = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space'; if (!to && !ok) return;
      if (typed || (ok && e.repeat)) { e.preventDefault(); if (to) e.stopPropagation(); return; }
      if (echo(ok ? 'ok' : `${to[0]},${to[1]}`, 'key', t)) { e.preventDefault(); e.stopPropagation(); return; }
      const slider = slides(document.activeElement); if (ok ? choose() : step(to[0], to[1], true)) { e.preventDefault(); if (slider) e.stopPropagation(); } // up and down leave a slider; it must not move as well
    },
    release(e) { if (e.code === 'Space' && scope() && !e.target?.closest?.('textarea')) e.preventDefault(); }, // or Firefox presses the button again
  };
}
