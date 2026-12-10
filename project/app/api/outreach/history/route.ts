import { privateJson, requireResearchAdmin } from '@/lib/ai/admin-access';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireResearchAdmin();
  if (!auth.ok) return auth.error;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.UNIECO_INTERNAL_FUNCTION_SECRET;
  if (!url || !serviceKey || !secret) return privateJson({ error: 'Email history is temporarily unavailable.' }, 503);
  try {
    const response = await fetch(`${url}/functions/v1/outreach-invitation`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', 'x-unieco-internal-secret': secret },
      body: JSON.stringify({ op: 'promotion-history', actor: auth.userId }),
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    return privateJson(result, response.status);
  } catch {
    return privateJson({ error: 'Email history could not be loaded just now.' }, 503);
  }
}
