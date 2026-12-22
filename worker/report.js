// Weekly stats email, sent by the Worker's cron trigger (see wrangler.jsonc):
// Fridays 19:00 UTC, which is 20:00 in Lagos. Covers the last 7 Lagos days
// (Saturday to Friday, today up to the send time), compared with the 7 before.
//
// Sent with Cloudflare Email Routing's send_email binding, so it can only go to
// a verified destination address on the account.

import { EmailMessage } from 'cloudflare:email';

const LAGOS_OFFSET_MS = 3600 * 1000;
const DAY_MS = 86400 * 1000;

export async function sendWeeklyReport(env, now = Date.now()) {
  const report = await buildReport(env, now);
  const from = env.REPORT_FROM || 'reports@amoskito.app';
  const to = env.REPORT_TO;
  const raw = mime({ from, to, subject: report.subject, text: report.text, html: report.html, now });
  await env.REPORT_MAIL.send(new EmailMessage(from, to, raw));
  return report;
}

// ---- Numbers ----

async function weekTotals(db, fromDay, toDay) {
  const fromMs = fromDay * DAY_MS - LAGOS_OFFSET_MS;
  const toMs = (toDay + 1) * DAY_MS - LAGOS_OFFSET_MS;
  const [ev, fresh, players] = await db.batch([
    db.prepare(
      `SELECT COUNT(DISTINCT device_id) AS visitors,
              SUM(name = 'visit') AS sessions,
              SUM(name = 'round_start') AS rounds,
              SUM(name = 'share_tap') AS share_taps,
              SUM(name = 'share_done') AS shares,
              SUM(name = 'name_saved') AS names_saved,
              SUM(name = 'new_best') AS new_bests,
              SUM(name = 'app_installed') AS installs,
              SUM(name = 'swat_death') AS swat_deaths,
              SUM(name = 'round_end') AS rounds_ended
       FROM events WHERE day BETWEEN ? AND ?`,
    ).bind(fromDay, toDay),
    db.prepare('SELECT COUNT(*) AS n FROM devices WHERE first_day BETWEEN ? AND ?').bind(fromDay, toDay),
    db.prepare('SELECT COUNT(*) AS n FROM players WHERE created_at >= ? AND created_at < ?').bind(fromMs, toMs),
  ]);
  const t = ev.results[0] || {};
  const n = (v) => Number(v) || 0;
  return {
    visitors: n(t.visitors),
    newVisitors: n(fresh.results[0]?.n),
    sessions: n(t.sessions),
    rounds: n(t.rounds),
    roundsEnded: n(t.rounds_ended),
    shareTaps: n(t.share_taps),
    shares: n(t.shares),
    namesSaved: n(t.names_saved),
    newPlayers: n(players.results[0]?.n),
    newBests: n(t.new_bests),
    installs: n(t.installs),
    swatDeaths: n(t.swat_deaths),
  };
}

