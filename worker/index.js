// Cloudflare Worker: the leaderboard API under /api/, and the game's static
// files for everything else (see wrangler.jsonc).
//
//   POST /api/runs                 start a round        -> { run, startedAt }
//   POST /api/players              claim a name         -> { token, player, result, scoreError }
//   POST /api/scores               score a round (auth) -> { result }
//   GET  /api/leaderboard?period=  week | all | today (auth optional) -> { entries, me, resetsAt }
//   POST /api/events               anonymous usage counters -> 204
//
// The Daily Room (Phase 2.2). The browser sends its anonymous gameplay key in
// an X-Play-Key header; one official try per Lagos date per key.
//   GET  /api/daily                today's room       -> { day, room, seed, rules, course, now, nextAt, me }
//   POST /api/daily/claim          Start official flight -> { state, token }
//   POST /api/daily/start          the launch tap     -> { ok, state }
//   POST /api/daily/submit         the result         -> { state, score, rank, total, assist }
//   POST /api/daily/abandon        reloaded mid-flight -> { state }
//   GET  /api/reminders            the daily reminder's public push key -> { key }
//   POST /api/reminders            turn it on: { endpoint, old? } -> 204
//   POST /api/reminders/off        turn it off: { endpoint } -> 204
//   GET  /daily/12                 a shared Daily link: redirects to /?daily=12
//
// Players are a name plus a secret key the phone keeps (sent as a Bearer
// token). Every score must come with the run token issued when its round
// started; the server times the round itself and refuses scores the game
// couldn't give in that time. Refusals are logged in the rejections table.

import { sendWeeklyReport } from './report.js';
import { REMINDER_CRON, sendReminders, reminderKey, addReminder, removeReminder, goodEndpoint } from './reminders.js';

// ---- Settings ----

// The most Bites a round can honestly earn in a given time (see maxBites).
export const SCORE_LIMIT = {
  SECONDS_PER_PAIR: 1.4,   // Amos passes about one obstacle pair every 1.4 s
  NEPA_BONUS: 3,           // Bites for each NEPA event survived
  FIRST_NEPA_S: 13,        // earliest a NEPA bonus can land: 8 s wait + flicker + 5 s of light
  NEPA_EVERY_S: 25,        // then at most one per 25 s: 20 s wait + flicker + 5 s of light
  MARGIN: 1.5,             // allow 50% more than the above, for the speed-up and timing
  EXTRA_BITES: 5,          // plus a few more, for the first pairs
  DODGE_BONUS: 4,          // rules with the dodge reward: at most 2 paid dodges of 2 Bites
  // Phase 2.5, the corridor only: "Landlord don come!" pays +3 for clearing its doors.
  LANDLORD_BONUS: 3,
  FIRST_LANDLORD_S: 20,    // earliest: 14 s wait + the last pair + knocks + five doors at 180 px/s
  LANDLORD_EVERY_S: 45,    // then at most one per 45 s: 40 s wait + the event
};

// Rooms a run can be started in (Phase 2.5). A run token keeps its room; NULL is the bedroom.
// Only RANKED_ROOMS may post: the corridor is unranked at launch.
export const ROOMS = ['bedroom', 'corridor'];
const RANKED_ROOMS = ['bedroom'];

// Rules versions a run can be started under (the client's CONFIG.rulesVersion()).
// A run token keeps its version, so a round is checked by the rules it was played with.
export const RULES = {
  1: { dodge: false },     // the game as it was before Phase 2.1
  2: { dodge: true },      // DODGE_REWARD on
};

// Only rounds of the normal game may post. Other modes may still ask for a
// run (an older or changed client), but can never claim it.
const RANKED_MODES = ['classic'];

// The Daily Room. Each Lagos date has one room: its number counts from
// EPOCH (room #1), and its seed is a hash of the date, the same for everyone.
// Official play is refused unless the game's rules version and course
// version (CONFIG.rulesVersion() and CONFIG.COURSE_VERSION) match these.
export const DAILY = {
  EPOCH: '2026-12-21',     // room #1 (a Monday)
  RULES: 2,                // DODGE_REWARD on
  COURSE: 2,               // CONFIG.courseVersion(): 2 with Phase 2.4's tricky obstacles on
  MAX_ASSIST: 3,           // Small small levels
};

// [most requests, per this many seconds]. Generous per IP address, because
// Nigerian mobile networks put many phones behind one address.
const RATE_LIMITS = {
  scorePerPlayer: [12, 60],
  scorePerPlayerHour: [300, 3600],
  scorePerIp: [60, 60],
  namePerIp: [30, 3600],
  runPerIp: [120, 60],
  dailyPerIp: [120, 60],
  progressPerPlayer: [30, 60],
  recoverPerIp: [10, 3600],
  remindersPerIp: [120, 60],
  eventsPerDevice: [20, 60],
  eventsPerDeviceDay: [500, 86400],
};

