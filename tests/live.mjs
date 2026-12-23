// The app on a real PC: records real clicks in Notepad, File Explorer and Microsoft Edge, and checks the guide it makes,
// its files, its Pro window and that it is still there after a restart. Run by .github/workflows/build.yml.
//   node tests/live.mjs <app folder> <hand.exe> <folder for the report>
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';

const [appFolder, handFile, said] = process.argv.slice(2).map((p) => path.resolve(p));
const saves = path.join(said, 'files'), scratch = path.join(said, '..', 'scratch'), home = path.join(scratch, 'home'), desk = path.join(scratch, 'desk');
for (const folder of [said, saves, home, desk]) mkdirSync(folder, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let wrong = 0;
const lines = [];
const say = (line) => { lines.push(line); console.log(line); writeFileSync(path.join(said, 'live.txt'), lines.join('\n')); };
const is = (right, what) => { if (!right) wrong++; say(`${right ? 'ok      ' : 'WRONG   '}${what}`); };

// ---------- the hand ----------
const handRun = spawn(handFile, [], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = createInterface({ input: handRun.stdout })[Symbol.asyncIterator]();
const hand = async (...command) => { handRun.stdin.write(`${command.join('\t')}\n`); return (await answers.next()).value; };
const find = async (window, name, type, ms = 9000) => {
  const found = (await hand('find', ms, window, name, ...(type ? [type] : []))).split('\t');
  if (found[0] === 'none' || found.length < 2) { say(`        not found: ${window} / ${name}: ${found.join(' ')}`); return null; }
  return { x: found[0], y: found[1], name: found[3] };
};
const press = async (how, window, name, type) => { const at = await find(window, name, type); if (at) { await hand(how, at.x, at.y); await wait(900); } return Boolean(at); };

// ---------- the app and its page ----------
const PORT = 9333;
const env = { ...process.env, SNAPAPP_STEPS_HOME: home, SNAPAPP_STEPS_SAVE: saves, SNAPAPP_STEPS_LANGUAGE: 'en-US', SNAPAPP_STEPS_BROWSER: `--remote-debugging-port=${PORT} --remote-allow-origins=*` };
const exe = path.join(appFolder, 'SnapApp Steps Recorder.exe');
const start = (...args) => spawn(exe, args, { env, stdio: 'ignore' });
async function page() {
  let last = '';
  for (let i = 0; i < 80; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      last = `pages: ${targets.map((one) => `${one.type} ${one.url}`).join(', ')}`;
      const target = targets.find((one) => one.url.includes('guide.html'));
      if (target) {
        const socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        let id = 0; const open = new Map();
        socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === 'Runtime.exceptionThrown') say(`WRONG   page error: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`); open.get(m.id)?.(m); open.delete(m.id); };
        const send = (method, params = {}) => new Promise((resolve) => { open.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
        await send('Runtime.enable'); await send('Page.enable');
        const run = async (code) => { const { result } = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'page'); return result?.result?.value; };
        const until = async (code, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(150)) { try { if (await run(`return ${code}`)) return true; } catch { /* not yet */ } } return false; };
        const shot = async (name) => { const { result } = await send('Page.captureScreenshot', { format: 'png' }); if (result?.data) writeFileSync(path.join(said, `${name}.png`), Buffer.from(result.data, 'base64')); };
        return { run, until, shot, close: () => socket.close() };
      }
    } catch (error) { last = `${error.message} ${error.cause?.code ?? ''}`; } // the window is still opening
    await wait(500);
  }
  throw new Error(`the page never opened (${last}). Windows: ${await hand('windows')}`);
}
const file = async (name, ms = 20000) => { const at = path.join(saves, name); for (const end = Date.now() + ms; Date.now() < end; await wait(300)) if (existsSync(at) && statSync(at).size > 800) { await wait(500); return readFileSync(at); } return null; };

