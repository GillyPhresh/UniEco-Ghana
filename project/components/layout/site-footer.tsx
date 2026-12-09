import Link from 'next/link';
import { ChevronDown, Facebook, Instagram, Twitter } from 'lucide-react';
import { footerLinks, siteConfig } from '@/lib/constants/site';
import { businessEmail, publicBusinessContacts } from '@/lib/constants/business-email';

const socialLinks = [
  { href: siteConfig.links.instagram, label: 'Instagram', Icon: Instagram },
  { href: siteConfig.links.facebook, label: 'Facebook', Icon: Facebook },
  { href: siteConfig.links.twitter, label: 'X (Twitter)', Icon: Twitter },
];
const link = 'inline-flex min-h-11 items-center rounded text-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring';

export function SiteFooter() {
  return <footer className="border-t border-border bg-background">
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <Link href="/" aria-label="UniEco Ghana home" className="font-display text-2xl font-bold tracking-tighter">UniEco</Link>
        <div className="flex" aria-label="Social media">
          {socialLinks.map(({ href, label, Icon }) => <a key={label} href={href} aria-label={label} target="_blank" rel="noopener noreferrer" className={`${link} w-11 justify-center rounded-full hover:bg-muted`}><Icon className="size-[18px]" aria-hidden="true" /></a>)}
        </div>
      </div>
      <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5">
        <Link href="/about" className={link}>About UniEco Ghana</Link>
        <Link href="/universities" className={link}>Find my school</Link>
        <Link href="/updates" className={link}>Updates</Link>
        <a href={`mailto:${businessEmail.support}`} className={link}>Contact UniEco support</a>
        <Link href="/signup" className={link}>Join UniEco</Link>
        <Link href="/invite" className={link}>Not ready to join? Email me an invitation</Link>
      </nav>
      <details className="group border-y border-border">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">More links &amp; contacts <ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" /></summary>
        <div className="grid grid-cols-2 gap-4 pb-4 sm:grid-cols-3 lg:grid-cols-4">
          {(['Discover','Community','Account'] as const).map(group => <section key={group}>
            <h2 className="text-sm font-semibold">{group}</h2>
            <ul>{footerLinks[group].filter((item,i,list)=>list.findIndex(other=>other.href===item.href)===i).map(item=><li key={item.href}><Link href={item.href} className={link}>{item.label}</Link></li>)}</ul>
          </section>)}
          <section><h2 className="text-sm font-semibold">Get in touch</h2><ul>{publicBusinessContacts.map(({role,email}) => <li key={email}><a className={link} href={`mailto:${email}`}>{role}</a></li>)}</ul></section>
        </div>
      </details>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-xs text-muted-foreground">
        <span>© {new Date().getFullYear()} {siteConfig.name}</span>
        <nav aria-label="Legal and credits" className="flex flex-wrap gap-x-4">{footerLinks.Legal.map(item => <Link key={item.href} href={item.href} className={`${link} text-xs`}>{item.label}</Link>)}</nav>
      </div>
    </div>
  </footer>;
}
