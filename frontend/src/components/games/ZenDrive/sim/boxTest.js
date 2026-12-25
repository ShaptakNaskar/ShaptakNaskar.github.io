// Temporary: the gearbox from before the drivetrain, for a blind comparison by players. `?box=b` drives it.
// Delete this file, and the branches in arcade.js for cars without a `drive`, once the test is done.
const G6 = [0.235, 0.375, 0.53, 0.69, 0.85, 1.03], G5 = [0.29, 0.46, 0.65, 0.84, 1.03], G4 = [0.33, 0.55, 0.78, 1.03];
const BEFORE = { halcyon: [11.5, G6], tiara: [8.6, G5], phoenix: [12.6, G4], saba: [14.2, G6], lasley: [7.4, G4], bokaroo: [7.2, G4], rally: [12.2, G5], bus: [3.9, G5] };
export const wantsOldBox = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('box') === 'b';
export const oldBox = (id, spec) => !BEFORE[id] ? spec : ({ ...spec, handling: { ...spec.handling, drive: null, launch: BEFORE[id][0], gears: BEFORE[id][1] } });
