import { options, ok, serverError, badRequest } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase";
import { recomputeEntitlementsForUser } from "@/lib/entitlements";

export const runtime = "nodejs";

export function OPTIONS(req: Request) { return options(req); }

// POST /api/v1/billing/restore
// Optional body: { recomputeOnly?: boolean }
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  try {
    const supabase = getServiceClient();

    // For now, we only recompute from existing subscriptions snapshots.
    await recomputeEntitlementsForUser(supabase, user.id);

    const { data: ent } = await supabase
      .from('entitlements')
      .select('plan, valid_until, source, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();

    return ok({ recomputed: true, entitlements: ent || null }, req);
  } catch (e: any) {
    return serverError(e?.message || 'restore_failed', req);
  }
}
