/**
 * Beat Pulse — 4-Lane Synthwave Rhythm Tap Game
 * Crisp perspective highway (640x540), 3 original Web Audio synthesized tracks,
 * tight PERFECT/GREAT/GOOD/MISS timing windows, glowing lane lasers, and S/A/B/C ranks.
 */

import { createCasualShell } from '../../../shared/casual-shell.js';

const GAME_ID = 'beat-pulse';
const SAVE_KEY = 'pocket_cosmos_beat_pulse_v1';

const LOGICAL_W = 640;
const LOGICAL_H = 540;

const HORIZON_Y = 104;
const HIT_Y = 448;
const BOTTOM_Y = 532;
const TOP_LEFT = 224;
const TOP_RIGHT = 416;
const HIT_LEFT = 82;
const HIT_RIGHT = 558;
const PERSP_K = 0.34;

const LANE_KEYS = ['d', 'f', 'j', 'k'];
const LANE_LABELS = ['D', 'F', 'J', 'K'];
const LANE_COLORS = ['#ec4899', '#22d3ee', '#c084fc', '#fbbf24'];
const LANE_GLOW = [
  'rgba(236, 72, 153, 0.85)',
  'rgba(34, 211, 238, 0.85)',
  'rgba(192, 132, 252, 0.85)',
  'rgba(251, 191, 36, 0.85)',
];

// Timing windows in seconds
const WIN_PERFECT = 0.062;
const WIN_GREAT = 0.118;
const WIN_GOOD = 0.178;

const SCORE_PERFECT = 300;
const SCORE_GREAT = 180;
const SCORE_GOOD = 80;

const LEAD_IN_SEC = 1.65;

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// 3 Original Synthwave Tracks (~45 seconds each)
const TRACKS = [
  {
    id: 'neon-drift',
    name: 'Neon Drift',
    label: 'Neon Drift · 112 BPM',
    bpm: 112,
    totalBeats: 84, // 45.0s
    approachTime: 1.52,
    difficulty: 'CHILL',
    bassRoots: [45, 45, 41, 41, 48, 48, 43, 43], // Am - F - C - G
    leadScale: [69, 72, 74, 76, 79, 81, 84],
    pattern: [
      // bar 0 (4 beats)
      [0.0, 0], [1.0, 1], [2.0, 2], [3.0, 3],
      // bar 1
      [4.0, 0], [4.5, 1], [5.5, 2], [6.0, 3], [7.0, 2],
      // bar 2
      [8.0, 1], [9.0, 2], [9.5, 3], [10.0, 1], [11.0, 0], [11.5, 2],
      // bar 3
      [12.0, 0], [12.0, 3], [13.0, 1], [13.5, 2], [14.0, 3], [15.0, 1],
    ],
    melodySteps: [0, -1, 2, 3, 4, -1, 3, 2, 1, -1, 2, 4, 5, -1, 4, 2],
  },
  {
    id: 'starlight-rush',
    name: 'Starlight Rush',
    label: 'Starlight Rush · 128 BPM',
    bpm: 128,
    totalBeats: 96, // 45.0s
    approachTime: 1.35,
    difficulty: 'PULSE',
    bassRoots: [48, 48, 44, 44, 46, 46, 43, 43], // Cm - Ab - Bb - G
    leadScale: [72, 74, 75, 79, 80, 84, 86],
    pattern: [
      [0.0, 0], [0.5, 1], [1.0, 2], [1.5, 3], [2.0, 1], [3.0, 2], [3.5, 0],
      [4.0, 3], [4.5, 2], [5.0, 1], [6.0, 0], [6.0, 3], [7.0, 1], [7.5, 2],
      [8.0, 0], [8.5, 2], [9.0, 1], [9.5, 3], [10.0, 2], [10.5, 0], [11.0, 3], [11.5, 1],
      [12.0, 1], [12.0, 2], [13.0, 0], [13.5, 3], [14.0, 2], [14.5, 1], [15.0, 0], [15.5, 3],
    ],
    melodySteps: [0, 2, 3, 5, 4, 3, 2, 1, 3, 4, 5, 6, 5, 3, 2, 0],
  },
  {
    id: 'hypernova',
    name: 'Hypernova',
    label: 'Hypernova · 142 BPM',
    bpm: 142,
    totalBeats: 106, // 44.8s
    approachTime: 1.2,
    difficulty: 'OVERDRIVE',
    bassRoots: [42, 42, 47, 47, 45, 45, 44, 44], // F#m - B - A - G#
    leadScale: [66, 69, 71, 73, 76, 78, 81],
    pattern: [
      [0.0, 0], [0.5, 1], [1.0, 2], [1.5, 3], [2.0, 2], [2.5, 1], [3.0, 0], [3.5, 3],
      [4.0, 1], [4.0, 2], [5.0, 0], [5.5, 1], [6.0, 3], [6.5, 2], [7.0, 0], [7.5, 3],
      [8.0, 0], [8.5, 2], [9.0, 1], [9.5, 3], [10.0, 0], [10.5, 1], [11.0, 2], [11.5, 3],
      [12.0, 0], [12.0, 3], [12.5, 1], [13.0, 2], [13.5, 0], [14.0, 3], [14.5, 1], [15.0, 2], [15.5, 0],
    ],
    melodySteps: [0, 3, 4, 5, 6, 4, 3, 1, 2, 4, 5, 3, 6, 5, 4, 2],
  },
];

