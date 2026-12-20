// The guided first flight's instructions and guide line (GUIDED_FLIGHT), and
// the guide line alone when the opening is replayed after crashes
// (CRASH_TIPS, mode 'practice'). The course (src/course.js) sets the gaps;
// this only draws on top.
//
//   Moment     Player sees                          Game does
//   Takeoff    "Tap make Amos fly."                  clear air; the first tap draws a short upward arc
//   First fall "Stop tapping make e come down."      wide opening just below, guide line through its centre
//   Gap 1      "1 Bite! You don start."              soft tick; the next gap is almost level
//   Gap 2      "Small taps. Give am space."          the next gap a little higher; the guide fades
//   Gap 3      "You sabi fly!"                       instructions stop; lesson done

import { CONFIG } from './config.js';

const W = CONFIG.WIDTH;

export class Guide {
  constructor() {
    this.reset(null);
  }

  reset(mode) {
    this.mode = mode;
    this.active = mode === 'guided' || mode === 'practice';
    this.teaching = mode === 'guided'; // the replay shows the line only
    this.moment = 'takeoff';
    this.text = '';
    this.textT = 0;       // > 0 while a gap's line shows
    this.arc = null;      // the first tap's arc: { x, y, t }
    this.flaps = 0;
    this.floorBounced = false;
    this.t = 0;
  }

  // The first tap of the flight draws a short upward arc: where one flap carries Amos.
  onFlap(m) {
    if (!this.active) return;
    this.flaps += 1;
    if (this.flaps === 1 && this.teaching) this.arc = { x: m.x, y: m.y, t: 0 };
  }

  // A guided gap cleared (index 1-3). Returns true if it's one of the lesson's.
  onGap(index) {
    if (!this.teaching || index > CONFIG.GUIDED.GUIDED_GAPS) return false;
    this.moment = `gap${index}`;
    this.text = CONFIG.GUIDED.TEXT[this.moment];
    this.textT = CONFIG.GUIDED.TEXT_S;
    return true;
  }

  update(dt, obstacles) {
    if (!this.active) return;
    this.t += dt;
    this.textT = Math.max(0, this.textT - dt);
    if (this.arc) {
      this.arc.t += dt;
      if (this.arc.t > CONFIG.GUIDED.ARC_S) this.arc = null;
    }
    // First fall: once the first pair is in view, until it's cleared.
    if (this.teaching && this.moment === 'takeoff') {
      const p = obstacles.pairs[0];
      if (p && p.x < W - 20) this.moment = 'fall';
    }
  }

  // The instruction showing now, if any (playing only).
  current() {
    if (!this.teaching) return '';
    if (this.moment === 'takeoff') return CONFIG.GUIDED.TEXT.takeoff;
    if (this.moment === 'fall') return CONFIG.GUIDED.TEXT.fall;
    return this.textT > 0 ? this.text : '';
  }

  // Behind Amos: the guide line through the next gap's centre, and the arc.
  drawWorld(ctx, { obstacles, mosquito, course }) {
    if (!this.active) return;
    const p = obstacles.next();
    if (p) {
      const a = course.guideAlpha(p.index);
      if (a > 0) {
        const cy = (p.gapTop + p.gapBottom) / 2;
        const x0 = mosquito.x + 30;
        const x1 = p.x + CONFIG.OBSTACLE_WIDTH + 30;
        if (x1 > x0) {
          // Fades in as the pair comes on screen.
          const fade = Math.min(1, Math.max(0, (W - p.x) / 120));
          ctx.save();
          ctx.globalAlpha = a * fade * (0.7 + 0.3 * Math.sin(this.t * 5));
          ctx.strokeStyle = '#ffe08a';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.setLineDash([2, 9]);
          ctx.lineDashOffset = -this.t * 40;
          ctx.beginPath();
          ctx.moveTo(x0, cy);
          ctx.lineTo(x1, cy);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    if (this.arc) this.drawArc(ctx, obstacles.speed);
  }

  // Where one flap carries Amos: up, then over the top and down, under the
  // game's own gravity.
  drawArc(ctx, speed) {
    const a = this.arc;
    const k = 1 - a.t / CONFIG.GUIDED.ARC_S;
    ctx.save();
    ctx.globalAlpha = 0.85 * k;
    ctx.fillStyle = '#ffe08a';
    for (let i = 1; i <= 9; i++) {
      const t = i * 0.06;
      const x = a.x + speed * t;
      const y = a.y + CONFIG.FLAP_PUSH * t + 0.5 * CONFIG.GRAVITY * t * t;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
