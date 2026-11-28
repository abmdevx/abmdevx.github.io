// The five pages. Each function builds HTML and puts it inside <main id="view">.
import {
  COLLECTION_NAMES, FALLBACK, VERSES, getDailyDua, getDailyHadith, getDailyWord, getDuaCategories,
  getDuasInCategory, getRandomHadith, getVerseTranslations, getVerseWords, searchHadith,
} from './api.js';
import { getFavorites, getFlashcards } from './features.js';
import { $, escapeHtml, state, todayNumber } from './utils.js';

const view = $('#view');

// ---- Small HTML builders ----

function button(action, index, label) {
  return `<button type="button" data-action="${action}" data-index="${index}">${label}</button>`;
}

function hadithCard(hadith) {
  const arabic = hadith.arabic
    ? `<p class="arabic" lang="ar" dir="rtl">${escapeHtml(hadith.arabic)}</p>`
    : '';
  const grade = hadith.grade ? `<span class="grade">${escapeHtml(hadith.grade)}</span>` : '';
  return `
    <article class="card">
      ${arabic}
      <p class="english">${escapeHtml(hadith.english)}</p>
      <p class="reference">${escapeHtml(hadith.reference)}${grade}</p>
    </article>`;
}

function duaCard(dua) {
  const title = dua.title ? `<h3>${escapeHtml(dua.title)}</h3>` : '';
  const transliteration = dua.transliteration
    ? `<p class="translit">${escapeHtml(dua.transliteration)}</p>`
    : '';
  const source = dua.source ? `<p class="reference">${escapeHtml(dua.source)}</p>` : '';
  return `
    <article class="card">
      ${title}
      <p class="arabic" lang="ar" dir="rtl">${escapeHtml(dua.arabic)}</p>
      ${transliteration}
      <p class="english">${escapeHtml(dua.english)}</p>
      ${source}
    </article>`;
}

function wordDetails(word, index) {
  return `
    <p class="arabic large" lang="ar" dir="rtl">${escapeHtml(word.arabic)}</p>
    <p class="translit">${escapeHtml(word.transliteration)}</p>
    <p class="english">${escapeHtml(word.english)}</p>
    ${button('flashcard', index, 'Add to flashcards')}`;
}

function hadithButtons(index) {
  return `<div class="actions">
    ${button('favorite', index, 'Favorite')}
    ${button('copy', index, 'Copy')}
    ${button('image', index, 'Save as image')}
  </div>`;
}

function duaButtons(index) {
  return `<div class="actions">
    ${button('flashcard', index, 'Add to flashcards')}
    ${button('copy', index, 'Copy')}
  </div>`;
}

// ---- Today ----

function todayHadithBlock(hadith) {
  return `${hadithCard(hadith)}${hadithButtons(0)}
    <div class="actions">${button('another-hadith', 0, 'Another hadith')}</div>`;
}

export async function showTodayPage() {
  view.innerHTML = '<p class="muted">Loading today…</p>';
  const [hadith, dua, word] = await Promise.all([getDailyHadith(), getDailyDua(), getDailyWord()]);
  state.items = [hadith, dua, word];

  view.innerHTML = `
    <section id="today-hadith">${todayHadithBlock(hadith)}</section>
    <h2>Dua of the day</h2>
    ${duaCard(dua)}${duaButtons(1)}
    <h2>Word of the day</h2>
    <div class="card">${wordDetails(word, 2)}</div>`;
}

export async function showAnotherHadith() {
  const hadith = await getRandomHadith();
  state.items[0] = hadith;
  $('#today-hadith').innerHTML = todayHadithBlock(hadith);
}

// ---- Hadith ----

export function showHadithList(hadiths, emptyMessage = 'Nothing here yet.') {
  state.items = hadiths;
  const output = $('#output');
  if (!hadiths.length) {
    output.innerHTML = `<p class="muted">${emptyMessage}</p>`;
    return;
  }
  output.innerHTML = hadiths
    .map((hadith, index) => hadithCard(hadith) + hadithButtons(index))
    .join('');
}

export async function showRandomHadith() {
  showHadithList([await getRandomHadith()]);
}

export function showHadithPage() {
  const collectionOptions = Object.entries(COLLECTION_NAMES)
    .map(([key, name]) => `<option value="${key}">${name}</option>`)
    .join('');

  view.innerHTML = `
    <form id="search-form">
      <input id="search-input" type="search" placeholder="Search hadith, e.g. patience" aria-label="Search hadith">
      <select id="collection-select" aria-label="Collection">
        <option value="">All collections</option>${collectionOptions}
      </select>
      <button type="submit">Search</button>
    </form>
    <div class="actions">
      ${button('random-hadith', 0, 'Random hadith')}
      ${button('favorites', 0, 'My favorites')}
    </div>
    <div id="output"></div>`;

  $('#search-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = $('#search-input').value.trim();
    if (!query) return;

    $('#output').innerHTML = '<p class="muted">Searching…</p>';
    try {
      const results = await searchHadith(query, $('#collection-select').value);
      showHadithList(results, 'No hadith found. Try another word.');
    } catch {
      $('#output').innerHTML = '<p class="muted">Search is unavailable right now. Try again soon.</p>';
    }
  });

  showRandomHadith();
}

