-- Optional punch counter on a regular student. The tutor steps it by hand.
-- Opening a card sets the remaining meetings to the size; renew puts them
-- back; nothing in attendance, bookings or lesson marks changes the columns.
-- Payment stays outside the app. Existing tutor_students policies and grants
-- are unchanged: the new columns are readable with the table select, and
-- writes go only through set_student_punch.

alter table public.tutor_students
  add column punch_size integer,
  add column punch_remaining integer,
  add constraint tutor_students_punch_check check (
    (punch_size is null and punch_remaining is null)
    or (
      punch_size is not null
      and punch_remaining is not null
      and punch_size between 1 and 999
      and punch_remaining between 0 and punch_size
    )
  );

-- Lock order: the tutor row (lock_own_tutor), then this student row.
-- p_op: open (p_size 1..999, remaining starts full), up, down, renew, close.
-- up, down, renew and close require p_size null so a step cannot resize the card.
create function public.set_student_punch(p_student uuid, p_op text, p_size integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.lock_own_tutor();
  v_size integer;
  v_remaining integer;
begin
  if p_student is null or p_op is null or p_op not in ('open', 'up', 'down', 'renew', 'close') then
    raise exception 'invalid punch' using errcode = '22023';
  end if;

  select st.punch_size, st.punch_remaining into v_size, v_remaining
  from public.tutor_students st
  where st.id = p_student and st.tutor_id = v_uid
  for update;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  if p_op = 'close' then
    if p_size is not null then
      raise exception 'invalid punch' using errcode = '22023';
    end if;
    update public.tutor_students
      set punch_size = null, punch_remaining = null
      where id = p_student and tutor_id = v_uid;
    return;
  end if;

  if p_op = 'open' then
    if p_size is null or p_size < 1 or p_size > 999 then
      raise exception 'invalid punch' using errcode = '22023';
    end if;
    if v_size is not null then
      raise exception 'punch exists' using errcode = '22023';
    end if;
    update public.tutor_students
      set punch_size = p_size, punch_remaining = p_size
      where id = p_student and tutor_id = v_uid;
    return;
  end if;

  if p_size is not null then
    raise exception 'invalid punch' using errcode = '22023';
  end if;
  if v_size is null or v_remaining is null then
    raise exception 'no punch' using errcode = '22023';
  end if;

  if p_op = 'renew' then
    update public.tutor_students
      set punch_remaining = v_size
      where id = p_student and tutor_id = v_uid;
    return;
  end if;

  if p_op = 'up' then
    if v_remaining >= v_size then
      raise exception 'punch full' using errcode = '22023';
    end if;
    update public.tutor_students
      set punch_remaining = v_remaining + 1
      where id = p_student and tutor_id = v_uid;
    return;
  end if;

  if v_remaining <= 0 then
    raise exception 'punch empty' using errcode = '22023';
  end if;
  update public.tutor_students
    set punch_remaining = v_remaining - 1
    where id = p_student and tutor_id = v_uid;
end;
$$;

revoke all on function public.set_student_punch(uuid, text, integer) from public, anon;
grant execute on function public.set_student_punch(uuid, text, integer) to authenticated;

notify pgrst, 'reload schema';
