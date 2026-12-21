// Seeded random numbers for rooms that must lay out the same for everyone
// (the Daily Room, and Beat my round links). DAILY_ROOM only.
//
// A room is one 32-bit seed. From it come separate streams, one per part of
// the room, so the order one part draws numbers in can never shift another:
//
//   course  obstacle pairs: where each gap sits, bedpost or coil
//   nepa    NEPA timing, how long the light stays, which way the gusts start
//   tricky  which pairs are tricky obstacles, and how each one moves (Phase 2.4)
//
// Nothing a player does draws from these streams, and nothing visual does
// (wind lines, game over lines and sound still use Math.random), so the
// obstacles, NEPA and gusts come out the same on every phone and computer.
// Only plain integer maths is used here, which every browser does alike.

// mulberry32: small, fast and the same in every JavaScript engine.
export function mulberry32(seed) {
  let s = seed >>> 0;
  return function rand() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mix a seed with a stream's name, so each stream starts somewhere different.
function mix(seed, name) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < name.length; i++) {
    h = Math.imul(h ^ name.charCodeAt(i), 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
}

export function roomStreams(seed) {
  return {
    seed: seed >>> 0,
    course: mulberry32(mix(seed, 'course')),
    nepa: mulberry32(mix(seed, 'nepa')),
    tricky: mulberry32(mix(seed, 'tricky')), // Phase 2.4: which pairs are tricky, and their timing
  };
}

// A fresh seed for an ordinary round (so it can be challenged later).
export function newSeed() {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

// Seeds travel in links as short base-36 text.
export function seedToText(seed) {
  return (seed >>> 0).toString(36);
}

export function seedFromText(text) {
  if (typeof text !== 'string' || !/^[0-9a-z]{1,7}$/.test(text)) return null;
  const n = parseInt(text, 36);
  return Number.isFinite(n) && n >= 0 && n <= 0xffffffff ? n >>> 0 : null;
}
