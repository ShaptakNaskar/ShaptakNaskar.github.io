import React from 'react';
import { ARTIST } from '../audio/radio.js';
import { CONTROLS } from './controls.js';

/** What is on the radio: always there, small, brightest when the song has just changed. On a phone, tap it to skip. */
export function NowPlaying({ song, visible, device, onNext }) {
  if (!song) return null; const bars = <span className="zd-bars" aria-hidden="true"><i /><i /><i /></span>, words = <span className="zd-title"><b>{song.title}</b> {ARTIST}</span>;
  return device === 'touch' ? <button type="button" className="zd-song" data-on={visible} key={song.file} onClick={onNext} aria-label={`Playing ${song.title}. Next song`}>{bars}{words}</button>
    : <p className="zd-song" data-on={visible} key={song.file} role="status">{bars}{words}<kbd>{CONTROLS.song[device]}</kbd></p>;
}
