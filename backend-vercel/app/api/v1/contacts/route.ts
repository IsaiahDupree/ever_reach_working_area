import { options, ok, created } from "@/lib/cors";
import { getUser } from "@/lib/auth";
import { getClientOrThrow } from "@/lib/supabase";
import { checkRateLimit } from "@/lib/rateLimit";
import { contactCreateSchema, contactsListQuerySchema } from "@/lib/validation";

export const runtime = "edge";

export function OPTIONS(req: Request){ return options(req); }

function pick<T extends object>(obj: T, keys: (keyof T)[]): Partial<T> {
  const out: Partial<T> = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

export async function GET(req: Request){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  const rl = checkRateLimit(`u:${user.id}:GET:/v1/contacts`, 60, 60_000);
  if (!rl.allowed) return new Response(JSON.stringify({ error: "rate_limited", retryAfter: rl.retryAfter }), { status: 429 });

  const url = new URL(req.url);
  const params: Record<string, string> = {} as any;
  url.searchParams.forEach((v, k) => { params[k] = v; });
  const parsed = contactsListQuerySchema.safeParse(params);
  if (!parsed.success) return new Response(JSON.stringify({ error: "validation_error", details: parsed.error.flatten() }), { status: 422 });
  const q = parsed.data;

  const supabase = getClientOrThrow(req);

  // Optional pipeline/stage filters: resolve matching contact IDs first
  let filteredContactIds: string[] | null = null;
  if (q.pipeline || q.stage) {
    let pipelineId: string | null = null;
    if (q.pipeline) {
      const { data: p } = await supabase
        .from('pipelines')
        .select('id')
        .eq('key', q.pipeline)
        .maybeSingle();
      pipelineId = p?.id ?? null;
      if (!pipelineId) {
        // No pipeline match → no results
        return ok({ items: [], limit: q.limit ?? 20, nextCursor: null }, req);
      }
    }

    let stageIds: string[] | null = null;
    if (q.stage) {
      // If pipeline known, resolve stage within it; else resolve all matching keys
      let stageQuery = supabase
        .from('pipeline_stages')
        .select('id, pipeline_id, key');
      stageQuery = stageQuery.eq('key', q.stage);
      if (pipelineId) stageQuery = stageQuery.eq('pipeline_id', pipelineId);
      const { data: stages } = await stageQuery;
      stageIds = (stages || []).map(s => s.id);
      if ((stageIds?.length ?? 0) === 0) {
        return ok({ items: [], limit: q.limit ?? 20, nextCursor: null }, req);
      }
    }

    // Fetch contact ids from state with resolved filters
    let stateSel = supabase
      .from('contact_pipeline_state')
      .select('contact_id, pipeline_id, stage_id');
    if (pipelineId) stateSel = stateSel.eq('pipeline_id', pipelineId);
    if (stageIds && stageIds.length > 0) stateSel = stateSel.in('stage_id', stageIds);
    const { data: states } = await stateSel;
    const ids = (states || []).map(s => s.contact_id).filter(Boolean);
    // If no states match, short-circuit
    if (ids.length === 0) {
      return ok({ items: [], limit: q.limit ?? 20, nextCursor: null }, req);
    }
    filteredContactIds = ids as string[];
  }

  let sel = supabase.from('contacts')
    .select('id, display_name, emails, phones, tags, warmth, warmth_band, last_interaction_at, created_at, updated_at')
    .is('deleted_at', null);
  if (filteredContactIds) sel = sel.in('id', filteredContactIds);

  if (q.q) {
    // Try text search, fallback to ILIKE on display_name
    sel = sel.textSearch?.('search_tsv' as any, q.q as any, { config: 'simple' } as any) || sel.ilike('display_name', `%${q.q}%`);
  }
  if (q.tag) sel = sel.contains('tags', [q.tag]);
  if (q.updated_since) sel = sel.gte('updated_at', q.updated_since);
  if (q.warmth_gte !== undefined) sel = sel.gte('warmth', q.warmth_gte);
  if (q.warmth_lte !== undefined) sel = sel.lte('warmth', q.warmth_lte);
  if (q.warmth_band) sel = sel.eq('warmth_band', q.warmth_band);
  if (q.has_email !== undefined && q.has_email) sel = sel.not('emails', 'eq', '{}');

  const limit = q.limit ?? 20;
  sel = sel.order(q.sort?.startsWith('warmth') ? 'warmth' : 'created_at', { ascending: q.sort?.endsWith('.asc') ?? false })
           .order('id', { ascending: false })
           .limit(limit);
  if (q.cursor) sel = sel.lt('created_at', q.cursor);

  const { data, error } = await sel;
  if (error) return new Response(JSON.stringify({ error: 'db_select_failed', details: error.message }), { status: 500 });
  const items = data ?? [];
  const nextCursor = items.length === limit ? items[items.length - 1]?.created_at : null;
  return ok({ items, limit, nextCursor }, req);
}

export async function POST(req: Request){
  const user = await getUser(req);
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });

  const rl = checkRateLimit(`u:${user.id}:POST:/v1/contacts`, 30, 60_000);
  if (!rl.allowed) return new Response(JSON.stringify({ error: "rate_limited", retryAfter: rl.retryAfter }), { status: 429 });

  let body: unknown;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: 'invalid_json' }), { status: 400 }); }
  const parsed = contactCreateSchema.safeParse(body);
  if (!parsed.success) return new Response(JSON.stringify({ error: 'validation_error', details: parsed.error.flatten() }), { status: 422 });

  const idempotency = req.headers.get('idempotency-key') || req.headers.get('Idempotency-Key') || undefined;
  const supabase = getClientOrThrow(req);

  // If Idempotency-Key provided, return existing contact if found
  if (idempotency) {
    const { data: existing } = await supabase.from('contacts')
      .select('id, display_name, created_at')
      .eq('metadata->>idempotency_key', idempotency)
      .limit(1)
      .maybeSingle();
    if (existing) return ok({ contact: existing, idempotent: true }, req);
  }

  const insert = { ...parsed.data } as any;
  if (idempotency) insert.metadata = { ...(insert.metadata ?? {}), idempotency_key: idempotency };

  const { data, error } = await supabase
    .from('contacts')
    .insert([insert])
    .select('id, display_name, created_at')
    .single();

  if (error) return new Response(JSON.stringify({ error: 'db_insert_failed', details: error.message }), { status: 500 });
  return created({ contact: data }, req);
}
