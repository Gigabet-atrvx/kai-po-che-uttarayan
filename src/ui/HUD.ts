/**
 * Minimalist responsive DOM HUD, sleek Top Game Mode Menu Bar (with Terrace DJ pill),
 * Patang Bazaar loadout modal, interactive Uttarayan Codex glossary, Settings modal,
 * First-Run Tutorial card, Portrait Rotate Guard, Multi-Touch Action Cluster,
 * Achievement/Clipboard toasts, Rank Grades, Postcard Export & GameOver/Victory overlays.
 */

import {
  ACHIEVEMENTS,
  CODEX_ENTRIES,
  DJ_TRACKS,
  GAME_MODES,
  KITE_SHAPES,
  MANJHA_THREADS,
  type AchievementId,
  type DJTrackId,
  type GameMode,
  type KiteShapeId,
  type LoadoutConfig,
  type ManjhaId,
  type RankGrade,
  type SettingsConfig,
} from '../data/Catalog.ts';
import type { WindState } from '../engine/Physics.ts';

export type GameScreen = 'MENU' | 'PLAYING' | 'PAUSED' | 'GAMEOVER' | 'VICTORY';
export type TimeOfDayLabel = 'DAWN' | 'MIDDAY' | 'AFTERNOON' | 'SUNSET' | 'NIGHT' | 'FINALE';

export const UTTARAYAN_FACTS: readonly string[] = [
  '“Kai Po Che!” rings across Ahmedabad’s rooftops in Gujarati the instant a rival’s kite string is sliced free.',
  'In Old Ahmedabad’s historic pols, densely packed houses link entire neighborhoods into bustling terrace kite arenas.',
  'On January 14 (Makar Sankranti), millions in Gujarat celebrate the sun’s northward shift by painting the winter sky with paper patangs.',
  'Traditional manjha is cotton thread glazed with rice paste and fine glass dust so it can slice opponent lines mid-air.',
  'Every flyer carries a handcrafted wooden spool called a firki to rapidly pay out slack or pull tight during tense duels.',
  'Rooftop feasts during Uttarayan feature Undhiyu—a spiced slow-cooked winter vegetable dish—served alongside crisp sesame chikki.',
  'After sunset on Uttarayan, glowing paper sky lanterns called tukkals rise by the hundreds above illuminated Ahmedabad terraces.',
  'Ahmedabad’s Sabarmati Riverfront hosts the International Kite Festival, drawing master kite-makers from more than 40 countries.',
];

export interface HUDCallbacks {
  onModeChange: (mode: GameMode) => void;
  onPlay: () => void;
  onTutorialConfirm: () => void;
  onPauseToggle: () => void;
  onResume: () => void;
  onRestart: () => void;
  onContinueEndless: () => void;
  onMainMenu: () => void;
  onMuteToggle: () => void;
  onDJCycle: () => void;
  onFirkiAssist: () => void;
  onThumka: () => void;
  onLoadoutChange: (loadout: LoadoutConfig) => void;
  onSettingsChange: (settings: SettingsConfig) => void;
  onExportPostcard: (isVictory: boolean) => void;
  onCopyDailyScore: () => void;
  onTouchKheenchChange: (active: boolean) => void;
}

export interface HUDUpdateData {
  mode: GameMode;
  score: number;
  streak: number;
  streakTimerRatio: number;
  statusLabel: string;
  timeOfDayLabel: TimeOfDayLabel;
  tension: number;
  isKheench: boolean;
  isStunned: boolean;
  unbreakableRatio: number;
  windBoostRatio: number;
  agniRatio: number;
  firkiAssistCooldown: number;
  firkiMaxCooldown: number;
  firkiAssistActive: boolean;
  thumkaCooldown: number;
  thumkaMaxCooldown: number;
  thumkaActive: boolean;
  miniEventLabel: string | null;
  p1Wins: number;
  p2Wins: number;
  p2Tension: number;
  wind: WindState;
  muted: boolean;
  djTrack: DJTrackId;
}

export interface GameOverData {
  score: number;
  highScore: number;
  isNewBest: boolean;
  kitesCut: number;
  bestStreak: number;
  wave: number;
  rankGrade: RankGrade;
  reason: 'tension' | 'cut' | 'duel2p';
  winnerText?: string;
  modeLabel: string;
  isDaily?: boolean;
  dailyDateKey?: string;
}

export interface VictoryData {
  score: number;
  highScore: number;
  isNewBest: boolean;
  kitesCut: number;
  bestStreak: number;
  rankGrade: RankGrade;
  bossesDefeated: string[];
  modeLabel: string;
}

const TOUCH_RING_CIRCUMFERENCE = 2 * Math.PI * 24;

export class HUD {
  private readonly callbacks: HUDCallbacks;

  private hudRoot!: HTMLElement;
  private menuOverlay!: HTMLElement;
  private controlsOverlay!: HTMLElement;
  private bazaarOverlay!: HTMLElement;
  private settingsOverlay!: HTMLElement;
  private codexOverlay!: HTMLElement;
  private pauseOverlay!: HTMLElement;
  private gameoverOverlay!: HTMLElement;
  private victoryOverlay!: HTMLElement;
  private rotateOverlay!: HTMLElement;
  private toastRoot!: HTMLElement;

  // Dynamic HUD refs
  private scoreCardEl!: HTMLElement;
  private scoreEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private todEl!: HTMLElement;
  private streakBox!: HTMLElement;
  private streakVal!: HTMLElement;
  private streakFill!: HTMLElement;
  private agniPillEl!: HTMLElement;
  private agniFillEl!: HTMLElement;
  private firkiPillEl!: HTMLElement;
  private firkiFillEl!: HTMLElement;
  private gustPillEl!: HTMLElement;
  private gustFillEl!: HTMLElement;
  private eventPillEl!: HTMLElement;
  private assistBtnEl!: HTMLButtonElement;
  private assistTextEl!: HTMLElement;
  private duelStripEl!: HTMLElement;
  private duelP1El!: HTMLElement;
  private duelP2El!: HTMLElement;
  private windArrowEl!: HTMLElement;
  private windSpeedEl!: HTMLElement;
  private windArcEl!: SVGCircleElement;
  private tensionBarEl!: HTMLElement;
  private tensionPctEl!: HTMLElement;
  private tensionModeEl!: HTMLElement;
  private tensionWrapEl!: HTMLElement;
  private p2TensionWrapEl!: HTMLElement;
  private p2TensionBarEl!: HTMLElement;
  private p2TensionPctEl!: HTMLElement;
  private muteBtnHud!: HTMLButtonElement;
  private djBtnHud!: HTMLButtonElement;
  private djBtnMenu!: HTMLButtonElement;
  private djBtnPause!: HTMLButtonElement;
  private muteBtnPause!: HTMLButtonElement;
  private announcementEl!: HTMLElement;

  // Touch Action Cluster refs
  private touchKheenchBtn!: HTMLButtonElement;
  private touchFirkiBtn!: HTMLButtonElement;
  private touchFirkiRing!: SVGCircleElement;
  private touchThumkaBtn!: HTMLButtonElement;
  private touchThumkaRing!: SVGCircleElement;
  private kheenchPointerId: number | null = null;

