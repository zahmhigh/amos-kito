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

  const range = `${dayLabel(from)} to ${dayLabel(today)}`;
  const subject = `Amos Kito weekly: ${cur.visitors} visitors, ${cur.rounds} rounds (${dayLabel(from)} - ${dayLabel(today)})`;
  const data = { range, cur, prev, days, top, boardSize: boardSize.results[0]?.n || 0, rej, day1 };
  return { subject, text: toText(data), html: toHtml(data), data };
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

function toText({ range, cur, prev, days, top, boardSize, rej, day1 }) {
  const lines = [`Amos Kito weekly report, ${range} (Lagos time)`, ''];
  lines.push('This week vs the week before');
  for (const [label, k] of ROWS) lines.push(`  ${label}: ${cur[k]} (was ${prev[k]}, ${change(cur[k], prev[k])})`);
  lines.push(`  Rounds per visitor: ${ratio(cur.rounds, cur.visitors)} (was ${ratio(prev.rounds, prev.visitors)})`);
  lines.push(`  Shares per 100 rounds: ${ratio(100 * cur.shares, cur.roundsEnded)}`);
  lines.push(`  Deaths by swat: ${cur.roundsEnded ? Math.round((100 * cur.swatDeaths) / cur.roundsEnded) : '-'}%`);
  lines.push(`  Came back the next day: ${day1 === null ? '-' : `${day1}%`}`);
  lines.push('', 'By day');
  for (const d of days) lines.push(`  ${d.date}: ${d.visitors} visitors (${d.newVisitors} new), ${d.sessions} sessions, ${d.rounds} rounds, ${d.shares} shares`);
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

function toHtml({ range, cur, prev, days, top, boardSize, rej, day1 }) {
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
