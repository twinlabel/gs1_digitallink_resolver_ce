import React, { useEffect } from 'react';
import { Moon2, ShoppingBag, Sun } from '@/components/icons.jsx';
import { useTheme } from 'next-themes';
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut,
} from '@/components/ui/command';
import { ALL_ITEMS } from '@/nav.js';
import { useWorkspace } from '@/lib/workspace.jsx';

const KIND = { tenant: 'Corporation', brand: 'Brand', sku: 'Product', qualifier: 'Qualifier' };

// ⌘K: jump to any page or any product in the tenant, or flip the theme.
export function CommandMenu({ open, setOpen, go }) {
  const ws = useWorkspace();
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const run = (fn) => () => { setOpen(false); fn(); };

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Jump to a page or product">
      <CommandInput placeholder="Search pages, brands and products…" />
      <CommandList>
        <CommandEmpty>Nothing matches. Try a GTIN or a product name.</CommandEmpty>
        <CommandGroup heading="Products">
          {ws.scopes.map((s) => (
            <CommandItem key={s.id} value={`${s.name} ${s.key || ''} ${KIND[s.kind]}`} onSelect={run(() => go('studio', s.id))}>
              <ShoppingBag />
              <span>{s.name}</span>
              <span className="ml-1 text-xs text-muted-foreground">{KIND[s.kind]}{s.key ? ` · ${s.key}` : ''}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Go to">
          {ALL_ITEMS.map((i) => {
            const Icon = i.icon;
            return (
              <CommandItem key={i.id} value={`${i.title} ${i.group}`} onSelect={run(() => go(i.id))}>
                <Icon />
                <span>{i.title}</span>
                {!i.live && <span className="text-[10px] uppercase tracking-wider text-muted-foreground">soon</span>}
                {i.kbd && <CommandShortcut>{i.kbd}</CommandShortcut>}
              </CommandItem>
            );
          })}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Preferences">
          <CommandItem onSelect={run(() => setTheme(theme === 'dark' ? 'light' : 'dark'))}>
            {theme === 'dark' ? <Sun /> : <Moon2 />}
            Switch to {theme === 'dark' ? 'light' : 'dark'} mode
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
