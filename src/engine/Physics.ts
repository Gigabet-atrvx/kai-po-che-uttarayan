/**
 * Core 2D physics helpers for Kai Po Che! — Uttarayan Physics Duel.
 * Covers vector math, dynamic wind field simulation, kite aerodynamics,
 * hyperbolic catenary string sampling, Verlet ribbon tail integration,
 * and segment-segment line intersection (Pench clash detection).
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface VerletNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

export interface SegmentIntersection {
  point: Vec2;
  /** Parametric position [0..1] along segment AB. */
  tA: number;
  /** Parametric position [0..1] along segment CD. */
  tB: number;
  /** Global index of the intersecting segment on polyline A. */
  segIndexA: number;
  /** Global index of the intersecting segment on polyline B. */
  segIndexB: number;
}

export interface WindState {
  /** Current smoothed wind velocity in pixels/sec. */
  vector: Vec2;
  /** Angle in radians (0 = East/Right, PI/2 = South/Down). */
  angle: number;
  /** Speed magnitude in pixels/sec. */
  speed: number;
  /** Target wind vector after shift transition completes. */
  targetAngle: number;
  targetSpeed: number;
  /** Seconds remaining until the next wind shift. */
  shiftTimer: number;
  /** Duration of the current wind interval (15..20 seconds). */
  shiftInterval: number;
  /** Subtle gust oscillator phase. */
  gustPhase: number;
  /** Normalized gust pulse (-1..1). */
  gustFactor: number;
  /** True right after a shift triggered so UI can announce it. */
  justShifted: boolean;
}

