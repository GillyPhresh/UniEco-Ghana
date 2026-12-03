import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { findFlyerPhotoEvidence, type ReusablePhoto } from './flyer-image-evidence';
import { fetchPublisher, publisherDeadline } from './publisher-fetch';
import { allowsPublisherPath, loadPublisherPolicy } from './publisher-policy';
import { articleIdentity, officialPublisherUrl, publisherHost } from './public-source-url';
import { bundledArticlePhoto } from './flyer-campus-art';
import { storyAsset } from './story-photo';
import { marketPhotography } from '../marketplace/photography';
import {methodistStory} from './desk-sections';
import { deskBrief } from './news-desk';

export type FlyerPhoto = { src: string; description: string; credit: string; attributionRequired?: boolean };
export type FlyerVisual = { background: FlyerPhoto; portraits: Array<FlyerPhoto & { name: string }> };
type Story = { id: string; clearedCredit?:string|null; licensedOnly?: boolean; source_id?: string; source_label?: string; university_name?: string; canonical_url?: string;
  source_kind?: 'campus' | 'opportunities' | 'news'; media_url?: string | null; media_type?: 'image' | 'video' | null;
  title: string; excerpt: string; category?: string };
type PublisherVisual = Pick<Partial<FlyerVisual>, 'background'> & Pick<FlyerVisual, 'portraits'>;
const noPhotos: PublisherVisual = { portraits: [] };
const jpeg = (bytes: Buffer) => 'data:image/jpeg;base64,' + bytes.toString('base64');
const mimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const formats = ['jpeg', 'png', 'webp', 'heif'];
const pending = new Map<string, Promise<PublisherVisual>>();
const saved = new Map<string, { until: number; data: PublisherVisual }>();

async function fetchStoryVisuals(article: URL, story: Story): Promise<PublisherVisual> {
  const cleared=story.clearedCredit && storyAsset(story);
  if(cleared && story.clearedCredit){
    // The approved asset is pinned to this exact story and thumbnail. Do not substitute another URL or redirect.
    const asset=new URL(cleared.url), hosts=[publisherHost(asset.hostname)], signal=publisherDeadline(12_000);
    const policy=await loadPublisherPolicy(asset.href,hosts,signal);
    const page=await fetchPublisher(asset.href,hosts,{signal,maxBytes:4*1024*1024,mimeTypes,
      allowsPath:url=>url.href===asset.href && allowsPublisherPath(policy,url),timeoutMs:7000});
    if(!page.indexable || page.imagesAllowed===false)return noPhotos;
    const image=sharp(page.bytes,{limitInputPixels:16_000_000,pages:1,failOn:'warning'});
    const meta=await image.metadata();
    if(!meta.format || !formats.includes(meta.format)||!meta.width||!meta.height||meta.width<640||meta.height<400||(meta.pages||1)>1)return noPhotos;
    const bytes=await image.timeout({seconds:2}).rotate().resize({width:1080,height:852,fit:'inside',withoutEnlargement:true}).jpeg({quality:89}).toBuffer();
    return {background:{src:jpeg(bytes),description:'Publisher photo',credit:story.clearedCredit},portraits:[]};
  }
  const hosts = [publisherHost(article.hostname)];
  const signal = publisherDeadline(16_000);
  const policy = await loadPublisherPolicy(article.href, hosts, signal);
  const allowsPath = (url: URL) => allowsPublisherPath(policy, url);
  const page = await fetchPublisher(article.href, hosts, {
    maxBytes: 660 * 1024, mimeTypes: ['text/html', 'application/xhtml+xml'], signal, allowsPath, timeoutMs: 8_000,
  });
  if (!page.indexable || page.imagesAllowed === false || articleIdentity(page.url) !== articleIdentity(article.href)) return noPhotos;
  const evidence = findFlyerPhotoEvidence(page.bytes.toString('utf8'), new URL(page.url), story.title, story.excerpt,
    story.licensedOnly ? undefined : { mediaUrl: story.media_type === 'image' ? story.media_url : null, publisher: story.source_label || story.university_name || article.hostname });
  const retrieve = async (photo: ReusablePhoto, portrait = false): Promise<FlyerPhoto | undefined> => {
    try {
      const assetUrl=new URL(photo.url);
      const assetHosts=[publisherHost(assetUrl.hostname)];
      const assetPolicy=assetHosts[0]===hosts[0]?policy:await loadPublisherPolicy(assetUrl.href,assetHosts,signal);
      const permitsAsset=(url:URL)=>url.href===assetUrl.href && allowsPublisherPath(assetPolicy,url);
      if (!permitsAsset(assetUrl)) return undefined;
      const bundled = bundledArticlePhoto(photo.url);
      let bytes: Buffer | undefined;
      if (bundled) {
        try { bytes = await readFile(join(process.cwd(), 'public', bundled)); } catch { /* Try the publisher below. */ }
      }
      if (!bytes) {
        const asset = await fetchPublisher(photo.url, assetHosts, { maxBytes: 4 * 1024 * 1024, mimeTypes, signal, allowsPath:permitsAsset, timeoutMs: 6_000 });
        if (!asset.indexable || asset.imagesAllowed === false || articleIdentity(asset.url) !== articleIdentity(photo.url)) return undefined;
        bytes = asset.bytes;
      }
      const image = sharp(bytes, { limitInputPixels: 16_000_000, pages: 1, failOn: 'warning' });
      const meta = await image.metadata();
      if (!meta.format || !formats.includes(meta.format) || !meta.width || !meta.height
        || meta.width < (portrait ? 170 : 640) || meta.height < (portrait ? 170 : 400) || (meta.pages || 1) > 1) return undefined;
      const raster = await image.timeout({ seconds: 2 }).rotate()
        .resize(portrait ? 300 : 1080, portrait ? 300 : 728, { fit: 'cover', position: portrait ? 'attention' : 'centre' })
        .jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      return { src: jpeg(raster), description: portrait ? 'Publisher portrait' : 'Publisher photo',
        credit: photo.credit + (photo.license === 'Publisher image' ? ' · Source article photo' : ' · ' + photo.license), attributionRequired: photo.license === 'CC BY 4.0' };
    } catch { return undefined; }
  };
  const [background, portraits] = await Promise.all([
    evidence.background && retrieve(evidence.background),
    Promise.all(evidence.portraits.map(async (person) => {
      const photo = await retrieve(person, true);
      return photo ? { ...photo, name: person.name } : undefined;
    })),
  ]);
  return { background, portraits: portraits.flatMap((portrait) => portrait ? [portrait] : []) };
}

