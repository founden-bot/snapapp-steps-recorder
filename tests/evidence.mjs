// Tries examples/evidence.ps1 as a reader of the article runs it: real clicks in order-ja.html while Windows PowerShell 5.1 writes
// them down, then its list and pictures are read back.
//   node tests/evidence.mjs <app folder> <hand.exe> <folder for what came of it>
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { said, scratch, wait, now, say, is, hand, handRun, find, press } from './pc.mjs';

const plain = (text) => text.replace(/[^ -~]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const orders = plain('受注管理'), full = [-11, 0, 1942, 1091], out = path.join(said, 'TC-012');
try {
  say(`        display: ${await hand('display', 1920, 1080)}, 150 %: ${await hand('scale', 2)}`); await wait(3000);
  execFileSync('reg', ['add', 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge', '/v', 'TranslateEnabled', '/t', 'REG_DWORD', '/d', '0', '/f']);
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
  spawn(edge, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(scratch, 'edge')}`, `--app=file:///${path.resolve('tests/order-ja.html').replaceAll('\\', '/')}`], { detached: true, stdio: 'ignore' });
  await find(orders, plain('受注一覧'), undefined, 40000);
  let told = '';
  const script = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('examples/evidence.ps1'), '-Out', out], { stdio: ['ignore', 'pipe', 'pipe'] });
  script.stdout.on('data', (part) => told += part); script.stderr.on('data', (part) => told += part);
  for (let i = 0; i < 60 && !told.includes(path.basename(out)); i++) await wait(500);
  await hand('place', orders, ...full); await wait(1500);
  const round = [['受注一覧', 'Button'], ['新規登録', 'Button'], ['得意先', 'Edit'], ['翌日配送', 'RadioButton'], ['確認画面へ', 'Button'], ['登録する', 'Button']], clicks = [...round, ...round, ...round];
  for (const [name, type] of clicks) { is(await press('click', orders, `^${plain(name)}$`, type), `clicked ${name}`); await wait(1200); }
  await wait(1000); script.kill();
  const list = readFileSync(path.join(out, 'steps.csv'), 'utf8');
  say(list);
  is(list.charCodeAt(0) === 0xfeff, 'the list opens in Excel with its Japanese whole (BOM)');
  const rows = list.trim().split(/\r?\n/).slice(1);
  is(rows.length === clicks.length, `${rows.length} rows for ${clicks.length} clicks`);
  clicks.forEach(([name], i) => is(rows[i]?.includes(`"${name}"`), `row ${i + 1} names ${name}`));
  is(readdirSync(out).filter((one) => one.endsWith('.png')).length === clicks.length, 'a picture for every click');
  if (now.wrong) say(told);
} catch (error) { now.wrong++; say(`WRONG   stopped: ${error.stack}`); }
say(now.wrong ? `${now.wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(now.wrong ? 1 : 0);
