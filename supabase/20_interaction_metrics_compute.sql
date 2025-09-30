-- 20_interaction_metrics_compute.sql
-- Function to recompute interaction_metrics across all users/contacts

create or replace function public.recompute_interaction_metrics()
returns integer
language sql
security definer
as $$
with ints as (
  select i.user_id, i.contact_id,
    count(*) filter (where i.created_at >= now() - interval '90 days') as interactions_90d,
    count(*) filter (
      where i.created_at >= now() - interval '90 days'
        and (
          i.kind in ('message','email','sms','dm')
          or coalesce(i.metadata->>'direction','') = 'outbound'
        )
    ) as messages_sent_90d,
    count(*) filter (
      where i.created_at >= now() - interval '90 days'
        and (
          i.kind = 'reply'
          or coalesce(i.metadata->>'direction','') = 'inbound'
          or coalesce((i.metadata->>'reply')::boolean,false) = true
        )
    ) as replies_90d
  from public.interactions i
  group by 1,2
),
chans as (
  select i.user_id, i.contact_id,
    count(distinct nullif(i.metadata->>'channel','')) filter (where i.created_at >= now() - interval '30 days') as active_channels_30d
  from public.interactions i
  group by 1,2
),
merged as (
  select coalesce(ints.user_id, chans.user_id) as user_id,
         coalesce(ints.contact_id, chans.contact_id) as contact_id,
         coalesce(ints.interactions_90d,0) as interactions_90d,
         coalesce(ints.messages_sent_90d,0) as messages_sent_90d,
         coalesce(ints.replies_90d,0) as replies_90d,
         coalesce(chans.active_channels_30d,0) as active_channels_30d
  from ints
  full join chans on ints.user_id = chans.user_id and ints.contact_id = chans.contact_id
)
insert into public.interaction_metrics (user_id, contact_id, interactions_90d, messages_sent_90d, replies_90d, active_channels_30d, last_computed_at)
select user_id, contact_id, interactions_90d, messages_sent_90d, replies_90d, active_channels_30d, now()
from merged
on conflict (user_id, contact_id) do update set
  interactions_90d = excluded.interactions_90d,
  messages_sent_90d = excluded.messages_sent_90d,
  replies_90d = excluded.replies_90d,
  active_channels_30d = excluded.active_channels_30d,
  last_computed_at = now();

select count(*) from public.interaction_metrics where last_computed_at > now() - interval '1 minute';
$$;

revoke all on function public.recompute_interaction_metrics() from public;
grant execute on function public.recompute_interaction_metrics() to authenticated;
