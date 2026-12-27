/**
 * Kite entities (Player & AI rivals) plus airborne bird flocks for
 * Kai Po Che! — Uttarayan Physics Duel.
 */

import {
  type Vec2,
  type VerletNode,
  type WindState,
  clamp,
  computeCatenaryString,
  lerp,
  lerpAngle,
  updateVerletTail,
} from '../engine/Physics.ts';

export type KiteKind = 'player' | 'drifter' | 'cutter' | 'boss' | 'raja';

export type KiteState = 'active' | 'cut';

export interface KitePalette {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  trim: string;
  tailA: string;
  tailB: string;
  outline: string;
  glow: string;
}

export const PLAYER_PALETTE: KitePalette = {
  name: 'Morpankh',
  primary: '#0c7c96',   // Peacock teal — pops crisply over amber sunset
  secondary: '#f5b01e', // Marigold gold
  accent: '#e84855',    // Festive crimson crest
  trim: '#fff5dc',      // Crisp ivory border
  tailA: '#0ea5c6',
  tailB: '#ffbe2e',
  outline: '#fef8ea',
  glow: '#38bdf8',
};

const DRIFTER_PALETTES: KitePalette[] = [
  {
    name: 'Emerald Patang',
    primary: '#168a63',
    secondary: '#fde047',
    accent: '#ffffff',
    trim: '#bbf7d0',
    tailA: '#10b981',
    tailB: '#facc15',
    outline: '#064e3b',
    glow: '#34d399',
  },
  {
    name: 'Jamuni Patang',
    primary: '#6d28d9',
    secondary: '#f97316',
    accent: '#fde68a',
    trim: '#f5d0fe',
    tailA: '#8b5cf6',
    tailB: '#fb923c',
    outline: '#2e1065',
    glow: '#a78bfa',
  },
  {
    name: 'Kesar Patang',
    primary: '#0f766e',
    secondary: '#fb7185',
    accent: '#fef9c3',
    trim: '#ccfbf1',
    tailA: '#14b8a6',
    tailB: '#fda4af',
    outline: '#134e4a',
    glow: '#2dd4bf',
  },
];

const CUTTER_PALETTES: KitePalette[] = [
  {
    name: 'Red-Black Fighter',
    primary: '#c81e3a',
    secondary: '#181422',
    accent: '#fbbf24',
    trim: '#fecdd3',
    tailA: '#ef4444',
    tailB: '#181422',
    outline: '#4c0519',
    glow: '#fb7185',
  },
  {
    name: 'Obsidian Fighter',
    primary: '#991b1b',
    secondary: '#111827',
    accent: '#facc15',
    trim: '#fecaca',
    tailA: '#dc2626',
    tailB: '#111827',
    outline: '#450a0a',
    glow: '#f87171',
  },
];

const BOSS_PALETTE: KitePalette = {
  name: 'Golden Tukkal',
  primary: '#f59e0b',
  secondary: '#312e81',
  accent: '#fef08a',
  trim: '#fffbeb',
  tailA: '#fbbf24',
  tailB: '#fef08a',
  outline: '#78350f',
  glow: '#fde047',
};

const RAJA_PALETTE: KitePalette = {
  name: 'Raja Patang',
  primary: '#991b1b',   // Imperial crimson
  secondary: '#f59e0b', // Sovereign gold
  accent: '#1e1b4b',    // Royal indigo crest
  trim: '#fef08a',      // Gold foil rim
  tailA: '#fbbf24',
  tailB: '#dc2626',
  outline: '#fef08a',
  glow: '#f59e0b',
};

let nextKiteId = 1;

export interface AIControlInput {
  targetX: number;
  targetY: number;
  wantKheench: boolean;
}

export class Kite {
  public readonly id: number;
  public readonly kind: KiteKind;
  public readonly palette: KitePalette;

  public pos: Vec2;
  public vel: Vec2 = { x: 0, y: 0 };
  public anchor: Vec2;
  public size: number;
  public angle = 0;

  /** String polyline sampled from genuine catenary math (anchor -> knot). */
  public stringPoints: Vec2[] = [];
  /** Trailing Verlet snapped manjha fluttering behind a cut kite. */
  public severedStub: VerletNode[] = [];
  public severedStubSegLen = 11;
  /** Recoiling lower string stub still attached to the rooftop flyer after a cut. */
  public anchorRecoilStub: VerletNode[] = [];
  public anchorRecoilSegLen = 10;

