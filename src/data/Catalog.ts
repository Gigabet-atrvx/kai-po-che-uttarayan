/**
 * Shared types, game-mode definitions, 10-Level Royal Campaign configuration,
 * Patang Bazaar loadout catalog, Accessibility settings, Achievement definitions,
 * Rank Grade calculator, and localStorage persistence helpers.
 */

import type { KiteKind } from '../entities/Kite.ts';

export type GameMode = 'campaign' | 'endless' | 'bossrush' | 'daily' | 'duel2p' | 'sandbox';
export type DJTrackId = 'garba' | 'bansuri' | 'sfx';
export type RoyalBossKind = 'yuvraj' | 'rani' | 'raja' | 'samrat';
export type KiteShapeId = 'classic' | 'chandtara' | 'gedi';
export type ManjhaId = 'saddi' | 'bareilly' | 'neon';
export type RankGrade = 'S' | 'A' | 'B' | 'C';
export type AchievementId =
  | 'first_pench'
  | 'cool_hand'
  | 'perfect_dheel_master'
  | 'yuvraj_victor'
  | 'raja_slayer'
  | 'samrat_skies';

export interface GameModeMeta {
  id: GameMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const GAME_MODES: readonly GameModeMeta[] = [
  {
    id: 'campaign',
    label: 'Festival Campaign',
    shortLabel: 'Campaign',
    description: '10-Level Royal Journey from Agaasi Dawn to the Samrat Showdown.',
  },
  {
    id: 'endless',
    label: 'Endless Uttarayan',
    shortLabel: 'Endless',
    description: 'High-score survival cycling Morning → Sunset → Lantern Night skies.',
  },
  {
    id: 'bossrush',
    label: 'Royal Boss Rush',
    shortLabel: 'Boss Rush',
    description: 'Face Yuvraj → Rani → Raja → Samrat back-to-back in pure duel intensity.',
  },
  {
    id: 'daily',
    label: 'Daily Uttarayan Challenge',
    shortLabel: 'Daily',
    description: 'Same seeded winds, waves & boss timings worldwide for today. Share your score!',
  },
  {
    id: 'duel2p',
    label: '2P Rooftop Duel',
    shortLabel: '2P Duel',
    description: 'Local keyboard clash — P1: WASD+Space vs P2: Arrows+Enter (first to 3 cuts).',
  },
  {
    id: 'sandbox',
    label: 'Free Fly Sandbox',
    shortLabel: 'Sandbox',
    description: 'Zero-stress practice sky with live wind, tension, and cut-velocity telemetry.',
  },
];

export interface KiteShapeMeta {
  id: KiteShapeId;
  name: string;
  trait: string;
  turnMult: number;
  windResist: number;
  speedMult: number;
}

export const KITE_SHAPES: readonly KiteShapeMeta[] = [
  {
    id: 'classic',
    name: 'Classic Patang',
    trait: 'Balanced handling & lift',
    turnMult: 1.0,
    windResist: 1.0,
    speedMult: 1.0,
  },
  {
    id: 'chandtara',
    name: 'Chand Tara',
    trait: 'Faster turning & agile snaps',
    turnMult: 1.32,
    windResist: 1.06,
    speedMult: 1.06,
  },
  {
    id: 'gedi',
    name: 'Gedi',
    trait: 'Extra stability in strong winds',
    turnMult: 0.96,
    windResist: 0.56,
    speedMult: 0.98,
  },
];

export interface ManjhaMeta {
  id: ManjhaId;
  name: string;
  trait: string;
  tensionRateMult: number;
  cutPowerMult: number;
}

export const MANJHA_THREADS: readonly ManjhaMeta[] = [
  {
    id: 'saddi',
    name: 'Cotton Saddi',
    trait: 'Tension builds 25% slower',
    tensionRateMult: 0.75,
    cutPowerMult: 1.0,
  },
  {
    id: 'bareilly',
    name: 'Bareilly Manjha',
    trait: '25% faster cutting power',
    tensionRateMult: 1.08,
    cutPowerMult: 1.25,
  },
  {
    id: 'neon',
    name: 'Neon Night Thread',
    trait: 'High-visibility glow in dusk & night',
    tensionRateMult: 0.92,
    cutPowerMult: 1.08,
  },
];

export interface LoadoutConfig {
  shape: KiteShapeId;
  manjha: ManjhaId;
}

export interface SettingsConfig {
  colorblindStrings: boolean;
  reducedShake: boolean;
  showTelemetry: boolean;
}

export interface AchievementMeta {
  id: AchievementId;
  title: string;
  desc: string;
}

export const ACHIEVEMENTS: readonly AchievementMeta[] = [
  { id: 'first_pench', title: 'First Pench', desc: 'Cut your very first rival kite.' },
  { id: 'cool_hand', title: 'Cool Hand', desc: 'Slice a kite while keeping Tension under 45%.' },
  { id: 'perfect_dheel_master', title: 'Perfect Dheel Master', desc: 'Trigger 3 Perfect Dheels in one run.' },
  { id: 'yuvraj_victor', title: 'Yuvraj Victor', desc: 'Defeat Yuvraj Patang, the Prince.' },
  { id: 'raja_slayer', title: 'Raja Slayer', desc: 'Defeat Raja Patang, the King.' },
  { id: 'samrat_skies', title: 'Samrat of the Skies', desc: 'Defeat Samrat Patang, Emperor of the Skies.' },
];

export interface CampaignLevelConfig {
  level: number;
  name: string;
  subtitle: string;
  /** Sky stage keyframe: 0 Dawn, 1 Midday, 2 Afternoon, 3 Sunset, 4 Night, 5 Starry Finale. */
  dayTarget: number;
  maxWindSpeed: number;
  goalCuts: number;
  pool: KiteKind[];
  boss?: RoyalBossKind;
  bossHp?: number;
  escorts?: KiteKind[];
  bonusFirki?: boolean;
}

export const CAMPAIGN_LEVELS: readonly CampaignLevelConfig[] = [
  {
    level: 1,
    name: 'Agaasi Dawn',
    subtitle: 'Gentle Morning Breeze',
    dayTarget: 0.0,
    maxWindSpeed: 54,
    goalCuts: 3,
    pool: ['drifter'],
  },
  {
    level: 2,
    name: 'Pols of Ahmedabad',
    subtitle: 'Fighter Kites Enter',
    dayTarget: 0.75,
    maxWindSpeed: 74,
    goalCuts: 4,
    pool: ['drifter', 'cutter'],
  },
  {
    level: 3,
    name: 'Yuvraj Duel',
    subtitle: 'Prince Boss Showdown',
    dayTarget: 1.35,
    maxWindSpeed: 84,
    goalCuts: 1,
    pool: ['drifter'],
    boss: 'yuvraj',
    bossHp: 2,
    escorts: [],
  },
  {
    level: 4,
    name: 'Midday Gusts',
    subtitle: 'Strong Shifting Winds',
    dayTarget: 1.8,
    maxWindSpeed: 102,
    goalCuts: 5,
    pool: ['drifter', 'cutter'],
    bonusFirki: true,
  },
  {
    level: 5,
    name: 'Golden Tukkal Skies',
    subtitle: 'Late Afternoon Glow',
    dayTarget: 2.35,
    maxWindSpeed: 104,
    goalCuts: 6,
    pool: ['drifter', 'cutter', 'boss'],
  },
  {
    level: 6,
    name: 'Rani Duel',
    subtitle: 'Queen Boss Showdown',
    dayTarget: 3.05,
    maxWindSpeed: 106,
    goalCuts: 1,
    pool: ['cutter'],
    boss: 'rani',
    bossHp: 2,
    escorts: ['drifter', 'cutter'],
  },
  {
    level: 7,
    name: 'Twilight Pench',
    subtitle: 'Aggressive Dusk Fighters',
    dayTarget: 3.5,
    maxWindSpeed: 112,
    goalCuts: 7,
    pool: ['cutter', 'cutter', 'boss', 'drifter'],
  },
  {
    level: 8,
    name: 'Raja Duel',
    subtitle: 'King Boss Showdown',
    dayTarget: 4.05,
    maxWindSpeed: 114,
    goalCuts: 1,
    pool: ['cutter'],
    boss: 'raja',
    bossHp: 3,
    escorts: ['cutter'],
  },
  {
    level: 9,
    name: 'Festival of Tukkals',
    subtitle: 'Full Night Lantern Sky',
    dayTarget: 4.35,
    maxWindSpeed: 118,
    goalCuts: 8,
    pool: ['cutter', 'boss', 'drifter', 'cutter'],
  },
  {
    level: 10,
    name: 'Samrat Showdown',
    subtitle: 'Grand Finale',
    dayTarget: 5.0,
    maxWindSpeed: 124,
    goalCuts: 1,
    pool: ['cutter'],
    boss: 'samrat',
    bossHp: 4,
    escorts: ['cutter'],
  },
];

export interface RoyalBossMeta {
  kind: RoyalBossKind;
  title: string;
  warningVoice: string;
  accent: string;
  defaultHp: number;
  points: number;
}

export const ROYAL_BOSS_META: Record<RoyalBossKind, RoyalBossMeta> = {
  yuvraj: {
    kind: 'yuvraj',
    title: 'YUVRAJ PATANG',
    warningVoice: 'Warning! Yuvraj Patang enters the sky!',
    accent: '#38bdf8',
    defaultHp: 2,
    points: 500,
  },
  rani: {
    kind: 'rani',
    title: 'RANI PATANG',
    warningVoice: 'Warning! Rani Patang approaches!',
    accent: '#f472b6',
    defaultHp: 2,
    points: 650,
  },
  raja: {
    kind: 'raja',
    title: 'RAJA PATANG',
    warningVoice: 'Warning! Raja Patang approaches!',
    accent: '#ef4444',
    defaultHp: 3,
    points: 850,
  },
  samrat: {
    kind: 'samrat',
    title: 'SAMRAT PATANG',
    warningVoice: 'Danger! Samrat Patang, the Emperor of the Skies, has arrived!',
    accent: '#fbbf24',
    defaultHp: 4,
    points: 1500,
  },
};

export const BOSS_RUSH_ORDER: readonly RoyalBossKind[] = ['yuvraj', 'rani', 'raja', 'samrat'];

const LOADOUT_KEY = 'kaipoche_loadout_v1';
const SETTINGS_KEY = 'kaipoche_settings_v1';
const ACHIEVEMENTS_KEY = 'kaipoche_achievements_v1';

export function loadLoadout(): LoadoutConfig {
  try {
    const raw = localStorage.getItem(LOADOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LoadoutConfig>;
      const validShape = KITE_SHAPES.some((s) => s.id === parsed.shape);
      const validManjha = MANJHA_THREADS.some((m) => m.id === parsed.manjha);
      return {
        shape: validShape ? parsed.shape! : 'classic',
        manjha: validManjha ? parsed.manjha! : 'saddi',
      };
    }
  } catch {
    // Ignore invalid storage entries.
  }
  return { shape: 'classic', manjha: 'saddi' };
}

export function saveLoadout(loadout: LoadoutConfig): void {
  try {
    localStorage.setItem(LOADOUT_KEY, JSON.stringify(loadout));
  } catch {
    // Ignore storage errors.
  }
}

export function loadSettings(): SettingsConfig {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SettingsConfig>;
      return {
        colorblindStrings: Boolean(parsed.colorblindStrings),
        reducedShake: Boolean(parsed.reducedShake),
        showTelemetry: Boolean(parsed.showTelemetry),
      };
    }
  } catch {
    // Ignore invalid storage entries.
  }
  return { colorblindStrings: false, reducedShake: false, showTelemetry: false };
}

