// Game states: title, ready, playing, paused, dying, gameover.

import { CONFIG } from './config.js';
import { Mosquito } from './mosquito.js';
import { Obstacles } from './obstacles.js';
import { Nepa } from './nepa.js';
import { Noise } from './noise.js';
import { audio } from './audio.js';
import { online } from './online.js';
import { track, sessions } from './track.js';
import { ASSETS, drawAsset, drawThumb, boxesOverlap, hasImage } from './sprites.js';

const W = CONFIG.WIDTH;
const H = CONFIG.HEIGHT;

function loadBest() {
  try {
    const v = parseInt(localStorage.getItem(CONFIG.BEST_KEY), 10);
    return Number.isFinite(v) ? v : 0;
  } catch (e) {
    return 0;
  }
}

function loadFlag(key) {
  try {
    return localStorage.getItem(key) === '1';
  } catch (e) {
    return false;
  }
}

function saveFlag(key) {
  try {
    localStorage.setItem(key, '1');
  } catch (e) {
    // Storage blocked: remembered for this visit only.
  }
}

const HANDWRITING = '"Marker Felt", "Segoe Print", "Chalkboard SE", casual, "Comic Sans MS", cursive';

function saveBest(v) {
  try {
    localStorage.setItem(CONFIG.BEST_KEY, String(v));
  } catch (e) {
    // Storage blocked: keep the best score for this session only.
  }
}

const RESTART_BTN = { x: W / 2 - 90, y: 494, w: 180, h: 56 };
const SHARE_BTN = { x: W / 2 - 90, y: 558, w: 180, h: 44 };

export function shareMessage(score) {
  const n = `${score} obstacle${score === 1 ? '' : 's'}`;
  return CONFIG.SHARE_TEXT.replace('{n}', n);
}