  /** Primary Verlet ribbon tail (and secondary forked tail for Boss). */
  public tailNodes: VerletNode[] = [];
  public tailNodesRight: VerletNode[] = [];
  public readonly tailSegLen: number;

  /** Gameplay tension [0..100]. Reaching 100 on player snaps the string. */
  public tension = 0;
  public isKheench = false;
  public clashHeat = 0;
  public state: KiteState = 'active';
  public stunTimer = 0;
  public spawnProtection = 0;
  public telegraphTimer = 0;
  public alpha = 1;

  /** Cut-free tumbling animation state. */
  public cutTimer = 0;
  public cutSpin = 0;
  public cutScale = 1;
  public cutBySelfSnap = false;

  /** Unique phase & AI timers. */
  public readonly phase: number;
  private aiTimer = 0;
  private aiPhase: 'orbit' | 'stalk' | 'windup' | 'strike' | 'retreat' = 'orbit';
  private aiTargetOffset: Vec2 = { x: 0, y: 0 };
  private aiCooldown = 1.4;
  private demoSeed: number;

  /** Cached string tension score bonus for Pench duels. */
  public readonly strengthBonus: number;
  public readonly pointValue: number;
  /** Successful Pench clashes required to cut this kite (Mini-Boss = 2, Raja Patang Finale = 3). */
  public hp = 1;
  public readonly maxHp: number;
  /** True for the Level 4 crowned Golden Tukkal Mini-Boss. */
  public readonly isMiniBoss: boolean;

  /**
   * Constructs a player or AI kite entity with archetype physics, palette,
   * Verlet ribbon tails, and optional HP override for boss encounters.
   */
  constructor(
    kind: KiteKind,
    startPos: Vec2,
    anchor: Vec2,
    waveLevel = 1,
    paletteIndex = 0,
    options?: { hp?: number; isMiniBoss?: boolean }
  ) {
    this.id = nextKiteId++;
    this.kind = kind;
    this.pos = { x: startPos.x, y: startPos.y };
    this.anchor = { x: anchor.x, y: anchor.y };
    this.phase = Math.random() * Math.PI * 2;
    this.demoSeed = Math.random() * 100;
    this.isMiniBoss = Boolean(options?.isMiniBoss);

    if (kind === 'player') {
      this.palette = PLAYER_PALETTE;
      this.size = 33;
      this.strengthBonus = 10;
      this.pointValue = 0;
      this.tailSegLen = 8.5;
      this.hp = 1;
      this.maxHp = 1;
    } else if (kind === 'raja') {
      this.palette = RAJA_PALETTE;
      this.size = 54;
      this.strengthBonus = 26 + Math.min(20, waveLevel * 2);
      this.pointValue = 750;
      this.tailSegLen = 11.5;
      this.spawnProtection = 2.4;
      const royalHp = options?.hp ?? 2;
      this.hp = royalHp;
      this.maxHp = royalHp;
    } else if (kind === 'boss') {
      this.palette = BOSS_PALETTE;
      this.size = this.isMiniBoss ? 49 : 44;
      this.strengthBonus = (this.isMiniBoss ? 25 : 22) + Math.min(16, waveLevel * 1.8);
      this.pointValue = this.isMiniBoss ? 450 : 300;
      this.tailSegLen = this.isMiniBoss ? 11.0 : 10.5;
      this.spawnProtection = 2.1;
      const bossHp = options?.hp ?? 1;
      this.hp = bossHp;
      this.maxHp = bossHp;
    } else if (kind === 'cutter') {
      this.palette = CUTTER_PALETTES[paletteIndex % CUTTER_PALETTES.length];
      this.size = 31;
      this.strengthBonus = 6 + Math.min(16, waveLevel * 1.6);
      this.pointValue = 150;
      this.tailSegLen = 8.0;
      this.spawnProtection = 2.1;
      this.hp = 1;
      this.maxHp = 1;
    } else {
      this.palette = DRIFTER_PALETTES[paletteIndex % DRIFTER_PALETTES.length];
      this.size = 28;
      this.strengthBonus = -4 + Math.min(10, waveLevel * 1.1);
      this.pointValue = 100;
      this.tailSegLen = 7.5;
      this.spawnProtection = 2.2;
      this.hp = 1;
      this.maxHp = 1;
    }

    this.aiTimer = 1.0 + Math.random() * 1.4;
    this.aiTargetOffset = {
      x: (Math.random() - 0.5) * 200,
      y: (Math.random() - 0.5) * 90,
    };

    const tailCount = kind === 'raja' ? 16 : kind === 'boss' ? 14 : 10;
    this.initTail(this.tailNodes, tailCount, this.tailSegLen);
    if (kind === 'boss' || kind === 'raja') {
      this.initTail(this.tailNodesRight, tailCount, this.tailSegLen);
    }
  }

