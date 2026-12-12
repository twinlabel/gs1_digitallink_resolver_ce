import React, { useState } from 'react';
import { CheckCircle } from '@duo-icons/react';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader, Pill, SeverityPill } from '@/components/ui-bits.jsx';
import { useWorkspace } from '@/lib/workspace.jsx';
import { computeStats } from '@/lib/stats.js';
import { cn } from '@/lib/utils';

const TITLE = {
  'no-default-linktype': 'No default link type', 'no-default-link': 'No default link', 'no-fallback': 'No final fallback',
  tie: 'Two links could tie', unlisted: 'Unlisted language gets a choice list', 'market-leak': 'Market-specific link may leak',
  'ambiguous-qualifiers': 'Ambiguous batch/serial levels',
};

// Every publish check across the tenant. Blocking ones stop publishing; warnings explain resolver limits.
export function ChecksPage({ go }) {
  const ws = useWorkspace();
  const [filter, setFilter] = useState('all');
  if (!ws.tree) return <div className="space-y-3 p-6"><Skeleton className="h-9 w-64" /><Skeleton className="h-96" /></div>;
  const st = computeStats(ws);
  const list = st.issues.filter((i) => filter === 'all' || (filter === 'error') === (i.severity === 'error'));

  return (
    <div className="rise mx-auto max-w-4xl space-y-5 p-6">
      <PageHeader
        title="Checks"
        description="Each identifier must have exactly one default link, and no two links may tie after narrowing by language and market, so a scan never lands on a choice list."
        actions={<Button variant="outline" onClick={() => go('standards')}>Standards checks <Pill tone="muted" className="ml-1">Soon</Pill></Button>}
      />
      <div className="flex gap-1 rounded-lg bg-muted p-1 w-fit">
        {[['all', `All (${st.issues.length})`], ['error', `Blocking (${st.errors.length})`], ['warning', `Warnings (${st.warnings.length})`]].map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v)}
            className={cn('rounded-md px-3 py-1 text-sm transition-all', filter === v ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{l}</button>
        ))}
      </div>

      {list.length === 0 && (
        <Card className="items-center gap-2 border-dashed py-14 text-center shadow-none">
          <CheckCircle size={32} className="text-success" />
          <div className="font-medium">All clear</div>
          <p className="text-sm text-muted-foreground">Nothing here would block publishing.</p>
        </Card>
      )}
      <div className="space-y-3">
        {list.map((i, n) => (
          <Card key={n} className="gap-2 p-4 transition-shadow hover:shadow-md">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityPill severity={i.severity} />
              <span className="font-medium">{TITLE[i.code] || i.code}</span>
              <span className="text-sm text-muted-foreground">on {i.scope.name}</span>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => go('studio', i.scope.id)}>Open in graph <ArrowUpRight /></Button>
            </div>
            <p className="text-sm text-muted-foreground">{i.message}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
