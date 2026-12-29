// The settings one round is played with, by mode (Phase 2.1):
//
//   classic   the normal game
//   guided    the guided first flight: gaps 1-3 slow and wide, easing back to
//             normal over gaps 4-6; noise, NEPA, coil smoke and gusts from gap 7
//   practice  the same opening, replayed after crashes (CRASH_TIPS)
//   learner   Small small mode, at level 1-3 (SMALL_SMALL)
//   chill     Small small's level 3, for anyone who picks it (CHILL_MODE)
//
// DAILY_ROOM (Phase 2.2) adds seeded rooms: the Daily Room, its practice, a
// Beat my round link, and with the switch on every normal round, so any round
// can be challenged. A seeded course draws from its own random stream
// (src/rng.js) and ramps up by gaps cleared, not by Bites, so NEPA and dodge
// bonuses never change the obstacles: pair 30 is the same for everyone. The
// Daily Room also opens with three spacious gaps (DAILY.OPENING_*).
//
// Gravity, flap push, max fall and Amos's hitbox are the same in every mode.
// With every Phase 2.1 switch off, the classic course gives exactly the
// numbers (and uses Math.random in exactly the same order) as before.

import { CONFIG } from './config.js';

const W = CONFIG.WIDTH;

// Difficulty ramp: speed and gap for a given score.
function rampSteps(bites, every) {
  return Math.floor(Math.max(0, bites - CONFIG.RAMP_START_BITES) / every);
}

export function speedFor(bites) {
  const s = CONFIG.SCROLL_SPEED + CONFIG.RAMP_SPEED_STEP * rampSteps(bites, CONFIG.RAMP_SPEED_EVERY);
  return Math.min(s, CONFIG.RAMP_SPEED_MAX);
}

export function gapFor(bites) {
  const g = CONFIG.GAP_SIZE - CONFIG.RAMP_GAP_STEP * rampSteps(bites, CONFIG.RAMP_GAP_EVERY);
  return Math.max(g, CONFIG.RAMP_GAP_MIN);
}

