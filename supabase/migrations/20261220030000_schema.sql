-- =====================================================================
--  Дневник учителя / репетитора — схема для Supabase (PostgreSQL 15+)
--  Миграция 1 из 3: таблицы, безопасность (RLS), хранилище файлов.
--
--  Как это работает:
--    * Пользователь — это auth.users из Supabase Auth.
--    * Приложение работает офлайн на localStorage и отправляет в облако
--      снимок данных через функции import_backup / export_backup
--      (миграция 2). Прямая запись в таблицы закрыта: RLS даёт только чтение
--      своих строк, а меняются данные через эти функции.
--    * Строковые id приложения (например «l342») лежат в client_id и
--      возвращаются обратно без изменений. Первичные ключи — детерминированные
--      uuid (private.td_id), поэтому ссылки между таблицами не требуют
--      промежуточных соответствий.
--    * Файлы материалов и документов — в Storage, бакет user-files,
--      путь: <user_id>/m/<id материала> и <user_id>/d/<id документа>.
--    * Дни недели: 0 = Пн ... 5 = Сб (6 = Вс, только у репетитора).
-- =====================================================================

create schema if not exists private;   -- не публикуется через API
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Профиль и состояние синхронизации
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at   timestamptz not null default now()
);

-- revision растёт на 1 при каждой успешной отправке данных; по нему
-- обнаруживается, что другое устройство успело записать своё
create table public.sync_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  revision   bigint not null default 0,
  updated_at timestamptz,
  device_id  text
);

-- ---------------------------------------------------------------------
-- Настройки
-- ---------------------------------------------------------------------
create table public.user_settings (
  user_id          uuid primary key references auth.users(id) on delete cascade,

  teacher_name     text not null default '',
  school_name      text not null default '',
  academic_year    text not null default '2026–2027',
  timezone         text not null default '',

  weather_city     text not null default 'Ростов-на-Дону',
  weather_lat      double precision,
  weather_lon      double precision,
  weather_region   text not null default '',

  color_mode       text,                               -- NULL: приложение выберет само
  theme            text not null default 'default',
  accent_color     text not null default '',
  font_family      text not null default 'system',
  corner_radius    smallint not null default 1,
  sidebar_style    text not null default 'solid',
  season           text not null default 'auto',
  season_effects   boolean not null default true,
  particle_density text not null default 'medium',
  bg_decorations   boolean not null default true,

  tutor_mode       boolean not null default false,
  show_saturday    boolean not null default true,
  points_threshold integer not null default 5,
  grade_scale      text[] not null default array['5','4/5','4','3/4','3','2/3','2','долг'],
  grade_comment_templates text[] not null default array[
    'Активно работал(а) на уроке','Отличная работа','Не был(а) готов(а) к уроку',
    'Не сдал(а) работу','Требуется пересдача','Нужна доп. консультация'],
  library_grade_levels text[] not null default array['1','2','3','4','5','6','7','8','9','10','11'],

  last_backup_at           date,
  backup_reminder_shown_at date,
  tour_seen                boolean not null default false,

  tutor_work_start       time not null default '09:00',
  tutor_work_end         time not null default '21:00',
  tutor_days             smallint[] not null default array[0,1,2,3,4,5]::smallint[],
  tutor_default_duration integer not null default 60,
  tutor_default_price    numeric(10,2) not null default 0,
  tutor_slot_step        integer not null default 30,

  home_widgets        jsonb not null default '[{"key":"clock","visible":true},{"key":"schedule","visible":true},{"key":"stats","visible":true},{"key":"todo","visible":true},{"key":"birthdays","visible":true},{"key":"recent","visible":true}]',
  tutor_home_widgets  jsonb not null default '[{"key":"today","visible":true},{"key":"schedule","visible":true},{"key":"todo","visible":true},{"key":"birthdays","visible":true},{"key":"clock","visible":false}]',
  present_layout      jsonb not null default '{"left":["plan","extra","homework"],"right":["whoToAsk","grade","attendance","points","behavior","seating"]}',
  present_layout_club jsonb not null default '{"left":["plan","extra","homework"],"right":["whoToAsk","grade","attendance","points","behavior","seating"]}',
  assistant           jsonb not null default '{"enabled":true,"character":"dog","freq":20,"lastTipAt":null,"peeked":false,"motivation":true,"notes":{"enabled":true,"classCompare":true,"attendance":true,"behaviorClass":true,"strongStudents":true,"weakStudents":true,"absences":true,"behaviorStudent":true,"classes":[]}}',
  plan_settings       jsonb not null default '{"visible":{"materials":true,"note":true},"widths":{"num":56,"date":130,"topic":300,"materials":200,"note":220}}',
  print_prefs         jsonb not null default '{}',

  -- всё, чего нет в колонках выше (будущие настройки, служебные метки), и
  -- устаревшие разделы данных (planLessons, federalKtp, ...): ничего не теряется
  extra               jsonb not null default '{}',
  legacy              jsonb not null default '{}'
);

