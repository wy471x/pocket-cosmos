/**
 * Skycap Dash — Retro-Modern Procedural Web Audio Synthesizer
 * Zero external audio assets; crisp Mario-inspired chiptune SFX + toggleable cheerful pulse.
 */

export class SkycapAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, duration, type = 'square', gain = 0.14, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + duration);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playJump(isSuper = false) {
    this._tone(isSuper ? 260 : 320, isSuper ? 680 : 760, 0.14, 'square', 0.11);
  }

  playSpring() {
    this._tone(210, 980, 0.24, 'triangle', 0.18);
    this._tone(420, 1240, 0.18, 'square', 0.09, 0.05);
  }

  playCoin() {
    // Classic bright B5 -> E6 double coin chime
    this._tone(987.77, 987.77, 0.075, 'square', 0.12, 0);
    this._tone(1318.51, 1318.51, 0.22, 'square', 0.12, 0.075);
  }

  playBonk() {
    this._tone(180, 95, 0.09, 'triangle', 0.18);
  }

  playBrickBreak() {
    this._tone(280, 75, 0.11, 'sawtooth', 0.16, 0);
    this._tone(200, 60, 0.12, 'square', 0.14, 0.04);
  }

  playStomp(combo = 1) {
    const mult = Math.min(1.8, 1 + (combo - 1) * 0.18);
    this._tone(340 * mult, 620 * mult, 0.09, 'square', 0.14, 0);
    this._tone(520 * mult, 860 * mult, 0.11, 'triangle', 0.14, 0.05);
  }

  playPowerUp() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, i) => this._tone(n, n * 1.01, 0.085, 'square', 0.11, i * 0.055));
  }

  playFireball() {
    this._tone(740, 260, 0.1, 'sawtooth', 0.11);
  }

  playCheckpoint() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n, 0.14, 'triangle', 0.15, i * 0.07));
  }

  playHurt() {
    this._tone(260, 110, 0.22, 'sawtooth', 0.16, 0);
    this._tone(190, 82, 0.24, 'square', 0.13, 0.1);
  }

  playFlagClear() {
    const melody = [
      [523.25, 0.0],
      [659.25, 0.09],
      [783.99, 0.18],
      [1046.5, 0.27],
      [783.99, 0.42],
      [1046.5, 0.54],
    ];
    melody.forEach(([f, d], idx) => {
      this._tone(f, f, idx === melody.length - 1 ? 0.45 : 0.12, 'square', 0.13, d);
    });
  }
}
