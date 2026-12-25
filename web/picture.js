// One step's picture as everyone sees it: the part of the page around the
// click, with what was clicked framed (or a ring on the click, where nothing
// of a sensible size was) and the covered details painted over. The
// guide page and every file are made from this, so a covered detail is never
// inside anything that leaves the browser. A step with `only` shows nothing but
// its spot: the rest of the picture is a haze.
const BLUE = '#0075de';

/** The frame around the button, link or field that was clicked, or null where a ring says it better: nothing was named,
 *  it is out of view, or it is so large that a frame around it points nowhere. */
function frameOf(step) {
  const { box } = step;
  if (!box || step.x === null || step.y === null) return null;
  const wide = Math.max(box.w + 10, 30), high = Math.max(box.h + 10, 30);
  const left = Math.max(3, box.x + box.w / 2 - wide / 2), top = Math.max(3, box.y + box.h / 2 - high / 2);
  const w = Math.min(step.w - 3, box.x + box.w / 2 + wide / 2) - left, h = Math.min(step.h - 3, box.y + box.h / 2 + high / 2) - top;
  if (w < 16 || h < 16 || w > step.w * 0.86 || h > step.h * 0.35) return null;
  return { x: left, y: top, w, h };
}

/**
 * What a drag over a picture covers, in the step's own pixels: at least a whole line of text, so a drag along a line hides
 * it instead of striking it through. Null while it is still a press. The rule is `covering` of ../../annotate/src/shapes.ts,
 * written out here because the extension is made without a bundler.
 */
export function coverOf(from, to, step) {
  if (Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) < 4) return null;
  const line = Math.max(18, Math.max(step.w, step.h) / 50), w = Math.max(line, Math.abs(to.x - from.x)), h = Math.max(line, Math.abs(to.y - from.y));
  const x = Math.max(0, (from.x + to.x - w) / 2), y = Math.max(0, (from.y + to.y - h) / 2);
  return { x, y, w: Math.min(step.w, (from.x + to.x + w) / 2) - x, h: Math.min(step.h, (from.y + to.y + h) / 2) - y };
}

/** The part of the page a step shows, in the page's own pixels. */
export function viewOf(step) {
  const whole = { x: 0, y: 0, w: step.w, h: step.h };
  if (step.whole || step.x === null || step.y === null) return whole;
  const frame = frameOf(step);
  // With `near`, for large print: close enough that the page's own letters are read easily on paper. A map beside it
  // (drawMap) then says where on the screen this is.
  const w = Math.min(step.w, Math.max(step.near ? 480 : 640, step.w * (step.near ? 0.36 : 0.55), frame ? frame.w * 1.12 : 0));
  const h = Math.min(step.h, w * (step.near ? 0.8 : 0.62));
  if (w >= step.w * 0.94) return whole;
  const clamp = (value, max) => Math.max(0, Math.min(value, max));
  const [x, y] = frame ? [frame.x + frame.w / 2, frame.y + frame.h / 2] : [step.x, step.y];
  return { x: clamp(x - w / 2, step.w - w), y: clamp(y - h / 2, step.h - h), w, h };
}

const HAZE = 32; // a point of the haze is this many of the page's own pixels across: two lines of text, or an eye
/** Paints a part of the page so that only its colours and shapes are left. Every point of it is the average of a square
 *  that is larger than a letter, so what stood there cannot be read back from the file. */
function haze(pen, source, density, view) {
  let w = Math.max(1, Math.round(view.w)), h = Math.max(1, Math.round(view.h));
  let small = document.createElement('canvas');
  small.width = w; small.height = h;
  small.getContext('2d').drawImage(source, view.x * density, view.y * density, view.w * density, view.h * density, 0, 0, w, h);
  // Halved at a time, so that each point holds everything under it, in every browser.
  for (const to = Math.max(1, Math.round(view.w / HAZE)); w > to;) {
    const next = document.createElement('canvas'), nw = Math.max(to, Math.round(w / 2)), nh = Math.max(1, Math.round((h * nw) / w));
    next.width = nw; next.height = nh;
    next.getContext('2d').drawImage(small, 0, 0, w, h, 0, 0, nw, nh);
    [small, w, h] = [next, nw, nh];
  }
  pen.drawImage(small, 0, 0, w, h, view.x, view.y, view.w, view.h);
  pen.fillStyle = 'rgba(255, 255, 255, 0.22)';
  pen.fillRect(view.x, view.y, view.w, view.h);
}

