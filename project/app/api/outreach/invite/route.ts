import {acceptsAdminMutation,privateJson,requireResearchAdmin} from '@/lib/ai/admin-access';
import {readJsonLimited} from '@/lib/http/read-json-limited';
export async function POST(req:Request){
 if(!acceptsAdminMutation(req))return privateJson({error:'Open the UniEco invitation page.'},403);
 let input;try{input=await readJsonLimited<{op:string;val:string;marketing?:boolean}>(req,2048);}catch{return privateJson({error:'Invalid request'},400);}
 const op=input?.op,val=input?.val;
 if(typeof val!=='string'||!['request','send','confirm','stop'].includes(op)||!(op==='request'?val.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val):op==='send'?/^[a-f\d-]{36}$/i.test(val):/^[a-f\d-]{72}$/i.test(val)))return privateJson({error:'Invalid request'},400);
 let actor:string|undefined;
 if(op==='send'){const auth=await requireResearchAdmin();if(!auth.ok)return auth.error;actor=auth.userId;}
 const origin=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,secret=process.env.UNIECO_INTERNAL_FUNCTION_SECRET;
 if(!origin||!key||!secret)return privateJson({error:'Invitation service unavailable'},503);
 try{const r=await fetch(origin+'/functions/v1/outreach-invitation',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','x-unieco-internal-secret':secret},body:JSON.stringify({op,val,actor,optIn:input.marketing===true}),signal:AbortSignal.timeout(20000)});
 return privateJson(r.ok?{ok:true}:{error:'Invitation action unavailable. Check the link or refresh the desk.'},r.ok?200:r.status);}catch{return privateJson({error:'Invitation service unavailable'},503);}
}
