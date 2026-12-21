/* ==========================================================================
   JUICY ZEN: ORCHARD BLAST — Процедурный ASMR & Lo-Fi синтезатор (Web Audio API)
   ========================================================================== */

(function (global) {
  "use strict";

  const PENTATONIC_RATES = [1.0, 1.122, 1.260, 1.498, 1.682, 2.0];
  const CHORDS = [
    [174.61, 220.00, 261.63, 329.63], // Fmaj7
    [130.81, 164.81, 196.00, 246.94], // Cmaj7
    [196.00, 246.94, 293.66, 329.63], // G6
    [174.61, 220.00, 261.63, 329.63]  // Fmaj7
  ];

  const AudioEngine = {
    ctx: null,
    masterGain: null,
    bgmGain: null,
    sfxGain: null,
    noiseBuffer: null,
    musicEnabled: true,
    sfxEnabled: true,
    adMuted: false,
    isPlayingBgm: false,
    _bgmTimer: null,
    _leafNode: null,
    _stepIndex: 0,

    init() {
      if (this.ctx) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.masterGain.gain.value = 0.85;
      this.bgmGain.gain.value = 0.32;
      this.sfxGain.gain.value = 0.72;

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._buildNoiseBuffer();
      this._syncVolumes();
    },

    unlock() {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.musicEnabled && !this.isPlayingBgm) {
        this.startBgm();
      }
    },

    setSettings({ music, sfx } = {}) {
      if (typeof music === "boolean") this.musicEnabled = music;
      if (typeof sfx === "boolean") this.sfxEnabled = sfx;
      this._syncVolumes();
      if (this.musicEnabled && this.ctx && !this.isPlayingBgm) {
        this.startBgm();
      } else if (!this.musicEnabled) {
        this.stopBgm();
      }
    },

    setAdMuted(muted) {
      this.adMuted = Boolean(muted);
      this._syncVolumes();
      if (this.ctx) {
        if (this.adMuted && this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        } else if (!this.adMuted && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
      }
    },

    _syncVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const masterVal = this.adMuted ? 0.0001 : 0.85;
      const bgmVal = this.musicEnabled && !this.adMuted ? 0.32 : 0.0001;
      const sfxVal = this.sfxEnabled && !this.adMuted ? 0.72 : 0.0001;
      this.masterGain.gain.setTargetAtTime(masterVal, now, 0.04);
      this.bgmGain.gain.setTargetAtTime(bgmVal, now, 0.06);
      this.sfxGain.gain.setTargetAtTime(sfxVal, now, 0.03);
    },

    _buildNoiseBuffer() {
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
      }
      this.noiseBuffer = buf;
    },

    _tone(freq, type, startTime, duration, vol, dest, freqEnd = null) {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
      }
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.015, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(g);
      g.connect(dest || this.sfxGain);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    },

    _filteredNoise(startTime, duration, filterType, freq, q, vol, dest, freqEnd = null) {
      if (!this.ctx || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, startTime);
      if (freqEnd !== null) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), startTime + duration);
      }
      filter.Q.value = q;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.02, duration * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(dest || this.sfxGain);

      const offset = Math.random() * 1.2;
      src.start(startTime, offset, duration + 0.03);
    },

    /* ---------------- Фоновая Lo-Fi / Marimba музыка (80 BPM) ---------------- */
    startBgm() {
      if (!this.ctx || this.isPlayingBgm || !this.musicEnabled) return;
      this.isPlayingBgm = true;
      this._startLeafAmbience();

      const beatMs = (60 / 80) * 1000; // 750 мс (80 BPM)
      const tick = () => {
        if (!this.isPlayingBgm || !this.ctx) return;
        if (!this.adMuted && this.musicEnabled && this.ctx.state === "running") {
          this._playBgmStep(this._stepIndex);
          this._stepIndex = (this._stepIndex + 1) % 16;
        }
        this._bgmTimer = setTimeout(tick, beatMs / 2);
      };
      tick();
    },

    stopBgm() {
      this.isPlayingBgm = false;
      if (this._bgmTimer) {
        clearTimeout(this._bgmTimer);
        this._bgmTimer = null;
      }
      if (this._leafNode) {
        try { this._leafNode.stop(); } catch (_) {}
        this._leafNode = null;
      }
    },

    _startLeafAmbience() {
      if (!this.ctx || !this.noiseBuffer || this._leafNode) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 950;
      filter.Q.value = 0.7;

      const g = this.ctx.createGain();
      g.gain.value = 0.04; // ~ -28 dB мягкий шелест летней листвы

      src.connect(filter);
      filter.connect(g);
      g.connect(this.bgmGain);
      src.start();
      this._leafNode = src;
    },

    _playBgmStep(step) {
      const now = this.ctx.currentTime + 0.02;
      const chordIdx = Math.floor(step / 4) % CHORDS.length;
      const chord = CHORDS[chordIdx];
      const subStep = step % 4;

      // Мягкий аккорд Rhodes на начало такта
      if (subStep === 0) {
        chord.forEach((f, idx) => {
          this._tone(f, "sine", now + idx * 0.018, 1.35, 0.075, this.bgmGain);
          this._tone(f * 2, "triangle", now + idx * 0.018, 0.45, 0.018, this.bgmGain);
        });
      }

      // Нежная маримба / укулеле арпеджио
      const pattern = [0, 2, 1, 3];
      const noteFreq = chord[pattern[subStep]] * 2;
      if (subStep !== 2 || Math.random() > 0.25) {
        this._tone(noteFreq, "sine", now, 0.34, 0.055, this.bgmGain);
        this._tone(noteFreq * 2, "sine", now, 0.09, 0.015, this.bgmGain);
      }
    },

    /* ---------------- Тактильные ASMR звуки и спецэффекты ---------------- */
    playTap() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(340, "sine", t, 0.065, 0.22, this.sfxGain, 590);
    },

    playInvalidSwap() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      // Мягкий деревянный «тук-тук»
      this._tone(195, "triangle", t, 0.07, 0.24, this.sfxGain, 130);
      this._tone(165, "triangle", t + 0.085, 0.08, 0.20, this.sfxGain, 115);
    },

    playLanding() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      const pitchJitter = 0.95 + Math.random() * 0.1; // ±5% рандомизация питча
      this._tone(128 * pitchJitter, "sine", t, 0.055, 0.11, this.sfxGain, 82 * pitchJitter);
      this._filteredNoise(t, 0.045, "lowpass", 650 * pitchJitter, 1.0, 0.05, this.sfxGain);
    },

    playMatch(comboLevel = 1) {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      const idx = Math.min(PENTATONIC_RATES.length - 1, Math.max(0, comboLevel - 1));
      const rate = PENTATONIC_RATES[idx];
      const baseNote = 523.25 * rate; // Нота C5 * коэффициент мажорной пентатоники

      // Влажный сочный щелчок + маримба
      this._tone(baseNote, "sine", t, 0.24, 0.30, this.sfxGain);
      this._tone(baseNote * 1.5, "triangle", t, 0.09, 0.10, this.sfxGain);
      this._tone(280 * rate, "sine", t, 0.055, 0.22, this.sfxGain, 760 * rate);
      this._filteredNoise(t, 0.07, "bandpass", 1800, 2.2, 0.14, this.sfxGain, 900);

      // Комбо 6+: мягкий перезвон ветряных колокольчиков (Wind Chimes)
      if (comboLevel >= 6) {
        const chimes = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
        chimes.forEach((cf, i) => {
          this._tone(cf, "sine", t + 0.04 + i * 0.045, 0.48, 0.09, this.sfxGain);
        });
      }
    },

    playBonusSpawn() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(440, "sine", t, 0.14, 0.22, this.sfxGain, 880);
      this._tone(659.25, "triangle", t + 0.06, 0.20, 0.18, this.sfxGain, 987.77);
    },

    playRocket() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      // Свист рассекаемой воды
      this._filteredNoise(t, 0.28, "bandpass", 700, 1.8, 0.28, this.sfxGain, 2600);
      this._tone(320, "sine", t, 0.24, 0.18, this.sfxGain, 920);
    },

    playDrone() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(392, "triangle", t, 0.28, 0.18, this.sfxGain, 587.33);
      this._tone(523.25, "sine", t + 0.1, 0.24, 0.20, this.sfxGain, 783.99);
    },

    playBomb() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(150, "sine", t, 0.34, 0.38, this.sfxGain, 44);
      this._filteredNoise(t, 0.30, "lowpass", 1400, 1.2, 0.30, this.sfxGain, 240);
    },

    playColorBlender() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this._tone(n, "sine", t + i * 0.055, 0.32, 0.20, this.sfxGain);
      });
      this._filteredNoise(t, 0.35, "bandpass", 1500, 2.0, 0.16, this.sfxGain, 3200);
    },

    playIceCrack() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      // Чистый хрустальный звон строго ниже 10 кГц без резких частот
      this._tone(2350, "sine", t, 0.13, 0.16, this.sfxGain, 1850);
      this._tone(3120, "sine", t + 0.025, 0.15, 0.13, this.sfxGain, 2600);
      this._filteredNoise(t, 0.08, "bandpass", 3400, 3.0, 0.12, this.sfxGain, 2200);
    },

    playWoodBreak() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(210, "triangle", t, 0.11, 0.26, this.sfxGain, 95);
      this._filteredNoise(t, 0.09, "lowpass", 1100, 1.4, 0.20, this.sfxGain, 420);
    },

    playGoalCollect() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      this._tone(783.99, "sine", t, 0.12, 0.18, this.sfxGain, 1046.5);
    },

    playVictory() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      const fanfare = [523.25, 659.25, 783.99, 1046.5];
      fanfare.forEach((f, i) => {
        this._tone(f, "sine", t + i * 0.09, 0.45, 0.24, this.sfxGain);
        this._tone(f * 0.5, "triangle", t + i * 0.09, 0.45, 0.12, this.sfxGain);
      });
    },

    playOutOfMoves() {
      if (!this._canPlaySfx()) return;
      const t = this.ctx.currentTime;
      [440, 392, 349.23].forEach((f, i) => {
        this._tone(f, "sine", t + i * 0.12, 0.30, 0.18, this.sfxGain);
      });
    },

    _canPlaySfx() {
      if (!this.sfxEnabled || this.adMuted) return false;
      if (!this.ctx) this.init();
      return Boolean(this.ctx && this.ctx.state === "running");
    }
  };

  global.AudioEngine = AudioEngine;
})(window);
