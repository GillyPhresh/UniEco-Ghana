import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {testModules} from './helpers/load-typescript.mjs';
const id='https://3news.com/news/test-story';
const req=body=>new Request('https://www.uniecoghana.com/api/admin/campus-feed/photo-export',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
function route(allowed=true){
 return testModules({'@/lib/ai/admin-access':{requireResearchAdmin:async()=>allowed?{ok:true}:{ok:false,error:new Response(null,{status:403})},acceptsAdminMutation:()=>true,privateJson:(b,status)=>Response.json(b,{status})},
 '@/lib/ai/publisher-card.server':{publisherCard:async key=>key===id?{id,title:'A new science facility opens',excerpt:'Students can visit the laboratory from Monday.',source_label:'Science desk',published_at:null,category:'news'}:null}})('app/api/admin/campus-feed/photo-export/route.ts').POST;
}
test('photo export requires editor, rights confirmation, known story and raster input',async()=>{
 const input={id,confirmed:true,credit:'Campus photographer',photo:'not-a-photo'};
 assert.equal((await route(false)(req(input))).status,403);
 assert.equal((await route()(req({...input,confirmed:false}))).status,400);
 assert.equal((await route()(req({...input,id:'https://unknown.org/a'}))).status,404);
 assert.equal((await route()(req(input))).status,415);
});
test('editor export embeds the supplied story photograph in the existing JPEG',async()=>{
 const photo=(await sharp({create:{width:900,height:700,channels:3,background:'#cc2255'}}).jpeg().toBuffer()).toString('base64');
 const r=await route()(req({id,photo,credit:'Campus photographer',confirmed:true}));
 assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/jpeg');
 const image=sharp(Buffer.from(await r.arrayBuffer())); const m=await image.metadata();
 assert.deepEqual([m.width,m.height],[1080,1440]);
 const [red,green]=await image.extract({left:500,top:400,width:1,height:1}).raw().toBuffer();
 assert.ok(red>180&&green<60);
});
