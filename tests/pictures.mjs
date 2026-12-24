// The pictures of the listings, taken on a real Windows 11 at 1920 x 1080 and 150 %: someone writes down how to set up a printer.
// Nothing is drawn or put together: the clicks are real clicks in Windows' own Settings, and the guide is what the app made.
//   node tests/pictures.mjs <app folder> <hand.exe> <folder for the pictures>
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { said, saves, wait, now, say, hand, handRun, find, press, start, quit, page, is } from './pc.mjs';

const shot = async (name) => { await wait(900); await hand('shot', path.join(said, `${name}.png`)); };
const app = 'SnapApp Steps Recorder', settings = '^Settings$', dialog = '^Add Printer$';
const full = [-11, 0, 1942, 1091]; // the whole screen, without the window's see-through edge
try {
  say(`        display: ${await hand('display', 1920, 1080)}, 150 %: ${await hand('scale', 2)}`);
  await wait(3000);
  spawn('explorer.exe', ['ms-settings:'], { detached: true, stdio: 'ignore' });
  await find(settings, '^Bluetooth & devices$', undefined, 40000);
  await start();
  const guide = await page();
  is(await guide.until(`document.body.dataset.view === 'library'`), 'opens');
  is(await guide.run(`return devicePixelRatio`) === 1.5, 'at 150 %');
  say(`        taskbar away: ${await hand('taskbar', 'off')}`);
  await hand('place', app, ...full); await shot('1-start');
  await hand('place', settings, ...full); await wait(1200);
  await guide.run(`document.getElementById('record').click()`);
  is(await find('', '^Done$', undefined, 9000), 'the bar is there');
  await wait(900);
  is(await press('click', settings, '^Bluetooth & devices$'), 'Bluetooth & devices');
  await wait(1800);
  is(await press('click', settings, '^Printers & scanners'), 'Printers & scanners');
  await wait(1800);
  is(await press('click', settings, '^(Add device|Add a printer or scanner)$', 'Button'), 'Add device');
  const byHand = await find(settings, '^(Add manually|Add a new device manually)$', undefined, 40000); // it shows once the search for printers has found none
  if (byHand) await hand('click', byHand.x, byHand.y);
  is(byHand, 'Add manually');
  await wait(2500);
  say(`        windows: ${await hand('windows')}`);
  const address = await find(dialog, 'IP address', undefined, 6000) ?? await find('', 'IP address', 'RadioButton', 9000);
  if (address) { await hand('click', address.x, address.y); await wait(900); await shot('2-recording'); }
  is(address, 'an IP address');
  is(await press('click', '', '^Next$', 'Button'), 'Next');
  await wait(1500);
  const done = await find('', '^Done$'); await hand('click', done.x, done.y);
  is(await guide.until(`document.body.dataset.view === 'guide'`), 'the guide opens');
  await hand('place', app, ...full); await wait(900);
  await guide.run(`const title = document.getElementById('title'); title.value = 'Set up the office printer'; title.dispatchEvent(new Event('input')); document.activeElement.blur()`);
  say(`        ${JSON.stringify(await guide.run(`return [...document.querySelectorAll('.step textarea')].map((a) => a.value)`))}`);
  await guide.run(`[...document.querySelector('.step').querySelectorAll('button')].find((b) => b.textContent === 'Delete step').click()`); // it shows this test PC's own name
  await hand('move', 1900, 700); await wait(8000); // its Undo note is gone by then
  await shot('3-guide');
  for (const step of [1, 2, 3, 4]) { await guide.run(`document.querySelectorAll('.step')[${step}]?.scrollIntoView({ block: 'center' })`); await shot(`4-step-${step + 1}`); }
  await guide.run(`document.getElementById('pdf').click()`); await wait(5000);
  const pdf = readdirSync(saves).find((name) => name.endsWith('.pdf'));
  is(pdf, `the PDF: ${pdf}`);
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
  const shown = `C:\\Guides\\${pdf}`; mkdirSync('C:\\Guides', { recursive: true }); copyFileSync(path.join(saves, pdf), shown);
  spawn(edge, ['--no-first-run', '--new-window', shown], { detached: true, stdio: 'ignore' });
  await wait(9000); await hand('place', 'office printer', ...full); await wait(9000); await shot('5-pdf');
  guide.close(); await quit();
} catch (error) { now.wrong++; say(`WRONG   stopped: ${error.stack}`); await shot('9-stopped'); }
await hand('taskbar', 'on');
say(now.wrong ? `${now.wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(now.wrong ? 1 : 0);
