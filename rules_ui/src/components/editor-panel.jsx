import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, FilePlus2, Pencil, RotateCcw, Trash2, TriangleAlert } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Pill } from '@/components/ui-bits.jsx';
import { cn } from '@/lib/utils';
import { api } from '@/api.js';
import { DetailsSection } from '@/components/details-section.jsx';
import { LinkTypeSelect, linkTypeLabel, linkTypesOf } from '@/components/link-type-select.jsx';
import { PageBuilder } from '@/components/page-builder.jsx';
import { PhonePreview } from '@/components/phone-preview.jsx';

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

// The default link type is picked from the GS1 list. On a product it must already have a link: if not, the value is
// held back and the manager is asked to add that link first (a default with nothing behind it would serve nothing).
function DefaultTypeField({ item, value, meta, disabled, missing, onPick, onClear, onAdd, onCreatePage }) {
  const hasTemplate = (t) => linkTypesOf(meta).find((x) => x.linktype === t)?.template;
  return (
    <div className={cn('rounded-xl border p-3 transition-colors', item?.inherited && 'border-dashed bg-muted/40')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label className="text-sm">Default link type</Label>
        <Origin item={item} />
      </div>
      <div className="flex gap-1.5">
        <LinkTypeSelect value={missing || value} meta={meta} disabled={disabled} onChange={onPick}
          className={cn('h-8 w-full', item?.inherited && !missing && 'text-muted-foreground')} />
        {item && !item.inherited && !disabled && (
          <Button variant="ghost" size="icon" className="size-8" title="Use the inherited value" onClick={onClear}><RotateCcw className="size-3.5" /></Button>
        )}
      </div>
      {missing ? (
        <div className="mt-2 space-y-2 rounded-lg border border-amber-300/60 bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="flex gap-1.5"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <span>This product has no <b>{linkTypeLabel(meta, missing)}</b> link yet. Add one and it becomes the default.</span></p>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onAdd}>Add a link</Button>
            {hasTemplate(missing) && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onCreatePage}><FilePlus2 className="size-3" /> Create a page</Button>}
          </div>
        </div>
      ) : <p className="mt-1.5 text-xs text-muted-foreground">Served when the visitor does not ask for a specific type.</p>}
    </div>
  );
}

