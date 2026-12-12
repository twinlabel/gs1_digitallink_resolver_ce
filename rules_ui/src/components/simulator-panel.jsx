import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';
import { api } from '@/api.js';

const PRESETS = [
  { label: 'Swedish phone in Sweden', languages: 'sv-SE,sv', market: 'SE' },
  { label: 'English in the UK', languages: 'en-GB,en', market: 'GB' },
  { label: 'German in Germany', languages: 'de-DE,de', market: 'DE' },
  { label: 'Japanese, no market', languages: 'ja', market: '' },
];

// "Test a scan": the answer uses the same matching logic as the resolver (the conformance test
// compares both) and the winning path lights up in the graph.
export function SimulatorPanel({ tid, sid, onResult }) {
  const [form, setForm] = useState({ linktype: '', languages: 'sv-SE,sv', market: 'SE' });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => { setResult(null); setError(''); }, [sid]);

  const run = async (f = form) => {
    setBusy(true); setError('');
    try {
      const r = await api.simulate(tid, sid, {
        linktype: f.linktype || null, languages: f.languages, market: f.market.toUpperCase() || null,
      });
      setResult(r);
      onResult(r.highlight || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const on = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run(); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const apply = (p) => {
    const f = { ...form, languages: p.languages, market: p.market };
    setForm(f); run(f);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.label} onClick={() => apply(p)}
            className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-ring/50 hover:bg-accent hover:text-accent-foreground">
            {p.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="sim-lt" className="text-xs text-muted-foreground">Link type asked for (empty = none)</Label>
          <Input id="sim-lt" value={form.linktype} onChange={set('linktype')} placeholder="gs1:pip" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sim-lang" className="text-xs text-muted-foreground">Language of the phone, in order of preference</Label>
          <Input id="sim-lang" value={form.languages} onChange={set('languages')} placeholder="sv-SE,sv" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sim-mkt" className="text-xs text-muted-foreground">Market the scan comes from</Label>
          <Input id="sim-mkt" value={form.market} onChange={set('market')} maxLength={2} placeholder="SE" className="uppercase" />
        </div>
        <Button className="w-full" onClick={() => run()} disabled={busy}>
          <Play className="size-4" /> Test scan <Kbd className="ml-1 bg-primary-foreground/20 text-primary-foreground">⌘↵</Kbd>
        </Button>
        <p className="text-xs text-muted-foreground">The market travels as <code className="font-mono">?context=XX</code>: Resolver CE v3 has no country detection of its own.</p>
      </div>

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
      {busy && !result && <Skeleton className="h-40" />}

      {result && (
        <div className={cn('space-y-4 transition-opacity', busy && 'opacity-60')}>
          <ol className="relative space-y-4 border-l pl-5">
            {result.steps.map((s, i) => (
              <li key={i} className="rise relative" style={{ animationDelay: `${i * 70}ms` }}>
                <span className="absolute -left-[31px] flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground ring-4 ring-background">{i + 1}</span>
                <div className="text-sm font-medium">{s.title}</div>
                <div className="text-sm text-muted-foreground">{s.text}</div>
              </li>
            ))}
          </ol>
          <div className="rise rounded-xl border border-ring/30 bg-accent p-3.5 text-accent-foreground" style={{ animationDelay: '300ms' }}>
            <div className="text-xs font-medium uppercase tracking-wider opacity-70">Result · HTTP {result.status}</div>
            <div className="mt-0.5 break-all text-sm font-medium">{result.location || result.kind}</div>
          </div>
        </div>
      )}
    </div>
  );
}