  private initTail(nodes: VerletNode[], count: number, segLen: number): void {
    nodes.length = 0;
    const base = this.getTailRoot();
    for (let i = 0; i < count; i++) {
      const y = base.y + i * segLen;
      nodes.push({ x: base.x, y, oldX: base.x, oldY: y });
    }
  }

  /** World-space knot/bridle point where the manjha attaches to the kite. */
  public getStringKnot(): Vec2 {
    const sin = Math.sin(this.angle);
    const cos = Math.cos(this.angle);
    const localY = this.size * 0.14;
    return {
      x: this.pos.x - sin * localY,
      y: this.pos.y + cos * localY,
    };
  }

  /** World-space bottom tip where the paper tail attaches. */
  public getTailRoot(): Vec2 {
    const sin = Math.sin(this.angle);
    const cos = Math.cos(this.angle);
    const localY = this.size * 0.96;
    return {
      x: this.pos.x - sin * localY,
      y: this.pos.y + cos * localY,
    };
  }

  /** Collision radius for bird flock impacts. */
  public getHitRadius(): number {
    return this.size * 0.72;
  }

  /** Converts this kite from active duel into tumbling cut-free flight with real trailing snapped manjha. */
  public cutFree(wind: WindState, selfSnap = false, cutOrigin?: Vec2, cutSegIndex?: number): void {
    if (this.state === 'cut') return;
    this.state = 'cut';
    this.isKheench = false;
    this.cutBySelfSnap = selfSnap;
    this.cutTimer = 0;
    this.cutScale = 1;
    const windDir = wind.vector.x >= 0 ? 1 : -1;
    this.cutSpin = windDir * (3.8 + Math.random() * 2.8);
    // Dramatic initial snap kick upward & downwind like a kite suddenly losing tether tension.
    this.vel.x += wind.vector.x * 1.15 + windDir * (45 + Math.random() * 65);
    this.vel.y -= 110 + Math.random() * 70;

    const knot = this.getStringKnot();
    const pts = this.stringPoints;

    // 1. Upper snapped string trailing behind the cut kite, seeded directly along its live curve.
    this.severedStub = [];
    if (pts.length >= 4) {
      const splitIdx = clamp(
        cutSegIndex ?? Math.floor(pts.length * 0.42),
        1,
        pts.length - 2
      );
      // Sample from kite knot (end of polyline) back toward the snap point.
      const upperPoints: Vec2[] = [];
      for (let i = pts.length - 1; i >= splitIdx; i--) {
        upperPoints.push({ x: pts[i].x, y: pts[i].y });
      }
      if (cutOrigin) {
        upperPoints.push({ x: cutOrigin.x, y: cutOrigin.y });
      }

      // Limit node count while preserving long expressive trailing string length (up to ~240px).
      const maxNodes = 16;
      const step = Math.max(1, (upperPoints.length - 1) / (maxNodes - 1));
      let totalLen = 0;
      for (let i = 0; i < Math.min(maxNodes, upperPoints.length); i++) {
        const idx = Math.min(upperPoints.length - 1, Math.round(i * step));
        const p = upperPoints[idx];
        const recoil = i / Math.max(1, maxNodes - 1);
        this.severedStub.push({
          x: p.x,
          y: p.y,
          oldX: p.x - wind.vector.x * 0.015 * recoil,
          oldY: p.y + 1.5 * recoil,
        });
        if (i > 0) {
          const prev = this.severedStub[i - 1];
          totalLen += Math.hypot(p.x - prev.x, p.y - prev.y);
        }
      }
      const segs = Math.max(1, this.severedStub.length - 1);
      this.severedStubSegLen = clamp(totalLen / segs, 9, 17);

      // 2. Lower snapped stub recoiling gracefully down toward the rooftop flyer!
      this.anchorRecoilStub = [];
      const lowerPoints: Vec2[] = [];
      for (let i = 0; i <= Math.min(splitIdx, pts.length - 1); i++) {
        lowerPoints.push({ x: pts[i].x, y: pts[i].y });
      }
      if (cutOrigin && lowerPoints.length > 0) {
        lowerPoints.push({ x: cutOrigin.x, y: cutOrigin.y });
      }
      if (lowerPoints.length >= 2) {
        const maxLower = 10;
        const lStep = Math.max(1, (lowerPoints.length - 1) / (maxLower - 1));
        let lowerLen = 0;
        for (let i = 0; i < Math.min(maxLower, lowerPoints.length); i++) {
          const idx = Math.min(lowerPoints.length - 1, Math.round(i * lStep));
          const p = lowerPoints[idx];
          const whip = i / Math.max(1, maxLower - 1);
          this.anchorRecoilStub.push({
            x: p.x,
            y: p.y,
            oldX: p.x + windDir * 2.2 * whip,
            oldY: p.y - 4.2 * whip,
          });
          if (i > 0) {
            const prev = this.anchorRecoilStub[i - 1];
            lowerLen += Math.hypot(p.x - prev.x, p.y - prev.y);
          }
        }
        this.anchorRecoilSegLen = clamp(lowerLen / Math.max(1, this.anchorRecoilStub.length - 1), 8, 16);
      }
    } else {
      const stubLen = 14;
      const dx = cutOrigin ? (cutOrigin.x - knot.x) / stubLen : -windDir * 7;
      const dy = cutOrigin ? (cutOrigin.y - knot.y) / stubLen : 10;
      for (let i = 0; i < stubLen; i++) {
        const px = knot.x + dx * i;
        const py = knot.y + dy * i;
        this.severedStub.push({ x: px, y: py, oldX: px, oldY: py });
      }
      this.severedStubSegLen = 12;
    }

    this.stringPoints = [];
  }

