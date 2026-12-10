'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth/auth-context';
import { supabase } from '@/lib/supabase/client';
import { ADMIN_NAV_GROUPS, UNIVERSITY_ADMIN_NAV_GROUPS } from '@/lib/types/admin';
import { isModeratorScopedAdminPath } from '@/lib/auth/admin-route-policy';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  CreditCard,
  FileText,
  FolderTree,
  Gift,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  Menu,
  Megaphone,
  Package,
  Receipt,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Settings2,
  ShoppingBag,
  Store,
  Ticket,
  Truck,
  Users,
  Wallet,
  WifiOff,
  Wrench,
  Award,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<string, typeof Shield> = {
  LayoutDashboard, BarChart3, Wallet, Activity, Search, Users, Store,
  GraduationCap, FolderTree, Gift, ShoppingBag, CreditCard, Megaphone, Truck,
  LifeBuoy, Bell, FileText, ShieldCheck, CalendarDays, ShieldAlert,
  Receipt, Ticket, Building2, Package, Wrench,
  UserCheck: ShieldCheck, StoreCheck: Store, Flag: ShieldAlert, Star: ShieldCheck,
  ScrollText: FileText, RotateCcw: Activity,
  Sparkles,
  Settings2,
  Award,
};

type AdminNavigationGroup = {
  label: string;
  items: readonly { label: string; href: string; icon: string }[];
};

