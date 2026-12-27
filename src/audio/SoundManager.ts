/**
 * Procedural Web Audio API synthesizer & Web Speech announcer for
 * Kai Po Che! — Uttarayan Physics Duel.
 * Features zero external audio files:
 *  - Continuous ambient wind whoosh modulated by live wind speed
 *  - Toggleable 8-step rhythmic Indian Dhol groove scaling with Cut Streak
 *  - Manjha tension hum, creak pulses & crackling Pench friction scrapes
 *  - Deep ominous war-horn + spoken warning ("Warning! Raja Patang approaches!")
 *  - Crowd-cheer synth swell, brass/chime flourish & hyped "KAI PO CHE!" victory shout
 *  - Level-complete cadence, firework pops, power-up chimes, bird flutter & UI clicks
 */

import { DJ_TRACKS, loadDJTrack, saveDJTrack, type DJTrackId, type RoyalBossKind } from '../data/Catalog.ts';

const MUTE_STORAGE_KEY = 'kaipoche_muted_v1';

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Ambient wind chain
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Tension resonator chain
  private tensionOsc: OscillatorNode | null = null;
  private tensionGain: GainNode | null = null;
  private tensionCreakCooldown = 0;

  // Agaasi Terrace DJ state (Garba Dhol / Sunset Bansuri / SFX Only)
  private djTrack: DJTrackId = 'garba';
  private dholStepTimer = 0;
  private dholStepIndex = 0;
  private bansuriNoteTimer = 0.2;
  private bansuriStepIndex = 0;

  // Clash crackle cooldown
  private clashSoundCooldown = 0;

  private muted = false;
  private unlocked = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
    this.djTrack = loadDJTrack();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getDJTrack(): DJTrackId {
    return this.djTrack;
  }

  public cycleDJTrack(): DJTrackId {
    const idx = DJ_TRACKS.findIndex((t) => t.id === this.djTrack);
    const next = DJ_TRACKS[(idx + 1) % DJ_TRACKS.length].id;
    this.djTrack = next;
    saveDJTrack(next);
    this.bansuriNoteTimer = 0.08;
    this.dholStepTimer = 0.06;
    this.unlock();
    this.playClick();
    return next;
  }

  /** Toggles global audio mute (including Web Speech announcements) and persists preference. */
  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(this.muted));
    } catch {
      // Ignore storage quota errors in restricted browsing modes.
    }
    this.applyMasterGain();
    if (this.muted) {
      this.cancelSpeech();
    } else {
      this.unlock();
      this.playClick();
    }
    return this.muted;
  }

  /** Cancels any queued or active speechSynthesis voice line immediately. */
  public cancelSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech errors silently.
      }
    }
  }

  private pickVoice(preferDeep: boolean): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
      if (english.length === 0) return voices[0] ?? null;
      if (preferDeep) {
        return (
          english.find((v) => /male|daniel|david|alex|rishi|fred|thomas|gordon/i.test(v.name)) ??
          english[0]
        );
      }
      return (
        english.find((v) => /indian|en-in|rishi|veena|samantha|karen|google/i.test(`${v.name} ${v.lang}`)) ??
        english[0]
      );
    } catch {
      return null;
    }
  }

  private speakLine(text: string, opts: { pitch: number; rate: number; volume: number; deep: boolean }): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice(opts.deep);
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'en-IN';
      utter.pitch = opts.pitch;
      utter.rate = opts.rate;
      utter.volume = opts.volume;
      window.speechSynthesis.speak(utter);
    } catch {
      // Fail gracefully when synthesis is blocked or unsupported.
    }
  }

  /** Lazily initializes and resumes the AudioContext on the first user gesture (iOS/Android safe). */
  public unlock(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        // Trigger voice list population reliably on iOS Safari & Android Chrome.
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore speech initialization errors.
      }
    }

    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createPinkNoiseBuffer(this.ctx, 2.5);
      this.setupAmbientWind();
      this.setupTensionHum();
      this.unlocked = true;

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      this.ctx = null;
    }
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.78, now, 0.04);
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet's refined pink-noise filter approximation for warm wind tones.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupAmbientWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = this.noiseBuffer;
    this.windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windSource.start();
  }

  private setupTensionHum(): void {
    if (!this.ctx || !this.masterGain) return;

    this.tensionOsc = this.ctx.createOscillator();
    this.tensionOsc.type = 'triangle';
    this.tensionOsc.frequency.value = 180;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 720;
    filter.Q.value = 2.8;

    this.tensionGain = this.ctx.createGain();
    this.tensionGain.gain.value = 0;

    this.tensionOsc.connect(filter);
    filter.connect(this.tensionGain);
    this.tensionGain.connect(this.masterGain);
    this.tensionOsc.start();
  }

  /** Updates continuous wind whoosh, tension creak & rhythmic Dhol pulse every frame. */
  public updateAmbient(
    dt: number,
    windSpeed: number,
    isPlaying: boolean,
    isKheench: boolean,
    tensionRatio: number,
    streak = 0,
    dholFever = false
  ): void {
    if (!this.ctx || !this.windGain || !this.windFilter || !this.tensionGain || !this.tensionOsc) {
      return;
    }

    const now = this.ctx.currentTime;
    const normWind = Math.min(1, Math.max(0, (windSpeed - 25) / 95));
    const baseWindGain = isPlaying ? 0.16 + normWind * 0.24 : 0.08 + normWind * 0.11;

    this.windFilter.frequency.setTargetAtTime(240 + normWind * 480, now, 0.18);
    this.windGain.gain.setTargetAtTime(baseWindGain, now, 0.22);

    // Taut manjha singing wire hum during Kheench.
    const activeTension = isPlaying && isKheench ? Math.max(0.12, tensionRatio) : 0;
    const targetFreq = 190 + activeTension * 360 + (tensionRatio > 0.8 ? Math.sin(now * 28) * 18 : 0);
    const targetHum = activeTension > 0 ? 0.03 + activeTension * 0.075 : 0;
    this.tensionOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
    this.tensionGain.gain.setTargetAtTime(targetHum, now, 0.06);

    // Rhythmic bamboo/manjha creak pulses as tension climbs past 50%.
    this.tensionCreakCooldown = Math.max(0, this.tensionCreakCooldown - dt);
    if (isPlaying && isKheench && tensionRatio > 0.45 && this.tensionCreakCooldown <= 0) {
      this.playTensionCreak(tensionRatio);
      this.tensionCreakCooldown = 0.26 - tensionRatio * 0.14;
    }

    // Agaasi Terrace DJ background track switcher (strictly respects global Mute).
    if (isPlaying && !this.muted && this.ctx.state === 'running') {
      if (this.djTrack === 'garba') {
        const bpm = Math.min(168, 110 + Math.max(0, streak - 1) * 6 + (dholFever ? 28 : 0));
        const stepDuration = 60 / bpm / 2;
        this.dholStepTimer -= dt;
        if (this.dholStepTimer <= 0) {
          this.dholStepTimer += stepDuration;
          this.triggerDholPulseStep(this.dholStepIndex, dholFever ? Math.max(streak, 4) : streak);
          this.dholStepIndex = (this.dholStepIndex + 1) % 8;
        }
      } else if (this.djTrack === 'bansuri') {
        this.bansuriNoteTimer -= dt;
        if (this.bansuriNoteTimer <= 0) {
          this.bansuriNoteTimer = this.triggerBansuriPhraseStep(this.bansuriStepIndex);
          this.bansuriStepIndex = (this.bansuriStepIndex + 1) % 12;
        }
      }
    } else {
      this.dholStepTimer = 0.12;
      this.bansuriNoteTimer = 0.22;
    }

    this.clashSoundCooldown = Math.max(0, this.clashSoundCooldown - dt);
  }

  /** Plays a soft, airy Bhupali-raga pentatonic note on a procedural Indian Bansuri flute. */
  private triggerBansuriPhraseStep(step: number): number {
    if (!this.ctx || !this.masterGain || this.muted) return 0.65;
    const now = this.ctx.currentTime;
    // Bhupali pentatonic contour (D4, E4, F#4, A4, B4, D5) with rests (0)
    const melody = [293.66, 369.99, 440.0, 493.88, 440.0, 0, 587.33, 493.88, 440.0, 369.99, 329.63, 293.66];
    const durations = [0.55, 0.52, 0.65, 0.85, 0.58, 0.36, 0.72, 0.54, 0.56, 0.62, 0.58, 1.05];
    const freq = melody[step % melody.length];
    const dur = durations[step % durations.length];

    // Gentle tanpura fifth drone pulse on phrase downbeats
    if (step === 0 || step === 6) {
      const droneFreq = step === 0 ? 146.83 : 220.0;
      const drone = this.ctx.createOscillator();
      drone.type = 'triangle';
      drone.frequency.setValueAtTime(droneFreq, now);
      const dlp = this.ctx.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 340;
      const dg = this.ctx.createGain();
      dg.gain.setValueAtTime(0.0008, now);
      dg.gain.linearRampToValueAtTime(0.042, now + 0.35);
      dg.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
      drone.connect(dlp);
      dlp.connect(dg);
      dg.connect(this.masterGain);
      drone.start(now);
      drone.stop(now + 2.5);
    }

    if (freq > 0) {
      const flute = this.ctx.createOscillator();
      flute.type = 'sine';
      flute.frequency.setValueAtTime(freq * 0.985, now);
      flute.frequency.exponentialRampToValueAtTime(freq, now + 0.08);

      // Soft melodic vibrato
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.2;
      lfoGain.gain.value = freq * 0.008;
      lfo.connect(lfoGain);
      lfoGain.connect(flute.frequency);

      const fg = this.ctx.createGain();
      fg.gain.setValueAtTime(0.0008, now);
      fg.gain.linearRampToValueAtTime(0.068, now + 0.09);
      fg.gain.setValueAtTime(0.058, now + dur * 0.65);
      fg.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.12);

      flute.connect(fg);
      fg.connect(this.masterGain);
      flute.start(now);
      lfo.start(now);
      flute.stop(now + dur + 0.16);
      lfo.stop(now + dur + 0.16);

      // Subtle airy bamboo breath tone
      if (this.noiseBuffer) {
        const breath = this.ctx.createBufferSource();
        breath.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq * 2.1, now);
        bp.Q.value = 5.5;
        const bg = this.ctx.createGain();
        bg.gain.setValueAtTime(0.0005, now);
        bg.gain.linearRampToValueAtTime(0.018, now + 0.07);
        bg.gain.exponentialRampToValueAtTime(0.0005, now + dur);
        breath.connect(bp);
        bp.connect(bg);
        bg.connect(this.masterGain);
        breath.start(now, Math.random(), dur + 0.05);
      }
    }

    return dur * 0.92;
  }

  /** Plays one subtle step of an authentic 8-step Uttarayan Dhol groove (Dha - - Na - Dhin - Taa). */
  private triggerDholPulseStep(step: number, streak: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const energy = Math.min(1.4, 0.85 + Math.max(0, streak - 1) * 0.11);

    // Low resonant Bayaa head on steps 0 (Dha) and 5 (Dhin)
    if (step === 0 || step === 5) {
      const bass = this.ctx.createOscillator();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(step === 0 ? 132 : 112, now);
      bass.frequency.exponentialRampToValueAtTime(52, now + 0.14);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime((step === 0 ? 0.115 : 0.088) * energy, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

      bass.connect(g);
      g.connect(this.masterGain);
      bass.start(now);
      bass.stop(now + 0.175);
    }

    // Crisp Tilli wooden stick tap on steps 0, 3 (Na), 5, 7 (Taa)
    if ((step === 0 || step === 3 || step === 5 || step === 7) && this.noiseBuffer) {
      const slap = this.ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(step === 3 ? 1320 : step === 7 ? 1580 : 940, now);
      bp.Q.value = 3.1;

      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0008, now);
      sg.gain.linearRampToValueAtTime((step === 0 ? 0.075 : 0.055) * energy, now + 0.004);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

      slap.connect(bp);
      bp.connect(sg);
      sg.connect(this.masterGain);
      slap.start(now, Math.random(), 0.07);
    }

    // Delicate distant manjra/ghungroo metallic shimmer on upbeat steps
    if ((step === 2 || step === 6) && streak >= 2) {
      const shimmer = this.ctx.createOscillator();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(step === 2 ? 3280 : 3740, now);
      const mg = this.ctx.createGain();
      mg.gain.setValueAtTime(0.0005, now);
      mg.gain.linearRampToValueAtTime(0.016 * energy, now + 0.003);
      mg.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
      shimmer.connect(mg);
      mg.connect(this.masterGain);
      shimmer.start(now);
      shimmer.stop(now + 0.056);
    }
  }

  /** Celebratory brass/shehnai + chime flourish for 3x+ combos & defeating Boss kites! */
  public playComboFlourish(isBoss: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Warm brass/shehnai chord swell (detuned dual sawtooth through warm lowpass sweep)
    const chord = isBoss ? [293.66, 440, 587.33] : [329.63, 493.88, 659.25];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const oscA = this.ctx!.createOscillator();
      const oscB = this.ctx!.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, t);
      oscB.frequency.setValueAtTime(freq * 1.007, t);

      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      lp.frequency.exponentialRampToValueAtTime(isBoss ? 2400 : 1850, t + 0.14);
      lp.frequency.exponentialRampToValueAtTime(680, t + 0.62);
      lp.Q.value = 1.8;

      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(isBoss ? 0.072 : 0.052, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (isBoss ? 0.72 : 0.56));

      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain!);
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + 0.76);
      oscB.stop(t + 0.76);
    });

    // Sparkling royal bell cascade
    const bellNotes = isBoss ? [783.99, 987.77, 1174.66, 1567.98] : [659.25, 880, 1174.66];
    bellNotes.forEach((freq, idx) => {
      const t = now + 0.08 + idx * 0.055;
      const bell = this.ctx!.createOscillator();
      bell.type = 'triangle';
      bell.frequency.setValueAtTime(freq, t);
      const bg = this.ctx!.createGain();
      bg.gain.setValueAtTime(0.0008, t);
      bg.gain.linearRampToValueAtTime(isBoss ? 0.13 : 0.095, t + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0008, t + 0.58);
      bell.connect(bg);
      bg.connect(this.masterGain!);
      bell.start(t);
      bell.stop(t + 0.62);
    });
  }

  /**
   * Dramatic Royal Boss entrance: deep war-horn fifth drone, booming dhol roll,
   * and unique voice announcement per boss (strictly respecting Mute).
   */
  public playBossEntrance(bossOrSpeak?: RoyalBossKind | boolean, customVoiceLine?: string): void {
    if (this.muted) return;
    const isSamrat = bossOrSpeak === 'samrat';
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;

      // 1. Deep ominous brass war-horn fifth drone
      const freqs = isSamrat ? [65.41, 98.0, 130.81] : [73.42, 110.0];
      freqs.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq * 0.94, now);
        osc.frequency.linearRampToValueAtTime(freq, now + 0.24);
        osc.frequency.setValueAtTime(freq, now + (isSamrat ? 1.45 : 1.05));
        osc.frequency.exponentialRampToValueAtTime(freq * 0.86, now + (isSamrat ? 2.0 : 1.55));

        const lp = this.ctx!.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(200, now);
        lp.frequency.exponentialRampToValueAtTime(isSamrat ? 860 : 680, now + 0.42);
        lp.frequency.exponentialRampToValueAtTime(220, now + (isSamrat ? 1.95 : 1.5));
        lp.Q.value = 3.2;

        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? (isSamrat ? 0.2 : 0.16) : 0.11, now + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, now + (isSamrat ? 2.05 : 1.58));

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + (isSamrat ? 2.1 : 1.62));
      });

      // 2. Booming war-dhol entrance roll
      const hits = isSamrat ? [0, 0.14, 0.28, 0.42, 0.56, 0.78] : [0, 0.16, 0.31, 0.45, 0.66];
      hits.forEach((off, i) => {
        const t = now + off;
        const bass = this.ctx!.createOscillator();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(i === hits.length - 1 ? 156 : 112 + i * 7, t);
        bass.frequency.exponentialRampToValueAtTime(42, t + 0.28);
        const bg = this.ctx!.createGain();
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(i === hits.length - 1 ? 0.42 : 0.24, t + 0.008);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
        bass.connect(bg);
        bg.connect(this.masterGain!);
        bass.start(t);
        bass.stop(t + 0.34);
      });
    }

    if (customVoiceLine) {
      this.speakLine(customVoiceLine, {
        pitch: isSamrat ? 0.56 : 0.62,
        rate: isSamrat ? 0.8 : 0.86,
        volume: 0.96,
        deep: true,
      });
    } else if (bossOrSpeak === true) {
      this.speakLine('Warning! Raja Patang approaches!', {
        pitch: 0.62,
        rate: 0.84,
        volume: 0.94,
        deep: true,
      });
    }
  }

  /**
   * Celebratory victory climax when ANY Royal Boss is defeated (extra-grand finale for Samrat!).
   */
  public playRajaDefeatedVictory(isSamrat = false): void {
    if (this.muted) return;
    this.playComboFlourish(true);
    if (isSamrat) {
      window.setTimeout(() => {
        if (!this.muted) {
          this.playComboFlourish(true);
          this.playFireworkPop();
        }
      }, 280);
    }
    this.playCrowdCheer();
    this.speakLine(isSamrat ? 'KAI PO CHE! Emperor defeated!' : 'KAI PO CHE!', {
      pitch: 1.24,
      rate: 1.12,
      volume: 1.0,
      deep: false,
    });
  }

  /** Crisp silver chime when executing a Perfect Dheel (75–90% release). */
  public playPerfectDheel(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [659.25, 987.77, 1318.5].forEach((freq, i) => {
      const t = now + i * 0.04;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Rapid wooden firki spool spin whir when activating Partner Assist (Shift / E). */
  public playFirkiAssist(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.042;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420 + i * 85, t);
      osc.frequency.exponentialRampToValueAtTime(280 + i * 65, t + 0.032);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.04);
    }
    this.playPowerUp('firki');
  }

  /** Cheerful triple sparkle chime when an Achievement unlocks. */
  public playAchievementUnlock(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.44);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  /** Synthesized rooftop crowd-cheer swell using layered formant-filtered pink noise. */
  public playCrowdCheer(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const formants = [
      { freq: 620, q: 2.2, gain: 0.24 },
      { freq: 1240, q: 2.8, gain: 0.18 },
      { freq: 2350, q: 3.4, gain: 0.11 },
    ];

    formants.forEach((f) => {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.noiseBuffer!;
      src.loop = true;

      const bp = this.ctx!.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f.freq * 0.88, now);
      bp.frequency.exponentialRampToValueAtTime(f.freq * 1.12, now + 0.45);
      bp.frequency.exponentialRampToValueAtTime(f.freq * 0.94, now + 1.85);
      bp.Q.value = f.q;

      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(f.gain, now + 0.34);
      g.gain.setValueAtTime(f.gain * 0.85, now + 0.9);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.05);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(now, Math.random() * 0.9, 2.1);
    });
  }

  /** Ascending festive celebration cadence when clearing a Campaign level. */
  public playLevelComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = this.ctx!.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.66);
    });
    this.playComboFlourish(false);
  }

  /** Soft aerial firework pop for the Victory screen fireworks showcase. */
  public playFireworkPop(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140 + Math.random() * 40, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.16, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.2);

    const crackle = this.ctx.createBufferSource();
    crackle.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, now);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.12, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    crackle.connect(hp);
    hp.connect(cg);
    cg.connect(this.masterGain);
    crackle.start(now, Math.random(), 0.3);
  }

  private playTensionCreak(tensionRatio: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 320 + tensionRatio * 480;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + 0.055);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(base * 2.2, now);
    bp.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.025 + tensionRatio * 0.04, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Electric crackling manjha scrape when strings intersect in Pench. */
  public playPenchScrape(winning: boolean, intensity = 0.5): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    if (this.clashSoundCooldown > 0) return;

    const power = Math.min(1, Math.max(0, intensity));
    // Crackle accelerates rapidly as the clash approaches snapping point.
    this.clashSoundCooldown = 0.056 - power * 0.024;

    const now = this.ctx.currentTime;

    // 1. Gritty glass-on-glass friction rasp
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((winning ? 2600 : 1550) + power * 1100 + Math.random() * 450, now);
    bp.Q.value = 3.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((winning ? 0.14 : 0.12) + power * 0.08, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.075);

    // 2. Sharp micro-crackle spark pops mimicking taut manjha fibers shearing
    const popCount = power > 0.55 ? 2 : 1;
    for (let i = 0; i < popCount; i++) {
      const pt = now + i * (0.014 + Math.random() * 0.012);
      const pop = this.ctx.createOscillator();
      pop.type = 'triangle';
      const f = (winning ? 2100 : 1250) + Math.random() * 1850;
      pop.frequency.setValueAtTime(f, pt);
      pop.frequency.exponentialRampToValueAtTime(f * 0.42, pt + 0.022);

      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.0008, pt);
      pg.gain.linearRampToValueAtTime(0.045 + power * 0.055, pt + 0.003);
      pg.gain.exponentialRampToValueAtTime(0.0008, pt + 0.028);

      pop.connect(pg);
      pg.connect(this.masterGain);
      pop.start(pt);
      pop.stop(pt + 0.032);
    }
  }

  /** Celebratory cut: sharp snap + Indian dhol beat + ascending chime! */
  public playCutCelebration(isBoss: boolean, streak: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Crisp string snap transient
    this.playSnapAt(now, 0.24);

    // 2. Warm double-headed Dhol rhythm (Dha-Dhin!)
    const dholOffsets = isBoss ? [0, 0.13, 0.26, 0.42] : [0.02, 0.16];
    dholOffsets.forEach((offset, idx) => {
      const t = now + offset;
      // Low resonant bayaa bass membrane
      const bass = this.ctx!.createOscillator();
      bass.type = 'sine';
      const pitchStart = idx % 2 === 0 ? 155 : 132;
      bass.frequency.setValueAtTime(pitchStart, t);
      bass.frequency.exponentialRampToValueAtTime(58, t + 0.19);

      const bassGain = this.ctx!.createGain();
      bassGain.gain.setValueAtTime(0.001, t);
      bassGain.gain.linearRampToValueAtTime(isBoss ? 0.42 : 0.34, t + 0.008);
      bassGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      bass.connect(bassGain);
      bassGain.connect(this.masterGain!);
      bass.start(t);
      bass.stop(t + 0.26);

      // Crisp high tilli wooden stick slap
      if (this.noiseBuffer) {
        const slap = this.ctx!.createBufferSource();
        slap.buffer = this.noiseBuffer;
        const bp = this.ctx!.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx % 2 === 0 ? 920 : 1280, t);
        bp.Q.value = 1.9;
        const sg = this.ctx!.createGain();
        sg.gain.setValueAtTime(0.001, t);
        sg.gain.linearRampToValueAtTime(0.24, t + 0.005);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        slap.connect(bp);
        bp.connect(sg);
        sg.connect(this.masterGain!);
        slap.start(t, Math.random(), 0.095);
      }
    });

    // 3. Bright festive pentatonic chime (rises slightly with Cut Streak)
    const rootShift = Math.min(7, Math.max(0, streak - 1)) * 0.5;
    const semitone = (n: number) => 523.25 * Math.pow(2, (n + rootShift) / 12);
    const notes = isBoss ? [0, 4, 7, 12, 16, 19] : [0, 4, 7, 12];
    notes.forEach((semi, idx) => {
      const t = now + 0.05 + idx * 0.065;
      const osc = this.ctx!.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(semitone(semi), t);

      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isBoss ? 0.14 : 0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (isBoss ? 0.65 : 0.48));

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.72);
    });
  }

  /** Dramatic player string snap sound (over-tension or cut loss). */
  public playStringSnap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSnapAt(now, 0.36);

    // Descending resonant twang of recoiling manjha
    const twang = this.ctx.createOscillator();
    twang.type = 'sawtooth';
    twang.frequency.setValueAtTime(640, now);
    twang.frequency.exponentialRampToValueAtTime(92, now + 0.42);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, now);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.42);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    twang.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    twang.start(now);
    twang.stop(now + 0.48);
  }

  private playSnapAt(time: number, gainLevel: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainLevel, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(time, Math.random() * 0.5, 0.12);
  }

  /** Soft swoosh swell when the wind shifts direction. */
  public playWindShift(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(760, now + 0.35);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.9);
    bp.Q.value = 2.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random(), 1.0);
  }

  /** Wing flutter + soft chirp when a kite bumps a bird flock. */
  public playBirdStun(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(680 + i * 110, t);
        bp.Q.value = 2.2;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.18, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(t, Math.random(), 0.07);
      }
    }

    const chirp = this.ctx.createOscillator();
    chirp.type = 'sine';
    chirp.frequency.setValueAtTime(1650, now + 0.03);
    chirp.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.03);
    cg.gain.linearRampToValueAtTime(0.09, now + 0.05);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    chirp.connect(cg);
    cg.connect(this.masterGain);
    chirp.start(now + 0.03);
    chirp.stop(now + 0.2);
  }

  /** Crisp woody firki spool tick for menu buttons. */
  public playClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.04);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  /** Soft fanfare when a new wave starts. */
  public playWaveChime(isBossWave: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isBossWave ? [293.66, 369.99, 440, 587.33] : [392, 493.88, 587.33];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = this.ctx!.createOscillator();
      osc.type = isBossWave ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isBossWave ? 0.12 : 0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.56);
    });
  }

  /** Crisp upward wrist-flick wind whoosh for the Thumka dodge trick. */
  public playThumka(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(1950, now + 0.18);
      bp.Q.value = 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now, Math.random(), 0.26);
    }

    const flick = this.ctx.createOscillator();
    flick.type = 'triangle';
    flick.frequency.setValueAtTime(380, now);
    flick.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    const fg = this.ctx.createGain();
    fg.gain.setValueAtTime(0.09, now);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    flick.connect(fg);
    fg.connect(this.masterGain);
    flick.start(now);
    flick.stop(now + 0.18);
  }

  /** Fiery flare chime when string ignites into Agni Manjha through a Night Tukkal. */
  public playAgniIgnite(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.3, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now, Math.random(), 0.44);
    }
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const t = now + i * 0.045;
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Sparkling upward chime on collecting Golden Firki or airy swell on Wind Gust. */
  public playPowerUp(type: 'firki' | 'gust'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (type === 'firki') {
      const freqs = [587.33, 783.99, 1046.5, 1318.5];
      freqs.forEach((freq, i) => {
        const t = now + i * 0.055;
        const osc = this.ctx!.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);

        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    } else {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420, now);
        bp.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
        bp.Q.value = 2.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(now, Math.random(), 0.5);
      }

      [440, 659.25, 880].forEach((freq, i) => {
        const t = now + i * 0.06;
        const osc = this.ctx!.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.1, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    }
  }
}
