// Waqt: a day planned around the five prayers. Tasks, timers and a daily intention live inside prayer blocks.
// Everything is saved in this browser (localStorage). Use Export / Import to back up or move your data.
import { $, escapeHtml, showToast, storage } from './utils.js';

const view = $('#view');

const PRAYERS = [
  { key: 'fajr', name: 'Fajr', arabic: 'الفجر', api: 'Fajr' },
  { key: 'dhuhr', name: 'Dhuhr', arabic: 'الظهر', api: 'Dhuhr' },
  { key: 'asr', name: 'Asr', arabic: 'العصر', api: 'Asr' },
  { key: 'maghrib', name: 'Maghrib', arabic: 'المغرب', api: 'Maghrib' },
  { key: 'isha', name: 'Isha', arabic: 'العشاء', api: 'Isha' },
];

// Aladhan calculation methods offered in settings.
const METHODS = [
  { id: 1, name: 'University of Islamic Sciences, Karachi' },
  { id: 2, name: 'ISNA (North America)' },
  { id: 3, name: 'Muslim World League' },
  { id: 4, name: 'Umm al-Qura, Makkah' },
  { id: 5, name: 'Egyptian General Authority' },
];

const STORE_KEY = 'waqt';
const KEEP_DAYS = 90;          // older tasks are dropped so saved data stays small

// ---- Saved data ----

const DEFAULT_SETTINGS = { city: 'Karachi', country: 'Pakistan', method: 1, school: 1 };

function normalize(saved) {
  const cutoff = dateKey(new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000));
  const tasks = Array.isArray(saved?.tasks) ? saved.tasks : [];
  return {
    settings: { ...DEFAULT_SETTINGS, ...saved?.settings },
    tasks: tasks.filter((task) => task && task.id && task.date >= cutoff),
    days: saved?.days && typeof saved.days === 'object' ? saved.days : {},
    timer: saved?.timer?.taskId ? saved.timer : null,
    updatedAt: Number(saved?.updatedAt) || 0,
  };
}

/** Local date as YYYY-MM-DD (not UTC, so "today" changes at the visitor's midnight). */
function dateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

let data = normalize(storage.get(STORE_KEY, {}));

function save() {
  data.updatedAt = Date.now();
  storage.set(STORE_KEY, data);
}

// ---- Prayer times ----

let times = null;        // { fajr: '05:30', ... } for today, or null while loading / unavailable
let timesFailed = false;

function forgetOldTimes(keepKey) {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('waqt-times:') && key !== keepKey)
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage unavailable; nothing to clean up.
  }
}

async function loadTimes() {
  const { city, country, method, school } = data.settings;
  const key = `waqt-times:${dateKey()}:${city}:${country}:${method}:${school}`;
  const cached = storage.get(key, null);
  if (cached) return cached;

  const [year, month, day] = dateKey().split('-');
  const query = new URLSearchParams({ city, country, method, school });
  const url = `https://api.aladhan.com/v1/timingsByCity/${day}-${month}-${year}?${query}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Prayer times failed: ${response.status}`);
  const timings = (await response.json())?.data?.timings;

  const result = {};
  for (const prayer of PRAYERS) {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(timings?.[prayer.api] ?? ''));
    if (!match) throw new Error('Unexpected prayer times format');
    result[prayer.key] = `${match[1].padStart(2, '0')}:${match[2]}`;
  }
  forgetOldTimes(key);
  storage.set(key, result);
  return result;
}

function timeOn(hhmm, day) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  const date = new Date(day);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

/** Which prayer block we are in, and when the next prayer starts. */
function schedule() {
  if (!times) return { current: null, next: null };
  const now = new Date();
  const starts = PRAYERS.map((prayer) => ({ key: prayer.key, at: timeOn(times[prayer.key], now) }));
  const passed = starts.filter((start) => start.at <= now);
  // Before Fajr it is still the night block that began with last night's Isha.
  const current = passed.length ? passed[passed.length - 1].key : 'isha';
  const next = starts.find((start) => start.at > now)
    ?? { key: 'fajr', at: new Date(starts[0].at.getTime() + 24 * 60 * 60 * 1000) }; // tomorrow, approximately
  return { current, next };
}

// ---- Formatting ----

function formatClock(hhmm) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