  private menuHighScoreEl!: HTMLElement;
  private menuModeDescEl!: HTMLElement;
  private menuLoreEl!: HTMLElement;
  private goLoreEl!: HTMLElement;
  private goCopyDailyBtn!: HTMLButtonElement;
  private achCountEl!: HTMLElement;

  private activeScreen: GameScreen = 'MENU';
  private activeMode: GameMode = 'campaign';
  private isTouch = false;
  private controlsOpen = false;
  private bazaarOpen = false;
  private settingsOpen = false;
  private codexOpen = false;
  private announcementTimer = 0;
  private lastMuted: boolean | null = null;
  private lastDJTrack: DJTrackId | null = null;
  private factIndex = Math.floor(Math.random() * UTTARAYAN_FACTS.length);

  private currentLoadout: LoadoutConfig;
  private currentSettings: SettingsConfig;
  private unlockedAchievements: Set<AchievementId>;

  constructor(
    callbacks: HUDCallbacks,
    initialLoadout: LoadoutConfig,
    initialSettings: SettingsConfig,
    initialAchievements: Set<AchievementId>
  ) {
    this.callbacks = callbacks;
    this.currentLoadout = { ...initialLoadout };
    this.currentSettings = { ...initialSettings };
    this.unlockedAchievements = new Set(initialAchievements);
    this.mount();
  }

  private nextFact(): string {
    const text = UTTARAYAN_FACTS[this.factIndex % UTTARAYAN_FACTS.length];
    this.factIndex = (this.factIndex + 1) % UTTARAYAN_FACTS.length;
    return text;
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required HUD element: #${id}`);
    return el;
  }

  private mount(): void {
    this.hudRoot = this.requireEl('hud-root');
    this.menuOverlay = this.requireEl('menu-overlay');
    this.controlsOverlay = this.requireEl('controls-overlay');
    this.bazaarOverlay = this.requireEl('bazaar-overlay');
    this.settingsOverlay = this.requireEl('settings-overlay');
    this.codexOverlay = this.requireEl('codex-overlay');
    this.pauseOverlay = this.requireEl('pause-overlay');
    this.gameoverOverlay = this.requireEl('gameover-overlay');
    this.victoryOverlay = this.requireEl('victory-overlay');
    this.rotateOverlay = this.requireEl('rotate-overlay');
    this.toastRoot = this.requireEl('toast-root');

    this.mountHUD();
    this.mountMenu();
    this.mountControls();
    this.mountBazaar();
    this.mountSettings();
    this.mountCodex();
    this.mountPause();
    this.mountGameOver();
    this.mountVictory();
    this.mountRotateOverlay();
    this.bindDynamicRefs();
    this.bindEvents();

    this.menuLoreEl.textContent = this.nextFact();
    this.setMode(this.activeMode);
    this.updateAchievementBadge();
  }

  private mountHUD(): void {
    this.hudRoot.innerHTML = `
      <div class="hud-top">
        <div class="hud-left">
          <div class="hud-stat-card" id="hud-score-card">
            <span class="hud-label">SCORE</span>
            <span class="hud-value" id="hud-score">0</span>
          </div>
          <div class="duel-strip" id="hud-duel-strip" hidden>
            <span class="duel-p1" id="hud-duel-p1">P1: 0/3</span>
            <span class="duel-vs">vs</span>
            <span class="duel-p2" id="hud-duel-p2">P2: 0/3</span>
          </div>
          <div class="hud-pill hud-wave-pill" id="hud-status">Level 1/10</div>
          <div class="hud-pill hud-time-pill" id="hud-tod" data-phase="DAWN">DAWN</div>
          <div class="hud-streak" id="hud-streak" data-active="false">
            <span class="hud-streak-label">STREAK</span>
            <span class="hud-streak-val" id="hud-streak-val">×1</span>
            <div class="hud-streak-track"><div class="hud-streak-fill" id="hud-streak-fill"></div></div>
          </div>
          <div class="powerup-strip" aria-live="polite">
            <div class="powerup-pill pu-agni" id="hud-pu-agni" data-active="false">
              <span>AGNI 2×</span>
              <div class="pu-track"><div class="pu-fill" id="hud-pu-agni-fill"></div></div>
            </div>
            <div class="powerup-pill pu-firki" id="hud-pu-firki" data-active="false">
              <span>GOLDEN FIRKI</span>
              <div class="pu-track"><div class="pu-fill" id="hud-pu-firki-fill"></div></div>
            </div>
            <div class="powerup-pill pu-gust" id="hud-pu-gust" data-active="false">
              <span>WIND GUST</span>
              <div class="pu-track"><div class="pu-fill" id="hud-pu-gust-fill"></div></div>
            </div>
            <div class="powerup-pill pu-event" id="hud-pu-event" data-active="false"></div>
          </div>
        </div>

        <div class="hud-compass" aria-label="Wind direction compass">
          <svg class="compass-svg" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="28" class="compass-ring-bg"></circle>
            <circle cx="32" cy="32" r="28" class="compass-ring-arc" id="hud-wind-arc"></circle>
            <text x="32" y="12" class="compass-dir">N</text>
            <text x="53" y="35" class="compass-dir">E</text>
            <text x="32" y="57" class="compass-dir">S</text>
            <text x="11" y="35" class="compass-dir">W</text>
            <g id="hud-wind-arrow" transform="translate(32 32) rotate(0)">
              <path d="M 16 0 L -8 -7 L -4 0 L -8 7 Z" class="compass-needle"></path>
              <circle cx="0" cy="0" r="2.6" class="compass-pin"></circle>
            </g>
          </svg>
          <div class="compass-meta">
            <span class="hud-label">WIND</span>
            <span class="compass-speed" id="hud-wind-speed">12 km/h</span>
          </div>
        </div>

        <div class="hud-actions">
          <button class="dj-pill" id="hud-dj-btn" type="button" title="Terrace DJ Switcher (B)" aria-label="Switch Terrace DJ track">
            ${this.musicIconSvg()}
            <span class="dj-label">Dhol</span>
          </button>
          <button class="icon-btn assist-btn" id="hud-assist-btn" title="Firki Holder Assist (Shift / E)" aria-label="Activate Firki Holder Assist">
            <span id="hud-assist-text">⚡</span>
          </button>
          <button class="icon-btn" id="hud-settings-btn" title="Settings & Accessibility" aria-label="Settings">
            ${this.gearIconSvg()}
          </button>
          <button class="icon-btn" id="hud-mute-btn" title="Mute / Unmute (M)" aria-label="Toggle audio">
            ${this.soundIconSvg(false)}
          </button>
          <button class="icon-btn" id="hud-pause-btn" title="Pause (P / Esc)" aria-label="Pause game">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <rect x="6" y="4.5" width="4.2" height="15" rx="1.4"></rect>
              <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"></rect>
            </svg>
          </button>
        </div>
      </div>

      <div class="hud-announcement" id="hud-announcement" aria-live="polite"></div>

      <div class="hud-bottom">
        <div class="tension-wrap" id="hud-tension-wrap" data-state="dheel">
          <div class="tension-header">
            <span class="tension-mode" id="hud-tension-mode">DHEEL · SLACK</span>
            <span class="tension-pct" id="hud-tension-pct">0%</span>
          </div>
          <div class="tension-track">
            <div class="tension-fill" id="hud-tension-bar"></div>
            <div class="tension-danger-mark" style="left: 80%"></div>
          </div>
          <div class="tension-hint" id="hud-tension-hint">Hold Click / Space: <strong>Kheench</strong> · Double-Tap Space / Right-Click: <strong>Thumka</strong> · <code>Shift</code> Assist</div>
        </div>

        <div class="tension-wrap tension-p2" id="hud-p2-tension-wrap" hidden>
          <div class="tension-header">
            <span class="tension-mode">P2 · ARROWS + ENTER</span>
            <span class="tension-pct" id="hud-p2-tension-pct">0%</span>
          </div>
          <div class="tension-track">
            <div class="tension-fill" id="hud-p2-tension-bar"></div>
            <div class="tension-danger-mark" style="left: 80%"></div>
          </div>
        </div>
      </div>

      <div class="touch-cluster" aria-label="Touch action controls">
        <div class="touch-sub-actions">
          <button class="touch-action-btn touch-thumka" id="touch-thumka-btn" type="button" aria-label="Thumka dodge flick">
            <svg class="cooldown-ring" viewBox="0 0 56 56" aria-hidden="true">
              <circle cx="28" cy="28" r="24" class="ring-bg"></circle>
              <circle cx="28" cy="28" r="24" class="ring-fg" id="touch-thumka-ring"></circle>
            </svg>
            <span class="ta-label">THUMKA</span>
          </button>
          <button class="touch-action-btn touch-firki" id="touch-firki-btn" type="button" aria-label="Firki holder assist">
            <svg class="cooldown-ring" viewBox="0 0 56 56" aria-hidden="true">
              <circle cx="28" cy="28" r="24" class="ring-bg"></circle>
              <circle cx="28" cy="28" r="24" class="ring-fg" id="touch-firki-ring"></circle>
            </svg>
            <span class="ta-label">FIRKI</span>
          </button>
        </div>
        <button class="touch-kheench-btn" id="touch-kheench-btn" type="button" data-danger="false" aria-label="Hold to pull Kheench">
          <span>KHEENCH</span>
          <small>HOLD</small>
        </button>
      </div>
    `;
  }

