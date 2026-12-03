// Curated desk briefs have permanent identifiers; matching a headline alone is never enough.
export const kyivBrief = {
  slug: 'kyiv-shopping-centre-2026-12-03',
  title: 'Four killed in strike on Kyiv shopping centre, police say',
  published: '2026-12-03', byline:'UniEco Ghana News Desk',
  paragraphs: [
    'A Russian strike on a shopping centre in Kyiv’s Obolonskyi district killed four people on 3 December, according to Kyiv police. The blast also damaged a nearby residential building.',
    'Police said the centre caught fire and part of it collapsed. Their 11:50 local-time bulletin counted 26 injured people. That figure is a snapshot from the bulletin, not a final toll.',
  ],
  source: 'https://kyiv.npu.gov.ua/news/chetvero-zahyblykh-ta-26-postrazhdalykh-politsiia-dokumentuie-naslidky-vorozhoho-udaru-po-trts-v-obolonskomu-raioni-stolytsi',
  image:'/assets/flyers/kyiv-shopping-centre-20261203.jpg',
  originalImage:'https://npu.gov.ua/static-objects/npu/uploads/public/6b1/13a/310/6b113a3109e89328647301.jpg',
  credit:'Kyiv Police / National Police of Ukraine',
  license:'https://creativecommons.org/licenses/by/4.0/',
};
export function deskBrief(key:string) {
  if(key===kyivBrief.slug || key===kyivBrief.source) return kyivBrief;
  try { const u=new URL(key);
    if(u.protocol==='https:' && !u.username && !u.password && !u.port &&
      /^(?:www\.)?bbc\.(?:co\.uk|com)$/.test(u.hostname) && u.pathname.replace(/\/$/,'')==='/news/articles/ck879rx3ywxxo') return kyivBrief;
  }catch{/* not a catalogued report */}
  return null;
}
export function briefHref(key:string) {
  return '/updates/brief?story='+encodeURIComponent(deskBrief(key)?.slug ?? key);
}
