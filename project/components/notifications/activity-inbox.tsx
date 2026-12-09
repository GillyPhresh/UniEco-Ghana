'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { registrationReminderRole } from '@/lib/auth/registration-access';
import { RouteGuard } from '@/lib/auth/route-guard';
import { SiteHeader } from '@/components/layout/site-header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Bell, CheckCheck, Trash2, MessageSquare, Calendar, Star, Megaphone,
  ShieldCheck, ShoppingBag, CreditCard, Store, RefreshCw, Settings,
  Filter,
} from 'lucide-react';
import {
  getNotifications, markNotificationRead, deleteNotification,
  getUnreadCountsByCategory,
} from '@/lib/data/communication-client';
import type { NotificationWithMeta, NotificationCategory } from '@/lib/types/communication';
import { NOTIFICATION_CATEGORIES_FULL, NOTIFICATION_CATEGORY_LABELS } from '@/lib/types/communication';
import Link from 'next/link';
import { sectionNames, type Section } from '@/lib/notifications/sections';
import { supabase } from '@/lib/supabase/client';
import { announceUnreadChange } from '@/lib/notifications/unread-events';

function normalizeNotificationActionUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const parsed = new URL(value.trim(), window.location.origin);
    const trustedHosts = new Set([window.location.hostname, 'uniecoghana.com', 'www.uniecoghana.com']);
    if (!['http:', 'https:'].includes(parsed.protocol) || !trustedHosts.has(parsed.hostname)) return null;
    if (parsed.pathname.startsWith('//')) return null;
    return `${parsed.pathname || '/'}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

const TYPE_ICONS: Record<string, typeof Bell> = {
  message: MessageSquare,
  event: Calendar,
  review: Star,
  announcement: Megaphone,
  verification: ShieldCheck,
  order_placed: ShoppingBag,
  order_accepted: ShoppingBag,
  order_cancelled: ShoppingBag,
  payment_successful: CreditCard,
  payment_failed: CreditCard,
  subscription_expiring: RefreshCw,
  vendor_approved: ShieldCheck,
  vendor_rejected: ShieldCheck,
  student_verified: ShieldCheck,
  new_message: MessageSquare,
  new_review: Star,
  event_reminder: Calendar,
  ad_approved: Megaphone,
  support_ticket_update: MessageSquare,
};

function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return date.toLocaleDateString('en-GH', { month: 'short', day: 'numeric' });
}

type FilterCategory = 'all' | NotificationCategory;

export default function ActivityInbox({section='bell'}:{section?:Section}) {
  return (
    <RouteGuard requireAuth>
      <NotificationsContent key={section} section={section} />
    </RouteGuard>
  );
}

function NotificationsContent({section}:{section:Section}) {
  const { registrationAccess } = useAuth();
  const showPaymentReminders = Boolean(registrationReminderRole(registrationAccess));
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<NotificationWithMeta[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [notifs, counts] = await Promise.all([
      getNotifications(100, undefined, false, showPaymentReminders, false, section),
      getUnreadCountsByCategory(showPaymentReminders, false, section),
    ]);
    setNotifications(notifs);
    setUnreadCounts(counts);
    setLoading(false);
  }, [showPaymentReminders,section]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    await markNotificationRead(id);
    loadData();
  };

  const handleMarkAllRead = async () => {
    const {error}=await supabase.rpc('read_my_activity_section',{section,filter_category:activeFilter==='all'?null:activeFilter,include_reminders:showPaymentReminders});
    if(!error) announceUnreadChange();
    loadData();
  };

  const handleDelete = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    await deleteNotification(id);
  };

  const filtered = notifications.filter((n) => {
    if (activeFilter !== 'all' && n.category !== activeFilter) return false;
    if (showUnreadOnly && n.is_read) return false;
    return true;
  });

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);
  const categories: { key: FilterCategory; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: totalUnread },
    ...NOTIFICATION_CATEGORIES_FULL.filter(c => c.key !== 'messages').filter(c=>unreadCounts[c.key] || notifications.some(n=>n.category===c.key)).map((c) => ({
      key: c.key as FilterCategory,
      label: c.label,
      count: unreadCounts[c.key] || 0,
    })),
  ];

  return (
    <>
      <SiteHeader />
      <main className="container py-6 sm:py-8 max-w-4xl">
        <div className="mb-6 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {sectionNames[section]}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalUnread > 0 ? `${totalUnread} unread notification${totalUnread > 1 ? 's' : ''}` : 'You are all caught up'}
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>button]:min-h-11 [&>a]:min-h-11">
            <Button
              variant={showUnreadOnly ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowUnreadOnly(!showUnreadOnly)}
              aria-pressed={showUnreadOnly}
            >
              <Filter className="mr-1.5 h-4 w-4" />
              Unread only
            </Button>
            {totalUnread > 0 && (
              <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
                <CheckCheck className="mr-1.5 h-4 w-4" />
                Mark all read
              </Button>
            )}
            <Button variant="ghost" size="sm" asChild>
              <Link href="/dashboard/notifications/preferences">
                <Settings className="mr-1.5 h-4 w-4" />
                Preferences
              </Link>
            </Button>
          </div>
        </div>

        {/* Category tabs */}
        <div role="group" aria-label="Notification categories" className="mb-4 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setActiveFilter(cat.key)}
              aria-pressed={activeFilter === cat.key}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                activeFilter === cat.key
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {cat.label}
              {cat.count > 0 && (
                <span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold ${
                  activeFilter === cat.key ? 'bg-primary-foreground/20' : 'bg-primary/10 text-primary'
                }`}>
                  {cat.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
        ) : filtered.length > 0 ? (
            <div className="space-y-3">
              {filtered.map((n) => {
                const Icon = TYPE_ICONS[n.type || ''] || Bell;
                const paymentReminder = n.type === 'registration_payment_required';
                if (paymentReminder && !showPaymentReminders) return null;
                const actionUrl = paymentReminder ? '/payments/registration-checkout' : normalizeNotificationActionUrl(n.action_url || n.link);
                return (
                  <Card
                    key={n.id}
                    className={n.is_read ? '' : 'border-primary/30 bg-primary/5'}
                  >
                    <CardContent className="flex items-start gap-2 p-3 [overflow-wrap:anywhere] sm:gap-3 sm:p-4">
                      {actionUrl ? (
                        <Link
                          href={actionUrl}
                          prefetch={paymentReminder ? false : undefined}
                          onClick={(event) => {
                            if (!n.is_read) void handleMarkRead(n.id);
                            if (paymentReminder && event.button === 0 && !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
                              event.preventDefault();
                              window.location.assign(actionUrl);
                            }
                          }}
                          className="flex min-w-0 flex-1 items-start gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          aria-label={`Open notification: ${n.title}`}
                        >
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${n.is_read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">{n.title}</span>
                              <Badge variant="secondary" className="text-xs">
                                {NOTIFICATION_CATEGORY_LABELS[n.category] || n.category}
                              </Badge>
                            </span>
                            {n.body && <span className="mt-0.5 block text-sm text-muted-foreground">{n.body}</span>}
                            <span className="mt-2 flex items-center gap-3">
                              <span className="text-xs text-muted-foreground/70">{timeAgo(n.created_at)}</span>
                              <span className="text-xs font-medium text-primary">Open task</span>
                            </span>
                          </span>
                        </Link>
                      ) : (
                        <>
                          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${n.is_read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                            <Icon className="h-5 w-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-foreground">{n.title}</p>
                              <Badge variant="secondary" className="text-xs">{NOTIFICATION_CATEGORY_LABELS[n.category] || n.category}</Badge>
                            </div>
                            {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                            <p className="mt-2 text-xs text-muted-foreground/70">{timeAgo(n.created_at)}</p>
                          </div>
                        </>
                      )}
                      <div className="flex shrink-0 flex-col items-center gap-1 sm:flex-row [&>button]:h-11 [&>button]:w-11">
                        {!n.is_read && (
                          <button
                            onClick={() => handleMarkRead(n.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                            title="Mark as read"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(n.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
        ) : (
          <EmptyState
            icon={Bell}
            title="No notifications"
            description="You will see messages, event reminders, review responses, order updates, and platform announcements here."
          />
        )}
      </main>
    </>
  );
}
