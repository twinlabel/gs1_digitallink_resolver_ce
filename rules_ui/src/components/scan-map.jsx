import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import land110 from 'world-atlas/land-110m.json';
import {
  SE, GB, IE, FR, DE, ES, IT, PL, TR, US, CA, MX, BR, AR, NG, ZA, AE, IN, TH, SG, CN, KR, JP, AU, CU,
} from 'country-flag-icons/react/3x2';
import { Bottle } from '@/components/bottle.jsx';
import { nextScan, PRODUCTS } from '@/lib/live-demo.js';

const FLAGS = { SE, GB, IE, FR, DE, ES, IT, PL, TR, US, CA, MX, BR, AR, NG, ZA, AE, IN, TH, SG, CN, KR, JP, AU, CU };
const LAND = feature(land110, land110.objects.land);
const SHOW_MS = 4800;
const MAX_VISIBLE = 4;

export const Flag = ({ cc, className }) => {
  const F = FLAGS[cc];
  return F ? <F className={className} title={cc} /> : null;
};

// Land mask rendered once, then sampled on a grid so the map is made of dots.
function useDots(w, h) {
  return useMemo(() => {
    if (!w || !h) return null;
    const projection = geoNaturalEarth1().fitExtent([[6, 6], [w - 6, h - 6]], { type: 'MultiPoint', coordinates: [[-180, 0], [180, 0], [0, 84], [0, -56]] });
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.beginPath();
    geoPath(projection, ctx)(LAND);
    ctx.fill();
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(5, Math.round(w / 220));
    const dots = [];
    for (let y = step / 2; y < h; y += step) {
      for (let x = step / 2 + ((Math.round(y / step) % 2) * step) / 2; x < w; x += step) {
        if (data[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 128 && projection.invert([x, y])[1] > -58) dots.push([x, y]);
      }
    }
    return { projection, dots, step };
  }, [w, h]);
}

function ScanCard({ scan, x, y, big, width }) {
  const below = y < (big ? 230 : 130);
  const half = big ? 150 : 100;
  const shift = Math.max(half - x, 0) - Math.max(x + half - width, 0);
  return (
    <div className="pointer-events-none absolute z-10" style={{ left: x, top: y }}>
      <span className="scan-ring absolute -translate-x-1/2 -translate-y-1/2" />
      <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-white" />
      <div className={`scan-pop absolute left-0 -translate-x-1/2 ${below ? 'top-3' : 'bottom-3'}`} style={{ marginLeft: shift }}>
        <div className={`flex items-center gap-3 rounded-2xl border bg-white/95 p-2 pr-3.5 shadow-xl backdrop-blur ${big ? 'origin-top scale-[1.6] p-2.5' : ''}`} style={big ? { transformOrigin: below ? 'top center' : 'bottom center' } : undefined}>
          <Bottle product={scan.product} className="h-16 w-8 shrink-0" />
          <div className="min-w-0 whitespace-nowrap">
            <div className="text-sm font-semibold text-foreground">{scan.product.brand}</div>
            <div className="text-xs text-muted-foreground">{scan.product.name}</div>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs text-foreground">
              <Flag cc={scan.place.cc} className="h-3 w-[18px] rounded-[2px] shadow-sm ring-1 ring-black/10" />
              {scan.place.city}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Dotted world map with simulated scans. Not real data.
export function ScanMap({ paused, big, onScan }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [active, setActive] = useState([]);
  const canvas = useRef(null);
  const map = useDots(size.w, size.h);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!map || !canvas.current) return;
    const dpr = window.devicePixelRatio || 1;
    const c = canvas.current;
    c.width = size.w * dpr; c.height = size.h * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#c9cee6';
    const r = map.step * 0.27;
    map.dots.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
  }, [map, size]);

  const mapRef = useRef(null);
  mapRef.current = map;
  const activeRef = useRef([]);
  activeRef.current = active;
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  useEffect(() => {
    if (paused) return undefined;
    let t;
    const tick = () => {
      // Prefer a place far from the cards still on screen so they never pile up.
      const m = mapRef.current;
      const far = (c) => !m || activeRef.current.every((a) => {
        const [x1, y1] = m.projection([a.place.lon, a.place.lat]);
        const [x2, y2] = m.projection([c.place.lon, c.place.lat]);
        return Math.hypot(x1 - x2, y1 - y2) > 190;
      });
      let s = nextScan();
      for (let i = 0; i < 12 && !far(s); i += 1) s = nextScan();
      setActive((a) => [...a.slice(-(MAX_VISIBLE - 1)), s]);
      onScanRef.current?.(s);
      setTimeout(() => setActive((a) => a.filter((x) => x.id !== s.id)), SHOW_MS);
      t = setTimeout(tick, 650 + Math.random() * 1100);
    };
    t = setTimeout(tick, 300);
    return () => clearTimeout(t);
  }, [paused]);

  return (
    <div ref={box} className="absolute inset-0">
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      {map && active.map((s) => {
        const [x, y] = map.projection([s.place.lon, s.place.lat]);
        return <ScanCard key={s.id} scan={s} x={x} y={y} big={big} width={size.w} />;
      })}
    </div>
  );
}

export { PRODUCTS };
