// SnapApp Pro in this browser, for an extension: the shared licence (licence.js)
// kept in the extension's own storage, with the browser's own question before the
// site is asked anything. Shared by both extensions: the snipping tool's build
// copies this file and licence.js from here (../../extension/scripts/build.mjs).
import { licence } from './licence.js';
import { SITE, ACTIVATE, LICENSE, PRICES, PUBLIC_KEY, FOR } from './config.js';

const ORIGIN = { origins: [`${SITE}/*`] };

export const { hasPro, getPro, prices } = licence({
  site: { url: SITE, activate: ACTIVATE, license: LICENSE, prices: PRICES, publicKey: PUBLIC_KEY, name: FOR },
  store: chrome.storage.local,
  allowed: () => chrome.permissions.contains(ORIGIN),
  permit: () => {
    const ask = { ...ORIGIN };
    // Firefox asks people itself before an add-on sends anything, here the licence id and secret.
    if (globalThis.browser?.runtime?.getBrowserInfo) ask.data_collection = ['authenticationInfo'];
    return chrome.permissions.request(ask);
  },
  open: (url) => chrome.tabs.create({ url }),
});
