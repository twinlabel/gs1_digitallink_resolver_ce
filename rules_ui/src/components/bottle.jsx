import React from 'react';

// Stylised bottle illustration, drawn in SVG so the demo needs no brand artwork.
// Extension point: swap for a real packshot <img> once product images are available.
const BODY = {
  tall: 'M40 8h20v34c0 10 14 16 14 34v104a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8V76c0-18 14-24 14-34z',
  round: 'M42 8h16v36c0 8 20 14 20 40v96c0 10-8 12-12 12H34c-4 0-12-2-12-12V84c0-26 20-32 20-40z',
  square: 'M40 8h20v30c0 8 22 10 22 30v114a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V68c0-20 22-22 22-30z',
  champagne: 'M42 6h16v54c0 22 18 34 18 62v66a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8v-66c0-28 18-40 18-62z',
};
const LABEL_Y = { tall: 112, round: 112, square: 108, champagne: 128 };

export function Bottle({ product, className }) {
  const { shape, glass, label, cap, ink, brand } = product;
  const y = LABEL_Y[shape];
  const short = brand.length > 11 ? `${brand.slice(0, 10)}…` : brand;
  return (
    <svg viewBox="0 0 100 200" className={className} role="img" aria-label={`${brand} bottle (illustration)`}>
      <ellipse cx="50" cy="196" rx="34" ry="3" fill="#0b0b2e" opacity=".12" />
      <path d={BODY[shape]} fill={glass} stroke="#0b0b2e" strokeOpacity=".25" strokeWidth="1.2" />
      <path d="M32 90v96" stroke="#fff" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" />
      <rect x="38" y="2" width="24" height="12" rx="3" fill={cap} />
      <rect x="20" y={y} width="60" height="46" rx="3" fill={label} />
      <text x="50" y={y + 21} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={ink} fontFamily="Georgia, serif">{short}</text>
      <line x1="30" x2="70" y1={y + 28} y2={y + 28} stroke={ink} strokeOpacity=".5" strokeWidth=".8" />
      <text x="50" y={y + 39} textAnchor="middle" fontSize="5.5" fill={ink} opacity=".85" letterSpacing=".8">DEMO</text>
    </svg>
  );
}