function formatShort(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function formatRunning(seconds) {
  const whole = Math.floor(seconds);
  const pad = (n) => String(n).padStart(2, '0');
  return `${Math.floor(whole / 3600)}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
}

function formatCountdown(ms) {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

// ---- Tasks and timers ----

const todaysTasks = () => data.tasks.filter((task) => task.date === dateKey());
const findTask = (id) => data.tasks.find((task) => task.id === id);

function secondsSpent(task) {
  const running = data.timer?.taskId === task.id ? (Date.now() - data.timer.startedAt) / 1000 : 0;
  return task.seconds + running;
}

function stopTimer() {
  if (!data.timer) return;
  const task = findTask(data.timer.taskId);
  if (task) task.seconds += Math.round((Date.now() - data.timer.startedAt) / 1000);
  data.timer = null;
}

function addTask(block, title) {
  data.tasks.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    date: dateKey(),
    block,
    title,
    done: false,
    seconds: 0,
  });
  save();
}

function toggleTask(id) {
  const task = findTask(id);
  if (!task) return;
  task.done = !task.done;
  if (task.done && data.timer?.taskId === id) stopTimer();
  save();
}

function toggleTimer(id) {
  const startingNew = data.timer?.taskId !== id;
  stopTimer();
  if (startingNew && findTask(id)) data.timer = { taskId: id, startedAt: Date.now() };
  save();
}

function deleteTask(id) {
  if (data.timer?.taskId === id) data.timer = null;
  data.tasks = data.tasks.filter((task) => task.id !== id);
  save();
}

// ---- Drawing the page ----

function taskRow(task) {
  const id = escapeHtml(task.id);
  const title = escapeHtml(task.title);
  const running = data.timer?.taskId === task.id;
  return `
    <li class="task${task.done ? ' done' : ''}${running ? ' running' : ''}">
      <button type="button" class="tick" data-action="w-toggle" data-id="${id}"
        aria-pressed="${task.done}" aria-label="Mark done: ${title}">✓</button>
      <span class="task-title">${title}</span>
      <span class="task-time" data-timer="${id}">${formatShort(secondsSpent(task))}</span>
      ${task.done ? '' : `<button type="button" class="small" data-action="w-timer" data-id="${id}">${running ? 'Stop' : 'Start'}</button>`}
      <button type="button" class="small" data-action="w-delete" data-id="${id}" aria-label="Delete: ${title}">✕</button>
    </li>`;
}

function blockCard(prayer, current) {
  const tasks = todaysTasks().filter((task) => task.block === prayer.key);
  const done = tasks.filter((task) => task.done).length;
  const spent = tasks.reduce((sum, task) => sum + secondsSpent(task), 0);
  const startsAt = times ? `<span class="at">${formatClock(times[prayer.key])}</span>` : '';
  const summary = tasks.length
    ? `${done} of ${tasks.length} done · ${formatShort(spent)} tracked`
    : 'No tasks yet';
  return `
    <article class="card block${current === prayer.key ? ' current' : ''}">
      <h3><span lang="ar" dir="rtl">${prayer.arabic}</span> ${prayer.name}${startsAt}</h3>
      <p class="block-meta">${current === prayer.key ? 'Now · ' : ''}${summary}</p>
      ${tasks.length ? `<ul class="tasks">${tasks.map(taskRow).join('')}</ul>` : ''}
      <form data-waqt="task" data-block="${prayer.key}">
        <input name="title" maxlength="120" required autocomplete="off"
          placeholder="Add a task for ${prayer.name}" aria-label="Add a task for ${prayer.name}">
        <button type="submit">Add</button>
      </form>
    </article>`;
}

function headerCard(next) {
  const tasks = todaysTasks();
  const done = tasks.filter((task) => task.done).length;
  let status;
  if (times && next) {
    const name = PRAYERS.find((prayer) => prayer.key === next.key).name;
    status = `Next: <strong>${name}</strong> in <span data-countdown>${formatCountdown(next.at - Date.now())}</span>`;
  } else if (timesFailed) {
    status = `Prayer times for ${escapeHtml(data.settings.city)} are not available right now. Your tasks still work.`;
  } else {
    status = 'Loading prayer times…';
  }
  const niyyah = escapeHtml(data.days[dateKey()]?.niyyah ?? '');
  return `
    <article class="card">
      <p class="english">${status}</p>
      <p class="block-meta">Today: ${done} of ${tasks.length} tasks done ·
        <span data-total>${formatShort(tasks.reduce((sum, task) => sum + secondsSpent(task), 0))}</span> tracked</p>
      <form data-waqt="niyyah">
        <input name="niyyah" maxlength="200" value="${niyyah}" autocomplete="off"
          placeholder="Today I intend to… for the sake of Allah" aria-label="Today's intention (niyyah)">
        <button type="submit">Save niyyah</button>
      </form>
    </article>`;
}

function settingsPanel() {
  const { city, country, method, school } = data.settings;
  const methodOptions = METHODS.map((item) =>
    `<option value="${item.id}"${item.id === method ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('');
  return `
    <details class="panel">
      <summary>Prayer time settings</summary>
      <form data-waqt="settings">
        <input name="city" value="${escapeHtml(city)}" required aria-label="City" placeholder="City">
        <input name="country" value="${escapeHtml(country)}" required aria-label="Country" placeholder="Country">
        <select name="method" aria-label="Calculation method">${methodOptions}</select>
        <select name="school" aria-label="Asr calculation">
          <option value="0"${school === 0 ? ' selected' : ''}>Asr: Standard (Shafi'i, Maliki, Hanbali)</option>
          <option value="1"${school === 1 ? ' selected' : ''}>Asr: Hanafi</option>
        </select>
        <button type="submit">Save</button>
      </form>
    </details>
    <details class="panel">
      <summary>Backup</summary>
      <p class="block-meta">Your planner is saved only in this browser. Export a copy to keep it safe or move it to another device.</p>
      <div class="actions">
        <button type="button" data-action="w-export">Export</button>
        <button type="button" data-action="w-import">Import</button>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
    </details>`;
}

let renderedCurrent = null;

function render() {
  if (!location.hash.startsWith('#/waqt')) return;
  const { current, next } = schedule();
  renderedCurrent = current;
  const openPanels = [...view.querySelectorAll('details[open]')].map((el) => el.id || el.firstElementChild.textContent);
  view.innerHTML = `
    <h2>Waqt</h2>
    <p class="muted">Plan your day around the prayers, not the clock.</p>
    ${headerCard(next)}
    ${PRAYERS.map((prayer) => blockCard(prayer, current)).join('')}
    ${settingsPanel()}`;
  view.querySelectorAll('details').forEach((el) => {
    if (openPanels.includes(el.id || el.firstElementChild.textContent)) el.open = true;
  });
}

/** Once a second: update the running timer and countdown without redrawing the page. */
function tick() {
  if (!location.hash.startsWith('#/waqt')) {
    clearInterval(tick.id);
    return;
  }
  const typing = document.activeElement?.tagName === 'INPUT' && view.contains(document.activeElement);
  if (schedule().current !== renderedCurrent && !typing) {
    render();
    return;
  }
  const { next } = schedule();
  const countdown = view.querySelector('[data-countdown]');
  if (countdown && next) countdown.textContent = formatCountdown(next.at - Date.now());
  for (const element of view.querySelectorAll('[data-timer]')) {
    const task = findTask(element.dataset.timer);
    if (!task) continue;
    element.textContent = data.timer?.taskId === task.id
      ? formatRunning(secondsSpent(task))
      : formatShort(secondsSpent(task));
  }
  const total = view.querySelector('[data-total]');
  if (total) total.textContent = formatShort(todaysTasks().reduce((sum, task) => sum + secondsSpent(task), 0));
}

async function refreshTimes() {
  timesFailed = false;
  try {
    times = await loadTimes();
  } catch {
    times = null;
    timesFailed = true;
  }
  render();
}

export function showWaqtPage() {
  clearInterval(tick.id);
  render();
  refreshTimes();
  tick.id = setInterval(tick, 1000);
}

// ---- Backup: export and import ----

function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `waqt-backup-${dateKey()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast('Backup downloaded.');
}

async function importData(file) {
  let saved;
  try {
    saved = JSON.parse(await file.text());
  } catch {
    showToast('That file is not a Waqt backup.');
    return;
  }
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.tasks)) {
    showToast('That file is not a Waqt backup.');
    return;
  }
  if (!confirm('Replace your current planner with this backup?')) return;
  data = normalize(saved);
  save();
  times = null;
  render();
  await refreshTimes();
  showToast('Backup imported.');
}

view.addEventListener('change', (event) => {
  if (event.target.id !== 'import-file') return;
  const [file] = event.target.files;
  event.target.value = '';
  if (file) importData(file).catch(() => showToast('Something went wrong. Please try again.'));
});

// ---- Button clicks and form submits ----

// Called by main.js for buttons marked data-action="w-...".
export const waqtActions = {
  'w-toggle': ({ button }) => { toggleTask(button.dataset.id); render(); },
  'w-timer': ({ button }) => { toggleTimer(button.dataset.id); render(); },
  'w-delete': ({ button }) => { deleteTask(button.dataset.id); render(); },
  'w-export': () => exportData(),
  'w-import': () => $('#import-file').click(),
};

view.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-waqt]');
  if (!form) return;
  event.preventDefault();
  const fields = new FormData(form);

  try {
    switch (form.dataset.waqt) {
      case 'task': {
        const title = String(fields.get('title')).trim();
        if (!title) return;
        const block = form.dataset.block;
        addTask(block, title);
        render();
        view.querySelector(`form[data-block="${block}"] input`)?.focus();
        break;
      }
      case 'niyyah':
        data.days[dateKey()] = { niyyah: String(fields.get('niyyah')).trim() };
        save();
        showToast('Niyyah saved. May Allah accept it.');
        break;
      case 'settings':
        data.settings = {
          city: String(fields.get('city')).trim(),
          country: String(fields.get('country')).trim(),
          method: Number(fields.get('method')),
          school: Number(fields.get('school')),
        };
        save();
        times = null;
        render();
        await refreshTimes();
        showToast(timesFailed ? 'Could not find prayer times for that place.' : 'Prayer times updated.');
        break;
      default:
    }
  } catch {
    showToast('Something went wrong. Please try again.');
  }
});
