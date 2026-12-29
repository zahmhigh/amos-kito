// HTML layer over the canvas: the game-over card (score, share, name entry,
// rank) and the leaderboard. Laid out in the game's 360x640 logical space and
// scaled with the canvas, so it lines up on every screen.
//
// Elements with data-ui take their own taps; main.js leaves those alone.

import { online } from './online.js';
import { CONFIG } from './config.js';
import { track, sessions } from './track.js';
import { makeCard } from './sharecard.js';
import { dazedFile } from './outfits.js';
import { HomePrompt } from './home.js';
import { shareMessage, legacyCopy } from './game.js';
import { getImage } from './sprites.js';
import { progress } from './progress.js';
import { ProgressUi } from './wardrobe.js';
import { mood } from './mood.js';
import { drawRecap } from './recap.js';
import { reminders } from './reminders.js';
import { daily, dailyShareText, storyLine, summaryLine, recapLine, untilText } from './daily.js';

const $ = (sel, root = document) => root.querySelector(sel);

function fmt(n) {
  return Number(n).toLocaleString('en-NG');
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Shrink a one-line heading until it fits its box (handwriting fonts differ
// a lot in width between phones).
function fitText(node, max, min = 20) {
  let size = max;
  node.style.fontSize = `${size}px`;
  while (node.scrollWidth > node.clientWidth && size > min) {
    size -= 1;
    node.style.fontSize = `${size}px`;
  }
}

// When this week's board starts over (Monday 00:00 Lagos time).
function resetText(at) {
  if (!at) return '';
  const hours = (at - Date.now()) / 3600000;
  if (hours <= 24) return 'New week starts at midnight (Lagos time)';
  return 'New week starts Monday, 12am Lagos time';
}

export class Ui {
  constructor(game) {
    this.game = game;
    this.root = $('#ui');
    this.over = $('#over');
    this.card = $('#over .cal');
    this.board = $('#board');
    this.trophy = $('#trophy');
    this.status = $('#title-status');
    this.titleRow = $('#title-row');
    this.backdrop = $('#sheet-backdrop');
    this.rooms = $('#rooms');
    this.privacy = $('#privacy');
    this.top = null;       // this week's #1 { name, score, me }, null when the board is empty or offline
    this.toastEl = $('#toast');
    this.period = 'week';
    this.boardReq = 0;

    this.trophy.addEventListener('click', () => this.openBoard());
    this.status.addEventListener('click', () => {
      this.period = 'week';
      this.openBoard();
    });
    $('#board-privacy').addEventListener('click', () => { this.privacy.hidden = false; });
    $('#privacy-close').addEventListener('click', () => { this.privacy.hidden = true; });
    this.renderStatus();
    this.loadTitleTop();
    this.backdrop.addEventListener('click', () => this.closeSheets());
    const D = CONFIG.DAILY;
    for (const [act, text] of [['dshare', D.SHARE], ['practise', D.PRACTISE], ['today', D.BOARD], ['normal', D.NORMAL]]) {
      $(`.daily-actions [data-act="${act}"]`).textContent = text;
    }
    $('.practise-note').textContent = D.PRACTISE_NOTE;
    this.card.addEventListener('click', (e) => this.onCardClick(e));
    // QUICK_RETRY: Fly again counts only a press that began on it after its guard.
    this.againDown = false;
    $('#btn-again').addEventListener('pointerdown', (e) => { this.againDown = !e.currentTarget.disabled; });
    $('#post-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.register();
    });
    $('#board-close').addEventListener('click', () => this.closeBoard());
    $('#board-backdrop').addEventListener('click', () => this.closeBoard());
    for (const tab of this.board.querySelectorAll('[data-period]')) {
      tab.addEventListener('click', () => this.loadBoard(tab.dataset.period));
    }
    $('#board-challenge').addEventListener('click', () => this.challenge());
    $('#board-join').addEventListener('submit', (e) => {
      e.preventDefault();
      this.joinFromBoard();
    });
    this.home = new HomePrompt(game, this);
    // The Daily Room and Beat my round (DAILY_ROOM).
    this.dailyTile = $('#daily-tile');
    this.commit = $('#daily-commit');
    this.beatBanner = $('#beat-banner');
    this.dailyCard = null; // the result card's Daily Room round, while it shows
    if (CONFIG.DAILY_ROOM) this.initDaily();
    // Phase 2.3: the wardrobe and weekly missions (COSMETICS, MISSIONS).
    this.prog = progress.on ? new ProgressUi(this, game) : null;
    this.initRooms();
    if (CONFIG.MOOD_QUESTION) this.initMood();
    // Guided first flight (GUIDED_FLIGHT): Skip intro on its title screen.
    this.skipIntro = $('#skip-intro');
    this.skipIntro.textContent = CONFIG.GUIDED.SKIP;
    this.skipIntro.addEventListener('click', () => this.game.skipIntro());
    $('.offer-yes', this.card).textContent = CONFIG.LEARNER.YES;
    $('.offer-no', this.card).textContent = CONFIG.LEARNER.NO;
    $('.offer-text', this.card).textContent = CONFIG.LEARNER.OFFER;
    $('.grad-text', this.card).textContent = CONFIG.LEARNER.GRADUATED;
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.privacy.hidden) this.privacy.hidden = true;
      else if (!this.board.hidden) this.closeBoard();
      else if (this.sheetOpen()) this.closeSheets();
    });
  }

  // Place the layer exactly over the canvas.
  fit(canvas, scale) {
    const r = canvas.getBoundingClientRect();
    this.root.style.left = `${r.left}px`;
    this.root.style.top = `${r.top}px`;
    this.root.style.transform = `scale(${scale})`;
  }

  // Called every frame: what shows on the title screen. The trophy also shows
  // on "tap to fly".
  sync() {
    const g = this.game;
    const s = g.state;
    const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };
    if (s !== 'title') {
      if (!this.commit.hidden) this.commit.hidden = true;
      if (!this.rooms.hidden) this.rooms.hidden = true;
    }
    if (this.prog) this.prog.sync(s === 'title');
    const sheet = this.sheetOpen();
    show(this.backdrop, sheet);
    show(this.trophy, (s === 'title' || s === 'ready') && this.board.hidden && !sheet);
    const title = s === 'title' && this.board.hidden && !sheet;
    show(this.status, title && this.hasStatus && g.showsStatus());
    show(this.skipIntro, title && g.introOnTitle());
    show(this.titleRow, title && g.showsRow());
    this.root.classList.toggle('note-open', this.home.open());
    if (CONFIG.DAILY_ROOM) {
      show(this.dailyTile, title && g.showsDaily() && !g.challenge);
      const banner = (title || s === 'ready') && this.board.hidden && !!g.challenge && g.roundMode === 'challenge';
      if (this.beatBanner.hidden === banner) {
        this.beatBanner.hidden = !banner;
        const c = g.challenge;
        if (banner) {
          this.beatBanner.textContent = CONFIG.BEAT.BANNER
            .replace('{name}', c.name || CONFIG.BEAT.FRIEND).replace('{score}', fmt(c.score));
        }
      }
      if (banner) this.beatBanner.classList.toggle('on-title', s === 'title');
    }
    this.root.classList.toggle('sheet-open', sheet);
    this.root.classList.toggle('on-title', s === 'title');
    if (!this.rooms.hidden && CONFIG.ROOM_CORRIDOR) this.renderRooms(); // "Opening the gate…"
    this.home.sync();
  }

  // A sheet is over the title screen: the Daily Room, Rooms, Missions or the wardrobe.
  sheetOpen() {
    return !this.commit.hidden || !this.rooms.hidden || (!!this.prog && this.prog.open());
  }

  closeSheets() {
    this.commit.hidden = true;
    this.rooms.hidden = true;
    if (this.prog && this.prog.open()) this.prog.close();
  }

  // Title screen: a tap this close to a button was meant for the button, so
  // it doesn't start a round.
  nearButton(clientX, clientY) {
    if (this.game.state !== 'title') return false;
    const root = this.root.getBoundingClientRect();
    const scale = root.width / CONFIG.WIDTH;
    const pad = CONFIG.TITLE_TAP_GUARD * Math.max(1, scale); // at least 12 CSS px
    const near = (r) => clientX > r.left - pad && clientX < r.right + pad && clientY > r.top - pad && clientY < r.bottom + pad;
    // The sound button is drawn on the canvas, and takes its own taps.
    const m = CONFIG.MUTE_BTN;
    const left = root.left + m.x * scale;
    const top = root.top + m.y * scale;
    const mute = { left, top, right: left + m.w * scale, bottom: top + m.h * scale };
    if (clientX >= mute.left && clientX <= mute.right && clientY >= mute.top && clientY <= mute.bottom) return false;
    if (near(mute)) return true;
    return [...this.root.querySelectorAll('button')].some((b) => b.offsetParent && near(b.getBoundingClientRect()));
  }

  // ---- The Rooms sheet (title screen) ----

  initRooms() {
    const R = CONFIG.ROOMS;
    const T = CONFIG.CORRIDOR_TILE;
    $('span', $('#open-rooms')).textContent = R.TITLE;
    $('.pp-title', this.rooms).textContent = R.TITLE;
    $('.close', this.rooms).addEventListener('click', () => this.closeSheets());
    $('#open-rooms').addEventListener('click', () => this.openRooms());
    this.roomRows = { bedroom: $('#room-bedroom'), daily: $('#room-daily'), chill: $('#room-chill'), corridor: $('#room-corridor'), drill: $('#room-drill') };
    const rows = this.roomRows;
    rows.daily.hidden = !CONFIG.DAILY_ROOM;
    rows.chill.hidden = !CONFIG.CHILL_MODE;
    rows.drill.hidden = !CONFIG.BUZZ_DRILL;
    rows.drill.addEventListener('click', () => {
      this.closeSheets();
      this.game.startDrill();
    });
    rows.corridor.hidden = !(CONFIG.CORRIDOR_TEASER || CONFIG.ROOM_CORRIDOR);
    if (!rows.corridor.hidden) $('.rr-pic', rows.corridor).style.backgroundImage = `url("${T.IMAGE}")`;
    rows.bedroom.addEventListener('click', () => {
      this.game.pickBedroom();
      this.closeSheets();
    });
    rows.daily.addEventListener('click', () => {
      this.rooms.hidden = true;
      this.openDaily();
    });
    rows.chill.addEventListener('click', () => {
      this.game.pickChill();
      this.closeSheets();
      this.toast(CONFIG.CHILL.TOAST_ON, 2400);
    });
    rows.corridor.addEventListener('click', () => {
      if (CONFIG.ROOM_CORRIDOR) {
        this.tapCorridor();
        return;
      }
      track('room_teaser_tap', undefined, 'corridor');
      this.toast(T.TAP, 2600);
      this.knockCorridor();
    });
    const how = $('#how-to-fly');
    how.textContent = CONFIG.GUIDED.REPLAY;
    how.addEventListener('click', () => {
      this.closeSheets();
      this.game.replayIntro();
    });
  }

  openRooms() {
    $('#how-to-fly').hidden = !CONFIG.GUIDED_FLIGHT || !this.game.lesson;
    this.renderRooms();
    this.rooms.hidden = false;
    this.teaserShown();
  }

  // Each room's name, line and status; the one the next round is flown in is marked.
  renderRooms() {
    const g = this.game;
    const R = CONFIG.ROOMS;
    const set = (row, name, sub, status, here = false) => {
      $('b', row).textContent = name;
      const subEl = $('.rr-text > span', row);
      if (subEl) { subEl.textContent = sub; subEl.hidden = !sub; }
      $('.rr-status', row).textContent = here ? R.HERE : status;
      row.classList.toggle('here', here);
    };
    const inCorridor = g.roomChoice === 'corridor';
    const rows = this.roomRows;
    set(rows.bedroom, R.BEDROOM, R.BEDROOM_SUB, '', !g.chill && !inCorridor && !g.challenge);
    if (CONFIG.CHILL_MODE) set(rows.chill, CONFIG.CHILL.LABEL, CONFIG.CHILL.SUB, '', g.chill && !g.challenge);
    if (CONFIG.DAILY_ROOM) {
      const c = this.dailyText();
      set(rows.daily, c.name, '', c.status);
    }
    if (CONFIG.BUZZ_DRILL) set(rows.drill, CONFIG.DRILL.ROW, CONFIG.DRILL.ROW_SUB, '');
    const T = CONFIG.CORRIDOR_TILE;
    if (!CONFIG.ROOM_CORRIDOR) set(rows.corridor, T.TITLE, '', T.SOON);
    else {
      const C = CONFIG.CORRIDOR;
      const have = progress.on ? progress.total() : 0;
      const sub = !g.roomUnlocked() ? C.TILE_LOCKED.replace('{need}', fmt(C.UNLOCK_BITES)).replace('{have}', fmt(have))
        : g.roomLoading ? C.TILE_LOADING : inCorridor ? C.TILE_IN_SUB : C.TILE_OPEN;
      set(rows.corridor, T.TITLE, sub, '', g.roomUnlocked() && inCorridor && !g.roomLoading);
    }
  }

  // room_teaser_shown: once a session (track.js's sessions), the first time
  // the Rooms sheet opens with the corridor's "Soon" row in it. (Until
  // 22 December 2026 it was sent when the old title screen tile showed.)
  teaserShown() {
    if (!CONFIG.CORRIDOR_TEASER || CONFIG.ROOM_CORRIDOR) return;
    const key = CONFIG.CORRIDOR_TILE.SHOWN_KEY;
    const n = sessions.count;
    let last = null;
    try { last = localStorage.getItem(key); } catch (e) { /* no storage */ }
    if (this.teaserSent || last === String(n)) return;
    this.teaserSent = true;
    try { localStorage.setItem(key, String(n)); } catch (e) { /* once this visit */ }
    track('room_teaser_shown', undefined, 'corridor');
  }

  knockCorridor() {
    const row = this.roomRows.corridor;
    row.classList.remove('knock');
    void row.offsetWidth; // restart the shake
    row.classList.add('knock');
  }

  // ROOM_CORRIDOR: locked under CORRIDOR.UNLOCK_BITES total Bites; then a tap goes in (or back out).
  tapCorridor() {
    const C = CONFIG.CORRIDOR;
    const g = this.game;
    if (g.roomLoading) return;
    if (!g.roomUnlocked()) {
      const left = Math.max(1, C.UNLOCK_BITES - (progress.on ? progress.total() : 0));
      this.toast(C.TILE_LOCKED_TAP.replace('{left}', fmt(left)).replace('{bites}', left === 1 ? 'Bite' : 'Bites'), 2600);
      this.knockCorridor();
      return;
    }
    g.chooseRoom(g.roomChoice === 'corridor' ? '' : 'corridor');
    this.renderRooms();
  }

  // ---- "How was that round?" (MOOD_QUESTION, src/mood.js) ----

  initMood() {
    const M = CONFIG.MOOD;
    this.moodEl = $('.mood', this.card);
    $('.mood-q', this.moodEl).textContent = M.TEXT;
    const btn = (id, label, cls) => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', () => this.answerMood(id));
      return b;
    };
    $('.mood-row', this.moodEl).replaceChildren(...M.ANSWERS.map(([id, label]) => btn(id, label, 'mood-btn')));
    $('.mood-head', this.moodEl).append(btn('skip', M.SKIP, 'link-btn'));
  }

  // The card has sat untouched for WAIT_S: ask, if this player is drawn and
  // there's room for it.
  askMood() {
    if (this.over.hidden || document.hidden || this.blocking()) return;
    if (['form', 'posting'].includes($('#post').dataset.state)) return;
    const box = this.moodEl;
    box.classList.remove('done');
    box.hidden = false;
    this.over.style.setProperty('--drop', '0px');
    if (this.cardSpace() < 8 || !mood.draw()) box.hidden = true;
    else {
      // A tap already on its way to something else on the card isn't an answer.
      const btns = box.querySelectorAll('button');
      for (const b of btns) b.disabled = true;
      setTimeout(() => { for (const b of btns) b.disabled = false; }, 400);
    }
    this.fitCard();
  }

  answerMood(id) {
    track('mood', undefined, id);
    if (id === 'skip') this.moodEl.hidden = true;
    else {
      $('.mood-thanks', this.moodEl).textContent = CONFIG.MOOD.THANKS;
      this.moodEl.classList.add('done'); // same height, so nothing jumps
    }
    if (id === 'skip') this.fitCard();
  }

  // ---- The daily reminder (DAILY_REMINDERS, src/reminders.js) ----
  // Its button is at the foot of the Today board.

  initReminders() {
    this.remindBtns = [...this.root.querySelectorAll('.remind-btn')];
    for (const b of this.remindBtns) b.addEventListener('click', () => this.tapReminder());
    reminders.refresh();
  }

  renderReminder() {
    const show = reminders.available();
    for (const b of this.remindBtns) {
      b.hidden = !show || this.period !== 'today';
      if (show) b.textContent = reminders.on ? CONFIG.REMINDERS.TURN_OFF : CONFIG.REMINDERS.OFFER;
    }
  }

  async tapReminder() {
    if (reminders.busy) return;
    reminders.busy = true;
    const R = CONFIG.REMINDERS;
    let text;
    if (reminders.on) {
      await reminders.turnOff();
      text = R.TOAST_OFF;
    } else {
      text = { on: R.TOAST_ON, denied: R.DENIED, error: R.ERROR }[await reminders.turnOn()];
    }
    reminders.busy = false;
    this.renderReminder();
    this.toast(text, 3200);
  }

  // This week's #1, for the status line.
  async loadTitleTop(retry = true) {
    try {
      const d = await online.leaderboard('week');
      this.noteTop(d);
    } catch (e) {
      // Offline or no leaderboard: only the player's best shows; but try once more.
      if (retry) setTimeout(() => this.loadTitleTop(false), 5000);
    }
  }

  noteTop(d) {
    this.top = d.entries[0] || null;
    this.renderStatus();
  }

  // The one line under the logo: "You dey #1 this week · 109 Bites", or
  // "Best 42 · #1 Amos, 109", or whichever half there is. A long name is cut
  // short (.ts-name), never the numbers.
  renderStatus() {
    const S = CONFIG.STATUS;
    const best = this.game.best;
    const t = this.top;
    let a = best > 0 ? S.BEST.replace('{best}', fmt(best)) : '';
    let name = '';
    let b = '';
    if (t && t.me) a = S.LEADING.replace('{score}', fmt(t.score));
    else if (t) {
      const [before, after] = (best > 0 ? S.TOP : S.TOP_ONLY).split('{name}');
      a = `${a ? `${a} · ` : ''}${before}`;
      name = t.name;
      b = after.replace('{score}', fmt(t.score));
    }
    $('.ts-a', this.status).textContent = a;
    $('.ts-name', this.status).textContent = name;
    $('.ts-b', this.status).textContent = b;
    this.status.setAttribute('aria-label', `${a}${name}${b}. Leaderboard`);
    this.hasStatus = !!(a || name);
  }

  // True while the leaderboard covers the game, so stray keys don't restart it.
  blocking() {
    return !this.board.hidden || !this.privacy.hidden || this.sheetOpen();
  }

  // ---- The Daily Room (DAILY_ROOM) ----

  initDaily() {
    const D = CONFIG.DAILY;
    $('.dc-start', this.commit).textContent = D.START;
    $('.dc-later', this.commit).textContent = D.NOT_NOW;
    $('.dc-warn', this.commit).textContent = D.COMMIT_WARN;
    $('.dc-text', this.commit).textContent = D.COMMIT_TEXT;
    $('.dc-start', this.commit).addEventListener('click', () => this.startOfficial());
    $('.dc-later', this.commit).addEventListener('click', () => { this.commit.hidden = true; });
    this.dailyTile.addEventListener('click', () => this.openDaily());
    this.board.querySelector('[data-period="today"]').hidden = false;
    daily.onChange(() => {
      this.renderTile();
      if (this.dailyCard && !this.over.hidden) this.renderDailyRank();
    });
    // Today's room at midnight, and another tab's flight ending.
    setInterval(() => {
      if (daily.info && daily.msToNext() <= 0 && !daily.loading && !daily.flying()) daily.refresh();
      if (!this.dailyTile.hidden) this.renderTile();
    }, 1000);
    this.renderTile();
    daily.refresh();
    this.initReminders();
  }

  // "Mon".."Sun" stamps for this week, filled in for each day flown.
  stamps(ol) {
    const names = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    ol.replaceChildren(...daily.week().map((d, i) => {
      const li = el('li', `${d.flown ? 'flown' : ''}${d.today ? ' today' : ''}`.trim(), names[i]);
      li.title = d.day;
      return li;
    }));
  }

  // Today's room in a few words: { name, status }.
  dailyText() {
    const D = CONFIG.DAILY;
    const status = daily.status();
    const name = daily.info ? D.CARD.replace('{n}', daily.info.room) : D.CARD_NO_ROOM;
    const r = daily.today();
    if (status === 'rules') return { name: D.CARD_UPDATE, status: D.CARD_RELOAD };
    if (status === 'offline') return { name, status: D.CARD_OFF };
    if (status === 'open' || status === 'issued') return { name, status: D.CARD_TRY };
    if (status === 'busy') return { name, status: D.CARD_BUSY };
    if (status === 'done' && r) {
      const left = r.state === 'abandoned' || r.state === 'started';
      return { name, status: left ? D.CARD_LEFT : `${fmt(r.score || 0)} ${r.score === 1 ? 'Bite' : 'Bites'}` };
    }
    return { name, status: '' };
  }

  // The slim card on the title screen: the date, the room, and a short status.
  renderTile() {
    const tile = this.dailyTile;
    const { name, status } = this.dailyText();
    const date = daily.info
      ? new Date(`${daily.info.day}T00:00:00Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
    const dateEl = $('.dt-date', tile);
    dateEl.textContent = date;
    dateEl.hidden = !date;
    $('.dt-line', tile).textContent = name;
    $('.dt-status', tile).textContent = status;
    const st = daily.status();
    tile.classList.toggle('open', st === 'open' || st === 'issued'); // cream: today's try is waiting
    tile.setAttribute('aria-label', [name, date, status].filter(Boolean).join(', '));
    if (!this.rooms.hidden) this.renderRooms();
  }

  // "23 Bites · #4 today", "23 Bites · posting…", "left mid-flight".
  lockedText(r) {
    const bites = `${fmt(r.score || 0)} ${r.score === 1 ? 'Bite' : 'Bites'}`;
    if (r.state === 'abandoned') return 'left mid-flight';
    if (r.state === 'started') return 'flying…';
    if (r.state === 'ended') return `${bites} · ${r.error === 'retry' ? 'not posted yet' : 'posting…'}`;
    if (r.state === 'failed') return `${bites} · not posted`;
    if (r.assist) return `${bites} · Small small`;
    if (r.rank) return `${bites} · #${fmt(r.rank)} today`;
    return bites;
  }

  openDaily() {
    const status = daily.status();
    if (status === 'open' || status === 'issued') this.showCommit();
    else if (status === 'done') {
      this.period = 'today';
      this.openBoard();
    } else if (status === 'rules') location.reload();
    else if (status === 'busy') this.toast(CONFIG.DAILY.TILE_FLYING.replace('{n}', daily.info.room), 2400);
    else {
      daily.refresh();
      this.toast(CONFIG.DAILY.TILE_OFF, 2400);
    }
  }

  showCommit() {
    const D = CONFIG.DAILY;
    $('.dc-title', this.commit).textContent = D.COMMIT_TITLE.replace('{n}', daily.info.room);
    $('.dc-error', this.commit).textContent = '';
    $('.dc-start', this.commit).disabled = false;
    this.stamps($('.stamps', this.commit));
    this.commit.hidden = false;
  }

  // Start official flight: the server issues today's try, and the game waits
  // on "tap to fly". The launch tap spends it.
  async startOfficial() {
    const btn = $('.dc-start', this.commit);
    btn.disabled = true;
    try {
      const rec = await daily.claim(this.game.learner.on ? this.game.learner.level : 0);
      this.commit.hidden = true;
      if (rec.state === 'issued') this.game.readyOfficial({ ...rec, seed: daily.info.seed });
      else this.toast('You don fly today’s room. Come back tomorrow!', 2600);
    } catch (e) {
      $('.dc-error', this.commit).textContent = e.message;
      if (e.code === 'rules') daily.refresh();
    } finally {
      btn.disabled = false;
    }
  }

  // The result card's rank line for the official flight, kept up to date as
  // the result posts (or waits to).
  renderDailyRank() {
    const D = CONFIG.DAILY;
    const c = this.dailyCard;
    const rankEl = $('.daily-rank', this.card);
    rankEl.className = 'daily-rank';
    let text = '';
    const r = daily.today();
    if (c.official && c.debug) {
      text = D.DEBUG_NOTE;
      rankEl.classList.add('bad');
    } else if (c.official && r) {
      if (r.state === 'ended') {
        text = r.error === 'retry' ? D.RETRYING : D.POSTING;
        rankEl.classList.add('wait');
      } else if (r.state === 'failed') {
        text = `${D.NOT_POSTED} ${r.error || ''}`.trim();
        rankEl.classList.add('bad');
      } else if (r.state === 'submitted') {
        if (r.assist) {
          text = D.LEARNER_NOTE;
          rankEl.classList.add('wait');
        } else if (r.rank) {
          text = r.total >= D.TOTAL_FROM ? `#${fmt(r.rank)} of ${fmt(r.total)} today` : `#${fmt(r.rank)} today`;
        }
      }
    } else if (!c.official && r && r.state === 'submitted') {
      text = `Your official flight: ${this.lockedText(r)}`;
      rankEl.classList.add('wait');
    }
    rankEl.textContent = text;
    rankEl.hidden = !text;
    $('.actions [data-act="dshare"]', this.card).hidden = !(r && ['submitted', 'ended', 'failed'].includes(r.state));
    this.fitCard();
  }

  // The poster for today's official flight, stamped ROOM #12. Made once and kept,
  // so it's ready when Share is tapped.
  dailyBlob(r) {
    return this.keepCard({
      name: (online.player && online.player.name) || CONFIG.CARD_NO_NAME,
      score: r.score || 0,
      newBest: false,
      label: r.assist ? CONFIG.LEARNER.LABEL : '',
      cap: !!this.game.mosquito.cap,
      room: r.room,
      wear: this.game.mosquito.wear.slice(),
      gold: progress.weekDone().gold,
      crispy: r.cause === 'bat', // Phase 2.4: burnt by the mosquito bat
    });
  }

  // Share today's result: the spoiler-free text and the poster with ROOM #12.
  async shareDaily() {
    const r = daily.today();
    if (!r) return;
    const score = r.score || 0;
    const text = dailyShareText({ room: r.room, score, dodges: r.dodges || 0, nepa: r.nepa || 0, cause: r.cause });
    track('daily_share', score);
    track('share_tap', score, 'daily');
    let file = null;
    try {
      file = new File([await this.dailyBlob(r)], `amos-kito-room-${r.room}.jpg`, { type: 'image/jpeg' });
    } catch (e) {
      file = null;
    }
    await this.shareFile(file, text, score, { sheet: 'daily', download: 'daily' });
  }

  // Beat my round: a link that replays this round's room.
  shareBeat() {
    const link = this.game.challengeLink();
    if (!link) return;
    const text = `${CONFIG.BEAT.SHARE.replace('{score}', fmt(this.score))}\n${link}`;
    track('share_tap', this.score, 'beat');
    if (navigator.share) {
      navigator.share({ text }).then(() => track('share_done', this.score, 'beat'), (e) => {
        if (!e || e.name !== 'AbortError') this.game.copyShare(text, '');
      });
    } else {
      this.game.copyShare(text, '');
    }
  }

  // A shared Daily link (amoskito.app/daily/12) was opened: show today's tile,
  // and the start sheet if today's try is still open.
  async fromDailyLink() {
    await daily.refresh();
    if (this.game.state !== 'title' || this.game.introOnTitle()) return;
    this.dailyTile.classList.add('flash');
    setTimeout(() => this.dailyTile.classList.remove('flash'), 2400);
    const status = daily.status();
    if (status === 'open' || status === 'issued') this.showCommit();
  }

  // The card's buttons: a Daily Room round has its own.
  setActions(dailyRound) {
    this.card.classList.toggle('daily', dailyRound);
    $('.actions:not(.daily-actions)', this.card).hidden = dailyRound;
    $('.daily-actions', this.card).hidden = !dailyRound;
  }

  // ---- Game over card ----
  //
  // Same frame every time: dazed Amos, the headline, the line, the score and
  // the pinned buttons. A new best adds the celebration strip; the name box
  // or the "Posted" line appear only around a new best.

  // Phase 2.1 extras: ranked (false: guided, practice, Small small or a debug
  // round; no name box, nothing posted), label ("Practice", "Small small"),
  // tip (line is a crash tip), breakdown ("18 gaps + 3 NEPA + 2 dodge = 23
  // Bites"), offer (Small small's Yes/No), learnerMove ('down' | 'up' |
  // 'graduated') and level.
  // DAILY_ROOM: daily ({ room, official, debug, cause, ... } for a
  // Daily Room round), challengeResult ("You beat Zamai by 4!"), canChallenge.
  showGameOver({ score, best, newBest, line, headline, run, ranked = true, label = '', tip = false,
    breakdown = '', offer = false, learnerMove = null, level = 0,
    daily: dailyRound = null, challengeResult = '', canChallenge = false, progress: news = null,
    recap = null, close = '', drill = false }) {
    this.run = run;
    this.score = score;
    this.label = label;
    this.dailyCard = dailyRound;
    this.setActions(!!dailyRound); // first: the lines below find the buttons by their action
    const card = $('.cal', this.over);
    $('.headline', card).textContent = headline || 'You no see road?!';
    const lineEl = $('.line', card);
    lineEl.textContent = line || '';
    lineEl.classList.toggle('tip', tip);
    const tag = $('.tag', card);
    tag.hidden = !label;
    tag.classList.toggle('learn', label === CONFIG.LEARNER.LABEL); // green; Practice is blue, as in the game
    const chill = label === CONFIG.CHILL.LABEL;
    tag.classList.toggle('chill', chill);
    tag.textContent = label === CONFIG.LEARNER.LABEL && level > 0 && learnerMove !== 'graduated'
      ? `${label} · ${CONFIG.LEARNER.LEVEL_TEXT.replace('{n}', level)}`
      : label ? `${label} · not on the leaderboard` : '';
    const bd = $('.breakdown', card);
    bd.hidden = !breakdown;
    bd.textContent = breakdown;
    $('.offer', card).hidden = !offer;
    const grad = learnerMove === 'graduated';
    $('.grad', card).hidden = !grad;
    if (grad) this.drawGradCap($('.grad-cap', card));
    $('.amos-cap', this.over).hidden = !this.game.mosquito.cap;
    // Phase 2.4: crispy Amos after a bat death (gold with golden wings).
    const amos = $('.amos', this.over);
    const amosFile = dazedFile(CONFIG.COSMETICS ? this.game.mosquito.wear : [], this.game.crispy);
    if (!amos.src.endsWith(amosFile)) amos.src = amosFile;
    const note = $('.learner-note', card);
    const noteText = learnerMove === 'down' ? CONFIG.LEARNER.DOWN_TEXT : learnerMove === 'up' ? CONFIG.LEARNER.UP_TEXT : '';
    note.hidden = !noteText;
    note.textContent = noteText;
    $('.num', card).textContent = fmt(score);
    $('.unit', card).textContent = score === 1 ? 'Bite' : 'Bites';
    $('.newbest', card).hidden = !newBest;
    // One Share score only: the gold one in the New best! box, or else the small one.
    $('.actions [data-act="share"]', card).hidden = newBest;
    card.classList.toggle('nb', newBest);
    $('.nb-num', card).textContent = fmt(score);
    $('.nb-unit', card).textContent = score === 1 ? 'Bite' : 'Bites';
    const bestEl = $('.best', card);
    bestEl.textContent = `Best: ${fmt(best)}`;
    bestEl.hidden = newBest; // the strip already says it
    $('#post-error').textContent = '';
    $('#post-form label').textContent = 'Put your name on the leaderboard';

    // DAILY_ROOM: the Daily Room's result, a challenge's verdict, Beat my round.
    $('.daily-story', card).hidden = true;
    $('.daily-rank', card).hidden = true;
    const beatBtn = $('.beat-btn', card);
    beatBtn.hidden = !canChallenge || !!dailyRound;
    beatBtn.textContent = CONFIG.BEAT.BUTTON;
    const normalBtn = $('.normal-btn', card);
    normalBtn.textContent = CONFIG.DAILY.NORMAL;
    normalBtn.hidden = !!dailyRound || (!challengeResult && !chill); // the Daily Room's is under its buttons
    tag.classList.remove('beat');
    if (dailyRound) {
      const D = CONFIG.DAILY;
      tag.hidden = true; // the headline and the note under the buttons say it
      $('.headline', card).textContent = (dailyRound.official ? D.COMMIT_TITLE : D.PRACTICE_LABEL).replace('{n}', dailyRound.room);
      lineEl.textContent = recapLine(dailyRound.cause);
      lineEl.classList.remove('tip');
      const story = $('.daily-story', card);
      story.textContent = storyLine(dailyRound);
      story.title = summaryLine(dailyRound);
      story.hidden = false;
      bestEl.hidden = true;
      $('.offer', card).hidden = true;
      note.hidden = true;
      this.renderDailyRank();
    } else if (challengeResult) {
      tag.hidden = false;
      tag.classList.add('beat');
      tag.textContent = `${CONFIG.BEAT.LABEL} · not on the leaderboard`;
      $('.headline', card).textContent = challengeResult;
      lineEl.textContent = `${this.game.challenge.name || CONFIG.BEAT.FRIEND}: ${fmt(this.game.challenge.score)}`;
      lineEl.classList.remove('tip');
    }

    // Phase 3: a swat's recap first, then so close, then the lines above.
    if (recap || close) {
      lineEl.textContent = recap ? recap.text : close;
      lineEl.classList.remove('tip');
    }
    this.recapPic = !!recap;
    if (recap) drawRecap($('.recap-pic', card), recap);
    card.classList.toggle('drill', drill);
    if (drill) {
      tag.textContent = label;
      normalBtn.textContent = CONFIG.DRILL.BACK;
      normalBtn.hidden = false;
    }

    if (this.prog) this.prog.gameOver(news);
    this.over.hidden = false;
    this.lockButtons();
    this.shareImg = null;
    this.cardTimer = setTimeout(() => this.preparePoster(), 500); // ready before Share is tapped
    fitText($('.headline', card), 33);
    if (dailyRound) fitText($('.daily-story', card), 20, 13); // one line, however wide this phone's emoji are
    this.fitCard();

    if (dailyRound && dailyRound.official && !dailyRound.debug && !online.player && !this.game.learner.on) {
      // A guest's official flight is on today's board as "Guest mosquito"; a
      // name now goes on it (and on every Daily try from this browser).
      $('#post-form label').textContent = 'Put your name on today’s board';
      this.showPostState('form');
    } else if (!ranked) {
      this.showPostState('none'); // practice and Small small never post
    } else if (online.player) {
      if (newBest) this.submit(true);
      else if (score > online.weekBest()) this.submit(false); // keeps this week's board right, quietly
      else this.showPostState('none');
    } else if (newBest) {
      this.showPostState('form'); // no name yet: ask on every new best until there is one
    } else {
      this.showPostState('none');
    }

    if (this.moodEl) {
      clearTimeout(this.moodTimer);
      this.moodEl.hidden = true;
      if (!offer && !grad && !drill && !this.game.debugRound && mood.due(this.game.rounds)) {
        this.moodTimer = setTimeout(() => this.askMood(), CONFIG.MOOD.WAIT_S * 1000);
      }
    }
  }

  // Amos's new cap on the graduation block, as big as fits.
  drawGradCap(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const img = getImage('cap');
    if (!img) return;
    const k = Math.min((canvas.width - 8) / img.width, (canvas.height - 8) / img.height);
    const w = img.width * k;
    const h = img.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  }

  hideGameOver() {
    clearTimeout(this.cardTimer);
    clearTimeout(this.moodTimer);
    this.over.hidden = true;
    const input = $('#post-name');
    if (document.activeElement === input) input.blur();
  }

  // Ignore "Fly again" (and all the Daily Room's buttons, Share first) for a
  // moment, so a tap meant for the game doesn't land on one as the card appears (the game has the same lock for taps elsewhere).
  lockButtons() {
    const btns = [$('#btn-again'), ...this.card.querySelectorAll('.offer button, .daily-actions button')];
    for (const b of btns) b.disabled = true;
    clearTimeout(this.lockTimer);
    clearTimeout(this.guardTimer);
    this.againDown = false;
    const full = CONFIG.GAME_FEEL ? CONFIG.FEEL.RESTART_LOCK_MS : 350;
    // QUICK_RETRY: Fly again opens early; until the full guard is over, taps on
    // everything else on the card (Share, the leaderboard, links) do nothing.
    const quick = this.game.quickCard;
    this.card.classList.toggle('guard', quick);
    if (quick) this.guardTimer = setTimeout(() => this.card.classList.remove('guard'), full);
    this.lockTimer = setTimeout(() => { for (const b of btns) b.disabled = false; }, quick ? CONFIG.RETRY.LOCK_MS : full);
  }

  onCardClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    // A finger already down when the guard ended isn't a press (e.detail is 0 for a key).
    if (act === 'again' && CONFIG.QUICK_RETRY && e.detail > 0 && !this.againDown) return;
    clearTimeout(this.moodTimer); // busy with something else: don't ask
    if (act === 'again') this.game.restart();
    else if (act === 'practise') this.game.practiseDaily();
    else if (act === 'dshare') this.shareDaily();
    else if (act === 'today') {
      this.period = 'today';
      this.openBoard();
    } else if (act === 'normal') this.game.normalGame();
    else if (act === 'beat') this.shareBeat();
    else if (act === 'share') this.shareCard(btn.closest('.newbest') ? 'new_best' : 'game_over');
    else if (act === 'board') this.openBoard();
    else if (act === 'wear' && this.prog) this.prog.wearNow(btn);
    else if (act === 'learn-yes') {
      this.game.acceptLearner();
      $('.offer', this.card).hidden = true;
      this.game.restart();
    } else if (act === 'learn-no') {
      this.game.declineLearner();
      $('.offer', this.card).hidden = true;
      this.fitCard();
    }
  }

  // none | form | posting | posted | error
  showPostState(state, text = '') {
    $('#post').dataset.state = state;
    const status = $('#post-status');
    status.className = 'when-status status';
    if (state === 'posting') status.textContent = 'Posting your new best…';
    else if (state === 'posted') status.textContent = text;
    else if (state === 'error') {
      status.textContent = text;
      status.classList.add('bad');
    } else status.textContent = '';
    this.fitCard();
  }

  // An ordinary crash has little on the card, so the card's top edge (with
  // the hook and Amos) comes down to fit it instead of leaving it half empty.
  // Fly again and the other buttons stay pinned where they always are. A new
  // best keeps the full card.
  fitCard() {
    const card = $('.cal', this.over);
    // A swat's picture goes on only if everything else still fits.
    const pic = $('.recap-pic', card);
    pic.hidden = true;
    this.fitDaily(card);
    this.fitFull(card);
    if (this.recapPic && !this.over.hidden) {
      this.over.style.setProperty('--drop', '0px');
      pic.hidden = false;
      if (this.cardSpace() < 8) pic.hidden = true;
    }
    if (this.over.hidden || card.classList.contains('nb')) {
      this.over.style.setProperty('--drop', '0px');
      return;
    }
    this.over.style.setProperty('--drop', '0px');
    const PAD = 24; // paper above and below the content
    const drop = Math.max(0, Math.floor(this.cardSpace() - PAD * 2));
    this.over.style.setProperty('--drop', `${drop}px`);
  }

  // Any other card with too much on it (a first new best has the name box, and
  // often an outfit or a mission too): tighten it, then leave out what's said
  // twice, then the extras. The headline, the new best strip, the outfit or
  // mission line, the offer and the name box always stay. Runs again when the
  // name box goes, so what was left out comes back.
  fitFull(card) {
    const steps = ['snug', 'cut-score', 'cut-breakdown', 'cut-beat', 'cut-line'];
    card.classList.remove(...steps);
    if (this.over.hidden || card.classList.contains('daily')) return;
    this.over.style.setProperty('--drop', '0px');
    for (const s of steps) {
      if (this.cardSpace() >= 4) return;
      card.classList.add(s);
    }
  }

  // A Daily Room result has the most on it. When it's too much for the card,
  // tighten it, then leave out the extras one by one, rather than cut lines off.
  fitDaily(card) {
    const steps = ['tight', 'no-breakdown', 'no-progress', 'no-line', 'no-recap'];
    card.classList.remove(...steps);
    if (this.over.hidden || !card.classList.contains('daily')) return;
    this.over.style.setProperty('--drop', '0px');
    for (const s of steps) {
      if (this.cardSpace() >= 4) return;
      card.classList.add(s);
    }
  }

  // Empty height left on the full card (--drop at 0); negative if it's overfull.
  cardSpace() {
    const body = $('.cal-body', this.card);
    const parts = [...body.children].filter((el) => el.offsetHeight > 0);
    const gap = parseFloat(getComputedStyle(body).rowGap) || 0;
    return body.clientHeight - parts.reduce((h, el) => h + el.offsetHeight, 0) - gap * Math.max(0, parts.length - 1);
  }

  // "Posted. You're #3 this week."
  postedText(result) {
    if (result && result.week) return `Posted. You're #${fmt(result.week.rank)} this week.`;
    if (result && result.all) return `Posted. You're #${fmt(result.all.rank)} all time.`;
    return 'Posted.';
  }

  // Post this round. `show`: a new best, so say how it went; otherwise quiet.
  async submit(show) {
    if (show) this.showPostState('posting');
    const run = await this.run;
    if (!run) {
      if (show) this.showPostState('error', 'Leaderboard is offline. Your best is saved on this phone.');
      return;
    }
    try {
      const result = await online.submit(run, this.score);
      if (show) this.showPostState('posted', this.postedText(result));
    } catch (e) {
      if (show) this.showPostState('error', `Not posted: ${e.message}`);
    }
  }

  async register() {
    const input = $('#post-name');
    const btn = $('#post-btn');
    const err = $('#post-error');
    const name = input.value.replace(/\s+/g, ' ').trim();
    err.textContent = '';
    if (name.length < 2) {
      err.textContent = 'Name must be at least 2 characters';
      this.fitCard(); // the message adds a line
      input.focus();
      return;
    }
    btn.disabled = true;
    try {
      // A Daily Room round has no run to post: the name goes on today's board.
      const run = this.dailyCard ? null : await this.run;
      const d = await online.register(name, run, this.dailyCard ? 0 : this.score);
      if (this.prog) this.prog.pushCopy();
      track('name_saved', null, 'game_over');
      this.shareImg = null;
      this.preparePoster(); // it now carries the name
      input.blur();
      if (this.dailyCard) {
        this.showPostState('posted', `Saved, ${online.player.name}. You're on today's board.`);
        daily.refresh();
      } else if (d.result) this.showPostState('posted', this.postedText(d.result));
      else this.showPostState('error', `Name saved. Score not posted: ${d.scoreError || 'leaderboard offline'}`);
    } catch (e) {
      err.textContent = e.message;
      this.fitCard();
    } finally {
      btn.disabled = false;
    }
  }

  // ---- Leaderboard (the WANTED poster) ----

  openBoard() {
    this.board.hidden = false;
    $('#board-backdrop').hidden = false;
    this.trophy.hidden = true;
    $('#join-msg').textContent = '';
    this.loadBoard(this.period);
  }

  closeBoard() {
    this.board.hidden = true;
    this.privacy.hidden = true;
    $('#board-backdrop').hidden = true;
    const input = $('#join-name');
    if (document.activeElement === input) input.blur();
  }

  async loadBoard(period) {
    this.period = period;
    if (CONFIG.DAILY_ROOM) this.renderReminder();
    for (const tab of this.board.querySelectorAll('[data-period]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.period === period));
    }
    fitText($('#board-title'), 44);
    $('#board-sub').textContent = period === 'week'
      ? 'Most wanted mosquitoes this week'
      : period === 'today'
        ? `Daily Room${daily.info ? ` #${daily.info.room}` : ''}: one official flight each`
        : 'Most wanted mosquitoes of all time';
    const podium = $('#board-podium');
    const list = $('#board-list');
    const meRow = $('#board-me');
    podium.hidden = true;
    meRow.hidden = true;
    $('#board-empty').hidden = true;
    $('#board-gap').textContent = '';
    $('#board-reset').textContent = '';
    $('#board-join').hidden = true;
    list.replaceChildren(el('li', 'msg', 'Loading…'));
    const req = ++this.boardReq;
    let d;
    try {
      d = await online.leaderboard(period);
    } catch (e) {
      if (req === this.boardReq) list.replaceChildren(el('li', 'msg', e.message));
      return;
    }
    if (req !== this.boardReq) return; // a newer tab was picked meanwhile
    this.boardData = d;
    if (period === 'week') this.noteTop(d);

    // Top three on the podium, the rest in the list.
    const top = d.entries.slice(0, 3);
    if (top.length) {
      podium.replaceChildren(...[top[1], top[0], top[2]].map((r, i) => this.step(r, [2, 1, 3][i])));
      podium.hidden = false;
    }
    list.replaceChildren(...d.entries.slice(3).map((r) => this.row(r)));

    // Your own row, pinned at the bottom when you're outside the top 50.
    // (Inside the top 50, your row in the list sticks to the bottom edge instead.)
    const me = d.me;
    if (me && me.rank && !d.entries.some((r) => r.me)) {
      meRow.replaceChildren(...this.row({ rank: me.rank, name: me.name, score: me.score, me: true }).childNodes);
      meRow.hidden = false;
    }
    $('#board-gap').textContent = this.gapText(me);

    if (d.entries.length < 5) $('#board-empty').hidden = false;
    $('#board-join').hidden = !!online.player;
    if (period === 'week') $('#board-reset').textContent = resetText(d.resetsAt);
    if (period === 'today') {
      $('#board-sub').textContent = `Daily Room #${d.room}: one official flight each`;
      const now = daily.info ? daily.now() : Date.now(); // the server's clock
      $('#board-reset').textContent = `Equal scores share a place. ${CONFIG.DAILY.NEXT.replace('{t}', untilText(d.resetsAt - now))}.`;
      if (!d.entries.length) $('#board-empty').hidden = true;
      if (!d.entries.length) list.replaceChildren(el('li', 'msg', 'Nobody don fly today’s room yet. Be the first!'));
    }
  }

  // "47 bites behind Tunde"
  gapText(me) {
    if (this.period === 'today') {
      if (!me || !me.rank) return online.player || daily.today() ? 'No official flight on today’s board yet.' : '';
      if (!me.above) return `#${fmt(me.rank)} today. Nobody fit catch you!`;
      const g = me.above.score - me.score;
      return `#${fmt(me.rank)} · ${fmt(g)} ${g === 1 ? 'bite' : 'bites'} behind ${me.above.name}`;
    }
    if (!online.player) return '';
    if (!me || !me.rank) {
      return this.period === 'week' ? 'No score this week yet.' : 'No score yet.';
    }
    if (!me.above) return `You're #1. Nobody fit catch you!`;
    const gap = me.above.score - me.score;
    if (gap === 0) return `#${fmt(me.rank)} · level with ${me.above.name}, but they got there first`;
    return `#${fmt(me.rank)} · ${fmt(gap)} ${gap === 1 ? 'bite' : 'bites'} behind ${me.above.name}`;
  }

  // One podium place: name, score, and a gold, silver or bronze block.
  step(r, place) {
    const col = el('div', `step p${place}${r && r.me ? ' me' : ''}`);
    if (!r) {
      col.classList.add('vacant');
      col.append(el('span', 'who', '—'), el('span', 'pts', ''), el('span', 'block', String(place)));
      return col;
    }
    col.append(
      el('span', 'who', r.me ? `${r.name} (you)` : r.name),
      el('span', 'pts', fmt(r.score)),
      el('span', 'block', String(r.rank || place)), // equal scores share a place on Today
    );
    return col;
  }

  row(r) {
    const li = el('li', r.me ? 'me' : '');
    li.append(
      el('span', 'rank', `#${fmt(r.rank)}`),
      el('span', 'name', r.me ? `${r.name} (you)` : r.name),
      el('span', 'pts', fmt(r.score)),
    );
    return li;
  }

  // ---- Score card (Share score) ----

  // This round's card as a JPEG, made once per name/score.
  cardBlob() {
    const info = {
      name: (online.player && online.player.name) || CONFIG.CARD_NO_NAME,
      score: this.score || 0,
      newBest: !!this.game.newBest,
      label: [CONFIG.LEARNER.LABEL, CONFIG.CHILL.LABEL].includes(this.label) ? this.label : '',
      cap: !!this.game.mosquito.cap,
      wear: this.game.mosquito.wear.slice(),
      gold: progress.weekDone().gold,
      crispy: !!this.game.crispy,
    };
    return this.keepCard(info);
  }

  // One poster is kept at a time: the same details give the same image.
  keepCard(info) {
    const key = JSON.stringify(info);
    if (!this.shareImg || this.shareImg.key !== key) {
      const promise = makeCard(info);
      this.shareImg = { key, promise };
      promise.catch(() => { if (this.shareImg && this.shareImg.promise === promise) this.shareImg = null; });
    }
    return this.shareImg.promise;
  }

  // Make the poster the card's Share button will send: today's official
  // flight on a Daily Room card, else this round's.
  preparePoster() {
    const r = this.dailyCard ? daily.today() : null;
    (r ? this.dailyBlob(r) : this.cardBlob()).catch(() => {});
  }

  // Share the card image with the share sheet; or save it and copy the text.
  async shareCard(source) {
    track('share_tap', this.score, source);
    const text = `${shareMessage(this.score)} ${CONFIG.SHARE_URL}`;
    let file = null;
    try {
      const blob = await this.cardBlob();
      file = new File([blob], `amos-kito-${this.score}-bites.jpg`, { type: 'image/jpeg' });
    } catch (e) {
      file = null;
    }
    await this.shareFile(file, text, this.score, { sheet: 'sheet', download: 'download' });
  }

  // Send an image and its text to the share sheet; without one (or if it
  // fails), save the image and copy the text. `done`: share_done's label for each.
  async shareFile(file, text, score, done) {
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        track('share_done', score, done.sheet);
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // closed the share sheet
      }
    }
    await this.saveAndCopy(file, text, score, done.download);
  }

  // Fallback: download the image and copy the text, then say so.
  async saveAndCopy(file, text, score, label) {
    let saved = false;
    if (file) {
      try {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        saved = true;
      } catch (e) {
        saved = false;
      }
    }
    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (e) {
        copied = legacyCopy(text);
      }
    } else {
      copied = legacyCopy(text);
    }
    if (saved || copied) track('share_done', score, label);
    const msg = saved && copied ? 'Image saved. Share text copied.'
      : saved ? 'Image saved. Could not copy the text.'
        : copied ? 'Share text copied.' : 'Could not share. Try again.';
    this.toast(msg, 2600);
  }

  // Share sheet with a challenge: "I don get 42 Bites for Amos Kito..."
  challenge() {
    const d = this.boardData;
    const mine = d && d.me && d.me.score ? d.me.score : this.game.best;
    const text = mine > 0
      ? `I don get ${fmt(mine)} ${mine === 1 ? 'Bite' : 'Bites'} for Amos Kito. Oya, beat me if you fit! https://amoskito.app/`
      : 'Amos Kito no easy o! Come try am, make we see who go get more Bites: https://amoskito.app/';
    track('share_tap', mine, 'challenge');
    if (navigator.share) {
      navigator.share({ text }).then(() => track('share_done', mine, 'challenge'), (e) => {
        if (!e || e.name !== 'AbortError') this.game.copyShare(text, '');
      });
    } else {
      this.game.copyShare(text, '');
    }
  }

  // Put a name down from the poster, for players who skipped the name box.
  async joinFromBoard() {
    const input = $('#join-name');
    const msg = $('#join-msg');
    const name = input.value.replace(/\s+/g, ' ').trim();
    msg.className = 'join-msg bad';
    if (name.length < 2) {
      msg.textContent = 'Name must be at least 2 characters';
      return;
    }
    const btn = $('#board-join button');
    btn.disabled = true;
    try {
      await online.claimName(name);
      if (this.prog) this.prog.pushCopy();
      track('name_saved', null, 'board');
      input.blur();
      input.value = '';
      msg.className = 'join-msg';
      msg.textContent = `Saved, ${online.player.name}. Your next new best goes up by itself.`;
      this.loadBoard(this.period);
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  }

  // ---- Toast ----

  toast(text, ms) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
