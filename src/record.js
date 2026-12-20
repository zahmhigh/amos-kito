// Recording mode (?record=1 only; main.js never loads this file otherwise).
//
// Used by tools/record-clip.js to film a promo clip. It:
//  - exposes the game on window (window.game, window.audio)
//  - taps the master audio output into a MediaStreamDestination, so the clip
//    gets the game's sound as well as the speakers
//  - runs a director, stepped with the game's fixed 60 Hz update, that taps
//    through the title, flies Amos on autopilot, triggers NEPA, crashes him
//    into a clothes stack and finishes on an end card.
//
// The autopilot minds the noise meter: it starts out nervy (double taps) so
// the sleeper's bubble reaches "Hmm...", then flies normally, glides (fewer,
// later flaps) if the meter climbs high, and steers out of any swat band. With &swat=1 the ending
// is a swat instead of the clothes crash.

import { CONFIG } from './config.js';
import { ASSETS, drawAsset, hasImage } from './sprites.js';

const W = CONFIG.WIDTH;
const H = CONFIG.HEIGHT;
const STEP = CONFIG.STEP;
const SWAT_SHOT = new URLSearchParams(location.search).get('swat') === '1';

// Noise governor: from GLIDE_AT the autopilot glides until the meter is back
// under CALM_AT.
const GLIDE_AT = 60;
const CALM_AT = 45;
// Nervy start: bursts of 2-3 quick taps until the meter reaches this, to show "Hmm...".
const NERVY_UNTIL = 55;

// Timeline (seconds). Play time counts from the first tap.
const T = {
  titleHold: 1.8,      // title screen before the first tap
  nepaAtPlay: 7.0,     // trigger NEPA this long into play (same as the N key)
  crashAfterCut: 0.9,  // after the light cuts, wait, then aim into the clothes
  gameOverHold: 2.7,   // game over screen before the end card
  endCard: 3.0,        // end card length
};

