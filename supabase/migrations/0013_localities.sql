-- Israeli localities (CBS) and tutor travel coverage. coverage_locality_ids is
-- computed by trigger; clients may not insert or update it.

create table public.localities (
  id integer primary key,
  name_he text not null,
  district text not null default '',
  population integer not null default 0,
  lat double precision not null,
  lng double precision not null
);

alter table public.localities enable row level security;

revoke all on public.localities from anon, authenticated;
grant select on public.localities to anon, authenticated;

create policy localities_select on public.localities
  for select to anon, authenticated
  using (true);

-- Haversine great-circle distance in km (WGS84 mean Earth radius).
create function public.distance_km(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
returns double precision
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select 6371.0088 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

revoke all on function public.distance_km(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;
grant execute on function public.distance_km(double precision, double precision, double precision, double precision)
  to anon, authenticated;

alter table public.tutors
  add column base_locality_id integer references public.localities (id),
  add column radius_km smallint check (radius_km is null or radius_km between 5 and 50),
  add column extra_locality_ids integer[] not null default '{}',
  add column excluded_locality_ids integer[] not null default '{}',
  add column at_home boolean not null default false,
  add column coverage_locality_ids integer[] not null default '{}',
  add constraint tutors_base_radius_pair check (
    (base_locality_id is null and radius_km is null)
    or (base_locality_id is not null and radius_km is not null)
  );

create index tutors_coverage_locality_ids_gin on public.tutors using gin (coverage_locality_ids);

create function public.tutors_coverage_compute()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base_lat double precision;
  base_lng double precision;
  bad_ids integer[];
begin
  if cardinality(new.extra_locality_ids) > 200 or cardinality(new.excluded_locality_ids) > 200 then
    raise exception 'locality list exceeds 200 ids' using errcode = '22023';
  end if;

  if new.base_locality_id is not null then
    select l.lat, l.lng into base_lat, base_lng
    from public.localities l
    where l.id = new.base_locality_id;
    if not found then
      raise exception 'unknown base locality %', new.base_locality_id using errcode = '22023';
    end if;
  end if;

  select array_agg(distinct x)
  into bad_ids
  from unnest(new.extra_locality_ids || new.excluded_locality_ids) as x
  where not exists (select 1 from public.localities l where l.id = x);
  if bad_ids is not null then
    raise exception 'unknown locality id(s) %', bad_ids using errcode = '22023';
  end if;

  if new.base_locality_id is null then
    new.coverage_locality_ids := coalesce(
      (
        select array_agg(distinct x order by x)
        from unnest(new.extra_locality_ids) as x
        where not (x = any (new.excluded_locality_ids))
      ),
      '{}'
    );
  else
    new.coverage_locality_ids := coalesce(
      (
        select array_agg(distinct x order by x)
        from (
          select l.id as x
          from public.localities l
          where public.distance_km(base_lat, base_lng, l.lat, l.lng) <= new.radius_km
          union
          select unnest(new.extra_locality_ids) as x
        ) ids
        where not (x = any (new.excluded_locality_ids))
      ),
      '{}'
    );
  end if;

  return new;
end;
$$;

revoke all on function public.tutors_coverage_compute() from public, anon, authenticated;

create trigger tutors_coverage_compute
  before insert or update of base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids
  on public.tutors
  for each row execute function public.tutors_coverage_compute();

grant select (
  base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids, at_home, coverage_locality_ids
) on public.tutors to anon, authenticated;
grant insert (
  base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids, at_home
) on public.tutors to authenticated;
grant update (
  base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids, at_home
) on public.tutors to authenticated;