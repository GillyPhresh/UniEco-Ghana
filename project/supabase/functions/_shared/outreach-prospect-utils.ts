const ROLE = /^(info|contact|partnerships?|partners?|collaborations?|media|press|business|communications|office|enquiries|enquiry|hello|engagement)\b/i;

export function safeOfficialUrl(raw: string, domain: string): URL | null {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
        host === 'localhost' || /^\d+(\.\d+){3}$/.test(host) || !(host === domain || host.endsWith(`.${domain}`))) return null;
    url.hash = '';
    return url;
  } catch { return null; }
}

function decodeEntities(value: string): string {
  return value.replace(/&amp;/gi, '&').replace(/&#64;|&commat;/gi, '@').replace(/&#x2e;|&#46;|&period;/gi, '.');
}

export function findPublishedOrganisationInboxes(html: string, domain: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(['"])(mailto:[^'"\s>]*)\1[^>]*>/gi)) {
    const address = decodeEntities(match[2].slice(7).split(/[?#]/, 1)[0]).trim().toLowerCase();
    const at = address.lastIndexOf('@');
    if (at < 1 || address.length > 254) continue;
    const mailbox = address.slice(0, at).replace(/\+.*$/, '');
    const host = address.slice(at + 1);
    if (!ROLE.test(mailbox) || !(host === domain || host.endsWith(`.${domain}`)) ||
        !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)) continue;
    found.add(address);
  }
  return [...found].slice(0, 3);
}

export function findOfficialContactPages(html: string, base: URL, domain: string): URL[] {
  const found = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(['"])([^'"\s>]+)\1[^>]*>/gi)) {
    const raw = decodeEntities(match[2]);
    let path: URL;
    try { path = new URL(raw, base); } catch { continue; }
    if (!/(contact|about|partner|media|press|business)/i.test(path.pathname)) continue;
    const safe = safeOfficialUrl(path.toString(), domain);
    if (!safe) continue;
    safe.search = '';
    found.add(safe.toString());
    if (found.size === 2) break;
  }
  return [...found].map((value) => new URL(value));
}