  /** Stuns the kite briefly after colliding with a bird flock. */
  public applyStun(duration = 1.05): void {
    if (this.state !== 'active') return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.isKheench = false;
    this.tension = Math.max(0, this.tension - 18);
    this.vel.x *= 0.25;
    this.vel.y += 45;
  }

  /** Updates player or rival physics given target steering, Kheench hold & optional power-up buffs. */
  public update(
    dt: number,
    time: number,
    width: number,
    height: number,
    rooftopY: number,
    wind: WindState,
    targetX: number,
    targetY: number,
    wantKheench: boolean,
    buffs?: { unbreakable?: boolean; speedBoost?: number }
  ): { snappedFromTension: boolean } {
    this.clashHeat = Math.max(0, this.clashHeat - dt * 4.5);
    this.spawnProtection = Math.max(0, this.spawnProtection - dt);

    if (this.state === 'cut') {
      this.cutTimer += dt;
      // Realistic tumbling patang aerodynamics: alternating roll surges, sideways leaf-slip & wind carry.
      const flutter = Math.sin(this.cutTimer * 5.2 + this.phase);
      const liftPulse = Math.cos(this.cutTimer * 3.7 + this.phase * 1.4);
      const targetVx = wind.vector.x * 2.35 + flutter * 92;
      const targetVy = wind.vector.y * 0.82 + 26 + liftPulse * 88;
      this.vel.x = lerp(this.vel.x, targetVx, 1 - Math.exp(-dt * 1.65));
      this.vel.y = lerp(this.vel.y, targetVy, 1 - Math.exp(-dt * 1.35));
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;

      // Dynamic tumble rate surges each time the kite stalls broadside into the breeze.
      const spinSurge = 0.62 + 0.68 * Math.abs(Math.sin(this.cutTimer * 2.9 + this.phase));
      this.angle += this.cutSpin * spinSurge * dt;

      // Subtle perspective drift as the loose kite sails deeper into the Ahmedabad skyline.
      this.cutScale = lerp(1.0, 0.68, clamp(this.cutTimer / 3.8, 0, 1));
      this.alpha = clamp(1 - Math.max(0, this.cutTimer - 2.2) * 0.56, 0, 1);

      const tailRoot = this.getTailRoot();
      updateVerletTail(this.tailNodes, tailRoot.x, tailRoot.y, this.tailSegLen, wind.vector, this.vel, dt, time, this.phase, true);
      if (this.tailNodesRight.length > 0) {
        updateVerletTail(this.tailNodesRight, tailRoot.x + 4, tailRoot.y, this.tailSegLen, wind.vector, this.vel, dt, time, this.phase + 1.4, true);
      }
      if (this.severedStub.length > 0) {
        const knot = this.getStringKnot();
        updateVerletTail(this.severedStub, knot.x, knot.y, this.severedStubSegLen, wind.vector, this.vel, dt, time, this.phase + 2.3, true);
      }
      if (this.anchorRecoilStub.length > 0) {
        updateVerletTail(
          this.anchorRecoilStub,
          this.anchor.x,
          this.anchor.y,
          this.anchorRecoilSegLen,
          wind.vector,
          { x: 0, y: 120 },
          dt,
          time,
          this.phase + 0.9,
          true
        );
      }
      return { snappedFromTension: false };
    }

    // Active flight
    let snappedFromTension = false;
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.isKheench = false;
    } else {
      this.isKheench = wantKheench;
    }

