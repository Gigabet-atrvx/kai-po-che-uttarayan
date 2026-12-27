/**
 * Minimalist responsive DOM HUD & overlay controller for
 * Kai Po Che! — Uttarayan Physics Duel.
 * Manages:
 *  - Gameplay HUD (Score, Cut Streak, Wave badge, rotating Wind Compass, Tension Meter, Pause/Mute)
 *  - Title Screen with animated background, rotating Uttarayan lore, High Score, Play Now
 *  - 1-Screen Controls Card (visual Kheench vs Dheel comparison)
 *  - Pause Overlay & Game Over Screen
 */

import type { WindState } from '../engine/Physics.ts';

export type GameScreen = 'MENU' | 'PLAYING' | 'PAUSED' | 'GAMEOVER' | 'VICTORY';
export type GameMode = 'campaign' | 'endless';
export type TimeOfDayLabel = 'MORNING' | 'AFTERNOON' | 'SUNSET' | 'NIGHT' | 'FINALE';

export const UTTARAYAN_FACTS: string[] = [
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
  onDholToggle: () => void;
  onTouchKheenchChange: (active: boolean) => void;
}

export interface HUDUpdateData {
  score: number;
  streak: number;
  streakTimerRatio: number;
  /** Label shown in top-left pill (e.g. `Level 2 • Cut 3/5 Kites` or `WAVE 2`). */
  statusLabel: string;
  timeOfDayLabel: TimeOfDayLabel;
  kitesCut: number;
  tension: number;
  isKheench: boolean;
  isStunned: boolean;
  unbreakableRatio: number;
  windBoostRatio: number;
  wind: WindState;
  muted: boolean;
  dholEnabled: boolean;
}

export interface GameOverData {
  score: number;
  highScore: number;
  isNewBest: boolean;
  kitesCut: number;
  bestStreak: number;
  wave: number;
  reason: 'tension' | 'cut';
}

export interface VictoryData {
  score: number;
  highScore: number;
  isNewBest: boolean;
  kitesCut: number;
  bestStreak: number;
}

export class HUD {
  private readonly callbacks: HUDCallbacks;

  private hudRoot!: HTMLElement;
  private menuOverlay!: HTMLElement;
  private controlsOverlay!: HTMLElement;
  private pauseOverlay!: HTMLElement;
  private gameoverOverlay!: HTMLElement;
  private victoryOverlay!: HTMLElement;
  private modeCampaignBtn!: HTMLButtonElement;
  private modeEndlessBtn!: HTMLButtonElement;

  // Dynamic HUD element references
  private scoreEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private todEl!: HTMLElement;
  private streakBox!: HTMLElement;
  private streakVal!: HTMLElement;
  private streakFill!: HTMLElement;
  private firkiPillEl!: HTMLElement;
  private firkiFillEl!: HTMLElement;
  private gustPillEl!: HTMLElement;
  private gustFillEl!: HTMLElement;
  private windArrowEl!: HTMLElement;
  private windSpeedEl!: HTMLElement;
  private windArcEl!: SVGCircleElement;
  private tensionBarEl!: HTMLElement;
  private tensionPctEl!: HTMLElement;
  private tensionModeEl!: HTMLElement;
  private tensionWrapEl!: HTMLElement;
  private muteBtnHud!: HTMLButtonElement;
  private dholBtnHud!: HTMLButtonElement;
  private muteBtnPause!: HTMLButtonElement;
  private dholBtnPause!: HTMLButtonElement;
  private announcementEl!: HTMLElement;
  private touchKheenchBtn!: HTMLButtonElement;

  private menuHighScoreEl!: HTMLElement;
  private menuLoreEl!: HTMLElement;
  private goLoreEl!: HTMLElement;
  private controlsOpen = false;
  private activeScreen: GameScreen = 'MENU';
  private announcementTimer = 0;
  private lastMuted: boolean | null = null;
  private lastDholEnabled: boolean | null = null;

  private factIndex = Math.floor(Math.random() * UTTARAYAN_FACTS.length);

  constructor(callbacks: HUDCallbacks) {
    this.callbacks = callbacks;
    this.mount();
  }

