// "How was that round?" (MOOD_QUESTION): who is asked, and when.
//
// The game over card asks a small share of players, at most once every
// MOOD.EVERY_DAYS, and only once the card has been left alone for WAIT_S
// seconds, so it never shows up in the middle of quick retries. A device
// that isn't picked waits as long as one that is, so each is drawn once a week.
//
// Kept in localStorage (CONFIG.MOOD.KEY): the time it may next be drawn.
// The answer goes to the usage counters as `mood`; nothing else is kept.

import { CONFIG } from './config.js';

const DAY_MS = 86400 * 1000;
let nextAt = 0; // for a browser with storage blocked

function due(now) {
  try {
    const v = Number(localStorage.getItem(CONFIG.MOOD.KEY));
    if (Number.isFinite(v)) nextAt = Math.max(nextAt, v);
  } catch (e) {
    // no storage
  }
  // A date further off than the wait itself is a wrong clock: ask as normal.
  return now >= nextAt || nextAt > now + CONFIG.MOOD.EVERY_DAYS * DAY_MS;
}

export const mood = {
  // Could this round's card ask at all?
  due: (rounds, now = Date.now()) => !!CONFIG.MOOD_QUESTION && rounds >= CONFIG.MOOD.MIN_ROUNDS && due(now),

  // Draw this device: true for a SHARE of them. Either way, not again for EVERY_DAYS.
  draw(now = Date.now(), rand = Math.random) {
    nextAt = now + CONFIG.MOOD.EVERY_DAYS * DAY_MS;
    try {
      localStorage.setItem(CONFIG.MOOD.KEY, String(nextAt));
    } catch (e) {
      // remembered for this visit only
    }
    return rand() < CONFIG.MOOD.SHARE;
  },
};
