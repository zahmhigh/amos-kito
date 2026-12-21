// The score card: a 1080x1920 WANTED poster (WhatsApp Status size), drawn on
// an offscreen canvas and saved as a JPEG under CONFIG.CARD_MAX_BYTES.

import { CONFIG } from './config.js';
import { loadOutfits, drawWear, dazedFile } from './outfits.js';

const W = CONFIG.CARD_W;
const H = CONFIG.CARD_H;
const PAPER = '#ecd6a4';
const INK = '#3b2412';
const SOFT = '#6e4b2a';
const RED = '#a5261f';
const GOLD = '#ffd23f';
const STRIP = 96;          // Ankara edging, top and bottom

const POSTER = '"Rockwell Extra Bold", Rockwell, Clarendon, "Bookman Old Style", Georgia, serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const HAND = '"Marker Felt", "Segoe Print", "Chalkboard SE", casual, "Comic Sans MS", cursive';
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const FONTS = [`900 100px ${POSTER}`, `italic 700 60px ${SERIF}`, `700 80px ${HAND}`, `800 80px ${SANS}`];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

let images = null;
function loadImages() {
  if (!images) {
    images = Promise.all([
      loadImage('assets/images/ankara_tile.webp'),
      loadImage('assets/sprites/mosquito_dazed.webp'),
    ]).catch((e) => {
      images = null; // try again next time
      throw e;
    });
  }
  return images;
}

// Wait for the fonts the card uses, so the first card isn't drawn in a fallback.
async function loadFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all(FONTS.map((f) => document.fonts.load(f)));
    await document.fonts.ready;
  } catch (e) {
    // Draw with whatever is there.
  }
}

// Draw one line centred at (x, y), shrinking the font until it fits maxW.
function line(ctx, text, x, y, { size, font, weight = '', color = INK, maxW = W - 180, spacing = 0 }) {
  let s = size;
  const set = () => {
    ctx.font = `${weight} ${s}px ${font}`.trim();
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(spacing * s)}px`;
  };
  set();
  while (ctx.measureText(text).width > maxW && s > 20) {
    s -= 2;
    set();
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return s;
}

// Small seeded random numbers, so the paper stains look the same every time.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawPaper(ctx) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const rand = rng(1979);
  // Tea stains and age spots.
  for (const [x, y, r, a] of [[200, 420, 420, 0.16], [880, 1300, 460, 0.14], [300, 1600, 380, 0.1], [900, 300, 300, 0.08]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(150, 95, 30, ${a})`);
    g.addColorStop(1, 'rgba(150, 95, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(110, 70, 25, ${0.04 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rand() * W, rand() * H, 1 + rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Darker, burnt-looking edges.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.62);
  v.addColorStop(0, 'rgba(110, 65, 20, 0)');
  v.addColorStop(1, 'rgba(110, 65, 20, 0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function drawAnkara(ctx, tile) {
  const scale = STRIP / tile.height;
  const off = document.createElement('canvas');
  off.width = Math.round(tile.width * scale);
  off.height = STRIP;
  off.getContext('2d').drawImage(tile, 0, 0, off.width, off.height);
  const pattern = ctx.createPattern(off, 'repeat-x');
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, STRIP);
  ctx.save();
  ctx.translate(0, H - STRIP);
  ctx.fillRect(0, 0, W, STRIP);
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.fillRect(0, STRIP, W, 6);
  ctx.fillRect(0, H - STRIP - 6, W, 6);
}

