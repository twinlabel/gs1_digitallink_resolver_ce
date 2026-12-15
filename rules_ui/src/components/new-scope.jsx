import React, { useState } from 'react';
import { Plus } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/api.js';
import { useWorkspace } from '@/lib/workspace.jsx';
import { gtinProblem, QUALIFIER_AIS, qualifierProblem } from '@/lib/gs1.js';

const CHILD = { tenant: 'brand', brand: 'sku', sku: 'qualifier', qualifier: 'qualifier' };
const COPY = {
  brand: { title: 'New brand', hint: 'Brands inherit from the corporation and can override its rules.' },
  sku: { title: 'New product', hint: 'A product is identified by its 14-digit GTIN (AI 01). The check digit is validated.' },
  qualifier: { title: 'New batch, variant or serial level', hint: 'Qualifiers follow the standard order 22 → 10 → 21.' },
};

// Creates the next level under `parent`. Qualifier levels can also be bulk-imported (variant/batch/serial columns).
export function NewScopeDialog({ parent, open, onOpenChange, onCreated }) {
  const ws = useWorkspace();
  const kind = parent ? CHILD[parent.kind] : null;
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [ai, setAi] = useState('10');
  const [busy, setBusy] = useState(false);
  if (!parent) return null;
  // Below a qualifier only deeper levels are allowed: 22 -> 10 -> 21.
  const parentAi = parent.kind === 'qualifier' ? parent.key.split('=')[0] : null;
  const allowed = QUALIFIER_AIS.filter(([v]) => !parentAi || QUALIFIER_AIS.findIndex(([x]) => x === v) > QUALIFIER_AIS.findIndex(([x]) => x === parentAi));
  const activeAi = allowed.some(([v]) => v === ai) ? ai : allowed[0]?.[0];
  const problem = kind === 'sku' ? gtinProblem(key) : kind === 'qualifier' ? qualifierProblem(activeAi, key) : null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { parent_id: parent.id, kind, name: name.trim(), key: kind === 'qualifier' ? `${activeAi}=${key.trim()}` : kind === 'sku' ? key.trim() : null };
    try {
      const r = await api.createScope(ws.tid, body);
      if (r?.error) throw new Error(r.error);
      toast.success(`${COPY[kind].title.replace('New ', '')} created`);
      onOpenChange(false); setName(''); setKey('');
      ws.refresh();
      onCreated?.(r);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{COPY[kind].title}</DialogTitle>
            <DialogDescription>Under {parent.name}. {COPY[kind].hint}</DialogDescription>
          </DialogHeader>
          {kind === 'qualifier' && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Qualifier type</Label>
              <div className="grid grid-cols-3 gap-2">
                {QUALIFIER_AIS.map(([v, l]) => (
                  <button type="button" key={v} onClick={() => setAi(v)} disabled={!allowed.some(([x]) => x === v)}
                    className={`rounded-lg border px-2 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${activeAi === v ? 'border-ring bg-accent font-medium text-accent-foreground' : 'hover:bg-muted'}`}>
                    <div className="font-mono text-xs text-muted-foreground">AI {v}</div>{l}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind !== 'brand' && (
            <div className="space-y-1.5">
              <Label htmlFor="ns-key" className="text-xs text-muted-foreground">{kind === 'sku' ? 'GTIN (14 digits)' : 'Value'}</Label>
              <Input id="ns-key" required value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" placeholder={kind === 'sku' ? '07350000000016' : 'LOT2026'} autoFocus aria-invalid={!!problem} />
              {problem && <p className="text-xs text-destructive">{problem}</p>}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ns-name" className="text-xs text-muted-foreground">Name {kind === 'qualifier' && '(optional)'}</Label>
            <Input id="ns-name" required={kind !== 'qualifier'} value={name} onChange={(e) => setName(e.target.value)} autoFocus={kind === 'brand'} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || !!problem}>{busy ? 'Creating…' : 'Create'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewScopeButton({ parent, canEdit, ...props }) {
  const [open, setOpen] = useState(false);
  const kind = parent ? CHILD[parent.kind] : null;
  if (!parent || !canEdit) return null;
  const label = { brand: 'Add brand', sku: 'Add product', qualifier: 'Add batch / serial' }[kind];
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} {...props}><Plus className="size-4" /> {label}</Button>
      <NewScopeDialog parent={parent} open={open} onOpenChange={setOpen} />
    </>
  );
}
