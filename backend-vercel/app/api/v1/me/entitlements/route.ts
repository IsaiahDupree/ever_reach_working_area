import { options, ok } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";

export const runtime = "edge";

export function OPTIONS(req: Request) { return options(req); }

// GET /api/v1/me/entitlements
export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  const supabase = getClientOrThrow(req);
  let plan = "free" as "free" | "pro";
  let valid_until: string | null = null;
  let source = "manual" as "app_store" | "play" | "stripe" | "manual";

  try {
    const { data, error } = await supabase
      .from('entitlements')
      .select('plan, valid_until, source')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!error && data) {
      plan = (data.plan as any) || "free";
      valid_until = (data.valid_until as any) || null;
      source = (data.source as any) || "manual";
    }
  } catch (_) {
    // If table doesn't exist yet, default to free without failing
  }

  const features = plan === 'pro'
    ? { compose_runs: 1000, voice_minutes: 300, messages: 2000 }
    : { compose_runs: 50, voice_minutes: 30, messages: 200 };

  return ok({ plan, valid_until, source, features }, req);
}
