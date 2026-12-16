import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { PageHeader } from '@/components/ui-bits.jsx';
import { CopyButton, DetailsSection } from '@/components/details-section.jsx';
import { NewScopeButton } from '@/components/new-scope.jsx';
import { useWorkspace } from '@/lib/workspace.jsx';

const questions = {
  demo: 'Would you like to try a scan with demo products?',
  catalogue: 'Would you like to add your own brands or products?',
  guidelines: 'Set one QR design guideline for all your brands?',
  link: 'Would you like to create your first Digital Link?',
  scan: 'Would you like to test where a scan goes?',
  publish: 'Ready to review your products for publishing?',
};

function Choice({ label, items, value, onChange }) {
  return <label className="flex flex-col gap-1 text-sm font-medium">{label}
    <select className="rounded-md border bg-background p-2" value={value} onChange={(e) => onChange(e.target.value)}>
      {items.map((s) => <option key={s.id} value={s.id}>{s.name}{s.key && ` (${s.key})`}</option>)}
    </select>
  </label>;
}

function Guide({ ws, go, storageKey }) {
  const writable = ws.canEdit('sku') && !import.meta.env.VITE_PREVIEW;
  const admin = writable && ws.canEdit('tenant');
  const steps = ['demo', ...(writable ? ['catalogue'] : []), ...(admin ? ['guidelines'] : []),
    ...(writable ? ['link'] : []), 'scan', ...(writable ? ['publish'] : [])];
  const [position, setPosition] = useState(() => localStorage.getItem(storageKey) || 'demo');
  const [savedStep, stage] = position.split(':');
  const step = savedStep === 'done' || steps.includes(savedStep) ? savedStep : steps[0];
  const index = steps.indexOf(step);
  const move = (to) => { localStorage.setItem(storageKey, to); setPosition(to); };
  const next = () => move(steps[index + 1] || 'done');
  const [picked, setPicked] = useState('');
  const brands = ws.scopes.filter((s) => s.kind === 'brand');
  const skus = ws.scopes.filter((s) => s.kind === 'sku');
  const options = step === 'catalogue' ? brands : skus;
  const selected = options.find((s) => s.id === picked) || options[0];
  const choose = selected && <Choice label={step === 'catalogue' ? 'Brand' : 'Product'} items={options}
    value={selected.id} onChange={setPicked} />;
  const demo = ws.tid === 'nordic' && skus.find((s) => s.key === '07350000000016');
  const view = ws.views[selected?.id];
  const brand = ws.views[selected?.parent_id];
  const [language, setLanguage] = useState('sv');

  function action() {
    switch (step) {
      case 'demo':
        return demo ? <>
          <p>Try a Swedish or English phone on {demo.name}. Simulating a scan does not change the product.</p>
          <Button onClick={() => go('simulator', demo.id)}>Try the demo scan</Button>
        </> : <>
          <p>Try this example without adding anything to your catalogue. Both phones scan the same juice bottle; the language selects the product page.</p>
          <label>Phone language <select className="rounded border bg-background p-1" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="sv">Swedish</option><option value="en">English</option>
          </select></label>
          <p aria-live="polite">Example destination: <code>https://example.com/{language}/apple-juice</code></p>
        </>;
      case 'catalogue':
        return <>
          <p>Import a spreadsheet saved as CSV, or create one product at a time under its brand.</p>
          <div className="flex flex-wrap gap-2"><Button onClick={() => go('import')}>Import CSV</Button>
            <NewScopeButton parent={ws.tree} canEdit={admin} /></div>
          {choose}
          {selected ? <NewScopeButton parent={selected} canEdit={writable} /> :
            <p>{admin ? 'Add a brand first, then add its first product.' : 'Ask a corporate admin to add a brand for your products.'}</p>}
        </>;
      case 'guidelines':
        return <>
          <p>In QR codes, save a corporate guideline. Make it mandatory to give every brand the same design, or leave it optional so brands can choose their own.</p>
          <Button onClick={() => go('qrcodes')}>Set corporate QR guideline</Button>
        </>;
      case 'link':
      case 'scan':
        if (!selected) return <><p>You need a product first.</p>
          {writable ? <Button onClick={() => move('catalogue:yes')}>Add a product</Button> : <p>Ask a brand manager to add one.</p>}</>;
        if (step === 'scan') return <>{choose}<Button onClick={() => go('simulator', selected.id)}>Open scan simulator</Button></>;
        return <>{choose}
          {view.digitalLink ? <><p>Your Digital Link for {selected.name}:</p>
            <div className="flex flex-wrap items-center gap-2"><code className="break-all">{view.digitalLink}</code><CopyButton text={view.digitalLink} /></div>
            <p>Choose the product page a scan should open. Publishing is a separate step.</p>
            <Button onClick={() => go('studio', selected.id)}>Set product destination</Button></> :
            <><p>Set the resolver domain for {brand.scope.name} to generate a Digital Link from this product's GTIN.</p>
              <DetailsSection key={brand.scope.id} tid={ws.tid} view={brand} canEdit={writable} reload={ws.refresh} /></>}
        </>;
      case 'publish':
        return <><p>Review the checks before going live. Nothing is published by answering this question.</p>
          <div className="flex gap-2"><Button onClick={() => go('checks')}>Review checks</Button>
            <Button variant="outline" onClick={() => go('publishing')}>Open publishing</Button></div></>;
    }
  }

  return <main className="mx-auto w-full max-w-2xl space-y-5 p-6">
    <PageHeader title="Get started" description="Choose what you want to do. Return here from the sidebar to pick up where you left off." />
    <Card className="items-start gap-4 p-6">
      {step === 'done' ? <>
        <h2 className="text-xl font-semibold">You've reached the end of the guide.</h2>
        <Button onClick={() => go('overview')}>Go to overview</Button>
        <Button variant="ghost" onClick={() => move(steps[0])}>Start again</Button>
      </> : <>
        <p className="text-sm text-muted-foreground">Question {index + 1} of {steps.length}</p>
        <Progress aria-label="Guide progress" value={(index / steps.length) * 100} />
        <h2 className="text-xl font-semibold" aria-live="polite">{questions[step]}</h2>
        {stage === 'yes' ? <>
          <div className="w-full space-y-3 rounded-lg bg-muted/50 p-4 text-sm">{action()}</div>
          <Button variant="outline" onClick={next}>Continue to {index === steps.length - 1 ? 'finish' : 'next question'}</Button>
        </> : <div className="flex gap-2"><Button onClick={() => move(`${step}:yes`)}>Yes</Button>
          <Button variant="outline" onClick={next}>No, skip</Button></div>}
        {(index > 0 || stage === 'yes') && <Button variant="ghost" onClick={() => move(stage === 'yes' ? step : steps[index - 1])}>Back</Button>}
      </>}
    </Card>
  </main>;
}

export function GetStartedPage({ go }) {
  const ws = useWorkspace();
  if (ws.error) return null;
  if (ws.loading || !ws.tree) return <p className="p-6">Loading your workspace…</p>;
  const key = `getting-started:${ws.tid}:${ws.user}`;
  return <Guide key={key} storageKey={key} ws={ws} go={go} />;
}
