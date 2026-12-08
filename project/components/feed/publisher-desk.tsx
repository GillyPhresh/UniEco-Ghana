import type { WireItem } from '@/lib/ai/publisher-wire';
import { useState } from 'react';
import {wireSection} from '@/lib/ai/desk-sections';
import Link from 'next/link';
import { briefHref, deskBrief } from '@/lib/ai/news-desk';
import { CampusUpdateActions } from './campus-update-actions';
import { directories, openOpportunities } from '@/lib/ai/opportunity-board';
import { programmePhoto } from '@/lib/ai/programme-photos';

const date = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Accra',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
function Preview({url,thumbnail,publisher}:{url:string;thumbnail?:string;publisher:string}){
  const preview='/api/campus-feed/alert-card?format=photo&publisher='+encodeURIComponent(url);
  const desk=deskBrief(url);
  return <Link href={briefHref(url)} prefetch={false} aria-label={'Read the UniEco brief: '+(desk?.title ?? publisher)} className="block">
    {/* Feed thumbnails are displayed as publisher-hosted previews, not as licensed downloads. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={desk?.image||thumbnail||preview} loading="lazy" decoding="async" referrerPolicy="no-referrer" alt=""
      className="aspect-video w-full rounded-lg bg-muted object-cover object-[center_40%]" onError={e=>{const img=e.currentTarget;
        if(thumbnail && img.getAttribute('src')!==preview){img.src=preview;}else{img.parentElement?.setAttribute('hidden','');}}}/>
  </Link>;
}
function WireActions({url,title}:{url:string;title:string}){return <CampusUpdateActions id={url} title={title} publisher compact />;}
export function PublisherDesk({wire,asOf,category,search}:{wire:WireItem[];asOf:number;category:string;search:string}){
  return <DeskEdition key={category+'|'+search} {...{wire,asOf,category,search}} />;
}
function DeskEdition({wire,asOf,category,search}:{wire:WireItem[];asOf:number;category:string;search:string}){
  const [desk,setDesk]=useState('All');
  const [limit,setLimit]=useState(6);
  const matches=(text:string)=>text.toLowerCase().includes(search.trim().toLowerCase());
  const results=wire.filter(s=>matches([s.title,s.desk,s.publisher].join(' ')));
  const stories=results.filter(s=>s.desk!=='Opportunity reports' && (category==='all'||wireSection(s)===category));
  const desks=['All',...Array.from(new Set(stories.map(s=>s.desk)))];
  const selected=desks.includes(desk)?desk:'All';
  const visible=stories.filter(s=>selected==='All'||s.desk===selected);
  const opportunityReports=results.filter(s=>s.desk==='Opportunity reports');
  const notices=openOpportunities(asOf).filter(n=>matches([n.title,n.scope,n.issuer,n.detail].join(' ')));
  const links=directories.filter(d=>matches(d.label+' '+d.issuer));
  return <>
    {category!=='opportunities' && (stories.length>0 || (!search && category==='all')) && <section aria-labelledby="press-wire" className="my-5 border-y-2 border-foreground py-4">
      <p className="newsroom-kicker">Campus · Business · World</p>
      <h2 id="press-wire" className="newsroom-headline mt-1 text-3xl">UniEco Ghana News Desk</h2>
      <p className="mt-1 text-sm text-muted-foreground">Read the latest briefs here on UniEco. Times in Ghana.</p>
      {desks.length>2 && <div role="group" aria-label="Filter news desk" className="mt-3 flex flex-wrap gap-2">{desks.map(name=><button key={name} type="button" aria-pressed={selected===name} onClick={()=>{setDesk(name);setLimit(6);}} className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${selected===name?'border-primary bg-primary text-primary-foreground':'border-border bg-background hover:border-primary'}`}>{name}</button>)}</div>}
      {stories.length>0 ? <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visible.slice(0,limit).map(s=><li key={s.url} className="min-w-0 rounded-xl border border-border bg-card p-3">
        <Preview url={s.url} thumbnail={s.thumbnail} publisher={s.publisher} />
        <Link href={briefHref(s.url)} prefetch={false} className="block py-3 hover:text-primary">
          <span className="block text-xs text-muted-foreground">{s.desk} · <time dateTime={s.published}>{date.format(new Date(s.published))}</time></span>
          <strong className="mt-1 block leading-snug">{deskBrief(s.url)?.title ?? s.title}</strong>
        </Link><WireActions url={s.url} title={deskBrief(s.url)?.title ?? s.title} /></li>)}</ol> : <p className="mt-3 text-sm">No recent headlines are available. UniEco’s reviewed updates are below.</p>}
      {visible.length>limit && <button type="button" onClick={()=>setLimit(n=>n+6)} className="mt-4 min-h-11 rounded-lg border border-border px-4 text-sm font-bold hover:border-primary">Show more stories ({visible.length-limit})</button>}
    </section>}
    {(category==='all'||category==='opportunities') && (notices.length+links.length+opportunityReports.length>0) && <section aria-labelledby="opportunity-board" className="my-5 rounded-lg border border-border bg-muted/30 p-4 sm:p-5">
      <p className="newsroom-kicker">Ghana &amp; abroad</p><h2 id="opportunity-board" className="newsroom-headline mt-1 text-2xl">Scholarships &amp; opportunities</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">{notices.map(n=><article key={n.url} className="border-t border-border pt-2">
        <Preview url={n.url} thumbnail={programmePhoto(n.url)?.path} publisher={n.issuer} />
        <p className="text-xs font-bold text-primary">{n.scope} · {n.issuer}</p>
        <Link className="block py-2 font-bold hover:underline" href={briefHref(n.url)} prefetch={false}>{n.title}</Link>
        <p className="text-sm text-muted-foreground">{n.detail}</p><p className="mt-2 text-xs font-bold">Deadline: {n.deadline}</p>
        <WireActions url={n.url} title={n.title} />
      </article>)}</div>
      {opportunityReports.length>0 && <div className="mt-4 border-t border-border pt-3"><h3 className="font-bold">New opportunity reports</h3>
        <p className="text-sm text-muted-foreground">Publisher leads, not verified openings. Check the provider’s eligibility and deadline before you apply.</p>
        <ul className="mt-2 grid gap-x-5 sm:grid-cols-2">{opportunityReports.map(s=><li key={s.url}><Preview url={s.url} thumbnail={s.thumbnail} publisher={s.publisher}/><Link href={briefHref(s.url)} prefetch={false} className="block py-2 hover:text-primary"><span className="block text-xs text-muted-foreground">{s.desk} · <time dateTime={s.published}>{date.format(new Date(s.published))}</time></span><strong>{s.title}</strong></Link><WireActions url={s.url} title={s.title}/></li>)}</ul></div>}
      {links.length>0 && <div className="mt-4 border-t border-border pt-2"><p className="text-xs font-bold uppercase">Official directories</p><div className="flex flex-wrap gap-x-5">{links.map(d=><a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{d.label} ↗</a>)}</div></div>}
    </section>}
  </>;
}
