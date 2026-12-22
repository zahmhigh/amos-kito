// "Add to home screen" note on the title screen.
//
// Shown only on the title screen, from the CONFIG.HOME_PROMPT.FROM_SESSION-th
// session on (sessions are counted in src/track.js), never when the game
// already runs from the home screen. "Not now" waits WAIT_DAYS before it may
// show again, and it shows at most MAX_SHOWS times in all.
//
// Android Chrome and other browsers that fire beforeinstallprompt: "Add" opens
// the browser's own install dialog. iPhone and iPad: "Add" shows how to do it
// from the Share button instead.

import { CONFIG } from './config.js';
import { track, sessions } from './track.js';

const KEY = 'amoskito.homePrompt'; // { shown, nextAt, done }
const DAY_MS = 86400 * 1000;
const P = CONFIG.HOME_PROMPT;
const $ = (sel, root = document) => root.querySelector(sel);

const SHARE_ICON = '<svg class="ios-share" viewBox="0 0 24 24" aria-label="Share"><path d="M12 3l4 4h-3v8h-2V7H8l4-4zM5 10h3v2H7v8h10v-8h-1v-2h3v12H5V10z" fill="currentColor"/></svg>';

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') return { shown: 0, nextAt: 0, done: false, ...s };
  } catch (e) {
    // start over
  }
  return { shown: 0, nextAt: 0, done: false };
}

function isIos() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Running from the home screen?
export function standalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || navigator.standalone === true;
}

export class HomePrompt {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.el = $('#home-note');
    this.state = load();
    this.ios = isIos();
    this.deferred = null;     // the browser's saved beforeinstallprompt event
    this.triedThisPage = false;
    this.platform = this.ios ? 'ios' : 'native';

    $('.hn-text', this.el).textContent = P.TEXT;
    $('.hn-sub', this.el).textContent = P.SUBTEXT;
    $('.hn-add', this.el).textContent = P.ADD;
    $('.hn-later', this.el).textContent = P.LATER;
    $('.hn-ok', this.el).textContent = P.IOS_OK;
    const steps = $('.hn-ios', this.el);
    const [before, after] = P.IOS_TEXT.split('{share}');
    steps.replaceChildren(document.createTextNode(before || ''));
    steps.insertAdjacentHTML('beforeend', SHARE_ICON);
    steps.append(document.createTextNode(after || ''));

    $('.hn-add', this.el).addEventListener('click', () => this.add());
    $('.hn-later', this.el).addEventListener('click', () => this.later());
    $('.hn-ok', this.el).addEventListener('click', () => this.hide());

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); // keep the browser's own banner away; "Add" opens it
      this.deferred = e;
      this.maybeShow();
    });
    window.addEventListener('appinstalled', () => {
      track('app_installed');
      this.save({ done: true });
      this.hide();
    });

    if (this.ios) setTimeout(() => this.maybeShow(), P.DELAY_S * 1000);
  }

  save(patch) {
    this.state = { ...this.state, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch (e) {
      // Storage blocked: remembered for this visit only.
    }
  }

  open() {
    return !this.el.hidden;
  }

  // Whether the note may show right now.
  allowed() {
    const s = this.state;
    return !s.done
      && s.shown < P.MAX_SHOWS
      && Date.now() >= s.nextAt
      && sessions.count >= P.FROM_SESSION
      && !standalone()
      && this.game.state === 'title'
      && !this.game.introOnTitle() // not over the guided first flight's title screen
      && !this.ui.blocking();
  }

  maybeShow() {
    if (this.triedThisPage || this.open()) return;
    if (!this.ios && !this.deferred) return; // nothing "Add" could do
    if (!this.allowed()) return;
    this.triedThisPage = true; // once per page load: the start of the session
    this.el.classList.remove('steps');
    this.el.hidden = false;
    this.save({ shown: this.state.shown + 1 });
    track('home_prompt_shown', null, this.platform);
  }

  hide() {
    this.el.hidden = true;
    this.el.classList.remove('steps');
  }

  // Called every frame: the note lives on the title screen only.
  sync() {
    if (this.open() && this.game.state !== 'title') this.hide();
  }

  async add() {
    track('home_prompt_accepted', null, this.platform);
    if (this.ios) {
      // No install dialog on iPhone: show the steps. It may come back after the wait,
      // since Safari can't tell us whether it was added.
      this.save({ nextAt: Date.now() + P.WAIT_DAYS * DAY_MS });
      this.el.classList.add('steps');
      return;
    }
    this.hide();
    const e = this.deferred;
    this.deferred = null; // each one can only be used once
    if (!e) return;
    try {
      e.prompt();
      const choice = await e.userChoice;
      if (choice && choice.outcome === 'accepted') this.save({ done: true });
      else {
        track('home_prompt_dismissed', null, 'native_dialog');
        this.save({ nextAt: Date.now() + P.WAIT_DAYS * DAY_MS });
      }
    } catch (err) {
      this.save({ nextAt: Date.now() + P.WAIT_DAYS * DAY_MS });
    }
  }

  later() {
    track('home_prompt_dismissed', null, this.platform);
    this.save({ nextAt: Date.now() + P.WAIT_DAYS * DAY_MS });
    this.hide();
  }
}
