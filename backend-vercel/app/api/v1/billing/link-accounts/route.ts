import { options, ok, badRequest, serverError } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";

export const runtime = "edge";

export function OPTIONS(req: Request) { return options(req); }

// POST /api/v1/billing/link-accounts
// Body: { app_account_token?: string (uuid), play_obfuscated_account_id?: string }
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  try {
    const body = await req.json().catch(() => ({}));
    const appToken = typeof body.app_account_token === 'string' && body.app_account_token.length > 0 ? body.app_account_token : undefined;
    const playObf = typeof body.play_obfuscated_account_id === 'string' && body.play_obfuscated_account_id.length > 0 ? body.play_obfuscated_account_id : undefined;

    if (!appToken && !playObf) return badRequest('Provide app_account_token and/or play_obfuscated_account_id', req);

    const supabase = getClientOrThrow(req);
    const patch: Record<string, any> = {};
    if (appToken) patch.app_account_token = appToken;
    if (playObf) patch.play_obfuscated_account_id = playObf;

    await supabase.from('profiles').upsert({ user_id: user.id, ...patch }, { onConflict: 'user_id' });

    return ok({ linked: true, patch }, req);
  } catch (e: any) {
    return serverError(e?.message || 'link_accounts_failed', req);
  }
}
