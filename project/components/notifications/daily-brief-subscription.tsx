'use client';
import {useEffect,useState} from 'react';
import {useAuth} from '@/lib/auth/auth-context';
import {supabase} from '@/lib/supabase/client';
import {Button} from '@/components/ui/button';

export function DailyBriefSubscription(){
  const {user}=useAuth();
  const id=user?.id;
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    let current=true;
    setEnabled(null);setError(false);
    if(id) void supabase.from('daily_brief_subscribers').select('user_id').eq('user_id',id).maybeSingle().then(({data,error})=>{
      if(current){setError(!!error);if(!error)setEnabled(!!data);}
    });
    return ()=>{current=false;};
  },[id]);
  async function toggle(){
    if(!id||enabled===null||busy)return;
    setBusy(true);setError(false);
    try{
      const result=enabled?await supabase.from('daily_brief_subscribers').delete().eq('user_id',id):
        await supabase.from('daily_brief_subscribers').insert({user_id:id});
      if(result.error)throw result.error;
      setEnabled(!enabled);
    }catch{setError(true);}finally{setBusy(false);}
  }
  if(enabled===null)return null;
  return <section className="my-5 rounded-xl border p-4">
    <h2 className="font-semibold">Across Ghana: daily brief</h2>
    <p className="my-2 text-sm text-muted-foreground">Get one daily roundup of news, opportunities and campus promotions. Choose In-App or Push under Announcements below. For phone alerts, also enable push on this device.</p>
    <Button type="button" variant="outline" disabled={busy} onClick={toggle}>{enabled?'Stop daily brief':'Subscribe to daily brief'}</Button>
    {error&&<p role="alert">Your preference could not be saved. Please try again.</p>}
  </section>;
}