create table public.bell_schedule (
  user_id       uuid not null references auth.users(id) on delete cascade,
  lesson_number smallint not null check (lesson_number > 0),
  start_time    time not null,
  end_time      time not null,
  primary key (user_id, lesson_number)
);

create table public.quarters (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  client_id  text not null,
  name       text not null,
  start_date date,
  end_date   date,
  sort_order integer not null default 0,
  unique (user_id, client_id)
);

create table public.custom_field_defs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('student','class','lesson','colleague')),
  key         text not null,
  label       text not null,
  field_type  text not null check (field_type in
                ('text','longtext','number','date','boolean','select','colleagueLink')),
  options     text[],
  is_system   boolean not null default false,
  visible     boolean not null default true,
  sort_order  integer not null default 0,
  unique (user_id, entity_type, key)
);

-- ---------------------------------------------------------------------
-- Люди, классы, кружки
-- ---------------------------------------------------------------------
create table public.colleagues (
  id            uuid primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  client_id     text not null,
  last_name     text not null default '',
  first_name    text not null default '',
  middle_name   text not null default '',
  custom_fields jsonb not null default '{}',
  sort_order    integer not null default 0,
  unique (user_id, client_id)
);

create table public.classes (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  client_id      text not null,
  kind           text not null default 'class' check (kind in ('class','club')),
  name           text not null,
  grade_number   smallint,
  grade_letter   text not null default '',
  parent_club_id uuid references public.classes(id) on delete set null,
  subject        text not null default '',
  academic_year  text not null default '',
  custom_fields  jsonb not null default '{}',
  sort_order     integer not null default 0,
  unique (user_id, client_id)
);
create index classes_user_year_idx on public.classes (user_id, academic_year);

create table public.class_slots (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  period      smallint check (period > 0),
  start_time  time,
  end_time    time,
  sort_order  integer not null default 0,
  check (period is not null or start_time is not null)
);
create index class_slots_class_idx on public.class_slots (class_id);

create table public.students (
  id               uuid primary key,
  user_id          uuid not null references auth.users(id) on delete cascade,
  client_id        text not null,
  last_name        text not null default '',
  first_name       text not null default '',
  middle_name      text not null default '',
  status           text not null default 'active' check (status in ('active','archived')),
  is_homeschool    boolean not null default false,
  is_tutor_student boolean not null default false,
  custom_fields    jsonb not null default '{}',
  sort_order       integer not null default 0,
  unique (user_id, client_id)
);
create index students_user_idx on public.students (user_id, status);

create table public.student_classes (
  student_id uuid not null references public.students(id) on delete cascade,
  class_id   uuid not null references public.classes(id)  on delete cascade,
  sort_order integer not null default 0,
  primary key (student_id, class_id)
);
create index student_classes_class_idx on public.student_classes (class_id);

create table public.student_class_points (
  student_id uuid not null references public.students(id) on delete cascade,
  class_id   uuid not null references public.classes(id)  on delete cascade,
  points     integer not null default 0 check (points >= 0),
  primary key (student_id, class_id)
);

create table public.class_seating (
  class_id       uuid primary key references public.classes(id) on delete cascade,
  rows_count     smallint not null check (rows_count > 0),
  cols_count     smallint not null check (cols_count > 0),
  seats_per_desk smallint not null default 2 check (seats_per_desk > 0)
);
create table public.class_seats (
  class_id   uuid not null references public.class_seating(class_id) on delete cascade,
  row_idx    smallint not null check (row_idx  >= 0),
  col_idx    smallint not null check (col_idx  >= 0),
  seat_idx   smallint not null check (seat_idx >= 0),
  student_id uuid not null references public.students(id) on delete cascade,
  primary key (class_id, row_idx, col_idx, seat_idx),
  unique (class_id, student_id)
);

