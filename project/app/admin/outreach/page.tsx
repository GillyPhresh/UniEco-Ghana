'use client';
import {useEffect,useState} from 'react';
import {AdminLayout,AdminRouteGuard} from '@/components/admin/admin-layout';
import {supabase} from '@/lib/supabase/client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Opportunities} from './opportunities';
import {MarketingAudience} from './marketing-audience';
import {Partners} from './partners';
type Draft={id:string;address:string;channel:string;evidence:string;body:string;state:string};
type Desk={drafts:Draft[];audit:{id:number;action:string;created_at:string}[]};
const AUDIENCES={
 students:{label:'Students and graduates',copy:'Discover campus businesses, events, useful services and opportunities in one place. Explore UniEco Ghana and create your account at https://uniecoghana.com/signup.'},
 vendors:{label:'Campus vendors and entrepreneurs',copy:'UniEco Ghana helps students discover campus businesses and services. Create a business account to introduce your products and services to tertiary communities: https://uniecoghana.com/signup.'},
 public:{label:'Public institutions and government teams',copy:'UniEco Ghana connects tertiary communities with useful services, events and opportunities. We welcome conversations with public institutions about relevant information for students: https://uniecoghana.com/.'},
 businesses:{label:'Private businesses',copy:'UniEco Ghana helps students and communities discover businesses and services. If your organisation serves tertiary communities, learn about joining UniEco Ghana: https://uniecoghana.com/signup.'},
 creators:{label:'Content creators and marketers',copy:'UniEco Ghana brings campus businesses, student communities and opportunities together. Explore the platform and contact us if you would like to discuss a suitable collaboration: https://uniecoghana.com/.'},
 partners:{label:'Other community partners',copy:'UniEco Ghana supports discovery of businesses, services, events and opportunities across tertiary communities. Learn more and get in touch about a relevant partnership: https://uniecoghana.com/.'},
} as const;
function DeskContent(){
 const [tab,selectTab]=useState<'research'|'contacts'>('research');
 const [data,set]=useState<Desk|null>(null),[busy,lock]=useState(false),[error,err]=useState('');
 const [audience,setAudience]=useState<keyof typeof AUDIENCES>('students');
 async function refresh(){const r=await supabase.rpc('manage_outreach_desk',{op:'list'});if(r.error)throw r.error;set(r.data as Desk);}
 useEffect(()=>{void refresh().catch(()=>err('Could not load the outreach desk.'));},[]);
 async function run(op:string,form?:FormData,target?:string){if(busy)return;lock(true);err('');try{
 if(op==='send'){const response=await fetch('/api/outreach/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,val:target})});if(!response.ok)throw Error('Send was not confirmed. Refresh before taking further action.');}else if(op!=='list'){const r=await supabase.rpc('manage_outreach_desk',{op,address_input:String(form?.get('address')??''),channel_input:String(form?.get('channel')??''),evidence_input:String(form?.get('evidence')??''),target:target??null});if(r.error)throw r.error;}await refresh();
 }catch(e){err((e as {message?:string}).message||'Action failed. Please refresh.');}finally{lock(false);}}
 return <main className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8"><header><p className="text-sm text-primary">Management · Private</p><h1 className="text-2xl font-bold">Outreach desk</h1><p>Prepare and review messages for people who requested contact. Only confirmed website invitations can be emailed. Other drafts are simulations.</p></header>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 <section aria-labelledby="audience-message-heading" className="space-y-3 rounded-xl border border-primary/30 bg-card p-4 shadow-sm"><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Ready-to-use outreach</p><h2 id="audience-message-heading" className="text-lg font-semibold">Choose an audience and copy a message</h2><p className="text-sm text-muted-foreground">These tailored introductions stay available here while you review opportunities or manage contact requests.</p></div><label className="block space-y-1">Audience<select className="block w-full rounded border bg-background p-2" value={audience} onChange={e=>setAudience(e.target.value as keyof typeof AUDIENCES)}>{Object.entries(AUDIENCES).map(([key,item])=><option key={key} value={key}>{item.label}</option>)}</select></label><p className="rounded-lg bg-muted p-3 text-sm">{AUDIENCES[audience].copy}</p><Button type="button" variant="outline" onClick={()=>void navigator.clipboard.writeText(AUDIENCES[audience].copy)}>Copy message</Button></section>
 <nav aria-label="Outreach queues" className="flex flex-wrap gap-2">{(['research','contacts'] as const).map(t=><Button key={t} variant={tab===t?'default':'outline'} aria-pressed={tab===t} onClick={()=>selectTab(t)}>{t==='research'?'Opportunities found':'Ready to contact'}</Button>)}</nav>
 {tab==='research'?<><Partners/><Opportunities/></>:<>
 <MarketingAudience/>
 <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={e=>{e.preventDefault();void run('create',new FormData(e.currentTarget));}}><h2 className="font-semibold">Record permission and prepare a draft</h2><label>Email or account handle<Input name="address" required maxLength={254}/></label><label>Channel <select className="rounded border bg-background p-2" name="channel"><option>Email</option><option>Social reply</option></select></label><label>Where and when did they request contact?<Input name="evidence" required minLength={5} maxLength={500} placeholder="Example: enquiry form, date and submission reference"/></label><Button disabled={busy}>Create draft</Button></form>
 <form className="grid gap-2 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();void run('stop',new FormData(e.currentTarget));}}><label>Record an unsubscribe<Input name="address" required placeholder="Exact email or account handle"/></label><Button variant="outline" disabled={busy}>Stop outreach to this contact</Button></form>
 <h2 className="font-semibold">Recent drafts <Button variant="ghost" disabled={busy} onClick={()=>void run('list')}>Refresh</Button></h2>
 {!data?'Loading desk…':!data.drafts.length?'No drafts yet.':data.drafts.map(d=><article key={d.id} className="space-y-2 break-words rounded-xl border p-4"><b>{d.address}</b> · {d.channel} · {d.state}<p>{d.body}</p><p className="text-sm text-muted-foreground">Permission: {d.evidence}</p><div className="flex gap-2">{(d.state==='pending'?['approve','reject']:d.state==='approved'?(d.evidence.startsWith('Confirmed website invitation request · ')?['send']:['simulate']):[]).map(op=><Button key={op} disabled={busy} variant="outline" onClick={()=>void run(op,undefined,d.id)} className="capitalize">{op}</Button>)}</div></article>)}
 <details><summary>Recent audit activity</summary>{data?.audit.map(a=><p key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.action}</p>)}</details></>}</main>;
}
export default function Outreach(){return <AdminRouteGuard><AdminLayout><DeskContent/></AdminLayout></AdminRouteGuard>}
