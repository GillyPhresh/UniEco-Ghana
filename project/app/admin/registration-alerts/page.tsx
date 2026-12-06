'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AdminLayout, AdminRouteGuard } from '@/components/admin/admin-layout';
import { useAuth } from '@/lib/auth/auth-context';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { followupPhoneDigits } from '@/lib/registration/phone';
import { getRegistrationDetails, signupTypeLabel, type RegistrationDetails as Detail } from '@/lib/data/admin-registration-details';
import { RegistrationDetails } from '@/components/admin/registration-details';
import { FollowupActions } from '@/components/admin/registration-followup-actions';

type Contact = {
  id: string; created_at: string; kind: string; full_name: string | null; email: string | null;
  email_confirmed: boolean; phone: string | null; business_name: string | null; business_phone: string | null;
  business_email: string | null; university_name: string | null;
};
type Cursor = Pick<Contact, 'created_at' | 'id'> | null;
const pageSize = 25;
const labels: Record<string,string> = { buyer: 'Student buyer setup', student: 'Student seller setup', external_vendor: 'Business setup',
  undecided: 'Account setup', student_completed: 'Student registered', vendor_completed: 'Business registered' };

function emailLink(value: string | null) {
  return value && /^[^\s@,;:?<>]+@[^\s@,;:?<>]+\.[^\s@,;:?<>]+$/.test(value)
    ? `mailto:${encodeURIComponent(value).replace('%40','@')}` : undefined;
}

function ContactLine({ label, value, phone = false }: { label: string; value: string | null; phone?: boolean }) {
  const digits = phone ? followupPhoneDigits(value) : null;
  const href = phone ? (digits ? `tel:+${digits}` : undefined) : emailLink(value);
  return <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="break-all text-sm">{href ? <a className="inline-flex min-h-[44px] items-center font-medium text-primary underline" href={href}>{value}</a>
      : value || 'Not on file'}</dd>
  </div>;
}

function ContactList({ view }: { view: 'pending' | 'completed' }) {
  const [pages, setPages] = useState<Cursor[]>([null]);
  const cursor = pages[pages.length - 1];
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<Contact[]>([]);
  const [details, setDetails] = useState<Map<string, Detail> | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let current = true;
    async function load() {
      setStatus('loading'); setRows([]); setHasNext(false);
      try {
        const {data,error} = await supabase.rpc('registration_contact_page', {
          p_view: view, p_before: cursor?.created_at ?? null, p_before_id: cursor?.id ?? null, p_limit: pageSize + 1,
        });
        if (error) throw error;
        if (!current) return;
        const records = (data ?? []) as Contact[];
        const result = await getRegistrationDetails(records.slice(0,pageSize).map(row => row.id), view === 'completed');
        if (!current) return;
        setDetails(result);
        setRows(records.slice(0,pageSize)); setHasNext(records.length > pageSize); setStatus('ready');
      } catch { if (current) setStatus('error'); }
    }
    void load();
    return () => { current = false; };
  }, [view,cursor,revision]);

  return <section className="space-y-3" aria-label="Registration contacts">
    <div className="flex items-center justify-between gap-2">
      <span aria-live="polite" className="text-sm text-muted-foreground">Page {pages.length}</span>
      <Button variant="outline" disabled={status==='loading'} onClick={() => {setPages([null]); setRevision(n=>n+1);}}>Refresh</Button>
    </div>
    {status==='loading' ? <p role="status">Loading contacts…</p> : status==='error' ? <p role="alert">Contacts could not be loaded. Refresh to retry.</p>
      : rows.length===0 ? <p>{view==='pending' ? 'No unfinished registrations on this page.' : 'No completed registration alerts on this page.'}</p>
      : rows.map(row => <Card key={row.id}><CardContent className="space-y-3 p-4">
        <div><p className="text-xs text-muted-foreground">{details?.get(row.id)?.signup_type ? signupTypeLabel(details.get(row.id)!.signup_type) : labels[row.kind] || 'Registration'} · {new Date(row.created_at).toLocaleDateString('en-GH', {dateStyle:'medium'})}</p>
          <h2 className="break-words text-lg font-semibold">{row.full_name || 'Name not on file'}</h2>
          <p className="break-words text-sm">{[row.business_name,row.university_name].filter(Boolean).join(' · ')}</p></div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <ContactLine label={row.email && !row.email_confirmed ? 'Signup email · unconfirmed' : 'Signup email'} value={row.email}/>
          <ContactLine label="Account phone" value={row.phone} phone/>
          {(row.business_phone || row.business_email) && <>
            <ContactLine label="Business phone" value={row.business_phone} phone/>
            <ContactLine label="Business email" value={row.business_email}/>
          </>}
        </dl>
        {details?.get(row.id) ? <details className="rounded-xl border border-border">
          <summary className="min-h-11 cursor-pointer px-3 py-3 text-sm font-semibold">Registration details</summary>
          <RegistrationDetails value={details.get(row.id)!} />
        </details> : <p className="text-xs text-muted-foreground">Additional registration details unavailable.</p>}
        {view === 'pending' && <FollowupActions name={row.full_name} accountPhone={row.phone} businessPhone={row.business_phone}
          email={emailLink(row.email) ?? emailLink(row.business_email)} />}
      </CardContent></Card>)}
    <nav aria-label="Contact pages" className="flex justify-between">
      <Button variant="outline" disabled={pages.length<2 || status==='loading'} onClick={()=>setPages(p=>p.slice(0,-1))}>Previous</Button>
      <Button variant="outline" disabled={!hasNext || status!=='ready'} onClick={()=>{
        const last=rows[rows.length-1]; if(last) setPages(p=>[...p,{created_at:last.created_at,id:last.id}]);
      }}>Next</Button>
    </nav>
  </section>;
}

function Followups() {
  const { user } = useAuth();
  const [view,setView] = useState<'pending'|'completed'>('pending');
  if (user?.role !== 'super_admin') return null;
  return <main className="mx-auto w-full max-w-4xl space-y-4 p-4 sm:p-6">
    <header><p className="text-xs font-semibold text-primary">Super Admin · Private</p>
      <h1 className="text-2xl font-bold">Registration follow-ups</h1>
      <p className="mt-1 text-sm text-muted-foreground">Unfinished accounts appear 30 minutes after signup. Use submitted contacts for registration support only.</p>
      <Link href="/admin/users" className="inline-flex min-h-11 items-center font-semibold text-primary underline">View all registered users</Link></header>
    <div className="grid grid-cols-2 gap-2 sm:flex">{(['pending','completed'] as const).map(key=><Button key={key} className="min-h-11" aria-pressed={view===key} variant={view===key?'default':'outline'} onClick={()=>setView(key)}>
      {key==='pending'?'Needs follow-up':'Completed alerts'}</Button>)}</div>
    <ContactList key={user.id+view} view={view}/>
  </main>;
}

export default function RegistrationAlertsPage() {
  return <AdminRouteGuard><AdminLayout><Followups/></AdminLayout></AdminRouteGuard>;
}