  private nextFact(): string {
    const text = UTTARAYAN_FACTS[this.factIndex % UTTARAYAN_FACTS.length];
    this.factIndex = (this.factIndex + 1) % UTTARAYAN_FACTS.length;
    return text;
  }

  private mount(): void {
    this.hudRoot = this.requireEl('hud-root');
    this.menuOverlay = this.requireEl('menu-overlay');
    this.controlsOverlay = this.requireEl('controls-overlay');
    this.pauseOverlay = this.requireEl('pause-overlay');
    this.gameoverOverlay = this.requireEl('gameover-overlay');
    this.victoryOverlay = this.requireEl('victory-overlay');

    // Gameplay HUD
    this.hudRoot.innerHTML = `
      <div class="hud-top">
        <div class="hud-left">
          <div class="hud-stat-card">
            <span class="hud-label">SCORE</span>
            <span class="hud-value" id="hud-score">0</span>
          </div>
          <div class="hud-pill hud-wave-pill" id="hud-wave">WAVE 1</div>
          <div class="hud-pill hud-time-pill" id="hud-tod" data-phase="MORNING">MORNING</div>
          <div class="hud-streak" id="hud-streak" data-active="false">
            <span class="hud-streak-label">STREAK</span>
            <span class="hud-streak-val" id="hud-streak-val">×1</span>
            <div class="hud-streak-track"><div class="hud-streak-fill" id="hud-streak-fill"></div></div>
          </div>
          <div class="powerup-strip" aria-live="polite">
            <div class="powerup-pill pu-firki" id="hud-pu-firki" data-active="false">
              <span>GOLDEN FIRKI</span>
              <div class="pu-track"><div class="pu-fill" id="hud-pu-firki-fill"></div></div>
            </div>
            <div class="powerup-pill pu-gust" id="hud-pu-gust" data-active="false">
              <span>WIND GUST</span>
              <div class="pu-track"><div class="pu-fill" id="hud-pu-gust-fill"></div></div>
            </div>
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
          <button class="icon-btn dhol-btn" id="hud-dhol-btn" title="Toggle Dhol Rhythm (B)" aria-label="Toggle Dhol rhythm">
            ${this.dholIconSvg(true)}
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
          <div class="tension-hint" id="hud-tension-hint">Hold Click / Space: <strong>Kheench</strong> (Cut) · Release: <strong>Dheel</strong> (Cool)</div>
        </div>
      </div>

      <button class="touch-kheench-btn" id="touch-kheench-btn" type="button" aria-label="Hold to pull Kheench">
        <span>KHEENCH</span>
        <small>HOLD</small>
      </button>
    `;

    // Title Screen Overlay
    this.menuOverlay.innerHTML = `
      <div class="menu-shell">
        <div class="title-lockup">
          <div class="emblem-wrap" aria-hidden="true">
            <svg viewBox="0 0 72 72" width="58" height="58">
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

        <div class="menu-highscore">
          <span class="hs-label">BEST SCORE</span>
          <span class="hs-value" id="menu-highscore">0</span>
        </div>

        <div class="mode-selector" role="group" aria-label="Choose game mode">
          <button type="button" class="mode-btn is-selected" id="mode-campaign-btn">
            <strong>Festival Campaign</strong>
            <span>5 Levels</span>
          </button>
          <button type="button" class="mode-btn" id="mode-endless-btn">
            <strong>Endless Uttarayan</strong>
            <span>Score Rush</span>
          </button>
        </div>

        <div class="menu-actions">
          <button class="btn-primary" id="btn-play">Play Now</button>
          <button class="btn-secondary" id="btn-open-controls">Controls &amp; Rules</button>
        </div>

        <div class="mini-mechanics">
          <div class="mini-pill mini-kheench">
            <span class="mini-dot"></span>
            <div>
              <strong>Kheench</strong> <span class="mini-sub">Hold Click / Space</span>
              <div class="mini-desc">Pull taut to slice · Fills Tension</div>
            </div>
          </div>
          <div class="mini-vs">vs</div>
          <div class="mini-pill mini-dheel">
            <span class="mini-dot"></span>
            <div>
              <strong>Dheel</strong> <span class="mini-sub">Release</span>
              <div class="mini-desc">Drift &amp; dodge · Cools Tension</div>
            </div>
          </div>
        </div>

        <p class="lore-strip" id="menu-lore"></p>
      </div>
    `;

    // Dedicated 1-Screen Controls Card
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
            <p>Hold <strong>Left Click</strong>, <strong>Space</strong>, or touch button. Your string glows gold, speed surges, and cutting power spikes — watch the <strong>Tension Meter</strong> or it snaps at 100%!</p>
          </div>

          <div class="ctrl-panel ctrl-dheel">
            <svg viewBox="0 0 180 76" class="ctrl-diagram" aria-hidden="true">
              <path d="M 18 66 Q 94 72 152 24" fill="none" stroke="rgba(255,248,225,0.85)" stroke-width="2.2" stroke-dasharray="5 4"/>
              <polygon points="152,12 164,24 152,36 140,24" fill="#0c7c96" stroke="#38bdf8" stroke-width="1.8"/>
              <path d="M 42 36 Q 76 26 110 36" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
              <path d="M 103 31 L 111 36 L 103 41" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
              <text x="12" y="17" fill="#bae6fd" font-size="10" font-weight="800" letter-spacing="0.4">SLACK = COOL &amp; GLIDE</text>
            </svg>
            <h3>Dheel (Release to Cool Down)</h3>
            <p>Release <strong>Click / Space</strong> to slacken your manjha. Drift smoothly with the wind, dodge rival attacks, and rapidly cool your Tension Meter.</p>
          </div>
        </div>

        <div class="controls-row-list">
          <div class="ctrl-chip"><strong>Steer</strong> Mouse / Touch Drag or Arrow Keys / WASD</div>
          <div class="ctrl-chip"><strong>Patang</strong> Colorful diamond kite — dodges fast</div>
          <div class="ctrl-chip"><strong>Fighter</strong> Red/Black kite — chases your string for <em>Pench</em></div>
          <div class="ctrl-chip"><strong>Golden Tukkal</strong> Rare glowing kite = <strong>3× Points</strong></div>
          <div class="ctrl-chip"><strong>Golden Firki</strong> Tension → 0% + 5s unbreakable string</div>
          <div class="ctrl-chip"><strong>Wind Gust</strong> Speed &amp; cutting-power boost</div>
          <div class="ctrl-chip"><strong>Raja Patang</strong> Finale (3 clashes) &amp; Endless every 5 cuts</div>
          <div class="ctrl-chip"><strong>Birds</strong> Dodge flocks · <code>P</code>/<code>Esc</code> Pause · <code>B</code> Dhol · <code>M</code> Mute</div>
        </div>

        <div class="modal-footer">
          <button class="btn-primary" id="btn-controls-ready">Got It — Let's Fly!</button>
        </div>
      </div>
    `;

    // Pause Overlay
    this.pauseOverlay.innerHTML = `
      <div class="modal-card compact-card">
        <div class="modal-eyebrow">UTTARAYAN PAUSED</div>
        <h2>Take a Breather</h2>
        <div class="pause-actions">
          <button class="btn-primary" id="btn-resume">Resume</button>
          <button class="btn-secondary" id="btn-pause-controls">Controls Card</button>
          <button class="btn-secondary" id="btn-pause-dhol">Dhol Beat: On</button>
          <button class="btn-secondary" id="btn-pause-mute">Audio: On</button>
          <button class="btn-secondary" id="btn-pause-restart">Restart</button>
          <button class="btn-ghost" id="btn-pause-menu">Main Menu</button>
        </div>
      </div>
    `;

    // Game Over Overlay
    this.gameoverOverlay.innerHTML = `
      <div class="modal-card gameover-card">
        <div class="modal-eyebrow" id="go-reason">PENCH LOST</div>
        <h2 id="go-heading">Dori Cut!</h2>
        <div class="go-newbest" id="go-newbest" hidden>★ NEW HIGH SCORE ★</div>

        <div class="go-score-big">
          <span class="go-score-label">FINAL SCORE</span>
          <span class="go-score-num" id="go-score">0</span>
        </div>

        <div class="go-stats-grid">
          <div class="go-stat">
            <span class="go-stat-label">KITES CUT</span>
            <span class="go-stat-val" id="go-cuts">0</span>
          </div>
          <div class="go-stat">
            <span class="go-stat-label">BEST STREAK</span>
            <span class="go-stat-val" id="go-streak">0</span>
          </div>
          <div class="go-stat">
            <span class="go-stat-label">HIGH SCORE</span>
            <span class="go-stat-val" id="go-high">0</span>
          </div>
          <div class="go-stat">
            <span class="go-stat-label">WAVE</span>
            <span class="go-stat-val" id="go-wave">1</span>
          </div>
        </div>

        <p class="lore-strip go-lore" id="go-lore"></p>

        <div class="go-actions">
          <button class="btn-primary" id="btn-fly-again">Fly Again</button>
          <button class="btn-secondary" id="btn-go-menu">Menu</button>
        </div>
      </div>
    `;

    // Grand Finale Victory Overlay (Level 5 Campaign Champion)
    this.victoryOverlay.innerHTML = `
      <div class="modal-card victory-card">
        <div class="victory-crown" aria-hidden="true">👑</div>
        <div class="modal-eyebrow">RAJA PATANG DEFEATED</div>
        <h2 class="victory-title">UTTARAYAN CHAMPION!</h2>
        <div class="go-newbest" id="vic-newbest" hidden>★ NEW HIGH SCORE ★</div>

        <div class="go-score-big">
          <span class="go-score-label">CHAMPION SCORE</span>
          <span class="go-score-num" id="vic-score">0</span>
        </div>

        <div class="go-stats-grid vic-stats-grid">
          <div class="go-stat">
            <span class="go-stat-label">KITES CUT</span>
            <span class="go-stat-val" id="vic-cuts">0</span>
          </div>
          <div class="go-stat">
            <span class="go-stat-label">BEST STREAK</span>
            <span class="go-stat-val" id="vic-streak">0</span>
          </div>
          <div class="go-stat">
            <span class="go-stat-label">HIGH SCORE</span>
            <span class="go-stat-val" id="vic-high">0</span>
          </div>
        </div>

        <div class="vic-actions">
          <button class="btn-primary" id="btn-continue-endless">Continue in Endless</button>
          <button class="btn-secondary" id="btn-replay-campaign">Replay Campaign</button>
          <button class="btn-ghost" id="btn-vic-menu">Menu</button>
        </div>
      </div>
    `;

    // Bind dynamic refs
    this.modeCampaignBtn = this.requireEl('mode-campaign-btn') as HTMLButtonElement;
    this.modeEndlessBtn = this.requireEl('mode-endless-btn') as HTMLButtonElement;
    this.scoreEl = this.requireEl('hud-score');
    this.waveEl = this.requireEl('hud-wave');
    this.todEl = this.requireEl('hud-tod');
    this.streakBox = this.requireEl('hud-streak');
    this.streakVal = this.requireEl('hud-streak-val');
    this.streakFill = this.requireEl('hud-streak-fill');
    this.firkiPillEl = this.requireEl('hud-pu-firki');
    this.firkiFillEl = this.requireEl('hud-pu-firki-fill');
    this.gustPillEl = this.requireEl('hud-pu-gust');
    this.gustFillEl = this.requireEl('hud-pu-gust-fill');
    this.windArrowEl = this.requireEl('hud-wind-arrow');
    this.windSpeedEl = this.requireEl('hud-wind-speed');
    this.windArcEl = document.getElementById('hud-wind-arc') as unknown as SVGCircleElement;
    this.tensionBarEl = this.requireEl('hud-tension-bar');
    this.tensionPctEl = this.requireEl('hud-tension-pct');
    this.tensionModeEl = this.requireEl('hud-tension-mode');
    this.tensionWrapEl = this.requireEl('hud-tension-wrap');
    this.muteBtnHud = this.requireEl('hud-mute-btn') as HTMLButtonElement;
    this.dholBtnHud = this.requireEl('hud-dhol-btn') as HTMLButtonElement;
    this.muteBtnPause = this.requireEl('btn-pause-mute') as HTMLButtonElement;
    this.dholBtnPause = this.requireEl('btn-pause-dhol') as HTMLButtonElement;
    this.announcementEl = this.requireEl('hud-announcement');
    this.touchKheenchBtn = this.requireEl('touch-kheench-btn') as HTMLButtonElement;
    this.menuHighScoreEl = this.requireEl('menu-highscore');
    this.menuLoreEl = this.requireEl('menu-lore');
    this.goLoreEl = this.requireEl('go-lore');

    this.menuLoreEl.textContent = this.nextFact();

    // Button listeners
    this.modeCampaignBtn.addEventListener('click', () => {
      this.setMode('campaign');
      this.callbacks.onModeChange('campaign');
    });
    this.modeEndlessBtn.addEventListener('click', () => {
      this.setMode('endless');
      this.callbacks.onModeChange('endless');
    });
    this.requireEl('btn-play').addEventListener('click', () => this.callbacks.onPlay());
    this.requireEl('btn-open-controls').addEventListener('click', () => this.setControlsOpen(true));
    this.requireEl('btn-close-controls').addEventListener('click', () => this.setControlsOpen(false));
    this.requireEl('btn-controls-ready').addEventListener('click', () => {
      this.setControlsOpen(false);
      if (this.activeScreen === 'MENU') {
        this.callbacks.onTutorialConfirm();
      }
    });

    this.requireEl('hud-pause-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onPauseToggle();
    });
    this.muteBtnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onMuteToggle();
    });
    this.dholBtnHud.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onDholToggle();
    });

    this.requireEl('btn-resume').addEventListener('click', () => this.callbacks.onResume());
    this.requireEl('btn-pause-controls').addEventListener('click', () => this.setControlsOpen(true));
    this.dholBtnPause.addEventListener('click', () => this.callbacks.onDholToggle());
    this.muteBtnPause.addEventListener('click', () => this.callbacks.onMuteToggle());
    this.requireEl('btn-pause-restart').addEventListener('click', () => this.callbacks.onRestart());
    this.requireEl('btn-pause-menu').addEventListener('click', () => this.callbacks.onMainMenu());

    this.requireEl('btn-fly-again').addEventListener('click', () => this.callbacks.onRestart());
    this.requireEl('btn-go-menu').addEventListener('click', () => this.callbacks.onMainMenu());
    this.requireEl('btn-continue-endless').addEventListener('click', () => this.callbacks.onContinueEndless());
    this.requireEl('btn-replay-campaign').addEventListener('click', () => this.callbacks.onRestart());
    this.requireEl('btn-vic-menu').addEventListener('click', () => this.callbacks.onMainMenu());

    // Mobile dedicated Kheench button
    const stopAndPull = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchKheenchBtn.classList.add('is-held');
      this.callbacks.onTouchKheenchChange(true);
    };
    const stopAndRelease = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchKheenchBtn.classList.remove('is-held');
      this.callbacks.onTouchKheenchChange(false);
    };
    this.touchKheenchBtn.addEventListener('pointerdown', stopAndPull);
    this.touchKheenchBtn.addEventListener('pointerup', stopAndRelease);
    this.touchKheenchBtn.addEventListener('pointercancel', stopAndRelease);
    this.touchKheenchBtn.addEventListener('pointerleave', stopAndRelease);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required HUD element: #${id}`);
    return el;
  }

  private soundIconSvg(muted: boolean): string {
    if (muted) {
      return `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M11 5L6 9H3v6h3l5 4V5z"></path>
          <path d="M22 9l-6 6M16 9l6 6"></path>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11 5L6 9H3v6h3l5 4V5z"></path>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
      </svg>`;
  }

  public isControlsOpen(): boolean {
    return this.controlsOpen;
  }

  public setControlsOpen(open: boolean): void {
    this.controlsOpen = open;
    this.controlsOverlay.classList.toggle('is-visible', open);
    this.menuOverlay.classList.toggle('is-obscured', open && this.activeScreen === 'MENU');
    this.pauseOverlay.classList.toggle('is-obscured', open && this.activeScreen === 'PAUSED');
  }

  public openTutorial(): void {
    this.setControlsOpen(true);
  }

  public setMode(mode: GameMode): void {
    this.modeCampaignBtn.classList.toggle('is-selected', mode === 'campaign');
    this.modeEndlessBtn.classList.toggle('is-selected', mode === 'endless');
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
      this.touchKheenchBtn.classList.remove('is-held');
    }
    if (screen !== 'PLAYING' && screen !== 'PAUSED') {
      this.setControlsOpen(false);
    }
  }

  public setVictory(data: VictoryData): void {
    this.requireEl('vic-newbest').hidden = !data.isNewBest;
    this.requireEl('vic-score').textContent = data.score.toLocaleString();
    this.requireEl('vic-cuts').textContent = String(data.kitesCut);
    this.requireEl('vic-streak').textContent = String(data.bestStreak);
    this.requireEl('vic-high').textContent = data.highScore.toLocaleString();
  }

  public setGameOver(data: GameOverData): void {
    const reasonEl = this.requireEl('go-reason');
    const headingEl = this.requireEl('go-heading');
    if (data.reason === 'tension') {
      reasonEl.textContent = '100% TENSION OVERLOAD';
      headingEl.textContent = 'Manjha Snapped!';
    } else {
      reasonEl.textContent = 'PENCH LOST';
      headingEl.textContent = 'Dori Cut Free!';
    }

    this.requireEl('go-newbest').hidden = !data.isNewBest;
    this.requireEl('go-score').textContent = data.score.toLocaleString();
    this.requireEl('go-cuts').textContent = String(data.kitesCut);
    this.requireEl('go-streak').textContent = String(data.bestStreak);
    this.requireEl('go-high').textContent = data.highScore.toLocaleString();
    this.requireEl('go-wave').textContent = String(data.wave);
    this.goLoreEl.textContent = this.nextFact();
  }

  private dholIconSvg(enabled: boolean): string {
    if (!enabled) {
      return `
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <ellipse cx="12" cy="12" rx="7" ry="4.5" opacity="0.45"></ellipse>
          <path d="M5 5l14 14"></path>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <ellipse cx="12" cy="7.5" rx="7" ry="2.8"></ellipse>
        <path d="M5 7.5v8.8c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9V7.5"></path>
        <path d="M7.5 9.8l4.5 6.8 4.5-6.8"></path>
      </svg>`;
  }

  public setTouchMode(isTouch: boolean): void {
    const hintEl = document.getElementById('hud-tension-hint');
    if (hintEl && isTouch) {
      hintEl.innerHTML = 'Drag sky to steer · Hold <strong>KHEENCH</strong> button to Cut · Release to Cool';
    }
  }

  public setDholEnabled(enabled: boolean): void {
    if (this.lastDholEnabled === enabled) return;
    this.lastDholEnabled = enabled;
    this.dholBtnHud.innerHTML = this.dholIconSvg(enabled);
    this.dholBtnPause.textContent = enabled ? 'Dhol Beat: On' : 'Dhol Beat: Off';
    this.dholBtnHud.classList.toggle('is-muted', !enabled);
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

    this.scoreEl.textContent = data.score.toLocaleString();
    this.waveEl.textContent = data.statusLabel;
    this.todEl.textContent = data.timeOfDayLabel;
    this.todEl.dataset.phase = data.timeOfDayLabel;

    // Active power-up countdown badges
    if (data.unbreakableRatio > 0) {
      this.firkiPillEl.dataset.active = 'true';
      this.firkiFillEl.style.width = `${Math.round(data.unbreakableRatio * 100)}%`;
    } else {
      this.firkiPillEl.dataset.active = 'false';
    }
    if (data.windBoostRatio > 0) {
      this.gustPillEl.dataset.active = 'true';
      this.gustFillEl.style.width = `${Math.round(data.windBoostRatio * 100)}%`;
    } else {
      this.gustPillEl.dataset.active = 'false';
    }

    // Cut Streak indicator
    if (data.streak >= 2) {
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

    // Tension meter
    const pct = Math.round(data.tension);
    this.tensionBarEl.style.width = `${pct}%`;
    this.tensionPctEl.textContent = `${pct}%`;

    if (data.unbreakableRatio > 0) {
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
      this.tensionModeEl.textContent = data.windBoostRatio > 0 ? 'KHEENCH · WIND BOOST!' : 'KHEENCH · PULLING';
    } else {
      this.tensionWrapEl.dataset.state = 'dheel';
      this.tensionModeEl.textContent = data.windBoostRatio > 0 ? 'DHEEL · GUST BOOST' : 'DHEEL · SLACK';
    }

    this.setMuted(data.muted);
    this.setDholEnabled(data.dholEnabled);
  }
}