export async function buildReport(env, now = Date.now()) {
  const db = env.DB;
  const today = Math.floor((now + LAGOS_OFFSET_MS) / DAY_MS);
  const from = today - 6;
  const monday = today - ((today + 3) % 7); // 1970-01-01 was a Thursday

  const [cur, prev] = [await weekTotals(db, from, today), await weekTotals(db, from - 7, today - 7)];

  const [daily, board, boardSize, rejections, returns] = await db.batch([
    db.prepare(
      `SELECT e.day,
              COUNT(DISTINCT e.device_id) AS visitors,
              COUNT(DISTINCT CASE WHEN d.first_day = e.day THEN e.device_id END) AS new_visitors,
              SUM(e.name = 'visit') AS sessions,
              SUM(e.name = 'round_start') AS rounds,
              SUM(e.name = 'share_done') AS shares
       FROM events e JOIN devices d ON d.id = e.device_id
       WHERE e.day BETWEEN ? AND ? GROUP BY e.day ORDER BY e.day`,
    ).bind(from, today),
    db.prepare(
      `SELECT p.name, b.score FROM bests b JOIN players p ON p.id = b.player_id
       WHERE b.period = ? ORDER BY b.score DESC, b.at ASC LIMIT 10`,
    ).bind(`w${monday}`),
    db.prepare('SELECT COUNT(*) AS n FROM bests WHERE period = ?').bind(`w${monday}`),
    db.prepare(
      `SELECT reason, COUNT(*) AS n FROM rejections
       WHERE at >= ? GROUP BY reason ORDER BY n DESC`,
    ).bind(from * DAY_MS - LAGOS_OFFSET_MS),
    // Day-1 return for devices first seen in the window (today's can't have returned yet).
    db.prepare(
      `SELECT COUNT(*) AS n,
              SUM(EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.day = d.first_day + 1)) AS back
       FROM devices d WHERE d.first_day BETWEEN ? AND ?`,
    ).bind(from - 1, today - 1),
  ]);

  const days = daily.results.map((r) => ({
    date: dayLabel(r.day),
    visitors: Number(r.visitors) || 0,
    newVisitors: Number(r.new_visitors) || 0,
    sessions: Number(r.sessions) || 0,
    rounds: Number(r.rounds) || 0,
    shares: Number(r.shares) || 0,
  }));
  const top = board.results.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score }));
  const rej = rejections.results.map((r) => ({ reason: r.reason, n: r.n }));
  const ret = returns.results[0] || {};
  const day1 = ret.n ? Math.round((1000 * (Number(ret.back) || 0)) / ret.n) / 10 : null;

  // Phase 2 numbers: if any of them fails, the rest of the report still goes out.
  let p2 = null;
  try {
    p2 = await phase2(db, from, today);
  } catch (e) {
    console.error('Phase 2 section failed', e);
  }

  const range = `${dayLabel(from)} to ${dayLabel(today)}`;
  const subject = `Amos Kito weekly: ${cur.visitors} visitors, ${cur.rounds} rounds (${dayLabel(from)} - ${dayLabel(today)})`;
  const data = { range, cur, prev, days, top, boardSize: boardSize.results[0]?.n || 0, rej, day1, p2 };
  return { subject, text: toText(data), html: toHtml(data), data };
}

// ---- Phase 2 (docs/PHASE2_PLAN.md, "How we measure success") ----
//
// Uses the mode, gaps, cause and first_session columns from
// migrations/0004_event_details.sql. Each rate is { n, of }: n out of `of`.
// A "normal round" is mode 'classic'. Cohorts that need time to judge
// (return, recovery) only include devices that have had that time.

const PHASE2_EVENTS = [
  'tutorial_step', 'learner_on', 'learner_graduated', 'dodge_reward', 'daily_start', 'daily_end',
  'daily_share', 'mission_done', 'cosmetic_unlocked', 'cosmetic_worn', 'mood',
  'reminder_on', 'reminder_off', 'reminder_opened',
];

