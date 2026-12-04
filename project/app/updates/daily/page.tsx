import Link from 'next/link';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { createClient } from '@/lib/supabase/server';
import { createPublicPageMetadata } from '@/lib/seo/metadata';
import { BriefingControls } from '../bulletin/briefing-controls';

export const dynamic='force-dynamic';
export const metadata=createPublicPageMetadata({title:'Across Ghana | Daily campus brief',description:'Read and share campus headlines, opportunities and places to discover across Ghana.',path:'/updates/daily'});
export default async function DailyBrief(){
  const now=new Date();
  const db=await createClient();
  const {data,error}=await db.from('campus_feed_public_items').select('id,title,published_at')
    .gte('published_at', new Date(now.getTime()-7*86400000).toISOString()).lte('published_at',now.toISOString())
    .order('published_at',{ascending:false}).order('id').limit(6);
  return <><SiteHeader/><main className="container max-w-2xl space-y-6 py-10">
    <header><p className="text-sm font-semibold text-primary">Across Ghana · {now.toLocaleDateString('en-GB',{timeZone:'Africa/Accra',dateStyle:'long'})}</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Your daily campus brief</h1>
      <p className="mt-2 text-muted-foreground">A quick read for students, businesses and friends of campus. No account needed.</p></header>
    <section><h2 className="text-lg font-semibold">Headlines from the past week</h2>
      {data?.length?<ul className="divide-y">{data.map(row=><li key={row.id}><Link className="block py-3 hover:underline" href={'/updates/'+row.id}>{row.title}</Link></li>)}</ul>:
      <p className="py-3">{error?'Headlines are temporarily unavailable.':'No new headlines in this edition.'} <Link className="underline" href="/updates">Browse all updates</Link></p>}</section>
    <section className="rounded-xl border p-5"><h2 className="font-semibold">Explore UniEco Ghana</h2>
      <div className="mt-2 flex flex-wrap gap-4 text-primary"><Link href="/marketplace">Shop campus businesses</Link><Link href="/events">Find an event</Link><Link href="/campus-mate">Explore Campus Mate</Link></div></section>
    <div className="flex flex-wrap items-center gap-2"><BriefingControls/><a className="p-2 text-sm underline" href="/updates/daily/feed.xml">Subscribe via RSS</a></div>
    <p>New here? <Link className="font-semibold text-primary underline" href="/signup?utm_source=daily_brief&utm_medium=organic_social">Join UniEco Ghana</Link> or <Link className="underline" href="/dashboard/notifications/preferences">manage daily alerts</Link>.</p>
  </main><SiteFooter/></>;
}
