import React, { useEffect, useState } from 'react';
import { CircleHelp, Sparkles, X } from '@/components/icons.jsx';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useSidebar } from '@/components/ui/sidebar';
import { Pill } from '@/components/ui-bits.jsx';
import { QrPanel } from '@/components/qr-panel.jsx';
import GraphView from '@/components/graph-view.jsx';
import { ScopeTree } from '@/components/scope-tree.jsx';
import { SimulatorPanel } from '@/components/simulator-panel.jsx';
import { EditorPanel } from '@/components/editor-panel.jsx';
import { PublishPanel } from '@/components/publish-panel.jsx';
import { NewScopeButton } from '@/components/new-scope.jsx';
import { StartHere } from '@/components/start-here.jsx';
import { ScoreRing } from '@/components/score.jsx';
import { completeness } from '@/lib/completeness.js';
import { useWorkspace } from '@/lib/workspace.jsx';

const KIND = { tenant: 'Corporation', brand: 'Brand', sku: 'Product', qualifier: 'Batch / serial' };

// The core screen: tree on the left, rule graph in the middle, inspector on the right.
// `mode` only decides which inspector tab opens first; the Rule graph and Scan simulator
// pages are the same workspace.
export function StudioPage({ page, arg, go }) {
  const ws = useWorkspace();
  const defaultTab = page === 'simulator' ? 'test' : 'rules';
  const [tab, setTab] = useState(defaultTab);
  const [highlight, setHighlight] = useState([]);
  const [selectedLink, setSelectedLink] = useState(null);
  const [browse, setBrowse] = useState(false);
  const [inspector, setInspector] = useState(true);

  const sid = arg && ws.scopeById[arg] ? arg : ws.tree?.id;
  const node = sid ? ws.scopeById[sid] : null;
  const view = sid ? ws.views[sid] : null;
  const edit = node ? ws.canEdit(node.kind) : false;

  // A product without any link opens the guided setup instead of an empty graph. The choice is then
  // remembered per product, so adding the first link does not close the guide mid-way.
  const [guideState, setGuideState] = useState({ sid: null, open: false });
  const score = node?.kind === 'sku' && view ? completeness(view) : null;
  const autoGuide = !!score?.empty;
  const showGuide = guideState.sid === sid ? guideState.open : autoGuide;
  useEffect(() => {
    if (guideState.sid !== sid && autoGuide) setGuideState({ sid, open: true });
  }, [sid, autoGuide, guideState.sid]);
  const setGuide = (open) => setGuideState({ sid, open });

  // The graph needs room: fold the sidebar to icons while this page is open, then restore it.
  const { open, setOpen } = useSidebar();
  useEffect(() => {
    const was = open;
    setOpen(false);
    return () => setOpen(was);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setTab(defaultTab); }, [defaultTab]);
  useEffect(() => { setHighlight([]); setSelectedLink(null); }, [sid]);

  if (!ws.tree || !view) {
    return (
      <div className="grid h-[calc(100svh-3.5rem)] grid-cols-[16rem_1fr_22rem] gap-px">
        <Skeleton className="rounded-none" /><Skeleton className="rounded-none" /><Skeleton className="rounded-none" />
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100svh-3.5rem)] min-h-0">
      <aside className="hidden w-[clamp(17rem,20vw,23rem)] shrink-0 flex-col border-r bg-card xl:flex">
        <div className="flex items-center justify-between px-4 pt-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Catalogue</h2>
          <NewScopeButton parent={node} canEdit={edit} className="h-7 px-2 text-xs" />
        </div>
        <ScopeTree selected={sid} onSelect={(id) => go(page, id)} />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="flex max-h-[45%] flex-wrap items-center gap-x-4 gap-y-2 overflow-y-auto border-b bg-card px-4 py-3">
          <Sheet open={browse} onOpenChange={setBrowse}>
            <SheetTrigger asChild><Button variant="outline" size="sm" className="xl:hidden">Browse catalogue</Button></SheetTrigger>
            <SheetContent side="left" className="flex flex-col">
              <SheetHeader><SheetTitle>Brands &amp; products</SheetTitle></SheetHeader>
              <ScopeTree selected={sid} onSelect={(id) => { go(page, id); setBrowse(false); }} />
            </SheetContent>
          </Sheet>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground [&_button]:[overflow-wrap:anywhere]">
              {view.breadcrumb.map((b, i) => (
                <React.Fragment key={b.id}>
                  {i > 0 && <span>›</span>}
                  <button className="hover:text-foreground hover:underline" onClick={() => go(page, b.id)}>{b.name}</button>
                </React.Fragment>
              ))}
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <h2 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{node.name}</h2>
              <Pill tone="info">{KIND[node.kind]}</Pill>
            </div>
          </div>
          {score && (
            <div className="flex items-center gap-3" title={score.next ? `Next: ${score.next.label}` : 'Checklist complete'}>
              <ScoreRing score={score.score} size={40} stroke={5} />
              <div className="hidden text-xs xl:block">
                <div className="font-medium">Completeness</div>
                <div className="max-w-48 truncate text-muted-foreground">{score.next ? `Next: ${score.next.label}` : 'Checklist complete'}</div>
              </div>
            </div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!showGuide && <Button className="hidden md:inline-flex" variant="outline" size="sm" aria-expanded={inspector}
              onClick={() => setInspector(!inspector)}>{inspector ? 'Hide inspector' : 'Show inspector'}</Button>}
            {score && (
              <Tabs value={showGuide ? 'guide' : 'graph'} onValueChange={(v) => setGuide(v === 'guide')}>
                <TabsList>
                  <TabsTrigger value="graph" className="px-5">Graph</TabsTrigger>
                  <TabsTrigger value="guide" className="px-5"><Sparkles className="size-3.5" /> Guide</TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            {!showGuide && highlight.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => setHighlight([])}><X className="size-4" /> Clear highlight</Button>
            )}
            {!showGuide && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="icon-sm" variant="outline" title="Legend" aria-label="Legend"><CircleHelp className="size-4" /></Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 space-y-3 rounded-3xl p-5 text-xs text-muted-foreground">
                  <div className="space-y-2">
                    <span className="flex items-center gap-2"><span className="h-3 w-5 rounded-sm border-[1.5px] border-foreground/70 bg-card" /> Set here</span>
                    <span className="flex items-center gap-2"><span className="h-3 w-5 rounded-sm border-[1.5px] border-dashed border-muted-foreground bg-muted" /> Inherited</span>
                    <span className="flex items-center gap-2"><span className="h-3 w-5 rounded-sm bg-accent ring-2 ring-ring/60" /> Winning path</span>
                  </div>
                  <div>Narrowing order (fixed): <b className="text-foreground">Media type → Language → Market</b></div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        </header>

        <div className="relative min-h-0 flex-1">
          {showGuide ? (
            <div className="h-full overflow-auto">
              <StartHere key={sid} tid={ws.tid} view={view} node={node} canEdit={edit} reload={ws.refresh} meta={ws.meta}
                onOpenGraph={() => setGuide(false)} onTest={() => { setGuide(false); setTab('test'); }} />
            </div>
          ) : (
            <GraphView graph={view.graph} highlight={highlight} selectedLink={selectedLink} scopeId={sid}
              edit={{ canEdit: edit, tid: ws.tid, ownRules: view.ownRules, reload: ws.refresh }}
              onSelectLink={(id) => { setSelectedLink(id); setTab('rules'); setInspector(true); }} />
          )}
        </div>
      </section>

      {!showGuide && inspector && <aside className="hidden w-[clamp(20rem,25vw,26rem)] shrink-0 flex-col border-l bg-card/50 md:flex">
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-0">
          <TabsList className="mx-5 mt-5 mb-4 grid grid-cols-4">
            <TabsTrigger value="test">Test a scan</TabsTrigger>
            <TabsTrigger value="rules">Rules</TabsTrigger>
            <TabsTrigger value="publish">Publish</TabsTrigger>
            <TabsTrigger value="qr">QR</TabsTrigger>
          </TabsList>
          <div className="min-h-0 flex-1 overflow-auto px-5 pb-8">
            <TabsContent value="test"><SimulatorPanel tid={ws.tid} sid={sid} onResult={setHighlight} meta={ws.meta} /></TabsContent>
            <TabsContent value="rules">
              <EditorPanel tid={ws.tid} view={view} selectedLink={selectedLink} canEdit={edit} reload={ws.refresh} meta={ws.meta} />
            </TabsContent>
            <TabsContent value="qr">
              {node.kind === 'sku' || node.kind === 'qualifier'
                ? <QrPanel key={sid} view={view} />
                : <p className="text-sm text-muted-foreground">Select a product, batch or serial to make its QR code, or open the <button className="underline" onClick={() => go('qrcodes', sid)}>QR codes page</button> for all products of a brand.</p>}
            </TabsContent>
            <TabsContent value="publish"><PublishPanel tid={ws.tid} view={view} node={node} canEdit={edit} /></TabsContent>
          </div>
        </Tabs>
      </aside>}
    </div>
  );
}
