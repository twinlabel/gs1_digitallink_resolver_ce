import React, { useEffect, useRef, useState } from 'react';
import { ThemeProvider } from 'next-themes';
import { IconContext } from '@phosphor-icons/react';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { AppSidebar } from '@/components/app-sidebar.jsx';
import { SiteHeader } from '@/components/site-header.jsx';
import { CommandMenu } from '@/components/command-menu.jsx';
import { ComingSoon } from '@/components/coming-soon.jsx';
import { OverviewPage } from '@/pages/overview.jsx';
import { GetStartedPage } from '@/pages/get-started.jsx';
import { StudioPage } from '@/pages/studio.jsx';
import { ProductsPage } from '@/pages/products.jsx';
import { PublishingPage } from '@/pages/publishing.jsx';
import { LiveMapPage, LiveMapScreen } from '@/pages/livemap.jsx';
import { ImportPage } from '@/pages/import.jsx';
import { QrCodesPage } from '@/pages/qrcodes.jsx';
import { ChecksPage } from '@/pages/checks.jsx';
import { WorkspaceProvider, useWorkspace } from '@/lib/workspace.jsx';
import { useRoute } from '@/lib/router.js';
import { ALL_ITEMS, byId } from '@/nav.js';

// "G" then a letter jumps between pages, like the shortcuts shown in the ⌘K menu.
function useGoShortcuts(go) {
  const armed = useRef(0);
  useEffect(() => {
    const on = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.target.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === 'g') { armed.current = Date.now(); return; }
      if (Date.now() - armed.current < 900) {
        const hit = ALL_ITEMS.find((i) => i.kbd && i.kbd.endsWith(k.toUpperCase()));
        if (hit) go(hit.id);
        armed.current = 0;
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [go]);
}

function Shell() {
  const [route, go] = useRoute();
  const [search, setSearch] = useState(false);
  const ws = useWorkspace();
  useGoShortcuts(go);
  const item = byId(route.page);

  if (route.page === 'livemap' && route.arg === 'screen') return <LiveMapScreen go={go} />;

  let body;
  if (!item) body = <OverviewPage go={go} />;
  else if (!item.live) body = <ComingSoon item={item} go={go} />;
  else if (route.page === 'overview') body = <OverviewPage go={go} />;
  else if (route.page === 'get-started') body = <GetStartedPage go={go} />;
  else if (route.page === 'studio' || route.page === 'simulator') body = <StudioPage key={route.page} page={route.page} arg={route.arg} go={go} />;
  else if (route.page === 'products') body = <ProductsPage go={go} />;
  else if (route.page === 'publishing') body = <PublishingPage go={go} />;
  else if (route.page === 'livemap') body = <LiveMapPage go={go} />;
  else if (route.page === 'import') body = <ImportPage go={go} />;
  else if (route.page === 'qrcodes') body = <QrCodesPage go={go} arg={route.arg} />;
  else if (route.page === 'checks') body = <ChecksPage go={go} />;

  return (
    <SidebarProvider>
      <AppSidebar page={item ? route.page : 'overview'} go={go} />
      <SidebarInset className="min-w-0">
        <SiteHeader page={item ? route.page : 'overview'} arg={route.arg} go={go} openSearch={() => setSearch(true)} />
        {ws.error && (
          <div className="m-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{ws.error}</div>
        )}
        {body}
      </SidebarInset>
      <CommandMenu open={search} setOpen={setSearch} go={go} />
    </SidebarProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" disableTransitionOnChange>
      <IconContext.Provider value={{ weight: 'duotone' }}>
      <TooltipProvider delayDuration={150}>
        <WorkspaceProvider>
          <Shell />
        </WorkspaceProvider>
        <Toaster richColors position="bottom-right" />
      </TooltipProvider>
      </IconContext.Provider>
    </ThemeProvider>
  );
}
