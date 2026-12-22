// The daily reminder (src/reminders.js, sw.js): Web Push with no payload, so
// nothing about the player goes through the push service; sw.js has the words.
//
// The cron trigger REMINDER_CRON (wrangler.jsonc) runs every 5 minutes from
// 20:00 to 20:55 Lagos time, each run sending up to PER_RUN. That's 480 phones
// an evening within the free plan's 50 requests a run; raise PER_RUN on a paid plan.

const LAGOS_OFFSET_MS = 3600 * 1000;
const DAY_MS = 86400 * 1000;

export const REMINDER_CRON = '*/5 19 * * *';
const PER_RUN = 40;
const TTL_S = 3 * 3600;     // not delivered by about 11 PM: drop it
const MAX_FAILS = 10;       // failed this many evenings in a row: forget the address
const SUBJECT = 'https://amoskito.app/'; // who is pushing, for the push services

// Only the browsers' own push services: the Worker must never be made to call anywhere else.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,                      // Chrome, Samsung Internet, Opera
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/,           // Safari
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,       // Edge
];

export function goodEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch (e) {
    return false;
  }
}

const b64url = (data) => btoa(String.fromCharCode(...new Uint8Array(data)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = (s) => new TextEncoder().encode(s);

// The Worker's signing key, made on first use.
async function pushKey(env) {
  const get = () => env.DB.prepare('SELECT public_key, private_jwk FROM push_keys WHERE id = 1').first();
  let row = await get();
  if (!row) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64url(await crypto.subtle.exportKey('raw', pair.publicKey));
    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
    await env.DB.prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk, created_at) VALUES (1, ?, ?, ?)')
      .bind(pub, jwk, Date.now()).run();
    row = await get(); // two at once: both use whichever was kept
  }
  return row;
}

export async function reminderKey(env) {
  return (await pushKey(env)).public_key;
}

export async function addReminder(env, { endpoint, old, keyHash }) {
  const stmts = [env.DB.prepare(
    `INSERT INTO reminders (endpoint, key_hash, created_at) VALUES (?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET key_hash = excluded.key_hash, fails = 0`,
  ).bind(endpoint, keyHash, Date.now())];
  if (typeof old === 'string' && old && old !== endpoint) {
    stmts.push(env.DB.prepare('DELETE FROM reminders WHERE endpoint = ?').bind(old));
  }
  await env.DB.batch(stmts);
}

export async function removeReminder(env, endpoint) {
  await env.DB.prepare('DELETE FROM reminders WHERE endpoint = ?').bind(String(endpoint)).run();
}

// The VAPID token (RFC 8292) for one push service.
async function vapidToken(jwk, origin, now) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(jwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64url(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(text(JSON.stringify({ aud: origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${head}.${claims}`));
  return `${head}.${claims}.${b64url(sig)}`;
}

// Send this run's share of tonight's reminders. Returns { sent, gone, failed }.
export async function sendReminders(env, now = Date.now()) {
  const dayNum = Math.floor((now + LAGOS_OFFSET_MS) / DAY_MS);
  const day = new Date(dayNum * DAY_MS).toISOString().slice(0, 10);
  // Marked as sent before sending: a run that dies half way skips someone
  // tonight rather than reminding them twice.
  const { results } = await env.DB.prepare(
    `UPDATE reminders SET last_day = ?1 WHERE endpoint IN (
       SELECT r.endpoint FROM reminders r WHERE r.last_day < ?1
         AND NOT EXISTS (SELECT 1 FROM daily_tries t WHERE t.day = ?2 AND t.key_hash = r.key_hash AND t.state <> 'issued')
       LIMIT ?3) RETURNING endpoint`,
  ).bind(dayNum, day, PER_RUN).all();
  const out = { sent: 0, gone: 0, failed: 0 };
  if (!results.length) return out;

  const { public_key: pub, private_jwk: jwk } = await pushKey(env);
  const tokens = new Map(); // one per push service
  const tokenFor = (origin) => {
    if (!tokens.has(origin)) tokens.set(origin, vapidToken(jwk, origin, now));
    return tokens.get(origin);
  };
  const after = await Promise.all(results.map(async ({ endpoint }) => {
    let status = 0;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          authorization: `vapid t=${await tokenFor(new URL(endpoint).origin)}, k=${pub}`,
          ttl: String(TTL_S),
          urgency: 'normal',
          topic: 'daily-room',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
      });
      status = res.status;
      if (res.body) await res.body.cancel();
    } catch (e) {
      // no answer: counts as a failure
    }
    if (status >= 200 && status < 300) {
      out.sent += 1;
      return env.DB.prepare('UPDATE reminders SET fails = 0 WHERE endpoint = ?').bind(endpoint);
    }
    if (status === 404 || status === 410) { // turned off, or the app was removed
      out.gone += 1;
      return env.DB.prepare('DELETE FROM reminders WHERE endpoint = ?').bind(endpoint);
    }
    out.failed += 1;
    console.warn('reminder not sent', status, new URL(endpoint).hostname);
    return env.DB.prepare('UPDATE reminders SET fails = fails + 1 WHERE endpoint = ?').bind(endpoint);
  }));
  after.push(env.DB.prepare('DELETE FROM reminders WHERE fails >= ?').bind(MAX_FAILS));
  await env.DB.batch(after);
  return out;
}
