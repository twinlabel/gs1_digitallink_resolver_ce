import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/api.js';
import { useWorkspace } from '@/lib/workspace.jsx';

const CHILD = { tenant: 'brand', brand: 'sku', sku: 'qualifier', qualifier: 'qualifier' };
const COPY = {
  brand: { title: 'New brand', hint: 'Brands inherit from the corporation and can override its rules.' },
  sku: { title: 'New product', hint: 'A product is identified by its 14-digit GTIN (AI 01). Check digits are not validated yet.' },
  qualifier: { title: 'New batch, variant or serial level', hint: 'Qualifiers follow the standard order 22 → 10 → 21.' },
};

// Creates the next level under `parent`. TODO (coming): GTIN check-digit validation and CSV import.
export function NewScopeDialog({ parent, open, onOpenChange, onCreated }) {
  const ws = useWorkspace();
  const kind = parent ? CHILD[parent.kind] : null;
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [ai, setAi] = useState('10');
  const [busy, setBusy] = useState(false);
  if (!parent) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { parent_id: parent.id, kind, name: name.trim(), key: kind === 'qualifier' ? `${ai}=${key.trim()}` : kind === 'sku' ? key.trim() : null };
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
                {[['22', 'Variant'], ['10', 'Batch/lot'], ['21', 'Serial']].map(([v, l]) => (
                  <button type="button" key={v} onClick={() => setAi(v)}
                    className={`rounded-lg border px-2 py-2 text-sm transition-colors ${ai === v ? 'border-ring bg-accent font-medium text-accent-foreground' : 'hover:bg-muted'}`}>
                    <div className="font-mono text-xs text-muted-foreground">AI {v}</div>{l}
                  </button>
                ))}
              </div>
            </div>
          )}
          {kind !== 'brand' && (
            <div className="space-y-1.5">
              <Label htmlFor="ns-key" className="text-xs text-muted-foreground">{kind === 'sku' ? 'GTIN (14 digits)' : 'Value'}</Label>
              <Input id="ns-key" required value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" placeholder={kind === 'sku' ? '07350000000016' : 'LOT2026'} autoFocus />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="ns-name" className="text-xs text-muted-foreground">Name {kind === 'qualifier' && '(optional)'}</Label>
            <Input id="ns-name" required={kind !== 'qualifier'} value={name} onChange={(e) => setName(e.target.value)} autoFocus={kind === 'brand'} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create'}</Button>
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
