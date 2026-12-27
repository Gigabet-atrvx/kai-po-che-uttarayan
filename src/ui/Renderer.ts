/**
 * High-craft 2D Canvas renderer for Kai Po Che! — Uttarayan Physics Duel.
 * Draws the layered Ahmedabad golden-hour sunset, parallax clouds, distant festival kites,
 * Old-City domes/terraces/agaasi rooftops, fairy string lights, rooftop kite flyers,
 * glowing catenary manjha strings, detailed Indian fighter kites (patang) with
 * Verlet ribbon tails, bird flocks, and diegetic visual feedback.
 */

import { type Vec2, type VerletNode, type WindState, clamp, lerp } from '../engine/Physics.ts';
import type { ManjhaId } from '../data/Catalog.ts';
import type { BirdFlock, Kite, MiniEventPickup, PowerUp, ThermalUpdraft } from '../entities/Kite.ts';
import type { ParticleSystem } from '../entities/ParticleSystem.ts';

interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  layer: 0 | 1;
  speedScale: number;
  puffs: { ox: number; oy: number; r: number }[];
}

interface DistantKite {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  depth: 0 | 1;
  color: string;
}

interface Building {
  x: number;
  w: number;
  h: number;
  type: 'flat' | 'dome' | 'minaret' | 'tank' | 'stair' | 'arch';
  windows: { rx: number; ry: number; lit: boolean; warm: string }[];
}

interface StringLight {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sag: number;
  bulbs: number;
  phase: number;
}

