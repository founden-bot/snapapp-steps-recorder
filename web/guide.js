// The guide page: every recorded guide, and one guide open for its words, its
// pictures and its files. Files are made here, in the browser: a PDF through
// the browser's own print window, a Word document, one web page file, or a copy.
import { allGuides, getGuide, putGuide, dropGuide, guideSteps, putStep, dropStep, stepCount } from './store.js';
import { t, words, stepText } from './words.js';
import { drawStep, viewOf } from './picture.js';
import { wordDocument } from './docx.js';
import { fileName, guideHtml, guidePage, guideText } from './files.js';
import { hasPro, getPro, prices } from './pro.js';
import { FREE_STEPS, MADE_WITH } from './config.js';

words();
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; };

let guide = null, steps = [], pro = false;
let urls = []; // the pictures shown now, freed when the page shows another guide

// ---------- which page ----------
async function show() {
  const id = location.hash.slice(1);
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
  guide = id && !/^(welcome|nothing)$/.test(id) ? await getGuide(id) : null;
  steps = guide ? await guideSteps(guide.id) : [];
  if (guide && !steps.length) { await dropGuide(guide.id); guide = null; }
  document.body.dataset.view = guide ? 'guide' : 'library';
  if (guide) await showGuide(); else await showLibrary(id === 'nothing');
  await showPro();
}

async function showLibrary(nothing) {
  document.title = t('yourGuides');
  const guides = await allGuides();
  $('notice').hidden = !nothing;
  $('empty').hidden = guides.length > 0;
  $('library-title').textContent = t(guides.length ? 'yourGuides' : 'welcomeTitle');
  const day = new Intl.DateTimeFormat(chrome.i18n.getUILanguage(), { dateStyle: 'medium' });
  $('list').replaceChildren(...await Promise.all(guides.map(async (item) => {
    const count = await stepCount(item.id);
    return make('li', {}, make('a', { href: `#${item.id}` },
      make('strong', { textContent: item.title || t('untitled') }),
      make('span', { textContent: `${count === 1 ? t('oneStep', 1) : t('manySteps', count)} · ${day.format(item.at)}` })));
  })));
}

async function showPro() {
  pro = await hasPro();
  $('pro-state').textContent = t(pro ? 'proOn' : 'freeLine', FREE_STEPS);
  $('library-pro').hidden = pro;
  $('made').hidden = pro;
  $('made-link').textContent = t('madeWith');
  $('made-link').href = MADE_WITH;
}

// ---------- one guide ----------
const grow = (area) => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; };
const later = new Map();
/** Saves a guide or a step a moment after its last change. */
function keep(item, save) {
  clearTimeout(later.get(item.id)?.timer);
  later.set(item.id, { save: () => save(item), timer: setTimeout(() => { later.delete(item.id); save(item); }, 300) });
}
addEventListener('pagehide', () => { for (const { save } of later.values()) save(); });

async function showGuide() {
  document.title = guide.title || t('untitled');
  $('title').value = guide.title;
  $('steps').replaceChildren(...steps.map(card));
  number();
  grow($('title'));
  for (const area of $('steps').querySelectorAll('textarea')) grow(area);
  if (!guide.title) $('title').focus({ preventScroll: true });
  scrollTo(0, 0);
  for (const step of steps) await paint(step);
}

$('title').addEventListener('input', () => {
  guide.title = $('title').value.replace(/\n/g, ' ');
  document.title = guide.title || t('untitled');
  grow($('title'));
  keep(guide, putGuide);
});
$('title').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); $('title').blur(); } });

const cards = new Map();
function card(step) {
  const button = (key, work) => { const el = make('button', { type: 'button', className: 'tool', textContent: t(key) }); el.addEventListener('click', work); return el; };
  const area = make('textarea', { rows: 1, value: stepText(step) });
  area.setAttribute('aria-label', t('stepWords'));
  area.addEventListener('input', () => { step.text = area.value; grow(area); keep(step, putStep); });
  const picture = make('img', { alt: '' });
  const frame = make('div', { className: 'picture' }, picture);
  const cover = button('cover', () => frame.classList.toggle('covering'));
  const uncover = button('uncover', () => { step.covers.pop(); putStep(step); paint(step); });
  const view = button('wholePage', () => { step.whole = !step.whole; putStep(step); paint(step); });
  const up = button('moveUp', () => move(step, -1)), down = button('moveDown', () => move(step, 1));
  const el = make('li', { className: 'step' },
    make('div', { className: 'words' }, make('span', { className: 'number' }), area),
    frame,
    make('div', { className: 'tools' }, cover, uncover, view, up, down, button('deleteStep', () => remove(step))));
  if (!step.image) { frame.replaceChildren(make('p', { textContent: t('noPicture') })); cover.hidden = view.hidden = true; }
  coverWith(step, frame);
  cards.set(step.id, { el, picture, uncover, cover, view, up, down, area, frame });
  return el;
}

