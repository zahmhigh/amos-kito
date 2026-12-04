// Talks to the leaderboard API (worker/index.js). The player's name and secret
// key live in localStorage; there's no password and no email.

const PLAYER_KEY = 'amoskito.player';
const TIMEOUT_MS = 8000;

function loadPlayer() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYER_KEY) || 'null');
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

async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body) headers['content-type'] = 'application/json';
  if (auth && online.player) headers.authorization = `Bearer ${online.player.token}`;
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
  startRun() {
    return api('/api/runs', { method: 'POST', body: {} }).then((d) => d.run, () => null);
  },

  // Claim a name and post the round just played.
  async register(name, run, score) {
    const d = await api('/api/players', { method: 'POST', body: { name, run, score } });
    this.player = { token: d.token, name: d.player.name };
    try {
      localStorage.setItem(PLAYER_KEY, JSON.stringify(this.player));
    } catch (e) {
      // Storage blocked: signed in for this visit only.
    }
    return d;
  },

  // Post a round's score. Resolves to { score, all, week } with bests and ranks.
  async submit(run, score) {
    const d = await api('/api/scores', { method: 'POST', body: { run, score }, auth: true });
    return d.result;
  },

  leaderboard(period) {
    return api(`/api/leaderboard?period=${period === 'all' ? 'all' : 'week'}`, { auth: true });
  },

  forget() {
    this.player = null;
    try {
      localStorage.removeItem(PLAYER_KEY);
    } catch (e) {
      // ignore
    }
  },
};