export function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-muted-foreground/40" />
          <p className="mt-4 text-lg font-semibold">Admin Access Required</p>
          <p className="mt-1 text-sm text-muted-foreground">Please sign in to access the admin panel.</p>
          <Button asChild className="mt-4"><Link href="/signin?next=/admin">Sign in</Link></Button>
        </div>
      </div>
    );
  }

  const moderatorPath = isModeratorScopedAdminPath(pathname);
  const canAccessRoute = user.role === 'super_admin'
    || (user.role === 'university_admin' && pathname === '/admin/university-admin')
    || (user.role === 'moderator' && (moderatorPath || pathname === '/admin'));

  if (!canAccessRoute) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <Shield className="mx-auto h-12 w-12 text-destructive/40" />
          <p className="mt-4 text-lg font-semibold">Access Denied</p>
          <p className="mt-1 text-sm text-muted-foreground">You don&apos;t have permission to access the admin panel.</p>
          <Button asChild className="mt-4"><Link href="/">Go home</Link></Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [navigationSearch, setNavigationSearch] = useState('');
  const [expandedNavGroups, setExpandedNavGroups] = useState<Record<string, boolean>>({ Overview: true });
  const [isOnline, setIsOnline] = useState(true);
  const { user } = useAuth();
  const [moderatorPermissions, setModeratorPermissions] = useState<Set<string>>(new Set());

  const refreshManagementPage = () => window.location.reload();

  useEffect(() => {
    setIsOnline(window.navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    if (user?.role !== 'moderator') {
      setModeratorPermissions(new Set());
      return () => { active = false; };
    }
    // This DB lookup only controls visible navigation. Middleware and RPCs
    // independently enforce every route and operation.
    void Promise.all([
      supabase.rpc('has_permission', { p_permission: 'can_review_reports' }),
      supabase.rpc('has_permission', { p_permission: 'can_review_verifications' }),
      supabase.rpc('has_permission', { p_permission: 'can_manage_support' }),
      supabase.rpc('has_permission', { p_permission: 'can_moderate_content' }),
      supabase.rpc('has_permission', { p_permission: 'can_manage_communications' }),
    ]).then(([reports, verifications, support, content, communications]) => {
      if (!active) return;
      const permissions = new Set<string>();
      if (!reports.error && reports.data === true) permissions.add('can_review_reports');
      if (!verifications.error && verifications.data === true) permissions.add('can_review_verifications');
      if (!support.error && support.data === true) permissions.add('can_manage_support');
      if (!content.error && content.data === true) permissions.add('can_moderate_content');
      if (!communications.error && communications.data === true) permissions.add('can_manage_communications');
      setModeratorPermissions(permissions);
    }).catch(() => {
      if (active) setModeratorPermissions(new Set());
    });
    return () => { active = false; };
  }, [user?.role]);

  const navGroups: readonly AdminNavigationGroup[] = user?.role === 'university_admin'
    ? UNIVERSITY_ADMIN_NAV_GROUPS
    : user?.role === 'moderator'
      ? ADMIN_NAV_GROUPS
        .map(group => ({ ...group, items: group.items.filter(item =>
          (item.href === '/admin' && moderatorPermissions.size > 0)
          || ((item.href === '/admin/moderation' || item.href === '/admin/trust-safety') && moderatorPermissions.has('can_review_reports'))
          || (item.href === '/admin/community-posts' && moderatorPermissions.has('can_moderate_content'))
          || (item.href.startsWith('/admin/verification') && moderatorPermissions.has('can_review_verifications'))
          || (item.href === '/admin/support' && moderatorPermissions.has('can_manage_support'))
          || (item.href === '/admin/advertisements' && moderatorPermissions.has('can_moderate_content'))
          || (item.href === '/admin/reviews' && moderatorPermissions.has('can_moderate_content'))
          || (item.href === '/admin/events' && moderatorPermissions.has('can_moderate_content'))
          || (item.href === '/admin/communication' && moderatorPermissions.has('can_manage_communications'))
        ) }))
        .filter(group => group.items.length > 0)
    : ADMIN_NAV_GROUPS;

  const activeItem = navGroups.flatMap(group => group.items).filter(item => pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href + '/'))).sort((a,b) => b.href.length - a.href.length)[0];
  const activeGroup = navGroups.find(group => group.items.some(item => item.href === activeItem?.href));
  const activeGroupLabel = activeGroup?.label;
  useEffect(() => {
    if (!activeGroupLabel) return;
    setExpandedNavGroups(current => ({ ...current, [activeGroupLabel]: true }));
  }, [activeGroupLabel]);

  const navigationQuery = navigationSearch.trim().toLowerCase();
  const filteredNavGroups = navGroups
    .map(group => ({
      ...group,
      items: group.items.filter(item => !navigationQuery
        || group.label.toLowerCase().includes(navigationQuery)
        || item.label.toLowerCase().includes(navigationQuery)
        || item.href.replace(/^\/admin\/?/, '').replaceAll('-', ' ').toLowerCase().includes(navigationQuery)),
    }))
    .filter(group => group.items.length > 0);
  const availablePaths = new Set<string>(navGroups.flatMap(group => group.items.map(item => item.href)));
  const reviewHref = ['/admin/verification/students', '/admin/trust-safety', '/admin/students', '/admin/orders']
    .find(href => availablePaths.has(href)) || '/admin';
  const mobileQuickLinks = [
    { href: '/admin', label: 'Home', icon: LayoutDashboard },
    { href: reviewHref, label: reviewHref === '/admin/orders' ? 'Orders' : 'Review', icon: reviewHref === '/admin/orders' ? ShoppingBag : ShieldCheck },
    ...(availablePaths.has('/admin/search') ? [{ href: '/admin/search', label: 'Search', icon: Search }] : []),
  ];

  const sidebar = (instance: 'desktop' | 'mobile') => (
      <div className="flex h-full flex-col bg-[#0b1220] text-white">
      <div className="relative flex h-[5.25rem] items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 ring-1 ring-primary/20">
          <ShieldCheck className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0">
          <span className="block truncate font-display text-sm font-bold tracking-tight">UniEco Ghana</span>
          <span className="block text-[11px] font-medium text-white/50">Management console</span>
        </div>
      </div>

      <div className="border-b border-white/10 px-3 py-3">
        <label className="mb-1.5 block px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45" htmlFor={`${instance}-admin-navigation-search`}>Find a tool</label>
        <div className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20">
          <Search className="h-4 w-4 shrink-0 text-white/45" aria-hidden="true" />
          <input
            id={`${instance}-admin-navigation-search`}
            type="search"
            value={navigationSearch}
            onChange={event => setNavigationSearch(event.target.value)}
            placeholder="Search menu"
            className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
            autoComplete="off"
          />
        </div>
      </div>

      <nav aria-label="Admin navigation" className="scrollbar-thin flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {filteredNavGroups.length === 0 && (
          <p className="px-3 py-5 text-sm text-white/55">No tools match “{navigationSearch}”.</p>
        )}
        {filteredNavGroups.map(group => {
          const groupId = `${instance}-admin-nav-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          const isExpanded = navigationQuery ? true : expandedNavGroups[group.label] ?? group.label === 'Overview';
          return (
            <div key={group.label}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-left text-sm font-semibold leading-snug text-white hover:bg-white/[0.06] hover:text-white"
                aria-expanded={isExpanded}
                aria-controls={groupId}
                onClick={() => setExpandedNavGroups(current => ({ ...current, [group.label]: !isExpanded }))}
              >
                <span className="min-w-0 break-words">{group.label}</span>
                <span className="flex shrink-0 items-center gap-2 text-[10px] font-medium tracking-normal text-white/75">
                  {group.items.length}
                  <ChevronRight className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-90')} aria-hidden="true" />
                </span>
              </button>
              {isExpanded && <div id={groupId} className="mt-1 space-y-0.5">
                {group.items.map(item => {
                  const Icon = ICON_MAP[item.icon] || Shield;
                  const isActive = activeItem?.href === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => { setMobileNavOpen(false); setNavigationSearch(''); }}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-[0_8px_20px_rgba(16,185,129,0.18)]'
                          : 'text-white/90 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 transition-transform group-hover:scale-105" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 bg-white/[0.03] p-3">
        <Link href="/" className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-white/55 hover:bg-white/10 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to site
        </Link>
        {user && (
          <p className="mt-1 truncate px-3 text-xs text-white/40">{user.email}</p>
        )}
      </div>
    </div>
  );

  return (
      <div className="flex h-[100dvh] min-h-0 w-full min-w-0 overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-800 bg-[#0b1220] xl:w-[17rem] lg:block">
        {sidebar('desktop')}
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <div className="workspace-page flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="z-30 flex h-14 shrink-0 lg:hidden items-center gap-3 border-b border-border bg-card px-3 shadow-[0_1px_0_rgba(15,23,42,0.03)] backdrop-blur sm:px-4">
            <SheetTrigger asChild>
              <Button variant="outline" className="h-11 shrink-0 gap-2 rounded-xl px-3" aria-label="Open management menu">
                <Menu className="h-5 w-5" /> Menu
              </Button>
            </SheetTrigger>
            <div className="min-w-0 flex-1">
              <span className="block truncate font-display text-sm font-bold text-foreground">{activeItem?.label || 'Management console'}</span>
              <span className="block truncate text-[11px] capitalize text-muted-foreground">UniEco Ghana · {user?.role?.replaceAll('_', ' ') || 'admin'}</span>
            </div>
            <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-xl" onClick={refreshManagementPage} aria-label="Refresh management page" title="Refresh page">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <div
              className={cn('h-2.5 w-2.5 shrink-0 rounded-full', isOnline ? 'bg-success' : 'bg-warning')}
              title={isOnline ? 'Device online' : 'Device offline'}
              aria-label={isOnline ? 'Device online' : 'Device offline'}
            />
          </header>
          <div className="ghana-stripe h-[3px] w-full shrink-0 lg:hidden" aria-hidden="true" />

          {!isOnline && (
            <div className="flex items-center gap-2 lg:hidden border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-warning-foreground" role="status">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>You’re offline. Changes aren’t being saved—reconnect and try again.</span>
            </div>
          )}


          <nav className="fixed inset-x-0 bottom-0 z-30 lg:hidden border-t border-border bg-card/95 px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur" aria-label="Mobile admin shortcuts">
            <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 rounded-2xl border border-border/80 bg-card p-1 shadow-[0_-8px_28px_rgba(15,23,42,0.08)]">
              {mobileQuickLinks.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || (href !== '/admin' && pathname.startsWith(href + '/'));
                return (
                  <Link
                    key={`${href}-${label}`}
                    href={href}
                    className={cn('flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{label}</span>
                  </Link>
                );
              })}
              <SheetTrigger asChild>
                <Button variant="ghost" className="flex min-h-12 h-auto flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium text-muted-foreground hover:bg-muted" aria-label="Open management menu">
                  <Menu className="h-5 w-5" />
                  <span>Menu</span>
                </Button>
              </SheetTrigger>
            </div>
          </nav>

        <header className="sticky top-0 z-20 hidden lg:flex min-h-[4.25rem] items-center justify-between gap-6 border-b border-slate-200/80 bg-card px-6 shadow-[0_1px_8px_rgba(15,23,42,0.035)] backdrop-blur-xl xl:px-8">
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <span>Management console</span><ChevronRight className="h-3 w-3" />
              <span className="truncate">{activeGroup?.label || 'Overview'}</span>
            </div>
            <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{activeItem?.label || 'Management console'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <Button variant="outline" size="sm" className="min-h-11 gap-2" onClick={refreshManagementPage} aria-label="Refresh management page">
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <span className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium', isOnline ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', isOnline ? 'bg-emerald-500' : 'bg-amber-500')} />
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <div className="hidden max-w-56 items-center gap-2.5 border-l border-slate-200 pl-4 2xl:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold uppercase text-emerald-700 ring-1 ring-emerald-100">{user?.email?.slice(0, 1) || 'U'}</div>
              <div className="min-w-0"><p className="truncate text-xs font-semibold text-foreground">{user?.email || 'UniEco administrator'}</p><p className="text-[10px] capitalize text-muted-foreground">{user?.role?.replaceAll('_', ' ') || 'admin'}</p></div>
            </div>
          </div>
        </header>
        <div className="ghana-stripe hidden h-[3px] w-full shrink-0 lg:block" aria-hidden="true" />
        {!isOnline && <div className="hidden lg:flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-900" role="status"><WifiOff className="h-4 w-4 shrink-0" /><span>You’re offline. Changes aren’t being saved—reconnect and try again.</span></div>}
        <main className="min-h-0 min-w-0 w-full flex-1 overflow-auto overscroll-contain pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
          {children}
        </main>
      </div>
      <SheetContent side="left" aria-describedby={undefined} className="h-[100dvh] w-[88vw] max-w-[22rem] border-white/10 bg-[#0b1220] p-0 text-white">
        <SheetTitle className="sr-only">Management menu</SheetTitle>
        {sidebar('mobile')}
      </SheetContent>
      </Sheet>
    </div>
  );
}
