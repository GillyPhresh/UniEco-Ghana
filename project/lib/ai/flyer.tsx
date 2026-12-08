/* eslint-disable @next/next/no-img-element */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { ReactNode } from 'react';
import { flyerCopy, oneLine, updateCategory, updateDate, updateSummary } from './update-copy';
import { resolveFlyerVisual } from './flyer-media';

export type FlyerItem = {
  clearedCredit?:string|null;
  id: string;
  title: string;
  excerpt: string;
  source_label: string;
  university_name: string;
  published_at: string | null;
  category: string;
  source_kind?: 'campus' | 'opportunities' | 'news';
  source_id?: string;
  canonical_url?: string;
  media_url?: string | null;
  media_type?: 'image' | 'video' | null;
};

export const flyerSize = { width: 1080, height: 1350 };
const updateCardSize = { width: 1080, height: 1440 };
const standardLeadHeight = 720;
const newsRed = '#a31722';
const newsInk = '#242323';
const ink = '#102c24';
const green = '#096347';
const subtle = '#465c53';
const line = '#c8d8ca';
const label = { fontSize: 18, fontWeight: 700, color: green, letterSpacing: 2.1 };
const fallbackSummary = 'Read the original publisher’s notice for details and the next steps.';
const row = { display: 'flex', flexDirection: 'row' as const };
const col = { display: 'flex', flexDirection: 'column' as const };
let letterheadLogoPromise: Promise<string | null> | undefined;
let updateFlyerLogoPromise: Promise<string | null> | undefined;
type FlyerFont = { name: string; weight: 400 | 700; data: ArrayBuffer };
let fontsPromise: Promise<FlyerFont[]> | undefined;

function flyerFonts() {
  fontsPromise ??= Promise.all(([[400, 'Regular'], [700, 'Bold']] as const).map(async ([weight, variant]) => ({
    name: 'Noto Sans',
    weight,
    data: new Uint8Array(await readFile(join(process.cwd(), 'public', 'assets', 'flyers', 'NotoSans-' + variant + '.ttf'))).buffer,
  }))).catch(() => []);
  return fontsPromise;
}

function letterheadLogoData() {
  letterheadLogoPromise ??= readFile(join(process.cwd(), 'public', 'unieco-flyer-mark.png'))
    .then((bytes) => 'data:image/png;base64,' + bytes.toString('base64'), () => null);
  return letterheadLogoPromise;
}

function updateFlyerLogoData() {
  updateFlyerLogoPromise ??= readFile(join(process.cwd(), 'public', 'unieco-official-logo.png'))
    .then((bytes) => 'data:image/png;base64,' + bytes.toString('base64'), () => null);
  return updateFlyerLogoPromise;
}

function Letterhead({ logo, serial, draft }: { logo: string | null; serial: string; draft?: boolean }) {
  return <div style={{ ...col, gap: 24 }}>
    <div style={{ ...row, height: 7, borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ width: '34%', background: '#c42f35' }} /><div style={{ width: '33%', background: '#edbe47' }} /><div style={{ width: '33%', background: '#148353' }} />
    </div>
    <div style={{ ...row, justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ ...row, alignItems: 'center', gap: 18 }}>
        {logo && <img src={logo} width="76" height="76" alt="" style={{ objectFit: 'contain' }} />}
        <div style={{ ...col, gap: 5 }}>
          <span style={{ fontSize: 32, fontWeight: 800, color: ink }}>UniEco Ghana</span>
          <span style={{ ...label, fontSize: 13 }}>CAMPUS NEWS DESK</span>
        </div>
      </div>
      <div style={{ ...col, alignItems: 'flex-end', gap: 6 }}>
        <span style={{ ...label, fontSize: 14, color: draft ? '#9b2e22' : green }}>{draft ? 'DRAFT · NOT PUBLIC' : 'TERTIARY CAMPUS NETWORK'}</span>
        <span style={{ fontSize: 16, color: subtle }}>{serial}</span>
      </div>
    </div>
  </div>;
}

