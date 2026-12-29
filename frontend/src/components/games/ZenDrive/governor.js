// Automatic resolution. Pixels are the largest cost on every phone measured, and a phone slows down as it warms, so
// the right resolution changes while you drive. It looks at one second at a time, never at single frames: a hitch is
// not a reason to blur the picture. Changing size costs a hitch of its own, so going back up is slow and careful.
const WINDOW = 1200, SLOW = 17.6, GOOD = 17.2;

/** On a phone with a 120 Hz screen, skip every other turn: 60 a second is smooth, and twice the frames is twice the heat.
 *  A 90 Hz screen is left alone, because skipping there would mean 45. */
export const tooSoon = ms => ms > 0 && ms < 10;

/** Never more than `most` frames waiting for the graphics chip. Without this a chip that is a little too slow for the screen
 *  (8.4 ms, 120 Hz) is handed frame after frame until the browser stops everything for 25 to 40 ms; with it a turn is skipped now and then.
 *  Four, because the answer comes two frames late: two or three cost speed, five lets the stalls back in.
 *  `full` before a frame: leave this turn out. `sent` after one. */
export function createQueue(gl, most = 4) {
  const waiting = [];
  const drop = () => { const o = waiting.shift(); gl.deleteSync(o); };
  return {
    get most() { return most; }, set most(n) { most = n; },
    full(ms) {
      while (waiting.length && gl.getSyncParameter(waiting[0], gl.SYNC_STATUS) !== gl.UNSIGNALED) drop();
      if (waiting.length < most) return false; if (ms < 100) return true; while (waiting.length) drop(); return false; // a driver that never answers must not stop the game
    },
    sent() { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) { waiting.push(s); gl.flush(); } },
    get length() { return waiting.length; },
  };
}

export function createGovernor({ floor = 0.6 } = {}) {
  let sum, n, slow, good, patience, sinceUp, rest, pause, skip, from; // from: where this way down began, and how slow it was there
  const g = {
    floor, mean: 0,
    reset() { sum = n = slow = good = rest = 0; patience = 20000; pause = 60000; sinceUp = Infinity; skip = 600; from = null; },
    /** One frame of `ms` at resolution `scale`; gives the scale to use from now on. */
    step(ms, scale) {
      if (ms > 250) return scale; // loading, or the page was hidden
      if (skip > 0) { skip -= ms; return scale; }
      sum += ms; n++; if (sum < WINDOW) return scale;
      const mean = g.mean = sum / n, span = sum; sum = n = 0; sinceUp += span; rest = Math.max(0, rest - span);
      const to = next => { next = Math.round(Math.min(1, Math.max(g.floor, next)) * 100) / 100; slow = good = 0; if (next !== scale) skip = 600; return next; };
      if (mean > SLOW) {
        good = 0; slow++; if (rest > 0 || (slow < 2 && mean < 24)) return scale;
        // Far fewer pixels and hardly any faster: the processor is the limit, or Low Power Mode holds the screen at 30.
        // A blurred picture buys nothing then, so give the pixels back and leave it alone for a while.
        if (from && (scale / from.scale) ** 2 < 0.6 && from.mean / mean < 1.08) { const back = from.scale; from = null; rest = pause; pause = Math.min(300000, pause * 2); return to(back); }
        if (scale <= g.floor) return scale;
        if (sinceUp < 10000) patience = Math.min(300000, patience * 2); // the last step up was too much
        sinceUp = Infinity; from ??= { scale, mean }; return to(scale - (mean > 24 ? 0.15 : 0.1));
      }
      slow = 0; from = null; good = mean < GOOD ? good + span : 0;
      if (scale < 1 && good >= patience) { sinceUp = 0; return to(scale + 0.1); }
      return scale;
    },
  };
  g.reset(); return g;
}
