import { supabase } from '@/lib/supabase/client';

export type HeaderUnreadCounts = { messages: number; notifications: number; home?:number; updates?:number; shop?:number; account?:number; mate?:number };

/** Counts only: do not download private message bodies for navigation badges.
 * Explicit owner filters supplement, never replace, the existing database RLS. */
export async function getHeaderUnreadCounts(userId: string, includeRegistrationReminders: boolean): Promise<HeaderUnreadCounts> {
  const messages = supabase.from('messages').select('id', { count: 'exact', head: true })
    .eq('recipient_id', userId).eq('is_read', false).eq('is_deleted', false);
  const notifications = supabase.rpc('my_activity_counts',{include_reminders:includeRegistrationReminders});
  const [chatResult, alertResult] = await Promise.all([messages, notifications]);
  if (chatResult.error || alertResult.error) throw new Error('Unread counts could not load.');
  const counts=alertResult.data ?? {};
  return { messages: chatResult.count ?? 0, notifications: counts.bell ?? 0, home:counts.home??0, updates:counts.updates??0, shop:counts.shop??0, account:counts.account??0,mate:counts.mate??0 };
}
