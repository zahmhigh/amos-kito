// HTML layer over the canvas: the game-over card (score, share, name entry,
// rank) and the leaderboard. Laid out in the game's 360x640 logical space and
// scaled with the canvas, so it lines up on every screen.
//
// Elements with data-ui take their own taps; main.js leaves those alone.

import { online } from './online.js';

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
    this.board = $('#board');
    this.trophy = $('#trophy');
    this.toastEl = $('#toast');
    this.period = 'week';
    this.result = null;   // this round's posting result
    this.boardReq = 0;

    this.trophy.addEventListener('click', () => this.openBoard());
    this.over.addEventListener('click', (e) => this.onCardClick(e));
    $('#post-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.register();
    });
    $('#board-close').addEventListener('click', () => this.closeBoard());
    $('#board-backdrop').addEventListener('click', () => this.closeBoard());
    for (const tab of this.board.querySelectorAll('[data-period]')) {
      tab.addEventListener('click', () => this.loadBoard(tab.dataset.period));
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.board.hidden) this.closeBoard();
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
  }

  // True while the leaderboard covers the game, so stray keys don't restart it.
  blocking() {
    return !this.board.hidden;
  }

  // ---- Game over card ----

  showGameOver({ score, best, newBest, line, run }) {
    this.run = run;
    this.score = score;
    this.result = null;
    $('.line', this.over).textContent = line || '';
    $('.num', this.over).textContent = fmt(score);
    $('.unit', this.over).textContent = score === 1 ? 'Bite' : 'Bites';
    const bestEl = $('.best', this.over);
    bestEl.textContent = newBest ? 'New best!' : `Best: ${fmt(best)}`;
    bestEl.classList.toggle('new', newBest);

    // A new best makes sharing the main button; otherwise it's flying again.
    const primary = $('#btn-primary');
    const secondary = $('#btn-secondary');
    primary.dataset.act = newBest ? 'share' : 'again';
    primary.textContent = newBest ? 'Share my score' : 'Fly again';
    primary.classList.toggle('share', newBest);
    secondary.dataset.act = newBest ? 'again' : 'share';
    secondary.textContent = newBest ? 'Fly again' : 'Share score';

    this.over.classList.toggle('celebrate', newBest);
    this.over.hidden = false;
    this.lockButtons();

    if (online.player) this.submit();
    else this.showPostState(score > 0 ? 'form' : 'empty');
  }

  hideGameOver() {
    this.over.hidden = true;
    const input = $('#post-name');
    if (document.activeElement === input) input.blur();
  }

  // Ignore the restart buttons for a moment, so a tap meant for the game
  // doesn't land on them as the card appears.
  lockButtons() {
    const btns = this.over.querySelectorAll('[data-act="again"]');
    btns.forEach((b) => { b.disabled = true; });
    clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => btns.forEach((b) => { b.disabled = false; }), 350);
  }

  onCardClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'again') this.game.restart();
    else if (act === 'share') this.game.share();
    else if (act === 'board') this.openBoard();
  }

  // form: name entry | empty: nothing to post | posting | posted | error
  showPostState(state, info = {}) {
    const box = $('#post');
    box.dataset.state = state;
    const status = $('#post-status');
    const who = $('#post-who');
    who.textContent = online.player ? `Playing as ${online.player.name}` : '';
    status.className = 'status';
    if (state === 'empty') status.textContent = 'Get at least 1 Bite to post your score.';
    else if (state === 'posting') status.textContent = 'Posting your score…';
    else if (state === 'error') {
      status.textContent = info.message || 'Could not post your score.';
      status.classList.add('bad');
    } else if (state === 'posted') {
      const r = info.result;
      status.textContent = '';
      if (r && (r.week || r.all)) {
        const parts = [];
        if (r.week) parts.push(`#${fmt(r.week.rank)} this week`);
        if (r.all) parts.push(`#${fmt(r.all.rank)} all time`);
        const strong = el('strong', '', parts.join(' · '));
        status.append(strong);
        if (info.note) status.append(el('span', 'note', info.note));
      } else {
        status.textContent = info.note || 'Your name is on the board. Get some Bites!';
      }
    }
  }

  async submit() {
    this.showPostState('posting');
    const run = await this.run;
    if (!run) {
      this.showPostState('error', { message: 'Leaderboard is offline. Your best is saved on this phone.' });
      return;
    }
    try {
      const result = await online.submit(run, this.score);
      this.result = result;
      this.showPostState('posted', { result });
    } catch (e) {
      if (!online.player) this.showPostState(this.score > 0 ? 'form' : 'empty');
      else this.showPostState('error', { message: e.message });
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
    btn.textContent = 'Posting…';
    try {
      const run = await this.run;
      const d = await online.register(name, run, this.score);
      input.blur();
      this.result = d.result;
      this.showPostState('posted', {
        result: d.result,
        note: d.scoreError || (run ? '' : 'Name saved. This score couldn’t be posted (offline).'),
      });
    } catch (e) {
      err.textContent = e.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Post score';
    }
  }

  // ---- Leaderboard ----

  openBoard() {
    this.board.hidden = false;
    $('#board-backdrop').hidden = false;
    this.trophy.hidden = true;
    this.loadBoard(this.period);
  }

  closeBoard() {
    this.board.hidden = true;
    $('#board-backdrop').hidden = true;
  }

  async loadBoard(period) {
    this.period = period;
    for (const tab of this.board.querySelectorAll('[data-period]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.period === period));
    }
    const list = $('#board-list');
    const meRow = $('#board-me');
    const foot = $('#board-foot');
    list.replaceChildren(el('li', 'msg', 'Loading…'));
    meRow.hidden = true;
    foot.textContent = '';
    const req = ++this.boardReq;
    let d;
    try {
      d = await online.leaderboard(period);
    } catch (e) {
      if (req === this.boardReq) list.replaceChildren(el('li', 'msg', e.message));
      return;
    }
    if (req !== this.boardReq) return; // a newer tab was picked meanwhile

    if (!d.entries.length) {
      list.replaceChildren(el('li', 'msg', period === 'week'
        ? 'No scores yet this week. Be the first!'
        : 'No scores yet. Be the first!'));
    } else {
      list.replaceChildren(...d.entries.map((r) => this.row(r)));
      const mine = list.querySelector('.me');
      if (mine) mine.scrollIntoView({ block: 'nearest' });
    }
    // Your own rank, pinned under the list when you're outside the top 50.
    if (d.me && !d.entries.some((r) => r.me)) {
      meRow.replaceChildren(...this.row({ rank: d.me.rank, name: d.me.name, score: d.me.score, me: true }).childNodes);
      meRow.hidden = false;
    }
    if (period === 'week') foot.textContent = resetText(d.resetsAt);
    else if (!online.player) foot.textContent = 'Post a score from the game over screen to join.';
  }

  row(r) {
    const li = el('li', r.me ? 'me' : '');
    const medal = r.rank <= 3 ? ` medal m${r.rank}` : '';
    li.append(
      el('span', `rank${medal}`, String(r.rank)),
      el('span', 'name', r.me ? `${r.name} (you)` : r.name),
      el('span', 'pts', fmt(r.score)),
    );
    return li;
  }

  // ---- Toast ----

  toast(text, ms) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
}
