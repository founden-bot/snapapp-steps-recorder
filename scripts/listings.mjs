// The Microsoft Store listing of SnapApp Steps Recorder in every language of the app, checked against the Store's limits.
//   node apps/app/steps-windows/scripts/listings.mjs [folder]     writes listings.json there, by the Store's own language codes
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = path.join(root, '..');
const json = async (...file) => JSON.parse(await readFile(path.join(...file), 'utf8'));
const out = process.argv[2] ?? path.join(app, '..', '..', '.attachments', 'steps-windows', 'store-kit');
const { _about, ...own } = await json(root, 'store', 'listings.json');
const extension = await json(app, 'steps-extension', 'store-listings.json'), strings = await json(app, 'steps-extension', 'strings.json'), windows = await json(root, 'strings.windows.json');
const free = (await json(app, '..', 'shared', 'data', 'billing-plans.json')).guide.browser.freeSteps;
const code = { en: 'en-us', de: 'de-de', fr: 'fr-fr', es: 'es-es', it: 'it-it', nl: 'nl-nl', pt_BR: 'pt-br', pt_PT: 'pt-pt', pl: 'pl-pl', cs: 'cs-cz', hu: 'hu-hu', tr: 'tr-tr', sv: 'sv-se', da: 'da-dk', no: 'nb-no', fi: 'fi-fi', ru: 'ru-ru', uk: 'uk-ua', ja: 'ja-jp', ko: 'ko-kr', zh_CN: 'zh-cn', zh_TW: 'zh-tw' };

const errors = [], listings = {};
for (const [locale, store] of Object.entries(code)) {
  const text = own[locale], words = { ...strings[locale], ...windows[locale] }, other = extension[locale];
  if (!text) { errors.push(`${locale}: no words`); continue; }
  const say = (line) => line.replace('{record}', words.record).replace('{done}', words.done).replace('$1', free);
  const steps = [words.how1, words.how2, words.how3].map((line, i) => `${i + 1}. ${say(line)}`).join('\n');
  // The free length and what Pro costs money for stand in the text: the Store shows the app as free.
  const description = [text.intro, steps, other.edit, words.privacyLine, `${say(words.freeLine)} ${other.paid}`, text.windows].join('\n\n');
  // Seven words to be found by, at most 30 characters each and 21 words together. English ones too: many search the tool's English name.
  const terms = [...new Set([...other.terms, 'psr'])].filter((term) => term.length <= 30).slice(0, 7);
  while (terms.join(' ').split(/\s+/).length > 21) terms.pop();
  const listing = { title: text.name, shortDescription: text.intro, description, features: text.features, searchTerms: terms, copyright: '© O-mega Enterprise, Inc.' };
  if (listing.title.length > 256 || listing.shortDescription.length > 1000 || description.length > 10000) errors.push(`${locale}: too long`);
  if (listing.features.length > 20 || listing.features.some((line) => line.length > 200)) errors.push(`${locale}: features`);
  if (/\u2014|\{|\$\d|undefined/.test(Object.values(listing).flat().join('\n'))) errors.push(`${locale}: a mark that does not belong in it`);
  listings[store] = listing;
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'listings.json'), `${JSON.stringify(listings, null, 1)}\n`);
console.log(`${out}/listings.json: ${Object.keys(listings).length} languages, longest description ${Math.max(...Object.values(listings).map((l) => l.description.length))}`);
