// The pictures of the Japanese pages: a tester goes through one test case of an order system (order-ja.html) while the app,
// in Japanese, writes it down. Real clicks and real typing on a real Windows 11; the guide is what the app made.
//   node tests/pictures-ja.mjs <app folder> <hand.exe> <folder for the pictures>
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
process.env.SNAPAPP_STEPS_LANGUAGE = 'ja-JP';
const { said, saves, scratch, wait, now, say, hand, handRun, find, press, start, quit, page, is } = await import('./pc.mjs');

const shot = async (name) => { await wait(900); await hand('shot', path.join(said, `${name}.png`)); };
// The hand reads its orders in the console's own characters, so Japanese goes to it as \uXXXX, which its patterns understand.
const plain = (text) => text.replace(/[^ -~]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const app = 'SnapApp Steps Recorder', orders = plain('受注管理'), full = [-11, 0, 1942, 1091];
const click = async (name, type) => { is(await press('click', orders, `^${plain(name)}$`, type), name); await wait(1300); };
try {
  say(`        display: ${await hand('display', 1920, 1080)}, 150 %: ${await hand('scale', 2)}`); await wait(3000);
  // Edge on this English Windows would offer to translate the page, right over it.
  execFileSync('reg', ['add', 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge', '/v', 'TranslateEnabled', '/t', 'REG_DWORD', '/d', '0', '/f']);
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
  spawn(edge, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(scratch, 'edge')}`, `--app=file:///${path.resolve('tests/order-ja.html').replaceAll('\\', '/')}`], { detached: true, stdio: 'ignore' });
  await find(orders, plain('受注一覧'), undefined, 40000);
  await start(); const guide = await page();
  is(await guide.until(`document.body.dataset.view === 'library'`), 'opens');
  is(await guide.run(`return document.documentElement.lang`) === 'ja', 'in Japanese');
  await hand('taskbar', 'off'); await wait(800);
  await hand('place', app, ...full); await hand('move', 1900, 700); await shot('1-start');
  // The test machine's own console would come to the front as the app steps aside.
  execFileSync('powershell.exe', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).MinimizeAll()']); await wait(1200);
  await hand('place', orders, ...full); await wait(700); await hand('keys', '{ESC}'); await wait(700); // the start menu can come up as the taskbar goes
  await guide.run(`document.getElementById('record').click()`);
  is(await find('', `^${plain('完了')}$`, undefined, 9000), 'the bar is there'); await wait(900);
  await click('受注一覧', 'Button');
  await click('新規登録', 'Button');
  await click('得意先', 'Edit'); await hand('keys', plain('さくら商事')); await wait(500);
  await click('数量', 'Edit'); await hand('keys', '10'); await wait(500);
  await click('翌日配送', 'RadioButton'); await shot('2-recording');
  await click('確認画面へ', 'Button');
  await click('登録する', 'Button');
  is(await find(orders, plain('で登録しました'), undefined, 9000), 'the order is there');
  await click('受注一覧', 'Button'); // the picture of a step is from just before its click: this one shows the result
  const done = await find('', `^${plain('完了')}$`); await hand('click', done.x, done.y);
  is(await guide.until(`document.body.dataset.view === 'guide'`), 'the guide opens');
  await hand('place', app, ...full); await wait(900);
  say(`        ${JSON.stringify(await guide.run(`return [...document.querySelectorAll('.step textarea')].map((a) => a.value)`))}`);
  await guide.run(`const title = document.getElementById('title'); title.value = 'TC-012 受注の新規登録（翌日配送）'; title.dispatchEvent(new Event('input'));
    const lines = [...document.querySelectorAll('.step textarea')], last = lines.at(-1); last.value = '結果：受注番号 J-1042 が採番され、一覧の先頭に表示された。合格'; last.dispatchEvent(new Event('input')); document.activeElement.blur()`);
  await hand('move', 1900, 700); await wait(1500); await shot('3-guide');
  for (const step of [1, 2, 3, 4, 5, 6, 7]) { await guide.run(`document.querySelectorAll('.step')[${step}]?.scrollIntoView({ block: 'center' })`); await shot(`4-step-${step + 1}`); }
  await guide.run(`document.getElementById('pdf').click()`); await wait(6000);
  await guide.run(`document.getElementById('word').click()`); await wait(6000);
  for (const [end, name] of [['.pdf', 'evidence.pdf'], ['.docx', 'evidence.docx']]) { const made = readdirSync(saves).find((one) => one.endsWith(end)); is(made, name); if (made) copyFileSync(path.join(saves, made), path.join(said, name)); }
  guide.close(); await quit();
} catch (error) { now.wrong++; say(`WRONG   stopped: ${error.stack}`); await shot('9-stopped'); }
await hand('taskbar', 'on');
say(now.wrong ? `${now.wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(now.wrong ? 1 : 0);
