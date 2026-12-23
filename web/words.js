// The extension's words in the browser's language, and a step's first text.
export const t = (key, ...values) => chrome.i18n.getMessage(key, values.map(String)) || key;

export function words(root = document) {
  document.documentElement.lang = chrome.i18n.getMessage('@@ui_locale').replace('_', '-');
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
  for (const el of root.querySelectorAll('[data-t-hint]')) el.setAttribute('placeholder', t(el.dataset.tHint));
}

const NAMED = { press: 'stepPress', field: 'stepField', choose: 'stepChoose', tick: 'stepTick', spot: 'stepPress' };
/** What a step says: the maker's own words, or a sentence from what was clicked. */
export function stepText(step) {
  if (step.text !== null) return step.text;
  if (step.label) return t(NAMED[step.kind] ?? 'stepPress', step.label);
  return t(step.kind === 'field' ? 'stepSomeField' : 'stepSpot');
}
