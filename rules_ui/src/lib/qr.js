// QR code styling rules and geometry (pure, no browser APIs). Mirrors rules_service/src/qr.py, which stays the
// authority for stored guidelines. The GS1 points enforced here are the practical ones: dark code on a light
// background with strong contrast, a quiet zone of at least 4 modules, and error correction M or higher.
// Always check a printed code with a scanner or barcode verifier before production.
export const DEFAULT_STYLE = {
  dots: 'rounded', cornersSquare: 'extra-rounded', cornersDot: 'dot', fg: '#0B0B2E', bg: '#FFFFFF',
  ec: 'M', frame: 'circle', frameColor: '#0000B5',
};

export const OPTIONS = {
  dots: [['rounded', 'Rounded'], ['dots', 'Dots'], ['extra-rounded', 'Extra rounded'], ['classy-rounded', 'Classy rounded'], ['classy', 'Classy'], ['square', 'Square']],
  cornersSquare: [['extra-rounded', 'Rounded'], ['dot', 'Circle'], ['square', 'Square']],
  cornersDot: [['dot', 'Circle'], ['square', 'Square']],
  ec: [['M', 'M, standard'], ['Q', 'Q, more robust'], ['H', 'H, most robust']],
  frame: [['circle', 'Circle'], ['none', 'None']],
};

export const MIN_CONTRAST = 4.5;
export const QUIET_MODULES = 4;
export const MIN_MODULE_MM = 0.4;

const HEX = /^#[0-9a-fA-F]{6}$/;

function luminance(hex) {
  const ch = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(fg, bg) {
  const a = luminance(fg); const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Problems that make a style unusable (error) or worth a second look (warning).
export function styleProblems(style) {
  const s = { ...DEFAULT_STYLE, ...style };
  const out = [];
  if (!HEX.test(s.fg) || !HEX.test(s.bg) || !HEX.test(s.frameColor)) return [{ level: 'error', text: 'Colours must look like #0B0B2E.' }];
  if (luminance(s.fg) >= luminance(s.bg)) out.push({ level: 'error', text: 'GS1 codes must be dark on a light background. Light-on-dark may not scan.' });
  else if (contrast(s.fg, s.bg) < MIN_CONTRAST) out.push({ level: 'error', text: `Contrast is too low (${contrast(s.fg, s.bg).toFixed(1)}:1, needs ${MIN_CONTRAST}:1).` });
  if (s.dots === 'dots' && s.ec === 'M') out.push({ level: 'warning', text: 'Round single dots scan less reliably. Consider error correction Q.' });
  return out;
}
export const hasError = (problems) => problems.some((p) => p.level === 'error');

// Geometry in module units. The code is surrounded by a quiet zone of background colour; with a circle, the
// circle must enclose the whole quiet-zone square so the corners of the quiet zone stay empty.
export function frameGeometry(count, frame) {
  const quiet = QUIET_MODULES;
  const side = count + 2 * quiet;
  if (frame !== 'circle') return { size: side, codeOffset: quiet, circle: null };
  const ring = Math.max(2, Math.round(count * 0.08));
  const r = (side * Math.SQRT2) / 2;
  const size = 2 * (r + ring);
  return { size, codeOffset: (size - count) / 2, circle: { cx: size / 2, cy: size / 2, r: r + ring / 2, ring } };
}

// Wraps the SVG drawn by qr-code-styling (code only, no margin) in the quiet zone and optional circle.
export function composeSvg(innerSvg, count, style) {
  const s = { ...DEFAULT_STYLE, ...style };
  const g = frameGeometry(count, s.frame);
  const inner = innerSvg.replace(/<\?xml[^>]*\?>/, '').replace(/<svg\b([^>]*)>/, (m, attrs) => {
    const kept = attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '');
    return `<svg${kept} x="${g.codeOffset}" y="${g.codeOffset}" width="${count}" height="${count}">`;
  });
  const back = g.circle
    ? `<circle cx="${g.circle.cx}" cy="${g.circle.cy}" r="${g.circle.r}" fill="${s.bg}" stroke="${s.frameColor}" stroke-width="${g.circle.ring}"/>`
    : `<rect width="${g.size}" height="${g.size}" fill="${s.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.size} ${g.size}" width="${g.size * 10}" height="${g.size * 10}">${back}${inner}</svg>`;
}

// Printed width of one module, for the "too small to scan" hint.
export function moduleMm(sizeMm, count, frame) {
  const g = frameGeometry(count, frame);
  return (sizeMm * 1) / g.size;
}

// Corporate guideline wins when enforced; otherwise the brand's, then the corporate default.
export function guidelineFor(tenantSettings, brandSettings) {
  const corp = tenantSettings?.qr;
  const brand = brandSettings?.qr;
  if (corp?.enforce) return { style: corp.style, source: 'corporate', locked: true };
  if (brand?.style) return { style: brand.style, source: 'brand', locked: false };
  if (corp?.style) return { style: corp.style, source: 'corporate', locked: false };
  return null;
}

export const safeFileName = (s) => String(s).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'qr';
