import React, { useEffect, useState } from 'react';
import { Check, Copy } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ProductImage } from '@/components/product-image.jsx';
import { api } from '@/api.js';

export function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 px-2 text-xs"
      onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {done ? 'Copied' : label}
    </Button>
  );
}

const PRODUCT_ROWS = [
  ['category', 'Category'], ['net_content', 'Net content'], ['country_of_origin', 'Country of origin'],
  ['price_eur', 'Price (EUR)'], ['sku', 'Internal SKU'],
];

// Brand: the brand's own resolver domain. Product/batch: the generated GS1 Digital Link and imported product data.
export function DetailsSection({ tid, view, canEdit, reload }) {
  const { scope, settings = {}, digitalLink } = view;
  const [domain, setDomain] = useState(settings.domain || '');
  useEffect(() => setDomain(settings.domain || ''), [settings.domain, scope.id]);

  if (scope.kind === 'brand') {
    const save = async () => {
      if (domain === (settings.domain || '')) return;
      try { await api.setSettings(tid, scope.id, { domain }); toast.success(domain ? 'Resolver domain saved' : 'Resolver domain removed'); reload(); }
      catch (e) { toast.error(e.message); setDomain(settings.domain || ''); }
    };
    return (
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Resolver domain</h3>
        <div className="rounded-xl border p-3">
          <Label className="text-sm">Brand domain</Label>
          <Input value={domain} disabled={!canEdit} placeholder="id.brandname.com" className="mt-1.5 h-8 font-mono text-xs"
            onChange={(e) => setDomain(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          <p className="mt-1.5 text-xs text-muted-foreground">
            The host name this brand's QR codes and Digital Links use, e.g. <span className="font-mono">https://{domain || 'id.brandname.com'}/01/&lt;GTIN&gt;</span>.
            The domain must point at your resolver; the layer only generates the links.
          </p>
        </div>
      </section>
    );
  }

  if (scope.kind !== 'sku' && scope.kind !== 'qualifier') return null;
  const rows = PRODUCT_ROWS.filter(([k]) => settings[k]);
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">GS1 Digital Link</h3>
      <div className="rounded-xl border p-3">
        {digitalLink ? (
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-md bg-muted px-2 py-1 text-xs break-all">{digitalLink}</code>
            <CopyButton text={digitalLink} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Set the brand's resolver domain to generate this product's Digital Link.</p>
        )}
      </div>
      {scope.kind === 'sku' && (settings.image_name || rows.length > 0 || settings.description) && (
        <div className="flex gap-3 rounded-xl border p-3">
          <ProductImage tid={tid} sid={scope.id} has={!!settings.image_name} size={72} />
          <div className="min-w-0 flex-1 space-y-1 text-xs">
            {settings.description && <p className="mb-1.5 text-sm text-muted-foreground">{settings.description}</p>}
            {rows.map(([k, l]) => (
              <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{l}</span><span className="truncate font-medium">{settings[k]}</span></div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
