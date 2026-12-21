// Amos Kito, the player mosquito. Fixed x, moves only up and down.

import { CONFIG } from './config.js';
import { ASSETS, drawCapOn, drawSprite, frameAt, hitboxesFor } from './sprites.js';
import { drawWear, spriteFor } from './outfits.js';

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
  // steep dive lifts exactly as much as one from a hover.
  flap() {
    this.vy = CONFIG.FLAP_PUSH;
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
  draw(ctx, { flash = false, dazed = false } = {}) {
    if (this.blink > 0 && Math.floor(this.blink * 12) % 2 === 1) return; // blinking: every other 1/12 s
    const key = dazed ? 'mosquito_dazed' : 'mosquito';
    const a = ASSETS[key];
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle + (dazed ? 0 : this.tilt));
    const rect = { x: -a.drawW / 2, y: -a.drawH / 2, w: a.drawW, h: a.drawH };
    // Golden wings swap the sprite for a gold copy with the same layout.
    drawSprite(ctx, spriteFor(key, this.wear), rect, dazed ? 0 : frameAt('mosquito', this.animTime), { white: flash });
    if (this.wear.length) drawWear(ctx, key, rect, this.wear);
    else if (this.cap) drawCapOn(ctx, key, rect);
    ctx.restore();
  }
}

