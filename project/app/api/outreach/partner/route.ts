import {acceptsAdminMutation,privateJson,requireResearchAdmin} from '@/lib/ai/admin-access';
import {readJsonLimited} from '@/lib/http/read-json-limited';
export async function POST(req:Request){
 if(!acceptsAdminMutation(req))return privateJson({error:'Invalid origin'},403);
 const auth=await requireResearchAdmin();if(!auth.ok)return auth.error;
 try{
 const input=await readJsonLimited<{val:string;address:string;subject:string;body:string}>(req,12000);
 if(!input||typeof input.val!=='string'||input.val.length>2048||typeof input.address!=='string'||input.address.length>254||typeof input.subject!=='string'||input.subject.length>120||typeof input.body!=='string'||input.body.length>2000)return privateJson({error:'Invalid message'},400);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,secret=process.env.UNIECO_INTERNAL_FUNCTION_SECRET;
 if(!url||!key||!secret)return privateJson({error:'Unavailable'},503);
 const r=await fetch(url+'/functions/v1/outreach-invitation',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','x-unieco-internal-secret':secret},body:JSON.stringify({...input,actor:auth.userId,op:'partner'}),signal:AbortSignal.timeout(20000)});
 const result=await r.json().catch(()=>({}));
 if(!r.ok)return privateJson({error:typeof result.error==='string'?result.error:'Email provider did not accept the message.'},r.status);
 return privateJson({status:result.status});
 }catch{return privateJson({error:'Email provider could not be reached. No successful send was confirmed.'},503);}
}
