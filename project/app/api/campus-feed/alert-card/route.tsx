import { createClient } from '@/lib/supabase/server';
import {dispatchPhoto} from '@/lib/ai/desk-sections';
import {deskBrief} from '@/lib/ai/news-desk';
import { campusFeedUuid } from '@/lib/ai/research-catalog';
import { renderUpdateFlyer, renderUpdatePhoto } from '@/lib/ai/flyer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const unavailable = () => new Response('Approved campus update not found.', { status: 404, headers });
class PhotoUnavailable extends Error {}
const maxCardBytes = 3 * 1024 * 1024;
type Raster = {bytes:ArrayBuffer;kind:string};
const completed = new Map<string, Raster & { until: number }>();
const rendering = new Map<string, Promise<Raster>>();

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const publisherKey=params.get('publisher');
  if(publisherKey!==null){
    if(!publisherKey || publisherKey.length>2048 || (!publisherKey.startsWith('https://') && !deskBrief(publisherKey)))return unavailable();
    const {publisherCard}=await import('@/lib/ai/publisher-card.server');
    const item=await publisherCard(publisherKey);
    return item ? cardResponse(item,params) : unavailable();
  }
  const id = params.get('id') || '';
  if (!campusFeedUuid.test(id)) return unavailable();
  const supabase = await createClient();
  const { data, error } = await supabase.from('campus_feed_public_items')
    .select('id,source_id,source_label,university_name,title,excerpt,published_at,category,canonical_url,media_url,media_type').eq('id', id).maybeSingle();
  if (error) return new Response('Flyer temporarily unavailable.', { status: 503, headers });
  if (!data) return unavailable();
  const { data: source, error: sourceError } = await supabase.from('campus_feed_public_sources')
    .select('source_kind').eq('source_id', data.source_id).maybeSingle();
  if (sourceError || !source) return new Response('Flyer temporarily unavailable.', { status: 503, headers });
  const flyerItem = { ...data, source_kind: source.source_kind };
  const original=dispatchPhoto(data.canonical_url);
  if(original)return cardResponse({...flyerItem,media_url:original,media_type:'image'},params);
  if(source.source_kind!=='campus' && (!data.media_url || data.media_type!=='image')){
    const {withWirePhoto}=await import('@/lib/ai/story-photo-wire.server');
    return cardResponse(await withWirePhoto(flyerItem),params);
  }
  return cardResponse(flyerItem,params);
}

async function cardResponse(flyerItem:import('@/lib/ai/flyer').FlyerItem,params:URLSearchParams) {
  if(flyerItem.media_type==='image' && flyerItem.media_url){
    const {photoCredit}=await import('@/lib/ai/photo-permissions.server');
    flyerItem={...flyerItem,clearedCredit:await photoCredit(flyerItem)};
  }
  // Always check visibility before serving a cached raster, including a
  // previously copied flyer link after an editor has unpublished the story.
  const format = params.get('format') === 'photo' ? 'photo' : params.get('format') === 'jpeg' ? 'jpeg' : 'png';
  const key = JSON.stringify([format, flyerItem]);
  try {
    let stored = completed.get(key);
    if (stored && stored.until <= Date.now()) { completed.delete(key); stored = undefined; }
    let task = rendering.get(key);
    if (!stored && !task) {
      if (rendering.size >= (format==='photo'?2:3)) return new Response('Flyer generation is busy. Please try again.', { status: 429, headers: { ...headers, 'Retry-After': '3' } });
      task = (format === 'photo' ? renderUpdatePhoto(flyerItem) : renderUpdateFlyer(flyerItem, { format }))
        .then(async image => {
          if (image.status === 204 || image.status === 422) throw new PhotoUnavailable();
          if (!image.ok) throw new Error('Flyer renderer failed');
          const kind=image.headers.get('X-UniEco-Photo-Type');
          if (kind !== 'story' && !(format !== 'photo' && kind === 'headline')) throw new PhotoUnavailable();
          return {bytes:await image.arrayBuffer(),kind};
        })
        .then(({bytes,kind}) => {
        if (!bytes.byteLength || bytes.byteLength > maxCardBytes) throw new Error('Invalid flyer size');
        if (completed.size >= 16) completed.delete(completed.keys().next().value!);
        completed.set(key, { bytes,kind, until: Date.now() + (kind==='story'?300_000:30_000) });
        return {bytes,kind};
      }).finally(() => { rendering.delete(key); });
      rendering.set(key, task);
    }
    const raster = stored || await task;
    if (!raster) throw new Error('Missing flyer');
    const extension = format === 'png' ? 'png' : 'jpg';
    return new Response(raster.bytes, {
      headers: { ...headers, 'Content-Type': format === 'png' ? 'image/png' : 'image/jpeg',
        'X-UniEco-Photo-Type': raster.kind,
        'Content-Disposition': (params.get('download') === '1' ? 'attachment' : 'inline') + '; filename="unieco-campus-update.' + extension + '"' },
    });
  } catch (error) {
    if (error instanceof PhotoUnavailable) return format === 'photo' ? new Response(null,{status:204,headers}) : Response.json({code:'story_photo_unavailable'},{status:422,headers});
    return new Response('Flyer temporarily unavailable.', { status: 503, headers });
  }
}
