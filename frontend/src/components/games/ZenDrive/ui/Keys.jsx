import React from 'react';
import { CONTROLS } from './controls.js';

export const Keys = ({ what, device }) => <><kbd>{CONTROLS[what][device]}</kbd> {CONTROLS[what].say}</>;
