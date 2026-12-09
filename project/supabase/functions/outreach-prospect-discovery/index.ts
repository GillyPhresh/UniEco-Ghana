import { requireInternalRequest } from '../_shared/internal-auth.ts';
import { findOfficialContactPages, findPublishedOrganisationInboxes, safeOfficialUrl } from '../_shared/outreach-prospect-utils.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const MAX_BYTES = 350_000;
const PAGE_TIMEOUT_MS = 5_000;

type Source = { source_id: string; source_label: string; canonical_url: string; title: string; excerpt: string; source_domain: string; website_url: string };

async function fetchHtml(raw: string, domain: string): Promise<{ url: URL; html: string } | null> {
  let url = safeOfficialUrl(raw, domain);
  if (!url) return null;
  for (let hop = 0; hop <= 2; hop++) {
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        headers: { 'User-Agent': 'UniEcoGhanaOutreachResearch/1.0 (+https://uniecoghana.com/about)', Accept: 'text/html,application/xhtml+xml;q=0.9' },
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location || hop === 2) return null;
        const next = safeOfficialUrl(new URL(location, url).toString(), domain);
        if (!next) return null;
        url = next;
        continue;
      }
      if (!response.ok || !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') ?? '')) return null;
      const reader = response.body?.getReader();
      if (!reader) return null;
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) { await reader.cancel(); return null; }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return { url, html: new TextDecoder().decode(bytes) };
    } catch { return null; }
  }
  return null;
}

function messageFor(source: Source) {
  const subject = `Permission to share your notice with Ghana’s tertiary community`;
  const body = `Hello ${source.source_label} team,\n\nI’m Gilbert Asare Marfo, Managing Director of UniEco Ghana. We found your public notice, “${source.title}”, through your official information feed.\n\nUniEco helps people across Ghana’s tertiary community discover useful opportunities, events and services. Would your organisation be comfortable with us sharing this notice on UniEco, with a direct link to your official information and application instructions? We will preserve your stated requirements and will not imply an endorsement.\n\nOriginal notice: ${source.canonical_url}\n\nIf you have any conditions for sharing it, or if another team handles permissions, please let us know. If this inbox is not appropriate, you can simply disregard this note.\n\nKind regards,\nGilbert Asare Marfo\nManaging Director, UniEco Ghana\ninfo@uniecoghana.com`;
  return { subject, body };
}

