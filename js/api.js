// Everything that talks to UmmahAPI, plus the saved fallbacks used when it is unreachable.
import { asList, asText, pickFirst, seededRandom, todayNumber } from './utils.js';

const API_BASE = 'https://ummahapi.com/api';
const MAX_DAILY_HADITH_LENGTH = 430; // skip very long hadith for the daily card

export const COLLECTION_NAMES = {
  bukhari: 'Sahih al-Bukhari',
  muslim: 'Sahih Muslim',
  nawawi: "Nawawi's Forty Hadith",
  qudsi: 'Hadith Qudsi',
  abudawud: 'Sunan Abi Dawud',
  tirmidhi: 'Jami at-Tirmidhi',
  ibnmajah: 'Sunan Ibn Majah',
  nasai: "Sunan an-Nasa'i",
  malik: 'Muwatta Malik',
  dehlawi: "Shah Waliullah's Forty",
};

// Collections the daily hadith is drawn from, and how many hadith to choose between.
const DAILY_COLLECTIONS = [
  { key: 'nawawi', count: 42 },
  { key: 'bukhari', count: 7000 },
  { key: 'muslim', count: 3000 },
];

// Well-known verses offered on the Words page.
export const VERSES = [
  { surah: 1, ayah: 1, label: 'Al-Fatiha 1:1' },
  { surah: 1, ayah: 2, label: '1:2' },
  { surah: 1, ayah: 5, label: '1:5' },
  { surah: 2, ayah: 255, label: 'Ayat al-Kursi' },
  { surah: 2, ayah: 286, label: '2:286' },
  { surah: 94, ayah: 5, label: '94:5' },
  { surah: 112, ayah: 1, label: '112:1' },
  { surah: 103, ayah: 1, label: '103:1' },
];

export const FALLBACK = {
  hadiths: [
    { kind: 'hadith', reference: 'Sahih al-Bukhari 1', grade: '',
      arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
      english: 'Actions are judged by intentions, so each person will have what they intended.' },
    { kind: 'hadith', reference: 'Sahih al-Bukhari 13', grade: '',
      arabic: 'لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ',
      english: 'None of you truly believes until he loves for his brother what he loves for himself.' },
    { kind: 'hadith', reference: 'Sahih al-Bukhari 5027', grade: '',
      arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
      english: 'The best among you are those who learn the Quran and teach it.' },
  ],
  duas: [
    { kind: 'dua', id: '', title: 'Before eating', arabic: 'بِسْمِ اللَّهِ',
      transliteration: 'Bismillah', english: 'In the name of Allah.', source: 'Sunan Abi Dawud' },
    { kind: 'dua', id: '', title: 'For knowledge', arabic: 'رَبِّ زِدْنِي عِلْمًا',
      transliteration: 'Rabbi zidni ilma', english: 'My Lord, increase me in knowledge.', source: 'Quran 20:114' },
  ],
  words: [
    { kind: 'word', arabic: 'بِسْمِ', transliteration: 'bismi', english: 'In (the) name' },
    { kind: 'word', arabic: 'ٱللَّهِ', transliteration: 'allahi', english: '(of) Allah' },
    { kind: 'word', arabic: 'ٱلرَّحْمَٰنِ', transliteration: 'ar-rahmani', english: 'the Most Gracious' },
    { kind: 'word', arabic: 'ٱلرَّحِيمِ', transliteration: 'ar-rahimi', english: 'the Most Merciful' },
  ],
};

/** GET a UmmahAPI path and return its `data` payload. */
async function fetchData(path) {
  const response = await fetch(API_BASE + path);
  if (!response.ok) throw new Error(`UmmahAPI returned ${response.status} for ${path}`);
  const json = await response.json();
  console.debug('[UmmahAPI]', path, json); // handy when checking the real field names
  return json.data ?? json;
}

// ---- Normalizers: turn API responses into the simple shapes the views use ----

function normalizeHadith(raw, collectionKey = '') {
  const data = raw.hadith && typeof raw.hadith === 'object' ? raw.hadith : raw;
  const key = collectionKey || asText(pickFirst(data, ['collection', 'collection_key']));
  const number = pickFirst(data, ['number', 'hadith_number']);
  return {
    kind: 'hadith',
    arabic: asText(pickFirst(data, ['hadith_arabic', 'arabic', 'text_arabic', 'ar'])),
    english: asText(pickFirst(data, ['hadith_english', 'english', 'text_english', 'text', 'en'])),
    reference: `${COLLECTION_NAMES[key] ?? key} ${number}`.trim(),
    grade: asText(pickFirst(data, ['grade', 'grading'])),
  };
}

function normalizeDua(data) {
  return {
    kind: 'dua',
    id: asText(pickFirst(data, ['id'])),
    title: asText(pickFirst(data, ['title', 'name'])),
    arabic: asText(pickFirst(data, ['arabic', 'text_arabic', 'ar'])),
    transliteration: asText(pickFirst(data, ['transliteration'])),
    english: asText(pickFirst(data, ['translation', 'english', 'meaning'])),
    source: asText(pickFirst(data, ['source', 'reference'])),
  };
}

