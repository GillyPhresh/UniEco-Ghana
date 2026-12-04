import Image from 'next/image';
import Link from 'next/link';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { businessEmail } from '@/lib/constants/business-email';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'About UniEco Ghana',
  description: 'Meet the people behind UniEco Ghana and learn how to shop, connect with your campus, find opportunities and get started.',
  path: '/about',
});

const destinations = [
  ['Campus feed', '/', 'Share a post or a Story, save posts for later and message people at your school or across Ghana.'],
  ['Marketplace', '/marketplace', 'Find products and services from campus businesses. Save favourites, contact a seller or track an order from your account.'],
  ['Campus Mate', '/campus-mate', 'Need lunch, a pharmacy or a print shop? Choose your campus to find nearby places and get directions.'],
  ['Updates & opportunities', '/updates', 'Read campus and world news, research, notices and scholarship opportunities in Ghana and abroad. Share a photo flyer when available.'],
  ['Universities & events', '/universities', 'Find your university and explore its community. The events calendar lists upcoming activities so you can plan ahead.'],
  ['For businesses', '/for-vendors', 'Set up a vendor profile, list what you sell and manage your listings and orders from the vendor dashboard.'],
] as const;

export default function AboutPage() {
  return <>
    <SiteHeader />
    <main className="container max-w-4xl space-y-10 py-10 sm:py-16">
      <header className="border-l-4 border-primary pl-5">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">About UniEco Ghana</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">Campus life in one place.</h1>
        <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">A student looking for a room, a vendor taking a first order and a graduate searching for a scholarship all need local information. UniEco Ghana connects them with people, businesses and opportunities across Ghana’s university communities.</p>
      </header>
      <section aria-labelledby="explore">
        <h2 id="explore" className="text-2xl font-semibold">What you’ll find here</h2>
        <div className="mt-4 grid gap-x-8 sm:grid-cols-2">{destinations.map(([label, href, body]) =>
          <div key={href} className="border-t py-4">
            <Link className="font-semibold text-primary hover:underline" href={href}>{label} <span aria-hidden="true">↗</span></Link>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{body}</p>
            {href === '/universities' && <Link className="text-sm text-primary underline" href="/events">Browse events</Link>}
          </div>)}</div>
      </section>
      <section className="rounded-2xl border bg-card p-5 sm:p-7">
        <h2 className="text-xl font-semibold">How to join</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6">
          <li><Link href="/signup" className="font-semibold text-primary underline">Create an account</Link> and choose the account type that fits you.</li>
          <li>Enter your name and sign-in details. Verify your email when prompted.</li>
          <li>Finish your profile and any campus or business details requested. Buyers register free; for other accounts, review the fee or waiver shown before you finish.</li>
        </ol>
        <h3 className="mt-5 border-t pt-4 font-semibold">How referral rewards work</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Eligible students can invite others with a personal referral link. A referral counts after the new student’s registration payment and verification are confirmed. Fee-waived registrations do not earn referral rewards. Check your <Link className="text-primary underline" href="/dashboard/referrals">referral dashboard</Link> for pending rewards, available balances and payout status.</p>
      </section>
    </main>
    <SiteFooter />
    <aside aria-label="About the founder" className="border-t bg-card">
      <div className="mx-auto flex max-w-7xl justify-end px-4 pb-24 pt-5 sm:px-8 sm:pb-6">
        <div className="flex max-w-sm items-center gap-3">
          <div className="min-w-0 text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Founder</p>
            <h2 className="font-semibold">Gilbert Asare Marfo</h2>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">Gilbert founded UniEco Ghana to make it easier for students to find one another, support campus businesses and discover opportunities.</p>
            <a className="mt-1 inline-block text-sm text-primary underline" href={`mailto:${businessEmail.managingDirector}`}>{businessEmail.managingDirector}</a>
          </div>
          <Image src="/assets/gilbert-asare-marfo.webp" width={56} height={56} alt="Gilbert Asare Marfo" className="size-14 shrink-0 rounded-full object-cover" />
        </div>
      </div>
    </aside>
  </>;
}
