// Phase 2.3 progress: total Bites, days played, outfits and weekly missions
// (COSMETICS, MISSIONS). One versioned save in localStorage.
//
// No award is ever given twice. Every award has a key ('welcome', 'r:<round
// id>', 'm:<week>:<mission id>') and the total is the sum of the awards, so
// giving the same award again changes nothing. A round's key holds the most
// Bites it has reached: written as the round goes, so a refresh mid-round
// keeps the Bites already earned, and the round end only tops it up.
//
// Every change reads the save afresh, changes it and writes it back at once,
// so two tabs can't overwrite each other's progress.
//
// Times are the server's clock where the Daily Room has learned it
// (daily.now()), so the Monday reset lines up with the weekly board.

import { CONFIG } from './config.js';
import { track } from './track.js';

export const SAVE_VERSION = 1;
const DAY_MS = 86400 * 1000;
const LAGOS_OFFSET_MS = 3600 * 1000;
const FOLD_AFTER_MS = 14 * DAY_MS; // awards older than this fold into `base`
const ROUND_IDLE_MS = 30 * 1000;   // a round record not touched for this long has ended

let clock = () => Date.now();
export function setClock(fn) { clock = fn; }
export function now() { return clock(); }

// 'YYYY-MM-DD' of a time, Lagos time.
export function lagosDay(t = now()) {
  return new Date(t + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

// This week, Monday 12am Lagos time to the next: id as the server names the
// weekly board ('w' + the Monday's day number), the week number, and when it ends.
export function weekOf(t = now()) {
  const day = Math.floor((t + LAGOS_OFFSET_MS) / DAY_MS);
  const monday = day - ((day + 3) % 7);
  return { id: `w${monday}`, num: Math.floor(monday / 7), endsAt: (monday + 7) * DAY_MS - LAGOS_OFFSET_MS };
}

// ---- The save ----

function blankWeek(id) {
  // rounds: round id -> { b: Bites, g: gaps, n: NEPA survived, q: Bites before
  // Oga first woke, k: kind ('normal', 'easy' for Small small and guided,
  // 'daily' for an official flight), d: Lagos day, t: last touched, f: 1 once ended }
  return { id, rounds: {}, best: 0, beat: 0, daily: {}, top: 0, learner: 0, done: {} };
}

export function blankSave() {
  return {
    v: SAVE_VERSION,
    base: 0,          // Bites from awards folded away (older than two weeks), and server restores
    folded: 0,        // awards before this time have been folded into base
    awards: {},       // key -> [Bites, time]
    days: { n: 0, last: '' }, // days played (a finished round on the day)
    unlocked: {},     // outfit id -> time
    fresh: [],        // unlocked, not yet shown to the player
    worn: {},         // slot -> outfit id
    week: blankWeek(weekOf().id),
    code: '',         // recovery code (named players), once shown
    synced: 0,        // total when last copied to the server
  };
}

// Bring an older save up to this version. Each step upgrades one version.
const UPGRADES = {
  // 1: (s) => { ...; s.v = 2; },  // the next change goes here
};

export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || !Number.isInteger(raw.v)) return blankSave();
  const s = raw;
  while (s.v < SAVE_VERSION && UPGRADES[s.v]) UPGRADES[s.v](s);
  const b = blankSave();
  for (const k of Object.keys(b)) if (s[k] === undefined || s[k] === null) s[k] = b[k];
  return s;
}

let readOnly = false; // a newer version of the game wrote this save: never overwrite it
let memory = null;    // storage blocked: kept for this visit only

function read() {
  let raw = null;
  readOnly = false;
  try {
    raw = JSON.parse(localStorage.getItem(CONFIG.PROGRESS_KEY) || 'null');
  } catch (e) {
    raw = memory;
  }
  if (raw && Number.isInteger(raw.v) && raw.v > SAVE_VERSION) {
    readOnly = true;
    return raw;
  }
  return raw ? migrate(raw) : null;
}

function write(s) {
  if (readOnly) return;
  memory = s;
  try {
    localStorage.setItem(CONFIG.PROGRESS_KEY, JSON.stringify(s));
  } catch (e) {
    // storage full or blocked: this visit only
  }
}

export function totalOf(s) {
  let t = s.base;
  for (const k in s.awards) t += s.awards[k][0];
  return t;
}

