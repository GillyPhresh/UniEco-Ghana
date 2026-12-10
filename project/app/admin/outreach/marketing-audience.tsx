'use client';
import {useCallback,useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase/client';

type SentEmail={address:string;subject:string;state:string;created_at:string};
export function MarketingAudience({canSend}: {canSend:boolean}){
 const [rows,setRows]=useState<{address:string}[]|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);
 const [selected,select]=useState<string[]>([]),[subject,title]=useState('A better way to discover Ghana’s campus community'),[body,edit]=useState('Hello,\n\nUniEco Ghana brings students, graduates and organisations together to discover campus businesses, useful services, events and opportunities across Ghana.\n\nExplore what is happening in tertiary communities and create your account to get started.\n\nVisit https://uniecoghana.com/signup\n\nWe would be glad to welcome you.\n\nUniEco Ghana');
 const [preview,review]=useState(false),[busy,lock]=useState(false),[report,note]=useState<string[]>([]);
 const [history,setHistory]=useState<SentEmail[]>([]),[historyLoading,setHistoryLoading]=useState(true),[historyError,setHistoryError]=useState(''),[deliveryStatus,setDeliveryStatus]=useState('');
 const loadHistory=useCallback(async()=>{setHistoryLoading(true);setHistoryError('');try{const response=await fetch('/api/outreach/history',{cache:'no-store'});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Could not load email activity.');setHistory(result.emails??[]);}catch(e){setHistoryError((e as {message?:string}).message||'Could not load email activity.');}finally{setHistoryLoading(false);}},[]);
 async function deliver(){
   if(!preview||busy)return;
   if(!canSend){note(['Email is not ready to send. Check the Email setup and delivery panel above.']);return;}
   lock(true);note([]);
   try{for(const address of selected){
     try{const r=await fetch('/api/outreach/promotion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address,subject,body})});
       const result=await r.json().catch(()=>({}));if(!r.ok)throw Error(result.error||'The email was not accepted.');
       if(!['Accepted','Rejected','Skipped','Unconfirmed'].includes(result.status))throw Error();
       note(v=>[...v,address+' — '+result.status]);
     }catch(e){note(v=>[...v,address+' — '+((e as {message?:string}).message||'not confirmed; remaining recipients were not attempted.')]);break;}
   }}finally{lock(false);review(false);select([]);await loadHistory();}
 }
 useEffect(()=>{let active=true;setRows(null);setFailed(false);
   void (async()=>{try{const {data,error}=await supabase.rpc('outreach_marketing_audience');
     if(error)throw error;if(active)setRows(data??[]);
   }catch{if(active)setFailed(true);}})();
   return ()=>{active=false;};
 },[revision]);
 useEffect(()=>{void loadHistory();},[loadHistory]);
 return <section className="space-y-2 rounded-xl border bg-card p-4">
   <h2 className="font-semibold">Email people who asked for UniEco updates</h2>
   <p className="text-sm">Only verified, opted-in subscribers appear here. Choose recipients, review the message, then send one-to-one. Each email includes an unsubscribe link; opted-out and recently contacted addresses are excluded automatically.</p>
   <p className="rounded-lg bg-muted p-3 text-sm"><strong>How to grow this list:</strong> Share <a href="/invite" className="font-semibold underline">the UniEco invitation page</a>. People confirm their email and separately choose whether to receive occasional updates.</p>
   <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{rows?.length??0} confirmed subscriber{rows?.length===1?'':'s'} · {selected.length} selected</span><div className="flex gap-3"><button type="button" disabled={busy||!rows?.length||preview} className="underline" onClick={()=>select(rows?.map(r=>r.address)??[])}>Select all</button><button type="button" disabled={busy||!selected.length||preview} className="underline" onClick={()=>select([])}>Clear selection</button><button type="button" disabled={busy} className="underline" onClick={()=>{select([]);review(false);reload(n=>n+1);}}>Refresh list</button></div></div>
   {failed?<p role="alert">Subscriber list is unavailable. Refresh the page or check admin access.</p>:!rows?<p>Loading the confirmed subscriber list…</p>:rows.length?<fieldset disabled={preview||busy} className="max-h-64 space-y-1 overflow-y-auto rounded-lg border p-3">{rows.map(r=><label key={r.address} className="flex min-h-9 items-center gap-2 break-all text-sm"><input type="checkbox" checked={selected.includes(r.address)} onChange={e=>select(e.target.checked?[...selected,r.address]:selected.filter(a=>a!==r.address))}/> {r.address}</label>)}</fieldset>:<p className="rounded-lg border border-dashed p-4 text-sm">No confirmed update subscribers yet. Share the invitation page above to invite people to opt in.</p>}
   {!!selected.length&&<div className="grid gap-2 rounded-lg border border-primary/30 p-3">{preview?<><h3 className="font-semibold">Review email to {selected.length} subscriber{selected.length===1?'':'s'}</h3><strong>{subject}</strong><p className="whitespace-pre-wrap rounded-lg bg-muted p-3">{body}</p><small>Each recipient gets an individual branded email with an unsubscribe link. A send is reported as delivered only after Resend confirms delivery to the recipient’s mail server.</small>
   <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||!canSend} className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50" onClick={()=>void deliver()}>{busy?'Sending…':`Approve and email ${selected.length} subscriber${selected.length===1?'':'s'}`}</button><button type="button" disabled={busy} className="min-h-11 rounded-lg border px-4" onClick={()=>review(false)}>Back to edit</button></div>{!canSend&&<p className="text-sm text-amber-700">Sending is paused until the email setup panel above shows this campaign as ready.</p>}</>:<>
   <label>Subject<input className="block w-full border bg-background p-2" value={subject} maxLength={120} onChange={e=>title(e.target.value)}/></label>
   <label>Message<textarea className="block w-full border bg-background p-2" value={body} maxLength={2000} onChange={e=>edit(e.target.value)}/></label>
   <button type="button" className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50" disabled={subject.trim().length<4||body.trim().length<20||!canSend} onClick={()=>review(true)}>Preview selected emails</button>{!canSend&&<p className="text-sm text-amber-700">{selected.length?'The email setup is not ready yet. See the status panel above.':'Email setup must be ready before creating a send preview.'}</p>}</>}</div>}
   <ul aria-live="polite">{report.map(line=><li key={line}>{line}</li>)}</ul>
   <section className="mt-4 space-y-2 border-t pt-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Recent campaign emails</h3><div className="flex gap-3"><button type="button" disabled={busy} className="underline" onClick={()=>void loadHistory()}>Refresh activity</button><button type="button" disabled={busy} className="underline" onClick={async()=>{setDeliveryStatus('Checking provider delivery…');try{const response=await fetch('/api/outreach/reconcile',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'Could not check delivery yet.');setDeliveryStatus(`${result.checked??0} status update${result.checked===1?'':'s'} checked · ${result.delivered??0} confirmed delivered${result.notConfirmed?` · ${result.notConfirmed} still pending or unconfirmed`:''}.`);await loadHistory();}catch(e){setDeliveryStatus((e as {message?:string}).message||'Could not check delivery yet.');}}}>Check delivery</button></div></div>{deliveryStatus&&<p role="status" className="text-sm">{deliveryStatus}</p>}{historyError&&<p role="alert" className="text-sm text-destructive">{historyError}</p>}{historyLoading?<p className="text-sm">Loading recent email activity…</p>:history.length?<ul className="max-h-72 space-y-2 overflow-y-auto">{history.map((item,index)=><li key={`${item.created_at}-${item.address}-${index}`} className="rounded-lg border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong className="break-all">{item.address}</strong><span className="rounded-full bg-muted px-2 py-0.5">{item.state}</span></div><p className="mt-1">{item.subject}</p><time className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</time></li>)}</ul>:<p className="rounded-lg border border-dashed p-4 text-sm">No campaign emails have been sent yet.</p>}</section>
 </section>;
}
