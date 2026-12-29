// Letters made of points, five wide and seven high, as on an old railway board. Each glyph is seven rows from the top, one
// character a row: 0-9 and a-v stand for 0 to 31, and its five bits are the points from left to right.
const GLYPHS = { A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf', H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hpljhhh', O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe', V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hhha444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', '.': '00000cc', ',': '0000c48', '!': '4444404', '?': 'eh12404', "'": 'c480000', '&': 'cik8lid', '-': '000v000', ':': '0cc0cc0', '%': 'op248j3' };
const LEAD = 10, SPACE = 3; // rows from line to line; columns for a space
export const known = c => c === ' ' || c in GLYPHS;
const strokes = c => { const rows = [...GLYPHS[c]].map(r => parseInt(r, 32)), all = rows.reduce((a, b) => a | b, 0); let l = 0, r = 4; while (!(all & (16 >> l))) l++; while (!(all & (16 >> r))) r--; const out = []; rows.forEach((bits, y) => { for (let x = l; x <= r; x++) if (bits & (16 >> x)) out.push([x - l, y]); }); return { w: r - l + 1, out }; };
/** The points of some lines, centred on 0: x to the reader's right, y up, in steps of one point. */
export function letters(lines) {
  const points = []; let width = 0; const top = ((lines.length - 1) * LEAD + 6) / 2;
  lines.forEach((line, n) => { const row = []; let x = 0; for (const c of line) { if (c === ' ') { x += SPACE; continue; } const s = strokes(c); for (const [a, b] of s.out) row.push([x + a, top - n * LEAD - b]); x += s.w + 1; } const w = Math.max(0, x - 1); width = Math.max(width, w); for (const [a, b] of row) points.push([a - (w - 1) / 2, b]); });
  return { points, width, height: top * 2 + 1 };
}
