import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {testModules} from './helpers/load-typescript.mjs';
const use=testModules();
const {dispatches,editionRows,wireSection,methodistStory}=use('lib/ai/desk-sections.ts');
test('curated section reports are distinct, date bounded and resolve to internal reader links',()=>{
 const rows=editionRows(Date.parse('2026-12-03T14:00:00Z'));
 assert.deepEqual(new Set(rows.map(wireSection)),new Set(['research','notices','events','opportunities','campus_life']));
 assert.equal(new Set(rows.map(r=>r.url)).size,rows.length);
 for(const r of rows)assert.match(use('lib/ai/news-desk.ts').briefHref(r.url),/^\/updates\/brief\?/);
 assert.equal(editionRows(Date.parse('2026-12-15')).some(r=>r.section==='events'),false);
 assert.equal(dispatches.find(r=>r.url===methodistStory).publisher,'Methodist University Ghana');
});
test('Methodist flyer has a credited file photo and the publisher line belongs to UniEco',async()=>{
 const v=await use('lib/ai/flyer-media.ts').resolveFlyerVisual({id:'test',title:'Quadrangle',excerpt:'',canonical_url:methodistStory},false);
 assert.match(v.background.credit,/Jeffrey Somuah Sarpong/);assert.equal(v.background.description,'Illustrative photo');
 assert.match(v.background.src,/^data:image\/jpeg;base64,/);
 assert.match(readFileSync('lib/ai/flyer.tsx','utf8'),/>UniEco Ghana News Desk<\/span>/);
});
