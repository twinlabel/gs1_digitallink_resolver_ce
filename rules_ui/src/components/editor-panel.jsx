import React, { useEffect, useState } from 'react';
import { Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Pill } from '@/components/ui-bits.jsx';
import { cn } from '@/lib/utils';
import { api } from '@/api.js';
import { DetailsSection } from '@/components/details-section.jsx';

const EMPTY = { linktype: 'gs1:pip', href: '', title: '', language: '', market: '' };

function Origin({ item }) {
  if (!item) return <span className="text-xs text-muted-foreground">Not set</span>;
  return item.inherited
    ? <Pill tone="muted">Inherited from {item.origin_name}</Pill>
    : <Pill tone="info">Set here</Pill>;
}

function RuleField({ label, hint, value, item, disabled, placeholder, onSave, onClear }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className={cn('rounded-xl border p-3 transition-colors', item?.inherited && 'border-dashed bg-muted/40')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label className="text-sm">{label}</Label>
        <Origin item={item} />
      </div>
      <div className="flex gap-1.5">
        <Input value={draft} disabled={disabled} placeholder={placeholder} className={cn('h-8', item?.inherited && 'text-muted-foreground')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== value && onSave(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        {item && !item.inherited && !disabled && (
          <Button variant="ghost" size="icon" className="size-8" title="Use the inherited value" onClick={onClear}><RotateCcw className="size-3.5" /></Button>
        )}
      </div>
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// Edit surface. Inherited values are muted and labelled; "Override" copies one down to this level.
export function EditorPanel({ tid, view, selectedLink, canEdit, reload, meta }) {
  const [link, setLink] = useState(EMPTY);
  const [linkId, setLinkId] = useState(null);
  const { effective, scope, ownRules } = view;
  const rule = (k) => effective.rules[k];

  const startEdit = (l) => {
    setLink({ linktype: l.linktype, href: l.href, title: l.title, language: l.language || '', market: l.market || '' });
    setLinkId(l.inherited ? null : l.id); // editing an inherited link creates this level's override
  };
  useEffect(() => {
    const l = selectedLink && effective.links.find((x) => x.id === selectedLink);
    if (l) startEdit(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLink]);
  useEffect(() => { setLink(EMPTY); setLinkId(null); }, [scope.id]);

  const guard = async (fn, ok) => {
    try { await fn(); ok && toast.success(ok); reload(); } catch (e) { toast.error(e.message); }
  };
  const saveRule = (patch) => guard(() => api.setRules(tid, scope.id, { ...ownRules, ...patch }), 'Rule saved');
  const clearRule = (k) => {
    const { [k]: _gone, ...rest } = ownRules;
    return guard(() => api.setRules(tid, scope.id, rest), 'Using the inherited value again');
  };
  const set = (k) => (e) => setLink((l) => ({ ...l, [k]: e.target.value }));
  const ff = rule('finalFallback');

  return (
    <div className="space-y-5">
      {!canEdit && <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">You can view this level but not change it with your role.</div>}
      <DetailsSection tid={tid} view={view} canEdit={canEdit} reload={reload} />
      {scope.kind !== 'tenant' && <Separator />}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rules</h3>
        <RuleField label="Default link type" item={rule('defaultLinktype')} value={rule('defaultLinktype')?.value || ''}
          disabled={!canEdit} placeholder="gs1:pip" hint="Served when the visitor does not ask for a specific type."
          onSave={(v) => saveRule({ defaultLinktype: v })} onClear={() => clearRule('defaultLinktype')} />
        <RuleField label="Fallback language" item={rule('fallbackLanguage')} value={rule('fallbackLanguage')?.value || ''}
          disabled={!canEdit} placeholder="en" hint="Used when no link matches the visitor's language."
          onSave={(v) => saveRule({ fallbackLanguage: v })} onClear={() => clearRule('fallbackLanguage')} />
        <RuleField label="Final fallback (URL)" item={ff} value={ff?.value.href || ''}
          disabled={!canEdit} placeholder="https://…" hint="Served when nothing else matches."
          onSave={(v) => saveRule({ finalFallback: { href: v, title: ff?.value.title || 'Fallback' } })} onClear={() => clearRule('finalFallback')} />
        <p className="text-xs text-muted-foreground">Narrowing order is fixed: Media type → Language → Market.</p>
      </section>

      <Separator />
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Links ({effective.links.length})</h3>
        {effective.links.length === 0 && <p className="text-sm text-muted-foreground">No links yet. Add one below.</p>}
        {effective.links.map((l) => (
          <div key={l.id} className={cn('group rounded-xl border p-3 transition-shadow hover:shadow-sm', l.inherited && 'border-dashed bg-muted/40 text-muted-foreground', linkId === l.id && 'ring-2 ring-ring/60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-foreground">{l.title}</div>
                <div className="truncate text-xs">{l.href}</div>
              </div>
              <Pill tone="info">{l.linktype.replace('gs1:', '')}</Pill>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <Pill tone="muted">{l.language || 'any language'}</Pill>
              <Pill tone="muted">{l.market || 'any market'}</Pill>
              <Origin item={l} />
              {canEdit && (
                <span className="ml-auto flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => startEdit(l)}><Pencil className="size-3" /> {l.inherited ? 'Override' : 'Edit'}</Button>
                  {!l.inherited && (
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                      onClick={() => guard(() => api.deleteLink(tid, scope.id, l.id), 'Link deleted')}><Trash2 className="size-3" /></Button>
                  )}
                </span>
              )}
            </div>
          </div>
        ))}
      </section>

      {canEdit && (
        <>
          <Separator />
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{linkId ? 'Edit link' : 'Add or override a link'}</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Link type</Label><Input value={link.linktype} onChange={set('linktype')} /></div>
              <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Title</Label><Input value={link.title} onChange={set('title')} /></div>
            </div>
            <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">URL</Label><Input value={link.href} onChange={set('href')} placeholder="https://…" /></div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Language (empty = any)</Label>
                <Input value={link.language} list="langs-ed" onChange={set('language')} placeholder="sv" />
                <datalist id="langs-ed">{Object.keys(meta?.languages || {}).filter((l) => l !== 'und').map((l) => <option key={l} value={l} />)}</datalist>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Market (empty = any)</Label>
                <Input value={link.market} maxLength={2} onChange={(e) => setLink((l) => ({ ...l, market: e.target.value.toUpperCase() }))} placeholder="SE" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => guard(async () => { await api.putLink(tid, scope.id, link, linkId); setLink(EMPTY); setLinkId(null); }, 'Link saved')}>Save link</Button>
              {(linkId || link.href || link.title) && <Button variant="ghost" onClick={() => { setLink(EMPTY); setLinkId(null); }}>Cancel</Button>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
