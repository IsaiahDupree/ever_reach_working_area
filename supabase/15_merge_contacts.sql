-- 15_merge_contacts.sql
-- Merge contacts for a user into a canonical contact

create or replace function public.merge_contacts(into_id uuid, from_ids uuid[])
returns void
language plpgsql
security definer
as $$
declare
  v_user uuid;
  v_emails text[] := '{}';
  v_phones text[] := '{}';
  v_tags text[] := '{}';
  v_notes text := null;
  f uuid;
begin
  -- Ensure target exists and belongs to caller
  select user_id into v_user from public.contacts where id = into_id;
  if v_user is null then
    raise exception 'into_id_not_found';
  end if;
  if v_user <> auth.uid() then
    raise exception 'forbidden';
  end if;

  -- Validate all from_ids belong to same user
  foreach f in array from_ids loop
    if f = into_id then continue; end if;
    if not exists (select 1 from public.contacts where id = f and user_id = v_user) then
      raise exception 'from_id_not_found_or_forbidden: %', f;
    end if;
  end loop;

  -- Aggregate unions across all contacts
  select
    public.array_union_distinct(c0.emails, coalesce((select array_agg(distinct e) from (
      select unnest(c.emails) as e from public.contacts c where c.id = any(from_ids)
    ) s), '{}')),
    public.array_union_distinct(c0.phones, coalesce((select array_agg(distinct p) from (
      select unnest(c.phones) as p from public.contacts c where c.id = any(from_ids)
    ) s), '{}')),
    public.array_union_distinct(c0.tags, coalesce((select array_agg(distinct t) from (
      select unnest(c.tags) as t from public.contacts c where c.id = any(from_ids)
    ) s), '{}'))
  into v_emails, v_phones, v_tags
  from public.contacts c0 where c0.id = into_id;

  -- Update canonical contact arrays
  update public.contacts set
    emails = v_emails,
    phones = v_phones,
    tags = v_tags,
    updated_at = now()
  where id = into_id;

  -- Re-link children
  update public.interactions set contact_id = into_id
    where user_id = v_user and contact_id = any(from_ids);
  update public.attachments set contact_id = into_id
    where user_id = v_user and contact_id = any(from_ids);

  -- Delete duplicates
  delete from public.contacts where id = any(from_ids) and id <> into_id;
end;
$$;

-- Grant execute to authenticated users
revoke all on function public.merge_contacts(uuid, uuid[]) from public;
grant execute on function public.merge_contacts(uuid, uuid[]) to authenticated;
