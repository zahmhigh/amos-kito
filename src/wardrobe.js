// Phase 2.3 screens (COSMETICS, MISSIONS): the title screen's Missions and
// Wardrobe buttons, the Amos wardrobe, this week's missions, the one progress line on
// the game over card, and the outfits on dazed Amos there.

import { CONFIG } from './config.js';
import { online } from './online.js';
import { progress, weekOf } from './progress.js';
import { ASSETS, drawSprite, frameAt, getImage } from './sprites.js';
import { drawWear, loadOutfits, loadGold, outfitArt, spriteFor, dazedFile } from './outfits.js';

const $ = (sel, root = document) => root.querySelector(sel);
const SLOT_ORDER = ['head', 'face', 'neck', 'body', 'wings'];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const fmt = (n) => Number(n).toLocaleString('en-NG');
const lower = (name) => name.charAt(0).toLowerCase() + name.slice(1);

// "7 Bites to the face cap", "3 more days to the Ankara bandana".
export function distanceText(id, st) {
  const W = CONFIG.WARDROBE;
  const item = CONFIG.OUTFITS[id];
  const n = Math.max(0, st.need - st.have);
  if (st.kind === 'bites') return W.TO_NEXT.replace('{n}', fmt(n)).replace('{item}', lower(item.name));
  if (st.kind === 'days') return W.DAYS_TO_NEXT.replace('{n}', n).replace('{days}', n === 1 ? 'day' : 'days').replace('{item}', item.name);
  return 'Graduate from Small small';
}

export class ProgressUi {
  constructor(ui, game) {
    this.ui = ui;
    this.game = game;
    this.wardrobe = $('#wardrobe');
    this.missionsEl = $('#missions');
    this.wardrobeBtn = $('#open-wardrobe');
    this.missionsBtn = $('#open-missions');
    this.wardrobeBtn.hidden = !CONFIG.COSMETICS;
    this.missionsBtn.hidden = !CONFIG.MISSIONS;
    this.wardrobeBtn.addEventListener('click', () => this.openWardrobe());
    this.missionsBtn.addEventListener('click', () => this.openMissions());
    for (const p of [this.wardrobe, this.missionsEl]) {
      $('.close', p).addEventListener('click', () => this.close());
    }
    const W = CONFIG.WARDROBE;
    $('.pp-title', this.wardrobe).textContent = W.TITLE;
    $('.wr-lost', this.wardrobe).textContent = W.LOST;
    $('.wr-restore-open', this.wardrobe).textContent = W.RESTORE;
    $('.wr-show-code', this.wardrobe).textContent = `Show my ${W.CODE.toLowerCase()}`;
    $('.wr-show-code', this.wardrobe).addEventListener('click', () => this.showCode());
    $('.wr-restore-open', this.wardrobe).addEventListener('click', () => {
      const f = $('.wr-restore', this.wardrobe);
      f.hidden = !f.hidden;
      if (!f.hidden) $('input', f).focus();
    });
    $('.wr-restore', this.wardrobe).addEventListener('submit', (e) => {
      e.preventDefault();
      this.restore();
    });
    $('.pp-title', this.missionsEl).textContent = CONFIG.MISSIONS_TEXT.TITLE;
    $('.ms-reset', this.missionsEl).textContent = CONFIG.MISSIONS_TEXT.RESETS;
    this.wearCanvas = $('#over .amos-wear');
    this.line = $('#over .progress-line');
    this.raf = 0;
    this.labelButtons();
    if (CONFIG.COSMETICS) loadOutfits().then(() => this.labelButtons());
    $('span', this.wardrobeBtn).textContent = CONFIG.WARDROBE.BUTTON;
    $('span', this.missionsBtn).textContent = CONFIG.MISSIONS_TEXT.BUTTON;
    setTimeout(() => this.pushCopy(), 3000);
  }

  open() {
    return !this.wardrobe.hidden || !this.missionsEl.hidden;
  }

  close() {
    this.wardrobe.hidden = true;
    this.missionsEl.hidden = true;
    cancelAnimationFrame(this.raf);
    this.labelButtons();
  }

  // Called every frame from Ui.sync(): both panels live on the title screen only.
  sync(onTitle) {
    if (!onTitle && this.open()) this.close();
  }