async function phase2Rates(db, a, b) {
  const [act, ret, rec, past] = await db.batch([
    // First-session activation and second round, for devices first seen in [a, b]
    // that started a flight in their first session.
    db.prepare(
      `WITH s AS (
         SELECT
           EXISTS (SELECT 1 FROM events e WHERE e.device_id = d.id AND e.name = 'round_end'
                   AND e.first_session = 1 AND e.mode = 'classic' AND e.gaps >= 3) AS act,
           (SELECT COUNT(*) FROM events e WHERE e.device_id = d.id AND e.name = 'round_start'
                   AND e.first_session = 1) AS rounds
         FROM devices d WHERE d.first_day BETWEEN ? AND ?)
       SELECT SUM(rounds >= 1) AS played, SUM(act AND rounds >= 1) AS activated, SUM(rounds >= 2) AS second
       FROM s`,
    ).bind(a, b),
    // Day-1 return by rounds: first round on [a-1, b-1], another round the next day.
    db.prepare(
      `WITH p AS (SELECT device_id, MIN(day) AS fday FROM events WHERE name = 'round_start' GROUP BY device_id)
       SELECT COUNT(*) AS players,
              SUM(EXISTS (SELECT 1 FROM events e WHERE e.device_id = p.device_id
                          AND e.name = 'round_start' AND e.day = p.fday + 1)) AS back
       FROM p WHERE fday BETWEEN ? AND ?`,
    ).bind(a - 1, b - 1),
    // Beginner recovery: first round (on the device's first day) scored under 3, on
    // [a-7, b-7]; recovered if a normal round cleared 3 gaps within 7 days, by the 3rd session.
    db.prepare(
      `WITH f AS (SELECT device_id, MIN(id) AS fid FROM events WHERE name = 'round_end' GROUP BY device_id),
       bg AS (SELECT e.device_id, e.day AS fday FROM f JOIN events e ON e.id = f.fid
              JOIN devices d ON d.id = e.device_id AND d.first_day = e.day
              WHERE e.n < 3 AND e.mode IS NOT NULL AND e.day BETWEEN ? AND ?)
       SELECT COUNT(*) AS beginners,
              SUM(EXISTS (SELECT 1 FROM events x WHERE x.device_id = bg.device_id AND x.name = 'round_end'
                          AND x.mode = 'classic' AND x.gaps >= 3 AND x.day <= bg.fday + 7
                          AND (SELECT COUNT(*) FROM events v WHERE v.device_id = bg.device_id
                               AND v.name = 'visit' AND v.id <= x.id) <= 3)) AS recovered
       FROM bg`,
    ).bind(a - 7, b - 7),
    // Past 20: normal rounds that reached 20 Bites, and of those, 25.
    db.prepare(
      `SELECT SUM(n >= 20) AS r20, SUM(n >= 25) AS r25 FROM events
       WHERE name = 'round_end' AND mode = 'classic' AND day BETWEEN ? AND ?`,
    ).bind(a, b),
  ]);
  const one = (r) => r.results[0] || {};
  const rate = (n, of) => ({ n: Number(n) || 0, of: Number(of) || 0 });
  const A = one(act), R = one(ret), B = one(rec), P = one(past);
  return {
    activation: rate(A.activated, A.played),
    secondRound: rate(A.second, A.played),
    day1Rounds: rate(R.back, R.players),
    recovery: rate(B.recovered, B.beginners),
    past20: rate(P.r25, P.r20),
  };
}

async function phase2(db, from, today) {
  const monday = today - ((today + 3) % 7);
  const [cur, prev] = [await phase2Rates(db, from, today), await phase2Rates(db, from - 7, today - 7)];
  const marks = PHASE2_EVENTS.map(() => '?').join(', ');
  const [modes, causes, gaps, habit, features] = await db.batch([
    db.prepare(
      `SELECT COALESCE(mode, 'unknown') AS mode, COUNT(*) AS n FROM events
       WHERE name = 'round_start' AND day BETWEEN ? AND ? GROUP BY 1 ORDER BY n DESC`,
    ).bind(from, today),
    db.prepare(
      `SELECT COALESCE(cause, 'unknown') AS cause, COUNT(*) AS n FROM events
       WHERE name = 'round_end' AND day BETWEEN ? AND ? GROUP BY 1 ORDER BY n DESC`,
    ).bind(from, today),
    // Average gaps cleared in normal rounds: everyone, and first-session rounds.
    db.prepare(
      `SELECT ROUND(AVG(gaps), 1) AS all_avg, ROUND(AVG(CASE WHEN first_session = 1 THEN gaps END), 1) AS first_avg,
              SUM(first_session = 1) AS first_rounds
       FROM events WHERE name = 'round_end' AND mode = 'classic' AND gaps IS NOT NULL AND day BETWEEN ? AND ?`,
    ).bind(from, today),
    // Weekly habit: last Monday-Sunday's players, and how many have played on 3+ days this week so far.
    db.prepare(
      `WITH p AS (SELECT DISTINCT device_id, day FROM events WHERE name = 'round_start' AND day BETWEEN ? AND ?),
       last AS (SELECT DISTINCT device_id FROM p WHERE day < ?),
       now AS (SELECT device_id, COUNT(*) AS days FROM p WHERE day >= ? GROUP BY device_id)
       SELECT COUNT(*) AS players, SUM(COALESCE(now.days, 0) >= 3) AS habit
       FROM last LEFT JOIN now ON now.device_id = last.device_id`,
    ).bind(monday - 7, today, monday, monday),
    db.prepare(
      `SELECT name, COALESCE(detail, '') AS detail, COUNT(*) AS n, COUNT(DISTINCT device_id) AS devices
       FROM events WHERE name IN (${marks}) AND day BETWEEN ? AND ?
       GROUP BY name, detail ORDER BY name, n DESC`,
    ).bind(...PHASE2_EVENTS, from, today),
  ]);
  const g = gaps.results[0] || {};
  const h = habit.results[0] || {};
  return {
    cur,
    prev,
    modes: modes.results.map((r) => ({ label: r.mode, n: r.n })),
    causes: causes.results.map((r) => ({ label: r.cause, n: r.n })),
    avgGaps: g.all_avg ?? null,
    avgGapsFirst: g.first_avg ?? null,
    firstRounds: Number(g.first_rounds) || 0,
    habit: { n: Number(h.habit) || 0, of: Number(h.players) || 0 },
    habitDays: today - monday + 1,
    features: features.results.map((r) => ({ name: r.name, detail: r.detail, n: r.n, devices: r.devices })),
  };
}

