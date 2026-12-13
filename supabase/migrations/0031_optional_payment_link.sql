-- The tutor's payment link is optional: some tutors prefer cash.

alter table public.tutor_private alter column payment_url drop not null;

-- Approval no longer needs a payment link (a lesson type is still required).
create or replace function public.admin_set_tutor_status(p_tutor_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'invalid tutor status %', p_status using errcode = '22023';
  end if;
  if p_status = 'approved'
     and not exists (select 1 from public.lesson_types where tutor_id = p_tutor_id) then
    raise exception 'tutor has no lesson types' using errcode = '23514';
  end if;
  update public.tutors set status = p_status where id = p_tutor_id;
  if not found then
    raise exception 'tutor not found' using errcode = 'P0002';
  end if;
end;
$$;
