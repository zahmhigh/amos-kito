// Phase 2.5: the Face-me-I-face-you corridor (ROOM_CORRIDOR, README "Phase 2.5").
//
// Loaded only when a player picks the room (game.js imports it then), with
// its art. Everything not here plays as in the bedroom: physics, gaps, the
// noise meter and swat, NEPA, the lantern, the bulb and the fan. The room has
// no window: no moonlight and no dawn.
//
// Its signature event, "Landlord don come!", runs on its own timer. When it's
// due (and NEPA and the swat are quiet), no more pairs are made; once the last
// one is cleared and the scroll has eased to 180 px/s or less, three knocks,
// then the voice line and the banner. Once the line is over, five doors
// scroll in, 200 px apart. Each enters open.
// Most slam shut (open, half-shut for 0.08 s, shut) at least 0.8 s before
// Amos reaches them; one or two (never the first, never two in a row) stay
// open, rattling and creaking from the moment they show, and slam just after
// he passes. Only an open door's panel kills, so Amos climbs over the late
// ones. Clearing the last door pays +3: "Landlord don go! +3".

import { CONFIG } from './config.js';
import { ASSETS, loadAsset, drawArt } from './sprites.js';
import { audio } from './audio.js';

const W = CONFIG.WIDTH;
const C = CONFIG.CORRIDOR;
const L = C.LANDLORD;

export const ROOM = {
  id: 'corridor',
  bg: 'bg_corridor',
  asleep: 'neighbour_asleep',
  awake: 'neighbour_awake',
  sleeper: { x: C.NEIGHBOUR.x, bottom: C.NEIGHBOUR.bottom, w: C.NEIGHBOUR.w, h: C.NEIGHBOUR.h },
  top: C.TOP,
  bottoms: C.BOTTOMS,
  window: false, // no moonlight, no dawn sky
};

