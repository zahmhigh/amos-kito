// Scrolling obstacle pairs: clothes from the top, bedpost or coil from the bottom.
// Speed, gap, spacing and where each gap sits come from the round's course
// (src/course.js), which depends on the mode. After 20 Bites some pairs are
// tricky obstacles (Phase 2.4, src/tricky.js).

import { CONFIG } from './config.js';
import { drawObstacle, hitboxesFor, buildCoilArt } from './sprites.js';
import { makeCourse, speedFor, gapFor, nearTop, topRange } from './course.js';
import * as tricky from './tricky.js';

export { speedFor, gapFor };

export class Obstacles {
  constructor() {
    this.reset();
  }

  // trickyRand: the room's tricky stream (src/rng.js) in a seeded room.
  // room (Phase 2.5): another room's obstacles ({ top, bottoms }), or null for the bedroom.
  reset(course = makeCourse('classic'), trickyRand = undefined, room = null) {
    this.course = course;
    this.room = room;
    this.hold = false;          // the corridor's landlord: no new pairs while his doors come
    this.cap = undefined;       // ...and the speed eases down to this (px/s) and holds there
    this.easeRate = undefined;  // px/s², while easing to or back from the cap
    this.pairs = [];
    this.passedCount = 0; // pairs cleared this round (the score without bonuses)
    this.spawned = 0;     // pairs made this round
    this.lastCentre = null;
    this.lastKey = null;  // GAME_FEEL: the last bottom obstacle, and how many in a row
    this.sameRun = 0;
    this.nextX = course.firstPairX();
    this.tricky = new tricky.Tricky();
    this.tricky.reset(trickyRand);
    this.trickyAllowed = () => true; // the game says no while NEPA is on
    this.events = [];     // tricky sounds and first sightings, for the game to play
    this.speed = undefined;
    this.setBites(0);
  }

  // Called with the current score; new pairs use the gap, all pairs the speed.
  // With tricky obstacles on, the speed holds at the 20-Bite level while a
  // round's first pair of each kind is on its way, doesn't rise while a bat or
  // gecko is timing itself against Amos, and eases to each new value.
  setBites(bites) {
    this.bites = bites;
    let s = this.course.speed(bites, this.passedCount);
    if (!this.course.trickyOn()) {
      if (this.easeRate === undefined) {
        this.speed = s;
        return;
      }
      // The landlord's cap: ease down to it, hold, then ease back up after.
      this.target = this.cap === undefined ? s : Math.min(s, this.cap);
      if (this.speed === undefined) this.speed = this.target;
      return;
    }
    const T = CONFIG.TRICKY;
    if (this.introducing()) s = Math.min(s, speedFor(T.HOLD_BITES));
    const timed = this.pairs.some((p) => (p.kind === 'bat' || p.kind === 'gecko') && p.seen && tricky.pending(p));
    if (timed && this.target !== undefined) s = Math.min(s, this.target);
    this.target = s;
    if (this.speed === undefined) this.speed = s;
  }

  // A round's first pair of a kind is still ahead of Amos.
  introducing() {
    return this.pairs.some((p) => p.intro && tricky.pending(p));
  }

  // Some tricky pair is still ahead of Amos (NEPA waits).
  trickyPending() {
    return this.pairs.some((p) => tricky.pending(p));
  }

  // Amos is passing a tricky pair, or will be within `ahead` px (no swat starts).
  trickyNear(ahead) {
    return this.pairs.some((p) => tricky.near(p, ahead));
  }

  spawn(x) {
    const T = CONFIG.TRICKY;
    const index = this.spawned + 1;
    let gap = this.course.gap(this.bites, index);
    const on = this.course.trickyOn();
    let pick = null;
    if (on) {
      // The score this pair will be reached at: gaps cleared before it in a
      // seeded room; otherwise about the Bites now plus the pairs before it.
      const level = this.course.byGaps ? index - 1 : this.bites - this.passedCount + index - 1;
      pick = this.tricky.choose(level, this.trickyAllowed());
      if (this.introducing() || (pick && pick.intro)) gap = Math.max(gap, gapFor(T.HOLD_BITES));
      if (pick) gap = Math.max(gap, T.MIN_GAP);
    }
    const kind = pick ? pick.kind : null;
    // The spray's pair stays near the last one: the cloud sits under both gaps.
    let gapTop = kind === 'spray' && this.lastCentre !== null
      ? nearTop(gap, this.lastCentre, T.SPRAY.MAX_SHIFT, this.course.rand)
      : this.course.gapTop(index, gap, this.lastCentre, this.speed);
    // After a bat, Amos may have to stay low until he's past its reach: the
    // next gap is never much higher.
    const prev = this.pairs[this.pairs.length - 1];
    if (prev && prev.kind === 'bat') {
      const [lo, hi] = topRange(gap);
      gapTop = Math.round(Math.min(hi, Math.max(lo, gapTop, this.lastCentre - T.BAT.NEXT_RISE - gap / 2)));
    }
    const keys = this.room ? this.room.bottoms : ['bedpost', 'coil'];
    let bottomKey = this.course.rand() < 0.5 ? keys[0] : keys[1];
    // The swaying line and the gecko stand on a bedpost (no coil smoke to refit as the gap moves).
    const forced = kind === 'line' || kind === 'gecko';
    if (forced) bottomKey = 'bedpost';
    if (CONFIG.GAME_FEEL) {
      // Never more than MAX_SAME_IN_ROW of the same bottom obstacle in a row.
      if (!forced && bottomKey === this.lastKey && this.sameRun >= CONFIG.FEEL.MAX_SAME_IN_ROW) {
        bottomKey = bottomKey === keys[0] ? keys[1] : keys[0];
      }
      this.sameRun = bottomKey === this.lastKey ? this.sameRun + 1 : 1;
      this.lastKey = bottomKey;
    }
    bottomKey = this.course.bottom(index) || bottomKey; // the Wake Oga drill's set layout
    const pair = {
      x,
      index,
      gapTop,
      gapBottom: gapTop + gap,
      bottomKey,
      passed: false,
      art: {},
    };
    if (kind) {
      pair.kind = kind;
      pair.intro = pick.intro;
      tricky.setup(pair, this.pairs[this.pairs.length - 1] || null, this.tricky.rand, this.course.spacing());
    }
    // Coil smoke is fitted to this obstacle's length once, at spawn.
    if (pair.bottomKey === 'coil' && kind !== 'net') pair.art.coil = buildCoilArt(CONFIG.FLOOR_Y - pair.gapBottom);
    this.pairs.push(pair);
    this.spawned = index;
    this.lastCentre = gapTop + gap / 2;
  }

