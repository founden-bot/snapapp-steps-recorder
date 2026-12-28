// What the tests on a real PC share, for every app (SNAPAPP_APP says which): a hand that clicks and types, the app, and its page.
//   hand.exe    real mouse clicks and keys (Hand.cs)
//   STEPS_AUMID set: the app is the installed Store package, started the way the Start menu starts it. Its settings then
//               come from the user's environment, where the workflow has put them.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';

export const [appFolder, handFile, said] = process.argv.slice(2).map((p) => path.resolve(p));
export const saves = path.join(said, 'files'), scratch = path.join(said, '..', 'scratch'), home = path.join(scratch, 'home'), desk = path.join(scratch, 'desk');
for (const folder of [said, saves, home, desk]) mkdirSync(folder, { recursive: true });
const { prefix, program, address } = {
  snip: { prefix: 'SNAPAPP_SNIP_', program: 'SnapApp Snipping Tool.exe', address: 'snip.html' }, translate: { prefix: 'SNAPAPP_TRANSLATE_', program: 'SnapApp Translate.exe', address: 'translate.html' },
}[process.env.SNAPAPP_APP] ?? { prefix: 'SNAPAPP_STEPS_', program: 'SnapApp Steps Recorder.exe', address: 'guide.html' };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const now = { wrong: 0 };
const lines = [];
export const say = (line) => { lines.push(line); console.log(line); writeFileSync(path.join(said, 'live.txt'), lines.join('\n')); };
export const is = (right, what) => { if (!right) now.wrong++; say(`${right ? 'ok      ' : 'WRONG   '}${what}`); };

// ---------- the hand ----------
export const handRun = spawn(handFile, [], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = createInterface({ input: handRun.stdout })[Symbol.asyncIterator]();
export const hand = async (...command) => { handRun.stdin.write(`${command.join('\t')}\n`); return (await answers.next()).value; };
export const find = async (window, name, type, ms = 9000) => {
  const found = (await hand('find', ms, window, name, ...(type ? [type] : []))).split('\t');
  if (found[0] === 'none' || found.length < 2) { say(`        not found: ${window} / ${name}: ${found.join(' ')}`); return null; }
  return { x: found[0], y: found[1], name: found[3] };
};
export const press = async (how, window, name, type) => { const at = await find(window, name, type); if (at) { await hand(how, at.x, at.y); await wait(900); } return Boolean(at); };

// ---------- the app and its page ----------
const PORT = 9333;
export const env = { ...process.env, [`${prefix}HOME`]: home, [`${prefix}SAVE`]: saves, [`${prefix}LANGUAGE`]: process.env[`${prefix}LANGUAGE`] ?? 'en-US', [`${prefix}BROWSER`]: `--remote-debugging-port=${PORT} --remote-allow-origins=*` };
export const exe = path.join(appFolder, program);
const packaged = process.env.STEPS_AUMID;
export const start = (...args) => (packaged ? hand('activate', packaged, args.join(' ')) : spawn(exe, args, { env, stdio: 'ignore' }));
export const quit = async () => { if (packaged) await hand('activate', packaged, '--quit'); else execFileSync(exe, ['--quit'], { env }); await wait(1500); };
export async function page() {
  let last = '';
  for (let i = 0; i < 80; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      last = `pages: ${targets.map((one) => `${one.type} ${one.url}`).join(', ')}`;
      const target = targets.find((one) => one.url.includes(address));
      if (target) {
        const socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        let id = 0; const open = new Map();
        socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === 'Runtime.exceptionThrown') is(false, `page error: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`); open.get(m.id)?.(m); open.delete(m.id); };
        const gone = { result: { exceptionDetails: { text: 'the page has gone' } } }; let over = false;
        socket.onclose = () => { over = true; for (const answer of open.values()) answer(gone); };
        const send = (method, params = {}) => new Promise((resolve) => { if (over) return resolve(gone); open.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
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
export const file = async (name, ms = 20000) => { const at = path.join(saves, name); for (const end = Date.now() + ms; Date.now() < end; await wait(300)) if (existsSync(at) && statSync(at).size > 800) { await wait(500); return readFileSync(at); } return null; };