// Usage counters the game may send, and the labels each may carry (null: none;
// ANY_ID: any short id of lower-case letters, digits and _, up to 24 characters).
const ANY_ID = 'any_id';
const EVENTS = {
  visit: null,
  title_shown: null,                // n: ms from opening the page to the title screen
  first_tap: ['loading', 'title'],  // n: ms from opening the page; label: what was up
  round_start: null,
  round_end: null,
  new_best: null,
  share_tap: ['game_over', 'new_best', 'challenge', 'daily', 'beat'],
  share_done: ['sheet', 'download', 'challenge', 'daily', 'beat'],
  name_saved: ['game_over', 'board'],
  home_prompt_shown: ['native', 'ios'],
  home_prompt_accepted: ['native', 'ios'],
  home_prompt_dismissed: ['native', 'ios', 'native_dialog'],
  app_installed: null,
  swat_warning: null,   // the sleeper starts a swat
  swat_dodged: null,    // the clap closed without Amos in it
  swat_death: null,     // n: the score
  meter_peak: null,     // n: the round's highest noise meter level (0-100), sent with round_end
  // Phase 2 (docs/PHASE2_PLAN.md). Allowed now; each is sent once its feature is on.
  tutorial_step: ['done', 'skipped'],       // n: step 1-3 of the guided first flight
  learner_on: ['auto', 'chosen'],           // n: rounds played so far
  learner_graduated: ['auto', 'chosen'],    // n: rounds played so far
  dodge_reward: null,                       // n: Bites given for dodging a swat
  daily_start: null,                        // n: score (Daily Room, Phase 2.2)
  daily_end: ['submitted', 'abandoned'],    // n: score
  daily_share: null,                        // n: score
  mission_done: ANY_ID,                     // n: Bites awarded; label: the mission id
  cosmetic_unlocked: ANY_ID,                // n: total Bites; label: the cosmetic id
  cosmetic_worn: ANY_ID,                    // n: total Bites; label: the cosmetic id
  mood: ['relaxing', 'funny', 'exciting', 'frustrating', 'skip'],
  // Phase 2.5: a new room's "Coming soon" tile on the title screen (label: the room).
  room_teaser_shown: ['corridor'],          // once a session, when the Rooms sheet first opens (until 22 Dec 2026: when the title screen tile showed)
  room_teaser_tap: ['corridor'],            // each tap on it
  // Phase 2.6: the daily reminder.
  reminder_on: null,
  reminder_off: null,
  reminder_opened: null,                    // the game was opened from it
  // Phase 3.
  swat_seen: null,                          // n: the gap ahead when a round's first swat started (once a round)
  quick_retry: ['quick', 'normal'],         // n: ms from a crash to the next flap; label: which timing that crash had
  drill_result: ['skipped', 'dodged', 'caught', 'crashed'], // n: 1 if the player had already dodged it once before, else 0
};
const EVENTS_PER_REQUEST = 25;

// Extra fields some counters carry, each checked against its own list.
const EVENT_FIELDS = {
  round_start: ['mode', 'first'],
  round_end: ['mode', 'first', 'gaps', 'cause'],
  swat_seen: ['mode'],
  quick_retry: ['mode'],
  drill_result: ['mode'],
};
const MODES = ['classic', 'guided', 'learner', 'daily', 'practice', 'chill', 'challenge', 'corridor', 'drill'];
const CAUSES = ['floor', 'clothes', 'bedpost', 'coil', 'smoke', 'swat', 'line', 'net', 'bat', 'gecko', 'spray',
  'wrappers', 'buckets', 'stove', 'door']; // Phase 2.5: the corridor's obstacles and the landlord's doors

const MAX_SCORE = 100000;
const RUN_TTL_MS = 6 * 3600 * 1000;  // unscored rounds older than this are cleaned up
const BOARD_SIZE = 50;
const LAGOS_OFFSET_MS = 3600 * 1000; // West Africa Time, UTC+1 all year
const DAY_MS = 86400 * 1000;
const NAME_MIN = 2;
const NAME_MAX = 20;

// ---- Name filter ----
// Names are lower-cased, accents and look-alike digits undone (0->o, 1->i, 3->e,
// 4->a, 5->s, 7->t, @->a, $->s), then checked three ways:
//  - BLOCK_ANYWHERE: anywhere in the name, spaces and punctuation removed.
//    Only words that don't hide inside real names (so no "dick" for Dickson,
//    "cock" for Hancock, "fag" for Fagbemi, "niger" for Niger Delta).
//  - BLOCK_SQUEEZED: the same, also with repeated letters squeezed ("fuuuck").
//  - BLOCK_WORDS: whole words only.
const BLOCK_ANYWHERE = [
  'nigger', 'nigga', 'niggah', 'faggot', 'fagot', 'pussy', 'asshole', 'arsehole', 'retard',
  'rapist', 'bastard', 'motherfucker', 'kaffir', 'tranny', 'ashawo', 'ashewo', 'asewo',
  'olosho', 'oloriburuku', 'admin', 'moderator', 'amoskito',
];
const BLOCK_SQUEEZED = ['fuck', 'fuk', 'phuck', 'cunt', 'whore', 'porn', 'slut', 'twat', 'wank', 'bitch', 'biatch', 'shit', 'dildo', 'penis', 'vagina'];
const BLOCK_WORDS = [
  'ass', 'arse', 'dick', 'cock', 'fag', 'tit', 'tits', 'rape', 'sex', 'hoe', 'cum', 'nazi', 'hitler',
  'chink', 'spic', 'kike', 'coon', 'werey', 'mumu', 'ode', 'olodo', 'ewu', 'apoda', 'oshi',
];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };

