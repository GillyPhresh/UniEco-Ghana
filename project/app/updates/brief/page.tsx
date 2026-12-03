import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteHeader } from '@/components/layout/site-header';
import { CampusUpdateActions } from '@/components/feed/campus-update-actions';
import { publisherCard } from '@/lib/ai/publisher-card.server';
import { methodistStory } from '@/lib/ai/desk-sections';
import { deskBrief } from '@/lib/ai/news-desk';
import { updateDate } from '@/lib/ai/update-copy';

export const dynamic = 'force-dynamic';
export const metadata = {title:'News brief | UniEco Ghana',robots:{index:false,follow:true}};
export default async function BriefPage({searchParams}:{searchParams:Promise<{story?:string|string[]}>}) {
  const {story}=await searchParams;
  if(typeof story!=='string' || story.length>2048) notFound();
  const item=await publisherCard(story);
  if(!item || !item.canonical_url) notFound();
  const desk=deskBrief(story);
  const notice=item.source_id==='issuer-notice';
  return <><SiteHeader/><main id="main-content" className="newsroom min-h-[75vh] bg-background px-4 py-6 text-foreground sm:px-6">
    <article className="mx-auto max-w-2xl">
      <Link href="/updates" className="inline-flex min-h-11 items-center font-semibold text-primary">← All updates</Link>
      <p className="newsroom-kicker mt-4">UniEco Ghana News Desk</p>
      <h1 className="newsroom-headline my-3 text-3xl sm:text-5xl">{item.title}</h1>
      <p className="mb-4 text-sm text-muted-foreground">{desk?'Desk report':notice?'Opportunity brief':'News brief'}{item.published_at && <> · <time dateTime={item.published_at}>{updateDate(item.published_at,'long')}</time></>}</p>
      {(desk || item.media_url) && <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={desk?.image ?? item.media_url!} alt={desk?'A Kyiv police officer documents damage inside the shopping centre':''} referrerPolicy="no-referrer" className="max-h-[65vh] w-full rounded-lg bg-muted object-contain"/>
        <figcaption className="mt-1 text-xs text-muted-foreground">{desk?'Photo: '+desk.credit:'Publisher preview · '+item.source_label}</figcaption>
      </figure>}
      <div className="my-6 space-y-4 text-lg leading-relaxed">{(desk?.paragraphs ?? [item.excerpt || 'This is a headline-only update. No further details have been confirmed for this brief.']).map(p=><p key={p}>{p}</p>)}</div>
      {item.source_kind==='opportunities' && <p className="mb-4 text-sm">{notice?'Check the issuing organisation’s requirements before applying.':'This is an opportunity lead, not confirmation of an open application.'}</p>}
      <CampusUpdateActions id={item.canonical_url} title={item.title} publisher preload/>
      <aside className="mt-6 border-t border-border pt-3 text-sm text-muted-foreground">
        <span>{desk?'Reporting and image source: ':notice?'Official notice: ':'Reporting source: '}</span>
        <a href={item.canonical_url} target="_blank" rel="noopener noreferrer" className="underline">{desk?desk.credit:item.source_label} ↗</a>
        {item.canonical_url===methodistStory && <p className="mt-2">Flyer file photo: <a className="underline" href="https://commons.wikimedia.org/wiki/File:Methodist_University_Ghana_with_football_park.jpg">Methodist University Ghana, Jeffrey Somuah Sarpong</a>. The cropped photo is shared under <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>; it is not a photograph of the dedication.</p>}
        {desk && <p className="mt-2">The <a className="underline" href={desk.originalImage}>original photograph</a> is available under <a className="underline" href={desk.license}>CC BY 4.0</a>. The flyer crops it to fit.</p>}
      </aside>
    </article></main></>;
}
