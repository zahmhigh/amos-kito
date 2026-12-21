// Talks to the leaderboard API (worker/index.js). The player's name and secret
// key live in localStorage; there's no password and no email.

const PLAYER_KEY = 'amoskito.player';
const PLAY_KEY = 'amoskito.playKey';      // the Daily Room's anonymous gameplay key (src/daily.js)
const WEEK_KEY = 'amoskito.weekBest';     // { period, score }: this week's posted best
const LAGOS_OFFSET_MS = 3600 * 1000;
const DAY_MS = 86400 * 1000;

// This week's board id, as the server names it: 'w' + the day number of the
// Monday it started (Lagos time). Keep in step with worker/index.js.
function weekPeriod(now = Date.now()) {
  const day = Math.floor((now + LAGOS_OFFSET_MS) / DAY_MS);
  return `w${day - ((day + 3) % 7)}`;
}

function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch (e) {
    // Storage blocked: remembered for this visit only.
  }
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

const TIMEOUT_MS = 8000;

function loadPlayer() {
  try {
    const p = JSON.parse(read(PLAYER_KEY) || 'null');
    return p && p.token && p.name ? p : null;
  } catch (e) {
    return null;
  }
}

class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// The Daily Room's gameplay key, if this browser has one (never made here).
function playKey() {
  const k = read(PLAY_KEY);
  return k && /^[A-Za-z0-9_-]{16,64}$/.test(k) ? k : null;
}

async function api(path, { method = 'GET', body, auth = false, play = false } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (auth && online.player) headers.authorization = `Bearer ${online.player.token}`;
  if (play && playKey()) headers['x-play-key'] = playKey();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
  } catch (e) {
    throw new ApiError('No connection. Check your data and try again.', 'offline', 0);
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    // not JSON (e.g. a plain static server with no API)
  }
  if (!res.ok || !data) {
    if (res.status === 401 && auth) online.forget(); // key no longer valid
    throw new ApiError((data && data.error) || 'Leaderboard is offline right now.', (data && data.code) || 'offline', res.status);
  }
  return data;
}

export const online = {
  player: loadPlayer(),
  ApiError,

  // Start a round on the server. Resolves to the round id, or null if offline.
  // A run token for a ranked round, bound to its mode and rules version
  // (CONFIG.rulesVersion()), so the server checks it by the rules it's played with.
  // room (Phase 2.5): sent only for a room other than the bedroom.
  startRun({ mode = 'classic', rules = 1, room = null } = {}) {
    const body = room ? { mode, rules, room } : { mode, rules };
    return api('/api/runs', { method: 'POST', body }).then((d) => d.run, () => null);
  },

  // Claim a name and post the round just played.
  async register(name, run, score) {
    // The gameplay key goes too, so Daily Room results flown as a guest
    // carry the new name.
    const pk = playKey();
    const d = await api('/api/players', { method: 'POST', body: pk ? { name, run, score, playKey: pk } : { name, run, score } });
    this.player = { token: d.token, name: d.player.name };
    store(PLAYER_KEY, this.player);
    this.noteResult(d.result);
    return d;
  },

  // Post a round's score. Resolves to { score, all, week } with bests and ranks.
  async submit(run, score) {
    const d = await api('/api/scores', { method: 'POST', body: { run, score }, auth: true });
    this.noteResult(d.result);
    return d.result;
  },

  leaderboard(period) {
    const p = period === 'all' || period === 'today' ? period : 'week';
    return api(`/api/leaderboard?period=${p}`, { auth: true, play: p === 'today' });
  },

  // Rank and best a score posting came back with, kept for this week.
  noteResult(result) {
    if (result && result.week) store(WEEK_KEY, { period: weekPeriod(), score: result.week.score });
  },

  // This player's posted best on this week's board (0 if none yet).
  weekBest() {
    try {
      const w = JSON.parse(read(WEEK_KEY) || 'null');
      return w && w.period === weekPeriod() ? w.score : 0;
    } catch (e) {
      return 0;
    }
  },

  // Claim a name without a score (from the leaderboard). The next new best posts itself.
  async claimName(name) {
    return this.register(name, null, 0);
  },

  // COSMETICS: the server's copy of this player's progress (src/progress.js).
  // Sends ours; the server keeps the higher total and every unlock, and
  // sends back what it has.
  syncProgress(copy) {
    return api('/api/progress', { method: 'POST', body: copy, auth: true });
  },

  // A new recovery code for this player (the old one stops working).
  newRecoveryCode() {
    return api('/api/progress/code', { method: 'POST', body: {}, auth: true });
  },

  // Type a recovery code from another phone: this browser takes on that
  // name, and gets the progress copy back.
  async recover(code) {
    const d = await api('/api/progress/recover', { method: 'POST', body: { code } });
    this.player = { token: d.token, name: d.player.name };
    store(PLAYER_KEY, this.player);
    store(WEEK_KEY, null);
    return d;
  },

  forget() {
    this.player = null;
    store(PLAYER_KEY, null);
    store(WEEK_KEY, null);
  },
};
