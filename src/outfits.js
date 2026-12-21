// Outfits for Amos (COSMETICS): their art and how they're drawn.
//
// Every outfit is drawn exactly like the graduation cap: a small image placed
// at a fixed spot in the base image's own pixels (one mosquito_fly.png frame,
// the same for all four frames, or the dazed still), scaled and transformed
// with Amos, so it follows his position, tilt and spin. Outfits are pure
// decoration: nothing here touches a hitbox.
//
// Items without art yet (file: null in CONFIG.OUTFITS) get placeholder art
// drawn in code, at the item's size. Swap in the real file and the
// placeholder goes away; nothing else changes.

import { CONFIG } from './config.js';
import { ASSETS } from './sprites.js';

const art = {};        // `${id}:${pose}` -> image or canvas
let loading = null;

function canvas(w, h, scale) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  return { c, ctx };
}

// Placeholder art, in a w x h box (base-image pixels). Simple and obviously
// temporary, but in the right place and colours.
function placeholder(id, w, h) {
  const { c, ctx } = canvas(w, h, Math.max(1, 64 / Math.max(w, h)));
  const ink = '#2a1d14';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.08);
  ctx.strokeStyle = ink;
  if (id === 'shades') {
    ctx.fillStyle = '#141414';
    const r = h * 0.45;
    ctx.beginPath(); ctx.ellipse(w * 0.27, h * 0.55, w * 0.22, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(w * 0.73, h * 0.55, w * 0.22, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(w * 0.45, h * 0.4, w * 0.1, h * 0.15);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(w * 0.14, h * 0.32, w * 0.08, h * 0.16);
    ctx.fillRect(w * 0.6, h * 0.32, w * 0.08, h * 0.16);
  } else if (id === 'chain') {
    ctx.strokeStyle = '#e8b923';
    ctx.lineWidth = Math.max(1.5, h * 0.18);
    ctx.beginPath(); ctx.arc(w / 2, 0, Math.min(w / 2, h) * 0.82, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath(); ctx.arc(w / 2, h * 0.78, Math.min(w, h) * 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'crown') {
    ctx.fillStyle = '#ffcc2e';
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.95); ctx.lineTo(w * 0.05, h * 0.3); ctx.lineTo(w * 0.28, h * 0.6);
    ctx.lineTo(w * 0.5, h * 0.05); ctx.lineTo(w * 0.72, h * 0.6); ctx.lineTo(w * 0.95, h * 0.3);
    ctx.lineTo(w * 0.95, h * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c62f2a';
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.7, Math.min(w, h) * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'bandana') {
    ctx.fillStyle = '#c62f2a';
    ctx.beginPath();
    ctx.moveTo(w * 0.02, h * 0.9); ctx.quadraticCurveTo(w * 0.5, -h * 0.3, w * 0.98, h * 0.9);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.arc(w * i / 5, h * 0.62, Math.min(w, h) * 0.08, 0, Math.PI * 2); ctx.fill(); }
  } else if (id === 'headphones') {
    ctx.strokeStyle = '#222';
    ctx.lineWidth = Math.max(1.5, w * 0.08);
    ctx.beginPath(); ctx.arc(w / 2, h * 0.62, w * 0.4, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#c62f2a';
    ctx.lineWidth = Math.max(1, w * 0.04);
    ctx.strokeStyle = ink;
    for (const x of [0.12, 0.88]) {
      ctx.beginPath(); ctx.ellipse(w * x, h * 0.68, w * 0.12, h * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else if (id === 'wings') {
    const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, Math.max(w, h) / 2);
    g.addColorStop(0, 'rgba(255, 214, 64, 0.55)');
    g.addColorStop(1, 'rgba(255, 214, 64, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#9b59b6';
    ctx.fillRect(0, 0, w, h);
  }
  return c;
}

function load(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = file;
  });
}

// Load (or make) every outfit's art. Called once COSMETICS is on.
export function loadOutfits() {
  if (loading) return loading;
  const jobs = [];
  for (const [id, item] of Object.entries(CONFIG.OUTFITS)) {
    for (const pose of ['fly', 'dazed']) {
      const p = item[pose];
      if (p.file) {
        jobs.push(load(p.file).then((img) => { art[`${id}:${pose}`] = img || placeholder(id, p.w, p.h); }));
      } else {
        art[`${id}:${pose}`] = placeholder(id, p.w, p.h);
      }
    }
  }
  loading = Promise.all(jobs);
  return loading;
}

export function outfitArt(id, pose) {
  return art[`${id}:${pose}`] || null;
}

// Worn items in drawing order (wings, body, neck, face, head): a hat always
// sits on top. `worn`: { slot: id }.
export function wornList(worn) {
  if (!worn) return [];
  return CONFIG.OUTFIT_SLOTS.map((s) => worn[s]).filter((id) => id && CONFIG.OUTFITS[id]);
}

// Draw the worn items over `base` ('mosquito' or 'mosquito_dazed'), where
// rect is the base image's on-screen rect, under the current transform.
export function drawWear(ctx, base, rect, ids) {
  const pose = base === 'mosquito' ? 'fly' : 'dazed';
  const k = rect.w / ASSETS[base].frameW;
  for (const id of ids) {
    const p = CONFIG.OUTFITS[id][pose];
    const img = outfitArt(id, pose);
    if (!img) continue;
    ctx.drawImage(img, rect.x + p.x * k, rect.y + p.y * k, p.w * k, p.h * k);
  }
}

// The dazed still with the worn items, for the share card and the game over
// card: `img` is mosquito_dazed, drawn into rect (or null to skip it).
export function drawDazedWith(ctx, img, rect, ids) {
  if (img) ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  drawWear(ctx, 'mosquito_dazed', rect, ids);
}
