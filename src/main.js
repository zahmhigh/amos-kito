// Boot, fixed-timestep loop, scaling and input.

import { CONFIG } from './config.js';
import { Game } from './game.js';
import { loadAssets } from './sprites.js';
import { audio } from './audio.js';
import { Ui } from './ui.js';
import { daily } from './daily.js';
import { seedFromText } from './rng.js';
import { track } from './track.js';

// Recording mode (?record=1, for making promo clips with tools/record-clip.js).
// Off for real players: nothing below changes unless the address asks for it.
const RECORD = new URLSearchParams(location.search).get('record') === '1';
if (RECORD) {
  // Fixed seed so every recorded run lays out the same obstacles and NEPA timings.
  let s = 0x4a4d4f53;
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const game = new Game({ recording: RECORD });
// Test hook (tools/tests): with localStorage amoskito.testHook = '1' the game
// and its sound are reachable from the console. config.js reads the flags.
try {
  if (localStorage.getItem('amoskito.testHook') === '1') Object.assign(window, { game, audio });
} catch (e) {
  // storage blocked: no hook
}
// The HTML game-over card and leaderboard. Left out while recording, so the
// clip keeps the canvas-drawn game over screen.
const ui = RECORD ? null : new Ui(game);
game.ui = ui;
if (RECORD) import('./record.js').then((m) => m.install({ game, audio, canvas }));

// ---- Links (DAILY_ROOM) ----
// amoskito.app/daily/12 arrives as ?daily=12 (worker/index.js): it opens
// today's tile (an old room's link opens today's room too). So does the daily
// reminder (sw.js), with from=reminder.
// ?r=<seed>.<score>.<course version>&n=<name> is a Beat my round link: the
// next round replays that room, with the score to beat.
if (CONFIG.DAILY_ROOM && ui) {
  const q = new URLSearchParams(location.search);
  if (q.has('daily')) {
    if (q.get('from') === 'reminder') track('reminder_opened');
    ui.fromDailyLink();
    history.replaceState(null, '', location.pathname);
  }
  const r = q.get('r');
  if (r) {
    const [s, sc, v] = r.split('.');
    const seed = seedFromText(s);
    const score = /^\d{1,6}$/.test(sc || '') ? Number(sc) : -1;
    if (seed !== null && score >= 0) {
      if (Number(v) === CONFIG.courseVersion()) {
        const name = (q.get('n') || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
        game.setChallenge({ seed, score, name });
      } else {
        setTimeout(() => ui.toast(CONFIG.BEAT.OLD, 4000), 600);
      }
    }
  }
}

// ---- Scaling: fit 360x640 into the window with bars, sharp on high-DPI ----
let scale = 1;
let dpr = 1;

// The phone's bottom safe area (the home indicator), from --safe-b in style.css.
function safeBottom() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-b')) || 0;
}

function resize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  scale = Math.min(vw / CONFIG.WIDTH, vh / CONFIG.HEIGHT);
  // Tall phones have a bar under the game that already clears the home
  // indicator. Where it doesn't, fit the game above it, so the title
  // screen's bottom buttons stay in reach.
  let pad = safeBottom();
  if ((vh - CONFIG.HEIGHT * scale) / 2 >= pad) pad = 0;
  if (pad) scale = Math.min(vw / CONFIG.WIDTH, (vh - pad) / CONFIG.HEIGHT);
  document.body.style.paddingBottom = pad ? `${pad}px` : '';
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cssW = Math.floor(CONFIG.WIDTH * scale);
  const cssH = Math.floor(CONFIG.HEIGHT * scale);
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  if (ui) ui.fit(canvas, scale);
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
resize();

// ---- Input ----
// True once the title screen has been drawn. Until then the loading screen is
// up, and taps and keys do nothing (a tap would start a round nobody can see).
let ready = false;

// Milliseconds since the page was opened, up to 100 s (the most the Worker takes).
const sinceOpen = () => Math.min(performance.now(), 100000);

// first_tap: the first tap, click or Space/Enter since the page opened, on
// anything. The number is how long after opening (ms); the label says whether
// the loading screen was still up.
function firstTap(e) {
  if (e.type === 'keydown' && !['Space', 'Enter'].includes(e.code)) return;
  window.removeEventListener('pointerdown', firstTap, true);
  window.removeEventListener('keydown', firstTap, true);
  track('first_tap', sinceOpen(), ready ? 'title' : 'loading');
}
window.addEventListener('pointerdown', firstTap, true);
window.addEventListener('keydown', firstTap, true);

function toLogical(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((clientX - r.left) / r.width) * CONFIG.WIDTH,
    y: ((clientY - r.top) / r.height) * CONFIG.HEIGHT,
  };
}

