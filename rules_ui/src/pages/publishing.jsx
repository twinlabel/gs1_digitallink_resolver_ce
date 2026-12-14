import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader, StatePill } from '@/components/ui-bits.jsx';
import { useWorkspace } from '@/lib/workspace.jsx';
import { computeStats, STATE_META } from '@/lib/stats.js';
import { publishScope } from '@/lib/publish.js';
import { BatchPublish } from '@/components/batch-publish.jsx';

const SEGMENTS = [
  ['in-sync', 'bg-success'], ['pending', 'bg-warning'], ['drifted', 'bg-destructive'], ['unpublished', 'bg-muted-foreground/40'],
];

// What is live on the resolver for every product, with publish and drift handling.
// TODO (coming): approval workflow before publish, audit log and rollback per publication.
export function PublishingPage({ go }) {
  const ws = useWorkspace();
  const [busy, setBusy] = useState(null);
  if (!ws.tree) return <div className="space-y-3 p-6"><Skeleton className="h-9 w-64" /><Skeleton className="h-96" /></div>;

  const st = computeStats(ws);
  const canPublish = ws.canEdit('brand');
  const run = async (sid, force) => {
    setBusy(sid);
    try { await publishScope(ws.tid, sid, { force }); } finally { setBusy(null); ws.refresh(); }
  };
  const count = (k) => ws.status.filter((s) => s.state === k || (k === 'unpublished' && s.state === 'missing')).length;

  return (
    <div className="rise mx-auto max-w-7xl space-y-5 p-6">
      <PageHeader
        title="Publishing"
        description="Rules compile into ordinary resolver link records. Publishing is repeatable: unchanged products are skipped, and links edited in the resolver are flagged as drift."
        actions={canPublish && <BatchPublish skuIds={ws.status.filter((s) => s.state !== 'in-sync').map((s) => s.sku_id)} label="Publish all not live" disabled={busy !== null} />}
      />

      <Card>
        <CardContent className="space-y-4">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
            {SEGMENTS.map(([k, c]) => count(k) > 0 && <div key={k} className={`${c} transition-all`} style={{ width: `${(count(k) / Math.max(st.skus, 1)) * 100}%` }} />)}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {SEGMENTS.map(([k, c]) => (
              <span key={k} className="flex items-center gap-2"><span className={`size-2.5 rounded-full ${c}`} /> <b className="tabular-nums">{count(k)}</b> <span className="text-muted-foreground">{STATE_META[k].label}</span></span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="pl-5">Product</TableHead><TableHead>Resolver address</TableHead><TableHead>State</TableHead><TableHead>Last published</TableHead><TableHead className="pr-5 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ws.status.length === 0 && <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground">No products yet.</TableCell></TableRow>}
            {ws.status.map((s) => (
              <TableRow key={s.sku_id}>
                <TableCell className="pl-5">
                  <button className="font-medium hover:underline" onClick={() => go('studio', s.sku_id)}>{s.name}</button>
                  {s.changes.map((c, n) => (
                    <div key={n} className="mt-0.5 text-xs text-destructive">
                      {c.kind === 'edited-outside-layer' ? 'Edited in the resolver' : 'Missing in the resolver'}: {c.link.title}
                    </div>
                  ))}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{s.anchor}</TableCell>
                <TableCell><StatePill state={s.state} /></TableCell>
                <TableCell className="text-sm text-muted-foreground">{s.publishedAt ? s.publishedAt.replace('T', ' ').slice(0, 16) : '—'}</TableCell>
                <TableCell className="pr-5 text-right">
                  {canPublish && (
                    <span className="inline-flex gap-2">
                      {(s.state === 'drifted' || s.state === 'missing') && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run(s.sku_id, true)}>Overwrite</Button>}
                      <Button size="sm" variant={s.state === 'in-sync' ? 'ghost' : 'default'} disabled={busy !== null} onClick={() => run(s.sku_id, false)}>
                        {busy === s.sku_id ? 'Publishing…' : s.state === 'in-sync' ? 'Re-check' : 'Publish'}
                      </Button>
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
