/**
 * Talisman Rite — Retro Hong Kong Taoist Folklore Web Audio Synthesizer
 * Synthesizes Sanqing bronze bell, wooden fish clapper, talisman ignition, peachwood sword,
 * Five-Thunder crackle, and temple gong — zero external audio dependencies.
 */

export class TalismanAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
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

  _tone(freq, dur, type = 'sine', vol = 0.14, endFreq = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, vol = 0.12, filterFreq = 1400, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    const t0 = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t0);
  }

  playCardHover() {
    this._noise(0.045, 0.04, 2400);
  }

  playBell() {
    // Classic Taoist Three-Pure Bronze Bell (三清铃)
    this._tone(1046.5, 0.55, 'sine', 0.13);
    this._tone(1568, 0.45, 'triangle', 0.08, null, 0.01);
    this._tone(2093, 0.35, 'sine', 0.05, null, 0.02);
  }

  playTalisman() {
    this._noise(0.22, 0.14, 1600);
    this._tone(620, 0.18, 'triangle', 0.12, 1280);
    this._tone(1320, 0.34, 'sine', 0.1, 880, 0.08);
  }

  playSword() {
    this._noise(0.14, 0.16, 2600);
    this._tone(440, 0.14, 'sawtooth', 0.11, 140);
    this._tone(880, 0.12, 'triangle', 0.09, 320, 0.03);
  }

  playThunder() {
    this._noise(0.55, 0.24, 520);
    this._tone(210, 0.48, 'sawtooth', 0.16, 48);
    this._tone(960, 0.14, 'square', 0.08, 280);
  }

  playWard() {
    // Pentatonic Bagua resonance
    this._tone(392, 0.35, 'triangle', 0.11);
    this._tone(523.25, 0.38, 'sine', 0.11, null, 0.05);
    this._tone(659.25, 0.42, 'sine', 0.1, null, 0.1);
  }

  playJiangshiHit() {
    this._tone(150, 0.26, 'sawtooth', 0.18, 52);
    this._noise(0.18, 0.16, 700);
  }

  playEndTurn() {
    // Taoist wooden fish clapper (木鱼)
    this._tone(580, 0.09, 'sine', 0.14, 340);
    this._tone(740, 0.07, 'triangle', 0.08, 420, 0.09);
  }

  playVictory() {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.42, 'triangle', 0.12, null, i * 0.09));
  }

  playDefeat() {
    this._tone(220, 0.85, 'sine', 0.18, 110);
    this._tone(164.8, 0.9, 'triangle', 0.14, 82, 0.15);
  }
}
