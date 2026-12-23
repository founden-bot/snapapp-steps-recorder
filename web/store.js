// Guides and their steps, in the extension's own database in this browser. The
// background writes a step for every recorded click; the guide page reads and
// edits them. Nothing here leaves the computer.
const DB = 'snapapp-steps';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('guides', { keyPath: 'id' });
      request.result.createObjectStore('steps', { keyPath: 'id' }).createIndex('guide', 'guide');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['guides', 'steps'], mode);
      const request = work(tx.objectStore('guides'), tx.objectStore('steps'));
      tx.oncomplete = () => resolve(request && 'result' in request ? request.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** A guide: { id, title, at }. */
export const putGuide = (guide) => run('readwrite', (guides) => guides.put(guide));
export const getGuide = (id) => run('readonly', (guides) => guides.get(id));
export const allGuides = async () => (await run('readonly', (guides) => guides.getAll())).sort((a, b) => b.at - a.at);

/** A step: { id, guide, order, kind, label, text, x, y, w, h, image, covers, whole }. */
export const putStep = (step) => run('readwrite', (guides, steps) => steps.put(step));
export const dropStep = (id) => run('readwrite', (guides, steps) => steps.delete(id));
export const guideSteps = async (id) =>
  (await run('readonly', (guides, steps) => steps.index('guide').getAll(id))).sort((a, b) => a.order - b.order);
export const stepCount = (id) => run('readonly', (guides, steps) => steps.index('guide').count(id));

export const dropGuide = (id) => run('readwrite', (guides, steps) => {
  guides.delete(id);
  const cursor = steps.index('guide').openKeyCursor(id);
  cursor.onsuccess = () => {
    if (!cursor.result) return;
    steps.delete(cursor.result.primaryKey);
    cursor.result.continue();
  };
});