// ---- Formatting ----

function dayLabel(day) {
  const d = new Date(day * DAY_MS);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function change(a, b) {
  if (!b) return a ? 'new' : '-';
  const pct = Math.round(((a - b) / b) * 100);
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

function ratio(a, b, digits = 1) {
  return b ? (a / b).toFixed(digits) : '-';
}

const ROWS = [
  ['Visitors (devices)', 'visitors'],
  ['New visitors', 'newVisitors'],
  ['Sessions', 'sessions'],
  ['Rounds played', 'rounds'],
  ['Shares completed', 'shares'],
  ['Share taps', 'shareTaps'],
  ['Names claimed (new players)', 'newPlayers'],
  ['New personal bests', 'newBests'],
  ['Home screen installs', 'installs'],
];

const MODE_LABELS = { classic: 'normal', guided: 'guided first flight', learner: 'Small small', practice: 'practice', daily: 'Daily Room', chill: 'chill' };
const FEATURE_LABELS = {
  tutorial_step: 'Guided flight steps',
  learner_on: 'Small small turned on',
  learner_graduated: 'Small small graduated',
  dodge_reward: 'Dodge rewards paid',
  daily_start: 'Daily Room started',
  daily_end: 'Daily Room ended',
  daily_share: 'Daily Room shared',
  mission_done: 'Missions done',
  cosmetic_unlocked: 'Cosmetics unlocked',
  cosmetic_worn: 'Cosmetics worn',
  mood: 'Mood answers',
  reminder_on: 'Daily reminder turned on',
  reminder_off: 'Daily reminder turned off',
  reminder_opened: 'Opened from the reminder',
};

function pct({ n, of }) {
  return of ? `${Math.round((1000 * n) / of) / 10}% (${n} of ${of})` : '- (none yet)';
}

// [label, this week, week before or ''] for the Phase 2 rates.
function phase2Rows(p2) {
  const r = (label, k) => [label, pct(p2.cur[k]), pct(p2.prev[k])];
  return [
    r('Cleared 3 gaps in their first session (new players)', 'activation'),
    r('Played a 2nd round in their first session', 'secondRound'),
    r('Played again the next day', 'day1Rounds'),
    r('Beginners who recovered (first round under 3, then 3 gaps within 7 days)', 'recovery'),
    r('Normal rounds past 20 Bites that reached 25', 'past20'),
    [`Last week's players who played on 3+ days this week (${p2.habitDays} days so far)`, pct(p2.habit), ''],
  ];
}

function counts(list, labels = {}) {
  return list.length ? list.map((x) => `${labels[x.label] || x.label} ${x.n}`).join(', ') : 'none';
}

function featureLine(f) {
  return `${FEATURE_LABELS[f.name] || f.name}${f.detail ? ` (${f.detail})` : ''}: ${f.n}, by ${f.devices} device${f.devices === 1 ? '' : 's'}`;
}

function toText({ range, cur, prev, days, top, boardSize, rej, day1, p2 }) {
  const lines = [`Amos Kito weekly report, ${range} (Lagos time)`, ''];
  lines.push('This week vs the week before');
  for (const [label, k] of ROWS) lines.push(`  ${label}: ${cur[k]} (was ${prev[k]}, ${change(cur[k], prev[k])})`);
  lines.push(`  Rounds per visitor: ${ratio(cur.rounds, cur.visitors)} (was ${ratio(prev.rounds, prev.visitors)})`);
  lines.push(`  Shares per 100 rounds: ${ratio(100 * cur.shares, cur.roundsEnded)}`);
  lines.push(`  Deaths by swat: ${cur.roundsEnded ? Math.round((100 * cur.swatDeaths) / cur.roundsEnded) : '-'}%`);
  lines.push(`  Came back the next day: ${day1 === null ? '-' : `${day1}%`}`);
  lines.push('', 'By day');
  for (const d of days) lines.push(`  ${d.date}: ${d.visitors} visitors (${d.newVisitors} new), ${d.sessions} sessions, ${d.rounds} rounds, ${d.shares} shares`);
  lines.push('', 'Phase 2 (this week, then the week before)');
  if (!p2) {
    lines.push("  Couldn't load the Phase 2 numbers this week.");
  } else {
    for (const [label, a, b] of phase2Rows(p2)) lines.push(`  ${label}: ${a}${b ? ` (was ${b})` : ''}`);
    lines.push(`  Average gaps per normal round: ${p2.avgGaps ?? '-'}; in first sessions: ${p2.avgGapsFirst ?? '-'} (${p2.firstRounds} rounds)`);
    lines.push(`  Rounds by mode: ${counts(p2.modes, MODE_LABELS)}`);
    lines.push(`  What ended rounds: ${counts(p2.causes)}`);
    lines.push('  Phase 2 features:');
    if (!p2.features.length) lines.push('    No feature counters yet (their switches are off).');
    for (const f of p2.features) lines.push(`    ${featureLine(f)}`);
  }
  lines.push('', `This week's leaderboard (${boardSize} players, resets Monday)`);
  if (!top.length) lines.push('  No scores yet.');
  for (const t of top) lines.push(`  ${t.rank}. ${t.name}: ${t.score}`);
  lines.push('', 'Refused scores and names');
  if (!rej.length) lines.push('  None.');
  for (const r of rej) lines.push(`  ${r.reason}: ${r.n}`);
  return lines.join('\n');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function toHtml({ range, cur, prev, days, top, boardSize, rej, day1, p2 }) {
  const td = 'padding:6px 10px;border-bottom:1px solid #eee;';
  const tdr = `${td}text-align:right;`;
  const th = 'padding:6px 10px;text-align:left;border-bottom:2px solid #ddd;font-size:12px;color:#666;';
  const thr = `${th}text-align:right;`;
  const table = (head, rows) => `<table style="border-collapse:collapse;width:100%;font-size:14px;margin:0 0 24px">${head}${rows}</table>`;
  const h2 = (t) => `<h2 style="font-size:16px;margin:24px 0 8px">${esc(t)}</h2>`;
  const colour = (a, b) => (!b || a === b ? '#666' : a > b ? '#1a7f37' : '#c62828');

  const summary = table(
    `<tr><th style="${th}"></th><th style="${thr}">This week</th><th style="${thr}">Week before</th><th style="${thr}">Change</th></tr>`,
    ROWS.map(([label, k]) => `<tr><td style="${td}">${label}</td><td style="${tdr}"><b>${cur[k]}</b></td><td style="${tdr}">${prev[k]}</td><td style="${tdr}color:${colour(cur[k], prev[k])}">${change(cur[k], prev[k])}</td></tr>`).join('')
      + `<tr><td style="${td}">Rounds per visitor</td><td style="${tdr}"><b>${ratio(cur.rounds, cur.visitors)}</b></td><td style="${tdr}">${ratio(prev.rounds, prev.visitors)}</td><td style="${tdr}"></td></tr>`
      + `<tr><td style="${td}">Shares per 100 rounds</td><td style="${tdr}"><b>${ratio(100 * cur.shares, cur.roundsEnded)}</b></td><td style="${tdr}">${ratio(100 * prev.shares, prev.roundsEnded)}</td><td style="${tdr}"></td></tr>`
      + `<tr><td style="${td}">Came back the next day</td><td style="${tdr}"><b>${day1 === null ? '-' : `${day1}%`}</b></td><td style="${tdr}"></td><td style="${tdr}"></td></tr>`,
  );

  const byDay = table(
    `<tr><th style="${th}">Day</th><th style="${thr}">Visitors</th><th style="${thr}">New</th><th style="${thr}">Sessions</th><th style="${thr}">Rounds</th><th style="${thr}">Shares</th></tr>`,
    days.length
      ? days.map((d) => `<tr><td style="${td}">${esc(d.date)}</td><td style="${tdr}">${d.visitors}</td><td style="${tdr}">${d.newVisitors}</td><td style="${tdr}">${d.sessions}</td><td style="${tdr}">${d.rounds}</td><td style="${tdr}">${d.shares}</td></tr>`).join('')
      : `<tr><td style="${td}" colspan="6">No visits this week.</td></tr>`,
  );

  const p = (label, value) => `<p style="font-size:14px;margin:0 0 8px"><span style="color:#666">${esc(label)}:</span> ${esc(value)}</p>`;
  const phase2Html = !p2
    ? '<p style="font-size:14px;color:#666">Couldn\'t load the Phase 2 numbers this week.</p>'
    : table(
      `<tr><th style="${th}"></th><th style="${thr}">This week</th><th style="${thr}">Week before</th></tr>`,
      phase2Rows(p2).map(([label, a, b]) => `<tr><td style="${td}">${esc(label)}</td><td style="${tdr}white-space:nowrap"><b>${esc(a)}</b></td><td style="${tdr}white-space:nowrap">${esc(b)}</td></tr>`).join(''),
    )
      + p('Average gaps per normal round', `${p2.avgGaps ?? '-'}; in first sessions ${p2.avgGapsFirst ?? '-'} (${p2.firstRounds} rounds)`)
      + p('Rounds by mode', counts(p2.modes, MODE_LABELS))
      + p('What ended rounds', counts(p2.causes))
      + (p2.features.length
        ? `<p style="font-size:14px;margin:12px 0 4px;color:#666">Phase 2 features:</p><ul style="font-size:14px;margin:0 0 8px;padding-left:20px">${p2.features.map((f) => `<li>${esc(featureLine(f))}</li>`).join('')}</ul>`
        : p('Phase 2 features', 'no feature counters yet (their switches are off)'));

  const board = table(
    `<tr><th style="${th}">#</th><th style="${th}">Name</th><th style="${thr}">Bites</th></tr>`,
    top.length
      ? top.map((t) => `<tr><td style="${td}">${t.rank}</td><td style="${td}">${esc(t.name)}</td><td style="${tdr}">${t.score}</td></tr>`).join('')
      : `<tr><td style="${td}" colspan="3">No scores yet.</td></tr>`,
  );

  const refused = rej.length
    ? table(`<tr><th style="${th}">Reason</th><th style="${thr}">Count</th></tr>`,
      rej.map((r) => `<tr><td style="${td}">${esc(r.reason)}</td><td style="${tdr}">${r.n}</td></tr>`).join(''))
    : '<p style="font-size:14px;color:#666">None.</p>';

  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f6f6">
<div style="max-width:640px;margin:0 auto;background:#fff;padding:24px;border-radius:8px;font-family:Arial,Helvetica,sans-serif;color:#222">
<h1 style="font-size:20px;margin:0 0 4px">Amos Kito weekly report</h1>
<p style="margin:0 0 16px;color:#666;font-size:13px">${esc(range)}, Lagos time</p>
${summary}
${h2('By day')}${byDay}
${h2('Phase 2')}${phase2Html}
${h2(`This week's leaderboard (${boardSize} players, resets Monday)`)}${board}
${h2('Refused scores and names')}${refused}
<p style="font-size:12px;color:#999;margin-top:24px">Sent by the amoskito.app Worker every Friday at 8 PM Lagos time.</p>
</div></body></html>`;
}

// ---- MIME ----

function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/.{76}/g, '$&\r\n');
}

function mime({ from, to, subject, text, html, now }) {
  const boundary = `amos-${crypto.randomUUID()}`;
  const domain = from.split('@')[1] || 'amoskito.app';
  return [
    `From: Amos Kito reports <${from}>`,
    `To: ${to}`,
    `Subject: ${subject.replace(/[^\x20-\x7e]/g, '')}`,
    `Date: ${new Date(now).toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(text),
    `--${boundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}