function buildTrackChart(track) {
  const beatDur = 60 / track.bpm;
  const notes = [];
  let id = 1;
  const playableBeats = track.totalBeats - 4; // leave smooth outro bar
  const cycleLen = 16;

  for (let cycleStart = 0; cycleStart < playableBeats; cycleStart += cycleLen) {
    const cycleIdx = Math.floor(cycleStart / cycleLen);
    for (const [offset, baseLane] of track.pattern) {
      const beat = cycleStart + offset;
      if (beat >= playableBeats) continue;
      // Rotate pattern gently across sections for variety & musical phrasing
      const mirror = cycleIdx % 2 === 1;
      const lane = mirror ? 3 - baseLane : baseLane;
      const time = LEAD_IN_SEC + beat * beatDur;
      notes.push({
        id: id++,
        beat,
        lane,
        time,
        hit: false,
        missed: false,
      });
    }
  }

  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  const duration = LEAD_IN_SEC + track.totalBeats * beatDur;
  return { notes, beatDur, duration };
}

function projectPerspective(u) {
  // True perspective interpolation: u=0 at horizon, u=1 at hit line, u>1 past hit line
  const denom = Math.max(0.14, 1 - (1 - PERSP_K) * u);
  return (PERSP_K * u) / denom;
}

function highwayBoundsAtP(p) {
  const y = HORIZON_Y + (HIT_Y - HORIZON_Y) * p;
  const left = TOP_LEFT + (HIT_LEFT - TOP_LEFT) * p;
  const right = TOP_RIGHT + (HIT_RIGHT - TOP_RIGHT) * p;
  return { y, left, right, width: right - left };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function computeRank(accuracy) {
  if (accuracy >= 94) return 'S';
  if (accuracy >= 85) return 'A';
  if (accuracy >= 72) return 'B';
  return 'C';
}

class SynthwaveEngine {
  constructor(casualAudio) {
    this.audio = casualAudio;
    this.noiseBuffer = null;
  }

  _ensureNoise(ctx) {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  _getCtx() {
    if (this.audio.muted) return null;
    this.audio.unlock();
    return this.audio.ctx || null;
  }

  scheduleStep(track, stepIndex, when) {
    const ctx = this._getCtx();
    if (!ctx) return;
    const t = Math.max(ctx.currentTime + 0.004, when || 0);

    const stepInBar = stepIndex % 8; // 8th-note grid (2 steps per beat)
    const barIndex = Math.floor(stepIndex / 8);
    const rootMidi = track.bassRoots[barIndex % track.bassRoots.length];
    const bassFreq = midiToFreq(rootMidi);

    // 1. Kick on beats 0 and 2 (and syncopated extra kick on Hypernova)
    if (stepInBar === 0 || stepInBar === 4 || (track.bpm >= 140 && stepInBar === 6)) {
      this._kick(ctx, t);
    }

    // 2. Snare on beats 1 and 3 (steps 2 and 6)
    if (stepInBar === 2 || stepInBar === 6) {
      this._snare(ctx, t);
    }

    // 3. Crisp closed hi-hat on 8ths
    this._hihat(ctx, t, stepInBar % 2 === 1 ? 0.055 : 0.032);

    // 4. Driving synthwave octave bassline
    const octaveUp = stepInBar % 2 === 1 ? 2 : 1;
    this._bass(ctx, t, bassFreq * octaveUp, (60 / track.bpm) * 0.46);

    // 5. Lead synth / arpeggio motif
    const melIdx = track.melodySteps[stepIndex % track.melodySteps.length];
    if (melIdx >= 0) {
      const noteMidi = track.leadScale[melIdx % track.leadScale.length];
      this._lead(ctx, t, midiToFreq(noteMidi), (60 / track.bpm) * 0.44);
    }
  }

  playHitFeedback(lane, track, grade) {
    const ctx = this._getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (grade === 'MISS') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
      return;
    }

    const scale = track.leadScale;
    const freq = midiToFreq(scale[(lane * 2) % scale.length] + 12);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = grade === 'PERFECT' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (grade === 'PERFECT') {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.09);
    }
    const vol = grade === 'PERFECT' ? 0.09 : grade === 'GREAT' ? 0.07 : 0.05;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  _kick(ctx, t) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  _snare(ctx, t) {
    const src = ctx.createBufferSource();
    src.buffer = this._ensureNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, t);
    filter.Q.setValueAtTime(0.8, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.14);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, t);
    body.frequency.exponentialRampToValueAtTime(105, t + 0.08);
    bg.gain.setValueAtTime(0.09, t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    body.connect(bg);
    bg.connect(ctx.destination);
    body.start(t);
    body.stop(t + 0.1);
  }

  _hihat(ctx, t, vol) {
    const src = ctx.createBufferSource();
    src.buffer = this._ensureNoise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7200, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.05);
  }

  _bass(ctx, t, freq, dur) {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(640, t);
    filt.frequency.exponentialRampToValueAtTime(210, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _lead(ctx, t, freq, dur) {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2200, t);
    filt.frequency.exponentialRampToValueAtTime(950, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.048, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

class BeatPulseApp {
  constructor() {
    this.trackIndex = 0;
    this.phase = 'title'; // 'title' | 'playing' | 'ended' | 'demo'
    this.demoMode = false;

    this.chart = buildTrackChart(TRACKS[0]);
    this.songTime = 0;
    this.nextAudioStep = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };

    this.lanePressed = [false, false, false, false];
    this.laneFlash = [0, 0, 0, 0];
    this.receptorPulse = [0, 0, 0, 0];
    this.judgement = null; // { text, color, combo, age, scale }
    this.particles = [];
    this.eqBars = new Array(24).fill(0.16);
    this.bgTime = 0;

    this.shell = createCasualShell({
      gameId: GAME_ID,
      title: 'Beat Pulse',
      icon: '🎵',
      kicker: 'SYNTHWAVE 4-LANE RHYTHM ARCADE',
      description:
        'Ride the neon perspective highway! Tap D · F · J · K (or click/tap the 4 lane pads) in lockstep with three original live-synthesized synthwave tracks to stack combos and chase an S Rank.',
      ctaLabel: 'DROP THE BEAT ➜',
      guides: [
        { title: '🎹 4-Lane Receptors', text: 'Tap D, F, J, K or press/tap directly on the 4 neon lane pads as notes cross the glow line.' },
        { title: '⚡ Tight Timing', text: 'Nail PERFECT (300), GREAT (180), or GOOD (80) windows to build blazing neon combos.' },
        { title: '🎛 3 Live Tracks', text: 'Switch between Neon Drift (112 BPM), Starlight Rush (128 BPM), and Hypernova (142 BPM).' },
        { title: '🏆 S / A / B / C Rank', text: 'Hold high accuracy across the 45-second drop to lock in an S Rank on the leaderboard.' },
      ],
      hudPills: [
        { id: 'score', label: 'SCORE', value: '0' },
        { id: 'combo', label: 'COMBO', value: '0×' },
        { id: 'acc', label: 'ACC', value: '100%' },
        { id: 'best', label: 'BEST', value: '0' },
      ],
      saveKey: SAVE_KEY,
      defaultName: 'Synth Pilot',
      extraColLabel: 'Rank',
      onStart: () => this.startTrack(this.trackIndex),
      onRestart: () => this.startTrack(this.trackIndex),
      onHome: () => {
        this.phase = 'title';
        this.demoMode = false;
      },
      getEntryStats: (s) => `BEST SCORE ${s.bestScore.toLocaleString()} · TRACKS PLAYED ${s.plays}`,
    });

    this.synth = new SynthwaveEngine(this.shell.audio);
    this._buildStage();
    this._setupBgCanvas();
    this._bindInput();
    this._syncHud();

    this._lastTs = performance.now();
    this._raf = requestAnimationFrame((ts) => this._frame(ts));
  }

  _buildStage() {
    const layout = document.createElement('div');
    layout.className = 'bp-layout';
    layout.innerHTML = `
      <div class="bp-track-bar" id="bp-track-bar">
        ${TRACKS.map(
          (t, i) =>
            `<button class="bp-track-btn ${i === 0 ? 'active' : ''}" data-track="${i}" type="button">♪ ${t.label}</button>`,
        ).join('')}
      </div>
      <div class="bp-canvas-frame">
        <canvas id="bp-canvas"></canvas>
      </div>
      <div class="bp-hint">KEYS <strong>D · F · J · K</strong> OR CLICK / TAP ANY LANE PAD</div>
    `;
    this.shell.stage.appendChild(layout);

    this.canvas = document.getElementById('bp-canvas');
    this.ctx = this.canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = LOGICAL_W * dpr;
    this.canvas.height = LOGICAL_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.trackButtons = Array.from(layout.querySelectorAll('.bp-track-btn'));
    this.trackButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.track) || 0;
        this.shell.audio.unlock();
        this.startTrack(idx);
      });
    });
  }

  _setupBgCanvas() {
    this.bgCanvas = document.getElementById('bg-pulse-canvas');
    this.bgCtx = this.bgCanvas ? this.bgCanvas.getContext('2d') : null;
    const resize = () => {
      if (!this.bgCanvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.bgCanvas.width = Math.floor(window.innerWidth * dpr);
      this.bgCanvas.height = Math.floor(window.innerHeight * dpr);
      this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
  }

  _bindInput() {
    window.addEventListener('keydown', (e) => {
      if (this.phase !== 'playing' || this.shell.isModalOpen()) return;
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      const lane = LANE_KEYS.indexOf(key);
      if (lane !== -1) {
        e.preventDefault();
        this.lanePressed[lane] = true;
        this.triggerLane(lane);
      }
    });

    window.addEventListener('keyup', (e) => {
      const lane = LANE_KEYS.indexOf(e.key.toLowerCase());
      if (lane !== -1) this.lanePressed[lane] = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'playing') return;
      e.preventDefault();
      this.shell.audio.unlock();
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
      const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
      const lane = this._laneFromPoint(x, y);
      if (lane !== -1) {
        this.lanePressed[lane] = true;
        this.triggerLane(lane);
        setTimeout(() => {
          this.lanePressed[lane] = false;
        }, 120);
      }
    });
  }

  _laneFromPoint(x, y) {
    // Map point smoothly using perspective width at y (clamped to hit zone when tapping bottom)
    const p = clamp((y - HORIZON_Y) / (HIT_Y - HORIZON_Y), 0.2, 1.15);
    const { left, width } = highwayBoundsAtP(p);
    // Allow generous outer margin on lanes 0 and 3 for effortless taps
    const rel = (x - left) / width;
    if (rel < -0.15 || rel > 1.15) return -1;
    return clamp(Math.floor(rel * 4), 0, 3);
  }

  startTrack(index = 0, { silent = false } = {}) {
    this.trackIndex = clamp(index, 0, TRACKS.length - 1);
    const track = TRACKS[this.trackIndex];
    this.chart = buildTrackChart(track);
    this.phase = 'playing';
    this.demoMode = false;
    this.songTime = 0;
    this.nextAudioStep = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    this.lanePressed = [false, false, false, false];
    this.laneFlash = [0, 0, 0, 0];
    this.receptorPulse = [0, 0, 0, 0];
    this.judgement = null;
    this.particles = [];
    this.eqBars.fill(0.2);

    this.trackButtons.forEach((btn, i) => btn.classList.toggle('active', i === this.trackIndex));
    this._syncHud();
    if (!silent) {
      this.shell.showToast(`♪ ${track.label} — ${track.difficulty}`);
    }
  }

  getAccuracy() {
    const { perfect, great, good, miss } = this.counts;
    const total = perfect + great + good + miss;
    if (total === 0) return 100;
    const weighted = perfect * 1 + great * 0.75 + good * 0.4;
    return (weighted / total) * 100;
  }

  _syncHud() {
    const best = Math.max(this.shell.getSave().bestScore, this.score);
    this.shell.setHud('score', this.score.toLocaleString());
    this.shell.setHud('combo', `${this.combo}×`);
    this.shell.setHud('acc', `${this.getAccuracy().toFixed(1)}%`);
    this.shell.setHud('best', best.toLocaleString());
  }

  triggerLane(lane, customTime = null, { silent = false } = {}) {
    const now = customTime !== null ? customTime : this.songTime;
    const track = TRACKS[this.trackIndex];
    this.laneFlash[lane] = 1;
    this.receptorPulse[lane] = 1;

    // Find closest unhit, unmissed note in this lane within GOOD window
    let bestNote = null;
    let bestAbs = Infinity;
    for (const note of this.chart.notes) {
      if (note.hit || note.missed || note.lane !== lane) continue;
      const absDt = Math.abs(now - note.time);
      if (absDt <= WIN_GOOD && absDt < bestAbs) {
        bestAbs = absDt;
        bestNote = note;
      }
      if (note.time > now + WIN_GOOD) break;
    }

    if (!bestNote) {
      return { hit: false, grade: null };
    }

    bestNote.hit = true;
    let grade = 'GOOD';
    let pts = SCORE_GOOD;
    let color = '#38bdf8';

    if (bestAbs <= WIN_PERFECT) {
      grade = 'PERFECT';
      pts = SCORE_PERFECT;
      color = '#22d3ee';
      this.counts.perfect += 1;
    } else if (bestAbs <= WIN_GREAT) {
      grade = 'GREAT';
      pts = SCORE_GREAT;
      color = '#ec4899';
      this.counts.great += 1;
    } else {
      this.counts.good += 1;
    }

    this.score += pts;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    this.judgement = {
      text: `${grade}!`,
      color,
      combo: this.combo,
      age: 0,
    };

    this._spawnHitParticles(lane, grade === 'PERFECT' ? 18 : 11);
    this._bumpEq(lane);
    if (!silent) {
      this.synth.playHitFeedback(lane, track, grade);
    }
    this._syncHud();
    return { hit: true, grade, points: pts, note: bestNote };
  }

  _checkExpiredNotes({ silent = false } = {}) {
    const track = TRACKS[this.trackIndex];
    let missedAny = 0;
    for (const note of this.chart.notes) {
      if (note.hit || note.missed) continue;
      if (this.songTime - note.time > WIN_GOOD) {
        note.missed = true;
        this.counts.miss += 1;
        this.combo = 0;
        missedAny += 1;
        this.judgement = {
          text: 'MISS',
          color: '#fb7185',
          combo: 0,
          age: 0,
        };
        if (!silent) {
          this.synth.playHitFeedback(note.lane, track, 'MISS');
        }
      } else if (note.time > this.songTime) {
        break;
      }
    }
    if (missedAny > 0) this._syncHud();
    return missedAny;
  }

  _spawnHitParticles(lane, count) {
    const laneW = (HIT_RIGHT - HIT_LEFT) / 4;
    const cx = HIT_LEFT + laneW * (lane + 0.5);
    const color = LANE_COLORS[lane];
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 95 + Math.random() * 210;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 34,
        y: HIT_Y + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        r: 2.2 + Math.random() * 3.6,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.67,
        color: i % 3 === 0 ? '#ffffff' : color,
      });
    }
  }

  _bumpEq(lane) {
    const base = lane * 6 + 2;
    for (let i = -3; i <= 3; i += 1) {
      const idx = clamp(base + i, 0, this.eqBars.length - 1);
      const boost = Math.max(0, 0.85 - Math.abs(i) * 0.2);
      this.eqBars[idx] = Math.min(1, Math.max(this.eqBars[idx], boost));
    }
  }

  _scheduleMusic() {
    const track = TRACKS[this.trackIndex];
    const stepDur = (60 / track.bpm) / 2; // 8th-note steps
    const totalSteps = track.totalBeats * 2;
    const ctx = this.shell.audio.ctx;

    while (this.nextAudioStep < totalSteps) {
      const stepSongTime = LEAD_IN_SEC + this.nextAudioStep * stepDur;
      const dtAhead = stepSongTime - this.songTime;
      if (dtAhead > 0.13) break;
      if (dtAhead >= -0.05) {
        const when = ctx ? Math.max(ctx.currentTime + 0.005, ctx.currentTime + dtAhead) : 0;
        this.synth.scheduleStep(track, this.nextAudioStep, when);
        // Pulse equalizer bars on kicks/snares
        if (this.nextAudioStep % 4 === 0) {
          for (let i = 0; i < this.eqBars.length; i += 1) {
            const distFromEdge = Math.min(i, this.eqBars.length - 1 - i);
            const pulse = 0.42 + Math.sin(i * 0.7 + this.nextAudioStep) * 0.24 + (distFromEdge < 5 ? 0.22 : 0);
            this.eqBars[i] = Math.max(this.eqBars[i], clamp(pulse, 0.25, 0.96));
          }
        }
      }
      this.nextAudioStep += 1;
    }
  }

  _finishTrack() {
    this.phase = 'ended';
    const track = TRACKS[this.trackIndex];
    const acc = this.getAccuracy();
    const rank = computeRank(acc);
    if (rank === 'S' || rank === 'A') {
      this.shell.audio.win();
    } else {
      this.shell.audio.combo(3);
    }
    this.shell.recordResult({
      score: this.score,
      extra: `${rank} · ${acc.toFixed(1)}%`,
      stage: this.trackIndex + 1,
      cleared: rank !== 'C',
      tag: `${track.label.toUpperCase()} COMPLETE`,
      heading: `RANK ${rank} · ${acc.toFixed(1)}%`,
      summary: `Score ${this.score.toLocaleString()} · Max Combo ${this.maxCombo}× · PERFECT ${this.counts.perfect} · GREAT ${this.counts.great} · GOOD ${this.counts.good} · MISS ${this.counts.miss}`,
    });
  }

  _update(dt) {
    this.bgTime += dt;

    for (let i = 0; i < 4; i += 1) {
      this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 4.4);
      this.receptorPulse[i] = Math.max(0, this.receptorPulse[i] - dt * 5.2);
    }

    for (let i = 0; i < this.eqBars.length; i += 1) {
      const floor = this.demoMode
        ? 0.28 + 0.34 * Math.abs(Math.sin(this.bgTime * 3.4 + i * 0.42))
        : 0.1 + 0.08 * Math.abs(Math.sin(this.bgTime * 2.1 + i * 0.5));
      this.eqBars[i] = Math.max(floor, this.eqBars[i] - dt * 1.45);
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (this.judgement && !this.demoMode) {
      this.judgement.age += dt;
      if (this.judgement.age > 0.72) this.judgement = null;
    }

    if (this.phase === 'playing') {
      this.songTime += dt;
      this._scheduleMusic();
      this._checkExpiredNotes();
      if (this.songTime >= this.chart.duration) {
        this._finishTrack();
      }
    } else if (this.demoMode) {
      // Keep demo visuals subtly alive
      this.laneFlash[0] = 0.78 + 0.12 * Math.sin(this.bgTime * 7);
      this.laneFlash[2] = 0.72 + 0.12 * Math.cos(this.bgTime * 6);
      this.receptorPulse[0] = 0.65;
      this.receptorPulse[2] = 0.55;
    }
  }

  _drawBg() {
    if (!this.bgCtx) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = this.bgCtx;
    ctx.clearRect(0, 0, w, h);

    // Subtle synthwave horizon grid behind entry/stage
    const horizon = h * 0.58;
    ctx.save();
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.14)';
    ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * 38, horizon);
      ctx.lineTo(w * 0.5 + i * 185, h);
      ctx.stroke();
    }
    const scroll = (this.bgTime * 0.7) % 1;
    for (let r = 0; r < 10; r += 1) {
      const u = (r + scroll) / 10;
      const y = horizon + Math.pow(u, 1.8) * (h - horizon);
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.06 + u * 0.14})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _draw() {
    const ctx = this.ctx;
    const track = TRACKS[this.trackIndex];
    const beatDur = this.chart.beatDur;
    const beatPhase = ((this.songTime - LEAD_IN_SEC) / beatDur) % 1;
    const beatGlow = this.songTime >= LEAD_IN_SEC ? Math.pow(1 - Math.abs(beatPhase), 3) : 0.2;

    // 1. Club backdrop gradient
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    sky.addColorStop(0, '#0a0319');
    sky.addColorStop(0.22, '#1e0938');
    sky.addColorStop(0.55, '#130626');
    sky.addColorStop(1, '#080212');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // 2. Synthwave horizon sun glow
    const sunGrad = ctx.createRadialGradient(LOGICAL_W / 2, HORIZON_Y, 10, LOGICAL_W / 2, HORIZON_Y, 210);
    sunGrad.addColorStop(0, `rgba(236, 72, 153, ${0.42 + beatGlow * 0.2})`);
    sunGrad.addColorStop(0.45, 'rgba(34, 211, 238, 0.14)');
    sunGrad.addColorStop(1, 'rgba(16, 6, 31, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, LOGICAL_W, HORIZON_Y + 180);

    // 3. Club Equalizer Spectrum Bars behind horizon
    const eqCount = this.eqBars.length;
    const eqAreaW = 540;
    const eqStartX = (LOGICAL_W - eqAreaW) / 2;
    const eqBarW = eqAreaW / eqCount - 4;
    for (let i = 0; i < eqCount; i += 1) {
      const val = this.eqBars[i];
      const barH = Math.max(6, val * 76);
      const x = eqStartX + i * (eqAreaW / eqCount) + 2;
      const y = HORIZON_Y - barH + 2;
      const g = ctx.createLinearGradient(x, y, x, HORIZON_Y + 2);
      g.addColorStop(0, '#22d3ee');
      g.addColorStop(0.55, '#ec4899');
      g.addColorStop(1, 'rgba(236, 72, 153, 0.25)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, eqBarW, barH, [3, 3, 0, 0]);
      ctx.fill();
    }

    // 4. Perspective Highway Surface
    const botP = (BOTTOM_Y - HORIZON_Y) / (HIT_Y - HORIZON_Y);
    const bot = highwayBoundsAtP(botP);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(TOP_LEFT, HORIZON_Y);
    ctx.lineTo(TOP_RIGHT, HORIZON_Y);
    ctx.lineTo(bot.right, BOTTOM_Y);
    ctx.lineTo(bot.left, BOTTOM_Y);
    ctx.closePath();

    const roadGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, BOTTOM_Y);
    roadGrad.addColorStop(0, 'rgba(20, 8, 42, 0.92)');
    roadGrad.addColorStop(0.55, 'rgba(14, 5, 30, 0.96)');
    roadGrad.addColorStop(1, 'rgba(28, 10, 52, 0.98)');
    ctx.fillStyle = roadGrad;
    ctx.fill();

    // Clip to highway for beat lines & lane laser flashes
    ctx.clip();

    // Active Lane Laser Flash Beams
    for (let lane = 0; lane < 4; lane += 1) {
      const flash = Math.max(this.laneFlash[lane], this.lanePressed[lane] ? 0.55 : 0);
      if (flash <= 0.01) continue;
      const tL = TOP_LEFT + ((TOP_RIGHT - TOP_LEFT) / 4) * lane;
      const tR = TOP_LEFT + ((TOP_RIGHT - TOP_LEFT) / 4) * (lane + 1);
      const bL = bot.left + (bot.width / 4) * lane;
      const bR = bot.left + (bot.width / 4) * (lane + 1);
      const beam = ctx.createLinearGradient(0, HIT_Y + 30, 0, HORIZON_Y);
      beam.addColorStop(0, LANE_GLOW[lane].replace('0.85', String((0.48 * flash).toFixed(2))));
      beam.addColorStop(0.45, LANE_GLOW[lane].replace('0.85', String((0.22 * flash).toFixed(2))));
      beam.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(tL, HORIZON_Y);
      ctx.lineTo(tR, HORIZON_Y);
      ctx.lineTo(bR, BOTTOM_Y);
      ctx.lineTo(bL, BOTTOM_Y);
      ctx.closePath();
      ctx.fill();
    }

    // Scrolling Beat Horizontal Measure Lines
    const firstBeat = Math.floor((this.songTime - LEAD_IN_SEC - 0.3) / beatDur);
    const lastBeat = Math.ceil((this.songTime - LEAD_IN_SEC + track.approachTime) / beatDur);
    for (let b = firstBeat; b <= lastBeat; b += 1) {
      const tBeat = LEAD_IN_SEC + b * beatDur;
      const u = 1 - (tBeat - this.songTime) / track.approachTime;
      if (u < 0 || u > 1.12) continue;
      const p = projectPerspective(u);
      const row = highwayBoundsAtP(p);
      const isMeasure = ((b % 4) + 4) % 4 === 0;
      ctx.strokeStyle = isMeasure
        ? `rgba(34, 211, 238, ${0.18 + p * 0.42})`
        : `rgba(236, 72, 153, ${0.08 + p * 0.22})`;
      ctx.lineWidth = isMeasure ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(row.left, row.y);
      ctx.lineTo(row.right, row.y);
      ctx.stroke();
    }

    // Lane Divider Rails
    for (let d = 1; d < 4; d += 1) {
      const tx = TOP_LEFT + ((TOP_RIGHT - TOP_LEFT) / 4) * d;
      const bx = bot.left + (bot.width / 4) * d;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, HORIZON_Y);
      ctx.lineTo(bx, BOTTOM_Y);
      ctx.stroke();
    }
    ctx.restore();

    // Glowing Outer Highway Neon Rails
    ctx.save();
    ctx.shadowColor = '#ec4899';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TOP_LEFT, HORIZON_Y);
    ctx.lineTo(bot.left, BOTTOM_Y);
    ctx.moveTo(TOP_RIGHT, HORIZON_Y);
    ctx.lineTo(bot.right, BOTTOM_Y);
    ctx.stroke();
    ctx.restore();

    // Horizon Glow Bar
    ctx.save();
    ctx.strokeStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(TOP_LEFT - 12, HORIZON_Y);
    ctx.lineTo(TOP_RIGHT + 12, HORIZON_Y);
    ctx.stroke();
    ctx.restore();

    // 5. Hit Receptor Line & 4 Glowing Lane Pads
    const hitLaneW = (HIT_RIGHT - HIT_LEFT) / 4;
    ctx.save();
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.55 + beatGlow * 0.45})`;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(HIT_LEFT - 8, HIT_Y);
    ctx.lineTo(HIT_RIGHT + 8, HIT_Y);
    ctx.stroke();
    ctx.restore();

    for (let lane = 0; lane < 4; lane += 1) {
      const cx = HIT_LEFT + hitLaneW * (lane + 0.5);
      const active = this.lanePressed[lane] || this.laneFlash[lane] > 0.25;
      const pulse = this.receptorPulse[lane];
      const col = LANE_COLORS[lane];
      const padW = hitLaneW - 14;
      const padH = 38;
      const scale = 1 + pulse * 0.08;

      ctx.save();
      ctx.translate(cx, HIT_Y + 4);
      ctx.scale(scale, scale);

      // Receptor pad glow
      ctx.shadowColor = col;
      ctx.shadowBlur = active ? 24 : 10;
      ctx.fillStyle = active ? col : 'rgba(14, 6, 30, 0.9)';
      ctx.strokeStyle = active ? '#ffffff' : col;
      ctx.lineWidth = active ? 3 : 2.2;
      ctx.beginPath();
      ctx.roundRect(-padW / 2, -padH / 2, padW, padH, 12);
      ctx.fill();
      ctx.stroke();

      // Inner neon specular band
      ctx.shadowBlur = 0;
      ctx.fillStyle = active ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.roundRect(-padW / 2 + 8, -padH / 2 + 4, padW - 16, 7, 4);
      ctx.fill();

      // Key Label
      ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#0b0418' : '#ffffff';
      ctx.fillText(LANE_LABELS[lane], 0, 2);
      ctx.restore();

      // Shockwave ring on hit
      if (pulse > 0.05) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = pulse * 0.75;
        ctx.lineWidth = 2.5;
        const rW = padW * (1.05 + (1 - pulse) * 0.45);
        const rH = padH * (1.1 + (1 - pulse) * 0.65);
        ctx.beginPath();
        ctx.roundRect(cx - rW / 2, HIT_Y + 4 - rH / 2, rW, rH, 16);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Approaching Neon Notes
    const approach = track.approachTime;
    for (const note of this.chart.notes) {
      if (note.hit) continue;
      const dtToHit = note.time - this.songTime;
      if (dtToHit > approach) break;
      if (dtToHit < -WIN_GOOD * 1.15) continue;

      const u = 1 - dtToHit / approach;
      if (u < 0) continue;
      const p = projectPerspective(u);
      const row = highwayBoundsAtP(p);
      const laneW = row.width / 4;
      const cx = row.left + laneW * (note.lane + 0.5);
      const nw = laneW * 0.78;
      const nh = Math.max(8, 22 * (0.35 + p * 0.75));
      const col = LANE_COLORS[note.lane];

      ctx.save();
      ctx.globalAlpha = note.missed ? 0.32 : clamp(u * 3.5, 0.18, 1);
      ctx.shadowColor = col;
      ctx.shadowBlur = 12 + p * 12;

      // Outer glowing neon pill
      const ng = ctx.createLinearGradient(cx, row.y - nh / 2, cx, row.y + nh / 2);
      ng.addColorStop(0, '#ffffff');
      ng.addColorStop(0.28, col);
      ng.addColorStop(1, col);
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.roundRect(cx - nw / 2, row.y - nh / 2, nw, nh, Math.min(10, nh / 2));
      ctx.fill();

      // Bright inner core bar
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.roundRect(cx - nw * 0.34, row.y - nh * 0.2, nw * 0.68, nh * 0.34, 4);
      ctx.fill();
      ctx.restore();
    }

    // 7. Hit Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Floating Judgement & Combo Badge
    if (this.judgement) {
      const age = this.demoMode ? 0.14 : this.judgement.age;
      const pop = age < 0.08 ? 0.82 + (age / 0.08) * 0.28 : Math.max(1, 1.1 - (age - 0.08) * 0.45);
      const alpha = this.demoMode ? 1 : clamp(1 - (age - 0.42) / 0.3, 0, 1);

      ctx.save();
      ctx.translate(LOGICAL_W / 2, 232 - age * 18);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;

      // Pill backdrop for maximum crisp readability
      ctx.fillStyle = 'rgba(11, 4, 24, 0.78)';
      ctx.strokeStyle = this.judgement.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = this.judgement.color;
      ctx.shadowBlur = 18;
      const pillW = this.judgement.combo > 1 ? 228 : 158;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -26, pillW, 52, 999);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 10;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '950 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      const label =
        this.judgement.combo > 1
          ? `${this.judgement.text} ${this.judgement.combo}×`
          : this.judgement.text;
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    // 9. Top Progress Bar & Track Title Strip
    const progress = clamp(this.songTime / this.chart.duration, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.roundRect(22, 16, LOGICAL_W - 44, 7, 999);
    ctx.fill();

    const pg = ctx.createLinearGradient(22, 0, LOGICAL_W - 22, 0);
    pg.addColorStop(0, '#ec4899');
    pg.addColorStop(1, '#22d3ee');
    ctx.fillStyle = pg;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(22, 16, Math.max(8, (LOGICAL_W - 44) * progress), 7, 999);
    ctx.fill();
    ctx.restore();

    // Track Title & Live Rank badge
    const acc = this.getAccuracy();
    const rank = computeRank(acc);
    ctx.save();
    ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.textAlign = 'left';
    ctx.fillText(`♪ ${track.label.toUpperCase()}`, 24, 42);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#22d3ee';
    const remain = Math.max(0, this.chart.duration - this.songTime);
    ctx.fillText(`RANK ${rank}  ·  ${remain.toFixed(1)}s`, LOGICAL_W - 24, 42);
    ctx.restore();
  }

  _frame(ts) {
    const dt = Math.min(0.05, (ts - this._lastTs) / 1000);
    this._lastTs = ts;
    this._update(dt);
    this._drawBg();
    this._draw();
    this._raf = requestAnimationFrame((next) => this._frame(next));
  }

  startDemoForCover() {
    this.shell.showGame();
    this.shell.hideToast();
    this.startTrack(1, { silent: true }); // Starlight Rush · 128 BPM
    this.phase = 'demo';
    this.demoMode = true;

    // Position mid-song where highway is richly populated with notes across all 4 lanes
    this.songTime = 18.2;
    this.score = 14820;
    this.combo = 24;
    this.maxCombo = 24;
    this.counts = { perfect: 45, great: 4, good: 1, miss: 0 };

    // Mark earlier notes as hit so only approaching notes render cleanly
    for (const note of this.chart.notes) {
      if (note.time < this.songTime - 0.01) {
        note.hit = true;
      }
    }

    // Active neon beams, vibrant equalizer bars, hit sparkles, and crisp PERFECT! 24× badge
    this.laneFlash = [0.92, 0.22, 0.85, 0.18];
    this.receptorPulse = [0.75, 0.1, 0.65, 0.1];
    this.judgement = {
      text: 'PERFECT!',
      color: '#22d3ee',
      combo: 24,
      age: 0.14,
    };
    this.particles = [];
    this._spawnHitParticles(0, 16);
    this._spawnHitParticles(2, 14);
    for (let i = 0; i < this.eqBars.length; i += 1) {
      this.eqBars[i] = 0.35 + 0.62 * Math.abs(Math.sin(i * 0.55 + 0.8));
    }

    this._syncHud();
    this._draw();
  }

  runSelfTests() {
    const checks = [];
    const assert = (name, cond, detail = '') => {
      checks.push({ name, ok: Boolean(cond), detail });
      if (!cond) throw new Error(`Beat Pulse self-test failed: ${name} (${detail})`);
    };

    try {
      // 1. Track loads note chart cleanly across all 3 tracks
      for (let i = 0; i < TRACKS.length; i += 1) {
        const c = buildTrackChart(TRACKS[i]);
        assert(
          `track_${i}_loads`,
          c.notes.length >= 60 && c.duration >= 40 && c.duration <= 52,
          `notes=${c.notes.length}, dur=${c.duration.toFixed(1)}s`,
        );
      }

      this.startTrack(0, { silent: true });
      assert('chart_loaded_in_state', this.chart.notes.length >= 60, `notes=${this.chart.notes.length}`);

      // 2. Hitting a note at exact receptor time registers PERFECT & increases score/combo
      const firstNote = this.chart.notes[0];
      this.songTime = firstNote.time;
      const hitRes = this.triggerLane(firstNote.lane, firstNote.time, { silent: true });
      assert(
        'perfect_hit_registers',
        hitRes.hit && hitRes.grade === 'PERFECT' && this.score === SCORE_PERFECT && this.combo === 1,
        `grade=${hitRes.grade}, score=${this.score}, combo=${this.combo}`,
      );

      // 3. Missing an expired note registers MISS & resets combo
      const secondNote = this.chart.notes[1];
      this.songTime = secondNote.time + WIN_GOOD + 0.05;
      const missedCount = this._checkExpiredNotes({ silent: true });
      assert(
        'expired_note_miss_resets_combo',
        missedCount >= 1 && secondNote.missed && this.counts.miss >= 1 && this.combo === 0,
        `missed=${missedCount}, combo=${this.combo}`,
      );
    } finally {
      // 4. Restore title screen cleanly
      this.phase = 'title';
      this.demoMode = false;
      this.shell.hideToast();
      this.shell.showTitle();
    }

    return { ok: true, id: GAME_ID, passed: checks.length, total: checks.length, checks };
  }
}

const app = new BeatPulseApp();

window.__casualGame = {
  id: GAME_ID,
  runSelfTests: () => app.runSelfTests(),
  startDemoForCover: () => app.startDemoForCover(),
};
