// The Daily Room (Phase 2.2, DAILY_ROOM): one room a day, the same for
// everyone, and one official flight at it. This keeps today's try in step
// with the Worker (worker/index.js, /api/daily/*):
//
//   issued     Start official flight was pressed; the try isn't spent yet
//   started    the launch tap: spent. A reload from here counts as abandoned
//   ended      the round is over and its result waits to be posted
//   submitted  posted; the server sent back today's rank
//   abandoned  left mid-flight (reloaded or closed), recorded apart from a zero
//
// The try is saved in localStorage (amoskito.daily) at every step, so a
// result that fails to upload is kept and retried, and a reload mid-flight is
// caught: the flying tab marks itself in sessionStorage, which survives a
// reload of that tab only, and leaving the page (pagehide) tells the server
// at once. While a tab flies the official round it writes a heartbeat, so a
// second tab opened meanwhile knows the try is busy, not abandoned.
//
// Guests get an anonymous gameplay key (amoskito.playKey), separate from the
// usage counters' device ID. One official try per Lagos date per key.

import { CONFIG } from './config.js';
import { online } from './online.js';
import { track } from './track.js';

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch (e) {
    // Storage blocked: remembered for this visit only.
  }
}

function randomText(bytes) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// The anonymous gameplay key, made on first use.
export function playKey() {
  let k = read(CONFIG.PLAY_KEY);
  if (!k || !/^[A-Za-z0-9_-]{16,64}$/.test(k)) {
    k = randomText(18);
    write(CONFIG.PLAY_KEY, k);
  }
  return k;
}

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(read(key) || 'null');
    return v === null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

const TIMEOUT_MS = 8000;
const TAB_KEY = 'amoskito.dailyTab'; // sessionStorage: the try this tab launched

function tabMark(value) {
  try {
    if (value) sessionStorage.setItem(TAB_KEY, value);
    else sessionStorage.removeItem(TAB_KEY);
  } catch (e) {
    // no sessionStorage: a reload is caught by the heartbeat going stale instead
  }
}

function tabMarked() {
  try {
    return sessionStorage.getItem(TAB_KEY);
  } catch (e) {
    return null;
  }
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'x-play-key': playKey() };
  if (body) headers['content-type'] = 'application/json';
  if (online.player) headers.authorization = `Bearer ${online.player.token}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
  } catch (e) {
    const err = new Error('No connection');
    err.code = 'offline';
    throw err;
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    // not JSON
  }
  if (!res.ok || !data) {
    const err = new Error((data && data.error) || 'Daily Room is offline right now.');
    err.code = (data && data.code) || 'offline';
    err.status = res.status;
    throw err;
  }
  return data;
}

// "5h 12m", "12m", "45s".
export function untilText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m`;
  return `${s}s`;
}

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

// The round in at most 12 emoji: a 🦟 per 5 Bites (per 10 above 40), one 💡 for
// NEPA events survived and one 👋 for swats dodged, with a count when there's
// more than one, then how it ended (👏 Oga's clap, 💥 anything else). When the
// mosquitoes alone would pass 12 (100 Bites or so), they get a count too.
export function storyLine({ score = 0, nepa = 0, dodges = 0, cause = '' }) {
  const D = CONFIG.DAILY;
  const n = Math.floor(score / (score > D.STORY_FEW ? D.STORY_EACH_MANY : D.STORY_EACH));
  const one = (icon, count) => (count > 1 ? `${icon}x${count}` : count ? icon : '');
  const rest = 1 + (nepa ? 1 : 0) + (dodges ? 1 : 0);
  const flies = n + rest > D.STORY_MAX ? one('🦟', n) : '🦟'.repeat(n);
  return `${flies}${one('💡', nepa)}${one('👋', dodges)}${cause === 'swat' ? '👏' : '💥'}`;
}

// "23 Bites · 1 dodge · 1 NEPA survived"
export function summaryLine({ score, dodges, nepa }) {
  const parts = [plural(score, 'Bite')];
  if (dodges) parts.push(plural(dodges, 'dodge'));
  if (nepa) parts.push(`${nepa} NEPA survived`);
  return parts.join(' · ');
}

// The one-line recap on the result card.
const RECAP = {
  swat: 'Oga clap for you!',
  floor: 'You land for floor.',
  clothes: 'Clothes line catch you.',
  bedpost: 'Bedpost knock you.',
  coil: 'Coil catch you.',
  smoke: 'Coil smoke finish you.',
};
export function recapLine(cause) {
  return RECAP[cause] || 'You no see road!';
}

// Spoiler-free result to share (docs/PHASE2_PLAN.md, "The shared result").
export function dailyShareText(r) {
  const host = CONFIG.SHARE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const shout = r.cause === 'swat' ? 'Oga clap for me!' : 'I no see road!';
  return [
    `Amos Kito, Daily Room #${r.room}`,
    summaryLine(r),
    storyLine(r),
    `${shout} How far you go reach?`,
    `${host}/daily/${r.room}`,
  ].join('\n');
}