    // Update Tension Meter (Golden Firki keeps player tension frozen at 0% & unbreakable!)
    const isUnbreakable = Boolean(buffs?.unbreakable && this.kind === 'player');
    if (isUnbreakable) {
      this.tension = 0;
    } else if (this.isKheench) {
      // Climbing rate accelerates slightly above 75% to create suspense.
      const baseRate = this.kind === 'player' ? 30 : this.kind === 'boss' ? 18 : 23;
      const overheatBonus = this.tension > 75 ? (this.tension - 75) * 0.45 : 0;
      // Pulling hard into strong wind builds extra tension.
      const windPush =
        ((wind.vector.x * (targetX - this.pos.x) + wind.vector.y * (targetY - this.pos.y)) < 0 ? 1.12 : 0.94);
      this.tension = Math.min(100, this.tension + (baseRate + overheatBonus) * windPush * dt);

      if (this.tension >= 100) {
        if (this.kind === 'player') {
          snappedFromTension = true;
        } else {
          // AI kites panic-release before snapping themselves.
          this.tension = 88;
          this.isKheench = false;
          this.aiCooldown = 1.6;
          this.aiPhase = 'retreat';
        }
      }
    } else {
      // Dheel cools down faster when drifting with the wind!
      const coolBase = this.kind === 'player' ? 40 : 30;
      const alignDot = this.vel.x * wind.vector.x + this.vel.y * wind.vector.y;
      const downwindBonus = alignDot > 150 ? 1.25 : 1.0;
      this.tension = Math.max(0, this.tension - coolBase * downwindBonus * dt);
    }

    // Compute aerodynamic steering acceleration.
    const dx = targetX - this.pos.x;
    const dy = targetY - this.pos.y;
    const dist = Math.hypot(dx, dy);

    const isStunned = this.stunTimer > 0;
    const speedMult = buffs?.speedBoost ?? 1;
    const baseMaxSpeed =
      (this.kind === 'player'
        ? (this.isKheench ? 455 : 295)
        : this.kind === 'raja'
          ? (this.isKheench ? 368 : 228)
          : this.kind === 'boss'
            ? (this.isKheench ? 350 : 215)
            : this.kind === 'cutter'
              ? (this.isKheench ? 320 : 195)
              : (this.isKheench ? 265 : 175)) * speedMult;

    const desiredSpeed = Math.min(baseMaxSpeed, dist * (this.isKheench ? 6.2 : 4.2));
    let desiredVx = dist > 1 ? (dx / dist) * desiredSpeed : 0;
    let desiredVy = dist > 1 ? (dy / dist) * desiredSpeed : 0;

    // Wind exerts stronger drift during Dheel, subtler force during Kheench.
    const windInfluence = isStunned ? 0.95 : this.isKheench ? 0.24 : 0.62;
    desiredVx += wind.vector.x * windInfluence;
    desiredVy += wind.vector.y * windInfluence;

    if (isStunned) {
      // Wobble gently during bird stun.
      desiredVx = Math.sin(time * 18 + this.phase) * 95 + wind.vector.x * 0.85;
      desiredVy = Math.cos(time * 15 + this.phase) * 65 + 45;
    }

    // Responsiveness & damping
    const accelRate = isStunned ? 3.5 : this.isKheench ? 11.5 : 6.4;
    const blend = 1 - Math.exp(-dt * accelRate);
    this.vel.x = lerp(this.vel.x, desiredVx, blend);
    this.vel.y = lerp(this.vel.y, desiredVy, blend);

    // Subtle lift bobbing when idling
    this.pos.x += this.vel.x * dt;
    this.pos.y += (this.vel.y + Math.sin(time * 2.6 + this.phase) * (this.isKheench ? 4 : 13)) * dt;

    // Keep active kites cleanly inside visible sky arena.
    const marginX = 44;
    const minY = 58;
    const maxY = Math.max(minY + 120, rooftopY - 96);
    if (this.pos.x < marginX) {
      this.pos.x = marginX;
      this.vel.x = Math.max(0, this.vel.x);
    } else if (this.pos.x > width - marginX) {
      this.pos.x = width - marginX;
      this.vel.x = Math.min(0, this.vel.x);
    }
    if (this.pos.y < minY) {
      this.pos.y = minY;
      this.vel.y = Math.max(0, this.vel.y);
    } else if (this.pos.y > maxY) {
      this.pos.y = maxY;
      this.vel.y = Math.min(0, this.vel.y);
    }