  // The red dots: a new outfit, or missions not looked at yet (a new week's,
  // or one just finished). Opening the panel clears its dot.
  labelButtons() {
    const dot = (btn, text, fresh) => {
      btn.classList.toggle('dot', fresh);
      btn.setAttribute('aria-label', fresh ? `${text} (new)` : text);
    };
    if (CONFIG.COSMETICS) dot(this.wardrobeBtn, CONFIG.WARDROBE.BUTTON, progress.get().fresh.length > 0);
    if (CONFIG.MISSIONS) {
      let seen = '';
      try { seen = localStorage.getItem(CONFIG.MISSIONS_SEEN_KEY) || ''; } catch (e) { seen = this.missionsMark(); }
      seen = seen.split(' ');
      dot(this.missionsBtn, CONFIG.MISSIONS_TEXT.BUTTON, this.missionsMark().split(' ').some((x) => !seen.includes(x)));
    }
  }

  // This week's missions as the player would see them: the week, and which are done.
  missionsMark() {
    const done = progress.missions(this.game.learner.on).filter((m) => m.done).map((m) => m.id);
    return [weekOf().id, ...done].join(' ');
  }

  // ---- Wardrobe ----

  openWardrobe() {
    this.missionsEl.hidden = true;
    this.wardrobe.hidden = false;
    $('.wr-msg', this.wardrobe).textContent = '';
    this.renderWardrobe();
    loadGold().then(() => { if (!this.wardrobe.hidden) this.renderWardrobe(); }); // the golden wings' thumbnail
    const s = progress.get();
    if (s.fresh.length) progress.seen(s.fresh);
    this.pushCopy();
    const loop = (t) => {
      this.drawPreview(t / 1000);
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }

  // Amos flapping, in what he wears.
  drawPreview(timeS) {
    const c = $('.wr-amos', this.wardrobe);
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const a = ASSETS.mosquito;
    const k = 2.2;
    const rect = { x: (c.width - a.drawW * k) / 2, y: (c.height - a.drawH * k) / 2 + 4, w: a.drawW * k, h: a.drawH * k };
    ctx.save();
    ctx.translate(rect.x, rect.y);
    ctx.scale(k, k);
    const r = { x: 0, y: 0, w: a.drawW, h: a.drawH };
    drawSprite(ctx, spriteFor('mosquito', this.game.mosquito.wear), r, frameAt('mosquito', timeS));
    drawWear(ctx, 'mosquito', r, this.game.mosquito.wear);
    ctx.restore();
  }

  renderWardrobe() {
    const s = progress.get();
    const st = progress.outfitState(s);
    const total = progress.total();
    $('.wr-total', this.wardrobe).textContent = `${fmt(total)} total Bites · ${s.days.n} ${s.days.n === 1 ? 'day' : 'days'} played`;
    const slots = $('.wr-slots', this.wardrobe);
    slots.replaceChildren();
    for (const slot of SLOT_ORDER) {
      const ids = Object.keys(CONFIG.OUTFITS).filter((id) => CONFIG.OUTFITS[id].slot === slot);
      if (!ids.length) continue;
      const row = el('div', 'wr-slot');
      row.append(el('span', 'wr-slot-name', CONFIG.WARDROBE.SLOTS[slot]));
      const chips = el('div', 'wr-chips');
      const none = el('button', `wr-chip none${s.worn[slot] ? '' : ' on'}`, CONFIG.WARDROBE.NONE);
      none.type = 'button';
      none.addEventListener('click', () => this.choose(slot, null));
      chips.append(none);
      for (const id of ids) chips.append(this.chip(id, st[id], s.worn[slot] === id, s.fresh.includes(id)));
      row.append(chips);
      slots.append(row);
    }
    const next = progress.nextOutfit(s);
    $('.wr-next', this.wardrobe).textContent = next ? distanceText(next.id, st[next.id]) : '';
    this.renderKeep();
  }

  chip(id, st, worn, fresh) {
    const item = CONFIG.OUTFITS[id];
    const b = el('button', `wr-chip${worn ? ' on' : ''}${st.unlocked ? '' : ' locked'}${fresh ? ' fresh' : ''}`);
    b.type = 'button';
    b.dataset.id = id;
    const c = el('canvas', 'wr-thumb');
    c.width = 88;
    c.height = 88;
    this.drawThumb(c, id, !st.unlocked);
    b.append(c);
    const cap = st.unlocked ? item.name
      : st.kind === 'bites' ? `${fmt(st.need)} Bites` : st.kind === 'days' ? `${st.need} days` : 'Graduate';
    b.append(el('span', 'wr-chip-name', cap));
    b.title = st.unlocked ? item.name : `${item.name}: ${distanceText(id, st)}`;
    b.setAttribute('aria-label', b.title);
    b.disabled = !st.unlocked;
    b.addEventListener('click', () => this.choose(item.slot, worn ? null : id));
    return b;
  }

  // The item's flying art, as big as fits; locked items as a dark outline.
  drawThumb(canvas, id, locked) {
    const ctx = canvas.getContext('2d');
    const p = CONFIG.OUTFITS[id].fly;
    // A sprite swap (the golden wings) shows its first frame; the rest their own art.
    const img = p.sprite ? getImage(p.sprite) : outfitArt(id, 'fly');
    if (!img) return;
    const src = p.sprite ? { x: 0, y: 0, w: ASSETS[p.sprite].frameW, h: ASSETS[p.sprite].frameH } : { x: 0, y: 0, w: img.width, h: img.height };
    const size = p.sprite ? src : p;
    const k = Math.min((canvas.width - 8) / size.w, (canvas.height - 8) / size.h);
    const w = size.w * k;
    const h = size.h * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, src.x, src.y, src.w, src.h, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    if (locked) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#3b2a1e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  choose(slot, id) {
    if (id) progress.wear(id);
    else progress.takeOff(slot);
    this.game.refreshWear();
    this.renderWardrobe();
    this.pushCopy();
  }

  renderKeep() {
    const W = CONFIG.WARDROBE;
    const named = !!online.player;
    const code = progress.code();
    $('.wr-code-text', this.wardrobe).textContent = named ? (code ? `${W.CODE}:` : '') : W.SAVE_NAME;
    const codeEl = $('.wr-code', this.wardrobe);
    codeEl.hidden = !(named && code);
    codeEl.textContent = code;
    codeEl.title = W.CODE_HELP;
    $('.wr-show-code', this.wardrobe).hidden = !named || !!code;
  }

  async showCode() {
    const btn = $('.wr-show-code', this.wardrobe);
    const msg = $('.wr-msg', this.wardrobe);
    btn.disabled = true;
    try {
      await this.pushCopy(true);
      const d = await online.newRecoveryCode();
      progress.setCode(d.code);
      msg.textContent = CONFIG.WARDROBE.CODE_HELP;
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      btn.disabled = false;
      this.renderKeep();
    }
  }

  async restore() {
    const f = $('.wr-restore', this.wardrobe);
    const input = $('input', f);
    const msg = $('.wr-msg', this.wardrobe);
    const code = input.value.trim().toUpperCase();
    if (!code) return;
    $('button', f).disabled = true;
    try {
      const d = await online.recover(code);
      progress.merge(d.progress);
      progress.setCode(code.replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})(.*)$/, '$1-$2-$3'));
      this.game.refreshWear();
      input.value = '';
      f.hidden = true;
      msg.textContent = `Welcome back, ${d.player.name}! Your outfits are here.`;
      this.renderWardrobe();
      this.pushCopy(true);
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      $('button', f).disabled = false;
    }
  }

  // Copy progress to the server for a named player (COSMETICS), when it's
  // changed since the last copy. Quietly does nothing offline.
  async pushCopy(force = false) {
    if (!CONFIG.COSMETICS || !online.player) return;
    const snap = progress.snapshot();
    if (!force && snap.total === progress.get().synced && !this.wornChanged(snap)) return;
    try {
      const d = await online.syncProgress(snap);
      this.lastWorn = JSON.stringify(snap.worn);
      progress.merge(d.progress);
      this.game.refreshWear();
    } catch (e) {
      if (force) throw e;
    }
  }

  wornChanged(snap) {
    return JSON.stringify(snap.worn) !== this.lastWorn;
  }

  // ---- Missions ----

  openMissions() {
    this.wardrobe.hidden = true;
    cancelAnimationFrame(this.raf);
    this.missionsEl.hidden = false;
    try { localStorage.setItem(CONFIG.MISSIONS_SEEN_KEY, this.missionsMark()); } catch (e) { /* no storage: no dot either */ }
    const T = CONFIG.MISSIONS_TEXT;
    const list = progress.missions(this.game.learner.on);
    const ol = $('.ms-list', this.missionsEl);
    ol.replaceChildren(...list.map((m) => {
      const li = el('li', `ms-item ${m.tier}${m.done ? ' done' : ''}`);
      const head = el('div', 'ms-head');
      head.append(el('span', 'ms-tier', T.TIERS[m.tier]), el('span', 'ms-reward', m.done ? '✓ Done' : `+${m.reward} Bites`));
      li.append(head, el('p', 'ms-text', m.text));
      const bar = el('div', 'ms-bar');
      const fill = el('span', 'ms-fill');
      fill.style.width = `${Math.round((100 * m.value) / m.goal)}%`;
      bar.append(fill);
      li.append(bar, el('p', 'ms-count', `${fmt(m.value)} / ${fmt(m.goal)}`));
      return li;
    }));
    const wk = progress.weekDone();
    const status = wk.gold ? 'All three done: your share poster has a gold frame this week.'
      : wk.stamp ? 'This week’s stamp: earned!' : T.STAMP;
    const stamp = $('.ms-stamp', this.missionsEl);
    stamp.textContent = status;
    stamp.classList.toggle('earned', wk.stamp);
  }

  // ---- Game over card ----

  // The one progress line: a new outfit, else a finished mission, else the
  // distance to the next outfit. And the outfits on dazed Amos.
  gameOver(news) {
    this.drawDazedWear();
    const text = $('.pl-text', this.line);
    const wear = $('.pl-wear', this.line);
    wear.hidden = true;
    this.line.hidden = true;
    this.line.classList.remove('unlock', 'mission');
    if (!news) return;
    const fresh = news.unlocked.filter((id) => id !== 'gradcap');
    if (CONFIG.COSMETICS && fresh.length) {
      const id = fresh[fresh.length - 1];
      const item = CONFIG.OUTFITS[id];
      text.textContent = `${CONFIG.WARDROBE.UNLOCKED.replace('{item}', item.name)} ${item.line}`;
      wear.textContent = CONFIG.WARDROBE.WEAR;
      wear.dataset.id = id;
      wear.disabled = false;
      wear.hidden = false;
      this.line.classList.add('unlock');
      progress.seen([id]);
    } else if (CONFIG.MISSIONS && news.missions.length) {
      const m = news.missions[news.missions.length - 1];
      text.textContent = CONFIG.MISSIONS_TEXT.DONE.replace('{text}', m.text).replace('{n}', m.reward);
      this.line.classList.add('mission');
    } else if (CONFIG.COSMETICS) {
      const next = progress.nextOutfit();
      if (!next) return;
      text.textContent = distanceText(next.id, progress.outfitState()[next.id]);
    } else {
      return;
    }
    this.line.hidden = false;
    setTimeout(() => this.pushCopy(), 1500);
  }

  // Wear now, from the card.
  wearNow(btn) {
    progress.wear(btn.dataset.id);
    this.game.refreshWear();
    this.drawDazedWear();
    btn.textContent = CONFIG.WARDROBE.WEARING;
    btn.disabled = true;
    this.ui.shareImg = null;
    this.pushCopy();
  }

  // Outfits over the card's dazed Amos: the canvas covers his image with
  // 40 source pixels to spare on every side.
  drawDazedWear() {
    if (!CONFIG.COSMETICS) return;
    const c = this.wearCanvas;
    const wear = this.game.mosquito.wear;
    // Golden wings: the gold dazed still in place of the plain one.
    const amos = $('#over .amos');
    const file = dazedFile(wear, this.game.crispy); // crispy after a bat death (Phase 2.4)
    if (!amos.src.endsWith(file)) amos.src = file;
    c.hidden = !wear.length;
    $('#over .amos-cap').hidden = true;
    if (!wear.length) return;
    loadOutfits().then(() => {
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      drawWear(ctx, 'mosquito_dazed', { x: 40, y: 40, w: 480, h: 238 }, this.game.mosquito.wear);
    });
  }
}
