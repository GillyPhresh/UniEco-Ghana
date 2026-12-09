'use client';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase/client';

export function MarketingAudience(){
 const [rows,setRows]=useState<{address:string}[]|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);
 const [selected,select]=useState<string[]>([]),[subject,title]=useState(''),[body,edit]=useState('');
 const [preview,review]=useState(false),[busy,lock]=useState(false),[report,note]=useState<string[]>([]);
 async function deliver(){
   if(!preview||busy)return;
   lock(true);note([]);
   try{for(const address of selected){
     try{const r=await fetch('/api/outreach/promotion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address,subject,body})});
       if(!r.ok)throw Error();const result=await r.json();
       if(!['Accepted','Rejected','Skipped','Unconfirmed'].includes(result.status))throw Error();
       note(v=>[...v,address+' — '+result.status]);
     }catch{note(v=>[...v,address+' — not confirmed; remaining recipients not attempted.']);break;}
   }}finally{lock(false);review(false);select([]);}
 }
 useEffect(()=>{let active=true;setRows(null);setFailed(false);
   void (async()=>{try{const {data,error}=await supabase.rpc('outreach_marketing_audience');
     if(error)throw error;if(active)setRows(data??[]);
   }catch{if(active)setFailed(true);}})();
   return ()=>{active=false;};
 },[revision]);
 return <section className="space-y-2 rounded-xl border bg-card p-4">
   <h2 className="font-semibold">Confirmed promotional subscribers</h2>
   <p className="text-sm">Latest 100 people who confirmed occasional UniEco updates. Share <a href="/invite" className="underline">the invitation page</a> to grow this list.</p>
   <button type="button" disabled={busy} className="underline" onClick={()=>{select([]);review(false);reload(n=>n+1);}}>Refresh subscribers</button>
   {failed?<p role="alert">Subscriber list unavailable.</p>:!rows?<p>Loading subscribers…</p>:rows.length?<fieldset disabled={preview||busy}>{rows.map(r=><label key={r.address} className="block py-1"><input type="checkbox" checked={selected.includes(r.address)} onChange={e=>select(e.target.checked?[...selected,r.address]:selected.filter(a=>a!==r.address))}/> {r.address}</label>)}</fieldset>:<p>No confirmed promotional subscribers yet.</p>}
   {!!selected.length&&<div className="grid gap-2">{preview?<><h3>Review individual emails to {selected.length} subscribers</h3><strong>{subject}</strong><p className="whitespace-pre-wrap">{body}</p><small>Each email includes its own unsubscribe link. Accepted means Resend accepted the email, not confirmed inbox delivery.</small>
   <button disabled={busy} onClick={()=>void deliver()}>{busy?'Sending…':'Approve and send'}</button><button disabled={busy} onClick={()=>review(false)}>Back to edit</button></>:<>
   <label>Subject<input className="block w-full border bg-background p-2" value={subject} maxLength={120} onChange={e=>title(e.target.value)}/></label>
   <label>Message<textarea className="block w-full border bg-background p-2" value={body} maxLength={2000} onChange={e=>edit(e.target.value)}/></label>
   <button disabled={subject.trim().length<4||body.trim().length<20} onClick={()=>review(true)}>Preview selected emails</button></>}</div>}
   <ul aria-live="polite">{report.map(line=><li key={line}>{line}</li>)}</ul>
 </section>;
}
