import React, { useMemo, useState } from 'react';
import { Briefcase, Building, ChevronRight, Marker, Search, ShoppingBag } from '@/components/icons.jsx';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/lib/workspace.jsx';

const ICON = { tenant: Building, brand: Briefcase, sku: ShoppingBag, qualifier: Marker };
const QUALIFIER_LABEL = { '22': 'Variant', '10': 'Batch/lot', '21': 'Serial' };

function qualifierName(node) {
  const [ai, value] = (node.key || '').split('=');
  return QUALIFIER_LABEL[ai] ? `${QUALIFIER_LABEL[ai]} ${value}` : node.name;
}

// Tenant → brand → product → batch/serial. Dots show state: red = blocking check, amber = warning.
export function ScopeTree({ selected, onSelect }) {
  const ws = useWorkspace();
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState({});
  const q = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) return null;
    const hit = new Set();
    const walk = (n, matchedParent = false) => {
      const text = `${n.name} ${n.key || ''}`.toLowerCase();
      const matched = matchedParent || text.includes(q);
      const kids = n.children.map((c) => walk(c, matched));
      if (matched || kids.some(Boolean)) { hit.add(n.id); return true; }
      return false;
    };
    if (ws.tree) walk(ws.tree);
    return hit;
  }, [q, ws.tree]);

  const render = (node, depth) => {
    if (matches && !matches.has(node.id)) return null;
    const Icon = ICON[node.kind];
    const kids = node.children;
    const open = matches ? true : !closed[node.id];
    const issues = ws.views[node.id]?.issues || [];
    const tone = issues.some((i) => i.severity === 'error') ? 'bg-destructive' : issues.length ? 'bg-warning' : null;
    const label = node.kind === 'qualifier' ? qualifierName(node) : node.name;
    return (
      <li key={node.id}>
        <div
          className={cn(
            'group flex items-center gap-1 rounded-lg pr-2 text-sm transition-colors',
            selected === node.id ? 'bg-accent font-medium text-accent-foreground' : 'hover:bg-muted',
          )}
          style={{ paddingLeft: depth * 10 + 4 }}
        >
          <button
            aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`} aria-expanded={kids.length ? open : undefined}
            className={cn('flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground', !kids.length && 'invisible')}
            onClick={() => setClosed((c) => ({ ...c, [node.id]: open }))}
          >
            <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </button>
          <button className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left" onClick={() => onSelect(node.id)}>
            <Icon size={16} className={cn('shrink-0', selected === node.id ? 'text-primary' : 'text-muted-foreground')} />
            <span className="min-w-0 flex-1">
              <span className="block leading-snug [overflow-wrap:anywhere]">{label}</span>
              {node.kind === 'sku' && <span className="block break-all font-mono text-[11px] text-muted-foreground">{node.key}</span>}
            </span>
            {tone && <span className={cn('size-2 shrink-0 rounded-full', tone)} title={`${issues.length} check${issues.length === 1 ? '' : 's'}`} />}
          </button>
        </div>
        {kids.length > 0 && open && <ul className="space-y-0.5">{kids.map((c) => render(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative p-3 pb-2">
        <Search className="pointer-events-none absolute top-1/2 left-5.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search brands, products or GTINs" placeholder="Brand, product or GTIN…" className="h-8 pl-8 text-sm" />
      </div>
      {matches?.size === 0 && <p className="px-4 py-2 text-sm text-muted-foreground">No matching brands or products.</p>}
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-auto px-2 pb-3">{ws.tree && render(ws.tree, 0)}</ul>
    </div>
  );
}
