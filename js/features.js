// Things the visitor can do with a hadith, dua or word: favorites, flashcards, copy, share image.
import { showToast, storage } from './utils.js';

// ---- Favorites (hadith) ----

export const getFavorites = () => storage.get('favorites', []);

const favoriteKey = (hadith) => hadith.reference + hadith.english.slice(0, 30);

export function toggleFavorite(hadith) {
  const favorites = getFavorites();
  const index = favorites.findIndex((saved) => favoriteKey(saved) === favoriteKey(hadith));
  if (index === -1) {
    favorites.push(hadith);
    showToast('Saved to favorites.');
  } else {
    favorites.splice(index, 1);
    showToast('Removed from favorites.');
  }
  storage.set('favorites', favorites);
}

// ---- Flashcards ----
// Simple Leitner boxes: each correct answer moves a card to a higher box,
// which means a longer wait before you see it again. A miss sends it back to box 0.

const DAYS_BETWEEN_REVIEWS = [0, 1, 2, 4, 8, 16]; // indexed by box number
const MISSED_CARD_DELAY_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const getFlashcards = () => storage.get('flashcards', []);

export function addFlashcard(item) {
  const identity = item.kind === 'dua' ? item.id || item.arabic.slice(0, 16) : item.arabic;
  const id = `${item.kind}:${identity}`;
  const cards = getFlashcards();

  if (cards.some((card) => card.id === id)) {
    showToast('Already in your flashcards.');
    return;
  }
  cards.push({
    id,
    front: item.arabic,
    back: item.english,
    hint: item.transliteration || item.source || '',
    box: 0,
    dueAt: Date.now(),
  });
  storage.set('flashcards', cards);
  showToast('Added to flashcards.');
}

export function gradeFlashcard(cardId, remembered) {
  const cards = getFlashcards();
  const card = cards.find((saved) => saved.id === cardId);
  if (card) {
    if (remembered) {
      card.box = Math.min(card.box + 1, DAYS_BETWEEN_REVIEWS.length - 1);
      card.dueAt = Date.now() + DAYS_BETWEEN_REVIEWS[card.box] * DAY_MS;
    } else {
      card.box = 0;
      card.dueAt = Date.now() + MISSED_CARD_DELAY_MS;
    }
  }
  storage.set('flashcards', cards);
}

// ---- Copy ----

export async function copyItem(item) {
  const text = [item.arabic, item.transliteration, item.english, item.reference || item.source]
    .filter(Boolean)
    .join('\n\n');
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied.');
  } catch {
    showToast('Copy is not available in this browser.');
  }
}

// ---- Share as image ----

const IMAGE = { width: 1080, height: 1500, textWidth: 840 };

/** Draws `text` centred, wrapping at word boundaries. Returns the y position for the next block. */
function drawWrappedText(ctx, text, { font, color, direction, lineHeight }, startY) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.direction = direction;

  let y = startY;
  let line = '';
  for (const word of text.split(' ')) {
    if (line && ctx.measureText(line + word).width > IMAGE.textWidth) {
      ctx.fillText(line, IMAGE.width / 2, y);
      y += lineHeight;
      line = '';
    }
    line += word + ' ';
  }
  ctx.fillText(line, IMAGE.width / 2, y);
  return y + lineHeight + 30;
}

export async function downloadHadithImage(hadith) {
  await document.fonts.ready; // make sure the Arabic and serif fonts are loaded before drawing

  const canvas = document.createElement('canvas');
  canvas.width = IMAGE.width;
  canvas.height = IMAGE.height;
  const ctx = canvas.getContext('2d');

  const background = ctx.createLinearGradient(0, 0, 0, IMAGE.height);
  background.addColorStop(0, '#07150f');
  background.addColorStop(1, '#0a2b2a');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, IMAGE.width, IMAGE.height);

  ctx.strokeStyle = '#d8b46a';
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 50, IMAGE.width - 100, IMAGE.height - 100);
  ctx.textAlign = 'center';

  let y = 170;
  if (hadith.arabic) {
    y = drawWrappedText(ctx, hadith.arabic,
      { font: '44px Amiri, serif', color: '#f0e8d4', direction: 'rtl', lineHeight: 80 }, y);
  }
  y = drawWrappedText(ctx, hadith.english,
    { font: 'italic 38px "Cormorant Garamond", serif', color: '#f6efdc', direction: 'ltr', lineHeight: 58 }, y);
  drawWrappedText(ctx, hadith.reference,
    { font: '30px Inter, sans-serif', color: '#d8b46a', direction: 'ltr', lineHeight: 44 }, y);

  canvas.toBlob((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'hadith.png';
    link.click();
  });
}
