// Anonymous usage counters, sent to our own Worker (POST /api/events).
//
// The phone gets a random device ID (a UUID) on its first visit. Events carry
// only that ID, the event name and sometimes a small number (a score) or a
// short label (where a share came from). No name, no IP address.
//
// Sessions: a new one starts on load, or on coming back to the tab, after
// CONFIG.SESSION_GAP_MIN minutes away. The count is kept on the phone and also
// decides when the "add to home screen" note may show (src/home.js).
//
// Nothing is sent from recording mode (?record=1) or from localhost. To test
// sending locally, set localStorage "amoskito.trackLocal" to "1".

import { CONFIG } from './config.js';

const DEVICE_KEY = 'amoskito.device';
const SESSION_KEY = 'amoskito.session';  // { count, last }: sessions so far, last seen (ms)
const LOCAL_KEY = 'amoskito.trackLocal';
const ENDPOINT = '/api/events';
const BATCH = 10;          // send when this many events are waiting...
const WAIT_MS = 10000;     // ...or this long after the first one
const MAX_PER_REQUEST = 25;
const GAP_MS = CONFIG.SESSION_GAP_MIN * 60 * 1000;

const RECORD = new URLSearchParams(location.search).get('record') === '1';
const host = location.hostname;
const LOCAL = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    // Storage blocked: remembered for this visit only.
  }
}

const ACTIVE = !RECORD;                                  // count sessions
const SEND = ACTIVE && (!LOCAL || read(LOCAL_KEY) === '1');

let device = null;
function deviceId() {
  if (device) return device;
  device = read(DEVICE_KEY);
  if (!device || !/^[0-9a-f-]{36}$/.test(device)) {
    device = crypto.randomUUID ? crypto.randomUUID() : fallbackUuid();
    write(DEVICE_KEY, device);
  }
  return device;
}

function fallbackUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

let session = { count: 0, last: 0 };
try {
  const s = JSON.parse(read(SESSION_KEY) || 'null');
  if (s && Number.isFinite(s.count) && Number.isFinite(s.last)) session = s;
} catch (e) {
  // start over
}

let queue = [];
let timer = 0;

// Mark the player as here now. Starts a new session after a long gap.
function touch() {
  if (!ACTIVE) return;
  const now = Date.now();
  const fresh = now - session.last > GAP_MS;
  if (fresh) session.count += 1;
  session.last = now;
  write(SESSION_KEY, JSON.stringify(session));
  if (fresh) push('visit');
}

function push(name, n, detail) {
  if (!SEND) return;
  const e = { name };
  if (Number.isFinite(n)) e.n = Math.round(n);
  if (detail) e.detail = detail;
  queue.push(e);
  if (queue.length >= BATCH) flush();
  else if (!timer) timer = setTimeout(flush, WAIT_MS);
}

// Send what's waiting. `beacon`: the page is going away, so use sendBeacon.
function flush(beacon = false) {
  clearTimeout(timer);
  timer = 0;
  while (queue.length) {
    const body = JSON.stringify({ device: deviceId(), events: queue.splice(0, MAX_PER_REQUEST) });
    let sent = false;
    if (beacon && navigator.sendBeacon) {
      try {
        sent = navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      } catch (e) {
        sent = false;
      }
    }
    if (!sent) {
      fetch(ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true,
      }).catch(() => {});
    }
  }
}

// Count one event. `n`: a small number such as a score. `detail`: a short label.
export function track(name, n, detail) {
  if (!ACTIVE) return;
  touch();
  push(name, n, detail);
}

export const sessions = {
  // Sessions on this phone so far, counting this one.
  get count() {
    return session.count;
  },
};

if (ACTIVE) {
  deviceId(); // made on the first visit
  touch();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      touch();
      flush(true);
    } else {
      touch();
    }
  });
  window.addEventListener('pagehide', () => flush(true));
  // Keep "last seen" fresh while the game sits open, so a long stay is one session.
  setInterval(() => { if (!document.hidden) touch(); }, 60 * 1000);
}
