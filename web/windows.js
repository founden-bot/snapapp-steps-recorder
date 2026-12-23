// The guide page inside SnapApp Steps Recorder for Windows. The page itself (guide.js and what it reads) is the browser
// extension's, unchanged: this file gives it what a browser gives an extension, from the Windows app around it. The app
// records the clicks and tells them here; the guides stay in this app's own storage on this PC.
import { putGuide, getGuide, putStep, dropGuide, guideSteps } from './store.js';
import { t, stepText } from './words.js';

const host = window.chrome.webview;
const language = new URLSearchParams(location.search).get('lang') || 'en';
const all = await (await fetch('words.json')).json();
const words = { ...all.en, ...all[language] };

// ---------- what the page asks a browser for ----------
const kept = 'snapapp-steps';
const local = () => JSON.parse(localStorage.getItem(kept) ?? '{}');
let session = {};
const some = (from, names) => (names ? Object.fromEntries([names].flat().map((name) => [name, from[name]])) : from);
Object.assign(window.chrome, {
  i18n: {
    getMessage: (key, values) => (key === '@@ui_locale' ? language : (words[key] ?? '').replace(/\$([12])/g, (_, n) => [values].flat()[n - 1] ?? '')),
    getUILanguage: () => language.replace('_', '-'),
  },
  storage: {
    local: { get: async (names) => some(local(), names), set: async (values) => localStorage.setItem(kept, JSON.stringify({ ...local(), ...values })) },
    session: { get: async (names) => some(session, names), set: async (values) => { session = { ...session, ...values }; } },
  },
  permissions: { request: async () => true, contains: async () => true },
  runtime: { sendMessage: async (message) => { if (message.t === 'start') await start(message.guide); } },
  tabs: {
    getCurrent: async () => ({ id: 0 }), remove: async () => {},
    create: async ({ url }) => { const to = new URL(url); if (to.searchParams.has('name')) to.searchParams.set('name', 'Windows PC'); host.postMessage({ t: 'open', url: to.href }); },
  },
});
window.print = () => host.postMessage({ t: 'pdf', name: document.title });

// The site answers its own pages and its apps, not a page from another address, so the app asks for this one.
const asked = new Map();
const here = window.fetch.bind(window);
window.fetch = (address, options) => {
  const url = new URL(address, location.href);
  if (url.origin === location.origin || url.protocol === 'blob:' || url.protocol === 'data:') return here(address, options);
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    asked.set(id, ({ status, body }) => (status ? resolve(new Response(status === 204 ? null : body, { status })) : reject(new TypeError('offline'))));
    host.postMessage({ t: 'fetch', id, path: url.pathname, body: options?.body ?? null });
  });
};

// ---------- recording ----------
let recording = null; // { id, order, count, app, last, begin }
let saving = Promise.resolve();

async function start(guideId) {
  if (recording) return;
  const known = guideId && (await getGuide(guideId));
  const id = known ? known.id : crypto.randomUUID();
  const steps = known ? await guideSteps(id) : [];
  if (!known) await putGuide({ id, title: '', at: Date.now() });
  recording = { id, order: (steps.at(-1)?.order ?? -1) + 1, count: steps.length, app: '', last: null, begin: '' };
  host.postMessage({ t: 'record', count: steps.length });
}

const picture = (base64) => { const bytes = Uint8Array.fromBase64?.(base64) ?? Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)); return new Blob([bytes], { type: 'image/jpeg' }); };

async function save({ kind, label, app, button, x, y, w, h, box, image }) {
  const now = recording;
  const step = {
    id: crypto.randomUUID(), guide: now.id, order: now.order++, kind, label, text: null,
    x, y, w, h, box: box ? { x: box[0], y: box[1], w: box[2], h: box[3] } : null, image: picture(image), covers: [], whole: false,
  };
  // The first step in a program names it, so a reader knows where to go. Windows' own taskbar and menus have no name here.
  now.begin = app && app !== now.app ? `${app}: ` : '';
  if (app) now.app = app;
  const line = button === 'right' ? (label ? t('stepRight', label) : t('stepRightSpot')) : stepText(step);
  if (now.begin || button === 'right') step.text = now.begin + line;
  now.last = step;
  now.count++;
  await putStep(step);
}

async function again() {
  const { last, begin } = recording;
  if (!last) return;
  last.text = begin + (last.label ? t('stepDouble', last.label) : t('stepDoubleSpot'));
  await putStep(last);
}

async function stopped() {
  const { id, count } = recording;
  recording = null;
  if (!count) await dropGuide(id);
  const to = count ? `#${id}` : '#nothing';
  if (location.hash === to) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = to;
}

const doing = (work) => { saving = saving.then(work).catch((error) => console.error(error)); };
host.addEventListener('message', ({ data }) => {
  if (data.t === 'fetched') { asked.get(data.id)?.(data); asked.delete(data.id); }
  else if (data.t === 'step') doing(() => recording && save(data));
  else if (data.t === 'again') doing(() => recording && again());
  else if (data.t === 'stopped') doing(() => recording && stopped());
  else if (data.t === 'begin') start();
  else if (data.t === 'failed') {
    document.getElementById('toast-text').textContent = t('fileFailed');
    document.getElementById('toast').hidden = false;
    setTimeout(() => { document.getElementById('toast').hidden = true; }, 3500);
  }
});

await import('./guide.js');
document.getElementById('record').addEventListener('click', () => start());
host.postMessage({ t: 'ready' });
