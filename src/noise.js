// Noise: every flap wakes the sleeping man a little. If his annoyance meter
// fills, he swats.
//
//   meter 0..100: +NOISE_PER_FLAP per flap; after NOISE_DRAIN_DELAY_S without
//   a flap it drains at NOISE_DRAIN_PER_S (half that while NEPA's light is on).
//   At 100 (not in the first SWAT_GRACE_START_S of a round, nor within
//   SWAT_COOLDOWN_S of the last swat) a swat starts on a band centred on
//   Amos's height then. It doesn't follow him:
//     warning (SWAT_WARNING_S): the two open hands slide in from the right as a
//       see-through shadow framing the band, then for the last SWAT_CLOSE_S
//       show in full colour and close on its centre;
//     clap (SWAT_CLAP_S): the clapped hands. Amos dies if his body is in the
//       band now. Afterwards the meter drops to NOISE_AFTER_SWAT.
//
// Switch it all off with CONFIG.NOISE_ENABLED. The game only calls update()
// while playing, so the meter is frozen during the death sequence.

import { CONFIG } from './config.js';
import { ASSETS, getImage, drawGhost } from './sprites.js';
import { drawStar, tiredStars } from './drill.js';

const W = CONFIG.WIDTH;
const H = CONFIG.HEIGHT;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const CALM = '#9fd3ff';
const AMBER = '#ffb02e';
const RED = '#ff4d4d';

