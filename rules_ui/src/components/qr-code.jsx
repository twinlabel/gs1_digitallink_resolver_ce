import React, { useEffect, useState } from 'react';
import { renderQr, svgDataUri } from '@/lib/qr-render.js';

// A QR code as an <img>; renders in the browser and reports the module count and svg to the parent.
export function QrImage({ data, style, size = 160, onReady, className }) {
  const [out, setOut] = useState(null);
  const key = `${data}|${JSON.stringify(style)}`;
  useEffect(() => {
    let live = true;
    renderQr(data, style).then((r) => { if (live) { setOut(r); onReady?.(r); } }).catch(() => live && setOut(null));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!out) return <div style={{ width: size, height: size }} className={`animate-pulse rounded-full bg-muted ${className || ''}`} />;
  return <img src={svgDataUri(out.svg)} width={size} height={size} alt="QR code" className={className} />;
}
