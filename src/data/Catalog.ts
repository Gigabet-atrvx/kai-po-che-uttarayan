/**
 * Shared types, game-mode definitions, 10-Level Royal Campaign configuration,
 * Patang Bazaar loadout catalog, Accessibility settings, Achievement definitions,
 * Rank Grade calculator, and localStorage persistence helpers.
 */

import type { KiteKind } from '../entities/Kite.ts';

export type GameMode = 'campaign' | 'endless' | 'bossrush' | 'duel2p' | 'sandbox';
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