function ease(x) {
  const c = Math.min(1, Math.max(0, x));
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

// SWAT_TEACH: still diagonal stripes, so the band doesn't rely on its colour.
// Also in the game over card's picture (src/recap.js).
export function drawStripes(ctx, b, k = 1) {
  const T = CONFIG.TEACH;
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.strokeStyle = `rgba(255,240,220,${T.STRIPE_ALPHA})`;
  ctx.lineWidth = T.STRIPE_PX * k;
  ctx.beginPath();
  for (let x = b.x - b.h; x < b.x + b.w + b.h; x += T.STRIPE_EVERY * k) {
    ctx.moveTo(x, b.y + b.h + 4);
    ctx.lineTo(x + b.h + 8, b.y - 4);
  }
  ctx.stroke();
  ctx.restore();
}

// Where "Stop tapping!" goes: as near the band as it can be without touching
// the band, Amos (it sits right of him), Oga's bubble or the opening of any gap
// that scrolls behind the words while they show. w, h: the words' size.
// avoid: anything else on screen, as [top, bottom].
export function teachSpot({ band, pairs, speed, w, h, avoid = [] }) {
  const T = CONFIG.TEACH;
  const travel = speed * (CONFIG.SWAT_WARNING_S + CONFIG.SWAT_CLAP_S);
  const x0 = T.X - w / 2 - T.PAD;
  const x1 = T.X + w / 2 + T.PAD;
  const shut = [[band.y, band.y + band.h], ...avoid];
  const B = CONFIG.BUBBLE;
  if (x1 > B.x - 60) shut.push([B.y - 14, B.y + 40]);
  const open = pairs.filter((p) => p.x - travel < x1 && p.x + CONFIG.OBSTACLE_WIDTH > x0).map((p) => [p.gapTop, p.gapBottom]);
  const mid = band.y + band.h / 2;
  const clear = (y, list) => list.every(([a, b]) => y + h / 2 + T.PAD <= a || y - h / 2 - T.PAD >= b);
  let best = null;
  let fallback = null;
  for (let y = T.TOP; y <= T.BOTTOM; y += 2) {
    const far = Math.abs(y - mid);
    if (!clear(y, shut)) continue;
    if (fallback === null || far < Math.abs(fallback - mid)) fallback = y;
    if (clear(y, open) && (best === null || far < Math.abs(best - mid))) best = y;
  }
  return { x: T.X, y: best !== null ? best : fallback, clear: best !== null };
}

export class Noise {
  constructor() {
    this.shadow = null; // black silhouette of hands_open, made on first use
    this.reset();
  }

  // Off with NOISE_ENABLED, or for a round (or part of one) whose mode has no
  // noise: Small small, and a guided flight until gap 6.
  get on() {
    return !!CONFIG.NOISE_ENABLED && this.enabled;
  }

  reset() {
    this.enabled = true;
    this.hold = false;          // Phase 2.4: set while Amos is near a tricky obstacle
    this.tired = 0;             // Phase 3, the Wake Oga drill: seconds left of "Oga don tire" (flaps make no noise)
    this.meter = 0;
    this.peak = 0;              // highest meter level this round (sent with round_end)
    this.sinceFlap = Infinity;
    this.roundT = 0;
    this.swat = null;           // { c, t, phase: 'warning' | 'clap' }
    this.lastSwatEnd = -Infinity;
    this.rings = [];
  }

  // 'zzz' | 'hmm' | 'awake'
  stage() {
    if (this.meter >= CONFIG.NOISE_AWAKE_AT) return 'awake';
    if (this.meter >= CONFIG.NOISE_HMM_AT) return 'hmm';
    return 'zzz';
  }

  awake() {
    return this.on && this.stage() === 'awake';
  }

  colour() {
    return { zzz: CALM, hmm: AMBER, awake: RED }[this.stage()];
  }

  // A flap at (x, y): noise, and sound rings from Amos.
  flap(x, y) {
    if (!this.on || this.tired > 0) return;
    this.meter = Math.min(100, this.meter + CONFIG.NOISE_PER_FLAP);
    this.peak = Math.max(this.peak, this.meter);
    this.sinceFlap = 0;
    const s = this.stage();
    const color = s === 'awake' ? '#ff3b30' : s === 'hmm' ? '#ff9f1a' : '#ffffff';
    this.rings.push({ x, y, t: 0, color });
    if (s !== 'zzz') this.rings.push({ x, y, t: -0.08, color }); // louder: a second ring just behind
  }

  // One playing step. Returns what happened, for the game to act on:
  // { started, clap, ended, debug }. debug: the swat that ended was the W key's.
  update(dt, { lit, amosY }) {
    const ev = { started: false, clap: false, ended: false, debug: false };
    if (!this.on) return ev;
    this.roundT += dt;
    this.sinceFlap += dt;
    if (this.sinceFlap >= CONFIG.NOISE_DRAIN_DELAY_S) {
      const rate = CONFIG.NOISE_DRAIN_PER_S * (lit ? CONFIG.NOISE_DRAIN_LIT_MULT : 1);
      this.meter = Math.max(0, this.meter - rate * dt);
    }

    const s = this.swat;
    if (s) {
      s.t += dt;
      if (s.phase === 'warning' && s.t >= CONFIG.SWAT_WARNING_S) {
        s.phase = 'clap';
        s.t -= CONFIG.SWAT_WARNING_S;
        ev.clap = true;
      } else if (s.phase === 'clap' && s.t >= CONFIG.SWAT_CLAP_S) {
        ev.debug = !!s.debug;
        this.swat = null;
        this.lastSwatEnd = this.roundT;
        this.meter = CONFIG.NOISE_AFTER_SWAT;
        ev.ended = true;
      }
    } else if (this.meter >= 100
      && !this.hold // Phase 2.4: no swat starts while Amos is passing a tricky obstacle
      && this.roundT >= CONFIG.SWAT_GRACE_START_S
      && this.roundT - this.lastSwatEnd >= CONFIG.SWAT_COOLDOWN_S) {
      this.startSwat(amosY);
      ev.started = true;
    }
    return ev;
  }

  clearRings() {
    this.rings = [];
  }

  // Rings keep fading during the death sequence too.
  updateRings(dt) {
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < CONFIG.RING_LIFE_S);
  }

  // Start a swat on a band centred on height y, kept far enough from the top
  // and bottom that every part of the hands stays on screen. debug: the W key's
  // (never pays the dodge reward).
  startSwat(y, debug = false) {
    const half = CONFIG.SWAT_BAND_H / 2;
    const lo = half + CONFIG.HANDS_PALM_Y;
    const hi = H - half - (CONFIG.HANDS_H - CONFIG.HANDS_PALM_Y);
    this.swat = { c: Math.min(hi, Math.max(lo, y)), y, t: 0, phase: 'warning', debug }; // y: where Amos was when it locked
  }

  clapping() {
    return !!this.swat && this.swat.phase === 'clap';
  }

  // The danger zone, full width.
  band() {
    if (!this.swat) return null;
    const half = CONFIG.SWAT_BAND_H / 2;
    return { x: 0, y: this.swat.c - half, w: W, h: CONFIG.SWAT_BAND_H };
  }

  // ---- Drawing ----

  drawRings(ctx) {
    if (!this.rings.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (const r of this.rings) {
      if (r.t < 0) continue;
      const p = r.t / CONFIG.RING_LIFE_S;
      const rad = 14 + 34 * ease(p);
      ctx.globalAlpha = 0.85 * (1 - p);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, -0.7, 0.7);                       // ")" in front of him
      ctx.moveTo(r.x + rad * Math.cos(Math.PI - 0.7), r.y + rad * Math.sin(Math.PI - 0.7));
      ctx.arc(r.x, r.y, rad, Math.PI - 0.7, Math.PI + 0.7);    // "(" behind him
      ctx.stroke();
    }
    ctx.restore();
  }

  shadowArt(img) {
    if (this.shadow) return this.shadow;
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    this.shadow = c;
    return c;
  }

  // The open hands split at the palm line: top half with its bottom edge at
  // topEdge, bottom half with its top edge at botEdge.
  drawHalves(ctx, img, x, topEdge, botEdge, fallback) {
    const P = CONFIG.HANDS_PALM_Y;
    const HH = CONFIG.HANDS_H;
    const HW = CONFIG.HANDS_W;
    if (!img) {
      ctx.fillStyle = fallback;
      ctx.fillRect(x + 40, topEdge - P + 8, HW - 40, P - 16);
      ctx.fillRect(x + 40, botEdge + 8, HW - 40, HH - P - 16);
      return;
    }
    const a = ASSETS.hands_open;
    const srcP = P * (a.frameH / HH);
    ctx.drawImage(img, 0, 0, a.frameW, srcP, x, topEdge - P, HW, P);
    ctx.drawImage(img, 0, srcP, a.frameW, a.frameH - srcP, x, botEdge, HW, HH - P);
  }

  drawHands(ctx) {
    const s = this.swat;
    if (!s) return;
    const half = CONFIG.SWAT_BAND_H / 2;
    const X = CONFIG.HANDS_X;
    if (s.phase === 'clap') {
      const img = getImage('hands_clap');
      const y = s.c - CONFIG.HANDS_PALM_Y;
      if (img) ctx.drawImage(img, X, y, CONFIG.HANDS_W, CONFIG.HANDS_H);
      else { ctx.fillStyle = '#b5612f'; ctx.fillRect(X + 20, s.c - 30, CONFIG.HANDS_W - 20, 60); }
      return;
    }
    const open = getImage('hands_open');
    const closeAt = CONFIG.SWAT_WARNING_S - CONFIG.SWAT_CLOSE_S;
    ctx.save();
    if (s.t < closeAt) {
      // Shadow sliding in from the right, framing the band.
      const x = X + (W - X) * (1 - ease(s.t / CONFIG.SWAT_SLIDE_S));
      ctx.globalAlpha = CONFIG.SWAT_SHADOW_ALPHA;
      this.drawHalves(ctx, open && this.shadowArt(open), x, s.c - half, s.c + half, '#000');
    } else {
      // Full colour, closing on the band's centre.
      const gap = half * (1 - ease((s.t - closeAt) / CONFIG.SWAT_CLOSE_S));
      this.drawHalves(ctx, open, X, s.c - gap, s.c + gap, '#b5612f');
    }
    ctx.restore();
  }

  // Warning: the band itself pulses red, with thin red lines on its edges.
  // Drawn behind Amos (so he keeps his colours) and under the hands.
  drawDanger(ctx) {
    const s = this.swat;
    if (!s || s.phase !== 'warning') return;
    const b = this.band();
    const k = 0.5 + 0.5 * Math.sin(s.t * CONFIG.SWAT_BAND_PULSE_HZ * Math.PI * 2 - Math.PI / 2);
    const a = CONFIG.SWAT_BAND_TINT_MIN + (CONFIG.SWAT_BAND_TINT_MAX - CONFIG.SWAT_BAND_TINT_MIN) * k;
    const rgb = CONFIG.SWAT_BAND_COLOR;
    ctx.save();
    ctx.fillStyle = `rgba(${rgb},${a})`;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    if (CONFIG.SWAT_TEACH) {
      drawStripes(ctx, b);
      drawGhost(ctx, CONFIG.MOSQUITO_X, s.y, CONFIG.TEACH.GHOST_ALPHA);
    }
    ctx.fillStyle = `rgba(${rgb},0.9)`;
    ctx.fillRect(b.x, b.y, b.w, 1.5);
    ctx.fillRect(b.x, b.y + b.h - 1.5, b.w, 1.5);
    ctx.restore();
  }

  // Swat death: the clap stays shut for the rest of SWAT_CLAP_S (the meter
  // stays frozen). Returns true once the hands have opened.
  finishClap(dt) {
    const s = this.swat;
    if (!s || s.phase !== 'clap') return true;
    s.t += dt;
    if (s.t < CONFIG.SWAT_CLAP_S) return false;
    this.swat = null;
    return true;
  }

  drawBand(ctx) {
    const b = this.band();
    if (!b) return;
    ctx.save();
    ctx.strokeStyle = this.clapping() ? '#ff2d55' : '#ff9f1a';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    ctx.restore();
  }

  // Sleep bubble above the man's head, bottom right, with a slim meter under it.
  drawBubble(ctx, time) {
    if (!this.on) return;
    const st = this.stage();
    const text = { zzz: 'Zzz', hmm: 'Hmm...', awake: 'Who dey there?!' }[st];
    const color = this.colour();
    const B = CONFIG.BUBBLE;
    ctx.save();
    ctx.font = `800 12px ${FONT}`;
    const tired = this.tired > 0;
    const tw = tired ? 50 : ctx.measureText(text).width;
    const w = Math.max(44, tw + 16);
    const h = 22;
    let cx = Math.min(B.x, W - 4 - w / 2);
    let cy = B.y;
    if (st === 'awake' && !tired) {
      cx += Math.sin(time * 61) * 1.2;
      cy += Math.cos(time * 47) * 1;
    }
    const x = cx - w / 2;
    const y = cy - h / 2;

    // Thought-bubble tail toward his head (down and to the right).
    ctx.fillStyle = 'rgba(12,14,32,0.72)';
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    // (Below the meter, so the bubble can grow without moving the tail off his head.)
    for (const [dx, dy, r] of [[2, h / 2 + 13, 3.2], [8, h / 2 + 21, 2]]) {
      ctx.beginPath();
      ctx.arc(B.x + dx, cy + dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, 11) : ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    if (!tired) ctx.fillText(text, cx, cy + 0.5);
    else for (let i = 0; i < tiredStars(this.tired); i++) drawStar(ctx, cx + (i - 1) * 17, cy, 7, '#ffd23f');

    // Slim meter under the bubble.
    const mw = 48;
    const mx = cx - 40;
    const my = y + h + 4;
    ctx.fillStyle = 'rgba(12,14,32,0.72)';
    ctx.fillRect(mx - 1, my - 1, mw + 2, 5);
    ctx.fillStyle = color;
    ctx.fillRect(mx, my, (mw * this.meter) / 100, 3);
    ctx.restore();
  }
}
