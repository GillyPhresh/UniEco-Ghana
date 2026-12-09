import { requireInternalRequest } from '../_shared/internal-auth.ts';
import { outboundProvidersEnabled } from '../_shared/provider-mode.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function letter(subject:string,body:string,edition:string,action?:{label:string;href:string},stop?:string){
 const paragraphs=body.trim().split(/\r?\n\s*\n/).map(p=>'<p style="margin:0 0 16px">'+escapeHtml(p).replace(/\r?\n/g,'<br>')+'</p>').join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f1f5f3;color:#182720;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:584px;background:#fff;border:1px solid #d4dfd8;border-top:5px solid #00654b"><tr><td style="padding:24px 26px;border-bottom:1px solid #dde7e1;font-size:21px;font-weight:bold;color:#00553f">UniEco Ghana</td></tr><tr><td style="padding:26px;font-size:16px;line-height:1.55"><p style="margin:0 0 8px;font-size:13px;font-weight:bold;color:#356452">${edition}</p><h1 style="font-size:24px;line-height:1.25;margin:0 0 22px">${escapeHtml(subject)}</h1>${paragraphs}${action?`<p style="margin:22px 0 0"><a href="${escapeHtml(action.href)}" style="display:inline-block;background:#005b44;color:#fff;padding:12px 20px;font-weight:bold;text-decoration:none;border-radius:6px">${action.label}</a></p>`:''}</td></tr><tr><td style="padding:18px 26px;background:#f7faf8;color:#44584f;font-size:13px;line-height:1.6">UniEco Ghana · Campus commerce and community<br><a style="color:#005b44" href="mailto:info@uniecoghana.com">info@uniecoghana.com</a>${stop?`<br><a style="color:#355548" href="${escapeHtml(stop)}">Stop these emails</a>`:''}</td></tr></table></td></tr></table></body></html>`;
}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
Deno.serve(async req=>{
 const denied=requireInternalRequest(req);if(denied)return denied;
 if(req.method!=='POST')return new Response(null,{status:405});
 const {op,val,actor,optIn,address,subject,body:promotionBody}=await req.json();
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const step=async(action:string,value:string,h='',s='')=>{const r=await db.rpc('invitation_transition',{op:action,val:value,h,s,actor_id:actor||null,opt_in:optIn===true});if(r.error)throw Error('Action unavailable');return r.data;};
 try{
 if(op==='partner'){
 const key=Deno.env.get('RESEND_API_KEY');
 if(!outboundProvidersEnabled()||!key)return Response.json({error:'Provider unavailable'},{status:503});
 const {data:item,error}=await db.rpc('claim_partner_email',{actor,listing:val,expected_address:address,expected_subject:subject,expected_body:promotionBody});
 if(error||!item)return Response.json({error:'Listing unavailable or already handled'},{status:409});
 let state='Unconfirmed',receipt=null;
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'partner-'+await digest(val)},body:JSON.stringify({from:'UniEco Ghana <info@uniecoghana.com>',reply_to:'info@uniecoghana.com',to:[item.address],subject:item.subject,text:item.body,html:letter(item.subject,item.body,'PARTNERSHIP ENQUIRY')}),signal:AbortSignal.timeout(12000)});
 const result=await response.json();if(response.ok&&result.id){state='Accepted';receipt=result.id;}else if(response.status>=400&&response.status<500)state='Rejected';
 }catch{/* Never retry an uncertain delivery automatically. */}
 const saved=await db.from('outreach_partners').update({email_state:state,email_receipt:receipt,...(receipt?{reviewed_at:new Date().toISOString()}:{})}).eq('url',val);
 if(saved.error)throw saved.error;
 return Response.json({status:state});
 }
 if(op==='stop'){
 const hash=await digest(val);
 const {data,error}=await db.from('outreach_promotions').select('address').eq('unsubscribe_hash',hash).maybeSingle();
 if(error)throw error;
 if(data){const res=await db.from('outreach_invites').select('stop_hash').eq('address',data.address).single();if(res.error)throw res.error;await step('stop',res.data.stop_hash);return Response.json({ok:true});}
 }
 if(op==='promotion'){
 const key=Deno.env.get('RESEND_API_KEY');
 if(!outboundProvidersEnabled()||Deno.env.get('UNIECO_ENABLE_PROMOTIONS')!=='true'||!key)return Response.json({error:'Promotions disabled'},{status:503});
 const stop=token();
 const {data:id,error}=await db.rpc('claim_outreach_promotion',{admin_id:actor,recipient:address,title:subject,message:promotionBody,stop_hash:await digest(stop)});
 if(error)throw error;if(!id)return Response.json({status:'Skipped'});
 let state='Unconfirmed',receipt=null;
 const stopUrl='https://uniecoghana.com/invite#stop='+stop;
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'promotion-'+id},body:JSON.stringify({from:'UniEco Ghana <info@uniecoghana.com>',to:[address],subject,text:promotionBody+'\n\nUniEco Ghana · Unsubscribe: '+stopUrl,html:letter(subject,promotionBody,'A NOTE FROM UNIECO GHANA',{label:'Explore UniEco Ghana',href:'https://uniecoghana.com/signup'},stopUrl)}),signal:AbortSignal.timeout(12000)});
 const result=await r.json();if(r.ok&&result.id){state='Accepted';receipt=result.id;}else if(r.status>=400&&r.status<500){state='Rejected';}
 }catch{/* Ambiguous provider result: never replay automatically. */}
 const saved=await db.from('outreach_promotions').update({state,receipt}).eq('id',id);if(saved.error)throw saved.error;
 return Response.json({status:state});
 }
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
 const subjectLine=op==='request'?'Confirm your UniEco Ghana invitation request':'Your invitation to UniEco Ghana';
 const action=op==='request'?{label:'Confirm invitation request',href:base+'confirm='+a}:undefined;
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'outreach-'+(op==='send'?val:a)},body:JSON.stringify({from:'UniEco Ghana <info@uniecoghana.com>',reply_to:'info@uniecoghana.com',to:[item.address],subject:subjectLine,text,html:letter(subjectLine,body,op==='request'?'INVITATION REQUEST':'YOUR UNIECO INVITATION',action,base+'stop='+b)}),signal:AbortSignal.timeout(12000)});
 const receipt=await response.json();accepted=response.ok&&!!receipt.id;
 if(op==='send')await step(accepted?'accepted':'uncertain',val,accepted?receipt.id:'');
 if(!accepted)throw Error();
 }catch{if(op==='send'&&!accepted)await step('uncertain',val).catch(()=>{});return Response.json({error:'Delivery could not be verified'},{status:502});}
 return Response.json({ok:true});
 }catch{return Response.json({error:'This action is no longer available.'},{status:409});}
});
