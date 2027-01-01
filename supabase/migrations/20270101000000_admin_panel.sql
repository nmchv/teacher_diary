-- =====================================================================
--  Управление из панели nmchv admin: блокировка дневника и общая статистика.
--  Применять после 20261231000000_vk_link.sql. Файл можно выполнять повторно.
--
--  Пока дневник заблокирован, сервер отклоняет запросы всех, кроме
--  супер-администратора (иначе он не смог бы снять блокировку).
-- =====================================================================

create table if not exists private.app_lock (
  one     boolean primary key default true check (one),  -- есть строка — заблокировано
  message text not null default '',
  at      timestamptz not null default now()
);

create or replace function public.get_app_lock() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('locked', true, 'message', message, 'at', at) from private.app_lock),
    jsonb_build_object('locked', false, 'message', '', 'at', null))
$$;

create or replace function public.admin_set_app_lock(p_locked boolean, p_message text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  if p_locked is null then raise exception 'invalid value' using errcode = '22023'; end if;
  if p_locked then
    insert into private.app_lock (one, message) values (true, left(coalesce(p_message, ''), 500))
    on conflict (one) do update set message = excluded.message;
  else
    delete from private.app_lock where one;
  end if;
  return public.get_app_lock();
end $$;

create or replace function public.app_is_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.app_lock) or public.am_i_super_admin()
$$;

-- Выполняется PostgREST перед каждым запросом к таблицам и функциям
create or replace function public.td_pre_request() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('request.path', true), '') = '/rpc/get_app_lock' then return; end if;
  if coalesce(auth.role(), '') = 'service_role' then return; end if;
  if not public.app_is_open() then
    raise sqlstate 'PT423' using message = 'Дневник временно закрыт администратором';
  end if;
end $$;

-- Файлы идут мимо PostgREST, поэтому отдельная ограничивающая политика
drop policy if exists "user-files: app lock" on storage.objects;
create policy "user-files: app lock" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'user-files' or public.app_is_open())
  with check (bucket_id <> 'user-files' or public.app_is_open());

-- Сводная статистика. Аккаунт супер-администратора не учитывается.
create or replace function public.admin_app_stats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 7), 365);
  v_from date;
  v_res  jsonb;
