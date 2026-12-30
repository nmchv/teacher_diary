-- =====================================================================
--  Статистика использования для исследования (апробация, ВКР)
--
--    * Сбор включён по умолчанию; пользователь может отключить его в кабинете,
--      тогда накопленное для исследования удаляется.
--    * Только числа и названия кнопок из кода — без имён, оценок и текстов.
--    * Супер-администратор смотрит статистику по аккаунтам и выгружает
--      обезличенную таблицу.
--  Файл можно выполнять повторно.
-- =====================================================================

create table if not exists public.research_optout (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);

create table if not exists public.research_daily (
  user_id     uuid not null references auth.users(id) on delete cascade,
  day         date not null,
  device_id   text not null,
  platform    text not null default '',
  screen      text not null default '',
  mode        text not null default '',
  theme       text not null default '',
  app_version text not null default '',
  events      jsonb not null default '{}',
  primary key (user_id, day, device_id)
);

-- заходы (session) и заполнение отдельных уроков (lesson): в data только числа
create table if not exists public.research_items (
  user_id   uuid not null references auth.users(id) on delete cascade,
  kind      text not null check (kind in ('session', 'lesson')),
  key       text not null,
  device_id text not null,
  data      jsonb not null default '{}',
  primary key (user_id, kind, key, device_id)
);

alter table public.research_optout enable row level security;
alter table public.research_daily  enable row level security;
alter table public.research_items  enable row level security;
revoke all on public.research_optout, public.research_daily, public.research_items from anon, authenticated;

create or replace function private.research_numbers(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  -- только короткие латинские названия и целые числа: произвольный текст сюда не попадёт
  select coalesce(jsonb_object_agg(k, v::bigint), '{}')
  from (select k, v from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}' end) e(k, v)
        where k ~ '^[A-Za-z0-9_:.-]{1,60}$' and v ~ '^\d{1,15}$' limit 600) x
$$;

create or replace function public.get_research_consent() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not exists (select 1 from public.research_optout where user_id = auth.uid())
$$;

create or replace function public.set_research_consent(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_on then
    delete from public.research_optout where user_id = v_uid;
  else
    insert into public.research_optout (user_id) values (v_uid) on conflict do nothing;
    delete from public.research_daily where user_id = v_uid;
    delete from public.research_items where user_id = v_uid;
  end if;
  return coalesce(p_on, false);
end $$;

drop function if exists public.record_research(text, jsonb);
-- Клиент присылает итоги целиком, повторная отправка ничего не задваивает
create or replace function public.record_research(p_device text, p_days jsonb default '[]', p_items jsonb default '[]') returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d     jsonb;
  v_day date;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not public.get_research_consent() then return; end if;
  if p_device is null or length(p_device) not between 1 and 64 then
    raise exception 'invalid device' using errcode = '22023';
  end if;
  if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) > 120
     or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 600 then
    raise exception 'invalid data' using errcode = '22023';
  end if;

  for d in select * from jsonb_array_elements(p_days) loop
    continue when jsonb_typeof(d) <> 'object';
    v_day := private.td_date(d -> 'day');
    continue when v_day is null or v_day > current_date + 1 or v_day < current_date - 400;

    insert into public.research_daily as r
      (user_id, day, device_id, platform, screen, mode, theme, app_version, events)
    values (v_uid, v_day, p_device,
      left(coalesce(d ->> 'platform', ''), 16), left(coalesce(d ->> 'screen', ''), 16),
      left(coalesce(d ->> 'mode', ''), 16), left(coalesce(d ->> 'theme', ''), 32),
      left(coalesce(d ->> 'version', ''), 16), private.research_numbers(d -> 'events'))
    on conflict (user_id, day, device_id) do update set
      platform = excluded.platform, screen = excluded.screen, mode = excluded.mode,
      theme = excluded.theme, app_version = excluded.app_version,
      events = r.events || excluded.events;
  end loop;

  for d in select * from jsonb_array_elements(p_items) loop
    continue when jsonb_typeof(d) <> 'object' or coalesce(d ->> 'kind', '') not in ('session', 'lesson')
                  or length(coalesce(d ->> 'key', '')) not between 1 and 64;
    insert into public.research_items (user_id, kind, key, device_id, data)
    values (v_uid, d ->> 'kind', d ->> 'key', p_device, private.research_numbers(d -> 'data'))
    on conflict (user_id, kind, key, device_id) do update set data = excluded.data;
  end loop;
end $$;

-- Данные всех участников (p_user = null) или одного. Супер-администратор и отказавшиеся не входят.
create or replace function private.research_data(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (
    select u.id as user_id, u.created_at, row_number() over (order by u.created_at, u.id) n
    from auth.users u
    where not exists (select 1 from public.research_optout o where o.user_id = u.id)
      and not private.is_super(u.id)
  ), s as (
    select * from p where p_user is null or user_id = p_user
  ), keys as (
    select a.user_id, a.day, a.device_id from public.activity_daily a join s using (user_id)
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
revoke all on function private.research_numbers(jsonb) from public, anon, authenticated;

create or replace function public.admin_export_research() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return private.research_data(null);
end $$;

create or replace function public.admin_user_research(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return private.research_data(p_user)
    || jsonb_build_object('optedOut', exists (select 1 from public.research_optout where user_id = p_user));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.get_research_consent()', 'public.set_research_consent(boolean)',
    'public.record_research(text, jsonb, jsonb)', 'public.admin_export_research()',
    'public.admin_user_research(uuid)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
