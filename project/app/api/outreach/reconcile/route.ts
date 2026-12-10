import { acceptsAdminMutation, privateJson, requireResearchAdmin } from '@/lib/ai/admin-access';

export async function POST(req: Request) {
  if (!acceptsAdminMutation(req)) return privateJson({ error: 'Invalid origin' }, 403);
  const auth = await requireResearchAdmin();
  if (!auth.ok) return auth.error;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secret = process.env.UNIECO_INTERNAL_FUNCTION_SECRET;
  if (!url || !serviceKey || !secret) return privateJson({ error: 'Delivery status is temporarily unavailable.' }, 503);
  try {
    const response = await fetch(`${url}/functions/v1/outreach-invitation`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', 'x-unieco-internal-secret': secret },
      body: JSON.stringify({ op: 'reconcile', actor: auth.userId }),
      signal: AbortSignal.timeout(30_000),
    });
    const result = await response.json().catch(() => ({}));
    return privateJson(result, response.status);
  } catch {
    return privateJson({ error: 'Delivery status could not be checked just now.' }, 503);
  }
}
