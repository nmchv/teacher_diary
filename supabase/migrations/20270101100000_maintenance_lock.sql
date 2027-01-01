-- =====================================================================
--  Блокировка данных на время технических работ. Включается из панели nmchv admin
--  вместе с заглушкой обслуживания. Файл можно выполнять повторно.
--  Супер-администратор проходит: под ним можно чинить и проверять.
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

-- Второй рубеж: на все таблицы с RLS, в том числе для Realtime
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and rowsecurity loop
    execute format('drop policy if exists app_lock on public.%I', t.tablename);
    execute format('create policy app_lock on public.%I as restrictive for all to anon, authenticated
      using (public.app_is_open()) with check (public.app_is_open())', t.tablename);
  end loop;
end $$;

revoke all on function public.get_app_lock() from public;
grant execute on function public.get_app_lock() to anon, authenticated, service_role;
revoke all on function public.td_pre_request() from public;
grant execute on function public.td_pre_request() to anon, authenticated, service_role;
revoke all on function public.app_is_open() from public;
grant execute on function public.app_is_open() to anon, authenticated, service_role;
revoke all on function public.admin_set_app_lock(boolean, text) from public, anon;
grant execute on function public.admin_set_app_lock(boolean, text) to authenticated;

alter role authenticator set pgrst.db_pre_request = 'public.td_pre_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
