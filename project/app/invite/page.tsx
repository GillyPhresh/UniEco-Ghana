'use client';
import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import Link from 'next/link';
export default function Invitation(){
 const [op,setOp]=useState('request'),[value,setValue]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[done,finish]=useState(false),[marketing,setMarketing]=useState(false);
 useEffect(()=>{const q=new URLSearchParams(location.hash.slice(1));for(const action of ['confirm','stop'])if(q.has(action)){setOp(action);setValue(q.get(action)||'');break;}},[]);
 const requesting=op==='request';
 return <main className="mx-auto max-w-lg space-y-5 px-5 py-10 pb-28 sm:py-16">
  <p className="font-semibold text-primary">UniEco Ghana</p>
  <h1 className="text-3xl font-bold">{requesting?'Email me a UniEco invitation':op==='confirm'?'Confirm your invitation request':'Stop invitation emails'}</h1>
  <p className="leading-relaxed">{requesting?'New to UniEco? Request one invitation to discover campus businesses, services and opportunities. We’ll send a confirmation link if your address is eligible.':op==='confirm'?'Confirm below to let the UniEco team email your signup invitation.':'Confirm below to stop invitation emails to this address.'}</p>
  {requesting&&<p className="rounded-lg border bg-card p-3 text-sm leading-relaxed">Already have a UniEco account? You don’t need an invitation—<Link className="font-semibold text-primary underline" href="/signin">sign in here</Link>. Invitation emails are for eligible new members.</p>}
  <form className="space-y-5" onSubmit={async e=>{
   e.preventDefault();if(busy||done)return;setBusy(true);setMessage('');
   try{
    const r=await fetch('/api/outreach/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,val:value.trim(),marketing})});
    if(!r.ok){setMessage(r.status===503?'The invitation email service is temporarily unavailable. Please try again later.':'We couldn’t complete that request. Check the link and try again, or contact info@uniecoghana.com.');return;}
    finish(true);
    setMessage(requesting?'If your address is eligible for a new-member invitation, a confirmation email should arrive shortly. Already registered? Sign in instead—existing members are not sent another invitation.':op==='confirm'?'Your request is confirmed and will be reviewed by UniEco Ghana.':'You have opted out of invitation emails.');
   }catch{setMessage('We couldn’t reach the invitation service. Check your connection and try again.');}
   finally{setBusy(false);}
  }}>
   {requesting&&<>
    <label className="block space-y-2 font-medium">Email address<Input required type="email" autoComplete="email" inputMode="email" maxLength={254} value={value} onChange={e=>setValue(e.target.value)}/></label>
    <label className="flex items-start gap-2 text-sm leading-relaxed"><input type="checkbox" checked={marketing} onChange={e=>setMarketing(e.target.checked)} className="mt-1"/><span>Yes, email me occasional UniEco Ghana news, opportunities and platform updates. Optional; unsubscribe anytime.</span></label>
   </>}
   <Button type="submit" disabled={busy||done} className="min-h-12 w-full">{busy?'Sending…':requesting?'Request confirmation email':op==='confirm'?'Confirm request':'Unsubscribe'}</Button>
  </form>
  <p aria-live="polite" role="status" className="min-h-6 text-sm leading-relaxed">{message}</p>
  <p className="text-sm"><Link className="font-medium text-primary underline" href="/signup">Create an account</Link><span className="px-2 text-muted-foreground">·</span><Link className="font-medium text-primary underline" href="/signin">Sign in</Link></p>
 </main>
}
