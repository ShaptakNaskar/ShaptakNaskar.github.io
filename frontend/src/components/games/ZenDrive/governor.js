// Automatic resolution. Pixels are the largest cost on every phone measured, and a phone slows down as it warms, so
// the right resolution changes while you drive. It looks at one second at a time, never at single frames: a hitch is
// not a reason to blur the picture. Changing size costs a hitch of its own, so going back up is slow and careful.
const WINDOW = 1200, SLOW = 17.6, GOOD = 17.2, LOCKED = [32.8, 33.9];

/** On a phone with a 120 Hz screen, skip every other turn: 60 a second is smooth, and twice the frames is twice the heat.
 *  A 90 Hz screen is left alone, because skipping there would mean 45. */
export const tooSoon = ms => ms > 0 && ms < 10;

export function createGovernor({ floor = 0.6 } = {}) {
  let sum = 0, n = 0, slow = 0, good = 0, patience = 20000, sinceUp = Infinity, stuck = 0, rest = 0, top = 1, skip = 600;
  const g = {
    floor,
    reset() { sum = n = slow = good = stuck = rest = 0; patience = 20000; sinceUp = Infinity; top = 1; skip = 600; },
    /** One frame of `ms` at resolution `scale`; gives the scale to use from now on. */
    step(ms, scale) {
      if (ms > 250) return scale; // loading, or the page was hidden
      if (skip > 0) { skip -= ms; return scale; }
      sum += ms; n++; if (sum < WINDOW) return scale;
      const mean = sum / n, span = sum; sum = n = 0; sinceUp += span; rest = Math.max(0, rest - span);
      const to = next => { next = Math.round(Math.min(1, Math.max(g.floor, next)) * 100) / 100; slow = good = 0; if (next !== scale) skip = 600; return next; };
      if (mean > SLOW) {
        good = 0; if (rest > 0) return scale; slow++;
        // Low Power Mode holds a phone at exactly 30. Fewer pixels cannot help, so give them back.
        if (mean > LOCKED[0] && mean < LOCKED[1]) { if (stuck >= 2) { stuck = 0; rest = 60000; return to(top); } } else stuck = 0;
        if (slow < 2 && mean < 24) return scale; if (scale <= g.floor) { return scale; }
        if (sinceUp < 10000) patience = Math.min(300000, patience * 2); // the last step up was too much
        sinceUp = Infinity; if (mean > LOCKED[0] && mean < LOCKED[1]) { if (!stuck) top = scale; stuck++; } return to(scale - (mean > 24 ? 0.15 : 0.1));
      }
      slow = 0; stuck = 0; good = mean < GOOD ? good + span : 0;
      if (scale < 1 && good >= patience) { sinceUp = 0; return to(scale + 0.1); }
      return scale;
    },
  };
  return g;
}
