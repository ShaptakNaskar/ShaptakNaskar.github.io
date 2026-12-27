// Six kinds of bridge. They differ in what they stand on, how high and how long they are, and what lies beneath; how each
// one looks is in gfx/bridges.js. A world deals them out like cards: all six come by before any of them returns.
import { mulberry32 } from './noise.js';

/** length: shortest and longest, m. level: height of the road. ease: metres over which the road climbs or drops to it. */
export const BRIDGES = {
  hanging: { length: [820, 1060], level: 27, ease: 520 },
  arch: { length: [420, 620], level: 24, ease: 520 },
  truss: { length: [360, 560], level: 20, ease: 560 },
  causeway: { length: [900, 1400], level: 7.2, ease: 860 },
  covered: { length: [130, 180], level: 17, ease: 600 },
  viaduct: { length: [560, 800], level: 36, ease: 620 },
};
const KINDS = Object.keys(BRIDGES);
export const TRACK = { d: -19, reach: 112, hill: 66, lift: 0.1 }; // the railway beside the viaduct: where it lies (inland), how far it goes on past either end, the length of the hill it then vanishes into, how far above the road it is

/** Deals bridges. The last three of one round are never the first of the next. */
export function dealer(seed) {
  const r = mulberry32(seed ^ 0x2c1b3c6d); let hand = [], last = []; return () => {
    if (!hand.length) { do { hand = KINDS.slice(); for (let i = hand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [hand[i], hand[j]] = [hand[j], hand[i]]; } } while (last.includes(hand[0]) || last.slice(1).includes(hand[1]) || last[2] === hand[2]); }
    const k = hand.shift(); last = [...last, k].slice(-3); return k;
  };
}