// Edit surface. Inherited values are muted and labelled; "Override" copies one down to this level.
export function EditorPanel({ tid, view, selectedLink, canEdit, reload, meta }) {
  const [link, setLink] = useState(EMPTY);
  const [linkId, setLinkId] = useState(null);
  const [pendingDefault, setPendingDefault] = useState('');
  const [builder, setBuilder] = useState(null); // link type whose template page is being built
  const [showPreview, setShowPreview] = useState(false);
  const [sub, setSub] = useState('rules');
  const { effective, scope, ownRules } = view;
  const rule = (k) => effective.rules[k];

  const startEdit = (l) => {
    setLink({ linktype: l.linktype, href: l.href, title: l.title, language: l.language || '', market: l.market || '' });
    setLinkId(l.inherited ? null : l.id); // editing an inherited link creates this level's override
    setSub('links');
  };
  useEffect(() => {
    const l = selectedLink && effective.links.find((x) => x.id === selectedLink);
    if (l) startEdit(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLink]);
  useEffect(() => { setLink(EMPTY); setLinkId(null); setPendingDefault(''); setShowPreview(false); setSub('rules'); }, [scope.id]);

  const guard = async (fn, ok) => {
    try { await fn(); ok && toast.success(ok); reload(); } catch (e) { toast.error(e.message); }
  };
  const saveRule = (patch) => guard(() => api.setRules(tid, scope.id, { ...ownRules, ...patch }), 'Rule saved');
  const clearRule = (k) => {
    const { [k]: _gone, ...rest } = ownRules;
    return guard(() => api.setRules(tid, scope.id, rest), 'Using the inherited value again');
  };
  const isProduct = scope.kind === 'sku' || scope.kind === 'qualifier';
  const pickDefault = (v) => {
    if (isProduct && !effective.links.some((l) => l.linktype === v)) { setPendingDefault(v); return; }
    setPendingDefault('');
    saveRule({ defaultLinktype: v });
  };
  const settleDefault = async (linktype) => {
    if (pendingDefault && pendingDefault === linktype) {
      setPendingDefault('');
      try { await api.setRules(tid, scope.id, { ...ownRules, defaultLinktype: linktype }); toast.success('Default link type saved'); } catch (e) { toast.error(e.message); }
    }
  };
  const set = (k) => (e) => setLink((l) => ({ ...l, [k]: e.target.value }));
  const ff = rule('finalFallback');
  const hasDetails = scope.kind !== 'tenant';

  return (
    <div className="space-y-6">
      {!canEdit && <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">You can view this level but not change it with your role.</div>}
      <Tabs value={sub} onValueChange={setSub} className="gap-5">
      <TabsList className={cn('grid w-full', hasDetails ? 'grid-cols-3' : 'grid-cols-2')}>
        {hasDetails && <TabsTrigger value="details">Details</TabsTrigger>}
        <TabsTrigger value="rules">Rules</TabsTrigger>
        <TabsTrigger value="links">Links <span className="text-xs text-muted-foreground">{effective.links.length}</span></TabsTrigger>
      </TabsList>
      {hasDetails && <TabsContent value="details"><DetailsSection tid={tid} view={view} canEdit={canEdit} reload={reload} /></TabsContent>}
      <TabsContent value="rules">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rules</h3>
        <DefaultTypeField item={rule('defaultLinktype')} value={rule('defaultLinktype')?.value || ''} meta={meta}
          disabled={!canEdit} missing={pendingDefault} onPick={pickDefault}
          onClear={() => { setPendingDefault(''); clearRule('defaultLinktype'); }}
          onAdd={() => { setLink({ ...EMPTY, linktype: pendingDefault }); setLinkId(null); setSub('links'); }}
          onCreatePage={() => setBuilder(pendingDefault)} />
        <RuleField label="Fallback language" item={rule('fallbackLanguage')} value={rule('fallbackLanguage')?.value || ''}
          disabled={!canEdit} placeholder="en" hint="Used when no link matches the visitor's language."
          onSave={(v) => saveRule({ fallbackLanguage: v })} onClear={() => clearRule('fallbackLanguage')} />
        <RuleField label="Final fallback (URL)" item={ff} value={ff?.value.href || ''}
          disabled={!canEdit} placeholder="https://…" hint="Served when nothing else matches."
          onSave={(v) => saveRule({ finalFallback: { href: v, title: ff?.value.title || 'Fallback' } })} onClear={() => clearRule('finalFallback')} />
        <p className="text-xs text-muted-foreground">Narrowing order is fixed: Media type → Language → Market.</p>
      </section>
      </TabsContent>

      <TabsContent value="links" className="space-y-7">
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Links ({effective.links.length})</h3>
        {effective.links.length === 0 && <p className="text-sm text-muted-foreground">No links yet. Add one below.</p>}
        {effective.links.map((l) => (
          <div key={l.id} className={cn('group rounded-xl border p-3 transition-shadow hover:shadow-sm', l.inherited && 'border-dashed bg-muted/40 text-muted-foreground', linkId === l.id && 'ring-2 ring-ring/60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-foreground">{l.title}</div>
                <div className="truncate text-xs">{l.href}</div>
              </div>
              <Pill tone="info">{linkTypeLabel(meta, l.linktype)}</Pill>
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
          <section className="space-y-4 rounded-3xl bg-muted/50 p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{linkId ? 'Edit link' : 'Add or override a link'}</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Link type</Label><LinkTypeSelect value={link.linktype} meta={meta} onChange={(v) => setLink((l) => ({ ...l, linktype: v }))} /></div>
              <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Title</Label><Input value={link.title} onChange={set('title')} /></div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">URL</Label>
                {linkTypesOf(meta).find((x) => x.linktype === link.linktype)?.template && (
                  <button type="button" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline" onClick={() => setBuilder(link.linktype)}>
                    <FilePlus2 className="size-3" /> No page yet? Create one
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <Input value={link.href} onChange={(e) => { set('href')(e); }} placeholder="https://…" />
                <Button type="button" variant={showPreview ? 'secondary' : 'outline'} size="icon" className="shrink-0" title="Preview on a phone"
                  disabled={!/^https?:\/\//.test(link.href)} onClick={() => setShowPreview((v) => !v)}>
                  {showPreview ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>
              {showPreview && /^https?:\/\//.test(link.href) && <div className="pt-2"><PhonePreview url={link.href} width={230} /></div>}
            </div>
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
              <Button className="flex-1" onClick={() => guard(async () => { await api.putLink(tid, scope.id, link, linkId); await settleDefault(link.linktype); setLink(EMPTY); setLinkId(null); setShowPreview(false); }, 'Link saved')}>Save link</Button>
              {(linkId || link.href || link.title) && <Button variant="ghost" onClick={() => { setLink(EMPTY); setLinkId(null); }}>Cancel</Button>}
            </div>
          </section>
        </>
      )}
      </TabsContent>
      </Tabs>
      {builder && (
        <PageBuilder open tid={tid} scope={scope} settings={view.settings} linktype={builder} meta={meta}
          onOpenChange={(o) => !o && setBuilder(null)}
          onSaved={async (lt) => { await settleDefault(lt); reload(); }} />
      )}
    </div>
  );
}
