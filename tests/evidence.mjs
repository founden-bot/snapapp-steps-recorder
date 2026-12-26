// Tries examples/evidence.ps1 as a reader of the article runs it: real clicks in order-ja.html while Windows PowerShell 5.1 writes
// them down, then its list and pictures are read back.
//   node tests/evidence.mjs <app folder> <hand.exe> <folder for what came of it>
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { said, wait, now, say, is, hand, handRun, press } from './pc.mjs';
import { plain, orders, full, round, openOrders } from './orders.mjs';

const out = path.join(said, 'TC-012');
try {
  await openOrders();
  let told = '';
  const script = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('examples/evidence.ps1'), '-Out', out], { stdio: ['ignore', 'pipe', 'pipe'] });
  script.stdout.on('data', (part) => told += part); script.stderr.on('data', (part) => told += part);
  for (let i = 0; i < 60 && !told.includes(path.basename(out)); i++) await wait(500);
  await hand('place', orders, ...full); await wait(1500);
  const clicks = [...round, ...round, ...round];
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
