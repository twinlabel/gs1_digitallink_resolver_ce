import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Briefcase, Marker, Search, ShoppingBag } from '@/components/icons.jsx';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader, Pill, StatePill } from '@/components/ui-bits.jsx';
import { NewScopeButton } from '@/components/new-scope.jsx';
import { ProductImage } from '@/components/product-image.jsx';
import { CopyButton } from '@/components/details-section.jsx';
import { ScoreBar } from '@/components/score.jsx';
import { completeness } from '@/lib/completeness.js';
import { useWorkspace } from '@/lib/workspace.jsx';
import { cn } from '@/lib/utils';

const LEVELS = [['all', 'All'], ['brand', 'Brands'], ['sku', 'Products'], ['qualifier', 'Batch / serial']];
const ICON = { brand: Briefcase, sku: ShoppingBag, qualifier: Marker };
const LABEL = { brand: 'Brand', sku: 'Product', qualifier: 'Batch / serial' };

// Every brand, product and batch/serial level in one searchable table.
export function ProductsPage({ go }) {
  const ws = useWorkspace();
  const [level, setLevel] = useState('all');
  const [q, setQ] = useState('');

  const rows = useMemo(() => ws.scopes.filter((s) => s.kind !== 'tenant'), [ws.scopes]);
  const shown = rows.filter((s) => (level === 'all' || s.kind === level)
    && `${s.name} ${s.key || ''}`.toLowerCase().includes(q.toLowerCase()));
  const tenant = ws.tree;

  // Completeness is per GTIN; a brand shows the average of its products.
  const scoreOf = (s) => {
    if (s.kind === 'sku') return ws.views[s.id] ? completeness(ws.views[s.id]).score : null;
    if (s.kind !== 'brand') return null;
    const skus = rows.filter((r) => r.kind === 'sku' && r.parent_id === s.id && ws.views[r.id]);
    return skus.length ? Math.round(skus.reduce((n, r) => n + completeness(ws.views[r.id]).score, 0) / skus.length) : null;
  };

  if (!tenant) return <div className="space-y-3 p-6"><Skeleton className="h-9 w-64" /><Skeleton className="h-96" /></div>;

  return (
    <div className="rise mx-auto max-w-7xl space-y-5 p-6">
      <PageHeader
        title="Brands & products"
        description="Corporation → brand → product (GTIN) → batch or serial. Rules and links inherit downward."
        actions={<>
          <Button variant="outline" onClick={() => go('import')}>Import CSV</Button>
          <NewScopeButton parent={tenant} canEdit={ws.canEdit('tenant')} />
        </>}
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or GTIN" className="pl-9" />
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {LEVELS.map(([v, l]) => (
            <button key={v} onClick={() => setLevel(v)}
              className={cn('rounded-md px-3 py-1 text-sm transition-all', level === v ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {l}
            </button>
          ))}
        </div>
        <span className="ml-auto text-sm text-muted-foreground">{shown.length} of {rows.length}</span>
      </div>

      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="pl-5">Name</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Resolver domain / Digital Link</TableHead>
              <TableHead>Own links</TableHead>
              <TableHead>Completeness</TableHead>
              <TableHead>Default link type</TableHead>
              <TableHead>Checks</TableHead>
              <TableHead>Resolver</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow><TableCell colSpan={9} className="h-32 text-center text-muted-foreground">Nothing matches “{q}”.</TableCell></TableRow>
            )}
            {shown.map((s) => {
              const v = ws.views[s.id];
              const Icon = ICON[s.kind];
              const own = v?.effective.links.filter((l) => !l.inherited).length ?? 0;
              const dl = v?.effective.rules.defaultLinktype;
              const errs = (v?.issues || []).filter((i) => i.severity === 'error').length;
              const warns = (v?.issues || []).length - errs;
              const st = ws.statusBySku[s.id];
              const sc = scoreOf(s);
              return (
                <TableRow key={s.id} className="group cursor-pointer" onClick={() => go('studio', s.id)}>
                  <TableCell className="min-w-56 max-w-sm pl-5 whitespace-normal">
                    <div className="flex items-center gap-3">
                      {s.kind === 'sku'
                        ? <ProductImage tid={ws.tid} sid={s.id} has={!!v?.settings?.image_name} size={32} />
                        : <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon size={16} /></span>}
                      <div>
                        <div className="font-medium [overflow-wrap:anywhere]">{s.name}</div>
                        {s.key && <div className="font-mono text-xs text-muted-foreground">{s.key}</div>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{LABEL[s.kind]}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {s.kind === 'brand' && (v?.settings?.domain
                      ? <span className="font-mono text-xs">{v.settings.domain}</span>
                      : <button className="text-xs text-muted-foreground underline decoration-dotted hover:text-foreground" onClick={() => go('studio', s.id)}>Set domain</button>)}
                    {s.kind !== 'brand' && v?.digitalLink && (
                      <span className="flex items-center gap-1.5">
                        <span className="max-w-72 truncate font-mono text-xs text-muted-foreground" title={v.digitalLink}>{v.digitalLink.replace('https://', '')}</span>
                        <CopyButton text={v.digitalLink} label="" />
                      </span>
                    )}
                    {s.kind !== 'brand' && !v?.digitalLink && <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="tabular-nums">{own}</TableCell>
                  <TableCell>
                    {sc === null ? <span className="text-muted-foreground">—</span> : (
                      <div className="flex items-center gap-2">
                        <ScoreBar score={sc} />
                        {s.kind === 'brand' && <span className="text-[11px] text-muted-foreground">avg</span>}
                        {s.kind === 'sku' && sc === 0 && <Pill tone="info">Start here</Pill>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {dl ? <span className={cn('font-mono text-xs', dl.inherited && 'text-muted-foreground')}>{dl.value.replace('gs1:', '')}{dl.inherited && ' · inherited'}</span> : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    {errs + warns === 0 ? <Pill tone="success">Clear</Pill> : (
                      <span className="flex gap-1">
                        {errs > 0 && <Pill tone="danger">{errs} blocking</Pill>}
                        {warns > 0 && <Pill tone="warning">{warns} warning{warns > 1 ? 's' : ''}</Pill>}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{st ? <StatePill state={st.state} /> : <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()} className="text-right">
                    <span className="inline-flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      {s.kind === 'brand' && <NewScopeButton parent={s} canEdit={ws.canEdit('brand')} variant="ghost" className="h-7 px-2 text-xs" />}
                      <Button variant="ghost" size="icon" className="size-7" aria-label="Open in rule graph" onClick={() => go('studio', s.id)}><ArrowUpRight className="size-4" /></Button>
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
