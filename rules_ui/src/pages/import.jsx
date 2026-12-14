import React, { useMemo, useRef, useState } from 'react';
import { UploadFile } from '@duo-icons/react';
import { CheckCircle2, Download, FileArchive, FileSpreadsheet, Loader2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader, Pill } from '@/components/ui-bits.jsx';
import { api, forgetProductImages } from '@/api.js';
import { BatchPublish } from '@/components/batch-publish.jsx';
import { useWorkspace } from '@/lib/workspace.jsx';
import { cn } from '@/lib/utils';

// Rows with variant / batch / serial are qualifier levels (AI 22 -> 10 -> 21) of the product with that GTIN.
const TEMPLATE = 'sku,gtin,title,brand,category,net_content,description,country_of_origin,price_eur,image_url,pip_url,variant,batch,serial\n'
  + 'SKU-0001,2000001000373,Example Sparkling Water 500 ml,Example Brand,Beverages,500 ml,Sample description,DE,3.44,2000001000373.png,https://example.com/products/2000001000373,,,\n'
  + ',2000001000373,,Example Brand,,,,,,,https://example.com/batch/LOT1,,LOT1,\n';

const suggest = (brand) => `id.${brand.toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`;

function FilePick({ icon: Icon, title, hint, accept, file, onFile }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <button type="button" onClick={() => ref.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); e.dataTransfer.files[0] && onFile(e.dataTransfer.files[0]); }}
      className={cn('flex flex-1 items-center gap-3 rounded-xl border border-dashed p-4 text-left transition-colors hover:bg-muted/50',
        over && 'border-primary bg-accent', file && 'border-solid bg-muted/30')}>
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-5" /></span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{file ? file.name : title}</span>
        <span className="block text-xs text-muted-foreground">{file ? `${(file.size / 1024).toFixed(0)} KB · click to replace` : hint}</span>
      </span>
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
    </button>
  );
}

const ACTION = { create: ['success', 'New'], update: ['info', 'Update'], error: ['danger', 'Skipped'] };

