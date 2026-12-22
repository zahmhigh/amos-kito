// The daily reminder (DAILY_REMINDERS): "Oga don sleep. Today's room dey
// wait.", once a day around 8 PM Lagos time, and only on days the player
// hasn't flown the Daily Room yet.
//
// Opt-in, and only offered when the game runs from the home screen. It uses
// the browser's own push service: /sw.js (which does nothing else) shows the
// message, and the Worker (worker/reminders.js) keeps the push address the
// browser hands out, with the hashed gameplay key so it can skip players who
// have already flown.
//
// Kept in localStorage (REMINDERS.KEY): the push address, while it's on.

import { CONFIG } from './config.js';
import { playKey } from './daily.js';
import { standalone } from './home.js';
import { track } from './track.js';

const KEY = CONFIG.REMINDERS.KEY;

function saved() {
  try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
}

function save(endpoint) {
  try {
    if (endpoint) localStorage.setItem(KEY, endpoint);
    else localStorage.removeItem(KEY);
  } catch (e) {
    // storage blocked
  }
}

async function api(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-play-key': playKey(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`reminders ${res.status}`);
  return res.status === 204 ? null : res.json();
}

function bytes(b64url) {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const same = (a, b) => !!a && a.byteLength === b.byteLength && new Uint8Array(a).every((v, i) => v === b[i]);

// The browser's push subscription for the Worker's key, made if need be.
async function subscribe() {
  const key = bytes((await api('/api/reminders')).key);
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !same(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

export const reminders = {
  busy: false,

  // Whether to offer it here at all.
  available() {
    return !!CONFIG.DAILY_REMINDERS && !!CONFIG.DAILY_ROOM && standalone()
      && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  },

  get on() { return !!saved() && Notification.permission === 'granted'; },

  // From a tap. Returns 'on', 'denied' (the phone said no) or 'error'.
  async turnOn() {
    // Ask first, while the tap still counts as one (iPhones insist).
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
    try {
      const sub = await subscribe();
      await api('/api/reminders', { endpoint: sub.endpoint, old: saved() || undefined });
      save(sub.endpoint);
      track('reminder_on');
      return 'on';
    } catch (e) {
      return 'error';
    }
  },

  async turnOff() {
    const endpoint = saved();
    save('');
    track('reminder_off');
    // Either one alone stops the reminders.
    await Promise.allSettled([
      api('/api/reminders/off', { endpoint }),
      navigator.serviceWorker.getRegistration('/').then((reg) => reg && reg.pushManager.getSubscription())
        .then((sub) => sub && sub.unsubscribe()),
    ]);
  },

  // At start up: browsers change push addresses now and then, so pass a new one on.
  async refresh() {
    if (!this.available() || !this.on) return;
    try {
      const sub = await subscribe();
      const old = saved();
      if (sub.endpoint === old || !old) return;
      await api('/api/reminders', { endpoint: sub.endpoint, old });
      save(sub.endpoint);
    } catch (e) {
      // offline: next time
    }
  },
};