function number() {
  steps.forEach((step, index) => {
    const part = cards.get(step.id);
    part.el.querySelector('.number').textContent = index + 1;
    part.up.disabled = index === 0;
    part.down.disabled = index === steps.length - 1;
  });
}

async function paint(step) {
  const part = cards.get(step.id), drawn = await drawStep(step);
  part.uncover.hidden = !step.covers.length;
  if (!drawn) return;
  part.view.textContent = t(step.whole ? 'closeUp' : 'wholePage');
  part.view.hidden = !step.whole && viewOf(step).w === step.w;
  const url = URL.createObjectURL(drawn.blob);
  urls.push(url);
  Object.assign(part.picture, { src: url, width: drawn.width, height: drawn.height, alt: stepText(step) });
}

/** Cover: drag over a detail in the picture and it is painted over, here and in every file. */
function coverWith(step, frame) {
  let from = null, box = null;
  const at = (event) => {
    const edge = frame.getBoundingClientRect(), view = viewOf(step);
    const part = (value, size) => Math.max(0, Math.min(1, value / size));
    return { x: view.x + part(event.clientX - edge.left, edge.width) * view.w, y: view.y + part(event.clientY - edge.top, edge.height) * view.h, px: event.clientX - edge.left, py: event.clientY - edge.top };
  };
  const place = (a, b) => Object.assign(box.style, { left: `${Math.min(a.px, b.px)}px`, top: `${Math.min(a.py, b.py)}px`, width: `${Math.abs(a.px - b.px)}px`, height: `${Math.abs(a.py - b.py)}px` });
  frame.addEventListener('pointerdown', (event) => {
    if (!frame.classList.contains('covering') || event.button !== 0) return;
    event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    from = at(event);
    box = make('i', { className: 'cover' });
    frame.append(box);
    place(from, from);
  });
  frame.addEventListener('pointermove', (event) => { if (from) place(from, at(event)); });
  const finish = async (event) => {
    if (!from) return;
    const to = at(event), start = from, drawn = box;
    from = box = null;
    const cover = { x: Math.min(start.x, to.x), y: Math.min(start.y, to.y), w: Math.abs(start.x - to.x), h: Math.abs(start.y - to.y) };
    if (event.type === 'pointerup' && cover.w > 3 && cover.h > 3) {
      step.covers.push(cover);
      await putStep(step);
      await paint(step);
      frame.classList.remove('covering');
    }
    drawn.remove();
  };
  frame.addEventListener('pointerup', finish);
  frame.addEventListener('pointercancel', finish);
}

async function move(step, by) {
  const from = steps.indexOf(step), to = from + by;
  if (to < 0 || to >= steps.length) return;
  const other = steps[to];
  [step.order, other.order] = [other.order, step.order];
  steps[from] = other;
  steps[to] = step;
  const el = cards.get(step.id).el, otherEl = cards.get(other.id).el;
  if (by < 0) otherEl.before(el); else otherEl.after(el);
  number();
  el.scrollIntoView({ block: 'nearest' });
  await Promise.all([putStep(step), putStep(other)]);
}

async function remove(step) {
  const index = steps.indexOf(step), next = steps[index + 1];
  clearTimeout(later.get(step.id)?.timer);
  later.delete(step.id);
  steps.splice(index, 1);
  cards.get(step.id).el.remove();
  number();
  await dropStep(step.id);
  toast(t('stepDeleted'), async () => {
    steps.splice(next ? steps.indexOf(next) : steps.length, 0, step);
    const el = cards.get(step.id).el;
    if (next) cards.get(next.id).el.before(el); else $('steps').append(el);
    number();
    await putStep(step);
  });
}

$('more').addEventListener('click', async () => {
  // Not waited for: Firefox takes the question only directly after the click (see popup.js).
  chrome.storage.session.set({ pending: { guide: guide.id, at: Date.now() } });
  if (!(await chrome.permissions.request({ origins: ['<all_urls>'] }))) return;
  await chrome.runtime.sendMessage({ t: 'start', guide: guide.id });
  await chrome.tabs.remove((await chrome.tabs.getCurrent()).id); // back to the page the task happens on; Done opens the guide again
});

$('drop').addEventListener('click', () => $('drop-window').showModal());
$('drop-no').addEventListener('click', () => $('drop-window').close());
$('drop-yes').addEventListener('click', async () => { $('drop-window').close(); await dropGuide(guide.id); location.hash = ''; });