/** Basic vector helpers */
export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function vecLength(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function vecDistance(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function createWindState(): WindState {
  const initialAngle = -0.35 + (Math.random() - 0.5) * 0.5;
  const initialSpeed = 62 + Math.random() * 28;
  const interval = 15 + Math.random() * 5;
  return {
    vector: {
      x: Math.cos(initialAngle) * initialSpeed,
      y: Math.sin(initialAngle) * initialSpeed,
    },
    angle: initialAngle,
    speed: initialSpeed,
    targetAngle: initialAngle,
    targetSpeed: initialSpeed,
    shiftTimer: interval,
    shiftInterval: interval,
    gustPhase: Math.random() * Math.PI * 2,
    gustFactor: 0,
    justShifted: false,
  };
}

/**
 * Updates the festival wind field. Shifts direction every 15–20 seconds
 * while keeping angles mostly cross-sky (never straight down into rooftops)
 * so kites always catch satisfying lift.
 */
export function updateWind(wind: WindState, dt: number): void {
  wind.justShifted = false;
  wind.shiftTimer -= dt;
  wind.gustPhase += dt * 1.15;
  wind.gustFactor = Math.sin(wind.gustPhase) * 0.65 + Math.sin(wind.gustPhase * 2.3 + 1.1) * 0.35;

  if (wind.shiftTimer <= 0) {
    // Choose a noticeably different wind direction biased upward or sideways.
    let nextAngle = wind.targetAngle;
    let tries = 0;
    while (tries < 10) {
      const candidate =
        Math.random() < 0.5
          ? -Math.PI * (0.04 + Math.random() * 0.34) // Right / NE breeze
          : -Math.PI * (0.66 + Math.random() * 0.30); // Left / NW breeze
      const delta = Math.abs(Math.atan2(Math.sin(candidate - wind.targetAngle), Math.cos(candidate - wind.targetAngle)));
      if (delta > 0.55 || tries === 9) {
        nextAngle = candidate;
        break;
      }
      tries++;
    }

    wind.targetAngle = nextAngle;
    wind.targetSpeed = 52 + Math.random() * 58;
    wind.shiftInterval = 15 + Math.random() * 5;
    wind.shiftTimer = wind.shiftInterval;
    wind.justShifted = true;
  }

  // Smooth exponential transition toward target vector.
  const blend = 1 - Math.exp(-dt * 1.25);
  wind.angle = lerpAngle(wind.angle, wind.targetAngle, blend);
  wind.speed = lerp(wind.speed, wind.targetSpeed, blend);

  const gustedSpeed = Math.max(28, wind.speed * (1 + wind.gustFactor * 0.22));
  wind.vector.x = Math.cos(wind.angle) * gustedSpeed;
  wind.vector.y = Math.sin(wind.angle) * gustedSpeed;
}

/**
 * Generates a realistic catenary string curve (`y = a cosh(x / a)` normalized profile)
 * connecting `anchor` (rooftop firki) to `kiteKnot` (bridle point on the kite).
 *
 * When slack (Dheel), gravity + wind bow the string into a graceful belly.
 * When pulled taut (Kheench), tension collapses the belly into a razor-straight edge.
 * Both rendering and Pench intersection read these exact sampled points.
 */
export function computeCatenaryString(
  out: Vec2[],
  anchor: Vec2,
  kiteKnot: Vec2,
  tensionRatio: number,
  isKheench: boolean,
  wind: Vec2,
  time: number,
  segments = 16
): void {
  const dx = kiteKnot.x - anchor.x;
  const dy = kiteKnot.y - anchor.y;
  const chordLen = Math.hypot(dx, dy);

  const needed = segments + 1;
  while (out.length < needed) {
    out.push({ x: 0, y: 0 });
  }
  out.length = needed;

  if (chordLen < 1) {
    for (let i = 0; i < needed; i++) {
      out[i].x = anchor.x;
      out[i].y = anchor.y;
    }
    return;
  }

  // Perpendicular unit vector (rotated 90 degrees).
  const nx = -dy / chordLen;
  const ny = dx / chordLen;

  // Slackness falls sharply when pulling Kheench or holding high tension.
  const tautFactor = clamp(tensionRatio * 0.72 + (isKheench ? 0.52 : 0), 0, 0.96);
  const slack = 1 - tautFactor;

  // Gravity pulls downward while wind blows belly sideways.
  const windMag = Math.hypot(wind.x, wind.y);
  const windNormX = windMag > 1 ? wind.x / windMag : 0.6;
  const windNormY = windMag > 1 ? wind.y / windMag : -0.15;

  // Project combined gravity + wind belly direction onto chord normal for clean sag.
  const forceX = windNormX * 0.72;
  const forceY = 1.05 + windNormY * 0.35;
  const signedNormal = nx * forceX + ny * forceY;

  // Guarantee noticeable natural droop even when kite is directly overhead.
  const sagSign = Math.abs(signedNormal) < 0.18 ? (wind.x >= 0 ? 1 : -1) : Math.sign(signedNormal);
  const sagStrength = Math.max(0.28, Math.min(1.15, Math.abs(signedNormal) + 0.25));

  // Maximum perpendicular belly amplitude in pixels.
  const maxSag = Math.min(155, chordLen * (0.015 + 0.21 * slack * slack)) * sagStrength;

  // Catenary shape steepness parameter `k` (higher when slack).
  const k = lerp(0.55, 2.35, slack);
  const coshK = Math.cosh(k);
  const denom = Math.max(0.0001, coshK - 1);

  // Harmonic string vibration escalates continuously with Tension, shuddering violently above 80%.
  const over80 = tensionRatio > 0.8 ? (tensionRatio - 0.8) / 0.2 : 0;
  const vibAmp =
    (isKheench ? 1.1 : 0.35) +
    tensionRatio * tensionRatio * 3.8 +
    over80 * 3.4;
  const vibFreq = isKheench || tensionRatio > 0.55 ? 46 + tensionRatio * 34 + over80 * 24 : 11;

  for (let i = 0; i < needed; i++) {
    const t = i / segments;
    const xNorm = t * 2 - 1; // [-1 .. 1]
    // Normalized inverted hyperbolic cosine curve: 0 at both ends, 1 at midpoint.
    const catenaryProfile = (coshK - Math.cosh(k * xNorm)) / denom;
    const env = Math.sin(t * Math.PI);
    const primaryVib = Math.sin(time * vibFreq + t * (9.5 + over80 * 8.0));
    const dangerHarmonic = over80 > 0 ? Math.sin(time * (vibFreq * 1.73) - t * 19.0) * 0.6 * over80 : 0;
    const vibration = env * (primaryVib + dangerHarmonic) * vibAmp;

    const offset = catenaryProfile * maxSag * sagSign + vibration;
    out[i].x = anchor.x + dx * t + nx * offset;
    out[i].y = anchor.y + dy * t + ny * offset;
  }
}

/**
 * Exact 2D segment-to-segment intersection test between AB and CD.
 * Returns null if segments are parallel or do not overlap strictly.
 */
export function intersectSegments(
  a: Vec2,
  b: Vec2,
  c: Vec2,
  d: Vec2
): { point: Vec2; tA: number; tB: number } | null {
  const rX = b.x - a.x;
  const rY = b.y - a.y;
  const sX = d.x - c.x;
  const sY = d.y - c.y;

  const rxs = rX * sY - rY * sX;
  if (Math.abs(rxs) < 1e-6) {
    return null;
  }

  const qpx = c.x - a.x;
  const qpy = c.y - a.y;

  const tA = (qpx * sY - qpy * sX) / rxs;
  const tB = (qpx * rY - qpy * rX) / rxs;

  if (tA >= 0 && tA <= 1 && tB >= 0 && tB <= 1) {
    return {
      point: { x: a.x + tA * rX, y: a.y + tA * rY },
      tA,
      tB,
    };
  }
  return null;
}

/**
 * Finds the highest-priority intersection between two kite string polylines.
 * Skips the bottom `skipBaseSegments` near rooftop anchors to prevent unfair cuts
 * right at the flyer's hands.
 */
export function findStringIntersection(
  polyA: Vec2[],
  polyB: Vec2[],
  skipBaseSegments = 2
): SegmentIntersection | null {
  const startA = Math.min(skipBaseSegments, Math.max(0, polyA.length - 2));
  const startB = Math.min(skipBaseSegments, Math.max(0, polyB.length - 2));

  // Scan from kite tip downward so high-visibility sky crossings take precedence.
  for (let i = polyA.length - 2; i >= startA; i--) {
    const a1 = polyA[i];
    const a2 = polyA[i + 1];
    const minAx = Math.min(a1.x, a2.x);
    const maxAx = Math.max(a1.x, a2.x);
    const minAy = Math.min(a1.y, a2.y);
    const maxAy = Math.max(a1.y, a2.y);

    for (let j = polyB.length - 2; j >= startB; j--) {
      const b1 = polyB[j];
      const b2 = polyB[j + 1];

      // Fast AABB reject.
      if (
        maxAx < Math.min(b1.x, b2.x) ||
        minAx > Math.max(b1.x, b2.x) ||
        maxAy < Math.min(b1.y, b2.y) ||
        minAy > Math.max(b1.y, b2.y)
      ) {
        continue;
      }

      const hit = intersectSegments(a1, a2, b1, b2);
      if (hit) {
        return {
          point: hit.point,
          tA: hit.tA,
          tB: hit.tB,
          segIndexA: i,
          segIndexB: j,
        };
      }
    }
  }
  return null;
}

/**
 * Integrates a Verlet ribbon tail anchored at `(rootX, rootY)` with wind flutter,
 * gravity, aerodynamic drag, and exact distance-constraint relaxation.
 */
export function updateVerletTail(
  nodes: VerletNode[],
  rootX: number,
  rootY: number,
  segmentLength: number,
  wind: Vec2,
  kiteVel: Vec2,
  dt: number,
  time: number,
  phaseOffset: number,
  cutFree: boolean
): void {
  if (nodes.length === 0) return;

  const clampedDt = Math.min(dt, 0.033);
  const dtSq = clampedDt * clampedDt;
  const damping = 0.90;

  // Compute subtle flutter direction perpendicular to wind.
  const wMag = Math.max(1, Math.hypot(wind.x, wind.y));
  const perpX = -wind.y / wMag;
  const perpY = wind.x / wMag;

  // Pin root node to kite bottom tip.
  nodes[0].x = rootX;
  nodes[0].y = rootY;
  nodes[0].oldX = rootX;
  nodes[0].oldY = rootY;

  for (let i = 1; i < nodes.length; i++) {
    const node = nodes[i];
    const vx = (node.x - node.oldX) * damping;
    const vy = (node.y - node.oldY) * damping;

    node.oldX = node.x;
    node.oldY = node.y;

    const flutterWave = Math.sin(time * 9.5 + i * 0.95 + phaseOffset) * (360 + wMag * 3.8);
    const dragBoost = cutFree ? 1.45 : 1.0;

    // Combine wind push, slight downward gravity, opposite kite slipstream, and ribbon flutter.
    const ax = (wind.x * 8.2 - kiteVel.x * 0.55) * dragBoost + perpX * flutterWave;
    const ay = 340 + (wind.y * 5.8 - kiteVel.y * 0.45) * dragBoost + perpY * flutterWave;

    node.x += vx + ax * dtSq;
    node.y += vy + ay * dtSq;
  }

  // Distance constraint relaxation passes.
  for (let iter = 0; iter < 4; iter++) {
    nodes[0].x = rootX;
    nodes[0].y = rootY;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - segmentLength) / dist;

      if (i === 0) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.5;
        a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5;
        b.y -= dy * diff * 0.5;
      }
    }
  }
}

/**
 * Evaluates a kite's instantaneous cutting power during a Pench string clash.
 * Combines active Kheench state, tension charge, and relative approach speed.
 */
export function calculatePenchPower(
  isKheench: boolean,
  tensionRatio: number,
  relativeSpeed: number,
  kiteStrengthBonus: number
): number {
  const activeBonus = isKheench ? 52 + tensionRatio * 68 : 14 + tensionRatio * 20;
  const speedBonus = clamp(relativeSpeed * 0.115, 0, 52);
  return activeBonus + speedBonus + kiteStrengthBonus;
}
