import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Pause, Play, X } from '@/components/icons.jsx';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui-bits.jsx';
import { ScanMap, Flag } from '@/components/scan-map.jsx';

// Demo only: scans are simulated in the browser. Two modes share one map:
//  - embedded in the dashboard (#/livemap)
//  - chromeless full screen for digital signage (#/livemap/screen)
function useLiveStats() {
  const [feed, setFeed] = useState([]);
  const [total, setTotal] = useState(0);
  const [countries, setCountries] = useState({});
  const onScan = useCallback((s) => {
    setTotal((n) => n + 1);
    setFeed((f) => [s, ...f].slice(0, 7));
    setCountries((c) => ({ ...c, [s.place.cc]: (c[s.place.cc] || 0) + 1 }));
  }, []);
  return { feed, total, countries, onScan };
}

export function LiveMapPage({ go }) {
  const [paused, setPaused] = useState(false);
  const { feed, total, countries, onScan } = useLiveStats();
  const openScreen = () => { go('livemap', 'screen'); document.documentElement.requestFullscreen?.().catch(() => {}); };

  return (
    <div className="rise mx-auto flex max-w-7xl flex-col gap-5 p-6">
      <PageHeader
        title="Live scan map"
        description="Scans of premium spirits and champagne brands appearing around the world as they happen."
        actions={(
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning-foreground">Demo data</Badge>
            <Button variant="outline" onClick={() => setPaused((p) => !p)}>{paused ? <Play /> : <Pause />}{paused ? 'Resume' : 'Pause'}</Button>
            <Button onClick={openScreen}><Maximize2 /> Full screen</Button>
          </div>
        )}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <Card className="map-bg relative aspect-[1.9/1] min-h-[360px] overflow-hidden p-0">
          <ScanMap paused={paused} onScan={onScan} />
          <div className="absolute bottom-3 left-4 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" /><span className="relative inline-flex size-2 rounded-full bg-success" /></span>
            {paused ? 'Paused' : 'Live (simulated)'}
          </div>
        </Card>
        <Card className="gap-4 p-4">
          <div className="grid grid-cols-2 gap-3">
            <div><div className="text-2xl font-semibold tabular-nums">{total}</div><div className="text-xs text-muted-foreground">scans this session</div></div>
            <div><div className="text-2xl font-semibold tabular-nums">{Object.keys(countries).length}</div><div className="text-xs text-muted-foreground">countries</div></div>
          </div>
          <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Latest</div>
          <ul className="space-y-2.5">
            {feed.length === 0 && <li className="text-sm text-muted-foreground">Waiting for the first scan…</li>}
            {feed.map((s) => (
              <li key={s.id} className="rise flex items-center gap-2.5 text-sm">
                <Flag cc={s.place.cc} className="h-3.5 w-5 shrink-0 rounded-[2px] ring-1 ring-black/10" />
                <span className="min-w-0 flex-1 truncate"><b className="font-medium">{s.product.brand}</b> <span className="text-muted-foreground">· {s.place.city}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// Fixed full-viewport view for signage. Esc or the exit button returns to the dashboard.
export function LiveMapScreen({ go }) {
  const { total, countries, onScan } = useLiveStats();
  const [hint, setHint] = useState(true);
  const timer = useRef();
  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    go('livemap');
  }, [go]);

  useEffect(() => {
    const wake = () => { setHint(true); clearTimeout(timer.current); timer.current = setTimeout(() => setHint(false), 3000); };
    const key = (e) => { if (e.key === 'Escape') exit(); wake(); };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('mousemove', wake); window.removeEventListener('keydown', key); clearTimeout(timer.current); };
  }, [exit]);

  return (
    <div className="map-bg fixed inset-0 z-50 overflow-hidden" style={{ cursor: hint ? 'default' : 'none' }}>
      <ScanMap big onScan={onScan} />
      <div className="pointer-events-none absolute top-8 left-10">
        <div className="text-4xl font-semibold tracking-tight text-foreground">Live scan map</div>
        <div className="mt-1 text-lg text-muted-foreground">Premium brands, scanned around the world</div>
      </div>
      <div className="pointer-events-none absolute right-10 bottom-8 flex gap-10 text-right">
        <div><div className="text-5xl font-semibold tabular-nums text-primary">{total}</div><div className="text-sm text-muted-foreground">scans</div></div>
        <div><div className="text-5xl font-semibold tabular-nums text-primary">{Object.keys(countries).length}</div><div className="text-sm text-muted-foreground">countries</div></div>
      </div>
      <div className="pointer-events-none absolute bottom-8 left-10 text-sm text-muted-foreground">Demo data · simulated scans</div>
      <div className={`absolute top-6 right-8 transition-opacity duration-500 ${hint ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        <Button variant="outline" onClick={exit}><ArrowLeft /> Back to dashboard <X className="opacity-50" /></Button>
      </div>
    </div>
  );
}
