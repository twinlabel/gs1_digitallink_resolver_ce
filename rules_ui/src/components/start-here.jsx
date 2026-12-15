import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, Languages, Plus, Route, Smartphone } from '@/components/icons.jsx';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pill } from '@/components/ui-bits.jsx';
import { LINK_ICON, ScoreRing } from '@/components/score.jsx';
import { ESSENTIAL, OPTIONAL, completeness } from '@/lib/completeness.js';
import { cn } from '@/lib/utils';
import { api } from '@/api.js';

const STEPS = [['start', 'Start here'], ['pip', 'Product page'], ['lang', 'Languages'], ['more', 'More links'], ['done', 'Done']];
const select = 'h-9 w-full rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';

function Explainer({ icon: Icon, title, children }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <span className="mb-2 flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon size={16} /></span>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function LanguageSelect({ value, onChange, meta, exclude = [], anyLabel }) {
  const langs = Object.entries(meta?.languages || {}).filter(([k]) => k !== 'und' && !exclude.includes(k));
  return (
    <select className={select} value={value} onChange={(e) => onChange(e.target.value)}>
      {anyLabel && <option value="">{anyLabel}</option>}
      {langs.map(([k, name]) => <option key={k} value={k}>{name} ({k})</option>)}
    </select>
  );
}