// Taps on the HTML layer (buttons, the name box, the leaderboard) belong to it.
function onUi(e) {
  return e.target instanceof Element && !!e.target.closest('[data-ui]');
}

// Pointer events cover touch, mouse and pen. Listen on the whole page so taps
// on the letterbox bars still count.
window.addEventListener('pointerdown', (e) => {
  if (onUi(e)) return;
  if (e.button !== undefined && e.button > 0) return; // left click / touch only
  e.preventDefault();
  if (!ready) return;
  if (ui && ui.nearButton(e.clientX, e.clientY)) return; // a near miss on the title screen isn't "Tap to fly"
  const p = toLogical(e.clientX, e.clientY);
  game.press(p.x, p.y);
}, { passive: false });

// Release: the Share button acts here, because the share sheet and clipboard
// need a completed tap.
window.addEventListener('pointerup', (e) => {
  if (onUi(e)) return;
  const p = toLogical(e.clientX, e.clientY);
  game.release(p.x, p.y);
});
window.addEventListener('pointercancel', () => game.release(-1, -1));

// Block scrolling, pinch and double-tap zoom.
for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'dblclick']) {
  window.addEventListener(type, (e) => {
    if (type !== 'gesturestart' && onUi(e)) return; // let the name box, buttons and list work
    e.preventDefault();
  }, { passive: false });
}
// Older iOS only unlocks audio from touchend, so try there too.
// (Not while loading: the sounds would download first and hold up the pictures.)
window.addEventListener('touchend', () => { if (ready) audio.unlock(); }, { passive: true });
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return; // typing a name
  if (!ready) return; // still loading
  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    if (e.repeat) return; // holding Space never repeats
    game.press(-1, -1);
  } else if (e.repeat) {
    // ignore held keys
  } else if (e.code === 'KeyD') {
    game.toggleDebug();
  } else if (e.code === 'KeyM') {
    game.toggleMute();
  } else if (e.code === 'KeyN') {
    game.debugNepa(); // debug: trigger the NEPA event now
  } else if (e.code === 'KeyW') {
    game.debugSwat(); // debug: the sleeper swats now
  } else if (e.code === 'KeyL') {
    game.debugLandlord(); // debug, in the corridor: the landlord comes now
  } else if (/^Digit[1-5]$/.test(e.code)) {
    // debug: this tricky obstacle is the next pair (1 line, 2 net, 3 bat, 4 gecko, 5 spray)
    game.debugTricky(CONFIG.TRICKY.ORDER[Number(e.code.slice(5)) - 1]);
  }
});

// ---- Pause when hidden ----
// (Not while recording: the recording browser may report itself hidden.)
if (!RECORD) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.onHidden();
    audio.setHidden(document.hidden); // all sound stops while the tab is hidden
  });
  window.addEventListener('pagehide', () => {
    daily.leaving(); // mid-flight in the Daily Room: the try is spent (DAILY_ROOM)
    game.onHidden();
  });
  window.addEventListener('blur', () => game.onHidden());
}

// ---- Fixed-timestep loop ----
let last = performance.now();
let acc = 0;

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > CONFIG.MAX_FRAME_DT) dt = CONFIG.STEP; // big jump: skip it
  acc += dt;

  let steps = 0;
  while (acc >= CONFIG.STEP && steps < CONFIG.MAX_STEPS_PER_FRAME) {
    game.update(CONFIG.STEP);
    acc -= CONFIG.STEP;
    steps++;
  }
  if (steps === CONFIG.MAX_STEPS_PER_FRAME) acc = 0; // drop the backlog

  const k = scale * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  game.draw(ctx);
  if (ui) ui.sync();
  if (!ready) titleShown();

  requestAnimationFrame(frame);
}

// The first frame is drawn: take the loading screen away and count it, with how
// long after opening the page (ms). Browsers draw no frames in a hidden tab, so
// a page nobody looked at never counts.
function titleShown() {
  ready = true;
  const el = document.getElementById('loading');
  el.classList.add('done');
  setTimeout(() => el.remove(), 250);
  track('title_shown', sinceOpen());
}

const loadingBar = document.querySelector('#loading .ld-bar i');
loadAssets((p) => { loadingBar.style.transform = `scaleX(${Math.max(0.05, p)})`; }).then(() => {
  last = performance.now();
  requestAnimationFrame(frame);
});