function looksRude(name) {
  const plain = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[01345678@$!]/g, (c) => LEET[c]);
  const words = plain.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const squashed = words.join('');
  const squeezed = squashed.replace(/(.)\1+/g, '$1');
  return BLOCK_ANYWHERE.some((w) => squashed.includes(w))
    || BLOCK_SQUEEZED.some((w) => squashed.includes(w) || squeezed.includes(w))
    || words.some((w) => BLOCK_WORDS.includes(w));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // A shared Daily link (amoskito.app/daily/12) opens the game on that
    // day's tile; an old one opens today's room. The page uses relative
    // paths, so send it to the root rather than serving it here.
    const daily = url.pathname.match(/^\/daily(?:\/(\d{1,6}))?\/?$/);
    if (daily) return Response.redirect(`${url.origin}/?daily=${daily[1] || ''}`, 302);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await route(request, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong', code: 'server' }, 500);
    }
  },

  // Cron triggers (wrangler.jsonc): the daily reminders, every evening from
  // 8 PM Lagos, and the weekly stats email, Fridays 8 PM Lagos.
  async scheduled(controller, env, ctx) {
    if (controller.cron === REMINDER_CRON) ctx.waitUntil(sendReminders(env, controller.scheduledTime));
    else ctx.waitUntil(sendWeeklyReport(env, controller.scheduledTime));
  },
};

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function route(request, env, url) {
  const m = request.method;
  const p = url.pathname;
  if (p === '/api/runs' && m === 'POST') return startRun(request, env);
  if (p === '/api/players' && m === 'POST') return createPlayer(request, env);
  if (p === '/api/scores' && m === 'POST') return postScore(request, env);
  if (p === '/api/leaderboard' && m === 'GET') return leaderboard(request, env, url);
  if (p === '/api/events' && m === 'POST') return postEvents(request, env);
  if (p === '/api/daily' && m === 'GET') return dailyToday(request, env);
  if (p === '/api/daily/claim' && m === 'POST') return dailyClaim(request, env);
  if (p === '/api/daily/start' && m === 'POST') return dailyStart(request, env);
  if (p === '/api/daily/submit' && m === 'POST') return dailySubmit(request, env);
  if (p === '/api/daily/abandon' && m === 'POST') return dailyAbandon(request, env);
  if (p === '/api/reminders' && (m === 'GET' || m === 'POST')) return reminder(request, env, m === 'POST');
  if (p === '/api/reminders/off' && m === 'POST') return reminderOff(request, env);
  if (p === '/api/progress' && m === 'POST') return syncProgress(request, env);
  if (p === '/api/progress/code' && m === 'POST') return newRecoveryCode(request, env);
  if (p === '/api/progress/recover' && m === 'POST') return recoverProgress(request, env);
  throw new HttpError(404, 'not_found', 'Not found');
}

// ---- Phase 2.6: the daily reminder (worker/reminders.js) ----

async function reminderLimit(request, env) {
  if (!(await allow(env, `remind:ip:${await ipKey(request)}`, RATE_LIMITS.remindersPerIp))) {
    throw new HttpError(429, 'rate', 'Too many requests. Try again in a minute.');
  }
}

async function reminder(request, env, add) {
  await reminderLimit(request, env);
  const keyHash = await playKeyHash(request);
  if (!add) return json({ key: await reminderKey(env) });
  const body = await readJson(request);
  if (!goodEndpoint(body.endpoint)) throw new HttpError(400, 'endpoint', 'Bad push address');
  await addReminder(env, { endpoint: body.endpoint, old: body.old, keyHash });
  return new Response(null, { status: 204 });
}

async function reminderOff(request, env) {
  await reminderLimit(request, env);
  await removeReminder(env, (await readJson(request)).endpoint);
  return new Response(null, { status: 204 });
}

// ---- Phase 2.3: progress copies and recovery codes ----

const PROGRESS = {
  MAX_TOTAL: 10000000,
  MAX_DAYS: 100000,
  MAX_UNLOCKED: 40,
  SLOTS: ['head', 'face', 'neck', 'body', 'wings'],
  CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // no I, O, 0 or 1
  CODE_LENGTH: 10,                                    // 50 bits, shown as XXXX-XXXX-XX
};
const OUTFIT_ID_RE = /^[a-z_]{1,24}$/;

function cleanCopy(body) {
  const int = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  const unlocked = Array.isArray(body.unlocked)
    ? [...new Set(body.unlocked.filter((id) => typeof id === 'string' && OUTFIT_ID_RE.test(id)))].slice(0, PROGRESS.MAX_UNLOCKED)
    : [];
  const worn = {};
  if (body.worn && typeof body.worn === 'object') {
    for (const slot of PROGRESS.SLOTS) {
      const id = body.worn[slot];
      if (typeof id === 'string' && OUTFIT_ID_RE.test(id)) worn[slot] = id;
    }
  }
  return { total: int(body.total, PROGRESS.MAX_TOTAL), days: int(body.days, PROGRESS.MAX_DAYS), unlocked, worn };
}

function rowCopy(row) {
  if (!row) return { total: 0, days: 0, unlocked: [], worn: {}, code: false };
  return { total: row.total, days: row.days, unlocked: JSON.parse(row.unlocked), worn: JSON.parse(row.worn), code: !!row.code_hash };
}

function normalCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// POST /api/progress { total, days, unlocked, worn } (named players): keep the
// higher total and days and every unlock; the worn outfits are the latest sent.
async function syncProgress(request, env) {
  const player = await playerFromAuth(request, env, true);
  if (!(await allow(env, `progress:${player.id}`, RATE_LIMITS.progressPerPlayer))) {
    throw new HttpError(429, 'rate', 'Slow down a little');
  }
  const sent = cleanCopy(await readJson(request));
  const row = await env.DB.prepare('SELECT * FROM progress WHERE player_id = ?').bind(player.id).first();
  const had = rowCopy(row);
  const merged = {
    total: Math.max(had.total, sent.total),
    days: Math.max(had.days, sent.days),
    unlocked: [...new Set([...had.unlocked, ...sent.unlocked])].slice(0, PROGRESS.MAX_UNLOCKED),
    worn: sent.worn,
  };
  await env.DB.prepare(
    `INSERT INTO progress (player_id, total, days, unlocked, worn, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (player_id) DO UPDATE SET total = excluded.total, days = excluded.days,
       unlocked = excluded.unlocked, worn = excluded.worn, updated_at = excluded.updated_at`,
  ).bind(player.id, merged.total, merged.days, JSON.stringify(merged.unlocked), JSON.stringify(merged.worn), Date.now()).run();
  return json({ progress: { ...merged, code: had.code } });
}