// The room's art, added to the game's table (src/sprites.js) when this file
// loads. All 2x, drawn at half size; lazy: fetched by loadCorridor().
Object.assign(ASSETS, {
  bg_corridor: {
    file: 'assets/rooms/corridor/bg_corridor.webp',
    frameW: 720, frameH: 1280, frames: 1, fps: 0, lazy: true,
    drawW: CONFIG.WIDTH, drawH: CONFIG.HEIGHT,
    placeholder: [
      { x: 0, y: 0, w: 360, h: 76, color: '#5d4b4b' },
      { x: 0, y: 76, w: 360, h: 380, color: '#b49a72' },
      { x: 0, y: 456, w: 360, h: 184, color: '#6f6c68' },
    ],
  },
  neighbour_asleep: {
    file: 'assets/rooms/corridor/neighbour_asleep.webp',
    frameW: 480, frameH: 204, frames: 1, fps: 0, lazy: true,
    drawW: CONFIG.CORRIDOR.NEIGHBOUR.w, drawH: CONFIG.CORRIDOR.NEIGHBOUR.h,
    placeholder: [{ x: 0, y: 70, w: 240, h: 32, color: '#c8432f' }, { x: 40, y: 20, w: 170, h: 50, color: '#8a5a3a' }],
  },
  neighbour_awake: {
    file: 'assets/rooms/corridor/neighbour_awake.webp',
    frameW: 480, frameH: 204, frames: 1, fps: 0, lazy: true,
    drawW: CONFIG.CORRIDOR.NEIGHBOUR.w, drawH: CONFIG.CORRIDOR.NEIGHBOUR.h,
    placeholder: [{ x: 0, y: 70, w: 240, h: 32, color: '#c8432f' }],
  },
  // Wrappers on a line: like the clothes, the bottom wrapper at the gap.
  obstacle_wrappers: {
    file: 'assets/rooms/corridor/obstacle_wrappers.webp',
    frameW: 150, frameH: 790, frames: 1, fps: 0, lazy: true,
    drawW: 75, drawH: 395, offsetX: -2.5,
    anchor: 'bottom',
    obstacle: true,
    hitboxes: [{ x: 4, w: 62, top: 0, bottom: 0 }],
    placeholder: [{ x: 3, w: 64, top: 0, bottom: 0, color: '#c8432f' }],
  },
  // Stacked buckets and basins: the top rim at the gap, the stack runs off the bottom.
  obstacle_buckets: {
    file: 'assets/rooms/corridor/obstacle_buckets.webp',
    frameW: 150, frameH: 840, frames: 1, fps: 0, lazy: true,
    drawW: 75, drawH: 420, offsetX: -2.5,
    anchor: 'top',
    obstacle: true,
    hitboxes: [
      { x: 3, w: 64, top: 1, h: 18 },   // the top bucket's rim
      { x: 8, w: 54, top: 0, h: 420 },  // the stack
      { x: 2, w: 66, top: 59, h: 10 },  // each basin's rim, wider than the buckets
      { x: 2, w: 66, top: 139, h: 8 },
      { x: 2, w: 66, top: 217, h: 10 },
      { x: 2, w: 66, top: 297, h: 8 },
      { x: 2, w: 66, top: 375, h: 8 },
    ],
    placeholder: [{ x: 4, w: 62, top: 0, h: 420, color: '#d8342c' }],
  },
  // A kerosene stove on a stool on a column of blocks: one column, burner at the gap.
  obstacle_stove: {
    file: 'assets/rooms/corridor/obstacle_stove.webp',
    frameW: 142, frameH: 840, frames: 1, fps: 0, lazy: true,
    drawW: 71, drawH: 420, offsetX: -0.5,
    anchor: 'top',
    obstacle: true,
    hitboxes: [
      { x: 8, w: 54, top: 1, h: 6 },     // burner
      { x: 18, w: 34, top: 7, h: 14 },   // its neck
      { x: 16, w: 46, top: 22, h: 10 },  // the tank's shoulder
      { x: 7, w: 56, top: 32, h: 20 },   // tank
      { x: 2, w: 66, top: 56, h: 13 },   // stool seat
      { x: 7, w: 56, top: 69, h: 351 },  // legs and blocks
      { x: 2, w: 66, top: 121, h: 299 }, // the blocks, full width
    ],
    placeholder: [{ x: 4, w: 62, top: 0, h: 420, color: '#8c8c8c' }],
  },
  // The landlord's doors (340x832, aligned): drawn 170x416, the top at y = 224.
  // Only the open door's panel ever kills (src/corridor.js).
  door_open: {
    file: 'assets/rooms/corridor/door_open.webp',
    frameW: 340, frameH: 832, frames: 1, fps: 0, lazy: true, obstacle: true,
    drawW: 170, drawH: 416,
    placeholder: [{ x: 8, y: 20, w: 70, h: 394, color: '#8b4a22' }, { x: 78, y: 30, w: 80, h: 212, color: '#111' }],
  },
  door_mid: {
    file: 'assets/rooms/corridor/door_mid.webp',
    frameW: 340, frameH: 832, frames: 1, fps: 0, lazy: true, obstacle: true,
    drawW: 170, drawH: 416,
    placeholder: [{ x: 40, y: 20, w: 50, h: 300, color: '#8b4a22' }],
  },
  door_shut: {
    file: 'assets/rooms/corridor/door_shut.webp',
    frameW: 340, frameH: 832, frames: 1, fps: 0, lazy: true, obstacle: true,
    drawW: 170, drawH: 416,
    placeholder: [{ x: 66, y: 18, w: 100, h: 226, color: '#8b4a22' }],
  },
});

