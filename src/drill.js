// "Wake Oga", the buzz drill (BUZZ_DRILL, Phase 3 Release 2): practice for the
// swat, picked from the Rooms sheet. Its course is DrillCourse in src/course.js:
// the same gaps every time, normal flaps, nothing else in the room.
//
//   fly      gaps 1-6. In gap 4 there's a white ear. Miss it and nothing happens.
//   swat     touching the ear starts the game's own swat at Amos's height.
//   slap     the clap missed him: Oga has slapped his own cheek.
//   tired    "Oga don tire": flaps make no noise for TIRED_S.
//   over     back to normal; the drill ends.
//
// No Bites, best, missions, days played or leaderboard: the game leaves all of
// those alone in mode 'drill'.

import { CONFIG } from './config.js';

const D = CONFIG.DRILL;
const W = CONFIG.WIDTH;

export function calmMotion() {
  return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const pictures = {};
function picture(file) {
  if (!file) return null;
  if (!pictures[file]) {
    pictures[file] = new Image();
    pictures[file].src = file;
  }
  return pictures[file].complete && pictures[file].naturalWidth ? pictures[file] : null;
}

// Closest a point moving in a straight line from (x0,y0) to (x1,y1) comes to (0,0).
export function sweptDistance(x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = dx * dx + dy * dy;
  const t = len ? Math.min(1, Math.max(0, -(x0 * dx + y0 * dy) / len)) : 0;
  return Math.hypot(x0 + t * dx, y0 + t * dy);
}

export class Drill {
  constructor() {
    this.phase = 'fly';
    this.t = 0;
    this.time = 0;
    this.ear = 'ahead';   // 'ahead' | 'touched' | 'missed'
    this.dodged = false;
    picture(D.ART.SLAP);  // ready by the time they're needed
    picture(D.ART.TIRED);
  }

  // The ear's centre now, or null.
  earAt(obstacles) {
    if (this.ear !== 'ahead') return null;
    const p = obstacles.pairs.find((q) => q.index === D.EAR_PAIR);
    return p ? { x: p.x + CONFIG.OBSTACLE_WIDTH / 2, y: (p.gapTop + p.gapBottom) / 2 - D.EAR_UP } : null;
  }

  // One playing step, after the obstacles, Amos and the swat have moved and
  // only if he hit nothing. Returns 'touch', 'tired', 'done' or ''.
  step(dt, { obstacles, m, prevY, noise }) {
    this.time += dt;
    this.t += dt;
    if (this.ear === 'ahead') {
      const e = this.earAt(obstacles);
      if (e) {
        const dx = obstacles.speed * dt;
        if (sweptDistance(m.x - e.x - dx, prevY - e.y, m.x - e.x, m.y - e.y) <= D.EAR_R) {
          this.ear = 'touched';
          this.go('swat');
          return 'touch';
        }
        if (e.x < m.x - D.EAR_R) this.ear = 'missed';
      }
    }
    if (this.phase === 'slap' && this.t >= D.SLAP_S) {
      this.go('tired');
      noise.tired = D.TIRED_S;
      return 'tired';
    }
    if (this.phase === 'tired') {
      noise.tired = Math.max(0, D.TIRED_S - this.t);
      if (!noise.tired) this.go('over');
    }
    const free = this.phase === 'over' || (this.phase === 'fly' && this.ear === 'missed');
    return free && obstacles.passedCount >= D.GAPS ? 'done' : '';
  }

  go(phase) {
    this.phase = phase;
    this.t = 0;
  }

  // The clap closed without him.
  dodge() {
    this.dodged = true;
    this.go('slap');
  }

  // Behind Amos, over the obstacles.
  drawEar(ctx, obstacles) {
    const e = this.earAt(obstacles);
    if (!e || e.x > W + 40) return;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.lineCap = 'round';
    // The game's own sound rings, spreading from the ear (still, for reduced motion).
    const life = CONFIG.RING_LIFE_S * 3;
    const parts = calmMotion() ? [0.35, 0.75] : [(this.time / life) % 1, (this.time / life + 0.5) % 1];
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.8;
    for (const p of parts) {
      const r = 16 + 16 * p;
      ctx.globalAlpha = 0.9 * (1 - p * 0.7);
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.7, 0.7);
      ctx.moveTo(r * Math.cos(Math.PI - 0.7), r * Math.sin(Math.PI - 0.7));
      ctx.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = CONFIG.OUTLINE_DARK_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath(); // the ear's edge
    ctx.moveTo(-6, 6);
    ctx.bezierCurveTo(-13, -4, -9, -14, 1, -14);
    ctx.bezierCurveTo(11, -14, 13, -3, 7, 3);
    ctx.bezierCurveTo(3, 7, 4, 14, -2, 14);
    ctx.bezierCurveTo(-7, 14, -7, 9, -6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); // its fold
    ctx.moveTo(-4, -3);
    ctx.bezierCurveTo(-3, -10, 7, -9, 5, -2);
    ctx.bezierCurveTo(4, 1, -1, 1, 0, 6);
    ctx.stroke();
    ctx.restore();
  }

  // The final art for this moment, once CONFIG.DRILL.ART has it.
  sleeperArt() {
    return this.phase === 'slap' ? picture(D.ART.SLAP) : this.phase === 'tired' ? picture(D.ART.TIRED) : null;
  }

  // Over the sleeper: until the final art is in, a star on his cheek.
  drawCheek(ctx) {
    if (this.phase !== 'slap' || this.sleeperArt()) return;
    drawStar(ctx, D.CHEEK.x, D.CHEEK.y, 15, '#ffd23f');
  }

  // What to say now, or ''.
  words(passed) {
    if (this.phase === 'fly' && this.ear === 'ahead' && passed >= D.EAR_PAIR - 2) return D.HINT;
    if (this.phase === 'slap') return D.SLAP_TEXT;
    if (this.phase === 'tired' && this.t < 2) return D.TIRED_TEXT;
    return '';
  }
}

export function drawStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = CONFIG.OUTLINE_DARK_COLOR;
  ctx.lineWidth = Math.max(1, r / 7);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Three stars in Oga's bubble while he's tired. For the last TIRED_WARN_S they
// blink; with reduced motion they go out one by one instead.
export function tiredStars(left) {
  if (left > D.TIRED_WARN_S) return 3;
  if (calmMotion()) return Math.max(1, Math.ceil((left / D.TIRED_WARN_S) * 3));
  return Math.floor(left * D.BLINK_HZ * 2) % 2 ? 0 : 3;
}