export function saveSettings(settings: SettingsConfig): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors.
  }
}

export function loadUnlockedAchievements(): Set<AchievementId> {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as AchievementId[];
      if (Array.isArray(list)) {
        const valid = new Set(ACHIEVEMENTS.map((a) => a.id));
        return new Set(list.filter((id) => valid.has(id)));
      }
    }
  } catch {
    // Ignore invalid storage entries.
  }
  return new Set();
}

export function saveUnlockedAchievements(ids: Set<AchievementId>): void {
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors.
  }
}

/** Computes a crisp performance Rank Grade (`S`, `A`, `B`, `C`) from run stats. */
export function computeRankGrade(
  score: number,
  kitesCut: number,
  perfectDheels: number,
  bossesDefeated: number,
  isVictory = false
): RankGrade {
  const perf = score * 0.01 + kitesCut * 2.5 + perfectDheels * 6 + bossesDefeated * 18 + (isVictory ? 25 : 0);
  if (perf >= 80) return 'S';
  if (perf >= 48) return 'A';
  if (perf >= 22) return 'B';
  return 'C';
}

export function getShapeMeta(id: KiteShapeId): KiteShapeMeta {
  return KITE_SHAPES.find((s) => s.id === id) ?? KITE_SHAPES[0];
}

export function getManjhaMeta(id: ManjhaId): ManjhaMeta {
  return MANJHA_THREADS.find((m) => m.id === id) ?? MANJHA_THREADS[0];
}

