// Scrolling obstacle pairs: clothes from the top, bedpost or coil from the bottom.
// Speed, gap, spacing and where each gap sits come from the round's course
// (src/course.js), which depends on the mode.

import { CONFIG } from './config.js';
import { drawObstacle, hitboxesFor, buildCoilArt } from './sprites.js';
import { makeCourse, speedFor, gapFor } from './course.js';

export { speedFor, gapFor };

export class Obstacles {
  constructor() {
    this.reset();
  }

  reset(course = makeCourse('classic')) {
    this.course = course;
    this.pairs = [];
    this.passedCount = 0; // pairs cleared this round (the score without bonuses)
    this.spawned = 0;     // pairs made this round
    this.lastCentre = null;
    this.lastKey = null;  // GAME_FEEL: the last bottom obstacle, and how many in a row
    this.sameRun = 0;
    this.nextX = course.firstPairX();
    this.setBites(0);
  }

  // Called with the current score; new pairs use the gap, all pairs the speed.
  setBites(bites) {
    this.bites = bites;
    this.speed = this.course.speed(bites, this.passedCount);
  }

  spawn(x) {
    const index = this.spawned + 1;
    const gap = this.course.gap(this.bites, index);
    const gapTop = this.course.gapTop(index, gap, this.lastCentre, this.speed);
    let bottomKey = this.course.rand() < 0.5 ? 'bedpost' : 'coil';
    if (CONFIG.GAME_FEEL) {
      // Never more than MAX_SAME_IN_ROW of the same bottom obstacle in a row.
      if (bottomKey === this.lastKey && this.sameRun >= CONFIG.FEEL.MAX_SAME_IN_ROW) {
        bottomKey = bottomKey === 'bedpost' ? 'coil' : 'bedpost';
      }
      this.sameRun = bottomKey === this.lastKey ? this.sameRun + 1 : 1;
      this.lastKey = bottomKey;
    }
    const pair = {
      x,
      index,
      gapTop,
      gapBottom: gapTop + gap,
      bottomKey,
      passed: false,
      art: {},
    };
    // Coil smoke is fitted to this obstacle's length once, at spawn.
    if (pair.bottomKey === 'coil') pair.art.coil = buildCoilArt(CONFIG.FLOOR_Y - pair.gapBottom);
    this.pairs.push(pair);
    this.spawned = index;
    this.lastCentre = gapTop + gap / 2;
  }

  // Returns the number of pairs passed this step.
  update(dt, mosquitoLeft) {
    const dx = this.speed * dt;
    const period = CONFIG.OBSTACLE_WIDTH + this.course.spacing();

    for (const p of this.pairs) p.x -= dx;
    this.nextX -= dx;

    while (this.nextX < CONFIG.WIDTH + period) {
      this.spawn(this.nextX);
      this.nextX += period;
    }

    let scored = 0;
    for (const p of this.pairs) {
      if (!p.passed && p.x + CONFIG.OBSTACLE_WIDTH < mosquitoLeft) {
        p.passed = true;
        scored++;
        this.passedCount++;
      }
    }
    this.pairs = this.pairs.filter((p) => p.x + CONFIG.OBSTACLE_WIDTH > -10);
    return scored;
  }

  // The next pair Amos hasn't cleared yet.
  next() {
    return this.pairs.find((p) => !p.passed) || null;
  }

  // On-screen rects for each obstacle in a pair.
  rects(p) {
    const w = CONFIG.OBSTACLE_WIDTH;
    return {
      top: { key: 'clothes', rect: { x: p.x, y: 0, w, h: p.gapTop } },
      bottom: { key: p.bottomKey, rect: { x: p.x, y: p.gapBottom, w, h: CONFIG.FLOOR_Y - p.gapBottom } },
    };
  }

  // Every solid box, tagged with what it belongs to ('clothes', 'bedpost' or
  // 'coil'; the coil's smoke box counts as 'coil' and also has smoke: true).
  hitboxes() {
    const out = [];
    for (const p of this.pairs) {
      const r = this.rects(p);
      for (const side of [r.top, r.bottom]) {
        for (const b of hitboxesFor(side.key, side.rect)) out.push({ ...b, key: side.key, top: side === r.top });
      }
    }
    return out;
  }

  draw(ctx, opts = {}) {
    for (const p of this.pairs) {
      const r = this.rects(p);
      drawObstacle(ctx, r.top.key, r.top.rect, p.art, opts);
      drawObstacle(ctx, r.bottom.key, r.bottom.rect, p.art, opts);
    }
  }
}
