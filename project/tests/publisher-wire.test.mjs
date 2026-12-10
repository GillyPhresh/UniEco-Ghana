import test from 'node:test';
import assert from 'node:assert/strict';
import {testModules} from './helpers/load-typescript.mjs';
const use=testModules();
const {parseWire,wires,assembleWire}=use('lib/ai/publisher-wire.ts');
const {openOpportunities}=use('lib/ai/opportunity-board.ts');
const now=Date.parse('2026-11-26T12:00:00Z');
test('business desk prefers a sharp source-owned image over a small embedded thumbnail',()=>{
  const source=wires.find(w=>w.publisher==='Ghana Business News');
  const photo='https://www.ghanabusinessnews.com/news';
  const xml='<rss><channel><item><title>New training for business owners</title><link>'+photo+'/training</link><pubDate>Tue, 8 Dec 2026 08:00:00 GMT</pubDate><description><![CDATA[<img src="'+photo+'/small.jpg" srcset="https://unrelated.com/photo.jpg 1500w, '+photo+'/large.jpg 1080w">]]></description></item></channel></rss>';
  assert.equal(parseWire(xml,source)[0].thumbnail,photo+'/large.jpg');
});
test('RSS links stay on the publisher and double-encoded headlines display as text',()=>{
  const item=(link)=>'<item><title><![CDATA[Ghana&amp;#8217;s winning team]]></title><link>'+link+'</link><pubDate>Thu, 26 Nov 2026 07:00:00 GMT</pubDate><category>Football</category></item>';
  const xml='<rss><channel>'+item('https://3news.com/story/?utm_source=rss')+item('https://untrusted.example.com/stolen')+'</channel></rss>';
  const [s,...rest]=parseWire(xml,wires[0]);
  assert.deepEqual(rest,[]);assert.equal(s.title,'Ghana’s winning team');assert.equal(s.desk,'Sport');assert.equal(s.url,'https://3news.com/story/');
  assert.deepEqual(parseWire('<!DOCTYPE rss>'+xml,wires[0]),[]);
  const ofy=wires.find(s=>s.publisher==='Opportunities for Youth');
  const fund=xml.replaceAll('3news.com','opportunitiesforyouth.org');
  assert.deepEqual(parseWire(fund,ofy),[]);
  assert.equal(parseWire(fund.replaceAll('winning team','scholarship call'),ofy)[0].desk,'Opportunity reports');
});
test('broad global wire desks keep only stories useful to students, workers, or small businesses',()=>{
  const world=wires.find(source=>source.desk==='World');
  const item=(title,summary)=>'<item><title>'+title+'</title><link>https://www.bbc.com/news/articles/abc123</link><pubDate>Tue, 8 Dec 2026 08:00:00 GMT</pubDate><description>'+summary+'</description></item>';
  assert.deepEqual(parseWire('<rss><channel>'+item('A distant political dispute continues','Officials met for talks after a cabinet reshuffle.')+'</channel></rss>',world),[]);
  const practical=parseWire('<rss><channel>'+item('New scholarship supports African university students','The programme will fund eligible students across Africa.')+'</channel></rss>',world);
  assert.equal(practical.length,1);
});
test('balanced recent edition without stale, duplicate, or future headlines even when a feed fails',()=>{
  const row=(i,age=0)=>({title:'Headline '+i,url:'https://3news.com/'+i,published:new Date(now-age).toISOString(),publisher:'3News',desk:'Ghana'});
  const rows=Array.from({length:21},(_,i)=>row(i));
  const world={...row('world'),publisher:'BBC News'};
  const edition=assembleWire([rows,[],[world,{...rows[0],url:'https://3news.com/another'},row('expired',73*3600000),row('future',-3600000)]],now);
  assert.equal(edition.length,16);assert.equal(edition[1].publisher,'BBC News');assert.equal(new Set(edition.map(x=>x.title)).size,16);
  assert.deepEqual(assembleWire([[row('expired',73*3600000),row('future',-1)]],now),[]);
});
test('local and overseas scholarships expire at their advertised date or time',()=>{
  assert.deepEqual(new Set(openOpportunities(now).map(n=>n.scope)),new Set(['Ghana','Abroad']));
  assert.equal(openOpportunities(Date.parse('2026-11-28T00:00:00Z')).length,2);
  assert.equal(openOpportunities(Date.parse('2026-12-07T00:00:00Z')).length,3);
  assert.equal(openOpportunities(Date.parse('2026-12-08T16:00:00Z')).length,2);
});
