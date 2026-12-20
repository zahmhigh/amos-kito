// Cloudflare Worker: the leaderboard API under /api/, and the game's static
// files for everything else (see wrangler.jsonc).
//
//   POST /api/runs                 start a round        -> { run, startedAt }
//   POST /api/players              claim a name         -> { token, player, result, scoreError }
//   POST /api/scores               score a round (auth) -> { result }
//   GET  /api/leaderboard?period=  week | all (auth optional) -> { entries, me, resetsAt }
//   POST /api/events               anonymous usage counters -> 204
//
// Players are a name plus a secret key the phone keeps (sent as a Bearer
// token). Every score must come with the run token issued when its round
// started; the server times the round itself and refuses scores the game
// couldn't give in that time. Refusals are logged in the rejections table.

import { sendWeeklyReport } from './report.js';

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
};

// Rules versions a run can be started under (the client's CONFIG.rulesVersion()).
// A run token keeps its version, so a round is checked by the rules it was played with.
export const RULES = {
  1: { dodge: false },     // the game as it was before Phase 2.1
  2: { dodge: true },      // DODGE_REWARD on
};

// Only rounds of the normal game may post. Other modes may still ask for a
// run (an older or changed client), but can never claim it.
const RANKED_MODES = ['classic'];

// [most requests, per this many seconds]. Generous per IP address, because
// Nigerian mobile networks put many phones behind one address.
const RATE_LIMITS = {
  scorePerPlayer: [12, 60],
  scorePerPlayerHour: [300, 3600],
  scorePerIp: [60, 60],
  namePerIp: [30, 3600],
  runPerIp: [120, 60],
  eventsPerDevice: [20, 60],
  eventsPerDeviceDay: [500, 86400],
};

// Usage counters the game may send, and the labels each may carry (null: none;
// ANY_ID: any short id of lower-case letters, digits and _, up to 24 characters).
const ANY_ID = 'any_id';
const EVENTS = {
  visit: null,
  round_start: null,
  round_end: null,
  new_best: null,
  share_tap: ['game_over', 'new_best', 'challenge'],
  share_done: ['sheet', 'download', 'challenge'],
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
};
const EVENTS_PER_REQUEST = 25;

// Extra fields some counters carry, each checked against its own list.
const EVENT_FIELDS = {
  round_start: ['mode', 'first'],
  round_end: ['mode', 'first', 'gaps', 'cause'],
};
const MODES = ['classic', 'guided', 'learner', 'daily', 'practice', 'chill'];
const CAUSES = ['floor', 'clothes', 'bedpost', 'coil', 'smoke', 'swat'];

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
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await route(request, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong', code: 'server' }, 500);
    }
  },

  // Cron trigger (wrangler.jsonc): the weekly stats email, Fridays 8 PM Lagos.
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(sendWeeklyReport(env, controller.scheduledTime));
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
  throw new HttpError(404, 'not_found', 'Not found');
}

// ---- Helpers ----

export function maxBites(seconds, rules = 1) {
  const L = SCORE_LIMIT;
  const t = Math.max(0, seconds) * L.MARGIN;
  const pairs = Math.floor(t / L.SECONDS_PER_PAIR);
  const nepa = t < L.FIRST_NEPA_S ? 0 : 1 + Math.floor((t - L.FIRST_NEPA_S) / L.NEPA_EVERY_S);
  const dodge = RULES[rules] && RULES[rules].dodge ? L.DODGE_BONUS : 0;
  return pairs + nepa * L.NEPA_BONUS + L.EXTRA_BITES + dodge;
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
  const row = await env.DB.prepare('SELECT id, name FROM players WHERE key_hash = ?')
    .bind(await sha256(token)).first();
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
  // { mode, rules } from the client; an older client sends neither (classic, rules 1).
  const body = await readJson(request).catch(() => ({}));
  const mode = body && body.mode !== undefined ? body.mode : 'classic';
  const rules = body && body.rules !== undefined ? body.rules : 1;
  if (typeof mode !== 'string' || !/^[a-z]{1,16}$/.test(mode)) throw new HttpError(400, 'mode', 'Bad mode');
  if (!Object.hasOwn(RULES, String(rules)) || !Number.isInteger(rules)) throw new HttpError(400, 'rules', 'Unknown rules version');
  const now = Date.now();
  const id = randomId();
  const stmts = [env.DB.prepare('INSERT INTO runs (id, started_at, mode, rules) VALUES (?, ?, ?, ?)').bind(id, now, mode, rules)];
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
  const run = await env.DB.prepare('DELETE FROM runs WHERE id = ? RETURNING started_at, mode, rules').bind(runId).first();
  if (!run) {
    await log('bad_run', { detail: runId.slice(0, 40) }); // unknown, already used, or expired
    throw new HttpError(400, 'run', 'This round can’t be posted');
  }
  const mode = run.mode || 'classic'; // runs from before 0005: classic
  const rules = run.rules || 1;
  if (!RANKED_MODES.includes(mode)) {
    await log('unranked', { detail: mode.slice(0, 40) });
    throw new HttpError(400, 'run', 'Practice rounds aren’t posted');
  }
  const now = Date.now();
  const seconds = (now - run.started_at) / 1000;
  if (seconds * 1000 > RUN_TTL_MS) {
    await log('old_run', { seconds });
    throw new HttpError(400, 'run', 'This round can’t be posted');
  }
  const limit = maxBites(seconds, rules);
  if (score > limit) {
    await log('too_high', { seconds, detail: `limit ${limit} rules ${rules}` });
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
