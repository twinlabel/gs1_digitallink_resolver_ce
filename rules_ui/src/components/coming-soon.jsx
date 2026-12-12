import React from 'react';
import { Clock } from '@duo-icons/react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Pill } from '@/components/ui-bits.jsx';

// Placeholder for features from the brief that are planned but not built yet.
export function ComingSoon({ item, go }) {
  const Icon = item.icon;
  return (
    <div className="rise mx-auto grid max-w-5xl gap-6 p-6 lg:grid-cols-[1.1fr_1fr] lg:p-10">
      <div className="flex flex-col justify-center">
        <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-sm ring-1 ring-primary/10">
          <Icon size={28} />
        </div>
        <Pill tone="info" className="mb-3 w-fit"><Clock size={13} /> Coming soon</Pill>
        <h1 className="text-3xl font-semibold tracking-tight">{item.title}</h1>
        <p className="mt-2 max-w-md text-muted-foreground">{item.blurb}</p>
        <ul className="mt-6 space-y-2.5">
          {item.planned.map((p) => (
            <li key={p} className="flex items-start gap-2.5 text-sm">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Check className="size-3" /></span>
              {p}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex gap-2">
          <Button disabled>Not available yet</Button>
          <Button variant="ghost" onClick={() => go('overview')}>Back to overview</Button>
        </div>
      </div>

      <Card aria-hidden className="relative overflow-hidden border-dashed bg-card/60 shadow-none">
        <CardContent className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-32 animate-none" />
            <Skeleton className="h-8 w-24 animate-none rounded-md" />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-8 animate-none rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 animate-none" style={{ width: `${70 - i * 8}%` }} />
                <Skeleton className="h-2.5 w-1/3 animate-none opacity-60" />
              </div>
              <Skeleton className="h-5 w-14 animate-none rounded-full" />
            </div>
          ))}
        </CardContent>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/90 via-transparent to-transparent" />
      </Card>
    </div>
  );
}