function publisherVisuals(story: Story): Promise<PublisherVisual> {
  const article = officialPublisherUrl(story.canonical_url);
  if (!story.source_id || !article || article.pathname === '/') return Promise.resolve(noPhotos);
  const key = JSON.stringify([story.id, article.href, story.title, story.excerpt, story.media_url, story.media_type, story.source_label,!!story.licensedOnly,story.clearedCredit]);
  const cached = saved.get(key);
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.data);
  const existing = pending.get(key);
  if (existing) return existing;
  // A concurrent flyer must wait for a source-photo slot, not silently cache
  // an unrelated fallback merely because another story is being processed.
  if (pending.size >= 2) return Promise.race(pending.values()).then(() => publisherVisuals(story));
  const task = fetchStoryVisuals(article, story).catch(() => noPhotos).then((data) => {
    if (saved.size >= 24) saved.delete(saved.keys().next().value!);
    saved.set(key, { data, until: Date.now() + (data.background ? 20 * 60_000 : 30_000) });
    return data;
  }).finally(() => { pending.delete(key); });
  pending.set(key, task);
  return task;
}

export async function resolveFlyerVisual(story: Story, allowPublisher = true): Promise<FlyerVisual> {
  const desk=story.source_id==='unieco-desk' && deskBrief(story.id);
  if(desk && desk.source===story.canonical_url) {
    const bytes=await readFile(join(process.cwd(),'public',desk.image));
    return {background:{src:jpeg(bytes),description:'Publisher photo',credit:desk.credit+' · Cropped',attributionRequired:true},portraits:[]};
  }
  const featured = allowPublisher ? await publisherVisuals(story) : noPhotos;
  if (featured.background) return { background: featured.background, portraits: featured.portraits };
  // Do not pass a file photograph off as the ceremony shown in the report.
  const article=officialPublisherUrl(story.canonical_url);
  if (article && articleIdentity(article.href)===articleIdentity(methodistStory)) {
    const bytes=await readFile(join(process.cwd(),'public/assets/flyers/methodist-campus-file.jpg'));
    return {background:{src:jpeg(bytes),description:'Illustrative photo',credit:'MUG campus · Jeffrey Somuah Sarpong · crop: CC BY-SA 4.0 · creativecommons.org/licenses/by-sa/4.0'},portraits:[]};
  }
  return {background:await topicPhoto(story.title),portraits:[]};
}

// Local, credited still-life photos only. Never pass off a person or campus
// from another report as the subject of this story.
const topicPhotos: [RegExp, keyof typeof marketPhotography][] = [
  [/\b(BECE|WASSCE|WAEC|exams?|examinations?|scholarships?|bursar(?:y|ies)|fellowships?)\b/i, 'print'],
  [/\b(computers?|software|coding|cybersecurity|artificial intelligence|robotics)\b/i, 'tech'],
  [/\b(groceries|vegetables?|peppers?)\b/i, 'shop'],
  [/\b(cuisine|cooking|culinary|restaurants?)\b/i, 'food'],
  [/\b(textiles?|fashion|clothing|garments?)\b/i, 'fashion'],
  [/\b(cosmetics?|makeup)\b/i, 'beauty'],
];
const topicRasters = new Map<string, Promise<FlyerPhoto>>();
function topicPhoto(title: string) {
  const key = topicPhotos.find(([pattern]) => pattern.test(title))?.[1] ?? 'print';
  const existing = topicRasters.get(key);
  if (existing) return existing;
  const asset = marketPhotography[key];
  const task = sharp(join(process.cwd(), 'public', asset.image), { limitInputPixels: 24_000_000 })
    .resize(1080,852,{fit:'cover'}).jpeg({quality:86}).toBuffer()
    .then(bytes => ({src:jpeg(bytes), description:'Illustrative photo', credit:asset.creator+' / Pexels'}))
    .catch((error:unknown) => { topicRasters.delete(key); throw error; });
  topicRasters.set(key, task);
  return task;
}
