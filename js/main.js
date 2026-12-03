// Entry point: routing between pages and handling every button click.
import { getHijriDate } from './api.js';
import {
  addFlashcard, copyItem, downloadHadithImage, gradeFlashcard, toggleFavorite,
} from './features.js';
import { $, showToast, state, storage } from './utils.js';
import { showWaqtPage, waqtActions } from './waqt.js';
import {
  showAnotherHadith, showCategory, showDuasPage, showFavorites, showHadithPage,
  showRandomHadith, showReviewPage, showTodayPage, showWordPanel, showWordsPage,
} from './views.js';

const pages = {
  waqt: showWaqtPage,
  today: showTodayPage,
  hadith: showHadithPage,
  duas: showDuasPage,
  words: () => showWordsPage(),
  review: showReviewPage,
};

function showCurrentPage() {
  const pageName = location.hash.slice(2) || 'today';
  document.querySelectorAll('nav a').forEach((link) => {
    link.classList.toggle('selected', link.hash === `#/${pageName}`);
  });
  (pages[pageName] ?? showTodayPage)();
  window.scrollTo(0, 0);
}

// What each button (<button data-action="...">) does when clicked.
const actions = {
  ...waqtActions,
  favorite: ({ item }) => toggleFavorite(item),
  copy: ({ item }) => copyItem(item),
  image: ({ item }) => downloadHadithImage(item),
  flashcard: ({ item }) => addFlashcard(item),
  remembered: ({ item }) => { gradeFlashcard(item.id, true); showReviewPage(); },
  missed: ({ item }) => { gradeFlashcard(item.id, false); showReviewPage(); },
  word: ({ index, button }) => showWordPanel(index, button),
  verse: ({ index }) => showWordsPage(index),
  category: ({ button }) => showCategory(button.dataset.id),
  'random-hadith': () => showRandomHadith(),
  'another-hadith': () => showAnotherHadith(),
  favorites: () => showFavorites(),
  urdu: ({ button }) => {
    state.urdu = !state.urdu;
    storage.set('urdu', state.urdu);
    button.setAttribute('aria-pressed', state.urdu);
    showCurrentPage();
  },
};

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;

  const index = Number(button.dataset.index);
  const handler = actions[button.dataset.action];
  try {
    await handler({ button, index, item: state.items[index] });
  } catch {
    showToast('Something went wrong. Please try again.');
  }
});

// ---- Start up ----
state.urdu = storage.get('urdu', false);
$('#urdu-toggle').setAttribute('aria-pressed', state.urdu);
window.addEventListener('hashchange', showCurrentPage);
showCurrentPage();
getHijriDate().then((date) => { $('#hijri').textContent = date; });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