// The card as a canvas. { name, score, newBest }
// label: '' for the normal game; "Small small" or "Practice" puts a ribbon
// across the mugshot's corner, so a learner's card never passes for a ranked one.
// room (DAILY_ROOM): the Daily Room's number; stamps "ROOM #12" on the mugshot.
// wear (COSMETICS): outfit ids Amos wears, in drawing order (src/outfits.js).
// gold (MISSIONS): all three of this week's missions done: a gold frame.
// crispy (Phase 2.4): a bat death; the burnt dazed still.
export async function drawCard({ name, score, newBest, label = '', cap = false, room = 0, wear = [], gold = false, crispy = false }) {
  const goldWings = dazedFile(wear, crispy) !== 'assets/sprites/mosquito_dazed.webp';
  const [[tile, plain], , capImg, , goldImg] = await Promise.all([
    loadImages(),
    loadFonts(),
    cap && !wear.length ? loadImage('assets/images/cap_graduation_dazed.webp').catch(() => null) : null,
    wear.length ? loadOutfits() : null,
    goldWings ? loadImage(dazedFile(wear, crispy)).catch(() => null) : null, // golden wings and/or crispy: that dazed still
  ]);
  const amos = goldImg || plain;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  drawPaper(ctx);
  drawAnkara(ctx, tile);

  if (gold) {
    // All three missions this week: a gold frame round the poster.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 30;
    ctx.strokeRect(30, STRIP + 22, W - 60, H - 2 * STRIP - 44);
  }
  // Double rule framing the poster.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.strokeRect(48, STRIP + 40, W - 96, H - 2 * STRIP - 80);
  ctx.lineWidth = 2;
  ctx.strokeRect(64, STRIP + 56, W - 128, H - 2 * STRIP - 112);

  line(ctx, 'WANTED', W / 2, 400, { size: 250, font: POSTER, weight: '900', maxW: W - 200, spacing: 0.06 });
  line(ctx, 'for biting without permission', W / 2, 486, { size: 56, font: SERIF, weight: 'italic 700', color: SOFT });

  // Mugshot: dazed Amos in a framed box.
  const box = { x: 120, y: 540, w: W - 240, h: 520 };
  ctx.fillStyle = 'rgba(255, 248, 230, 0.55)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.lineWidth = 5;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  const aw = box.w - 40;
  const ah = aw * (amos.height / amos.width);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(amos, box.x + 20, box.y + (box.h - ah) / 2, aw, ah);
  if (wear.length) {
    drawWear(ctx, 'mosquito_dazed', { x: box.x + 20, y: box.y + (box.h - ah) / 2, w: aw, h: ah }, wear);
  } else if (capImg) {
    // Graduation cap: top-left at (204, -6) in the dazed image's pixels.
    const k = aw / amos.width;
    ctx.drawImage(capImg, box.x + 20 + 204 * k, box.y + (box.h - ah) / 2 - 6 * k, capImg.width * k, capImg.height * k);
  }
  if (label) drawRibbon(ctx, label, box);
  if (room) drawStamp(ctx, `ROOM #${room}`, box);

  // Name, "New best!", score.
  let y = newBest ? 1150 : 1200;
  line(ctx, name, W / 2, y, { size: 70, font: SERIF, weight: '700', maxW: W - 240 });
  if (newBest) line(ctx, 'New best!', W / 2, 1250, { size: 72, font: HAND, weight: '700', color: RED });
  y = newBest ? 1480 : 1440;
  const unit = score === 1 ? 'BITE' : 'BITES';
  line(ctx, `${score.toLocaleString('en-NG')} ${unit}`, W / 2, y, { size: 220, font: POSTER, weight: '900', color: RED, maxW: W - 200 });

  // Reward box at the bottom: "Beat my score at amoskito.app".
  const rb = { x: 100, y: 1548, w: W - 200, h: 226 };
  ctx.fillStyle = 'rgba(59, 36, 18, 0.9)';
  ctx.fillRect(rb.x + 8, rb.y + 10, rb.w, rb.h);
  ctx.fillStyle = GOLD;
  ctx.fillRect(rb.x, rb.y, rb.w, rb.h);
  ctx.lineWidth = 5;
  ctx.strokeRect(rb.x, rb.y, rb.w, rb.h);
  line(ctx, room ? 'Fly today’s room at' : 'Beat my score at', W / 2, rb.y + 94, { size: 86, font: SANS, weight: '800', maxW: rb.w - 60 });
  line(ctx, 'amoskito.app', W / 2, rb.y + 198, { size: 112, font: SANS, weight: '900', maxW: rb.w - 60 });

  return canvas;
}

// A red rubber stamp over the mugshot's bottom left corner: "ROOM #12".
function drawStamp(ctx, text, box) {
  ctx.save();
  ctx.translate(box.x + 190, box.y + box.h - 70);
  ctx.rotate(-0.16);
  ctx.font = `900 84px ${POSTER}`;
  const w = Math.min(560, ctx.measureText(text).width + 70);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = RED;
  ctx.lineWidth = 9;
  ctx.strokeRect(-w / 2, -62, w, 124);
  ctx.lineWidth = 3;
  ctx.strokeRect(-w / 2 + 12, -50, w - 24, 100);
  ctx.fillStyle = 'rgba(255, 244, 220, 0.75)';
  ctx.fillRect(-w / 2 + 14, -48, w - 28, 96);
  ctx.fillStyle = RED;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 6, w - 60);
  ctx.restore();
}

// A green sash across the mugshot's top right corner.
function drawRibbon(ctx, label, box) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.translate(box.x + box.w - 150, box.y + 150);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#2e8a55';
  ctx.fillRect(-340, -50, 680, 100);
  ctx.strokeStyle = '#f3e6c2';
  ctx.lineWidth = 4;
  ctx.strokeRect(-340, -42, 680, 84);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 54px ${SANS}`;
  ctx.fillText(label.toUpperCase(), 0, 3, 420);
  ctx.restore();
}

function toBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image'))), 'image/jpeg', quality);
  });
}

// The card as a JPEG Blob, under CONFIG.CARD_MAX_BYTES.
export async function makeCard(info) {
  const canvas = await drawCard(info);
  let blob = null;
  for (let q = 0.88; q >= 0.4; q -= 0.08) {
    blob = await toBlob(canvas, q);
    if (blob.size <= CONFIG.CARD_MAX_BYTES) break;
  }
  return blob;
}