-- ---------------------------------------------------------------------
-- Режим репетитора
-- ---------------------------------------------------------------------
create table public.tutor_student_profiles (
  student_id   uuid primary key references public.students(id) on delete cascade,
  subject      text not null default '',
  level        text not null default '',
  goal         text not null default '',
  price        numeric(10,2),
  duration_min integer,
  color        text,
  format       text,
  start_date   date,
  phone        text not null default '',
  messenger    text not null default '',
  parent_name  text not null default '',
  parent_phone text not null default '',
  timezone     text not null default ''
);

create table public.tutor_student_slots (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.students(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time  time not null,
  sort_order  integer not null default 0,
  unique (student_id, day_of_week, start_time)
);

create table public.tutor_program_items (
  id         uuid primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  client_id  text not null,
  title      text not null,
  is_done    boolean not null default false,
  sort_order integer not null default 0
);
create index tutor_program_student_idx on public.tutor_program_items (student_id, sort_order);

create table public.tutor_payments (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  client_id  text not null,
  student_id uuid not null references public.students(id) on delete cascade,
  paid_on    date,
  amount     numeric(12,2) not null default 0,
  method     text not null default '',
  note       text not null default '',
  sort_order integer not null default 0,
  unique (user_id, client_id)
);
create index tutor_payments_student_idx on public.tutor_payments (student_id, paid_on);

-- ---------------------------------------------------------------------
-- Материалы, документы, шаблоны уроков (сами файлы — в Storage)
-- ---------------------------------------------------------------------
create table public.materials (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  client_id   text not null,
  filename    text not null default '',
  category    text not null default '',
  grade_level text,
  is_link     boolean not null default false,
  url         text,
  mime_type   text not null default '',
  size_bytes  bigint not null default 0,
  created_at  timestamptz,
  sort_order  integer not null default 0,
  unique (user_id, client_id)
);
create index materials_user_idx on public.materials (user_id, category);

create table public.work_documents (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  client_id  text not null,
  filename   text not null default '',
  category   text not null default 'Без категории',
  mime_type  text not null default '',
  size_bytes bigint not null default 0,
  created_at timestamptz,
  sort_order integer not null default 0,
  unique (user_id, client_id)
);

create table public.lesson_templates (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  client_id   text not null,
  name        text not null default '',
  grade_level text,
  topic       text not null default '',
  fields      jsonb not null default '{}',
  sort_order  integer not null default 0,
  unique (user_id, client_id)
);

create table public.lesson_template_materials (
  template_id uuid not null references public.lesson_templates(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  sort_order  integer not null default 0,
  primary key (template_id, material_id)
);

-- ---------------------------------------------------------------------
-- Планирование (КТП)
-- ---------------------------------------------------------------------
create table public.plan_topics (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  client_id      text not null,
  academic_year  text not null default '',
  grade_number   smallint,
  subject        text not null default '',
  theme          text not null default '',
  sort_order     integer not null default 0,
  source_federal boolean not null default false,
  unique (user_id, client_id)
);
create index plan_topics_group_idx on public.plan_topics (user_id, academic_year, grade_number, sort_order);

create table public.plan_entries (
  plan_topic_id uuid not null references public.plan_topics(id) on delete cascade,
  class_id      uuid not null references public.classes(id)     on delete cascade,
  planned_date  date,
  note          text not null default '',
  primary key (plan_topic_id, class_id)
);
create index plan_entries_class_idx on public.plan_entries (class_id, planned_date);

create table public.plan_entry_materials (
  plan_topic_id uuid not null,
  class_id      uuid not null,
  material_id   uuid not null references public.materials(id) on delete cascade,
  sort_order    integer not null default 0,
  primary key (plan_topic_id, class_id, material_id),
  foreign key (plan_topic_id, class_id) references public.plan_entries(plan_topic_id, class_id) on delete cascade
);

-- ручная отметка темы в классе: done — пройдена, current — текущая
create table public.plan_status (
  plan_topic_id uuid not null references public.plan_topics(id) on delete cascade,
  class_id      uuid not null references public.classes(id)     on delete cascade,
  status        text not null,
  primary key (plan_topic_id, class_id)
);

create table public.plan_calendars (
  class_id      uuid primary key references public.classes(id) on delete cascade,
  academic_year text not null default '',
  start_date    date,
  end_date      date,
  pattern       smallint[] not null default array[0,0,0,0,0,0]::smallint[]
);
create table public.plan_calendar_holidays (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.plan_calendars(class_id) on delete cascade,
  name       text not null default '',
  start_date date,
  end_date   date,
  sort_order integer not null default 0
);

-- ---------------------------------------------------------------------
-- Уроки
-- ---------------------------------------------------------------------
create table public.lessons (
  id                 uuid primary key,
  user_id            uuid not null references auth.users(id) on delete cascade,
  client_id          text not null,
  class_id           uuid references public.classes(id)  on delete cascade,
  tutor_student_id   uuid references public.students(id) on delete cascade,
  lesson_date        date,
  lesson_number      smallint,
  start_time         time,
  end_time           time,
  topic              text not null default '',
  custom_fields      jsonb not null default '{}',
  manual_status      text,
  manually_completed boolean not null default false,
  flag_practice      boolean not null default false,
  flag_test          boolean not null default false,
  hw_check           text,
  grade_max          numeric(8,2),
  announcement_text  text not null default '',
  ktp_topic_id       uuid references public.plan_topics(id)         on delete set null,
  tutor_topic_id     uuid references public.tutor_program_items(id) on delete set null,
  price              numeric(10,2),
  is_cancelled       boolean not null default false,
  cancel_reason      text not null default '',
  cancel_charged     boolean not null default false,
  is_archived        boolean not null default false,
  archived_at        date,
  sort_order         integer not null default 0,
  unique (user_id, client_id),
  constraint lessons_one_owner_ck check (num_nonnulls(class_id, tutor_student_id) = 1)
);
create index lessons_user_date_idx  on public.lessons (user_id, lesson_date);
create index lessons_class_date_idx on public.lessons (class_id, lesson_date) where class_id is not null;
create index lessons_tutor_date_idx on public.lessons (tutor_student_id, lesson_date) where tutor_student_id is not null;
create index lessons_ktp_idx        on public.lessons (ktp_topic_id) where ktp_topic_id is not null;
create index lessons_tutor_topic_idx on public.lessons (tutor_topic_id) where tutor_topic_id is not null;

create table public.lesson_attendance (
  lesson_id  uuid not null references public.lessons(id)  on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  present    boolean not null,
  primary key (lesson_id, student_id)
);
create index lesson_attendance_student_idx on public.lesson_attendance (student_id);

create table public.lesson_grades (
  lesson_id  uuid not null references public.lessons(id)  on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  value      text not null default '',
  comment    text not null default '',
  points     numeric(8,2),
  max_points numeric(8,2),
  primary key (lesson_id, student_id)
);
create index lesson_grades_student_idx on public.lesson_grades (student_id);

create table public.lesson_asked (
  lesson_id  uuid not null references public.lessons(id)  on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key (lesson_id, student_id)
);
create index lesson_asked_student_idx on public.lesson_asked (student_id);

create table public.lesson_behavior_notes (
  lesson_id  uuid not null references public.lessons(id)  on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  note       text not null default '',
  primary key (lesson_id, student_id)
);
create index lesson_behavior_student_idx on public.lesson_behavior_notes (student_id);

create table public.lesson_materials (
  lesson_id   uuid not null references public.lessons(id)   on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  sort_order  integer not null default 0,
  primary key (lesson_id, material_id)
);
create index lesson_materials_material_idx on public.lesson_materials (material_id);

-- ---------------------------------------------------------------------
-- Расписание, объявления, работа
-- ---------------------------------------------------------------------
create table public.schedule_blocks (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  client_id      text not null,
  reason         text not null default '',
  start_date     date,
  end_date       date,
  lesson_numbers smallint[] not null default array[]::smallint[],
  sort_order     integer not null default 0,
  unique (user_id, client_id)
);

create table public.formal_schedule (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  day_of_week   smallint not null check (day_of_week between 0 and 6),
  lesson_number smallint not null check (lesson_number > 0),
  class_id      uuid not null references public.classes(id) on delete cascade,
  sort_order    integer not null default 0,
  unique (user_id, day_of_week, lesson_number, class_id)
);

create table public.announcements (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  client_id  text not null,
  text       text not null default '',
  sort_order integer not null default 0,
  unique (user_id, client_id)
);

create table public.meetings (
  id           uuid primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  client_id    text not null,
  title        text not null default '',
  meeting_date date,
  meeting_time time,
  location     text not null default '',
  participants text not null default '',
  agenda       text not null default '',
  sort_order   integer not null default 0,
  unique (user_id, client_id)
);

create table public.work_tasks (
  id         uuid primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  client_id  text not null,
  title      text not null default '',
  due_date   date,
  priority   text not null default 'med',
  status     text not null default 'todo',
  notes      text not null default '',
  sort_order integer not null default 0,
  unique (user_id, client_id)
);

-- ---------------------------------------------------------------------
-- Активность в приложении (личный кабинет)
-- ---------------------------------------------------------------------
create table public.user_devices (
  user_id    uuid not null references auth.users(id) on delete cascade,
  device_id  text not null,
  label      text not null default '',
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (user_id, device_id)
);

-- Суточные итоги одного устройства. Клиент присылает абсолютные значения
-- за день, поэтому повторная отправка (после обрыва связи) ничего не задваивает.
create table public.activity_daily (
  user_id        uuid not null references auth.users(id) on delete cascade,
  day            date not null,
  device_id      text not null,
  sessions       integer not null default 0 check (sessions >= 0),
  active_seconds integer not null default 0 check (active_seconds between 0 and 86400),
  views          jsonb not null default '{}',      -- {"home": 3, "stats": 1}
  first_seen_at  timestamptz,
  last_seen_at   timestamptz,
  primary key (user_id, day, device_id)
);
create index activity_daily_day_idx on public.activity_daily (user_id, day desc);

-- ---------------------------------------------------------------------
-- Справочник федеральных программ (общий; наполняется из supabase/seed.sql)
-- ---------------------------------------------------------------------
create table public.federal_programs (
  id              text primary key,
  subject         text not null,
  grade           smallint not null,
  name            text not null,
  control_hours   numeric(6,2) not null default 0,
  practical_hours numeric(6,2) not null default 0
);
create index federal_programs_subject_idx on public.federal_programs (subject, grade);

create table public.federal_program_topics (
  program_id      text not null references public.federal_programs(id) on delete cascade,
  position        integer not null,
  title           text not null,
  control_hours   numeric(6,2) not null default 0,
  practical_hours numeric(6,2) not null default 0,
  primary key (program_id, position)
);

-- ---------------------------------------------------------------------
-- Данные по умолчанию для нового пользователя (аналог defaultData() в приложении)
-- ---------------------------------------------------------------------
create function private.seed_bells(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.bell_schedule (user_id, lesson_number, start_time, end_time)
  select p_user, n, s::time, e::time from (values
    (1,'08:30','09:10'),(2,'09:20','10:00'),(3,'10:20','11:00'),(4,'11:20','12:00'),
    (5,'12:10','12:50'),(6,'13:00','13:40'),(7,'13:50','14:30')) v(n, s, e)
  on conflict do nothing
$$;

create function private.seed_field_defs(p_user uuid, p_entity text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.custom_field_defs (user_id, entity_type, key, label, field_type, sort_order)
  select p_user, entity, key, label, ftype, ord from (values
    ('student','nickname',           'Никнейм (как называть в рассадке)', 'text',          1),
    ('student','birthDate',          'Дата рождения',                     'date',          2),
    ('student','developmentFeatures','Особенности развития',              'longtext',      3),
    ('student','learningFeatures',   'Особенности обучения',              'longtext',      4),
    ('student','strengths',          'Сильные стороны',                   'longtext',      5),
    ('student','difficulties',       'Трудности',                         'longtext',      6),
    ('student','notes',              'Информация и примечания',           'longtext',      7),
    ('class','headTeacher',          'Классный руководитель',             'colleagueLink', 1),
    ('class','features',             'Особенности класса',                'longtext',      2),
    ('class','notes',                'Примечания',                        'longtext',      3),
    ('class','observations',         'Педагогические наблюдения',         'longtext',      4),
    ('lesson','ktpNumber',           '№ по КТП',                          'number',        1),
    ('lesson','ktpDate',             'Дата по КТП',                       'date',          2),
    ('lesson','planText',            'План урока',                        'longtext',      3),
    ('lesson','stages',              'Запланированные этапы',             'longtext',      4),
    ('lesson','doneWhat',            'Что успели',                        'longtext',      5),
    ('lesson','notDone',             'Что не успели',                     'longtext',      6),
    ('lesson','homework',            'Домашнее задание',                  'longtext',      7),
    ('lesson','workedWell',          'Что сработало лучше',               'longtext',      8),
    ('lesson','difficult',           'Что было сложным',                  'longtext',      9),
    ('lesson','notes',               'Заметки',                           'longtext',     10),
    ('colleague','position',         'Должность / предмет',               'text',          1),
    ('colleague','birthDate',        'Дата рождения',                     'date',          2),
    ('colleague','phone',            'Телефон',                           'text',          3),
    ('colleague','email',            'Email',                             'text',          4),
    ('colleague','notes',            'Заметки',                           'longtext',      5)
  ) v(entity, key, label, ftype, ord)
  where p_entity is null or entity = p_entity
  on conflict do nothing
$$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
    values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  insert into public.sync_state (user_id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  perform private.seed_bells(new.id);
  perform private.seed_field_defs(new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Безопасность: RLS. Клиент может ТОЛЬКО ЧИТАТЬ свои строки.
-- Запись идёт через security definer функции (миграции 2 и 3).
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  -- таблицы со своим user_id
  direct text[] := array['sync_state','user_settings','bell_schedule','quarters','custom_field_defs',
    'colleagues','classes','students','tutor_payments','materials','work_documents','lesson_templates',
    'plan_topics','lessons','schedule_blocks','formal_schedule','announcements','meetings','work_tasks',
    'user_devices','activity_daily'];
  -- дочерние: таблица -> (колонка, родитель)
  child text[][] := array[
    ['class_slots','class_id','classes'],['class_seating','class_id','classes'],['class_seats','class_id','classes'],
    ['student_classes','student_id','students'],['student_class_points','student_id','students'],
    ['tutor_student_profiles','student_id','students'],['tutor_student_slots','student_id','students'],
    ['tutor_program_items','student_id','students'],
    ['lesson_template_materials','template_id','lesson_templates'],
    ['plan_entries','class_id','classes'],['plan_entry_materials','class_id','classes'],
    ['plan_status','class_id','classes'],['plan_calendars','class_id','classes'],
    ['plan_calendar_holidays','class_id','classes'],
    ['lesson_attendance','lesson_id','lessons'],['lesson_grades','lesson_id','lessons'],
    ['lesson_asked','lesson_id','lessons'],['lesson_behavior_notes','lesson_id','lessons'],
    ['lesson_materials','lesson_id','lessons']];
  i int;
begin
  foreach t in array direct loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
                   t || '_select_own', t);
  end loop;

  for i in 1 .. array_length(child, 1) loop
    execute format('alter table public.%I enable row level security', child[i][1]);
    execute format(
      'create policy %I on public.%I for select to authenticated using (exists (select 1 from public.%I p where p.id = %I and p.user_id = (select auth.uid())))',
      child[i][1] || '_select_own', child[i][1], child[i][3], child[i][2]);
  end loop;
end $$;

-- plan_calendars / plan_calendar_holidays ссылаются на classes по class_id — тот же шаблон подходит

alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter table public.federal_programs       enable row level security;
alter table public.federal_program_topics enable row level security;
create policy federal_programs_read on public.federal_programs       for select to authenticated using (true);
create policy federal_topics_read   on public.federal_program_topics for select to authenticated using (true);

-- Права: анонимному — ничего, вошедшему — чтение (а у profiles ещё правка имени)
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;   -- строки всё равно отсекает RLS
grant update (display_name) on public.profiles to authenticated;
alter default privileges in schema public revoke all on tables from anon;

-- ---------------------------------------------------------------------
-- Хранилище файлов: приватный бакет, у каждого пользователя своя папка <user_id>/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('user-files', 'user-files', false, 52428800)
on conflict (id) do nothing;

create policy "user-files: select own" on storage.objects for select to authenticated
  using (bucket_id = 'user-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user-files: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'user-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user-files: update own" on storage.objects for update to authenticated
  using (bucket_id = 'user-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "user-files: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'user-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
