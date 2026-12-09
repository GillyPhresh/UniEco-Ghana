'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';

type Filters = { category: string | null; campus: string | null };
export function SellerOfferPreference({userId,category,campus}: {userId:string; category:string; campus:string}) {
  const [saved,setSaved]=useState<Filters|null|undefined>(undefined);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let current=true;
    setSaved(undefined); setMessage('');
    void supabase.from('seller_digest_preferences').select('category,campus').eq('user_id',userId).maybeSingle()
      .then(({data,error})=>{if(current){if(error)setMessage('Could not load your preference.');else setSaved(data as Filters|null);}});
    return ()=>{ current=false; };
  },[userId,attempt]);
  const filters={category:category||null,campus:campus||null};
  const same=saved && saved.category===filters.category && saved.campus===filters.campus;
  async function save(mute:boolean){
    setBusy(true); setMessage('');
    try {
      const result=mute?await supabase.from('seller_digest_preferences').delete().eq('user_id',userId):
        await supabase.from('seller_digest_preferences').upsert({user_id:userId,...filters});
      if(result.error)throw result.error;
      setSaved(mute?null:filters); setMessage(mute?'Seller alerts are off.':'Seller alerts saved.');
    }catch{setMessage('Could not save your preference. Please try again.');}finally{setBusy(false);}
  }
  return <section className="my-3 rounded-xl border bg-card p-3 text-sm">
    <h2 className="font-semibold">Seller alerts</h2>
    <p className="my-1 text-muted-foreground">Follow your selected campus and category for up to one promoted seller a day in Notifications. With no filters, offers come from across Ghana.</p>
    {saved!==undefined && <div className="flex flex-wrap gap-2">
      {!same && <Button variant="outline" disabled={busy} onClick={()=>void save(false)}>{saved?'Use current filters':'Follow seller offers'}</Button>}
      {saved && <Button variant="outline" disabled={busy} onClick={()=>void save(true)}>Turn off seller alerts</Button>}
    </div>}
    <span role="status">{message}</span>{saved===undefined && message && <Button variant="outline" onClick={()=>retry(x=>x+1)}>Retry</Button>}
  </section>;
}
