/**
 * Mirage Cloister — Monument Valley-inspired Procedural Soundscape
 * Built cleanly on SafeAudioKit (DynamicsCompressor, anti-clipping, host mute/pause support).
 */

import { SafeAudioKit } from '../kits/SafeAudioKit.js';

const PENTATONIC = [
  293.66, 329.63, 369.99, 440.0, 493.88,
  587.33, 659.25, 739.99, 880.0,
];

const AMBIENT_LOOP = [
  293.66, 440.0, 369.99, 493.88,
  329.63, 440.0, 587.33, 493.88,
  293.66, 369.99, 440.0, 329.63,
  293.66, 440.0, 369.99, 293.66,
];

export class CloisterAudio {
  constructor() {
    this.kit = new SafeAudioKit({
      masterVolume: 0.72,
      bgmVolume: 0.2,
      sfxVolume: 0.65,
      maxVoices: 14,
    });
    this._stepCounter = 0;
  }

  unlock() {
    const ok = this.kit.unlock();
    if (ok && !this.kit.bgmRunning) {
      this.kit.startSynthBgm({ bpm: 74, notes: AMBIENT_LOOP });
    }
    return ok;
  }

  setMuted(muted) {
    return this.kit.setMuted(muted);
  }

  toggleMute() {
    return this.kit.toggleMute();
  }

  isMuted() {
    return this.kit.muted;
  }

  setPaused(paused) {
    this.kit.setPaused(paused);
  }

  playTileTap() {
    this.unlock();
    this.kit.playTone({ freq: 587.33, endFreq: 659.25, duration: 0.08, type: 'sine', gain: 0.14 });
  }

  playInvalidTap() {
    this.unlock();
    this.kit.playTone({ freq: 220, endFreq: 185, duration: 0.09, type: 'triangle', gain: 0.1 });
  }

  playFootstep(edgeType = 'flat') {
    if (!this.kit.unlocked) return;
    const note = PENTATONIC[this._stepCounter % PENTATONIC.length];
    this._stepCounter += 1;
    if (edgeType === 'portal') {
      this.playPortal();
    } else if (edgeType === 'illusion') {
      this.kit.playTone({ freq: note, endFreq: note * 1.005, duration: 0.34, type: 'sine', gain: 0.18 });
      this.kit.playTone({ freq: note * 1.5, endFreq: note * 1.5, duration: 0.42, type: 'triangle', gain: 0.14 });
    } else {
      this.kit.playTone({ freq: note, endFreq: note * 0.99, duration: 0.11, type: 'triangle', gain: 0.11 });
    }
  }

  playPortal() {
    this.unlock();
    this.kit.playTone({ freq: 392.0, endFreq: 783.99, duration: 0.28, type: 'sine', gain: 0.17 });
    globalThis.setTimeout(() => {
      this.kit.playTone({ freq: 587.33, endFreq: 880.0, duration: 0.34, type: 'triangle', gain: 0.14 });
    }, 80);
  }

  playMechanismMove() {
    this.unlock();
    this.kit.playTone({ freq: 196, endFreq: 146.83, duration: 0.08, type: 'triangle', gain: 0.16 });
  }

  playIllusionSnap() {
    this.unlock();
    const chord = [440.0, 587.33, 739.99, 880.0];
    chord.forEach((freq, idx) => {
      globalThis.setTimeout(() => {
        this.kit.playTone({ freq, endFreq: freq, duration: 0.52, type: 'sine', gain: 0.15 });
      }, idx * 45);
    });
  }

  playSwitch() {
    this.unlock();
    const notes = [369.99, 493.88, 739.99];
    notes.forEach((freq, idx) => {
      globalThis.setTimeout(() => {
        this.kit.playTone({ freq, endFreq: freq * 1.003, duration: 0.45, type: 'triangle', gain: 0.17 });
      }, idx * 65);
    });
  }

  playChapterComplete() {
    this.unlock();
    const arpeggio = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    arpeggio.forEach((freq, idx) => {
      globalThis.setTimeout(() => {
        this.kit.playTone({ freq, endFreq: freq, duration: 0.68, type: 'sine', gain: 0.18 });
      }, idx * 90);
    });
  }

  getHealth() {
    return this.kit.getAudioHealth();
  }
}
