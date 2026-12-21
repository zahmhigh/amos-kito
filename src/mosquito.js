// Amos Kito, the player mosquito. Fixed x, moves only up and down.

import { CONFIG } from './config.js';
import { ASSETS, drawCapOn, drawSprite, frameAt, hitboxesFor } from './sprites.js';
import { drawWear, spriteFor, dazedKey } from './outfits.js';

export class Mosquito {
  constructor() {
    this.cap = false; // graduation cap (Small small): decoration only, never in the hitbox
    this.wear = [];   // COSMETICS: outfit ids in drawing order; decoration only, never in the hitbox
    this.reset();
  }

  reset() {
    this.x = CONFIG.MOSQUITO_X;
    this.y = CONFIG.MOSQUITO_START_Y; // centre
    this.vy = 0;
    this.angle = 0;  // the death spin
    this.tilt = 0;   // GAME_FEEL: nose up after a flap, down as he falls (visual only)
    this.blink = 0;  // > 0 while blinking after Small small's free knock
    this.dizzy = 0;  // Phase 2.4: > 0 while dizzy from the spray (a wobble; visual only)
    this.animTime = 0;
  }

  get rect() {
    const a = ASSETS.mosquito;
    return { x: this.x - a.drawW / 2, y: this.y - a.drawH / 2, w: a.drawW, h: a.drawH };
  }

  get hitbox() {
    return hitboxesFor('mosquito', this.rect)[0];
  }

  // Every tap sets the same upward speed, whatever Amos was doing: a flap in a
  // steep dive lifts exactly as much as one from a hover. mult: dizzy from
  // the spray (Phase 2.4), flaps are weaker.
  flap(mult = 1) {
    this.vy = CONFIG.FLAP_PUSH * mult;
  }

  // Idle bob for title / ready screens.
  hover(dt, timeS) {
    this.animTime += dt;
    const t = (timeS / CONFIG.HOVER_PERIOD_S) * Math.PI * 2;
    this.y = CONFIG.MOSQUITO_START_Y + Math.sin(t) * CONFIG.HOVER_AMPLITUDE;
    this.vy = 0;
    this.tilt = 0;
  }

  // `drift` (px/s) is the fan gust: added straight to position, never to vy,
  // because every flap resets vy and would cancel it.
  update(dt, drift = 0) {
    this.animTime += dt;
    this.blink = Math.max(0, this.blink - dt);
    // FALL_GRAVITY_MULT (1 = as always) makes the fall faster than the rise.
    const g = this.vy > 0 ? CONFIG.GRAVITY * CONFIG.FALL_GRAVITY_MULT : CONFIG.GRAVITY;
    this.vy = Math.min(this.vy + g * dt, CONFIG.MAX_FALL_SPEED);
    this.y += (this.vy + drift) * dt;

    // Ceiling: stop at the top edge and kill upward speed.
    const hb = this.hitbox;
    if (hb.y < 0) {
      this.y -= hb.y;
      if (this.vy < 0) this.vy = 0;
    }

    if (CONFIG.GAME_FEEL) {
      const F = CONFIG.FEEL;
      const target = this.vy < 0
        ? F.TILT_UP * Math.min(1, -this.vy / Math.abs(CONFIG.FLAP_PUSH))
        : F.TILT_DOWN * Math.min(1, this.vy / CONFIG.MAX_FALL_SPEED);
      this.tilt += (target - this.tilt) * Math.min(1, F.TILT_RATE * dt);
    }
  }

  // True once the body touches the floor.
  touchingFloor() {
    const hb = this.hitbox;
    return hb.y + hb.h >= CONFIG.FLOOR_Y;
  }

  // During the death sequence animTime stops advancing, so Amos stays frozen
  // on one wing-flap frame while he flashes and spins.
  // crispy (Phase 2.4, a bat death): the burnt dazed still, from the spin on.
  draw(ctx, { flash = false, dazed = false, crispy = false } = {}) {
    if (this.blink > 0 && Math.floor(this.blink * 12) % 2 === 1) return; // blinking: every other 1/12 s
    const still = dazed || crispy;
    const key = still ? 'mosquito_dazed' : 'mosquito';
    const a = ASSETS[key];
    ctx.save();
    // Dizzy: a wobble and a bob, fading out over the last half second.
    const k = Math.min(1, this.dizzy / 0.5);
    const wob = k > 0 ? Math.sin(this.animTime * 15) * 0.32 * k : 0;
    ctx.translate(this.x, this.y + (k > 0 ? Math.sin(this.animTime * 9) * 3 * k : 0));
    ctx.rotate(this.angle + (dazed ? 0 : this.tilt) + wob);
    const rect = { x: -a.drawW / 2, y: -a.drawH / 2, w: a.drawW, h: a.drawH };
    // Golden wings swap the sprite for a gold copy with the same layout.
    const sprite = still ? dazedKey(this.wear, crispy) : spriteFor(key, this.wear);
    drawSprite(ctx, sprite, rect, still ? 0 : frameAt('mosquito', this.animTime), { white: flash });
    if (this.wear.length) drawWear(ctx, key, rect, this.wear);
    else if (this.cap) drawCapOn(ctx, key, rect);
    if (k > 0 && !still) drawDizzyStars(ctx, this.animTime, k);
    ctx.restore();
  }
}

// Phase 2.4: three little stars circling over a dizzy Amos's head.
function drawDizzyStars(ctx, t, k) {
  ctx.save();
  ctx.globalAlpha = k;
  ctx.fillStyle = '#e8ff8a';
  ctx.strokeStyle = 'rgba(30,20,10,0.8)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (i * Math.PI * 2) / 3;
    const x = 22 + Math.cos(a) * 12;
    const y = -17 + Math.sin(a) * 4;
    const r = 4.2 + Math.sin(a) * 1; // nearer stars are bigger
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const rr = j % 2 ? r * 0.45 : r;
      const aa = (j * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

