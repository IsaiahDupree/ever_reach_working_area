import { options, ok, badRequest, serverError } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";

export const runtime = "edge";

export function OPTIONS(req: Request){ return options(req); }

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }

// POST /v1/contacts/:id/warmth/recompute
export async function POST(req: Request, { params }: { params: { id: string } }){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  try {
    const supabase = getClientOrThrow(req);
    // Load contact basics
    const { data: contact, error: cErr } = await supabase
      .from('contacts')
      .select('id, last_interaction_at, warmth')
      .eq('id', params.id)
      .maybeSingle();
    if (cErr) return serverError(cErr.message, req);
    if (!contact) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });

    const now = Date.now();
    const lastAt = contact.last_interaction_at ? new Date(contact.last_interaction_at).getTime() : undefined;
    const daysSince = lastAt ? (now - lastAt) / (1000 * 60 * 60 * 24) : undefined;

    // interactions in last 90 days
    const since90 = new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { count: interCount, error: iErr } = await supabase
      .from('interactions')
      .select('id', { count: 'exact', head: true })
      .eq('contact_id', params.id)
      .gte('created_at', since90);
    if (iErr) return serverError(iErr.message, req);

    // distinct kinds in last 30 days (proxy for channel breadth)
    const since30 = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: kindsRows } = await supabase
      .from('interactions')
      .select('kind')
      .eq('contact_id', params.id)
      .gte('created_at', since30);
    const distinctKinds = new Set((kindsRows || []).map(r => r.kind)).size;

    // Starter-simple formula
    let warmth = 40; // base
    // recency boost: 0->90 days maps +25->+0
    if (typeof daysSince === 'number') {
      const recency = clamp(90 - daysSince, 0, 90) / 90; // 1..0
      warmth += Math.round(recency * 25);
    }
    // frequency boost: up to +15, cap at 6 interactions
    const cnt = interCount ?? 0;
    const freq = clamp(cnt, 0, 6);
    warmth += Math.round((freq / 6) * 15);
    // channel bonus: >=2 kinds in last 30d -> +5 else +0
    warmth += distinctKinds >= 2 ? 5 : 0;
    // decay after 7 days: -0.5/day, cap -30
    if (typeof daysSince === 'number' && daysSince > 7) {
      const dec = Math.min(30, (daysSince - 7) * 0.5);
      warmth -= Math.round(dec);
    }

    warmth = clamp(warmth, 0, 100);

    const { data: updated, error: uErr } = await supabase
      .from('contacts')
      .update({ warmth })
      .eq('id', params.id)
      .select('id, warmth, warmth_band, warmth_updated_at')
      .maybeSingle();
    if (uErr) return serverError(uErr.message, req);
    return ok({ contact: updated }, req);
  } catch (e: any) {
    return serverError(e?.message || 'Internal error', req);
  }
}
