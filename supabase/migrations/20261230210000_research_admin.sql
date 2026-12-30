-- =====================================================================
--  Статистика апробации: сбор включён у всех, выключает только супер-администратор
--  (для всех сразу или для отдельного аккаунта). Уже собранное при этом остаётся.
--  Применять после 20261230000000_research.sql. Файл можно выполнять повторно.
--  research_optout — аккаунты, у которых сбор выключен; прежние отказы сохраняются.
-- =====================================================================

create table if not exists private.research_off (
  one boolean primary key default true check (one),  -- есть строка — сбор выключен у всех
  at  timestamptz not null default now()
);

drop function if exists public.set_research_consent(boolean);

create or replace function public.get_research_consent() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and not exists (select 1 from private.research_off)
    and not exists (select 1 from public.research_optout where user_id = auth.uid())
$$;

-- p_user = null — общий выключатель
create or replace function public.admin_set_research(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  if p_on is null then raise exception 'invalid value' using errcode = '22023'; end if;
  if p_user is null then
    if p_on then delete from private.research_off where one;
    else insert into private.research_off default values on conflict do nothing; end if;
  elsif p_on then delete from public.research_optout where user_id = p_user;
  else insert into public.research_optout (user_id) values (p_user) on conflict do nothing;
  end if;
end $$;

create or replace function public.admin_research_status() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return not exists (select 1 from private.research_off);
end $$;

-- Выключенные аккаунты остаются в выгрузке с данными до дня выключения
create or replace function private.research_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (
    select u.id as user_id, u.created_at, row_number() over (order by u.created_at, u.id) n,
      least((select o.at from public.research_optout o where o.user_id = u.id),
            (select g.at from private.research_off g))::date as until
    from auth.users u
    where not private.is_super(u.id)
  ), s as (
    select * from p where p_user is null or user_id = p_user
  ), keys as (
    select a.user_id, a.day, a.device_id from public.activity_daily a join s using (user_id)
    where s.until is null or a.day <= s.until
    union
    select r.user_id, r.day, r.device_id from public.research_daily r join s using (user_id)
  )
  select jsonb_build_object(
    'participants', coalesce((select jsonb_agg(jsonb_build_object(
        'participant', s.n, 'registered', s.created_at::date,
        'classes',  (select count(*) from public.classes  c where c.user_id = s.user_id),
        'students', (select count(*) from public.students t where t.user_id = s.user_id),
        'lessons',  (select count(*) from public.lessons  l where l.user_id = s.user_id)
      ) order by s.n) from s), '[]'),
    'days', coalesce((select jsonb_agg(jsonb_build_object(
        'participant', s.n, 'day', k.day, 'device', k.device,
        'platform', coalesce(r.platform, ''), 'screen', coalesce(r.screen, ''), 'mode', coalesce(r.mode, ''),
        'theme', coalesce(r.theme, ''), 'version', coalesce(r.app_version, ''),
        'sessions', coalesce(a.sessions, 0), 'seconds', coalesce(a.active_seconds, 0),
        'views', coalesce(a.views, '{}'), 'events', coalesce(r.events, '{}')
      ) order by s.n, k.day, k.device)
      from (select *, dense_rank() over (partition by user_id order by device_id) device from keys) k
      join s using (user_id)
      left join public.activity_daily a using (user_id, day, device_id)
      left join public.research_daily r using (user_id, day, device_id)), '[]'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'participant', s.n, 'kind', i.kind, 'key', i.key, 'data', i.data) order by s.n, i.kind, i.key)
      from public.research_items i join s using (user_id)), '[]'))
$$;
revoke all on function private.research_data(uuid) from public, anon, authenticated;

create or replace function public.admin_user_research(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return private.research_data(p_user)
    || jsonb_build_object('off', exists (select 1 from public.research_optout where user_id = p_user));
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.admin_set_research(uuid, boolean)', 'public.admin_research_status()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
