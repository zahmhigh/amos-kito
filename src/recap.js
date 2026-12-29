// SWAT_RECAP and SO_CLOSE (Phase 3, Release 1): what the game over card says
// about a swat death or a near miss. Only words and a small picture, worked out
// from what already happened; nothing here touches play.
//
// The game keeps a watch on each swat (watchSwat, stepWatch): the band, the
// height Amos was at when it locked, whether he tapped during the warning, and
// whether he left the band. If the clap catches him, that's the recap.

import { CONFIG } from './config.js';
import { ASSETS, boxesOverlap, drawGhost, drawSprite } from './sprites.js';
import { drawStripes } from './noise.js';

export function watchSwat(swat) {
  return { c: swat.c, lock: swat.y, tapped: false, inside: false, left: false, side: 0, y: swat.y };
}

// One step: is Amos in the band, and has he been out of it since he was in?
export function stepWatch(w, hitbox, band) {
  if (boxesOverlap(hitbox, band)) w.inside = true;
  else if (w.inside) {
    if (!w.left) w.side = hitbox.y + hitbox.h / 2 < w.c ? -1 : 1;
    w.left = true;
  }
}

export function recapText(w) {
  const R = CONFIG.RECAP;
  return w.left ? R.RETURNED : w.tapped ? R.TAPPED : R.STILL;
}

// "2 Bites to tie. 3 to beat 18.", or '' when it wasn't close.
export function closeText(score, target) {
  const C = CONFIG.CLOSE;
  const n = target - score;
  if (!(target > 0) || n < 0 || n > C.WITHIN) return '';
  const t = target.toLocaleString('en-NG');
  if (n === 0) return C.TIED.replace('{target}', t);
  return C.BEHIND.replace('{n}', n).replace('{bites}', n === 1 ? 'Bite' : 'Bites').replace('{m}', n + 1).replace('{target}', t);
}

// The picture: the striped band, the outline where it locked, how Amos went,
// and Amos where the clap found him.
export function drawRecap(canvas, w) {
  const R = CONFIG.RECAP;
  const px = 3; // sharp on phones
  canvas.width = R.W * px;
  canvas.height = R.H * px;
  const ctx = canvas.getContext('2d');
  const k = R.H / R.VIEW;
  const at = (y) => R.H / 2 + (y - w.c) * k;
  const half = (CONFIG.SWAT_BAND_H / 2) * k;
  ctx.scale(px, px);
  ctx.fillStyle = '#23283f';
  ctx.fillRect(0, 0, R.W, R.H);
  const band = { x: 0, y: R.H / 2 - half, w: R.W, h: half * 2 };
  ctx.fillStyle = `rgba(${CONFIG.SWAT_BAND_COLOR},0.5)`;
  ctx.fillRect(band.x, band.y, band.w, band.h);
  drawStripes(ctx, band, 0.6);
  ctx.fillStyle = `rgb(${CONFIG.SWAT_BAND_COLOR})`;
  ctx.fillRect(0, band.y, R.W, 1.5);
  ctx.fillRect(0, band.y + band.h - 1.5, R.W, 1.5);

  const x0 = 34;
  const x1 = R.W - 38;
  const y0 = at(w.lock);
  const y1 = at(w.y);
  drawGhost(ctx, x0, y0, 0.9, k);
  // His way from one to the other: out of the band and back, or straight on.
  ctx.strokeStyle = '#ffe08a';
  ctx.fillStyle = '#ffe08a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.setLineDash([1, 5]);
  const from = x0 + 18;
  const to = x1 - 20;
  const out = w.left ? (w.side < 0 ? -2 : R.H + 2) : (y0 + y1) / 2;
  ctx.beginPath();
  ctx.moveTo(from, y0);
  ctx.quadraticCurveTo((from + to) / 2, w.left ? out + (out - R.H / 2) * 0.7 : out, to, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  if (!w.left && w.tapped) { // the game's own sound rings: he was still tapping
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    for (const r of [15, 20]) {
      ctx.beginPath();
      ctx.arc(x1, y1, r, -0.7, 0.7);
      ctx.moveTo(x1 + r * Math.cos(Math.PI - 0.7), y1 + r * Math.sin(Math.PI - 0.7));
      ctx.arc(x1, y1, r, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
    }
  }
  const a = ASSETS.mosquito;
  ctx.save();
  ctx.translate(x1, y1);
  ctx.scale(k, k);
  drawSprite(ctx, 'mosquito', { x: -a.drawW / 2, y: -a.drawH / 2, w: a.drawW, h: a.drawH });
  ctx.restore();
}
