/**
 * Main game state machine and simulation coordinator for
 * Kai Po Che! — Uttarayan Physics Duel.
 * Coordinates MENU / PLAYING / PAUSED / GAMEOVER states, wave progression,
 * dual controls (mouse/touch + keyboard), Pench clash duels, hitstop,
 * bird flocks, high-score persistence, audio, and rendering.
 */

import { SoundManager } from '../audio/SoundManager.ts';
import { BirdFlock, Kite, PowerUp, type KiteKind, type PowerUpType } from '../entities/Kite.ts';
import { ParticleSystem } from '../entities/ParticleSystem.ts';
import { HUD, type GameMode, type GameScreen, type TimeOfDayLabel } from '../ui/HUD.ts';
import { Renderer } from '../ui/Renderer.ts';
import {
  type Vec2,
  type WindState,
  calculatePenchPower,
  clamp,
  createWindState,
  findStringIntersection,
  lerp,
  updateWind,
} from './Physics.ts';

const HIGHSCORE_STORAGE_KEY = 'kaipoche_highscore_v1';
const TUTORIAL_STORAGE_KEY = 'kaipoche_tutorial_seen_v1';
const STREAK_WINDOW_SEC = 11.0;
const QUICK_CUT_SEC = 6.5;
const GOLDEN_FIRKI_DURATION = 5.0;
const WIND_GUST_DURATION = 6.0;

interface CampaignLevelConfig {
  level: number;
  name: string;
  subtitle: string;
  dayTarget: number;
  maxWindSpeed: number;
  goalCuts: number;
  pool: KiteKind[];
  hasMiniBoss?: boolean;
  isFinale?: boolean;
}

const CAMPAIGN_LEVELS: readonly CampaignLevelConfig[] = [
  {
    level: 1,
    name: 'Morning Rooftops',
    subtitle: 'Agaasi Dawn',
    dayTarget: 0.0,
    maxWindSpeed: 58,
    goalCuts: 3,
    pool: ['drifter'],
  },
  {
    level: 2,
    name: 'Pols of Ahmedabad',
    subtitle: 'Midday Gusts',
    dayTarget: 1.0,
    maxWindSpeed: 88,
    goalCuts: 5,
    pool: ['drifter', 'cutter'],
  },
  {
    level: 3,
    name: 'Golden Hour Pench',
    subtitle: 'Sunset Duel',
    dayTarget: 2.0,
    maxWindSpeed: 104,
    goalCuts: 7,
    pool: ['drifter', 'cutter', 'boss'],
  },
  {
    level: 4,
    name: 'Night Tukkals',
    subtitle: 'Lantern Sky',
    dayTarget: 3.0,
    maxWindSpeed: 108,
    goalCuts: 8,
    pool: ['drifter', 'cutter', 'boss'],
    hasMiniBoss: true,
  },
  {
    level: 5,
    name: 'The Grand Finale',
    subtitle: 'Raja Patang Showdown',
    dayTarget: 4.0,
    maxWindSpeed: 114,
    goalCuts: 1,
    pool: ['cutter', 'drifter'],
    isFinale: true,
  },
];

/**
 * Main game coordinator managing the state machine (`MENU`, `PLAYING`, `PAUSED`, `GAMEOVER`, `VICTORY`),
 * 5-Level Festival Campaign & Endless Uttarayan modes, dual controls, Pench clashes,
 * collectible power-ups, Raja Patang boss events, audio cues, and high-score persistence.
 */