// Its sounds, synthesised (src/audio.js plays them by name). The landlord's
// voice line, AUDIO_FILES.landlordDonCome, is a recording, loaded with the room.
Object.assign(audio.synths, {
  // Three loud knocks on the gate: low wooden thumps, each a short boomy
  // body plus a sharp knuckle click.
  knock(t) {
    const v = CONFIG.THUD_VOL;
    [0, 0.26, 0.52].forEach((d, i) => {
      const at = t + d;
      const o = this.osc('sine', 150);
      o.frequency.setValueAtTime(170 - i * 6, at);
      o.frequency.exponentialRampToValueAtTime(70, at + 0.12);
      const g = this.gain(0);
      o.connect(g).connect(this.master);
      this.env(g, at, v * 0.95, 0.002, 0.14);
      o.start(at);
      o.stop(at + 0.2);
      const n = this.noiseSource(false);
      const bp = this.filter('bandpass', 1100, 1.4);
      const ng = this.gain(0);
      n.connect(bp).connect(ng).connect(this.master);
      this.env(ng, at, v * 0.8, 0.001, 0.05);
      n.start(at, Math.random());
      n.stop(at + 0.08);
    });
  },

  // A late door straining on its hinge: a rattle of the latch and a rising,
  // scraping creak.
  creak(t) {
    const v = CONFIG.THUD_VOL * 0.35;
    const o = this.osc('sawtooth', 260);
    o.frequency.setValueAtTime(240 + Math.random() * 40, t);
    o.frequency.linearRampToValueAtTime(420 + Math.random() * 80, t + 0.38);
    const wob = this.osc('sine', 23);
    const wg = this.gain(25);
    wob.connect(wg).connect(o.frequency);
    const bp = this.filter('bandpass', 1500, 4);
    const g = this.gain(0);
    o.connect(bp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.06);
    g.gain.setValueAtTime(v, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.start(t);
    wob.start(t);
    o.stop(t + 0.45);
    wob.stop(t + 0.45);
    for (let i = 0; i < 3; i++) { // the latch rattling
      const at = t + 0.03 + i * 0.07;
      const n = this.noiseSource(false);
      const hp = this.filter('highpass', 3000, 0.8);
      const ng = this.gain(0);
      n.connect(hp).connect(ng).connect(this.master);
      this.env(ng, at, v * 0.7, 0.001, 0.02);
      n.start(at, Math.random());
      n.stop(at + 0.04);
    }
  },

  // A door banging shut: a deep thump with a wooden crack on top.
  slam(t) {
    const v = CONFIG.THUD_VOL;
    const o = this.osc('sine', 110);
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    const g = this.gain(0);
    o.connect(g).connect(this.master);
    this.env(g, t, v, 0.002, 0.24);
    o.start(t);
    o.stop(t + 0.3);
    const n = this.noiseSource(false);
    const bp = this.filter('bandpass', 700, 0.9);
    const ng = this.gain(0);
    n.connect(bp).connect(ng).connect(this.master);
    this.env(ng, t, v * 0.9, 0.001, 0.11);
    n.start(t, Math.random());
    n.stop(t + 0.15);
  },
});

export const ASSET_KEYS = [
  'bg_corridor', 'neighbour_asleep', 'neighbour_awake',
  'obstacle_wrappers', 'obstacle_buckets', 'obstacle_stove',
  'door_open', 'door_mid', 'door_shut',
];

// Load (once) every file the room needs. The sounds needn't arrive first.
export function loadCorridor() {
  audio.loadRoom('corridor');
  return Promise.all(ASSET_KEYS.map(loadAsset));
}

const between = (r, [a, b]) => a + r() * (b - a);

// ---- Door geometry (game px) ----

const D = L.DOOR;
const S = D.w / 340; // image px -> game px (0.5)

// The open panel's four corners for a door whose left edge is at x.
export function panelCorners(x) {
  return L.PANEL.map(([px, py]) => [x + px * S, D.y + py * S]);
}

// A convex polygon moved `d` px in from every side (corners in order).
export function insetPolygon(pts, d) {
  const n = pts.length;
  // Winding: positive area means clockwise on screen (y down).
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  const s = area > 0 ? 1 : -1;
  // Each edge as a line moved inward: a point on it and its direction.
  const lines = pts.map(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % n];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const nx = (-(y2 - y1) / len) * s;
    const ny = ((x2 - x1) / len) * s;
    return { x: x1 + nx * d, y: y1 + ny * d, dx: x2 - x1, dy: y2 - y1 };
  });
  // Corner i is where edge i-1 meets edge i.
  return lines.map((b, i) => {
    const a = lines[(i + n - 1) % n];
    const den = a.dx * b.dy - a.dy * b.dx;
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / den;
    return [a.x + a.dx * t, a.y + a.dy * t];
  });
}

