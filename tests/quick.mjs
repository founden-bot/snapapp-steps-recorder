// Clicks with no pause at all: the pointer jumps to a button and presses it at once, as someone who knows the program does.
// Edge and Chrome answer the first question about a spot with a guess, so these are the clicks whose names can be wrong.
//   node tests/quick.mjs <app folder> <hand.exe> <folder for what came of it>
import { execFileSync } from 'node:child_process';
process.env.SNAPAPP_STEPS_LANGUAGE = 'ja-JP';
const { wait, now, say, hand, handRun, find, press, start, quit, page, is } = await import('./pc.mjs');
const { plain, orders, full, round, openOrders } = await import('./orders.mjs');
try {
  await openOrders(); await start(); const guide = await page();
  is(await guide.until(`document.body.dataset.view === 'library'`), 'opens');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).MinimizeAll()']); await wait(1200);
  await hand('place', orders, ...full); await wait(1200);
  await guide.run(`document.getElementById('record').click()`);
  is(await find('', `^${plain('完了')}$`, undefined, 9000), 'the bar is there'); await wait(900);
  const clicks = [...round, ...round, ...round, ...round];
  for (const [name, type] of clicks) { is(await press('dash', orders, `^${plain(name)}$`, type), `clicked ${name}`); await hand('move', 1500, 900); }
  const done = await find('', `^${plain('完了')}$`); await hand('click', done.x, done.y);
  is(await guide.until(`document.body.dataset.view === 'guide'`), 'the guide opens');
  const lines = await guide.run(`return [...document.querySelectorAll('.step textarea')].map((a) => a.value)`);
  is(lines.length === clicks.length, `${lines.length} steps for ${clicks.length} clicks`);
  clicks.forEach(([, , line], i) => is(lines[i]?.endsWith(line), `step ${i + 1}: ${lines[i]}${lines[i]?.endsWith(line) ? '' : ` instead of ${line}`}`));
  guide.close(); await quit();
} catch (error) { now.wrong++; say(`WRONG   stopped: ${error.stack}`); }
say(now.wrong ? `${now.wrong} WRONG` : 'ALL RIGHT');
handRun.kill();
process.exit(now.wrong ? 1 : 0);
