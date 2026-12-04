import {createClient} from '@/lib/supabase/server';
import {siteConfig} from '@/lib/constants/site';

const xml=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export async function GET(){
  const db=await createClient();
  const now=Date.now();
  const {data,error}=await db.from('campus_feed_public_items').select('id,title,published_at')
    .gte('published_at',new Date(now-7*86400000).toISOString()).lte('published_at',new Date(now).toISOString())
    .order('published_at',{ascending:false}).order('id').limit(20);
  if(error)return new Response('Feed temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
  const items=(data||[]).map(r=>{
    const url=xml(new URL('/updates/'+encodeURIComponent(r.id),siteConfig.url).href);
    return `<item><title>${xml(r.title)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(r.published_at).toUTCString()}</pubDate></item>`;
  }).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Across Ghana · UniEco Ghana</title><link>${xml(siteConfig.url)}/updates/daily</link><description>Campus headlines and opportunities across Ghana.</description>${items}</channel></rss>`,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'public, max-age=300'}});
}
