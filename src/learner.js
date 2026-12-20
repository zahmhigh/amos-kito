// Small small mode (SMALL_SMALL): who is offered it, and moving between its
// levels. Kept in localStorage (CONFIG.LEARNER_KEY):
//
//   level       0 = the normal game; 3 = easiest
//   under       rounds in a row under UP_UNDER Bites, at this level
//   offered     the offer has shown at least once
//   declinedAt  the session in which the player said "I go manage" (0: never)
//   asked       sessions in which it was offered (so each asks at most once)
//   graduated   has reached the normal game from Small small
//
// The rules (LEARNER in config.js):
//   - After the 3rd round, if the best is under 3: offer it.
//   - After "I go manage", offer it again in the 2nd and 3rd sessions while
//     the best is still under 3 (once in each).
//   - A round of DOWN_AT+ Bites moves one level towards normal; three rounds
//     in a row under UP_UNDER move one level back up (to 3 at most).
//   - Leaving level 1 is graduating.
//
// No DOM here, so tests can run it in Node.

import { CONFIG } from './config.js';

function load(storage) {
  try {
    const s = JSON.parse(storage.getItem(CONFIG.LEARNER_KEY) || 'null');
    if (s && Number.isInteger(s.level)) return { under: 0, offered: false, declinedAt: 0, asked: [], graduated: false, ...s };
  } catch (e) {
    // start over
  }
  return { level: 0, under: 0, offered: false, declinedAt: 0, asked: [], graduated: false };
}

export class Learner {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.s = load(storage);
  }

  save() {
    try {
      this.storage.setItem(CONFIG.LEARNER_KEY, JSON.stringify(this.s));
    } catch (e) {
      // Storage blocked: remembered for this visit only.
    }
  }

  get on() { return !!CONFIG.SMALL_SMALL && this.s.level > 0; }
  get level() { return this.s.level; }
  get graduated() { return this.s.graduated; }

  // Whether to offer it on this game over. rounds: rounds played so far;
  // best: the normal game's best; session: the session number.
  shouldOffer({ rounds, best, session }) {
    const L = CONFIG.LEARNER;
    if (!CONFIG.SMALL_SMALL || this.s.level > 0 || this.s.graduated) return false;
    if (best >= L.OFFER_UNDER_BEST || rounds < L.OFFER_AFTER_ROUNDS) return false;
    if (!this.s.offered) return true;
    if (!this.s.declinedAt) return false; // offered, no answer yet: wait for one
    return L.ASK_AGAIN_SESSIONS.includes(session) && !this.s.asked.includes(session);
  }

  noteOffered(session) {
    this.s.offered = true;
    if (!this.s.asked.includes(session)) this.s.asked.push(session);
    this.save();
  }

  // "Yes, make am easy": start at the easiest level.
  accept() {
    this.s.level = CONFIG.LEARNER.LEVELS;
    this.s.under = 0;
    this.s.declinedAt = 0;
    this.save();
  }

  // "I go manage".
  decline(session) {
    this.s.declinedAt = session;
    this.save();
  }

  // After a Small small round. Returns 'down' | 'up' | 'graduated' | null.
  afterRound(score) {
    const L = CONFIG.LEARNER;
    if (this.s.level <= 0) return null;
    let move = null;
    if (score >= L.DOWN_AT) {
      this.s.level -= 1;
      this.s.under = 0;
      move = 'down';
      if (this.s.level === 0) {
        this.s.graduated = true;
        move = 'graduated';
      }
    } else if (score < L.UP_UNDER) {
      this.s.under += 1;
      if (this.s.under >= L.UP_AFTER) {
        this.s.under = 0;
        if (this.s.level < L.LEVELS) {
          this.s.level += 1;
          move = 'up';
        }
      }
    } else {
      this.s.under = 0;
    }
    this.save();
    return move;
  }
}
