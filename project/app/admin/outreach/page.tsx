'use client';
import {useEffect,useState} from 'react';
import {AdminLayout,AdminRouteGuard} from '@/components/admin/admin-layout';
import {supabase} from '@/lib/supabase/client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Opportunities} from './opportunities';
type Draft={id:string;address:string;channel:string;evidence:string;body:string;state:string};
type Desk={drafts:Draft[];audit:{id:number;action:string;created_at:string}[]};
function DeskContent(){
 const [tab,selectTab]=useState<'research'|'contacts'>('research');
 const [data,set]=useState<Desk|null>(null),[busy,lock]=useState(false),[error,err]=useState('');
 async function refresh(){const r=await supabase.rpc('manage_outreach_desk',{op:'list'});if(r.error)throw r.error;set(r.data as Desk);}
 useEffect(()=>{void refresh().catch(()=>err('Could not load the outreach desk.'));},[]);
 async function run(op:string,form?:FormData,target?:string){if(busy)return;lock(true);err('');try{
 if(op==='send'){const response=await fetch('/api/outreach/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,val:target})});if(!response.ok)throw Error('Send was not confirmed. Refresh before taking further action.');}else if(op!=='list'){const r=await supabase.rpc('manage_outreach_desk',{op,address_input:String(form?.get('address')??''),channel_input:String(form?.get('channel')??''),evidence_input:String(form?.get('evidence')??''),target:target??null});if(r.error)throw r.error;}await refresh();
 }catch(e){err((e as {message?:string}).message||'Action failed. Please refresh.');}finally{lock(false);}}
 return <main className="mx-auto max-w-3xl space-y-5 p-4 sm:p-8"><header><p className="text-sm text-primary">Management · Private</p><h1 className="text-2xl font-bold">Outreach desk</h1><p>Prepare and review messages for people who requested contact. Only confirmed website invitations can be emailed. Other drafts are simulations.</p></header>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 <nav aria-label="Outreach queues" className="flex flex-wrap gap-2">{(['research','contacts'] as const).map(t=><Button key={t} variant={tab===t?'default':'outline'} aria-pressed={tab===t} onClick={()=>selectTab(t)}>{t==='research'?'Opportunities found':'Ready to contact'}</Button>)}</nav>
 {tab==='research'?<Opportunities/>:<>
 <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={e=>{e.preventDefault();void run('create',new FormData(e.currentTarget));}}><h2 className="font-semibold">Record permission and prepare a draft</h2><label>Email or account handle<Input name="address" required maxLength={254}/></label><label>Channel <select className="rounded border bg-background p-2" name="channel"><option>Email</option><option>Social reply</option></select></label><label>Where and when did they request contact?<Input name="evidence" required minLength={5} maxLength={500} placeholder="Example: enquiry form, date and submission reference"/></label><Button disabled={busy}>Create draft</Button></form>
 <form className="grid gap-2 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();void run('stop',new FormData(e.currentTarget));}}><label>Record an unsubscribe<Input name="address" required placeholder="Exact email or account handle"/></label><Button variant="outline" disabled={busy}>Stop outreach to this contact</Button></form>
 <h2 className="font-semibold">Recent drafts <Button variant="ghost" disabled={busy} onClick={()=>void run('list')}>Refresh</Button></h2>
 {!data?'Loading desk…':!data.drafts.length?'No drafts yet.':data.drafts.map(d=><article key={d.id} className="space-y-2 break-words rounded-xl border p-4"><b>{d.address}</b> · {d.channel} · {d.state}<p>{d.body}</p><p className="text-sm text-muted-foreground">Permission: {d.evidence}</p><div className="flex gap-2">{(d.state==='pending'?['approve','reject']:d.state==='approved'?(d.evidence.startsWith('Confirmed website invitation request · ')?['send']:['simulate']):[]).map(op=><Button key={op} disabled={busy} variant="outline" onClick={()=>void run(op,undefined,d.id)} className="capitalize">{op}</Button>)}</div></article>)}
 <details><summary>Recent audit activity</summary>{data?.audit.map(a=><p key={a.id}>{new Date(a.created_at).toLocaleString()} · {a.action}</p>)}</details></>}</main>;
}
export default function Outreach(){return <AdminRouteGuard><AdminLayout><DeskContent/></AdminLayout></AdminRouteGuard>}
