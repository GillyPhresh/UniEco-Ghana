import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {testModules} from './helpers/load-typescript.mjs';
function feed(error){
 const query={select(){return this},gte(){return this},lte(){return this},order(){return this},limit(){return {error,data:[{id:'example',title:'A & B <today>',published_at:'2026-12-04T12:00:00Z'}]}}};
 return testModules({'@/lib/supabase/server':{createClient:async()=>({from:table=>{assert.equal(table,'campus_feed_public_items');return query}})},'@/lib/constants/site':{siteConfig:{url:'https://www.uniecoghana.com'}}})('app/updates/daily/feed.xml/route.ts').GET();
}
test('public RSS escapes publisher text and points to the UniEco article',async()=>{
 const r=await feed(null);assert.match(r.headers.get('content-type'),/rss/);const xml=await r.text();
 assert.match(xml,/A &amp; B &lt;today&gt;/);assert.match(xml,/<guid>https:\/\/www.uniecoghana.com\/updates\/example<\/guid>/);
});
test('RSS read failure does not publish an empty successful edition',async()=>{assert.equal((await feed({message:'offline'})).status,503)});
test('daily job targets opt-ins, deduplicates batches, and never queues SMS or email',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261204193000_0220_daily_ghana_brief.sql',import.meta.url),'utf8');
 assert.match(sql,/FROM public.daily_brief_subscribers s JOIN public.profiles/);
 assert.match(sql,/auth.uid\(\) = user_id/);assert.match(sql,/ON CONFLICT DO NOTHING;\s*IF NOT FOUND THEN CONTINUE/);
 assert.match(sql,/'announcements','push'/);assert.match(sql,/push_subscriptions WHERE user_id=reader.user_id AND is_active/);
 assert.doesNotMatch(sql,/ARRAY\['(?:sms|email|whatsapp)'\]/);
});
