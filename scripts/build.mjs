// Puts SnapApp Steps Recorder for Windows together: the guide page and its words from the browser extension, the icons
// from the brand mark, and a copy of everything GitHub needs to build it.
//
//   node apps/app/steps-windows/scripts/build.mjs [folder]     folder: where the whole source is laid out for GitHub
//
// Sources of truth, read here and never copied by hand:
//   ../../steps-extension/src             the guide page (guide.html, guide.js and what it reads)
//   ../../steps-extension/strings.json    its words, with strings.windows.json over them
//   ../../../shared/data/billing-plans.json  the free length, the licence's public key and paths
//   ../../public/brand/icon.svg           the brand mark
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pictures } from './pictures.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = path.join(root, '..');
const extension = path.join(app, 'steps-extension');
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const out = process.argv[2] ?? path.join(app, '..', '..', '.attachments', 'steps-windows', 'source');
const web = path.join(out, 'web');
const errors = [];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const part of (await readdir(root)).filter((name) => !name.startsWith('.DS'))) if (part !== 'web') await cp(path.join(root, part), path.join(out, part), { recursive: true });
await mkdir(web, { recursive: true });
for (const file of ['windows.js', 'site.js']) await cp(path.join(root, 'web', file), path.join(web, file));
for (const file of ['guide.js', 'page.css', 'docx.js', 'files.js', 'picture.js', 'licence.js', 'pro.js', 'store.js', 'words.js']) await cp(path.join(extension, 'src', file), path.join(web, file));

// The page, with a Record button of its own: a browser has the extension's toolbar button for that.
let page = await readFile(path.join(extension, 'src', 'guide.html'), 'utf8');
function change(from, to) { if (page.split(from).length !== 2) errors.push(`guide.html no longer has ${from}`); page = page.replace(from, to); }
change('<script type="module" src="guide.js"></script>', '<script type="module" src="windows.js"></script>');
change('<h1 data-t="yourGuides" id="library-title"></h1>', '<div class="start"><h1 data-t="yourGuides" id="library-title"></h1><button class="primary large" id="record" type="button"><span class="dot"></span><span data-t="record"></span></button></div>');
change('<link rel="stylesheet" href="page.css">', '<link rel="stylesheet" href="page.css">\n  <link rel="stylesheet" href="windows.css">');
await writeFile(path.join(web, 'guide.html'), page);
await writeFile(path.join(web, 'windows.css'), '.start { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; margin: 0 0 24px; }\n.library .start h1 { margin: 0; }\n.start .primary { padding: 0 20px; }\n');

// Words.
const { _doc, ...base } = await json(path.join(extension, 'strings.json'));
const { _doc: _about, ...own } = await json(path.join(root, 'strings.windows.json'));
const sources = (await Promise.all((await readdir(web)).filter((f) => /\.(js|html)$/.test(f)).map((f) => readFile(path.join(web, f), 'utf8')))).join('\n')
  + (await Promise.all((await readdir(path.join(root, 'src'), { recursive: true })).filter((f) => f.endsWith('.cs')).map((f) => readFile(path.join(root, 'src', f), 'utf8')))).join('\n');
const used = Object.keys({ ...base.en, ...own.en }).filter((key) => new RegExp(`['"]${key}['"]`).test(sources));
for (const key of Object.keys(own.en)) if (!used.includes(key)) errors.push(`strings.windows.json: nothing uses ${key}`);
const words = {};
for (const [locale, texts] of Object.entries(base)) {
  if (!own[locale]) { errors.push(`strings.windows.json lacks ${locale}`); continue; }
  const all = { ...texts, ...own[locale] };
  words[locale] = Object.fromEntries(used.map((key) => {
    if (!all[key]) errors.push(`${locale} lacks ${key}`);
    const text = String(all[key]).replace('{record}', all.record).replace('{done}', all.done);
    const values = (from) => (from.match(/\$[12]/g) || []).sort().join();
    if (values(text) !== values(own.en[key] ?? base.en[key])) errors.push(`${locale} ${key}: other values than English`);
    if (/browser|navigat|\u2014|\{/i.test(text) && !/^(notHere)$/.test(key)) errors.push(`${locale} ${key} speaks of a browser: ${text}`);
    return [key, text];
  }));
}
await writeFile(path.join(web, 'words.json'), `${JSON.stringify(words, null, 1)}\n`);

const plans = await json(path.join(app, '..', 'shared', 'data', 'billing-plans.json'));
await writeFile(path.join(web, 'config.js'), `// Written by scripts/build.mjs from the site's own price list.
export const SITE = 'https://snapapp.im';
export const ACTIVATE = ${JSON.stringify(plans.desktop.activatePath)};
export const LICENSE = ${JSON.stringify(plans.desktop.licensePath)};
export const PRICES = '/api/desktop/prices';
export const PUBLIC_KEY = ${JSON.stringify(plans.desktop.licensePublicKey)};
export const FOR = 'steps-windows';
export const FREE_STEPS = ${plans.guide.browser.freeSteps};
export const MADE_WITH = ${JSON.stringify(`https://snapapp.im${plans.guide.browser.windowsPath}`)};
`);

errors.push(...await pictures(out, web));

if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exit(1); }
console.log(`${out}: ${Object.keys(words).length} languages, ${used.length} words each`);