try {
  writeFileSync(path.join(desk, 'Rates 2027.txt'), 'Single 90\r\nDouble 120\r\n');
  writeFileSync(path.join(desk, 'Guests.txt'), 'Ada\r\nGrace\r\n');
  spawn('notepad.exe', [path.join(desk, 'Guests.txt')], { detached: true, stdio: 'ignore' });
  spawn('explorer.exe', [desk], { detached: true, stdio: 'ignore' });
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
  spawn(edge, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(scratch, 'edge')}`, '--new-window', `file:///${path.resolve('tests/form.html').replaceAll('\\', '/')}`], { detached: true, stdio: 'ignore' });
  await wait(7000);
  // Windows 11 Store Notepad can take longer to cold-start on Arm64; wait for it before placing Edge in front.
  for (let i = 0; i < 20; i++) {
    const w = await hand('windows');
    if (/Guests/i.test(w) && /Front desk booking/i.test(w) && /desk/i.test(w)) break;
    await wait(1000);
  }
  say(`        windows: ${await hand('windows')}`);

  start();
  let app = await page();
  is(await app.until(`document.body.dataset.view === 'library'`), 'opens on the guides');
  is((await app.run(`return document.getElementById('library-title').textContent`)) === 'Make your first guide', 'says how to begin');
  await wait(600); await app.shot('page-1-start');

  await hand('place', 'Front desk booking', 60, 20, 860, 640); await wait(600);
  await app.run(`document.getElementById('record').click()`);
  const bar = await find('', '^Done$', undefined, 9000);
  is(bar, 'the bar is there');
  await wait(800); await hand('shot', path.join(said, 'screen-1-bar.png'));

  const did = [];
  const act = async (how, window, name, type, want) => { if (await press(how, window, name, type)) did.push(want); };
  await act('click', 'Front desk booking', '^Guest name$', 'Edit', /^Microsoft Edge: Fill in “Guest name”$/);
  await hand('keys', 'Ada Lovelace'); await wait(400);
  await act('click', 'Front desk booking', '^Breakfast included$', 'CheckBox', /^Tick “Breakfast included”$/);
  await act('click', 'Front desk booking', '^Room type$', 'ComboBox', /^Choose from “Room type”$/);
  await hand('keys', '{ESC}'); await wait(400);
  await act('click', 'Front desk booking', '^All bookings$', 'Hyperlink', /^Click “All bookings”$/);
  await act('click', 'Front desk booking', '^Save booking$', 'Button', /^Click “Save booking”$/);
  await hand('shot', path.join(said, 'screen-2-bar.png'));
  await hand('place', '^desk( - File Explorer)?$', 80, 40, 800, 560); await wait(900);
  await act('click', '^desk( - File Explorer)?$', '^Rates 2027(\\.txt)?$', 'ListItem', /^File Explorer: Click “Rates 2027(\.txt)?”$/);
  await act('right', '^desk( - File Explorer)?$', '^Rates 2027(\\.txt)?$', 'ListItem', /^Right-click “Rates 2027(\.txt)?”$/);
  await hand('shot', path.join(said, 'screen-3-menu.png'));
  await hand('keys', '{ESC}'); await wait(700);
  await act('double', '^desk( - File Explorer)?$', '^Rates 2027(\\.txt)?$', 'ListItem', /^Double-click “Rates 2027(\.txt)?”$/);
  await wait(2500);
  await hand('place', 'Rates 2027', 100, 60, 780, 520); await wait(900);
  await act('click', 'Rates 2027', '^File$', undefined, /^Notepad: Click “File”$/);
  await act('click', '', '^Save as(\\.\\.\\.)?(\\s*Ctrl.*)?$', 'MenuItem', /^Click “Save as(\.\.\.)?”$/i);
  await wait(1500);
  await hand('shot', path.join(said, 'screen-4-dialog.png'));
  await act('click', '', '^Cancel$', 'Button', /^(Notepad: )?Click “Cancel”$/);
  await hand('place', 'Front desk booking|Saved', 60, 20, 860, 640); await wait(500);
  await act('click', 'Front desk booking|Saved', '^All bookings$', 'Hyperlink', /^Microsoft Edge: Click “All bookings”$/);
  say(`        ${did.length} actions done`);
  const done = await find('', '^Done$');
  await hand('click', done.x, done.y);
  is(await app.until(`document.body.dataset.view === 'guide'`), 'Done opens the guide');
  await wait(1500);
  const steps = await app.run(`const db = await new Promise((r) => { const q = indexedDB.open('snapapp-steps', 1); q.onsuccess = () => r(q.result); });
    const all = await new Promise((r) => { const q = db.transaction('steps').objectStore('steps').getAll(); q.onsuccess = () => r(q.result); });
    const shown = [...document.querySelectorAll('.step textarea')].map((a) => a.value);
    const read = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
    return Promise.all(all.sort((a, b) => a.order - b.order).map(async (s, i) => ({ words: shown[i], kind: s.kind, label: s.label, x: s.x, y: s.y, w: s.w, h: s.h, box: s.box, bytes: s.image.size, image: await read(s.image) })))`);
  steps.forEach(({ image, ...step }, i) => { say(`        ${i + 1}. ${JSON.stringify(step)}`); if (i < 14) writeFileSync(path.join(said, `step-${String(i + 1).padStart(2, '0')}.jpg`), Buffer.from(image, 'base64')); });
  is(steps.length === did.length, `${did.length} clicks, ${steps.length} steps`);
  did.forEach((want, i) => is(want.test(steps[i]?.words ?? ''), `step ${i + 1}: ${steps[i]?.words} (${want})`));
  is(steps.every((s) => s.x > 0 && s.y > 0 && s.w > 300 && s.bytes > 5000), 'every step has its place and its picture');
  is(steps.filter((s) => s.box).length >= steps.length - 1, 'and what was clicked is framed');
  await app.run(`const title = document.getElementById('title'); title.value = 'Take a booking'; title.dispatchEvent(new Event('input')); document.activeElement.blur()`);
  await wait(900); await app.shot('page-2-guide');
  await app.run(`document.querySelectorAll('.step')[${Math.min(6, steps.length - 1)}].scrollIntoView()`); await wait(500); await app.shot('page-3-steps');

  // Longer than the free length: the Pro window, with prices from the site, and the first ten steps for nothing.
  await app.run(`document.getElementById('web').click()`);
  is(await app.until(`document.getElementById('pro-window').open`), 'a longer guide shows Pro');
  is(await app.until(`!document.getElementById('pro-price').hidden`), `with its price: ${await app.run(`return document.getElementById('pro-price').textContent`)}`);
  await app.shot('page-4-pro');
  await app.run(`document.getElementById('pro-first').click()`);
  const web = String(await file('Take a booking.html'));
  is((web.match(/<h3>/g) ?? []).length === 10 && web.includes('data:image/jpeg') && web.includes('Made with SnapApp'), 'the first ten steps as a web page');
  await app.run(`document.getElementById('word').click()`);
  await app.until(`document.getElementById('pro-window').open`);
  await app.run(`document.getElementById('pro-first').click()`);
  const word = await file('Take a booking.docx');
  is(word?.subarray(0, 2).toString() === 'PK', `as a Word file, ${word?.length} bytes`);
  await app.run(`document.getElementById('pdf').click()`);
  await app.until(`document.getElementById('pro-window').open`);
  await app.run(`document.getElementById('pro-first').click()`);
  const pdf = await file('Take a booking.pdf');
  is(pdf?.subarray(0, 5).toString() === '%PDF-', `as a PDF, ${pdf?.length} bytes`);

  // More steps at the end of a guide that is there.
  await app.run(`document.getElementById('more').click()`);
  await find('', '^Done$'); await wait(700);
  await press('click', 'Front desk booking|Saved', '^All bookings$', 'Hyperlink');
  const again = await find('', '^Done$'); await hand('click', again.x, again.y);
  is(await app.until(`document.querySelectorAll('.step').length === ${steps.length + 1}`), 'more steps join the same guide');
  app.close();

  // Closed and opened again, straight into a recording that is finished by opening the app once more.
  execFileSync(exe, ['--quit'], { env });
  await wait(1500);
  start('--record');
  app = await page();
  is(await find('', '^Done$'), 'starts recording at once when asked to');
  await wait(600); start();
  is(await app.until(`document.body.dataset.view === 'library' && document.querySelectorAll('#list li').length === 1`), 'opening it again ends the recording; the guide of before is still there');
  await wait(600); await app.shot('page-5-guides');
  app.close();
  execFileSync(exe, ['--quit'], { env });
} catch (error) { wrong++; say(`WRONG   stopped: ${error.stack}`); await hand('shot', path.join(said, 'screen-9-stopped.png')); }
const log = path.join(home, 'log.txt');
say(`        log: ${existsSync(log) ? readFileSync(log, 'utf8').trim().replaceAll('\n', '\n        ') : 'nothing'}`);
say(`        files: ${readdirSync(saves).join(', ')}`);
say(wrong ? `${wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(wrong ? 1 : 0);
