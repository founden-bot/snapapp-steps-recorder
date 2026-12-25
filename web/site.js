// The site answers its own pages and its apps, not a page from another address, so the app around this page asks for it
// (PageWindow.cs, which knows the two questions there are). Call it before anything asks the site.
export function throughApp(host) {
  const asked = new Map();
  const here = window.fetch.bind(window);
  host.addEventListener('message', ({ data }) => { if (data.t === 'fetched') { asked.get(data.id)?.(data); asked.delete(data.id); } });
  window.fetch = (address, options) => {
    const url = new URL(address, location.href);
    if (url.origin === location.origin || url.protocol === 'blob:' || url.protocol === 'data:') return here(address, options);
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      asked.set(id, ({ status, body }) => (status ? resolve(new Response(status === 204 ? null : body, { status })) : reject(new TypeError('offline'))));
      host.postMessage({ t: 'fetch', id, path: url.pathname, body: options?.body ?? null });
    });
  };
}
