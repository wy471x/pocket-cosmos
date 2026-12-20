/**
 * Citadel Dawn — Procedural Fantasy-Tactical Audio Engine (Web Audio)
 */

export class CitadelAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, type = 'triangle', gainVal = 0.08, dur = 0.12, slideTo = null) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playSelect() {
    this._tone(520, 'sine', 0.045, 0.055, 660);
  }

  playCommand(isAttack = false) {
    if (isAttack) this._tone(310, 'sawtooth', 0.055, 0.08, 220);
    else this._tone(440, 'triangle', 0.045, 0.06, 560);
  }

  playSword() {
    this._tone(240, 'sawtooth', 0.04, 0.05, 110);
  }

  playArrow() {
    this._tone(680, 'triangle', 0.04, 0.06, 360);
  }

  playBuild() {
    this._tone(290, 'square', 0.06, 0.08, 390);
    setTimeout(() => this._tone(440, 'triangle', 0.06, 0.1), 70);
  }

  playUnitReady() {
    this._tone(440, 'triangle', 0.07, 0.1);
    setTimeout(() => this._tone(554, 'triangle', 0.07, 0.12), 85);
  }

  playStormBolt() {
    this._tone(880, 'sawtooth', 0.09, 0.18, 190);
  }

  playHolyNova() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'sine', 0.07, 0.16), i * 38);
    });
  }

  playBanner() {
    [330, 440, 659].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'triangle', 0.08, 0.18), i * 70);
    });
  }

  playLevelUp() {
    [440, 554, 659, 880, 1108].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'triangle', 0.085, 0.16), i * 75);
    });
  }

  playVictory() {
    [392, 494, 587, 784, 988].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'triangle', 0.09, 0.22), i * 110);
    });
  }

  playDefeat() {
    [330, 294, 247, 196].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'sawtooth', 0.07, 0.24), i * 140);
    });
  }
}
