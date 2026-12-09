'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Home, MapPinned, Store, Newspaper, User } from 'lucide-react';
import { useAuth } from '@/lib/auth/auth-context';
import { cn } from '@/lib/utils';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { getPublicAvatarUrl } from '@/lib/storage/avatar-url';
import {SectionBadge} from '@/components/notifications/section-badge';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home, sections: ['/community'] },
  { href: '/marketplace', label: 'Shop', icon: Store, sections: ['/business', '/cart', '/orders', '/wishlist', '/categories'] },
  { href: '/campus-mate', label: 'Campus Mate', icon: MapPinned, sections: [] },
  { href: '/updates', label: 'Updates', icon: Newspaper, sections: ['/events'] },
  { href: '/dashboard', label: 'Account', icon: User, sections: ['/profile'] },
] as const;

const HIDDEN_SECTIONS = [
  '/admin', '/vendor-dashboard', '/dashboard/messages', '/signin', '/signup',
  '/onboarding', '/auth', '/forgot-password', '/verify-email', '/payments', '/checkout',
];

function withinSection(pathname: string, section: string) {
  return pathname === section || (section !== '/' && pathname.startsWith(`${section}/`));
}

export function MobileBottomNav({ inbox = false }: { inbox?: boolean } = {}) {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!inbox && HIDDEN_SECTIONS.some((section) => withinSection(pathname, section))) return null;

  return (
    <nav
      className={cn('border-t border-border/80 bg-background/95 backdrop-blur-xl', inbox ? 'shrink-0' : 'fixed inset-x-0 bottom-0 z-40 lg:hidden')}
      aria-label="Mobile bottom navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid min-h-[3.75rem] max-w-xl grid-cols-5 items-stretch gap-1 px-2 pb-1 pt-1">
        {NAV_ITEMS.map((item) => {
          const isActive = !inbox && (withinSection(pathname, item.href) || item.sections.some((section) => withinSection(pathname, section)));
          const href = item.label === 'Account' && !user ? '/signin?next=%2Fdashboard' : item.href;
          const current = isActive && (pathname === item.href ? 'page' : 'location');
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={href}
              onClick={pathname === '/' && item.href === '/' ? () => window.dispatchEvent(new Event('unieco:home-reselected')) : undefined}
              className={cn(
                'relative flex min-h-[3.25rem] min-w-0 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
              aria-current={current || undefined}
            >
              <span className={cn('flex h-9 w-10 items-center justify-center transition-colors', isActive ? 'rounded-xl bg-primary/10 text-primary' : 'text-muted-foreground')}>
                {item.label === 'Account' && user ? <Avatar aria-hidden="true" className={cn('h-7 w-7', isActive && 'ring-2 ring-primary ring-offset-2 ring-offset-background')}>
                  <AvatarImage src={getPublicAvatarUrl(user.profile?.avatar_url)} alt="" />
                  <AvatarFallback className="bg-muted text-xs font-bold">{user.profile?.full_name?.trim().slice(0,1).toUpperCase() || <User size={16}/>}</AvatarFallback>
                </Avatar> : <Icon aria-hidden="true" className="h-[23px] w-[23px]" strokeWidth={isActive ? 2.6 : 1.8} fill={isActive && item.href === '/' ? 'currentColor' : 'none'} />}
              </span>
              <span className="absolute left-1/2 top-0.5 ml-1"><SectionBadge href={item.href}/></span>
              <span className="whitespace-nowrap text-[10px] font-medium leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
