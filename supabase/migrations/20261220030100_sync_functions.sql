-- =====================================================================
--  Миграция 2 из 3: синхронизация данных приложения с облаком.
--
--    import_backup(payload, base_revision, force, device)  — заменить данные пользователя
--    export_backup()                                       — отдать их обратно
--    get_sync_status()                                     — узнать текущую ревизию
--    delete_cloud_data()                                   — стереть облачные данные
--
--  payload — это файл резервной копии приложения: {app, version, D, extras}.
--  Функции выполняются от имени владельца (security definer) и всегда работают
--  только с auth.uid(), поэтому один пользователь не может тронуть чужое.
--
--  Защита от потери данных: если с другого устройства уже отправлена более новая
--  версия (revision не совпадает с base_revision), импорт возвращает
--  {"ok": false, "conflict": true} и ничего не меняет; решает пользователь.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Вспомогательные функции (схема private, наружу через API не видны)
-- ---------------------------------------------------------------------
create function private.td_id(p_user uuid, p_kind text, p_cid text) returns uuid
language sql immutable parallel safe as $$
  select md5(p_user::text || ':' || p_kind || ':' || p_cid)::uuid
$$;

create function private.td_txt(j jsonb) returns text
language sql immutable parallel safe as $$
  select case jsonb_typeof(j) when 'string' then j #>> '{}' when 'number' then j #>> '{}'
                              when 'boolean' then j #>> '{}' else null end
$$;

create function private.td_cid(e jsonb) returns text
language sql immutable parallel safe as $$
  select nullif(private.td_txt(e -> 'id'), '')
$$;

create function private.td_arr(j jsonb) returns jsonb
language sql immutable parallel safe as $$
  select case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end
$$;

create function private.td_obj(j jsonb) returns jsonb
language sql immutable parallel safe as $$
  select case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end
$$;

-- элементы-объекты массива в исходном порядке
create function private.td_objs(j jsonb) returns table (e jsonb, ord integer)
language sql immutable parallel safe as $$
  select t.e, t.ord::integer
  from jsonb_array_elements(private.td_arr(j)) with ordinality t(e, ord)
  where jsonb_typeof(t.e) = 'object'
$$;

