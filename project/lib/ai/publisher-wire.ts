import type { Section } from './desk-sections';
import {load} from 'cheerio/slim';
import {articleIdentity,cleanArticleUrl,sourceLink} from './public-source-url';
import {oneLine} from './update-copy';

export const wires = [
  {publisher:'3News', feed:'https://3news.com/feed.xml', hosts:['3news.com'], desk:'Ghanaian press'},
  {publisher:'BBC News', feed:'https://feeds.bbci.co.uk/news/world/rss.xml', hosts:['bbc.co.uk','bbc.com'], desk:'World'},
  {publisher:'MyJoyOnline', feed:'https://www.myjoyonline.com/feed/', hosts:['myjoyonline.com'], desk:'Ghanaian press'},
  {publisher:'BBC News', feed:'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', hosts:['bbc.co.uk','bbc.com'], desk:'Culture'},
  {publisher:'Opportunities for Youth', feed:'https://opportunitiesforyouth.org/feed/', hosts:['opportunitiesforyouth.org'], desk:'Opportunity reports'},
  {publisher:'DAAD Ghana', feed:'https://www.daad-ghana.org/en/feed/', hosts:['daad-ghana.org'], desk:'Opportunity reports'},
  {publisher:'Methodist University Ghana',feed:'https://mug.edu.gh/feed/',hosts:['mug.edu.gh'],desk:'Campus'},
  {publisher:'BBC Science',feed:'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',hosts:['bbc.co.uk','bbc.com'],desk:'Science'},
  {publisher:'BBC News',feed:'https://feeds.bbci.co.uk/news/world/africa/rss.xml',hosts:['bbc.co.uk','bbc.com'],desk:'Africa'},
  {publisher:'MyJoyOnline',feed:'https://www.myjoyonline.com/business/feed/',hosts:['myjoyonline.com'],desk:'Business'},
  {publisher:'Opportunities for Africans',feed:'https://www.opportunitiesforafricans.com/feed/',hosts:['opportunitiesforafricans.com'],desk:'Opportunity reports'},
  {publisher:'Ghana Business News',feed:'https://www.ghanabusinessnews.com/feed/',hosts:['ghanabusinessnews.com'],desk:'Business'},
  {publisher:'KNUST',feed:'https://www.knust.edu.gh/rss.xml',hosts:['knust.edu.gh'],desk:'Campus'},
] as const;
export type WireItem = {title:string; url:string; published:string; desk:string; publisher:string; thumbnail?:string; summary?:string; section?:Section};
const feedImageHosts:Record<string,readonly string[]> = {
  'Ghana Business News':['ghanabusinessnews.com'],'KNUST':['knust.edu.gh'],
  'Opportunities for Africans':['opportunitiesforafricans.com'],
  'BBC Science':['ichef.bbci.co.uk'],'Methodist University Ghana':['mug.edu.gh'], '3News':['media.3news.com','3news.com'], 'BBC News':['ichef.bbci.co.uk'],
  'MyJoyOnline':['myjoyonline.com'], 'Opportunities for Youth':['opportunitiesforyouth.org'], 'DAAD Ghana':['daad-ghana.org'],
};
const horizon = 72*3600_000;
const globalAudienceTopics = /\b(?:ghana|africa|west africa|student|university|universities|college|education|scholarship|research|business|businesses|entrepreneur|startup|small business|sme|jobs?|employment|skills|technology|artificial intelligence|ai|innovation|trade|economy|agriculture|climate|energy|public health|healthcare|fintech|policy)\b/i;
export function parseWire(xml:string,spec:typeof wires[number]): WireItem[] {
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)) return [];
  const $=load(xml,{xmlMode:true});
  return $('rss > channel > item').slice(0,60).toArray().flatMap(node=>{
    const item=$(node), url=sourceLink(item.children('link').text(),spec.feed,spec.hosts);
    const title=oneLine(item.children('title').text(),245),time=Date.parse(item.children('pubDate').text());
    if(!url || url.pathname==='/' || title.length<12 || !Number.isFinite(time)) return [];
    // Keep publisher boilerplate, sponsored material and index pages out of an editorial edition.
    if(/^(?:home(?:page)?|latest news|news room|breaking news|integrity,? creativity,? (?:and|&) excellence)$/i.test(title)
      || /^(?:advertorial|sponsored(?: post| content)?|paid partnership)\s*[:|–-]/i.test(title)
      || item.children('category').toArray().some(e=>/^(?:sponsored|advertorial|paid content)$/i.test($(e).text().trim()))
      || /^\/(?:tag|category|author|search|feed)(?:\/|$)/i.test(url.pathname))return [];
    if(spec.desk==='Opportunity reports' && !/scholarship|fellowship|internship|apprenticeship|call for applications/i.test(title))return [];
    const tags=spec.desk==='Opportunity reports' ? '' : item.children('category').map((_,e)=>$(e).text()).get().join(' ');
    const desk=spec.desk==='Campus' && /\b(bursary|scholarship|internship|fellowship|vacancy)\b/i.test(title)?'Opportunity reports'
      :/\b(showbiz|entertainment|music|celebrities)\b/i.test(tags)?'Culture':/\b(sport[s]?|football)\b/i.test(tags)?'Sport':spec.desk;
    const pictures=item.children().toArray().filter(n=>n.name==='media:thumbnail' ||
      (n.name==='media:content'||n.name==='enclosure') && (/^image\//i.test($(n).attr('type')||'') || $(n).attr('medium')==='image'))
      .map(n=>({asset:sourceLink($(n).attr('url'),url.href,feedImageHosts[spec.publisher]||[]),width:Number($(n).attr('width'))||0}))
      .filter(p=>p.asset && /\.(?:jpe?g|png|webp|avif)$/i.test(p.asset.pathname))
      .sort((a,b)=>b.width-a.width);
    const snippet=load(item.children('description').first().text().slice(0,4000));
    const embedded=load((item.children('content\\:encoded').first().text() || item.children('description').first().text()).slice(0,32000));
    const inline=embedded('img').toArray().flatMap(node=>{
      const asset=sourceLink(embedded(node).attr('src'),url.href,feedImageHosts[spec.publisher]||[]);
      const candidates=(embedded(node).attr('srcset')||'').split(',').map(entry=>{
        const match=entry.trim().match(/^(\S+)\s+(\d+)w$/);
        return match ? {asset:sourceLink(match[1],url.href,feedImageHosts[spec.publisher]||[]),width:Number(match[2])} : null;
      }).filter(c=>c && c.width<=1600).sort((a,b)=>(b?.width||0)-(a?.width||0));
      return [...candidates.map(c=>c?.asset),asset].flatMap(a=>a && /\.(?:jpe?g|webp|png|avif)$/i.test(a.pathname) && !/(?:logo|placeholder|avatar|tracking|pixel)/i.test(a.pathname) ? [a.href] : []);
    });
    const thumbnail=pictures[0]?.asset?.href || inline[0];
    snippet('script,style,iframe,figure').remove();
    snippet('a').each((_,node)=>{ const a=snippet(node); if(/^(?:read more|continue reading|full story)$/i.test(a.text().trim())) a.remove(); });
    const summary=oneLine(snippet.root().text(),250);
    // Broad international desks can flood a Ghanaian tertiary feed with
    // unrelated headlines. Keep stories only when the headline or excerpt
    // offers a clear education, work, enterprise, research or public-interest link.
    if(['World','Africa','Science'].includes(desk) && !globalAudienceTopics.test(title+' '+summary))return [];
    return [{title,url:cleanArticleUrl(url).href,published:new Date(time).toISOString(),publisher:spec.publisher,desk,...(thumbnail?{thumbnail}:{}),...(summary && summary!==title?{summary}:{})}];
  });
}
// Interleave sources so a busy publisher can't displace the other desks.
export function assembleWire(groups:WireItem[][],now=Date.now(),limit=16,maxAge=horizon) {
  const fresh=groups.map(g=>g.filter(x=>{const age=now-Date.parse(x.published);return age>=0 && age<=maxAge}).sort((a,b)=>b.published.localeCompare(a.published)));
  const seen=new Set<string>(), result:WireItem[]=[];
  for(let i=0;i<Math.max(0,...fresh.map(g=>g.length));i++) for(const g of fresh){
    const x=g[i]; if(!x)continue;
    const url=articleIdentity(x.url),title=x.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(!title||seen.has(url)||seen.has(title))continue;
    seen.add(url);seen.add(title);result.push(x);if(result.length>=limit)return result;
  }
  return result;
}
