import { requireInternalRequest } from '../_shared/internal-auth.ts';
import { labelResendEvent } from '../_shared/outreach-email-status.ts';
import { outboundProvidersEnabled } from '../_shared/provider-mode.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function letter(subject:string,body:string,edition:string,action?:{label:string;href:string},stop?:string){
 const paragraphs=body.trim().split(/\r?\n\s*\n/).map(p=>'<p style="margin:0 0 16px">'+escapeHtml(p).replace(/\r?\n/g,'<br>')+'</p>').join('');
 const actionHtml=action?`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr><td bgcolor="#00664f" style="border-radius:6px"><a href="${escapeHtml(action.href)}" style="display:inline-block;padding:13px 21px;color:#fff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:6px">${escapeHtml(action.label)}</a></td></tr></table>`:'';
 const social='<a href="https://facebook.com/uniecoghana" style="color:#00664f;text-decoration:underline">Facebook</a> &nbsp;·&nbsp; <a href="https://instagram.com/uniecoghana" style="color:#00664f;text-decoration:underline">Instagram</a> &nbsp;·&nbsp; <a href="https://twitter.com/uniecoghana" style="color:#00664f;text-decoration:underline">X</a>';
 const preheader=escapeHtml(body.trim().replace(/\s+/g,' ').slice(0,120));
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f2f5f3;color:#1b2923;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${preheader}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f5f3"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:620px;background:#fff;border:1px solid #dbe5df;border-radius:10px;overflow:hidden"><tr><td style="padding:21px 28px;background:#064b3b;border-bottom:4px solid #e7bb35"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font-size:23px;line-height:1.2;font-weight:700;letter-spacing:.2px;color:#fff">UniEco Ghana</td></tr><tr><td style="padding-top:5px;color:#d8ebe3;font-size:12px;letter-spacing:.3px">YOUR CAMPUS. YOUR MARKETPLACE. YOUR COMMUNITY.</td></tr></table></td></tr><tr><td style="padding:30px 30px 27px;font-size:16px;line-height:1.68"><p style="margin:0 0 10px;color:#00765a;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase">${escapeHtml(edition)}</p><h1 style="margin:0 0 22px;color:#142b22;font-size:25px;line-height:1.28;font-weight:700">${escapeHtml(subject)}</h1>${paragraphs}${actionHtml}</td></tr><tr><td style="padding:19px 30px;background:#f7faf8;border-top:1px solid #e1e9e4;color:#52645a;font-size:13px;line-height:1.7"><strong style="color:#1b392c">UniEco Ghana</strong><br><a href="https://www.uniecoghana.com" style="color:#00664f;text-decoration:underline">uniecoghana.com</a> &nbsp;·&nbsp; <a href="mailto:info@uniecoghana.com" style="color:#00664f;text-decoration:underline">info@uniecoghana.com</a><br>${social}${stop?`<br><a href="${escapeHtml(stop)}" style="color:#52645a;text-decoration:underline">Prefer no further email? Stop here.</a>`:''}<br><span style="font-size:11px;color:#748178">A message from UniEco Ghana, connecting Ghana’s tertiary communities with useful services and opportunities.</span></td></tr></table></td></tr></table></body></html>`;
}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
async function isActiveSuperAdmin(db:ReturnType<typeof createClient>,actor:unknown){
 if(typeof actor!=='string'||! /^[0-9a-f-]{36}$/i.test(actor))return false;
 const {data:profile,error}=await db.from('profiles').select('role_id').eq('id',actor).eq('is_active',true).eq('status','active').maybeSingle();
 if(error||!profile)return false;
 const {data:role,error:roleError}=await db.from('user_roles').select('name').eq('id',profile.role_id).maybeSingle();
 return !roleError&&role?.name==='super_admin';
}
Deno.serve(async req=>{
 const denied=requireInternalRequest(req);if(denied)return denied;
 if(req.method!=='POST')return new Response(null,{status:405});
 const {op,val,actor,optIn,address,subject,body:promotionBody}=await req.json();
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const step=async(action:string,value:string,h='',s='')=>{const r=await db.rpc('invitation_transition',{op:action,val:value,h,s,actor_id:actor||null,opt_in:optIn===true});if(r.error)throw Error('Action unavailable');return r.data;};
 try{
 if(op==='email-status'){
 if(!await isActiveSuperAdmin(db,actor))return Response.json({error:'Management access required'},{status:403});
 const key=Deno.env.get('RESEND_API_KEY');
 const sender=Deno.env.get('RESEND_FROM_EMAIL')||'info@uniecoghana.com';
 const senderAddress=sender.match(/<([^<>]+)>/)?.[1]||sender;
 const senderDomain=senderAddress.includes('@')?senderAddress.split('@').pop()!.toLowerCase():'';
 let provider:'ready'|'missing_key'|'invalid_key'|'permission_error'|'unavailable'=key?'unavailable':'missing_key';
 let senderDomainVerified=false;
 if(key){
  try{
   const response=await fetch('https://api.resend.com/domains',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
   if(response.ok){const result=await response.json() as {data?:Array<{name?:string;status?:string}>};provider='ready';senderDomainVerified=(result.data??[]).some(d=>d.name?.toLowerCase()===senderDomain&&d.status?.toLowerCase()==='verified');}
   else if(response.status===400||response.status===401)provider='invalid_key';
   else if(response.status===403)provider='permission_error';
  }catch{provider='unavailable';}
 }
 const promotionsEnabled=Deno.env.get('UNIECO_ENABLE_PROMOTIONS')==='true';
 const partnerOutreachEnabled=Deno.env.get('UNIECO_ENABLE_PARTNER_OUTREACH')==='true';
 return Response.json({provider,senderDomainVerified,senderDomain,promotionsEnabled,partnerOutreachEnabled,
  canSendPromotions:provider==='ready'&&senderDomainVerified&&promotionsEnabled,
  canSendPartnerEnquiries:provider==='ready'&&senderDomainVerified&&partnerOutreachEnabled});
 }
 if(op==='promotion-history'){
 if(!await isActiveSuperAdmin(db,actor))return Response.json({error:'Management access required'},{status:403});
 const {data,error}=await db.from('outreach_promotions').select('address,subject,state,created_at').order('created_at',{ascending:false}).limit(50);
 if(error)throw error;
 return Response.json({emails:data??[]});
 }
 if(op==='reconcile'){
 if(!await isActiveSuperAdmin(db,actor))return Response.json({error:'Management access required'},{status:403});
 const key=Deno.env.get('RESEND_API_KEY');if(!key)return Response.json({error:'Email status unavailable'},{status:503});
 const {data:rows,error:rowsError}=await db.from('outreach_partners').select('url,email_receipt,email_state')
 .in('email_state',['Accepted','Sent by Resend','Delivery delayed','Delivered to recipient mail server'])
 .not('email_receipt','is',null).limit(50);
 if(rowsError)throw rowsError;
 const {data:promotionRows,error:promotionError}=await db.from('outreach_promotions').select('id,receipt,state')
 .in('state',['Accepted','Sent by Resend','Delivery delayed','Delivered to recipient mail server']).not('receipt','is',null).limit(50);
 if(promotionError)throw promotionError;
 let checked=0,delivered=0,notConfirmed=0;
 for(let offset=0;offset<(rows??[]).length;offset+=5){
 const batch=rows!.slice(offset,offset+5);
 await Promise.all(batch.map(async row=>{
 try{
 const response=await fetch('https://api.resend.com/emails/'+encodeURIComponent(row.email_receipt!),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});
 if(!response.ok){notConfirmed++;return;}
 const result=await response.json() as {last_event?:unknown};const label=labelResendEvent(result.last_event);
 if(!label){notConfirmed++;return;}
 const {error:updateError}=await db.from('outreach_partners').update({email_state:label,email_last_event:typeof result.last_event==='string'?result.last_event:null,email_checked_at:new Date().toISOString()}).eq('url',row.url).eq('email_receipt',row.email_receipt);
 if(updateError){notConfirmed++;return;}checked++;
 if(['Delivered to recipient mail server','Opened','Link clicked'].includes(label))delivered++;
 }catch{notConfirmed++;}
 }));
 }
 for(let offset=0;offset<(promotionRows??[]).length;offset+=5){
  await Promise.all(promotionRows!.slice(offset,offset+5).map(async row=>{
   try{
    const response=await fetch('https://api.resend.com/emails/'+encodeURIComponent(row.receipt!),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});
    if(!response.ok){notConfirmed++;return;}
    const result=await response.json() as {last_event?:unknown};const label=labelResendEvent(result.last_event);
    if(!label){notConfirmed++;return;}
    const {error:updateError}=await db.from('outreach_promotions').update({state:label}).eq('id',row.id).eq('receipt',row.receipt);
    if(updateError){notConfirmed++;return;}checked++;
    if(['Delivered to recipient mail server','Opened','Link clicked'].includes(label))delivered++;
   }catch{notConfirmed++;}
  }));
 }
 return Response.json({checked,delivered,notConfirmed});
 }
 if(op==='partner'){
 const key=Deno.env.get('RESEND_API_KEY');
 if(Deno.env.get('UNIECO_ENABLE_PARTNER_OUTREACH')!=='true')return Response.json({error:'One-to-one partnership email is currently paused. Check the Email setup panel.'},{status:503});
 if(!key)return Response.json({error:'Resend email credentials are missing. Check the Email setup panel.'},{status:503});
 const stop=token(),stopHash=await digest(stop);
 const {data:item,error}=await db.rpc('claim_partner_email',{actor,listing:val,expected_address:address,expected_subject:subject,expected_body:promotionBody,stop_hash:stopHash});
 if(error||!item)return Response.json({error:'Listing unavailable or already handled'},{status:409});
 let state='Unconfirmed',receipt=null;
 const stopUrl='https://www.uniecoghana.com/invite#stop='+stop;
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'partner-'+await digest(val)},body:JSON.stringify({from:'UniEco Ghana <info@uniecoghana.com>',reply_to:'info@uniecoghana.com',to:[item.address],subject:item.subject,text:item.body+'\n\nPrefer no further email? Stop here: '+stopUrl,html:letter(item.subject,item.body,'PARTNERSHIP ENQUIRY',undefined,stopUrl)}),signal:AbortSignal.timeout(12000)});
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
 const {data:partner,error:partnerError}=await db.from('outreach_partners').select('channel,url').eq('email_unsubscribe_hash',hash).maybeSingle();
 if(partnerError)throw partnerError;
 if(partner){await db.from('outreach_desk_stops').upsert({address:partner.channel.toLowerCase()});await db.from('outreach_partners').update({email_state:'Stopped'}).eq('url',partner.url);return Response.json({ok:true});}
 }
 if(op==='promotion'){
 const key=Deno.env.get('RESEND_API_KEY');
 if(Deno.env.get('UNIECO_ENABLE_PROMOTIONS')!=='true')return Response.json({error:'Promotional email is currently paused. Check the Email setup panel.'},{status:503});
 if(!key)return Response.json({error:'Resend email credentials are missing. Check the Email setup panel.'},{status:503});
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