// Bulk import: CSV (+ optional images ZIP) -> dry run -> per-brand resolver domain -> import.
export function ImportPage({ go }) {
  const ws = useWorkspace();
  const isAdmin = ws.roles.includes('corporate_admin');
  const canPublishAll = ws.canEdit('brand');
  const [csv, setCsv] = useState(null);
  const [zip, setZip] = useState(null);
  const [createBrands, setCreateBrands] = useState(true);
  const [report, setReport] = useState(null);
  const [domains, setDomains] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [onlyIssues, setOnlyIssues] = useState(false);

  const form = (apply) => {
    const f = new FormData();
    f.append('csv', csv);
    if (zip) f.append('images', zip);
    f.append('create_brands', createBrands ? '1' : '0');
    f.append('domains', JSON.stringify(Object.fromEntries(Object.entries(domains).filter(([, v]) => v.trim()))));
    f.append('apply', apply ? '1' : '0');
    return f;
  };
  const run = async (apply) => {
    setBusy(true);
    try {
      const r = await api.importProducts(ws.tid, form(apply));
      if (apply) { setDone(r); forgetProductImages(); ws.refresh(); toast.success(`Imported ${r.counts.create + r.counts.update} products`); }
      else {
        setReport(r); setDone(null);
        setDomains((d) => Object.fromEntries(r.brands.map((b) => [b.name, d[b.name] ?? b.domain ?? ''])));
      }
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const reset = () => { setReport(null); setDone(null); };
  const missingDomains = report ? report.brands.filter((b) => !(domains[b.name] || '').trim()).length : 0;
  const rows = useMemo(() => (report?.rows || []).filter((r) => !onlyIssues || r.action === 'error' || r.notes.length), [report, onlyIssues]);
  const ok = report ? report.counts.create + report.counts.update : 0;

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
    a.download = 'products-template.csv'; a.click();
  };

  return (
    <div className="rise mx-auto max-w-5xl space-y-5 p-6">
      <PageHeader title="Bulk import"
        description="Create products from a CSV, with product images in a ZIP. Each product gets a product page (gs1:pip) link from pip_url, for any language and market, and its GS1 Digital Link is generated from the brand's resolver domain."
        actions={<Button variant="outline" onClick={download}><Download className="size-4" /> CSV template</Button>} />

      {done ? (
        <Card className="items-center gap-3 p-10 text-center">
          <CheckCircle2 className="size-10 text-emerald-600" />
          <h2 className="text-lg font-semibold">{done.counts.create} products created, {done.counts.update} updated{done.counts.error ? `, ${done.counts.error} skipped` : ''}</h2>
          <p className="max-w-md text-sm text-muted-foreground">They are in the catalogue now. Nothing is live on the resolver until you publish them.</p>
          {canPublishAll && <BatchPublish skuIds={done.rows.filter((r) => r.sku_id).map((r) => r.sku_id)} label="Publish this batch" />}
          <div className="flex gap-2"><Button onClick={() => go('products')}>View products</Button><Button variant="outline" onClick={() => { reset(); setCsv(null); setZip(null); }}>Import more</Button></div>
        </Card>
      ) : (
        <>
          <Card className="gap-4 p-5">
            <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">1</span><h2 className="font-semibold">Choose files</h2></div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <FilePick icon={FileSpreadsheet} title="Products CSV" hint="Required columns: gtin, title, brand" accept=".csv,text/csv" file={csv} onFile={(f) => { setCsv(f); reset(); }} />
              <FilePick icon={FileArchive} title="Images ZIP (optional)" hint="PNG, JPEG or WebP, named as image_url" accept=".zip,application/zip" file={zip} onFile={(f) => { setZip(f); reset(); }} />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={createBrands && isAdmin} disabled={!isAdmin} onCheckedChange={(v) => { setCreateBrands(v); reset(); }} />
                Create brands that don't exist yet
                {!isAdmin && <span className="text-xs text-muted-foreground">(corporate admins only)</span>}
              </label>
              <Button className="ml-auto" disabled={!csv || busy} onClick={() => run(false)}>
                {busy && !report ? <Loader2 className="size-4 animate-spin" /> : <UploadFile className="size-4" />} Check files
              </Button>
            </div>
          </Card>

          {report && (
            <>
              <Card className="gap-4 p-5">
                <div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">2</span><h2 className="font-semibold">Resolver domain per brand</h2>
                  <Button variant="ghost" size="sm" className="ml-auto h-7 px-2 text-xs" onClick={() => setDomains((d) => Object.fromEntries(report.brands.map((b) => [b.name, d[b.name] || suggest(b.name)])))}><Wand2 className="size-3.5" /> Suggest</Button>
                </div>
                <p className="-mt-2 text-sm text-muted-foreground">Each brand serves its Digital Links from its own domain, e.g. <span className="font-mono">https://id.brandname.com/01/…</span>. The CSV's gs1_digital_link column is ignored; links are generated from these. You can change them later on the brand.</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {report.brands.map((b) => (
                    <div key={b.name} className="flex items-center gap-3 rounded-xl border p-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{b.name}</div>
                        <div className="text-xs text-muted-foreground">{b.rows} products · {b.exists ? 'existing brand' : 'new brand'}</div>
                      </div>
                      <Input aria-label={`Domain for ${b.name}`} className="h-8 w-48 font-mono text-xs" placeholder={suggest(b.name)} value={domains[b.name] || ''}
                        onChange={(e) => setDomains((d) => ({ ...d, [b.name]: e.target.value }))} />
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="gap-4 overflow-hidden p-0">
                <div className="flex flex-wrap items-center gap-3 p-5 pb-0">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">3</span><h2 className="font-semibold">Review</h2>
                  <Pill tone="success">{report.counts.create} new</Pill>
                  {report.counts.update > 0 && <Pill tone="info">{report.counts.update} updated</Pill>}
                  {report.counts.error > 0 && <Pill tone="danger">{report.counts.error} skipped</Pill>}
                  <span className="text-xs text-muted-foreground">{report.rows.filter((r) => r.image).length} images matched</span>
                  <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={onlyIssues} onCheckedChange={setOnlyIssues} /> Only rows with issues</label>
                </div>
                <div className="max-h-96 overflow-auto border-y">
                  <Table>
                    <TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="pl-5">Row</TableHead><TableHead>GTIN-14</TableHead><TableHead>Title</TableHead><TableHead>Brand</TableHead><TableHead>Result</TableHead><TableHead className="pr-5">Notes</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {rows.length === 0 && <TableRow><TableCell colSpan={6} className="h-20 text-center text-muted-foreground">No rows with issues.</TableCell></TableRow>}
                      {rows.map((r) => (
                        <TableRow key={r.row}>
                          <TableCell className="pl-5 tabular-nums text-muted-foreground">{r.row}</TableCell>
                          <TableCell className="font-mono text-xs">{r.gtin || '—'}{r.qualifiers && <span className="text-muted-foreground">/{r.qualifiers}</span>}</TableCell>
                          <TableCell className="max-w-64 truncate">{r.title}</TableCell>
                          <TableCell>{r.brand}</TableCell>
                          <TableCell><Pill tone={ACTION[r.action][0]}>{ACTION[r.action][1]}</Pill></TableCell>
                          <TableCell className="pr-5 text-xs text-muted-foreground">{[...r.problems, ...r.notes].join(' · ') || (r.image ? 'Image matched' : '')}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex flex-wrap items-center gap-3 p-5 pt-0">
                  {missingDomains > 0 && <span className="text-xs text-muted-foreground">{missingDomains} brand{missingDomains > 1 ? 's' : ''} without a domain: Digital Links stay empty until you set one.</span>}
                  <Button className="ml-auto" disabled={busy || ok === 0} onClick={() => run(true)}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : null} Import {ok} product{ok === 1 ? '' : 's'}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
