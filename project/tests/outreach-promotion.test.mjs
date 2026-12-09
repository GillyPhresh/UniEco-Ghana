import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const source=ts.transpile(readFileSync(new URL('../supabase/functions/outreach-invitation/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,''),{target:ts.ScriptTarget.ES2022});
for(const [name,enabled,eligible,expected] of [['disabled',false,true,0],['suppressed',true,false,0],['approved test recipient',true,true,1]]){
 test(name,async()=>{
 let handler,sent=[],saved;
 const db={rpc:async()=>({data:eligible?'delivery-1':null}),from:()=>({update:o=>({eq:async()=>{saved=o;return {};}})})};
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:k=>k==='UNIECO_ENABLE_PROMOTIONS'?String(enabled):'mock'}},crypto:webcrypto,TextEncoder,Request,Response,AbortSignal,requireInternalRequest:()=>null,outboundProvidersEnabled:()=>true,createClient:()=>db,fetch:async(u,o)=>{sent.push(JSON.parse(o.body));return Response.json({id:'mock-receipt'});}});
 const res=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({op:'promotion',actor:'test',address:'tester@example.invalid',subject:'Campus events',promotionBody:'unused',body:'Explore campus events this week.'})}));
 assert.equal(sent.length,expected);
 if(expected){assert.deepEqual(sent[0].to,['tester@example.invalid']);assert.match(sent[0].text,/invite#stop=/);assert.equal(saved.state,'Accepted');}else assert.equal(res.status,enabled?200:503);
 });
}
