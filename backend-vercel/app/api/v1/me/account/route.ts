import { options, ok, badRequest, serverError, created } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";

export const runtime = "nodejs";

export function OPTIONS(req: Request){ return options(req); }

// DELETE /v1/me/account — enqueue export+erase job
export async function DELETE(req: Request){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  let payload: any = {};
  try { if (req.headers.get('content-type')?.includes('application/json')) payload = await req.json(); } catch { /* ignore */ }

  try {
    const supabase = getClientOrThrow(req);
    const { data, error } = await supabase
      .from('jobs')
      .insert([{ user_id: user.id, type: 'account_export_erase', status: 'pending', payload }])
      .select('id, status, created_at')
      .single();
    if (error) return serverError(error.message, req);
    return created({ job: data }, req);
  } catch (e: any) {
    return serverError(e?.message || 'Internal error', req);
  }
}