// Copy text without the async Clipboard API (older browsers, non-HTTPS).
export function legacyCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}
const MUTE_BTN = CONFIG.MUTE_BTN;

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class Game {
  constructor() {
    this.mosquito = new Mosquito();
    this.obstacles = new Obstacles();
    this.nepa = new Nepa();
    this.noise = new Noise();
    this.best = loadBest();
    // New players see the notice sheet on the title screen; anyone who has
    // scored NOTICE_UNTIL_BITES in a round (or has a best that high) doesn't.
    this.veteran = loadFlag(CONFIG.VETERAN_KEY) || this.best >= CONFIG.NOTICE_UNTIL_BITES;
    this.fanHintSeen = loadFlag(CONFIG.FAN_HINT_KEY);
    this.fanHintT = 0;
    this.noiseHintSeen = loadFlag(CONFIG.NOISE_HINT_KEY);
    this.noiseHintT = 0;
    this.debug = false;
    this.time = 0;
    this.state = 'title';
    this.lastLine = '';
    this.gameOverLine = '';
    this.ui = null; // HTML game-over card and leaderboard (src/ui.js); none while recording
    this.resetRound();
  }

  resetRound() {
    this.mosquito.reset();
    this.obstacles.reset();
    this.nepa.reset();
    this.noise.reset();
    this.score = 0;
    this.newBest = false;
    this.deathT = 0;
    this.swatHold = false;
    this.gameOverAt = 0;
    this.shakeT = 0;
    this.shakePx = CONFIG.SHAKE_PX; // the swat's clap shakes less than a crash
    this.shakeDur = CONFIG.SHAKE_S;
    this.sharePressed = false;
    this.toast = '';
    this.toastUntil = 0;
    this.run = null; // promise of this round's server id, for the leaderboard
  }

  // Start the round: the first flap after the title or "tap to fly" screen.
  startPlaying() {
    this.state = 'playing';
    if (this.ui) this.run = online.startRun();
    track('round_start', undefined, undefined, { mode: this.mode(), first: sessions.first });
    this.flap();
  }

  // Back to "tap to fly" for a new round, from the game over screen.
  restart() {
    if (this.state !== 'gameover') return;
    if (performance.now() - this.gameOverAt < CONFIG.RESTART_LOCK_MS) return;
    audio.stopVoices(); // don't let a voice line run into the new round
    if (this.ui) this.ui.hideGameOver();
    this.resetRound();
    this.state = 'ready';
  }

  // ---- Input ----

  // One press = one action. Buttons consume the press, so they never also flap.
  press(x, y) {
    audio.unlock();
    // Mute button works in every state and does nothing else.
    if (inRect(x, y, MUTE_BTN)) {
      audio.toggleMute();
      return;
    }
    switch (this.state) {
      case 'title':
      case 'ready':
        if (this.ui && this.ui.blocking()) return; // leaderboard is open
        this.startPlaying();
        break;
      case 'playing':
        this.flap();
        break;
      case 'paused':
        // The whole screen is the Resume button: resume only, no flap.
        this.state = 'playing';
        audio.resumeAll();
        break;
      case 'gameover':
        if (this.ui) {
          // The HTML card has its own buttons; a tap or Space elsewhere restarts.
          if (!this.ui.blocking()) this.restart();
          return;
        }
        // Share fires on release (browsers only allow the share sheet from a
        // completed tap), so here the press is just held for release().
        if (inRect(x, y, SHARE_BTN)) {
          this.sharePressed = true;
          return;
        }
        // The Restart button, or a tap anywhere else: restart only, never a flap.
        // The new round waits on the "ready" screen for its first flap.
        this.restart();
        break;
      default:
        break; // dying: ignore
    }
  }

  // Pointer / key released. Only the Share button acts on release.
  release(x, y) {
    const pressed = this.sharePressed;
    this.sharePressed = false;
    if (pressed && this.state === 'gameover' && inRect(x, y, SHARE_BTN)) this.share();
  }

  // Phone share sheet if there is one, otherwise copy the message and link.
  // Each score gets its own link (e.g. https://amoskito.app/?s=86). It opens
  // the same page, but WhatsApp caches link previews per exact link, so a
  // fresh link makes it fetch a fresh preview instead of reusing an old,
  // failed one.
  share() {
    const text = shareMessage(this.score);
    const url = `${CONFIG.SHARE_URL}?s=${this.score}`;
    if (navigator.share) {
      navigator.share({ title: document.title, text, url }).catch((e) => {
        // Cancelled by the player: do nothing. Any other failure: copy instead.
        if (!e || e.name !== 'AbortError') this.copyShare(text, url);
      });
      return;
    }
    this.copyShare(text, url);
  }

  copyShare(text, url) {
    const full = [text, url].filter(Boolean).join(' ');
    const done = (ok) => this.showToast(ok ? 'Link copied!' : 'Could not copy the link');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(full).then(() => done(true), () => done(legacyCopy(full)));
    } else {
      done(legacyCopy(full));
    }
  }

  showToast(text) {
    if (this.ui) { this.ui.toast(text, CONFIG.TOAST_MS); return; }
    this.toast = text;
    this.toastUntil = performance.now() + CONFIG.TOAST_MS;
  }

  flap() {
    this.mosquito.flap();
    audio.flap();
    this.noise.flap(this.mosquito.x, this.mosquito.y); // every flap wakes Oga a little
  }

  shake(px, s) {
    this.shakePx = px;
    this.shakeDur = s;
    this.shakeT = s;
  }

  toggleMute() {
    audio.unlock();
    audio.toggleMute();
  }

  toggleDebug() {
    this.debug = !this.debug;
  }

  // Debug (N key): start the NEPA event now.
  debugNepa() {
    if (this.state === 'playing') this.nepa.trigger();
  }

  // Debug (W key): the sleeper swats now, at Amos's height.
  debugSwat() {
    if (this.state !== 'playing' || !this.noise.on || this.noise.swat) return;
    this.noise.startSwat(this.mosquito.y);
    audio.play('whoosh');
    track('swat_warning');
  }

  onHidden() {
    if (this.state === 'playing') {
      this.state = 'paused';
      audio.pauseAll();
    }
  }

  // ---- Update (fixed step) ----

  update(dt) {
    this.time += dt;
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.fanHintT = Math.max(0, this.fanHintT - dt);
    this.noiseHintT = Math.max(0, this.noiseHintT - dt);
    this.noise.updateRings(dt);
    const m = this.mosquito;

    switch (this.state) {
      case 'title':
      case 'ready':
        m.hover(dt, this.time);
        break;

      case 'playing': {
        const bonus = this.nepa.update(dt, this.score); // +3 when the light cuts
        m.update(dt, this.nepa.gust()); // gusts move position, not flap speed
        this.obstacles.setBites(this.score); // difficulty ramp
        const passed = this.obstacles.update(dt, m.hitbox.x);
        this.score += passed + bonus;
        this.updateNoise(dt);
        this.noteFirsts();
        const hit = this.checkHit();
        if (hit) this.startDeath(hit);
        break;
      }

      case 'dying':
        this.updateDeath(dt);
        break;

      default:
        break; // paused, gameover: frozen
    }

    // Continuous sounds follow the game state.
    const alive = this.state === 'title' || this.state === 'ready' || this.state === 'playing';
    audio.update({
      buzz: alive,
      flying: this.state === 'playing',
      asleep: !this.sleeperAwake(),
      breathPhase: this.breathPhase(),
      dark: !this.nepa.isLit(),
    });
  }

  // Noise meter and the sleeper's swat (src/noise.js). Frozen while dying,
  // because this only runs while playing.
  updateNoise(dt) {
    const ev = this.noise.update(dt, { lit: this.nepa.isLit(), amosY: this.mosquito.y });
    if (ev.started) {
      audio.play('whoosh');
      track('swat_warning');
    }
    if (ev.clap) {
      audio.play('clap');
      this.shake(CONFIG.SWAT_SHAKE_PX, CONFIG.SWAT_SHAKE_S);
    }
    if (ev.ended) track('swat_dodged'); // the clap closed without him in it
  }

  // Awake while NEPA's fan blows, or when the buzzing has him at "Who dey there?!".
  sleeperAwake() {
    return this.nepa.isSleeperAwake() || this.noise.awake();
  }

  // One-time things a player only needs once: the fan hint the first time
  // NEPA's light comes on, and graduating from the title notice.
  noteFirsts() {
    if (!this.fanHintSeen && this.nepa.state === 'lit') {
      this.fanHintSeen = true;
      this.fanHintT = CONFIG.FAN_HINT_S;
      saveFlag(CONFIG.FAN_HINT_KEY);
    }
    if (this.noise.on && !this.noiseHintSeen && this.noise.stage() !== 'zzz') {
      this.noiseHintSeen = true;
      this.noiseHintT = CONFIG.NOISE_HINT_S;
      saveFlag(CONFIG.NOISE_HINT_KEY);
    }
    if (!this.veteran && this.score >= CONFIG.NOTICE_UNTIL_BITES) {
      this.veteran = true; // takes effect on the next visit's title screen
      saveFlag(CONFIG.VETERAN_KEY);
    }
  }

  // 0..2π over one breath; the sleeper swells (and snores) in the first half.
  breathPhase() {
    return ((this.time / CONFIG.BREATH_PERIOD_S) % 1) * Math.PI * 2;
  }

  // Game-over line, chosen by what Amos crashed into (see GAME_OVER_LINES in
  // config.js). Light on: the "lit" group only. Otherwise: the cause's group
  // plus the general group. A swat uses the swat group only, light or not.
  // Never the same line twice in a row when there's another to choose.
  pickGameOverLine(cause, lit) {
    const groups = CONFIG.GAME_OVER_LINES;
    let pool = cause === 'swat' ? (groups.swat || []).slice()
      : lit && groups.lit && groups.lit.length
      ? groups.lit.slice()
      : [...(groups[cause] || []), ...(groups.general || [])];
    if (pool.length > 1) pool = pool.filter((l) => l !== this.lastLine);
    if (!pool.length) { this.gameOverLine = ''; return; }
    this.gameOverLine = pool[Math.floor(Math.random() * pool.length)];
    this.lastLine = this.gameOverLine;
  }

  // What Amos hit this step: 'floor', 'clothes', 'bedpost', 'coil', 'swat' or
  // null. A hit on the coil's smoke is 'coil', with this.hitSmoke set.
  checkHit() {
    const m = this.mosquito;
    this.hitSmoke = false;
    if (m.touchingFloor()) return 'floor';
    const hb = m.hitbox;
    if (this.noise.clapping() && boxesOverlap(hb, this.noise.band())) return 'swat';
    for (const b of this.obstacles.hitboxes()) {
      if (boxesOverlap(hb, b)) {
        this.hitSmoke = !!b.smoke;
        return b.key;
      }
    }
    return null;
  }

  startDeath(cause = 'floor') {
    // Remember what he hit, and whether NEPA's light was on, for the game-over line.
    this.crashCause = cause;
    this.crashSmoke = cause === 'coil' && !!this.hitSmoke; // counted apart in round_end
    this.crashLit = this.nepa.isLit();
    this.state = 'dying';
    this.deathT = 0;
    this.mosquito.vy = 0;
    // A swat holds Amos hidden inside the clapped hands until they open.
    this.swatHold = cause === 'swat';
    this.swatC = this.swatHold ? this.noise.swat.c : 0;
    this.noise.clearRings(); // no buzz rings once he's down
    this.shake(CONFIG.SHAKE_PX, CONFIG.SHAKE_S);
    audio.stopVoices(); // cut any NEPA line so it doesn't talk over the crash line
    const swat = cause === 'swat';
    if (!swat) audio.play('thud'); // a swat already made its clap
    audio.play('buzzFall');
    audio.play(swat ? 'demDonSlapYou' : 'youNoSeeRoad', CONFIG.VOICE_AFTER_CRASH_S);
  }

  updateDeath(dt) {
    const m = this.mosquito;
    if (this.swatHold) {
      // Hands shut: Amos is hidden. When they open, the death sequence
      // starts with him at the band's centre.
      if (!this.noise.finishClap(dt)) return;
      this.swatHold = false;
      m.y = this.swatC;
      m.vy = 0;
      return;
    }
    this.deathT += dt;
    const flash = CONFIG.DEATH_FLASH_MS / 1000;
    const spinEnd = flash + CONFIG.DEATH_SPIN_S;
    const dazedEnd = spinEnd + CONFIG.DEATH_DAZED_S;

    if (this.deathT < flash) return; // frozen mid-flap

    if (this.deathT < spinEnd) {
      const p = (this.deathT - flash) / CONFIG.DEATH_SPIN_S;
      m.angle = p * CONFIG.DEATH_SPIN_TURNS * Math.PI * 2;
      m.vy = Math.min(m.vy + CONFIG.GRAVITY * dt, CONFIG.MAX_FALL_SPEED);
      m.y = Math.min(m.y + m.vy * dt, CONFIG.FLOOR_Y - ASSETS.mosquito.drawH / 2);
      return;
    }

    m.angle = 0;
    if (this.deathT >= dazedEnd) this.enterGameOver();
  }

  enterGameOver() {
    this.state = 'gameover';
    this.gameOverAt = performance.now();
    this.pickGameOverLine(this.crashCause, this.crashLit);
    if (this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      saveBest(this.best);
    }
    track('round_end', this.score, undefined, {
      mode: this.mode(),
      first: sessions.first,
      gaps: this.obstacles.passedCount,
      cause: this.crashSmoke ? 'smoke' : this.crashCause,
    });
    if (this.noise.on) track('meter_peak', this.noise.peak);
    if (this.crashCause === 'swat') track('swat_death', this.score);
    if (this.newBest) track('new_best', this.score);
    if (this.ui) {
      this.ui.showGameOver({
        score: this.score,
        best: this.best,
        newBest: this.newBest,
        line: this.gameOverLine,
        headline: this.headline(),
        run: this.run || Promise.resolve(null),
      });
    }
  }

  // The round's mode, for the usage counters. Only 'classic' exists so far.
  mode() {
    return 'classic';
  }

  headline() {
    return this.crashCause === 'swat' ? 'Dem don slap you!' : 'You no see road?!';
  }

  // ---- Draw ----

  draw(ctx) {
    // Layers: room (darkened) -> obstacles -> Amos -> score, text and buttons.
    // The crash shakes the world layers only; text and buttons stay steady.
    ctx.save();
    if (this.shakeT > 0) {
      const k = this.shakeT / this.shakeDur;
      const amp = this.shakePx * k;
      const zoom = 1 + (2 * this.shakePx) / W; // hide the edges while shaking
      ctx.translate(W / 2 + Math.sin(this.time * 97) * amp, H / 2 + Math.cos(this.time * 83) * amp);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H / 2);
    }
    this.drawRoom(ctx);
    if (this.state === 'title' && !this.veteran && !(this.ui && this.ui.homeOpen())) this.drawNotice(ctx); // on the wall, behind Amos
    if (this.noise.on && this.state !== 'title' && this.state !== 'gameover') {
      this.noise.drawBubble(ctx, this.time); // over the sleeper, behind the obstacles
    }
    this.nepa.drawWind(ctx); // behind the obstacles, so it never hides them
    this.obstacles.draw(ctx, { lit: this.nepa.isLit(), sway: this.nepa.clothesSway() });

    if (this.state !== 'gameover') {
      const flashS = CONFIG.DEATH_FLASH_MS / 1000;
      const dying = this.state === 'dying';
      this.noise.drawRings(ctx);
      if (!dying) this.noise.drawDanger(ctx); // the warning's red band, behind Amos
      if (!(dying && this.swatHold)) this.mosquito.draw(ctx, {
        flash: dying && this.deathT < flashS,
        dazed: dying && this.deathT >= flashS + CONFIG.DEATH_SPIN_S,
      });
      // The hands go over Amos and the obstacles. A crash into something else
      // mid-swat takes them away; a swat death keeps the clap on screen.
      if (!dying || this.crashCause === 'swat') this.noise.drawHands(ctx);
    }

    if (this.debug) this.drawHitboxes(ctx);
    ctx.restore();

    switch (this.state) {
      case 'title': this.drawTitle(ctx); break;
      case 'ready': this.drawScore(ctx); this.drawHint(ctx, 'Tap to fly'); break;
      case 'playing':
      case 'dying': this.drawScore(ctx); this.drawNepaHud(ctx); break;
      case 'paused': this.drawScore(ctx); this.drawNepaHud(ctx); this.drawPaused(ctx); break;
      case 'gameover': this.drawGameOver(ctx); break;
      default: break;
    }

    this.drawMuteButton(ctx);

    if (this.debug) {
      ctx.fillStyle = '#ff4d4d';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('DEBUG (D) · N = NEPA · W = swat', 8, H - 10);
    }
  }

  // Speaker icon, top right. Crossed out when muted.
  drawMuteButton(ctx) {
    const b = MUTE_BTN;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(cx, cy, b.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    // Speaker body
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 4);
    ctx.lineTo(cx - 5, cy - 4);
    ctx.lineTo(cx + 1, cy - 9);
    ctx.lineTo(cx + 1, cy + 9);
    ctx.lineTo(cx - 5, cy + 4);
    ctx.lineTo(cx - 10, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    if (audio.muted) {
      ctx.moveTo(cx + 5, cy - 5);
      ctx.lineTo(cx + 12, cy + 5);
      ctx.moveTo(cx + 12, cy - 5);
      ctx.lineTo(cx + 5, cy + 5);
    } else {
      ctx.arc(cx + 2, cy, 6, -0.9, 0.9);
      ctx.moveTo(cx + 2 + 10 * Math.cos(-0.9), cy + 10 * Math.sin(-0.9));
      ctx.arc(cx + 2, cy, 10, -0.9, 0.9);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Fixed bedroom background with the fan and sleeper on it. Only this layer
  // is darkened; obstacles and Amos are drawn on top afterwards.
  drawRoom(ctx) {
    drawAsset(ctx, 'bg_room', { x: 0, y: 0, w: W, h: H });

    // Fan: spinning image and a ~1 px shake while the power is on.
    const fanKey = this.nepa.isFanOn() ? 'fan_spin' : 'fan_still';
    const shake = this.nepa.fanShake(this.time);
    drawAsset(ctx, fanKey, {
      x: CONFIG.FAN_RIGHT_X - CONFIG.FAN_W + shake.x,
      y: CONFIG.FAN_BASE_Y - CONFIG.FAN_H + shake.y,
      w: CONFIG.FAN_W,
      h: CONFIG.FAN_H,
    });

    // Sleeper breathing: the asleep image swells taller from the bed legs.
    let sleeperKey = 'sleeper_awake';
    let h = CONFIG.SLEEPER_H;
    if (!this.sleeperAwake()) {
      sleeperKey = 'sleeper_asleep';
      h *= 1 + CONFIG.BREATH_SWELL * (0.5 - 0.5 * Math.cos(this.breathPhase()));
    }
    drawAsset(ctx, sleeperKey, {
      x: CONFIG.SLEEPER_X,
      y: CONFIG.SLEEPER_LEGS_Y - h,
      w: CONFIG.SLEEPER_W,
      h,
    });

    this.nepa.drawUnlitBulb(ctx);
    this.nepa.drawDarkness(ctx);
  }

  drawText(ctx, text, x, y, size, color = '#fff', align = 'center') {
    ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  drawNepaHud(ctx) {
    this.nepa.drawHud(ctx, (text, x, y, size, color) => this.drawText(ctx, text, x, y, size, color));
    if (this.fanHintT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.fanHintT / 0.3, (CONFIG.FAN_HINT_S - this.fanHintT) / 0.2);
      this.drawText(ctx, CONFIG.FAN_HINT_TEXT, W / 2, CONFIG.FAN_HINT_Y, 20, '#9fd3ff');
      ctx.restore();
    }
    if (this.noiseHintT > 0) {
      const y = CONFIG.NOISE_HINT_Y + (this.fanHintT > 0 ? 28 : 0); // under the fan hint if both show
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.noiseHintT / 0.3, (CONFIG.NOISE_HINT_S - this.noiseHintT) / 0.2);
      this.drawText(ctx, CONFIG.NOISE_HINT_TEXT, W / 2, y, 20, '#ffb02e');
      ctx.restore();
    }
  }

  drawScore(ctx) {
    this.drawText(ctx, `Bites: ${this.score}`, W / 2, 48, 30);
  }

  drawHint(ctx, text, y = 420) {
    const a = 0.6 + 0.4 * Math.sin(this.time * 5);
    ctx.globalAlpha = a;
    this.drawText(ctx, text, W / 2, y, 26, '#ffe08a');
    ctx.globalAlpha = 1;
  }

  drawTitle(ctx) {
    if (hasImage('logo')) {
      const a = ASSETS.logo;
      drawAsset(ctx, 'logo', { x: (W - a.drawW) / 2, y: 14, w: a.drawW, h: a.drawH });
    } else {
      this.drawText(ctx, 'Amos Kito', W / 2, 80, 52, '#ffd23f');
      this.drawText(ctx, 'E No Let Me Sleep!', W / 2, 130, 24, '#fff');
    }
    if (this.best > 0) this.drawText(ctx, `Best: ${this.best} Bites`, W / 2, CONFIG.TITLE_BEST_Y, 18, '#e6edf5');

    // "Tap to fly": the main action, in the logo's gold, gently pulsing.
    const pulse = 1 + 0.06 * Math.sin(this.time * 4);
    ctx.save();
    ctx.translate(W / 2, CONFIG.TITLE_TAP_Y);
    ctx.scale(pulse, pulse);
    this.drawText(ctx, 'Tap to fly', 0, 0, 40, '#ffc62e');
    ctx.restore();
  }

  // "Notice to all mosquitoes" sheet, taped to the wall right of the window
  // (new players only). Same cream paper as the game over calendar page.
  drawNotice(ctx) {
    const extra = this.noise.on ? 18 : 0; // room for the noise line
    const n = { ...CONFIG.NOTICE, h: CONFIG.NOTICE.h + extra };
    const ink = '#2a1d14';
    ctx.save();
    ctx.translate(n.x + n.w / 2, n.y + n.h / 2);
    ctx.rotate(n.tilt);
    ctx.translate(-n.w / 2, -n.h / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f7efd9';
    ctx.fillRect(0, 0, n.w, n.h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(120,90,50,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 44.5; y < n.h - 6; y += 18) {
      ctx.moveTo(8, y);
      ctx.lineTo(n.w - 8, y);
    }
    ctx.stroke();

    // Two strips of tape at the top corners.
    for (const [x, r] of [[16, -0.6], [n.w - 16, 0.6]]) {
      ctx.save();
      ctx.translate(x, 2);
      ctx.rotate(r);
      ctx.fillStyle = 'rgba(230,220,190,0.8)';
      ctx.fillRect(-15, -6, 30, 12);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c62f2a';
    ctx.font = '900 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NOTICE TO ALL MOSQUITOES:', n.w / 2, 16, n.w - 12);
    ctx.fillStyle = ink;
    ctx.font = `700 21px ${HANDWRITING}`;
    ctx.fillText('Dodge these.', n.w / 2, 35, n.w - 12);

    const items = [['clothes', 'Clothes line'], ['bedpost', 'Bedpost'], ['coil', 'Coil + smoke']];
    const colW = n.w / items.length;
    items.forEach(([key, label], i) => {
      const cx = colW * i + colW / 2;
      drawThumb(ctx, key, { x: cx - 22, y: 50, w: 44, h: 56 });
      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(label, cx, 116, colW - 2);
    });

    ctx.font = `700 14px ${HANDWRITING}`;
    ctx.fillText('Tap to flap through the gaps.', n.w / 2, 136, n.w - 10);
    ctx.fillStyle = '#c62f2a';
    ctx.fillText('Pray NEPA no bring light...', n.w / 2, 154, n.w - 10);
    if (extra) {
      ctx.fillStyle = ink;
      ctx.fillText(CONFIG.NOTICE_NOISE_LINE, n.w / 2, 172, n.w - 10);
    }

    // The room is dark: dim the sheet a touch so it sits on the wall.
    ctx.fillStyle = 'rgba(10,12,30,0.12)';
    ctx.fillRect(0, 0, n.w, n.h);
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    this.drawText(ctx, 'Paused', W / 2, 270, 36);
    this.drawHint(ctx, 'Tap to resume');
  }

  drawGameOver(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);
    if (this.ui) return; // the HTML card (src/ui.js) draws the rest
    const dw = CONFIG.DAZED_GAMEOVER_W;
    const dh = ASSETS.mosquito_dazed.frameH * (dw / ASSETS.mosquito_dazed.frameW);
    drawAsset(ctx, 'mosquito_dazed', { x: (W - dw) / 2, y: 270 - 24 - dh, w: dw, h: dh });
    this.drawText(ctx, this.headline(), W / 2, 290, 32, '#ff6b5b');
    if (this.gameOverLine) this.drawText(ctx, this.gameOverLine, W / 2, 328, 18, '#ffe7c2');
    this.drawText(ctx, `Bites: ${this.score}`, W / 2, 380, 28);
    this.drawText(ctx, `Best: ${this.best}`, W / 2, 418, 22, '#cfd8e3');
    if (this.newBest) this.drawText(ctx, 'New best!', W / 2, 456, 20, '#ffd23f');

    const ready = performance.now() - this.gameOverAt >= CONFIG.RESTART_LOCK_MS;
    const b = RESTART_BTN;
    ctx.globalAlpha = ready ? 1 : 0.5;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 14) : ctx.rect(b.x, b.y, b.w, b.h);
    ctx.fill();
    ctx.font = '800 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b2433';
    ctx.fillText('Fly again', W / 2, b.y + b.h / 2);
    ctx.globalAlpha = 1;

    // Share: outlined, secondary to "Fly again".
    const s = SHARE_BTN;
    ctx.fillStyle = this.sharePressed ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(s.x, s.y, s.w, s.h, 14) : ctx.rect(s.x, s.y, s.w, s.h);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('Share score', W / 2, s.y + s.h / 2);

    if (this.toast && performance.now() < this.toastUntil) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(W / 2 - 110, 607, 220, 28, 10) : ctx.rect(W / 2 - 110, 607, 220, 28);
      ctx.fill();
      ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(this.toast, W / 2, 621);
    }
  }

  drawHitboxes(ctx) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ff2d55';
    for (const b of this.obstacles.hitboxes()) ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    this.noise.drawBand(ctx);
    if (this.state !== 'gameover') {
      const hb = this.mosquito.hitbox;
      ctx.strokeStyle = '#39ff14';
      ctx.strokeRect(hb.x + 0.5, hb.y + 0.5, hb.w - 1, hb.h - 1);
    }
    ctx.strokeStyle = '#ffcc00';
    ctx.beginPath();
    ctx.moveTo(0, CONFIG.FLOOR_Y - 0.5);
    ctx.lineTo(W, CONFIG.FLOOR_Y - 0.5);
    ctx.stroke();
  }
}
