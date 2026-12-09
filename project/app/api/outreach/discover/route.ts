import { acceptsAdminMutation, privateJson, requireResearchAdmin } from '@/lib/ai/admin-access';

export async function POST(req: Request) {
  if (!acceptsAdminMutation(req)) return privateJson({ error: 'Invalid origin' }, 403);
  const auth = await requireResearchAdmin();
  if (!auth.ok) return auth.error;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.UNIECO_INTERNAL_FUNCTION_SECRET;
  if (!url || !key || !secret) return privateJson({ error: 'Discovery is unavailable.' }, 503);
  try {
    const result = await fetch(`${url}/functions/v1/outreach-prospect-discovery`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'x-unieco-internal-secret': secret },
      body: JSON.stringify({ actor: auth.userId }),
      signal: AbortSignal.timeout(45_000),
    });
    const body = await result.json().catch(() => ({}));
    return privateJson(body, result.status);
  } catch {
    return privateJson({ error: 'Public-source contact check is temporarily unavailable.' }, 503);
  }
}
