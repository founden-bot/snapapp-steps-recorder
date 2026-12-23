// The files a guide becomes, for the extension's guide page (guide.js) and the
// recorder on the website (apps/app/src/components/steps): the text of a copy,
// one web page with its pictures inside, and the name a file is saved under.
// steps: [{ text, picture: { blob, width, height } | null }]; foot: { text, url } | null.
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dataUrl = (blob) => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });

export const fileName = (title) => title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'guide';

export function guideText({ title, steps, foot }) {
  return [title, '', ...steps.map((step, index) => `${index + 1}. ${step.text}`), ...(foot ? ['', `${foot.text}: ${foot.url}`] : [])].join('\n');
}

/** The guide as one piece of HTML with its pictures inside, for a copy and for the web page file. */
export async function guideHtml({ title, steps, foot }) {
  const parts = [`<h1>${escape(title)}</h1>`];
  for (const [index, { text, picture }] of steps.entries()) {
    parts.push(`<h3>${index + 1}. ${escape(text)}</h3>`);
    if (picture) parts.push(`<p><img src="${await dataUrl(picture.blob)}" alt="${escape(text)}" width="${Math.round(Math.min(640, picture.width))}" height="${Math.round(Math.min(640, picture.width) * picture.height / picture.width)}"></p>`);
  }
  if (foot) parts.push(`<p><a href="${escape(foot.url)}">${escape(foot.text)}</a></p>`);
  return parts.join('\n');
}

export async function guidePage({ language, ...guide }) {
  return new Blob([`<!doctype html>
<html lang="${escape(language)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(guide.title)}</title>
<style>body{max-width:760px;margin:40px auto;padding:0 20px;color:#18212f;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}h1{font-size:30px;line-height:1.2}h3{margin:36px 0 12px;font-size:18px}img{width:100%;height:auto;border-radius:10px;box-shadow:0 0 0 1px rgba(24,33,47,.12)}p:last-child{margin-top:44px;font-size:13px}a{color:#0075de}</style></head>
<body>
${await guideHtml(guide)}
</body>
</html>`], { type: 'text/html' });
}
