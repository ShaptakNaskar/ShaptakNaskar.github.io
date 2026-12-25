// The radio: real songs, one at a time, chosen by the hour. Files are streamed when wanted and never before.
// All by Kevin MacLeod (incompetech.com), CC BY 4.0, levelled to the same loudness and compressed.
export const ARTIST = 'Kevin MacLeod';
export const SONGS = [
  { file: 'chill-wave', title: 'Chill Wave', when: 'day' }, { file: 'newer-wave', title: 'Newer Wave', when: 'day' }, { file: 'i-feel-you', title: 'I Feel You', when: 'day' }, { file: 'cold-funk', title: 'Cold Funk', when: 'any' },
  { file: 'dream-culture', title: 'Dream Culture', when: 'any' }, { file: 'space-1990-b', title: 'Space 1990-B', when: 'night' }, { file: 'night-in-venice', title: 'Night in Venice', when: 'night' }, { file: 'ethernight-club', title: 'Ethernight Club', when: 'night' },
];
/** The next song: right for the hour, and not one of the last few. */
export function pickSong(played, night, random = Math.random) {
  const fits = SONGS.filter(s => s.when === 'any' || (s.when === 'night') === night > 0.5), keep = Math.min(3, fits.length - 1), recent = played.slice(-keep).map(s => s.file), pool = fits.filter(s => !recent.includes(s.file)); return pool[Math.floor(random() * pool.length)];
}

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/music/`, HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
export function createRadio(onSong) {
  const played = []; let el = null, gain = null, ctx = null, song = null, rest = 0, on = false, misses = 0, ticket = 0, hour = 0;
  const lose = () => { song = null; rest = 3; misses++; onSong(null); };
  const start = () => { // announced at once, so a skip is seen before the file arrives
    const mine = ++ticket; song = pickSong(played, hour); played.push(song); if (played.length > 6) played.shift(); onSong(song); el.src = `${BASE}${song.file}.mp3`;
    el.play().then(() => { if (mine === ticket) misses = 0; if (!on) el.pause(); }, e => { if (mine === ticket && e.name !== 'AbortError') lose(); });
  };
  return {
    /** Phones only let a player start from a touch, and remember that it did. Call this from the first one. */
    bless() { if (el || typeof Audio === 'undefined') return; el = new Audio(HUSH); el.preload = 'none'; el.play().catch(() => {}); el.addEventListener('ended', () => { if (song) { song = null; rest = 3 + Math.random() * 4; onSong(null); } }); },
    connect(context, out) { if (!el || gain) return; ctx = context; gain = ctx.createGain(); gain.gain.value = 0; ctx.createMediaElementSource(el).connect(gain).connect(out); },
    /** Three songs in a row that will not play means no radio here, and the game's own music takes over. */
    get working() { return misses < 3; }, get song() { return on ? song : null; },
    update(dt, wanted, night) {
      hour = night; if (!gain) return; const go = wanted && misses < 3; gain.gain.setTargetAtTime(go ? 1 : 0, ctx.currentTime, go ? 0.8 : 0.5);
      if (go !== on) { on = go; if (on) { if (song) el.play().catch(() => {}); else rest = 1.2; } else setTimeout(() => { if (!on) el.pause(); }, 1800); }
      if (on && !song) { rest -= dt; if (rest <= 0) start(); }
    },
    next() { if (on) start(); },
    hush(quiet) { if (!el || !song) return; if (quiet) el.pause(); else if (on) el.play().catch(() => {}); },
    dispose() { on = false; if (el) { el.pause(); el.removeAttribute('src'); el.load(); } },
  };
}