// POST /api/progress/code: a new recovery code for this player. Only its hash
// is kept, so the old code stops working and this one is shown once.
async function newRecoveryCode(request, env) {
  const player = await playerFromAuth(request, env, true);
  if (!(await allow(env, `progress:${player.id}`, RATE_LIMITS.progressPerPlayer))) {
    throw new HttpError(429, 'rate', 'Slow down a little');
  }
  const a = crypto.getRandomValues(new Uint8Array(PROGRESS.CODE_LENGTH));
  const raw = [...a].map((b) => PROGRESS.CODE_ALPHABET[b % PROGRESS.CODE_ALPHABET.length]).join('');
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO progress (player_id, code_hash, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (player_id) DO UPDATE SET code_hash = excluded.code_hash, updated_at = excluded.updated_at`,
  ).bind(player.id, await sha256(`code:${raw}`), now).run();
  return json({ code: `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}` });
}

// POST /api/progress/recover { code }: the name and progress on a new phone.
// The phone gets a key of its own; the old phone's key keeps working.
async function recoverProgress(request, env) {
  const ip = await ipKey(request);
  if (!(await allow(env, `recover:ip:${ip}`, RATE_LIMITS.recoverPerIp))) {
    await reject(env, { reason: 'rate_recover', ip });
    throw new HttpError(429, 'rate', 'Too many tries. Wait an hour and try again.');
  }
  const body = await readJson(request);
  const code = normalCode(body.code);
  if (code.length !== PROGRESS.CODE_LENGTH) throw new HttpError(400, 'code', 'That code doesn’t look right. It has 10 letters and numbers.');
  const row = await env.DB.prepare(
    'SELECT pr.*, p.name FROM progress pr JOIN players p ON p.id = pr.player_id WHERE pr.code_hash = ?',
  ).bind(await sha256(`code:${code}`)).first();
  if (!row) {
    await reject(env, { reason: 'bad_code', ip });
    throw new HttpError(404, 'code', 'No player has that code. Check it and try again.');
  }
  const token = randomId(32);
  await env.DB.prepare('INSERT INTO player_keys (key_hash, player_id, created_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), row.player_id, Date.now()).run();
  return json({ token, player: { name: row.name }, progress: rowCopy(row) });
}

// ---- Helpers ----

export function maxBites(seconds, rules = 1, room = 'bedroom') {
  const L = SCORE_LIMIT;
  const t = Math.max(0, seconds) * L.MARGIN;
  const pairs = Math.floor(t / L.SECONDS_PER_PAIR);
  const nepa = t < L.FIRST_NEPA_S ? 0 : 1 + Math.floor((t - L.FIRST_NEPA_S) / L.NEPA_EVERY_S);
  const dodge = RULES[rules] && RULES[rules].dodge ? L.DODGE_BONUS : 0;
  // The corridor's landlord: +3 a time, for this room only.
  const landlord = room !== 'corridor' || t < L.FIRST_LANDLORD_S ? 0
    : 1 + Math.floor((t - L.FIRST_LANDLORD_S) / L.LANDLORD_EVERY_S);
  return pairs + nepa * L.NEPA_BONUS + L.EXTRA_BITES + dodge + landlord * L.LANDLORD_BONUS;
}

function weekPeriod(now) {
  const day = Math.floor((now + LAGOS_OFFSET_MS) / DAY_MS);
  const monday = day - ((day + 3) % 7); // 1970-01-01 was a Thursday
  return `w${monday}`;
}

function randomId(bytes = 16) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The caller's IP address, hashed: enough to rate-limit and spot repeat
// offenders without keeping addresses.
async function ipKey(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  return (await sha256(`amoskito:${ip}`)).slice(0, 16);
}

async function readJson(request) {
  try {
    const body = await request.json();
    if (body && typeof body === 'object') return body;
  } catch (e) {
    // fall through
  }
  throw new HttpError(400, 'bad_request', 'Bad request');
}

async function playerFromAuth(request, env, required) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) {
    if (required) throw new HttpError(401, 'auth', 'Sign in again');
    return null;
  }
  const hash = await sha256(token);
  let row = await env.DB.prepare('SELECT id, name FROM players WHERE key_hash = ?').bind(hash).first();
  if (!row) {
    // A key a recovery code gave to another phone (Phase 2.3).
    row = await env.DB.prepare('SELECT p.id, p.name FROM player_keys k JOIN players p ON p.id = k.player_id WHERE k.key_hash = ?')
      .bind(hash).first();
  }
  if (!row && required) throw new HttpError(401, 'auth', 'Sign in again');
  return row || null;
}

// Count one request against a limit. False once the limit is passed.
async function allow(env, key, [limit, windowS]) {
  const now = Date.now();
  const win = Math.floor(now / 1000 / windowS);
  const row = await env.DB.prepare(
    `INSERT INTO hits (key, win, n, expires_at) VALUES (?, ?, 1, ?)
     ON CONFLICT (key, win) DO UPDATE SET n = n + 1 RETURNING n`,
  ).bind(`${key}:${windowS}`, win, (win + 1) * windowS * 1000).first();
  if (Math.random() < 0.01) await env.DB.prepare('DELETE FROM hits WHERE expires_at < ?').bind(now).run();
  return row.n <= limit;
}

// Write a refusal to the rejections table (and the Worker's logs).
async function reject(env, info) {
  const row = { at: Date.now(), player_id: null, ip: null, score: null, seconds: null, detail: null, ...info };
  console.warn('rejected', JSON.stringify(row));
  try {
    await env.DB.prepare(
      'INSERT INTO rejections (at, reason, player_id, ip, score, seconds, detail) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(row.at, row.reason, row.player_id, row.ip, row.score, row.seconds, row.detail).run();
  } catch (e) {
    console.error('could not log rejection', e);
  }
}

// Tidy and check a display name. Returns { name, key }; key is what must be unique.
function cleanName(raw) {
  const name = String(raw || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (/\(\s*you\s*\)/i.test(name)) throw new HttpError(400, 'name', 'Names can’t include “(you)”');
  if (name.length < NAME_MIN) throw new HttpError(400, 'name', `Name must be at least ${NAME_MIN} characters`);
  if (name.length > NAME_MAX) throw new HttpError(400, 'name', `Name must be ${NAME_MAX} characters or fewer`);
  if (!/^[\p{L}\p{M}\p{N} .,'’\-_!?&]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    throw new HttpError(400, 'name', 'Use letters, numbers, spaces and . , \' - _ ! ? & only');
  }
  if (looksRude(name)) throw new HttpError(400, 'name_blocked', 'Please pick another name');
  return { name, key: name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '') };
}

// ---- Rounds ----

async function startRun(request, env) {
  if (!(await allow(env, `run:ip:${await ipKey(request)}`, RATE_LIMITS.runPerIp))) {
    throw new HttpError(429, 'rate', 'Too many rounds at once. Try again in a minute.');
  }
  // { mode, rules, room } from the client; an older client sends none of
  // them (classic, rules 1, the bedroom).
  const body = await readJson(request).catch(() => ({}));
  const mode = body && body.mode !== undefined ? body.mode : 'classic';
  const rules = body && body.rules !== undefined ? body.rules : 1;
  const room = body && body.room !== undefined ? body.room : 'bedroom';
  if (typeof mode !== 'string' || !/^[a-z]{1,16}$/.test(mode)) throw new HttpError(400, 'mode', 'Bad mode');
  if (!Object.hasOwn(RULES, String(rules)) || !Number.isInteger(rules)) throw new HttpError(400, 'rules', 'Unknown rules version');
  if (!ROOMS.includes(room)) throw new HttpError(400, 'room', 'Unknown room');
  const now = Date.now();
  const id = randomId();
  // A bedroom run keeps room NULL (and works before migrations/0008_run_room.sql is applied).
  const stmts = [room === 'bedroom'
    ? env.DB.prepare('INSERT INTO runs (id, started_at, mode, rules) VALUES (?, ?, ?, ?)').bind(id, now, mode, rules)
    : env.DB.prepare('INSERT INTO runs (id, started_at, mode, rules, room) VALUES (?, ?, ?, ?, ?)').bind(id, now, mode, rules, room)];
  if (Math.random() < 0.02) {
    stmts.push(env.DB.prepare('DELETE FROM runs WHERE started_at < ?').bind(now - RUN_TTL_MS));
  }
  await env.DB.batch(stmts);
  return json({ run: id, startedAt: now });
}

// Check a round's score against how long the server says it lasted, and use
// up its run token. Every refusal is logged.
async function claimRun(env, { runId, score, playerId, ip }) {
  const log = (reason, extra = {}) => reject(env, { reason, player_id: playerId, ip, score: Number.isFinite(score) ? score : null, ...extra });

  if (!(await allow(env, `score:ip:${ip}`, RATE_LIMITS.scorePerIp))) {
    await log('rate_ip');
    throw new HttpError(429, 'rate', 'Too many scores from your network. Try again in a minute.');
  }
  if (playerId && (!(await allow(env, `score:p:${playerId}`, RATE_LIMITS.scorePerPlayer))
      || !(await allow(env, `score:p:${playerId}`, RATE_LIMITS.scorePerPlayerHour)))) {
    await log('rate_player');
    throw new HttpError(429, 'rate', 'Too many scores. Take a breather and try again.');
  }
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    await log('bad_score', { detail: String(score).slice(0, 40) });
    throw new HttpError(400, 'score', 'Bad score');
  }
  if (typeof runId !== 'string' || !runId) {
    await log('no_run');
    throw new HttpError(400, 'run', 'This round can’t be posted');
  }
  const run = await env.DB.prepare('DELETE FROM runs WHERE id = ? RETURNING *').bind(runId).first();
  if (!run) {
    await log('bad_run', { detail: runId.slice(0, 40) }); // unknown, already used, or expired
    throw new HttpError(400, 'run', 'This round can’t be posted');
  }
  const mode = run.mode || 'classic'; // runs from before 0005: classic
  const rules = run.rules || 1;
  const room = run.room || 'bedroom';  // runs from before 0008, and every bedroom run
  if (!RANKED_MODES.includes(mode)) {
    await log('unranked', { detail: mode.slice(0, 40) });
    throw new HttpError(400, 'run', 'Practice rounds aren’t posted');
  }
  if (!RANKED_ROOMS.includes(room)) {
    await log('unranked', { detail: `room ${room}`.slice(0, 40) });
    throw new HttpError(400, 'run', 'Rounds in this room aren’t posted yet');
  }
  const now = Date.now();
  const seconds = (now - run.started_at) / 1000;
  if (seconds * 1000 > RUN_TTL_MS) {
    await log('old_run', { seconds });
    throw new HttpError(400, 'run', 'This round can’t be posted');
  }
  const limit = maxBites(seconds, rules, room);
  if (score > limit) {
    await log('too_high', { seconds, detail: `limit ${limit} rules ${rules}${room === 'bedroom' ? '' : ` ${room}`}` });
    throw new HttpError(400, 'score', 'That score doesn’t add up');
  }
  return now;
}

// Raise the player's bests (all-time and this week), then report their bests and ranks.
async function recordScore(env, playerId, score, now) {
  const week = weekPeriod(now);
  if (score > 0) {
    const upsert = `INSERT INTO bests (player_id, period, score, at) VALUES (?, ?, ?, ?)
      ON CONFLICT (player_id, period) DO UPDATE SET score = excluded.score, at = excluded.at
      WHERE excluded.score > bests.score`;
    await env.DB.batch([
      env.DB.prepare(upsert).bind(playerId, 'all', score, now),
      env.DB.prepare(upsert).bind(playerId, week, score, now),
    ]);
  }
  const [all, wk] = await Promise.all([standing(env, playerId, 'all'), standing(env, playerId, week)]);
  return { score, all, week: wk };
}

// A player's best and rank on one board, or null if they have no score there.
async function standing(env, playerId, period) {
  const row = await env.DB.prepare(
    `SELECT b.score, b.at,
       (SELECT COUNT(*) FROM bests o WHERE o.period = b.period
          AND (o.score > b.score OR (o.score = b.score AND o.at < b.at))) + 1 AS rank
     FROM bests b WHERE b.player_id = ? AND b.period = ?`,
  ).bind(playerId, period).first();
  return row ? { score: row.score, rank: row.rank, at: row.at } : null;
}

// ---- Players ----

async function createPlayer(request, env) {
  const ip = await ipKey(request);
  if (!(await allow(env, `name:ip:${ip}`, RATE_LIMITS.namePerIp))) {
    await reject(env, { reason: 'rate_name', ip });
    throw new HttpError(429, 'rate', 'Too many new names from your network. Try again later.');
  }
  const body = await readJson(request);
  let clean;
  try {
    clean = cleanName(body.name);
  } catch (e) {
    if (e instanceof HttpError && e.code === 'name_blocked') {
      await reject(env, { reason: 'name_blocked', ip, detail: String(body.name).slice(0, 40) });
    }
    throw e;
  }
  const { name, key } = clean;
  const taken = await env.DB.prepare('SELECT 1 FROM players WHERE name_key = ?').bind(key).first();
  if (taken) throw new HttpError(409, 'name_taken', 'Someone already has that name');

  const id = randomId(12);
  const token = randomId(32);
  const now = Date.now();
  try {
    await env.DB.prepare('INSERT INTO players (id, name, name_key, key_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, name, key, await sha256(token), now).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new HttpError(409, 'name_taken', 'Someone already has that name');
    throw e;
  }

  // Daily Room tries flown as a guest from this browser now carry the name.
  if (typeof body.playKey === 'string' && PLAY_KEY_RE.test(body.playKey)) {
    await env.DB.prepare('UPDATE daily_tries SET player_id = ? WHERE key_hash = ? AND player_id IS NULL')
      .bind(id, await sha256(`play:${body.playKey}`)).run();
  }

  // Post the round they just played, if it checks out. The name is theirs either way.
  let result = null;
  let scoreError = null;
  if (body.run) {
    try {
      const at = await claimRun(env, { runId: body.run, score: Number(body.score), playerId: id, ip });
      result = await recordScore(env, id, Number(body.score), at);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      scoreError = e.message;
    }
  }
  return json({ token, player: { id, name }, result, scoreError }, 201);
}

// ---- Scores ----

async function postScore(request, env) {
  const player = await playerFromAuth(request, env, true);
  const body = await readJson(request);
  const at = await claimRun(env, {
    runId: body.run, score: Number(body.score), playerId: player.id, ip: await ipKey(request),
  });
  const result = await recordScore(env, player.id, Number(body.score), at);
  return json({ result });
}

// ---- Leaderboard ----

async function leaderboard(request, env, url) {
  const now = Date.now();
  if (url.searchParams.get('period') === 'today') return todayBoard(request, env, now);
  const which = url.searchParams.get('period') === 'all' ? 'all' : 'week';
  const period = which === 'all' ? 'all' : weekPeriod(now);
  const player = await playerFromAuth(request, env, false);
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.name, b.score FROM bests b JOIN players p ON p.id = b.player_id
     WHERE b.period = ? ORDER BY b.score DESC, b.at ASC LIMIT ?`,
  ).bind(period, BOARD_SIZE).all();
  const entries = results.map((r, i) => ({
    rank: i + 1,
    name: r.name,
    score: r.score,
    me: !!player && r.id === player.id,
  }));

  // The player's own row, and who is one place above them.
  let me = null;
  if (player) {
    const s = await standing(env, player.id, period);
    if (s) {
      const above = await env.DB.prepare(
        `SELECT p.name, b.score FROM bests b JOIN players p ON p.id = b.player_id
         WHERE b.period = ? AND (b.score > ? OR (b.score = ? AND b.at < ?))
         ORDER BY b.score ASC, b.at DESC LIMIT 1`,
      ).bind(period, s.score, s.score, s.at).first();
      me = { name: player.name, rank: s.rank, score: s.score, above: above || null };
    } else {
      me = { name: player.name, rank: null, score: 0, above: null };
    }
  }
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM bests WHERE period = ?').bind(period).first();

  // When this week's board resets: next Monday 00:00 Lagos time.
  const resetsAt = which === 'week'
    ? (Number(period.slice(1)) + 7) * DAY_MS - LAGOS_OFFSET_MS
    : null;
  return json({ period: which, entries, total: total.n, me, resetsAt });
}