Deno.serve(async (req) => {
  const denied = requireInternalRequest(req);
  if (denied) return denied;
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  try {
    const input = await req.json();
    if (typeof input.actor !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.actor)) return Response.json({ error: 'Invalid request' }, { status: 400 });
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: admin, error: adminError } = await db.from('profiles').select('id,role_id').eq('id', input.actor).eq('is_active', true).eq('status', 'active').maybeSingle();
    if (adminError || !admin) return Response.json({ error: 'Management access required' }, { status: 403 });
    const { data: role, error: roleError } = await db.from('user_roles').select('name').eq('id', admin.role_id).maybeSingle();
    if (roleError || role?.name !== 'super_admin') return Response.json({ error: 'Management access required' }, { status: 403 });

    const { data: previousRun } = await db.from('outreach_discovery_runs').select('id,created_at,pages_checked,contacts_found').order('id', { ascending: false }).limit(1).maybeSingle();
    if (previousRun?.pages_checked && Date.now() - Date.parse(previousRun.created_at) < 5 * 60_000) {
      return Response.json({ status: 'recent', pagesChecked: previousRun.pages_checked, contactsFound: previousRun.contacts_found });
    }

    const since = new Date(Date.now() - 45 * 86400_000).toISOString();
    const { data: leads, error: leadError } = await db.from('outreach_partners').select('url,contact_checked_at').is('channel', null).is('email_state', null).is('reviewed_at', null).limit(150);
    if (leadError) throw leadError;
    const eligibleUrls = new Set((leads ?? []).filter((lead) => !lead.contact_checked_at || Date.now() - Date.parse(lead.contact_checked_at) >= 86400_000).map((lead) => lead.url));
    if (!eligibleUrls.size) return Response.json({ status: 'recent', pagesChecked: 0, contactsFound: 0 });
    const { data: feed, error: feedError } = await db.from('campus_feed_items')
      .select('source_id,source_label,canonical_url,title,excerpt,campus_feed_sources!inner(source_domain,website_url,enabled)')
      .eq('status', 'approved').eq('campus_feed_sources.enabled', true).in('category', ['opportunities', 'events', 'notices'])
      .gte('published_at', since).order('published_at', { ascending: false }).limit(100);
    if (feedError) throw feedError;
    const candidates: Source[] = [];
    const sourceDomains = new Set<string>();
    for (const raw of feed ?? []) {
      const row = raw as unknown as { source_id: string; source_label: string; canonical_url: string; title: string; excerpt: string; campus_feed_sources: { source_domain: string; website_url: string; enabled: boolean } };
      const domain = row.campus_feed_sources.source_domain.toLowerCase();
      if (!eligibleUrls.has(row.canonical_url) || sourceDomains.has(domain) || !safeOfficialUrl(row.canonical_url, domain)) continue;
      sourceDomains.add(domain);
      candidates.push({ ...row, source_domain: domain, website_url: row.campus_feed_sources.website_url });
      if (candidates.length >= 8) break;
    }
    if (!candidates.length) return Response.json({ pagesChecked: 0, contactsFound: 0, message: 'No recent approved source pages are available.' });

    const pageResults = await Promise.all(candidates.map(async (source) => {
      const checked: { url: URL; html: string }[] = [];
      const article = await fetchHtml(source.canonical_url, source.source_domain);
      if (article) checked.push(article);
      if (checked.some((page) => findPublishedOrganisationInboxes(page.html, source.source_domain).length)) return { source, pages: checked };
      const home = await fetchHtml(source.website_url, source.source_domain);
      if (home) checked.push(home);
      if (checked.some((page) => findPublishedOrganisationInboxes(page.html, source.source_domain).length)) return { source, pages: checked };
      const contactUrl = checked.flatMap((page) => findOfficialContactPages(page.html, page.url, source.source_domain))[0];
      if (contactUrl) {
        const contactPage = await fetchHtml(contactUrl.toString(), source.source_domain);
        if (contactPage) checked.push(contactPage);
      }
      return { source, pages: checked };
    }));
    const inboxes = new Map<string, string[]>();
    for (const { source, pages } of pageResults) {
      for (const page of pages) {
        const emails = findPublishedOrganisationInboxes(page.html, source.source_domain);
        if (emails.length) { inboxes.set(source.source_id, emails); break; }
      }
    }
    const successful = pageResults.reduce((total, item) => total + item.pages.length, 0);
    let contactsFound = 0;
    for (const source of candidates) {
      const email = inboxes.get(source.source_id)?.[0];
      const { data: existing, error: lookupError } = await db.from('outreach_partners').select('url,channel,email_state,reviewed_at,contact_checked_at').eq('url', source.canonical_url).maybeSingle();
      if (lookupError || !existing || existing.email_state || existing.reviewed_at || existing.channel || (existing.contact_checked_at && Date.now() - Date.parse(existing.contact_checked_at) < 86400_000)) continue;
      if (!email) {
        await db.from('outreach_partners').update({ contact_checked_at: new Date().toISOString() }).eq('url', source.canonical_url).is('channel', null).is('email_state', null).is('reviewed_at', null);
        continue;
      }
      const draft = messageFor(source);
      const { error: updateError } = await db.from('outreach_partners').update({ channel: email, email_subject: draft.subject, email_body: draft.body, contact_checked_at: new Date().toISOString() }).eq('url', source.canonical_url).is('email_state', null).is('reviewed_at', null).is('channel', null);
      if (!updateError) contactsFound++;
    }
    const { data: latest } = await db.from('outreach_discovery_runs').select('id').order('id', { ascending: false }).limit(1).maybeSingle();
    if (latest?.id) await db.from('outreach_discovery_runs').update({ pages_checked: successful, contacts_found: contactsFound }).eq('id', latest.id);
    return Response.json({ pagesChecked: successful, contactsFound, sourceCount: candidates.length });
  } catch {
    return Response.json({ error: 'Public-source contact check is temporarily unavailable.' }, { status: 503 });
  }
});
