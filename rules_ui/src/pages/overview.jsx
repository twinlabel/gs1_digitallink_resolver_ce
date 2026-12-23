import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Box, CheckCircle, Rocket, ShoppingBag, Smartphone } from '@/components/icons.jsx';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { ScopeTree } from '@/components/scope-tree.jsx';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader, Pill, StatePill } from '@/components/ui-bits.jsx';
import { api } from '@/api.js';
import { useWorkspace } from '@/lib/workspace.jsx';
import { computeStats } from '@/lib/stats.js';
import { ALL_ITEMS } from '@/nav.js';

function Stat({ icon: Icon, label, value, hint, tone = 'text-primary', children }) {
  return (
    <Card className="group gap-3 py-5 transition-shadow hover:shadow-md">
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 px-5">
        <CardDescription className="text-sm font-medium">{label}</CardDescription>
        <span className={`flex size-8 items-center justify-center rounded-lg bg-accent transition-transform group-hover:scale-110 ${tone}`}><Icon size={18} /></span>
      </CardHeader>
      <CardContent className="px-5">
        <div className="text-3xl font-semibold tabular-nums tracking-tight">{value}</div>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        {children}
      </CardContent>
    </Card>
  );
}

function ScanCheck({ go }) {
  const ws = useWorkspace();
  const skus = ws.scopes.filter((s) => s.kind === 'sku');
  const [sid, setSid] = useState(skus[0]?.id);
  const [lang, setLang] = useState('sv-SE,sv');
  const [market, setMarket] = useState('SE');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!sid && skus[0]) setSid(skus[0].id); }, [skus, sid]);
  useEffect(() => {
    if (!sid) return;
    let live = true;
    setBusy(true);
    const t = setTimeout(() => {
      api.simulate(ws.tid, sid, { linktype: null, languages: lang, market: market.toUpperCase() || null })
        .then((r) => live && setRes(r)).catch(() => live && setRes(null)).finally(() => live && setBusy(false));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [sid, lang, market, ws.tid]);

  const sku = ws.scopeById[sid];
  const hit = res?.status === 307 || res?.status === 302 || res?.location;
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Smartphone className="text-primary" size={20} /> Where does this phone end up?</CardTitle>
        <CardDescription>Change the visitor and watch the answer update. Same logic as the real resolver.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_5rem]">
          <div className="space-y-1.5">
            <Label htmlFor="ov-sku" className="text-xs text-muted-foreground">Product</Label>
            <select id="ov-sku" value={sid || ''} onChange={(e) => setSid(e.target.value)}
              className="h-9 w-full rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              {skus.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ov-lang" className="text-xs text-muted-foreground">Phone language</Label>
            <Input id="ov-lang" value={lang} onChange={(e) => setLang(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ov-mkt" className="text-xs text-muted-foreground">Market</Label>
            <Input id="ov-mkt" value={market} maxLength={2} onChange={(e) => setMarket(e.target.value)} className="uppercase" />
          </div>
        </div>
        <div className="rounded-xl border bg-accent/50 p-4">
          {busy && !res ? <Skeleton className="h-10 w-full" /> : (
            <div className="flex flex-wrap items-center gap-3">
              <div className={`flex size-10 items-center justify-center rounded-full ${hit ? 'bg-success-bg text-success' : 'bg-warning-bg text-warning'}`}>
                {hit ? <CheckCircle size={22} /> : <AlertTriangle size={22} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground">
                  {res?.status ? `HTTP ${res.status}` : 'No answer'} · {lang || 'any language'} · {market || 'any market'}
                </div>
                <div className="truncate font-medium">
                  {res?.location || (res?.kind === 'linkset' ? 'A list of links (no single answer)' : 'No destination for this visitor')}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => go('simulator', sid)} disabled={!sku}>
                Show in graph <ArrowRight />
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function OverviewPage({ go }) {
  const ws = useWorkspace();
  if (ws.loading && !ws.tree) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-9 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36" />)}</div>
        <Skeleton className="h-72" />
      </div>
    );
  }
  if (ws.error || !ws.tree) {
    return <div className="p-10 text-center text-muted-foreground">{ws.error || 'Nothing to show yet.'}</div>;
  }
  const st = computeStats(ws);
  const attention = [
    ...ws.status.filter((s) => ['drifted', 'missing', 'pending'].includes(s.state)).map((s) => ({ key: s.sku_id, name: s.name, id: s.sku_id, state: s.state, page: 'publishing' })),
  ];
  const planned = ALL_ITEMS.filter((i) => !i.live);

  return (
    <div className="rise mx-auto w-full max-w-[96rem] space-y-5 p-4 sm:p-6">
      <section className="rounded-3xl bg-[#171741] p-5 text-white sm:p-8">
      <div className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-widest text-[#c4caff] uppercase"><span className="size-2 rounded-full bg-[#acb8ff]" />Resolver workspace</div>
      <PageHeader
        className="[&_h1]:text-3xl [&_h1]:[overflow-wrap:anywhere] [&_p]:text-[#d5d8e6]"
        title={ws.tree.name}
        description="Browse your catalogue, follow a scan and see which products are live."
        actions={<>
          <Button className="bg-white text-[#171741] hover:bg-[#dde3ff]" onClick={() => go('get-started')}>Get started <ArrowRight /></Button>
          <Button className="bg-white/10 text-white hover:bg-white/20" onClick={() => go('studio', ws.tree.id)}>Open rule graph</Button>
        </>}
      />
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={ShoppingBag} label="Products" value={st.skus} hint={`${st.brands} brand${st.brands === 1 ? '' : 's'} · ${st.qualifiers} batch/serial level${st.qualifiers === 1 ? '' : 's'}`} />
        <Stat icon={Box} label="Links defined" value={st.links} hint="Set directly on a level, not inherited" />
        <Stat icon={Rocket} label="In sync with resolver" value={`${st.coverage}%`} hint={`${st.inSync} of ${st.skus} products`} tone="text-success">
          <Progress value={st.coverage} className="mt-3 h-1.5" />
        </Stat>
        <Stat icon={AlertTriangle} label="Open checks" value={st.errors.length + st.warnings.length}
          hint={`${st.errors.length} blocking · ${st.warnings.length} warning${st.warnings.length === 1 ? '' : 's'}`}
          tone={st.errors.length ? 'text-destructive' : 'text-warning'} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]">
        <Card className="min-w-0 gap-2">
          <CardHeader>
            <CardTitle>Brand catalogue</CardTitle>
            <CardDescription>Select a brand or product to explore its rules.</CardDescription>
          </CardHeader>
          <div className="h-80 px-2"><ScopeTree onSelect={(id) => go('studio', id)} /></div>
          <div className="border-t px-5 pt-3"><Button variant="ghost" onClick={() => go('products')}>View catalogue table <ArrowRight /></Button></div>
        </Card>
        <ScanCheck go={go} />
      </div>
        <Card>
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <CardDescription>Products whose resolver state differs from the rules.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-80 space-y-2 overflow-y-auto">
            {attention.length === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
                <CheckCircle size={26} className="text-success" /> Everything published matches the rules.
              </div>
            )}
            {attention.map((a) => (
              <button key={a.key} onClick={() => go(a.page)} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent/60">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium [overflow-wrap:anywhere]">{a.name}</div>
                  <div className="text-xs text-muted-foreground">Open publishing</div>
                </div>
                <StatePill state={a.state} />
              </button>
            ))}
          </CardContent>
        </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>How a scan is decided</CardTitle>
            <CardDescription>The narrowing order is set by the standard and cannot be reordered.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-wrap items-center gap-2 text-sm">
              {['Media type', 'Language', 'Market'].map((s, i) => (
                <React.Fragment key={s}>
                  {i > 0 && <ArrowRight size={16} className="text-muted-foreground" />}
                  <span className="rounded-full border bg-accent px-3 py-1 font-medium text-accent-foreground">{i + 1}. {s}</span>
                </React.Fragment>
              ))}
            </ol>
            <p className="mt-4 text-sm text-muted-foreground">
              Publishing is blocked when an identifier lacks a single default link, or when two links could tie.
              The resolver stays the decision-maker; these rules only compile into its link records.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>On the roadmap</CardTitle>
            <CardDescription>Planned features, already visible in the sidebar.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {planned.map((p) => {
              const Icon = p.icon;
              return (
                <button key={p.id} onClick={() => go(p.id)} className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors hover:border-ring/50 hover:bg-accent/60">
                  <Icon size={16} className="text-primary" /> {p.title}
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
