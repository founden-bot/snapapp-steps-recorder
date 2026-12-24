// The pictures of the listings, taken on a real Windows 11 at 1920 x 1080: someone writes down how to set up a printer.
// Nothing is drawn or put together: the clicks are real clicks in Windows' own Settings, and the guide is what the app made.
//   node tests/pictures.mjs <app folder> <hand.exe> <folder for the pictures>
import { spawn } from 'node:child_process';
import path from 'node:path';
import { said, wait, now, say, hand, handRun, find, press, start, quit, page, is } from './pc.mjs';

const shot = async (name) => { await wait(700); await hand('shot', path.join(said, `${name}.png`)); };
const app = 'SnapApp Steps Recorder', settings = '^Settings$';
try {
  say(`        display: ${await hand('display', 1920, 1080)}`);
  await wait(2500);
  spawn('explorer.exe', ['ms-settings:'], { detached: true, stdio: 'ignore' });
  await find(settings, '^Bluetooth & devices$', undefined, 40000);
  await start();
  const guide = await page();
  is(await guide.until(`document.body.dataset.view === 'library'`), 'opens');
  await hand('place', app, 0, 0, 1920, 1032); await shot('1-start');
  await hand('place', settings, 0, 0, 1920, 1032); await wait(900);
  say(`        ${(await hand('tree', settings)).slice(0, 1500)}`);
  await guide.run(`document.getElementById('record').click()`);
  is(await find('', '^Done$', undefined, 9000), 'the bar is there');
  await wait(900);
  is(await press('click', settings, '^Bluetooth & devices$'), 'Bluetooth & devices');
  await wait(1800);
  is(await press('click', settings, '^Printers & scanners'), 'Printers & scanners');
  await wait(1800);
  const add = await find(settings, '^(Add device|Add a printer or scanner)$', 'Button');
  if (add) { await hand('move', add.x, add.y); await shot('2-recording'); }
  is(await press('click', settings, '^(Add device|Add a printer or scanner)$', 'Button'), 'Add device');
  const byHand = await find(settings, '^(Add manually|Add a new device manually)$', undefined, 40000); // it shows once the search for printers has found none
  if (byHand) await hand('click', byHand.x, byHand.y);
  is(byHand, 'Add manually');
  await wait(2500);
  await shot('3-last');
  await hand('keys', '{ESC}'); await wait(700);
  const done = await find('', '^Done$'); await hand('click', done.x, done.y);
  is(await guide.until(`document.body.dataset.view === 'guide'`), 'the guide opens');
  await hand('place', app, 0, 0, 1920, 1032); await wait(900);
  await guide.run(`const title = document.getElementById('title'); title.value = 'Set up the office printer'; title.dispatchEvent(new Event('input')); document.activeElement.blur()`);
  say(`        ${JSON.stringify(await guide.run(`return [...document.querySelectorAll('.step textarea')].map((a) => a.value)`))}`);
  await hand('move', 1900, 700); await wait(900);
  await shot('4-guide');
  for (const step of [1, 2, 3]) { await guide.run(`document.querySelectorAll('.step')[${step}]?.scrollIntoView({ block: 'center' })`); await shot(`5-step-${step + 1}`); }
  await guide.run(`document.getElementById('pdf').click()`); await wait(4000);
  guide.close(); await quit();
} catch (error) { now.wrong++; say(`WRONG   stopped: ${error.stack}`); await shot('9-stopped'); }
say(now.wrong ? `${now.wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(now.wrong ? 1 : 0);