  private mountMenu(): void {
    const modeButtons = GAME_MODES.map(
      (m) => `
        <button type="button" class="mode-tab" data-mode="${m.id}">
          ${m.shortLabel}
        </button>`
    ).join('');

    this.menuOverlay.innerHTML = `
      <nav class="top-mode-bar" aria-label="Game Modes">
        <div class="top-mode-tabs">${modeButtons}</div>
        <button class="dj-pill menu-dj-pill" id="menu-dj-btn" type="button" title="Terrace DJ Switcher (B)" aria-label="Switch Terrace DJ track">
          ${this.musicIconSvg()}
          <span class="dj-label">Dhol</span>
        </button>
        <button type="button" class="icon-btn top-settings-btn" id="btn-menu-settings" title="Settings & Accessibility" aria-label="Open Settings">
          ${this.gearIconSvg()}
        </button>
      </nav>

      <div class="menu-shell">
        <div class="title-lockup">
          <div class="emblem-wrap" aria-hidden="true">
            <svg viewBox="0 0 72 72" width="54" height="54">
              <defs>
                <linearGradient id="crestGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#fef08a"/>
                  <stop offset="50%" stop-color="#f59e0b"/>
                  <stop offset="100%" stop-color="#e11d48"/>
                </linearGradient>
              </defs>
              <path d="M36 6 L60 32 L36 62 L12 32 Z" fill="#0c7c96" stroke="#fff7df" stroke-width="2.5"/>
              <path d="M12 32 L36 16 L60 32 L36 42 Z" fill="url(#crestGrad)"/>
              <path d="M36 6 L36 62" stroke="#2c1220" stroke-width="2"/>
              <path d="M13 32 Q36 16 59 32" fill="none" stroke="#2c1220" stroke-width="2"/>
              <path d="M36 58 L44 68 L28 68 Z" fill="#e84855" stroke="#fff7df" stroke-width="1.4"/>
            </svg>
          </div>
          <div class="eyebrow">AHMEDABAD · MAKAR SANKRANTI</div>
          <h1 class="game-title">KAI PO CHE!</h1>
          <div class="game-subtitle">Uttarayan Physics Duel</div>
        </div>

        <p class="mode-desc-line" id="menu-mode-desc"></p>

        <div class="menu-meta-row">
          <div class="menu-highscore">
            <span class="hs-label">BEST</span>
            <span class="hs-value" id="menu-highscore">0</span>
          </div>
          <div class="menu-highscore menu-ach-pill">
            <span class="hs-label">ACHIEVEMENTS</span>
            <span class="hs-value" id="menu-ach-count">0/6</span>
          </div>
        </div>

        <div class="menu-actions">
          <button class="btn-primary" id="btn-play">Fly Now</button>
          <button class="btn-secondary" id="btn-open-bazaar">Patang Bazaar</button>
          <button class="btn-secondary" id="btn-open-codex">Festival Guide</button>
          <button class="btn-secondary" id="btn-open-controls">Controls</button>
        </div>

        <p class="lore-strip" id="menu-lore"></p>
      </div>
    `;
  }

  private mountControls(): void {
    this.controlsOverlay.innerHTML = `
      <div class="modal-card controls-card">
        <div class="modal-header">
          <div>
            <div class="modal-eyebrow">HOW TO FLY</div>
            <h2>Kheench vs Dheel</h2>
          </div>
          <button class="icon-btn" id="btn-close-controls" aria-label="Close controls">✕</button>
        </div>

        <div class="controls-grid">
          <div class="ctrl-panel ctrl-kheench">
            <svg viewBox="0 0 180 76" class="ctrl-diagram" aria-hidden="true">
              <path d="M 18 66 L 152 24" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
              <path d="M 18 66 L 152 24" stroke="#fffdf0" stroke-width="1.6" stroke-linecap="round"/>
              <polygon points="152,12 164,24 152,36 140,24" fill="#0c7c96" stroke="#fff7df" stroke-width="1.8"/>
              <circle cx="88" cy="44" r="6" fill="#fef08a"/>
              <path d="M 78 34 L 98 54 M 98 34 L 78 54" stroke="#f97316" stroke-width="2" stroke-linecap="round"/>
              <text x="12" y="17" fill="#fde68a" font-size="10" font-weight="800" letter-spacing="0.4">TAUT STRING = CUT!</text>
            </svg>
            <h3>Kheench (Hold to Cut)</h3>
            <p>Hold <strong>Left Click</strong>, <strong>Space</strong>, or touch button. Your string glows gold and slices rivals — snaps at 100%!</p>
          </div>

          <div class="ctrl-panel ctrl-dheel">
            <svg viewBox="0 0 180 76" class="ctrl-diagram" aria-hidden="true">
              <path d="M 18 66 Q 94 72 152 24" fill="none" stroke="rgba(255,248,225,0.85)" stroke-width="2.2" stroke-dasharray="5 4"/>
              <polygon points="152,12 164,24 152,36 140,24" fill="#0c7c96" stroke="#38bdf8" stroke-width="1.8"/>
              <path d="M 42 36 Q 76 26 110 36" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
              <path d="M 103 31 L 111 36 L 103 41" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
              <text x="12" y="17" fill="#bae6fd" font-size="10" font-weight="800" letter-spacing="0.4">SLACK = COOL &amp; GLIDE</text>
            </svg>
            <h3>Dheel (Release to Cool)</h3>
            <p>Release to glide safely. Releasing at <strong>75%–90%</strong> Tension triggers a <strong>PERFECT DHEEL!</strong> (0% + speed burst).</p>
          </div>
        </div>

        <div class="controls-row-list">
          <div class="ctrl-chip"><strong>Steer</strong> Mouse / Left-Thumb Drag / WASD</div>
          <div class="ctrl-chip"><strong>Thumka Flick</strong> Double-Tap <code>Space</code> / Right-Click / Button</div>
          <div class="ctrl-chip"><strong>Agni Manjha</strong> Fly through Night Tukkals (2× damage)</div>
          <div class="ctrl-chip"><strong>Firki Assist</strong> <code>Shift</code> or <code>E</code> (20s CD)</div>
          <div class="ctrl-chip"><strong>2P Duel</strong> P1 <code>WASD</code>+<code>Space</code> · P2 <code>Arrows</code>+<code>Enter</code></div>
          <div class="ctrl-chip"><strong>Keys</strong> <code>P</code>/<code>Esc</code> Pause · <code>B</code> DJ Track · <code>M</code> Mute</div>
        </div>

        <div class="modal-footer">
          <button class="btn-primary" id="btn-controls-ready">Got It — Let's Fly!</button>
        </div>
      </div>
    `;
  }

