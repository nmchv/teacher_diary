-- =====================================================================
--  Данные для исследования (ВКР): только по согласию пользователя
--
--    * Без согласия ничего не принимается; отказ удаляет всё накопленное.
--    * Хранятся только счётчики действий и сведения о приложении —
--      ни имён учеников, ни оценок, ни текстов.
--    * В выгрузке вместо почты и имени — номер участника.
-- =====================================================================

create table public.research_consent (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  version    integer not null default 1,
  granted_at timestamptz not null default now()
);

create table public.research_daily (
  user_id     uuid not null references public.research_consent(user_id) on delete cascade,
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

alter table public.research_consent enable row level security;
alter table public.research_daily   enable row level security;
revoke all on public.research_consent, public.research_daily from anon, authenticated;

create function public.get_research_consent() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.research_consent where user_id = auth.uid())
$$;

create function public.set_research_consent(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_on then
    insert into public.research_consent (user_id) values (v_uid) on conflict do nothing;
  else
    delete from public.research_consent where user_id = v_uid;
  end if;
  return coalesce(p_on, false);
end $$;

-- Клиент присылает итоги за день целиком, повторная отправка ничего не задваивает
create function public.record_research(p_device text, p_days jsonb default '[]') returns void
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
  if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) > 120 then
    raise exception 'invalid days' using errcode = '22023';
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
      left(coalesce(d ->> 'version', ''), 16),
      -- только короткие латинские названия и числа: произвольный текст сюда не попадёт
      coalesce((select jsonb_object_agg(k, v::integer)
                from jsonb_each_text(case when jsonb_typeof(d -> 'events') = 'object' then d -> 'events' else '{}' end) e(k, v)
                where k ~ '^[a-z_]{1,40}$' and v ~ '^\d{1,6}$'), '{}'))
    on conflict (user_id, day, device_id) do update set
      platform = excluded.platform, screen = excluded.screen, mode = excluded.mode,
      theme = excluded.theme, app_version = excluded.app_version,
      events = r.events || excluded.events;
  end loop;
end $$;

-- Обезличенная выгрузка для супер-администратора: только участники и только со дня согласия
create function public.admin_export_research() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return (
    with p as (
      select user_id, granted_at, row_number() over (order by granted_at, user_id) n
      from public.research_consent
    ), keys as (
      select a.user_id, a.day, a.device_id from public.activity_daily a join p using (user_id) where a.day >= p.granted_at::date
      union
      select r.user_id, r.day, r.device_id from public.research_daily r join p using (user_id) where r.day >= p.granted_at::date
    )
    select jsonb_build_object(
      'participants', coalesce((select jsonb_agg(jsonb_build_object(
          'participant', p.n, 'since', p.granted_at::date,
          'registered', (select u.created_at::date from auth.users u where u.id = p.user_id),
          'classes',  (select count(*) from public.classes  c where c.user_id = p.user_id),
          'students', (select count(*) from public.students s where s.user_id = p.user_id),
          'lessons',  (select count(*) from public.lessons  l where l.user_id = p.user_id)
        ) order by p.n) from p), '[]'),
      'days', coalesce((select jsonb_agg(jsonb_build_object(
          'participant', p.n, 'day', k.day, 'device', k.device,
          'platform', coalesce(r.platform, ''), 'screen', coalesce(r.screen, ''), 'mode', coalesce(r.mode, ''),
          'theme', coalesce(r.theme, ''), 'version', coalesce(r.app_version, ''),
          'sessions', coalesce(a.sessions, 0), 'seconds', coalesce(a.active_seconds, 0),
          'views', coalesce(a.views, '{}'), 'events', coalesce(r.events, '{}')
        ) order by p.n, k.day, k.device)
        from (select *, dense_rank() over (partition by user_id order by device_id) device from keys) k
        join p using (user_id)
        left join public.activity_daily a using (user_id, day, device_id)
        left join public.research_daily r using (user_id, day, device_id)), '[]'))
  );
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.get_research_consent()', 'public.set_research_consent(boolean)',
    'public.record_research(text, jsonb)', 'public.admin_export_research()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