export function install({ game, audio, canvas }) {
  window.game = game;
  window.audio = audio;

  // Audio: start the context now (the recorder allows autoplay) and send the
  // master output to a stream as well as the speakers.
  audio.unlock();
  let audioStream = null;
  if (audio.ctx && audio.master) {
    const dest = audio.ctx.createMediaStreamDestination();
    audio.master.connect(dest);
    audioStream = dest.stream;
  }

  const d = {
    phase: 'waiting',  // waiting -> title -> play -> crash -> dying -> gameover -> endcard -> done
    t: 0,              // time in this phase
    playT: 0,
    lastTap: -1,
    sawLight: false,
    cutAt: -1,
    gliding: false,
    stage: 'zzz',
    swatCalled: false,
    swatSeen: null,
    nervy: true,
    burst: 0,
    log: [],
  };

  const mark = (what) => d.log.push({ what, playT: +d.playT.toFixed(2), score: game.score });

  const tap = () => {
    game.press(-1, -1);
    d.lastTap = d.playT;
  };

  // Next obstacle pair Amos hasn't cleared yet.
  const nextPair = () => {
    const hb = game.mosquito.hitbox;
    return game.obstacles.pairs.find((p) => p.x + CONFIG.OBSTACLE_WIDTH > hb.x);
  };

  // Aim for a height; tap only when he has dropped below it and isn't already
  // rising, with a short gap between taps so the flight stays smooth.
  const fly = (target, slack = 22) => {
    const m = game.mosquito;
    const ahead = m.y + m.vy * 0.05;
    if (ahead > target + slack && m.vy > -150 && d.playT - d.lastTap > 0.16) tap();
  };

  // Gliding: as few flaps as the physics allows. He sinks to just above the
  // bottom of the gap and flaps only when falling onto it, so each flap
  // carries him a full rise and fall (~0.6 s) instead of a short hop.
  const glide = (p) => {
    const m = game.mosquito;
    const ahead = m.y + m.vy * 0.08;
    if (ahead > p.gapBottom - 40 && m.vy > 0 && d.playT - d.lastTap > 0.16) tap();
  };

  // Nervy: each time he needs a flap, a burst of 2-3 quick taps, but only as
  // many as fit under the top of the gap (~62 px for the first, ~36 each extra).
  const nervy = (p) => {
    const m = game.mosquito;
    const ahead = m.y + m.vy * 0.05;
    if (d.burst > 0) {
      if (d.playT - d.lastTap >= 0.09) { tap(); d.burst--; }
      return;
    }
    if (ahead > (p.gapTop + p.gapBottom) / 2 + 45 && m.vy > -150 && d.playT - d.lastTap > 0.16) {
      tap();
      const room = Math.floor((m.y - (p.gapTop + 14) - 62) / 36);
      d.burst = Math.max(0, Math.min(d.playT % 1 < 0.5 ? 1 : 2, room));
    }
  };

  // Fly this pair's gap, minding the noise meter and any swat.
  const pilot = (p) => {
    const nz = game.noise;
    if (nz.meter >= GLIDE_AT) d.gliding = true;
    if (nz.meter < CALM_AT) d.gliding = false;
    let target = (p.gapTop + p.gapBottom) / 2;
    const b = nz.band();
    if (!(b && nz.swat.phase === 'warning')) {
      if (nz.meter >= NERVY_UNTIL) d.nervy = false;
      if (d.nervy) nervy(p);
      else if (d.gliding) glide(p);
      else fly(target);
      return;
    }
    {
      // Leave the band by whichever edge is closer and still inside the gap.
      const up = b.y - 20;
      const down = b.y + b.h + 20;
      const upOk = up > p.gapTop + 25;
      const downOk = down < p.gapBottom - 25;
      const m = game.mosquito;
      if (upOk && (!downOk || Math.abs(m.y - up) < Math.abs(m.y - down))) target = up;
      else if (downOk) target = down;
    }
    fly(target);
  };

  const noteNoise = () => {
    const s = game.noise.stage();
    if (s !== d.stage) { d.stage = s; mark(`bubble: ${s}, meter ${game.noise.meter.toFixed(0)}`); }
  };

  const director = () => {
    d.t += STEP;
    switch (d.phase) {
      case 'title':
        if (d.t >= T.titleHold) { tap(); d.phase = 'play'; d.t = 0; mark('first tap'); }
        break;

      case 'play':
      case 'crash': {
        if (game.state !== 'playing') {
          if (game.state === 'dying') { mark(`crash: ${game.crashCause}`); d.phase = 'dying'; d.t = 0; }
          break;
        }
        d.playT += STEP;
        const n = game.nepa;
        if (d.phase === 'play') {
          if (d.playT >= T.nepaAtPlay && !d.sawLight && n.state === 'idle') {
            game.debugNepa();
            d.sawLight = true;
            mark('NEPA triggered');
          }
          // Keep the clip short: use the shortest power-on time the real game
          // can pick (NEPA_LIT_MIN_S from the fade starting).
          if (n.state === 'fade' && n.t <= STEP * 1.5) {
            n.litFor = CONFIG.NEPA_LIT_MIN_S - CONFIG.NEPA_FADE_S - CONFIG.NEPA_CUT_WARN_S;
          }
          if (d.sawLight && d.cutAt < 0 && n.state === 'idle' && n.bannerT > 0) {
            d.cutAt = d.playT;
            mark(`light cut, lit for ${n.litFor.toFixed(2)} s`);
          }
          if (d.cutAt >= 0 && d.playT - d.cutAt >= T.crashAfterCut) {
            d.phase = 'crash';
            mark(SWAT_SHOT ? 'calling the swat' : 'aiming at clothes');
          }
        }
        noteNoise();
        if (game.noise.swat && game.noise.swat !== d.swatSeen) {
          d.swatSeen = game.noise.swat;
          mark(`swat warning at y ${game.noise.swat.c.toFixed(0)}`);
        }
        const p = nextPair();
        if (!p) break;
        if (d.phase === 'crash' && SWAT_SHOT) {
          // Swat ending: the sleeper swats where Amos is, and he stays in the
          // band. A flap lifts him ~63 px, about the band's height, so he flaps
          // only as he reaches its bottom edge and each hop tops out at its top.
          if (!d.swatCalled) { game.debugSwat(); d.swatCalled = true; }
          const b = game.noise.band();
          const m = game.mosquito;
          if (!b) fly((p.gapTop + p.gapBottom) / 2);
          else if (m.vy > 0 && m.y >= b.y + b.h + 1) tap();
          break;
        }
        if (d.phase === 'crash') fly(p.gapTop - 45); // straight into the clothes stack
        else pilot(p);
        break;
      }

      case 'dying':
        if (game.state === 'gameover') { d.phase = 'gameover'; d.t = 0; mark(`game over: ${game.gameOverLine}`); }
        break;

      case 'gameover':
        if (d.t >= T.gameOverHold) { d.phase = 'endcard'; d.t = 0; mark('end card'); }
        break;

      case 'endcard':
        if (d.t >= T.endCard) { d.phase = 'done'; mark('done'); }
        break;

      default:
        break;
    }
  };

  const update = game.update.bind(game);
  game.update = (dt) => {
    if (d.phase !== 'waiting' && d.phase !== 'done') director();
    update(dt);
  };

  const draw = game.draw.bind(game);
  game.draw = (ctx) => {
    draw(ctx);
    if (d.phase === 'endcard' || d.phase === 'done') drawEndCard(ctx, game, d.phase === 'done' ? T.endCard : d.t);
  };

  window.rec = {
    audioStream,
    canvas,
    get phase() { return d.phase; },
    get log() { return d.log; },
    voicesLoaded: () => Object.keys(audio.buffers).length,
    start() { d.phase = 'title'; d.t = 0; },
  };
}

function ease(x) {
  const c = Math.min(1, Math.max(0, x));
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

// End card: the darkened room, the logo, then the address in big text.
function drawEndCard(ctx, game, t) {
  ctx.save();
  ctx.globalAlpha = ease(t / 0.35);
  game.drawRoom(ctx); // dark room, sleeper still snoring
  ctx.fillStyle = 'rgba(6,6,16,0.55)';
  ctx.fillRect(0, 0, W, H);

  // Logo pops in.
  const lp = ease((t - 0.15) / 0.45);
  if (hasImage('logo')) {
    const a = ASSETS.logo;
    const w = 320 * (0.85 + 0.15 * lp);
    const h = a.drawH * (w / a.drawW);
    ctx.globalAlpha = lp;
    drawAsset(ctx, 'logo', { x: (W - w) / 2, y: 150 - h / 2 + 10, w, h });
  }

  // Then the address.
  const tp = ease((t - 0.6) / 0.4);
  ctx.globalAlpha = tp;
  const y = 370 + (1 - tp) * 16;
  game.drawText(ctx, 'Play free at', W / 2, y, 30, '#ffffff');
  game.drawText(ctx, 'amoskito.app', W / 2, y + 56, 48, '#ffd23f');
  ctx.restore();
}
