/**
 * Sleigh Drop — Festive Christmas Eve Web Audio Synthesizer
 * Plays sparkling Jingle Bells celesta combo melodies, sleigh-bell jingles,
 * cozy chimney pops, aurora fever chords, and holiday fanfare — zero dependencies.
 */

// Jingle Bells melody frequencies (E5, E5, E5, E5, E5, E5, E5, G5, C5, D5, E5, F5...)
const JINGLE_BELLS = [
  659.25, 659.25, 659.25,
  659.25, 659.25, 659.25,
  659.25, 783.99, 523.25, 587.33, 659.25,
  698.46, 698.46, 698.46, 698.46,
  698.46, 659.25, 659.25, 659.25,
  659.25, 587.33, 587.33, 659.25, 587.33, 783.99,
];

export class SleighAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.melodyStep = 0;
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

  _bellTone(freq, dur = 0.42, vol = 0.14, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2, t0);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.ctx.destination);
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.02);
    osc2.stop(t0 + dur + 0.02);
  }

  _jingleShake(vol = 0.06, dur = 0.12) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 6200;
    flt.Q.value = 4.5;
    const g = this.ctx.createGain();
    const t0 = this.ctx.currentTime;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  playDrop() {
    this._bellTone(480, 0.14, 0.08);
    this._jingleShake(0.05, 0.09);
  }

  playDelivery(combo = 1, isGolden = false) {
    const note = JINGLE_BELLS[this.melodyStep % JINGLE_BELLS.length];
    this.melodyStep += 1;
    this._bellTone(note, 0.48, 0.16);
    this._bellTone(note * 1.5, 0.36, 0.07, 0.04);
    this._jingleShake(0.07, 0.14);
    if (isGolden || combo >= 5) {
      this._bellTone(note * 2, 0.5, 0.09, 0.08);
    }
  }

  playTreat() {
    this._bellTone(783.99, 0.28, 0.12, 0);
    this._bellTone(1046.5, 0.36, 0.13, 0.07);
    this._jingleShake(0.06, 0.12);
  }

  playCloudBump() {
    this._bellTone(220, 0.22, 0.12);
    this._bellTone(174.6, 0.26, 0.11, 0.06);
  }

  playFever() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._bellTone(f, 0.55, 0.13, i * 0.06));
  }

  playFinish() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    fanfare.forEach((f, i) => this._bellTone(f, 0.52, 0.14, i * 0.1));
  }
}