// Give award `key` worth `n` Bites. A key already given only ever grows to
// the larger amount (a round's Bites so far), never adds again.
function award(s, key, n, t) {
  n = Math.max(0, Math.floor(n));
  const had = s.awards[key];
  if (had) {
    if (n > had[0]) had[0] = n;
    return false;
  }
  if (!n) return false;
  s.awards[key] = [n, t];
  return true;
}

function fold(s, t) {
  const cutoff = t - FOLD_AFTER_MS;
  for (const k of Object.keys(s.awards)) {
    if (k === 'welcome') continue;
    const [n, at] = s.awards[k];
    if (at < cutoff) {
      s.base += n;
      delete s.awards[k];
      s.folded = Math.max(s.folded, at + 1);
    }
  }
}

function rollWeek(s, t) {
  const id = weekOf(t).id;
  if (s.week.id !== id) s.week = blankWeek(id);
}

// ---- Missions ----

// This week's three missions (easy, medium, hard), the same for everyone:
// picked from the pools by the week number. Missions that need the Daily
// Room are left out while it's switched off.
export function weekMissions(t = now()) {
  const n = weekOf(t).num;
  const out = [];
  ['easy', 'medium', 'hard'].forEach((tier, i) => {
    const pool = CONFIG.MISSION_POOL[tier].filter((m) => !m.daily || CONFIG.DAILY_ROOM);
    const m = pool[(n * (i + 1) + i) % pool.length];
    out.push({ ...m, tier, reward: CONFIG.MISSION_REWARD[tier] });
  });
  return out;
}

export function learnerMission() {
  const m = CONFIG.MISSION_LEARNER;
  return { ...m, reward: CONFIG.MISSION_REWARD[m.tier] };
}

// How far a mission is, from this week's rounds.
export function missionValue(w, id) {
  const rounds = Object.values(w.rounds);
  const normal = rounds.filter((r) => r.k !== 'easy');
  const max = (list, f) => list.reduce((m, r) => Math.max(m, f(r)), 0);
  const sum = (list, f) => list.reduce((m, r) => m + f(r), 0);
  switch (id) {
    case 'daily_3': return Object.keys(w.daily).length;
    case 'score_10': case 'score_20': case 'score_35': return max(normal, (r) => r.b);
    case 'nepa_1': return sum(rounds, (r) => r.n);
    case 'clothes_30': return sum(rounds, (r) => r.g);
    case 'beat_week_2': return w.beat;
    case 'nepa_2': return max(rounds, (r) => r.n);
    case 'days_5': return new Set(rounds.filter((r) => r.f).map((r) => r.d)).size;
    case 'quiet_15': return max(normal, (r) => r.q);
    case 'daily_15': return Math.max(0, ...Object.values(w.daily));
    case 'top_10': return w.top;
    case 'learner_level': return w.learner;
    default: return 0;
  }
}

// Finish any mission that's reached its goal. Returns the ones finished now.
function checkMissions(s, t) {
  if (!CONFIG.MISSIONS) return [];
  const done = [];
  for (const m of [...weekMissions(t), learnerMission()]) {
    if (s.week.done[m.id]) continue;
    if (missionValue(s.week, m.id) < m.goal) continue;
    s.week.done[m.id] = t;
    award(s, `m:${s.week.id}:${m.id}`, m.reward, t);
    done.push(m);
  }
  return done;
}

// ---- Outfits ----

function outfitNeed(item) {
  const u = item.unlock;
  if (u.bites) return { kind: 'bites', n: u.bites };
  if (u.days) return { kind: 'days', n: u.days };
  return { kind: 'grad', n: 1 };
}

function graduated() {
  try { return !!localStorage.getItem(CONFIG.CAP_KEY); } catch (e) { return false; }
}

function checkUnlocks(s, t) {
  if (!CONFIG.COSMETICS) return [];
  const total = totalOf(s);
  const out = [];
  for (const [id, item] of Object.entries(CONFIG.OUTFITS)) {
    if (s.unlocked[id]) continue;
    const need = outfitNeed(item);
    const have = need.kind === 'bites' ? total : need.kind === 'days' ? s.days.n : (graduated() ? 1 : 0);
    if (have < need.n) continue;
    s.unlocked[id] = t;
    // The graduation cap goes straight on, as it always has.
    if (id === 'gradcap' && !s.worn.head) s.worn.head = id;
    else s.fresh.push(id);
    out.push(id);
  }
  return out;
}

// ---- The progress object the game uses ----