/* ---------- Agaasi Terrace DJ Tracks ---------- */

export interface DJTrackMeta {
  id: DJTrackId;
  label: string;
  shortLabel: string;
  desc: string;
}

export const DJ_TRACKS: readonly DJTrackMeta[] = [
  { id: 'garba', label: 'Garba Dhol', shortLabel: 'Dhol', desc: 'Energetic festival percussion beat' },
  { id: 'bansuri', label: 'Sunset Bansuri', shortLabel: 'Bansuri', desc: 'Chill melodic Indian flute synth' },
  { id: 'sfx', label: 'Minimal SFX Only', shortLabel: 'SFX', desc: 'Pure wind, tension & clash audio' },
];

const DJ_STORAGE_KEY = 'kaipoche_dj_track_v1';
const LEGACY_DHOL_KEY = 'kaipoche_dhol_v1';

/** Loads persisted Terrace DJ track, migrating seamlessly from legacy dhol toggle. */
export function loadDJTrack(): DJTrackId {
  try {
    const saved = localStorage.getItem(DJ_STORAGE_KEY);
    if (saved === 'garba' || saved === 'bansuri' || saved === 'sfx') return saved;
    const legacy = localStorage.getItem(LEGACY_DHOL_KEY);
    if (legacy === 'false') return 'sfx';
  } catch {
    // Ignore storage limits.
  }
  return 'garba';
}