// ---- Usage counters ----
//
// Batches of { name, n?, detail?, gaps?, mode?, cause?, first? } from one device. Stored with the Lagos day
// and the device's random ID only: no IP address, no name. Anything unknown is
// dropped quietly; a device over its limit is turned away.

function lagosDay(now) {
  return Math.floor((now + LAGOS_OFFSET_MS) / DAY_MS);
}

async function postEvents(request, env) {
  const body = await readJson(request);
  const device = typeof body.device === 'string' ? body.device.toLowerCase() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(device)) {
    throw new HttpError(400, 'device', 'Bad device id');
  }
  const list = Array.isArray(body.events) ? body.events.slice(0, EVENTS_PER_REQUEST) : [];
  const events = [];
  for (const e of list) {
    if (!e || typeof e.name !== 'string' || !Object.hasOwn(EVENTS, e.name)) continue;
    const labels = EVENTS[e.name];
    const n = Number.isInteger(e.n) && e.n >= 0 && e.n <= MAX_SCORE ? e.n : null;
    const detail = labels === ANY_ID
      ? (typeof e.detail === 'string' && /^[a-z0-9_]{1,24}$/.test(e.detail) ? e.detail : null)
      : labels && labels.includes(e.detail) ? e.detail : null;
    const fields = EVENT_FIELDS[e.name] || [];
    const has = (f) => fields.includes(f);
    events.push({
      name: e.name,
      n,
      detail,
      gaps: has('gaps') && Number.isInteger(e.gaps) && e.gaps >= 0 && e.gaps <= MAX_SCORE ? e.gaps : null,
      mode: has('mode') && MODES.includes(e.mode) ? e.mode : null,
      cause: has('cause') && CAUSES.includes(e.cause) ? e.cause : null,
      first: has('first') && (e.first === 0 || e.first === 1) ? e.first : null,
    });
  }
  if (!events.length) return new Response(null, { status: 204 });
  if (!(await allow(env, `ev:${device}`, RATE_LIMITS.eventsPerDevice))
      || !(await allow(env, `ev:${device}`, RATE_LIMITS.eventsPerDeviceDay))) {
    throw new HttpError(429, 'rate', 'Too many events');
  }
  const day = lagosDay(Date.now());
  // The extra columns come from migrations/0004_event_details.sql: apply it first.
  const insert = env.DB.prepare(
    `INSERT INTO events (day, device_id, name, n, detail, gaps, mode, cause, first_session)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO devices (id, first_day) VALUES (?, ?)').bind(device, day),
    ...events.map((e) => insert.bind(day, device, e.name, e.n, e.detail, e.gaps, e.mode, e.cause, e.first)),
  ]);
  return new Response(null, { status: 204 });
}

// ---- The Daily Room ----

const PLAY_KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;
const GUEST_NAME = 'Guest mosquito';

function dayString(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

// Today's room: Lagos date, room number, seed, and the rules it's flown by.
export async function dailyInfo(now) {
  const dayNum = lagosDay(now);
  const day = dayString(dayNum);
  const epoch = Math.floor(Date.parse(`${DAILY.EPOCH}T00:00:00Z`) / DAY_MS);
  const seed = parseInt((await sha256(`amoskito-daily:${day}`)).slice(0, 8), 16);
  return {
    day,
    room: Math.max(1, dayNum - epoch + 1),
    seed,
    rules: DAILY.RULES,
    course: DAILY.COURSE,
    now,
    nextAt: (dayNum + 1) * DAY_MS - LAGOS_OFFSET_MS, // midnight, Lagos time
  };
}

async function playKeyHash(request, required = true) {
  const k = request.headers.get('x-play-key') || '';
  if (!PLAY_KEY_RE.test(k)) {
    if (required) throw new HttpError(400, 'key', 'Bad gameplay key');
    return null;
  }
  return sha256(`play:${k}`);
}

async function dailyLimit(env, request) {
  if (!(await allow(env, `daily:ip:${await ipKey(request)}`, RATE_LIMITS.dailyPerIp))) {
    throw new HttpError(429, 'rate', 'Too many requests. Try again in a minute.');
  }
}

// A try left 'started' for longer than a run token lives was never finished.
async function expireTry(env, row, now) {
  if (row && row.state === 'started' && now - row.started_at > RUN_TTL_MS) {
    await env.DB.prepare("UPDATE daily_tries SET state = 'abandoned', ended_at = ? WHERE token = ? AND state = 'started'")
      .bind(now, row.token).run();
    row.state = 'abandoned';
  }
  return row;
}

// Today's board: submitted tries without assist, one per named player (their
// first), guests as themselves. Equal scores share a rank.
async function todayRows(env, day) {
  const { results } = await env.DB.prepare(
    `SELECT t.key_hash, t.score, t.ended_at, t.player_id, p.name FROM daily_tries t
     LEFT JOIN players p ON p.id = t.player_id
     WHERE t.day = ? AND t.state = 'submitted' AND t.assist = 0 ORDER BY t.ended_at ASC`,
  ).bind(day).all();
  const seen = new Set();
  const rows = [];
  for (const r of results) {
    if (r.player_id) {
      if (seen.has(r.player_id)) continue;
      seen.add(r.player_id);
    }
    rows.push(r);
  }
  rows.sort((a, b) => b.score - a.score || a.ended_at - b.ended_at);
  let rank = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.score !== rows[i - 1].score) rank = i + 1;
    r.rank = rank;
  });
  return rows;
}

function standingIn(rows, keyHash, playerId) {
  return rows.find((r) => r.key_hash === keyHash || (playerId && r.player_id === playerId)) || null;
}

// What this key did today, for the tile and the result card.
async function myTry(env, info, keyHash, playerId) {
  const row = await expireTry(env, await env.DB.prepare('SELECT * FROM daily_tries WHERE day = ? AND key_hash = ?')
    .bind(info.day, keyHash).first(), info.now);
  if (!row) return null;
  const me = { state: row.state, room: row.room, assist: row.assist, score: row.score };
  if (row.state === 'submitted') {
    const rows = await todayRows(env, info.day);
    const s = standingIn(rows, keyHash, playerId);
    me.rank = s && !row.assist ? s.rank : null;
    me.total = rows.length;
  }
  return me;
}

async function dailyToday(request, env) {
  const info = await dailyInfo(Date.now());
  const keyHash = await playKeyHash(request, false);
  const player = await playerFromAuth(request, env, false);
  info.me = keyHash ? await myTry(env, info, keyHash, player && player.id) : null;
  return json(info);
}

// Start official flight: issue the try (or hand back the one already issued).
// Asking again returns the same state, so two tabs never get two tries.
async function dailyClaim(request, env) {
  await dailyLimit(env, request);
  const keyHash = await playKeyHash(request);
  const body = await readJson(request);
  const info = await dailyInfo(Date.now());
  if (body.rules !== info.rules || body.course !== info.course) {
    throw new HttpError(409, 'rules', 'Today’s room needs the latest version of the game. Reload to fly it.');
  }
  const assist = Number.isInteger(body.assist) && body.assist >= 0 && body.assist <= DAILY.MAX_ASSIST ? body.assist : 0;
  await env.DB.prepare(
    `INSERT OR IGNORE INTO daily_tries (day, key_hash, room, rules, assist, token, state, issued_at)
     VALUES (?, ?, ?, ?, ?, ?, 'issued', ?)`,
  ).bind(info.day, keyHash, info.room, info.rules, assist, randomId(), info.now).run();
  const row = await expireTry(env, await env.DB.prepare('SELECT * FROM daily_tries WHERE day = ? AND key_hash = ?')
    .bind(info.day, keyHash).first(), info.now);
  if (row.state === 'issued') {
    // The assist level is whatever it is when the try is flown.
    if (row.assist !== assist) await env.DB.prepare('UPDATE daily_tries SET assist = ? WHERE token = ?').bind(assist, row.token).run();
    return json({ state: 'issued', token: row.token, day: row.day, room: row.room });
  }
  const me = await myTry(env, info, keyHash, null);
  return json({ ...me, day: row.day });
}

async function tryByToken(env, body) {
  if (typeof body.token !== 'string' || !body.token) throw new HttpError(400, 'token', 'Bad try');
  const row = await env.DB.prepare('SELECT * FROM daily_tries WHERE token = ?').bind(body.token).first();
  if (!row) throw new HttpError(404, 'token', 'Unknown try');
  return row;
}

// The launch tap: the try is spent. Only one tab (nonce) gets to fly it; the
// same tab asking again gets the same answer.
async function dailyStart(request, env) {
  await dailyLimit(env, request);
  const body = await readJson(request);
  const nonce = typeof body.nonce === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(body.nonce) ? body.nonce : null;
  if (!nonce) throw new HttpError(400, 'nonce', 'Bad launch');
  const row = await tryByToken(env, body);
  const now = Date.now();
  if (row.state === 'issued' && row.day !== dayString(lagosDay(now))) {
    return json({ ok: false, state: 'expired' }); // issued before midnight, launched after: that room is closed
  }
  await env.DB.prepare("UPDATE daily_tries SET state = 'started', nonce = ?, started_at = ? WHERE token = ? AND state = 'issued'")
    .bind(nonce, now, row.token).run();
  const after = await env.DB.prepare('SELECT state, nonce FROM daily_tries WHERE token = ?').bind(row.token).first();
  return json({ ok: after.state === 'started' && after.nonce === nonce, state: after.state });
}

// The result. Checked like any score against how long the server saw the
// round last; a late upload counts for the day the try started, within the
// run token's 6 hours. Sending it again returns the stored result.
async function dailySubmit(request, env) {
  await dailyLimit(env, request);
  const body = await readJson(request);
  const row = await tryByToken(env, body);
  const player = await playerFromAuth(request, env, false);
  const ip = await ipKey(request);
  const now = Date.now();
  const score = Number(body.score);
  const log = (reason, extra = {}) => reject(env, { reason: `daily_${reason}`, player_id: player && player.id, ip, score: Number.isFinite(score) ? score : null, ...extra });

  if (row.state === 'submitted') return json(await submittedResult(env, row, player));
  if (row.state === 'abandoned') {
    await log('abandoned');
    throw new HttpError(409, 'abandoned', 'This try was left mid-flight, so it can’t be posted');
  }
  if (row.nonce && body.nonce !== row.nonce) {
    await log('other_tab');
    throw new HttpError(409, 'other_tab', 'This try was flown in another tab');
  }
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    await log('bad_score', { detail: String(body.score).slice(0, 40) });
    throw new HttpError(400, 'score', 'Bad score');
  }
  // Launched while offline: the server never saw the launch, so the round is
  // timed from Start official flight instead.
  const startedAt = row.started_at || row.issued_at;
  const seconds = (now - startedAt) / 1000;
  if (now - startedAt > RUN_TTL_MS) {
    await log('old_run', { seconds });
    throw new HttpError(400, 'old', 'This result came back too late to count');
  }
  const limit = maxBites(seconds, row.rules);
  if (score > limit) {
    await log('too_high', { seconds, detail: `limit ${limit} rules ${row.rules}` });
    throw new HttpError(400, 'score', 'That score doesn’t add up');
  }
  const gaps = Number.isInteger(body.gaps) && body.gaps >= 0 && body.gaps <= score ? body.gaps : null;
  await env.DB.prepare(
    `UPDATE daily_tries SET state = 'submitted', score = ?, gaps = ?, ended_at = ?, started_at = ?,
       player_id = COALESCE(player_id, ?) WHERE token = ? AND state IN ('issued', 'started')`,
  ).bind(score, gaps, now, startedAt, player ? player.id : null, row.token).run();
  const fresh = await env.DB.prepare('SELECT * FROM daily_tries WHERE token = ?').bind(row.token).first();
  return json(await submittedResult(env, fresh, player));
}

async function submittedResult(env, row, player) {
  const rows = await todayRows(env, row.day);
  const s = row.assist ? null : standingIn(rows, row.key_hash, player && player.id);
  return { state: 'submitted', day: row.day, room: row.room, score: row.score, rank: s ? s.rank : null, total: rows.length, assist: row.assist };
}

// The page came back with the try still in flight: it was reloaded or closed.
async function dailyAbandon(request, env) {
  await dailyLimit(env, request);
  const body = await readJson(request);
  const row = await tryByToken(env, body);
  await env.DB.prepare("UPDATE daily_tries SET state = 'abandoned', ended_at = ? WHERE token = ? AND state = 'started'")
    .bind(Date.now(), row.token).run();
  const after = await env.DB.prepare('SELECT state, score FROM daily_tries WHERE token = ?').bind(row.token).first();
  return json({ state: after.state, score: after.score });
}

async function todayBoard(request, env, now) {
  const info = await dailyInfo(now);
  const player = await playerFromAuth(request, env, false);
  const keyHash = await playKeyHash(request, false);
  const rows = await todayRows(env, info.day);
  const mine = keyHash || player ? standingIn(rows, keyHash, player && player.id) : null;
  const entries = rows.slice(0, BOARD_SIZE).map((r) => ({
    rank: r.rank,
    name: r.name || GUEST_NAME,
    score: r.score,
    me: r === mine,
  }));
  let me = null;
  if (mine) {
    const above = rows.filter((r) => r.score > mine.score).pop() || null;
    me = { name: mine.name || (player && player.name) || GUEST_NAME, rank: mine.rank, score: mine.score, above: above ? { name: above.name || GUEST_NAME, score: above.score } : null };
  } else if (player) {
    me = { name: player.name, rank: null, score: 0, above: null };
  }
  return json({ period: 'today', day: info.day, room: info.room, entries, total: rows.length, me, resetsAt: info.nextAt });
}
