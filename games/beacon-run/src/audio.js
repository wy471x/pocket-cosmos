/**
 * Beacon Run — Procedural Ancient Great Wall Web Audio Synthesizer
 * Pentatonic brass-coin chimes, taiko war-drum stumble beats, swooshes, and flame dash SFX.
 */

export class BeaconAudio {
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

  _tone(f0, f1, dur, type = 'triangle', gain = 0.13, delay = 0) {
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

  playLane() {
    this._tone(340, 520, 0.06, 'sine', 0.09);
  }

  playJump() {
    this._tone(260, 660, 0.14, 'triangle', 0.15);
  }

  playSlide() {
    this._tone(420, 140, 0.15, 'sawtooth', 0.08);
  }

  playTurn() {
    // Crisp wind-whip + pentatonic accent on 90-degree Watchtower turn
    this._tone(392, 587.33, 0.1, 'triangle', 0.14, 0);
    this._tone(783.99, 880, 0.11, 'sine', 0.11, 0.04);
  }

  playCoin(streak = 0) {
    const scale = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
    const f = scale[streak % scale.length];
    this._tone(f, f * 1.01, 0.09, 'sine', 0.12, 0);
    this._tone(f * 1.5, f * 1.5, 0.11, 'triangle', 0.07, 0.03);
  }

  playPowerUp() {
    const notes = [523.25, 587.33, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, n, 0.12, 'triangle', 0.13, i * 0.06));
  }

  playShieldBreak() {
    this._tone(680, 240, 0.22, 'triangle', 0.18);
  }

  playStumble() {
    // Deep war-drum thud + bronze beast roar
    this._tone(130, 55, 0.22, 'sawtooth', 0.2, 0);
    this._tone(95, 48, 0.28, 'triangle', 0.18, 0.06);
  }

  playGameOver() {
    const notes = [392, 329.63, 293.66, 220];
    notes.forEach((n, i) => this._tone(n, n * 0.94, 0.22, 'sawtooth', 0.13, i * 0.11));
  }
}
