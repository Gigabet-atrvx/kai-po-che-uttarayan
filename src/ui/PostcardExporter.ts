/**
 * Instant PNG Victory/Summary Postcard exporter for Kai Po Che! — Uttarayan Physics Duel.
 * Draws a clean festival postcard onto an offscreen canvas and triggers download via data URL.
 */

import type { RankGrade } from '../data/Catalog.ts';

export interface PostcardData {
  score: number;
  highScore: number;
  kitesCut: number;
  bestStreak: number;
  rankGrade: RankGrade;
  bossesDefeated: string[];
  modeLabel: string;
  isVictory: boolean;
}

/** Generates and downloads a shareable 1200x630 Uttarayan PNG postcard. */
export function exportUttarayanPostcard(data: PostcardData): void {
  const w = 1200;
  const h = 630;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Sunset-to-starlight festive sky backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (data.isVictory) {
    sky.addColorStop(0, '#111033');
    sky.addColorStop(0.45, '#591b42');
    sky.addColorStop(0.78, '#b43e2c');
    sky.addColorStop(1, '#f59e0b');
  } else {
    sky.addColorStop(0, '#1c1f4a');
    sky.addColorStop(0.45, '#7c325f');
    sky.addColorStop(0.78, '#d95e3a');
    sky.addColorStop(1, '#fbbf24');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Glowing low sun orb
  const sunGrad = ctx.createRadialGradient(w * 0.78, h * 0.62, 18, w * 0.78, h * 0.62, 260);
  sunGrad.addColorStop(0, 'rgba(255, 249, 200, 0.86)');
  sunGrad.addColorStop(0.4, 'rgba(251, 191, 36, 0.28)');
  sunGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.62, 260, 0, Math.PI * 2);
  ctx.fill();

  // Subtle decorative stars
  ctx.fillStyle = '#fffbeb';
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 197 + 41) % (w - 80)) + 40;
    const sy = ((i * 89 + 29) % 210) + 28;
    ctx.globalAlpha = 0.25 + ((i * 37) % 55) / 100;
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 3) + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Ahmedabad skyline silhouette strip at bottom
  ctx.fillStyle = '#180c20';
  ctx.fillRect(0, h - 78, w, 78);
  const blocks = [0, 95, 170, 265, 360, 460, 560, 675, 780, 880, 995, 1090];
  blocks.forEach((bx, idx) => {
    const bh = 40 + ((idx * 29) % 56);
    ctx.fillRect(bx, h - 78 - bh, 86, bh + 10);
    if (idx % 4 === 1) {
      ctx.beginPath();
      ctx.arc(bx + 43, h - 78 - bh, 32, Math.PI, 0);
      ctx.fill();
    }
  });

  // Fairy lights garland along top corners
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.quadraticCurveTo(w * 0.5, 96, w, 40);
  ctx.stroke();

  // Ornate gold double frame border
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, w - 52, h - 52);
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Decorative diamond kite illustration on right
  ctx.save();
  ctx.translate(930, 285);
  ctx.rotate(0.18);
  ctx.fillStyle = '#0c7c96';
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -110);
  ctx.lineTo(86, 0);
  ctx.lineTo(0, 118);
  ctx.lineTo(-86, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-84, -8);
  ctx.lineTo(0, -64);
  ctx.lineTo(84, -8);
  ctx.lineTo(0, 22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Typography header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 19px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`AHMEDABAD · MAKAR SANKRANTI · ${data.modeLabel.toUpperCase()}`, 76, 98);

  ctx.fillStyle = '#fffdf0';
  ctx.font = '900 64px "Palatino Linotype", Georgia, serif';
  ctx.fillText(data.isVictory ? 'UTTARAYAN CHAMPION!' : 'KAI PO CHE!', 76, 174);

  // Big Score block
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', 76, 236);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px "Palatino Linotype", Georgia, serif';
  ctx.fillText(data.score.toLocaleString(), 76, 322);

  // Rank Grade Medal Badge
  ctx.save();
  ctx.translate(640, 272);
  ctx.fillStyle = data.rankGrade === 'S' ? '#fde047' : data.rankGrade === 'A' ? '#fb923c' : '#38bdf8';
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#241008';
  ctx.font = '800 14px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('RANK', 0, -24);
  ctx.font = '900 54px "Palatino Linotype", Georgia, serif';
  ctx.fillText(data.rankGrade, 0, 12);
  ctx.restore();

  // Stat pills
  const stats = [
    { label: 'KITES CUT', val: String(data.kitesCut) },
    { label: 'BEST STREAK', val: `×${data.bestStreak}` },
    { label: 'HIGH SCORE', val: data.highScore.toLocaleString() },
  ];
  stats.forEach((st, i) => {
    const sx = 76 + i * 206;
    ctx.fillStyle = 'rgba(20, 9, 26, 0.72)';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(sx, 366, 186, 86, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 13px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(st.label, sx + 18, 396);
    ctx.fillStyle = '#fffdf0';
    ctx.font = '900 32px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(st.val, sx + 18, 434);
  });

  // Bosses Defeated line
  const bossText =
    data.bossesDefeated.length > 0
      ? `Bosses Defeated: ${data.bossesDefeated.join(' · ')}`
      : 'Master of Kheench & Dheel over Ahmedabad’s Rooftops';
  ctx.fillStyle = '#ffefd2';
  ctx.font = '600 20px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(bossText, 76, 498);

  // Tilted festive "KAI PO CHE!" rubber stamp
  ctx.save();
  ctx.translate(955, 456);
  ctx.rotate(-0.16);
  ctx.strokeStyle = '#fde047';
  ctx.fillStyle = 'rgba(225, 29, 72, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-130, -34, 260, 68, 12);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf0';
  ctx.font = '900 30px "Palatino Linotype", Georgia, serif';
  ctx.fillText('KAI PO CHE!', 0, 2);
  ctx.restore();

  // Trigger download cleanly
  try {
    const link = document.createElement('a');
    link.download = `kai-po-che-${data.rankGrade}-${data.score}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Ignore blocked programmatic downloads silently.
  }
}
