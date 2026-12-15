import React, { useEffect, useMemo, useState } from 'react';
import { FileText } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { PageHeader, Pill } from '@/components/ui-bits.jsx';
import { QrImage } from '@/components/qr-code.jsx';
import { Problems, QrPanel, StyleEditor } from '@/components/qr-panel.jsx';
import { api } from '@/api.js';
import { DEFAULT_STYLE, guidelineFor, hasError, safeFileName, styleProblems } from '@/lib/qr.js';
import { makePdf, renderQr, svgToPng } from '@/lib/qr-render.js';
import { useWorkspace } from '@/lib/workspace.jsx';
import { cn } from '@/lib/utils';

// Edits one guideline (corporate or brand): style, plus "mandatory for all brands" at corporate level.
function GuidelineCard({ title, hint, scope, settings, canEdit, corporate, locked, onSaved }) {
  const saved = settings?.qr;
  const [style, setStyle] = useState({ ...DEFAULT_STYLE, ...(saved?.style || {}) });
  const [enforce, setEnforce] = useState(!!saved?.enforce);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setStyle({ ...DEFAULT_STYLE, ...(saved?.style || {}) });
    setEnforce(!!saved?.enforce);
  }, [scope.id, JSON.stringify(saved)]); // eslint-disable-line react-hooks/exhaustive-deps
  const problems = styleProblems(style);
  const dirty = JSON.stringify({ style, enforce }) !== JSON.stringify({ style: { ...DEFAULT_STYLE, ...(saved?.style || {}) }, enforce: !!saved?.enforce });
  const save = async (qr) => {
    setBusy(true);
    try { await api.setSettings(onSaved.tid, scope.id, { qr }); onSaved.reload(); toast.success(qr ? 'Guideline saved' : 'Guideline removed'); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const off = !canEdit || locked;
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {saved ? <Pill tone="success">Active</Pill> : <Pill tone="muted">Not set</Pill>}
      </div>
      <div className="flex gap-4">
        <div className="shrink-0 self-start rounded-xl border bg-white p-2">
          <QrImage data="https://id.example.com/01/09506000134352" style={style} size={120} />
        </div>
        <div className="min-w-0 flex-1"><StyleEditor style={style} onChange={setStyle} disabled={off} /></div>
      </div>
      {corporate && (
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={enforce} onCheckedChange={setEnforce} disabled={off} />
          Mandatory for all brands <span className="text-xs text-muted-foreground">(brands can&apos;t design freely)</span>
        </label>
      )}
      <Problems problems={problems} />
      {locked && <p className="text-xs text-muted-foreground">The corporate guideline is mandatory, so brands cannot set their own.</p>}
      {canEdit && !locked && (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy || hasError(problems) || (!dirty && !!saved)} onClick={() => save({ style, ...(corporate ? { enforce } : {}) })}>Save guideline</Button>
          {saved && <Button size="sm" variant="outline" disabled={busy} onClick={() => save(null)}>Remove</Button>}
        </div>
      )}
    </Card>
  );
}

