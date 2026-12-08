'use client';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase/client';
import {openOpportunities} from '@/lib/ai/opportunity-board';
import {Button} from '@/components/ui/button';
type Lead={title:string;url:string;issuer:string;detail:string;deadline:string};
export function Opportunities(){
 const [rows,set]=useState<Lead[]>([]),[status,note]=useState('Checking approved sources…'),[version,refresh]=useState(0);
 useEffect(()=>{let active=true;const now=Date.now();const curated=openOpportunities(now);
 async function read(){
 const r=await supabase.from('campus_feed_public_items').select('title,canonical_url,source_label,excerpt,published_at,category')
 .gte('published_at',new Date(now-30*86400000).toISOString()).or('category.ilike.*opportun*,category.ilike.*event*,title.ilike.*partner*,title.ilike.*enterprise fair*,title.ilike.*scholarship*,title.ilike.*exhibitor*').order('published_at',{ascending:false}).limit(100);
 if(r.error)throw r.error;
 const seen=new Set<string>();const leads=[...curated,...(r.data??[]).map(d=>({title:d.title,url:d.canonical_url,issuer:d.source_label,detail:d.excerpt,deadline:'Check the original notice'}))].filter(x=>{
 try{const u=new URL(x.url);if(u.protocol!=='https:'||u.username||u.password)return false;u.hash='';for(const k of Array.from(u.searchParams.keys()))if(k.startsWith('utm_'))u.searchParams.delete(k);const key=u.href.replace(/\/$/,'');if(seen.has(key))return false;seen.add(key);return true;}catch{return false;}});
 if(active){set(leads);note('Public notices checked '+new Date().toLocaleString()+'. Verify deadlines and invitations at the source.');}}
 void read().catch(()=>{if(active){set(curated);note('The recent feed is unavailable. Showing current issuer notices only.');}});
 return ()=>{active=false;};},[version]);
 return <section className="space-y-3"><h2 className="text-xl font-semibold">Opportunities found</h2><p>Discover events, funding and calls from the scheduled campus research feed. A listed contact is not permission to message them.</p><p role="status" className="text-sm text-muted-foreground">{status}</p><Button variant="outline" onClick={()=>refresh(v=>v+1)}>Refresh opportunities</Button>
 {rows.map(l=><article key={l.url} className="space-y-2 rounded-xl border bg-card p-4"><small>{l.issuer}</small><h3 className="font-semibold">{l.title}</h3><p>{l.detail}</p><p className="text-sm">Deadline: {l.deadline}</p><a className="font-semibold text-primary underline" target="_blank" rel="noopener noreferrer" href={l.url}>Read original notice ↗</a><details><summary>Partnership next step</summary><p>Only if the organiser explicitly invites proposals, use the submission channel in the notice. Suggested opening: “Hello, I’m contacting you from UniEco Ghana about {l.title}. We help tertiary communities discover businesses and opportunities. Could we discuss sharing this opportunity with the students and businesses it is intended for?”</p></details></article>)}
 {!rows.length&&!status.startsWith('Checking')&&<p>No matching notices at the moment.</p>}</section>;
}