  // Returns the number of pairs passed this step.
  update(dt, mosquitoLeft) {
    if (this.course.trickyOn() && this.speed !== this.target) {
      const step = CONFIG.TRICKY.SPEED_EASE * dt;
      this.speed += Math.max(-step, Math.min(step, this.target - this.speed));
    } else if (this.easeRate !== undefined) {
      const step = this.easeRate * dt;
      this.speed += Math.max(-step, Math.min(step, this.target - this.speed));
      if (this.cap === undefined && this.speed === this.target) this.easeRate = undefined; // back to normal
    }
    const dx = this.speed * dt;
    const period = CONFIG.OBSTACLE_WIDTH + this.course.spacing();

    for (const p of this.pairs) p.x -= dx;
    this.nextX -= dx;

    while (!this.hold && this.nextX < CONFIG.WIDTH + period) {
      this.spawn(this.nextX);
      this.nextX += period + this.course.extraAfter(this.spawned);
    }

    for (const p of this.pairs) if (p.kind) tricky.tick(p, dt, this.speed, this.events);

    let scored = 0;
    for (const p of this.pairs) {
      if (!p.passed && p.x + CONFIG.OBSTACLE_WIDTH < mosquitoLeft) {
        p.passed = true;
        scored++;
        this.passedCount++;
      }
    }
    // A pair stays while any of its art (the bat's racket, the spray cloud) is on screen.
    this.pairs = this.pairs.filter((p) => (p.kind ? tricky.extent(p).right + 120 : p.x + CONFIG.OBSTACLE_WIDTH) > -10);
    return scored;
  }

  // What happened this step (sounds, first sightings), emptied as it's read.
  takeEvents() {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  // The next pair Amos hasn't cleared yet.
  next() {
    return this.pairs.find((p) => !p.passed) || null;
  }

  // On-screen rects for each obstacle in a pair.
  rects(p) {
    const w = CONFIG.OBSTACLE_WIDTH;
    return {
      top: { key: this.room ? this.room.top : 'clothes', rect: { x: p.x, y: 0, w, h: p.gapTop } },
      bottom: { key: p.bottomKey, rect: { x: p.x, y: p.gapBottom, w, h: CONFIG.FLOOR_Y - p.gapBottom } },
    };
  }

  // Every solid box, tagged with what it belongs to ('clothes', 'bedpost' or
  // 'coil'; the coil's smoke box counts as 'coil' and also has smoke: true).
  // The corridor: 'wrappers', 'buckets' or 'stove' (its asset key without "obstacle_").
  // Tricky pairs: 'line' (a swaying pair's clothes and bedpost), 'net',
  // 'gecko' (its tongue, while out) and 'spray' (Oga's hand and can).
  hitboxes() {
    const out = [];
    for (const p of this.pairs) {
      if (p.kind === 'net') {
        out.push(...tricky.netBoxes(p));
        continue;
      }
      const r = this.rects(p);
      for (const side of [r.top, r.bottom]) {
        const key = p.kind === 'line' ? 'line' : side.key.replace(/^obstacle_/, '');
        for (const b of hitboxesFor(side.key, side.rect)) out.push({ ...b, key, top: side === r.top });
      }
      if (p.kind) out.push(...tricky.boxes(p));
    }
    return out;
  }

  // The bat's racket head while it sweeps, as ellipses tagged 'bat'.
  ellipses() {
    const out = [];
    for (const p of this.pairs) {
      const e = tricky.batHead(p);
      if (e) out.push({ ...e, key: 'bat' });
    }
    return out;
  }

  // The spray pair whose cloud Amos's box is in, or null.
  cloudAt(box) {
    for (const p of this.pairs) {
      const e = tricky.cloudShape(p);
      if (e && tricky.boxInEllipse(box, e)) return p;
    }
    return null;
  }

  draw(ctx, opts = {}) {
    for (const p of this.pairs) {
      if (p.kind === 'net') {
        tricky.drawNet(ctx, p, !!opts.lit);
        continue;
      }
      const r = this.rects(p);
      drawObstacle(ctx, r.top.key, r.top.rect, p.art, opts);
      drawObstacle(ctx, r.bottom.key, r.bottom.rect, p.art, opts);
    }
    // The bat, gecko and spray hand in front of every pair.
    for (const p of this.pairs) if (p.kind) tricky.drawHazard(ctx, p, !!opts.lit);
  }

  // Spray clouds, over Amos.
  drawClouds(ctx, opts = {}) {
    for (const p of this.pairs) if (p.kind === 'spray') tricky.drawCloud(ctx, p, !!opts.lit);
  }

  // D: the ellipses (bat head, cloud), dashed while they can't hurt.
  drawShapes(ctx) {
    for (const p of this.pairs) if (p.kind) tricky.drawShapes(ctx, p);
  }
}
