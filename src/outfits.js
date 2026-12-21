// Outfits for Amos (COSMETICS): their art and how they're drawn.
//
// Every outfit but the golden wings is drawn exactly like the graduation
// cap: a small image placed at a fixed spot in the base image's own pixels
// (one mosquito_fly.png frame, the same for all four frames, or the dazed
// still), scaled and transformed with Amos, so it follows his position, tilt
// and spin. The golden wings swap Amos's own sprites for gold copies with
// the same layout. Outfits are pure decoration: nothing here touches a hitbox.
//
// Drawing order: the wing sprite, then body, neck, face and head, so a hat
// always sits on top. If an image fails to load, Amos just goes without it.

import { CONFIG } from './config.js';
import { ASSETS, hasImage, loadAsset } from './sprites.js';

const art = {};        // `${id}:${pose}` -> image
let loading = null;

function load(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = file;
  });
}

// Load every overlay outfit's art (small: a few KB each). Called once COSMETICS is on.
export function loadOutfits() {
  if (loading) return loading;
  const jobs = [];
  for (const [id, item] of Object.entries(CONFIG.OUTFITS)) {
    for (const pose of ['fly', 'dazed']) {
      const p = item[pose];
      if (p.file) jobs.push(load(p.file).then((img) => { if (img) art[`${id}:${pose}`] = img; }));
    }
  }
  loading = Promise.all(jobs);
  return loading;
}

// The golden wings' two sprites (about 90 KB): loaded only once they're worn
// or the wardrobe shows them.
export function loadGold() {
  return Promise.all(['mosquito_gold', 'mosquito_dazed_gold', 'mosquito_dazed_gold_crispy'].map(loadAsset));
}

export function outfitArt(id, pose) {
  return art[`${id}:${pose}`] || null;
}

// Worn items in drawing order (wings, body, neck, face, head). `worn`: { slot: id }.
export function wornList(worn) {
  if (!worn) return [];
  return CONFIG.OUTFIT_SLOTS.map((s) => worn[s]).filter((id) => id && CONFIG.OUTFITS[id]);
}

// The sprite to draw Amos with: a worn item's sprite swap (the golden wings)
// once it has loaded, else his own. `base`: 'mosquito' or 'mosquito_dazed'.
export function spriteFor(base, ids) {
  const pose = base === 'mosquito' ? 'fly' : 'dazed';
  for (const id of ids || []) {
    const key = CONFIG.OUTFITS[id][pose].sprite;
    if (key && hasImage(key)) return key;
  }
  return base;
}

// The file of the dazed still to show (the game over card, the share poster).
export function dazedFile(ids, crispy = false) {
  return ASSETS[dazedKey(ids, crispy)].file;
}

// Phase 2.4: the dazed still's sprite key. After a bat death (crispy) Amos is
// burnt: the crispy copy, gold with golden wings. Same layout as mosquito_dazed.
export function dazedKey(ids, crispy = false) {
  const key = (ids || []).map((id) => CONFIG.OUTFITS[id].dazed.sprite).find(Boolean) || 'mosquito_dazed';
  if (!crispy) return key;
  return key === 'mosquito_dazed_gold' ? 'mosquito_dazed_gold_crispy' : 'mosquito_dazed_crispy';
}

// Draw the worn overlay items over `base` ('mosquito' or 'mosquito_dazed'),
// where rect is the base image's on-screen rect, under the current transform.
// Sprite swaps are drawn by whoever draws Amos (spriteFor).
export function drawWear(ctx, base, rect, ids) {
  const pose = base === 'mosquito' ? 'fly' : 'dazed';
  const k = rect.w / ASSETS[base].frameW;
  for (const id of ids) {
    const p = CONFIG.OUTFITS[id][pose];
    if (p.sprite) continue;
    const img = outfitArt(id, pose);
    if (!img) continue;
    ctx.drawImage(img, rect.x + p.x * k, rect.y + p.y * k, p.w * k, p.h * k);
  }
}