export interface RenderState {
  width: number;
  height: number;
  rooftopY: number;
  time: number;
  /** Continuous time-of-day stage: 0 Dawn, 1 Midday, 2 Afternoon, 3 Sunset, 4 Night, 5 Starry Finale. */
  dayProgress: number;
  bossWarningTimer: number;
  wind: WindState;
  player: Kite | null;
  player2: Kite | null;
  rivals: Kite[];
  cutKites: Kite[];
  birds: BirdFlock[];
  powerUps: PowerUp[];
  thermals: ThermalUpdraft[];
  eventPickups: MiniEventPickup[];
  unbreakableActive: boolean;
  windBoostActive: boolean;
  firkiAssistActive: boolean;
  agniActive: boolean;
  thumkaActive: boolean;
  dholFeverActive: boolean;
  playerManjha: ManjhaId;
  colorblindStrings: boolean;
  crowdCheerTimer: number;
  crowdDuckTimer: number;
  telemetryText: string[] | null;
  particles: ParticleSystem;
  shakeX: number;
  shakeY: number;
  cameraZoom: number;
  activeClashes: { point: Vec2; winning: boolean; intensity: number }[];
  pointerPos: Vec2 | null;
  showReticle: boolean;
  isPlaying: boolean;
  isMenu: boolean;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const c = clamp(t, 0, 1);
  const r = Math.round(lerp(a[0], b[0], c));
  const g = Math.round(lerp(a[1], b[1], c));
  const bl = Math.round(lerp(a[2], b[2], c));
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Smoothly interpolates across 5 Time-of-Day RGB keyframes mapped over [0..5]. */
function mixTimeColor(
  keys: readonly [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number]?,
  ],
  dayProgress: number
): string {
  // Normalize [0..5] across the 5 stops smoothly.
  const scaled = clamp(dayProgress / 5, 0, 1) * 4;
  if (scaled < 1) return mixRgb(keys[0], keys[1], scaled);
  if (scaled < 2) return mixRgb(keys[1], keys[2], scaled - 1);
  if (scaled < 3) return mixRgb(keys[2], keys[3], scaled - 2);
  return mixRgb(keys[3], keys[4] ?? keys[3], scaled - 3);
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Renderer {
  private width = 1280;
  private height = 720;
  private rooftopY = 640;

  private clouds: Cloud[] = [];
  private distantKites: DistantKite[] = [];
  private farSkyline: Building[] = [];
  private midSkyline: Building[] = [];
  private foregroundRoofs: Building[] = [];
  private stringLights: StringLight[] = [];
  private stars: { x: number; y: number; r: number; phase: number }[] = [];

  public resize(width: number, height: number, rooftopY: number): void {
    this.width = width;
    this.height = height;
    this.rooftopY = rooftopY;
    this.buildSceneGeometry();
  }

  private buildSceneGeometry(): void {
    const rand = seededRand(20260114); // Makar Sankranti seed!
    const w = this.width;
    const h = this.height;
    const ry = this.rooftopY;

    // 1. Stars (emerge softly during high waves / dusk)
    this.stars = [];
    for (let i = 0; i < 42; i++) {
      this.stars.push({
        x: rand() * w,
        y: rand() * (ry * 0.52),
        r: 0.7 + rand() * 1.4,
        phase: rand() * Math.PI * 2,
      });
    }

    // 2. Parallax sunlit clouds
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      const layer: 0 | 1 = i < 5 ? 0 : 1;
      const cw = (layer === 0 ? 150 : 210) + rand() * 140;
      const ch = layer === 0 ? 34 : 46;
      const puffCount = 4 + Math.floor(rand() * 3);
      const puffs: { ox: number; oy: number; r: number }[] = [];
      for (let p = 0; p < puffCount; p++) {
        const t = p / (puffCount - 1) - 0.5;
        puffs.push({
          ox: t * cw * 0.85,
          oy: (Math.abs(t) * 14) - rand() * 10,
          r: ch * (0.55 + (1 - Math.abs(t) * 1.3) * 0.45 + rand() * 0.16),
        });
      }
      this.clouds.push({
        x: rand() * (w + 300) - 150,
        y: (layer === 0 ? 0.14 : 0.30) * h + rand() * (h * 0.22),
        w: cw,
        h: ch,
        layer,
        speedScale: layer === 0 ? 0.14 : 0.27,
        puffs,
      });
    }

    // 3. Distant festival kites filling Ahmedabad's horizon
    const distantPalette = [
      'rgba(108, 39, 68, 0.48)',
      'rgba(130, 56, 46, 0.44)',
      'rgba(71, 41, 84, 0.46)',
      'rgba(164, 79, 52, 0.40)',
      'rgba(58, 71, 98, 0.45)',
    ];
    this.distantKites = [];
    const dkCount = Math.max(18, Math.floor(w / 52));
    for (let i = 0; i < dkCount; i++) {
      const depth: 0 | 1 = rand() < 0.6 ? 0 : 1;
      this.distantKites.push({
        x: rand() * w,
        y: 0.12 * h + rand() * (ry * 0.62 - 0.12 * h),
        size: depth === 0 ? 4.5 + rand() * 3.5 : 8 + rand() * 5,
        phase: rand() * Math.PI * 2,
        speed: depth === 0 ? 0.25 + rand() * 0.2 : 0.45 + rand() * 0.3,
        depth,
        color: distantPalette[Math.floor(rand() * distantPalette.length)],
      });
    }

    // 4. Far Ahmedabad heritage skyline (domes, minarets, subtle horizon blocks)
    this.farSkyline = [];
    let fx = -20;
    while (fx < w + 60) {
      const bw = 42 + rand() * 68;
      const bh = 58 + rand() * 92;
      const roll = rand();
      const type: Building['type'] =
        roll < 0.12 ? 'dome' : roll < 0.19 ? 'minaret' : roll < 0.30 ? 'arch' : 'flat';
      this.farSkyline.push({ x: fx, w: type === 'minaret' ? 20 + rand() * 10 : bw, h: type === 'minaret' ? bh + 44 : bh, type, windows: [] });
      fx += (type === 'minaret' ? 24 : bw) - 6 + rand() * 12;
    }

    // 5. Midground Pol rooftops & glowing warm apartment windows
    this.midSkyline = [];
    let mx = -18;
    const warmColors = ['#ffd97d', '#ffb347', '#ffe8a3', '#f4a261'];
    while (mx < w + 40) {
      const bw = 56 + rand() * 88;
      const bh = 42 + rand() * 76;
      const type: Building['type'] = rand() < 0.2 ? 'stair' : rand() < 0.36 ? 'tank' : 'flat';
      const windows: Building['windows'] = [];
      const cols = Math.floor(bw / 16);
      const rows = Math.floor(bh / 22);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rand() < 0.42) {
            windows.push({
              rx: 9 + c * 15 + (rand() - 0.5) * 2,
              ry: 12 + r * 20,
              lit: rand() < 0.68,
              warm: warmColors[Math.floor(rand() * warmColors.length)],
            });
          }
        }
      }
      this.midSkyline.push({ x: mx, w: bw, h: bh, type, windows });
      mx += bw - 4;
    }

    // 6. Foreground Agaasi (rooftop terraces) along bottom
    this.foregroundRoofs = [];
    let rx = -10;
    const terraceLevels = [0, 14, -8, 10, 4, -6, 16];
    let idx = 0;
    while (rx < w + 30) {
      const bw = 110 + rand() * 115;
      const baseH = h - ry + terraceLevels[idx % terraceLevels.length];
      const roll = rand();
      const type: Building['type'] = roll < 0.32 ? 'tank' : roll < 0.58 ? 'stair' : 'flat';
      const windows: Building['windows'] = [];
      const wCols = Math.floor(bw / 26);
      for (let c = 0; c < wCols; c++) {
        if (rand() < 0.48) {
          windows.push({
            rx: 14 + c * 25,
            ry: 22 + rand() * 14,
            lit: true,
            warm: warmColors[Math.floor(rand() * warmColors.length)],
          });
        }
      }
      this.foregroundRoofs.push({ x: rx, w: bw, h: Math.max(36, baseH), type, windows });
      rx += bw - 2;
      idx++;
    }

    // 7. Festive sagging fairy string lights spanning rooftops
    this.stringLights = [];
    for (let i = 0; i < this.foregroundRoofs.length - 1; i++) {
      const a = this.foregroundRoofs[i];
      const b = this.foregroundRoofs[i + 1];
      if (i % 2 === 0 || rand() < 0.65) {
        this.stringLights.push({
          x1: a.x + a.w * 0.65,
          y1: h - a.h - 2,
          x2: b.x + b.w * 0.35,
          y2: h - b.h - 2,
          sag: 16 + rand() * 20,
          bulbs: 7 + Math.floor(rand() * 5),
          phase: rand() * Math.PI * 2,
        });
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, height, shakeX, shakeY, cameraZoom } = state;

    ctx.save();
    // Apply subtle micro screen shake + impact punch zoom during Pench cuts & snaps.
    if (cameraZoom > 1.0005) {
      ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
      ctx.scale(cameraZoom, cameraZoom);
      ctx.translate(-width * 0.5, -height * 0.5);
    } else {
      ctx.translate(shakeX, shakeY);
    }

    this.drawSky(ctx, state);
    this.drawSun(ctx, state);
    this.drawClouds(ctx, state, 0);
    this.drawDistantKites(ctx, state, 0);
    this.drawFarSkyline(ctx, state);
    this.drawClouds(ctx, state, 1);
    this.drawDistantKites(ctx, state, 1);

    // Subtle backdrop wind streaks, thermal updrafts & rising evening lanterns (ringed when ignitable!)
    const lanternsIgnitable = state.isPlaying && state.dayProgress >= 3.5;
    state.particles.drawBackdropEffects(ctx, state.wind, lanternsIgnitable);
    for (const th of state.thermals) {
      this.drawThermalUpdraft(ctx, th, state.rooftopY, state.time);
    }

    this.drawMidSkyline(ctx, state);

    // Cut kites drift gracefully behind/among active kites
    for (const cut of state.cutKites) {
      this.drawCutKite(ctx, cut);
    }

    // Active strings first so kites always read clearly above crossing lines
    const isNightish = state.dayProgress > 2.8;
    const isNeonThread = state.playerManjha === 'neon' && isNightish;
    for (const rival of state.rivals) {
      this.drawString(ctx, rival, state.time, false, false, false, false, false, state.colorblindStrings);
    }
    if (state.player2 && state.player2.state === 'active') {
      this.drawString(ctx, state.player2, state.time, false, false, false, false, false, state.colorblindStrings);
    }
    if (state.player && state.player.state === 'active') {
      this.drawString(
        ctx,
        state.player,
        state.time,
        true,
        state.unbreakableActive,
        state.windBoostActive || state.firkiAssistActive,
        isNeonThread,
        state.agniActive,
        state.colorblindStrings
      );
    }

    // Collectible drifting power-ups & Agaasi Mini-Event pickups
    for (const pu of state.powerUps) {
      this.drawPowerUp(ctx, pu, state.time);
    }
    for (const ep of state.eventPickups) {
      this.drawMiniEventPickup(ctx, ep, state.time);
    }

    // Bird flocks flying across sky
    for (const flock of state.birds) {
      this.drawBirdFlock(ctx, flock);
    }

    // Active Pench clash spark halos directly on intersections
    for (const clash of state.activeClashes) {
      this.drawClashHalo(ctx, clash.point, clash.winning, clash.intensity, state.time);
    }

    // Rival kites
    for (const rival of state.rivals) {
      this.drawKite(ctx, rival, state.time, false, false);
    }

    // Player 2 kite (2P Rooftop Duel)
    if (state.player2 && state.player2.state === 'active') {
      this.drawKite(ctx, state.player2, state.time, false, false);
    }

    // Player 1 kite drawn on top with crisp silhouette clarity
    if (state.player && state.player.state === 'active') {
      this.drawKite(
        ctx,
        state.player,
        state.time,
        state.unbreakableActive,
        state.windBoostActive || state.firkiAssistActive,
        state.agniActive,
        state.thumkaActive
      );
    }

    // Subtle cursor target reticle when playing with pointer
    if (state.isPlaying && state.showReticle && state.pointerPos && state.player?.state === 'active') {
      this.drawReticle(ctx, state.pointerPos, state.player, state.time);
    }

    // Foreground rooftops, marigold bunting, fairy lights, animated cheering spectators & kite flyers
    this.drawForegroundRooftops(ctx, state);
    this.drawRooftopCrowd(ctx, state);
    this.drawFlyers(ctx, state);

    // Particles (sparks, confetti, feathers, fireworks, "KAI PO CHE!" banners)
    state.particles.drawForegroundEffects(ctx);

    ctx.restore();

    // Subtle Dhol Fever golden edge pulse
    if (state.dholFeverActive && state.isPlaying) {
      ctx.save();
      const pulse = 0.35 + 0.35 * Math.sin(state.time * 12);
      ctx.strokeStyle = `rgba(253, 224, 71, ${pulse * 0.45})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, width, height);
      ctx.restore();
    }

    // Screen-edge diegetic tension vignette when player exceeds 80% warning threshold
    if (state.isPlaying && state.player && state.player.state === 'active' && state.player.tension > 80) {
      this.drawTensionVignette(ctx, width, height, state.player.tension, state.time);
    }

    // Flashing crimson danger border when a Royal Boss approaches!
    if (state.bossWarningTimer > 0) {
      this.drawBossWarningBorder(ctx, width, height, state.bossWarningTimer, state.time);
    }

    // Live Physics Telemetry Overlay (Sandbox mode & Judge Telemetry toggle)
    if (state.telemetryText && state.telemetryText.length > 0) {
      this.drawTelemetryOverlay(ctx, state.telemetryText, state.height);
    }
  }

  private drawBossWarningBorder(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timer: number,
    time: number
  ): void {
    const fade = clamp(timer / 0.8, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(time * 22);
    const alpha = (0.35 + 0.45 * pulse) * fade;

    ctx.save();
    // Pulsing crimson inset frame glow
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.25,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.68
    );
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(1, `rgba(185, 28, 28, ${alpha * 0.82})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(255, 62, 78, ${alpha})`;
    ctx.lineWidth = 10 + pulse * 6;
    ctx.strokeRect(0, 0, width, height);
    ctx.restore();
  }

  private drawSky(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, height, dayProgress, time } = state;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    // 0: Bright Morning Sky | 1: Golden Afternoon | 2: Deep Orange Sunset | 3: Night Uttarayan | 4: Crimson-Gold Finale
    grad.addColorStop(
      0,
      mixTimeColor(
        [
          [38, 130, 214],
          [36, 98, 174],
          [44, 30, 82],
          [9, 13, 38],
          [54, 10, 24],
        ],
        dayProgress
      )
    );
    grad.addColorStop(
      0.3,
      mixTimeColor(
        [
          [88, 176, 236],
          [116, 146, 198],
          [134, 52, 88],
          [20, 24, 62],
          [124, 24, 42],
        ],
        dayProgress
      )
    );
    grad.addColorStop(
      0.6,
      mixTimeColor(
        [
          [166, 218, 246],
          [238, 184, 118],
          [218, 86, 54],
          [36, 30, 74],
          [194, 56, 34],
        ],
        dayProgress
      )
    );
    grad.addColorStop(
      0.84,
      mixTimeColor(
        [
          [234, 242, 236],
          [252, 212, 130],
          [248, 142, 54],
          [56, 36, 78],
          [244, 144, 36],
        ],
        dayProgress
      )
    );
    grad.addColorStop(
      1,
      mixTimeColor(
        [
          [255, 246, 214],
          [255, 232, 168],
          [255, 192, 92],
          [78, 42, 72],
          [255, 214, 102],
        ],
        dayProgress
      )
    );

    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, width + 40, height + 40);

    // Soft morning sunbeams drifting across Agaasi Dawn skies
    const beamAlpha = clamp(1 - dayProgress / 1.4, 0, 1) * 0.14;
    if (beamAlpha > 0.01) {
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const bx = width * (0.08 + i * 0.22);
        const bg = ctx.createLinearGradient(bx, 0, bx + 180, height * 0.85);
        bg.addColorStop(0, `rgba(255, 248, 214, ${beamAlpha})`);
        bg.addColorStop(1, 'rgba(255, 248, 214, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 70, 0);
        ctx.lineTo(bx + 260, height * 0.85);
        ctx.lineTo(bx + 150, height * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Twinkling stars sparkle brightly as sunset gives way to Night Uttarayan & Samrat Finale
    const starVis = clamp((dayProgress - 3.0) / 1.1, 0, 0.96);
    if (starVis > 0.02) {
      ctx.fillStyle = '#fffbeb';
      for (const s of this.stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(time * 2.4 + s.phase);
        ctx.globalAlpha = starVis * twinkle;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawSun(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, rooftopY, dayProgress, time } = state;

    // 1. Sun arcs downward from bright Morning -> Sunset, and returns fiery crimson-gold in Grand Finale!
    const sunVis =
      dayProgress > 3.25
        ? clamp((dayProgress - 3.25) / 0.65, 0, 1)
        : clamp(1 - (dayProgress - 2.0) / 0.72, 0, 1);
    if (sunVis > 0.01) {
      const sunT = dayProgress > 3.25 ? 0.92 : clamp(dayProgress / 2.4, 0, 1);
      const sunX = dayProgress > 3.25 ? width * 0.5 : lerp(width * 0.24, width * 0.56, sunT);
      const sunY = dayProgress > 3.25 ? rooftopY * 0.88 : lerp(rooftopY * 0.24, rooftopY * 0.98, Math.pow(sunT, 1.15));
      const sunR = Math.min(width, rooftopY) * (dayProgress > 3.25 ? 0.175 : lerp(0.1, 0.145, sunT));

      ctx.save();
      ctx.globalAlpha = sunVis;

      const outer = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 4.6);
      outer.addColorStop(
        0,
        dayProgress < 0.8 ? 'rgba(255, 250, 214, 0.82)' : 'rgba(255, 236, 160, 0.76)'
      );
      outer.addColorStop(
        0.3,
        dayProgress < 0.8 ? 'rgba(255, 224, 146, 0.34)' : 'rgba(255, 160, 68, 0.42)'
      );
      outer.addColorStop(
        0.65,
        dayProgress < 0.8 ? 'rgba(135, 206, 250, 0.12)' : 'rgba(235, 86, 48, 0.16)'
      );
      outer.addColorStop(1, 'rgba(235, 108, 68, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 4.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 240, 190, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * (1.42 + Math.sin(time * 0.7) * 0.04), 0, Math.PI * 2);
      ctx.stroke();

      const disc = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
      disc.addColorStop(0, dayProgress < 1.2 ? '#fffef0' : '#ffe8a3');
      disc.addColorStop(0.55, dayProgress < 1.2 ? '#fde68a' : '#ffaa44');
      disc.addColorStop(1, dayProgress < 1.2 ? '#fbbf24' : '#ea580c');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Luminous crescent moon rises gracefully during Night Uttarayan (fades for Finale)!
    const moonVis = clamp((dayProgress - 2.1) / 0.72, 0, 1) * clamp(1 - (dayProgress - 3.15) / 0.5, 0, 1);
    if (moonVis > 0.01) {
      const moonX = width * 0.76;
      const moonY = lerp(rooftopY * 0.42, rooftopY * 0.22, moonVis);
      const moonR = Math.min(width, rooftopY) * 0.068;

      ctx.save();
      ctx.globalAlpha = moonVis;
      const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 3.8);
      halo.addColorStop(0, 'rgba(255, 248, 214, 0.48)');
      halo.addColorStop(0.45, 'rgba(186, 214, 255, 0.18)');
      halo.addColorStop(1, 'rgba(100, 130, 220, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR * 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Crescent silhouette using sky-matched cutout
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = mixTimeColor(
        [
          [38, 130, 214],
          [36, 98, 174],
          [44, 30, 82],
          [12, 16, 46],
        ],
        dayProgress
      );
      ctx.beginPath();
      ctx.arc(moonX + moonR * 0.36, moonY - moonR * 0.18, moonR * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D, state: RenderState, layer: 0 | 1): void {
    const { width, wind, time, dayProgress } = state;
    const baseColor =
      layer === 0
        ? mixTimeColor(
            [
              [236, 245, 255],
              [246, 220, 184],
              [162, 80, 96],
              [42, 40, 76],
            ],
            dayProgress
          )
        : mixTimeColor(
            [
              [255, 253, 248],
              [255, 226, 176],
              [218, 114, 78],
              [58, 48, 86],
            ],
            dayProgress
          );
    const rimColor =
      layer === 0
        ? mixTimeColor(
            [
              [255, 255, 255],
              [255, 238, 198],
              [252, 168, 92],
              [112, 92, 138],
            ],
            dayProgress
          )
        : mixTimeColor(
            [
              [255, 255, 255],
              [255, 242, 206],
              [255, 196, 118],
              [136, 102, 142],
            ],
            dayProgress
          );

    for (const c of this.clouds) {
      if (c.layer !== layer) continue;
      // Seamless wrap driven slowly by live wind horizontal component.
      const drift = (wind.vector.x * 0.25 + 14) * c.speedScale;
      const span = width + c.w * 2.2;
      const x = (((c.x + drift * time) % span) + span) % span - c.w * 1.1;

      ctx.save();
      ctx.globalAlpha = layer === 0 ? 0.54 : 0.42;
      const baseSpanW = c.w * 0.96;
      const baseSpanH = c.h * 0.44;
      // Underside sunlit rim
      ctx.fillStyle = rimColor;
      ctx.beginPath();
      ctx.ellipse(x, c.y + baseSpanH * 0.52 + 4, baseSpanW * 0.52, baseSpanH * 0.42, 0, 0, Math.PI * 2);
      for (const p of c.puffs) {
        ctx.moveTo(x + p.ox + p.r * 1.15, c.y + p.oy + 5);
        ctx.ellipse(x + p.ox, c.y + p.oy + 5, p.r * 1.15, p.r * 0.72, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      // Main cloud body with softly flattened sunset base
      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.ellipse(x, c.y + baseSpanH * 0.46, baseSpanW * 0.54, baseSpanH * 0.46, 0, 0, Math.PI * 2);
      for (const p of c.puffs) {
        ctx.moveTo(x + p.ox + p.r * 1.12, c.y + p.oy);
        ctx.ellipse(x + p.ox, c.y + p.oy, p.r * 1.12, p.r * 0.68, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDistantKites(ctx: CanvasRenderingContext2D, state: RenderState, depth: 0 | 1): void {
    const { time, wind } = state;
    ctx.save();
    for (const dk of this.distantKites) {
      if (dk.depth !== depth) continue;
      const px = dk.x + Math.sin(time * dk.speed + dk.phase) * (10 + depth * 8) + wind.vector.x * 0.04;
      const py = dk.y + Math.cos(time * dk.speed * 0.8 + dk.phase) * (6 + depth * 5);
      const tilt = Math.sin(time * 1.5 + dk.phase) * 0.22 + wind.vector.x * 0.002;
      const s = dk.size;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(tilt);
      ctx.fillStyle = dk.color;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.72, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.72, 0);
      ctx.closePath();
      ctx.fill();

      // Tiny wispy tail triangle
      ctx.beginPath();
      ctx.moveTo(0, s * 0.9);
      ctx.lineTo(s * 0.28, s * 1.38);
      ctx.lineTo(-s * 0.28, s * 1.38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFarSkyline(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { height, rooftopY, dayProgress } = state;
    const baseY = rooftopY + 26;
    ctx.save();
    ctx.fillStyle = mixTimeColor(
      [
        [102, 142, 178],
        [136, 106, 116],
        [108, 44, 68],
        [30, 22, 50],
      ],
      dayProgress
    );

    for (const b of this.farSkyline) {
      const topY = baseY - b.h;
      ctx.fillRect(b.x, topY, b.w, height - topY + 20);

      if (b.type === 'dome') {
        const cx = b.x + b.w * 0.5;
        const r = b.w * 0.36;
        ctx.beginPath();
        ctx.arc(cx, topY, r, Math.PI, 0);
        ctx.fill();
        // Finial spire
        ctx.fillRect(cx - 1.5, topY - r - 12, 3, 14);
        // Side corner chhatri turrets
        ctx.fillRect(b.x + 2, topY - 12, 6, 12);
        ctx.fillRect(b.x + b.w - 8, topY - 12, 6, 12);
      } else if (b.type === 'minaret') {
        const cx = b.x + b.w * 0.5;
        ctx.beginPath();
        ctx.arc(cx, topY, b.w * 0.45, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(b.x - 3, topY + 18, b.w + 6, 4);
        ctx.fillRect(cx - 1, topY - b.w * 0.45 - 14, 2, 16);
      } else if (b.type === 'arch') {
        ctx.fillRect(b.x + 6, topY - 8, b.w - 12, 8);
        ctx.beginPath();
        ctx.arc(b.x + b.w * 0.5, topY - 8, b.w * 0.16, Math.PI, 0);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawMidSkyline(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { height, rooftopY, dayProgress } = state;
    const baseY = rooftopY + 34;
    const bodyFill = mixTimeColor(
      [
        [72, 102, 134],
        [88, 62, 74],
        [62, 26, 48],
        [19, 14, 34],
      ],
      dayProgress
    );
    ctx.save();
    ctx.fillStyle = bodyFill;

    for (const b of this.midSkyline) {
      const topY = baseY - b.h;
      ctx.fillRect(b.x, topY, b.w, height - topY + 20);

      if (b.type === 'tank') {
        // Classic rooftop water tank silhouette
        ctx.fillRect(b.x + b.w * 0.25, topY - 14, 18, 14);
        ctx.fillRect(b.x + b.w * 0.25 - 2, topY - 16, 22, 3);
      } else if (b.type === 'stair') {
        ctx.fillRect(b.x + b.w * 0.58, topY - 18, 24, 18);
      }

      // Warm lit Pol apartment windows brighten vividly through Sunset & Night Uttarayan
      const winAlpha = clamp((dayProgress - 0.85) * 0.45, 0.08, 0.96);
      for (const win of b.windows) {
        if (!win.lit) continue;
        ctx.globalAlpha = winAlpha;
        ctx.fillStyle = win.warm;
        ctx.fillRect(b.x + win.rx, topY + win.ry, 5, 7);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = bodyFill;
    }
    ctx.restore();
  }

  private drawForegroundRooftops(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { height, dayProgress, time } = state;
    const silColor = mixTimeColor(
      [
        [44, 62, 86],
        [48, 32, 46],
        [30, 14, 28],
        [11, 8, 20],
      ],
      dayProgress
    );
    const nightLightGlow = clamp(0.28 + (dayProgress - 0.4) * 0.34, 0.26, 1.15);

    ctx.save();
    ctx.fillStyle = silColor;

    for (const roof of this.foregroundRoofs) {
      const topY = height - roof.h;
      // Main terrace block + parapet lip
      ctx.fillRect(roof.x, topY, roof.w, roof.h + 24);
      ctx.fillRect(roof.x - 2, topY - 4, roof.w + 4, 5);

      // Decorative parapet cutouts
      for (let px = roof.x + 12; px < roof.x + roof.w - 16; px += 22) {
        ctx.fillRect(px, topY - 8, 10, 4);
      }

      if (roof.type === 'tank') {
        const tx = roof.x + roof.w * 0.16;
        ctx.fillRect(tx, topY - 26, 22, 22);
        ctx.fillRect(tx - 2, topY - 28, 26, 3);
      } else if (roof.type === 'stair') {
        const sx = roof.x + roof.w * 0.68;
        ctx.fillRect(sx, topY - 24, 30, 20);
        ctx.fillRect(sx - 3, topY - 27, 36, 4);
      }

      // Warm terrace doorway / window glow
      for (const win of roof.windows) {
        ctx.fillStyle = win.warm;
        ctx.globalAlpha = clamp(0.24 + dayProgress * 0.26, 0.2, 0.96);
        ctx.fillRect(roof.x + win.rx, topY + win.ry, 8, 11);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = silColor;
    }

    // Festive marigold bunting & fairy string lights connecting terraces
    for (const sl of this.stringLights) {
      ctx.strokeStyle = 'rgba(20, 10, 22, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const midX = (sl.x1 + sl.x2) * 0.5;
      const midY = (sl.y1 + sl.y2) * 0.5 + sl.sag;
      ctx.moveTo(sl.x1, sl.y1);
      ctx.quadraticCurveTo(midX, midY, sl.x2, sl.y2);
      ctx.stroke();

      for (let i = 1; i < sl.bulbs; i++) {
        const t = i / sl.bulbs;
        const bx = (1 - t) * (1 - t) * sl.x1 + 2 * (1 - t) * t * midX + t * t * sl.x2;
        const by = (1 - t) * (1 - t) * sl.y1 + 2 * (1 - t) * t * midY + t * t * sl.y2;

        // Festive pennant triangle on alternate points
        if (i % 2 === 1) {
          ctx.fillStyle = i % 4 === 1 ? '#f59e0b' : '#e11d48';
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.moveTo(bx - 4, by);
          ctx.lineTo(bx + 4, by);
          ctx.lineTo(bx, by + 7);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Glowing warm fairy bulb shines vibrantly during Sunset & Night Uttarayan
        const twinkle = 0.65 + 0.35 * Math.sin(time * 3.6 + sl.phase + i * 1.3);
        const haloR = 8 + nightLightGlow * 7;
        const halo = ctx.createRadialGradient(bx, by + 1, 0.5, bx, by + 1, haloR);
        halo.addColorStop(0, `rgba(255, 240, 175, ${Math.min(1, 0.78 * nightLightGlow) * twinkle})`);
        halo.addColorStop(0.45, `rgba(255, 172, 68, ${Math.min(0.65, 0.42 * nightLightGlow) * twinkle})`);
        halo.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx, by + 1, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = dayProgress > 1.5 ? '#fffdf0' : '#ffefbc';
        ctx.beginPath();
        ctx.arc(bx, by + 1, dayProgress > 2.2 ? 2.6 : 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawFlyers(ctx: CanvasRenderingContext2D, state: RenderState): void {
    // Draw subtle rival flyers first
    for (const r of state.rivals) {
      this.drawSingleFlyer(ctx, r, false, state.time);
    }
    // Animated silhouetted Agaasi spectators watching, cheering with sparklers, or ducking!
    if (state.player2) {
      this.drawSingleFlyer(ctx, state.player2, true, state.time);
    }
    if (state.player) {
      this.drawSingleFlyer(ctx, state.player, true, state.time);
    }
  }

  private drawRooftopCrowd(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { width, height, time, crowdCheerTimer, crowdDuckTimer, particles } = state;
    const isCheering = crowdCheerTimer > 0;
    const isDucking = !isCheering && crowdDuckTimer > 0;
    const count = Math.max(10, Math.min(20, Math.floor(width / 72)));

    ctx.save();
    for (let i = 0; i < count; i++) {
      const rx = ((i + 0.5) / count) * width;
      // Avoid overlapping directly on central player flyer anchor
      if (Math.abs(rx - width * 0.5) < 42) continue;
      if (state.player2 && Math.abs(rx - state.player2.anchor.x) < 40) continue;

      const roof = this.foregroundRoofs.find((r) => rx >= r.x && rx <= r.x + r.w);
      const baseY = roof ? height - roof.h - 2 : state.rooftopY;
      const bounce = isCheering ? Math.abs(Math.sin(time * 13 + i * 1.4)) * 7 : Math.sin(time * 2.2 + i) * 1.0;
      const duckOffset = isDucking ? 8 : 0;

      ctx.save();
      ctx.translate(rx, baseY - bounce + duckOffset);
      ctx.fillStyle = '#12081a';

      // Tiny spectator body + head
      ctx.beginPath();
      ctx.roundRect(-3.8, -14, 7.6, 14, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -18, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Cheering raised arms + waving sparklers on cuts!
      if (isCheering) {
        const wave = Math.sin(time * 18 + i) * 3.5;
        ctx.strokeStyle = '#12081a';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-2, -12);
        ctx.lineTo(-7, -23 + wave);
        ctx.moveTo(2, -12);
        ctx.lineTo(7, -23 - wave);
        ctx.stroke();

        if (i % 3 === 0) {
          const sx = 7;
          const sy = -23 - wave;
          const sparkHalo = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, 8);
          sparkHalo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
          sparkHalo.addColorStop(0.5, 'rgba(253, 224, 71, 0.65)');
          sparkHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = sparkHalo;
          ctx.beginPath();
          ctx.arc(sx, sy, 8, 0, Math.PI * 2);
          ctx.fill();

          if (Math.random() < 0.08) {
            particles.emitSparkler(rx + sx, baseY - bounce + sy);
          }
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawThermalUpdraft(
    ctx: CanvasRenderingContext2D,
    th: ThermalUpdraft,
    rooftopY: number,
    time: number
  ): void {
    const fadeIn = Math.min(1, th.life / 0.8);
    const fadeOut = Math.min(1, (th.maxLife - th.life) / 0.8);
    const alpha = 0.24 * fadeIn * fadeOut;
    if (alpha <= 0.01) return;

    ctx.save();
    const grad = ctx.createLinearGradient(th.x - th.halfWidth, 0, th.x + th.halfWidth, 0);
    grad.addColorStop(0, 'rgba(224, 242, 254, 0)');
    grad.addColorStop(0.5, `rgba(186, 230, 253, ${alpha})`);
    grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(th.x - th.halfWidth, 48, th.halfWidth * 2, rooftopY - 48);

    // Rising airy chevron ribbons
    ctx.strokeStyle = `rgba(224, 242, 254, ${alpha * 2.2})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const span = rooftopY - 60;
    for (let i = 0; i < 6; i++) {
      const y = rooftopY - (((time * 120 + i * (span / 6) + th.phase * 30) % span));
      ctx.beginPath();
      ctx.moveTo(th.x - 16, y + 8);
      ctx.lineTo(th.x, y - 4);
      ctx.lineTo(th.x + 16, y + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMiniEventPickup(ctx: CanvasRenderingContext2D, ep: MiniEventPickup, time: number): void {
    const pulse = 0.88 + 0.12 * Math.sin(time * 7 + ep.phase);
    ctx.save();
    ctx.translate(ep.x, ep.y);

    if (ep.type === 'loot') {
      // Glowing stray cut kite ready to be looted!
      const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, 36 * pulse);
      aura.addColorStop(0, 'rgba(167, 243, 208, 0.9)');
      aura.addColorStop(0.5, 'rgba(16, 185, 129, 0.35)');
      aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 36 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(Math.sin(time * 4 + ep.phase) * 0.25);
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 17);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Festive golden Undhiyu & Jalebi coiled spiral plate!
      const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, 36 * pulse);
      aura.addColorStop(0, 'rgba(255, 247, 214, 0.92)');
      aura.addColorStop(0.5, 'rgba(249, 115, 22, 0.42)');
      aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 36 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Golden jalebi spiral inside festive plate
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 4.5; t += 0.28) {
        const rr = t * 0.72;
        const px = Math.cos(t) * rr;
        const py = Math.sin(t) * rr;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTelemetryOverlay(
    ctx: CanvasRenderingContext2D,
    lines: string[],
    height: number
  ): void {
    const padX = 12;
    const padY = 10;
    const lineH = 17;
    const boxW = 248;
    const boxH = padY * 2 + lines.length * lineH;
    const bx = 16;
    const by = Math.max(108, height - boxH - 118);

    ctx.save();
    ctx.fillStyle = 'rgba(12, 8, 22, 0.76)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      if (i === 0) ctx.fillStyle = '#fde047';
      else ctx.fillStyle = '#e0f2fe';
      ctx.fillText(line, bx + padX, by + padY + i * lineH);
    });
    ctx.restore();
  }

  private drawSingleFlyer(ctx: CanvasRenderingContext2D, kite: Kite, isPlayer: boolean, time: number): void {
    const ax = kite.anchor.x;
    const ay = kite.anchor.y;
    const lean = kite.state === 'active'
      ? (kite.isKheench ? -0.26 : 0.08) * (kite.pos.x >= ax ? 1 : -1)
      : 0.16;

    ctx.save();
    ctx.translate(ax, ay + 18);
    ctx.scale(isPlayer ? 1.05 : 0.78, isPlayer ? 1.05 : 0.78);

    // Subtle warm golden aura under player when pulling Kheench!
    if (isPlayer && kite.state === 'active' && kite.isKheench) {
      const aura = ctx.createRadialGradient(0, -18, 2, 0, -18, 30);
      aura.addColorStop(0, kite.tension > 80 ? 'rgba(239, 68, 68, 0.55)' : 'rgba(251, 191, 36, 0.48)');
      aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -18, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(lean);
    ctx.fillStyle = isPlayer ? '#0e0718' : 'rgba(22, 11, 26, 0.85)';

    // Silhouette torso
    ctx.beginPath();
    ctx.roundRect(-6.5, -24, 13, 24, 5);
    ctx.fill();
    // Head
    ctx.beginPath();
    ctx.arc(0, -31, 6.2, 0, Math.PI * 2);
    ctx.fill();

    // Arms lifted toward kite string
    const pullY = kite.isKheench ? Math.sin(time * 28) * 1.6 : 0;
    ctx.strokeStyle = isPlayer ? '#0e0718' : 'rgba(22, 11, 26, 0.85)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(kite.pos.x >= ax ? 10 : -10, -26 + pullY);
    ctx.stroke();

    // Tiny wooden firki (spool) glow accent on player
    if (isPlayer) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(kite.pos.x >= ax ? -8 : 8, -14, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawString(
    ctx: CanvasRenderingContext2D,
    kite: Kite,
    time: number,
    isPlayer: boolean,
    unbreakableActive: boolean,
    windBoostActive: boolean,
    neonNightActive: boolean,
    agniActive: boolean,
    colorblindMode: boolean
  ): void {
    const pts = kite.stringPoints;
    if (pts.length < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i].x + pts[i + 1].x) * 0.5;
        const yc = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    };

    const tensionNorm = kite.tension / 100;

    if (colorblindMode) {
      const strokeMain = isPlayer ? '#00f5ff' : '#ffe600';
      const glow = isPlayer ? 'rgba(0, 245, 255, 0.56)' : 'rgba(255, 230, 0, 0.45)';
      buildPath();
      ctx.strokeStyle = tensionNorm > 0.8 && isPlayer ? '#ff2e4c' : glow;
      ctx.lineWidth = agniActive && isPlayer ? 10.5 : kite.isKheench || unbreakableActive ? 7.5 : 4.2;
      ctx.stroke();

      buildPath();
      ctx.strokeStyle = (tensionNorm > 0.8 || agniActive) && isPlayer ? '#ffffff' : strokeMain;
      ctx.lineWidth = agniActive && isPlayer ? 3.2 : 2.4;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (isPlayer) {
      if (agniActive) {
        const flicker = 0.78 + 0.22 * Math.sin(time * 34);
        buildPath();
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.65 * flicker})`;
        ctx.lineWidth = 13.5;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = `rgba(249, 115, 22, ${0.9 * flicker})`;
        ctx.lineWidth = 7.6;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (unbreakableActive) {
        const pulse = 0.8 + 0.2 * Math.sin(time * 22);
        buildPath();
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.85 * pulse})`;
        ctx.lineWidth = 11.5;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = 'rgba(255, 251, 235, 0.96)';
        ctx.lineWidth = 4.2;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      } else if (tensionNorm > 0.8) {
        const flash = 0.5 + 0.5 * Math.sin(time * 28);
        const strobe = flash > 0.45 ? 1 : 0.25;
        buildPath();
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.5 + 0.45 * strobe})`;
        ctx.lineWidth = 7.2 + tensionNorm * 4.5 + flash * 2.5;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = `rgba(255, 45, 75, ${0.75 + 0.25 * flash})`;
        ctx.lineWidth = 3.8 + flash * 1.4;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = flash > 0.5 ? '#ffffff' : '#fecaca';
        ctx.lineWidth = 1.9;
        ctx.stroke();
      } else if (neonNightActive) {
        buildPath();
        ctx.strokeStyle = kite.isKheench ? 'rgba(56, 189, 248, 0.78)' : 'rgba(52, 211, 153, 0.6)';
        ctx.lineWidth = kite.isKheench ? 8.2 : 4.8;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = kite.isKheench ? '#e0f2fe' : '#a7f3d0';
        ctx.lineWidth = 2.1;
        ctx.stroke();
      } else if (kite.isKheench || tensionNorm > 0.22 || windBoostActive) {
        const charge = clamp(tensionNorm / 0.8, 0, 1);
        const heatAlpha = kite.isKheench ? 0.55 + charge * 0.36 : Math.max(charge * 0.52, windBoostActive ? 0.45 : 0);
        const g = Math.round(lerp(205, 138, charge * charge));
        const b = Math.round(lerp(56, 20, charge));

        buildPath();
        ctx.strokeStyle = windBoostActive && charge < 0.45
          ? `rgba(56, 189, 248, ${heatAlpha * 0.62})`
          : `rgba(255, ${g}, ${b}, ${heatAlpha * 0.52})`;
        ctx.lineWidth = 6.2 + charge * 6.0;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = windBoostActive && charge < 0.45
          ? 'rgba(186, 230, 253, 0.92)'
          : `rgba(253, ${Math.round(lerp(224, 170, charge))}, ${Math.round(lerp(71, 36, charge))}, ${Math.min(0.95, heatAlpha + 0.16)})`;
        ctx.lineWidth = 3.0 + charge * 2.0;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = '#fffef5';
        ctx.lineWidth = 1.85 + charge * 0.5;
        ctx.stroke();
      } else {
        buildPath();
        ctx.strokeStyle = 'rgba(255, 248, 230, 0.34)';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = 'rgba(255, 250, 235, 0.86)';
        ctx.lineWidth = 1.45;
        ctx.stroke();
      }
    } else {
      const telegraph = kite.telegraphTimer > 0;
      const isRoyal =
        kite.kind === 'boss' ||
        kite.kind === 'yuvraj' ||
        kite.kind === 'rani' ||
        kite.kind === 'raja' ||
        kite.kind === 'samrat';
      if (kite.isKheench || telegraph || kite.clashHeat > 0.1) {
        const pulse = telegraph ? 0.55 + 0.45 * Math.sin(time * 32) : 0.75;
        buildPath();
        ctx.strokeStyle =
          kite.kind === 'samrat'
            ? `rgba(251, 191, 36, ${0.9 * pulse})`
            : kite.kind === 'yuvraj'
              ? `rgba(96, 165, 250, ${0.8 * pulse})`
              : kite.kind === 'rani'
                ? `rgba(244, 114, 182, ${0.82 * pulse})`
                : isRoyal
                  ? `rgba(253, 224, 71, ${0.76 * pulse})`
                  : `rgba(244, 63, 94, ${0.65 * pulse})`;
        ctx.lineWidth = kite.kind === 'samrat' ? 6.4 : isRoyal ? 5.2 : 4.6;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = isRoyal ? '#fefce8' : '#ffe4e6';
        ctx.lineWidth = isRoyal ? 2.0 : 1.65;
        ctx.stroke();
      } else {
        buildPath();
        ctx.strokeStyle = kite.kind === 'player2' ? 'rgba(253, 186, 116, 0.7)' : 'rgba(30, 18, 28, 0.55)';
        ctx.lineWidth = kite.kind === 'player2' ? 2.2 : 2.0;
        ctx.stroke();

        buildPath();
        ctx.strokeStyle = kite.kind === 'player2' ? '#fff7ed' : 'rgba(255, 228, 200, 0.45)';
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawKite(
    ctx: CanvasRenderingContext2D,
    kite: Kite,
    time: number,
    unbreakableActive = false,
    windBoostActive = false,
    agniActive = false,
    thumkaActive = false
  ): void {
    ctx.save();
    ctx.globalAlpha = kite.alpha * (kite.spawnProtection > 1.2 ? 0.72 : 1);

    // Draw triple Verlet tails on Royal Bosses (twin on Tukkal, single on standard kites)
    const isRoyalBoss =
      kite.kind === 'yuvraj' || kite.kind === 'rani' || kite.kind === 'raja' || kite.kind === 'samrat';
    this.drawVerletTail(
      ctx,
      kite.tailNodes,
      kite.palette.tailA,
      kite.palette.tailB,
      kite.kind === 'samrat' ? 5.8 : isRoyalBoss ? 5.0 : kite.kind === 'boss' ? 4.4 : 3.2
    );
    if (kite.tailNodesMid.length > 0) {
      this.drawVerletTail(ctx, kite.tailNodesMid, kite.palette.trim, kite.palette.tailA, 4.4);
    }
    if (kite.tailNodesRight.length > 0) {
      this.drawVerletTail(
        ctx,
        kite.tailNodesRight,
        kite.palette.tailB,
        kite.palette.tailA,
        kite.kind === 'samrat' ? 5.4 : isRoyalBoss ? 4.6 : 4.0
      );
    }

    ctx.translate(kite.pos.x, kite.pos.y);
    ctx.rotate(kite.angle);

    const s = kite.size;
    // Loadout wing silhouette shaping (Chand Tara swept / Gedi wide-shouldered)
    const hw = s * (kite.shape === 'gedi' ? 0.92 : kite.shape === 'chandtara' ? 0.72 : 0.78);
    const topY = -s * (kite.shape === 'chandtara' ? 1.02 : 0.92);
    const botY = s * 0.98;

    // Emperor / Royal Boss glowing aura halos
    if (kite.kind === 'samrat') {
      const auraR = s * (2.6 + Math.sin(time * 11) * 0.16);
      const aura = ctx.createRadialGradient(0, 0, s * 0.4, 0, 0, auraR);
      aura.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
      aura.addColorStop(0.45, 'rgba(245, 158, 11, 0.36)');
      aura.addColorStop(0.75, 'rgba(220, 38, 38, 0.18)');
      aura.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'raja') {
      const auraR = s * (2.3 + Math.sin(time * 9) * 0.12);
      const aura = ctx.createRadialGradient(0, 0, s * 0.4, 0, 0, auraR);
      aura.addColorStop(0, kite.hp === 1 ? 'rgba(254, 215, 170, 0.62)' : 'rgba(254, 240, 138, 0.6)');
      aura.addColorStop(0.5, kite.hp === 1 ? 'rgba(239, 68, 68, 0.34)' : 'rgba(245, 158, 11, 0.28)');
      aura.addColorStop(1, 'rgba(153, 27, 27, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'rani') {
      const aura = ctx.createRadialGradient(0, 0, s * 0.35, 0, 0, s * 2.15);
      aura.addColorStop(0, 'rgba(251, 207, 232, 0.56)');
      aura.addColorStop(0.55, 'rgba(236, 72, 153, 0.24)');
      aura.addColorStop(1, 'rgba(190, 18, 60, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'yuvraj') {
      const aura = ctx.createRadialGradient(0, 0, s * 0.35, 0, 0, s * 2.1);
      aura.addColorStop(0, 'rgba(224, 242, 254, 0.56)');
      aura.addColorStop(0.55, 'rgba(59, 130, 246, 0.24)');
      aura.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'boss') {
      // Golden Tukkal radiant aura halo
      const aura = ctx.createRadialGradient(0, 0, s * 0.35, 0, 0, s * 2.15);
      aura.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
      aura.addColorStop(0.55, 'rgba(245, 158, 11, 0.22)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player subtle halo + active Golden Firki / Wind Gust / Agni Manjha / Thumka auras
    if (kite.kind === 'player') {
      if (thumkaActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.lineWidth = 2.8;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.48, time * 16, time * 16 + Math.PI * 1.7);
        ctx.stroke();
        ctx.restore();
      }
      if (agniActive) {
        const agniR = s * (1.88 + Math.sin(time * 24) * 0.1);
        const aura = ctx.createRadialGradient(0, 0, s * 0.25, 0, 0, agniR);
        aura.addColorStop(0, 'rgba(255, 251, 235, 0.65)');
        aura.addColorStop(0.45, 'rgba(249, 115, 22, 0.36)');
        aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, agniR, 0, Math.PI * 2);
        ctx.fill();
      } else if (unbreakableActive) {
        const shieldR = s * (1.7 + Math.sin(time * 16) * 0.08);
        const aura = ctx.createRadialGradient(0, 0, s * 0.3, 0, 0, shieldR);
        aura.addColorStop(0, 'rgba(254, 249, 195, 0.62)');
        aura.addColorStop(0.6, 'rgba(251, 191, 36, 0.24)');
        aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.32, 0, Math.PI * 2);
        ctx.stroke();
      } else if (windBoostActive) {
        const aura = ctx.createRadialGradient(0, 0, s * 0.25, 0, 0, s * 1.75);
        aura.addColorStop(0, 'rgba(125, 211, 252, 0.48)');
        aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.18)');
        aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.75, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const glowR = kite.isKheench ? s * 1.65 : s * 1.28;
        const aura = ctx.createRadialGradient(0, 0, s * 0.25, 0, 0, glowR);
        aura.addColorStop(0, kite.isKheench ? 'rgba(251, 191, 36, 0.42)' : 'rgba(56, 189, 248, 0.24)');
        aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Lower traditional triangular paper skirt (puch)
    ctx.fillStyle = kite.palette.accent;
    ctx.beginPath();
    ctx.moveTo(0, botY - s * 0.18);
    ctx.lineTo(s * 0.26, botY + s * 0.24);
    ctx.lineTo(-s * 0.26, botY + s * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = kite.palette.outline;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Main diamond paper silhouette (slightly curved upper cheeks like classic patang)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.quadraticCurveTo(hw * 0.72, topY * 0.45, hw, 0);
    ctx.lineTo(0, botY);
    ctx.lineTo(-hw, 0);
    ctx.quadraticCurveTo(-hw * 0.72, topY * 0.45, 0, topY);
    ctx.closePath();
    ctx.fillStyle = kite.palette.primary;
    ctx.fill();
    ctx.clip();

    // Traditional two-tone diagonal / chevron patang artwork
    ctx.fillStyle = kite.palette.secondary;
    if (kite.kind === 'player' || kite.kind === 'player2') {
      // Bold chevron band
      ctx.beginPath();
      ctx.moveTo(-hw, -s * 0.1);
      ctx.lineTo(0, -s * 0.56);
      ctx.lineTo(hw, -s * 0.1);
      ctx.lineTo(hw, s * 0.22);
      ctx.lineTo(0, -s * 0.24);
      ctx.lineTo(-hw, s * 0.22);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = kite.palette.accent;
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(hw * 0.58, topY * 0.34);
      ctx.lineTo(-hw * 0.58, topY * 0.34);
      ctx.closePath();
      ctx.fill();
    } else if (kite.kind === 'samrat') {
      // Emperor Samrat Patang: obsidian-gold geometric sunburst mandala & ruby core
      ctx.fillStyle = '#f59e0b';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - 0.14) * s * 0.72, Math.sin(a - 0.14) * s * 0.72);
        ctx.lineTo(Math.cos(a + 0.14) * s * 0.72, Math.sin(a + 0.14) * s * 0.72);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#141224';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'rani') {
      // Queen Rani Patang: ornate 8-petal golden lotus mandala
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.3, s * 0.12, s * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#be123c';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kite.kind === 'yuvraj') {
      // Prince Yuvraj Patang: crisp silver diamond filigree & sapphire crescent crest
      ctx.fillStyle = kite.palette.secondary;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.62);
      ctx.lineTo(hw * 0.68, 0);
      ctx.lineTo(0, s * 0.62);
      ctx.lineTo(-hw * 0.68, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.9;
      ctx.stroke();

      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(-s * 0.05, -s * 0.02, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(s * 0.03, -s * 0.05, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'raja') {
      // Imperial Raja Patang: gilded nested diamonds, royal indigo crest & blazing sunburst jewel
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.68);
      ctx.lineTo(hw * 0.74, 0);
      ctx.lineTo(0, s * 0.68);
      ctx.lineTo(-hw * 0.74, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = kite.palette.accent;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.4);
      ctx.lineTo(hw * 0.44, 0);
      ctx.lineTo(0, s * 0.4);
      ctx.lineTo(-hw * 0.44, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = kite.hp === 1 ? '#fb7185' : '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.17, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'boss') {
      // Ornate royal indigo diamond inlay & golden filigree
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.56);
      ctx.lineTo(hw * 0.62, 0);
      ctx.lineTo(0, s * 0.56);
      ctx.lineTo(-hw * 0.62, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Inner sunburst emblem
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.20, 0, Math.PI * 2);
      ctx.fill();
    } else if (kite.kind === 'cutter') {
      // Sharp aggressive diagonal warrior split
      ctx.beginPath();
      ctx.moveTo(0, topY);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, botY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = kite.palette.accent;
      ctx.fillRect(-hw, -s * 0.08, hw * 2, s * 0.16);
    } else {
      // Playful diamond center medallion
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.42);
      ctx.lineTo(hw * 0.46, 0);
      ctx.lineTo(0, s * 0.42);
      ctx.lineTo(-hw * 0.46, 0);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle sunlit upper bevel gleam
    ctx.fillStyle = 'rgba(255, 252, 232, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(hw, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer crisp paper edge stroke
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.quadraticCurveTo(hw * 0.72, topY * 0.45, hw, 0);
    ctx.lineTo(0, botY);
    ctx.lineTo(-hw, 0);
    ctx.quadraticCurveTo(-hw * 0.72, topY * 0.45, 0, topY);
    ctx.closePath();
    ctx.strokeStyle = kite.kind === 'player' ? kite.palette.trim : kite.palette.outline;
    ctx.lineWidth = kite.kind === 'raja' ? 3.2 : kite.kind === 'boss' ? 2.6 : 1.9;
    ctx.stroke();

    // Bowed bamboo horizontal spar (kaman) & vertical spine (tadda)
    ctx.strokeStyle = 'rgba(58, 30, 12, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, topY + 2);
    ctx.lineTo(0, botY - 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-hw + 2, 0);
    ctx.quadraticCurveTo(0, -s * 0.48, hw - 2, 0);
    ctx.stroke();

    // Ornate golden crown emblem on all Royal Bosses & Golden Tukkal + floating HP diamond pips!
    if (kite.kind === 'boss' || isRoyalBoss) {
      const cw = kite.kind === 'samrat' ? 1.62 : kite.kind === 'raja' ? 1.38 : 1.12;
      ctx.fillStyle = kite.kind === 'yuvraj' ? '#e2e8f0' : '#fef08a';
      ctx.strokeStyle = kite.kind === 'yuvraj' ? '#1e3a8a' : '#78350f';
      ctx.lineWidth = isRoyalBoss ? 1.9 : 1.4;
      ctx.beginPath();
      ctx.moveTo(-11 * cw, topY - 4);
      ctx.lineTo(-14 * cw, topY - 16 * cw);
      ctx.lineTo(-5 * cw, topY - 10 * cw);
      ctx.lineTo(0, topY - 22 * cw);
      ctx.lineTo(5 * cw, topY - 10 * cw);
      ctx.lineTo(14 * cw, topY - 16 * cw);
      ctx.lineTo(11 * cw, topY - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Jewel accents & dynamic floating diamond HP pips for any multi-hit boss (2, 3, or 4 pips!)
      if (kite.maxHp > 1 && kite.state === 'active') {
        if (isRoyalBoss) {
          ctx.fillStyle = kite.kind === 'yuvraj' ? '#38bdf8' : kite.kind === 'rani' ? '#ec4899' : '#e11d48';
          ctx.beginPath();
          ctx.arc(0, topY - 14 * cw, 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        const pipY = topY - (kite.kind === 'samrat' ? 48 : isRoyalBoss ? 38 : 30);
        for (let p = 0; p < kite.maxHp; p++) {
          const px = (p - (kite.maxHp - 1) * 0.5) * 16;
          ctx.fillStyle = p < kite.hp ? '#fde047' : 'rgba(30, 15, 28, 0.65)';
          ctx.strokeStyle = p < kite.hp ? '#78350f' : 'rgba(254, 240, 138, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px, pipY - 5.5);
          ctx.lineTo(px + 5.5, pipY);
          ctx.lineTo(px, pipY + 5.5);
          ctx.lineTo(px - 5.5, pipY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Stun dizzy stars halo when bumped by bird flock
    if (kite.stunTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const a = time * 8 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * s * 0.75;
        const sy = topY - 6 + Math.sin(a) * 6;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Telegraph pulse ring when an aggressive rival prepares Kheench dive
    if (kite.telegraphTimer > 0 && kite.kind !== 'player') {
      const r = s * (1.2 + Math.sin(time * 28) * 0.16);
      ctx.strokeStyle = kite.kind === 'boss' ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawCutKite(ctx: CanvasRenderingContext2D, kite: Kite): void {
    // 1. Draw lower snapped string recoiling down toward the rooftop flyer
    if (kite.anchorRecoilStub.length > 1) {
      const recoilAlpha = clamp(1 - kite.cutTimer * 0.85, 0, 1);
      if (recoilAlpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = recoilAlpha * 0.85;
        ctx.strokeStyle = kite.kind === 'player' ? '#fecaca' : 'rgba(255, 240, 214, 0.8)';
        ctx.lineWidth = 1.65;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(kite.anchorRecoilStub[0].x, kite.anchorRecoilStub[0].y);
        for (let i = 1; i < kite.anchorRecoilStub.length - 1; i++) {
          const xc = (kite.anchorRecoilStub[i].x + kite.anchorRecoilStub[i + 1].x) * 0.5;
          const yc = (kite.anchorRecoilStub[i].y + kite.anchorRecoilStub[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(kite.anchorRecoilStub[i].x, kite.anchorRecoilStub[i].y, xc, yc);
        }
        const last = kite.anchorRecoilStub[kite.anchorRecoilStub.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Draw long fluttering severed manjha trailing smoothly behind the tumbling kite
    if (kite.severedStub.length > 1) {
      ctx.save();
      ctx.globalAlpha = kite.alpha * 0.92;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = kite.kind === 'player' ? 'rgba(254, 240, 138, 0.4)' : 'rgba(255, 247, 237, 0.35)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(kite.severedStub[0].x, kite.severedStub[0].y);
      for (let i = 1; i < kite.severedStub.length - 1; i++) {
        const xc = (kite.severedStub[i].x + kite.severedStub[i + 1].x) * 0.5;
        const yc = (kite.severedStub[i].y + kite.severedStub[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(kite.severedStub[i].x, kite.severedStub[i].y, xc, yc);
      }
      const last = kite.severedStub[kite.severedStub.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();

      ctx.strokeStyle = kite.kind === 'player' ? '#fef08a' : '#fffdf4';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw kite gently scaled down as it tumbles away into the sky
    const savedSize = kite.size;
    kite.size = savedSize * kite.cutScale;
    this.drawKite(ctx, kite, 0);
    kite.size = savedSize;
  }

  private drawVerletTail(
    ctx: CanvasRenderingContext2D,
    nodes: VerletNode[],
    colorA: string,
    colorB: string,
    width: number
  ): void {
    if (nodes.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const taper = 1 - i / nodes.length;
      ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
      ctx.lineWidth = Math.max(1.2, width * (0.45 + 0.55 * taper));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Diamond end-streamers (phundna) at tail tip
    const last = nodes[nodes.length - 1];
    const prev = nodes[nodes.length - 2];
    const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
    ctx.translate(last.x, last.y);
    ctx.rotate(ang);
    ctx.fillStyle = colorB;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(6, -3.5);
    ctx.lineTo(12, 0);
    ctx.lineTo(6, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** Draws collectible Golden Firki (wooden spool) and Wind Gust vortex drifting in the wind. */
  private drawPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUp, time: number): void {
    const bob = Math.sin(time * 5.2 + pu.phase) * 0.08;
    const pulse = 0.86 + 0.14 * Math.sin(time * 6.5 + pu.phase);

    ctx.save();
    ctx.translate(pu.x, pu.y);

    if (pu.type === 'firki') {
      // Shimmering Golden Firki aura
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 38 * pulse);
      aura.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      aura.addColorStop(0.45, 'rgba(251, 191, 36, 0.44)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 38 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rotating wooden spool silhouette with wound glowing gold manjha
      ctx.rotate(time * 1.4 + bob);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(0, 17);
      ctx.stroke();

      // Wound golden manjha cylinder
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-8, -9, 16, 18, 4);
      ctx.fill();
      ctx.stroke();

      // Diagonal wound string lines
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.1;
      for (let y = -6; y <= 6; y += 4) {
        ctx.beginPath();
        ctx.moveTo(-7, y);
        ctx.lineTo(7, y + 2);
        ctx.stroke();
      }

      // Flanged top & bottom spool discs
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 4, 2);
      ctx.roundRect(-11, 8, 22, 4, 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Wind Gust swirling turquoise-ivory vortex orb
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 36 * pulse);
      aura.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
      aura.addColorStop(0.5, 'rgba(56, 189, 248, 0.42)');
      aura.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 36 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 2.8);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, 12.5, -0.45, 1.35);
        ctx.stroke();
      }

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBirdFlock(ctx: CanvasRenderingContext2D, flock: BirdFlock): void {
    const facing = flock.vx >= 0 ? 1 : -1;
    ctx.save();
    for (const bird of flock.birds) {
      const x = flock.x + bird.offsetX;
      const y = flock.y + bird.offsetY;
      const wingY = Math.sin(bird.flapPhase) * bird.size * 0.9;
      const s = bird.size;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(facing, 1);

      // Subtle sunset back-rim highlight
      ctx.strokeStyle = 'rgba(255, 224, 178, 0.45)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 1.1, wingY - 1);
      ctx.quadraticCurveTo(-s * 0.35, -s * 0.5 + wingY * 0.35, 0, 0);
      ctx.quadraticCurveTo(s * 0.45, -s * 0.5 + wingY * 0.35, s * 1.05, wingY - 1);
      ctx.stroke();

      // Crisp silhouette wings
      ctx.strokeStyle = '#1f1224';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-s * 1.1, wingY);
      ctx.quadraticCurveTo(-s * 0.35, -s * 0.48 + wingY * 0.35, 0, 0);
      ctx.quadraticCurveTo(s * 0.45, -s * 0.48 + wingY * 0.35, s * 1.05, wingY);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawClashHalo(
    ctx: CanvasRenderingContext2D,
    point: Vec2,
    winning: boolean,
    intensity: number,
    time: number
  ): void {
    const r = 22 + Math.sin(time * 42) * 5 + intensity * 16;
    const grad = ctx.createRadialGradient(point.x, point.y, 1, point.x, point.y, r);
    if (winning) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.28, 'rgba(254, 240, 138, 0.9)');
      grad.addColorStop(0.58, 'rgba(249, 115, 22, 0.56)');
      grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    } else {
      grad.addColorStop(0, 'rgba(255, 241, 242, 0.98)');
      grad.addColorStop(0.32, 'rgba(251, 113, 133, 0.85)');
      grad.addColorStop(0.62, 'rgba(225, 29, 72, 0.48)');
      grad.addColorStop(1, 'rgba(225, 29, 72, 0)');
    }
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp hot 4-point starburst flash right at the grinding intersection
    ctx.translate(point.x, point.y);
    ctx.rotate(time * 18);
    const ray = 9 + intensity * 11;
    ctx.strokeStyle = winning ? 'rgba(255, 253, 232, 0.94)' : 'rgba(255, 228, 230, 0.9)';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ray, 0);
    ctx.lineTo(ray, 0);
    ctx.moveTo(0, -ray);
    ctx.lineTo(0, ray);
    ctx.stroke();
    ctx.restore();
  }

  private drawReticle(ctx: CanvasRenderingContext2D, pos: Vec2, player: Kite, time: number): void {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    const r = player.isKheench ? 10 + Math.sin(time * 18) * 1.2 : 14;
    ctx.strokeStyle = player.isKheench
      ? (player.tension > 80 ? 'rgba(251, 113, 133, 0.92)' : 'rgba(253, 224, 71, 0.85)')
      : 'rgba(255, 248, 225, 0.36)';
    ctx.lineWidth = player.isKheench ? 2.0 : 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = player.isKheench ? '#fef08a' : 'rgba(255, 248, 225, 0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTensionVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    tension: number,
    time: number
  ): void {
    const danger = clamp((tension - 80) / 20, 0, 1);
    if (danger <= 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * (16 + danger * 18));
    const alpha = (0.18 + danger * 0.36) * (0.45 + 0.55 * pulse);

    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.30,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.68
    );
    grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    grad.addColorStop(1, `rgba(220, 38, 38, ${alpha})`);

    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}