export class Daily {
  constructor() {
    this.info = null;      // today's room from the server
    this.skew = 0;         // server clock minus this phone's clock
    this.error = null;     // why today's room isn't available ('offline' | 'rules')
    this.rec = loadJson(CONFIG.DAILY_KEY, null);
    this.days = loadJson(CONFIG.DAILY_DAYS_KEY, []);
    this.nonce = null;     // this tab's id while it flies the official round
    this.beat = 0;
    this.retryTimer = 0;
    this.listeners = new Set();
    this.loading = null;
    if (!Array.isArray(this.days)) this.days = [];
    window.addEventListener('online', () => this.retry());
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  changed() {
    for (const fn of this.listeners) fn();
  }

  save() {
    write(CONFIG.DAILY_KEY, this.rec);
  }

  now() {
    return Date.now() + this.skew;
  }

  msToNext() {
    return this.info ? this.info.nextAt - this.now() : 0;
  }

  // Today's room and this key's try. Also tidies up after a reload: a try
  // still 'started' with no live tab flying it is abandoned; a result still
  // waiting to be posted is sent.
  refresh() {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const info = await api('/api/daily');
        this.info = info;
        this.skew = info.now - Date.now();
        this.error = info.rules !== CONFIG.rulesVersion() || info.course !== CONFIG.courseVersion() ? 'rules' : null;
        await this.reconcile();
      } catch (e) {
        if (!this.info) this.error = 'offline';
      } finally {
        this.loading = null;
        this.changed();
      }
    })();
    return this.loading;
  }

  // Bring the saved try in line with the server after a load.
  async reconcile() {
    const r = this.rec;
    const me = this.info.me;
    if (r && r.state === 'started' && !this.flying()) {
      // This tab launched it and was reloaded: the try is spent. Otherwise
      // another tab may still be flying it (its heartbeat is fresh).
      const reloaded = !!r.token && tabMarked() === r.token;
      if (!reloaded && this.aliveElsewhere()) return;
      tabMark(null);
      await this.abandon();
    }
    if (r && r.state === 'ended') this.submit();
    // Left mid-flight, but the server never heard: tell it now.
    if (r && r.state === 'abandoned' && r.token && !r.abandonSent) this.abandon(false);
    // Nothing saved for today (or an older day's try is long done): take the server's word.
    if (me && (!this.rec || this.rec.day !== this.info.day)) {
      if (me.state === 'issued') {
        // Issued on this key but the token isn't here (cleared storage): ask again.
        this.rec = null;
      } else {
        this.rec = { day: this.info.day, room: this.info.room, state: me.state, score: me.score, rank: me.rank, total: me.total, assist: me.assist };
        this.save();
      }
    }
    if (this.rec && this.rec.day !== this.info.day && ['issued', 'submitted', 'abandoned', 'failed'].includes(this.rec.state)) {
      // Yesterday's try is history; today starts fresh.
      this.rec = null;
      this.save();
    }
  }

  // What the tile should say: off | loading | offline | rules | open | issued | busy | done
  status() {
    if (!CONFIG.DAILY_ROOM) return 'off';
    if (!this.info) return this.error || 'loading';
    if (this.error) return this.error;
    const r = this.rec && this.rec.day === this.info.day ? this.rec : null;
    if (!r) return 'open';
    if (r.state === 'issued') return 'issued';
    if (r.state === 'started' && !this.flying()) return this.aliveElsewhere() ? 'busy' : 'done';
    return 'done';
  }

  today() {
    return this.rec && this.info && this.rec.day === this.info.day ? this.rec : null;
  }

  // Start official flight. Resolves when the try is issued (or says why not).
  async claim(assist) {
    if (this.rec && this.rec.state === 'issued' && this.rec.day === this.info.day && this.rec.token) return this.rec;
    const d = await api('/api/daily/claim', {
      method: 'POST',
      body: { rules: CONFIG.rulesVersion(), course: CONFIG.courseVersion(), assist },
    });
    if (d.state === 'issued') {
      this.rec = { day: d.day, room: d.room, seed: this.info.seed, state: 'issued', token: d.token, assist };
    } else {
      this.rec = { day: d.day, room: this.info.room, state: d.state, score: d.score, rank: d.rank, total: d.total, assist: d.assist };
    }
    this.save();
    this.changed();
    return this.rec;
  }

  // The launch tap. The try is spent from here. Resolves to false if the
  // server says another tab launched it first (or its day is over).
  launch() {
    const r = this.rec;
    // Another tab launched this try a moment ago: this flight is practice.
    const saved = loadJson(CONFIG.DAILY_KEY, null);
    if (saved && saved.token === r.token && saved.state !== 'issued') {
      this.rec = saved;
      this.changed();
      return Promise.resolve(false);
    }
    this.nonce = randomText(12);
    tabMark(r.token);
    r.state = 'started';
    r.nonce = this.nonce;
    r.alive = Date.now();
    this.save();
    this.noteDay(r.day);
    clearInterval(this.beat);
    this.beat = setInterval(() => this.heartbeat(), CONFIG.DAILY.HEARTBEAT_S * 1000);
    track('daily_start');
    this.changed();
    return api('/api/daily/start', { method: 'POST', body: { token: r.token, nonce: this.nonce } })
      .then((d) => {
        if (d.ok) return true;
        this.stopFlying(d.state);
        return false;
      }, () => true); // offline: fly on; the server times the round from Start official flight
  }

  // This tab is flying the official round.
  flying() {
    return !!this.nonce && !!this.rec && this.rec.nonce === this.nonce && this.rec.state === 'started';
  }

  // Another tab wrote a heartbeat for the official round a moment ago.
  aliveElsewhere() {
    const saved = loadJson(CONFIG.DAILY_KEY, null);
    return !!saved && saved.state === 'started' && Date.now() - (saved.alive || 0) < CONFIG.DAILY.ALIVE_S * 1000;
  }

  heartbeat() {
    if (!this.flying()) { clearInterval(this.beat); return; }
    this.rec.alive = Date.now();
    this.save();
  }

  // The server refused the launch: another tab launched it first, or (state
  // 'expired') the try was issued before midnight and that room has closed.
  stopFlying(state) {
    clearInterval(this.beat);
    this.nonce = null;
    tabMark(null);
    if (state === 'expired') {
      this.rec = null;
      this.save();
      this.refresh();
      return;
    }
    // Another tab owns the try: its heartbeat rewrites the record within a second.
    this.rec.state = 'started';
    this.rec.nonce = '';
    this.save();
    this.changed();
  }

  // The page is going away mid-flight (closed, reloaded or navigated off):
  // the try is spent. Tell the server now, while we still can.
  leaving() {
    if (!this.flying()) return;
    clearInterval(this.beat);
    const r = this.rec;
    r.state = 'abandoned';
    this.save();
    this.nonce = null;
    tabMark(null);
    track('daily_end', 0, 'abandoned');
    const body = JSON.stringify({ token: r.token });
    // Sent without waiting for an answer, so abandonSent stays unset: the next
    // load sends it again (asking twice gives the same state).
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/daily/abandon', new Blob([body], { type: 'application/json' }))) return;
    } catch (e) {
      // fall through
    }
    fetch('/api/daily/abandon', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }

  // The official round is over. Keep the result and post it.
  finish(result) {
    if (!this.flying()) return;
    clearInterval(this.beat);
    tabMark(null);
    Object.assign(this.rec, result, { state: 'ended', alive: 0 });
    this.save();
    this.submit();
  }

  // A debug key was used mid-flight: the try is spent and the result doesn't count.
  spoil() {
    if (!this.flying()) return;
    clearInterval(this.beat);
    this.nonce = null;
    tabMark(null);
    this.abandon();
  }

  async submit() {
    const r = this.rec;
    if (!r || r.state !== 'ended') return;
    clearTimeout(this.retryTimer);
    r.posting = true;
    this.changed();
    try {
      const d = await api('/api/daily/submit', {
        method: 'POST',
        body: { token: r.token, nonce: r.nonce, score: r.score, gaps: r.gaps },
      });
      Object.assign(r, { state: 'submitted', rank: d.rank, total: d.total, assist: d.assist, posting: false, error: '' });
      if (this.onRank) this.onRank(d.rank); // MISSIONS: the top-10 mission
      this.nonce = null;
      track('daily_end', r.score, 'submitted');
    } catch (e) {
      r.posting = false;
      if (e.code === 'offline' || e.status >= 500 || e.code === 'rate') {
        r.error = 'retry';
        this.retryTimer = setTimeout(() => this.submit(), CONFIG.DAILY.RETRY_S * 1000);
      } else {
        r.state = 'failed';
        r.error = e.message;
        this.nonce = null;
      }
    }
    this.save();
    this.changed();
  }

  retry() {
    if (this.rec && this.rec.state === 'ended') this.submit();
  }

  // `count`: false when resending one already counted.
  async abandon(count = true) {
    const r = this.rec;
    if (!r || !r.token) return;
    r.state = 'abandoned';
    this.save();
    if (count) track('daily_end', 0, 'abandoned');
    try {
      await api('/api/daily/abandon', { method: 'POST', body: { token: r.token } });
      r.abandonSent = true;
      this.save();
    } catch (e) {
      // Offline: sent again on the next load (and the server marks it
      // abandoned itself after 6 hours).
    }
    this.changed();
  }

  // Attendance stamps: the Lagos dates the player flew the Daily Room.
  noteDay(day) {
    if (!this.days.includes(day)) {
      this.days.push(day);
      this.days = this.days.slice(-400);
      write(CONFIG.DAILY_DAYS_KEY, this.days);
    }
  }

  // This week's seven days (Monday first), each { day, flown, today }.
  week() {
    if (!this.info) return [];
    const DAY = 86400000;
    const dayNum = Math.floor(Date.parse(`${this.info.day}T00:00:00Z`) / DAY);
    const monday = dayNum - ((dayNum + 3) % 7);
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date((monday + i) * DAY).toISOString().slice(0, 10);
      out.push({ day: d, flown: this.days.includes(d), today: d === this.info.day });
    }
    return out;
  }

  // Days flown in all (outfits unlock by this in Phase 2.3).
  totalDays() {
    return this.days.length;
  }
}

export const daily = new Daily();
