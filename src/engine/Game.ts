/**
 * Core game state machine & simulation coordinator for
 * Kai Po Che! — Uttarayan Physics Duel.
 * Orchestrates all 5 Game Modes (10-Level Festival Campaign, Endless Uttarayan,
 * Royal Boss Rush, 2P Rooftop Duel, Free Fly Sandbox), Patang Bazaar loadouts,
 * Perfect Dheel, Firki Holder Assist, Thermal Updrafts, Agaasi Mini-Events,
 * 4 Royal Bosses with voices, Achievements, Rank Grades, and Postcard Export.
 */

import { SoundManager } from '../audio/SoundManager.ts';
import {
  BOSS_RUSH_ORDER,
  CAMPAIGN_LEVELS,
  GAME_MODES,
  ROYAL_BOSS_META,
  computeRankGrade,
  createSeededRandom,
  generateDailyPlan,
  getManjhaMeta,
  getShapeMeta,
  getTodayDateKey,
  loadLoadout,
  loadSettings,
  loadUnlockedAchievements,
  saveLoadout,
  saveSettings,
  saveUnlockedAchievements,
  type AchievementId,
  type CampaignLevelConfig,
  type DailyChallengePlan,
  type GameMode,
  type LoadoutConfig,
  type RoyalBossKind,
  type SettingsConfig,
} from '../data/Catalog.ts';
import {
  BirdFlock,
  Kite,
  MiniEventPickup,
  PowerUp,
  ThermalUpdraft,
  type KiteKind,
  type PowerUpType,
} from '../entities/Kite.ts';
import { ParticleSystem } from '../entities/ParticleSystem.ts';
import { HUD, type GameScreen, type TimeOfDayLabel } from '../ui/HUD.ts';
import { exportUttarayanPostcard } from '../ui/PostcardExporter.ts';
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
const FIRKI_ASSIST_DURATION = 4.0;
const FIRKI_ASSIST_COOLDOWN = 20.0;
const THUMKA_DURATION = 0.55;
const THUMKA_COOLDOWN = 3.0;
const AGNI_DURATION = 4.0;
const DOUBLE_TAP_SPACE_MS = 320;
const DUEL_WIN_TARGET = 3;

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
  private dayProgress = 2.8;
  private lastDayPhase: TimeOfDayLabel = 'SUNSET';
  private wind: WindState = createWindState();

  private loadout: LoadoutConfig;
  private settings: SettingsConfig;
  private unlockedAchievements: Set<AchievementId>;

  private player: Kite | null = null;
  private player2: Kite | null = null;
  private rivals: Kite[] = [];
  private cutKites: Kite[] = [];
  private birds: BirdFlock[] = [];
  private powerUps: PowerUp[] = [];
  private thermals: ThermalUpdraft[] = [];
  private eventPickups: MiniEventPickup[] = [];
  private activeClashes: { point: Vec2; winning: boolean; intensity: number }[] = [];
  private clashProgress = new Map<number, number>();
  private duelClashProgress = 0;

  // Campaign & Boss Rush state
  private campaignLevel = 1;
  private bossRushIndex = 0;
  private levelCuts = 0;
  private bossDefeatedInStage = false;
  private bossesDefeatedRun: string[] = [];
  private levelTransitionTimer = 0;
  private bossWarningTimer = 0;
  private victoryFireworkTimer = 0;
  private nextEndlessBossCut = 5;
  private pendingEndlessBoss = false;

  // 2P Duel state
  private p1Wins = 0;
  private p2Wins = 0;
  private duelRoundDelay = 0;
  private duelWinnerText = '';

  // Buffs, abilities & mini-events
  private unbreakableTimer = 0;
  private windBoostTimer = 0;
  private perfectDheelBoostTimer = 0;
  private perfectDheelsCount = 0;
  private wasP1Kheench = false;
  private p1PrevTension = 0;
  private firkiAssistTimer = 0;
  private firkiAssistCooldown = 0;
  private thumkaTimer = 0;
  private thumkaCooldown = 0;
  private agniTimer = 0;
  private agniEmberCooldown = 0;
  private lastSpaceTapTime = 0;
  private dholFeverTimer = 0;
  private miniEventSpawnTimer = 18;
  private thermalSpawnTimer = 11;
  private powerUpSpawnTimer = 8.5;
  private goldenTrailCooldown = 0;
  private crowdCheerTimer = 0;
  private crowdDuckTimer = 0;

  // Daily Challenge deterministic PRNG state
  private dailyPlan: DailyChallengePlan | null = null;
  private dailyRng: (() => number) | null = null;
  private dailyDateKey = '';

  // Telemetry readout
  private lastRelSpeed = 0;
  private lastCutPower = 0;
  private smoothedFps = 60;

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
  private pendingGameOverReason: 'tension' | 'cut' | 'duel2p' = 'cut';
  private gameOverGuardTimer = 0;
  private isTouchDevice = false;
  private portraitBlocked = false;

  // Input state
  private steeringMode: 'pointer' | 'keyboard' = 'pointer';
  private rawPointerPos: Vec2 = { x: 640, y: 300 };
  private pointerPos: Vec2 = { x: 640, y: 300 };
  private steerPointerId: number | null = null;
  private touchSteerOrigin: Vec2 | null = null;
  private touchKiteOrigin: Vec2 | null = null;
  private touchSwipeStart: { x: number; y: number; t: number } | null = null;
  private mouseKheench = false;
  private touchKheench = false;
  private keyKheench = false;
  private keys = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context.');
    this.ctx = ctx;

    this.highScore = this.loadHighScore();
    this.loadout = loadLoadout();
    this.settings = loadSettings();
    this.unlockedAchievements = loadUnlockedAchievements();

    this.hud = new HUD(
      {
        onModeChange: (mode) => {
          this.sound.unlock();
          this.sound.playClick();
          this.mode = mode;
        },
        onPlay: () => {
          this.sound.unlock();
          this.sound.playClick();
          if (this.mode !== 'sandbox' && this.mode !== 'duel2p' && !this.hasSeenTutorial()) {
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
        onDJCycle: () => {
          const track = this.sound.cycleDJTrack();
          this.hud.setDJTrack(track);
        },
        onFirkiAssist: () => {
          this.sound.unlock();
          this.triggerFirkiAssist();
        },
        onThumka: () => {
          this.sound.unlock();
          this.triggerThumka();
        },
        onCopyDailyScore: () => {
          this.sound.unlock();
          this.sound.playClick();
          this.copyDailyChallengeScore();
        },
        onLoadoutChange: (loadout) => {
          this.sound.unlock();
          this.sound.playClick();
          this.loadout = loadout;
          saveLoadout(loadout);
        },
        onSettingsChange: (settings) => {
          this.sound.unlock();
          this.sound.playClick();
          this.settings = settings;
          saveSettings(settings);
        },
        onExportPostcard: (isVictory) => {
          this.sound.unlock();
          this.sound.playClick();
          const modeMeta = GAME_MODES.find((m) => m.id === this.mode) ?? GAME_MODES[0];
          const rankGrade = computeRankGrade(
            this.score,
            this.kitesCut,
            this.perfectDheelsCount,
            this.bossesDefeatedRun.length,
            isVictory
          );
          exportUttarayanPostcard({
            score: this.score,
            highScore: Math.max(this.highScore, this.score),
            kitesCut: this.kitesCut,
            bestStreak: this.bestStreak,
            rankGrade,
            bossesDefeated: [...this.bossesDefeatedRun],
            modeLabel: modeMeta.label,
            isVictory,
          });
        },
        onTouchKheenchChange: (active) => {
          this.sound.unlock();
          this.touchKheench = active;
        },
      },
      this.loadout,
      this.settings,
      this.unlockedAchievements
    );

    this.isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    if (this.isTouchDevice) {
      document.documentElement.classList.add('has-touch');
      this.hud.setTouchMode(true);
    }

    this.resize();
    this.checkOrientation();
    this.bindEvents();
    this.hud.setMuted(this.sound.isMuted());
    this.hud.setDJTrack(this.sound.getDJTrack());
    this.enterMenu();
  }

  private getRng(): () => number {
    return this.mode === 'daily' && this.dailyRng ? this.dailyRng : Math.random;
  }

  private checkOrientation(): void {
    const shouldBlock = this.isTouchDevice && window.innerHeight > window.innerWidth;
    this.portraitBlocked = shouldBlock;
    this.hud.setRotateOverlayVisible(shouldBlock);
    if (shouldBlock && this.state === 'PLAYING') {
      this.setPaused(true);
    }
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
      // Ignore storage limits.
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
      // Ignore storage limits.
    }
  }

  private unlockAchievement(id: AchievementId): void {
    if (this.unlockedAchievements.has(id)) return;
    this.unlockedAchievements.add(id);
    saveUnlockedAchievements(this.unlockedAchievements);
    this.hud.showAchievementToast(id);
    this.sound.playAchievementUnlock();
  }

  private getEndlessDayTarget(score: number): number {
    if (score >= 2200) return 4.2;
    if (score >= 1200) return 3.0 + clamp((score - 1200) / 1000, 0, 1);
    if (score >= 500) return 1.8 + clamp((score - 500) / 700, 0, 1.2);
    return clamp(score / 500, 0, 1.8);
  }

  private getTimeOfDayLabel(progress: number): TimeOfDayLabel {
    if (progress >= 4.6) return 'FINALE';
    if (progress >= 3.65) return 'NIGHT';
    if (progress >= 2.75) return 'SUNSET';
    if (progress >= 1.8) return 'AFTERNOON';
    if (progress >= 0.85) return 'MIDDAY';
    return 'DAWN';
  }

  private getCampaignConfig(): CampaignLevelConfig {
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

    if (this.player) {
      this.player.anchor.x = this.mode === 'duel2p' ? this.width * 0.28 : this.width * 0.5;
      this.player.anchor.y = this.rooftopY - 12;
      this.player.pos.x = clamp(this.player.pos.x, 48, this.width - 48);
      this.player.pos.y = clamp(this.player.pos.y, 64, this.rooftopY - 100);
    }
    if (this.player2) {
      this.player2.anchor.x = this.width * 0.72;
      this.player2.anchor.y = this.rooftopY - 12;
    }
    this.rawPointerPos.x = clamp(this.rawPointerPos.x, 48, this.width - 48);
    this.rawPointerPos.y = clamp(this.rawPointerPos.y, 64, this.rooftopY - 100);
    this.pointerPos.x = clamp(this.pointerPos.x, 48, this.width - 48);
    this.pointerPos.y = clamp(this.pointerPos.y, 64, this.rooftopY - 100);
  }

  private bindEvents(): void {
    const onViewportChange = () => {
      this.resize();
      this.checkOrientation();
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', () => {
      onViewportChange();
      window.setTimeout(onViewportChange, 180);
    });

    // Reliable iOS Safari & Android Chrome Web Audio / Speech unlock on user gestures.
    const unlockGesture = () => {
      this.sound.unlock();
    };
    window.addEventListener('pointerdown', unlockGesture, { passive: true });
    window.addEventListener('touchstart', unlockGesture, { passive: true });
    window.addEventListener('touchend', unlockGesture, { passive: true });
    window.addEventListener('keydown', unlockGesture);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (e.pointerType === 'touch' && !this.isTouchDevice) {
        this.isTouchDevice = true;
        document.documentElement.classList.add('has-touch');
        this.hud.setTouchMode(true);
        this.checkOrientation();
      }
      if (this.portraitBlocked || this.state !== 'PLAYING' || this.mode === 'duel2p') return;

      if (e.pointerType === 'touch') {
        // Left-half relative drag steering so player's thumb never blocks the kite.
        if (e.clientX < this.width * 0.56 && this.steerPointerId === null && this.player) {
          this.steeringMode = 'pointer';
          this.steerPointerId = e.pointerId;
          this.touchSteerOrigin = { x: e.clientX, y: e.clientY };
          this.touchKiteOrigin = { x: this.player.pos.x, y: this.player.pos.y };
          this.touchSwipeStart = { x: e.clientX, y: e.clientY, t: performance.now() };
          this.rawPointerPos.x = this.player.pos.x;
          this.rawPointerPos.y = this.player.pos.y;
        }
        return;
      }

      if (e.pointerType === 'mouse' && e.button === 2) {
        this.triggerThumka();
        return;
      }

      this.steeringMode = 'pointer';
      this.steerPointerId = e.pointerId;
      this.rawPointerPos.x = e.clientX;
      this.rawPointerPos.y = e.clientY;
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseKheench = true;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.portraitBlocked || this.state !== 'PLAYING' || this.mode === 'duel2p') return;
      if (e.pointerType === 'touch') {
        if (e.pointerId !== this.steerPointerId || !this.touchSteerOrigin || !this.touchKiteOrigin) return;
        this.steeringMode = 'pointer';
        const dx = e.clientX - this.touchSteerOrigin.x;
        const dy = e.clientY - this.touchSteerOrigin.y;
        this.rawPointerPos.x = clamp(this.touchKiteOrigin.x + dx * 1.25, 44, this.width - 44);
        this.rawPointerPos.y = clamp(this.touchKiteOrigin.y + dy * 1.25, 58, this.rooftopY - 96);

        if (this.touchSwipeStart) {
          const sdx = e.clientX - this.touchSwipeStart.x;
          const sdy = e.clientY - this.touchSwipeStart.y;
          const elapsed = performance.now() - this.touchSwipeStart.t;
          if (sdy < -95 && Math.abs(sdx) < 55 && elapsed < 160) {
            this.touchSwipeStart = null;
            this.triggerThumka();
          }
        }
        return;
      }

      this.steeringMode = 'pointer';
      this.rawPointerPos.x = e.clientX;
      this.rawPointerPos.y = e.clientY;
    });

    const releasePointer = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) this.mouseKheench = false;
      if (e.pointerId === this.steerPointerId) {
        this.steerPointerId = null;
        this.touchSteerOrigin = null;
        this.touchKiteOrigin = null;
        this.touchSwipeStart = null;
      }
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', (e) => {
      releasePointer(e);
      this.mouseKheench = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.state === 'PLAYING') e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.mouseKheench = false;
      this.keyKheench = false;
      this.touchKheench = false;
      this.keys.clear();
      if (this.state === 'PLAYING') this.setPaused(true);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'KeyM' && !e.repeat) {
        this.sound.unlock();
        this.hud.setMuted(this.sound.toggleMute());
        return;
      }

      if (code === 'KeyB' && !e.repeat) {
        this.hud.setDJTrack(this.sound.cycleDJTrack());
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        if (this.hud.hasModalOpen()) {
          this.hud.closeAllModals();
          return;
        }
        if (this.state === 'PLAYING' || this.state === 'PAUSED') {
          this.togglePause();
        }
        return;
      }

      if (this.state === 'MENU' && !this.hud.hasModalOpen() && (code === 'Enter' || code === 'Space') && !e.repeat) {
        this.sound.unlock();
        this.sound.playClick();
        if (this.mode !== 'sandbox' && this.mode !== 'duel2p' && !this.hasSeenTutorial()) {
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

      if (this.state !== 'PLAYING' || this.portraitBlocked) return;

      this.sound.unlock();
      this.keys.add(code);

      if (code === 'Space') {
        if (!e.repeat && this.mode !== 'duel2p') {
          const now = performance.now();
          if (now - this.lastSpaceTapTime <= DOUBLE_TAP_SPACE_MS) {
            this.lastSpaceTapTime = 0;
            this.triggerThumka();
          } else {
            this.lastSpaceTapTime = now;
          }
        }
        this.keyKheench = true;
      }

      if ((code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') && !e.repeat) {
        this.triggerFirkiAssist();
      }

      if (
        this.mode !== 'duel2p' &&
        (code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'KeyW' ||
          code === 'KeyA' ||
          code === 'KeyS' ||
          code === 'KeyD')
      ) {
        this.steeringMode = 'keyboard';
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this.keyKheench = false;
    });
  }

  /** Sharp corkscrew upward dodge flick with brief invulnerability frames (3s cooldown). */
  private triggerThumka(): void {
    if (this.state !== 'PLAYING' || this.mode === 'duel2p' || this.portraitBlocked) return;
    if (this.thumkaCooldown > 0 || !this.player || this.player.state !== 'active') return;

    this.thumkaTimer = THUMKA_DURATION;
    this.thumkaCooldown = THUMKA_COOLDOWN;
    this.player.thumkaTimer = THUMKA_DURATION;
    this.player.vel.y = -430;
    this.player.tension = Math.max(0, this.player.tension - 18);
    this.rawPointerPos.y = clamp(this.player.pos.y - 115, 58, this.rooftopY - 96);
    this.sound.playThumka();
    this.particles.emitThumkaSpiral(this.player.pos.x, this.player.pos.y);
    this.particles.emitBanner('THUMKA!', this.player.pos.x, this.player.pos.y - 34, {
      subtext: 'DODGE FLICK · INVULNERABLE',
      color: '#e0f2fe',
      accent: '#38bdf8',
      scale: 0.9,
      duration: 1.0,
    });
  }

  private copyDailyChallengeScore(): void {
    const grade = computeRankGrade(
      this.score,
      this.kitesCut,
      this.perfectDheelsCount,
      this.bossesDefeatedRun.length,
      false
    );
    const summary = `Kai Po Che! Daily Challenge (${this.dailyDateKey || getTodayDateKey()}) — Score: ${this.score.toLocaleString()} | Rank ${grade} | Cuts: ${this.kitesCut} | Best Streak: ×${this.bestStreak} | https://kai-po-che-mocha.vercel.app`;
    const onDone = () => this.hud.showToast('Copied!', 'Daily Challenge score copied to clipboard.', '📋');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(summary).then(onDone).catch(() => this.fallbackCopyText(summary, onDone));
    } else {
      this.fallbackCopyText(summary, onDone);
    }
  }

  private fallbackCopyText(text: string, onDone: () => void): void {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      onDone();
    } catch {
      this.hud.showToast('Copy Ready', text.slice(0, 48) + '…', '📋');
    }
  }

  private triggerFirkiAssist(): void {
    if (this.state !== 'PLAYING' || this.mode === 'duel2p') return;
    if (this.firkiAssistCooldown > 0 || this.firkiAssistTimer > 0) return;
    if (!this.player || this.player.state !== 'active') return;

    this.firkiAssistTimer = FIRKI_ASSIST_DURATION;
    this.firkiAssistCooldown = FIRKI_ASSIST_COOLDOWN;
    this.player.tension = Math.max(0, this.player.tension - 28);
    this.sound.playFirkiAssist();
    this.particles.emitPowerUpBurst(this.player.anchor.x, this.player.anchor.y - 16, 'firki');
    this.particles.emitBanner('FIRKI ASSIST!', this.player.pos.x, this.player.pos.y - 34, {
      subtext: 'PARTNER SPINS SPOOL · 4s TURBO',
      color: '#fef08a',
      accent: '#f59e0b',
      scale: 0.96,
      duration: 1.5,
    });
  }

  private enterMenu(): void {
    this.state = 'MENU';
    this.sound.cancelSpeech();
    this.resetInputFlags();
    this.particles.clearCombatEffects();
    this.clearTransientArrays();
    this.wind = createWindState();
    this.dayProgress = 2.8;
    this.lastDayPhase = 'SUNSET';
    this.hud.setMode(this.mode);

    this.player = new Kite(
      'player',
      { x: this.width * 0.5, y: this.rooftopY * 0.44 },
      { x: this.width * 0.5, y: this.rooftopY - 12 },
      1,
      0,
      { shape: this.loadout.shape }
    );
    this.player2 = null;
    this.rivals = [
      new Kite('drifter', { x: this.width * 0.22, y: this.rooftopY * 0.34 }, { x: this.width * 0.18, y: this.rooftopY - 8 }, 1, 0),
      new Kite('cutter', { x: this.width * 0.76, y: this.rooftopY * 0.32 }, { x: this.width * 0.82, y: this.rooftopY - 8 }, 1, 0),
      new Kite('rani', { x: this.width * 0.38, y: this.rooftopY * 0.22 }, { x: this.width * 0.34, y: this.rooftopY - 10 }, 2, 0),
      new Kite('yuvraj', { x: this.width * 0.65, y: this.rooftopY * 0.48 }, { x: this.width * 0.68, y: this.rooftopY - 8 }, 2, 1),
    ];

    this.hud.setScreen('MENU', this.highScore);
  }

  private clearTransientArrays(): void {
    this.activeClashes = [];
    this.clashProgress.clear();
    this.duelClashProgress = 0;
    this.cutKites = [];
    this.birds = [];
    this.powerUps = [];
    this.thermals = [];
    this.eventPickups = [];
    this.bossWarningTimer = 0;
    this.levelTransitionTimer = 0;
    this.unbreakableTimer = 0;
    this.windBoostTimer = 0;
    this.perfectDheelBoostTimer = 0;
    this.firkiAssistTimer = 0;
    this.firkiAssistCooldown = 0;
    this.thumkaTimer = 0;
    this.thumkaCooldown = 0;
    this.agniTimer = 0;
    this.agniEmberCooldown = 0;
    this.dholFeverTimer = 0;
    this.crowdCheerTimer = 0;
    this.crowdDuckTimer = 0;
  }

  private startNewRun(): void {
    if (this.mode !== 'sandbox' && this.mode !== 'duel2p') {
      this.markTutorialSeen();
    }
    this.state = 'PLAYING';
    this.resetInputFlags();
    this.particles.clearCombatEffects();
    this.clearTransientArrays();
    this.rivals = [];
    this.player2 = null;

    if (this.mode === 'daily') {
      this.dailyDateKey = getTodayDateKey();
      this.dailyPlan = generateDailyPlan(this.dailyDateKey);
      this.dailyRng = createSeededRandom(`kaipoche-run-${this.dailyDateKey}`);
    } else {
      this.dailyPlan = null;
      this.dailyRng = null;
    }

    const rng = this.getRng();
    this.wind = createWindState(rng);
    this.score = 0;
    this.kitesCut = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.streakTimer = 0;
    this.timeSinceLastCut = 999;
    this.wave = 1;
    this.campaignLevel = 1;
    this.bossRushIndex = 0;
    this.levelCuts = 0;
    this.bossDefeatedInStage = false;
    this.bossesDefeatedRun = [];
    this.perfectDheelsCount = 0;
    this.wasP1Kheench = false;
    this.p1PrevTension = 0;
    this.nextEndlessBossCut = 5;
    this.pendingEndlessBoss = false;
    this.p1Wins = 0;
    this.p2Wins = 0;
    this.duelRoundDelay = 0;
    this.duelWinnerText = '';
    this.victoryFireworkTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.cameraZoom = 1;
    this.overheatSparkCooldown = 0;
    this.playerDeathDelay = 0;
    this.birdSpawnTimer = 11 + rng() * 6;
    this.powerUpSpawnTimer = 8 + rng() * 3;
    this.thermalSpawnTimer = 10 + rng() * 4;
    this.miniEventSpawnTimer = 20 + rng() * 5;
    this.waveClearDelay = 0;

    this.player = new Kite(
      'player',
      { x: this.mode === 'duel2p' ? this.width * 0.28 : this.width * 0.5, y: this.rooftopY * 0.52 },
      { x: this.mode === 'duel2p' ? this.width * 0.28 : this.width * 0.5, y: this.rooftopY - 12 },
      1,
      0,
      { shape: this.loadout.shape }
    );
    this.rawPointerPos = { x: this.player.pos.x, y: this.rooftopY * 0.44 };
    this.pointerPos = { x: this.player.pos.x, y: this.rooftopY * 0.44 };

    if (this.mode === 'campaign') {
      this.dayProgress = 0;
      this.lastDayPhase = 'DAWN';
      this.startCampaignLevel(1);
    } else if (this.mode === 'endless') {
      this.dayProgress = 0;
      this.lastDayPhase = 'DAWN';
      this.queueWave(1);
    } else if (this.mode === 'bossrush') {
      this.dayProgress = 1.4;
      this.lastDayPhase = 'MIDDAY';
      this.startBossRushStage(0);
    } else if (this.mode === 'daily' && this.dailyPlan) {
      this.dayProgress = this.dailyPlan.startDayProgress;
      this.lastDayPhase = this.getTimeOfDayLabel(this.dayProgress);
      this.queueWave(1);
      this.hud.showAnnouncement(
        `DAILY ${this.dailyDateKey} · ${this.dailyPlan.waveBias.toUpperCase()}`,
        this.dayProgress >= 3.5 ? 'boss' : 'wave',
        2.5
      );
    } else if (this.mode === 'duel2p') {
      this.dayProgress = 2.6;
      this.lastDayPhase = 'SUNSET';
      this.setupDuelRound();
      this.hud.showAnnouncement('2P ROOFTOP DUEL · FIRST TO 3!', 'boss', 2.4);
    } else {
      this.dayProgress = 0.6;
      this.lastDayPhase = 'DAWN';
      this.spawnRival('drifter');
      this.hud.showAnnouncement('FREE FLY SANDBOX · LIVE TELEMETRY', 'wind', 2.2);
    }

    this.hud.setScreen('PLAYING', this.highScore);
  }

  private setupDuelRound(): void {
    this.duelClashProgress = 0;
    this.player = new Kite(
      'player',
      { x: this.width * 0.28, y: this.rooftopY * 0.5 },
      { x: this.width * 0.28, y: this.rooftopY - 12 },
      1,
      0,
      { shape: this.loadout.shape }
    );
    this.player2 = new Kite(
      'player2',
      { x: this.width * 0.72, y: this.rooftopY * 0.5 },
      { x: this.width * 0.72, y: this.rooftopY - 12 },
      1,
      0
    );
  }

  private continueIntoEndless(): void {
    this.mode = 'endless';
    this.hud.setMode('endless');
    this.state = 'PLAYING';
    this.resetInputFlags();
    this.rivals = [];
    this.pendingSpawns = [];
    this.bossWarningTimer = 0;
    this.levelTransitionTimer = 0;
    this.nextEndlessBossCut = this.kitesCut + 5;
    this.pendingEndlessBoss = false;
    this.dayProgress = 3.8;
    this.lastDayPhase = 'NIGHT';

    if (!this.player || this.player.state === 'cut') {
      this.player = new Kite(
        'player',
        { x: this.width * 0.5, y: this.rooftopY * 0.52 },
        { x: this.width * 0.5, y: this.rooftopY - 12 },
        this.wave,
        0,
        { shape: this.loadout.shape }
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
    this.bossDefeatedInStage = false;
    this.pendingSpawns = [];
    this.rivals = [];
    this.clashProgress.clear();
    this.spawnTimer = 0.45;
    if (this.player) this.player.tension = 0;

    const cfg = this.getCampaignConfig();
    this.wind.targetSpeed = Math.min(this.wind.targetSpeed, cfg.maxWindSpeed);
    this.wind.speed = Math.min(this.wind.speed, cfg.maxWindSpeed);

    if (cfg.bonusFirki) {
      this.powerUps.push(new PowerUp('firki', this.width, this.rooftopY, this.wind));
    }

    if (cfg.boss) {
      this.pendingSpawns = cfg.escorts ? [...cfg.escorts] : [];
      this.spawnRoyalBoss(cfg.boss, cfg.bossHp);
      return;
    }

    for (let i = 0; i < Math.min(cfg.goalCuts, 4); i++) {
      this.pendingSpawns.push(cfg.pool[i % cfg.pool.length]);
    }

    this.hud.showAnnouncement(`LEVEL ${cfg.level}/10 · ${cfg.name.toUpperCase()}`, 'wave', 2.5);
    this.sound.playWaveChime(cfg.level >= 7);
  }

  private startBossRushStage(index: number): void {
    this.bossRushIndex = clamp(index, 0, BOSS_RUSH_ORDER.length - 1);
    this.wave = this.bossRushIndex + 1;
    this.bossDefeatedInStage = false;
    this.pendingSpawns = [];
    this.rivals = [];
    this.clashProgress.clear();
    if (this.player) this.player.tension = 0;

    const kind = BOSS_RUSH_ORDER[this.bossRushIndex];
    this.spawnRoyalBoss(kind, ROYAL_BOSS_META[kind].defaultHp);
  }

  private queueWave(waveNum: number): void {
    this.wave = waveNum;
    const queue: KiteKind[] = [];
    const bias = this.mode === 'daily' ? this.dailyPlan?.waveBias : undefined;
    const isTukkalWave = waveNum % 3 === 0 || (bias === 'tukkal' && waveNum % 2 === 0);

    if (waveNum === 1) {
      queue.push('drifter', bias === 'aggressive' ? 'cutter' : 'drifter');
    } else if (waveNum === 2) {
      queue.push('drifter', 'cutter', bias === 'aggressive' ? 'cutter' : 'drifter');
    } else if (isTukkalWave) {
      queue.push('drifter', 'boss', 'cutter');
      if (waveNum >= 6 || bias === 'aggressive') queue.push('cutter');
    } else {
      const total = Math.min(6, 3 + Math.floor(waveNum * 0.6));
      for (let i = 0; i < total; i++) {
        queue.push(bias === 'aggressive' || i % 2 === 0 ? 'cutter' : 'drifter');
      }
    }

    this.pendingSpawns = queue;
    this.spawnTimer = 0.35;
    if (this.mode !== 'daily' || waveNum > 1) {
      this.hud.showAnnouncement(
        isTukkalWave ? `WAVE ${waveNum} · GOLDEN TUKKAL (3×)!` : `WAVE ${waveNum}`,
        isTukkalWave ? 'boss' : 'wave',
        isTukkalWave ? 2.6 : 1.85
      );
      this.sound.playWaveChime(isTukkalWave);
    }
  }

  private spawnRival(kind: KiteKind): void {
    const rng = this.getRng();
    const fromLeft = rng() < 0.5;
    const anchorX = fromLeft
      ? this.width * (0.08 + rng() * 0.24)
      : this.width * (0.68 + rng() * 0.24);
    const startX = fromLeft ? 48 : this.width - 48;
    const startY = clamp(95 + rng() * (this.rooftopY * 0.42), 80, this.rooftopY - 140);

    const kite = new Kite(
      kind,
      { x: startX, y: startY },
      { x: anchorX, y: this.rooftopY - 6 - rng() * 10 },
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
        duration: 2.0,
      });
    }
  }

  private spawnRoyalBoss(kind: RoyalBossKind, hpOverride?: number): void {
    const rng = this.getRng();
    const meta = ROYAL_BOSS_META[kind];
    const hp = hpOverride ?? meta.defaultHp;
    const fromLeft = rng() < 0.5;
    const anchorX = fromLeft ? this.width * 0.16 : this.width * 0.84;
    const startX = fromLeft ? 62 : this.width - 62;
    const startY = clamp(this.rooftopY * 0.26, 92, this.rooftopY - 190);

    const bossKite = new Kite(
      kind,
      { x: startX, y: startY },
      { x: anchorX, y: this.rooftopY - 10 },
      this.wave,
      0,
      { hp }
    );
    this.rivals.push(bossKite);
    this.bossWarningTimer = kind === 'samrat' ? 3.2 : 2.6;
    this.crowdDuckTimer = 2.8;
    this.addShake(kind === 'samrat' ? 14 : 10);
    this.sound.playBossEntrance(kind, meta.warningVoice);
    this.hud.showAnnouncement(`${meta.title} APPROACHES!`, 'boss', 3.4);
    this.particles.emitBanner(meta.title, this.width * 0.5, this.rooftopY * 0.28, {
      subtext: `ROYAL BOSS · ${hp} PENCH CLASHES`,
      color: '#fef08a',
      accent: meta.accent,
      scale: kind === 'samrat' ? 1.24 : 1.14,
      duration: 2.4,
    });
  }

  private addShake(amount: number): void {
    const scale = this.settings.reducedShake ? 0.22 : 1.0;
    this.shakeIntensity = Math.max(this.shakeIntensity, amount * scale);
  }

  private resetInputFlags(): void {
    this.mouseKheench = false;
    this.keyKheench = false;
    this.touchKheench = false;
    this.steerPointerId = null;
    this.touchSteerOrigin = null;
    this.touchKiteOrigin = null;
    this.touchSwipeStart = null;
    this.keys.clear();
  }

  private togglePause(): void {
    if (this.state === 'PLAYING') this.setPaused(true);
    else if (this.state === 'PAUSED') this.setPaused(false);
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
      this.hud.closeAllModals();
      this.hud.setScreen('PLAYING', this.highScore);
    }
  }

  public update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    if (dt > 0.001) {
      this.smoothedFps = lerp(this.smoothedFps, 1 / dt, 0.08);
    }

    if (this.state === 'PAUSED') {
      this.sound.updateAmbient(dt, this.wind.speed * 0.45, false, false, 0, 0, false);
      return;
    }

    if (this.state === 'GAMEOVER') {
      this.gameOverGuardTimer = Math.max(0, this.gameOverGuardTimer - dt);
    }

    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = dt * 0.08;
    }

    this.time += simDt;
    this.shakeIntensity *= Math.exp(-dt * 11.5);
    this.cameraZoom = lerp(this.cameraZoom, 1, 1 - Math.exp(-dt * 9.5));

    if (this.bossWarningTimer > 0) this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
    if (this.crowdCheerTimer > 0) this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
    if (this.crowdDuckTimer > 0) this.crowdDuckTimer = Math.max(0, this.crowdDuckTimer - dt);

    updateWind(this.wind, simDt, this.getRng());
    if (this.mode === 'daily' && this.dailyPlan?.waveBias === 'windy' && this.state === 'PLAYING') {
      this.wind.targetSpeed = Math.max(this.wind.targetSpeed, 88);
    }
    if (this.mode === 'campaign' && this.state === 'PLAYING') {
      this.wind.targetSpeed = Math.min(this.wind.targetSpeed, this.getCampaignConfig().maxWindSpeed);
    }
    if (this.wind.justShifted && this.state === 'PLAYING') {
      this.sound.playWindShift();
      this.hud.showAnnouncement('WIND SHIFTING!', 'wind', 1.7);
    }

    // Dynamic 6-stage sky target
    const targetDay =
      this.state === 'MENU'
        ? 2.8
        : this.state === 'VICTORY'
          ? 5.0
          : this.mode === 'campaign'
            ? this.getCampaignConfig().dayTarget
            : this.mode === 'bossrush'
              ? [1.35, 3.05, 4.05, 5.0][this.bossRushIndex] ?? 5.0
              : this.mode === 'duel2p'
                ? 2.8
                : this.mode === 'sandbox'
                  ? 0.6
                  : this.mode === 'daily' && this.dailyPlan
                    ? Math.max(this.dailyPlan.startDayProgress, this.getEndlessDayTarget(this.score))
                    : this.getEndlessDayTarget(this.score);
    this.dayProgress = lerp(this.dayProgress, targetDay, 1 - Math.exp(-dt * 0.52));
    const currentPhase = this.getTimeOfDayLabel(this.dayProgress);
    if (this.state === 'PLAYING' && (this.mode === 'endless' || this.mode === 'daily') && currentPhase !== this.lastDayPhase) {
      this.lastDayPhase = currentPhase;
      this.hud.showAnnouncement(`ENTERING ${currentPhase}!`, currentPhase === 'NIGHT' ? 'boss' : 'wave', 2.2);
    }
    const nightLanternFactor = clamp((this.dayProgress - 2.9) / 1.4, 0, 1);

    const playerActive = this.state === 'PLAYING' && this.player !== null && this.player.state === 'active';
    this.sound.updateAmbient(
      dt,
      this.wind.speed,
      playerActive,
      playerActive ? this.player!.isKheench : false,
      playerActive ? this.player!.tension / 100 : 0,
      this.streak,
      this.dholFeverTimer > 0
    );

    if (this.state === 'MENU') {
      this.updateMenuDemo(simDt);
      this.particles.update(simDt, this.wind, nightLanternFactor);
      return;
    }

    if (this.state === 'PLAYING') {
      if (this.mode === 'duel2p') this.updateDuel2P(dt, simDt);
      else this.updatePlaying(dt, simDt);
    } else if (this.state === 'VICTORY') {
      this.victoryFireworkTimer -= dt;
      if (this.victoryFireworkTimer <= 0) {
        this.victoryFireworkTimer = 0.5 + Math.random() * 0.35;
        this.particles.emitFirework(
          this.width * (0.14 + Math.random() * 0.72),
          this.rooftopY * (0.14 + Math.random() * 0.36)
        );
        this.sound.playFireworkPop();
      }
      this.updateCutKites(simDt);
      this.updateBirds(simDt);
    } else if (this.state === 'GAMEOVER') {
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
    this.activeClashes = [];
    if (this.player) {
      for (const rival of this.rivals) {
        const hit = findStringIntersection(this.player.stringPoints, rival.stringPoints, 2);
        if (hit) {
          this.activeClashes.push({ point: hit.point, winning: true, intensity: 0.45 });
          if (Math.random() < 0.25) this.particles.emitClashSparks(hit.point.x, hit.point.y, true, 2);
        }
      }
    }
  }

  private updateDuel2P(dt: number, simDt: number): void {
    this.activeClashes = [];
    if (this.duelRoundDelay > 0) {
      this.duelRoundDelay -= dt;
      this.updateCutKites(simDt);
      if (this.duelRoundDelay <= 0) {
        if (this.p1Wins >= DUEL_WIN_TARGET || this.p2Wins >= DUEL_WIN_TARGET) {
          this.finishDuel2P();
          return;
        }
        this.setupDuelRound();
      }
      return;
    }

    if (!this.player || !this.player2) return;

    // P1: WASD + Space
    let p1x = 0;
    let p1y = 0;
    if (this.keys.has('KeyA')) p1x -= 1;
    if (this.keys.has('KeyD')) p1x += 1;
    if (this.keys.has('KeyW')) p1y -= 1;
    if (this.keys.has('KeyS')) p1y += 1;
    const p1K = this.keys.has('Space');
    const p1Mag = Math.hypot(p1x, p1y) || 1;
    const p1Tx = p1x || p1y ? this.player.pos.x + (p1x / p1Mag) * (p1K ? 95 : 70) : this.player.pos.x;
    const p1Ty = p1x || p1y ? this.player.pos.y + (p1y / p1Mag) * (p1K ? 95 : 70) : this.player.pos.y;
    const res1 = this.player.update(simDt, this.time, this.width, this.height, this.rooftopY, this.wind, p1Tx, p1Ty, p1K);

    // P2: Arrow Keys + Enter
    let p2x = 0;
    let p2y = 0;
    if (this.keys.has('ArrowLeft')) p2x -= 1;
    if (this.keys.has('ArrowRight')) p2x += 1;
    if (this.keys.has('ArrowUp')) p2y -= 1;
    if (this.keys.has('ArrowDown')) p2y += 1;
    const p2K = this.keys.has('Enter');
    const p2Mag = Math.hypot(p2x, p2y) || 1;
    const p2Tx = p2x || p2y ? this.player2.pos.x + (p2x / p2Mag) * (p2K ? 95 : 70) : this.player2.pos.x;
    const p2Ty = p2x || p2y ? this.player2.pos.y + (p2y / p2Mag) * (p2K ? 95 : 70) : this.player2.pos.y;
    const res2 = this.player2.update(simDt, this.time, this.width, this.height, this.rooftopY, this.wind, p2Tx, p2Ty, p2K);

    if (res1.snappedFromTension) {
      this.scoreDuelPoint(2, 'P1 SNAPPED!');
      return;
    }
    if (res2.snappedFromTension) {
      this.scoreDuelPoint(1, 'P2 SNAPPED!');
      return;
    }

    const hit = findStringIntersection(this.player.stringPoints, this.player2.stringPoints, 2);
    if (hit) {
      const relSpeed = Math.hypot(this.player.vel.x - this.player2.vel.x, this.player.vel.y - this.player2.vel.y);
      const p1Pow = calculatePenchPower(this.player.isKheench, this.player.tension / 100, relSpeed, 10);
      const p2Pow = calculatePenchPower(this.player2.isKheench, this.player2.tension / 100, relSpeed, 10);
      const diff = p1Pow - p2Pow;
      const clashInt = clamp(Math.abs(diff) / 70, 0.4, 1);
      this.activeClashes.push({ point: hit.point, winning: diff >= 0, intensity: clashInt });
      this.particles.emitClashSparks(hit.point.x, hit.point.y, diff >= 0, 6, clashInt);
      this.sound.playPenchScrape(diff >= 0, clashInt);

      this.duelClashProgress += (diff >= 0 ? Math.max(2.1, diff * 0.14) : Math.min(-2.1, diff * 0.14)) * simDt;
      if (this.duelClashProgress >= 1.0) this.scoreDuelPoint(1, 'P1 KAI PO CHE!', hit.point, hit.segIndexB);
      else if (this.duelClashProgress <= -1.0) this.scoreDuelPoint(2, 'P2 KAI PO CHE!', hit.point, hit.segIndexA);
    } else {
      this.duelClashProgress *= Math.exp(-simDt * 4.5);
    }

    this.updateCutKites(simDt);
    this.hud.update(dt, {
      mode: 'duel2p',
      score: 0,
      streak: 0,
      streakTimerRatio: 0,
      statusLabel: '2P ROOFTOP DUEL',
      timeOfDayLabel: this.getTimeOfDayLabel(this.dayProgress),
      tension: this.player.tension,
      isKheench: this.player.isKheench,
      isStunned: false,
      unbreakableRatio: 0,
      windBoostRatio: 0,
      agniRatio: 0,
      firkiAssistCooldown: 0,
      firkiMaxCooldown: FIRKI_ASSIST_COOLDOWN,
      firkiAssistActive: false,
      thumkaCooldown: 0,
      thumkaMaxCooldown: THUMKA_COOLDOWN,
      thumkaActive: false,
      miniEventLabel: null,
      p1Wins: this.p1Wins,
      p2Wins: this.p2Wins,
      p2Tension: this.player2.tension,
      wind: this.wind,
      muted: this.sound.isMuted(),
      djTrack: this.sound.getDJTrack(),
    });
  }

  private scoreDuelPoint(winner: 1 | 2, banner: string, cutPoint?: Vec2, segIdx?: number): void {
    this.duelRoundDelay = 1.65;
    this.hitstopTimer = 0.1;
    this.addShake(11);
    this.crowdCheerTimer = 2.2;
    if (winner === 1) {
      this.p1Wins += 1;
      if (this.player2) {
        this.player2.cutFree(this.wind, false, cutPoint, segIdx);
        this.cutKites.push(this.player2);
      }
    } else {
      this.p2Wins += 1;
      if (this.player) {
        this.player.cutFree(this.wind, false, cutPoint, segIdx);
        this.cutKites.push(this.player);
      }
    }
    this.particles.emitCutCelebration(cutPoint?.x ?? this.width * 0.5, cutPoint?.y ?? this.rooftopY * 0.4, false, false);
    this.particles.emitBanner(banner, this.width * 0.5, this.rooftopY * 0.36, {
      subtext: `P1 ${this.p1Wins} — ${this.p2Wins} P2`,
      color: winner === 1 ? '#bae6fd' : '#fed7aa',
      accent: winner === 1 ? '#0ea5c6' : '#f97316',
      scale: 1.15,
      duration: 1.5,
    });
    this.sound.playCutCelebration(false, 2);
  }

  private finishDuel2P(): void {
    this.state = 'GAMEOVER';
    this.gameOverGuardTimer = 0.55;
    this.duelWinnerText = this.p1Wins >= DUEL_WIN_TARGET ? 'Player 1 Wins the Crown!' : 'Player 2 Wins the Crown!';
    this.hud.setGameOver({
      score: Math.max(this.p1Wins, this.p2Wins) * 500,
      highScore: this.highScore,
      isNewBest: false,
      kitesCut: Math.max(this.p1Wins, this.p2Wins),
      bestStreak: Math.max(this.p1Wins, this.p2Wins),
      wave: this.p1Wins + this.p2Wins,
      rankGrade: 'S',
      reason: 'duel2p',
      winnerText: this.duelWinnerText,
      modeLabel: '2P Rooftop Duel',
    });
    this.hud.setScreen('GAMEOVER', this.highScore);
  }

  private updatePlaying(dt: number, simDt: number): void {
    this.activeClashes = [];

    if (this.streak > 0 && this.player?.state === 'active') {
      this.timeSinceLastCut += simDt;
      this.streakTimer -= simDt;
      if (this.streakTimer <= 0) {
        this.streak = 0;
        this.streakTimer = 0;
      }
    }

    // Handle level transition breather (Campaign & Boss Rush)
    if (this.levelTransitionTimer > 0) {
      this.levelTransitionTimer -= dt;
      if (this.levelTransitionTimer <= 0) {
        if (this.mode === 'campaign') this.startCampaignLevel(this.campaignLevel + 1);
        else if (this.mode === 'bossrush') this.startBossRushStage(this.bossRushIndex + 1);
      }
    } else if (this.player?.state === 'active') {
      this.updateSpawner(simDt);
    }

    // Tick timers
    if (this.unbreakableTimer > 0) this.unbreakableTimer = Math.max(0, this.unbreakableTimer - simDt);
    if (this.windBoostTimer > 0) this.windBoostTimer = Math.max(0, this.windBoostTimer - simDt);
    if (this.perfectDheelBoostTimer > 0) this.perfectDheelBoostTimer = Math.max(0, this.perfectDheelBoostTimer - simDt);
    if (this.firkiAssistTimer > 0) this.firkiAssistTimer = Math.max(0, this.firkiAssistTimer - simDt);
    if (this.firkiAssistCooldown > 0) this.firkiAssistCooldown = Math.max(0, this.firkiAssistCooldown - dt);
    if (this.thumkaTimer > 0) this.thumkaTimer = Math.max(0, this.thumkaTimer - dt);
    if (this.thumkaCooldown > 0) this.thumkaCooldown = Math.max(0, this.thumkaCooldown - dt);
    if (this.agniTimer > 0) this.agniTimer = Math.max(0, this.agniTimer - simDt);
    if (this.dholFeverTimer > 0) this.dholFeverTimer = Math.max(0, this.dholFeverTimer - simDt);

    // Queue Endless / Daily Royal Boss rotation every 5 cuts
    if (
      (this.mode === 'endless' || this.mode === 'daily') &&
      this.pendingEndlessBoss &&
      this.player?.state === 'active' &&
      !this.hasActiveRoyalBoss()
    ) {
      this.pendingEndlessBoss = false;
      const bossList = this.mode === 'daily' && this.dailyPlan ? this.dailyPlan.bossOrder : BOSS_RUSH_ORDER;
      const bossIdx = Math.min(3, Math.floor(this.kitesCut / 5) - 1);
      const kind = bossList[clamp(bossIdx, 0, 3)];
      this.spawnRoyalBoss(kind, kind === 'samrat' ? 3 : 2);
    }

    // Update thermals
    this.updateThermals(simDt);

    // Player kite physics + Loadout + Perfect Dheel detection
    if (this.player) {
      const wantKheench = this.mouseKheench || this.keyKheench || this.touchKheench;

      // Perfect Dheel check: releasing Kheench while Tension is between 75%–90%!
      if (this.wasP1Kheench && !wantKheench && this.p1PrevTension >= 75 && this.p1PrevTension <= 90 && this.player.state === 'active') {
        this.player.tension = 0;
        this.perfectDheelBoostTimer = 1.5;
        this.perfectDheelsCount += 1;
        this.sound.playPerfectDheel();
        this.particles.emitShockwave(this.player.pos.x, this.player.pos.y, '#7dd3fc', 76);
        this.particles.emitBanner('PERFECT DHEEL!', this.player.pos.x, this.player.pos.y - 34, {
          subtext: 'TENSION 0% · SPEED BURST!',
          color: '#e0f2fe',
          accent: '#0ea5c6',
          scale: 0.96,
          duration: 1.3,
        });
        if (this.perfectDheelsCount >= 3) this.unlockAchievement('perfect_dheel_master');
      }

      if (this.steeringMode === 'pointer') {
        const smooth = 1 - Math.exp(-simDt * 22);
        this.pointerPos.x = lerp(this.pointerPos.x, clamp(this.rawPointerPos.x, 44, this.width - 44), smooth);
        this.pointerPos.y = lerp(this.pointerPos.y, clamp(this.rawPointerPos.y, 58, this.rooftopY - 96), smooth);
      } else {
        this.updateKeyboardSteering(simDt, wantKheench);
      }

      const shapeMeta = getShapeMeta(this.loadout.shape);
      const manjhaMeta = getManjhaMeta(this.loadout.manjha);
      const speedBoost =
        shapeMeta.speedMult *
        (this.windBoostTimer > 0 ? 1.38 : 1.0) *
        (this.perfectDheelBoostTimer > 0 ? 1.32 : 1.0) *
        (this.firkiAssistTimer > 0 ? 1.24 : 1.0);
      const turnMult = shapeMeta.turnMult * (this.firkiAssistTimer > 0 ? 1.45 : 1.0);
      const thermalLift = this.getTotalThermalLift(this.player.pos);

      this.wasP1Kheench = wantKheench;
      this.p1PrevTension = this.player.tension;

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
          unbreakable: this.unbreakableTimer > 0 || this.mode === 'sandbox',
          speedBoost,
          turnMult,
          windResist: shapeMeta.windResist,
          tensionRateMult: manjhaMeta.tensionRateMult,
          thermalLift,
        }
      );

      if (snappedFromTension && this.mode !== 'sandbox') {
        this.triggerPlayerLoss('tension');
      } else if (this.player.state === 'active' && this.player.stringPoints.length > 4) {
        // Night Agni Manjha mechanic: fly string through a glowing Tukkal lantern to ignite 2× fire!
        if (this.dayProgress >= 3.5) {
          const hitLantern = this.particles.checkStringLanternIgnition(this.player.stringPoints);
          if (hitLantern) {
            this.agniTimer = AGNI_DURATION;
            this.sound.playAgniIgnite();
            this.particles.emitBanner('AGNI MANJHA!', hitLantern.x, hitLantern.y - 26, {
              subtext: 'LANTERN IGNITED · 2× CLASH POWER!',
              color: '#fef08a',
              accent: '#f97316',
              scale: 1.04,
              duration: 1.5,
            });
          }
        }

        if (this.agniTimer > 0) {
          this.agniEmberCooldown -= dt;
          if (this.agniEmberCooldown <= 0) {
            const pts = this.player.stringPoints;
            const sample = pts[2 + Math.floor(Math.random() * (pts.length - 4))];
            this.particles.emitAgniEmber(sample.x, sample.y);
            this.agniEmberCooldown = 0.045;
          }
        }

        if (this.player.tension > 80) {
          this.overheatSparkCooldown -= dt;
          if (this.overheatSparkCooldown <= 0) {
            const pts = this.player.stringPoints;
            const sample = pts[2 + Math.floor(Math.random() * (pts.length - 4))];
            this.particles.emitOverheatSpark(sample.x, sample.y);
            this.overheatSparkCooldown = 0.045;
          }
        }
      }
    }

    // Update rival kites + Samrat wind-shift ability + golden aura trails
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
          ai.wantKheench,
          { thermalLift: this.getTotalThermalLift(rival.pos) }
        );

        // Samrat Patang wind-shift signature power
        if (rival.kind === 'samrat' && rival.state === 'active') {
          rival.bossAbilityTimer -= simDt;
          if (rival.bossAbilityTimer <= 0) {
            const rng = this.getRng();
            rival.bossAbilityTimer = 6.5;
            this.wind.targetAngle =
              rng() < 0.5
                ? -Math.PI * (0.06 + rng() * 0.25)
                : -Math.PI * (0.7 + rng() * 0.24);
            this.wind.targetSpeed = 98 + rng() * 24;
            this.sound.playWindShift();
            this.hud.showAnnouncement('SAMRAT WIND SHIFT!', 'wind', 1.8);
          }
        }

        const glows =
          rival.kind === 'boss' ||
          rival.kind === 'yuvraj' ||
          rival.kind === 'rani' ||
          rival.kind === 'raja' ||
          rival.kind === 'samrat';
        if (glows && rival.state === 'active' && this.goldenTrailCooldown <= 0) {
          this.particles.emitGoldenTrail(rival.pos.x, rival.pos.y, this.wind);
        }
      }
    }
    if (this.goldenTrailCooldown <= 0) this.goldenTrailCooldown = 0.065;

    // Power-ups & Agaasi Mini-Events
    this.updatePowerUps(simDt);
    this.updateMiniEvents(simDt);

    // Bird flocks
    this.updateBirds(simDt);
    this.birdSpawnTimer -= simDt;
    if (this.mode !== 'sandbox' && this.birdSpawnTimer <= 0 && this.birds.length < 2) {
      this.birds.push(new BirdFlock(this.width, this.rooftopY));
      this.birdSpawnTimer = Math.max(9.5, 16 - this.wave * 0.5) + this.getRng()() * 6;
    }

    if (this.player && this.player.state === 'active') {
      this.resolvePenchClashes(simDt);
    }

    this.updateCutKites(simDt);

    if (this.player && this.player.state === 'cut') {
      this.playerDeathDelay -= dt;
      if (this.playerDeathDelay <= 0) this.finishGameOver();
    }

    // Status pill readout
    let statusLabel = `WAVE ${this.wave}`;
    if (this.mode === 'campaign') {
      const cfg = this.getCampaignConfig();
      if (cfg.boss) {
        const b = this.rivals.find((r) => r.kind === cfg.boss);
        const done = b ? b.maxHp - b.hp : this.bossDefeatedInStage ? (cfg.bossHp ?? 1) : 0;
        statusLabel = `Level ${cfg.level}/10 • ${ROYAL_BOSS_META[cfg.boss].title.split(' ')[0]} ${done}/${cfg.bossHp ?? 1}`;
      } else {
        statusLabel = `Level ${cfg.level}/10 • Cut ${Math.min(this.levelCuts, cfg.goalCuts)}/${cfg.goalCuts}`;
      }
    } else if (this.mode === 'bossrush') {
      const bKind = BOSS_RUSH_ORDER[this.bossRushIndex];
      statusLabel = `Boss Rush ${this.bossRushIndex + 1}/4 • ${ROYAL_BOSS_META[bKind].title.split(' ')[0]}`;
    } else if (this.mode === 'daily') {
      statusLabel = `DAILY • ${this.dailyDateKey}`;
    } else if (this.mode === 'sandbox') {
      statusLabel = 'FREE FLY SANDBOX';
    }

    const miniEventLabel =
      this.dholFeverTimer > 0
        ? `DHOL FEVER 2× (${Math.ceil(this.dholFeverTimer)}s)`
        : this.eventPickups.length > 0
          ? this.eventPickups[0].type === 'loot'
            ? 'KITE LOOT DRIFTING!'
            : 'UNDHIYU & JALEBI!'
          : null;

    this.hud.update(dt, {
      mode: this.mode,
      score: this.score,
      streak: this.streak,
      streakTimerRatio: this.streak > 0 ? clamp(this.streakTimer / STREAK_WINDOW_SEC, 0, 1) : 0,
      statusLabel,
      timeOfDayLabel: this.getTimeOfDayLabel(this.dayProgress),
      tension: this.player ? this.player.tension : 0,
      isKheench: this.player ? this.player.isKheench : false,
      isStunned: this.player ? this.player.stunTimer > 0 : false,
      unbreakableRatio: clamp(this.unbreakableTimer / GOLDEN_FIRKI_DURATION, 0, 1),
      windBoostRatio: clamp(Math.max(this.windBoostTimer, this.perfectDheelBoostTimer) / WIND_GUST_DURATION, 0, 1),
      agniRatio: clamp(this.agniTimer / AGNI_DURATION, 0, 1),
      firkiAssistCooldown: this.firkiAssistCooldown,
      firkiMaxCooldown: FIRKI_ASSIST_COOLDOWN,
      firkiAssistActive: this.firkiAssistTimer > 0,
      thumkaCooldown: this.thumkaCooldown,
      thumkaMaxCooldown: THUMKA_COOLDOWN,
      thumkaActive: this.thumkaTimer > 0,
      miniEventLabel,
      p1Wins: 0,
      p2Wins: 0,
      p2Tension: 0,
      wind: this.wind,
      muted: this.sound.isMuted(),
      djTrack: this.sound.getDJTrack(),
    });
  }

  private hasActiveRoyalBoss(): boolean {
    return this.rivals.some(
      (r) => r.kind === 'yuvraj' || r.kind === 'rani' || r.kind === 'raja' || r.kind === 'samrat'
    );
  }

  private updateSpawner(simDt: number): void {
    if (this.mode === 'sandbox') {
      if (this.rivals.length === 0) {
        this.spawnTimer -= simDt;
        if (this.spawnTimer <= 0) {
          this.spawnRival('drifter');
          this.spawnTimer = 1.2;
        }
      }
      return;
    }

    if (this.mode === 'bossrush') return;

    if (this.mode === 'campaign') {
      const cfg = this.getCampaignConfig();
      const maxConcurrent = cfg.boss ? 2 : Math.min(4, 2 + Math.floor(cfg.level / 3));
      const remainingNormal = cfg.boss ? this.pendingSpawns.length : Math.max(0, cfg.goalCuts - this.levelCuts);
      if (this.pendingSpawns.length > 0 && this.rivals.length < maxConcurrent) {
        this.spawnTimer -= simDt;
        if (this.spawnTimer <= 0) {
          this.spawnRival(this.pendingSpawns.shift()!);
          this.spawnTimer = cfg.boss ? 2.8 : 1.5;
        }
      } else if (!cfg.boss && this.pendingSpawns.length === 0 && this.rivals.length < Math.min(maxConcurrent, remainingNormal)) {
        this.pendingSpawns.push(cfg.pool[this.paletteCounter % cfg.pool.length]);
        this.spawnTimer = 1.1;
      }
      return;
    }

    // Endless
    const maxConcurrent = Math.min(4, 2 + Math.floor(this.wave / 2));
    if (this.pendingSpawns.length > 0 && this.rivals.length < maxConcurrent) {
      this.spawnTimer -= simDt;
      if (this.spawnTimer <= 0) {
        this.spawnRival(this.pendingSpawns.shift()!);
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

  private updateThermals(dt: number): void {
    this.thermalSpawnTimer -= dt;
    if (this.thermalSpawnTimer <= 0 && this.thermals.length < 1 && this.mode !== 'duel2p') {
      this.thermals.push(new ThermalUpdraft(this.width));
      this.thermalSpawnTimer = 15 + this.getRng()() * 6;
    }
    for (let i = this.thermals.length - 1; i >= 0; i--) {
      this.thermals[i].update(dt, this.wind, this.width);
      if (!this.thermals[i].active) this.thermals.splice(i, 1);
    }
  }

  private getTotalThermalLift(pos: Vec2): number {
    let lift = 0;
    for (const th of this.thermals) lift += th.getLiftAt(pos);
    return lift;
  }

  private updatePowerUps(dt: number): void {
    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0 && this.powerUps.length < 2 && this.player?.state === 'active') {
      const rng = this.getRng();
      const type: PowerUpType = rng() < 0.5 ? 'firki' : 'gust';
      this.powerUps.push(new PowerUp(type, this.width, this.rooftopY, this.wind));
      this.powerUpSpawnTimer = 14 + rng() * 5.5;
    }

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
            duration: 1.5,
          });
        } else {
          this.windBoostTimer = WIND_GUST_DURATION;
          this.particles.emitBanner('WIND GUST!', pu.x, pu.y - 26, {
            subtext: 'SPEED & CUT BOOST · 6s',
            color: '#e0f2fe',
            accent: '#0ea5c6',
            scale: 0.96,
            duration: 1.5,
          });
        }
      }
      if (!pu.active) this.powerUps.splice(i, 1);
    }
  }

  private updateMiniEvents(dt: number): void {
    if (this.mode !== 'campaign' && this.mode !== 'endless' && this.mode !== 'daily') return;
    this.miniEventSpawnTimer -= dt;
    if (this.miniEventSpawnTimer <= 0 && this.eventPickups.length === 0 && this.dholFeverTimer <= 0) {
      const rng = this.getRng();
      this.miniEventSpawnTimer = 24 + rng() * 8;
      const roll = rng();
      if (roll < 0.34) {
        this.dholFeverTimer = 10;
        this.sound.playComboFlourish(false);
        this.hud.showAnnouncement('DHOL FEVER · 2× POINTS (10s)!', 'boss', 2.4);
      } else if (roll < 0.67) {
        this.eventPickups.push(new MiniEventPickup('loot', this.width, this.rooftopY));
        this.hud.showAnnouncement('KITE LOOT! CATCH THE STRAY KITE', 'wave', 2.1);
      } else {
        this.eventPickups.push(new MiniEventPickup('snack', this.width, this.rooftopY));
        this.hud.showAnnouncement('UNDHIYU & JALEBI DROP!', 'wind', 2.1);
      }
    }

    for (let i = this.eventPickups.length - 1; i >= 0; i--) {
      const ep = this.eventPickups[i];
      ep.update(dt, this.width, this.rooftopY, this.wind);
      if (this.player && this.player.state === 'active' && ep.checkCollect(this.player.pos, this.player.getHitRadius())) {
        ep.active = false;
        this.crowdCheerTimer = 2.0;
        this.sound.playPowerUp('firki');
        this.particles.emitPowerUpBurst(ep.x, ep.y, ep.type === 'loot' ? 'gust' : 'firki');
        if (ep.type === 'loot') {
          this.score += 250;
          this.unbreakableTimer = Math.max(this.unbreakableTimer, 3.0);
          this.particles.emitBanner('KITE LOOTED!', ep.x, ep.y - 26, {
            subtext: '+250 · SHIELD 3s',
            color: '#a7f3d0',
            accent: '#10b981',
            scale: 0.96,
            duration: 1.5,
          });
        } else {
          this.score += 150;
          this.player.tension = 0;
          this.unbreakableTimer = Math.max(this.unbreakableTimer, 2.5);
          this.particles.emitBanner('UNDHIYU & JALEBI!', ep.x, ep.y - 26, {
            subtext: 'TENSION 0% · +150',
            color: '#fef3c7',
            accent: '#f97316',
            scale: 0.94,
            duration: 1.5,
          });
        }
      }
      if (!ep.active) this.eventPickups.splice(i, 1);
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
      if (this.state === 'PLAYING' && this.mode !== 'sandbox') {
        if (this.player && this.player.state === 'active' && this.thumkaTimer <= 0) {
          const hit = flock.checkHit(this.player.pos, this.player.getHitRadius());
          if (hit) {
            this.player.applyStun(1.05);
            this.addShake(6);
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
        for (const rival of this.rivals) {
          if (rival.state !== 'active') continue;
          const hit = flock.checkHit(rival.pos, rival.getHitRadius());
          if (hit) {
            rival.applyStun(1.1);
            this.particles.emitFeathers(hit.x, hit.y, 8);
          }
        }
      }
      if (!flock.active) this.birds.splice(i, 1);
    }
  }

  private resolvePenchClashes(dt: number): void {
    const player = this.player;
    if (!player || player.state !== 'active') return;
    const currentlyTouching = new Set<number>();
    const manjhaMeta = getManjhaMeta(this.loadout.manjha);

    for (let i = this.rivals.length - 1; i >= 0; i--) {
      const rival = this.rivals[i];
      if (rival.state !== 'active' || rival.spawnProtection > 0) continue;

      const hit = findStringIntersection(player.stringPoints, rival.stringPoints, 2);
      if (!hit) continue;

      currentlyTouching.add(rival.id);
      player.clashHeat = 1;
      rival.clashHeat = 1;

      const relSpeed = Math.hypot(player.vel.x - rival.vel.x, player.vel.y - rival.vel.y);
      const isInvuln = this.thumkaTimer > 0;
      const isUnbreakable = this.unbreakableTimer > 0 || isInvuln || this.mode === 'sandbox';
      const agniMult = this.agniTimer > 0 ? 2.0 : 1.0;
      const cutBonus = (this.windBoostTimer > 0 ? 35 : 0) + (this.firkiAssistTimer > 0 ? 45 : 0);
      const playerPower =
        (calculatePenchPower(player.isKheench, player.tension / 100, relSpeed, player.strengthBonus + cutBonus) *
          manjhaMeta.cutPowerMult +
          (this.unbreakableTimer > 0 ? 65 : 0)) *
        agniMult;
      const rivalPower = calculatePenchPower(rival.isKheench, rival.tension / 100, relSpeed * 0.85, rival.strengthBonus);

      this.lastRelSpeed = relSpeed;
      this.lastCutPower = playerPower;

      const diff = playerPower - rivalPower;
      const winning = isUnbreakable || diff >= -4;

      const prev = this.clashProgress.get(rival.id) ?? 0;
      const rate = isInvuln
        ? Math.max(0, diff * 0.08)
        : isUnbreakable
          ? Math.max(5.5, diff * 0.18)
          : diff >= 0
            ? Math.max(2.1, diff * 0.145)
            : Math.min(-1.8, diff * 0.125);
      const next = prev + rate * dt;
      this.clashProgress.set(rival.id, next);

      const clashIntensity = clamp(Math.max(Math.abs(next), Math.abs(diff) / 85), 0.35, 1);
      this.activeClashes.push({ point: hit.point, winning, intensity: clashIntensity });
      this.particles.emitClashSparks(hit.point.x, hit.point.y, winning, clashIntensity > 0.72 ? 8 : 5, clashIntensity);
      this.sound.playPenchScrape(winning, clashIntensity);

      if (next >= 1.0) this.cutRivalKite(i, hit.point, hit.segIndexB);
      else if (!isUnbreakable && next <= -1.18) {
        this.triggerPlayerLoss('cut', hit.point, hit.segIndexA);
        return;
      }
    }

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
    const isRoyalBoss =
      rival.kind === 'yuvraj' || rival.kind === 'rani' || rival.kind === 'raja' || rival.kind === 'samrat';
    const isSamrat = rival.kind === 'samrat';
    const isMiniBoss = rival.isMiniBoss;
    const isTukkal = rival.kind === 'boss';

    if ((isRoyalBoss || isMiniBoss) && rival.hp > 1) {
      rival.hp -= 1;
      rival.spawnProtection = 1.3;
      rival.isKheench = false;
      rival.tension = Math.max(0, rival.tension - 35);
      const pushDir = this.player ? Math.sign(rival.pos.x - this.player.pos.x) || 1 : 1;
      rival.vel.x = pushDir * 290;
      rival.vel.y = -175;
      this.clashProgress.delete(rival.id);
      if (this.player) this.player.tension = Math.max(0, this.player.tension - 18);

      this.hitstopTimer = 0.1;
      this.addShake(12);
      this.cameraZoom = 1.022;
      this.particles.emitShockwave(cutPoint.x, cutPoint.y, '#fb7185', 112);
      this.particles.emitClashSparks(cutPoint.x, cutPoint.y, true, 30, 1.0);
      this.particles.emitBanner('ARMOR CRACKED!', rival.pos.x, rival.pos.y - 34, {
        subtext: `${rival.hp} ${rival.hp === 1 ? 'CLASH' : 'CLASHES'} LEFT!`,
        color: '#fef08a',
        accent: '#e11d48',
        scale: 1.08,
        duration: 1.6,
      });
      this.sound.playCutCelebration(true, Math.max(2, this.streak));
      return;
    }

    this.rivals.splice(index, 1);
    this.clashProgress.delete(rival.id);
    rival.cutFree(this.wind, false, cutPoint, cutSegIndex);
    this.cutKites.push(rival);

    // Achievement tracking
    this.kitesCut += 1;
    this.streak += 1;
    this.streakTimer = STREAK_WINDOW_SEC;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.crowdCheerTimer = 2.6;

    if (this.kitesCut >= 1) this.unlockAchievement('first_pench');
    if (this.player && this.player.tension < 45) this.unlockAchievement('cool_hand');
    if (rival.kind === 'yuvraj') this.unlockAchievement('yuvraj_victor');
    if (rival.kind === 'raja') this.unlockAchievement('raja_slayer');
    if (rival.kind === 'samrat') this.unlockAchievement('samrat_skies');

    if (isRoyalBoss) {
      this.bossDefeatedInStage = true;
      const meta = ROYAL_BOSS_META[rival.kind as RoyalBossKind];
      if (!this.bossesDefeatedRun.includes(meta.title)) this.bossesDefeatedRun.push(meta.title);
    } else if (this.mode === 'campaign') {
      this.levelCuts += 1;
    }

    if ((this.mode === 'endless' || this.mode === 'daily') && this.kitesCut >= this.nextEndlessBossCut) {
      this.nextEndlessBossCut += 5;
      this.pendingEndlessBoss = true;
    }

    const isQuickCut = this.timeSinceLastCut < QUICK_CUT_SEC && this.kitesCut > 1;
    this.timeSinceLastCut = 0;

    const streakMult = Math.min(5, this.streak);
    const feverMult = this.dholFeverTimer > 0 ? 2 : 1;
    const earned = (rival.pointValue * streakMult + (isQuickCut ? 50 : 0)) * feverMult;
    this.score += earned;
    if (this.player) this.player.tension = Math.max(0, this.player.tension - 14);

    // Electric 100ms hitstop + shake + punch zoom + confetti storm!
    this.hitstopTimer = 0.1;
    this.addShake(isSamrat ? 19 : isRoyalBoss ? 16 : isTukkal ? 14 : 9.5);
    this.cameraZoom = isSamrat ? 1.04 : isRoyalBoss ? 1.032 : 1.016;
    this.particles.emitCutCelebration(cutPoint.x, cutPoint.y, isTukkal || isRoyalBoss, isRoyalBoss);

    let title = 'KAI PO CHE!';
    let accent = '#f97316';
    let scale = 1.04;
    const subParts: string[] = [];

    if (isSamrat) {
      title = 'KAI PO CHE!';
      accent = '#fbbf24';
      scale = 1.38;
      subParts.push('SAMRAT DEFEATED!');
    } else if (isRoyalBoss) {
      title = 'KAI PO CHE!';
      accent = ROYAL_BOSS_META[rival.kind as RoyalBossKind].accent;
      scale = 1.28;
      subParts.push(`${ROYAL_BOSS_META[rival.kind as RoyalBossKind].title} CUT!`);
    } else if (this.streak >= 5) {
      title = 'UNSTOPPABLE!';
      accent = '#e11d48';
      scale = 1.24;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 4) {
      title = 'SUPER CUT ×4!';
      scale = 1.18;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 3) {
      title = 'TRIPLE CUT ×3!';
      scale = 1.14;
      subParts.push('KAI PO CHE!');
    } else if (this.streak === 2) {
      title = 'DOUBLE CUT ×2!';
      scale = 1.1;
      subParts.push('KAI PO CHE!');
    } else if (isTukkal) {
      title = 'KAI PO CHE! ★';
      scale = 1.22;
    }

    subParts.push(`+${earned}`);
    if (feverMult === 2) subParts.push('FEVER 2×');
    if (isQuickCut) subParts.push('QUICK CUT');

    this.particles.emitBanner(title, rival.pos.x, rival.pos.y - 26, {
      subtext: subParts.join(' · '),
      color: '#fef08a',
      accent,
      scale,
      duration: isRoyalBoss || this.streak >= 5 ? 2.1 : 1.5,
    });

    if (isRoyalBoss) {
      this.particles.emitFirework(cutPoint.x, cutPoint.y);
      this.sound.playCutCelebration(true, this.streak);
      this.sound.playRajaDefeatedVictory(isSamrat);
    } else {
      this.sound.playCutCelebration(isTukkal, this.streak);
      if (isTukkal || this.streak >= 3) this.sound.playComboFlourish(isTukkal);
    }

    // Campaign / Boss Rush stage completion checks
    if (this.mode === 'campaign' && this.levelTransitionTimer <= 0) {
      const cfg = this.getCampaignConfig();
      const cleared = cfg.boss ? this.bossDefeatedInStage : this.levelCuts >= cfg.goalCuts;
      if (cleared) {
        if (cfg.level >= CAMPAIGN_LEVELS.length) this.finishCampaignVictory();
        else this.triggerLevelComplete(cfg.level);
      }
    } else if (this.mode === 'bossrush' && this.bossDefeatedInStage && this.levelTransitionTimer <= 0) {
      if (this.bossRushIndex >= BOSS_RUSH_ORDER.length - 1) this.finishCampaignVictory();
      else this.triggerLevelComplete(this.bossRushIndex + 1);
    }
  }

  private triggerLevelComplete(clearedNum: number): void {
    this.pendingSpawns = [];
    this.rivals = [];
    this.clashProgress.clear();
    this.levelTransitionTimer = 2.2;
    this.crowdCheerTimer = 2.6;
    if (this.player) this.player.tension = 0;

    const grade = computeRankGrade(this.score, this.kitesCut, this.perfectDheelsCount, this.bossesDefeatedRun.length, false);
    this.particles.emitFirework(this.width * 0.3, this.rooftopY * 0.3);
    this.particles.emitFirework(this.width * 0.7, this.rooftopY * 0.28);
    this.particles.emitBanner('LEVEL COMPLETE!', this.width * 0.5, this.rooftopY * 0.38, {
      subtext: `STAGE ${clearedNum} · RANK ${grade}`,
      color: '#fef08a',
      accent: '#f59e0b',
      scale: 1.24,
      duration: 2.05,
    });
    this.hud.showAnnouncement(`LEVEL ${clearedNum} COMPLETE · RANK ${grade}`, 'boss', 2.0);
    this.sound.playLevelComplete();
  }

  private finishCampaignVictory(): void {
    const isNewBest = this.score > this.highScore;
    if (isNewBest) {
      this.highScore = this.score;
      this.saveHighScore(this.highScore);
    }

    const grade = computeRankGrade(this.score, this.kitesCut, this.perfectDheelsCount, this.bossesDefeatedRun.length, true);
    this.state = 'VICTORY';
    this.rivals = [];
    this.pendingSpawns = [];
    this.bossWarningTimer = 0;
    this.victoryFireworkTimer = 0.15;
    this.crowdCheerTimer = 999;
    this.resetInputFlags();
    this.particles.emitFirework(this.width * 0.28, this.rooftopY * 0.24);
    this.particles.emitFirework(this.width * 0.72, this.rooftopY * 0.26);

    const modeMeta = GAME_MODES.find((m) => m.id === this.mode) ?? GAME_MODES[0];
    this.hud.setVictory({
      score: this.score,
      highScore: this.highScore,
      isNewBest,
      kitesCut: this.kitesCut,
      bestStreak: this.bestStreak,
      rankGrade: grade,
      bossesDefeated: [...this.bossesDefeatedRun],
      modeLabel: modeMeta.label,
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
    this.addShake(12);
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

    const modeMeta = GAME_MODES.find((m) => m.id === this.mode) ?? GAME_MODES[0];
    const grade = computeRankGrade(this.score, this.kitesCut, this.perfectDheelsCount, this.bossesDefeatedRun.length, false);
    this.state = 'GAMEOVER';
    this.gameOverGuardTimer = 0.55;
    this.hud.setGameOver({
      score: this.score,
      highScore: this.highScore,
      isNewBest,
      kitesCut: this.kitesCut,
      bestStreak: this.bestStreak,
      wave: this.wave,
      rankGrade: grade,
      reason: this.pendingGameOverReason,
      modeLabel: modeMeta.label,
      isDaily: this.mode === 'daily',
      dailyDateKey: this.dailyDateKey,
    });
    this.hud.setScreen('GAMEOVER', this.highScore);
  }

  private updateCutKites(dt: number): void {
    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      const k = this.cutKites[i];
      k.update(dt, this.time, this.width, this.height, this.rooftopY, this.wind, k.pos.x, k.pos.y, false);
      if (k.alpha <= 0.01 || k.cutTimer > 4.2) this.cutKites.splice(i, 1);
    }
  }

  public render(): void {
    const shakeX = this.shakeIntensity > 0.2 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY = this.shakeIntensity > 0.2 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    const showTelemetry =
      (this.mode === 'sandbox' || this.settings.showTelemetry) &&
      (this.state === 'PLAYING' || this.state === 'PAUSED');
    const telemetryText = showTelemetry
      ? [
          `PHYSICS TELEMETRY · ${Math.round(this.smoothedFps)} FPS`,
          `WIND  : (${this.wind.vector.x.toFixed(0)}, ${this.wind.vector.y.toFixed(0)}) px/s`,
          `TENS  : ${(this.player?.tension ?? 0).toFixed(1)}% [${this.player?.isKheench ? 'KHEENCH' : 'DHEEL'}]`,
          `LOAD  : ${this.loadout.shape} / ${this.loadout.manjha}`,
          `REL V : ${this.lastRelSpeed.toFixed(0)} px/s | PWR ${this.lastCutPower.toFixed(0)}`,
          `LIFT  : ${this.player ? this.getTotalThermalLift(this.player.pos).toFixed(0) : '0'} | DHEELS ${this.perfectDheelsCount}`,
        ]
      : null;

    this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      rooftopY: this.rooftopY,
      time: this.time,
      dayProgress: this.dayProgress,
      bossWarningTimer: this.bossWarningTimer,
      wind: this.wind,
      player: this.player,
      player2: this.player2,
      rivals: this.rivals,
      cutKites: this.cutKites,
      birds: this.birds,
      powerUps: this.powerUps,
      thermals: this.thermals,
      eventPickups: this.eventPickups,
      unbreakableActive: this.unbreakableTimer > 0,
      windBoostActive: this.windBoostTimer > 0 || this.perfectDheelBoostTimer > 0,
      firkiAssistActive: this.firkiAssistTimer > 0,
      agniActive: this.agniTimer > 0,
      thumkaActive: this.thumkaTimer > 0,
      dholFeverActive: this.dholFeverTimer > 0,
      playerManjha: this.loadout.manjha,
      colorblindStrings: this.settings.colorblindStrings,
      crowdCheerTimer: this.crowdCheerTimer,
      crowdDuckTimer: this.crowdDuckTimer,
      telemetryText,
      particles: this.particles,
      shakeX,
      shakeY,
      cameraZoom: this.cameraZoom,
      activeClashes: this.activeClashes,
      pointerPos: this.pointerPos,
      showReticle: this.steeringMode === 'pointer' && this.mode !== 'duel2p',
      isPlaying: this.state === 'PLAYING',
      isMenu: this.state === 'MENU',
    });
  }
}
