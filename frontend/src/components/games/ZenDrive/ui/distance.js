/** Road distance the way a sign would give it, as a number and its unit. */
export function signed(m, mph) { if (mph) { const mi = m / 1609.34; return mi < 0.095 ? [String(Math.max(50, Math.round(m * 1.094 / 50) * 50)), 'yd'] : [mi.toFixed(1), 'mi']; } return m < 995 ? [String(Math.max(10, Math.round(m / 10) * 10)), 'm'] : [(m / 1000).toFixed(1), 'km']; }
export const far = (m, mph) => signed(m, mph).join(' ');
