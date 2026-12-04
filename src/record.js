// Recording mode (?record=1 only; main.js never loads this file otherwise).
//
// Used by tools/record-clip.js to film a promo clip. It:
//  - exposes the game on window (window.game, window.audio)
//  - taps the master audio output into a MediaStreamDestination, so the clip
//    gets the game's sound as well as the speakers
//  - runs a director, stepped with the game's fixed 60 Hz update, that taps
//    through the title, flies Amos on autopilot, triggers NEPA, crashes him
//    into a clothes stack and finishes on an end card.

import { CONFIG } from './config.js';
import { ASSETS, drawAsset, hasImage } from './sprites.js';

const W = CONFIG.WIDTH;
const H = CONFIG.HEIGHT;
const STEP = CONFIG.STEP;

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
  const fly = (target) => {
    const m = game.mosquito;
    const ahead = m.y + m.vy * 0.05;
    if (ahead > target + 22 && m.vy > -150 && d.playT - d.lastTap > 0.16) tap();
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
          if (d.cutAt >= 0 && d.playT - d.cutAt >= T.crashAfterCut) { d.phase = 'crash'; mark('aiming at clothes'); }
        }
        const p = nextPair();
        if (!p) break;
        const target = d.phase === 'crash'
          ? p.gapTop - 45                      // straight into the clothes stack
          : (p.gapTop + p.gapBottom) / 2;      // centre of the gap
        fly(target);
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