  private mountBazaar(): void {
    const shapeCards = KITE_SHAPES.map(
      (s) => `
        <button type="button" class="bazaar-card" data-shape="${s.id}">
          <strong>${s.name}</strong>
          <span>${s.trait}</span>
        </button>`
    ).join('');

    const manjhaCards = MANJHA_THREADS.map(
      (m) => `
        <button type="button" class="bazaar-card" data-manjha="${m.id}">
          <strong>${m.name}</strong>
          <span>${m.trait}</span>
        </button>`
    ).join('');

    this.bazaarOverlay.innerHTML = `
      <div class="modal-card bazaar-card-shell">
        <div class="modal-header">
          <div>
            <div class="modal-eyebrow">OLD AHMEDABAD</div>
            <h2>Patang Bazaar</h2>
          </div>
          <button class="icon-btn" id="btn-close-bazaar" aria-label="Close Patang Bazaar">✕</button>
        </div>

        <div class="bazaar-section-label">Kite Shape</div>
        <div class="bazaar-grid">${shapeCards}</div>

        <div class="bazaar-section-label">Manjha Thread</div>
        <div class="bazaar-grid">${manjhaCards}</div>

        <div class="modal-footer">
          <button class="btn-primary" id="btn-bazaar-done">Equip &amp; Close</button>
        </div>
      </div>
    `;
  }

  private mountSettings(): void {
    const achItems = ACHIEVEMENTS.map(
      (a) => `<div class="ach-item" data-ach="${a.id}"><strong>${a.title}</strong><span>${a.desc}</span></div>`
    ).join('');

    this.settingsOverlay.innerHTML = `
      <div class="modal-card settings-card">
        <div class="modal-header">
          <div>
            <div class="modal-eyebrow">ACCESSIBILITY &amp; TELEMETRY</div>
            <h2>Settings</h2>
          </div>
          <button class="icon-btn" id="btn-close-settings" aria-label="Close settings">✕</button>
        </div>

        <div class="settings-list">
          <label class="setting-row">
            <div>
              <strong>Colorblind String Mode</strong>
              <span>High-contrast cyan (P1) &amp; bright yellow (rivals) strings</span>
            </div>
            <input type="checkbox" id="set-colorblind" />
          </label>
          <label class="setting-row">
            <div>
              <strong>Reduced Screen Shake</strong>
              <span>Softens impact camera shake for visual comfort</span>
            </div>
            <input type="checkbox" id="set-reduced-shake" />
          </label>
          <label class="setting-row">
            <div>
              <strong>Physics Telemetry Overlay</strong>
              <span>Shows live wind vector, tension %, and cut math</span>
            </div>
            <input type="checkbox" id="set-telemetry" />
          </label>
        </div>

        <div class="bazaar-section-label">Uttarayan Achievements</div>
        <div class="ach-grid">${achItems}</div>

        <div class="modal-footer">
          <button class="btn-primary" id="btn-settings-done">Done</button>
        </div>
      </div>
    `;
  }

  private mountCodex(): void {
    const items = CODEX_ENTRIES.map(
      (c) => `
        <article class="codex-item">
          <div class="codex-item-top">
            <strong>${c.term}</strong>
            <span class="codex-tag">${c.tag}</span>
          </div>
          <p class="codex-meaning">${c.meaning}</p>
          <p class="codex-gameplay"><span>In Game:</span> ${c.gameplay}</p>
        </article>`
    ).join('');

    this.codexOverlay.innerHTML = `
      <div class="modal-card codex-card">
        <div class="modal-header">
          <div>
            <div class="modal-eyebrow">UTTARAYAN CODEX</div>
            <h2>Festival Guide</h2>
          </div>
          <button class="icon-btn" id="btn-close-codex" aria-label="Close Festival Guide">✕</button>
        </div>

        <div class="codex-scroll">
          ${items}
        </div>

        <div class="modal-footer">
          <button class="btn-primary" id="btn-codex-done">Back to Rooftop</button>
        </div>
      </div>
    `;
  }

  private mountPause(): void {
    this.pauseOverlay.innerHTML = `
      <div class="modal-card compact-card">
        <div class="modal-eyebrow">UTTARAYAN PAUSED</div>
        <h2>Take a Breather</h2>
        <div class="pause-actions">
          <button class="btn-primary" id="btn-resume">Resume</button>
          <button class="btn-secondary" id="btn-pause-controls">Controls Card</button>
          <button class="btn-secondary" id="btn-pause-settings">Settings</button>
          <button class="btn-secondary" id="btn-pause-dj">Terrace DJ: Garba Dhol</button>
          <button class="btn-secondary" id="btn-pause-mute">Audio: On</button>
          <button class="btn-secondary" id="btn-pause-restart">Restart</button>
          <button class="btn-ghost" id="btn-pause-menu">Main Menu</button>
        </div>
      </div>
    `;
  }

  private mountGameOver(): void {
    this.gameoverOverlay.innerHTML = `
      <div class="modal-card gameover-card">
        <div class="modal-eyebrow" id="go-reason">PENCH LOST</div>
        <h2 id="go-heading">Dori Cut Free!</h2>
        <div class="go-top-badges">
          <div class="go-newbest" id="go-newbest" hidden>★ NEW HIGH SCORE ★</div>
          <div class="rank-badge" id="go-rank">RANK B</div>
        </div>

        <div class="go-score-big">
          <span class="go-score-label">FINAL SCORE</span>
          <span class="go-score-num" id="go-score">0</span>
        </div>

        <div class="go-stats-grid">
          <div class="go-stat"><span class="go-stat-label">KITES CUT</span><span class="go-stat-val" id="go-cuts">0</span></div>
          <div class="go-stat"><span class="go-stat-label">BEST STREAK</span><span class="go-stat-val" id="go-streak">0</span></div>
          <div class="go-stat"><span class="go-stat-label">HIGH SCORE</span><span class="go-stat-val" id="go-high">0</span></div>
          <div class="go-stat"><span class="go-stat-label">LEVEL / WAVE</span><span class="go-stat-val" id="go-wave">1</span></div>
        </div>

        <p class="lore-strip go-lore" id="go-lore"></p>

        <div class="go-actions">
          <button class="btn-primary" id="btn-fly-again">Fly Again</button>
          <button class="btn-secondary" id="btn-go-copy-daily" hidden>Copy Challenge Score</button>
          <button class="btn-secondary" id="btn-go-postcard">Save Victory Card</button>
          <button class="btn-ghost" id="btn-go-menu">Menu</button>
        </div>
      </div>
    `;
  }

