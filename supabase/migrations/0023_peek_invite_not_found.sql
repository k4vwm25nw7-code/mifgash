-- Unknown invite tokens return no rows instead of P0002 (avoids PostgREST 500).

create or replace function public.peek_family_invite(p_token text)
returns table (kind text, student_name text, inviter_name text, expires_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    select i.kind,
           coalesce(sp.name, i.new_student_name),
           coalesce(m.name, ''),
           i.expires_at,
           case when i.used_at is not null then 'used'
                when i.expires_at <= now() then 'expired'
                else 'open' end
    from public.family_invites i
    left join public.student_profiles sp on sp.id = i.student_profile_id
    left join public.family_members m on m.user_id = i.created_by and m.family_id = i.family_id
    where i.token_hash = extensions.digest(coalesce(p_token, ''), 'sha256');
end;
$$;

revoke all on function public.peek_family_invite(text) from public, anon;
grant execute on function public.peek_family_invite(text) to authenticated;