/**
 * Iron Vanguard — Procedural Retro-Synth Action Soundscape (Zero-dependency Web Audio)
 */

const STAGE_MELODIES = [
  // Stage 1: Jungle Drive (E minor heroic)
  [330, 392, 440, 494, 440, 392, 330, 294, 330, 392, 494, 587, 523, 494, 440, 392],
  // Stage 2: Canyon Rush (D minor intense)
  [294, 349, 440, 392, 349, 330, 294, 262, 294, 349, 440, 523, 494, 440, 392, 349],
  // Stage 3: Orbital Assault (C# minor sci-fi)
  [277, 330, 415, 494, 415, 370, 330, 277, 370, 415, 494, 554, 494, 415, 370, 330],
];

const BOSS_MELODY = [220, 233, 220, 196, 220, 262, 247, 220, 294, 277, 262, 247, 220, 196, 185, 196];

export class VanguardAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.step = 0;
    this.stageIndex = 0;
    this.bossMode = false;
    this.playing = false;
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

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.muted) this.stopBgm();
    else if (this.playing) this._ensureBgmLoop();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startBgm(stageIndex = 0, bossMode = false) {
    this.stageIndex = stageIndex % STAGE_MELODIES.length;
    this.bossMode = Boolean(bossMode);
    this.playing = true;
    this._ensureBgmLoop();
  }

  stopBgm() {
    this.playing = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _ensureBgmLoop() {
    if (this.muted) return;
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    const intervalMs = this.bossMode ? 128 : 148;
    this.bgmTimer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const notes = this.bossMode ? BOSS_MELODY : STAGE_MELODIES[this.stageIndex];
      const leadFreq = notes[this.step % notes.length];
      const bassFreq = leadFreq * 0.25;
      this._tone(leadFreq, 'square', 0.042, 0.095);
      if (this.step % 2 === 0) {
        this._tone(bassFreq, 'triangle', 0.075, 0.13);
      }
      if (this.step % 4 === 2) {
        this._noise(0.025, 0.035, 3200);
      }
      this.step += 1;
    }, intervalMs);
  }

  _tone(freq, type = 'square', gainVal = 0.08, dur = 0.09, slideTo = null) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  _noise(gainVal = 0.12, dur = 0.14, filterFreq = 900) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playShot(weaponId = 'DEFAULT') {
    if (weaponId === 'S') {
      this._tone(420, 'sawtooth', 0.09, 0.09, 130);
      this._noise(0.07, 0.06, 2200);
    } else if (weaponId === 'L') {
      this._tone(1180, 'sawtooth', 0.075, 0.14, 340);
    } else if (weaponId === 'F') {
      this._tone(310, 'triangle', 0.09, 0.11, 140);
      this._noise(0.06, 0.09, 1200);
    } else if (weaponId === 'M') {
      this._tone(640, 'square', 0.06, 0.05, 220);
    } else {
      this._tone(540, 'square', 0.065, 0.065, 190);
    }
  }

  playJump() {
    this._tone(240, 'triangle', 0.07, 0.11, 520);
  }

  playEnemyHit() {
    this._tone(190, 'square', 0.06, 0.045, 95);
  }

  playExplosion(big = false) {
    this._noise(big ? 0.22 : 0.13, big ? 0.42 : 0.2, big ? 480 : 950);
    this._tone(big ? 110 : 150, 'sawtooth', big ? 0.12 : 0.07, big ? 0.32 : 0.14, 36);
  }

  playPowerup() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 'triangle', 0.09, 0.1), i * 52);
    });
  }

  playKonami() {
    const notes = [523, 659, 784, 1046, 1318, 1568];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 'square', 0.08, 0.12), i * 65);
    });
  }

  playPlayerHit() {
    this._noise(0.18, 0.26, 700);
    this._tone(260, 'sawtooth', 0.12, 0.28, 65);
  }

  playStageClear() {
    const notes = [392, 494, 587, 784, 659, 784, 1046];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 'square', 0.085, 0.14), i * 95);
    });
  }
}