    // Keep slight visual separation off anchor directly below.
    if (height > 0 && this.anchor.y > height) {
      this.anchor.y = height - 42;
    }

    // Banking tilt reflects horizontal velocity + wind pressure.
    const targetTilt = isStunned
      ? Math.sin(time * 24 + this.phase) * 0.65
      : clamp(this.vel.x * 0.00145 + wind.vector.x * 0.0012, -0.58, 0.58);
    this.angle = lerpAngle(this.angle, targetTilt, 1 - Math.exp(-dt * 9.5));

    // Update unified catenary string curve (used by renderer & Pench math).
    const knot = this.getStringKnot();
    computeCatenaryString(
      this.stringPoints,
      this.anchor,
      knot,
      this.tension / 100,
      this.isKheench,
      wind.vector,
      time + this.phase,
      16
    );

    // Update Verlet ribbon tail(s).
    const tailRoot = this.getTailRoot();
    updateVerletTail(
      this.tailNodes,
      tailRoot.x,
      tailRoot.y,
      this.tailSegLen,
      wind.vector,
      this.vel,
      dt,
      time,
      this.phase,
      false
    );
    if (this.tailNodesRight.length > 0) {
      const cos = Math.cos(this.angle);
      const sin = Math.sin(this.angle);
      updateVerletTail(
        this.tailNodesRight,
        tailRoot.x + cos * 8,
        tailRoot.y + sin * 8,
        this.tailSegLen,
        wind.vector,
        this.vel,
        dt,
        time,
        this.phase + 1.5,
        false
      );
    }

