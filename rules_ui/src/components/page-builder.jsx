import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PhonePreview } from '@/components/phone-preview.jsx';
import { LinkTypeSelect, linkTypesOf } from '@/components/link-type-select.jsx';
import { api } from '@/api.js';

const ANY = '__any__';
let templatesCache;
const loadTemplates = () => (templatesCache ||= api.pageTemplates().catch((e) => { templatesCache = null; throw e; }));

// Starting text so a brand manager never faces an empty form.
const prefill = (linktype, scope, settings) => (linktype === 'gs1:pip'
  ? { headline: scope.name, description: settings?.description || '' }
  : { headline: '' });

// Builds a page from a GS1 template for products whose own website lacks the information. Saving writes the page
// and the matching link (same link-type/language key, so editing again overrides it), served by the rules-service.
export function PageBuilder({ open, onOpenChange, tid, scope, settings, linktype: initialType, meta, onSaved }) {
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState('');
  const [linktype, setLinktype] = useState(initialType || 'gs1:pip');
  const [language, setLanguage] = useState('');
  const [content, setContent] = useState({});
  const [saved, setSaved] = useState([]);
  const [html, setHtml] = useState('');
  const [busy, setBusy] = useState(false);
  const tpl = templates?.[linktype];
  const exists = saved.some((p) => p.linktype === linktype && (p.language || '') === language);

  useEffect(() => {
    if (!open) return;
    setLinktype(initialType || 'gs1:pip');
    setError('');
    Promise.all([loadTemplates(), api.pages(tid, scope.id)])
      .then(([t, p]) => { setTemplates(t); setSaved(p); })
      .catch((e) => setError(e.message));
  }, [open, tid, scope.id, initialType]);

  useEffect(() => {
    const found = saved.find((p) => p.linktype === linktype && (p.language || '') === language);
    setContent(found ? found.content : prefill(linktype, scope, settings));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linktype, language, saved]);

  const timer = useRef();
  useEffect(() => {
    if (!open || !tpl) return undefined;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api.renderPage(tid, scope.id, linktype, { content, language }).then((r) => setHtml(r.html)).catch((e) => setError(e.message));
    }, 350);
    return () => clearTimeout(timer.current);
  }, [open, tpl, content, language, linktype, tid, scope.id]);

  const types = useMemo(() => linkTypesOf(meta).filter((t) => templates?.[t.linktype]), [meta, templates]);
  const languages = Object.entries(meta?.languages || {}).filter(([c]) => c !== 'und');

  const save = async () => {
    setBusy(true);
    try {
      await api.putPage(tid, scope.id, linktype, { content, language });
      toast.success(exists ? 'Page updated' : 'Page created and linked');
      onSaved?.(linktype);
      onOpenChange(false);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.deletePage(tid, scope.id, linktype, language);
      toast.success('Page and link removed');
      onSaved?.(linktype);
      onOpenChange(false);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Create a page from a template</DialogTitle>
          <DialogDescription>
            For when the product's own website lacks this information. The page is hosted here and linked with the right GS1 link type.
          </DialogDescription>
        </DialogHeader>
        {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
        {!tpl && !error && <p className="text-sm text-muted-foreground">Loading templates…</p>}
        {tpl && (
          <div className="grid gap-6 md:grid-cols-[1fr_17rem]">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Link type</Label>
                  <LinkTypeSelect value={linktype} meta={{ linkTypes: types }} onChange={setLinktype} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Language of the page</Label>
                  <Select value={language || ANY} onValueChange={(v) => setLanguage(v === ANY ? '' : v)}>
                    <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Any language</SelectItem>
                      {languages.map(([c, n]) => <SelectItem key={c} value={c}>{n} ({c})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{tpl.intro}</p>
              {tpl.fields.map((fld) => (
                <div key={fld.key} className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">{fld.label}{fld.required && ' *'}</Label>
                  {fld.kind === 'text' || fld.kind === 'url'
                    ? <Input value={content[fld.key] || ''} placeholder={fld.placeholder} onChange={(e) => setContent((c) => ({ ...c, [fld.key]: e.target.value }))} />
                    : <Textarea rows={fld.kind === 'textarea' ? 3 : 4} value={content[fld.key] || ''} placeholder={fld.placeholder}
                        onChange={(e) => setContent((c) => ({ ...c, [fld.key]: e.target.value }))} />}
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1">
                <Button onClick={save} disabled={busy || !(content.headline || '').trim()}>{exists ? 'Update page' : 'Create page and link'}</Button>
                {exists && <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={remove} disabled={busy}><Trash2 className="size-4" /> Remove</Button>}
              </div>
            </div>
            <div className="md:sticky md:top-0">
              <PhonePreview html={html} width={240} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
