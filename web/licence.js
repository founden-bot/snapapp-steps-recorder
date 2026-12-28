// The one SnapApp Pro licence a browser can hold, the same the Mac download uses
// (apps/app/src/lib/desktop-license.ts): for both extensions (pro.js) and for the
// recorder on the website (apps/app/src/lib/steps-web/pro.ts), which differ only
// in where they keep it and how they open the site. This browser has a random id
// and a secret of its own; the buyer pays on snapapp.im, the payment links the id,
// and the site answers with a signed licence this file checks. The id, the secret
// and nothing else ever go to snapapp.im, and only once someone has pressed Get
// Pro; before that the site is only asked its prices, when a Pro offer is shown.
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * site: { url, activate, license, prices, publicKey, name } from billing-plans.json (`name` is what asks, desktop-activation.ts EXTENSIONS);
 * store: { get(names), set(values) }; allowed(): whether the site may be asked now; permit(): asks the person for that, straight
 * from their click; open(url): opens the site beside this page.
 */
export function licence({ site, store, allowed, permit, open }) {
  /** What a licence says, once its signature is the site's own; null for anything else. */
  async function read(lease, device) {
    const [body, signature] = String(lease).split('.');
    if (!body || !signature) return null;
    try {
      const key = await crypto.subtle.importKey('raw', bytes(site.publicKey), { name: 'Ed25519' }, false, ['verify']);
      if (!(await crypto.subtle.verify({ name: 'Ed25519' }, key, bytes(signature), bytes(body)))) return null;
    } catch (error) {
      // A browser too old to know this signature still got the licence over HTTPS from the site itself.
      if (error?.name !== 'NotSupportedError') return null;
    }
    const says = JSON.parse(new TextDecoder().decode(bytes(body)));
    return says.device === device ? says : null;
  }

  async function ask({ device, secret }) {
    const answer = await fetch(site.url + site.license, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device, secret }), credentials: 'omit',
    });
    if (answer.status === 202) return null; // nobody has paid or signed in for this browser yet
    if (!answer.ok) throw new Error(`licence ${answer.status}`);
    const { lease, checkAgainAt } = await answer.json();
    const says = await read(lease, device);
    if (says) await store.set({ licence: { lease, checkAgainAt } });
    return says;
  }

  /** Whether this browser has Pro now. `fresh` asks the site at once instead of trusting the kept licence until its next check. */
  async function hasPro({ fresh = false } = {}) {
    const { browser, licence: held } = await store.get(['browser', 'licence']);
    if (!browser) return false;
    const kept = held ? await read(held.lease, browser.device) : null;
    const holds = Boolean(kept?.allowed && kept.expiresAt > Date.now());
    // Asked again only for a licence that exists, or while its buyer is on the way back from paying.
    const waiting = Date.now() - browser.at < 24 * 3_600_000;
    if (!fresh && holds && held.checkAgainAt > Date.now()) return true;
    if (!fresh && !held && !waiting) return false;
    if (!fresh && held && !holds && held.checkAgainAt > Date.now()) return false;
    if (!(await allowed())) return holds;
    try {
      const says = await ask(browser);
      return says ? Boolean(says.allowed && says.expiresAt > Date.now()) : holds;
    } catch {
      return holds; // offline: the kept licence runs to its own end
    }
  }

  function browserName() {
    const agent = navigator.userAgent;
    if (/OPR\//.test(agent)) return 'Opera';
    if (/Edg(?:A|iOS)?\//.test(agent)) return 'Microsoft Edge';
    if (/(?:Firefox|FxiOS)\//.test(agent)) return 'Firefox';
    if (/(?:Chrome|CriOS)\//.test(agent)) return 'Chrome';
    if (/Safari\//.test(agent)) return 'Safari';
    return 'Browser';
  }

  /** Opens snapapp.im to buy Pro or sign in, for this browser. Call it straight from a click: the browser may ask first.
   *  With a plan ('lifetime'), the site opens its checkout at once (/api/desktop/activate). */
  async function getPro(from, plan) {
    if (!(await permit())) return false;
    let { browser } = await store.get(['browser']);
    if (!browser) browser = { device: crypto.randomUUID(), secret: hex(crypto.getRandomValues(new Uint8Array(32))) };
    browser.at = Date.now();
    await store.set({ browser });
    const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(browser.secret)));
    const query = new URLSearchParams({ device: browser.device, hash, name: browserName(), for: site.name, from, ...(plan ? { plan } : {}) });
    await open(`${site.url}${site.activate}?${query}`);
    return true;
  }

  /** What Pro costs now, from the site, which lets anyone read it: { yearly: '9.99', lifetime: '9.99' }, or null when it cannot be read. */
  async function prices() {
    try {
      const { plans } = await (await fetch(site.url + site.prices, { credentials: 'omit' })).json();
      return Object.fromEntries(plans.map(({ plan, priceUSD }) => [plan, priceUSD]));
    } catch {
      return null;
    }
  }

  return { hasPro, getPro, prices };
}
