// A guide as a Word document: a title, then every numbered step with its
// picture. A .docx is a ZIP of a few XML files, written here by hand so the
// extension carries no library and asks no server.
const encoder = new TextEncoder();
const xml = (text) => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A ZIP with its files stored as they are (JPEGs do not shrink further). */
function zip(files) {
  const parts = [], directory = [];
  let offset = 0;
  for (const [name, bytes] of files) {
    const path = encoder.encode(name), crc = crc32(bytes);
    const header = (signature, length) => { const view = new DataView(new ArrayBuffer(length)); view.setUint32(0, signature, true); return view; };
    const common = (view, at) => {
      view.setUint16(at, 20, true); // version needed
      view.setUint16(at + 2, 0x0800, true); // names in UTF-8
      view.setUint16(at + 8, 0x5c21, true); // a fixed date in 2026: the format needs one
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, bytes.length, true);
      view.setUint32(at + 18, bytes.length, true);
      view.setUint16(at + 22, path.length, true);
    };
    const local = header(0x04034b50, 30);
    common(local, 4);
    parts.push(local, path, bytes);
    const entry = header(0x02014b50, 46);
    entry.setUint16(4, 20, true);
    common(entry, 6);
    entry.setUint32(42, offset, true);
    directory.push(entry, path);
    offset += 30 + path.length + bytes.length;
  }
  const size = directory.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WIDTH = 5943600; // 6.5 inches of page between the margins, in the format's own unit
const TALL = 3383280; // 3.7 inches, so two steps fit on a page

function drawing(id, relation, picture, words) {
  const scale = Math.min(WIDTH / picture.width, TALL / picture.height);
  const size = `cx="${Math.round(picture.width * scale)}" cy="${Math.round(picture.height * scale)}"`;
  return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${id}" name="Step ${id}" descr="${xml(words)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="step-${id}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relation}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="9525"><a:solidFill><a:srgbClr val="D5DAE1"/></a:solidFill></a:ln></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
}

/** steps: [{ text, picture: { blob, width, height } | null }]; foot: { text, url } | null. */
export async function wordDocument({ title, steps, foot }) {
  const relations = [`<Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/>`], media = [], body = [];
  body.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${xml(title)}</w:t></w:r></w:p>`);
  for (const [index, step] of steps.entries()) {
    const number = index + 1;
    body.push(`<w:p><w:pPr><w:pStyle w:val="Step"/>${step.picture ? '<w:keepNext/>' : ''}</w:pPr><w:r><w:rPr><w:color w:val="0075DE"/></w:rPr><w:t xml:space="preserve">${number}.  </w:t></w:r><w:r><w:t xml:space="preserve">${xml(step.text)}</w:t></w:r></w:p>`);
    if (!step.picture) continue;
    const relation = `rId${number + 1}`;
    relations.push(`<Relationship Id="${relation}" Type="${REL}/image" Target="media/step-${number}.jpg"/>`);
    media.push([`word/media/step-${number}.jpg`, new Uint8Array(await step.picture.blob.arrayBuffer())]);
    body.push(`<w:p><w:r>${drawing(number, relation, step.picture, step.text)}</w:r></w:p>`);
  }
  if (foot) {
    relations.push(`<Relationship Id="rIdFoot" Type="${REL}/hyperlink" Target="${xml(foot.url)}" TargetMode="External"/>`);
    body.push(`<w:p><w:pPr><w:pStyle w:val="Foot"/></w:pPr><w:hyperlink r:id="rIdFoot"><w:r><w:t xml:space="preserve">${xml(foot.text)}</w:t></w:r></w:hyperlink></w:p>`);
  }
  const style = (id, name, run, paragraph) => `<w:style w:type="paragraph" w:customStyle="${id === 'Title' ? 0 : 1}" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${paragraph}</w:pPr><w:rPr>${run}</w:rPr></w:style>`;
  const files = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/document.xml', `${HEAD}<w:document ${NS}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ['word/styles.xml', `${HEAD}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI" w:eastAsia="Segoe UI"/><w:color w:val="18212F"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${style('Title', 'Title', '<w:b/><w:sz w:val="40"/><w:szCs w:val="40"/>', '<w:spacing w:after="320"/>')}${style('Step', 'Step', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>', '<w:spacing w:before="280" w:after="120"/>')}${style('Foot', 'Foot', '<w:color w:val="5B6575"/><w:sz w:val="18"/><w:szCs w:val="18"/>', '<w:spacing w:before="360"/>')}</w:styles>`],
    ['word/_rels/document.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations.join('')}</Relationships>`],
  ];
  return zip([...files.map(([name, text]) => [name, encoder.encode(text)]), ...media]);
}