// Guided setup for a product without links: product page first, then languages, then optional extras.
// It writes ordinary rules-service links, so everything it creates also shows up in the rule graph.
// TODO (coming): remember a per-brand template so the next product starts pre-filled.
export function StartHere({ tid, view, node, canEdit, reload, meta, onOpenGraph, onTest }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const [draft, setDraft] = useState({ title: `${node.name}`, href: '', language: 'en' });
  const [extra, setExtra] = useState({ href: '', title: '', language: 'en' });
  const [more, setMore] = useState({ language: '', href: '' });

  const score = useMemo(() => completeness(view), [view]);
  const links = view.effective.links;
  const pips = links.filter((l) => l.linktype === ESSENTIAL.linktype);
  const hasPip = pips.length > 0;
  const rules = view.effective.rules;
  const fallbackCorp = rules.finalFallback?.value?.href;

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); ok && toast.success(ok); await reload(); return true; } catch (e) { toast.error(e.message); return false; } finally { setBusy(false); }
  };
  const addLink = (type, body) => run(async () => {
    await api.putLink(tid, node.id, { linktype: type.linktype, href: body.href.trim(), title: body.title.trim() || type.label, language: body.language || '', market: '' });
    if (type.essential && !rules.defaultLinktype) await api.setRules(tid, node.id, { ...view.ownRules, defaultLinktype: type.linktype });
  }, `${type.label} added`);

  const savePip = async () => { if (await addLink(ESSENTIAL, draft)) setStep(2); };
  const saveExtra = async (t) => { if (await addLink(t, extra)) { setOpen(null); setExtra({ href: '', title: '', language: extra.language }); } };
  const addLanguage = async () => {
    if (await addLink(ESSENTIAL, { href: more.href, title: `${node.name} (${more.language})`, language: more.language })) setMore({ language: '', href: '' });
  };
  const setFallbackLanguage = (v) => run(() => api.setRules(tid, node.id, { ...view.ownRules, fallbackLanguage: v }), 'Fallback language saved');

  const doneKeys = new Set(score.items.filter((i) => i.done).map((i) => i.key));
  const urlOk = (u) => /^https?:\/\/\S+\.\S+/.test(u.trim());

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Guided setup</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">{node.name}</h2>
          <p className="font-mono text-xs text-muted-foreground">GTIN {node.key}</p>
        </div>
        <div className="flex items-center gap-3">
          <ScoreRing score={score.score} />
          <Button variant="ghost" size="sm" onClick={onOpenGraph}>Skip to rule graph</Button>
        </div>
      </header>

      <nav aria-label="Steps" className="flex items-center gap-1.5">
        {STEPS.map(([id, label], i) => (
          <React.Fragment key={id}>
            {i > 0 && <span className={cn('h-px flex-1', i <= step ? 'bg-primary' : 'bg-border')} />}
            <button onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}
              className={cn('flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm transition-colors', i === step ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <span className={cn('grid size-6 place-items-center rounded-full text-xs', i < step || (i === 1 && hasPip) ? 'bg-primary text-primary-foreground' : 'border')}>
                {i < step || (i === 1 && hasPip) ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          </React.Fragment>
        ))}
      </nav>

      <div key={step} className="rise space-y-5">
        {step === 0 && (
          <>
            <div className="rounded-2xl border bg-card p-6">
              <h3 className="text-lg font-semibold">This product has no links yet</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                A scan of the code asks the resolver where to go. You answer with <b className="text-foreground">links</b>:
                web pages, each filed under a category and, if you like, a language.
                {fallbackCorp && <> Until you add one, visitors are sent to the corporate fallback page ({fallbackCorp.replace(/^https?:\/\//, '')}).</>}
              </p>
              <p className="mt-3 text-sm">It takes about two minutes. Start with the one page every product needs.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Explainer icon={Route} title="Categories">
                Every link has a GS1 category, called a link type: <code>pip</code> is the product page, <code>recipeInfo</code> recipes,
                <code> sustainabilityInfo</code> recycling. A plain scan gets the <b>product page</b>; others are reached from a scan that asks for them.
              </Explainer>
              <Explainer icon={Languages} title="Languages">
                A link can serve one language (like <code>sv</code> or <code>pt-BR</code>). The visitor's phone language picks the link;
                if none fits, the <b>fallback language</b> is used.
              </Explainer>
              <Explainer icon={Smartphone} title="One answer">
                The resolver picks exactly one page per scan: category first, then language, then market.
                You don't have to think about the order, the checks will warn you about ties.
              </Explainer>
            </div>
            <Button size="lg" onClick={() => setStep(1)}>Start with the product page <ArrowRight className="size-4" /></Button>
          </>
        )}

        {step === 1 && (
          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-2"><h3 className="text-lg font-semibold">Product page</h3><Pill tone="info">Required · +{ESSENTIAL.weight}%</Pill></div>
            <p className="mt-1 text-sm text-muted-foreground">{ESSENTIAL.blurb} Use the page you want shoppers to see first.</p>
            {hasPip ? (
              <div className="mt-4 space-y-2">
                {pips.map((l) => (
                  <div key={l.id} className="flex items-center gap-3 rounded-xl border bg-success-bg/50 p-3">
                    <Check className="size-4 text-success" />
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{l.title}</div><div className="truncate text-xs text-muted-foreground">{l.href}</div></div>
                    <Pill tone="muted">{l.language || 'any language'}</Pill>
                    {l.inherited && <Pill tone="muted">from {l.origin_name}</Pill>}
                  </div>
                ))}
                <Button className="mt-2" onClick={() => setStep(2)}>Continue <ArrowRight className="size-4" /></Button>
              </div>
            ) : (
              <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); savePip(); }}>
                <div className="space-y-1.5"><Label htmlFor="sh-url">Page address</Label>
                  <Input id="sh-url" autoFocus type="url" placeholder={ESSENTIAL.example} value={draft.href} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, href: e.target.value })} /></div>
                <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
                  <div className="space-y-1.5"><Label htmlFor="sh-title">Title shown to people</Label>
                    <Input id="sh-title" value={draft.title} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>Language of the page</Label>
                    <LanguageSelect value={draft.language} meta={meta} anyLabel="Any language" onChange={(language) => setDraft({ ...draft, language })} /></div>
                </div>
                <p className="text-xs text-muted-foreground">Not sure? Choose “Any language” and everyone gets this page. You can add translations next.</p>
                {!canEdit && <p className="text-sm text-muted-foreground">Your role can view this product but not change it.</p>}
                <Button type="submit" disabled={!canEdit || busy || !urlOk(draft.href)}>Save and continue <ArrowRight className="size-4" /></Button>
              </form>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-2"><h3 className="text-lg font-semibold">Languages</h3><Pill tone="info">+10% for 2 or more</Pill></div>
            <p className="mt-1 text-sm text-muted-foreground">Add the product page in other languages. A phone set to Swedish gets the Swedish page; everyone else gets the fallback language.</p>
            {!hasPip && <p className="mt-3 rounded-lg bg-warning-bg p-3 text-sm text-warning">Add the product page first.</p>}
            <ul className="mt-4 space-y-1.5">
              {pips.map((l) => (
                <li key={l.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <Pill tone="info">{l.language || 'any'}</Pill><span className="truncate text-muted-foreground">{l.href}</span>
                  {l.inherited && <Pill tone="muted" className="ml-auto">from {l.origin_name}</Pill>}
                </li>
              ))}
            </ul>
            {hasPip && canEdit && (
              <form className="mt-3 grid gap-2 sm:grid-cols-[12rem_1fr_auto]" onSubmit={(e) => { e.preventDefault(); addLanguage(); }}>
                <LanguageSelect value={more.language} meta={meta} anyLabel="Choose language…" exclude={pips.map((l) => l.language)} onChange={(language) => setMore({ ...more, language })} />
                <Input type="url" placeholder="https://…/sv" value={more.href} onChange={(e) => setMore({ ...more, href: e.target.value })} aria-label="Address of the translated page" />
                <Button type="submit" variant="secondary" disabled={busy || !more.language || !urlOk(more.href)}><Plus className="size-4" /> Add</Button>
              </form>
            )}
            <div className="mt-5 flex items-center gap-3 border-t pt-4">
              <Label className="shrink-0">Fallback language</Label>
              <div className="w-48"><LanguageSelect value={rules.fallbackLanguage?.value || ''} meta={meta} anyLabel="Not set" onChange={setFallbackLanguage} /></div>
              <span className="text-xs text-muted-foreground">{rules.fallbackLanguage?.inherited ? `Inherited from ${rules.fallbackLanguage.origin_name}` : 'Set here'}</span>
            </div>
            <div className="mt-5 flex gap-2">
              <Button variant="ghost" onClick={() => setStep(1)}><ChevronLeft className="size-4" /> Back</Button>
              <Button onClick={() => setStep(3)}>{pips.length > 1 ? 'Continue' : 'Skip for now'} <ArrowRight className="size-4" /></Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold">More links <span className="text-sm font-normal text-muted-foreground">· all optional</span></h3>
              <p className="mt-1 text-sm text-muted-foreground">Each one adds a shortcut for people who scan to learn something specific. Add what you have; skip the rest.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {OPTIONAL.map((t) => {
                const Icon = LINK_ICON[t.icon];
                const done = t.weight ? doneKeys.has(t.key) : links.some((l) => l.linktype === t.linktype);
                const isOpen = open === t.key;
                return (
                  <div key={t.key} className={cn('rounded-xl border bg-card p-4 transition-shadow', isOpen && 'sm:col-span-2 shadow-sm ring-2 ring-ring/40', done && 'bg-success-bg/40')}>
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon size={18} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm font-semibold">{t.label}{t.weight ? <Pill tone="muted">+{t.weight}%</Pill> : <Pill tone="muted">idea</Pill>}</div>
                        <p className="text-xs text-muted-foreground">{t.blurb}</p>
                        <code className="text-[11px] text-muted-foreground">{t.linktype}</code>
                      </div>
                      {done ? <Check className="size-5 text-success" aria-label="Added" />
                        : canEdit && <Button size="sm" variant={isOpen ? 'ghost' : 'outline'} onClick={() => setOpen(isOpen ? null : t.key)}>{isOpen ? 'Cancel' : 'Add'}</Button>}
                    </div>
                    {isOpen && (
                      <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_10rem_auto]" onSubmit={(e) => { e.preventDefault(); saveExtra(t); }}>
                        <Input autoFocus type="url" placeholder="https://…" value={extra.href} onChange={(e) => setExtra({ ...extra, href: e.target.value })} aria-label="Page address" />
                        <Input placeholder={t.label} value={extra.title} onChange={(e) => setExtra({ ...extra, title: e.target.value })} aria-label="Title" />
                        <LanguageSelect value={extra.language} meta={meta} anyLabel="Any language" onChange={(language) => setExtra({ ...extra, language })} />
                        <Button type="submit" disabled={busy || !urlOk(extra.href)}>Save</Button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setStep(2)}><ChevronLeft className="size-4" /> Back</Button>
              <Button onClick={() => setStep(4)}>Finish <ArrowRight className="size-4" /></Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-center gap-5">
              <ScoreRing score={score.score} size={88} stroke={8} />
              <div>
                <h3 className="text-lg font-semibold">{score.score >= 80 ? 'Well covered' : score.empty ? 'Nothing added yet' : 'Good start'}</h3>
                <p className="text-sm text-muted-foreground">
                  {score.next ? <>Next best step: <b className="text-foreground">{score.next.label}</b> (+{score.next.weight}%).</> : 'Every item on the checklist is done.'}
                </p>
              </div>
            </div>
            <ul className="mt-5 grid gap-1.5 sm:grid-cols-2">
              {score.items.map((i) => (
                <li key={i.key} className={cn('flex items-center gap-2 text-sm', !i.done && 'text-muted-foreground')}>
                  <span className={cn('grid size-5 place-items-center rounded-full', i.done ? 'bg-success text-white' : 'border')}>{i.done && <Check className="size-3" />}</span>
                  {i.label}{i.origin && <span className="text-xs text-muted-foreground">· from {i.origin}</span>}
                  <span className="ml-auto text-xs tabular-nums">{i.weight}%</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button onClick={onOpenGraph}>See it in the rule graph <ArrowRight className="size-4" /></Button>
              <Button variant="secondary" onClick={onTest}>Test a scan</Button>
              <Button variant="ghost" onClick={() => setStep(3)}>Add more links</Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Nothing is live yet. Publish from the Publish tab once the checks are clear.</p>
          </div>
        )}
      </div>
    </div>
  );
}
