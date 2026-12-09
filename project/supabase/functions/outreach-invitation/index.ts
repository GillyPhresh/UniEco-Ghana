import { requireInternalRequest } from '../_shared/internal-auth.ts';
import { outboundProvidersEnabled } from '../_shared/provider-mode.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
Deno.serve(async req=>{
 const denied=requireInternalRequest(req);if(denied)return denied;
 if(req.method!=='POST')return new Response(null,{status:405});
 const {op,val,actor,optIn}=await req.json();
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const step=async(action:string,value:string,h='',s='')=>{const r=await db.rpc('invitation_transition',{op:action,val:value,h,s,actor_id:actor||null,opt_in:optIn===true});if(r.error)throw Error('Action unavailable');return r.data;};
 try{
 if(op==='stop'||op==='confirm'){await step(op,await digest(val));return Response.json({ok:true});}
 if(op!=='request'&&op!=='send')return new Response(null,{status:400});
 const key=Deno.env.get('RESEND_API_KEY');
 if(!outboundProvidersEnabled()||!key)return Response.json({error:'Email provider unavailable'},{status:503});
 const a=token(),b=token(),base='https://uniecoghana.com/invite#';
 const item=await step(op==='request'?'request':'claim',val,await digest(a),await digest(b));
 if(!item.address)return Response.json({ok:true});
 const body=op==='request'?'Someone requested a UniEco Ghana invitation for this address. To confirm within 24 hours, open '+base+'confirm='+a+'. If this was not you, ignore this email.':item.body;
 const text=body.replace(a+'.',a+'\n')+'\n\nStop invitation emails: '+base+'stop='+b;
 let accepted=false;
 try{
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'outreach-'+(op==='send'?val:a)},body:JSON.stringify({from:'UniEco Ghana <info@uniecoghana.com>',reply_to:'info@uniecoghana.com',to:[item.address],subject:op==='request'?'Confirm your UniEco Ghana invitation request':'Your invitation to UniEco Ghana',text}),signal:AbortSignal.timeout(12000)});
 const receipt=await response.json();accepted=response.ok&&!!receipt.id;
 if(op==='send')await step(accepted?'accepted':'uncertain',val,accepted?receipt.id:'');
 if(!accepted)throw Error();
 }catch{if(op==='send'&&!accepted)await step('uncertain',val).catch(()=>{});return Response.json({error:'Delivery could not be verified'},{status:502});}
 return Response.json({ok:true});
 }catch{return Response.json({error:'This action is no longer available.'},{status:409});}
});
