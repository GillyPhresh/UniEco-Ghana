import 'server-only';
import {unstable_cache} from 'next/cache';
import {fetchPublisher} from './publisher-fetch';
import {articleIdentity,publisherHost} from './public-source-url';
import {wires,parseWire,assembleWire} from './publisher-wire';

import {editionRows,dispatches,wireSection} from './desk-sections';

const reads = wires.map(source=>unstable_cache(async()=>{
  const host=publisherHost(new URL(source.feed).hostname);
  const doc=await fetchPublisher(source.feed,[host],{maxBytes:768*1024,timeoutMs:4500,mimeTypes:['application/rss+xml','application/xml','text/xml']});
  if(!doc.indexable) return [];
  const rows=parseWire(doc.bytes.toString('utf8'),source);
  return doc.imagesAllowed===false ? rows.map(row=>({...row,thumbnail:undefined})) : rows;
},['publisher-headline-wire-v6',source.feed],{revalidate:900}));
export async function getPublisherWire(){
  const groups=await Promise.all(reads.map(read=>read().catch(()=>[])));
  const news=assembleWire(groups.map(g=>g.filter(x=>x.desk!=='Opportunity reports')),Date.now(),32);
  const opportunities=assembleWire(groups.map(g=>g.filter(x=>x.desk==='Opportunity reports')),Date.now(),12,14*86400_000);
  const edition=editionRows(Date.now());
  const pinned=new Set(edition.map(row=>articleIdentity(row.url)));
  // Keep quieter campus desks discoverable even when national news is busy.
  const sections=['events','research','notices','campus_life'] as const;
  const specialist=sections.flatMap(section=>assembleWire(groups.map(g=>g.filter(x=>wireSection(x)===section)),Date.now(),5,14*86400_000));
  const daily=[...news,...opportunities,...specialist].filter(row=>{
    const key=articleIdentity(row.url);if(pinned.has(key))return false;pinned.add(key);return true;
  });
  return [...daily,...edition]
    .sort((a,b)=>Date.parse(b.published)-Date.parse(a.published));
}

// An item can drop out of the homepage top 16 while someone is sharing it.
export async function lookupPublisherItem(url:string){
  const dispatch=dispatches.find(x=>x.url===url);
  if(dispatch)return {...dispatch,desk:dispatch.section==='opportunities'?'Opportunity reports':dispatch.publisher,published:'2026-12-03T00:00:00Z'};
  const batches=await Promise.all(reads.map(read=>read().catch(()=>[])));
  let key:string;
  try { key=articleIdentity(url); } catch { return undefined; }
  return assembleWire(batches,Date.now(),wires.length*60,14*86400_000).find(item=>articleIdentity(item.url)===key);
}