async function renderLetter(content: ReactNode, serial: string, filename: string, options: { draft?: boolean; download?: boolean } = {}) {
  const logo = await letterheadLogoData();
  return new ImageResponse(
    <div style={{ ...col, width: '100%', height: '100%', padding: 31, background: '#e4eee5', color: ink }}>
      <div style={{ ...col, width: '100%', height: '100%', padding: '37px 43px 33px', borderRadius: 28, border: '1px solid #c8d8ca', background: '#fcfbf3' }}>
        <Letterhead logo={logo} serial={serial} draft={options.draft} />
        {content}
      </div>
    </div>,
    {
      ...flyerSize,
      headers: {
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': (options.download ? 'attachment' : 'inline') + '; filename="' + filename + '"',
        ...(options.draft ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
      },
    },
  );
}

export type UpdateFlyerOptions = { draft?: boolean; download?: boolean; format?: 'png' | 'jpeg'; editorPhoto?: {bytes:Buffer;credit:string} };

/** The news page uses the same story-bound visual as the shareable flyer. */
export async function renderUpdatePhoto(data: FlyerItem) {
  const [visual, fonts] = await Promise.all([resolveFlyerVisual(data), flyerFonts()]);
  if (!visual) return new Response(null, {status:204, headers:{'Cache-Control':'no-store'}});
  const photo = visual.background;
  const caption = 'Photo: ' + photo.credit;
  const image = new ImageResponse(<div style={{ ...row, position: 'relative', width: 1080, height: 600, fontFamily: 'Noto Sans', background: '#192d27' }}>
    <img src={photo.src} alt="" width={1080} height={600} style={{ objectFit: 'cover' }} />
    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, display: 'flex', padding: '14px 24px', fontSize: 23, color: '#fff', background: 'rgba(0,0,0,0.78)' }}>{oneLine(caption, 130)}</div>
  </div>, { width: 1080, height: 600, ...(fonts.length ? { fonts } : {}) });
  const bytes = await sharp(Buffer.from(await image.arrayBuffer()), { limitInputPixels: 1080 * 600 })
    .jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store',
    'X-UniEco-Photo-Type': 'story' } });
}