// QR codes for every product of a brand, with guidelines and exports (SVG/PNG per code, PDF sheet for all).
export function QrCodesPage({ go, arg }) {
  const ws = useWorkspace();
  const brands = useMemo(() => ws.scopes.filter((s) => s.kind === 'brand'), [ws.scopes]);
  const argBrand = brands.find((b) => b.id === arg)?.id || ws.scopeById[arg]?.parent_id;
  const [brandId, setBrandId] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const active = brands.find((b) => b.id === (brandId || argBrand))?.id || brands[0]?.id;

  if (!ws.tree) return <div className="space-y-3 p-6"><Skeleton className="h-9 w-64" /><Skeleton className="h-96" /></div>;

  const tenantSettings = ws.views[ws.tree.id]?.settings;
  const brandView = active ? ws.views[active] : null;
  const guide = guidelineFor(tenantSettings, brandView?.settings);
  const style = { ...DEFAULT_STYLE, ...(guide?.style || {}) };
  const skus = ws.scopes.filter((s) => s.kind === 'sku' && s.parent_id === active);
  const withLink = skus.filter((s) => ws.views[s.id]?.digitalLink);
  const reload = Object.assign(() => ws.refresh(), {});
  const onSaved = { tid: ws.tid, reload };

  const sheet = async () => {
    setBusy(true);
    try {
      const items = [];
      for (const s of withLink) {
        const v = ws.views[s.id];
        const { svg } = await renderQr(v.digitalLink, style);
        items.push({ png: await svgToPng(svg), title: s.name, caption: v.digitalLink.replace('https://', '') });
      }
      makePdf(items, 30, `${safeFileName(ws.scopeById[active].name)}-qr-codes.pdf`);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="rise mx-auto max-w-7xl space-y-5 p-6">
      <PageHeader
        title="QR codes"
        description="GS1 Digital Link QR codes for your products. The code holds the product's Digital Link, so a scan goes through the resolver."
        actions={<Button variant="outline" disabled={busy || !withLink.length} onClick={sheet}>
          <FileText className="size-4" /> {busy ? 'Making PDF…' : `Printable PDF (${withLink.length})`}
        </Button>}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <GuidelineCard title="Corporate guideline" hint="The look of every code, set once for all brands."
          scope={ws.tree} settings={tenantSettings} canEdit={ws.canEdit('tenant')} corporate onSaved={onSaved} />
        {brandView ? (
          <GuidelineCard title={`${brandView.scope.name} guideline`} hint="Optional brand look, used when the corporate guideline is not mandatory."
            scope={brandView.scope} settings={brandView.settings} canEdit={ws.canEdit('brand')}
            locked={!!tenantSettings?.qr?.enforce} onSaved={onSaved} />
        ) : <Card className="p-4 text-sm text-muted-foreground">Create a brand to set a brand guideline.</Card>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {brands.map((b) => (
            <button key={b.id} onClick={() => setBrandId(b.id)}
              className={cn('rounded-md px-3 py-1 text-sm transition-all', active === b.id ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {b.name}
            </button>
          ))}
        </div>
        <span className="text-sm text-muted-foreground">
          {guide ? `Using the ${guide.source} guideline` : 'No guideline set, using the default style'}
        </span>
      </div>

      {brandView && !brandView.settings?.domain && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          This brand has no resolver domain yet, so no Digital Links can be generated.{' '}
          <button className="underline" onClick={() => go('studio', active)}>Set the domain on the brand</button>.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {skus.map((s) => {
          const v = ws.views[s.id];
          return (
            <Card key={s.id} className="flex flex-col items-center gap-2 p-4 text-center">
              <div className="rounded-xl border bg-white p-2">
                {v?.digitalLink ? <QrImage data={v.digitalLink} style={style} size={140} />
                  : <div className="flex size-[140px] items-center justify-center text-xs text-muted-foreground">No domain</div>}
              </div>
              <div className="min-w-0 max-w-full">
                <div className="truncate text-sm font-medium">{s.name}</div>
                <div className="font-mono text-xs text-muted-foreground">{s.key}</div>
              </div>
              <Button size="sm" variant="outline" disabled={!v?.digitalLink} onClick={() => setOpen(s.id)}>Export…</Button>
            </Card>
          );
        })}
        {!skus.length && <p className="col-span-full text-sm text-muted-foreground">This brand has no products yet.</p>}
      </div>

      {/* TODO (coming): unique / serialised QR codes (GTIN + AI 21 per item, in bulk). The generator already encodes any
          scope's Digital Link, so serial levels will plug in here. */}
      <p className="text-xs text-muted-foreground">Coming next: unique, serialised QR codes (one per item).</p>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{open && ws.scopeById[open]?.name}</DialogTitle>
            <DialogDescription>Export as SVG, PNG or a printable PDF.</DialogDescription>
          </DialogHeader>
          {open && ws.views[open] && <QrPanel view={ws.views[open]} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
