-- 22_paywall_rollup.sql
-- Recompute paywall_insights_cache for windows: 30d, 90d

create or replace function public.recompute_paywall_insights()
returns integer
language plpgsql
security definer
as $$
declare
  v_now timestamptz := now();
  v_30d_start timestamptz := v_now - interval '30 days';
  v_90d_start timestamptz := v_now - interval '90 days';
  v_count int := 0;
begin
  -- We'll compute for both windows per user_id that has activity
  -- Collect candidate users from messages, interactions, contacts, persona_notes
  with users as (
    select user_id from public.messages
    union select user_id from public.interactions
    union select user_id from public.contacts
    union select user_id from public.persona_notes
  ),
  windows as (
    select '30d'::text as window, v_30d_start as start_time
    union all select '90d', v_90d_start
  ),
  metrics as (
    select u.user_id, w.window,
      -- contacts created
      (select count(*) from public.contacts c where c.user_id = u.user_id and c.created_at >= w.start_time) as contacts_created,
      -- drafted/accepted: messages persisted as assistant with composer_context present
      (select count(*) from public.messages m where m.user_id = u.user_id and m.role = 'assistant' and m.created_at >= w.start_time) as messages_drafted,
      (select count(*) from public.messages m where m.user_id = u.user_id and m.role = 'assistant' and m.created_at >= w.start_time and m.composer_context is not null) as drafts_accepted,
      -- sent
      (select count(*) from public.messages m where m.user_id = u.user_id and m.sent_at is not null and m.sent_at >= w.start_time) as messages_sent,
      -- replies
      (select count(*) from public.interactions i where i.user_id = u.user_id and i.created_at >= w.start_time and coalesce(i.metadata->>'direction','') = 'inbound') as replies,
      -- reply_rate
      null::numeric as reply_rate,
      -- time_saved
      null::numeric as time_saved_minutes,
      -- warmth delta (placeholder)
      null::numeric as warmth_avg_delta,
      -- reengaged contacts (interaction within window where contact.last_interaction_at before window)
      (select count(distinct i.contact_id) from public.interactions i join public.contacts c on c.id = i.contact_id and c.user_id = u.user_id where i.user_id = u.user_id and i.created_at >= w.start_time and (c.last_interaction_at is null or c.last_interaction_at < w.start_time)) as reengaged_contacts,
      -- voice minutes used
      (select coalesce(sum(p.duration_sec),0)::numeric / 60.0 from public.persona_notes p where p.user_id = u.user_id and p.type = 'voice' and p.created_at >= w.start_time) as voice_minutes_used,
      -- storage used mb (placeholder per window)
      null::numeric as storage_used_mb,
      -- compose runs used
      (select count(*) from public.messages m where m.user_id = u.user_id and m.created_at >= w.start_time and m.composer_context is not null) as compose_runs_used,
      -- integrations count (placeholder)
      null::int as integrations_count
    from users u cross join windows w
  ),
  with_rates as (
    select m.*, case when m.messages_sent > 0 then (replies::numeric / messages_sent::numeric) else null end as reply_rate_calc,
           (drafts_accepted * 6)::numeric as time_saved_calc
    from metrics m
  ),
  intents as (
    select r.user_id, w.window,
           json_agg(json_build_object('intent', coalesce(r.intent,'unknown'), 'count', count(*)) order by count(*) desc) filter (where count(*) > 0) as top_intents
    from public.prompt_first_raw r
    join (select '30d'::text as window, v_30d_start as start_time union all select '90d', v_90d_start) w on r.created_at >= w.start_time
    group by 1,2
  )
  insert into public.paywall_insights_cache as t (user_id, org_id, window, contacts_created, messages_drafted, drafts_accepted, messages_sent, reply_rate, time_saved_minutes, warmth_avg_delta, reengaged_contacts, voice_minutes_used, storage_used_mb, compose_runs_used, integrations_count, top_intents, updated_at)
  select m.user_id, null::uuid as org_id, m.window,
         m.contacts_created, m.messages_drafted, m.drafts_accepted, m.messages_sent,
         wr.reply_rate_calc, wr.time_saved_calc, m.warmth_avg_delta, m.reengaged_contacts, m.voice_minutes_used,
         m.storage_used_mb, m.compose_runs_used, m.integrations_count,
         coalesce(i.top_intents, '[]'::jsonb) as top_intents,
         v_now
  from with_rates wr
  join metrics m on m.user_id = wr.user_id and m.window = wr.window
  left join intents i on i.user_id = m.user_id and i.window = m.window
  on conflict (user_id, window) do update set
    contacts_created = excluded.contacts_created,
    messages_drafted = excluded.messages_drafted,
    drafts_accepted = excluded.drafts_accepted,
    messages_sent = excluded.messages_sent,
    reply_rate = excluded.reply_rate,
    time_saved_minutes = excluded.time_saved_minutes,
    warmth_avg_delta = excluded.warmth_avg_delta,
    reengaged_contacts = excluded.reengaged_contacts,
    voice_minutes_used = excluded.voice_minutes_used,
    storage_used_mb = excluded.storage_used_mb,
    compose_runs_used = excluded.compose_runs_used,
    integrations_count = excluded.integrations_count,
    top_intents = excluded.top_intents,
    updated_at = v_now;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.recompute_paywall_insights() to authenticated;