export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer = new Renderer();
  private readonly particles = new ParticleSystem();
  private readonly sound = new SoundManager();
  private readonly hud: HUD;

  private width = 1280;
  private height = 720;
  private rooftopY = 630;
  private dpr = 1;

  private state: GameScreen = 'MENU';
  private mode: GameMode = 'campaign';
  private time = 0;
  /** 0 Morning -> 1 Afternoon -> 2 Sunset -> 3 Night -> 4 Crimson-Gold Finale. */
  private dayProgress = 1.65;
  private lastDayPhase: TimeOfDayLabel = 'MORNING';
  private wind: WindState = createWindState();

  // Campaign progression state
  private campaignLevel = 1;
  private levelCuts = 0;
  private miniBossSpawned = false;
  private miniBossDefeated = false;
  private rajaDefeatedInLevel = false;
  private levelTransitionTimer = 0;
  private bossWarningTimer = 0;
  private victoryFireworkTimer = 0;

  private player: Kite | null = null;
  private rivals: Kite[] = [];
  private cutKites: Kite[] = [];
  private birds: BirdFlock[] = [];
  private powerUps: PowerUp[] = [];
  private activeClashes: { point: Vec2; winning: boolean; intensity: number }[] = [];
  private clashProgress = new Map<number, number>();

  // Active collectible buff & Raja Boss timers
  private unbreakableTimer = 0;
  private windBoostTimer = 0;
  private powerUpSpawnTimer = 8.5;
  private goldenTrailCooldown = 0;
  private nextRajaCutMilestone = 5;
  private pendingRajaSpawn = false;
  private isTouchDevice = false;

  // Progression & Scoring
  private score = 0;
  private highScore = 0;
  private kitesCut = 0;
  private streak = 0;
  private bestStreak = 0;
  private streakTimer = 0;
  private timeSinceLastCut = 999;
  private wave = 1;
  private pendingSpawns: KiteKind[] = [];
  private spawnTimer = 0;
  private waveClearDelay = 0;
  private paletteCounter = 0;

  // Feel / juice timers
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private cameraZoom = 1;
  private overheatSparkCooldown = 0;
  private birdSpawnTimer = 11.5;
  private playerDeathDelay = 0;
  private pendingGameOverReason: 'tension' | 'cut' = 'cut';
  private gameOverGuardTimer = 0;

  // Input state
  private steeringMode: 'pointer' | 'keyboard' = 'pointer';
  private rawPointerPos: Vec2 = { x: 640, y: 300 };
  private pointerPos: Vec2 = { x: 640, y: 300 };
  private steerPointerId: number | null = null;
  private mouseKheench = false;
  private touchKheench = false;
  private keyKheench = false;
  private keys = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    this.ctx = ctx;
    this.highScore = this.loadHighScore();

    this.hud = new HUD({
      onModeChange: (mode) => {
        this.sound.unlock();
        this.sound.playClick();
        this.mode = mode;
      },
      onPlay: () => {
        this.sound.unlock();
        this.sound.playClick();
        if (!this.hasSeenTutorial()) {
          this.hud.openTutorial();
          return;
        }
        this.startNewRun();
      },
      onTutorialConfirm: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.markTutorialSeen();
        this.startNewRun();
      },
      onPauseToggle: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.togglePause();
      },
      onResume: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.setPaused(false);
      },
      onRestart: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.startNewRun();
      },
      onContinueEndless: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.continueIntoEndless();
      },
      onMainMenu: () => {
        this.sound.unlock();
        this.sound.playClick();
        this.enterMenu();
      },
      onMuteToggle: () => {
        const muted = this.sound.toggleMute();
        this.hud.setMuted(muted);
      },
      onDholToggle: () => {
        const enabled = this.sound.toggleDhol();
        this.hud.setDholEnabled(enabled);
      },
      onTouchKheenchChange: (active) => {
        this.sound.unlock();
        this.touchKheench = active;
      },
    });

    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    if (this.isTouchDevice) {
      document.documentElement.classList.add('has-touch');
      this.hud.setTouchMode(true);
    }

    this.resize();
    this.bindEvents();
    this.hud.setMuted(this.sound.isMuted());
    this.hud.setDholEnabled(this.sound.isDholEnabled());
    this.enterMenu();
  }

  private loadHighScore(): number {
    try {
      const raw = localStorage.getItem(HIGHSCORE_STORAGE_KEY);
      const val = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(val: number): void {
    try {
      localStorage.setItem(HIGHSCORE_STORAGE_KEY, String(val));
    } catch {
      // Ignore storage restrictions.
    }
  }

  private hasSeenTutorial(): boolean {
    try {
      return localStorage.getItem(TUTORIAL_STORAGE_KEY) === 'true';
    } catch {
      return true;
    }
  }

  private markTutorialSeen(): void {
    try {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage restrictions.
    }
  }

  private getTimeOfDayTarget(score: number): number {
    if (score >= 1650) return 3.0;
    if (score >= 950) return 2.0 + clamp((score - 950) / 700, 0, 1);
    if (score >= 400) return 1.0 + clamp((score - 400) / 550, 0, 1);
    return clamp(score / 400, 0, 1);
  }

  private getTimeOfDayLabel(progress: number): TimeOfDayLabel {
    if (progress >= 3.45) return 'FINALE';
    if (progress < 0.72) return 'MORNING';
    if (progress < 1.55) return 'AFTERNOON';
    if (progress < 2.38) return 'SUNSET';
    return 'NIGHT';
  }

  private getCurrentCampaignConfig(): CampaignLevelConfig {
    return CAMPAIGN_LEVELS[clamp(this.campaignLevel - 1, 0, CAMPAIGN_LEVELS.length - 1)];
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.rooftopY = Math.round(this.height - clamp(this.height * 0.105, 62, 92));

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.renderer.resize(this.width, this.height, this.rooftopY);
    this.particles.resize(this.width, this.height);

    // Keep player anchored cleanly to center foreground rooftop on resize.
    if (this.player) {
      this.player.anchor.x = this.width * 0.5;
      this.player.anchor.y = this.rooftopY - 12;
      this.player.pos.x = clamp(this.player.pos.x, 48, this.width - 48);
      this.player.pos.y = clamp(this.player.pos.y, 64, this.rooftopY - 100);
    }
    this.rawPointerPos.x = clamp(this.rawPointerPos.x, 48, this.width - 48);
    this.rawPointerPos.y = clamp(this.rawPointerPos.y, 64, this.rooftopY - 100);
    this.pointerPos.x = clamp(this.pointerPos.x, 48, this.width - 48);
    this.pointerPos.y = clamp(this.pointerPos.y, 64, this.rooftopY - 100);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize());

    // Guarantee clean Web Audio unlock on very first click/tap/keypress anywhere
    const unlockOnce = () => {
      this.sound.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('touchstart', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true });

    // Pointer steering + mouse Kheench hold (touch drags steer while dedicated button holds Kheench)
    this.canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (e.pointerType === 'touch' && !this.isTouchDevice) {
        this.isTouchDevice = true;
        document.documentElement.classList.add('has-touch');
        this.hud.setTouchMode(true);
      }
      if (this.state !== 'PLAYING') return;
      this.steeringMode = 'pointer';
      this.steerPointerId = e.pointerId;
      this.rawPointerPos.x = e.clientX;
      this.rawPointerPos.y = e.clientY;
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseKheench = true;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.state !== 'PLAYING') return;
      if (e.pointerType === 'touch' && this.steerPointerId !== null && e.pointerId !== this.steerPointerId) {
        return;
      }
      if (e.pointerType === 'mouse' || e.pointerId === this.steerPointerId) {
        this.steeringMode = 'pointer';
        this.rawPointerPos.x = e.clientX;
        this.rawPointerPos.y = e.clientY;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseKheench = false;
      }
      if (e.pointerId === this.steerPointerId) {
        this.steerPointerId = null;
      }
    });

    window.addEventListener('pointercancel', (e) => {
      if (e.pointerId === this.steerPointerId) {
        this.steerPointerId = null;
      }
      this.mouseKheench = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.state === 'PLAYING') e.preventDefault();
    });

    // Clear held inputs if user switches browser tab.
    window.addEventListener('blur', () => {
      this.mouseKheench = false;
      this.keyKheench = false;
      this.touchKheench = false;
      this.keys.clear();
      if (this.state === 'PLAYING') {
        this.setPaused(true);
      }
    });

    // Keyboard controls + shortcuts
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'KeyM' && !e.repeat) {
        this.sound.unlock();
        const muted = this.sound.toggleMute();
        this.hud.setMuted(muted);
        return;
      }

      if (code === 'KeyB' && !e.repeat) {
        const enabled = this.sound.toggleDhol();
        this.hud.setDholEnabled(enabled);
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        if (this.hud.isControlsOpen()) {
          this.hud.setControlsOpen(false);
          return;
        }
        if (this.state === 'PLAYING' || this.state === 'PAUSED') {
          this.togglePause();
        }
        return;
      }

      if (this.state === 'MENU' && !this.hud.isControlsOpen() && (code === 'Enter' || code === 'Space') && !e.repeat) {
        this.sound.unlock();
        this.sound.playClick();
        if (!this.hasSeenTutorial()) {
          this.hud.openTutorial();
          return;
        }
        this.startNewRun();
        return;
      }

      if (this.state === 'GAMEOVER' && this.gameOverGuardTimer <= 0 && (code === 'Enter' || code === 'Space' || code === 'KeyR') && !e.repeat) {
        this.sound.unlock();
        this.sound.playClick();
        this.startNewRun();
        return;
      }

      if (this.state !== 'PLAYING') return;

      this.sound.unlock();
      this.keys.add(code);
      if (code === 'Space') {
        this.keyKheench = true;
      }
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD'
      ) {
        this.steeringMode = 'keyboard';
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') {
        this.keyKheench = false;
      }
    });
  }

  private enterMenu(): void {
    this.state = 'MENU';
    this.sound.cancelSpeech();
    this.resetInputFlags();
    this.particles.clearCombatEffects();
    this.activeClashes = [];
    this.clashProgress.clear();
    this.cutKites = [];
    this.birds = [];
    this.powerUps = [];
    this.unbreakableTimer = 0;
    this.windBoostTimer = 0;
    this.bossWarningTimer = 0;
    this.levelTransitionTimer = 0;
    this.wind = createWindState();
    this.dayProgress = 1.65;
    this.lastDayPhase = 'SUNSET';
    this.hud.setMode(this.mode);

    // Populate lively autonomous kites across the Ahmedabad sunset title screen.
    this.player = new Kite(
      'player',
      { x: this.width * 0.5, y: this.rooftopY * 0.44 },
      { x: this.width * 0.5, y: this.rooftopY - 12 },
      1
    );
    this.rivals = [
      new Kite('drifter', { x: this.width * 0.24, y: this.rooftopY * 0.34 }, { x: this.width * 0.2, y: this.rooftopY - 8 }, 1, 0),
      new Kite('cutter', { x: this.width * 0.74, y: this.rooftopY * 0.32 }, { x: this.width * 0.8, y: this.rooftopY - 8 }, 1, 0),
      new Kite('boss', { x: this.width * 0.38, y: this.rooftopY * 0.24 }, { x: this.width * 0.34, y: this.rooftopY - 10 }, 2, 0),
      new Kite('drifter', { x: this.width * 0.64, y: this.rooftopY * 0.48 }, { x: this.width * 0.66, y: this.rooftopY - 8 }, 1, 1),
    ];

    this.hud.setScreen('MENU', this.highScore);
  }

  private startNewRun(): void {
    this.markTutorialSeen();
    this.state = 'PLAYING';
    this.resetInputFlags();
    this.particles.clearCombatEffects();
    this.activeClashes = [];
    this.clashProgress.clear();
    this.cutKites = [];
    this.rivals = [];
    this.birds = [];
    this.powerUps = [];

    this.wind = createWindState();
    this.score = 0;
    this.kitesCut = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.streakTimer = 0;
    this.timeSinceLastCut = 999;
    this.wave = 1;
    this.dayProgress = 0;
    this.lastDayPhase = 'MORNING';
    this.unbreakableTimer = 0;
    this.windBoostTimer = 0;
    this.powerUpSpawnTimer = 8.5 + Math.random() * 3.5;
    this.goldenTrailCooldown = 0;
    this.nextRajaCutMilestone = 5;
    this.pendingRajaSpawn = false;
    this.campaignLevel = 1;
    this.levelCuts = 0;
    this.miniBossSpawned = false;
    this.miniBossDefeated = false;
    this.rajaDefeatedInLevel = false;
    this.levelTransitionTimer = 0;
    this.bossWarningTimer = 0;
    this.victoryFireworkTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.cameraZoom = 1;
    this.overheatSparkCooldown = 0;
    this.playerDeathDelay = 0;
    this.birdSpawnTimer = 11 + Math.random() * 6;
    this.waveClearDelay = 0;

    this.player = new Kite(
      'player',
      { x: this.width * 0.5, y: this.rooftopY * 0.52 },
      { x: this.width * 0.5, y: this.rooftopY - 12 },
      1
    );
    this.rawPointerPos = { x: this.width * 0.5, y: this.rooftopY * 0.44 };
    this.pointerPos = { x: this.width * 0.5, y: this.rooftopY * 0.44 };

    if (this.mode === 'campaign') {
      this.startCampaignLevel(1);
    } else {
      this.queueWave(1);
    }
    this.hud.setScreen('PLAYING', this.highScore);
  }

  /** Seamlessly transitions a Campaign Champion run into Endless Uttarayan preserving score & stats. */
  private continueIntoEndless(): void {
    this.mode = 'endless';
    this.hud.setMode('endless');
    this.state = 'PLAYING';
    this.resetInputFlags();
    this.rivals = [];
    this.pendingSpawns = [];
    this.bossWarningTimer = 0;
    this.levelTransitionTimer = 0;
    this.nextRajaCutMilestone = this.kitesCut + 5;
    this.pendingRajaSpawn = false;
    this.dayProgress = 2.6;
    this.lastDayPhase = 'NIGHT';

    if (!this.player || this.player.state === 'cut') {
      this.player = new Kite(
        'player',
        { x: this.width * 0.5, y: this.rooftopY * 0.52 },
        { x: this.width * 0.5, y: this.rooftopY - 12 },
        this.wave
      );
    } else {
      this.player.tension = 0;
    }

    this.queueWave(Math.max(5, this.wave + 1));
    this.hud.showAnnouncement('ENDLESS UTTARAYAN BEGINS!', 'boss', 2.4);
    this.hud.setScreen('PLAYING', this.highScore);
  }

  private startCampaignLevel(levelNum: number): void {
    this.campaignLevel = clamp(levelNum, 1, CAMPAIGN_LEVELS.length);
    this.wave = this.campaignLevel;
    this.levelCuts = 0;
    this.miniBossSpawned = false;
    this.miniBossDefeated = false;
    this.rajaDefeatedInLevel = false;
    this.pendingSpawns = [];
    this.rivals = [];
    this.clashProgress.clear();
    this.spawnTimer = 0.45;
    if (this.player) {
      this.player.tension = 0;
    }

    const cfg = this.getCurrentCampaignConfig();
    this.wind.targetSpeed = Math.min(this.wind.targetSpeed, cfg.maxWindSpeed);
    this.wind.speed = Math.min(this.wind.speed, cfg.maxWindSpeed);

    if (cfg.isFinale) {
      // Dramatic Level 5 finale: escort Fighter + 3-clash Raja Patang!
      this.pendingSpawns = ['cutter'];
      this.spawnRajaPatang(3);
      return;
    }

    // Seed initial batch smoothly for the level
    for (let i = 0; i < Math.min(cfg.goalCuts, 4); i++) {
      this.pendingSpawns.push(cfg.pool[i % cfg.pool.length]);
    }

    this.hud.showAnnouncement(
      `LEVEL ${cfg.level} · ${cfg.name.toUpperCase()}`,
      cfg.level === 4 ? 'boss' : 'wave',
      2.6
    );
    this.sound.playWaveChime(cfg.level >= 4);
  }

  private resetInputFlags(): void {
    this.mouseKheench = false;
    this.keyKheench = false;
    this.touchKheench = false;
    this.steerPointerId = null;
    this.keys.clear();
  }

  private togglePause(): void {
    if (this.state === 'PLAYING') {
      this.setPaused(true);
    } else if (this.state === 'PAUSED') {
      this.setPaused(false);
    }
  }

  private setPaused(paused: boolean): void {
    if (paused && this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.sound.cancelSpeech();
      this.mouseKheench = false;
      this.keyKheench = false;
      this.touchKheench = false;
      this.hud.setScreen('PAUSED', this.highScore);
    } else if (!paused && this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.hud.setControlsOpen(false);
      this.hud.setScreen('PLAYING', this.highScore);
    }
  }

  private queueWave(waveNum: number): void {
    this.wave = waveNum;
    const queue: KiteKind[] = [];
    const isBossWave = waveNum % 3 === 0;

    if (waveNum === 1) {
      queue.push('drifter', 'drifter');
    } else if (waveNum === 2) {
      queue.push('drifter', 'cutter', 'drifter');
    } else if (isBossWave) {
      queue.push('drifter', 'boss', 'cutter');
      if (waveNum >= 6) queue.push('cutter');
    } else {
      const total = Math.min(6, 3 + Math.floor(waveNum * 0.6));
      for (let i = 0; i < total; i++) {
        queue.push(i % 2 === 0 ? 'cutter' : 'drifter');
      }
    }

    this.pendingSpawns = queue;
    this.spawnTimer = 0.35;

    if (isBossWave) {
      this.hud.showAnnouncement(`WAVE ${waveNum} · GOLDEN TUKKAL (3×)!`, 'boss', 2.8);
    } else {
      this.hud.showAnnouncement(`WAVE ${waveNum}`, 'wave', 1.85);
    }
    this.sound.playWaveChime(isBossWave);
  }

  private spawnRival(kind: KiteKind): void {
    const fromLeft = Math.random() < 0.5;
    const anchorX = fromLeft
      ? this.width * (0.08 + Math.random() * 0.24)
      : this.width * (0.68 + Math.random() * 0.24);
    const startX = fromLeft ? 48 : this.width - 48;
    const startY = clamp(95 + Math.random() * (this.rooftopY * 0.42), 80, this.rooftopY - 140);

    const kite = new Kite(
      kind,
      { x: startX, y: startY },
      { x: anchorX, y: this.rooftopY - 6 - Math.random() * 10 },
      this.wave,
      this.paletteCounter++
    );
    this.rivals.push(kite);

    if (kind === 'boss') {
      this.particles.emitBanner('GOLDEN TUKKAL!', fromLeft ? 210 : this.width - 210, startY + 25, {
        subtext: '3× POINTS · GLOWING RARE KITE',
        color: '#fef08a',
        accent: '#f59e0b',
        scale: 0.94,
        duration: 2.1,
      });
    }
  }

  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);

    if (this.state === 'PAUSED') {
      this.sound.updateAmbient(dt, this.wind.speed * 0.45, false, false, 0);
      return;
    }

    if (this.state === 'GAMEOVER') {
      this.gameOverGuardTimer = Math.max(0, this.gameOverGuardTimer - dt);
    }

    // Slow-motion hitstop (100ms crisp freeze-frame) keeps sparkles & shake electric on every cut!
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = dt * 0.08;
    }

    this.time += simDt;
    this.shakeIntensity *= Math.exp(-dt * 11.5);
    this.cameraZoom = lerp(this.cameraZoom, 1, 1 - Math.exp(-dt * 9.5));

    // Wind field updates continuously across menu & gameplay (capped gently in early Campaign levels)
    updateWind(this.wind, simDt);
    if (this.mode === 'campaign' && this.state === 'PLAYING') {
      const cfg = this.getCurrentCampaignConfig();
      this.wind.targetSpeed = Math.min(this.wind.targetSpeed, cfg.maxWindSpeed);
    }
    if (this.wind.justShifted && this.state === 'PLAYING') {
      this.sound.playWindShift();
      this.hud.showAnnouncement('WIND SHIFTING!', 'wind', 1.7);
    }

    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
    }

    // Dynamic Time-of-Day progression driven by Campaign Level or Endless Score!
    const targetDay =
      this.state === 'MENU'
        ? 1.65
        : this.state === 'VICTORY'
          ? 4.0
          : this.mode === 'campaign'
            ? this.getCurrentCampaignConfig().dayTarget
            : this.getTimeOfDayTarget(this.score);
    this.dayProgress = lerp(this.dayProgress, targetDay, 1 - Math.exp(-dt * 0.55));
    const currentPhase = this.getTimeOfDayLabel(this.dayProgress);
    if (this.state === 'PLAYING' && this.mode === 'endless' && currentPhase !== this.lastDayPhase) {
      this.lastDayPhase = currentPhase;
      const announceText =
        currentPhase === 'AFTERNOON'
          ? 'GOLDEN AFTERNOON'
          : currentPhase === 'SUNSET'
            ? 'DEEP ORANGE SUNSET'
            : currentPhase === 'NIGHT'
              ? 'NIGHT UTTARAYAN · TUKKALS RISE!'
              : 'BRIGHT MORNING';
      this.hud.showAnnouncement(announceText, currentPhase === 'NIGHT' ? 'boss' : 'wave', 2.4);
    }
    const nightLanternFactor = clamp((this.dayProgress - 1.55) / 1.3, 0, 1);

    // Audio wind, tension creak & dynamic rhythmic Indian Dhol pulse
    const playerActive = this.state === 'PLAYING' && this.player !== null && this.player.state === 'active';
    this.sound.updateAmbient(
      dt,
      this.wind.speed,
      playerActive,
      playerActive ? this.player!.isKheench : false,
      playerActive ? this.player!.tension / 100 : 0,
      this.streak
    );

    if (this.state === 'MENU') {
      this.updateMenuDemo(simDt);
      this.particles.update(simDt, this.wind, nightLanternFactor);
      return;
    }

    if (this.state === 'PLAYING') {
      this.updatePlaying(dt, simDt);
    } else if (this.state === 'VICTORY') {
      this.victoryFireworkTimer -= dt;
      if (this.victoryFireworkTimer <= 0) {
        this.victoryFireworkTimer = 0.55 + Math.random() * 0.35;
        this.particles.emitFirework(
          this.width * (0.14 + Math.random() * 0.72),
          this.rooftopY * (0.14 + Math.random() * 0.38)
        );
        this.sound.playFireworkPop();
      }
      this.updateCutKites(simDt);
      this.updateBirds(simDt);
    } else if (this.state === 'GAMEOVER') {
      // Keep tumbling kites & confetti drifting gracefully behind Game Over overlay.
      for (const rival of this.rivals) {
        const ai = rival.computeDemoAI(this.time, this.width, this.rooftopY);
        rival.update(simDt, this.time, this.width, this.height, this.rooftopY, this.wind, ai.targetX, ai.targetY, false);
      }
      this.updateCutKites(simDt);
      this.updateBirds(simDt);
    }

    this.particles.update(dt, this.wind, nightLanternFactor);
  }

  private updateMenuDemo(dt: number): void {
    if (this.player) {
      const pAI = this.player.computeDemoAI(this.time, this.width, this.rooftopY);
      this.player.update(dt, this.time, this.width, this.height, this.rooftopY, this.wind, pAI.targetX, pAI.targetY, pAI.wantKheench);
    }
    for (const rival of this.rivals) {
      const ai = rival.computeDemoAI(this.time, this.width, this.rooftopY);
      rival.update(dt, this.time, this.width, this.height, this.rooftopY, this.wind, ai.targetX, ai.targetY, ai.wantKheench);
    }

    // Gentle ambient sparks if demo strings cross
    this.activeClashes = [];
    if (this.player) {
      for (const rival of this.rivals) {
        const hit = findStringIntersection(this.player.stringPoints, rival.stringPoints, 2);
        if (hit) {
          this.activeClashes.push({ point: hit.point, winning: true, intensity: 0.45 });
          if (Math.random() < 0.25) {
            this.particles.emitClashSparks(hit.point.x, hit.point.y, true, 2);
          }
        }
      }
    }
  }

  private updatePlaying(dt: number, simDt: number): void {
    this.activeClashes = [];

    // Update cut streak decay timer
    if (this.streak > 0 && this.player?.state === 'active') {
      this.timeSinceLastCut += simDt;
      this.streakTimer -= simDt;
      if (this.streakTimer <= 0) {
        this.streak = 0;
        this.streakTimer = 0;
      }
    }

    // Handle brief celebratory breather between Campaign levels
    if (this.levelTransitionTimer > 0) {
      this.levelTransitionTimer -= dt;
      if (this.levelTransitionTimer <= 0 && this.mode === 'campaign') {
        this.startCampaignLevel(this.campaignLevel + 1);
      }
    } else if (this.player?.state === 'active') {
      // Spawn queued rivals (Campaign vs Endless pacing)
      if (this.mode === 'campaign') {
        const cfg = this.getCurrentCampaignConfig();
        const maxConcurrent = cfg.isFinale ? 2 : Math.min(4, 2 + Math.floor(cfg.level / 2));

        // Spawn Level 4 Mini-Boss (2-hit Golden Tukkal) midway through Night Tukkals!
        if (cfg.hasMiniBoss && !this.miniBossSpawned && this.levelCuts >= 3) {
          this.miniBossSpawned = true;
          this.spawnMiniBoss();
        }

        if (cfg.isFinale) {
          if (this.pendingSpawns.length > 0 && this.rivals.length < maxConcurrent) {
            this.spawnTimer -= simDt;
            if (this.spawnTimer <= 0) {
              this.spawnRival(this.pendingSpawns.shift()!);
              this.spawnTimer = 2.6;
            }
          }
        } else {
          const remainingNormal = Math.max(0, cfg.goalCuts - this.levelCuts);
          if (this.pendingSpawns.length > 0 && this.rivals.length < maxConcurrent) {
            this.spawnTimer -= simDt;
            if (this.spawnTimer <= 0) {
              this.spawnRival(this.pendingSpawns.shift()!);
              this.spawnTimer = 1.55;
            }
          } else if (this.pendingSpawns.length === 0 && this.rivals.length < Math.min(maxConcurrent, remainingNormal)) {
            this.pendingSpawns.push(cfg.pool[this.paletteCounter % cfg.pool.length]);
            this.spawnTimer = 1.2;
          }
        }
      } else {
        const maxConcurrent = Math.min(4, 2 + Math.floor(this.wave / 2));
        if (this.pendingSpawns.length > 0 && this.rivals.length < maxConcurrent) {
          this.spawnTimer -= simDt;
          if (this.spawnTimer <= 0) {
            const next = this.pendingSpawns.shift()!;
            this.spawnRival(next);
            this.spawnTimer = 1.65;
          }
        } else if (this.pendingSpawns.length === 0 && this.rivals.length === 0) {
          this.waveClearDelay += simDt;
          if (this.waveClearDelay >= 1.15) {
            this.waveClearDelay = 0;
            this.queueWave(this.wave + 1);
          }
        }
      }
    }

    // Tick active power-up durations
    if (this.unbreakableTimer > 0) this.unbreakableTimer = Math.max(0, this.unbreakableTimer - simDt);
    if (this.windBoostTimer > 0) this.windBoostTimer = Math.max(0, this.windBoostTimer - simDt);

    // Spawn queued Endless Raja Patang boss event cleanly if no Raja is currently airborne
    if (
      this.mode === 'endless' &&
      this.pendingRajaSpawn &&
      this.player?.state === 'active' &&
      !this.rivals.some((r) => r.kind === 'raja')
    ) {
      this.pendingRajaSpawn = false;
      this.spawnRajaPatang(2);
    }

    // Update player kite with silky exponential pointer smoothing for trackpads & mice
    if (this.player) {
      const wantKheench = this.mouseKheench || this.keyKheench || this.touchKheench;
      if (this.steeringMode === 'pointer') {
        const smooth = 1 - Math.exp(-simDt * 22);
        this.pointerPos.x = lerp(this.pointerPos.x, clamp(this.rawPointerPos.x, 44, this.width - 44), smooth);
        this.pointerPos.y = lerp(this.pointerPos.y, clamp(this.rawPointerPos.y, 58, this.rooftopY - 96), smooth);
      } else {
        this.updateKeyboardSteering(simDt, wantKheench);
      }

      const { snappedFromTension } = this.player.update(
        simDt,
        this.time,
        this.width,
        this.height,
        this.rooftopY,
        this.wind,
        this.pointerPos.x,
        this.pointerPos.y,
        wantKheench,
        {
          unbreakable: this.unbreakableTimer > 0,
          speedBoost: this.windBoostTimer > 0 ? 1.38 : 1.0,
        }
      );

      if (snappedFromTension) {
        this.triggerPlayerLoss('tension');
      } else if (this.player.state === 'active' && this.player.tension > 80 && this.player.stringPoints.length > 4) {
        // Emit hot red warning sparks off the vibrating overheated manjha!
        this.overheatSparkCooldown -= dt;
        if (this.overheatSparkCooldown <= 0) {
          const pts = this.player.stringPoints;
          const sample = pts[2 + Math.floor(Math.random() * (pts.length - 4))];
          this.particles.emitOverheatSpark(sample.x, sample.y);
          this.overheatSparkCooldown = 0.045;
        }
      }
    }

    // Update rival kites & emit shimmering golden trail behind rare Golden Tukkal!
    this.goldenTrailCooldown -= dt;
    if (this.player) {
      for (const rival of this.rivals) {
        const ai =
          this.player.state === 'active'
            ? rival.computeRivalAI(simDt, this.time, this.width, this.rooftopY, this.player, this.wave)
            : rival.computeDemoAI(this.time, this.width, this.rooftopY);
        rival.update(
          simDt,
          this.time,
          this.width,
          this.height,
          this.rooftopY,
          this.wind,
          ai.targetX,
          ai.targetY,
          ai.wantKheench
        );

        if ((rival.kind === 'boss' || rival.kind === 'raja') && rival.state === 'active' && this.goldenTrailCooldown <= 0) {
          this.particles.emitGoldenTrail(rival.pos.x, rival.pos.y, this.wind);
        }
      }
    }
    if (this.goldenTrailCooldown <= 0) {
      this.goldenTrailCooldown = 0.065;
    }

    // Drifting collectible power-ups (Golden Firki & Wind Gust)
    this.updatePowerUps(simDt);
    this.powerUpSpawnTimer -= simDt;
    if (this.powerUpSpawnTimer <= 0 && this.powerUps.length < 2 && this.player?.state === 'active') {
      const type: PowerUpType = Math.random() < 0.5 ? 'firki' : 'gust';
      this.powerUps.push(new PowerUp(type, this.width, this.rooftopY, this.wind));
      this.powerUpSpawnTimer = 14 + Math.random() * 5.5;
    }

    // Bird flocks & hazard checks
    this.updateBirds(simDt);
    this.birdSpawnTimer -= simDt;
    if (this.birdSpawnTimer <= 0 && this.birds.length < 2) {
      this.birds.push(new BirdFlock(this.width, this.rooftopY));
      this.birdSpawnTimer = Math.max(9.5, 16 - this.wave * 0.5) + Math.random() * 6;
    }

    // Pench string intersection & cutting math
    if (this.player && this.player.state === 'active') {
      this.resolvePenchClashes(simDt);
    }

    this.updateCutKites(simDt);

    // Wait briefly after player's string snaps so the tumble reads dramatically
    if (this.player && this.player.state === 'cut') {
      this.playerDeathDelay -= dt;
      if (this.playerDeathDelay <= 0) {
        this.finishGameOver();
      }
    }

    // Build HUD status badge (Campaign goal vs Endless Wave)
    let statusLabel = `WAVE ${this.wave}`;
    if (this.mode === 'campaign') {
      const cfg = this.getCurrentCampaignConfig();
      if (cfg.isFinale) {
        const raja = this.rivals.find((r) => r.kind === 'raja');
        const hitsDone = raja ? raja.maxHp - raja.hp : this.rajaDefeatedInLevel ? 3 : 0;
        statusLabel = `Level 5 • Raja Patang ${hitsDone}/3`;
      } else if (cfg.hasMiniBoss) {
        const mbTag = this.miniBossDefeated ? '✓' : 'Mini-Boss';
        statusLabel = `Level 4 • Cut ${Math.min(this.levelCuts, cfg.goalCuts)}/${cfg.goalCuts} + ${mbTag}`;
      } else {
        statusLabel = `Level ${cfg.level} • Cut ${Math.min(this.levelCuts, cfg.goalCuts)}/${cfg.goalCuts} Kites`;
      }
    }

    // Push live state to DOM HUD
    this.hud.update(dt, {
      score: this.score,
      streak: this.streak,
      streakTimerRatio: this.streak > 0 ? clamp(this.streakTimer / STREAK_WINDOW_SEC, 0, 1) : 0,
      statusLabel,
      timeOfDayLabel: this.getTimeOfDayLabel(this.dayProgress),
      kitesCut: this.kitesCut,
      tension: this.player ? this.player.tension : 0,
      isKheench: this.player ? this.player.isKheench : false,
      isStunned: this.player ? this.player.stunTimer > 0 : false,
      unbreakableRatio: clamp(this.unbreakableTimer / GOLDEN_FIRKI_DURATION, 0, 1),
      windBoostRatio: clamp(this.windBoostTimer / WIND_GUST_DURATION, 0, 1),
      wind: this.wind,
      muted: this.sound.isMuted(),
      dholEnabled: this.sound.isDholEnabled(),
    });
  }

  private spawnMiniBoss(): void {
    const fromLeft = Math.random() < 0.5;
    const anchorX = fromLeft ? this.width * 0.18 : this.width * 0.82;
    const startX = fromLeft ? 58 : this.width - 58;
    const startY = clamp(this.rooftopY * 0.3, 96, this.rooftopY - 180);
    const mb = new Kite(
      'boss',
      { x: startX, y: startY },
      { x: anchorX, y: this.rooftopY - 10 },
      this.wave,
      0,
      { hp: 2, isMiniBoss: true }
    );
    this.rivals.push(mb);
    this.sound.playBossEntrance(false);
    this.hud.showAnnouncement('GOLDEN TUKKAL MINI-BOSS!', 'boss', 2.8);
    this.particles.emitBanner('MINI-BOSS!', this.width * 0.5, this.rooftopY * 0.3, {
      subtext: '2 PENCH CLASHES TO CUT',
      color: '#fef08a',
      accent: '#f59e0b',
      scale: 1.05,
      duration: 2.0,
    });
  }

  private spawnRajaPatang(hp = 3): void {
    const fromLeft = Math.random() < 0.5;
    const anchorX = fromLeft ? this.width * 0.16 : this.width * 0.84;
    const startX = fromLeft ? 58 : this.width - 58;
    const startY = clamp(this.rooftopY * 0.28, 92, this.rooftopY - 190);
    const raja = new Kite(
      'raja',
      { x: startX, y: startY },
      { x: anchorX, y: this.rooftopY - 10 },
      this.wave,
      0,
      { hp }
    );
    this.rivals.push(raja);
    this.bossWarningTimer = 2.6;
    this.shakeIntensity = Math.max(this.shakeIntensity, 10);
    this.sound.playBossEntrance(true);
    this.hud.showAnnouncement('RAJA PATANG APPROACHES!', 'boss', 3.2);
    this.particles.emitBanner('RAJA PATANG!', this.width * 0.5, this.rooftopY * 0.28, {
      subtext: `ROYAL BOSS · ${hp} PENCH CLASHES TO CUT`,
      color: '#fef08a',
      accent: '#dc2626',
      scale: 1.18,
      duration: 2.4,
    });
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.update(dt, this.width, this.rooftopY, this.wind);

      if (this.player && this.player.state === 'active' && pu.checkCollect(this.player.pos, this.player.getHitRadius())) {
        pu.active = false;
        this.sound.playPowerUp(pu.type);
        this.particles.emitPowerUpBurst(pu.x, pu.y, pu.type);

        if (pu.type === 'firki') {
          this.player.tension = 0;
          this.unbreakableTimer = GOLDEN_FIRKI_DURATION;
          this.particles.emitBanner('GOLDEN FIRKI!', pu.x, pu.y - 26, {
            subtext: 'TENSION 0% · UNBREAKABLE 5s',
            color: '#fef08a',
            accent: '#f59e0b',
            scale: 0.96,
            duration: 1.55,
          });
        } else {
          this.windBoostTimer = WIND_GUST_DURATION;
          this.particles.emitBanner('WIND GUST!', pu.x, pu.y - 26, {
            subtext: 'SPEED & CUT BOOST · 6s',
            color: '#e0f2fe',
            accent: '#0ea5c6',
            scale: 0.96,
            duration: 1.55,
          });
        }
      }

      if (!pu.active) {
        this.powerUps.splice(i, 1);
      }
    }
  }

  private updateKeyboardSteering(dt: number, wantKheench: boolean): void {
    if (!this.player) return;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) dy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const mag = Math.hypot(dx, dy);
      const speed = wantKheench ? 520 : 390;
      // Steer target leads slightly ahead of the kite for crisp tactile responsiveness.
      this.pointerPos.x = clamp(this.player.pos.x + (dx / mag) * speed * Math.max(dt, 0.16), 44, this.width - 44);
      this.pointerPos.y = clamp(this.player.pos.y + (dy / mag) * speed * Math.max(dt, 0.16), 58, this.rooftopY - 96);
    } else if (this.steeringMode === 'keyboard') {
      this.pointerPos.x = clamp(this.player.pos.x, 44, this.width - 44);
      this.pointerPos.y = clamp(this.player.pos.y, 58, this.rooftopY - 96);
    }
  }

  private updateBirds(dt: number): void {
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const flock = this.birds[i];
      flock.update(dt, this.width);

      if (this.state === 'PLAYING') {
        if (this.player && this.player.state === 'active') {
          const hit = flock.checkHit(this.player.pos, this.player.getHitRadius());
          if (hit) {
            this.player.applyStun(1.05);
            this.shakeIntensity = Math.max(this.shakeIntensity, 6);
            this.sound.playBirdStun();
            this.particles.emitFeathers(hit.x, hit.y, 12);
            this.particles.emitBanner('BIRD STUN!', this.player.pos.x, this.player.pos.y - 42, {
              subtext: 'RECOVERING...',
              color: '#e2e8f0',
              accent: '#64748b',
              scale: 0.78,
              duration: 1.0,
            });
          }
        }

        // Birds can stun rival kites too — emergent sky world!
        for (const rival of this.rivals) {
          if (rival.state !== 'active') continue;
          const hit = flock.checkHit(rival.pos, rival.getHitRadius());
          if (hit) {
            rival.applyStun(1.1);
            this.particles.emitFeathers(hit.x, hit.y, 8);
          }
        }
      }

      if (!flock.active) {
        this.birds.splice(i, 1);
      }
    }
  }

  private resolvePenchClashes(dt: number): void {
    const player = this.player;
    if (!player || player.state !== 'active') return;

    const currentlyTouching = new Set<number>();

    for (let i = this.rivals.length - 1; i >= 0; i--) {
      const rival = this.rivals[i];
      if (rival.state !== 'active' || rival.spawnProtection > 0) continue;

      const hit = findStringIntersection(player.stringPoints, rival.stringPoints, 2);
      if (!hit) continue;

      currentlyTouching.add(rival.id);
      player.clashHeat = 1;
      rival.clashHeat = 1;

      const relSpeed = Math.hypot(player.vel.x - rival.vel.x, player.vel.y - rival.vel.y);
      const isUnbreakable = this.unbreakableTimer > 0;
      const windCutBonus = this.windBoostTimer > 0 ? 35 : 0;
      const playerPower =
        calculatePenchPower(
          player.isKheench,
          player.tension / 100,
          relSpeed,
          player.strengthBonus + windCutBonus
        ) + (isUnbreakable ? 65 : 0);
      const rivalPower = calculatePenchPower(
        rival.isKheench,
        rival.tension / 100,
        relSpeed * 0.85,
        rival.strengthBonus
      );

      const diff = playerPower - rivalPower;
      const winning = isUnbreakable || diff >= -4;

      // Accumulate Pench dominance smoothly toward instant crisp cut or brief spark duel.
      const prev = this.clashProgress.get(rival.id) ?? 0;
      const rate = isUnbreakable
        ? Math.max(5.5, diff * 0.18)
        : diff >= 0
          ? Math.max(2.1, diff * 0.145)
          : Math.min(-1.8, diff * 0.125);
      const next = prev + rate * dt;
      this.clashProgress.set(rival.id, next);

      // Escalate spark shower & crackle frequency as the duel approaches breaking point.
      const clashIntensity = clamp(Math.max(Math.abs(next) / 1.0, Math.abs(diff) / 85), 0.35, 1);

      this.activeClashes.push({
        point: hit.point,
        winning,
        intensity: clashIntensity,
      });

      this.particles.emitClashSparks(hit.point.x, hit.point.y, winning, clashIntensity > 0.72 ? 8 : 5, clashIntensity);
      this.sound.playPenchScrape(winning, clashIntensity);

      if (next >= 1.0) {
        this.cutRivalKite(i, hit.point, hit.segIndexB);
      } else if (!isUnbreakable && next <= -1.18) {
        this.triggerPlayerLoss('cut', hit.point, hit.segIndexA);
        return;
      }
    }

    // Decay clash accumulators for separated strings
    for (const [id, val] of this.clashProgress.entries()) {
      if (!currentlyTouching.has(id)) {
        const cooled = val * Math.exp(-dt * 4.5);
        if (Math.abs(cooled) < 0.04) this.clashProgress.delete(id);
        else this.clashProgress.set(id, cooled);
      }
    }
  }

  private cutRivalKite(index: number, cutPoint: Vec2, cutSegIndex?: number): void {
    const rival = this.rivals[index];
    const isRaja = rival.kind === 'raja';
    const isMiniBoss = rival.isMiniBoss;
    const isBoss = rival.kind === 'boss';

    // Multi-hit bosses (Mini-Boss = 2 clashes, Raja Patang = 2 in Endless / 3 in Level 5 Finale)
    if ((isRaja || isMiniBoss) && rival.hp > 1) {
      rival.hp -= 1;
      rival.spawnProtection = 1.35;
      rival.isKheench = false;
      rival.tension = Math.max(0, rival.tension - 35);
      const pushDir = this.player ? Math.sign(rival.pos.x - this.player.pos.x) || 1 : 1;
      rival.vel.x = pushDir * 290;
      rival.vel.y = -180;
      this.clashProgress.delete(rival.id);

      if (this.player) {
        this.player.tension = Math.max(0, this.player.tension - 18);
      }

      this.hitstopTimer = 0.10;
      this.shakeIntensity = 12;
      this.cameraZoom = 1.022;
      this.particles.emitShockwave(cutPoint.x, cutPoint.y, '#fb7185', 112);
      this.particles.emitClashSparks(cutPoint.x, cutPoint.y, true, 30, 1.0);
      this.particles.emitBanner('ARMOR CRACKED!', rival.pos.x, rival.pos.y - 34, {
        subtext: `${rival.hp} ${rival.hp === 1 ? 'CLASH' : 'CLASHES'} LEFT!`,
        color: '#fef08a',
        accent: '#e11d48',
        scale: 1.08,
        duration: 1.65,
      });
      this.sound.playCutCelebration(true, Math.max(2, this.streak));
      return;
    }

    this.rivals.splice(index, 1);
    this.clashProgress.delete(rival.id);

    rival.cutFree(this.wind, false, cutPoint, cutSegIndex);
    this.cutKites.push(rival);

    // Update streak & scoring
    this.kitesCut += 1;
    this.streak += 1;
    this.streakTimer = STREAK_WINDOW_SEC;
    this.bestStreak = Math.max(this.bestStreak, this.streak);

    if (this.mode === 'campaign') {
      if (isMiniBoss) {
        this.miniBossDefeated = true;
      } else if (isRaja) {
        this.rajaDefeatedInLevel = true;
      } else {
        this.levelCuts += 1;
      }
    } else if (this.kitesCut >= this.nextRajaCutMilestone) {
      // Trigger Endless Raja Patang Boss every 5 kites cut!
      this.nextRajaCutMilestone += 5;
      this.pendingRajaSpawn = true;
    }

    const isQuickCut = this.timeSinceLastCut < QUICK_CUT_SEC && this.kitesCut > 1;
    this.timeSinceLastCut = 0;

    const streakMult = Math.min(5, this.streak);
    const quickBonus = isQuickCut ? 50 : 0;
    const earned = rival.pointValue * streakMult + quickBonus;
    this.score += earned;

    // Adrenaline cooldown reward on successful cut
    if (this.player) {
      this.player.tension = Math.max(0, this.player.tension - 14);
    }

    // Electric 100ms hitstop, subtle screen shake, micro-punch zoom, confetti storm & dhol fanfare!
    this.hitstopTimer = 0.10;
    this.shakeIntensity = isRaja ? 17 : isBoss ? 14.5 : 9.5;
    this.cameraZoom = isRaja ? 1.036 : isBoss ? 1.028 : 1.016;
    this.particles.emitCutCelebration(cutPoint.x, cutPoint.y, isBoss, isRaja);

    // Escalating combo banners that keep "KAI PO CHE!" front and center!
    let bannerTitle = 'KAI PO CHE!';
    let bannerColor = '#fff8e1';
    let bannerAccent = '#f97316';
    let bannerScale = 1.04;
    const subParts: string[] = [];

    if (isRaja) {
      bannerTitle = 'KAI PO CHE!';
      bannerColor = '#fef08a';
      bannerAccent = '#dc2626';
      bannerScale = 1.32;
      subParts.push('RAJA PATANG DEFEATED!');
    } else if (isMiniBoss) {
      bannerTitle = 'MINI-BOSS CUT!';
      bannerColor = '#fef08a';
      bannerAccent = '#f59e0b';
      bannerScale = 1.24;
      subParts.push('KAI PO CHE!');
    } else if (this.streak >= 5) {
      bannerTitle = 'UNSTOPPABLE!';
      bannerColor = '#fef08a';
      bannerAccent = '#e11d48';
      bannerScale = 1.24;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 4) {
      bannerTitle = 'SUPER CUT ×4!';
      bannerColor = '#fef08a';
      bannerAccent = '#f59e0b';
      bannerScale = 1.18;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 3) {
      bannerTitle = 'TRIPLE CUT ×3!';
      bannerColor = '#fde68a';
      bannerAccent = '#f97316';
      bannerScale = 1.14;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 2) {
      bannerTitle = 'DOUBLE CUT ×2!';
      bannerColor = '#fef08a';
      bannerAccent = '#f59e0b';
      bannerScale = 1.1;
      subParts.push('KAI PO CHE!');
    } else if (isBoss) {
      bannerTitle = 'KAI PO CHE! ★';
      bannerColor = '#fef08a';
      bannerAccent = '#f59e0b';
      bannerScale = 1.24;
    }

    subParts.push(`+${earned}`);
    if (isBoss && !isMiniBoss) subParts.push('3× TUKKAL');
    if (isQuickCut) subParts.push('QUICK CUT');

    this.particles.emitBanner(bannerTitle, rival.pos.x, rival.pos.y - 26, {
      subtext: subParts.join(' · '),
      color: bannerColor,
      accent: bannerAccent,
      scale: isBoss || isRaja ? Math.max(bannerScale, 1.24) : bannerScale,
      duration: isRaja || isBoss || this.streak >= 5 ? 2.1 : 1.5,
    });

    if (isRaja) {
      this.particles.emitFirework(cutPoint.x, cutPoint.y);
      this.sound.playCutCelebration(true, this.streak);
      this.sound.playRajaDefeatedVictory();
    } else {
      this.sound.playCutCelebration(isBoss, this.streak);
      if (isBoss || this.streak >= 3) {
        this.sound.playComboFlourish(isBoss);
      }
    }

    // Check Campaign level completion & Grand Finale Champion Victory!
    if (this.mode === 'campaign' && this.levelTransitionTimer <= 0) {
      const cfg = this.getCurrentCampaignConfig();
      if (cfg.isFinale && this.rajaDefeatedInLevel) {
        this.finishCampaignVictory();
      } else if (
        !cfg.isFinale &&
        this.levelCuts >= cfg.goalCuts &&
        (!cfg.hasMiniBoss || this.miniBossDefeated)
      ) {
        this.triggerLevelComplete(cfg.level);
      }
    }
  }

  private triggerLevelComplete(clearedLevel: number): void {
    this.pendingSpawns = [];
    this.rivals = [];
    this.clashProgress.clear();
    this.levelTransitionTimer = 2.15;
    if (this.player) this.player.tension = 0;

    this.particles.emitFirework(this.width * 0.3, this.rooftopY * 0.3);
    this.particles.emitFirework(this.width * 0.7, this.rooftopY * 0.28);
    this.particles.emitBanner('LEVEL COMPLETE!', this.width * 0.5, this.rooftopY * 0.38, {
      subtext: `LEVEL ${clearedLevel} CLEARED · NEXT SKY RISING!`,
      color: '#fef08a',
      accent: '#f59e0b',
      scale: 1.22,
      duration: 2.0,
    });
    this.hud.showAnnouncement(`LEVEL ${clearedLevel} COMPLETE!`, 'boss', 2.0);
    this.sound.playLevelComplete();
  }

  private finishCampaignVictory(): void {
    const isNewBest = this.score > this.highScore;
    if (isNewBest) {
      this.highScore = this.score;
      this.saveHighScore(this.highScore);
    }

    this.state = 'VICTORY';
    this.rivals = [];
    this.pendingSpawns = [];
    this.bossWarningTimer = 0;
    this.victoryFireworkTimer = 0.2;
    this.resetInputFlags();
    this.particles.emitFirework(this.width * 0.28, this.rooftopY * 0.25);
    this.particles.emitFirework(this.width * 0.72, this.rooftopY * 0.26);

    this.hud.setVictory({
      score: this.score,
      highScore: this.highScore,
      isNewBest,
      kitesCut: this.kitesCut,
      bestStreak: this.bestStreak,
    });
    this.hud.setScreen('VICTORY', this.highScore);
  }

  private triggerPlayerLoss(reason: 'tension' | 'cut', cutPoint?: Vec2, cutSegIndex?: number): void {
    if (!this.player || this.player.state === 'cut') return;
    this.pendingGameOverReason = reason;
    this.playerDeathDelay = 1.5;

    const defaultIdx = Math.floor(this.player.stringPoints.length * 0.45);
    const snapSpot = cutPoint ?? this.player.stringPoints[defaultIdx] ?? this.player.pos;

    this.player.cutFree(this.wind, reason === 'tension', snapSpot, cutSegIndex ?? defaultIdx);
    this.cutKites.push(this.player);

    this.hitstopTimer = 0.12;
    this.shakeIntensity = 12;
    this.cameraZoom = 1.02;
    this.particles.emitShockwave(snapSpot.x, snapSpot.y, '#fb7185', 96);
    this.particles.emitClashSparks(snapSpot.x, snapSpot.y, false, 24, 1.0);
    this.particles.emitBanner(
      reason === 'tension' ? 'MANJHA SNAPPED!' : 'DORI CUT!',
      this.player.pos.x,
      this.player.pos.y - 30,
      {
        subtext: reason === 'tension' ? 'TOO MUCH TENSION' : 'PENCH LOST',
        color: '#ffe4e6',
        accent: '#e11d48',
        scale: 1.05,
        duration: 1.6,
      }
    );
    this.sound.playStringSnap();
    this.resetInputFlags();
  }

  private finishGameOver(): void {
    this.sound.cancelSpeech();
    this.bossWarningTimer = 0;
    const isNewBest = this.score > this.highScore;
    if (isNewBest) {
      this.highScore = this.score;
      this.saveHighScore(this.highScore);
    }

    this.state = 'GAMEOVER';
    this.gameOverGuardTimer = 0.55;
    this.hud.setGameOver({
      score: this.score,
      highScore: this.highScore,
      isNewBest,
      kitesCut: this.kitesCut,
      bestStreak: this.bestStreak,
      wave: this.wave,
      reason: this.pendingGameOverReason,
    });
    this.hud.setScreen('GAMEOVER', this.highScore);
  }

  private updateCutKites(dt: number): void {
    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      const k = this.cutKites[i];
      k.update(dt, this.time, this.width, this.height, this.rooftopY, this.wind, k.pos.x, k.pos.y, false);
      if (k.alpha <= 0.01 || k.cutTimer > 4.2) {
        this.cutKites.splice(i, 1);
      }
    }
  }

  public render(): void {
    const shakeX = this.shakeIntensity > 0.2 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeIntensity > 0.2 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      rooftopY: this.rooftopY,
      time: this.time,
      dayProgress: this.dayProgress,
      bossWarningTimer: this.bossWarningTimer,
      wind: this.wind,
      player: this.player,
      rivals: this.rivals,
      cutKites: this.cutKites,
      birds: this.birds,
      powerUps: this.powerUps,
      unbreakableActive: this.unbreakableTimer > 0,
      windBoostActive: this.windBoostTimer > 0,
      particles: this.particles,
      shakeX,
      shakeY,
      cameraZoom: this.cameraZoom,
      activeClashes: this.activeClashes,
      pointerPos: this.pointerPos,
      showReticle: this.steeringMode === 'pointer',
      isPlaying: this.state === 'PLAYING',
      isMenu: this.state === 'MENU',
    });
  }
}