create function private.td_bool(j jsonb, p_default boolean default false) returns boolean
language sql immutable parallel safe as $$
  select case when jsonb_typeof(j) = 'boolean' then (j #>> '{}')::boolean else p_default end
$$;

-- число; мусор и слишком большие значения превращаются в NULL, а не в ошибку
create function private.td_num(j jsonb) returns numeric
language plpgsql immutable parallel safe as $$
declare v text := private.td_txt(j); n numeric;
begin
  if v is null or v !~ '^\s*-?\d+(\.\d+)?\s*$' then return null; end if;
  n := trim(v)::numeric;
  if abs(n) >= 1000000 then return null; end if;
  return n;
exception when others then return null;
end $$;

-- неотрицательное число или NULL (greatest(NULL, 0) в PostgreSQL даёт 0, поэтому отдельная функция)
create function private.td_nn(j jsonb) returns numeric
language sql immutable parallel safe as $$
  select case when private.td_num(j) is null then null else greatest(private.td_num(j), 0) end
$$;

create function private.td_int(j jsonb) returns integer
language sql immutable parallel safe as $$
  select round(private.td_num(j))::integer
$$;

create function private.td_date(j jsonb) returns date
language plpgsql immutable parallel safe as $$
declare v text := private.td_txt(j);
begin
  if v is null or v !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  return left(v, 10)::date;
exception when others then return null;
end $$;

create function private.td_time(j jsonb) returns time
language plpgsql immutable parallel safe as $$
declare v text := private.td_txt(j);
begin
  if v is null or v !~ '^\d{1,2}:\d{2}(:\d{2})?$' then return null; end if;
  return v::time;
exception when others then return null;
end $$;

create function private.td_ts(j jsonb) returns timestamptz
language plpgsql immutable parallel safe as $$
declare v text := private.td_txt(j);
begin
  if v is null or v !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  return v::timestamptz;
exception when others then return null;
end $$;

create function private.td_textarr(j jsonb) returns text[]
language sql immutable parallel safe as $$
  select coalesce(array_agg(private.td_txt(x)) filter (where private.td_txt(x) is not null), '{}')
  from jsonb_array_elements(private.td_arr(j)) x
$$;

create function private.td_smallarr(j jsonb) returns smallint[]
language sql immutable parallel safe as $$
  select coalesce(array_agg(private.td_int(x)::smallint) filter (where private.td_int(x) is not null), '{}')
  from jsonb_array_elements(private.td_arr(j)) x
$$;

-- шесть чисел «уроков в день» Пн..Сб
create function private.td_pattern(j jsonb) returns smallint[]
language sql immutable parallel safe as $$
  select array_agg(coalesce(private.td_int(private.td_arr(j) -> i), 0)::smallint order by i)
  from generate_series(0, 5) i
$$;

-- {k: v} если keep, иначе {} — чтобы необязательные ключи не появлялись в данных приложения
create function private.td_kv(k text, v jsonb, keep boolean) returns jsonb
language sql immutable parallel safe as $$
  select case when coalesce(keep, false) then jsonb_build_object(k, v) else '{}'::jsonb end
$$;

create function private.td_hhmm(t time) returns text
language sql immutable parallel safe as $$ select to_char(t, 'HH24:MI') $$;

create function private.td_ymd(d date) returns text
language sql immutable parallel safe as $$ select to_char(d, 'YYYY-MM-DD') $$;

-- Удаляет все данные дневника пользователя (но не профиль, ревизию и активность)
create function private.td_wipe(p_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lessons           where user_id = p_uid;
  delete from public.classes           where user_id = p_uid;   -- каскадом: слоты, рассадка, КТП по классам, формальное расписание
  delete from public.students          where user_id = p_uid;   -- каскадом: профили репетитора, оплаты, оценки
  delete from public.materials         where user_id = p_uid;
  delete from public.work_documents    where user_id = p_uid;
  delete from public.lesson_templates  where user_id = p_uid;
  delete from public.plan_topics       where user_id = p_uid;
  delete from public.colleagues        where user_id = p_uid;
  delete from public.announcements     where user_id = p_uid;
  delete from public.schedule_blocks   where user_id = p_uid;
  delete from public.meetings          where user_id = p_uid;
  delete from public.work_tasks        where user_id = p_uid;
  delete from public.tutor_payments    where user_id = p_uid;
  delete from public.quarters          where user_id = p_uid;
  delete from public.bell_schedule     where user_id = p_uid;
  delete from public.custom_field_defs where user_id = p_uid;
  delete from public.formal_schedule   where user_id = p_uid;
  delete from public.user_settings     where user_id = p_uid;
end $$;

-- ---------------------------------------------------------------------
-- Состояние синхронизации
-- ---------------------------------------------------------------------
create function public.get_sync_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); s public.sync_state;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into s from public.sync_state where user_id = v_uid;
  return jsonb_build_object('revision', coalesce(s.revision, 0), 'updatedAt', s.updated_at, 'deviceId', s.device_id);
end $$;

-- ---------------------------------------------------------------------
-- Импорт: файл резервной копии -> таблицы
-- ---------------------------------------------------------------------
create function public.import_backup(
  p_payload jsonb, p_base_revision bigint default null, p_force boolean default false, p_device text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_rev  bigint;
  v_d    jsonb;
  v_s    jsonb;
  v_x    jsonb;
  v_t    jsonb;
  v_wp   jsonb;
  v_n    integer;
  v_cnt  jsonb := '{}'::jsonb;
  v_skip jsonb := '{}'::jsonb;
  v_known_top text[] := array['version','classes','students','lessons','materials','scheduleBlocks',
    'lessonTemplates','announcements','meetings','workTasks','colleagues','documents','planKtp',
    'planStatus','planEntries','planCalendar','tutorPayments','settings'];
  v_known_set text[] := array['teacherName','schoolName','academicYear','timezone','weatherCity','weatherPlace',
    'colorMode','theme','accentColor','fontFamily','radius','sidebarStyle','season','seasonEffects',
    'particleDensity','bgDecorations','tutorMode','showSaturday','pointsThreshold','gradeScale',
    'gradeCommentTemplates','libraryGradeLevels','lastBackupAt','backupReminder','tutor','homeWidgets',
    'tutorHomeWidgets','presentLayout','presentLayoutClub','assistant','planSettings','quarters',
    'lessonTimes','formalSchedule','fields'];
  v_ent text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload -> 'D') is distinct from 'object' then
    raise exception 'invalid payload' using errcode = '22023';
  end if;

  v_d := p_payload -> 'D';
  v_s := private.td_obj(v_d -> 'settings');
  v_x := private.td_obj(p_payload -> 'extras');
  v_t := private.td_obj(v_s -> 'tutor');
  v_wp := private.td_obj(v_s -> 'weatherPlace');

  -- ревизия: блокируем строку, чтобы два устройства не писали одновременно
  insert into public.sync_state (user_id) values (v_uid) on conflict do nothing;
  select revision into v_rev from public.sync_state where user_id = v_uid for update;
  if not p_force and p_base_revision is not null and p_base_revision <> v_rev then
    return jsonb_build_object('ok', false, 'conflict', true, 'revision', v_rev);
  end if;

  perform private.td_wipe(v_uid);

  -- ---- настройки ----
  insert into public.user_settings (user_id) values (v_uid);
  update public.user_settings set
    teacher_name     = coalesce(private.td_txt(v_s -> 'teacherName'), teacher_name),
    school_name      = coalesce(private.td_txt(v_s -> 'schoolName'), school_name),
    academic_year    = coalesce(private.td_txt(v_s -> 'academicYear'), academic_year),
    timezone         = coalesce(private.td_txt(v_s -> 'timezone'), timezone),
    weather_city     = coalesce(private.td_txt(v_s -> 'weatherCity'), private.td_txt(v_wp -> 'name'), weather_city),
    weather_lat      = private.td_num(v_wp -> 'lat'),
    weather_lon      = private.td_num(v_wp -> 'lon'),
    weather_region   = coalesce(private.td_txt(v_wp -> 'region'), ''),
    color_mode       = private.td_txt(v_s -> 'colorMode'),
    theme            = coalesce(private.td_txt(v_s -> 'theme'), theme),
    accent_color     = coalesce(private.td_txt(v_s -> 'accentColor'), accent_color),
    font_family      = coalesce(private.td_txt(v_s -> 'fontFamily'), font_family),
    corner_radius    = coalesce(private.td_int(v_s -> 'radius'), corner_radius),
    sidebar_style    = coalesce(private.td_txt(v_s -> 'sidebarStyle'), sidebar_style),
    season           = coalesce(private.td_txt(v_s -> 'season'), season),
    season_effects   = private.td_bool(v_s -> 'seasonEffects', season_effects),
    particle_density = coalesce(private.td_txt(v_s -> 'particleDensity'), particle_density),
    bg_decorations   = private.td_bool(v_s -> 'bgDecorations', bg_decorations),
    tutor_mode       = private.td_bool(v_s -> 'tutorMode', false),
    show_saturday    = private.td_bool(v_s -> 'showSaturday', show_saturday),
    points_threshold = coalesce(private.td_int(v_s -> 'pointsThreshold'), points_threshold),
    grade_scale      = case when jsonb_typeof(v_s -> 'gradeScale') = 'array' then private.td_textarr(v_s -> 'gradeScale') else grade_scale end,
    grade_comment_templates = case when jsonb_typeof(v_s -> 'gradeCommentTemplates') = 'array' then private.td_textarr(v_s -> 'gradeCommentTemplates') else grade_comment_templates end,
    library_grade_levels = case when jsonb_typeof(v_s -> 'libraryGradeLevels') = 'array' then private.td_textarr(v_s -> 'libraryGradeLevels') else library_grade_levels end,
    last_backup_at           = private.td_date(v_s -> 'lastBackupAt'),
    backup_reminder_shown_at = private.td_date(v_s #> '{backupReminder,lastShown}'),
    tour_seen        = private.td_bool(v_x -> 'tourSeen', false),
    tutor_work_start = coalesce(private.td_time(v_t -> 'workStart'), tutor_work_start),
    tutor_work_end   = coalesce(private.td_time(v_t -> 'workEnd'), tutor_work_end),
    tutor_days       = case when jsonb_typeof(v_t -> 'days') = 'array' then private.td_smallarr(v_t -> 'days') else tutor_days end,
    tutor_default_duration = coalesce(nullif(private.td_int(v_t -> 'duration'), 0), tutor_default_duration),
    tutor_default_price    = coalesce(private.td_nn(v_t -> 'price'), tutor_default_price),
    tutor_slot_step  = coalesce(nullif(private.td_int(v_t -> 'step'), 0), tutor_slot_step),
    home_widgets        = case when jsonb_typeof(v_s -> 'homeWidgets') = 'array' then v_s -> 'homeWidgets' else home_widgets end,
    tutor_home_widgets  = case when jsonb_typeof(v_s -> 'tutorHomeWidgets') = 'array' then v_s -> 'tutorHomeWidgets' else tutor_home_widgets end,
    present_layout      = case when jsonb_typeof(v_s -> 'presentLayout') = 'object' then v_s -> 'presentLayout' else present_layout end,
    present_layout_club = case when jsonb_typeof(v_s -> 'presentLayoutClub') = 'object' then v_s -> 'presentLayoutClub' else present_layout_club end,
    assistant           = case when jsonb_typeof(v_s -> 'assistant') = 'object' then v_s -> 'assistant' else assistant end,
    plan_settings       = case when jsonb_typeof(v_s -> 'planSettings') = 'object' then v_s -> 'planSettings' else plan_settings end,
    print_prefs         = private.td_obj(v_x -> 'printPrefs'),
    extra  = coalesce((select jsonb_object_agg(k, v) from jsonb_each(v_s) kv(k, v) where k <> all (v_known_set)), '{}'),
    legacy = coalesce((select jsonb_object_agg(k, v) from jsonb_each(v_d) kv(k, v) where k <> all (v_known_top)), '{}')
  where user_id = v_uid;

  -- ---- четверти, звонки, описания полей ----
  insert into public.quarters (id, user_id, client_id, name, start_date, end_date, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'quarters', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'name'), ''), private.td_date(e -> 'startDate'), private.td_date(e -> 'endDate'), ord
  from (select private.td_cid(q.e) cid, q.e, q.ord from private.td_objs(v_s -> 'quarters') q) s
  where cid is not null order by cid, ord;

  if jsonb_typeof(v_s -> 'lessonTimes') = 'array' then
    insert into public.bell_schedule (user_id, lesson_number, start_time, end_time)
    select distinct on (n) v_uid, n, st, en
    from (select private.td_int(b.e -> 'n') n, private.td_time(b.e -> 'start') st, private.td_time(b.e -> 'end') en
          from private.td_objs(v_s -> 'lessonTimes') b) s
    where n > 0 and st is not null and en is not null order by n;
  else
    perform private.seed_bells(v_uid);
  end if;

  foreach v_ent in array array['student','class','lesson','colleague'] loop
    if jsonb_typeof(v_s #> array['fields', v_ent]) = 'array' then
      insert into public.custom_field_defs (user_id, entity_type, key, label, field_type, options, is_system, visible, sort_order)
      select distinct on (k) v_uid, v_ent, k, coalesce(private.td_txt(e -> 'label'), k),
             case when ft in ('text','longtext','number','date','boolean','select','colleagueLink') then ft else 'text' end,
             case when ft = 'select' then private.td_textarr(e -> 'options') end,
             private.td_bool(e -> 'system', false), private.td_bool(e -> 'visible', true), ord
      from (select nullif(private.td_txt(f.e -> 'key'), '') k, coalesce(private.td_txt(f.e -> 'type'), 'text') ft, f.e, f.ord
            from private.td_objs(v_s #> array['fields', v_ent]) f) s
      where k is not null order by k, ord;
    else
      perform private.seed_field_defs(v_uid, v_ent);
    end if;
  end loop;

  -- ---- коллеги ----
  insert into public.colleagues (id, user_id, client_id, last_name, first_name, middle_name, custom_fields, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'colleagues', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'lastName'), ''), coalesce(private.td_txt(e -> 'firstName'), ''),
         coalesce(private.td_txt(e -> 'middleName'), ''), private.td_obj(e -> 'customFields'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'colleagues') c) s
  where cid is not null order by cid, ord;

  -- ---- классы и кружки ----
  insert into public.classes (id, user_id, client_id, kind, name, grade_number, grade_letter, subject, academic_year, custom_fields, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'classes', cid), v_uid, cid,
         case when private.td_txt(e -> 'type') = 'club' then 'club' else 'class' end,
         coalesce(private.td_txt(e -> 'name'), ''), private.td_int(e -> 'gradeNumber'),
         coalesce(private.td_txt(e -> 'gradeLetter'), ''), coalesce(private.td_txt(e -> 'subject'), ''),
         coalesce(private.td_txt(e -> 'academicYear'), ''), private.td_obj(e -> 'customFields'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'classes') c) s
  where cid is not null order by cid, ord;

  update public.classes c set parent_club_id = p.id
  from (select private.td_cid(x.e) cid, private.td_txt(x.e -> 'parentClubId') pcid from private.td_objs(v_d -> 'classes') x) s
  join public.classes p on p.user_id = v_uid and p.client_id = s.pcid and p.kind = 'club'
  where c.user_id = v_uid and c.client_id = s.cid and s.pcid is not null and s.pcid <> s.cid;

  insert into public.class_slots (class_id, day_of_week, period, start_time, end_time, sort_order)
  select c.id, d, p, st, en, sl.ord
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'classes') x) s
  cross join lateral private.td_objs(s.e -> 'recurringSlots') sl
  cross join lateral (select private.td_int(sl.e -> 'day') d, nullif(private.td_int(sl.e -> 'period'), 0) p,
                             private.td_time(sl.e -> 'startTime') st, private.td_time(sl.e -> 'endTime') en) f
  join public.classes c on c.user_id = v_uid and c.client_id = s.cid
  where d between 0 and 6 and (p is not null or st is not null);

  insert into public.class_seating (class_id, rows_count, cols_count, seats_per_desk)
  select distinct on (c.id) c.id, r, co, coalesce(nullif(sp, 0), 2)
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'classes') x) s
  cross join lateral (select private.td_int(s.e #> '{seating,rows}') r, private.td_int(s.e #> '{seating,cols}') co,
                             private.td_int(s.e #> '{seating,seatsPerDesk}') sp) f
  join public.classes c on c.user_id = v_uid and c.client_id = s.cid
  where r > 0 and co > 0
  order by c.id;

  -- ---- ученики ----
  insert into public.students (id, user_id, client_id, last_name, first_name, middle_name, status, is_homeschool, is_tutor_student, custom_fields, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'students', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'lastName'), ''), coalesce(private.td_txt(e -> 'firstName'), ''),
         coalesce(private.td_txt(e -> 'middleName'), ''),
         case when private.td_txt(e -> 'status') = 'archived' then 'archived' else 'active' end,
         private.td_bool(e -> 'homeschool', false), private.td_bool(e -> 'tutor', false),
         private.td_obj(e -> 'customFields'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'students') c) s
  where cid is not null order by cid, ord;

  insert into public.student_classes (student_id, class_id, sort_order)
  select st.id, c.id, min(ci.ord)
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'students') x) s
  cross join lateral jsonb_array_elements(private.td_arr(s.e -> 'classIds')) with ordinality ci(v, ord)
  join public.students st on st.user_id = v_uid and st.client_id = s.cid
  join public.classes  c  on c.user_id  = v_uid and c.client_id  = private.td_txt(ci.v)
  group by st.id, c.id;

  insert into public.student_class_points (student_id, class_id, points)
  select st.id, c.id, max(greatest(coalesce(private.td_int(pb.v), 0), 0))
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'students') x) s
  cross join lateral jsonb_each(private.td_obj(s.e -> 'pointsByClass')) pb(k, v)
  join public.students st on st.user_id = v_uid and st.client_id = s.cid
  join public.classes  c  on c.user_id  = v_uid and c.client_id  = pb.k
  group by st.id, c.id;

  insert into public.class_seats (class_id, row_idx, col_idx, seat_idx, student_id)
  select distinct on (c.id, st.id) c.id, m[1]::smallint, m[2]::smallint, m[3]::smallint, st.id
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'classes') x) s
  join public.classes c on c.user_id = v_uid and c.client_id = s.cid
  join public.class_seating cs on cs.class_id = c.id
  cross join lateral jsonb_each_text(private.td_obj(s.e #> '{seating,seats}')) seat(k, v)
  cross join lateral regexp_match(seat.k, '^(\d{1,3})_(\d{1,3})_(\d{1,3})$') m
  join public.students st on st.user_id = v_uid and st.client_id = seat.v
  where m is not null
  order by c.id, st.id
  on conflict do nothing;

  -- ---- режим репетитора ----
  insert into public.tutor_student_profiles
    (student_id, subject, level, goal, price, duration_min, color, format, start_date, phone, messenger, parent_name, parent_phone, timezone)
  select distinct on (st.id) st.id,
         coalesce(private.td_txt(ti -> 'subject'), ''), coalesce(private.td_txt(ti -> 'level'), ''), coalesce(private.td_txt(ti -> 'goal'), ''),
         private.td_nn(ti -> 'price'), nullif(greatest(private.td_int(ti -> 'duration'), 0), 0),
         case when private.td_txt(ti -> 'color') ~ '^#[0-9a-fA-F]{3,8}$' then private.td_txt(ti -> 'color') end,
         case when private.td_txt(ti -> 'format') in ('online','offline','visit') then private.td_txt(ti -> 'format') end,
         private.td_date(ti -> 'startDate'),
         coalesce(private.td_txt(ti -> 'phone'), ''), coalesce(private.td_txt(ti -> 'messenger'), ''),
         coalesce(private.td_txt(ti -> 'parentName'), ''), coalesce(private.td_txt(ti -> 'parentPhone'), ''),
         coalesce(private.td_txt(ti -> 'tz'), '')
  from (select private.td_cid(x.e) cid, x.e -> 'tutorInfo' ti from private.td_objs(v_d -> 'students') x) s
  join public.students st on st.user_id = v_uid and st.client_id = s.cid
  where jsonb_typeof(ti) = 'object'
  order by st.id;

  insert into public.tutor_student_slots (student_id, day_of_week, start_time, sort_order)
  select st.id, d, t, sl.ord
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'students') x) s
  cross join lateral private.td_objs(s.e #> '{tutorInfo,slots}') sl
  cross join lateral (select private.td_int(sl.e -> 'day') d, private.td_time(sl.e -> 'start') t) f
  join public.students st on st.user_id = v_uid and st.client_id = s.cid
  where d between 0 and 6 and t is not null
  on conflict do nothing;

  -- id пункта программы строится от пары «ученик/пункт»: при копировании программы
  -- между учениками одинаковые id пунктов не конфликтуют
  insert into public.tutor_program_items (id, student_id, client_id, title, is_done, sort_order)
  select distinct on (st.id, pcid) private.td_id(v_uid, 'tpi', s.cid || '/' || pcid), st.id, pcid,
         coalesce(private.td_txt(p.e -> 'title'), ''), private.td_bool(p.e -> 'done', false), p.ord
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'students') x) s
  cross join lateral private.td_objs(s.e #> '{tutorInfo,program}') p
  cross join lateral (select private.td_cid(p.e) pcid) f
  join public.students st on st.user_id = v_uid and st.client_id = s.cid
  where pcid is not null
  order by st.id, pcid, p.ord;

  -- ---- материалы, документы, шаблоны ----
  insert into public.materials (id, user_id, client_id, filename, category, grade_level, is_link, url, mime_type, size_bytes, created_at, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'materials', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'filename'), ''), coalesce(private.td_txt(e -> 'category'), ''),
         nullif(private.td_txt(e -> 'gradeNumber'), ''), private.td_bool(e -> 'isLink', false),
         private.td_txt(e -> 'url'), coalesce(private.td_txt(e -> 'mimeType'), ''),
         coalesce(greatest(private.td_int(e -> 'size'), 0), 0), private.td_ts(e -> 'createdAt'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'materials') c) s
  where cid is not null order by cid, ord;

  insert into public.work_documents (id, user_id, client_id, filename, category, mime_type, size_bytes, created_at, sort_order)
  select private.td_id(v_uid, 'documents', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'filename'), ''), coalesce(private.td_txt(e -> 'category'), 'Без категории'),
         coalesce(private.td_txt(e -> 'mimeType'), ''), coalesce(greatest(private.td_int(e -> 'size'), 0), 0),
         private.td_ts(e -> 'createdAt'), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'documents') c) q
      where cid0 is not null) s
  order by ord;

  insert into public.lesson_templates (id, user_id, client_id, name, grade_level, topic, fields, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'templates', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'name'), ''), nullif(private.td_txt(e -> 'gradeNumber'), ''),
         coalesce(private.td_txt(e -> 'topic'), ''), private.td_obj(e -> 'fields'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'lessonTemplates') c) s
  where cid is not null order by cid, ord;

  insert into public.lesson_template_materials (template_id, material_id, sort_order)
  select t.id, m.id, min(mi.ord)
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessonTemplates') x) s
  cross join lateral jsonb_array_elements(private.td_arr(s.e -> 'materialIds')) with ordinality mi(v, ord)
  join public.lesson_templates t on t.user_id = v_uid and t.client_id = s.cid
  join public.materials m on m.user_id = v_uid and m.client_id = private.td_txt(mi.v)
  group by t.id, m.id;

  -- ---- планирование ----
  insert into public.plan_topics (id, user_id, client_id, academic_year, grade_number, subject, theme, sort_order, source_federal)
  select distinct on (cid) private.td_id(v_uid, 'plan_topics', cid), v_uid, cid,
         coalesce(private.td_txt(e -> 'academicYear'), ''), private.td_int(e -> 'gradeNumber'),
         coalesce(private.td_txt(e -> 'subject'), ''), coalesce(private.td_txt(e -> 'theme'), ''),
         coalesce(private.td_int(e -> 'order'), ord), private.td_bool(e -> 'sourceFederal', false)
  from (select private.td_cid(c.e) cid, c.e, c.ord from private.td_objs(v_d -> 'planKtp') c) s
  where cid is not null order by cid, ord;

  insert into public.plan_entries (plan_topic_id, class_id, planned_date, note)
  select distinct on (t.id, c.id) t.id, c.id, private.td_date(e -> 'date'), coalesce(private.td_txt(e -> 'note'), '')
  from private.td_objs(v_d -> 'planEntries') pe(e, ord)
  join public.plan_topics t on t.user_id = v_uid and t.client_id = private.td_txt(e -> 'ktpId')
  join public.classes     c on c.user_id = v_uid and c.client_id = private.td_txt(e -> 'classId')
  order by t.id, c.id, ord;

  insert into public.plan_entry_materials (plan_topic_id, class_id, material_id, sort_order)
  select t.id, c.id, m.id, min(mi.ord)
  from private.td_objs(v_d -> 'planEntries') pe(e, ord)
  join public.plan_topics t on t.user_id = v_uid and t.client_id = private.td_txt(e -> 'ktpId')
  join public.classes     c on c.user_id = v_uid and c.client_id = private.td_txt(e -> 'classId')
  join public.plan_entries en on en.plan_topic_id = t.id and en.class_id = c.id
  cross join lateral jsonb_array_elements(private.td_arr(e -> 'materials')) with ordinality mi(v, ord)
  join public.materials m on m.user_id = v_uid and m.client_id = private.td_txt(mi.v)
  group by t.id, c.id, m.id;

  insert into public.plan_status (plan_topic_id, class_id, status)
  select distinct on (t.id, c.id) t.id, c.id, private.td_txt(e -> 'status')
  from private.td_objs(v_d -> 'planStatus') ps(e, ord)
  join public.plan_topics t on t.user_id = v_uid and t.client_id = private.td_txt(e -> 'ktpId')
  join public.classes     c on c.user_id = v_uid and c.client_id = private.td_txt(e -> 'classId')
  where private.td_txt(e -> 'status') in ('done','current')
  order by t.id, c.id, ord;

  insert into public.plan_calendars (class_id, academic_year, start_date, end_date, pattern)
  select c.id, coalesce(private.td_txt(cal.v -> 'academicYear'), ''), private.td_date(cal.v -> 'startDate'),
         private.td_date(cal.v -> 'endDate'), private.td_pattern(cal.v -> 'pattern')
  from jsonb_each(private.td_obj(v_d -> 'planCalendar')) cal(k, v)
  join public.classes c on c.user_id = v_uid and c.client_id = cal.k
  where jsonb_typeof(cal.v) = 'object';

  insert into public.plan_calendar_holidays (class_id, name, start_date, end_date, sort_order)
  select c.id, coalesce(private.td_txt(h.e -> 'name'), ''), private.td_date(h.e -> 'startDate'), private.td_date(h.e -> 'endDate'), h.ord
  from jsonb_each(private.td_obj(v_d -> 'planCalendar')) cal(k, v)
  join public.classes c on c.user_id = v_uid and c.client_id = cal.k
  join public.plan_calendars pc on pc.class_id = c.id
  cross join lateral private.td_objs(cal.v -> 'holidays') h
  where jsonb_typeof(cal.v) = 'object';

  -- ---- уроки ----
  -- Владелец урока: класс (по умолчанию) или ученик репетитора (tutor = true);
  -- если по флагу не нашли, пробуем второй вариант. Уроки без владельца пропускаются.
  insert into public.lessons (id, user_id, client_id, class_id, tutor_student_id, lesson_date, lesson_number, start_time, end_time,
    topic, custom_fields, manual_status, manually_completed, flag_practice, flag_test, hw_check, grade_max, announcement_text,
    ktp_topic_id, tutor_topic_id, price, is_cancelled, cancel_reason, cancel_charged, is_archived, archived_at, sort_order)
  select distinct on (cid) private.td_id(v_uid, 'lessons', cid), v_uid, cid,
         case when not tut and cls.id is not null then cls.id when tut and stu.id is null then cls.id end,
         case when tut and stu.id is not null then stu.id when not tut and cls.id is null then stu.id end,
         private.td_date(e -> 'date'), private.td_int(e -> 'lessonNumber'), private.td_time(e -> 'startTime'), private.td_time(e -> 'endTime'),
         coalesce(private.td_txt(e -> 'topic'), ''), private.td_obj(e -> 'customFields'),
         case when private.td_txt(e -> 'manualStatus') in ('red','yellow','blue','green') then private.td_txt(e -> 'manualStatus') end,
         private.td_bool(e -> 'manuallyCompleted', false), private.td_bool(e -> 'flagPractice', false), private.td_bool(e -> 'flagTest', false),
         case when private.td_txt(e -> 'hwCheck') in ('done','partial','none') then private.td_txt(e -> 'hwCheck') end,
         private.td_num(e -> 'gradeMax'), coalesce(private.td_txt(e -> 'announcementText'), ''),
         kt.id, tpi.id, private.td_nn(e -> 'price'),
         private.td_bool(e -> 'cancelled', false), coalesce(private.td_txt(e -> 'cancelReason'), ''),
         private.td_bool(e -> 'cancelCharged', false), private.td_bool(e -> 'archived', false),
         private.td_date(e -> 'archivedAt'), ord
  from (select private.td_cid(c.e) cid, c.e, c.ord, private.td_txt(c.e -> 'classId') ocid,
               private.td_bool(c.e -> 'tutor', false) tut from private.td_objs(v_d -> 'lessons') c) s
  left join public.classes  cls on cls.user_id = v_uid and cls.client_id = s.ocid
  left join public.students stu on stu.user_id = v_uid and stu.client_id = s.ocid
  left join public.plan_topics kt on kt.user_id = v_uid and kt.client_id = private.td_txt(e -> 'ktpId')
  left join public.tutor_program_items tpi
         on tpi.id = private.td_id(v_uid, 'tpi', coalesce(s.ocid, '') || '/' || coalesce(private.td_txt(e -> 'planTopicId'), ''))
  where cid is not null and (cls.id is not null or stu.id is not null)
  order by cid, ord;

  insert into public.lesson_attendance (lesson_id, student_id, present)
  select l.id, st.id, a.v = '+'
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessons') x) s
  join public.lessons l on l.id = private.td_id(v_uid, 'lessons', s.cid)
  cross join lateral jsonb_each_text(private.td_obj(s.e -> 'attendance')) a(k, v)
  join public.students st on st.user_id = v_uid and st.client_id = a.k
  where a.v in ('+', 'н')
  on conflict do nothing;

  insert into public.lesson_grades (lesson_id, student_id, value, comment, points, max_points)
  select l.id, st.id, coalesce(private.td_txt(g.v -> 'value'), ''), coalesce(private.td_txt(g.v -> 'comment'), ''),
         private.td_num(g.v -> 'points'), private.td_num(g.v -> 'max')
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessons') x) s
  join public.lessons l on l.id = private.td_id(v_uid, 'lessons', s.cid)
  cross join lateral jsonb_each(private.td_obj(s.e -> 'grades')) g(k, v)
  join public.students st on st.user_id = v_uid and st.client_id = g.k
  where jsonb_typeof(g.v) = 'object'
  on conflict do nothing;

  insert into public.lesson_asked (lesson_id, student_id)
  select l.id, st.id
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessons') x) s
  join public.lessons l on l.id = private.td_id(v_uid, 'lessons', s.cid)
  cross join lateral jsonb_each(private.td_obj(s.e -> 'asked')) a(k, v)
  join public.students st on st.user_id = v_uid and st.client_id = a.k
  where private.td_bool(a.v, false)
  on conflict do nothing;

  insert into public.lesson_behavior_notes (lesson_id, student_id, note)
  select l.id, st.id, private.td_txt(b.v)
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessons') x) s
  join public.lessons l on l.id = private.td_id(v_uid, 'lessons', s.cid)
  cross join lateral jsonb_each(private.td_obj(s.e -> 'behaviorNotes')) b(k, v)
  join public.students st on st.user_id = v_uid and st.client_id = b.k
  where private.td_txt(b.v) is not null
  on conflict do nothing;

  insert into public.lesson_materials (lesson_id, material_id, sort_order)
  select l.id, m.id, min(mi.ord)
  from (select private.td_cid(x.e) cid, x.e from private.td_objs(v_d -> 'lessons') x) s
  join public.lessons l on l.id = private.td_id(v_uid, 'lessons', s.cid)
  cross join lateral jsonb_array_elements(private.td_arr(s.e -> 'materialIds')) with ordinality mi(v, ord)
  join public.materials m on m.user_id = v_uid and m.client_id = private.td_txt(mi.v)
  group by l.id, m.id;

  -- ---- расписание, объявления, работа, оплаты ----
  insert into public.schedule_blocks (id, user_id, client_id, reason, start_date, end_date, lesson_numbers, sort_order)
  select private.td_id(v_uid, 'blocks', cid), v_uid, cid, coalesce(private.td_txt(e -> 'reason'), ''),
         private.td_date(e -> 'startDate'), private.td_date(e -> 'endDate'), private.td_smallarr(e -> 'lessonNumbers'), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'scheduleBlocks') c) q
      where cid0 is not null) s
  order by ord;

  insert into public.formal_schedule (user_id, day_of_week, lesson_number, class_id, sort_order)
  select v_uid, d, n, c.id, min(f.ord)
  from private.td_objs(v_s -> 'formalSchedule') f(e, ord)
  cross join lateral (select private.td_int(f.e -> 'day') d, private.td_int(f.e -> 'lessonNum') n) x
  join public.classes c on c.user_id = v_uid and c.client_id = private.td_txt(f.e -> 'classId')
  where d between 0 and 6 and n > 0
  group by d, n, c.id;

  insert into public.announcements (id, user_id, client_id, text, sort_order)
  select private.td_id(v_uid, 'announcements', cid), v_uid, cid, coalesce(private.td_txt(e -> 'text'), ''), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'announcements') c) q
      where cid0 is not null) s
  order by ord;

  insert into public.meetings (id, user_id, client_id, title, meeting_date, meeting_time, location, participants, agenda, sort_order)
  select private.td_id(v_uid, 'meetings', cid), v_uid, cid, coalesce(private.td_txt(e -> 'title'), ''),
         private.td_date(e -> 'date'), private.td_time(e -> 'time'), coalesce(private.td_txt(e -> 'location'), ''),
         coalesce(private.td_txt(e -> 'participants'), ''), coalesce(private.td_txt(e -> 'agenda'), ''), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'meetings') c) q
      where cid0 is not null) s
  order by ord;

  insert into public.work_tasks (id, user_id, client_id, title, due_date, priority, status, notes, sort_order)
  select private.td_id(v_uid, 'tasks', cid), v_uid, cid, coalesce(private.td_txt(e -> 'title'), ''),
         private.td_date(e -> 'dueDate'),
         case when private.td_txt(e -> 'priority') in ('low','med','high') then private.td_txt(e -> 'priority') else 'med' end,
         case when private.td_txt(e -> 'status') in ('todo','progress','done') then private.td_txt(e -> 'status') else 'todo' end,
         coalesce(private.td_txt(e -> 'notes'), ''), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'workTasks') c) q
      where cid0 is not null) s
  order by ord;

  insert into public.tutor_payments (id, user_id, client_id, student_id, paid_on, amount, method, note, sort_order)
  select private.td_id(v_uid, 'payments', cid), v_uid, cid, st.id, private.td_date(e -> 'date'),
         coalesce(private.td_num(e -> 'amount'), 0), coalesce(private.td_txt(e -> 'method'), ''),
         coalesce(private.td_txt(e -> 'note'), ''), ord
  from (select cid0 || case when row_number() over (partition by cid0 order by ord) > 1
                           then '~' || row_number() over (partition by cid0 order by ord) else '' end cid, e, ord
      from (select private.td_cid(c.e) cid0, c.e, c.ord from private.td_objs(v_d -> 'tutorPayments') c) q
      where cid0 is not null) s
  join public.students st on st.user_id = v_uid and st.client_id = private.td_txt(e -> 'studentId')
  order by ord;

  -- ---- итог ----
  v_n := (select count(*) from private.td_objs(v_d -> 'lessons'))
       - (select count(*) from public.lessons where user_id = v_uid);
  v_skip := jsonb_build_object('lessons', v_n);
  v_cnt := jsonb_build_object(
    'classes',  (select count(*) from public.classes  where user_id = v_uid),
    'students', (select count(*) from public.students where user_id = v_uid),
    'lessons',  (select count(*) from public.lessons  where user_id = v_uid));

  update public.sync_state
     set revision = revision + 1, updated_at = now(), device_id = p_device
   where user_id = v_uid
   returning revision into v_rev;

  return jsonb_build_object('ok', true, 'revision', v_rev, 'counts', v_cnt, 'skipped', v_skip);