    return { snappedFromTension };
  }

  /** Computes intelligent steering + Kheench decisions for rival kites. */
  public computeRivalAI(
    dt: number,
    time: number,
    width: number,
    rooftopY: number,
    player: Kite,
    waveLevel: number
  ): AIControlInput {
    this.aiTimer -= dt;
    this.aiCooldown = Math.max(0, this.aiCooldown - dt);
    this.telegraphTimer = Math.max(0, this.telegraphTimer - dt);

    const skyTop = 82;
    const skyBottom = Math.max(skyTop + 140, rooftopY - 125);
    const midY = (skyTop + skyBottom) * 0.5;

    // Gentle spawn glide into arena during spawnProtection.
    if (this.spawnProtection > 0.7) {
      const destX = this.pos.x < width * 0.5 ? width * 0.28 : width * 0.72;
      const destY = clamp(midY + Math.sin(time + this.phase) * 70, skyTop, skyBottom);
      return { targetX: destX, targetY: destY, wantKheench: false };
    }

    // Drifter AI: weaves smoothly, dodges active Kheench charges, occasional quick snips.
    if (this.kind === 'drifter') {
      const distToPlayer = Math.hypot(player.pos.x - this.pos.x, player.pos.y - this.pos.y);
      const panicDodge = player.state === 'active' && player.isKheench && distToPlayer < 210 && this.tension < 65;

      if (this.aiTimer <= 0) {
        this.aiTimer = 2.0 + Math.random() * 1.8;
        this.aiTargetOffset = {
          x: width * (0.16 + Math.random() * 0.68),
          y: skyTop + Math.random() * (skyBottom - skyTop) * 0.85,
        };
      }

      if (panicDodge) {
        const awayX = this.pos.x >= player.pos.x ? 1 : -1;
        return {
          targetX: clamp(this.pos.x + awayX * 220, 75, width - 75),
          targetY: clamp(this.pos.y - 60, skyTop, skyBottom),
          wantKheench: this.aiCooldown <= 0 && Math.random() < 0.35,
        };
      }

      // Gentle opportunistic Kheench if player drifts close in Dheel
      const opportunistic =
        player.state === 'active' &&
        !player.isKheench &&
        distToPlayer < 165 &&
        this.tension < 48 &&
        waveLevel >= 2;

      return {
        targetX: clamp(this.aiTargetOffset.x + Math.sin(time * 0.9 + this.phase) * 90, 75, width - 75),
        targetY: clamp(this.aiTargetOffset.y + Math.cos(time * 1.15 + this.phase) * 55, skyTop, skyBottom),
        wantKheench: opportunistic,
      };
    }

    // Fighter, Golden Tukkal & Raja Patang AI: orbit -> stalk -> windup telegraph -> Kheench strike -> retreat.
    const isRoyal = this.kind === 'boss' || this.kind === 'raja';
    const aggressionMult = this.kind === 'raja' ? 1.38 : this.kind === 'boss' ? 1.28 : clamp(0.88 + waveLevel * 0.06, 0.88, 1.32);
    const maxTensionBeforeCool = this.kind === 'raja' ? 82 : this.kind === 'boss' ? 78 : 70;

    if (this.tension > maxTensionBeforeCool) {
      this.aiPhase = 'retreat';
      this.aiTimer = 1.6;
      this.aiCooldown = 1.5;
    }

    if (this.aiPhase === 'orbit' && this.aiTimer <= 0 && this.aiCooldown <= 0) {
      this.aiPhase = 'stalk';
      this.aiTimer = 1.5 + Math.random() * 0.9;
    } else if (this.aiPhase === 'stalk' && this.aiTimer <= 0) {
      this.aiPhase = 'windup';
      this.aiTimer = isRoyal ? 0.5 : 0.65;
      this.telegraphTimer = this.aiTimer;
    } else if (this.aiPhase === 'windup' && this.aiTimer <= 0) {
      this.aiPhase = 'strike';
      this.aiTimer = (isRoyal ? 1.38 : 1.05) * aggressionMult;
    } else if (this.aiPhase === 'strike' && this.aiTimer <= 0) {
      this.aiPhase = 'retreat';
      this.aiTimer = 1.25 + Math.random() * 0.7;
      this.aiCooldown = this.kind === 'raja' ? 1.0 : this.kind === 'boss' ? 1.15 : 1.85;
    } else if (this.aiPhase === 'retreat' && this.aiTimer <= 0) {
      this.aiPhase = 'orbit';
      this.aiTimer = 0.8 + Math.random() * 0.9;
    }

    // Pick a point near the midpoint of player's string to set up real Pench cuts!
    const playerMidX = (player.anchor.x + player.pos.x) * 0.5;
    const playerMidY = clamp((player.anchor.y + player.pos.y) * 0.5, skyTop + 30, skyBottom);
    const sideSign = this.pos.x >= player.pos.x ? -1 : 1;

    switch (this.aiPhase) {
      case 'orbit':
        return {
          targetX: clamp(width * 0.5 + Math.sin(time * 0.7 + this.phase) * width * 0.34, 80, width - 80),
          targetY: clamp(skyTop + 65 + Math.cos(time * 0.95 + this.phase) * 75, skyTop, skyBottom),
          wantKheench: false,
        };
      case 'stalk': {
        // Position opposite player's kite preparing to slice across.
        const setupX = clamp(player.pos.x - sideSign * 165, 85, width - 85);
        const setupY = clamp(player.pos.y - 55, skyTop, skyBottom - 20);
        return { targetX: setupX, targetY: setupY, wantKheench: false };
      }
      case 'windup': {
        // Slight hover rise while string telegraphs bright amber warning glow!
        this.telegraphTimer = Math.max(this.telegraphTimer, 0.12);
        return {
          targetX: clamp(this.pos.x - sideSign * 24, 85, width - 85),
          targetY: clamp(this.pos.y - 28, skyTop, skyBottom),
          wantKheench: false,
        };
      }
      case 'strike': {
        // Slash cleanly across the player's string or kite path.
        const strikeX = clamp(playerMidX + sideSign * 175, 75, width - 75);
        const strikeY = clamp(playerMidY + (isRoyal ? Math.sin(time * 6) * 45 : 10), skyTop, skyBottom);
        return { targetX: strikeX, targetY: strikeY, wantKheench: true };
      }
      case 'retreat': {
        const safeX = this.pos.x < width * 0.5 ? width * 0.2 : width * 0.8;
        return {
          targetX: clamp(safeX + Math.sin(time * 1.4 + this.phase) * 60, 75, width - 75),
          targetY: clamp(skyTop + 70 + Math.cos(time + this.phase) * 60, skyTop, skyBottom),
          wantKheench: false,
        };
      }
    }
  }

  /** Autonomous figure-8 graceful flying for Title Screen animated backdrop. */
  public computeDemoAI(time: number, width: number, rooftopY: number): AIControlInput {
    const skyTop = 80;
    const skyBottom = Math.max(skyTop + 140, rooftopY - 140);
    const centerX = width * (0.2 + ((this.demoSeed * 0.037) % 0.6));
    const rx = Math.min(210, width * 0.22);
    const ry = Math.min(115, (skyBottom - skyTop) * 0.34);

    const tx = centerX + Math.sin(time * 0.58 + this.phase) * rx;
    const ty = (skyTop + skyBottom) * 0.44 + Math.sin(time * 1.16 + this.phase * 1.3) * ry;
    const burst = Math.sin(time * 0.9 + this.phase * 2.1) > 0.68;

    return {
      targetX: clamp(tx, 65, width - 65),
      targetY: clamp(ty, skyTop, skyBottom),
      wantKheench: burst,
    };
  }
}