  private mountVictory(): void {
    this.victoryOverlay.innerHTML = `
      <div class="modal-card victory-card">
        <div class="victory-crown" aria-hidden="true">👑</div>
        <div class="modal-eyebrow">SAMRAT OF THE SKIES</div>
        <h2 class="victory-title">UTTARAYAN CHAMPION!</h2>
        <div class="go-top-badges">
          <div class="go-newbest" id="vic-newbest" hidden>★ NEW HIGH SCORE ★</div>
          <div class="rank-badge rank-s" id="vic-rank">RANK S</div>
        </div>

        <div class="go-score-big">
          <span class="go-score-label">CHAMPION SCORE</span>
          <span class="go-score-num" id="vic-score">0</span>
        </div>

        <div class="go-stats-grid vic-stats-grid">
          <div class="go-stat"><span class="go-stat-label">KITES CUT</span><span class="go-stat-val" id="vic-cuts">0</span></div>
          <div class="go-stat"><span class="go-stat-label">BEST STREAK</span><span class="go-stat-val" id="vic-streak">0</span></div>
          <div class="go-stat"><span class="go-stat-label">HIGH SCORE</span><span class="go-stat-val" id="vic-high">0</span></div>
        </div>

        <div class="vic-actions">
          <button class="btn-primary" id="btn-continue-endless">Continue in Endless</button>
          <button class="btn-secondary" id="btn-vic-postcard">Save Victory Card</button>
          <button class="btn-secondary" id="btn-replay-campaign">Replay</button>
          <button class="btn-ghost" id="btn-vic-menu">Menu</button>
        </div>
      </div>
    `;
  }

  private mountRotateOverlay(): void {
    this.rotateOverlay.innerHTML = `
      <div class="rotate-card">
        <div class="rotate-icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="60" height="60" fill="none" stroke="#fef08a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <rect x="20" y="10" width="24" height="44" rx="5" fill="rgba(251,191,36,0.12)"></rect>
            <circle cx="32" cy="48" r="1.8" fill="#fef08a" stroke="none"></circle>
            <path d="M12 22a22 22 0 0 1 6-10" stroke="#fb923c"></path>
            <path d="M18 12l-5 1 4 4" stroke="#fb923c"></path>
          </svg>
        </div>
        <div class="modal-eyebrow">BEST IN LANDSCAPE</div>
        <h2>Please Rotate Your Device to Landscape</h2>
        <p>Turn your phone or tablet sideways for wide Ahmedabad skies and dual-thumb controls.</p>
      </div>
    `;
  }

  private bindDynamicRefs(): void {
    this.scoreCardEl = this.requireEl('hud-score-card');
    this.scoreEl = this.requireEl('hud-score');
    this.statusEl = this.requireEl('hud-status');
    this.todEl = this.requireEl('hud-tod');
    this.streakBox = this.requireEl('hud-streak');
    this.streakVal = this.requireEl('hud-streak-val');
    this.streakFill = this.requireEl('hud-streak-fill');
    this.agniPillEl = this.requireEl('hud-pu-agni');
    this.agniFillEl = this.requireEl('hud-pu-agni-fill');
    this.firkiPillEl = this.requireEl('hud-pu-firki');
    this.firkiFillEl = this.requireEl('hud-pu-firki-fill');
    this.gustPillEl = this.requireEl('hud-pu-gust');
    this.gustFillEl = this.requireEl('hud-pu-gust-fill');
    this.eventPillEl = this.requireEl('hud-pu-event');
    this.assistBtnEl = this.requireEl('hud-assist-btn') as HTMLButtonElement;
    this.assistTextEl = this.requireEl('hud-assist-text');
    this.duelStripEl = this.requireEl('hud-duel-strip');
    this.duelP1El = this.requireEl('hud-duel-p1');
    this.duelP2El = this.requireEl('hud-duel-p2');
    this.windArrowEl = this.requireEl('hud-wind-arrow');
    this.windSpeedEl = this.requireEl('hud-wind-speed');
    this.windArcEl = document.getElementById('hud-wind-arc') as unknown as SVGCircleElement;
    this.tensionBarEl = this.requireEl('hud-tension-bar');
    this.tensionPctEl = this.requireEl('hud-tension-pct');
    this.tensionModeEl = this.requireEl('hud-tension-mode');
    this.tensionWrapEl = this.requireEl('hud-tension-wrap');
    this.p2TensionWrapEl = this.requireEl('hud-p2-tension-wrap');
    this.p2TensionBarEl = this.requireEl('hud-p2-tension-bar');
    this.p2TensionPctEl = this.requireEl('hud-p2-tension-pct');
    this.muteBtnHud = this.requireEl('hud-mute-btn') as HTMLButtonElement;
    this.djBtnHud = this.requireEl('hud-dj-btn') as HTMLButtonElement;
    this.djBtnMenu = this.requireEl('menu-dj-btn') as HTMLButtonElement;
    this.djBtnPause = this.requireEl('btn-pause-dj') as HTMLButtonElement;
    this.muteBtnPause = this.requireEl('btn-pause-mute') as HTMLButtonElement;
    this.announcementEl = this.requireEl('hud-announcement');

    this.touchKheenchBtn = this.requireEl('touch-kheench-btn') as HTMLButtonElement;
    this.touchFirkiBtn = this.requireEl('touch-firki-btn') as HTMLButtonElement;
    this.touchFirkiRing = document.getElementById('touch-firki-ring') as unknown as SVGCircleElement;
    this.touchThumkaBtn = this.requireEl('touch-thumka-btn') as HTMLButtonElement;
    this.touchThumkaRing = document.getElementById('touch-thumka-ring') as unknown as SVGCircleElement;

    this.menuHighScoreEl = this.requireEl('menu-highscore');
    this.menuModeDescEl = this.requireEl('menu-mode-desc');
    this.menuLoreEl = this.requireEl('menu-lore');
    this.goLoreEl = this.requireEl('go-lore');
    this.goCopyDailyBtn = this.requireEl('btn-go-copy-daily') as HTMLButtonElement;
    this.achCountEl = this.requireEl('menu-ach-count');

    const dash = TOUCH_RING_CIRCUMFERENCE.toFixed(1);
    this.touchFirkiRing.style.strokeDasharray = dash;
    this.touchThumkaRing.style.strokeDasharray = dash;
  }

