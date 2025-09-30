-- 21_prompts_rollup.sql
-- Recompute trending cache for prompt-first telemetry

create or replace function public.recompute_prompt_trending()
returns integer
language plpgsql
security definer
as $$
declare
  v_now timestamptz := now();
  v_today_start timestamptz := v_now - interval '24 hours';
  v_week_start timestamptz := date_trunc('week', v_now);
  v_month_start timestamptz := date_trunc('month', v_now);
  v_count int := 0;
begin
  -- Clear existing cache
  delete from public.prompt_first_trending_cache where window in ('today','week','month');

  -- Helper to insert for a given window
  with win as (
    select 'today'::text as window, v_today_start as start_time
    union all select 'week', v_week_start
    union all select 'month', v_month_start
  ),
  stats as (
    select w.window, r.prompt_norm as prompt_key, coalesce(r.intent,'') as intent,
           count(*) filter (where coalesce(r.used,true)) as uses,
           count(*) as impressions
    from win w
    join public.prompt_first_raw r on r.created_at >= w.start_time
    group by 1,2,3
  ),
  reps as (
    select distinct on (r.prompt_norm) r.prompt_norm as prompt_key, r.prompt_raw as representative_text
    from public.prompt_first_raw r
    order by r.prompt_norm, r.created_at desc
  )
  insert into public.prompt_first_trending_cache (window, prompt_key, representative_text, intent, uses, impressions, ctr, score, updated_at, org_id)
  select s.window, s.prompt_key, coalesce(reps.representative_text, s.prompt_key) as representative_text, nullif(s.intent,''),
         s.uses, s.impressions,
         case when s.impressions > 0 then (s.uses::numeric / s.impressions::numeric) else null end as ctr,
         (s.impressions * 0.6 + s.uses * 0.4)::numeric as score,
         v_now as updated_at,
         null::uuid as org_id
  from stats s
  left join reps on reps.prompt_key = s.prompt_key;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.recompute_prompt_trending() to authenticated;