function lerp(a, b, t) {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function randRange(min, max, rand = () => Math.random()) {
  return min + rand() * (max - min);
}

// Highest and lowest gapTop for a gap this tall.
export function topRange(gap) {
  return [CONFIG.MIN_TOP, Math.min(CONFIG.LONGEST_TOP, CONFIG.FLOOR_Y - gap - CONFIG.MIN_TOP)];
}

function clampTop(top, gap) {
  const [lo, hi] = topRange(gap);
  return Math.round(Math.min(hi, Math.max(lo, top)));
}

// GAME_FEEL: how far a gap's centre may move from the last one, so every gap
// is reachable. In the open space between two pairs (spacing / speed seconds)
// Amos can climb about |FLAP_PUSH| / 2 px a second by flapping (each flap
// rises |FLAP_PUSH|^2 / 2g in |FLAP_PUSH| / g seconds), and fall 1/2 g t^2
// (capped at MAX_FALL_SPEED). Each is scaled by FEEL.SHIFT_SAFETY.
export function maxShift(speed, spacing) {
  const t = spacing / speed;
  const climb = (Math.abs(CONFIG.FLAP_PUSH) / 2) * t;
  const g = CONFIG.GRAVITY * CONFIG.FALL_GRAVITY_MULT;
  const tCap = CONFIG.MAX_FALL_SPEED / g;
  const fall = t <= tCap ? 0.5 * g * t * t : 0.5 * g * tCap * tCap + CONFIG.MAX_FALL_SPEED * (t - tCap);
  return { up: climb * CONFIG.FEEL.SHIFT_SAFETY, down: fall * CONFIG.FEEL.SHIFT_SAFETY };
}

// A random gapTop, as the game has always picked it; with GAME_FEEL, kept
// within reach of the last gap's centre (same single random draw).
function randomTop(gap, prevCentre, speed, spacing, rand) {
  const [lo, hi] = topRange(gap);
  let top = Math.round(randRange(lo, hi, rand));
  if (CONFIG.GAME_FEEL && prevCentre !== null) {
    const s = maxShift(speed, spacing);
    const c = Math.min(prevCentre + s.down, Math.max(prevCentre - s.up, top + gap / 2));
    top = clampTop(c - gap / 2, gap);
  }
  return top;
}

// Random top within ±shift of the last centre (guided flights, the spray's pair).
export function nearTop(gap, prevCentre, shift, rand) {
  const c = prevCentre + randRange(-shift, shift, rand);
  return clampTop(c - gap / 2, gap);
}

// opts (DAILY_ROOM): rand, the room's course stream (default Math.random);
// byGaps, ramp up by gaps cleared instead of Bites; opening, the Daily Room's
// three spacious gaps.
class Course {
  constructor(mode, { rand = () => Math.random(), byGaps = false, opening = false } = {}) {
    this.mode = mode;
    this.rand = rand;
    this.byGaps = byGaps;
    this.opening = opening;
  }

  // Where the first pair spawns.
  firstPairX() {
    return CONFIG.GAME_FEEL ? CONFIG.FEEL.FIRST_PAIR_X : CONFIG.FIRST_PAIR_X;
  }

  speed(bites, passed) { return speedFor(this.byGaps ? passed : bites); }
  // Gap height for pair `index` (1 = the first pair).
  gap(bites, index) {
    const g = this.baseGap(bites, index);
    const D = CONFIG.DAILY;
    if (this.opening && index <= D.OPENING_GAPS) return Math.max(g, Math.round(CONFIG.GAP_SIZE * D.OPENING_GAP_MULT));
    return g;
  }
  baseGap(bites, index) { return gapFor(this.byGaps ? index - 1 : bites); }
  spacing() { return CONFIG.PAIR_SPACING; }
  // The Wake Oga drill only: extra px after pair `index`, and a set bottom obstacle.
  extraAfter() { return 0; }
  bottom() { return null; }
  // gapTop for pair `index` (1 = the first pair), given the last pair's centre.
  // The Daily Room's opening keeps each gap near the last (and the first near Amos).
  gapTop(index, gap, prevCentre, speed) {
    const D = CONFIG.DAILY;
    if (this.opening && index <= D.OPENING_GAPS + 1) {
      return nearTop(gap, index === 1 ? CONFIG.MOSQUITO_START_Y : prevCentre, D.OPENING_SHIFT, this.rand);
    }
    return randomTop(gap, prevCentre, speed, this.spacing(), this.rand);
  }

  // What's switched on, given the pairs cleared so far.
  // Phase 2.4: tricky obstacles, in the normal game, the Daily Room and
  // challenges only (never Small small or a guided flight).
  trickyOn() { return CONFIG.trickyOn(); }
  smokeDeadly() { return true; }
  noiseOn() { return true; }
  nepaOn() { return true; }
  nepaMinBites() { return CONFIG.NEPA_FIRST_MIN_BITES; }
  gustMult() { return 1; }
  freeKnock() { return false; }
  // The floor bounces Amos (once) before gap 1 in a guided flight.
  floorBounce() { return false; }
  // Guide line through each gap's centre, by pair index (opacity 0..1).
  guideAlpha() { return 0; }
}

// The guided opening: guided first flight ('guided') or its replay ('practice').
class GuidedCourse extends Course {
  speed(bites, passed) {
    const G = CONFIG.GUIDED;
    const slow = CONFIG.SCROLL_SPEED * G.SPEED_MULT;
    const t = (passed - G.GUIDED_GAPS) / (G.EASE_UNTIL - G.GUIDED_GAPS);
    return passed < G.EASE_UNTIL ? lerp(slow, CONFIG.SCROLL_SPEED, t) : speedFor(bites);
  }

  gap(bites, index) {
    const G = CONFIG.GUIDED;
    const wide = CONFIG.GAP_SIZE * G.GAP_MULT;
    if (index <= G.GUIDED_GAPS) return Math.round(wide);
    if (index <= G.EASE_UNTIL) return Math.round(lerp(wide, CONFIG.GAP_SIZE, (index - G.GUIDED_GAPS) / (G.EASE_UNTIL - G.GUIDED_GAPS)));
    return gapFor(bites);
  }

  firstPairX() {
    // Two seconds of clear air before the first pair comes on screen.
    return W + CONFIG.GUIDED.CLEAR_AIR_S * this.speed(0, 0);
  }

  gapTop(index, gap, prevCentre, speed) {
    const G = CONFIG.GUIDED;
    if (index === 1) return clampTop(CONFIG.MOSQUITO_START_Y + G.FIRST_DROP - gap / 2, gap); // just below
    if (index === 2) return nearTop(gap, prevCentre, G.LEVEL_JITTER, this.rand);              // almost level
    if (index === 3) return clampTop(prevCentre - randRange(G.CLIMB_MIN, G.MAX_SHIFT, this.rand) - gap / 2, gap); // a little higher
    if (index <= G.EASE_UNTIL + 1) return nearTop(gap, prevCentre, G.MAX_SHIFT, this.rand);
    return super.gapTop(index, gap, prevCentre, speed);
  }

  trickyOn() { return false; }
  smokeDeadly(passed) { return passed >= CONFIG.GUIDED.EASE_UNTIL; }
  noiseOn(passed) { return passed >= CONFIG.GUIDED.EASE_UNTIL; }
  nepaOn(passed) { return passed >= CONFIG.GUIDED.EASE_UNTIL; }
  floorBounce(passed) { return passed === 0; }

  guideAlpha(index) {
    // Full for gaps 1 and 2, fading on gap 3, gone after.
    return index <= 2 ? 1 : index === 3 ? 0.45 : 0;
  }
}

// Small small mode at `level` (3 = easiest, 1 = nearly normal).
class LearnerCourse extends Course {
  constructor(level, opts = {}, mode = 'learner') {
    super(mode, opts);
    this.level = level;
    this.k = level / CONFIG.LEARNER.LEVELS; // 1 at level 3: all the way to the easy value
  }

  ease(normal, easy) { return normal + (easy - normal) * this.k; }

  // No speed-up after 20 Bites at any level.
  speed() { return this.ease(CONFIG.SCROLL_SPEED, CONFIG.LEARNER.EASY.SCROLL_SPEED); }
  baseGap() { return Math.round(this.ease(CONFIG.GAP_SIZE, CONFIG.LEARNER.EASY.GAP_SIZE)); }
  spacing() { return Math.round(this.ease(CONFIG.PAIR_SPACING, CONFIG.LEARNER.EASY.PAIR_SPACING)); }
  trickyOn() { return false; }
  smokeDeadly() { return this.level < CONFIG.LEARNER.SMOKE_HARMLESS_FROM; }
  noiseOn() { return false; }
  nepaMinBites() { return Math.round(this.ease(CONFIG.NEPA_FIRST_MIN_BITES, CONFIG.LEARNER.EASY.NEPA_MIN_BITES)); }
  gustMult() { return this.ease(1, CONFIG.LEARNER.EASY.GUST_MULT); }
  freeKnock() { return this.level >= CONFIG.LEARNER.FREE_KNOCK_FROM; }
}

// mode: classic | guided | practice | learner, and with DAILY_ROOM daily |
// dailyPractice | challenge. level: Small small's level (0: off); a Small
// small player flies the Daily Room and its practice at their level.
// opts: { rand, byGaps } for a seeded room (src/rng.js).
// Phase 2.5: the corridor plays the normal game's course, without Phase 2.4's
// tricky obstacles (its own event is the landlord's doors, src/corridor.js).
class CorridorCourse extends Course {
  constructor(opts) {
    super('corridor', opts);
  }

  trickyOn() { return false; }
}

// Phase 3: "Wake Oga", the buzz drill (CONFIG.DRILL, src/drill.js). Six set gaps
// at one speed, then ordinary ones from a fixed seed, so it's the same every time.
class DrillCourse extends Course {
  constructor(opts) {
    super('drill', opts);
  }

  speed() { return CONFIG.DRILL.SPEED; }
  baseGap(bites, index) { return index === CONFIG.DRILL.EAR_PAIR ? CONFIG.DRILL.EAR_GAP : CONFIG.DRILL.GAP; }
  gapTop(index, gap, prevCentre, speed) {
    const c = CONFIG.DRILL.CENTRES[index - 1];
    return c === undefined ? super.gapTop(index, gap, prevCentre, speed) : clampTop(c - gap / 2, gap);
  }
  bottom(index) { return CONFIG.DRILL.BOTTOMS[index - 1] || null; }
  extraAfter(index) {
    return index === CONFIG.DRILL.EAR_PAIR ? CONFIG.DRILL.AFTER_EAR - CONFIG.OBSTACLE_WIDTH - this.spacing() : 0;
  }
  trickyOn() { return false; }
  nepaOn() { return false; }
}

export function makeCourse(mode, level = 0, opts = {}) {
  if (mode === 'drill') return new DrillCourse(opts);
  if (mode === 'corridor') return new CorridorCourse(opts);
  if (mode === 'guided' || mode === 'practice') return new GuidedCourse(mode, opts);
  if (mode === 'learner') return new LearnerCourse(level, opts);
  if (mode === 'chill') return new LearnerCourse(CONFIG.LEARNER.LEVELS, opts, 'chill');
  if (mode === 'daily' || mode === 'dailyPractice') {
    const o = { ...opts, opening: true };
    return level > 0 ? new LearnerCourse(level, o, mode) : new Course(mode, o);
  }
  return new Course(mode === 'challenge' ? 'challenge' : 'classic', opts);
}