// Does a box { x, y, w, h } overlap a convex polygon? (Separating axes.)
export function boxHitsPolygon(b, poly) {
  const box = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
  const axes = [[1, 0], [0, 1]];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    axes.push([-(y2 - y1), x2 - x1]);
  }
  for (const [ax, ay] of axes) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of poly) { const v = x * ax + y * ay; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
    for (const [x, y] of box) { const v = x * ax + y * ay; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}

// The open panel's hitbox, inset a few px: its left and right edges, in game px.
const PANEL_IN = insetPolygon(panelCorners(0), L.PANEL_INSET);
const PANEL_LEFT = Math.min(...L.PANEL.map((p) => p[0])) * S;
const PANEL_RIGHT = Math.max(...L.PANEL.map((p) => p[0])) * S;

export function panelHitbox(x) {
  return PANEL_IN.map(([px, py]) => [px + x, py]);
}

// Which doors stay open: one or two of doors 2..n, never two side by side.
export function pickLate(rand, n = L.DOORS) {
  const k = rand() < 0.5 ? L.LATE[0] : L.LATE[1];
  const pool = [];
  for (let i = 1; i < n; i++) pool.push(i);
  if (k === 1) return [pool[Math.floor(rand() * pool.length)]];
  const pairs = [];
  for (const a of pool) for (const b of pool) if (b > a + 1) pairs.push([a, b]);
  return pairs[Math.floor(rand() * pairs.length)];
}

// ---- The event ----

export class Landlord {
  constructor(rand = Math.random) {
    this.reset(rand);
  }

  reset(rand = Math.random) {
    this.rand = rand;
    this.state = 'wait';      // wait -> due -> clearing -> knock -> doors -> wait
    this.t = 0;
    this.dueAt = between(rand, L.FIRST_S);
    this.doors = [];
    this.bannerT = 0;         // "Landlord don come!"
    this.doneT = 0;           // "Landlord don go! +3"
    this.called = false;      // this event's voice line and banner have started
    this.events = [];
    this.survived = 0;        // events cleared this round
    this.started = 0;         // door runs started this round
  }

  // While the event holds the room: no NEPA, no swat, no pairs.
  busy() {
    return this.state === 'clearing' || this.state === 'knock' || this.state === 'doors';
  }

  // D: start it now (it still waits for NEPA and the swat to finish).
  force() {
    if (this.state === 'wait') this.state = 'due';
  }

  // Before the obstacles move. quiet: NEPA is idle and no swat is on.
  pre(dt, { quiet }, obstacles) {
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.doneT = Math.max(0, this.doneT - dt);
    if (this.state === 'wait') {
      this.t += dt;
      if (this.t >= this.dueAt) this.state = 'due';
    }
    if (this.state === 'due' && quiet) {
      this.state = 'clearing';
      obstacles.hold = true;           // no more pairs
      obstacles.cap = L.MAX_SPEED;     // and ease down to 180 px/s
      obstacles.easeRate = L.EASE;
    }
    if (this.state === 'clearing') {
      const left = obstacles.pairs.some((p) => !p.passed);
      if (!left && obstacles.speed <= L.MAX_SPEED + 1e-6) {
        this.state = 'knock';
        this.t = 0;
        this.called = false;
        this.events.push({ sound: 'knock' });
      }
    } else if (this.state === 'knock') {
      // The line and the banner come right after the third knock; the first
      // door only once the line is over.
      this.t += dt;
      if (!this.called && this.t >= L.VOICE_AT_S) {
        this.called = true;
        this.bannerT = L.BANNER_S;
        this.events.push({ sound: 'landlordDonCome' });
      }
      if (this.t >= L.KNOCK_S) this.openDoors();
    }
  }

  openDoors() {
    this.state = 'doors';
    this.started += 1;
    const late = pickLate(this.rand);
    this.doors = [];
    for (let i = 0; i < L.DOORS; i++) {
      this.doors.push({
        i,
        x: W + i * L.DOOR_GAP,
        late: late.includes(i),
        phase: 'open',    // open -> mid -> shut
        t: 0,             // seconds in this phase
        shown: 0,         // seconds on screen
        lead: between(this.rand, L.SLAM_LEAD_S),
        creakT: 0,
        passed: false,
      });
    }
  }

  // After the obstacles move: scroll the doors and slam them.
  // amos: Amos's hitbox. Returns nothing; read events with take().
  post(dt, speed, amos, obstacles) {
    if (!this.doors.length) return;
    const amosL = amos.x;
    const amosR = amos.x + amos.w;
    for (const d of this.doors) {
      d.x -= speed * dt;
      d.t += dt;
      const onScreen = d.x < W;
      if (onScreen) d.shown += dt;
      if (d.phase === 'open' && onScreen) {
        if (d.late) {
          // Rattles and creaks until Amos is past it, then slams behind him.
          if (d.creakT <= 0) {
            this.events.push({ sound: 'creak', late: d.i });
            d.creakT = L.CREAK_EVERY_S;
          }
          d.creakT -= dt;
          if (amosL > d.x + PANEL_RIGHT + L.LATE_SLAM_PX) this.slam(d);
        } else {
          // Slams early enough to be fully shut SHUT_BY_S before Amos reaches it.
          const reach = (d.x + PANEL_LEFT - amosR) / Math.max(1, speed);
          if (reach <= L.SHUT_BY_S + L.MID_S + d.lead) this.slam(d);
        }
      } else if (d.phase === 'mid' && d.t >= L.MID_S) {
        d.phase = 'shut';
        d.t = 0;
        this.events.push({ sound: 'slam', shake: true });
      }
      if (!d.passed && d.x + PANEL_RIGHT < amosL) d.passed = true;
    }
    const last = this.doors[this.doors.length - 1];
    if (this.state === 'doors' && last.passed) {
      // Cleared: +3, and the pairs come back after the last door.
      this.state = 'wait';
      this.t = 0;
      this.dueAt = between(this.rand, L.EVERY_S);
      this.doneT = L.BANNER_S;
      this.survived += 1;
      this.events.push({ bonus: L.BONUS });
      obstacles.hold = false;
      obstacles.cap = undefined;       // eases back up to the course's speed
      obstacles.nextX = Math.max(obstacles.nextX, last.x + D.w + CONFIG.PAIR_SPACING);
    }
    // Doors stay (and late ones still slam) until they're off the left edge.
    if (this.state !== 'doors') this.doors = this.doors.filter((d) => d.x + D.w > -10);
  }

  slam(d) {
    d.phase = 'mid';
    d.t = 0;
  }

  // Sounds, shakes and the bonus since the last call.
  take() {
    const ev = this.events;
    this.events = [];
    return ev;
  }

  // The first late door on screen (for the first-time hint).
  lateShowing() {
    return this.doors.some((d) => d.late && d.phase === 'open' && d.x < W);
  }

  // Does Amos's box touch an open door's panel?
  hit(box) {
    for (const d of this.doors) {
      if (d.phase !== 'open') continue;
      if (boxHitsPolygon(box, panelHitbox(d.x))) return true;
    }
    return false;
  }

  // ---- Drawing ----

  drawDoors(ctx, lit) {
    for (const d of this.doors) {
      if (d.x > W || d.x + D.w < 0) continue;
      let x = d.x;
      if (d.late && d.phase === 'open') x += Math.sin(d.t * 47) * L.RATTLE_PX; // rattling
      drawArt(ctx, `door_${d.phase}`, { x, y: D.y, w: D.w, h: D.h }, { lit });
    }
  }

  // D: the panels' hitboxes (solid while open, dashed once shut).
  drawShapes(ctx) {
    ctx.save();
    ctx.lineWidth = 1.5;
    for (const d of this.doors) {
      if (d.x > W || d.x + D.w < 0) continue;
      const poly = panelHitbox(d.x);
      ctx.setLineDash(d.phase === 'open' ? [] : [4, 4]);
      ctx.strokeStyle = d.phase === 'open' ? 'rgba(255,60,60,0.95)' : 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  // The banners, like NEPA's. drawText(text, x, y, size, color) is the game's outlined text.
  drawHud(ctx, drawText) {
    const banner = (t, text, color) => {
      const p = 1 - t / L.BANNER_S;
      const pop = p < 0.15 ? 0.6 + (p / 0.15) * 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t / 0.25);
      ctx.translate(W / 2, L.BANNER_Y);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(10,10,20,0.6)';
      ctx.fillRect(-170, -30, 340, 56);
      drawText(text, 0, 0, 30, color);
      ctx.restore();
    };
    if (this.bannerT > 0) banner(this.bannerT, L.BANNER, '#ffb36b');
    if (this.doneT > 0) banner(this.doneT, `${L.DONE} +${L.BONUS}`, '#9dff8a');
  }
}