begin
  perform private.require_super_admin();
  v_from := current_date - (v_days - 1);

  with u as (
    select id, email, created_at from auth.users where not private.is_super(id)
  ), a as (
    select a.* from public.activity_daily a join u on u.id = a.user_id
    where a.sessions > 0 or a.active_seconds > 0
  ), ap as (
    select * from a where day >= v_from
  ), r as (
    select r.* from public.research_daily r join u on u.id = r.user_id where r.day >= v_from
  ), ev as (
    select r.user_id, r.day, kv.key k, kv.value::numeric n
    from r, jsonb_each_text(r.events) kv where kv.value ~ '^\d+$'
  )
  select jsonb_build_object(
    'days', v_days,
    'totals', jsonb_build_object(
      'users', (select count(*) from u),
      'newUsers', (select count(*) from u where created_at::date >= v_from),
      'activeToday', (select count(distinct user_id) from a where day = current_date),
      'active7', (select count(distinct user_id) from a where day > current_date - 7),
      'activePeriod', (select count(distinct user_id) from ap),
      'sessions', (select coalesce(sum(sessions), 0) from ap),
      'seconds', (select coalesce(sum(active_seconds), 0) from ap),
      'classes',  (select count(*) from public.classes  c join u on u.id = c.user_id),
      'students', (select count(*) from public.students s join u on u.id = s.user_id),
      'lessons',  (select count(*) from public.lessons  l join u on u.id = l.user_id)),
    'daily', (select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'users', (select count(distinct user_id) from ap where day = d::date),
        'sessions', (select coalesce(sum(sessions), 0) from ap where day = d::date),
        'seconds', (select coalesce(sum(active_seconds), 0) from ap where day = d::date),
        'registrations', (select count(*) from u where created_at::date = d::date)) order by d)
      from generate_series(v_from, current_date, interval '1 day') d),
    'views', coalesce((select jsonb_object_agg(k, n) from (
        select kv.key k, sum(kv.value::numeric) n from ap, jsonb_each_text(ap.views) kv
        where kv.value ~ '^\d+$' group by 1 order by 2 desc limit 12) x), '{}'),
    'viewSeconds', coalesce((select jsonb_object_agg(k, n) from (
        select substr(k, 10) k, sum(n) n from ev where k like 'view\_sec:%' group by 1 order by 2 desc limit 12) x), '{}'),
    'hours', coalesce((select jsonb_object_agg(k, n) from (
        select substr(k, 6) k, sum(n) n from ev where k like 'hour:%' group by 1) x), '{}'),
    'buttons', coalesce((select jsonb_object_agg(k, n) from (
        select substr(k, 7) k, sum(n) n from ev where k like 'click:%' group by 1 order by 2 desc limit 12) x), '{}'),
    'actions', coalesce((select jsonb_object_agg(k, n) from (
        select k, sum(n) n from ev where k <> 'sec' and k !~ '^(hour|view_sec|click):' group by 1 order by 2 desc limit 12) x), '{}'),
    -- значения: число пользователей
    'platforms', coalesce((select jsonb_object_agg(k, n) from (
        select platform k, count(distinct user_id) n from r where platform <> '' group by 1) x), '{}'),
    'screens', coalesce((select jsonb_object_agg(k, n) from (
        select screen k, count(distinct user_id) n from r where screen <> '' group by 1) x), '{}'),
    'modes', coalesce((select jsonb_object_agg(k, n) from (
        select mode k, count(distinct user_id) n from r where mode <> '' group by 1) x), '{}'),
    'themes', coalesce((select jsonb_object_agg(k, n) from (
        select theme k, count(distinct user_id) n from r where theme <> '' group by 1) x), '{}'),
    'versions', coalesce((select jsonb_object_agg(k, n) from (
        select app_version k, count(distinct user_id) n from r where app_version <> '' group by 1) x), '{}'),
    'users', coalesce((select jsonb_agg(jsonb_build_object(
        'id', u.id, 'email', u.email,
        'name', coalesce(nullif(s.teacher_name, ''), p.display_name, ''),
        'createdAt', u.created_at,
        'lastActiveAt', (select max(last_seen_at) from a where a.user_id = u.id),
        'activeDays', (select count(distinct day) from ap where ap.user_id = u.id),
        'sessions', (select coalesce(sum(sessions), 0) from ap where ap.user_id = u.id),
        'seconds', (select coalesce(sum(active_seconds), 0) from ap where ap.user_id = u.id),
        'classes',  (select count(*) from public.classes  c where c.user_id = u.id),
        'students', (select count(*) from public.students t where t.user_id = u.id),
        'lessons',  (select count(*) from public.lessons  l where l.user_id = u.id)))
      from u
      left join public.profiles p on p.id = u.id
      left join public.user_settings s on s.user_id = u.id), '[]')
  ) into v_res;
  return v_res;
end $$;

revoke all on function public.get_app_lock() from public;
grant execute on function public.get_app_lock() to anon, authenticated, service_role;
revoke all on function public.td_pre_request() from public;
grant execute on function public.td_pre_request() to anon, authenticated, service_role;
revoke all on function public.app_is_open() from public;
grant execute on function public.app_is_open() to anon, authenticated, service_role;
revoke all on function public.admin_set_app_lock(boolean, text) from public, anon;
grant execute on function public.admin_set_app_lock(boolean, text) to authenticated;
revoke all on function public.admin_app_stats(integer) from public, anon;
grant execute on function public.admin_app_stats(integer) to authenticated;

alter role authenticator set pgrst.db_pre_request = 'public.td_pre_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
