import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
for(const eligible of [false,true])test('partnership send with eligible listing: '+eligible,async()=>{
 let handler,calls=0;
 const approved={address:'partner@example.invalid',subject:'Campus workshops',body:'May we share your upcoming workshop?'};
 const db={rpc:async(name,args)=>{assert.equal(name,'claim_partner_email');assert.match(args.stop_hash,/^[a-f0-9]{64}$/);return {data:eligible?approved:null};},from:()=>({update:()=>({eq:async()=>({})})})};
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:k=>k==='UNIECO_ENABLE_PARTNER_OUTREACH'?'true':'mock'}},crypto:webcrypto,TextEncoder,Response,AbortSignal,requireInternalRequest:()=>null,outboundProvidersEnabled:()=>true,createClient:()=>db,fetch:async(_,opts)=>{calls++;const m=JSON.parse(opts.body);assert.deepEqual(m.to,[approved.address]);assert.ok(m.text.startsWith(approved.body));assert.match(m.text,/invite#stop=/);assert.match(m.html,/PARTNERSHIP ENQUIRY/);assert.match(m.html,/Prefer no further email/);return Response.json({id:'mock'});}});
 const result=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({op:'partner',val:'https://example.invalid/partners',actor:'test',...approved})}));
 assert.equal(calls,eligible?1:0);assert.equal(result.status,eligible?200:409);if(eligible)assert.equal((await result.json()).status,'Accepted');
});
test('partnership unsubscribe suppresses the contact and closes the lead',async()=>{
 let handler,stopped='',closed='';
 const db={from:(table)=>table==='outreach_promotions'?{select:()=>({eq:()=>({maybeSingle:async()=>({data:null})})})}:table==='outreach_partners'?{select:()=>({eq:()=>({maybeSingle:async()=>({data:{channel:'partner@example.invalid',url:'https://example.invalid/partner'}})})}),update:()=>({eq:async(_,url)=>{closed=url;return {};}})}:{upsert:async(row)=>{stopped=row.address;return {};}}};
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:()=>'mock'}},crypto:webcrypto,TextEncoder,Response,AbortSignal,requireInternalRequest:()=>null,outboundProvidersEnabled:()=>true,createClient:()=>db,fetch:async()=>{throw Error('unsubscribe must not send');}});
 const result=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({op:'stop',val:'unsubscribe-token'})}));
 assert.equal(result.status,200);assert.equal(stopped,'partner@example.invalid');assert.equal(closed,'https://example.invalid/partner');
});
const source=ts.transpile(readFileSync(new URL('../supabase/functions/outreach-invitation/index.ts',import.meta.url),'utf8').replace(/^import .*;$/gm,''),{target:ts.ScriptTarget.ES2022});
for(const [name,enabled,eligible,expected] of [['disabled',false,true,0],['suppressed',true,false,0],['approved test recipient',true,true,1]]){
 test(name,async()=>{
 let handler,sent=[],saved;
 const db={rpc:async()=>({data:eligible?'delivery-1':null}),from:()=>({update:o=>({eq:async()=>{saved=o;return {};}})})};
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:k=>k==='UNIECO_ENABLE_PROMOTIONS'?String(enabled):'mock'}},crypto:webcrypto,TextEncoder,Request,Response,AbortSignal,requireInternalRequest:()=>null,outboundProvidersEnabled:()=>true,createClient:()=>db,fetch:async(u,o)=>{sent.push(JSON.parse(o.body));return Response.json({id:'mock-receipt'});}});
 const res=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({op:'promotion',actor:'test',address:'tester@example.invalid',subject:'Campus events',promotionBody:'unused',body:'Explore campus events this week.'})}));
 assert.equal(sent.length,expected);
 if(expected){assert.deepEqual(sent[0].to,['tester@example.invalid']);assert.match(sent[0].text,/invite#stop=/);assert.match(sent[0].html,/<!doctype html>/i);assert.match(sent[0].html,/Prefer no further email/);assert.equal(saved.state,'Accepted');}else assert.equal(res.status,enabled?200:503);
 });
}
test('email setup reports an invalid Resend key without attempting a message',async()=>{
 let handler,sends=0;
 const db={from:(table)=>table==='profiles'?{select:()=>({eq:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:{role_id:'role-1'}})})})})})}:{select:()=>({eq:()=>({maybeSingle:async()=>({data:{name:'super_admin'}})})})}};
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:k=>({RESEND_API_KEY:'mock-invalid',UNIECO_ENABLE_PROMOTIONS:'false',UNIECO_ENABLE_PARTNER_OUTREACH:'false'}[k]??undefined)}},crypto:webcrypto,TextEncoder,Response,AbortSignal,requireInternalRequest:()=>null,createClient:()=>db,fetch:async url=>{if(String(url).endsWith('/domains'))return new Response('{}',{status:400});sends++;return Response.json({id:'unexpected'});}});
 const res=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({op:'email-status',actor:'123e4567-e89b-12d3-a456-426614174000'})}));
 const result=await res.json();assert.equal(res.status,200);assert.equal(result.provider,'invalid_key');assert.equal(result.canSendPromotions,false);assert.equal(result.canSendPartnerEnquiries,false);assert.equal(sends,0);
});
