// What to press, per device. Used by the one-time hints and the pause screen.
export const CONTROLS = {
  look: { keyboard: 'V', gamepad: 'B', touch: 'Look', say: 'to look through the viewer' }, stop: { keyboard: 'G', gamepad: 'D-pad left', touch: 'Garage', say: 'for the garage' }, sweep: { keyboard: 'W A S D', gamepad: 'Stick', touch: 'Drag', say: 'to search' }, back: { keyboard: 'V', gamepad: 'B', touch: 'Back', say: 'to step away' },
  go: { keyboard: 'W', gamepad: 'RT', touch: 'Go', say: 'to pull away' }, steer: { keyboard: 'A D', gamepad: 'Stick', touch: 'Slide', say: 'to steer' }, drift: { keyboard: 'Space', gamepad: 'A', touch: 'Drift', say: 'while turning, to drift' },
  cruise: { keyboard: 'K', gamepad: 'X', touch: 'Cruise', say: 'to hold this speed' }, reset: { keyboard: 'R', gamepad: 'View', touch: 'Reset', say: 'to get back on the road' },
  song: { keyboard: 'N', gamepad: 'D-pad down', touch: 'Pause', say: 'for the next song' },
  slow: { keyboard: 'S', gamepad: 'LT', touch: 'Brake', say: 'to slow' }, camera: { keyboard: 'C', gamepad: 'Y', touch: 'Camera', say: 'for another view' }, pause: { keyboard: 'Esc', gamepad: 'Menu', touch: 'Pause', say: 'to pull over' },
};