export async function renderUpdateFlyer(data: FlyerItem, options: UpdateFlyerOptions = {}) {
  const [logo, visual, fonts] = await Promise.all([updateFlyerLogoData(), options.editorPhoto
    ? {background:{src:'data:image/jpeg;base64,'+options.editorPhoto.bytes.toString('base64'),credit:options.editorPhoto.credit,description:'Publisher photo',attributionRequired:false},portraits:[]}
    : resolveFlyerVisual({...data,licensedOnly:!!options.draft}, data.clearedCredit!==null && (!options.draft || !!data.clearedCredit)), flyerFonts()]);
  const { title, summary } = flyerCopy(data.title, data.excerpt);
  const portraits = visual?.portraits.slice(0, 2) ?? [];
  // Give the photograph the spare space when the source supplies little usable text.
  const leadHeight = portraits.length || title.length > 120 || summary.length > 90 ? standardLeadHeight : summary ? 810 : 920;
  const requiresCreditLink = !!visual && [visual.background, ...portraits].some((photo) => photo.attributionRequired);
  const portraitCredits = Array.from(new Set(portraits.map((portrait) => portrait.credit))).join(' / ');
  const photoNote = 'Photo: ';
  const portraitNames = portraits.map((portrait) => oneLine(portrait.name, 46)).join(' · ');
  const titleSize = title.length > 172 ? 38 : title.length > 134 ? 43 : title.length > 98 ? 48 : title.length > 62 ? 52 : 60;
  const format = options.format || 'png';
  const photoKind = visual ? 'story' : 'headline';
  const filename = (options.draft ? 'unieco-draft-update' : 'unieco-campus-update') + (format === 'jpeg' ? '.jpg' : '.png');
  const headers = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'X-UniEco-Photo-Type': photoKind,
    'Content-Disposition': (options.download ? 'attachment' : 'inline') + '; filename="' + filename + '"',
    ...(options.draft ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
  };

  const card = new ImageResponse(
    <div style={{ ...col, width: '100%', height: '100%', fontFamily: 'Noto Sans', color: newsInk, background: '#eeeeec' }}>
      <div style={{ ...row, height: visual ? leadHeight : 238, width: '100%', position: 'relative', flexShrink: 0, background: '#103d34' }}>
        {visual ? <img src={visual.background.src} alt="" width={1080} height={leadHeight} style={{ position: 'absolute', top: 0, left: 0, objectFit: 'cover' }} /> : <span style={{position:'absolute',left:72,top:67,color:'#fff',fontSize:48,fontWeight:700}}>UniEco Ghana Updates</span>}
        {options.draft && <span style={{ position: 'absolute', right: 72, top: 45, padding: '10px 14px', background: newsRed, color: '#fff', fontWeight: 700, fontSize: 19 }}>DRAFT · NOT PUBLIC</span>}
        {visual && logo && <div style={{ ...row, position: 'absolute', top: 30, left: 32, padding: '9px 12px', background: 'rgba(250,249,246,0.94)', borderRadius: 18 }}>
          <img src={logo} alt="UniEco Ghana" width={94} height={80} style={{ objectFit: 'contain' }} />
        </div>}
        {portraits.length > 0 && <div style={{ ...row, position: 'absolute', bottom: 72, left: 100, right: 100, justifyContent: portraits.length === 1 ? 'flex-end' : 'space-between' }}>
          {portraits.map((portrait) =>
            <div key={portrait.name} style={{ ...row, flexShrink: 0, width: 272, height: 272, borderRadius: 136, overflow: 'hidden', border: '10px solid #fff', background: '#fff' }}>
              <img src={portrait.src} alt={portrait.name} width={252} height={252} style={{ objectFit: 'cover' }} />
            </div>
          )}
        </div>}
        <div style={{ ...row, position: 'absolute', bottom: 0, width: '100%', height: 52, alignItems: 'center', justifyContent: 'flex-end', padding: '0 72px' }}>
          {data.published_at && Number.isFinite(Date.parse(data.published_at)) &&
            <span style={{ padding: '4px 11px', background: '#fff', color: newsRed, fontSize: 19, fontWeight: 700 }}>{updateDate(data.published_at, 'long').toUpperCase()}</span>}
        </div>
        <svg aria-hidden="true" width={132} height={108} viewBox="0 0 132 108" style={{ position: 'absolute', left: 48, bottom: -4 }}>
          <path fill={newsRed} d="M0 0h42v34c0 28-12 49-36 68L0 87c12-11 18-23 18-36H0V0zm58 0h42v34c0 28-12 49-36 68l-6-15c12-11 18-23 18-36H58V0z" />
        </svg>
      </div>
      <div style={{ ...col, flex: 1, minHeight: 0, position: 'relative', width: '100%', padding: '40px 72px 28px', background: '#faf9f6' }}>
        {logo && <div style={{ ...row, position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <img src={logo} alt="" width={460} height={388} style={{ objectFit: 'contain', opacity: 0.055 }} />
        </div>}
        <div style={{ ...row, alignItems: 'center', marginBottom: 14 }}>
          <span style={{ padding: '5px 13px', fontSize: 25, fontWeight: 700, color: '#fff', background: newsRed }}>{updateCategory(data.category).toUpperCase()}</span>
        </div>
        <span style={{ fontSize: titleSize, fontWeight: 700, lineHeight: 1.14, letterSpacing: -1, wordBreak: 'break-word', flexShrink: 0 }}>{title}</span>
        {summary && <span style={{ marginTop: 22, fontSize: summary.length > 245 ? 27 : 32, color: '#444444', lineHeight: 1.3, wordBreak: 'break-word', flexShrink: 0 }}>{summary}</span>}
        <div style={{ ...col, alignItems: 'flex-end', justifyContent: 'flex-end', flexGrow: 1, width: '100%', minHeight: 88, marginTop: 12, gap: 4, textAlign: 'right' }}>
            {portraitNames && <span style={{ fontSize: 18, color: newsInk }}>Pictured: {portraitNames}</span>}
            <span style={{ color: newsRed, fontSize: 25, fontWeight: 700 }}>UniEco Ghana News Desk</span>
        </div>
      </div>
      <div style={{ ...col, width: '100%', flexShrink: 0, background: '#e5e5e3', borderTop: '2px solid #c8c8c5', padding: '10px 62px 12px', gap: 5 }}>
        <div style={{ ...row, justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <span style={{ ...row, alignItems: 'center', gap: 7, fontSize: 17, color: newsInk, fontWeight: 700 }}>
            <svg aria-hidden="true" width={20} height={20} viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.25" fill="none" stroke="#242323" strokeWidth="1.8"/><path d="M2.9 12h18.2M12 2.8c2.45 2.55 3.7 5.62 3.7 9.2s-1.25 6.65-3.7 9.2c-2.45-2.55-3.7-5.62-3.7-9.2S9.55 5.35 12 2.8z" fill="none" stroke="#242323" strokeWidth="1.55"/></svg>
            {options.draft ? 'UNIECO GHANA · MANAGEMENT PREVIEW' : 'uniecoghana.com'}
          </span>
          <div style={{ ...row, alignItems: 'center', gap: 9, color: '#242323' }}>
            <svg aria-hidden="true" width={19} height={19} viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="#242323" strokeWidth="2.5"/><circle cx="12" cy="12" r="4" fill="none" stroke="#242323" strokeWidth="2.2"/><circle cx="18" cy="6.5" r="1.4" fill="#242323"/></svg>
            <svg aria-hidden="true" width={17} height={19} viewBox="0 0 24 24"><path fill="#242323" d="M14.2 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H8v3.1h2.8v8z"/></svg>
            <svg aria-hidden="true" width={19} height={19} viewBox="0 0 24 24"><path fill="#242323" d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-7.4L5.5 22H2.3l7.3-8.4L1.8 2h6.5l4.4 6.8zm-1.1 17.9h1.7L7.3 4H5.5z"/></svg>
            <svg aria-label="TikTok" width={20} height={20} viewBox="0 0 24 24"><path fill="#242323" d="M14 2h3c.4 3 2 4.5 5 5v3c-2 0-3.5-.7-5-1.7V16a7 7 0 1 1-7-7v3.3a3.7 3.7 0 1 0 4 3.7z"/></svg>
            <svg aria-label="LinkedIn" width={20} height={20} viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="3" fill="#242323"/><circle cx="7" cy="7" r="1.5" fill="white"/><path fill="white" d="M5.7 10h2.6v9H5.7zm4.5 0h2.6v1.3c1.7-2.5 6.2-2.2 6.2 2.4V19h-2.7v-5c0-2.6-3.4-2.6-3.4.1V19h-2.7z"/></svg>
            <svg aria-label="WhatsApp" width={21} height={21} viewBox="0 0 24 24"><path fill="none" stroke="#242323" strokeWidth="1.9" d="M3 21l1.4-5A9 9 0 1 1 8 20z"/><path fill="#242323" d="M8 6.8c-.6 0-1.5.9-1.5 2.2 0 3.1 4.8 8.1 8.4 8.1 1.4 0 2.4-.9 2.5-2.3l-2.9-1.4-1.1 1.3c-1.9-.8-3.2-2-4-3.8l1-1.2-1.2-2.9z"/></svg>
            <span style={{ fontSize: 18, fontWeight: 700 }}>@uniecoghana</span>
          </div>
        </div>
        {visual && <span style={{ fontSize: 13, color: '#474747' }}>{photoNote}{visual.background.credit}{portraitCredits ? ' · Portraits: ' + portraitCredits : ''}{requiresCreditLink ? ' · CC BY 4.0 · Full credits on UniEco' : ''}</span>}
      </div>
    </div>, { ...updateCardSize, height:visual ? updateCardSize.height : 1000, headers, ...(fonts.length ? { fonts } : {}) },
  );
  if (format === 'png') return card;
  const bytes = await sharp(Buffer.from(await card.arrayBuffer()), { limitInputPixels: updateCardSize.width * updateCardSize.height })
    .flatten({ background: '#eeeeec' }).jpeg({ quality: 89, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(bytes), { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
}

export function renderBulletinFlyer(data: { items: FlyerItem[]; heading: string; period: string; page: number; pages: number; link: string }, download = false) {
  return renderLetter(<div style={{ ...col, flex: 1, width: '100%', minHeight: 0 }}>
    <div style={{ ...col, marginTop: 35, gap: 7 }}>
      <span style={label}>SOURCE-LINKED BULLETIN</span>
      <span style={{ fontSize: 56, fontWeight: 800, letterSpacing: -2, lineHeight: 1.12 }}>Campus briefing</span>
      <span style={{ fontSize: 22, color: green, lineHeight: 1.2 }}>{oneLine(data.heading, 106)} · {data.period}</span>
    </div>
    <div style={{ ...col, flex: 1, marginTop: 24, gap: 12 }}>
      {data.items.length === 0 && <span style={{ color: subtle, fontSize: 26 }}>No approved updates in this edition.</span>}
      {data.items.map((item, index) => <div key={item.id} style={{ ...row, width: '100%', gap: 15, padding: '14px 19px', background: index % 2 ? '#f4f3e9' : '#edf2e8', borderRadius: 10 }}>
        <span style={{ color: green, fontWeight: 700, fontSize: 22, minWidth: 30 }}>{String(index + 1).padStart(2, '0')}</span>
        <div style={{ ...col, flex: 1, gap: 5 }}>
          <span style={{ fontSize: 16, color: green, fontWeight: 700 }}>{updateCategory(item.category)} · {updateDate(item.published_at)}</span>
          <span style={{ fontSize: 29, lineHeight: 1.12, fontWeight: 750 }}>{oneLine(item.title, 130)}</span>
          <span style={{ color: subtle, fontSize: 18, lineHeight: 1.25 }}>{updateSummary(item.excerpt, item.title, 122) || fallbackSummary}</span>
          <span style={{ color: ink, fontSize: 15, lineHeight: 1.2 }}>Source: {oneLine(item.source_label, 74, 'Original publisher')}</span>
        </div>
      </div>)}
    </div>
    <div style={{ ...col, borderTop: '2px solid ' + line, paddingTop: 18, gap: 7 }}>
      <span style={{ ...label, fontSize: 16 }}>READ THIS EDITION &amp; ITS ORIGINAL SOURCES</span>
      <span style={{ fontSize: 17, color: ink }}>{data.link}</span>
      <span style={{ fontSize: 15, color: subtle }}>Independent UniEco Ghana briefing. Confirm current details with each original publisher.</span>
    </div>
  </div>, 'Page ' + data.page + ' of ' + data.pages, 'unieco-campus-briefing-' + data.page + '.png', { download });
}
