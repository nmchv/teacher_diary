-- =====================================================================
--  Миграция 3 из 3: активность в приложении (личный кабинет)
--
--    record_activity(device_id, label, days)  — принять суточные итоги с устройства
--    get_account_stats(days)                  — собрать статистику для кабинета
--    delete_account()                         — удалить аккаунт со всеми данными
--
--  Клиент копит итоги по дням локально и присылает абсолютные значения за день,
--  поэтому повторная отправка после обрыва связи ничего не задваивает.
-- =====================================================================

create function public.record_activity(p_device text, p_label text default '', p_days jsonb default '[]')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  d     jsonb;
  v_day date;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_device is null or length(p_device) not between 1 and 64 then
    raise exception 'invalid device' using errcode = '22023';
  end if;
  if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) > 120 then
    raise exception 'invalid days' using errcode = '22023';
  end if;

  insert into public.user_devices (user_id, device_id, label)
  values (v_uid, p_device, left(coalesce(p_label, ''), 120))
  on conflict (user_id, device_id) do update
    set last_seen = now(), label = case when excluded.label <> '' then excluded.label else public.user_devices.label end;

  for d in select * from jsonb_array_elements(p_days) loop
    continue when jsonb_typeof(d) <> 'object';
    v_day := private.td_date(d -> 'day');
    continue when v_day is null or v_day > current_date + 1 or v_day < current_date - 400;

    insert into public.activity_daily (user_id, day, device_id, sessions, active_seconds, views, first_seen_at, last_seen_at)
    values (v_uid, v_day, p_device,
            least(greatest(coalesce(private.td_int(d -> 'sessions'), 0), 0), 10000),
            least(greatest(coalesce(private.td_int(d -> 'seconds'), 0), 0), 86400),
            case when jsonb_typeof(d -> 'views') = 'object' then d -> 'views' else '{}' end,
            private.td_ts(d -> 'first'), private.td_ts(d -> 'last'))
    on conflict (user_id, day, device_id) do update set
      sessions       = greatest(public.activity_daily.sessions, excluded.sessions),
      active_seconds = greatest(public.activity_daily.active_seconds, excluded.active_seconds),
      views          = excluded.views,
      first_seen_at  = least(public.activity_daily.first_seen_at, excluded.first_seen_at),
      last_seen_at   = greatest(public.activity_daily.last_seen_at, excluded.last_seen_at);
  end loop;
end $$;

create function public.get_account_stats(p_days integer default 90)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_days  integer := least(greatest(coalesce(p_days, 90), 7), 365);
  v_from  date := current_date - (least(greatest(coalesce(p_days, 90), 7), 365) - 1);
  v_dates date[];
  v_streak integer := 0;
  v_best   integer := 0;
  v_run    integer := 0;
  v_prev   date;
  x date;
  v_created timestamptz;
  v_sync public.sync_state;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;

  select created_at into v_created from auth.users where id = v_uid;
  select * into v_sync from public.sync_state where user_id = v_uid;

  select coalesce(array_agg(day order by day), '{}') into v_dates
  from (select distinct day from public.activity_daily where user_id = v_uid and (sessions > 0 or active_seconds > 0)) t;

  -- лучшая серия дней подряд
  foreach x in array v_dates loop
    v_run := case when v_prev is not null and x = v_prev + 1 then v_run + 1 else 1 end;
    v_best := greatest(v_best, v_run);
    v_prev := x;
  end loop;
  -- текущая серия: заканчивается сегодня или вчера
  if v_prev is not null and v_prev >= current_date - 1 then v_streak := v_run; end if;

  return jsonb_build_object(
    'memberSince', v_created,
    'firstActiveDay', (select min(day) from public.activity_daily where user_id = v_uid),
    'lastActiveAt', (select max(last_seen_at) from public.activity_daily where user_id = v_uid),
    'activeDaysTotal', coalesce(array_length(v_dates, 1), 0),
    'activeDaysPeriod', (select count(distinct day) from public.activity_daily
                         where user_id = v_uid and day >= v_from and (sessions > 0 or active_seconds > 0)),
    'sessionsTotal', coalesce((select sum(sessions) from public.activity_daily where user_id = v_uid), 0),
    'sessionsPeriod', coalesce((select sum(sessions) from public.activity_daily where user_id = v_uid and day >= v_from), 0),
    'secondsTotal', coalesce((select sum(active_seconds) from public.activity_daily where user_id = v_uid), 0),
    'secondsPeriod', coalesce((select sum(active_seconds) from public.activity_daily where user_id = v_uid and day >= v_from), 0),
    'streakCurrent', v_streak,
    'streakBest', v_best,
    'periodDays', v_days,
    -- по дням за период; дни без активности не возвращаются, клиент заполняет их нулями
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'sessions', s, 'seconds', sec) order by day)
                       from (select day, sum(sessions) s, sum(active_seconds) sec from public.activity_daily
                             where user_id = v_uid and day >= v_from group by day) q), '[]'),
    -- любимые разделы
    'topViews', coalesce((select jsonb_agg(jsonb_build_object('view', k, 'count', c) order by c desc)
                          from (select k, sum(v::numeric)::bigint c
                                from public.activity_daily a, jsonb_each_text(a.views) kv(k, v)
                                where a.user_id = v_uid and a.day >= v_from and v ~ '^\d+$'
                                group by k order by 2 desc limit 8) w), '[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', device_id, 'label', label,
                                'firstSeen', first_seen, 'lastSeen', last_seen) order by last_seen desc)
                         from public.user_devices where user_id = v_uid), '[]'),
    -- что сейчас лежит в облаке
    'cloud', jsonb_build_object(
      'revision', coalesce(v_sync.revision, 0), 'syncedAt', v_sync.updated_at,
      'classes',  (select count(*) from public.classes  where user_id = v_uid and kind = 'class'),
      'clubs',    (select count(*) from public.classes  where user_id = v_uid and kind = 'club'),
      'students', (select count(*) from public.students where user_id = v_uid and status = 'active'),
      'lessons',  (select count(*) from public.lessons  where user_id = v_uid and not is_cancelled),
      'materials',(select count(*) from public.materials where user_id = v_uid),
      'filesBytes', coalesce((select sum(size_bytes) from public.materials where user_id = v_uid and not is_link), 0)
                  + coalesce((select sum(size_bytes) from public.work_documents where user_id = v_uid), 0))
  );
end $$;

-- Удаление аккаунта: данные уходят каскадом, файлы из Storage удаляет клиент до вызова
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  delete from auth.users where id = v_uid;
end $$;

revoke all on function public.record_activity(text, text, jsonb) from public, anon;
revoke all on function public.get_account_stats(integer)         from public, anon;
revoke all on function public.delete_account()                   from public, anon;
grant execute on function public.record_activity(text, text, jsonb) to authenticated;
grant execute on function public.get_account_stats(integer)         to authenticated;
grant execute on function public.delete_account()                   to authenticated;