export const progress = {
  get on() { return !!(CONFIG.COSMETICS || CONFIG.MISSIONS); },

  // The save as it stands (a fresh copy each time; don't change it).
  get() {
    const s = read();
    return s && !readOnly ? s : blankSave();
  },

  // Read, change and write the save in one go. `fn` returns the result.
  change(fn) {
    const t = now();
    let s = read();
    if (readOnly) return null; // a newer version of the game owns this save
    if (!s) s = this.create();
    rollWeek(s, t);
    const out = fn(s, t);
    fold(s, t);
    write(s);
    return out;
  },

  // A new save. Existing players get a one-time welcome credit equal to their
  // saved best, since their past totals can't be rebuilt.
  create() {
    const s = blankSave();
    let best = 0;
    try { best = parseInt(localStorage.getItem(CONFIG.BEST_KEY), 10) || 0; } catch (e) { /* no storage */ }
    if (best > 0) s.awards.welcome = [best, now()];
    return s;
  },

  // Once at start up: make the save (with its welcome credit), close rounds
  // a refresh or a closed tab left open, and unlock what's due.
  init() {
    if (!this.on) return null;
    return this.change((s, t) => {
      for (const [id, r] of Object.entries(s.week.rounds)) {
        if (!r.f && t - r.t > ROUND_IDLE_MS) this.close(s, id, t);
      }
      checkMissions(s, t);
      return checkUnlocks(s, t);
    });
  },

  total() { return totalOf(this.get()); },

  // A round's Bites so far, written as it goes. `r`: { id, bites, gaps,
  // nepa, quiet, kind }. Gives nothing twice however often it's called.
  note(r) {
    if (!this.on) return;
    this.change((s, t) => this.record(s, r, t));
  },

  record(s, r, t) {
    const old = s.week.rounds[r.id] || { b: 0, g: 0, n: 0, q: 0, k: r.kind, d: lagosDay(t), t, f: 0 };
    old.b = Math.max(old.b, r.bites);
    old.g = Math.max(old.g, r.gaps);
    old.n = Math.max(old.n, r.nepa);
    old.q = Math.max(old.q, r.quiet);
    old.t = t;
    s.week.rounds[r.id] = old;
    award(s, `r:${r.id}`, r.bites, t);
    return old;
  },

  // Close a round: count the day, and check missions and outfits.
  close(s, id, t) {
    const r = s.week.rounds[id];
    if (!r || r.f) return;
    r.f = 1;
    const day = lagosDay(t);
    if (day > s.days.last) {
      s.days.n += 1;
      s.days.last = day;
    }
  },

  // The round is over. `r` as for note(), plus daily (an official Daily Room
  // flight's score, or null), classic (a round for the weekly board) and
  // learnerUp (Small small moved up a level). Returns what to tell the
  // player: { unlocked, missions, total }.
  finish(r) {
    if (!this.on) return null;
    return this.change((s, t) => {
      const before = { ...s.week.rounds[r.id] };
      this.record(s, r, t);
      const wasOpen = !before.f;
      this.close(s, r.id, t);
      if (wasOpen) {
        if (r.classic) {
          if (s.week.best > 0 && r.bites > s.week.best) s.week.beat += 1;
          s.week.best = Math.max(s.week.best, r.bites);
        }
        if (r.daily !== null && r.daily !== undefined) {
          const day = lagosDay(t);
          s.week.daily[day] = Math.max(s.week.daily[day] || 0, r.daily);
        }
        if (r.learnerUp) s.week.learner = 1;
      }
      const missions = checkMissions(s, t);
      const unlocked = checkUnlocks(s, t);
      for (const m of missions) track('mission_done', m.reward, m.id);
      for (const id of unlocked) track('cosmetic_unlocked', totalOf(s), id);
      return { unlocked, missions, total: totalOf(s) };
    });
  },

  // The Daily Room said today's rank.
  dailyRank(rank) {
    if (!CONFIG.MISSIONS || !(rank >= 1 && rank <= 10)) return [];
    return this.change((s, t) => {
      s.week.top = 1;
      const done = checkMissions(s, t);
      for (const m of done) track('mission_done', m.reward, m.id);
      checkUnlocks(s, t);
      return done;
    });
  },

  // Small small graduation: the cap unlocks (and goes on).
  graduated() {
    if (!this.on) return;
    this.change((s, t) => checkUnlocks(s, t));
  },

  // ---- Wardrobe ----

  worn() {
    if (!CONFIG.COSMETICS) return {};
    return { ...this.get().worn };
  },

  wear(id) {
    const item = CONFIG.OUTFITS[id];
    if (!CONFIG.COSMETICS || !item) return false;
    return this.change((s) => {
      if (!s.unlocked[id]) return false;
      s.worn[item.slot] = id;
      s.fresh = s.fresh.filter((f) => f !== id);
      track('cosmetic_worn', totalOf(s), id);
      return true;
    });
  },

  takeOff(slot) {
    this.change((s) => { delete s.worn[slot]; });
  },

  // Unlocks the player has now seen.
  seen(ids) {
    this.change((s) => { s.fresh = s.fresh.filter((f) => !ids.includes(f)); });
  },

  // The next outfit by total Bites: { id, n } with n Bites still to go, or null.
  nextOutfit(s = this.get()) {
    const total = totalOf(s);
    let best = null;
    for (const [id, item] of Object.entries(CONFIG.OUTFITS)) {
      if (s.unlocked[id] || !item.unlock.bites) continue;
      if (!best || item.unlock.bites < CONFIG.OUTFITS[best].unlock.bites) best = id;
    }
    return best ? { id: best, n: Math.max(0, CONFIG.OUTFITS[best].unlock.bites - total) } : null;
  },

  // How far each outfit is: { id: { unlocked, kind, have, need } }.
  outfitState(s = this.get()) {
    const total = totalOf(s);
    const out = {};
    for (const [id, item] of Object.entries(CONFIG.OUTFITS)) {
      const need = outfitNeed(item);
      const have = need.kind === 'bites' ? total : need.kind === 'days' ? s.days.n : 0;
      out[id] = { unlocked: !!s.unlocked[id], kind: need.kind, have, need: need.n };
    }
    return out;
  },

  // ---- Missions view ----

  // This week's missions with progress. A Small small player sees only theirs.
  missions(learnerOn = false) {
    const s = this.get();
    const w = s.week.id === weekOf().id ? s.week : blankWeek(weekOf().id);
    const list = learnerOn ? [learnerMission()] : weekMissions();
    return list.map((m) => ({
      ...m, value: Math.min(m.goal, missionValue(w, m.id)), done: !!w.done[m.id],
    }));
  },

  // Missions finished this week: two earn the week's stamp, all three the gold frame.
  weekDone() {
    const s = this.get();
    if (!CONFIG.MISSIONS || s.week.id !== weekOf().id) return { n: 0, stamp: false, gold: false };
    const three = weekMissions().filter((m) => s.week.done[m.id]).length;
    const n = three + (s.week.done.learner_level ? 1 : 0);
    return { n, stamp: n >= 2, gold: three >= 3 };
  },

  // ---- Server copy (named players) ----

  // What goes to the server.
  snapshot() {
    const s = this.get();
    return { v: SAVE_VERSION, total: totalOf(s), days: s.days.n, unlocked: Object.keys(s.unlocked), worn: s.worn };
  },

  // Take in the server's copy: the higher total and days, and every outfit
  // either side has unlocked. Nothing here can lower progress.
  merge(copy) {
    if (!copy) return;
    this.change((s, t) => {
      const total = totalOf(s);
      if (Number.isFinite(copy.total) && copy.total > total) s.base += Math.floor(copy.total - total);
      if (Number.isFinite(copy.days) && copy.days > s.days.n) s.days.n = Math.floor(copy.days);
      for (const id of copy.unlocked || []) if (CONFIG.OUTFITS[id] && !s.unlocked[id]) s.unlocked[id] = t;
      if (copy.worn && !Object.keys(s.worn).length) {
        for (const [slot, id] of Object.entries(copy.worn)) {
          if (CONFIG.OUTFITS[id] && CONFIG.OUTFITS[id].slot === slot && s.unlocked[id]) s.worn[slot] = id;
        }
      }
      s.synced = totalOf(s);
    });
  },

  setCode(code) { this.change((s) => { s.code = code; }); },
  code() { return this.get().code || ''; },
};

// A round id no other round shares. Doesn't touch Math.random, so the game's
// own random numbers stay exactly as they were.
export function newRoundId() {
  const a = new Uint32Array(2);
  try { crypto.getRandomValues(a); } catch (e) { a[0] = (performance.now() * 1000) >>> 0; a[1] = Date.now() >>> 0; }
  return a[0].toString(36) + a[1].toString(36);
}
