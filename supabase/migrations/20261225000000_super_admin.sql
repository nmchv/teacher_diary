-- =====================================================================
--  Миграция 4: супер-администратор и уведомления
--
--    * Супер-администратор один. Назначается только из SQL Editor:
--        select private.set_super_admin('ваша@почта');
--    * Функции admin_* проверяют это на сервере: другим пользователям они
--      отвечают отказом, что бы ни происходило в браузере.
--    * Уведомление видят все пользователи, пока не нажмут «Прочитано».
-- =====================================================================

create table private.super_admin (
  one     boolean primary key default true check (one),   -- в таблице не больше одной строки
  user_id uuid not null references auth.users(id) on delete cascade
);

create function private.set_super_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'Пользователь % не найден: сначала зарегистрируйтесь в дневнике', p_email; end if;
  insert into private.super_admin (one, user_id) values (true, v_id)
  on conflict (one) do update set user_id = excluded.user_id;
end $$;
revoke all on function private.set_super_admin(text) from public, anon, authenticated;

create function public.am_i_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.super_admin where user_id = auth.uid())
$$;

create function private.require_super_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.am_i_super_admin() then
    raise exception 'Нужны права супер-администратора' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Пользователи и их данные
-- ---------------------------------------------------------------------
create function public.admin_list_users() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', u.id, 'email', u.email,
      'name', coalesce(nullif(s.teacher_name, ''), p.display_name, ''),
      'school', coalesce(s.school_name, ''),
      'createdAt', u.created_at,
      'lastActiveAt', (select max(a.last_seen_at) from public.activity_daily a where a.user_id = u.id),
      'classes',  (select count(*) from public.classes  c where c.user_id = u.id),
      'students', (select count(*) from public.students t where t.user_id = u.id),
      'lessons',  (select count(*) from public.lessons  l where l.user_id = u.id)
    ) order by u.created_at)
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.user_settings s on s.user_id = u.id
  ), '[]');
end $$;

-- Чтение и запись данных пользователя идут через те же export_backup / import_backup:
-- на время вызова auth.uid() указывает на выбранного пользователя.
create function public.admin_get_user(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old text := coalesce(current_setting('request.jwt.claim.sub', true), ''); v_res jsonb;
begin
  perform private.require_super_admin();
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'Пользователь не найден'; end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_res := public.export_backup();
  perform set_config('request.jwt.claim.sub', v_old, true);
  return v_res;
end $$;

create function public.admin_import_user(p_user uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old text := coalesce(current_setting('request.jwt.claim.sub', true), ''); v_res jsonb;
begin
  perform private.require_super_admin();
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'Пользователь не найден'; end if;
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_res := public.import_backup(p_payload, null, true, 'super-admin');
  perform set_config('request.jwt.claim.sub', v_old, true);
  return v_res;
end $$;

create function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  if p_user = auth.uid() then raise exception 'Свой аккаунт здесь удалить нельзя'; end if;
  delete from auth.users where id = p_user;
end $$;

-- Файлы пользователей: супер-администратор читает и удаляет
create policy "user-files: super admin select" on storage.objects for select to authenticated
  using (bucket_id = 'user-files' and public.am_i_super_admin());
create policy "user-files: super admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'user-files' and public.am_i_super_admin());

-- ---------------------------------------------------------------------
-- Уведомления. Таблицы закрыты полностью, доступ только через функции.
-- ---------------------------------------------------------------------
create table public.notifications (
  id         bigint generated always as identity primary key,
  title      text not null check (length(title) between 1 and 120),
  body       text not null default '' check (length(body) <= 2000),
  created_at timestamptz not null default now()
);
create table public.notification_reads (
  notification_id bigint not null references public.notifications(id) on delete cascade,
  user_id         uuid   not null references auth.users(id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (notification_id, user_id)
);
alter table public.notifications      enable row level security;
alter table public.notification_reads enable row level security;
revoke all on public.notifications, public.notification_reads from anon, authenticated;

create function public.get_notifications() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'createdAt', n.created_at) order by n.id desc), '[]')
  from public.notifications n
  where auth.uid() is not null
    and not exists (select 1 from public.notification_reads r where r.notification_id = n.id and r.user_id = auth.uid())
$$;

create function public.dismiss_notification(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_reads (notification_id, user_id)
  select n.id, auth.uid() from public.notifications n where n.id = p_id and auth.uid() is not null
  on conflict do nothing
$$;

create function public.admin_send_notification(p_title text, p_body text default '') returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform private.require_super_admin();
  insert into public.notifications (title, body) values (trim(p_title), trim(coalesce(p_body, ''))) returning id into v_id;
  return v_id;
end $$;

create function public.admin_list_notifications() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'createdAt', n.created_at,
      'reads', (select count(*) from public.notification_reads r where r.notification_id = n.id)) order by n.id desc)
    from public.notifications n), '[]');
end $$;

create function public.admin_delete_notification(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  delete from public.notifications where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- Права: только вошедшие пользователи
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.am_i_super_admin()', 'public.admin_list_users()', 'public.admin_get_user(uuid)',
    'public.admin_import_user(uuid, jsonb)', 'public.admin_delete_user(uuid)',
    'public.get_notifications()', 'public.dismiss_notification(bigint)',
    'public.admin_send_notification(text, text)', 'public.admin_list_notifications()',
    'public.admin_delete_notification(bigint)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function private.require_super_admin() from public, anon, authenticated;
