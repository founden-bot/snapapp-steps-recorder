// The pictures every SnapApp app for Windows is built with, all drawn from the brand mark (public/brand/icon.svg): the page's
// icon, the program's own, and the Store package's.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const app = fileURLToPath(new URL('../..', import.meta.url));
const sharp = createRequire(path.join(app, 'package.json'))('sharp');

/** Writes them into the source laid out in `out`, whose page is in `web`. Answers what is wrong, in words. */
export async function pictures(out, web) {
  // The brand mark on white, so it reads on a dark taskbar as on a light one.
  const mark = await readFile(path.join(app, 'public', 'brand', 'icon.svg'), 'utf8');
  const solid = Buffer.from(mark.replace(/(<rect [^>]*?)fill="#0075DE" fill-opacity="0.1"\/>/, '$1fill="#ffffff"/>$1fill="#0075DE" fill-opacity="0.1"/>'));
  if (String(solid) === mark) return ['brand/icon.svg changed shape: its field is not found'];
  const icon = (size) => sharp(solid, { density: 72 * (size / 64) * 4 }).resize(size, size).png().toBuffer();
  await mkdir(path.join(web, 'icons'), { recursive: true });
  await writeFile(path.join(web, 'icons', '32.png'), await icon(64));
  await mkdir(path.join(out, 'assets'), { recursive: true });
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256], drawn = await Promise.all(sizes.map(icon));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  sizes.forEach((size, i) => { const e = 6 + 16 * i; head[e] = head[e + 1] = size % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(drawn[i].length, e + 8); head.writeUInt32LE(at, e + 12); at += drawn[i].length; });
  await writeFile(path.join(out, 'assets', 'icon.ico'), Buffer.concat([head, ...drawn]));
  await writeFile(path.join(out, 'assets', 'icon-256.png'), drawn.at(-1));

  // The Store package's pictures.
  const store = path.join(out, 'store', 'images'); await mkdir(store, { recursive: true });
  for (const [name, w, h, art] of [['StoreLogo', 50, 50, 50], ['Square44x44Logo', 44, 44, 44], ['Square71x71Logo', 71, 71, 40], ['Square150x150Logo', 150, 150, 76], ['Wide310x150Logo', 310, 150, 76], ['Square310x310Logo', 310, 310, 150], ['SplashScreen', 620, 300, 150]])
    for (const scale of [100, 200, 400]) {
      const k = scale / 100;
      await sharp({ create: { width: w * k, height: h * k, channels: 4, background: '#0000' } }).composite([{ input: await icon(art * k) }]).png().toFile(path.join(store, `${name}.scale-${scale}.png`));
    }
  for (const size of [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256]) for (const kind of ['', '_altform-unplated', '_altform-lightunplated']) await writeFile(path.join(store, `Square44x44Logo.targetsize-${size}${kind}.png`), await icon(size));
  return [];
}
