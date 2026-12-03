import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {testModules} from './helpers/load-typescript.mjs';
const use=testModules({'server-only':{},'./publisher-wire.server':{lookupPublisherItem:async()=>{throw Error('curated reports must survive feed expiry')}}});
const {deskBrief,briefHref,kyivBrief}=use('lib/ai/news-desk.ts');
test('a curated report has a permanent local page and a source-bound photograph',async()=>{
  const key='https://www.bbc.co.uk/news/articles/ck879rx3ywxxo?at_medium=RSS';
  assert.equal(briefHref(key),briefHref(kyivBrief.source));
  assert.equal(deskBrief(key.replace('www.bbc.co.uk','other.org')),null);
  assert.equal(deskBrief(key.replace('ck879rx3ywxxo','wrong')),null);
  const {publisherCard}=use('lib/ai/publisher-card.server.ts');
  const story=await publisherCard(key);
  assert.equal(story.title,kyivBrief.title);
  assert.deepEqual(await publisherCard(kyivBrief.slug),story);
  const r=await use('lib/ai/flyer.tsx').renderUpdateFlyer(story,{format:'jpeg'});
  assert.equal(r.headers.get('X-UniEco-Photo-Type'),'story');
  const img=sharp(Buffer.from(await r.arrayBuffer()));const m=await img.metadata();
  assert.deepEqual([m.format,m.width,m.height],['jpeg',1080,1440]);
  const orig=await sharp('public'+kyivBrief.image).metadata();assert.ok(orig.width>=900);
});
test('clean feed summaries and the largest publisher-declared safe picture reach the briefing',()=>{
  const {parseWire,wires}=use('lib/ai/publisher-wire.ts');
  const xml='<rss><channel><item><link>https://3news.com/news/test</link><title>A verifiable education update</title><pubDate>3 Dec 2026 11:00 GMT</pubDate><description><![CDATA[<p>The <b>finals</b> open on Friday.</p><script>bad()</script>]]></description><media:thumbnail width="100" url="https://media.3news.com/small.jpg"/><media:thumbnail width="9999" url="https://other.org/wrong.jpg"/><media:thumbnail width="1200" url="https://media.3news.com/full.jpg"/></item></channel></rss>';
  const [row]=parseWire(xml,wires[0]);assert.equal(row.summary,'The finals open on Friday.');assert.match(row.thumbnail,/full.jpg$/);
  assert.ok(briefHref(row.url).startsWith('/updates/brief?'));
});
test('wire cards, opportunity cards and copied publisher links go through the local reader',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
  const desk=read('components/feed/publisher-desk.tsx');assert.doesNotMatch(desk,/href=\{(?:[ns]\.url|url)\}/);
  assert.match(desk,/href=\{briefHref\(n.url\)\}/);
  assert.match(read('components/feed/campus-update-actions.tsx'),/new URL\(publisher \? briefHref\(id\)/);
});
