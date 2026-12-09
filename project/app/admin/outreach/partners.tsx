'use client';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase/client';
type Partner={url:string;organisation:string;notice:string;channel:string|null;found_at:string;reviewed_at:string|null;email_subject:string|null;email_body:string|null;email_state:string|null};
export function Partners(){
 const [preview,review]=useState(''),[busy,lock]=useState(false),[message,note]=useState('');
 async function send(r:Partner){
   if(busy||preview!==r.url)return;
   lock(true);note('');
   try{const response=await fetch('/api/outreach/partner',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({val:r.url,address:r.channel,subject:r.email_subject,body:r.email_body})});
     if(!response.ok)throw Error();const result=await response.json();
     note(result.status==='Accepted'?'Resend accepted the email for '+r.organisation+'.':r.organisation+' — '+result.status+'.');
   }catch{note('Send was not confirmed. Check the listing status before taking further action.');}
   finally{lock(false);review('');refresh(v=>v+1);}
 }
 const [rows,set]=useState<Partner[]>([]),[error,warn]=useState(false),[rev,refresh]=useState(0);
 useEffect(()=>{let active=true;void(async()=>{try{const r=await supabase.from('outreach_partners').select('*').order('found_at',{ascending:false}).limit(100);if(r.error)throw r.error;if(active){set(r.data??[]);warn(false);}}catch{if(active)warn(true);}})();return()=>{active=false;};},[rev]);
 return <section className="space-y-3"><h2 className="font-semibold">Ghana partnership enquiries</h2><p>Checked daily at 7:15 a.m. Ghana time. Verify that the invitation is still open before contacting the organiser.</p>
 {error&&<p role="alert">Could not load or update partnership records.</p>}
 <p role="status">{message}</p>
 {rows.map(r=><article key={r.url} className="rounded border p-3"><strong>{r.organisation}</strong><p>{r.notice}</p><small>Found {new Date(r.found_at).toLocaleDateString()} · {r.reviewed_at?'Already contacted':'Not marked contacted'}</small><p><a href={r.url} target="_blank" rel="noopener noreferrer" className="underline">Check invitation and contact channel</a> {r.channel}</p><details><summary>Suggested enquiry</summary><p>Hello {r.organisation} team, I’m writing from UniEco Ghana about {r.notice}. Could we share an upcoming opportunity with students and businesses in our tertiary community? Please let us know what information you would like included.</p></details>
 {r.email_state&&<p>Email status: {r.email_state}</p>}
 {!r.reviewed_at&&!r.email_state&&r.channel&&r.email_body&&r.email_subject&&
 (preview===r.url?<div className="my-3 grid gap-2 rounded border p-3"><p>From: info@uniecoghana.com<br/>To: {r.channel}</p><strong>{r.email_subject}</strong><p className="whitespace-pre-wrap">{r.email_body}</p><button className="rounded bg-primary p-2 text-primary-foreground" disabled={busy} onClick={()=>void send(r)}>{busy?'Sending…':'Send email now'}</button><button disabled={busy} onClick={()=>review('')}>Cancel</button></div>:<button className="my-2 block rounded bg-primary px-4 py-2 text-primary-foreground" disabled={busy} onClick={()=>review(r.url)}>Send partnership email</button>)}
 {!r.reviewed_at&&!r.email_state&&!preview&&<button onClick={async()=>{const x=await supabase.from('outreach_partners').update({reviewed_at:new Date().toISOString()}).eq('url',r.url);if(x.error)warn(true);else refresh(v=>v+1);}}>Mark contacted</button>}</article>)}</section>;
}
