/**
 * COUP Online — Procedural Web Audio Synthesizer (Zero External Assets)
 * Smooth attack/decay envelopes, filtered noise swooshes, and distinct event signatures.
 */
export class CoupSoundEngine {
  constructor() {
    this.enabled = true;
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem('coup_sound') === '0') {
        this.enabled = false;
      }
    } catch (e) {}
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this._unlocked = false;
    this._bindUnlock();
  }

  _bindUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      if (this._unlocked) return;
      this._unlocked = true;
      this.init();
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('coup_sound', this.enabled ? '1' : '0');
      }
    } catch (e) {}
  }

  init() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.42;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this._createNoiseBuffer(0.6);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch (e) {
      return null;
    }
  }

  _createNoiseBuffer(seconds) {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _tone(freq, { type = 'sine', duration = 0.16, gain = 0.25, delay = 0, endFreq = null, attack = 0.008 } = {}) {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise({ duration = 0.14, gain = 0.18, delay = 0, filterType = 'bandpass', freq = 1400, endFreq = null, q = 1.4 } = {}) {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), now + duration);
    }
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  uiClick() {
    this._tone(740, { type: 'triangle', duration: 0.045, gain: 0.12, endFreq: 520 });
  }

  turnChime() {
    this._tone(587.33, { type: 'sine', duration: 0.18, gain: 0.18, delay: 0 });
    this._tone(880, { type: 'sine', duration: 0.28, gain: 0.2, delay: 0.09 });
  }

  coinGain(count = 1) {
    const n = Math.max(1, Math.min(3, count));
    const pitches = [1046.5, 1318.51, 1567.98];
    for (let i = 0; i < n; i++) {
      const d = i * 0.075;
      this._tone(pitches[i % pitches.length], { type: 'sine', duration: 0.18, gain: 0.2, delay: d });
      this._tone(pitches[i % pitches.length] * 2.02, { type: 'triangle', duration: 0.09, gain: 0.08, delay: d });
    }
  }

  coin() {
    this.coinGain(2);
  }

  coinSpend() {
    this._tone(420, { type: 'triangle', duration: 0.12, gain: 0.22, endFreq: 210 });
    this._tone(840, { type: 'sine', duration: 0.09, gain: 0.12, delay: 0.04, endFreq: 620 });
  }

  cardDeal() {
    this._noise({ duration: 0.1, gain: 0.16, filterType: 'bandpass', freq: 2100, endFreq: 950, q: 1.6 });
    this._tone(240, { type: 'triangle', duration: 0.06, gain: 0.08, endFreq: 160 });
  }

  cardFlip() {
    this._noise({ duration: 0.09, gain: 0.18, filterType: 'highpass', freq: 1200, endFreq: 2600 });
    this._tone(360, { type: 'sine', duration: 0.08, gain: 0.09, delay: 0.02, endFreq: 520 });
  }

  card() {
    this.cardFlip();
  }

  steal() {
    this._tone(340, { type: 'triangle', duration: 0.14, gain: 0.2, endFreq: 920 });
    this.coinGain(2);
  }

  assassinate() {
    this._noise({ duration: 0.16, gain: 0.28, filterType: 'highpass', freq: 3200, endFreq: 900, q: 1.2 });
    this._tone(220, { type: 'sawtooth', duration: 0.26, gain: 0.16, delay: 0.04, endFreq: 75 });
  }

  coup() {
    this._tone(110, { type: 'sine', duration: 0.42, gain: 0.42, endFreq: 42 });
    this._noise({ duration: 0.26, gain: 0.22, filterType: 'lowpass', freq: 900, endFreq: 180 });
    this._tone(196, { type: 'sawtooth', duration: 0.34, gain: 0.18, delay: 0.05, endFreq: 146.83 });
    this._tone(293.66, { type: 'sawtooth', duration: 0.32, gain: 0.15, delay: 0.08, endFreq: 220 });
  }

  block() {
    this._tone(523.25, { type: 'triangle', duration: 0.22, gain: 0.2, delay: 0 });
    this._tone(659.25, { type: 'sine', duration: 0.26, gain: 0.18, delay: 0.04 });
    this._tone(987.77, { type: 'sine', duration: 0.32, gain: 0.12, delay: 0.08 });
  }

  challenge() {
    this._tone(330, { type: 'sawtooth', duration: 0.14, gain: 0.18, delay: 0 });
    this._tone(440, { type: 'sawtooth', duration: 0.24, gain: 0.22, delay: 0.11, endFreq: 392 });
    this._noise({ duration: 0.08, gain: 0.16, filterType: 'bandpass', freq: 600, q: 2 });
  }

  bluffCaught() {
    this._tone(880, { type: 'square', duration: 0.09, gain: 0.14, delay: 0 });
    this._tone(1174.66, { type: 'triangle', duration: 0.2, gain: 0.24, delay: 0.07 });
    this._tone(1567.98, { type: 'sine', duration: 0.32, gain: 0.22, delay: 0.14 });
  }

  truthProven() {
    this._tone(392, { type: 'triangle', duration: 0.22, gain: 0.18, delay: 0 });
    this._tone(493.88, { type: 'sine', duration: 0.26, gain: 0.18, delay: 0.06 });
    this._tone(587.33, { type: 'sine', duration: 0.32, gain: 0.16, delay: 0.12 });
    this.cardDeal();
  }

  cardLost() {
    this._tone(210, { type: 'triangle', duration: 0.24, gain: 0.28, endFreq: 95 });
    this._tone(293.66, { type: 'sawtooth', duration: 0.24, gain: 0.12, delay: 0.04, endFreq: 220 });
    this._tone(261.63, { type: 'sawtooth', duration: 0.32, gain: 0.12, delay: 0.16, endFreq: 196 });
  }

  eliminate() {
    this._tone(146.83, { type: 'sawtooth', duration: 0.55, gain: 0.22, endFreq: 65 });
    this._tone(73.42, { type: 'sine', duration: 0.65, gain: 0.34, endFreq: 48 });
    this._noise({ duration: 0.32, gain: 0.18, filterType: 'lowpass', freq: 650, endFreq: 160 });
  }

  exchange() {
    this.cardDeal();
    setTimeout(() => this.cardFlip(), 90);
    setTimeout(() => this.cardDeal(), 180);
  }

  cardSummon() {
    this._noise({ duration: 0.14, gain: 0.24, filterType: 'bandpass', freq: 1800, endFreq: 520, q: 1.5 });
    this._tone(150, { type: 'sine', duration: 0.22, gain: 0.36, endFreq: 55 });
    this._tone(320, { type: 'triangle', duration: 0.11, gain: 0.18, delay: 0.02, endFreq: 480 });
  }

  trapActivate() {
    this._tone(880, { type: 'triangle', duration: 0.18, gain: 0.22, delay: 0 });
    this._tone(1318.51, { type: 'sine', duration: 0.26, gain: 0.2, delay: 0.05 });
    this._noise({ duration: 0.22, gain: 0.16, filterType: 'highpass', freq: 1600, endFreq: 3800, delay: 0.04 });
    this._tone(1760, { type: 'sine', duration: 0.32, gain: 0.12, delay: 0.09, endFreq: 2093 });
  }

  shatter() {
    this._noise({ duration: 0.11, gain: 0.28, filterType: 'highpass', freq: 2400, endFreq: 1200, delay: 0 });
    this._noise({ duration: 0.16, gain: 0.24, filterType: 'bandpass', freq: 3600, endFreq: 900, delay: 0.05, q: 1.8 });
    this._tone(320, { type: 'sawtooth', duration: 0.28, gain: 0.2, delay: 0.02, endFreq: 90 });
  }

  duelStart() {
    this._tone(261.63, { type: 'sawtooth', duration: 0.35, gain: 0.16, delay: 0 });
    this._tone(392.0, { type: 'triangle', duration: 0.38, gain: 0.2, delay: 0.08 });
    this._tone(523.25, { type: 'triangle', duration: 0.45, gain: 0.22, delay: 0.16 });
    this._tone(783.99, { type: 'sine', duration: 0.55, gain: 0.18, delay: 0.24 });
  }

  emoji() {
    this._tone(520, { type: 'sine', duration: 0.09, gain: 0.14, endFreq: 820 });
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      this._tone(f, { type: 'triangle', duration: 0.32 + idx * 0.06, gain: 0.22, delay: idx * 0.1 });
      this._tone(f * 0.5, { type: 'sine', duration: 0.35, gain: 0.1, delay: idx * 0.1 });
    });
  }

  royalDecree() {
    // Regal brass-like triad chord announcing a Royal Decree
    const notes = [293.66, 369.99, 440.0, 587.33];
    notes.forEach((f, idx) => {
      this._tone(f, { type: 'sawtooth', duration: 0.38, gain: 0.12, delay: idx * 0.055, attack: 0.02 });
      this._tone(f * 0.5, { type: 'triangle', duration: 0.42, gain: 0.14, delay: idx * 0.055, attack: 0.02 });
    });
  }

  examine() {
    // Mysterious glassy ping for Inquisitor Examine
    this._tone(987.77, { type: 'sine', duration: 0.26, gain: 0.16, delay: 0, endFreq: 1174.66 });
    this._tone(1479.98, { type: 'triangle', duration: 0.22, gain: 0.09, delay: 0.04 });
  }

  callout() {
    // Crisp wooden/bell pop accent for Quick Bluff Callouts
    this._tone(660, { type: 'triangle', duration: 0.075, gain: 0.18, endFreq: 880, attack: 0.004 });
    this._tone(1320, { type: 'sine', duration: 0.09, gain: 0.1, delay: 0.02 });
  }

  factionConvert() {
    // Crisp balanced two-tone chime suggesting allegiance flip
    this._tone(440, { type: 'triangle', duration: 0.14, gain: 0.18, delay: 0, attack: 0.006, endFreq: 554.37 });
    this._tone(659.25, { type: 'sine', duration: 0.22, gain: 0.16, delay: 0.09, attack: 0.006, endFreq: 587.33 });
  }

  embezzle() {
    // Rich vault coin cascade — 4 ascending shimmering chimes + soft metallic noise
    this._noise({ duration: 0.18, gain: 0.09, filterType: 'highpass', freq: 2600, endFreq: 4800, delay: 0.02 });
    const notes = [783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      this._tone(f, { type: 'sine', duration: 0.2, gain: 0.15, delay: idx * 0.055, attack: 0.005 });
      this._tone(f * 1.5, { type: 'triangle', duration: 0.14, gain: 0.06, delay: idx * 0.055 + 0.015 });
    });
  }

  playForEvent(ev) {
    if (!ev || !this.enabled) return;
    switch (ev.kind) {
      case 'match_start':
        this.duelStart();
        break;
      case 'action_declared':
        if (ev.actionId === 'coup') this.coup();
        else if (ev.actionId === 'assassinate') {
          this.cardSummon();
          setTimeout(() => this.assassinate(), 90);
        } else if (ev.actionId === 'examine') {
          this.examine();
        } else if (ev.actionId === 'tax' || ev.actionId === 'steal' || ev.actionId === 'exchange') {
          this.cardSummon();
        } else if (ev.actionId === 'foreign_aid') {
          this.cardFlip();
        } else {
          this.uiClick();
        }
        break;
      case 'coin_spend':
        this.coinSpend();
        break;
      case 'coin_gain':
        this.coinGain(ev.amount || 1);
        break;
      case 'coin_refund':
        this.coinGain(Math.min(3, ev.amount || 3));
        break;
      case 'coin_steal':
        this.steal();
        break;
      case 'block_declared':
        this.trapActivate();
        break;
      case 'block_succeeded':
        this.block();
        break;
      case 'challenge_bluff':
        this.challenge();
        setTimeout(() => this.shatter(), 110);
        break;
      case 'challenge_truth':
        this.truthProven();
        break;
      case 'card_lost':
        this.shatter();
        setTimeout(() => this.cardLost(), 70);
        break;
      case 'player_eliminated':
        this.eliminate();
        break;
      case 'exchange_complete':
        this.exchange();
        break;
      case 'royal_decree':
        this.royalDecree();
        break;
      case 'examine_card_chosen':
        this.examine();
        break;
      case 'examine_resolved':
        this.cardFlip();
        break;
      case 'faction_converted':
        this.factionConvert();
        break;
      case 'treasury_embezzled':
        this.embezzle();
        break;
      case 'victory':
        this.victory();
        break;
      case 'timeout_auto':
        this.uiClick();
        break;
      default:
        break;
    }
  }
}

export const soundEngine = new CoupSoundEngine();
export default soundEngine;
