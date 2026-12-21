// Tricky obstacles after 20 Bites (Phase 2.4, docs/PHASE2_PLAN.md):
//
//   line   the swaying clothes line: the gap drifts up or down, then settles
//   net    a mosquito net filling the column, with one torn hole
//   bat    an electric mosquito bat that sweeps across the gap's exit
//   gecko  an agama on the bottom obstacle whose tongue shoots up across the gap
//   spray  Oga's hand sprays insecticide between two pairs (not deadly: dizzy)
//
// Fairness (the plan's rules, all enforced here or in src/obstacles.js):
//   - Never in Small small or a guided flight, never during NEPA (NEPA also
//     waits until Amos is past every tricky pair), never two in a row: at
//     least COOLDOWN ordinary pairs follow each one, so at most one pair in four.
//   - A tricky pair's gap is at least MIN_GAP. While a round's first pair of
//     each kind is on its way, speed and gaps hold at the 20-Bite level.
//   - Every timed hazard warns, on screen, at least WARN_S before it can hurt,
//     and no swat starts while Amos is passing one.
//   - Amos can't slow down, so a hazard that filled the whole gap at a random
//     moment would kill by luck. Each timed hazard is timed against when Amos
//     reaches it instead, so reading its warning always leaves a way through:
//     under the bat's sweep (fly low), above the gecko's tongue as it pulls
//     back (fly high), above the spray cloud. If there isn't time to warn
//     first (very high speeds), it strikes only once he's past.
//   - Hitboxes are never bigger than what's drawn. D shows them all.
//
// Everything that decides where and when comes from the room's own "tricky"
// stream (src/rng.js) and the fixed game step, so seeded rooms match.

import { CONFIG } from './config.js';
import { ASSETS, drawArt } from './sprites.js';
import { topRange } from './course.js';

const W = CONFIG.WIDTH;
const FLOOR = CONFIG.FLOOR_Y;
const OW = CONFIG.OBSTACLE_WIDTH;
const DEG = Math.PI / 180;

