-- =====================================================================
--  Общая статистика для панели nmchv admin.
--  Применять после 20261231000000_vk_link.sql. Файл можно выполнять повторно.
-- =====================================================================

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

revoke all on function public.admin_app_stats(integer) from public, anon;
grant execute on function public.admin_app_stats(integer) to authenticated;
notify pgrst, 'reload schema';
