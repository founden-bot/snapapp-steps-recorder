// One step's picture as everyone sees it: the part of the page around the
// click, with what was clicked framed (or a ring on the click, where nothing
// of a sensible size was) and the covered details painted over. The
// guide page and every file are made from this, so a covered detail is never
// inside anything that leaves the browser.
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

/** The part of the page a step shows, in the page's own pixels. */
export function viewOf(step) {
  const whole = { x: 0, y: 0, w: step.w, h: step.h };
  if (step.whole || step.x === null || step.y === null) return whole;
  const frame = frameOf(step);
  const w = Math.min(step.w, Math.max(640, step.w * 0.55, frame ? frame.w * 1.12 : 0));
  const h = Math.min(step.h, w * 0.62);
  if (w >= step.w * 0.94) return whole;
  const clamp = (value, max) => Math.max(0, Math.min(value, max));
  const [x, y] = frame ? [frame.x + frame.w / 2, frame.y + frame.h / 2] : [step.x, step.y];
  return { x: clamp(x - w / 2, step.w - w), y: clamp(y - h / 2, step.h - h), w, h };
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
  source.close();
  pen.scale(scale, scale);
  pen.translate(-view.x, -view.y);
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
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  return { blob, width: canvas.width, height: canvas.height };
}
