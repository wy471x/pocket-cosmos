/**
 * Noel Merge — Sparkling Christmas Music-Box Web Audio Synthesizer
 */

const MERGE_SCALE = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

export class NoelAudio {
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

  _chime(freq, dur = 0.42, vol = 0.14, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const hg = this.ctx.createGain();

    osc.type = 'sine';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    harm.frequency.setValueAtTime(freq * 2, t0);
    hg.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    harm.connect(hg);
    hg.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    harm.start(t0);
    osc.stop(t0 + dur + 0.02);
    harm.stop(t0 + dur + 0.02);
  }

  playDrop() {
    this._chime(440, 0.12, 0.08);
  }

  playMerge(tier, chain = 1) {
    const idx = Math.min(MERGE_SCALE.length - 1, tier + Math.min(3, chain - 1));
    const f = MERGE_SCALE[idx];
    this._chime(f, 0.44, 0.15);
    this._chime(f * 1.25, 0.36, 0.08, 0.045);
    if (tier >= 9) {
      // Grand Christmas Tree / Santa Celebration Chord!
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, i) => this._chime(n, 0.65, 0.12, i * 0.07));
    }
  }

  playShake() {
    [783.99, 987.77, 1174.66, 1567.98].forEach((n, i) => this._chime(n, 0.28, 0.09, i * 0.04));
  }

  playGameOver() {
    [523.25, 493.88, 440, 392].forEach((n, i) => this._chime(n, 0.45, 0.12, i * 0.12));
  }
}
