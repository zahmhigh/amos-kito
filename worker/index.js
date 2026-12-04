// Cloudflare Worker: the leaderboard API under /api/, and the game's static
// files for everything else (see wrangler.jsonc).
//
//   POST /api/runs                 start a round        -> { run }
//   POST /api/players              claim a name         -> { token, player, result }
//   POST /api/scores               score a round (auth) -> { result }
//   GET  /api/leaderboard?period=  week | all (auth optional) -> { entries, me }
//
// Players are a name plus a secret key the phone keeps (sent as a Bearer
// token). Scores must come with a round started on the server, and can't
// claim more Bites than the round's real length allows.

const MAX_RATE = 1.2;          // Bites per second the game can give at most (incl. NEPA bonuses)
const RATE_SLACK = 6;          // extra Bites allowed on top, for the first pairs and timing
const MAX_SCORE = 100000;
const RUN_TTL_MS = 6 * 3600 * 1000;  // unscored rounds older than this are cleaned up
const BOARD_SIZE = 50;
const LAGOS_OFFSET_MS = 3600 * 1000; // West Africa Time, UTC+1 all year
const DAY_MS = 86400 * 1000;

// Names containing these are refused. Kept to words that don't hide inside
// real names (so no "dick" for Dickson, no "fag" for Fagbemi).
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'porn', 'pussy', 'whore',
  'ashawo', 'olosho', 'admin', 'moderator', 'amoskito',
];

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
  if (p === '/api/runs' && m === 'POST') return startRun(env);
  if (p === '/api/players' && m === 'POST') return createPlayer(request, env);
  if (p === '/api/scores' && m === 'POST') return postScore(request, env);
  if (p === '/api/leaderboard' && m === 'GET') return leaderboard(request, env, url);
  throw new HttpError(404, 'not_found', 'Not found');
}

// ---- Helpers ----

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

// Tidy a name: trim, single spaces, 2-16 characters of letters, numbers,
// spaces and . _ ' -
function cleanName(raw) {
  const name = String(raw || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < 2) throw new HttpError(400, 'name', 'Name must be at least 2 characters');
  if (name.length > 16) throw new HttpError(400, 'name', 'Name must be 16 characters or fewer');
  if (!/^[\p{L}\p{N} ._'-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) {
    throw new HttpError(400, 'name', 'Use letters, numbers and spaces only');
  }
  const squashed = name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (BLOCKED.some((w) => squashed.includes(w))) throw new HttpError(400, 'name', 'Please pick another name');
  return { name, key: name.toLowerCase() };
}

// ---- Rounds ----

async function startRun(env) {
  const now = Date.now();
  const id = randomId();
  const stmts = [env.DB.prepare('INSERT INTO runs (id, started_at) VALUES (?, ?)').bind(id, now)];
  if (Math.random() < 0.02) {
    stmts.push(env.DB.prepare('DELETE FROM runs WHERE started_at < ?').bind(now - RUN_TTL_MS));
  }
  await env.DB.batch(stmts);
  return json({ run: id });
}

// Check a round's claimed score against its real length, and use it up.
async function claimRun(env, runId, score) {
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    throw new HttpError(400, 'score', 'Bad score');
  }
  if (typeof runId !== 'string' || !runId) throw new HttpError(400, 'run', 'This round can’t be posted');
  const run = await env.DB.prepare('DELETE FROM runs WHERE id = ? RETURNING started_at').bind(runId).first();
  if (!run) throw new HttpError(400, 'run', 'This round can’t be posted');
  const now = Date.now();
  const seconds = (now - run.started_at) / 1000;
  if (seconds > RUN_TTL_MS / 1000) throw new HttpError(400, 'run', 'This round can’t be posted');
  if (score > Math.floor(seconds * MAX_RATE) + RATE_SLACK) throw new HttpError(400, 'score', 'That score doesn’t add up');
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
  return row ? { score: row.score, rank: row.rank } : null;
}

// ---- Players ----

async function createPlayer(request, env) {
  const body = await readJson(request);
  const { name, key } = cleanName(body.name);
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
      const at = await claimRun(env, body.run, Number(body.score));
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
  const at = await claimRun(env, body.run, Number(body.score));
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
  const me = player ? await standing(env, player.id, period) : null;
  // When this week's board resets: next Monday 00:00 Lagos time.
  const resetsAt = which === 'week'
    ? (Number(period.slice(1)) + 7) * DAY_MS - LAGOS_OFFSET_MS
    : null;
  return json({ period: which, entries, me: me && { ...me, name: player.name }, resetsAt });
}
