// The Japanese order system (order-ja.html) opened in Edge as a window of its own, at 150 %, for every test that works in it.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { scratch, wait, say, hand, find } from './pc.mjs';

// The hand reads its orders in the console's own characters, so Japanese goes to it as \uXXXX, which its patterns understand.
export const plain = (text) => text.replace(/[^ -~]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
export const orders = plain('受注管理'), full = [-11, 0, 1942, 1091];
/** One order, click by click: what is pressed, what it is to Windows, and the line the app writes for it. */
export const round = [
  ['受注一覧', 'Button', '「受注一覧」をクリック'], ['新規登録', 'Button', '「新規登録」をクリック'], ['得意先', 'Edit', '「得意先」を入力'],
  ['翌日配送', 'RadioButton', '「翌日配送」にチェックを入れる'], ['確認画面へ', 'Button', '「確認画面へ」をクリック'], ['登録する', 'Button', '「登録する」をクリック'],
];
export async function openOrders() {
  say(`        display: ${await hand('display', 1920, 1080)}, 150 %: ${await hand('scale', 2)}`); await wait(3000);
  // Edge on this English Windows would offer to translate the page, right over it.
  execFileSync('reg', ['add', 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge', '/v', 'TranslateEnabled', '/t', 'REG_DWORD', '/d', '0', '/f']);
  const edge = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
  spawn(edge, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(scratch, 'edge')}`, `--app=file:///${path.resolve('tests/order-ja.html').replaceAll('\\', '/')}`], { detached: true, stdio: 'ignore' });
  await find(orders, plain('受注一覧'), undefined, 40000);
}
