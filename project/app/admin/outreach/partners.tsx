'use client';

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase/client';

type Partner={url:string;organisation:string;notice:string;channel:string|null;found_at:string;last_seen_at:string;reviewed_at:string|null;email_subject:string|null;email_body:string|null;email_state:string|null;email_checked_at:string|null;lead_type:string};
type Discovery={discovered_count:number;ready_count:number;created_at:string;pages_checked?:number;contacts_found?:number};

const kindLabel=(kind:string)=>kind==='opportunity'?'Opportunity':kind==='event'?'Event':kind==='notice'?'Notice':'Partnership';

export function Partners({canSend}: {canSend:boolean}){
 const autoStarted=useRef(false);
 const checkingRef=useRef(false);
 const [preview,review]=useState(''),[confirmed,confirm]=useState(false),[busy,lock]=useState(false),[discovering,setDiscovering]=useState(false),[checking,setChecking]=useState(false),[message,note]=useState(''),[query,setQuery]=useState(''),[kind,setKind]=useState('all');
 const [rows,setRows]=useState<Partner[]>([]),[latest,setLatest]=useState<Discovery|null>(null),[error,warn]=useState(''),[rev,refresh]=useState(0);
 const load=useCallback(async()=>{
   const [leadResult,runResult]=await Promise.all([
     supabase.from('outreach_partners').select('*').order('last_seen_at',{ascending:false}).limit(250),
     supabase.from('outreach_discovery_runs').select('discovered_count,ready_count,created_at,pages_checked,contacts_found').order('id',{ascending:false}).limit(1).maybeSingle(),
   ]);
   if(leadResult.error)throw leadResult.error;
   if(runResult.error)throw runResult.error;
   setRows((leadResult.data??[]) as Partner[]);setLatest(runResult.data as Discovery|null);warn('');
 },[]);
 useEffect(()=>{let active=true;void load().catch(()=>{if(active)warn('Could not load the prospect queue. Refresh and try again.');});return()=>{active=false;};},[load,rev]);
 const ready=useMemo(()=>rows.filter(r=>!r.reviewed_at&&!r.email_state&&r.channel&&r.email_body&&r.email_subject),[rows]);
 const visible=useMemo(()=>rows.filter(r=>(kind==='all'||r.lead_type===kind)&&(!query||`${r.organisation} ${r.notice} ${r.channel??''}`.toLowerCase().includes(query.toLowerCase()))),[rows,kind,query]);

 const checkDelivery=useCallback(async()=>{
   if(checkingRef.current)return;checkingRef.current=true;setChecking(true);
   try{const response=await fetch('/api/outreach/reconcile',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const result=await response.json().catch(()=>({}));if(!response.ok)throw Error();if(result.checked){note(`Checked ${result.checked} sent email${result.checked===1?'':'s'} · ${result.delivered} confirmed delivered to recipient mail server${result.notConfirmed?` · ${result.notConfirmed} still unconfirmed`:''}.`);refresh(v=>v+1);}else if(result.notConfirmed)note(`${result.notConfirmed} email status${result.notConfirmed===1?'':'es'} could not be confirmed yet. Check Resend or try again later.`);}
   catch{note('Delivery status could not be checked just now. Your send records are unchanged.');}
   finally{checkingRef.current=false;setChecking(false);}
 },[]);
 useEffect(()=>{void checkDelivery();},[checkDelivery]);

 const findProspects=useCallback(async()=>{
   if(discovering)return;setDiscovering(true);note('Checking approved notices and their official source pages for published organisation inboxes…');
   try{const result=await supabase.rpc('refresh_ghana_partnerships');if(result.error)throw result.error;const summary=result.data as {status?:string;discovered?:number;ready?:number};const enriched=await fetch('/api/outreach/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});const contacts=await enriched.json().catch(()=>({}));if(!enriched.ok)throw Error();note(`${summary.discovered??0} relevant public notices checked · ${contacts.pagesChecked??0} official pages checked · ${contacts.contactsFound??0} new published organisation inbox${contacts.contactsFound===1?'':'es'} added. Messages are specific permission-to-share enquiries, ready for your review.`);refresh(v=>v+1);}
   catch{note('Could not refresh public-source prospects. Your existing queue is unchanged.');}
   finally{setDiscovering(false);}
 },[discovering]);
 useEffect(()=>{if(autoStarted.current)return;autoStarted.current=true;void findProspects();},[findProspects]);
 async function send(r:Partner){
   if(busy||preview!==r.url||!confirmed)return;
   lock(true);note('Sending this reviewed message…');
   try{const response=await fetch('/api/outreach/partner',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({val:r.url,address:r.channel,subject:r.email_subject,body:r.email_body})});
     const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.error||'The email provider did not accept the message.');
     note(result.status==='Accepted'?`Resend accepted the email to ${r.organisation}.`:`${r.organisation} — ${result.status}.`);
     if(result.status==='Accepted')void checkDelivery();
   }catch(e){note((e as {message?:string}).message||'Send was not confirmed. Refresh the queue and check status before retrying.');}
   finally{lock(false);review('');confirm(false);refresh(v=>v+1);}
 }
 async function markContacted(r:Partner){const result=await supabase.from('outreach_partners').update({reviewed_at:new Date().toISOString()}).eq('url',r.url);if(result.error)warn('Could not update this prospect.');else refresh(v=>v+1);}

 return <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
   <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Daily public-source discovery</p><h2 className="text-xl font-bold">Partnership & opportunity prospects</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">UniEco checks recent notices from approved public sources, matches opportunities relevant to tertiary communities and prepares a message when the notice itself publishes a general organisation inbox. No contact hunting or typing required.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>void checkDelivery()} disabled={checking} className="min-h-11 shrink-0 rounded-lg border px-4 py-2 font-semibold disabled:opacity-60">{checking?'Checking delivery…':'Check sent email status'}</button><button type="button" onClick={()=>void findProspects()} disabled={discovering} className="min-h-11 shrink-0 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">{discovering?'Finding prospects…':'Find prospects now'}</button></div></div>
   <div className="grid gap-2 sm:grid-cols-3"><div className="rounded-xl border p-3"><strong className="block text-2xl">{rows.length}</strong><span className="text-sm text-muted-foreground">Public notices in queue</span></div><div className="rounded-xl border border-primary/30 bg-primary/5 p-3"><strong className="block text-2xl">{ready.length}</strong><span className="text-sm text-muted-foreground">Messages ready for your review</span></div><div className="rounded-xl border p-3"><strong className="block text-2xl">{rows.filter(r=>!r.channel).length}</strong><span className="text-sm text-muted-foreground">No public organisation email listed</span></div></div>
   <div className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"><span>{latest?`Last discovery: ${new Date(latest.created_at).toLocaleString()} · ${latest.discovered_count} notices · ${latest.pages_checked??0} pages checked · ${latest.contacts_found??latest.ready_count} public inboxes added`:'Daily opportunity matching runs at 7:15 a.m. Ghana time; official contact-page checks start automatically when this Desk opens.'}</span><span className="text-muted-foreground">One message at a time · review before sending</span></div>
   <p className="text-sm text-muted-foreground">Automatic checks are limited to approved official source pages and published general-purpose inboxes (for example, info@ or partnerships@). Each draft asks permission to share that source’s notice; it is not a bulk signup promotion. Personal addresses and social-media profiles are not harvested, and no address is guessed.</p>
   {error&&<p role="alert" className="text-destructive">{error}</p>}<p role="status" aria-live="polite" className="text-sm">{message}</p>
   <div className="grid gap-2 sm:grid-cols-[1fr_auto]"><input aria-label="Search prospects" className="min-h-11 rounded-lg border bg-background px-3" placeholder="Search organisations, notices or contact addresses" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filter prospect type" className="min-h-11 rounded-lg border bg-background px-3" value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All prospect types</option><option value="partnership">Partnerships</option><option value="opportunity">Opportunities</option><option value="event">Events</option><option value="notice">Notices</option></select></div>
   <div className="space-y-3">{visible.map(r=><article key={r.url} className="space-y-3 rounded-xl border p-4">
     <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{kindLabel(r.lead_type)}</span><strong>{r.organisation}</strong>{r.email_state&&<span className="rounded-full bg-muted px-2.5 py-1 text-xs">Email: {r.email_state}</span>}</div>
     {r.email_state==='Accepted'&&<p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">Resend accepted the request; recipient delivery is not confirmed yet. Use “Check sent email status” to see the latest provider event.</p>}
     {r.email_state==='Sent by Resend'&&<p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">Resend reports the message was sent for delivery, but there is no recipient-server delivery confirmation yet.</p>}
     {r.email_state==='Delivery delayed'&&<p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">The recipient mail server has delayed delivery. Check again later for an updated provider event.</p>}
     {r.email_state==='Delivered to recipient mail server'&&<p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Resend reports delivery to the recipient’s mail server. This cannot confirm inbox placement or that the person read it.{r.email_checked_at?` Checked ${new Date(r.email_checked_at).toLocaleString()}.`:''}</p>}
     {r.email_state==='Opened'&&<p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Resend reports an open event. Email privacy settings can affect open tracking.</p>}
     {r.email_state==='Link clicked'&&<p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">Resend reports a link click from the email.</p>}
     {['Bounced','Suppressed by Resend','Failed','Reported as spam'].includes(r.email_state??'')&&<p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">The provider reports a delivery problem. This message is not considered delivered; review the recipient and Resend event details before trying another address.</p>}
     <p className="font-medium">{r.notice}</p><p className="text-xs text-muted-foreground">Source checked {new Date(r.last_seen_at||r.found_at).toLocaleDateString()} · {r.reviewed_at?'Already contacted':'Not contacted'}</p>
     <p className="text-sm"><a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">Review original notice and source ↗</a></p>
     {r.channel?<p className="break-all text-sm"><span className="font-medium">Published organisation inbox:</span> {r.channel}</p>:<p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">No general contact email was published in this notice. Open the source to see its official contact options; no address has been guessed.</p>}
     {r.email_state&&<p className="text-sm text-muted-foreground">This contact is not currently available for another send.</p>}
   {!r.reviewed_at&&!r.email_state&&r.channel&&r.email_body&&r.email_subject&&(preview===r.url?<div className="space-y-3 rounded-xl border border-primary/30 bg-background p-4"><div className="rounded-lg bg-[#064b3b] p-4 text-white"><p className="font-bold">UniEco Ghana</p><p className="text-xs text-white/80">YOUR CAMPUS. YOUR MARKETPLACE. YOUR COMMUNITY.</p></div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Message preview · {r.lead_type}</p><p className="text-sm"><b>From:</b> UniEco Ghana &lt;info@uniecoghana.com&gt;<br/><b>To:</b> {r.channel}</p><p className="font-semibold">{r.email_subject}</p><div className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-sm leading-relaxed">{r.email_body}</div><p className="text-xs text-muted-foreground">The delivered email includes a branded HTML layout and a link to stop further contact.</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)} className="mt-1"/><span>I have checked the original notice and confirm this published inbox is appropriate for this one-to-one enquiry.</span></label><div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60" disabled={busy||!confirmed||!canSend} onClick={()=>void send(r)}>{busy?'Sending…':'Send this email'}</button><button type="button" className="min-h-11 rounded-lg border px-4 py-2" disabled={busy} onClick={()=>{review('');confirm(false);}}>Cancel</button></div>{!canSend&&<p className="text-sm text-amber-700">Partner email is paused until the Email setup panel shows this path as ready.</p>}</div>:<div className="flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50" disabled={!canSend} onClick={()=>{review(r.url);confirm(false);}}>Review email & send</button><button type="button" className="min-h-11 rounded-lg border px-4 py-2 text-sm" onClick={()=>void markContacted(r)}>Mark contacted elsewhere</button>{!canSend&&<span className="self-center text-sm text-amber-700">Email setup required before sending.</span>}</div>)}
   </article>)}{!visible.length&&<p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">{rows.length?'No prospects match these filters yet.':'No public notices matched yet. Try Find prospects now or check back after the next daily feed update.'}</p>}</div>
 </section>;
}
