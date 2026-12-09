'use client';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase/client';
type Partner={url:string;organisation:string;notice:string;channel:string|null;found_at:string;reviewed_at:string|null};
export function Partners(){
 const [rows,set]=useState<Partner[]>([]),[error,warn]=useState(false),[rev,refresh]=useState(0);
 useEffect(()=>{let active=true;void(async()=>{try{const r=await supabase.from('outreach_partners').select('*').order('found_at',{ascending:false}).limit(100);if(r.error)throw r.error;if(active){set(r.data??[]);warn(false);}}catch{if(active)warn(true);}})();return()=>{active=false;};},[rev]);
 return <section className="space-y-3"><h2 className="font-semibold">Ghana partnership enquiries</h2><p>Checked daily at 7:15 a.m. Ghana time. Verify that the invitation is still open before contacting the organiser.</p>
 {error&&<p role="alert">Could not load or update partnership records.</p>}
 {rows.map(r=><article key={r.url} className="rounded border p-3"><strong>{r.organisation}</strong><p>{r.notice}</p><small>Found {new Date(r.found_at).toLocaleDateString()} · {r.reviewed_at?'Already contacted':'Not marked contacted'}</small><p><a href={r.url} target="_blank" rel="noopener noreferrer" className="underline">Check invitation and contact channel</a> {r.channel}</p><details><summary>Suggested enquiry</summary><p>Hello {r.organisation} team, I’m writing from UniEco Ghana about {r.notice}. Could we share an upcoming opportunity with students and businesses in our tertiary community? Please let us know what information you would like included.</p></details>
 {!r.reviewed_at&&<button onClick={async()=>{const x=await supabase.from('outreach_partners').update({reviewed_at:new Date().toISOString()}).eq('url',r.url);if(x.error)warn(true);else refresh(v=>v+1);}}>Mark contacted</button>}</article>)}</section>;
}
