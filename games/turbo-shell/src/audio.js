/**
 * Turbo Shell — Procedural Web Audio Synthesizer for High-Speed Snail Racing & Blasting
 */

export class TurboAudio {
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

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(f0, f1, dur, type = 'sawtooth', gain = 0.12, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(28, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playJump() {
    this._tone(240, 740, 0.16, 'triangle', 0.16);
  }

  playBoostPad() {
    this._tone(320, 1180, 0.24, 'sawtooth', 0.12, 0);
    this._tone(480, 1520, 0.22, 'triangle', 0.12, 0.05);
  }

  playMail() {
    this._tone(880, 880, 0.06, 'square', 0.1, 0);
    this._tone(1318.5, 1318.5, 0.15, 'square', 0.1, 0.06);
  }

  playPowerUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n * 1.02, 0.09, 'square', 0.11, i * 0.055));
  }

  playLaser() {
    this._tone(960, 260, 0.085, 'sawtooth', 0.09);
  }

  playRocket() {
    this._tone(420, 120, 0.16, 'sawtooth', 0.13);
    this._tone(680, 210, 0.12, 'square', 0.08, 0.02);
  }

  playExplosion() {
    this._tone(160, 42, 0.22, 'sawtooth', 0.18, 0);
    this._tone(110, 35, 0.26, 'square', 0.12, 0.03);
  }

  playShieldBreak() {
    this._tone(620, 180, 0.22, 'triangle', 0.18);
  }

  playHit() {
    this._tone(200, 62, 0.24, 'sawtooth', 0.18);
  }

  playFinish() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this._tone(n, n, i === notes.length - 1 ? 0.42 : 0.11, 'square', 0.12, i * 0.085));
  }
}
