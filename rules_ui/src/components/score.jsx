import React from 'react';
import { Book, Box, Cake, Certificate, Clipboard, Message, ShoppingBag } from '@duo-icons/react';
import { Leaf, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { scoreTone } from '@/lib/completeness.js';

export const LINK_ICON = { ShoppingBag, Cake, Certificate, Box, Book, Message, Clipboard, Leaf, ShieldCheck };

const TEXT = { success: 'text-success', warning: 'text-warning', danger: 'text-destructive' };
const BAR = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-destructive' };

// Compact bar + percentage, used in tables.
export function ScoreBar({ score, className }) {
  const tone = scoreTone(score);
  return (
    <div className={cn('flex items-center gap-2', className)} title={`${score}% complete`}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full transition-all duration-500', score ? BAR[tone] : 'bg-transparent')} style={{ width: `${score}%` }} />
      </div>
      <span className={cn('w-9 text-xs font-medium tabular-nums', TEXT[tone])}>{score}%</span>
    </div>
  );
}

// Circular score for headers and the guide.
export function ScoreRing({ score, size = 56, stroke = 6, className }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn('relative shrink-0', TEXT[scoreTone(score)], className)} style={{ width: size, height: size }} role="img" aria-label={`${score}% complete`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" className="stroke-current transition-all duration-700"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{score}%</span>
    </div>
  );
}
