import React from 'react';
import { Moon2, Sun } from '@duo-icons/react';
import { Search } from 'lucide-react';
import { useTheme } from 'next-themes';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { byId } from '@/nav.js';
import { useWorkspace } from '@/lib/workspace.jsx';

export function SiteHeader({ page, arg, go, openSearch }) {
  const { theme, setTheme } = useTheme();
  const ws = useWorkspace();
  const item = byId(page);
  const scope = arg ? ws.scopeById[arg] : null;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/60">
      <Tooltip>
        <TooltipTrigger asChild><SidebarTrigger className="-ml-1" /></TooltipTrigger>
        <TooltipContent>Toggle sidebar <Kbd>⌘B</Kbd></TooltipContent>
      </Tooltip>
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem className="hidden md:block">
            <BreadcrumbLink className="cursor-pointer" onClick={() => go('overview')}>{item?.group || 'Workspace'}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="hidden md:block" />
          <BreadcrumbItem>
            {scope ? (
              <BreadcrumbLink className="cursor-pointer" onClick={() => go(page)}>{item?.title}</BreadcrumbLink>
            ) : (
              <BreadcrumbPage>{item?.title || 'Not found'}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
          {scope && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem><BreadcrumbPage>{scope.name}</BreadcrumbPage></BreadcrumbItem>
            </>
          )}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="outline" onClick={openSearch}
          className="h-8 w-9 justify-center gap-2 px-0 text-muted-foreground shadow-none sm:w-64 sm:justify-start sm:px-3"
        >
          <Search className="size-4" />
          <span className="hidden flex-1 text-left font-normal sm:inline">Search products, pages…</span>
          <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun /> : <Moon2 />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Switch theme</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
