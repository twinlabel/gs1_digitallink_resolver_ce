import React from 'react';
import { cn } from '@/lib/utils';
import { STATE_META, TONE_CLASS } from '@/lib/stats.js';

export function PageHeader({ title, description, actions, className }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Pill({ tone = 'muted', children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', TONE_CLASS[tone], className)}>
      {children}
    </span>
  );
}

export function StatePill({ state }) {
  const m = STATE_META[state] || STATE_META.unknown;
  return (
    <Pill tone={m.tone}>
      <span className="size-1.5 rounded-full bg-current" />
      {m.label}
    </Pill>
  );
}

export function SeverityPill({ severity }) {
  return severity === 'error'
    ? <Pill tone="danger">Blocks publishing</Pill>
    : <Pill tone="warning">Warning</Pill>;
}