export function saveDJTrack(track: DJTrackId): void {
  try {
    localStorage.setItem(DJ_STORAGE_KEY, track);
  } catch {
    // Ignore storage limits.
  }
}

/* ---------- Uttarayan Codex (Cultural Glossary) ---------- */

export interface CodexEntry {
  term: string;
  tag: string;
  meaning: string;
  gameplay: string;
}

export const CODEX_ENTRIES: readonly CodexEntry[] = [
  {
    term: 'Kheench',
    tag: 'TECHNIQUE · HOLD',
    meaning: 'Pulling the kite string rapidly back through your hands to snap it taut like a bowstring.',
    gameplay: 'Hold Click, Space, or the KHEENCH button to surge speed and turn your string into a glowing blade.',
  },
  {
    term: 'Dheel',
    tag: 'TECHNIQUE · RELEASE',
    meaning: 'Letting the string run slack with the winter breeze so the kite drifts and relieves line strain.',
    gameplay: 'Release to cool tension quickly — releasing between 75%–90% triggers a PERFECT DHEEL speed burst.',
  },
  {
    term: 'Pench',
    tag: 'CLASH · INTERSECTION',
    meaning: 'The breathless mid-air duel when two rivals cross strings and grind manjha against manjha.',
    gameplay: 'Higher active Kheench, tension charge, and relative speed slice straight through your opponent’s line.',
  },
  {
    term: 'Thumka',
    tag: 'TRICK · EVADE',
    meaning: 'A sharp, rhythmic wrist flick that makes a patang corkscrew upward out of danger.',
    gameplay: 'Double-tap Space, Right-Click, or tap THUMKA for a quick upward dodge with brief invulnerability.',
  },
  {
    term: 'Firki',
    tag: 'GEAR · SPOOL',
    meaning: 'The handcrafted wooden spindle held by a rooftop partner who pays out or winds up line at lightning speed.',
    gameplay: 'Press Shift / E (or tap FIRKI) for 4s of partner turbo assist, or catch Golden Firkis for 5s unbreakable string.',
  },
  {
    term: 'Manjha',
    tag: 'GEAR · STRING',
    meaning: 'Cotton thread coated in rice paste and finely crushed glass dust crafted across Bareilly and Gujarat.',
    gameplay: 'Swap Cotton Saddi, Bareilly Manjha, or Neon Night Thread in the Patang Bazaar to tune your style.',
  },
  {
    term: 'Tukkal',
    tag: 'NIGHT · LANTERN',
    meaning: 'Warm glowing paper sky lanterns sent aloft by the hundreds above Ahmedabad after dusk.',
    gameplay: 'In Night skies (Levels 8–10 & Night Endless), fly your string through a Tukkal to ignite 2× Agni Manjha!',
  },
  {
    term: 'Agaasi',
    tag: 'PLACE · ROOFTOP',
    meaning: 'The flat sun-drenched terrace of Gujarati homes where families gather with snacks, music, and speakers.',
    gameplay: 'Spectators line every silhouetted terrace — cheering with sparklers on cuts and ducking when Royal Bosses enter.',
  },
  {
    term: 'Kai Po Che!',
    tag: 'SHOUT · VICTORY',
    meaning: 'The joyful Gujarati cry echoing across Old Ahmedabad’s pols the instant a rival’s string snaps free.',
    gameplay: 'Celebrate every cut with 100ms hitstop, confetti storms, dhol flourishes, and Royal Boss victory shouts.',
  },
];

