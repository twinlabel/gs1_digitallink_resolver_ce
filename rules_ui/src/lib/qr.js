// QR code styling rules and geometry (pure, no browser APIs). Mirrors rules_service/src/qr.py, which stays the
// authority for stored guidelines. The GS1 points enforced here are the practical ones: dark code on a light
// background with strong contrast, a quiet zone of at least 4 modules, and error correction M or higher.
// Always check a printed code with a scanner or barcode verifier before production.
export const DEFAULT_STYLE = {
  dots: 'rounded', cornersSquare: 'extra-rounded', cornersDot: 'dot', fg: '#0B0B2E', bg: '#FFFFFF',
  ec: 'M', frame: 'circle', frameColor: '#0000B5', frameWidth: 2, pattern: false,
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
// circle must enclose the whole quiet-zone square so the corners of the quiet zone stay empty. With the pattern
// on, extra room is left between the quiet zone and the circle for decorative modules.
export function frameGeometry(count, frame, { width = 2, pattern = false } = {}) {
  const quiet = QUIET_MODULES;
  const side = count + 2 * quiet;
  if (frame !== 'circle') return { size: side, codeOffset: quiet, circle: null };
  const ring = Math.min(8, Math.max(1, width));
  const pad = pattern ? Math.max(4, Math.round(count * 0.18)) : 0;
  const r = (side * Math.SQRT2) / 2 + pad;
  const size = 2 * (r + ring);
  return { size, codeOffset: (size - count) / 2, circle: { cx: size / 2, cy: size / 2, r: r + ring / 2, ring }, pad };
}

// Same shape as the code's dots, so the decoration reads as part of the design.
function cellShape(dots, x, y, fill) {
  const c = `fill="${fill}"`;
  if (dots === 'dots') return `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.42" ${c}/>`;
  const rx = { square: 0, classy: 0.15, 'classy-rounded': 0.3, rounded: 0.3, 'extra-rounded': 0.5 }[dots] ?? 0.3;
  return `<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="${rx}" ${c}/>`;
}

// Fixed pseudo-random fill (about 55%) so the same code always gets the same decoration.
const keep = (i, j) => { let h = (i * 374761393 + j * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) % 100) < 55; };

// Modules between the quiet zone and the inside edge of the circle.
export function patternCells(count, g) {
  const quiet = QUIET_MODULES;
  const innerR = g.circle.r - g.circle.ring / 2 - 0.3;
  const cells = [];
  const span = Math.ceil(g.size);
  for (let i = -span; i < span + count; i += 1) {
    for (let j = -span; j < span + count; j += 1) {
      const outsideX = i + 1 <= -quiet || i >= count + quiet;
      const outsideY = j + 1 <= -quiet || j >= count + quiet;
      if (!outsideX && !outsideY) continue;
      const x = g.codeOffset + i; const y = g.codeOffset + j;
      const fx = Math.max(Math.abs(x - g.circle.cx), Math.abs(x + 1 - g.circle.cx));
      const fy = Math.max(Math.abs(y - g.circle.cy), Math.abs(y + 1 - g.circle.cy));
      if (Math.hypot(fx, fy) <= innerR && keep(i, j)) cells.push([x, y]);
    }
  }
  return cells;
}

// Wraps the SVG drawn by qr-code-styling (code only, no margin) in the quiet zone and optional circle.
export function composeSvg(innerSvg, count, style) {
  const s = { ...DEFAULT_STYLE, ...style };
  const g = frameGeometry(count, s.frame, { width: Number(s.frameWidth), pattern: s.pattern });
  const inner = innerSvg.replace(/<\?xml[^>]*\?>/, '').replace(/<svg\b([^>]*)>/, (m, attrs) => {
    const kept = attrs.replace(/\s(width|height|x|y)="[^"]*"/g, '');
    return `<svg${kept} x="${g.codeOffset}" y="${g.codeOffset}" width="${count}" height="${count}">`;
  });
  const back = g.circle
    ? `<circle cx="${g.circle.cx}" cy="${g.circle.cy}" r="${g.circle.r}" fill="${s.bg}" stroke="${s.frameColor}" stroke-width="${g.circle.ring}"/>`
    : `<rect width="${g.size}" height="${g.size}" fill="${s.bg}"/>`;
  const deco = g.circle && s.pattern
    ? `<g>${patternCells(count, g).map(([x, y]) => cellShape(s.dots, x, y, s.frameColor)).join('')}</g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.size} ${g.size}" width="${g.size * 10}" height="${g.size * 10}">${back}${deco}${inner}</svg>`;
}

// Printed width of one module, for the "too small to scan" hint.
export function moduleMm(sizeMm, count, frame, opts) {
  const g = frameGeometry(count, frame, opts);
  return sizeMm / g.size;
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
