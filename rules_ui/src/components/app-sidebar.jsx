import React from 'react';
import { Compass, Moon2, Sun, User } from '@duo-icons/react';
import { ChevronsUpDown, LogOut } from 'lucide-react';
import { useTheme } from 'next-themes';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { toast } from 'sonner';
import { NAV } from '@/nav.js';
import { DEMO_USERS, useWorkspace } from '@/lib/workspace.jsx';
import { computeStats } from '@/lib/stats.js';

const initials = (name) => name.split(' ').map((p) => p[0]).join('').slice(0, 2);

export function AppSidebar({ page, go }) {
  const ws = useWorkspace();
  const { isMobile, setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const stats = ws.tree ? computeStats(ws) : null;
  const current = DEMO_USERS.find((u) => u.email === ws.user) || DEMO_USERS[0];

  const badge = (id) => {
    if (!stats) return null;
    if (id === 'publishing' && stats.drifted + stats.pending > 0) return { n: stats.drifted + stats.pending, tone: stats.drifted ? 'bg-destructive text-white' : 'bg-warning-bg text-warning' };
    if (id === 'checks' && stats.errors.length + stats.warnings.length > 0) return { n: stats.errors.length + stats.warnings.length, tone: stats.errors.length ? 'bg-destructive text-white' : 'bg-warning-bg text-warning' };
    return null;
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="pb-1">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="cursor-default hover:bg-transparent active:bg-transparent">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                <Compass size={18} />
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-sm font-semibold tracking-tight">Resolver Rules</span>
                <span className="truncate text-xs text-muted-foreground">
                  {ws.membership?.tenant_name || 'GS1 Digital Link'}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const b = badge(item.id);
                  const Icon = item.icon;
                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        isActive={page === item.id}
                        tooltip={item.live ? item.title : `${item.title} (coming)`}
                        onClick={() => { go(item.id); if (isMobile) setOpenMobile(false); }}
                        className="data-[active=true]:font-medium data-[active=true]:shadow-[inset_2px_0_0_var(--sidebar-primary)]"
                      >
                        <Icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                      {b ? (
                        <SidebarMenuBadge className={`rounded-full text-[10px] font-semibold ${b.tone}`}>{b.n}</SidebarMenuBadge>
                      ) : !item.live ? (
                        <SidebarMenuBadge className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground/70">Soon</SidebarMenuBadge>
                      ) : null}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-accent text-xs font-semibold text-accent-foreground">{initials(current.name)}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-medium">{current.name}</span>
                    <span className="truncate text-xs text-muted-foreground">{current.role}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? 'bottom' : 'right'} align="end" className="w-64">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Signed in as a demo user. Real sign-in (SSO) is planned.
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup value={ws.user} onValueChange={(v) => { ws.setUser(v); toast(`Switched to ${v}`); }}>
                  {DEMO_USERS.map((u) => (
                    <DropdownMenuRadioItem key={u.email} value={u.email} className="items-start">
                      <User className="mt-0.5" />
                      <div className="leading-tight">
                        <div className="text-sm">{u.name}</div>
                        <div className="text-xs text-muted-foreground">{u.role}</div>
                      </div>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? <Sun /> : <Moon2 />}
                  {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => toast('Sign out arrives with SSO', { description: 'TODO (coming): authentication and SSO.' })}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
