import QRCodeStyling from 'qr-code-styling';
import { jsPDF } from 'jspdf';
import { DEFAULT_STYLE, composeSvg } from './qr.js';

// Draws the code with qr-code-styling and wraps it in the quiet zone / circle. Returns the final SVG text
// and the number of modules per side (needed for print-size hints).
export async function renderQr(data, style) {
  const s = { ...DEFAULT_STYLE, ...style };
  const qr = new QRCodeStyling({
    type: 'svg', width: 300, height: 300, margin: 0, data,
    qrOptions: { errorCorrectionLevel: s.ec },
    dotsOptions: { type: s.dots, color: s.fg },
    cornersSquareOptions: { type: s.cornersSquare, color: s.fg },
    cornersDotOptions: { type: s.cornersDot, color: s.fg },
    backgroundOptions: { color: s.bg },
  });
  const count = qr._qr?.getModuleCount?.() ?? 29; // internal, but stable; 29 modules fits a typical Digital Link
  const inner = await (await qr.getRawData('svg')).text();
  return { svg: composeSvg(inner, count, s), count };
}

export const svgDataUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function svgToPng(svg, px = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = px; c.height = px;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, px, px);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not draw the QR code'));
    img.src = svgDataUri(svg);
  });
}

export function download(href, name) {
  const a = document.createElement('a');
  a.href = href; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}

export const downloadSvg = (svg, name) => {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  download(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Printable A4 sheet: one label per item (code + name + GTIN), `sizeMm` wide, as many per page as fit.
export function makePdf(items, sizeMm, fileName) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const margin = 12; const gap = 6; const caption = 9;
  const cols = Math.max(1, Math.floor((210 - 2 * margin + gap) / (sizeMm + gap)));
  const cell = sizeMm + gap;
  const rowH = sizeMm + caption + gap;
  const rows = Math.max(1, Math.floor((297 - 2 * margin + gap) / rowH));
  items.forEach((it, i) => {
    const n = i % (cols * rows);
    if (i > 0 && n === 0) pdf.addPage();
    const x = margin + (n % cols) * cell;
    const y = margin + Math.floor(n / cols) * rowH;
    pdf.addImage(it.png, 'PNG', x, y, sizeMm, sizeMm);
    pdf.setFontSize(7).setTextColor(11, 11, 46);
    pdf.text(pdf.splitTextToSize(it.title || '', sizeMm).slice(0, 1), x + sizeMm / 2, y + sizeMm + 3.5, { align: 'center' });
    pdf.setFontSize(6.5).setTextColor(90, 95, 122);
    pdf.text(it.caption || '', x + sizeMm / 2, y + sizeMm + 7, { align: 'center' });
  });
  pdf.save(fileName);
}
