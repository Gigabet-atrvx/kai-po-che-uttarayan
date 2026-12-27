/**
 * Visual effects & particle engine for Kai Po Che! — Uttarayan Physics Duel.
 * Manages:
 *  - Golden/white/crimson spark bursts at Pench string intersections
 *  - Festive paper confetti on kite cuts
 *  - Floating celebratory banners ("KAI PO CHE!", "QUICK CUT!", etc.)
 *  - Falling feathers on bird-flock bumps
 *  - Wind streaks driven by live wind vectors
 *  - Rising sky lanterns (tukkal) at higher dusk waves
 */

import type { Vec2, WindState } from '../engine/Physics.ts';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotSpeed: number;
  w: number;
  h: number;
  life: number;
  maxLife: number;
  color: string;
  flipPhase: number;
  shape: 'rect' | 'diamond' | 'ribbon';
}

interface Shockwave {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
  color: string;
}

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  phase: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingBanner {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  accent: string;
  scale: number;
}

interface WindStreak {
  x: number;
  y: number;
  length: number;
  alpha: number;
  speedScale: number;
}

interface SkyLantern {
  x: number;
  y: number;
  speedY: number;
  size: number;
  phase: number;
  glow: string;
  ignitedCooldown: number;
}

const CONFETTI_COLORS = [
  '#fbbf24', // Marigold gold
  '#f97316', // Saffron
  '#e11d48', // Rani crimson
  '#14b8a6', // Peacock teal
  '#fef3c7', // Cream ivory
  '#a855f7', // Festive violet
];

export class ParticleSystem {
  private sparks: Spark[] = [];
  private confetti: Confetti[] = [];
  private feathers: Feather[] = [];
  private banners: FloatingBanner[] = [];
  private shockwaves: Shockwave[] = [];
  private windStreaks: WindStreak[] = [];
  private lanterns: SkyLantern[] = [];
  private width = 1280;
  private height = 720;
  private lanternSpawnTimer = 4.5;