  private bindEvents(): void {
    // Top Game Mode Menu Bar
    this.menuOverlay.querySelectorAll<HTMLButtonElement>('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as GameMode;
        this.setMode(mode);
        this.callbacks.onModeChange(mode);
      });
    });

    // Menu buttons
    this.requireEl('btn-play').addEventListener('click', () => this.callbacks.onPlay());
    this.requireEl('btn-open-bazaar').addEventListener('click', () => this.setModal('bazaar', true));
    this.requireEl('btn-open-codex').addEventListener('click', () => this.setModal('codex', true));
    this.requireEl('btn-open-controls').addEventListener('click', () => this.setModal('controls', true));
    this.requireEl('btn-menu-settings').addEventListener('click', () => this.setModal('settings', true));
    this.djBtnMenu.addEventListener('click', () => this.callbacks.onDJCycle());

    // Controls modal
    this.requireEl('btn-close-controls').addEventListener('click', () => this.setModal('controls', false));
    this.requireEl('btn-controls-ready').addEventListener('click', () => {
      this.setModal('controls', false);
      if (this.activeScreen === 'MENU') {
        this.callbacks.onTutorialConfirm();
      }
    });

    // Codex modal
    this.requireEl('btn-close-codex').addEventListener('click', () => this.setModal('codex', false));
    this.requireEl('btn-codex-done').addEventListener('click', () => this.setModal('codex', false));

    // Bazaar modal & loadout selection
    this.requireEl('btn-close-bazaar').addEventListener('click', () => this.setModal('bazaar', false));
    this.requireEl('btn-bazaar-done').addEventListener('click', () => this.setModal('bazaar', false));
    this.bazaarOverlay.querySelectorAll<HTMLButtonElement>('[data-shape]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentLoadout = { ...this.currentLoadout, shape: btn.dataset.shape as KiteShapeId };
        this.syncBazaarSelection();
        this.callbacks.onLoadoutChange({ ...this.currentLoadout });
      });
    });
    this.bazaarOverlay.querySelectorAll<HTMLButtonElement>('[data-manjha]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentLoadout = { ...this.currentLoadout, manjha: btn.dataset.manjha as ManjhaId };
        this.syncBazaarSelection();
        this.callbacks.onLoadoutChange({ ...this.currentLoadout });
      });
    });
    this.syncBazaarSelection();

    // Settings modal & toggles
    this.requireEl('btn-close-settings').addEventListener('click', () => this.setModal('settings', false));
    this.requireEl('btn-settings-done').addEventListener('click', () => this.setModal('settings', false));
    const cbInput = this.requireEl('set-colorblind') as HTMLInputElement;
    const shakeInput = this.requireEl('set-reduced-shake') as HTMLInputElement;
    const telInput = this.requireEl('set-telemetry') as HTMLInputElement;
    cbInput.checked = this.currentSettings.colorblindStrings;
    shakeInput.checked = this.currentSettings.reducedShake;
    telInput.checked = this.currentSettings.showTelemetry;
    const emitSettings = () => {
      this.currentSettings = {
        colorblindStrings: cbInput.checked,
        reducedShake: shakeInput.checked,
        showTelemetry: telInput.checked,
      };
      this.callbacks.onSettingsChange({ ...this.currentSettings });
    };
    cbInput.addEventListener('change', emitSettings);
    shakeInput.addEventListener('change', emitSettings);
    telInput.addEventListener('change', emitSettings);

    // HUD buttons
    this.assistBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onFirkiAssist();
    });
    this.djBtnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDJCycle();
    });
    this.requireEl('hud-settings-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.setModal('settings', true);
    });
    this.muteBtnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onMuteToggle();
    });
    this.requireEl('hud-pause-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onPauseToggle();
    });

    // Pause buttons
    this.requireEl('btn-resume').addEventListener('click', () => this.callbacks.onResume());
    this.requireEl('btn-pause-controls').addEventListener('click', () => this.setModal('controls', true));
    this.requireEl('btn-pause-settings').addEventListener('click', () => this.setModal('settings', true));
    this.djBtnPause.addEventListener('click', () => this.callbacks.onDJCycle());
    this.muteBtnPause.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.requireEl('btn-pause-restart').addEventListener('click', () => this.callbacks.onRestart());
    this.requireEl('btn-pause-menu').addEventListener('click', () => this.callbacks.onMainMenu());

    // Game Over & Victory buttons
    this.requireEl('btn-fly-again').addEventListener('click', () => this.callbacks.onRestart());
    this.goCopyDailyBtn.addEventListener('click', () => this.callbacks.onCopyDailyScore());
    this.requireEl('btn-go-postcard').addEventListener('click', () => this.callbacks.onExportPostcard(false));
    this.requireEl('btn-go-menu').addEventListener('click', () => this.callbacks.onMainMenu());
    this.requireEl('btn-continue-endless').addEventListener('click', () => this.callbacks.onContinueEndless());
    this.requireEl('btn-vic-postcard').addEventListener('click', () => this.callbacks.onExportPostcard(true));
    this.requireEl('btn-replay-campaign').addEventListener('click', () => this.callbacks.onRestart());
    this.requireEl('btn-vic-menu').addEventListener('click', () => this.callbacks.onMainMenu());

    // Multi-touch safe Right-Hand Action Cluster (independent pointerId tracking!)
    this.touchKheenchBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.kheenchPointerId === null) {
        this.kheenchPointerId = e.pointerId;
        this.touchKheenchBtn.setPointerCapture?.(e.pointerId);
        this.touchKheenchBtn.classList.add('is-held');
        this.callbacks.onTouchKheenchChange(true);
      }
    });
    const releaseKheench = (e: PointerEvent) => {
      if (this.kheenchPointerId !== null && e.pointerId !== this.kheenchPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.kheenchPointerId = null;
      this.touchKheenchBtn.classList.remove('is-held');
      this.callbacks.onTouchKheenchChange(false);
    };
    this.touchKheenchBtn.addEventListener('pointerup', releaseKheench);
    this.touchKheenchBtn.addEventListener('pointercancel', releaseKheench);

    this.touchFirkiBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onFirkiAssist();
    });

    this.touchThumkaBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onThumka();
    });
  }

  private syncBazaarSelection(): void {
    this.bazaarOverlay.querySelectorAll<HTMLButtonElement>('[data-shape]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.shape === this.currentLoadout.shape);
    });
    this.bazaarOverlay.querySelectorAll<HTMLButtonElement>('[data-manjha]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.manjha === this.currentLoadout.manjha);
    });
  }

  private updateAchievementBadge(): void {
    this.achCountEl.textContent = `${this.unlockedAchievements.size}/${ACHIEVEMENTS.length}`;
    this.settingsOverlay.querySelectorAll<HTMLElement>('[data-ach]').forEach((el) => {
      el.classList.toggle('is-unlocked', this.unlockedAchievements.has(el.dataset.ach as AchievementId));
    });
  }

  public showToast(title: string, desc: string, badge = '✨'): void {
    const toast = document.createElement('div');
    toast.className = 'ach-toast';
    toast.innerHTML = `<span class="ach-toast-badge">${badge}</span><div><strong>${title}</strong><small>${desc}</small></div>`;
    this.toastRoot.appendChild(toast);
    window.setTimeout(() => toast.classList.add('is-visible'), 20);
    window.setTimeout(() => {
      toast.classList.remove('is-visible');
      window.setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  public showAchievementToast(id: AchievementId): void {
    this.unlockedAchievements.add(id);
    this.updateAchievementBadge();
    const meta = ACHIEVEMENTS.find((a) => a.id === id);
    if (!meta) return;
    this.showToast(meta.title, meta.desc, '🏆');
  }

  private setModal(which: 'controls' | 'bazaar' | 'settings' | 'codex', open: boolean): void {
    this.controlsOpen = which === 'controls' ? open : false;
    this.bazaarOpen = which === 'bazaar' ? open : false;
    this.settingsOpen = which === 'settings' ? open : false;
    this.codexOpen = which === 'codex' ? open : false;

    this.controlsOverlay.classList.toggle('is-visible', this.controlsOpen);
    this.bazaarOverlay.classList.toggle('is-visible', this.bazaarOpen);
    this.settingsOverlay.classList.toggle('is-visible', this.settingsOpen);
    this.codexOverlay.classList.toggle('is-visible', this.codexOpen);

    const anyModal = this.controlsOpen || this.bazaarOpen || this.settingsOpen || this.codexOpen;
    this.menuOverlay.classList.toggle('is-obscured', anyModal && this.activeScreen === 'MENU');
    this.pauseOverlay.classList.toggle('is-obscured', anyModal && this.activeScreen === 'PAUSED');
  }

  public hasModalOpen(): boolean {
    return this.controlsOpen || this.bazaarOpen || this.settingsOpen || this.codexOpen;
  }

  public closeAllModals(): void {
    this.setModal('controls', false);
  }

  public openTutorial(): void {
    this.setModal('controls', true);
  }

  public setRotateOverlayVisible(visible: boolean): void {
    this.rotateOverlay.classList.toggle('is-visible', visible);
    if (visible) {
      this.kheenchPointerId = null;
      this.touchKheenchBtn.classList.remove('is-held');
    }
  }

  public setMode(mode: GameMode): void {
    this.activeMode = mode;
    const meta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];
    if (mode === 'duel2p' && this.isTouch) {
      this.menuModeDescEl.innerHTML = `${meta.description} <span class="touch-desktop-note">Best played on Desktop Keyboard</span>`;
    } else {
      this.menuModeDescEl.textContent = meta.description;
    }
    this.menuOverlay.querySelectorAll<HTMLButtonElement>('.mode-tab').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.mode === mode);
    });
  }

  public setScreen(screen: GameScreen, highScore: number): void {
    this.activeScreen = screen;
    this.menuHighScoreEl.textContent = highScore.toLocaleString();

    this.hudRoot.classList.toggle('is-visible', screen === 'PLAYING' || screen === 'PAUSED');
    this.menuOverlay.classList.toggle('is-visible', screen === 'MENU');
    this.pauseOverlay.classList.toggle('is-visible', screen === 'PAUSED');
    this.gameoverOverlay.classList.toggle('is-visible', screen === 'GAMEOVER');
    this.victoryOverlay.classList.toggle('is-visible', screen === 'VICTORY');

    if (screen === 'MENU') {
      this.menuLoreEl.textContent = this.nextFact();
      this.kheenchPointerId = null;
      this.touchKheenchBtn.classList.remove('is-held');
    }
    if (screen !== 'PLAYING' && screen !== 'PAUSED') {
      this.closeAllModals();
    }
  }

  public setGameOver(data: GameOverData): void {
    const reasonEl = this.requireEl('go-reason');
    const headingEl = this.requireEl('go-heading');
    if (data.reason === 'duel2p') {
      reasonEl.textContent = '2P ROOFTOP DUEL COMPLETE';
      headingEl.textContent = data.winnerText ?? 'Duel Over!';
    } else if (data.reason === 'tension') {
      reasonEl.textContent = data.isDaily ? `DAILY CHALLENGE · ${data.dailyDateKey ?? ''}` : '100% TENSION OVERLOAD';
      headingEl.textContent = 'Manjha Snapped!';
    } else {
      reasonEl.textContent = data.isDaily ? `DAILY CHALLENGE · ${data.dailyDateKey ?? ''}` : 'PENCH LOST';
      headingEl.textContent = 'Dori Cut Free!';
    }

    const rankEl = this.requireEl('go-rank');
    rankEl.textContent = `RANK ${data.rankGrade}`;
    rankEl.className = `rank-badge rank-${data.rankGrade.toLowerCase()}`;

    this.goCopyDailyBtn.hidden = !data.isDaily;
    this.requireEl('go-newbest').hidden = !data.isNewBest;
    this.requireEl('go-score').textContent = data.score.toLocaleString();
    this.requireEl('go-cuts').textContent = String(data.kitesCut);
    this.requireEl('go-streak').textContent = String(data.bestStreak);
    this.requireEl('go-high').textContent = data.highScore.toLocaleString();
    this.requireEl('go-wave').textContent = String(data.wave);
    this.goLoreEl.textContent = this.nextFact();
  }

  public setVictory(data: VictoryData): void {
    const rankEl = this.requireEl('vic-rank');
    rankEl.textContent = `RANK ${data.rankGrade}`;
    rankEl.className = `rank-badge rank-${data.rankGrade.toLowerCase()}`;

    this.requireEl('vic-newbest').hidden = !data.isNewBest;
    this.requireEl('vic-score').textContent = data.score.toLocaleString();
    this.requireEl('vic-cuts').textContent = String(data.kitesCut);
    this.requireEl('vic-streak').textContent = String(data.bestStreak);
    this.requireEl('vic-high').textContent = data.highScore.toLocaleString();
  }

  private soundIconSvg(muted: boolean): string {
    if (muted) {
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z"></path><path d="M22 9l-6 6M16 9l6 6"></path></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4V5z"></path><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
  }

  private musicIconSvg(): string {
    return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
  }

  private gearIconSvg(): string {
    return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`;
  }

  public setTouchMode(isTouch: boolean): void {
    this.isTouch = isTouch;
    const hintEl = document.getElementById('hud-tension-hint');
    if (hintEl && isTouch) {
      hintEl.innerHTML = 'Left thumb drag to steer · Right thumb: <strong>KHEENCH</strong>, <strong>THUMKA</strong> &amp; <strong>FIRKI</strong>';
    }
    this.setMode(this.activeMode);
  }

  public setDJTrack(track: DJTrackId): void {
    if (this.lastDJTrack === track) return;
    this.lastDJTrack = track;
    const meta = DJ_TRACKS.find((t) => t.id === track) ?? DJ_TRACKS[0];
    const labelHud = this.djBtnHud.querySelector('.dj-label');
    const labelMenu = this.djBtnMenu.querySelector('.dj-label');
    if (labelHud) labelHud.textContent = meta.shortLabel;
    if (labelMenu) labelMenu.textContent = meta.shortLabel;
    this.djBtnHud.dataset.track = track;
    this.djBtnMenu.dataset.track = track;
    this.djBtnPause.textContent = `Terrace DJ: ${meta.label}`;
  }

  public setMuted(muted: boolean): void {
    if (this.lastMuted === muted) return;
    this.lastMuted = muted;
    this.muteBtnHud.innerHTML = this.soundIconSvg(muted);
    this.muteBtnPause.textContent = muted ? 'Audio: Off' : 'Audio: On';
    this.muteBtnHud.classList.toggle('is-muted', muted);
  }

  public showAnnouncement(text: string, variant: 'wave' | 'boss' | 'wind' = 'wave', duration = 2.1): void {
    this.announcementEl.textContent = text;
    this.announcementEl.dataset.variant = variant;
    this.announcementEl.classList.add('is-visible');
    this.announcementTimer = duration;
  }

  public update(dt: number, data: HUDUpdateData): void {
    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) {
        this.announcementEl.classList.remove('is-visible');
      }
    }

    const isDuel = data.mode === 'duel2p';
    this.scoreCardEl.hidden = isDuel;
    this.duelStripEl.hidden = !isDuel;
    this.p2TensionWrapEl.hidden = !isDuel;

    if (isDuel) {
      this.duelP1El.textContent = `P1: ${data.p1Wins}/3`;
      this.duelP2El.textContent = `P2: ${data.p2Wins}/3`;
      const p2Pct = Math.round(data.p2Tension);
      this.p2TensionBarEl.style.width = `${p2Pct}%`;
      this.p2TensionPctEl.textContent = `${p2Pct}%`;
    } else {
      this.scoreEl.textContent = data.score.toLocaleString();
    }

    this.statusEl.textContent = data.statusLabel;
    this.todEl.textContent = data.timeOfDayLabel;
    this.todEl.dataset.phase = data.timeOfDayLabel;

    // Desktop Firki Holder Assist icon button state
    if (data.firkiAssistActive) {
      this.assistBtnEl.classList.add('is-active');
      this.assistBtnEl.disabled = true;
      this.assistTextEl.textContent = '★';
    } else if (data.firkiAssistCooldown > 0) {
      this.assistBtnEl.classList.remove('is-active');
      this.assistBtnEl.disabled = true;
      this.assistTextEl.textContent = `${Math.ceil(data.firkiAssistCooldown)}`;
    } else {
      this.assistBtnEl.classList.remove('is-active');
      this.assistBtnEl.disabled = false;
      this.assistTextEl.textContent = '⚡';
    }

    // Touch cluster SVG radial cooldown rings & red >80% tension pulse
    this.touchKheenchBtn.dataset.danger = data.tension >= 80 && data.unbreakableRatio <= 0 ? 'true' : 'false';

    const firkiReady = data.firkiAssistCooldown <= 0 && !data.firkiAssistActive;
    this.touchFirkiBtn.classList.toggle('is-cooling', !firkiReady && !data.firkiAssistActive);
    this.touchFirkiBtn.classList.toggle('is-active', data.firkiAssistActive);
    const firkiProgress = data.firkiAssistActive
      ? 1
      : data.firkiAssistCooldown > 0
        ? Math.max(0, 1 - data.firkiAssistCooldown / data.firkiMaxCooldown)
        : 1;
    this.touchFirkiRing.style.strokeDashoffset = `${((1 - firkiProgress) * TOUCH_RING_CIRCUMFERENCE).toFixed(1)}`;

    const thumkaReady = data.thumkaCooldown <= 0 && !data.thumkaActive;
    this.touchThumkaBtn.classList.toggle('is-cooling', !thumkaReady && !data.thumkaActive);
    this.touchThumkaBtn.classList.toggle('is-active', data.thumkaActive);
    const thumkaProgress = data.thumkaActive
      ? 1
      : data.thumkaCooldown > 0
        ? Math.max(0, 1 - data.thumkaCooldown / data.thumkaMaxCooldown)
        : 1;
    this.touchThumkaRing.style.strokeDashoffset = `${((1 - thumkaProgress) * TOUCH_RING_CIRCUMFERENCE).toFixed(1)}`;

    // Active power-up, Agni Manjha & mini-event pills
    this.agniPillEl.dataset.active = data.agniRatio > 0 ? 'true' : 'false';
    if (data.agniRatio > 0) this.agniFillEl.style.width = `${Math.round(data.agniRatio * 100)}%`;

    this.firkiPillEl.dataset.active = data.unbreakableRatio > 0 ? 'true' : 'false';
    if (data.unbreakableRatio > 0) this.firkiFillEl.style.width = `${Math.round(data.unbreakableRatio * 100)}%`;

    this.gustPillEl.dataset.active = data.windBoostRatio > 0 ? 'true' : 'false';
    if (data.windBoostRatio > 0) this.gustFillEl.style.width = `${Math.round(data.windBoostRatio * 100)}%`;

    if (data.miniEventLabel) {
      this.eventPillEl.dataset.active = 'true';
      this.eventPillEl.textContent = data.miniEventLabel;
    } else {
      this.eventPillEl.dataset.active = 'false';
    }

    // Cut Streak indicator
    if (!isDuel && data.streak >= 2) {
      this.streakBox.dataset.active = 'true';
      this.streakVal.textContent = `×${data.streak}`;
      this.streakFill.style.width = `${Math.round(data.streakTimerRatio * 100)}%`;
    } else {
      this.streakBox.dataset.active = 'false';
    }

    // Wind compass arrow & countdown arc
    const deg = (data.wind.angle * 180) / Math.PI;
    this.windArrowEl.setAttribute('transform', `translate(32 32) rotate(${deg.toFixed(1)})`);
    const kmh = Math.round(data.wind.speed * 0.24);
    this.windSpeedEl.textContent = `${kmh} km/h`;

    const circ = 2 * Math.PI * 28;
    const progress = Math.max(0, Math.min(1, data.wind.shiftTimer / data.wind.shiftInterval));
    this.windArcEl.style.strokeDasharray = `${circ.toFixed(1)}`;
    this.windArcEl.style.strokeDashoffset = `${((1 - progress) * circ).toFixed(1)}`;

    // Player 1 Tension meter
    const pct = Math.round(data.tension);
    this.tensionBarEl.style.width = `${pct}%`;
    this.tensionPctEl.textContent = `${pct}%`;

    if (data.agniRatio > 0) {
      this.tensionWrapEl.dataset.state = 'agni';
      this.tensionModeEl.textContent = data.isKheench ? 'AGNI MANJHA · 2× KHEENCH!' : 'AGNI MANJHA · 2× ACTIVE!';
    } else if (data.unbreakableRatio > 0) {
      this.tensionWrapEl.dataset.state = 'unbreakable';
      this.tensionModeEl.textContent = 'GOLDEN FIRKI · UNBREAKABLE';
    } else if (data.isStunned) {
      this.tensionWrapEl.dataset.state = 'stunned';
      this.tensionModeEl.textContent = 'BIRD STUN · RECOVERING';
    } else if (data.tension >= 80) {
      this.tensionWrapEl.dataset.state = 'danger';
      this.tensionModeEl.textContent = data.isKheench ? 'OVERLOAD · RELEASE!' : 'WARNING · COOLING';
    } else if (data.isKheench) {
      this.tensionWrapEl.dataset.state = 'kheench';
      this.tensionModeEl.textContent =
        data.firkiAssistActive ? 'FIRKI ASSIST · TURBO!' : data.windBoostRatio > 0 ? 'KHEENCH · WIND BOOST!' : 'KHEENCH · PULLING';
    } else {
      this.tensionWrapEl.dataset.state = 'dheel';
      this.tensionModeEl.textContent = isDuel ? 'P1 · WASD + SPACE' : 'DHEEL · SLACK';
    }

    this.setMuted(data.muted);
    this.setDJTrack(data.djTrack);
  }
}