// ---------- files ----------
let limit = Infinity; // how many steps the next file takes: the free ones, when someone chooses those

/** Runs a file for the whole guide, or shows what Pro is when the guide is longer than the free length. */
function file(button, work) {
  $(button).addEventListener('click', () => {
    const go = async () => {
      $(button).disabled = true;
      try { await work(); } catch (error) { console.error(error); toast(t('fileFailed')); } finally { $(button).disabled = false; limit = Infinity; }
    };
    if (pro || steps.length <= FREE_STEPS) go();
    else openPro(() => { limit = FREE_STEPS; go(); });
  });
}
const chosen = () => steps.slice(0, limit);
const heading = () => guide.title || t('untitled');
const name = () => fileName(heading());
const foot = () => (pro ? null : { text: t('madeWith'), url: MADE_WITH });

function save(blob, extension) {
  const url = URL.createObjectURL(blob);
  make('a', { href: url, download: `${name()}.${extension}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The guide as its files take it, with pictures no wider than `maxWidth`. */
async function whole(maxWidth) {
  const parts = [];
  for (const step of chosen()) parts.push({ text: stepText(step), picture: await drawStep(step, maxWidth) });
  return { title: heading(), steps: parts, foot: foot() };
}

file('copy', async () => {
  const text = guideText({ title: heading(), steps: chosen().map((step) => ({ text: stepText(step) })), foot: foot() });
  // The browser accepts a copy only right after the click, so the pictures are handed over as a promise.
  await navigator.clipboard.write([new ClipboardItem({
    'text/html': whole(1280).then(guideHtml).then((body) => new Blob([body], { type: 'text/html' })),
    'text/plain': Promise.resolve(new Blob([text], { type: 'text/plain' })),
  })]);
  toast(t('copied'));
});

file('web', async () => save(await guidePage({ language: document.documentElement.lang, ...(await whole(1600)) }), 'html'));

file('word', async () => {
  save(await wordDocument(await whole(1400)), 'docx');
});

file('pdf', async () => {
  // The browser's print window makes the PDF, so every language and every font comes out right.
  $('steps').style.setProperty('--shown', String(chosen().length));
  steps.forEach((step, index) => cards.get(step.id).el.classList.toggle('not-in-file', index >= limit));
  await Promise.all([...cards.values()].filter((part) => part.el.isConnected && part.picture.src).map((part) => part.picture.decode().catch(() => {})));
  const title = document.title;
  document.title = name();
  print();
  document.title = title;
});

// ---------- Pro ----------
let watching = null, afterFree = null;
async function openPro(saveFree) {
  afterFree = saveFree ?? null;
  $('pro-title').textContent = saveFree ? t('longTitle', steps.length) : t('proTitle');
  $('pro-body').textContent = t('proBody', FREE_STEPS);
  $('pro-first').textContent = t('saveFirst', FREE_STEPS);
  $('pro-first').hidden = !saveFree;
  $('pro-buy').disabled = false;
  $('pro-window').showModal();
  const now = await prices();
  $('pro-price').hidden = !now?.lifetime;
  if (now?.lifetime) $('pro-price').textContent = t('price', now.lifetime, now.monthly);
}
$('pro-first').addEventListener('click', () => { $('pro-window').close(); afterFree?.(); });
$('pro-close').addEventListener('click', () => $('pro-window').close());
$('pro-buy').addEventListener('click', async () => {
  if (!(await getPro(guide ? 'guide' : 'library'))) return;
  $('pro-body').textContent = t('proWaiting');
  $('pro-price').hidden = $('pro-first').hidden = true;
  watch();
});
for (const id of ['library-pro', 'made-pro']) $(id).addEventListener('click', () => openPro());

/** After Get Pro: asks until the payment arrives, every few seconds while this page is in view, for half an hour. */
function watch() {
  clearInterval(watching);
  const since = Date.now();
  watching = setInterval(async () => {
    if (Date.now() - since > 1_800_000) return clearInterval(watching);
    if (document.hidden || !(await hasPro({ fresh: true }))) return;
    clearInterval(watching);
    $('pro-window').close();
    await showPro();
    toast(t('proNow'));
  }, 4000);
}

// ---------- the note at the bottom ----------
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('toast-text').textContent = text;
  $('toast-undo').hidden = !undo;
  $('toast-undo').onclick = () => { $('toast').hidden = true; undo?.(); };
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 7000 : 3500);
}

addEventListener('hashchange', show);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !pro) showPro(); });
await show();