const FLAGS = { line: 'TRICKY_LINE', net: 'TRICKY_NET', bat: 'TRICKY_BAT', gecko: 'TRICKY_GECKO', spray: 'TRICKY_SPRAY' };
export function kindOn(kind) {
  return !!CONFIG[FLAGS[kind]];
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function ease(u) {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
}

// Amos's body (his hitbox) is fixed in x.
export function amosSpan() {
  const a = ASSETS.mosquito;
  const hb = a.hitboxes[0];
  const left = CONFIG.MOSQUITO_X - a.drawW / 2 + hb.x;
  return { left, right: left + hb.w, mid: left + hb.w / 2 };
}

// ---------------------------------------------------------------------------
// Which pairs are tricky

export class Tricky {
  constructor() {
    this.reset();
  }

  // rand: the room's tricky stream (seeded rooms), else Math.random.
  reset(rand = () => Math.random()) {
    this.rand = rand;
    this.since = Infinity; // ordinary pairs since the last tricky one
    this.met = new Set();  // kinds met this round: the first of each is its introduction
    this.last = null;
    this.force = null;     // debug keys 1-5: this kind next
  }

  // The next pair: { kind, intro } or null. level: the score this pair will
  // be reached at (gaps cleared before it, in a seeded room). allowed: the
  // course has tricky obstacles and NEPA is quiet.
  choose(level, allowed) {
    const T = CONFIG.TRICKY;
    if (this.force) {
      const k = this.force;
      this.force = null;
      return this.take(k);
    }
    if (!allowed || this.since < T.COOLDOWN) { this.since += 1; return null; }
    const open = T.ORDER.filter((k) => kindOn(k) && level >= T.FROM[k]);
    if (!open.length || this.rand() >= T.CHANCE) { this.since += 1; return null; }
    // Introduce them one at a time, in order; then any of them, not the same twice running.
    const fresh = open.filter((k) => !this.met.has(k));
    let k = fresh[0];
    if (!k) {
      const pool = open.length > 1 ? open.filter((x) => x !== this.last) : open;
      k = pool[Math.floor(this.rand() * pool.length)];
    }
    return this.take(k);
  }

  take(kind) {
    const intro = !this.met.has(kind);
    this.met.add(kind);
    this.since = 0;
    this.last = kind;
    return { kind, intro };
  }
}

// ---------------------------------------------------------------------------
// Setting a pair up, at spawn

export function setup(p, prev, rand, spacing) {
  const T = CONFIG.TRICKY;
  p.base = p.gapTop;              // the planned (settled) top
  p.gap = p.gapBottom - p.gapTop;
  p.t = 0;                        // time since it came into view
  p.seen = false;
  p.phase = 'rest';
  switch (p.kind) {
    case 'line': {
      // Drift whichever way there's room for, up to DRIFT px.
      const [lo, hi] = topRange(p.gap);
      const room = (s) => (s < 0 ? p.base - lo : hi - p.base);
      let s = rand() < 0.5 ? -1 : 1;
      if (room(s) < T.LINE.DRIFT && room(-s) > room(s)) s = -s;
      p.drift = s * Math.max(0, Math.min(T.LINE.DRIFT, room(s)));
      break;
    }
    case 'bat':
      p.jitter = (rand() * 2 - 1) * T.BAT.JITTER_S;
      break;
    case 'gecko':
      p.clear = T.GECKO.CLEAR[0] + rand() * (T.GECKO.CLEAR[1] - T.GECKO.CLEAR[0]);
      break;
    case 'spray': {
      // In the open space before this pair, below both gaps: the cloud fills
      // the bottom of the way through and the hand stays under it.
      const low = Math.min(prev ? prev.gapBottom : p.gapBottom, p.gapBottom);
      p.nozzleY = low + T.SPRAY.BELOW;
      p.handDX = -spacing / 2 - ASSETS.spray_hand.drawW / 2; // hand's left edge, from the pair's x
      p.cloud = null;
      p.voiced = false; // "Who spray this one?" once per cloud
      break;
    }
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Geometry

function batPivot(p) {
  const B = CONFIG.TRICKY.BAT;
  return { x: p.x + OW + B.PIVOT_DX, y: p.gapTop + B.PIVOT_DY };
}

function geckoBox(p) {
  const G = CONFIG.TRICKY.GECKO;
  const a = ASSETS.gecko_rest;
  const x = p.x + G.EDGE_DX - G.FEET_X;
  const y = p.gapBottom + G.DY;
  return { x, y, w: a.drawW, h: a.drawH, mouthX: x + G.MOUTH.x, mouthY: y + G.MOUTH.y };
}

function handX(p) {
  return p.x + p.handDX;
}

function nozzleX(p) {
  return handX(p) + CONFIG.TRICKY.SPRAY.NOZZLE.x;
}

// Where a tricky pair's art starts and ends, left to right.
export function extent(p) {
  const B = CONFIG.TRICKY.BAT;
  switch (p.kind) {
    case 'bat': return { left: p.x, right: batPivot(p).x + B.HEAD.cx + 40 };
    case 'gecko': return { left: geckoBox(p).x, right: p.x + OW };
    case 'spray': return { left: handX(p), right: p.x + OW }; // seen when the hand's edge comes on screen
    default: return { left: p.x, right: p.x + OW };
  }
}

// Where it can hurt, left to right (for holding swats and NEPA off).
function danger(p) {
  const B = CONFIG.TRICKY.BAT;
  switch (p.kind) {
    case 'bat': return { left: p.x, right: batPivot(p).x + B.HEAD.cx + B.HEAD.rx };
    case 'gecko': return { left: geckoBox(p).mouthX - 4, right: p.x + OW };
    case 'spray': return { left: Math.min(handX(p), nozzleX(p) - ASSETS.spray_cloud.drawW / 2), right: p.x + OW };
    default: return { left: p.x, right: p.x + OW };
  }
}

// The x that must come on screen before the obstacle counts as seen: its
// warning only starts once the part that warns is visible.
function showsAt(p) {
  switch (p.kind) {
    case 'bat': return batPivot(p).x;        // the resting racket, around its pivot
    case 'gecko': return geckoBox(p).mouthX; // its head
    case 'spray': return handX(p) + 12;      // the hand's edge
    default: return p.x + 10;
  }
}

// Amos hasn't got past it yet.
export function pending(p) {
  return !!p.kind && danger(p).right > amosSpan().left;
}

// Amos is passing it, or will be within `ahead` px.
export function near(p, ahead) {
  if (!p.kind) return false;
  const d = danger(p);
  const a = amosSpan();
  return d.left < a.right + ahead && d.right > a.left - 10;
}

// ---------------------------------------------------------------------------
// Timing. Each timed hazard plans its cycle when it comes into view, against
// the moment Amos will reach it at the current speed.

function cycleAt(t, first, period) {
  return t < first ? -1 : (t - first) % period;
}

function planBat(p, v) {
  const B = CONFIG.TRICKY.BAT;
  const a = amosSpan();
  const px = batPivot(p).x;
  p.period = B.WARN_S + 2 * B.SWEEP_S + B.REST_S;
  // Lowest point as Amos passes just right of the pivot: the top of the gap's
  // exit is swept, the bottom stays clear. The racket never reaches below
  // that, whatever the moment, so flying low is always safe; at high speeds
  // there isn't time to warn first, and it sweeps a little later.
  const warn = (px + 25 - a.mid) / v + p.jitter - B.SWEEP_S - B.WARN_S;
  p.first = Math.max(0, warn);
}

function planGecko(p, v) {
  const G = CONFIG.TRICKY.GECKO;
  const a = amosSpan();
  const tx = geckoBox(p).mouthX;
  const nods = 4 * G.NOD_S;
  p.period = nods + G.EXTEND_S + G.HOLD_S + G.RETRACT_S + G.REST_S;
  // As Amos reaches the tongue it's pulling back: the top `clear` share of
  // the gap is already free.
  let strike = (tx - G.TONGUE_W / 2 - a.right) / v - (G.EXTEND_S + G.HOLD_S + p.clear * G.RETRACT_S);
  if (strike - nods < 0) {
    // No time for the nods first: strike just after he's past (a near miss).
    const clear = (tx + G.TONGUE_W / 2 - a.left) / v + 0.05;
    strike = Math.max(nods, clear);
  }
  p.first = strike - nods;
  p.near = strike > (tx - G.TONGUE_W / 2 - a.right) / v; // it can't reach him: for the tests
}

function batState(p) {
  const B = CONFIG.TRICKY.BAT;
  const u = cycleAt(p.t, p.first, p.period);
  if (u < 0 || u >= B.WARN_S + 2 * B.SWEEP_S) return { phase: 'rest', ang: B.REST_DEG, zap: false };
  if (u < B.WARN_S) {
    const zap = Math.floor(u * B.FLICKER_HZ * 2) % 2 === 1;
    return { phase: 'warn', ang: B.REST_DEG + Math.sin(u * 70) * 1.5, zap };
  }
  if (u < B.WARN_S + B.SWEEP_S) {
    return { phase: 'down', ang: B.REST_DEG + (B.DOWN_DEG - B.REST_DEG) * ease((u - B.WARN_S) / B.SWEEP_S), zap: true };
  }
  return { phase: 'up', ang: B.DOWN_DEG + (B.REST_DEG - B.DOWN_DEG) * ease((u - B.WARN_S - B.SWEEP_S) / B.SWEEP_S), zap: true };
}

function geckoState(p) {
  const G = CONFIG.TRICKY.GECKO;
  const nods = 4 * G.NOD_S;
  const u = cycleAt(p.t, p.first, p.period);
  const full = geckoBox(p).mouthY - p.gapTop;
  if (u < 0) return { phase: 'rest', frame: 'gecko_rest', len: 0, full };
  if (u < nods) {
    const i = Math.floor(u / G.NOD_S);
    return { phase: 'warn', frame: i % 2 ? 'gecko_raised' : 'gecko_rest', len: 0, full, nod: i };
  }
  let s = u - nods;
  if (s < G.EXTEND_S) return { phase: 'out', frame: 'gecko_open', len: full * (s / G.EXTEND_S), full };
  s -= G.EXTEND_S;
  if (s < G.HOLD_S) return { phase: 'out', frame: 'gecko_open', len: full, full };
  s -= G.HOLD_S;
  if (s < G.RETRACT_S) return { phase: 'out', frame: 'gecko_open', len: full * (1 - s / G.RETRACT_S), full };
  return { phase: 'rest', frame: 'gecko_rest', len: 0, full };
}

function sprayState(p) {
  const S = CONFIG.TRICKY.SPRAY;
  const finalTop = p.nozzleY - S.NOZZLE.y;
  const top = FLOOR + 4 + (finalTop - FLOOR - 4) * ease(p.t / S.RISE_S);
  const c = p.t - S.RISE_S;
  let cloud = null;
  if (c >= 0 && c < S.GROW_S + S.DRIFT_S + S.FADE_S) {
    const s = 0.35 + 0.65 * ease(c / S.GROW_S);
    const alpha = c < S.GROW_S + S.DRIFT_S ? 1 : 1 - (c - S.GROW_S - S.DRIFT_S) / S.FADE_S;
    const w = ASSETS.spray_cloud.drawW * s;
    const h = ASSETS.spray_cloud.drawH * s;
    const bottom = p.nozzleY - 2 - S.UP_PX_S * c;
    cloud = { x: nozzleX(p) - w / 2, y: bottom - h, w, h, alpha, age: c };
  }
  return { phase: p.t < S.RISE_S ? 'rise' : 'spray', top, cloud };
}

// One game step for a tricky pair: its clock, the swaying gap, and what to
// play. events: where to push { sound } and { seen: kind }.
export function tick(p, dt, speed, events) {
  if (!p.kind) return;
  if (p.kind === 'line') {
    // The gap drifts while the pair crosses the screen and settles SETTLE_S
    // before Amos reaches it, back where it was planned.
    const settleX = amosSpan().right + speed * CONFIG.TRICKY.LINE.SETTLE_S;
    const u = clamp01((p.x - settleX) / (W - settleX));
    p.gapTop = p.base + p.drift * Math.sin(Math.PI * u);
    p.gapBottom = p.gapTop + p.gap;
  }
  if (!p.seen) {
    if (showsAt(p) > W - 6) return;
    p.seen = true;
    if (p.kind === 'bat') planBat(p, speed);
    if (p.kind === 'gecko') planGecko(p, speed);
    events.push({ seen: p.kind });
  } else {
    p.t += dt;
  }
  let st;
  if (p.kind === 'bat') {
    st = batState(p);
    if (st.phase === 'warn' && p.phase !== 'warn') events.push({ sound: 'crackle' });
  } else if (p.kind === 'gecko') {
    st = geckoState(p);
    if (st.nod !== undefined && st.nod % 2 === 1 && p.nod !== st.nod) events.push({ sound: 'nod' });
    p.nod = st.nod;
    if (st.phase === 'out' && p.phase !== 'out') events.push({ sound: 'tongue' });
  } else if (p.kind === 'spray') {
    st = sprayState(p);
    if (p.phase === 'rest') events.push({ sound: 'hiss' });
    if (st.phase === 'spray' && p.phase === 'rise') events.push({ sound: 'hiss' });
    p.cloud = st.cloud;
  }
  if (st) p.phase = st.phase;
}

// ---------------------------------------------------------------------------
// Hitboxes

// Extra boxes for a tricky pair, tagged like obstacles' boxes: the gecko's
// tongue while it's out, the spray hand and can.
export function boxes(p) {
  const out = [];
  if (p.kind === 'gecko' && p.seen) {
    const st = geckoState(p);
    if (st.len > 0) {
      const g = geckoBox(p);
      const w = CONFIG.TRICKY.GECKO.TONGUE_W;
      out.push({ x: g.mouthX - w / 2, y: g.mouthY - st.len, w, h: st.len, key: 'gecko' });
    }
  }
  if (p.kind === 'spray' && p.seen) {
    const top = sprayState(p).top;
    const x = handX(p);
    for (const b of [{ x: x + 8, y: top + 62, w: 30, h: 60 }, { x: x + 16, y: top + 122, w: 16, h: FLOOR - top - 122 }]) {
      const h = Math.min(b.h, FLOOR - b.y);
      if (h > 0) out.push({ ...b, h, key: 'spray' });
    }
  }
  return out;
}

// The net's two solid parts: above the gap's top and below its bottom, inset.
export function netBoxes(p) {
  const N = CONFIG.TRICKY.NET;
  const x = p.x + (OW - N.W) / 2 + N.INSET_X;
  const w = N.W - 2 * N.INSET_X;
  return [
    { x, y: 0, w, h: p.gapTop, key: 'net', top: true },
    { x, y: p.gapBottom, w, h: FLOOR - p.gapBottom, key: 'net' },
  ];
}

// The bat's racket head while it sweeps: an ellipse { cx, cy, rx, ry, ang } or null.
export function batHead(p, any = false) {
  if (p.kind !== 'bat' || !p.seen) return null;
  const st = batState(p);
  if (!any && st.phase !== 'down' && st.phase !== 'up') return null;
  const H = CONFIG.TRICKY.BAT.HEAD;
  const pv = batPivot(p);
  const a = st.ang * DEG;
  const base = Math.atan2(H.cy, H.cx);
  const r = Math.hypot(H.cx, H.cy);
  return { cx: pv.x + Math.cos(a + base) * r, cy: pv.y + Math.sin(a + base) * r, rx: H.rx, ry: H.ry, ang: a + base, live: st.phase === 'down' || st.phase === 'up' };
}

// The spray cloud as an ellipse, while it can make Amos dizzy.
export function cloudShape(p) {
  const c = p.kind === 'spray' ? p.cloud : null;
  if (!c || c.alpha < 0.5 || c.age < 0.05) return null;
  const S = CONFIG.TRICKY.SPRAY;
  return { cx: c.x + c.w / 2, cy: c.y + c.h / 2, rx: c.w * S.CLOUD.rx, ry: c.h * S.CLOUD.ry, ang: 0, live: true };
}

// Does Amos's box touch the ellipse? Points across the box (never more than
// 5 px apart, smaller than any ellipse here) are tested against it.
export function boxInEllipse(b, e) {
  const nx = Math.max(2, Math.ceil(b.w / 5) + 1);
  const ny = Math.max(2, Math.ceil(b.h / 5) + 1);
  const c = Math.cos(-e.ang);
  const s = Math.sin(-e.ang);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const dx = b.x + (b.w * i) / (nx - 1) - e.cx;
      const dy = b.y + (b.h * j) / (ny - 1) - e.cy;
      const u = (dx * c - dy * s) / e.rx;
      const v = (dx * s + dy * c) / e.ry;
      if (u * u + v * v <= 1) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Drawing

// The net: tiles above the top torn edge to the ceiling, the edges, the two
// side threads stretched across the hole, tiles below the bottom edge to the floor.
export function drawNet(ctx, p, lit) {
  const N = CONFIG.TRICKY.NET;
  const x = p.x + (OW - N.W) / 2;
  const A = ASSETS;
  const topEdgeY = p.gapTop + N.EDGE - A.net_top_edge.drawH;
  const botEdgeY = p.gapBottom - N.EDGE;
  const o = { lit };
  // Tiles overlap by 1 px so no seam shows between them.
  for (let y = topEdgeY - A.net_tile_top.drawH; y > -A.net_tile_top.drawH; y -= A.net_tile_top.drawH - 1) {
    drawArt(ctx, 'net_tile_top', { x, y, w: N.W, h: A.net_tile_top.drawH }, o);
  }
  for (let y = botEdgeY + A.net_bottom_edge.drawH - 1; y < FLOOR; y += A.net_tile_bottom.drawH - 1) {
    drawArt(ctx, 'net_tile_bottom', { x, y, w: N.W, h: A.net_tile_bottom.drawH }, o);
  }
  const bandTop = p.gapTop + N.EDGE;
  if (botEdgeY > bandTop) drawArt(ctx, 'net_band', { x, y: bandTop - 0.5, w: N.W, h: botEdgeY - bandTop + 1 }, o);
  drawArt(ctx, 'net_top_edge', { x, y: topEdgeY, w: N.W, h: A.net_top_edge.drawH }, o);
  drawArt(ctx, 'net_bottom_edge', { x, y: botEdgeY, w: N.W, h: A.net_bottom_edge.drawH }, o);
}

// The bat, gecko and spray hand, in front of their pair.
export function drawHazard(ctx, p, lit) {
  const o = { lit };
  if (p.kind === 'bat') {
    const st = p.seen ? batState(p) : { ang: CONFIG.TRICKY.BAT.REST_DEG, zap: false };
    const pv = batPivot(p);
    const a = ASSETS.bat_idle;
    ctx.save();
    ctx.translate(pv.x, pv.y);
    ctx.rotate(st.ang * DEG);
    // The handle's end (0, 104 in the image) is the pivot.
    drawArt(ctx, st.zap ? 'bat_zap' : 'bat_idle', { x: 0, y: -52, w: a.drawW, h: a.drawH }, o);
    ctx.restore();
  } else if (p.kind === 'gecko') {
    const st = p.seen ? geckoState(p) : { frame: 'gecko_rest', len: 0 };
    const g = geckoBox(p);
    if (st.len > 0) drawTongue(ctx, g.mouthX, g.mouthY, st.len);
    drawArt(ctx, st.frame, { x: g.x, y: g.y, w: g.w, h: g.h }, o);
  } else if (p.kind === 'spray' && p.seen) {
    const a = ASSETS.spray_hand;
    const top = sprayState(p).top;
    if (top < FLOOR) {
      // Oga's forearm reaches on down to the floor: the image's last rows, stretched.
      const end = top + a.drawH - 1;
      if (end < FLOOR) drawArt(ctx, 'spray_hand', { x: handX(p), y: end, w: a.drawW, h: FLOOR - end }, { lit, src: { y: a.frameH - 6, h: 4 } });
      drawArt(ctx, 'spray_hand', { x: handX(p), y: top, w: a.drawW, h: a.drawH }, o);
    }
  }
}

// Pink, 4 px wide, dark outline, round sticky tip.
function drawTongue(ctx, x, y0, len) {
  const G = CONFIG.TRICKY.GECKO;
  const y1 = y0 - len;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = G.OUTLINE;
  ctx.lineWidth = G.TONGUE_W + 3;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1 + G.TIP_R);
  ctx.stroke();
  ctx.fillStyle = G.OUTLINE;
  ctx.beginPath();
  ctx.arc(x, y1 + G.TIP_R, G.TIP_R + 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = G.TONGUE;
  ctx.lineWidth = G.TONGUE_W;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1 + G.TIP_R);
  ctx.stroke();
  ctx.fillStyle = G.TONGUE;
  ctx.beginPath();
  ctx.arc(x, y1 + G.TIP_R, G.TIP_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The spray cloud, over Amos.
export function drawCloud(ctx, p, lit) {
  const c = p.kind === 'spray' ? p.cloud : null;
  if (!c) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, c.alpha) * 0.92;
  drawArt(ctx, 'spray_cloud', { x: c.x, y: c.y, w: c.w, h: c.h }, { lit });
  ctx.restore();
}

// D: the bat's head and the cloud as ellipses (solid while they can act).
export function drawShapes(ctx, p) {
  const shapes = [];
  const head = batHead(p, true);
  if (head) shapes.push([head, '#ff2d55']);
  const cloud = p.kind === 'spray' && p.cloud ? cloudShape(p) : null;
  if (cloud) shapes.push([cloud, '#7dff6b']);
  for (const [e, color] of shapes) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    if (!e.live) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(e.cx, e.cy, e.rx, e.ry, e.ang, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
