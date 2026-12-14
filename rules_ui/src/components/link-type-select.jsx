import React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LINK_TYPES } from '@/lib/completeness.js';

const NONE = '__none__';

// GS1 link types come from the rules-service (meta.linkTypes); the local list is only a fallback for older servers.
export const linkTypesOf = (meta) =>
  meta?.linkTypes || LINK_TYPES.map((t) => ({ linktype: t.linktype, label: t.label, blurb: t.blurb, template: false }));

export const linkTypeLabel = (meta, linktype) => linkTypesOf(meta).find((t) => t.linktype === linktype)?.label || linktype;

// A picker, never free text, so a link type cannot be mistyped.
export function LinkTypeSelect({ value, onChange, meta, disabled, noneLabel, id, className }) {
  const types = linkTypesOf(meta);
  return (
    <Select value={value || (noneLabel ? NONE : '')} disabled={disabled} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectTrigger id={id} className={className || 'h-9 w-full'}>
        <SelectValue placeholder="Choose a link type">{value ? types.find((t) => t.linktype === value)?.label || value : noneLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {types.map((t) => (
          <SelectItem key={t.linktype} value={t.linktype}>
            <span>{t.label}</span>
            <span className="ml-2 font-mono text-xs text-muted-foreground">{t.linktype}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
