// Game states: title, ready, playing, paused, dying, gameover.

import { CONFIG } from './config.js';
import { Mosquito } from './mosquito.js';
import { Obstacles } from './obstacles.js';
import { makeCourse } from './course.js';
import { Learner } from './learner.js';
import { Guide } from './guide.js';
import { Nepa } from './nepa.js';
import { Noise } from './noise.js';
import { audio } from './audio.js';
import { online } from './online.js';
import { track, sessions } from './track.js';
import { ASSETS, drawAsset, drawCapOn, boxesOverlap, hasImage } from './sprites.js';
import { roomStreams, newSeed, seedToText, mulberry32 } from './rng.js';
import { daily } from './daily.js';
import { progress, newRoundId, setClock } from './progress.js';
import { loadOutfits, loadGold, wornList, drawWear, dazedKey } from './outfits.js';
import { boxInEllipse } from './tricky.js';
import { teachSpot } from './noise.js';
import { watchSwat, stepWatch, recapText, closeText } from './recap.js';
import { Drill } from './drill.js';

const W = CONFIG.WIDTH;
const H = CONFIG.HEIGHT;

function loadBest() {
  try {
    const v = parseInt(localStorage.getItem(CONFIG.BEST_KEY), 10);
    return Number.isFinite(v) ? v : 0;
  } catch (e) {
    return 0;
  }
}

function loadFlag(key) {
  try {
    return localStorage.getItem(key) === '1';
  } catch (e) {
    return false;
  }
}

function saveFlag(key, value = '1') {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {
    // Storage blocked: remembered for this visit only.
  }
}

function loadText(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch (e) {
    return '';
  }
}

function loadInt(key) {
  const v = parseInt(loadText(key), 10);
  return Number.isFinite(v) ? v : 0;
}

// The dawn sky for the window (GAME_FEEL), made once: a sunrise gradient
// kept only on the room art's night-blue glass, so the curtains and the
// window bars stay in front of it.
function makeDawnSky() {
  const r = CONFIG.FEEL.WINDOW;
  const k = 2;
  const c = document.createElement('canvas');
  c.width = r.w * k;
  c.height = r.h * k;
  const g = c.getContext('2d');
  g.scale(k, k);
  g.translate(-r.x, -r.y);
  drawAsset(g, 'bg_room', { x: 0, y: 0, w: W, h: H });
  g.setTransform(1, 0, 0, 1, 0, 0);
  try {
    const d = g.getImageData(0, 0, c.width, c.height);
    const p = d.data;
    // Roughly the glass between the tied-back curtains (fractions of the box),
    // so navy specks in the curtain fabric stay as they are.
    const outline = new Path2D();
    [[0.3, 0.07], [0.71, 0.07], [0.72, 0.25], [0.85, 0.44], [0.85, 0.98], [0.13, 0.98], [0.12, 0.44], [0.28, 0.25]]
      .forEach(([fx, fy], i) => outline[i ? 'lineTo' : 'moveTo'](fx * c.width, fy * c.height));
    outline.closePath();
    for (let i = 0; i < p.length; i += 4) {
      const x = (i / 4) % c.width;
      const y = Math.floor(i / 4 / c.width);
      const glass = p[i + 2] > p[i] + 18 && p[i + 2] >= p[i + 1] && p[i] < 90 // dark navy
        && g.isPointInPath(outline, x, y);
      p[i + 3] = glass ? 255 : 0;
    }
    g.putImageData(d, 0, 0);
  } catch (e) {
    g.fillRect(0, 0, c.width, c.height); // no pixel access: the whole box
  }
  g.globalCompositeOperation = 'source-in';
  const sky = g.createLinearGradient(0, 0, 0, c.height);
  sky.addColorStop(0, '#3a4f8a');
  sky.addColorStop(0.45, '#d9779a');
  sky.addColorStop(0.8, '#ffb36b');
  sky.addColorStop(1, '#ffe29a');
  g.fillStyle = sky;
  g.fillRect(0, 0, c.width, c.height);
  // The sun just peeping over the sill (source-atop: on the glass only,
  // without clearing the sky round it as source-in would).
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#fff2b8';
  g.beginPath();
  g.arc(c.width * 0.55, c.height * 0.97, c.width * 0.17, Math.PI, 0);
  g.fill();
  return c;
}

// Obstacle boxes with their corners cut off by c px (GAME_FEEL): a graze on a
// corner slips past. Two overlapping rects make the cross-shaped box.
function overlapsInset(a, b, c) {
  if (c <= 0 || b.w <= 2 * c || b.h <= 2 * c) return boxesOverlap(a, b);
  return boxesOverlap(a, { x: b.x + c, y: b.y, w: b.w - 2 * c, h: b.h })
    || boxesOverlap(a, { x: b.x, y: b.y + c, w: b.w, h: b.h - 2 * c });
}

function saveBest(v) {
  try {
    localStorage.setItem(CONFIG.BEST_KEY, String(v));
  } catch (e) {
    // Storage blocked: keep the best score for this session only.
  }
}

const RESTART_BTN = { x: W / 2 - 90, y: 494, w: 180, h: 56 };
const SHARE_BTN = { x: W / 2 - 90, y: 558, w: 180, h: 44 };

export function shareMessage(score) {
  const n = `${score} Bite${score === 1 ? '' : 's'}`;
  return CONFIG.SHARE_TEXT.replace('{n}', n);
}

// "18 gaps + 3 NEPA + 2 dodge = 23 Bites" (DODGE_REWARD's score breakdown).
export function breakdownText({ gaps, nepa, dodge, score, landlord = 0 }) {
  const parts = [`${gaps} ${gaps === 1 ? 'gap' : 'gaps'}`];
  if (nepa) parts.push(`${nepa} NEPA`);
  if (dodge) parts.push(`${dodge} dodge`);
  if (landlord) parts.push(`${landlord} landlord`);
  return `${parts.join(' + ')} = ${score} ${score === 1 ? 'Bite' : 'Bites'}`;
}

