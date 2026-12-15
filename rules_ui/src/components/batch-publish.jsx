import React, { useState } from 'react';
import { Rocket } from '@/components/icons.jsx';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { publishBatch } from '@/lib/publish.js';
import { useWorkspace } from '@/lib/workspace.jsx';

// "Publish all" for a list of products, with a progress bar and a summary of what needs attention.
// TODO (coming): run this as a background job with an audit-log entry once there is an approval step.
export function BatchPublish({ skuIds, label = 'Publish all', force = false, disabled }) {
  const ws = useWorkspace();
  const [p, setP] = useState(null);
  const running = p && p.done < p.total;
  const go = async () => {
    setP({ done: 0, total: skuIds.length, tally: { published: 0, unchanged: 0, blocked: [], drift: [], failed: [] } });
    try { await publishBatch(ws.tid, skuIds, { force, onProgress: setP }); } finally { ws.refresh(); }
  };
  const t = p?.tally;
  return (
    <div className="space-y-2">
      <Button onClick={go} disabled={disabled || running || skuIds.length === 0}><Rocket /> {running ? `Publishing ${p.done} of ${p.total}…` : `${label} (${skuIds.length})`}</Button>
      {p && (
        <div className="space-y-1.5" role="status">
          <Progress value={(p.done / p.total) * 100} />
          <div className="text-xs text-muted-foreground">
            {p.done} of {p.total} done · <b className="text-foreground">{t.published}</b> published · {t.unchanged} already up to date
            {t.blocked.length > 0 && <> · <span className="text-destructive">{t.blocked.length} blocked by checks</span></>}
            {t.drift.length > 0 && <> · <span className="text-destructive">{t.drift.length} edited in the resolver</span></>}
            {t.failed.length > 0 && <> · <span className="text-destructive">{t.failed.length} failed</span></>}
          </div>
        </div>
      )}
    </div>
  );
}
