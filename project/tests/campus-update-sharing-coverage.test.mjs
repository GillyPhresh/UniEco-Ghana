import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { testModules } from './helpers/load-typescript.mjs';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('newsroom search tokens cannot introduce a PostgREST operator and lead artwork is story-bound and credited', () => {
  const { newsroomSearchTokens, newsroomCampusArt } = testModules()('lib/ai/newsroom.ts');
  assert.deepEqual(newsroomSearchTokens("Yamfo, (KNUST%')"), ['Yamfo', 'KNUST']);
  assert.deepEqual(newsroomSearchTokens('KNUST KNUST College'), ['KNUST', 'College']);
  assert.equal(newsroomCampusArt('acadEmic-city'), null);
  assert.equal(newsroomCampusArt('academic-city'), '/assets/homepage/academic-city-campus-1200.webp');
  assert.equal(newsroomCampusArt('__proto__'), null);
  const feed = read('components/feed/campus-updates.tsx');
  assert.match(feed, /Lead story/);
  assert.match(feed, /The Newswire/);
  assert.match(feed, /<CampusUpdatePhoto item=\{item\}/);
  const photo = read('components/feed/campus-update-photo.tsx');
  assert.match(photo, /api\/campus-feed\/alert-card\?id=/);
  assert.match(photo, /&format=photo/);
  assert.doesNotMatch(photo, /newsroomCampusArt|Campus file photo/);
  assert.match(photo, /response\.status === 204 \|\| response\.status === 404 \|\| response\.status === 422/);
  assert.match(photo, /response\.status === 429 \|\| response\.status >= 500/);
  assert.match(photo, /photoLoadQueue\.shift\(\)/);
  assert.match(photo, /<img src=\{current\.url\}/);
  assert.match(photo, /fetchPriority=\{priority \? 'high' : 'auto'\}/);
  assert.match(feed, /query\.or\(/);
  assert.doesNotMatch(feed, /sticky top-/);
  assert.match(read('components/pwa/install-prompt.tsx'), /const isReadingUpdates = pathname === '\/updates' \|\| pathname.startsWith\('\/updates\/'\)/);
  assert.match(read('app/updates/page.tsx'), /headers: \{ apikey: key, Authorization: 'Bearer ' \+ key \}/);
});

test('campus updates produce a branded, source-attributed social flyer and story preview', () => {
  const flyer = read('lib/ai/flyer.tsx');
  const detail = read('app/updates/[id]/page.tsx');
  assert.match(flyer, /width: 1080, height: 1350/);
  assert.match(flyer, /flyerCopy\(data\.title, data\.excerpt/);
  assert.match(flyer, /UniEco Ghana News Desk<\/span>/);
  assert.doesNotMatch(flyer, /Reporting: /);
  assert.match(detail, /openGraph: \{ type: 'article'/);
  assert.match(detail, /api\/campus-feed\/alert-card\?id=/);
  assert.match(detail, /alternates: \{ canonical: url \}/);
});

test('news flyers place a light watermark behind the copy and use the editorial social footer', () => {
  const flyer = read('lib/ai/flyer.tsx');
  assert.match(flyer, /public', 'unieco-official-logo\.png/);
  assert.match(flyer, /top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center'/);
  assert.match(flyer, /opacity: 0\.055/);
  assert.doesNotMatch(flyer, /width="88" height="88" style=\{\{ objectFit: 'contain', flexShrink: 0 \}\}/);
  assert.doesNotMatch(flyer, /width: 194, height: 194/);
  assert.doesNotMatch(flyer, /background: '#fff'.*boxShadow/);
  assert.match(flyer, /<svg aria-hidden="true" width=\{80\} height=\{54\}/);
  assert.match(flyer, /<path fill=\{newsRed\}/);
  assert.match(flyer, /uniecoghana\.com/);
  assert.match(flyer, /@uniecoghana/);
  assert.match(flyer, /cx="12" cy="12" r="9\.25"/);
  assert.match(flyer, /top: -39, left: 30[\s\S]*UniEco Ghana News Desk/);
  for (const network of ['Instagram', 'Facebook', 'X', 'TikTok', 'LinkedIn', 'WhatsApp']) {
    assert.match(flyer, new RegExp('aria-label="' + network + '"'));
  }
  assert.match(flyer, /requiresCreditLink && <span[\s\S]*Photo credit:/);
  assert.doesNotMatch(flyer, /width: 19, height: 65/);
});

test('the main share action sends JPEG files and never substitutes a story link', () => {
  const actions = read('components/feed/campus-update-actions.tsx');
  const feed = read('components/feed/campus-updates.tsx');
  assert.match(actions, /navigator\.canShare\(\{ files: \[file\] \}\)/);
  assert.match(actions, /navigator\.share\(\{ files: \[file\], title \}\)/);
  assert.doesNotMatch(actions, /navigator\.share\([^\n]*\burl\b/);
  assert.match(actions, /type: 'image\/jpeg'/);
  assert.match(actions, /navigator\.clipboard\.writeText/);
  assert.match(actions, /const filename = 'unieco-campus-update\.jpg'/);
  assert.match(actions, /download=\{filename\}/);
  assert.match(feed, /<CampusUpdateActions/);
  assert.match(feed, /<CampusUpdateActions id=\{item\.id\} title=\{item\.title\} compact \/>/);
});

test('public and management views cover the full university directory without claiming missing official sources', () => {
  const publicFeed = read('components/feed/campus-updates.tsx');
  const catalog = read('lib/ai/research-catalog.ts');
  const service = read('lib/ai/research-service.ts');
  const adminUi = read('app/admin/ai/page.tsx');
  assert.match(publicFeed, /from\('universities'\).*limit\(500\)/s);
  assert.match(publicFeed, /no-feed:/);
  assert.match(service, /\.range\(offset, offset \+ pageSize - 1\)/);
  assert.match(catalog, /'missing_source'/);
  assert.match(adminUi, /Schools \(' \+ schools\.length/);
  assert.match(read('lib/ai/bulletin.ts'), /\.from\('campus_feed_public_items'\)/);
});
