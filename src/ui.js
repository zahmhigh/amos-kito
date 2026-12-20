// HTML layer over the canvas: the game-over card (score, share, name entry,
// rank) and the leaderboard. Laid out in the game's 360x640 logical space and
// scaled with the canvas, so it lines up on every screen.
//
// Elements with data-ui take their own taps; main.js leaves those alone.

import { online } from './online.js';
import { CONFIG } from './config.js';
import { track } from './track.js';
import { makeCard } from './sharecard.js';
import { HomePrompt } from './home.js';
import { shareMessage, legacyCopy } from './game.js';
import { getImage } from './sprites.js';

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
function fitText(node, max) {
  let size = max;
  node.style.fontSize = `${size}px`;
  while (node.scrollWidth > node.clientWidth && size > 20) {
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
    this.titleTop = $('#title-top');
    this.privacy = $('#privacy');
    this.topLine = '';     // "#1 this week: …", empty when the board is empty or offline
    this.toastEl = $('#toast');
    this.period = 'week';
    this.boardReq = 0;

    this.trophy.addEventListener('click', () => this.openBoard());
    this.titleTop.addEventListener('click', () => {
      this.period = 'week';
      this.openBoard();
    });
    $('#board-privacy').addEventListener('click', () => { this.privacy.hidden = false; });
    $('#privacy-close').addEventListener('click', () => { this.privacy.hidden = true; });
    this.loadTitleTop();
    this.card.addEventListener('click', (e) => this.onCardClick(e));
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
    // Guided first flight (GUIDED_FLIGHT): Skip intro on its title screen,
    // How to fly on the title screen afterwards.
    this.skipIntro = $('#skip-intro');
    this.howToFly = $('#how-to-fly');
    this.skipIntro.textContent = CONFIG.GUIDED.SKIP;
    this.howToFly.textContent = CONFIG.GUIDED.REPLAY;
    this.skipIntro.addEventListener('click', () => this.game.skipIntro());
    this.howToFly.addEventListener('click', () => this.game.replayIntro());
    $('.offer-yes', this.card).textContent = CONFIG.LEARNER.YES;
    $('.offer-no', this.card).textContent = CONFIG.LEARNER.NO;
    $('.offer-text', this.card).textContent = CONFIG.LEARNER.OFFER;
    $('.grad-text', this.card).textContent = CONFIG.LEARNER.GRADUATED;
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.privacy.hidden) this.privacy.hidden = true;
      else if (!this.board.hidden) this.closeBoard();
    });
  }

  // Place the layer exactly over the canvas.
  fit(canvas, scale) {
    const r = canvas.getBoundingClientRect();
    this.root.style.left = `${r.left}px`;
    this.root.style.top = `${r.top}px`;
    this.root.style.transform = `scale(${scale})`;
  }

  // Called every frame: the trophy shows on the title and "tap to fly" screens.
  sync() {
    const s = this.game.state;
    const show = (s === 'title' || s === 'ready') && this.board.hidden;
    if (this.trophy.hidden === show) this.trophy.hidden = !show;
    const intro = this.game.introOnTitle();
    // While the guided first flight waits, the title screen keeps to Tap to
    // fly, the trophy, mute and Skip intro.
    const top = s === 'title' && this.board.hidden && !!this.topLine && !intro;
    if (this.titleTop.hidden === top) this.titleTop.hidden = !top;
    const skip = s === 'title' && this.board.hidden && intro;
    if (this.skipIntro.hidden === skip) this.skipIntro.hidden = !skip;
    const how = s === 'title' && this.board.hidden && !intro && !!CONFIG.GUIDED_FLIGHT && !!this.game.lesson;
    if (this.howToFly.hidden === how) this.howToFly.hidden = !how;
    this.home.sync();
  }

  // The "add to home screen" note is up (the wall notice steps aside for it).
  homeOpen() {
    return this.home.open();
  }

  // "#1 this week: Tunde, 70 bites" under the best score on the title screen.
  async loadTitleTop(retry = true) {
    try {
      const d = await online.leaderboard('week');
      const first = d.entries[0];
      if (!first) return;
      this.topLine = `#1 this week: ${first.name}, ${fmt(first.score)} ${first.score === 1 ? 'bite' : 'bites'}`;
      this.titleTop.textContent = this.topLine;
    } catch (e) {
      // Offline or no leaderboard: leave the line hidden, but try once more.
      if (retry) setTimeout(() => this.loadTitleTop(false), 5000);
    }
  }

  // True while the leaderboard covers the game, so stray keys don't restart it.
  blocking() {
    return !this.board.hidden || !this.privacy.hidden;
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
  showGameOver({ score, best, newBest, line, headline, run, ranked = true, label = '', tip = false,
    breakdown = '', offer = false, learnerMove = null, level = 0 }) {
    this.run = run;
    this.score = score;
    this.label = label;
    const card = $('.cal', this.over);
    $('.headline', card).textContent = headline || 'You no see road?!';
    const lineEl = $('.line', card);
    lineEl.textContent = line || '';
    lineEl.classList.toggle('tip', tip);
    const tag = $('.tag', card);
    tag.hidden = !label;
    tag.classList.toggle('learn', label === CONFIG.LEARNER.LABEL); // green; Practice is blue, as in the game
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

    this.over.hidden = false;
    this.lockButtons();
    this.shareImg = null;
    this.cardTimer = setTimeout(() => this.cardBlob().catch(() => {}), 500); // ready before Share is tapped
    fitText($('.headline', card), 33);
    this.fitCard();

    if (!ranked) {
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
    this.over.hidden = true;
    const input = $('#post-name');
    if (document.activeElement === input) input.blur();
  }

  // Ignore "Fly again" for a moment, so a tap meant for the game doesn't land
  // on it as the card appears (the game has the same lock for taps elsewhere).
  lockButtons() {
    const btns = [$('#btn-again'), ...this.card.querySelectorAll('.offer button')];
    for (const b of btns) b.disabled = true;
    clearTimeout(this.lockTimer);
    const ms = CONFIG.GAME_FEEL ? CONFIG.FEEL.RESTART_LOCK_MS : 350;
    this.lockTimer = setTimeout(() => { for (const b of btns) b.disabled = false; }, ms);
  }

  onCardClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'again') this.game.restart();
    else if (act === 'share') this.shareCard(btn.closest('.newbest') ? 'new_best' : 'game_over');
    else if (act === 'board') this.openBoard();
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
    if (this.over.hidden || card.classList.contains('nb')) {
      this.over.style.setProperty('--drop', '0px');
      return;
    }
    this.over.style.setProperty('--drop', '0px');
    const body = $('.cal-body', card);
    const parts = [...body.children].filter((el) => el.offsetHeight > 0);
    const gap = parseFloat(getComputedStyle(body).rowGap) || 0;
    const content = parts.reduce((h, el) => h + el.offsetHeight, 0) + gap * Math.max(0, parts.length - 1);
    const PAD = 24; // paper above and below the content
    const drop = Math.max(0, Math.floor(body.clientHeight - content - PAD * 2));
    this.over.style.setProperty('--drop', `${drop}px`);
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
      input.focus();
      return;
    }
    btn.disabled = true;
    try {
      const run = await this.run;
      const d = await online.register(name, run, this.score);
      track('name_saved', null, 'game_over');
      this.shareImg = null;
      this.cardBlob().catch(() => {}); // the card now carries the name
      input.blur();
      if (d.result) this.showPostState('posted', this.postedText(d.result));
      else this.showPostState('error', `Name saved. Score not posted: ${d.scoreError || 'leaderboard offline'}`);
    } catch (e) {
      err.textContent = e.message;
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
    for (const tab of this.board.querySelectorAll('[data-period]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.period === period));
    }
    fitText($('#board-title'), 44);
    $('#board-sub').textContent = period === 'week'
      ? 'Most wanted mosquitoes this week'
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
  }

  // "47 bites behind Tunde"
  gapText(me) {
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
      el('span', 'block', String(place)),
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
      label: this.label === CONFIG.LEARNER.LABEL ? this.label : '',
      cap: !!this.game.mosquito.cap,
    };
    const key = `${info.name}|${info.score}|${info.newBest}|${info.label}|${info.cap}`;
    if (!this.shareImg || this.shareImg.key !== key) {
      const promise = makeCard(info);
      this.shareImg = { key, promise };
      promise.catch(() => { if (this.shareImg && this.shareImg.promise === promise) this.shareImg = null; });
    }
    return this.shareImg.promise;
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
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        track('share_done', this.score, 'sheet');
      } catch (e) {
        if (e && e.name === 'AbortError') return; // closed the share sheet
        this.saveAndCopy(file, text);
      }
      return;
    }
    this.saveAndCopy(file, text);
  }

  // Fallback: download the image and copy the text, then say so.
  async saveAndCopy(file, text) {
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
    if (saved || copied) track('share_done', this.score, 'download');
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
