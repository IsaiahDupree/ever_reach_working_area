import { options, ok } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";

export const runtime = "edge";

export function OPTIONS(req: Request){ return options(req); }

export async function GET(req: Request){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  const supabase = getClientOrThrow(req);
  const { data: profile } = await supabase
    .from('profiles')
    .select('email, display_name, stripe_customer_id, stripe_subscription_id, stripe_price_id, subscription_status, current_period_end')
    .eq('user_id', user.id)
    .single();

  return ok({
    user: { id: user.id, email: profile?.email ?? null, display_name: profile?.display_name ?? null },
    org: null, // Starter: no orgs yet
    billing: profile ? {
      stripe_customer_id: profile.stripe_customer_id ?? null,
      stripe_subscription_id: profile.stripe_subscription_id ?? null,
      stripe_price_id: profile.stripe_price_id ?? null,
      subscription_status: profile.subscription_status ?? null,
      current_period_end: profile.current_period_end ?? null,
    } : null,
  }, req);
}
