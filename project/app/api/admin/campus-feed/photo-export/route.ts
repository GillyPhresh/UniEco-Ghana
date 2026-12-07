import sharp from 'sharp';
import { acceptsAdminMutation,privateJson,requireResearchAdmin } from '@/lib/ai/admin-access';
import { campusFeedUuid } from '@/lib/ai/research-catalog';
import { publisherCard } from '@/lib/ai/publisher-card.server';
import { renderUpdateFlyer } from '@/lib/ai/flyer';
import { readJsonLimited,RequestBodyTooLargeError } from '@/lib/http/read-json-limited';

export const runtime='nodejs';
export async function POST(request:Request){
  const auth=await requireResearchAdmin(); if(!auth.ok)return auth.error;
  if(!acceptsAdminMutation(request))return privateJson({error:'Management origin required.'},403);
  let input:{id?:unknown;photo?:unknown;credit?:unknown;confirmed?:unknown};
  try{input=await readJsonLimited(request,5600000);}catch(e){return privateJson({error:'Choose an image under 4 MB.'},e instanceof RequestBodyTooLargeError?413:400);}
  if(!input||input.confirmed!==true||typeof input.credit!=='string'||!input.credit.trim()||input.credit.length>90||
    typeof input.id!=='string'||input.id.length>2048||typeof input.photo!=='string')return privateJson({error:'Confirm photo rights and enter the required credit.'},400);
  const item=campusFeedUuid.test(input.id)?(await auth.supabase.from('campus_feed_public_items')
    .select('id,title,excerpt,source_label,university_name,published_at,category').eq('id',input.id).maybeSingle()).data:await publisherCard(input.id);
  if(!item)return privateJson({error:'Published update not found.'},404);
  const raw=Buffer.from(input.photo,'base64');
  if(raw.length>4*1024*1024 || !(raw.subarray(0,3).equals(Buffer.from([255,216,255])) || raw.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || (raw.toString('ascii',0,4)==='RIFF'&&raw.toString('ascii',8,12)==='WEBP')))return privateJson({error:'Choose a JPEG, PNG or WebP photo under 4 MB.'},415);
  let bytes:Buffer;
  try{
    const image=sharp(raw,{limitInputPixels:20000000,failOn:'warning'});
    const m=await image.metadata();
    if(!m.width||!m.height||Math.min(m.width,m.height)<400||Math.max(m.width,m.height)<640||(m.pages||1)>1)throw Error();
    bytes=await image.timeout({seconds:4}).rotate().resize(1080,852,{fit:'inside',withoutEnlargement:true}).jpeg({quality:92}).toBuffer();
  }catch{return privateJson({error:'Choose a clear, still photograph at least 640 × 400 pixels.'},422);}
  return renderUpdateFlyer(item,{format:'jpeg',editorPhoto:{bytes,credit:input.credit.trim()}});
}