const jpeg = async (canvas) => ({ blob: await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9)), width: canvas.width, height: canvas.height });

/** The whole page as a small map with the spot on it, for a step whose picture is a close-up. It is always hazy: its
 *  maker only ever saw the close-up, so nothing outside that may be readable here. Null where the picture shows it all. */
export async function drawMap(step, maxWidth = 640) {
  if (!step.image || step.x === null || step.y === null || viewOf(step).w >= step.w) return null;
  const source = await createImageBitmap(step.image), scale = maxWidth / step.w;
  const canvas = document.createElement('canvas');
  canvas.width = maxWidth;
  canvas.height = Math.round(step.h * scale);
  const pen = canvas.getContext('2d'), frame = frameOf(step);
  pen.scale(scale, scale);
  haze(pen, source, source.width / step.w, { x: 0, y: 0, w: step.w, h: step.h });
  source.close();
  const [x, y] = frame ? [frame.x + frame.w / 2, frame.y + frame.h / 2] : [step.x, step.y];
  for (const [size, colour] of [[30, '#ffffff'], [23, BLUE]]) {
    pen.beginPath();
    pen.arc(x, y, size / scale / 2.2, 0, Math.PI * 2);
    pen.fillStyle = colour;
    pen.fill();
  }
  return jpeg(canvas);
}

/** The picture as a JPEG: { blob, width, height }, or null for a step the browser allowed no picture of. */
export async function drawStep(step, maxWidth = 1600) {
  if (!step.image) return null;
  const source = await createImageBitmap(step.image);
  const density = source.width / step.w;
  const view = viewOf(step);
  const scale = Math.min(density, maxWidth / view.w);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(view.w * scale);
  canvas.height = Math.round(view.h * scale);
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, view.x * density, view.y * density, view.w * density, view.h * density, 0, 0, canvas.width, canvas.height);
  pen.scale(scale, scale);
  pen.translate(-view.x, -view.y);
  if (step.only && step.x !== null && step.y !== null) {
    // Only the spot stays readable, with a little of what is right beside it.
    const frame = frameOf(step), clear = frame ? { x: frame.x - 10, y: frame.y - 8, w: frame.w + 20, h: frame.h + 16 } : { x: step.x - 60, y: step.y - 34, w: 120, h: 68 };
    haze(pen, source, density, view);
    pen.save();
    pen.beginPath();
    pen.roundRect(clear.x, clear.y, clear.w, clear.h, 12);
    pen.clip();
    pen.drawImage(source, view.x * density, view.y * density, view.w * density, view.h * density, view.x, view.y, view.w, view.h);
    pen.restore();
  }
  source.close();
  pen.fillStyle = '#111827';
  for (const cover of step.covers) pen.fillRect(cover.x, cover.y, cover.w, cover.h);
  if (step.x !== null && step.y !== null) {
    const size = view.w / 640; // the mark keeps its weight in the finished picture, close up or whole
    const frame = frameOf(step);
    pen.beginPath();
    if (frame) pen.roundRect(frame.x, frame.y, frame.w, frame.h, Math.min(8, frame.h / 2));
    else {
      pen.arc(step.x, step.y, 20 * size, 0, Math.PI * 2);
      pen.fillStyle = 'rgba(0, 117, 222, 0.16)';
      pen.fill();
    }
    pen.lineWidth = 6 * size;
    pen.strokeStyle = '#ffffff';
    pen.stroke();
    pen.lineWidth = 3.5 * size;
    pen.strokeStyle = BLUE;
    pen.stroke();
  }
  return jpeg(canvas);
}