/* ---------- Deterministic Daily Uttarayan Challenge ---------- */

/** Returns the player's local calendar date key as YYYY-MM-DD. */
export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Deterministic Mulberry32 PRNG seeded from an arbitrary string. */
export function createSeededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DailyChallengePlan {
  dateKey: string;
  bossOrder: RoyalBossKind[];
  startDayProgress: number;
  waveBias: 'windy' | 'aggressive' | 'tukkal';
}

/** Generates a shared daily twist & boss sequence identically for all players on a given date. */
export function generateDailyPlan(dateKey: string): DailyChallengePlan {
  const rng = createSeededRandom(`kaipoche-daily-${dateKey}`);
  const bossOrder: RoyalBossKind[] = ['yuvraj', 'rani', 'raja', 'samrat'];
  // Fisher-Yates shuffle on first 3 bosses; Samrat stays dramatic finale or mid-surge.
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = bossOrder[i];
    bossOrder[i] = bossOrder[j];
    bossOrder[j] = tmp;
  }
  const biases: DailyChallengePlan['waveBias'][] = ['windy', 'aggressive', 'tukkal'];
  const waveBias = biases[Math.floor(rng() * biases.length)];
  const startDayProgress = rng() < 0.35 ? 3.7 : rng() < 0.65 ? 2.4 : 0.4;
  return { dateKey, bossOrder, startDayProgress, waveBias };
}
