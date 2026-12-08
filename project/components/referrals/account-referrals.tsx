'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';

export function AccountReferrals({ userId, student, business, admin }: {
  userId: string; student: boolean; business: boolean; admin: boolean;
}) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from('referral_reminder_subscribers').select('user_id').eq('user_id', userId).maybeSingle();
        if (error) throw error;
        if (active) setEnabled(Boolean(data));
      } catch { if (active) setError('Could not load your reminder preference.'); }
    }
    void load();
    return () => { active = false; };
  }, [userId, attempt]);
  async function toggle(next: boolean) {
    setBusy(true); setError('');
    try {
      const result = next ? await supabase.from('referral_reminder_subscribers').insert({ user_id: userId })
        : await supabase.from('referral_reminder_subscribers').delete().eq('user_id', userId);
      if (result.error && !(next && result.error.code === '23505')) throw result.error;
      setEnabled(next);
    } catch { setError('Could not save your preference. Please try again.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="Referral earnings" className="mb-6 space-y-3 rounded-2xl border bg-card p-4">
    <h2 className="font-semibold">Check my referral earnings</h2>
    <p className="text-sm text-muted-foreground">See which registrations qualified, what is under review and what has been paid.</p>
    <div className="flex flex-wrap gap-2">{([
      [student, '/dashboard/referrals', 'Student earnings'], [business, '/vendor-dashboard/referrals', 'Business earnings'],
      [admin, '/university-admin', 'Administrator scorecard'],
    ] as const).map(([show, href, title]) => show && <Link key={href} href={href} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold text-primary">{title}</Link>)}</div>
    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={enabled === true} disabled={busy || enabled === null}
      onChange={event => void toggle(event.target.checked)} />Remind me each evening to share my referral link</label>
    <p className="text-xs text-muted-foreground">From 7 p.m. Ghana time, through your enabled notification channels. Turn this off anytime.</p>
    {error && <p role="status" className="text-sm">{error} {enabled === null && <button type="button" className="underline" onClick={() => { setError(''); setAttempt(n => n+1); }}>Retry</button>}</p>}
  </section>;
}