export interface Bird {
  offsetX: number;
  offsetY: number;
  flapPhase: number;
  size: number;
}

export class BirdFlock {
  public x: number;
  public y: number;
  public readonly vx: number;
  public readonly vy: number;
  public readonly birds: Bird[] = [];
  public readonly radius: number;
  public active = true;
  public hitCooldown = 0;

  constructor(width: number, rooftopY: number) {
    const fromLeft = Math.random() < 0.5;
    this.x = fromLeft ? -110 : width + 110;
    const minY = 95;
    const maxY = Math.max(minY + 110, rooftopY - 180);
    this.y = minY + Math.random() * (maxY - minY);

    const speed = 115 + Math.random() * 55;
    this.vx = fromLeft ? speed : -speed;
    this.vy = (Math.random() - 0.5) * 24;

    const count = 5 + Math.floor(Math.random() * 4);
    this.radius = 44;
    for (let i = 0; i < count; i++) {
      // Classic V / loose festival pigeon formation
      const rank = Math.floor((i + 1) / 2);
      const side = i % 2 === 0 ? 1 : -1;
      const spreadX = (fromLeft ? -1 : 1) * rank * (18 + Math.random() * 10);
      const spreadY = i === 0 ? 0 : side * rank * (13 + Math.random() * 7);
      this.birds.push({
        offsetX: spreadX,
        offsetY: spreadY,
        flapPhase: Math.random() * Math.PI * 2,
        size: 8.5 + Math.random() * 3.5,
      });
    }
  }

  public update(dt: number, width: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt + Math.sin(this.x * 0.015) * 14 * dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    for (const bird of this.birds) {
      bird.flapPhase += dt * 13.5;
    }

    if (this.x < -220 || this.x > width + 220) {
      this.active = false;
    }
  }

  /** Checks if a circle (kite) intersects any bird in the flock. */
  public checkHit(pos: Vec2, hitRadius: number): Vec2 | null {
    if (this.hitCooldown > 0) return null;
    for (const bird of this.birds) {
      const bx = this.x + bird.offsetX;
      const by = this.y + bird.offsetY;
      const d = Math.hypot(pos.x - bx, pos.y - by);
      if (d < hitRadius + bird.size * 1.15) {
        this.hitCooldown = 0.55;
        return { x: bx, y: by };
      }
    }
    return null;
  }
}

export type PowerUpType = 'firki' | 'gust';

/** Drifting collectible festival power-ups borne across the sky by Uttarayan winds. */
export class PowerUp {
  public readonly type: PowerUpType;
  public x: number;
  public y: number;
  public readonly radius = 22;
  public readonly phase: number;
  private readonly driftSpeedX: number;
  private readonly baseY: number;
  public age = 0;
  public active = true;

  constructor(type: PowerUpType, width: number, rooftopY: number, wind: WindState) {
    this.type = type;
    const fromLeft = wind.vector.x >= 0 ? true : false;
    this.x = fromLeft ? -48 : width + 48;
    const minY = 110;
    const maxY = Math.max(minY + 120, rooftopY - 175);
    this.baseY = minY + Math.random() * (maxY - minY);
    this.y = this.baseY;
    this.phase = Math.random() * Math.PI * 2;
    this.driftSpeedX = (fromLeft ? 1 : -1) * (58 + Math.random() * 26);
  }

  public update(dt: number, width: number, rooftopY: number, wind: WindState): void {
    this.age += dt;
    this.x += (this.driftSpeedX + wind.vector.x * 0.45) * dt;
    this.y = clamp(
      this.baseY + Math.sin(this.age * 2.1 + this.phase) * 34 + wind.vector.y * 0.12,
      86,
      Math.max(120, rooftopY - 135)
    );

    if (this.x < -120 || this.x > width + 120 || this.age > 24) {
      this.active = false;
    }
  }

  public checkCollect(pos: Vec2, hitRadius: number): boolean {
    if (!this.active) return false;
    const d = Math.hypot(pos.x - this.x, pos.y - this.y);
    return d < this.radius + hitRadius + 14;
  }
}