// Copy text without the async Clipboard API (older browsers, non-HTTPS).
export function legacyCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}
const MUTE_BTN = CONFIG.MUTE_BTN;

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export class Game {
  // recording: ?record=1 (promo clips). Always the normal game, never a best.
  constructor({ recording = false } = {}) {
    this.recording = recording;
    this.mosquito = new Mosquito();
    this.obstacles = new Obstacles();
    this.nepa = new Nepa();
    this.noise = new Noise();
    this.guide = new Guide();
    this.learner = new Learner();
    this.rounds = loadInt(CONFIG.ROUNDS_KEY);     // rounds played on this phone
    this.lesson = loadText(CONFIG.LESSON_KEY);    // '', 'done' or 'skipped'
    this.mosquito.cap = !!CONFIG.SMALL_SMALL && loadFlag(CONFIG.CAP_KEY);
    // COSMETICS / MISSIONS (Phase 2.3): total Bites, outfits and missions
    // (src/progress.js). Outfits are drawn over Amos and never touch a hitbox.
    this.progressNews = null;  // what the last round unlocked or finished
    if (progress.on && !recording) {
      if (CONFIG.DAILY_ROOM) setClock(() => daily.now()); // the server's clock, as the weekly board uses
      progress.init();
      daily.onRank = (rank) => progress.dailyRank(rank);
    }
    if (CONFIG.COSMETICS) {
      loadOutfits();
      this.mosquito.cap = false; // the graduation cap is an outfit now
      this.refreshWear();
    }
    this.forceMode = null;     // the next round's mode, when chosen ('guided' from How to fly, 'practice',
                               // and with DAILY_ROOM 'daily' after Start official flight, 'dailyPractice')
    this.challenge = null;     // DAILY_ROOM: a Beat my round link being flown { seed, score, name }
    this.dailyRoom = null;     // DAILY_ROOM: the Daily Room being flown or practised { day, room, seed }
    this.daily = daily;
    this.openingCrashes = { gaps: -1, n: 0 }; // CRASH_TIPS: crashes in a row at one gap of the opening
    this.best = loadBest();
    // Has scored SHOW_DAILY_BITES in one round: the title screen shows the Daily Room.
    this.veteran = loadFlag(CONFIG.VETERAN_KEY);
    this.bedLift = 1;          // 0..1: how far up the bed sits (title screen only)
    this.fanHintSeen = loadFlag(CONFIG.FAN_HINT_KEY);
    this.fanHintT = 0;
    this.noiseHintSeen = loadFlag(CONFIG.NOISE_HINT_KEY);
    this.noiseHintT = 0;
    this.debug = false;
    this.time = 0;
    this.state = 'title';
    this.lastLine = '';
    this.gameOverLine = '';
    this.ui = null; // HTML game-over card and leaderboard (src/ui.js); none while recording
    // Phase 2.5 (ROOM_CORRIDOR): the room the player picked, and src/corridor.js
    // once it (and its art) has loaded. Nothing of the room loads until then.
    this.chill = !!CONFIG.CHILL_MODE && !recording && loadFlag(CONFIG.CHILL.KEY); // CHILL_MODE: the player picked it
    this.roomChoice = CONFIG.ROOM_CORRIDOR && !recording ? loadText(CONFIG.CORRIDOR.ROOM_KEY) : '';
    this.corridor = null;
    this.roomLoading = false;
    this.room = null;          // the round's room: null for the bedroom
    this.landlord = null;      // the corridor's "Landlord don come!" (src/corridor.js)
    this.doorHintSeen = loadFlag(CONFIG.CORRIDOR.LANDLORD.HINT_KEY);
    // Phase 3
    this.taught = loadFlag(CONFIG.TEACH.KEY);  // SWAT_TEACH: "Stop tapping!" has shown on this phone
    this.crashes = { session: -1, n: 0 };      // QUICK_RETRY: crashes this session (since the page opened)
    this.quick = false;        // this crash gets the short daze
    this.quickCard = false;    // ...and its card the short Fly again guard
    this.crashAt = 0;          // when the last crash was, until the next flap (quick_retry)
    this.drilling = false;     // BUZZ_DRILL: Wake Oga was picked in the Rooms sheet
    this.drill = null;         // ...and its round (src/drill.js)
    this.resetRound();
    if (this.roomChoice === 'corridor') this.chooseRoom('corridor');
  }

  // ---- Phase 2.5: rooms (ROOM_CORRIDOR) ----

  // The corridor opens at CORRIDOR.UNLOCK_BITES total Bites (the outfits' total).
  roomUnlocked() {
    return !!CONFIG.ROOM_CORRIDOR && progress.on && progress.total() >= CONFIG.CORRIDOR.UNLOCK_BITES;
  }

  // The next normal round is in the corridor.
  inCorridor() {
    return this.roomChoice === 'corridor' && !!this.corridor && this.roomUnlocked();
  }

  // Pick a room ('corridor', or '' for the bedroom). The corridor's code and
  // art load first; the title screen switches once they have.
  async chooseRoom(id) {
    this.roomChoice = id === 'corridor' && this.roomUnlocked() ? 'corridor' : '';
    saveFlag(CONFIG.CORRIDOR.ROOM_KEY, this.roomChoice);
    if (this.roomChoice) this.keepChill(false); // Chill mode is in the bedroom
    if (this.roomChoice && !this.corridor) {
      this.roomLoading = true;
      try {
        const mod = await import('./corridor.js');
        await mod.loadCorridor();
        this.corridor = mod;
      } catch (e) {
        this.roomChoice = ''; // couldn't load: stay in the bedroom
      }
      this.roomLoading = false;
    }
    if (this.state === 'title' || this.state === 'ready') {
      const state = this.state;
      this.resetRound();
      this.state = state;
    }
  }

  // CHILL_MODE: turn it on or off, from the title screen.
  setChill(on) {
    if (!CONFIG.CHILL_MODE || this.state !== 'title') return;
    this.keepChill(on);
    if (on && this.roomChoice) this.chooseRoom(''); // resets the round too
    else this.resetRound();
  }

  // The Rooms sheet: the bedroom (the normal game) or Chill mode. Either one
  // also leaves a friend's challenge.
  pickBedroom() {
    this.drilling = false;
    if (this.roomChoice) this.chooseRoom('');
    this.normalGame();
  }

  pickChill() {
    this.drilling = false;
    this.challenge = null;
    this.setChill(true);
  }

  // BUZZ_DRILL: "Wake Oga" waits on "tap to fly". It stays picked (Fly again
  // drills again) until Back to the normal game.
  startDrill() {
    if (!CONFIG.BUZZ_DRILL || this.recording || this.state !== 'title') return;
    if (this.roomChoice) this.chooseRoom(''); // Oga sleeps in the bedroom
    this.forceMode = null;
    this.drilling = true;
    this.resetRound();
    this.state = 'ready';
  }

  keepChill(on) {
    this.chill = on;
    saveFlag(CONFIG.CHILL.KEY, on ? '1' : null);
  }

  resetRound() {
    this.roundMode = this.nextMode();
    // DAILY_ROOM: a seeded room draws its obstacles and NEPA from its own
    // streams (src/rng.js) and ramps up by gaps cleared, so it lays out the
    // same for everyone. With the switch off nothing is seeded.
    this.roundSeed = this.seedFor(this.roundMode);
    const streams = this.roundSeed === null ? null : roomStreams(this.roundSeed);
    const level = this.isDailyMode() ? (this.learner.on ? this.learner.level : 0) : this.learner.level;
    const drill = this.roundMode === 'drill';
    this.course = makeCourse(this.roundMode, level, streams ? { rand: streams.course, byGaps: true }
      : drill ? { rand: mulberry32(CONFIG.DRILL.SEED) } : {});
    this.drill = drill ? new Drill() : null;
    this.watch = null;         // SWAT_RECAP: the swat on now, or the one that killed him (src/recap.js)
    this.swatSeen = false;     // swat_seen has been sent this round
    this.teach = null;         // SWAT_TEACH: "Stop tapping!" is up { spot }
    this.mosquito.reset();
    // Phase 2.5: the corridor's obstacles, neighbour and landlord; no window.
    this.room = this.roundMode === 'corridor' && this.corridor ? this.corridor.ROOM : null;
    this.obstacles.reset(this.course, streams ? streams.tricky : undefined, this.room);
    this.nepa.setWindow(!this.room || this.room.window !== false);
    this.landlord = this.room ? new this.corridor.Landlord() : null;
    this.landlordBites = 0;
    this.doorHintT = 0;
    this.obstacles.trickyAllowed = () => this.nepa.state === 'idle'; // Phase 2.4: never during NEPA
    this.nepa.reset(streams ? streams.nepa : undefined);
    this.official = false;     // flying today's one official Daily try
    this.dodges = 0;           // swats dodged (paid or not)
    this.nepaCount = 0;        // NEPA events survived
    this.challengeResult = '';
    this.noise.reset();
    this.guide.reset(this.roundMode);
    this.applyCourse();
    this.debugRound = false;   // D, N or W used: never a best or a posted score
    this.roundId = progress.on && !this.recording && !drill ? newRoundId() : null; // Phase 2.3: this round's award key
    this.noted = -1;           // Bites last written to the progress save
    this.woke = false;         // Oga reached "Who dey there?!" this round
    this.quietBites = 0;       // Bites before he first did
    this.nepaBites = 0;        // the score's parts, for the breakdown
    this.dodgeBites = 0;
    this.dodgesPaid = 0;
    this.lastPaidGaps = -Infinity;
    this.knockUsed = false;    // Small small's free knock, once a round
    this.pulseT = 0;           // GAME_FEEL milestone pulse on the score
    this.pulseBig = false;
    this.popups = [];          // short lines under the score ("+2 · Oga miss!")
    this.roosterDone = false;
    this.dawnT = 0;            // 0..1: the window's dawn, from 100 Bites (GAME_FEEL)
    this.tip = '';             // CRASH_TIPS: the game over card's tip
    this.crispy = false;       // Phase 2.4: a bat death burns Amos (the crispy dazed sprite)
    this.crashTop = false;     // the crash was into a top obstacle
    this.dizzyT = 0;           // Phase 2.4: seconds left dizzy from the spray cloud
    this.mosquito.dizzy = 0;
    this.wahala = null;        // Phase 2.4: the first-meeting card on screen { kind, t }
    this.learnerMove = null;   // 'down' | 'up' | 'graduated' after a Small small round
    this.offer = false;        // the Small small offer is on the game over card
    this.score = 0;
    this.newBest = false;
    this.deathT = 0;
    this.swatHold = false;
    this.gameOverAt = 0;
    this.shakeT = 0;
    this.shakePx = CONFIG.SHAKE_PX; // the swat's clap shakes less than a crash
    this.shakeDur = CONFIG.SHAKE_S;
    this.sharePressed = false;
    this.toast = '';
    this.toastUntil = 0;
    this.run = null; // promise of this round's server id, for the leaderboard
  }

  // Which mode the next round is played in.
  nextMode() {
    if (this.recording) return 'classic';
    if (this.forceMode) return this.forceMode;
    if (this.drilling && CONFIG.BUZZ_DRILL) return 'drill';
    if (this.lessonPending()) return 'guided';
    if (this.challenge) return 'challenge'; // a friend's room, from a Beat my round link
    if (this.chill) return 'chill';
    if (this.inCorridor()) return 'corridor'; // Phase 2.5: the room the player picked
    if (this.learner.on) return 'learner';
    return 'classic';
  }

  // DAILY_ROOM: the round's seed, or null for an unseeded round. Every normal
  // round gets a fresh seed, so it can be challenged afterwards.
  seedFor(mode) {
    if (!CONFIG.DAILY_ROOM) return null;
    if ((mode === 'daily' || mode === 'dailyPractice') && this.dailyRoom) return this.dailyRoom.seed;
    if (mode === 'challenge' && this.challenge) return this.challenge.seed;
    if (mode === 'classic') return newSeed();
    return null;
  }

  isDailyMode(mode = this.roundMode) {
    return mode === 'daily' || mode === 'dailyPractice';
  }

  // Start official flight was pressed and the server issued the try: the
  // next round is today's room, waiting on "tap to fly". The launch tap
  // spends it (startPlaying).
  readyOfficial(rec) {
    if (this.state !== 'title' && this.state !== 'ready' && this.state !== 'gameover') return;
    if (this.ui) this.ui.hideGameOver();
    this.drilling = false;
    this.dailyRoom = { day: rec.day, room: rec.room, seed: rec.seed };
    this.forceMode = 'daily';
    this.resetRound();
    this.state = 'ready';
  }

  // Practise this room: the same layout, unranked, as often as you like, but
  // only once its official try is spent. Warming up never uses today's room.
  practiseDaily() {
    const r = daily.today();
    if (!this.dailyRoom && r && r.state !== 'issued' && daily.info) {
      this.dailyRoom = { day: r.day, room: r.room, seed: daily.info.seed };
    }
    if (!this.dailyRoom) return;
    this.forceMode = 'dailyPractice';
    if (this.state === 'gameover') {
      this.restart(true);
    } else {
      this.resetRound();
      this.state = 'ready';
    }
  }

  // Back to the normal game from the Daily Room, a challenge or Chill mode.
  normalGame() {
    this.drilling = false;
    this.keepChill(false);
    this.challenge = null;
    this.dailyRoom = null;
    this.forceMode = null;
    if (this.state === 'gameover') this.restart(true);
    else { this.resetRound(); }
  }

  // A Beat my round link was opened: { seed, score, name, version }.
  setChallenge(c) {
    if (!CONFIG.DAILY_ROOM || !c) return;
    this.challenge = c;
    if (this.state === 'title') this.resetRound();
  }

  // Beat my round: the link that replays this round's room.
  challengeLink() {
    if (this.roundSeed === null || (this.roundMode !== 'classic' && this.roundMode !== 'challenge')) return '';
    const name = (online.player && online.player.name) || '';
    const q = `r=${seedToText(this.roundSeed)}.${this.score}.${CONFIG.courseVersion()}`;
    return `${CONFIG.SHARE_URL}?${q}${name ? `&n=${encodeURIComponent(name)}` : ''}`;
  }

  // A new player who hasn't finished or skipped the guided first flight.
  lessonPending() {
    return !!CONFIG.GUIDED_FLIGHT && !this.recording && !this.lesson && this.best === 0;
  }

  // The intro is waiting on the title screen: keep it to Tap to fly, the
  // trophy, mute and Skip intro.
  introOnTitle() {
    return this.state === 'title' && this.roundMode === 'guided';
  }

  // What the title screen shows yet (CONFIG.SHOW_*).
  showsStatus() {
    return !this.introOnTitle() && (this.rounds > 0 || this.best > 0);
  }

  showsDaily() {
    return !this.introOnTitle() && (this.veteran || this.best >= CONFIG.SHOW_ALL_BEST);
  }

  showsRow() {
    return !this.introOnTitle() && (this.rounds >= CONFIG.SHOW_ROW_ROUNDS || this.best >= CONFIG.SHOW_ALL_BEST);
  }

  // Skip intro (title screen): the lesson counts as over, and this round is normal.
  skipIntro() {
    if (this.state !== 'title' || this.roundMode !== 'guided') return;
    if (this.forceMode === 'guided') {
      this.forceMode = null; // just backing out of How to fly
    } else {
      this.lesson = 'skipped';
      saveFlag(CONFIG.LESSON_KEY, 'skipped');
      track('tutorial_step', 1, 'skipped');
    }
    this.resetRound();
  }

  // How to fly (title screen): the next flight is the guided one again.
  replayIntro() {
    if (this.state !== 'title' || !CONFIG.GUIDED_FLIGHT) return;
    this.forceMode = 'guided';
    this.resetRound();
  }

  // Switch the round's noise, NEPA and gusts on or off, as the course says
  // for the gaps cleared so far.
  applyCourse() {
    const passed = this.obstacles.passedCount;
    this.noise.enabled = this.course.noiseOn(passed);
    this.nepa.enabled = this.course.nepaOn(passed);
    this.nepa.minBites = this.course.nepaMinBites();
    this.nepa.gustMult = this.course.gustMult();
  }

  // Whether this round can set a best and post a score: the normal game only,
  // never guided, Small small, practice, recording or debug rounds.
  // Phase 2.5: the corridor is unranked at launch (CORRIDOR.RANKED).
  ranked() {
    const mode = this.roundMode === 'classic' || (this.roundMode === 'corridor' && CONFIG.CORRIDOR.RANKED);
    return mode && !this.debugRound && !this.recording;
  }

  // Start the round: the first flap after the title or "tap to fly" screen.
  startPlaying() {
    this.state = 'playing';
    this.forceMode = null;
    if (this.debug) this.debugRound = true;
    if (this.roundMode === 'daily') {
      // The launch tap: today's try is spent. If another tab launched it
      // first, this flight carries on as practice.
      this.official = true;
      daily.launch().then((ok) => {
        if (!ok && this.official && this.roundMode === 'daily') {
          this.official = false;
          this.roundMode = 'dailyPractice';
          this.popup(CONFIG.DAILY.OTHER_TAB, '#ffe08a');
        }
      });
    }
    if (this.ui && this.ranked()) {
      // The run token is bound to the mode, the rules version and the room.
      const run = { mode: this.roundMode, rules: CONFIG.rulesVersion() };
      if (this.room) run.room = this.room.id;
      this.run = online.startRun(run);
    }
    track('round_start', undefined, undefined, { mode: this.mode(), first: sessions.first });
    // quick_retry: ms from the last crash to this flap (up to 100 s, the most the
    // Worker takes); the label says whether that crash had QUICK_RETRY's timing.
    if (this.crashAt) {
      track('quick_retry', Math.min(100000, performance.now() - this.crashAt), this.quick ? 'quick' : 'normal', { mode: this.mode() });
      this.crashAt = 0;
    }
    this.flap();
  }

  restartLockMs() {
    if (this.quickCard) return CONFIG.RETRY.LOCK_MS;
    return CONFIG.GAME_FEEL ? CONFIG.FEEL.RESTART_LOCK_MS : CONFIG.RESTART_LOCK_MS;
  }

  // Back to "tap to fly" for a new round, from the game over screen.
  // `now`: a button on the card (Practise this room, Back to the normal game)
  // that already waited out the lock.
  restart(now = false) {
    if (this.state !== 'gameover') return;
    if (!now && performance.now() - this.gameOverAt < this.restartLockMs()) return;
    audio.stopVoices(); // don't let a voice line run into the new round
    if (this.ui) this.ui.hideGameOver();
    this.resetRound();
    this.state = 'ready';
  }

  // ---- Input ----

  // One press = one action. Buttons consume the press, so they never also flap.
  press(x, y) {
    audio.unlock();
    // Mute button works in every state and does nothing else.
    if (inRect(x, y, MUTE_BTN)) {
      audio.toggleMute();
      return;
    }
    switch (this.state) {
      case 'title':
      case 'ready':
        if (this.ui && this.ui.blocking()) return; // leaderboard is open
        this.startPlaying();
        break;
      case 'playing':
        this.flap();
        break;
      case 'paused':
        // The whole screen is the Resume button: resume only, no flap.
        this.state = 'playing';
        audio.resumeAll();
        break;
      case 'gameover':
        if (this.ui) {
          // The HTML card has its own buttons; a tap or Space elsewhere restarts.
          if (!this.ui.blocking()) this.restart();
          return;
        }
        // Share fires on release (browsers only allow the share sheet from a
        // completed tap), so here the press is just held for release().
        if (inRect(x, y, SHARE_BTN)) {
          this.sharePressed = true;
          return;
        }
        // The Restart button, or a tap anywhere else: restart only, never a flap.
        // The new round waits on the "ready" screen for its first flap.
        this.restart();
        break;
      default:
        break; // dying: ignore
    }
  }

  // Pointer / key released. Only the Share button acts on release.
  release(x, y) {
    const pressed = this.sharePressed;
    this.sharePressed = false;
    if (pressed && this.state === 'gameover' && inRect(x, y, SHARE_BTN)) this.share();
  }

  // Phone share sheet if there is one, otherwise copy the message and link.
  // Each score gets its own link (e.g. https://amoskito.app/?s=86). It opens
  // the same page, but WhatsApp caches link previews per exact link, so a
  // fresh link makes it fetch a fresh preview instead of reusing an old,
  // failed one.
  share() {
    const text = shareMessage(this.score);
    const url = `${CONFIG.SHARE_URL}?s=${this.score}`;
    if (navigator.share) {
      navigator.share({ title: document.title, text, url }).catch((e) => {
        // Cancelled by the player: do nothing. Any other failure: copy instead.
        if (!e || e.name !== 'AbortError') this.copyShare(text, url);
      });
      return;
    }
    this.copyShare(text, url);
  }

  copyShare(text, url) {
    const full = [text, url].filter(Boolean).join(' ');
    const done = (ok) => this.showToast(ok ? 'Link copied!' : 'Could not copy the link');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(full).then(() => done(true), () => done(legacyCopy(full)));
    } else {
      done(legacyCopy(full));
    }
  }

  showToast(text) {
    if (this.ui) { this.ui.toast(text, CONFIG.TOAST_MS); return; }
    this.toast = text;
    this.toastUntil = performance.now() + CONFIG.TOAST_MS;
  }

  flap() {
    // Phase 2.4: dizzy from the spray, flaps are at half strength.
    this.mosquito.flap(this.dizzyT > 0 ? CONFIG.TRICKY.SPRAY.DIZZY_FLAP : 1);
    this.guide.onFlap(this.mosquito);
    if (this.watch && this.noise.swat && this.noise.swat.phase === 'warning') this.watch.tapped = true;
    audio.flap();
    this.noise.flap(this.mosquito.x, this.mosquito.y); // every flap wakes Oga a little
  }

  shake(px, s) {
    this.shakePx = px;
    this.shakeDur = s;
    this.shakeT = s;
  }

  toggleMute() {
    audio.unlock();
    audio.toggleMute();
  }

  toggleDebug() {
    this.debug = !this.debug;
    if (this.debug && this.state === 'playing') this.debugRound = true;
  }

  // Debug (N key): start the NEPA event now.
  debugNepa() {
    if (this.state !== 'playing') return;
    this.debugRound = true;
    this.nepa.trigger();
  }

  // Debug (keys 1-5): this tricky obstacle is the next pair made.
  debugTricky(kind) {
    if (this.state !== 'playing' || !this.course.trickyOn()) return;
    this.debugRound = true;
    this.obstacles.tricky.force = kind;
  }

  // Debug (W key): the sleeper swats now, at Amos's height.
  // L (Phase 2.5): the landlord comes now (once NEPA and any swat are done).
  debugLandlord() {
    if (this.state !== 'playing' || !this.landlord) return;
    this.debugRound = true;
    this.landlord.force();
  }

  debugSwat() {
    if (this.state !== 'playing' || !this.noise.on || this.noise.swat) return;
    this.debugRound = true; // a debug key: this round sets no best and posts no score
    this.noise.startSwat(this.mosquito.y, true);
    this.watch = watchSwat(this.noise.swat);
    audio.play('whoosh');
    track('swat_warning');
  }

  onHidden() {
    if (this.state === 'playing') {
      this.state = 'paused';
      audio.pauseAll();
    }
  }

  // ---- Update (fixed step) ----

  update(dt) {
    this.time += dt;
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.fanHintT = Math.max(0, this.fanHintT - dt);
    this.noiseHintT = Math.max(0, this.noiseHintT - dt);
    this.noise.updateRings(dt);
    this.bedLift = this.state === 'title' ? 1 : Math.max(0, this.bedLift - dt / CONFIG.TITLE_BED_DROP_S);
    const m = this.mosquito;

    switch (this.state) {
      case 'title':
      case 'ready':
        m.hover(dt, this.time);
        break;

      case 'playing': {
        const before = this.score;
        // +3 when the light cuts. A seeded room's first light waits for gaps
        // cleared, not Bites, so a dodge bonus can't move it.
        // Phase 2.4: NEPA waits while a tricky obstacle is ahead; no swat
        // starts if its clap could come while Amos passes one.
        this.nepa.hold = this.obstacles.trickyPending();
        // (The Wake Oga drill's only swat is the ear's.)
        this.noise.hold = !!this.drill || this.obstacles.trickyNear(this.obstacles.speed * (CONFIG.SWAT_WARNING_S + CONFIG.SWAT_CLAP_S));
        // Phase 2.5: the landlord never overlaps NEPA, a swat or a pair.
        if (this.landlord) {
          this.landlord.pre(dt, { quiet: this.nepa.state === 'idle' && !this.noise.swat }, this.obstacles);
          if (this.landlord.busy()) {
            this.nepa.hold = true;
            this.noise.hold = true;
          }
        }
        const bonus = this.nepa.update(dt, this.roundSeed !== null ? this.obstacles.passedCount : this.score);
        const prevY = m.y;
        m.update(dt, this.nepa.gust()); // gusts move position, not flap speed
        this.obstacles.setBites(this.score); // difficulty ramp
        const passed = this.obstacles.update(dt, m.hitbox.x);
        const landlord = this.landlord ? this.noteLandlord(dt) : 0;
        if (!this.drill) this.score += passed + bonus + landlord; // the drill has no Bites
        this.nepaBites += bonus;
        if (passed) this.onPassed();
        this.noteTricky(dt);
        this.guide.update(dt, this.obstacles);
        const ev = this.updateNoise(dt);
        this.noteFirsts();
        const hit = this.checkHit();
        if (hit && !this.forgive(hit)) {
          this.startDeath(hit);
          break;
        }
        if (this.drill) {
          this.stepDrill(dt, prevY, ev);
          break;
        }
        if (bonus) this.nepaCount += 1;
        if (ev.ended && !ev.debug) {
          this.dodges += 1;
          this.payDodge();
        }
        this.noteMilestones(before);
        this.noteProgress();
        break;
      }

      case 'dying':
        this.updateDeath(dt);
        if (this.wahala) this.wahala.t -= dt;
        break;

      default:
        break; // paused, gameover: frozen
    }

    this.pulseT = Math.max(0, this.pulseT - dt);
    for (const p of this.popups) p.t -= dt;
    this.popups = this.popups.filter((p) => p.t > 0);
    // GAME_FEEL: from 100 Bites the window fades to dawn over 3 s (and stays
    // until the next round).
    if (CONFIG.GAME_FEEL && this.score >= CONFIG.FEEL.DAWN_AT) this.dawnT = Math.min(1, this.dawnT + dt / 3);

    // Continuous sounds follow the game state.
    const alive = this.state === 'title' || this.state === 'ready' || this.state === 'playing';
    audio.update({
      buzz: alive,
      flying: this.state === 'playing',
      asleep: !this.sleeperAwake(),
      breathPhase: this.breathPhase(),
      dark: !this.nepa.isLit(),
      quiet: this.roundMode === 'chill',
    });
  }

  // Noise meter and the sleeper's swat (src/noise.js). Frozen while dying,
  // because this only runs while playing.
  updateNoise(dt) {
    const ev = this.noise.update(dt, { lit: this.nepa.isLit(), amosY: this.mosquito.y });
    if (ev.started) {
      audio.play('whoosh');
      track('swat_warning');
      this.watch = watchSwat(this.noise.swat);
      if (!this.swatSeen) {
        this.swatSeen = true;
        track('swat_seen', this.obstacles.passedCount + 1, undefined, { mode: this.mode() });
      }
      // SWAT_TEACH: the player's first real swat, once ever.
      if (CONFIG.SWAT_TEACH && !this.taught && !this.recording) {
        this.taught = true;
        saveFlag(CONFIG.TEACH.KEY);
        this.teach = { spot: null };
      }
    }
    if (this.watch && this.noise.swat) stepWatch(this.watch, this.mosquito.hitbox, this.noise.band());
    if (ev.clap) {
      audio.play('clap');
      this.shake(CONFIG.SWAT_SHAKE_PX, CONFIG.SWAT_SHAKE_S);
    }
    if (ev.ended) {
      if (!this.drill) track('swat_dodged'); // the clap closed without him in it
      this.watch = null;
      this.teach = null;
    }
    return ev;
  }

  // BUZZ_DRILL: the rest of a playing step, once Amos has hit nothing.
  stepDrill(dt, prevY, ev) {
    const D = CONFIG.DRILL;
    if (ev.ended) {
      this.drill.dodge();
      audio.play(D.VOICES.SLAP);
    }
    const did = this.drill.step(dt, { obstacles: this.obstacles, m: this.mosquito, prevY, noise: this.noise });
    if (did === 'touch') {
      this.noise.startSwat(this.mosquito.y);
      this.watch = watchSwat(this.noise.swat);
      audio.play('whoosh');
    } else if (did === 'tired') audio.play(D.VOICES.TIRED);
    else if (did === 'done') {
      this.crashCause = null; // nothing hit him
      this.crashSmoke = false;
      this.quick = false;
      this.enterGameOver();
    }
  }

  // Phase 2.5: the landlord's doors move and slam; returns Bites earned (+3
  // for clearing the last door).
  noteLandlord(dt) {
    const L = CONFIG.CORRIDOR.LANDLORD;
    this.doorHintT = Math.max(0, this.doorHintT - dt);
    this.landlord.post(dt, this.obstacles.speed, this.mosquito.hitbox, this.obstacles);
    let bites = 0;
    for (const e of this.landlord.take()) {
      if (e.sound) audio.play(e.sound);
      if (e.shake) this.shake(L.SLAM_SHAKE_PX, L.SLAM_SHAKE_S);
      if (e.bonus) bites += e.bonus;
    }
    if (!this.doorHintSeen && this.landlord.lateShowing()) {
      this.doorHintSeen = true;
      saveFlag(L.HINT_KEY);
      this.doorHintT = L.HINT_S;
    }
    if (bites) audio.play('chime');
    this.landlordBites += bites;
    return bites;
  }

  // Phase 2.4: the tricky obstacles' sounds, first-meeting cards and the spray cloud.
  noteTricky(dt) {
    for (const e of this.obstacles.takeEvents()) {
      if (e.sound) audio.play(e.sound);
      if (e.seen) this.meetWahala(e.seen);
    }
    if (this.wahala) {
      this.wahala.t -= dt;
      if (this.wahala.t <= 0) this.wahala = null;
    }
    const S = CONFIG.TRICKY.SPRAY;
    this.dizzyT = Math.max(0, this.dizzyT - dt);
    const cloud = this.obstacles.cloudAt(this.mosquito.hitbox);
    if (cloud) {
      this.dizzyT = S.DIZZY_S;
      if (!cloud.voiced) {
        cloud.voiced = true;
        audio.play(CONFIG.TRICKY.VOICES.spray);
      }
    }
    this.mosquito.dizzy = this.dizzyT;
  }

  // A tricky obstacle's first-meeting card, once ever on this phone.
  meetWahala(kind) {
    if (!CONFIG.TRICKY.CARDS[kind]) return;
    let met = [];
    try {
      met = JSON.parse(localStorage.getItem(CONFIG.WAHALA_KEY) || '[]');
    } catch (e) {
      met = [];
    }
    if (!Array.isArray(met)) met = [];
    if (met.includes(kind)) return;
    met.push(kind);
    try {
      localStorage.setItem(CONFIG.WAHALA_KEY, JSON.stringify(met));
    } catch (e) {
      // Storage blocked: the card shows again next visit.
    }
    this.wahala = { kind, t: CONFIG.TRICKY.CARD_S };
  }

  // Pairs cleared this step: the guided flight's moments, and what the course
  // switches on as the gaps go by.
  onPassed() {
    const count = this.obstacles.passedCount;
    if (this.roundMode === 'guided' && this.guide.onGap(count)) {
      audio.play('tick');
      if (!this.lesson) track('tutorial_step', count, 'done');
      if (count === CONFIG.GUIDED.GUIDED_GAPS && !this.lesson) {
        this.lesson = 'done';
        saveFlag(CONFIG.LESSON_KEY, 'done');
      }
    }
    this.applyCourse();
  }

  // A hit that doesn't end the round. Returns true if forgiven:
  //   - blinking after Small small's free knock: nothing hurts but the floor,
  //     which bounces him;
  //   - a guided flight's first floor touch, before gap 1: one bounce, "Tap now!";
  //   - Small small's free knock (levels 2 and 3), once a round.
  forgive(hit) {
    const m = this.mosquito;
    if (m.blink > 0) {
      if (hit === 'floor') this.bounceUp();
      return true;
    }
    if (hit === 'floor' && !this.guide.floorBounced && this.course.floorBounce(this.obstacles.passedCount)) {
      this.guide.floorBounced = true;
      this.bounceUp();
      this.popup(CONFIG.GUIDED.TEXT.floor, '#ffe08a');
      return true;
    }
    if (hit !== 'swat' && !this.knockUsed && this.course.freeKnock()) {
      this.knockUsed = true;
      m.blink = CONFIG.LEARNER.KNOCK_BLINK_S;
      // Off the top line: knocked down; anything else: bounced up.
      if (this.hitTop) m.vy = -CONFIG.FLAP_PUSH * 0.5;
      else this.bounceUp();
      this.shake(CONFIG.SHAKE_PX * 0.5, CONFIG.SHAKE_S * 0.6);
      audio.play('thud');
      audio.play('shakeBody', 0.1);
      this.popup(CONFIG.LEARNER.KNOCK_TEXT, '#ffe08a');
      return true;
    }
    return false;
  }

  bounceUp() {
    const m = this.mosquito;
    const hb = m.hitbox;
    m.y -= Math.max(0, hb.y + hb.h - CONFIG.FLOOR_Y + 1); // off the floor
    m.vy = CONFIG.FLAP_PUSH;
  }

  // A short line under the score for POPUP_S seconds.
  popup(text, color = '#fff', sub = '') {
    this.popups.push({ text, color, sub, t: CONFIG.POPUP_S });
  }

  // DODGE_REWARD: the swat's full clap closed without Amos in it (never the W
  // key's). +2 Bites, at most twice a round, at least 3 gaps apart.
  payDodge() {
    if (!CONFIG.DODGE_REWARD) return;
    const gaps = this.obstacles.passedCount;
    const paid = this.dodgesPaid < CONFIG.DODGE_REWARD_MAX && gaps - this.lastPaidGaps >= CONFIG.DODGE_MIN_GAPS;
    if (!paid) {
      this.popup(CONFIG.DODGE_TEXT, '#ffb02e');
      return;
    }
    const first = this.dodgesPaid === 0;
    this.dodgesPaid += 1;
    this.lastPaidGaps = gaps;
    this.score += CONFIG.DODGE_REWARD_BITES;
    this.dodgeBites += CONFIG.DODGE_REWARD_BITES;
    this.popup(`+${CONFIG.DODGE_REWARD_BITES} · ${CONFIG.DODGE_TEXT}`, '#ffd23f', first ? CONFIG.DODGE_VOICE_TEXT : '');
    if (first) audio.play('eNoCatchAm');
    track('dodge_reward', this.dodgesPaid);
  }

  // Phase 2.3: the round as the progress save sees it.
  progressRound() {
    const easy = ['learner', 'chill', 'guided'].includes(this.roundMode);
    return {
      id: this.roundId,
      bites: this.score,
      gaps: this.obstacles.passedCount,
      nepa: this.nepaCount,
      quiet: this.woke ? this.quietBites : this.score,
      kind: easy ? 'easy' : 'normal',
    };
  }

  // Write the round's Bites as they come, so a refresh mid-round keeps them.
  // Only when something changed: never every frame.
  noteProgress() {
    if (!this.roundId || this.debugRound) return;
    if (!this.woke && this.noise.awake()) {
      this.woke = true;
      this.quietBites = this.score;
    }
    if (this.score === this.noted) return;
    this.noted = this.score;
    progress.note(this.progressRound());
  }

  // COSMETICS: put on what the save says Amos wears.
  refreshWear() {
    this.mosquito.wear = CONFIG.COSMETICS ? wornList(progress.worn()) : [];
    if (this.mosquito.wear.includes('wings')) loadGold();
  }

  // GAME_FEEL: a chime and a pulse on the score every 10 Bites, bigger at 50
  // and 100; at 100 the window turns to dawn and the rooster crows.
  noteMilestones(before) {
    if (!CONFIG.GAME_FEEL) return;
    const F = CONFIG.FEEL;
    if (Math.floor(this.score / F.MILESTONE_EVERY) <= Math.floor(before / F.MILESTONE_EVERY)) return;
    const big = F.BIG_MILESTONES.some((b) => before < b && this.score >= b);
    this.pulseT = F.PULSE_S;
    this.pulseBig = big;
    audio.play(big ? 'chimeBig' : 'chime');
    if (!this.roosterDone && this.score >= F.DAWN_AT) {
      this.roosterDone = true;
      audio.play('rooster', 0.3);
      this.popup(F.ROOSTER_TEXT, '#ffd9a0');
    }
  }

  // Awake while NEPA's fan blows, or when the buzzing has him at "Who dey there?!".
  sleeperAwake() {
    if (this.drill && this.drill.phase === 'slap') return true;
    return this.nepa.isSleeperAwake() || this.noise.awake();
  }

  // One-time things a player only needs once: the fan hint the first time
  // NEPA's light comes on, and unlocking the title screen's Daily Room card.
  noteFirsts() {
    if (this.drill) return; // practice: it never uses up a first
    if (!this.fanHintSeen && this.nepa.state === 'lit') {
      this.fanHintSeen = true;
      this.fanHintT = CONFIG.FAN_HINT_S;
      saveFlag(CONFIG.FAN_HINT_KEY);
    }
    if (this.noise.on && !this.noiseHintSeen && this.noise.stage() !== 'zzz') {
      this.noiseHintSeen = true;
      this.noiseHintT = CONFIG.NOISE_HINT_S;
      saveFlag(CONFIG.NOISE_HINT_KEY);
    }
    if (!this.veteran && this.score >= CONFIG.SHOW_DAILY_BITES) {
      this.veteran = true; // takes effect on the next visit's title screen
      saveFlag(CONFIG.VETERAN_KEY);
    }
  }

  // 0..2π over one breath; the sleeper swells (and snores) in the first half.
  breathPhase() {
    return ((this.time / CONFIG.BREATH_PERIOD_S) % 1) * Math.PI * 2;
  }

  // Game-over line, chosen by what Amos crashed into (see GAME_OVER_LINES in
  // config.js). Light on: the "lit" group only. Otherwise: the cause's group
  // plus the general group. A swat uses the swat group only, light or not.
  // Never the same line twice in a row when there's another to choose.
  pickGameOverLine(cause, lit) {
    const groups = CONFIG.GAME_OVER_LINES;
    // The swaying line: the clothes or bedpost group, by which half he hit.
    const group = cause === 'line' ? (this.crashTop ? 'clothes' : 'bedpost') : cause;
    let pool = cause === 'swat' ? (groups.swat || []).slice()
      : lit && groups.lit && groups.lit.length
      ? groups.lit.slice()
      : [...(groups[group] || []), ...(groups.general || [])];
    if (pool.length > 1) pool = pool.filter((l) => l !== this.lastLine);
    if (!pool.length) { this.gameOverLine = ''; return; }
    this.gameOverLine = pool[Math.floor(Math.random() * pool.length)];
    this.lastLine = this.gameOverLine;
  }

  // What Amos hit this step: 'floor', 'clothes', 'bedpost', 'coil', 'swat' or
  // null. A hit on the coil's smoke is 'coil', with this.hitSmoke set.
  // Phase 2.4: 'line', 'net', 'bat', 'gecko', or 'spray' (Oga's hand and can).
  checkHit() {
    const m = this.mosquito;
    this.hitSmoke = false;
    this.hitTop = false;
    if (m.touchingFloor()) return 'floor';
    const hb = m.hitbox;
    if (this.noise.clapping() && boxesOverlap(hb, this.noise.band())) return 'swat';
    const smokeDeadly = this.course.smokeDeadly(this.obstacles.passedCount);
    const inset = CONFIG.GAME_FEEL ? CONFIG.FEEL.CORNER_INSET : 0;
    for (const b of this.obstacles.hitboxes()) {
      if (b.smoke && !smokeDeadly) continue; // harmless smoke: Small small 2-3, a guided opening
      if (overlapsInset(hb, b, inset)) {
        this.hitSmoke = !!b.smoke;
        this.hitTop = !!b.top;
        return b.key;
      }
    }
    for (const e of this.obstacles.ellipses()) {
      if (boxInEllipse(hb, e)) return e.key; // the bat's racket head, while it sweeps
    }
    if (this.landlord && this.landlord.hit(hb)) return 'door'; // an open door's panel (Phase 2.5)
    return null;
  }

  startDeath(cause = 'floor') {
    // Remember what he hit, and whether NEPA's light was on, for the game-over line.
    this.crashCause = cause;
    this.crashSmoke = cause === 'coil' && !!this.hitSmoke; // counted apart in round_end
    this.crashLit = this.nepa.isLit();
    this.crashTop = !!this.hitTop;
    if (cause === 'swat' && this.watch) this.watch.y = this.mosquito.y; // before the death sequence moves him
    // QUICK_RETRY: which crash of the session this is, and whether its daze is short.
    if (this.crashes.session !== sessions.count) this.crashes = { session: sessions.count, n: 0 };
    this.crashes.n += 1;
    const R = CONFIG.RETRY;
    this.quick = !!CONFIG.QUICK_RETRY && !this.recording && R.MODES.includes(this.roundMode) && this.crashes.n >= R.FROM_CRASH;
    this.crashAt = performance.now();
    this.crispy = cause === 'bat'; // Phase 2.4: burnt, from the spin to the share card
    this.dizzyT = 0;
    this.mosquito.dizzy = 0;
    this.state = 'dying';
    this.deathT = 0;
    this.mosquito.vy = 0;
    // A swat holds Amos hidden inside the clapped hands until they open.
    this.swatHold = cause === 'swat';
    this.swatC = this.swatHold ? this.noise.swat.c : 0;
    this.noise.clearRings(); // no buzz rings once he's down
    this.shake(CONFIG.SHAKE_PX, CONFIG.SHAKE_S);
    audio.stopVoices(); // cut any NEPA line so it doesn't talk over the crash line
    const swat = cause === 'swat';
    if (!swat) audio.play(cause === 'bat' ? 'zap' : 'thud'); // a swat already made its clap; the bat zaps
    audio.play('buzzFall');
    const T = CONFIG.TRICKY;
    const voice = swat ? 'demDonSlapYou' : cause === 'bat' ? T.VOICES.bat : cause === 'gecko' ? T.GECKO.VOICE : 'youNoSeeRoad';
    audio.play(voice, CONFIG.VOICE_AFTER_CRASH_S);
  }

  updateDeath(dt) {
    const m = this.mosquito;
    if (this.swatHold) {
      // Hands shut: Amos is hidden. When they open, the death sequence
      // starts with him at the band's centre.
      if (!this.noise.finishClap(dt)) return;
      this.swatHold = false;
      m.y = this.swatC;
      m.vy = 0;
      return;
    }
    this.deathT += dt;
    const flash = CONFIG.DEATH_FLASH_MS / 1000;
    const spinEnd = flash + CONFIG.DEATH_SPIN_S;
    const dazedEnd = spinEnd + (this.quick ? CONFIG.RETRY.DAZED_S : CONFIG.DEATH_DAZED_S);

    if (this.deathT < flash) return; // frozen mid-flap

    if (this.deathT < spinEnd) {
      const p = (this.deathT - flash) / CONFIG.DEATH_SPIN_S;
      m.angle = p * CONFIG.DEATH_SPIN_TURNS * Math.PI * 2;
      m.vy = Math.min(m.vy + CONFIG.GRAVITY * dt, CONFIG.MAX_FALL_SPEED);
      m.y = Math.min(m.y + m.vy * dt, CONFIG.FLOOR_Y - ASSETS.mosquito.drawH / 2);
      return;
    }

    m.angle = 0;
    if (this.deathT >= dazedEnd) this.enterGameOver();
  }

  enterGameOver() {
    this.state = 'gameover';
    this.gameOverAt = performance.now();
    this.quickCard = false;
    this.pickGameOverLine(this.crashCause, this.crashLit);
    if (this.drill) {
      this.endDrill();
      return;
    }
    const ranked = this.ranked();
    const target = this.closeTarget(); // before this round can become the best
    if (ranked && this.score > this.best) {
      this.best = this.score;
      this.newBest = true;
      saveBest(this.best);
    }
    if (!this.recording) {
      this.rounds += 1;
      saveFlag(CONFIG.ROUNDS_KEY, String(this.rounds));
    }
    track('round_end', this.score, undefined, {
      mode: this.mode(),
      first: sessions.first,
      gaps: this.obstacles.passedCount,
      cause: this.crashSmoke ? 'smoke' : this.crashCause,
    });
    if (this.noise.on) track('meter_peak', this.noise.peak);
    if (this.crashCause === 'swat') track('swat_death', this.score);
    if (this.newBest) track('new_best', this.score);
    const dailyMode = this.isDailyMode();
    if (!dailyMode) {
      this.noteTips();
      this.noteLearner();
    } else {
      this.tip = '';
      this.offer = false;
      this.learnerMove = null;
    }
    // Fly again listens sooner, unless the card has the offer or the name box on it.
    this.quickCard = this.quick && !this.offer && !(this.newBest && !online.player);
    const cause = this.crashSmoke ? 'smoke' : this.crashCause;
    const result = {
      room: this.dailyRoom ? this.dailyRoom.room : 0,
      score: this.score,
      gaps: this.obstacles.passedCount,
      dodges: this.dodges,
      nepa: this.nepaCount,
      cause,
    };
    if (this.official) {
      if (this.debugRound) daily.spoil(); // debug keys: the try is spent, the result doesn't count
      else daily.finish(result);
    }
    if (this.roundMode === 'challenge' && this.challenge) this.challengeResult = this.challengeText();
    this.progressNews = null;
    if (this.roundId && !this.debugRound) {
      this.progressNews = progress.finish({
        ...this.progressRound(),
        classic: ranked,
        daily: this.official ? this.score : null,
        learnerUp: this.learnerMove === 'down' || this.learnerMove === 'graduated',
      });
      if (CONFIG.COSMETICS) this.refreshWear();
    }
    if (this.ui) {
      this.ui.showGameOver({
        daily: dailyMode ? { ...result, official: this.official, debug: this.debugRound } : null,
        challengeResult: this.challengeResult,
        canChallenge: !!this.challengeLink() && !this.debugRound,
        score: this.score,
        best: this.best,
        newBest: this.newBest,
        line: this.tip || this.gameOverLine,
        tip: !!this.tip,
        headline: this.headline(),
        run: ranked ? (this.run || Promise.resolve(null)) : null,
        ranked,
        label: this.modeLabel(),
        breakdown: this.breakdown(),
        offer: this.offer,
        learnerMove: this.learnerMove,
        level: this.learner.level,
        progress: this.progressNews,
        recap: this.recap(),
        close: target ? closeText(this.score, target) : '',
      });
    }
  }

  // SWAT_RECAP: what the clap caught, for the card { text, ...the watch }, or null.
  recap() {
    if (!CONFIG.SWAT_RECAP || this.crashCause !== 'swat' || !this.watch) return null;
    return { ...this.watch, text: recapText(this.watch) };
  }

  // SO_CLOSE: the score to beat, in normal and challenge rounds; 0 for none.
  closeTarget() {
    if (!CONFIG.SO_CLOSE || this.debugRound || this.recording) return 0;
    if (this.roundMode === 'challenge' && this.challenge) return this.challenge.score;
    return this.roundMode === 'classic' ? this.best : 0;
  }

  // BUZZ_DRILL: the drill's own card and counters. Nothing else is kept.
  endDrill() {
    const D = CONFIG.DRILL;
    const before = loadFlag(D.DONE_KEY) ? 1 : 0;
    const result = this.drill.dodged ? 'dodged' : this.crashCause === 'swat' ? 'caught' : this.crashCause ? 'crashed' : 'skipped';
    if (result === 'dodged') saveFlag(D.DONE_KEY);
    track('round_end', 0, undefined, {
      mode: this.mode(),
      first: sessions.first,
      gaps: this.obstacles.passedCount,
      cause: this.crashSmoke ? 'smoke' : this.crashCause,
    });
    track('drill_result', before, result, { mode: this.mode() }); // n: 1 if they had already done it once
    this.newBest = false;
    this.offer = false;
    this.tip = '';
    this.learnerMove = null;
    this.progressNews = null;
    if (!this.ui) return;
    const [headline, line] = D.CARD[result] || [this.headline(), this.gameOverLine];
    this.ui.showGameOver({
      score: 0, best: 0, newBest: false, headline, line, run: null, ranked: false, label: D.LABEL, drill: true, recap: this.recap(),
    });
  }

  // CRASH_TIPS, while the best is under 3: a tip for what he hit in place of
  // the game over line; and after two crashes in a row at the same gap of the
  // opening, the next round replays it with the guide line ('practice').
  noteTips() {
    this.tip = '';
    // Only for a player who is still struggling: best AND this round under 3
    // (a guided round never sets a best, however well it went).
    if (!CONFIG.CRASH_TIPS || this.recording) return;
    if (Math.max(this.best, this.score) >= CONFIG.TIPS_UNTIL_BEST) return;
    if (this.roundMode === 'learner' || this.roundMode === 'chill') return; // Small small has its own lines; Chill has no lessons
    this.tip = CONFIG.TIPS[this.crashCause] || '';
    const gaps = this.obstacles.passedCount;
    const c = this.openingCrashes;
    if (this.roundMode !== 'classic' || gaps >= CONFIG.GUIDED.GUIDED_GAPS) {
      c.gaps = -1;
      c.n = 0;
      return;
    }
    c.n = c.gaps === gaps ? c.n + 1 : 1;
    c.gaps = gaps;
    if (c.n >= CONFIG.REPLAY_AFTER_CRASHES) {
      this.forceMode = 'practice';
      c.gaps = -1;
      c.n = 0;
    }
  }

  // SMALL_SMALL: move between levels after a Small small round, or offer it.
  noteLearner() {
    this.learnerMove = null;
    this.offer = false;
    if (!CONFIG.SMALL_SMALL || this.recording || this.roundMode === 'chill') return;
    if (this.roundMode === 'learner') {
      this.learnerMove = this.learner.afterRound(this.score);
      if (this.learnerMove === 'graduated') {
        track('learner_graduated', this.rounds, 'auto');
        saveFlag(CONFIG.CAP_KEY);
        this.mosquito.cap = !CONFIG.COSMETICS; // with COSMETICS the cap is an outfit (src/progress.js)
        // The normal game has the noise meter Small small never had: show its hint again.
        this.noiseHintSeen = false;
        saveFlag(CONFIG.NOISE_HINT_KEY, null);
        audio.play('graduated', 0.4);
      }
      return;
    }
    // Offered after any other round, guided ones too: a new player who never
    // clears the lesson's 3rd gap would otherwise never be offered it. A good
    // guided round counts like a best, though guided rounds never set one.
    const session = sessions.count;
    const best = Math.max(this.best, this.score);
    if (this.learner.shouldOffer({ rounds: this.rounds, best, session })) {
      this.offer = true;
      this.learner.noteOffered(session);
    }
  }

  // "Yes, make am easy" on the game over card: the next round is Small small.
  acceptLearner() {
    if (!this.offer) return;
    this.offer = false;
    this.forceMode = null; // Small small replaces a pending practice replay
    if (this.lessonPending()) {
      // Small small replaces the unfinished lesson too, for good, so it
      // doesn't come back after graduating (not counted as a skip).
      this.lesson = 'learner';
      saveFlag(CONFIG.LESSON_KEY, 'learner');
    }
    this.learner.accept();
    track('learner_on', this.rounds, 'auto');
  }

  // "I go manage".
  declineLearner() {
    if (!this.offer) return;
    this.offer = false;
    this.learner.decline(sessions.count);
  }

  // "You beat Zamai by 4!", after a Beat my round flight.
  challengeText() {
    const B = CONFIG.BEAT;
    const c = this.challenge;
    const d = this.score - c.score;
    const t = d > 0 ? B.WON : d < 0 ? B.LOST : B.TIE;
    return t.replace('{name}', c.name || B.FRIEND).replace('{d}', String(Math.abs(d)));
  }

  // "18 gaps + 3 NEPA + 2 dodge = 23 Bites" (DODGE_REWARD), when there are bonuses.
  breakdown() {
    if (!CONFIG.DODGE_REWARD || (!this.nepaBites && !this.dodgeBites && !this.landlordBites)) return '';
    return breakdownText({ gaps: this.obstacles.passedCount, nepa: this.nepaBites, dodge: this.dodgeBites, score: this.score, landlord: this.landlordBites });
  }

  // The tag shown on unranked modes ('' for the normal game).
  modeLabel() {
    const room = this.dailyRoom ? this.dailyRoom.room : '';
    if (this.roundMode === 'daily') return CONFIG.DAILY.LABEL.replace('{n}', room);
    if (this.roundMode === 'dailyPractice') return CONFIG.DAILY.PRACTICE_LABEL.replace('{n}', room);
    if (this.roundMode === 'challenge') return CONFIG.BEAT.LABEL;
    if (this.roundMode === 'guided' || this.roundMode === 'practice') return CONFIG.GUIDED.LABEL;
    if (this.roundMode === 'learner') return CONFIG.LEARNER.LABEL;
    if (this.roundMode === 'chill') return CONFIG.CHILL.LABEL;
    if (this.roundMode === 'drill') return CONFIG.DRILL.LABEL;
    if (this.roundMode === 'corridor' && !CONFIG.CORRIDOR.RANKED) return CONFIG.CORRIDOR.LABEL;
    return '';
  }

  // The round's mode, for the usage counters (Daily practice counts as practice).
  mode() {
    return this.roundMode === 'dailyPractice' ? 'practice' : this.roundMode;
  }

  headline() {
    if (this.crashCause === 'swat') return 'Dem don slap you!';
    return CONFIG.TRICKY.HEADLINES[this.crashCause] || 'You no see road?!';
  }

  // ---- Draw ----

  draw(ctx) {
    // Layers: room (darkened) -> obstacles -> Amos -> score, text and buttons.
    // The crash shakes the world layers only; text and buttons stay steady.
    // A sheet over the title screen (Daily Room, Rooms, Missions, Wardrobe):
    // only the darkened room stays behind it, so nothing is half-covered.
    const covered = this.state === 'title' && !!this.ui && this.ui.sheetOpen();
    ctx.save();
    if (this.shakeT > 0) {
      const k = this.shakeT / this.shakeDur;
      const amp = this.shakePx * k;
      const zoom = 1 + (2 * this.shakePx) / W; // hide the edges while shaking
      ctx.translate(W / 2 + Math.sin(this.time * 97) * amp, H / 2 + Math.cos(this.time * 83) * amp);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H / 2);
    }
    this.drawRoom(ctx);
    if (this.noise.on && this.state !== 'title' && this.state !== 'gameover') {
      if (!this.drill || this.drill.phase !== 'slap') this.noise.drawBubble(ctx, this.time); // over the sleeper, behind the obstacles
    }
    this.nepa.drawWind(ctx); // behind the obstacles, so it never hides them
    this.obstacles.draw(ctx, { lit: this.nepa.isLit(), sway: this.nepa.clothesSway() });
    if (this.drill && this.state !== 'gameover') this.drill.drawEar(ctx, this.obstacles); // Phase 3
    if (this.landlord) this.landlord.drawDoors(ctx, this.nepa.isLit()); // Phase 2.5
    if (this.state === 'playing' || this.state === 'ready' || this.state === 'paused') {
      this.guide.drawWorld(ctx, { obstacles: this.obstacles, mosquito: this.mosquito, course: this.course });
    }

    if (this.state !== 'gameover' && !covered) {
      const flashS = CONFIG.DEATH_FLASH_MS / 1000;
      const dying = this.state === 'dying';
      // On the title screen he's drawn higher, clear of "Tap to fly", and
      // comes down as the round starts. Only the drawing: his place and
      // hitbox are the same as ever.
      const rise = (CONFIG.TITLE_HOVER_Y - CONFIG.MOSQUITO_START_Y) * this.bedLift ** 2;
      ctx.save();
      ctx.translate(0, rise);
      this.noise.drawRings(ctx);
      ctx.restore();
      if (!dying) this.noise.drawDanger(ctx); // the warning's red band, behind Amos
      ctx.save();
      ctx.translate(0, rise);
      if (!(dying && this.swatHold)) this.mosquito.draw(ctx, {
        flash: dying && this.deathT < flashS,
        dazed: dying && this.deathT >= flashS + CONFIG.DEATH_SPIN_S,
        crispy: dying && this.crispy && this.deathT >= flashS, // a bat death: burnt from the spin on
      });
      ctx.restore();
      this.obstacles.drawClouds(ctx, { lit: this.nepa.isLit() }); // the spray cloud, over Amos
      // The hands go over Amos and the obstacles. A crash into something else
      // mid-swat takes them away; a swat death keeps the clap on screen.
      if (!dying || this.crashCause === 'swat') this.noise.drawHands(ctx);
    }

    if (this.debug) this.drawHitboxes(ctx);
    ctx.restore();

    switch (this.state) {
      case 'title': if (!covered) this.drawTitle(ctx); break;
      case 'ready': this.drawScore(ctx); this.drawModeTag(ctx); this.drawHint(ctx, 'Tap to fly'); break;
      case 'playing':
      case 'dying': this.drawScore(ctx); this.drawModeTag(ctx); this.drawNepaHud(ctx); this.drawGuideText(ctx); this.drawPopups(ctx); this.drawWahala(ctx); this.drawPhase3(ctx); break;
      case 'paused': this.drawScore(ctx); this.drawModeTag(ctx); this.drawNepaHud(ctx); this.drawPaused(ctx); break;
      case 'gameover': this.drawGameOver(ctx); break;
      default: break;
    }

    if (!covered) this.drawMuteButton(ctx);

    if (this.debug) {
      ctx.fillStyle = '#ff4d4d';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`DEBUG (D) · N = NEPA · W = swat · ${this.landlord ? 'L = landlord' : '1-5 = tricky'}`, 8, H - 10);
    }
  }

  // Speaker icon, top right. Crossed out when muted.
  drawMuteButton(ctx) {
    const b = MUTE_BTN;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.arc(cx, cy, b.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    // Speaker body
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 4);
    ctx.lineTo(cx - 5, cy - 4);
    ctx.lineTo(cx + 1, cy - 9);
    ctx.lineTo(cx + 1, cy + 9);
    ctx.lineTo(cx - 5, cy + 4);
    ctx.lineTo(cx - 10, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    if (audio.muted) {
      ctx.moveTo(cx + 5, cy - 5);
      ctx.lineTo(cx + 12, cy + 5);
      ctx.moveTo(cx + 12, cy - 5);
      ctx.lineTo(cx + 5, cy + 5);
    } else {
      ctx.arc(cx + 2, cy, 6, -0.9, 0.9);
      ctx.moveTo(cx + 2 + 10 * Math.cos(-0.9), cy + 10 * Math.sin(-0.9));
      ctx.arc(cx + 2, cy, 10, -0.9, 0.9);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Fixed bedroom background with the fan and sleeper on it. Only this layer
  // is darkened; obstacles and Amos are drawn on top afterwards.
  drawRoom(ctx) {
    const room = this.room; // Phase 2.5: the corridor, or null for the bedroom
    drawAsset(ctx, room ? room.bg : 'bg_room', { x: 0, y: 0, w: W, h: H });

    // Fan: spinning image and a ~1 px shake while the power is on.
    const fanKey = this.nepa.isFanOn() ? 'fan_spin' : 'fan_still';
    const shake = this.nepa.fanShake(this.time);
    drawAsset(ctx, fanKey, {
      x: CONFIG.FAN_RIGHT_X - CONFIG.FAN_W + shake.x,
      y: CONFIG.FAN_BASE_Y - CONFIG.FAN_H + shake.y,
      w: CONFIG.FAN_W,
      h: CONFIG.FAN_H,
    });

    // Sleeper breathing: the asleep image swells taller from the bed legs
    // (the corridor's neighbour, from his mat).
    const s = room ? room.sleeper : { x: CONFIG.SLEEPER_X, bottom: CONFIG.SLEEPER_LEGS_Y, w: CONFIG.SLEEPER_W, h: CONFIG.SLEEPER_H };
    let sleeperKey = room ? room.awake : 'sleeper_awake';
    let h = s.h;
    if (!this.sleeperAwake()) {
      sleeperKey = room ? room.asleep : 'sleeper_asleep';
      h *= 1 + CONFIG.BREATH_SWELL * (0.5 - 0.5 * Math.cos(this.breathPhase()));
    }
    // Title screen: the bed sits a little higher, so the bottom buttons never
    // cover him. It eases down as the round starts.
    const lift = (room ? CONFIG.TITLE_BED_LIFT_CORRIDOR : CONFIG.TITLE_BED_LIFT) * this.bedLift ** 2;
    const art = this.drill && this.drill.sleeperArt();
    if (art) ctx.drawImage(art, s.x, s.bottom - s.h - lift, s.w, s.h);
    else drawAsset(ctx, sleeperKey, {
      x: s.x,
      y: s.bottom - h - lift,
      w: s.w,
      h,
    });

    this.nepa.drawUnlitBulb(ctx);
    this.nepa.drawDarkness(ctx);
    if (this.dawnT > 0 && !(room && room.window === false)) this.drawDawn(ctx); // no window, no dawn
  }

  // GAME_FEEL, 100 Bites: the window glass turns to a dawn sky. Over the
  // darkness, so it shows even with the light off.
  drawDawn(ctx) {
    if (!this.dawnSky) this.dawnSky = makeDawnSky();
    const r = CONFIG.FEEL.WINDOW;
    ctx.save();
    ctx.globalAlpha = this.dawnT;
    ctx.drawImage(this.dawnSky, r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  drawText(ctx, text, x, y, size, color = '#fff', align = 'center') {
    ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  drawNepaHud(ctx) {
    this.nepa.drawHud(ctx, (text, x, y, size, color) => this.drawText(ctx, text, x, y, size, color));
    if (this.landlord) {
      this.landlord.drawHud(ctx, (text, x, y, size, color) => this.drawText(ctx, text, x, y, size, color));
      if (this.doorHintT > 0) {
        const L = CONFIG.CORRIDOR.LANDLORD;
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.doorHintT / 0.3, (L.HINT_S - this.doorHintT) / 0.2);
        this.drawText(ctx, L.HINT, W / 2, L.HINT_Y, 20, '#ffe08a');
        ctx.restore();
      }
    }
    if (this.guide.current()) return; // the guided flight's words have the screen to themselves
    if (this.fanHintT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.fanHintT / 0.3, (CONFIG.FAN_HINT_S - this.fanHintT) / 0.2);
      this.drawText(ctx, CONFIG.FAN_HINT_TEXT, W / 2, CONFIG.FAN_HINT_Y, 20, '#9fd3ff');
      ctx.restore();
    }
    if (this.noiseHintT > 0) {
      const y = CONFIG.NOISE_HINT_Y + (this.fanHintT > 0 ? 28 : 0); // under the fan hint if both show
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.noiseHintT / 0.3, (CONFIG.NOISE_HINT_S - this.noiseHintT) / 0.2);
      this.drawText(ctx, CONFIG.NOISE_HINT_TEXT, W / 2, y, 20, '#ffb02e');
      ctx.restore();
    }
  }

  // Phase 3: "Stop tapping!" on the first swat, and the drill's words and star.
  drawPhase3(ctx) {
    if (this.teach && this.noise.swat && this.state === 'playing') {
      const T = CONFIG.TEACH;
      if (!this.teach.spot) {
        ctx.font = `800 ${T.SIZE}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
        this.teach.spot = teachSpot({
          band: this.noise.band(), pairs: this.obstacles.pairs, speed: this.obstacles.speed,
          w: ctx.measureText(T.TEXT).width + 6, h: T.SIZE * 1.2,
          avoid: this.nepa.bannerT > 0 ? [[188, 280]] : [], // "NEPA Took Light!"
        });
      }
      this.drawText(ctx, T.TEXT, this.teach.spot.x, this.teach.spot.y, T.SIZE, T.COLOR);
    }
    if (!this.drill) return;
    this.drill.drawCheek(ctx);
    const words = this.state === 'playing' ? this.drill.words(this.obstacles.passedCount) : '';
    if (words) this.drawText(ctx, words, W / 2, CONFIG.DRILL.HINT_Y, 22, '#ffe08a');
  }

  drawScore(ctx) {
    if (this.drill) return; // no Bites in the drill
    if (this.pulseT > 0) {
      // GAME_FEEL milestone: the score swells and flashes gold, then settles.
      const p = this.pulseT / CONFIG.FEEL.PULSE_S;
      const s = 1 + (this.pulseBig ? 0.35 : 0.2) * Math.sin(p * Math.PI);
      ctx.save();
      ctx.translate(W / 2, 48);
      ctx.scale(s, s);
      this.drawText(ctx, `Bites: ${this.score}`, 0, 0, 30, p > 0.3 ? '#ffd23f' : '#fff');
      ctx.restore();
      return;
    }
    this.drawText(ctx, `Bites: ${this.score}`, W / 2, 48, 30);
  }

  // "Practice" or "Small small" (with its level), top left, on unranked modes.
  drawModeTag(ctx) {
    const label = this.modeLabel();
    if (!label) return;
    ctx.save();
    ctx.font = '800 13px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const w = ctx.measureText(label).width + 18;
    ctx.fillStyle = this.roundMode === 'learner' ? 'rgba(46,160,90,0.85)'
      : this.roundMode === 'daily' ? 'rgba(196,52,40,0.9)'
      : this.roundMode === 'challenge' ? 'rgba(150,80,190,0.88)'
      : this.roundMode === 'corridor' ? 'rgba(150,92,40,0.9)'
      : this.roundMode === 'chill' ? 'rgba(20,120,130,0.9)'
      : 'rgba(40,110,190,0.85)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(10, 12, w, 24, 12) : ctx.rect(10, 12, w, 24);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 19, 24.5);
    if (this.roundMode === 'learner') {
      ctx.font = '700 11px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#d8f5e0';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      const lv = CONFIG.LEARNER.LEVEL_TEXT.replace('{n}', this.learner.level);
      ctx.strokeText(lv, 14, 46);
      ctx.fillText(lv, 14, 46);
    }
    ctx.restore();
  }

  // The guided flight's instruction for this moment.
  drawGuideText(ctx) {
    if (this.state !== 'playing') return;
    const text = this.guide.current();
    if (!text) return;
    const fading = this.guide.moment.startsWith('gap');
    const a = fading ? Math.min(1, this.guide.textT / 0.3, (CONFIG.GUIDED.TEXT_S - this.guide.textT) / 0.15) : 1;
    ctx.save();
    ctx.globalAlpha = a;
    this.drawText(ctx, text, W / 2, CONFIG.GUIDED.TEXT_Y, 22, '#ffe08a');
    ctx.restore();
  }

  // Short lines under the score: "+2 · Oga miss!", "Shake body!", "Tap now!".
  drawPopups(ctx) {
    let y = 86;
    for (const p of this.popups) {
      const age = CONFIG.POPUP_S - p.t;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.t / 0.3, age / 0.1);
      this.drawText(ctx, p.text, W / 2, y - Math.min(8, age * 12), 22, p.color);
      if (p.sub) this.drawText(ctx, p.sub, W / 2, y + 24 - Math.min(8, age * 12), 16, '#ffe7c2');
      ctx.restore();
      y += p.sub ? 52 : 30;
    }
  }

  // Phase 2.4: "New wahala: ..." the first time each tricky obstacle comes on screen.
  drawWahala(ctx) {
    const c = this.wahala;
    if (!c) return;
    const [title, how] = CONFIG.TRICKY.CARDS[c.kind];
    const age = CONFIG.TRICKY.CARD_S - c.t;
    const y = 112; // just under the score, small, so it hides little of the room
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, c.t / 0.4, age / 0.15));
    ctx.fillStyle = 'rgba(20,12,8,0.78)';
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(46, y - 20, W - 92, 46, 10);
    else ctx.rect(46, y - 20, W - 92, 46);
    ctx.fill();
    ctx.stroke();
    this.drawText(ctx, title, W / 2, y - 1, 16, '#ffb02e');
    this.drawText(ctx, how, W / 2, y + 18, 14, '#ffe7c2');
    ctx.restore();
  }

  drawHint(ctx, text, y = 420) {
    const a = 0.6 + 0.4 * Math.sin(this.time * 5);
    ctx.globalAlpha = a;
    this.drawText(ctx, text, W / 2, y, 26, '#ffe08a');
    ctx.globalAlpha = 1;
  }

  drawTitle(ctx) {
    if (hasImage('logo')) {
      const a = ASSETS.logo;
      drawAsset(ctx, 'logo', { x: (W - a.drawW) / 2, y: 14, w: a.drawW, h: a.drawH });
    } else {
      this.drawText(ctx, 'Amos Kito', W / 2, 80, 52, '#ffd23f');
      this.drawText(ctx, 'E No Let Me Sleep!', W / 2, 130, 24, '#fff');
    }

    // "Tap to fly": the main action, in the logo's gold, gently pulsing.
    const pulse = 1 + CONFIG.TITLE_TAP_PULSE * Math.sin(this.time * 4);
    ctx.save();
    ctx.translate(W / 2, CONFIG.TITLE_TAP_Y);
    ctx.scale(pulse, pulse);
    this.drawText(ctx, 'Tap to fly', 0, 0, CONFIG.TITLE_TAP_SIZE, '#ffc62e');
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    this.drawText(ctx, 'Paused', W / 2, 270, 36);
    this.drawHint(ctx, 'Tap to resume');
  }

  drawGameOver(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, W, H);
    if (this.ui) return; // the HTML card (src/ui.js) draws the rest
    const dw = CONFIG.DAZED_GAMEOVER_W;
    const dh = ASSETS.mosquito_dazed.frameH * (dw / ASSETS.mosquito_dazed.frameW);
    const dr = { x: (W - dw) / 2, y: 270 - 24 - dh, w: dw, h: dh };
    drawAsset(ctx, dazedKey(this.mosquito.wear, this.crispy), dr);
    if (this.mosquito.wear.length) drawWear(ctx, 'mosquito_dazed', dr, this.mosquito.wear);
    else if (this.mosquito.cap) drawCapOn(ctx, 'mosquito_dazed', dr);
    this.drawText(ctx, this.headline(), W / 2, 290, 32, '#ff6b5b');
    if (this.gameOverLine) this.drawText(ctx, this.gameOverLine, W / 2, 328, 18, '#ffe7c2');
    this.drawText(ctx, `Bites: ${this.score}`, W / 2, 380, 28);
    this.drawText(ctx, `Best: ${this.best}`, W / 2, 418, 22, '#cfd8e3');
    if (this.newBest) this.drawText(ctx, 'New best!', W / 2, 456, 20, '#ffd23f');

    const ready = performance.now() - this.gameOverAt >= this.restartLockMs();
    const b = RESTART_BTN;
    ctx.globalAlpha = ready ? 1 : 0.5;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 14) : ctx.rect(b.x, b.y, b.w, b.h);
    ctx.fill();
    ctx.font = '800 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b2433';
    ctx.fillText('Fly again', W / 2, b.y + b.h / 2);
    ctx.globalAlpha = 1;

    // Share: outlined, secondary to "Fly again".
    const s = SHARE_BTN;
    ctx.fillStyle = this.sharePressed ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.12)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(s.x, s.y, s.w, s.h, 14) : ctx.rect(s.x, s.y, s.w, s.h);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 20px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('Share score', W / 2, s.y + s.h / 2);

    if (this.toast && performance.now() < this.toastUntil) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(W / 2 - 110, 607, 220, 28, 10) : ctx.rect(W / 2 - 110, 607, 220, 28);
      ctx.fill();
      ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(this.toast, W / 2, 621);
    }
  }

  drawHitboxes(ctx) {
    ctx.lineWidth = 1;
    const smokeDeadly = this.course.smokeDeadly(this.obstacles.passedCount);
    const inset = CONFIG.GAME_FEEL ? CONFIG.FEEL.CORNER_INSET : 0;
    for (const b of this.obstacles.hitboxes()) {
      ctx.save();
      ctx.strokeStyle = '#ff2d55';
      if (b.smoke && !smokeDeadly) ctx.setLineDash([3, 3]); // harmless smoke: dashed
      if (inset > 0 && b.w > 2 * inset && b.h > 2 * inset) {
        // Corners cut off (GAME_FEEL): the shape actually tested.
        const x0 = b.x + 0.5, y0 = b.y + 0.5, x1 = b.x + b.w - 0.5, y1 = b.y + b.h - 0.5, c = inset;
        ctx.beginPath();
        ctx.moveTo(x0 + c, y0); ctx.lineTo(x1 - c, y0); ctx.lineTo(x1, y0 + c); ctx.lineTo(x1, y1 - c);
        ctx.lineTo(x1 - c, y1); ctx.lineTo(x0 + c, y1); ctx.lineTo(x0, y1 - c); ctx.lineTo(x0, y0 + c);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      }
      ctx.restore();
    }
    this.obstacles.drawShapes(ctx); // the bat's head and the spray cloud (Phase 2.4)
    if (this.landlord) this.landlord.drawShapes(ctx); // the open doors' panels (Phase 2.5)
    this.noise.drawBand(ctx);
    if (this.state !== 'gameover') {
      const hb = this.mosquito.hitbox;
      ctx.strokeStyle = '#39ff14';
      ctx.strokeRect(hb.x + 0.5, hb.y + 0.5, hb.w - 1, hb.h - 1);
    }
    ctx.strokeStyle = '#ffcc00';
    ctx.beginPath();
    ctx.moveTo(0, CONFIG.FLOOR_Y - 0.5);
    ctx.lineTo(W, CONFIG.FLOOR_Y - 0.5);
    ctx.stroke();
  }
}