end $$;

-- ---------------------------------------------------------------------
-- Экспорт: таблицы -> файл резервной копии
-- ---------------------------------------------------------------------
create function public.export_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_sync public.sync_state;
  v_u    public.user_settings;
  v_d   jsonb;
  v_set jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into v_sync from public.sync_state where user_id = v_uid;
  if v_sync.user_id is null or v_sync.revision = 0 then
    return jsonb_build_object('revision', 0, 'payload', null);
  end if;
  select * into v_u from public.user_settings where user_id = v_uid;

  v_set := jsonb_build_object(
      'teacherName', v_u.teacher_name, 'academicYear', v_u.academic_year, 'weatherCity', v_u.weather_city,
      'theme', v_u.theme, 'accentColor', v_u.accent_color, 'fontFamily', v_u.font_family,
      'radius', v_u.corner_radius, 'sidebarStyle', v_u.sidebar_style, 'season', v_u.season,
      'seasonEffects', v_u.season_effects, 'particleDensity', v_u.particle_density, 'bgDecorations', v_u.bg_decorations,
      'tutorMode', v_u.tutor_mode, 'showSaturday', v_u.show_saturday, 'pointsThreshold', v_u.points_threshold,
      'gradeScale', to_jsonb(v_u.grade_scale), 'gradeCommentTemplates', to_jsonb(v_u.grade_comment_templates),
      'libraryGradeLevels', to_jsonb(v_u.library_grade_levels),
      'lastBackupAt', private.td_ymd(v_u.last_backup_at),
      'backupReminder', jsonb_build_object('lastShown', private.td_ymd(v_u.backup_reminder_shown_at)),
      'tutor', jsonb_build_object('workStart', private.td_hhmm(v_u.tutor_work_start), 'workEnd', private.td_hhmm(v_u.tutor_work_end),
               'days', to_jsonb(v_u.tutor_days), 'duration', v_u.tutor_default_duration,
               'price', v_u.tutor_default_price, 'step', v_u.tutor_slot_step),
      'homeWidgets', v_u.home_widgets, 'tutorHomeWidgets', v_u.tutor_home_widgets,
      'presentLayout', v_u.present_layout, 'presentLayoutClub', v_u.present_layout_club,
      'assistant', v_u.assistant, 'planSettings', v_u.plan_settings)
    || private.td_kv('colorMode', to_jsonb(v_u.color_mode), v_u.color_mode is not null)
    || private.td_kv('schoolName', to_jsonb(v_u.school_name), v_u.school_name <> '')
    || private.td_kv('timezone', to_jsonb(v_u.timezone), v_u.timezone <> '')
    || private.td_kv('weatherPlace', jsonb_build_object('name', v_u.weather_city, 'lat', v_u.weather_lat, 'lon', v_u.weather_lon, 'region', v_u.weather_region),
                     v_u.weather_lat is not null and v_u.weather_lon is not null)
    || jsonb_build_object('quarters', coalesce((
         select jsonb_agg(jsonb_build_object('id', q.client_id, 'name', q.name, 'startDate', private.td_ymd(q.start_date),
                                             'endDate', private.td_ymd(q.end_date)) order by q.sort_order)
         from public.quarters q where q.user_id = v_uid), '[]'))
    || jsonb_build_object('fields', (
         select coalesce(jsonb_object_agg(ent, arr), '{}') from (
           select e.ent, coalesce((select jsonb_agg(jsonb_build_object('key', f.key, 'label', f.label, 'type', f.field_type,
                         'system', f.is_system, 'visible', f.visible) || private.td_kv('options', to_jsonb(f.options), f.options is not null)
                         order by f.sort_order)
                    from public.custom_field_defs f where f.user_id = v_uid and f.entity_type = e.ent), '[]') arr
           from (values ('student'),('class'),('lesson'),('colleague')) e(ent)) x))
    || jsonb_build_object('formalSchedule', coalesce((
         select jsonb_agg(jsonb_build_object('day', fs.day_of_week, 'lessonNum', fs.lesson_number,
                                             'classId', c.client_id, 'className', c.name) order by fs.sort_order)
         from public.formal_schedule fs join public.classes c on c.id = fs.class_id
         where fs.user_id = v_uid), '[]'))
    -- расписание звонков отдаём, только если оно отличается от стандартного
    || coalesce((select jsonb_build_object('lessonTimes', jsonb_agg(jsonb_build_object('n', b.lesson_number,
                      'start', private.td_hhmm(b.start_time), 'end', private.td_hhmm(b.end_time)) order by b.lesson_number))
                 from public.bell_schedule b where b.user_id = v_uid
                 having array_agg(b.lesson_number::text || b.start_time::text || b.end_time::text order by b.lesson_number)
                   is distinct from array['108:30:0009:10:00','209:20:0010:00:00','310:20:0011:00:00','411:20:0012:00:00',
                                          '512:10:0012:50:00','613:00:0013:40:00','713:50:0014:30:00']), '{}')
    || v_u.extra;

  v_d := jsonb_build_object('version', 3, 'settings', v_set)
    || jsonb_build_object('colleagues', coalesce((
         select jsonb_agg(jsonb_build_object('id', c.client_id, 'lastName', c.last_name, 'firstName', c.first_name,
                'middleName', c.middle_name, 'customFields', c.custom_fields) order by c.sort_order)
         from public.colleagues c where c.user_id = v_uid), '[]'))
    || jsonb_build_object('classes', coalesce((
         select jsonb_agg(jsonb_build_object('id', c.client_id, 'type', c.kind, 'name', c.name, 'gradeNumber', c.grade_number,
                'gradeLetter', c.grade_letter, 'parentClubId', pc.client_id, 'subject', c.subject, 'academicYear', c.academic_year,
                'customFields', c.custom_fields,
                'recurringSlots', coalesce((select jsonb_agg(jsonb_build_object('day', sl.day_of_week)
                      || private.td_kv('period', to_jsonb(sl.period), sl.period is not null)
                      || private.td_kv('startTime', to_jsonb(private.td_hhmm(sl.start_time)), sl.start_time is not null)
                      || private.td_kv('endTime', to_jsonb(private.td_hhmm(sl.end_time)), sl.end_time is not null) order by sl.sort_order)
                      from public.class_slots sl where sl.class_id = c.id), '[]'))
              || private.td_kv('seating', (select jsonb_build_object('rows', cs.rows_count, 'cols', cs.cols_count,
                      'seatsPerDesk', cs.seats_per_desk, 'seats', coalesce((select jsonb_object_agg(
                         seat.row_idx || '_' || seat.col_idx || '_' || seat.seat_idx, st.client_id)
                         from public.class_seats seat join public.students st on st.id = seat.student_id
                         where seat.class_id = c.id), '{}'))
                      from public.class_seating cs where cs.class_id = c.id), exists (select 1 from public.class_seating x where x.class_id = c.id))
              order by c.sort_order)
         from public.classes c left join public.classes pc on pc.id = c.parent_club_id
         where c.user_id = v_uid), '[]'))
    || jsonb_build_object('students', coalesce((
         select jsonb_agg(jsonb_build_object('id', st.client_id, 'lastName', st.last_name, 'firstName', st.first_name,
                'middleName', st.middle_name,
                'classIds', coalesce((select jsonb_agg(c.client_id order by sc.sort_order)
                      from public.student_classes sc join public.classes c on c.id = sc.class_id where sc.student_id = st.id), '[]'),
                'status', st.status, 'customFields', st.custom_fields)
              || private.td_kv('pointsByClass', (select jsonb_object_agg(c.client_id, p.points)
                      from public.student_class_points p join public.classes c on c.id = p.class_id where p.student_id = st.id),
                      exists (select 1 from public.student_class_points x where x.student_id = st.id))
              || private.td_kv('homeschool', 'true', st.is_homeschool)
              || private.td_kv('tutor', 'true', st.is_tutor_student)
              || private.td_kv('tutorInfo', (select jsonb_build_object('subject', tp.subject, 'level', tp.level, 'goal', tp.goal,
                      'phone', tp.phone, 'messenger', tp.messenger, 'parentName', tp.parent_name, 'parentPhone', tp.parent_phone,
                      'slots', coalesce((select jsonb_agg(jsonb_build_object('day', ts.day_of_week, 'start', private.td_hhmm(ts.start_time))
                                 order by ts.sort_order) from public.tutor_student_slots ts where ts.student_id = st.id), '[]'),
                      'program', coalesce((select jsonb_agg(jsonb_build_object('id', pi.client_id, 'title', pi.title, 'done', pi.is_done)
                                 order by pi.sort_order) from public.tutor_program_items pi where pi.student_id = st.id), '[]'))
                      || private.td_kv('price', to_jsonb(tp.price), tp.price is not null)
                      || private.td_kv('duration', to_jsonb(tp.duration_min), tp.duration_min is not null)
                      || private.td_kv('color', to_jsonb(tp.color), tp.color is not null)
                      || private.td_kv('format', to_jsonb(tp.format), tp.format is not null)
                      || private.td_kv('startDate', to_jsonb(private.td_ymd(tp.start_date)), tp.start_date is not null)
                      || private.td_kv('tz', to_jsonb(tp.timezone), tp.timezone <> '')
                      from public.tutor_student_profiles tp where tp.student_id = st.id),
                      exists (select 1 from public.tutor_student_profiles x where x.student_id = st.id))
              order by st.sort_order)
         from public.students st where st.user_id = v_uid), '[]'))
    || jsonb_build_object('lessons', coalesce((
         select jsonb_agg(jsonb_build_object('id', l.client_id, 'date', coalesce(private.td_ymd(l.lesson_date), ''),
                'lessonNumber', l.lesson_number, 'startTime', coalesce(private.td_hhmm(l.start_time), ''),
                'endTime', coalesce(private.td_hhmm(l.end_time), ''), 'classId', coalesce(c.client_id, ts.client_id),
                'topic', l.topic, 'customFields', l.custom_fields,
                'attendance', coalesce(att.v, '{}'), 'grades', coalesce(gr.v, '{}'), 'materialIds', coalesce(mat.v, '[]'))
              || private.td_kv('manualStatus', to_jsonb(l.manual_status), l.manual_status is not null)
              || private.td_kv('manuallyCompleted', 'true', l.manually_completed)
              || private.td_kv('tutor', 'true', l.tutor_student_id is not null)
              || private.td_kv('price', to_jsonb(l.price), l.tutor_student_id is not null)
              || private.td_kv('planTopicId', coalesce(to_jsonb(tpi.client_id), 'null'), l.tutor_student_id is not null)
              || private.td_kv('cancelled', 'true', l.is_cancelled)
              || private.td_kv('cancelReason', to_jsonb(l.cancel_reason), l.cancel_reason <> '')
              || private.td_kv('cancelCharged', 'true', l.cancel_charged)
              || private.td_kv('hwCheck', to_jsonb(l.hw_check), l.hw_check is not null)
              || private.td_kv('flagTest', 'true', l.flag_test)
              || private.td_kv('flagPractice', 'true', l.flag_practice)
              || private.td_kv('asked', ask.v, ask.v is not null)
              || private.td_kv('behaviorNotes', beh.v, beh.v is not null)
              || private.td_kv('gradeMax', to_jsonb(l.grade_max), l.grade_max is not null)
              || private.td_kv('announcementText', to_jsonb(l.announcement_text), l.announcement_text <> '')
              || private.td_kv('ktpId', to_jsonb(kt.client_id), kt.client_id is not null)
              || private.td_kv('archived', 'true', l.is_archived)
              || private.td_kv('archivedAt', to_jsonb(private.td_ymd(l.archived_at)), l.archived_at is not null)
              order by l.sort_order)
         from public.lessons l
         left join public.classes c on c.id = l.class_id
         left join public.students ts on ts.id = l.tutor_student_id
         left join public.plan_topics kt on kt.id = l.ktp_topic_id
         left join public.tutor_program_items tpi on tpi.id = l.tutor_topic_id
         left join lateral (select jsonb_object_agg(s.client_id, case when a.present then '+' else 'н' end) v
                            from public.lesson_attendance a join public.students s on s.id = a.student_id where a.lesson_id = l.id) att on true
         left join lateral (select jsonb_object_agg(s.client_id, jsonb_build_object('value', g.value, 'comment', g.comment)
                              || private.td_kv('points', to_jsonb(g.points), g.points is not null)
                              || private.td_kv('max', to_jsonb(g.max_points), g.max_points is not null)) v
                            from public.lesson_grades g join public.students s on s.id = g.student_id where g.lesson_id = l.id) gr on true
         left join lateral (select jsonb_object_agg(s.client_id, true) v
                            from public.lesson_asked a join public.students s on s.id = a.student_id where a.lesson_id = l.id) ask on true
         left join lateral (select jsonb_object_agg(s.client_id, b.note) v
                            from public.lesson_behavior_notes b join public.students s on s.id = b.student_id where b.lesson_id = l.id) beh on true
         left join lateral (select jsonb_agg(m.client_id order by lm.sort_order) v
                            from public.lesson_materials lm join public.materials m on m.id = lm.material_id where lm.lesson_id = l.id) mat on true
         where l.user_id = v_uid), '[]'))
    || jsonb_build_object('materials', coalesce((
         select jsonb_agg(jsonb_build_object('id', m.client_id, 'filename', m.filename, 'category', m.category,
                'gradeNumber', m.grade_level, 'isLink', m.is_link, 'mimeType', m.mime_type, 'size', m.size_bytes)
              || private.td_kv('url', to_jsonb(m.url), m.url is not null)
              || private.td_kv('createdAt', to_jsonb(to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), m.created_at is not null)
              order by m.sort_order)
         from public.materials m where m.user_id = v_uid), '[]'))
    || jsonb_build_object('documents', coalesce((
         select jsonb_agg(jsonb_build_object('id', d.client_id, 'filename', d.filename, 'category', d.category,
                'mimeType', d.mime_type, 'size', d.size_bytes)
              || private.td_kv('createdAt', to_jsonb(to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), d.created_at is not null)
              order by d.sort_order)
         from public.work_documents d where d.user_id = v_uid), '[]'))
    || jsonb_build_object('lessonTemplates', coalesce((
         select jsonb_agg(jsonb_build_object('id', t.client_id, 'name', t.name, 'gradeNumber', t.grade_level,
                'topic', t.topic, 'fields', t.fields)
              || jsonb_build_object('materialIds', coalesce((select jsonb_agg(m.client_id order by tm.sort_order)
                      from public.lesson_template_materials tm join public.materials m on m.id = tm.material_id where tm.template_id = t.id), '[]'))
              order by t.sort_order)
         from public.lesson_templates t where t.user_id = v_uid), '[]'))
    || jsonb_build_object('scheduleBlocks', coalesce((
         select jsonb_agg(jsonb_build_object('id', b.client_id, 'reason', b.reason, 'startDate', private.td_ymd(b.start_date),
                'endDate', private.td_ymd(b.end_date), 'lessonNumbers', to_jsonb(b.lesson_numbers)) order by b.sort_order)
         from public.schedule_blocks b where b.user_id = v_uid), '[]'))
    || jsonb_build_object('announcements', coalesce((
         select jsonb_agg(jsonb_build_object('id', a.client_id, 'text', a.text) order by a.sort_order)
         from public.announcements a where a.user_id = v_uid), '[]'))
    || jsonb_build_object('meetings', coalesce((
         select jsonb_agg(jsonb_build_object('id', m.client_id, 'title', m.title, 'date', coalesce(private.td_ymd(m.meeting_date), ''),
                'time', coalesce(private.td_hhmm(m.meeting_time), ''), 'location', m.location,
                'participants', m.participants, 'agenda', m.agenda) order by m.sort_order)
         from public.meetings m where m.user_id = v_uid), '[]'))
    || jsonb_build_object('workTasks', coalesce((
         select jsonb_agg(jsonb_build_object('id', w.client_id, 'title', w.title, 'dueDate', coalesce(private.td_ymd(w.due_date), ''),
                'priority', w.priority, 'status', w.status, 'notes', w.notes) order by w.sort_order)
         from public.work_tasks w where w.user_id = v_uid), '[]'))
    || jsonb_build_object('tutorPayments', coalesce((
         select jsonb_agg(jsonb_build_object('id', p.client_id, 'studentId', st.client_id, 'date', coalesce(private.td_ymd(p.paid_on), ''),
                'amount', p.amount, 'method', p.method, 'note', p.note) order by p.sort_order)
         from public.tutor_payments p join public.students st on st.id = p.student_id where p.user_id = v_uid), '[]'))
    || jsonb_build_object('planKtp', coalesce((
         select jsonb_agg(jsonb_build_object('id', t.client_id, 'academicYear', t.academic_year, 'gradeNumber', t.grade_number,
                'subject', t.subject, 'theme', t.theme, 'order', t.sort_order)
              || private.td_kv('sourceFederal', 'true', t.source_federal) order by t.sort_order, t.client_id)
         from public.plan_topics t where t.user_id = v_uid), '[]'))
    || jsonb_build_object('planEntries', coalesce((
         select jsonb_agg(jsonb_build_object('ktpId', t.client_id, 'classId', c.client_id,
                'date', coalesce(private.td_ymd(e.planned_date), ''), 'note', e.note,
                'materials', coalesce((select jsonb_agg(m.client_id order by em.sort_order)
                      from public.plan_entry_materials em join public.materials m on m.id = em.material_id
                      where em.plan_topic_id = e.plan_topic_id and em.class_id = e.class_id), '[]')))
         from public.plan_entries e join public.plan_topics t on t.id = e.plan_topic_id
         join public.classes c on c.id = e.class_id where t.user_id = v_uid), '[]'))
    || jsonb_build_object('planStatus', coalesce((
         select jsonb_agg(jsonb_build_object('ktpId', t.client_id, 'classId', c.client_id, 'status', ps.status))
         from public.plan_status ps join public.plan_topics t on t.id = ps.plan_topic_id
         join public.classes c on c.id = ps.class_id where t.user_id = v_uid), '[]'))
    || jsonb_build_object('planCalendar', coalesce((
         select jsonb_object_agg(c.client_id, jsonb_build_object('academicYear', pc.academic_year,
                'pattern', to_jsonb(pc.pattern), 'startDate', private.td_ymd(pc.start_date), 'endDate', private.td_ymd(pc.end_date),
                'holidays', coalesce((select jsonb_agg(jsonb_build_object('name', h.name, 'startDate', private.td_ymd(h.start_date),
                      'endDate', coalesce(private.td_ymd(h.end_date), '')) order by h.sort_order)
                      from public.plan_calendar_holidays h where h.class_id = pc.class_id), '[]')))
         from public.plan_calendars pc join public.classes c on c.id = pc.class_id where c.user_id = v_uid), '{}'))
    || v_u.legacy;

  return jsonb_build_object('revision', v_sync.revision, 'updatedAt', v_sync.updated_at, 'deviceId', v_sync.device_id,
    'payload', jsonb_build_object('app', 'teacher-diary', 'version', 3, 'exportedAt', now(), 'D', v_d,
      'extras', jsonb_build_object('printPrefs', v_u.print_prefs, 'tourSeen', v_u.tour_seen)));
end $$;

-- ---------------------------------------------------------------------
-- Удаление облачных данных (профиль и активность остаются)
-- ---------------------------------------------------------------------
create function public.delete_cloud_data() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  perform private.td_wipe(v_uid);
  insert into public.user_settings (user_id) values (v_uid);
  perform private.seed_bells(v_uid);
  perform private.seed_field_defs(v_uid);
  update public.sync_state set revision = 0, updated_at = null, device_id = null where user_id = v_uid;
end $$;

-- ---------------------------------------------------------------------
-- Права: только вошедшие пользователи; вспомогательные функции закрыты
-- ---------------------------------------------------------------------
revoke all on function public.get_sync_status()   from public, anon;
revoke all on function public.import_backup(jsonb, bigint, boolean, text) from public, anon;
revoke all on function public.export_backup()     from public, anon;
revoke all on function public.delete_cloud_data() from public, anon;
grant execute on function public.get_sync_status()   to authenticated;
grant execute on function public.import_backup(jsonb, bigint, boolean, text) to authenticated;
grant execute on function public.export_backup()     to authenticated;
grant execute on function public.delete_cloud_data() to authenticated;
