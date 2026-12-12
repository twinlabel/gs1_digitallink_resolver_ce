import React, { useState } from 'react';
import { Rocket } from '@duo-icons/react';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Pill, SeverityPill, StatePill } from '@/components/ui-bits.jsx';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace.jsx';
import { publishScope, skusUnder } from '@/lib/publish.js';

export function IssueList({ issues, empty = 'No problems found.' }) {
  if (!issues.length) {
    return <div className="flex items-center gap-2 rounded-xl bg-success-bg p-3 text-sm text-success"><CheckCircle2 className="size-4" /> {empty}</div>;
  }
  return (
    <ul className="space-y-2">
      {issues.map((i, n) => (
        <li key={n} className={cn('rounded-xl border p-3 text-sm', i.severity === 'error' ? 'border-destructive/30 bg-destructive/5' : 'border-warning/30 bg-warning-bg/60')}>
          <SeverityPill severity={i.severity} />
          <p className="mt-1.5 leading-snug">{i.message}</p>
        </li>
      ))}
    </ul>
  );
}

// Checks, resolver state and publish for the selected level.
// TODO (coming): approval workflow, audit log and rollback.
export function PublishPanel({ tid, view, node, canEdit }) {
  const ws = useWorkspace();
  const [busy, setBusy] = useState(false);
  const sid = view.scope.id;
  const skus = skusUnder(node);
  const states = skus.map((s) => ws.statusBySku[s.id]).filter(Boolean);
  const drifted = states.some((s) => s.state === 'drifted');
  const elsewhere = view.documentIssues.filter((i) => i.scope_id !== sid && i.severity === 'error');

  const publish = async (force) => {
    setBusy(true);
    try { await publishScope(tid, sid, { force }); } finally { setBusy(false); ws.refresh(); }
  };

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Checks for this level</h3>
        <IssueList issues={view.issues} />
        {elsewhere.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Elsewhere on this product</p>
            <IssueList issues={elsewhere} />
          </div>
        )}
      </section>
      <Separator />
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resolver state</h3>
        {states.length === 0 && <p className="text-sm text-muted-foreground">Select a product, brand or the corporation to see what is live.</p>}
        {states.map((s) => (
          <div key={s.sku_id} className="rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{s.name}</span>
              <StatePill state={s.state} />
            </div>
            {s.changes.map((c, n) => (
              <p key={n} className="mt-1.5 text-xs text-muted-foreground">
                {c.kind === 'edited-outside-layer' ? 'Edited in the resolver' : 'Missing in the resolver'}: {c.link.title} → {c.link.href}
              </p>
            ))}
          </div>
        ))}
      </section>
      {canEdit && (
        <div className="flex flex-col gap-2">
          <Button onClick={() => publish(false)} disabled={busy}><Rocket /> {busy ? 'Publishing…' : 'Publish to resolver'}</Button>
          {drifted && <Button variant="outline" onClick={() => publish(true)} disabled={busy}>Overwrite outside edits</Button>}
        </div>
      )}
    </div>
  );
}