export function showFavorites() {
  showHadithList(getFavorites(), 'No favorites yet. Tap Favorite on any hadith.');
}

// ---- Duas ----

export async function showDuasPage() {
  view.innerHTML = `
    <div class="chips" id="categories"></div>
    <div id="output"><p class="muted">Loading duas…</p></div>`;

  const categories = await getDuaCategories();
  $('#categories').innerHTML = categories
    .map((category) => `<button type="button" data-action="category" data-id="${escapeHtml(category.id)}">
      ${escapeHtml(category.name)}</button>`)
    .join('');
  showCategory(categories[0]?.id);
}

export async function showCategory(categoryId) {
  document.querySelectorAll('#categories button').forEach((chip) => {
    chip.classList.toggle('selected', chip.dataset.id === categoryId);
  });

  let duas;
  try {
    duas = await getDuasInCategory(categoryId);
  } catch {
    duas = FALLBACK.duas;
  }
  state.items = duas;
  $('#output').innerHTML = duas
    .map((dua, index) => duaCard(dua) + duaButtons(index))
    .join('');
}

// ---- Words ----

export async function showWordsPage(verseIndex = todayNumber() % VERSES.length) {
  const { surah, ayah } = VERSES[verseIndex];
  const verseButtons = VERSES
    .map((verse, index) => `<button type="button" data-action="verse" data-index="${index}"
      class="${index === verseIndex ? 'selected' : ''}">${verse.label}</button>`)
    .join('');

  view.innerHTML = `
    <div class="chips">${verseButtons}</div>
    <div id="output"><p class="muted">Loading verse…</p></div>`;

  let words = [];
  try {
    words = await getVerseWords(surah, ayah);
  } catch {
    words = verseIndex === 0 ? FALLBACK.words : [];
  }
  let translations = { english: '', urdu: '' };
  try {
    translations = await getVerseTranslations(surah, ayah);
  } catch {
    // The verse is still useful without a translation.
  }

  state.items = words;
  if (!words.length) {
    $('#output').innerHTML = '<p class="muted">Could not load this verse. Try another.</p>';
    return;
  }

  const showUrdu = state.urdu && translations.urdu;
  const translationText = showUrdu ? translations.urdu : translations.english;
  const translationAttributes = showUrdu ? 'class="english urdu" lang="ur" dir="rtl"' : 'class="english"';
  const wordButtons = words
    .map((word, index) => `<button type="button" class="word" data-action="word" data-index="${index}">
      ${escapeHtml(word.arabic)}</button>`)
    .join(' ');

  $('#output').innerHTML = `
    <article class="card">
      <p class="arabic" lang="ar" dir="rtl">${wordButtons}</p>
      ${translationText ? `<p ${translationAttributes}>${escapeHtml(translationText)}</p>` : ''}
      <p class="reference">Quran ${surah}:${ayah}</p>
    </article>
    <div class="panel" id="word-panel">Tap any word to see its meaning.</div>`;
}

export function showWordPanel(index, clickedButton) {
  $('#word-panel').innerHTML = wordDetails(state.items[index], index);
  document.querySelectorAll('.word').forEach((word) => {
    word.classList.toggle('selected', word === clickedButton);
  });
}

// ---- Review ----

export function showReviewPage() {
  const cards = getFlashcards();
  if (!cards.length) {
    view.innerHTML = `<p class="muted">No flashcards yet. Add words from the Words page and duas from
      the Duas page, then come back to review them.</p>`;
    return;
  }

  const now = Date.now();
  const dueCards = cards.filter((card) => card.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);
  if (!dueCards.length) {
    const nextDue = new Date(Math.min(...cards.map((card) => card.dueAt)));
    view.innerHTML = `<p class="muted">All caught up. ${cards.length} cards saved;
      the next one is due ${nextDue.toLocaleString()}.</p>`;
    return;
  }

  const card = dueCards[0];
  state.items = [card];
  view.innerHTML = `
    <p class="muted">${dueCards.length} due, ${cards.length} saved</p>
    <article class="card">
      <p class="arabic" lang="ar" dir="rtl">${escapeHtml(card.front)}</p>
      <div id="answer" hidden>
        <p class="translit">${escapeHtml(card.hint)}</p>
        <p class="english">${escapeHtml(card.back)}</p>
      </div>
    </article>
    <div class="actions">
      <button type="button" id="show-answer">Show answer</button>
      <span id="grade-buttons" class="actions" hidden>
        ${button('missed', 0, 'Missed it')}${button('remembered', 0, 'Got it')}
      </span>
    </div>`;

  $('#show-answer').addEventListener('click', () => {
    $('#answer').hidden = false;
    $('#grade-buttons').hidden = false;
    $('#show-answer').hidden = true;
  });
}
