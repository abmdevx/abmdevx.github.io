// Small helpers shared by every other file.

/** State shared between the page views and the click handler. */
export const state = {
  items: [],     // hadith / duas / words currently on screen; buttons find them by index
  urdu: false,   // show verse translations in Urdu?
};

export const $ = (selector) => document.querySelector(selector);

export function escapeHtml(value) {
  const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, (char) => replacements[char]);
}

/** localStorage wrapper that never throws (private mode, quota, bad JSON). */
export const storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage is unavailable; progress just won't be saved.
    }
  },
};

/** Returns the first non-empty property of `object` from a list of possible names. */
export function pickFirst(object, keys) {
  for (const key of keys) {
    const value = object?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
}

/** Turns an API value (string, number or object like { text: '...' }) into plain text. */
export function asText(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    return asText(pickFirst(value, ['text', 'en', 'english', 'name', 'title']));
  }
  return String(value);
}

/** Finds the list inside an API response, whether it is the response itself or a field of it. */
export function asList(data) {
  if (Array.isArray(data)) return data;
  const values = Object.values(data ?? {});
  return values.find(Array.isArray) ?? values.filter((v) => v && typeof v === 'object');
}

/** Whole days since 1970 in the visitor's local time. Same number all day, new one at midnight. */
export function todayNumber() {
  const msPerDay = 24 * 60 * 60 * 1000;
  const localMs = Date.now() - new Date().getTimezoneOffset() * 60 * 1000;
  return Math.floor(localMs / msPerDay);
}

/** Predictable random numbers: the same seed always gives the same sequence. */
export function seededRandom(seed) {
  const modulus = 2147483647;
  let value = (seed % modulus) + 1;
  const next = () => {
    value = (value * 16807) % modulus;
    return (value - 1) / (modulus - 1);
  };
  // Neighbouring seeds (today and tomorrow) start out similar, so skip a few values.
  for (let i = 0; i < 5; i++) next();
  return next;
}

export function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('visible'), 2200);
}