function normalizeWord(data) {
  return {
    kind: 'word',
    arabic: asText(pickFirst(data, ['arabic', 'text', 'text_uthmani', 'word'])),
    transliteration: asText(pickFirst(data, ['transliteration', 'tr'])),
    english: asText(pickFirst(data, ['meaning', 'english', 'translation', 'en'])),
  };
}

// ---- Hadith ----

async function fetchDailyHadith() {
  const random = seededRandom(todayNumber());
  for (let attempt = 0; attempt < 6; attempt++) {
    const collection = DAILY_COLLECTIONS[Math.floor(random() * DAILY_COLLECTIONS.length)];
    const number = 1 + Math.floor(random() * collection.count);
    try {
      const raw = await fetchData(`/hadith/${collection.key}/${number}`);
      const hadith = normalizeHadith(raw, collection.key);
      hadith.reference = `${COLLECTION_NAMES[collection.key]} ${number}`;
      if (hadith.english.length >= 30 && hadith.english.length <= MAX_DAILY_HADITH_LENGTH) {
        return hadith;
      }
    } catch {
      // That number failed to load. Try another one.
    }
  }
  throw new Error('No suitable hadith found');
}

export async function getDailyHadith() {
  try {
    return await fetchDailyHadith();
  } catch {
    return FALLBACK.hadiths[todayNumber() % FALLBACK.hadiths.length];
  }
}

export async function getRandomHadith() {
  try {
    return normalizeHadith(await fetchData('/hadith/random'));
  } catch {
    const index = Math.floor(Math.random() * FALLBACK.hadiths.length);
    return FALLBACK.hadiths[index];
  }
}

export async function searchHadith(query, collectionKey) {
  const collection = collectionKey ? `&collection=${collectionKey}` : '';
  const data = await fetchData(`/hadith/search?q=${encodeURIComponent(query)}&limit=20${collection}`);
  return asList(data).map((item) => normalizeHadith(item, collectionKey));
}

// ---- Duas ----

export async function getDailyDua() {
  try {
    const duaNumber = 1 + (todayNumber() % 127); // the API has 127 duas
    return normalizeDua(await fetchData(`/duas/${duaNumber}`));
  } catch {
    return FALLBACK.duas[todayNumber() % FALLBACK.duas.length];
  }
}

export async function getDuaCategories() {
  try {
    const data = await fetchData('/duas/categories');
    return asList(data)
      .map((item) => {
        if (typeof item === 'string') return { id: item, name: item };
        const id = asText(pickFirst(item, ['id', 'slug', 'key', 'category', 'name']));
        const name = asText(pickFirst(item, ['name', 'title', 'label', 'id']));
        return { id, name };
      })
      .filter((category) => category.id);
  } catch {
    return [];
  }
}

export async function getDuasInCategory(categoryId) {
  const data = await fetchData(`/duas/category/${encodeURIComponent(categoryId)}`);
  return asList(data).map(normalizeDua);
}

// ---- Quran words ----

export async function getVerseWords(surah, ayah) {
  const data = await fetchData(`/quran/words/${surah}/${ayah}`);
  return asList(data).map(normalizeWord).filter((word) => word.arabic);
}

export async function getVerseTranslations(surah, ayah) {
  const data = await fetchData(`/quran/surah/${surah}/ayah/${ayah}`);
  const translations = data.translations ?? data;
  const find = (name) => {
    if (!Array.isArray(translations)) return asText(translations[name]);
    const match = translations.find((entry) => JSON.stringify(entry).toLowerCase().includes(name));
    return asText(match);
  };
  return { english: find('sahih_international') || find('english'), urdu: find('urdu') };
}

/** One word per day, taken from the verse of the day. */
export async function getDailyWord() {
  const verse = VERSES[todayNumber() % VERSES.length];
  try {
    const words = (await getVerseWords(verse.surah, verse.ayah))
      .filter((word) => word.arabic.length > 1 && word.english);
    return words[todayNumber() % words.length];
  } catch {
    return FALLBACK.words[todayNumber() % FALLBACK.words.length];
  }
}

// ---- Dates ----

/** Today's Hijri date for Pakistan. Uses the API, then the browser's own calendar. */
export async function getHijriDate() {
  try {
    const data = await fetchData('/today-hijri?timezone=Asia/Karachi');
    const hijri = data.hijri ?? data;
    const formatted = asText(pickFirst(hijri, ['formatted', 'formatted_en', 'formatted_date', 'date_formatted']));
    const monthName = asText(pickFirst(hijri, ['month_name', 'month_en']));
    if (formatted) return formatted;
    if (hijri.day && monthName) return `${hijri.day} ${monthName} ${hijri.year}`;
  } catch {
    // fall through to the browser calendar
  }
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi',
    }).format(new Date());
  } catch {
    return '';
  }
}