  public resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    if (this.windStreaks.length === 0) {
      for (let i = 0; i < 24; i++) {
        this.windStreaks.push(this.createWindStreak(true));
      }
    }
  }

  private createWindStreak(randomPos: boolean): WindStreak {
    return {
      x: randomPos ? Math.random() * this.width : -60,
      y: Math.random() * (this.height * 0.8),
      length: 34 + Math.random() * 68,
      alpha: 0.08 + Math.random() * 0.16,
      speedScale: 1.55 + Math.random() * 1.1,
    };
  }

  public clearCombatEffects(): void {
    this.sparks.length = 0;
    this.confetti.length = 0;
    this.feathers.length = 0;
    this.banners.length = 0;
    this.shockwaves.length = 0;
  }

  /** Emits incandescent golden-orange sparks at a Pench string crossing point. */
  public emitClashSparks(x: number, y: number, winning: boolean, count = 6, intensity = 0.5): void {
    const power = Math.min(1, Math.max(0, intensity));
    const palette = winning
      ? ['#ffffff', '#fef9c3', '#fde047', '#fbbf24', '#f97316', '#ea580c']
      : ['#ffffff', '#fecaca', '#fb7185', '#ef4444', '#f97316'];

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = (105 + power * 140) + Math.random() * (240 + power * 160);
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 3,
        y: y + (Math.random() - 0.5) * 3,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (40 + power * 45),
        life: 0,
        maxLife: 0.16 + Math.random() * (0.24 + power * 0.12),
        size: 1.9 + Math.random() * (2.6 + power * 1.4),
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
  }

  /** Spits subtle hot warning sparks off the player's string when Tension exceeds 80%. */
  public emitOverheatSpark(x: number, y: number): void {
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.6;
    const speed = 45 + Math.random() * 115;
    const palette = ['#ffffff', '#fecaca', '#ff3b5c', '#ef4444', '#fb923c'];
    this.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      life: 0,
      maxLife: 0.16 + Math.random() * 0.18,
      size: 1.6 + Math.random() * 2.0,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }

  /** Spits shimmering golden embers trailing behind the rare Golden Tukkal kite. */
  public emitGoldenTrail(x: number, y: number, wind: WindState): void {
    const palette = ['#ffffff', '#fef08a', '#fbbf24', '#f59e0b'];
    this.sparks.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: wind.vector.x * 0.25 + (Math.random() - 0.5) * 32,
      vy: 14 + Math.random() * 24,
      life: 0,
      maxLife: 0.42 + Math.random() * 0.34,
      size: 2.0 + Math.random() * 2.2,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }

  /** Crisp celebratory pickup sparkle burst for Golden Firki or Wind Gust power-ups. */
  public emitPowerUpBurst(x: number, y: number, type: 'firki' | 'gust'): void {
    const palette =
      type === 'firki'
        ? ['#ffffff', '#fef08a', '#fbbf24', '#f59e0b']
        : ['#ffffff', '#e0f2fe', '#7dd3fc', '#38bdf8', '#2dd4bf'];
    this.emitShockwave(x, y, type === 'firki' ? '#fde047' : '#7dd3fc', 96);
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.2;
      const speed = 90 + Math.random() * 195;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.28,
        size: 2.2 + Math.random() * 2.5,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
  }

  /** Subtle white-gold sparkler flare waved by rooftop Agaasi spectators after a cut. */
  public emitSparkler(x: number, y: number): void {
    const palette = ['#ffffff', '#fef08a', '#fbbf24'];
    const ang = Math.random() * Math.PI * 2;
    const spd = 24 + Math.random() * 68;
    this.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 24,
      life: 0,
      maxLife: 0.22 + Math.random() * 0.2,
      size: 1.6 + Math.random() * 1.4,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }

  /** Launches a multi-ring festive firework burst (Victory screen & level clears). */
  public emitFirework(x: number, y: number): void {
    const palettes = [
      ['#ffffff', '#fef08a', '#fbbf24', '#f97316'],
      ['#ffffff', '#fecdd3', '#fb7185', '#e11d48'],
      ['#ffffff', '#e0f2fe', '#38bdf8', '#14b8a6'],
      ['#ffffff', '#f5d0fe', '#c084fc', '#fde047'],
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];
    this.emitShockwave(x, y, pal[2], 92);
    const rays = 30;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const spd = 120 + Math.random() * 145;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        size: 2.3 + Math.random() * 2.1,
        color: pal[i % pal.length],
      });
    }
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 110;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        w: 6,
        h: 3.5,
        life: 0,
        maxLife: 1.5 + Math.random() * 0.8,
        color: pal[i % pal.length],
        flipPhase: Math.random() * Math.PI * 2,
        shape: 'diamond',
      });
    }
  }

  /** Emits an expanding shockwave ring right at a string snap/cut point. */
  public emitShockwave(x: number, y: number, color = '#fde047', maxRadius = 86): void {
    this.shockwaves.push({
      x,
      y,
      life: 0,
      maxLife: 0.36,
      maxRadius,
      color,
    });
  }

  /** Huge celebratory confetti + ribbon streamer + sparkle burst when a kite is cut! */
  public emitCutCelebration(x: number, y: number, isBoss: boolean, isRaja = false): void {
    const confettiCount = isRaja ? 132 : isBoss ? 86 : 52;
    const shapes: Confetti['shape'][] = ['rect', 'diamond', 'ribbon'];
    for (let i = 0; i < confettiCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 95 + Math.random() * (isRaja ? 460 : isBoss ? 390 : 295);
      const shape = shapes[i % 5 === 0 ? 2 : i % 2];
      this.confetti.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (80 + Math.random() * (isRaja ? 190 : 145)),
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * (shape === 'ribbon' ? 10 : 15),
        w: shape === 'ribbon' ? 13 + Math.random() * 9 : 6 + Math.random() * 6,
        h: shape === 'ribbon' ? 2.6 : 4 + Math.random() * 4,
        life: 0,
        maxLife: 1.35 + Math.random() * (isRaja ? 1.75 : 1.25),
        color:
          (isBoss || isRaja) && Math.random() < 0.55
            ? (Math.random() < 0.5 ? '#fde047' : isRaja ? '#ef4444' : '#f59e0b')
            : CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        flipPhase: Math.random() * Math.PI * 2,
        shape,
      });
    }

    this.emitShockwave(x, y, isRaja ? '#fef08a' : isBoss ? '#fde047' : '#fff8e1', isRaja ? 168 : isBoss ? 128 : 88);
    if (isRaja) {
      this.emitShockwave(x, y, '#f43f5e', 112);
    }
    this.emitClashSparks(x, y, true, isRaja ? 44 : isBoss ? 34 : 22, 1.0);
  }

  /** Loose drifting feathers when a kite strikes a bird flock. */
  public emitFeathers(x: number, y: number, count = 10): void {
    const colors = ['#f8fafc', '#e2e8f0', '#cbd5e1', '#94a3b8'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 90;
      this.feathers.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 25,
        rot: Math.random() * Math.PI * 2,
        phase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.7,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  /** Spawns a crisp floating banner such as "KAI PO CHE!" */
  public emitBanner(
    text: string,
    x: number,
    y: number,
    options?: { subtext?: string; color?: string; accent?: string; scale?: number; duration?: number }
  ): void {
    this.banners.push({
      text,
      subtext: options?.subtext,
      x: Math.max(120, Math.min(this.width - 120, x)),
      y: Math.max(96, Math.min(this.height - 150, y)),
      vy: -56,
      life: 0,
      maxLife: options?.duration ?? 1.45,
      color: options?.color ?? '#fff8e1',
      accent: options?.accent ?? '#f59e0b',
      scale: options?.scale ?? 1.0,
    });
  }

  /** Emits a crisp ivory-cyan corkscrew spiral trail during a Thumka dodge flick. */
  public emitThumkaSpiral(x: number, y: number): void {
    const palette = ['#ffffff', '#e0f2fe', '#7dd3fc', '#fde047'];
    this.emitShockwave(x, y, '#7dd3fc', 64);
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      const ang = t * Math.PI * 3.5;
      const r = 10 + t * 24;
      this.sparks.push({
        x: x + Math.cos(ang) * r,
        y: y + Math.sin(ang) * r * 0.6 + t * 28,
        vx: Math.cos(ang + Math.PI * 0.5) * 90,
        vy: 60 + Math.random() * 65,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.16,
        size: 2.0 + Math.random() * 1.4,
        color: palette[i % palette.length],
      });
    }
  }

  /** Emits rising golden-orange embers along an ignited Agni Manjha string. */
  public emitAgniEmber(x: number, y: number): void {
    const palette = ['#ffffff', '#fef08a', '#fb923c', '#f97316', '#ef4444'];
    this.sparks.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 44,
      vy: -85 - Math.random() * 95,
      life: 0,
      maxLife: 0.28 + Math.random() * 0.26,
      size: 2.0 + Math.random() * 2.2,
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }

  /**
   * Tests whether the player's string polyline intersects a rising Night Tukkal lantern.
   * When hit, flares the lantern with a brief cooldown and returns its world position
   * so Agni Manjha ignites cleanly.
   */
  public checkStringLanternIgnition(poly: Vec2[]): Vec2 | null {
    if (poly.length < 2 || this.lanterns.length === 0) return null;
    for (const l of this.lanterns) {
      if (l.ignitedCooldown > 0) continue;
      const hitDist = l.size * 2.1 + 14;
      const hitDistSq = hitDist * hitDist;
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i];
        const b = poly[i + 1];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const lenSq = abx * abx + aby * aby;
        const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, ((l.x - a.x) * abx + (l.y - a.y) * aby) / lenSq)) : 0;
        const px = a.x + t * abx;
        const py = a.y + t * aby;
        const dx = l.x - px;
        const dy = l.y - py;
        if (dx * dx + dy * dy <= hitDistSq) {
          l.ignitedCooldown = 5.0;
          this.emitShockwave(l.x, l.y, '#fb923c', 74);
          for (let k = 0; k < 14; k++) this.emitAgniEmber(l.x, l.y);
          return { x: l.x, y: l.y };
        }
      }
    }
    return null;
  }

  /**
   * Updates sky streaks, particles & rising sky lanterns (Tukkals).
   * `nightFactor` [0..1] scales up glowing Tukkal count vividly during Night Uttarayan.
   */
  public update(dt: number, wind: WindState, nightFactor: number): void {
    // Wind streaks
    for (const s of this.windStreaks) {
      s.x += wind.vector.x * s.speedScale * dt;
      s.y += wind.vector.y * s.speedScale * dt;

      if (s.x > this.width + 90) s.x = -90;
      else if (s.x < -90) s.x = this.width + 90;
      if (s.y < -60) s.y = this.height * 0.78;
      else if (s.y > this.height * 0.82) s.y = -30;
    }

    // Rising sky lanterns (Tukkals) illuminate the sky as sunset deepens into Night Uttarayan.
    this.lanternSpawnTimer -= dt;
    const maxLanterns = nightFactor > 0.1 ? Math.floor(4 + nightFactor * 16) : 0;
    if (maxLanterns > 0 && this.lanterns.length < maxLanterns && this.lanternSpawnTimer <= 0) {
      this.lanternSpawnTimer = Math.max(0.55, 2.4 - nightFactor * 1.7) + Math.random() * 0.9;
      this.lanterns.push({
        x: Math.random() * this.width,
        y: this.height * 0.86,
        speedY: 16 + Math.random() * 18,
        size: 5 + Math.random() * (4.5 + nightFactor * 3.5),
        phase: Math.random() * Math.PI * 2,
        glow: Math.random() < 0.55 ? '#ffcf6b' : '#ff9f43',
        ignitedCooldown: 0,
      });
    }
    for (let i = this.lanterns.length - 1; i >= 0; i--) {
      const l = this.lanterns[i];
      if (l.ignitedCooldown > 0) l.ignitedCooldown = Math.max(0, l.ignitedCooldown - dt);
      l.phase += dt * 1.4;
      l.y -= l.speedY * dt;
      l.x += (wind.vector.x * 0.2 + Math.sin(l.phase) * 9) * dt;
      if (l.y < -40 || l.x < -40 || l.x > this.width + 40) {
        this.lanterns.splice(i, 1);
      }
    }

    // Shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      }
    }

    // Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += 420 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }

    // Confetti
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vx += (wind.vector.x * 0.85 - c.vx * 1.6) * dt;
      c.vy += (210 - c.vy * 0.7) * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.rotSpeed * dt;
      c.flipPhase += dt * 9.5;
    }

    // Feathers
    for (let i = this.feathers.length - 1; i >= 0; i--) {
      const f = this.feathers[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        this.feathers.splice(i, 1);
        continue;
      }
      f.phase += dt * 5.2;
      f.vx += (wind.vector.x * 0.5 + Math.sin(f.phase) * 35 - f.vx * 1.9) * dt;
      f.vy += (68 - f.vy * 1.6) * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot = Math.sin(f.phase) * 0.8;
    }

    // Floating banners
    for (let i = this.banners.length - 1; i >= 0; i--) {
      const b = this.banners[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.banners.splice(i, 1);
        continue;
      }
      b.y += b.vy * dt;
      b.vy *= Math.exp(-dt * 2.1);
    }
  }

  /** Renders subtle wind streaks & distant rising sky lanterns behind gameplay kites. */
  public drawBackdropEffects(ctx: CanvasRenderingContext2D, wind: WindState, lanternsIgnitable = false): void {
    // Wind streaks
    const angle = wind.angle;
    const speedFactor = Math.min(1.6, Math.max(0.6, wind.speed / 72));
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    ctx.save();
    ctx.lineCap = 'round';
    for (const s of this.windStreaks) {
      const len = s.length * speedFactor;
      const grad = ctx.createLinearGradient(
        s.x,
        s.y,
        s.x + cos * len,
        s.y + sin * len
      );
      grad.addColorStop(0, 'rgba(255, 245, 220, 0)');
      grad.addColorStop(0.5, `rgba(255, 245, 220, ${s.alpha * speedFactor})`);
      grad.addColorStop(1, 'rgba(255, 245, 220, 0)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + cos * len, s.y + sin * len);
      ctx.stroke();
    }

    // Distant warm glowing sky lanterns (ringed subtly when ignitable for Agni Manjha!)
    for (const l of this.lanterns) {
      const isCooling = l.ignitedCooldown > 0;
      const rad = ctx.createRadialGradient(l.x, l.y, 0.5, l.x, l.y, l.size * (lanternsIgnitable && !isCooling ? 4.4 : 3.8));
      rad.addColorStop(0, lanternsIgnitable && !isCooling ? 'rgba(255, 248, 200, 0.98)' : 'rgba(255, 240, 175, 0.9)');
      rad.addColorStop(0.35, 'rgba(255, 168, 76, 0.38)');
      rad.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.size * (lanternsIgnitable && !isCooling ? 4.4 : 3.8), 0, Math.PI * 2);
      ctx.fill();

      if (lanternsIgnitable && !isCooling) {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.46)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.size * 1.9, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isCooling ? '#fb923c' : l.glow;
      ctx.beginPath();
      ctx.roundRect(l.x - l.size * 0.45, l.y - l.size * 0.65, l.size * 0.9, l.size * 1.25, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Renders sparks, confetti, feathers, and bold celebratory banners in foreground. */
  public drawForegroundEffects(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Feathers
    for (const f of this.feathers) {
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Confetti (kite paper rectangles, diamonds & fluttering ribbons)
    for (const c of this.confetti) {
      const alpha = Math.max(0, 1 - Math.pow(c.life / c.maxLife, 1.8));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.cos(c.flipPhase));
      ctx.fillStyle = c.color;
      if (c.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -c.h * 0.85);
        ctx.lineTo(c.w * 0.6, 0);
        ctx.lineTo(0, c.h * 0.85);
        ctx.lineTo(-c.w * 0.6, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      }
      ctx.restore();
    }

    // Expanding shockwave rings on cuts/snaps
    for (const sw of this.shockwaves) {
      const t = sw.life / sw.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const r = 6 + easeOut * sw.maxRadius;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.9);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1.2, (1 - t) * 6.5);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sparks (incandescent streaks + hot core flare)
    ctx.lineCap = 'round';
    for (const sp of this.sparks) {
      const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = sp.size;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - sp.vx * 0.042, sp.y - sp.vy * 0.042);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating celebratory banners
    for (const b of this.banners) {
      const t = b.life / b.maxLife;
      const pop = t < 0.14 ? 0.4 + Math.sin((t / 0.14) * (Math.PI * 0.5)) * 0.78 : t < 0.24 ? 1.18 - ((t - 0.14) / 0.1) * 0.18 : 1.0;
      const alpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x, b.y);
      ctx.scale(pop * b.scale, pop * b.scale);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 32px "Palatino Linotype", "Book Antiqua", Georgia, serif';

      // Crisp thick dark-saffron stroke for effortless sunset readability
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(42, 16, 26, 0.85)';
      ctx.strokeText(b.text, 0, 0);

      // Subtle glowing accent drop
      ctx.shadowColor = b.accent;
      ctx.shadowBlur = 16;
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, 0);
      ctx.shadowBlur = 0;

      if (b.subtext) {
        ctx.font = '700 14px "Avenir Next", "Segoe UI", system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(28, 12, 22, 0.85)';
        ctx.strokeText(b.subtext, 0, 28);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(b.subtext, 0, 28);
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
