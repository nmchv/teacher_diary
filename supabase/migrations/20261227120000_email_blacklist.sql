-- До подтверждения почты в облако не сохраняется. Не подтвердил за 3 дня — почта в чёрном списке:
-- дневник закрыт, зарегистрироваться с этой почтой нельзя, пока супер-администратор не уберёт её из списка.
-- Супер-администратора не блокируем: иначе снимать блокировку было бы некому.

create table private.email_blacklist (
  email      text primary key,                -- в нижнем регистре
  blocked_at timestamptz not null default now()
);

create function private.is_super(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.super_admin where user_id = p_user)
$$;

-- вносит в список всех, у кого вышел срок (расписание не нужно: вызывается перед каждым чтением списка)
create function private.blacklist_overdue() returns void
language sql security definer set search_path = '' as $$
  insert into private.email_blacklist (email, blocked_at)
  select lower(u.email), c.deadline
  from auth.users u join private.email_confirmations c on c.user_id = u.id
  where c.confirmed_at is null and c.deadline < now() and u.email is not null and not private.is_super(u.id)
  on conflict do nothing
$$;

-- в облако пишет только подтвердивший почту (триггер sync_state и права на файлы используют эту функцию)
create or replace function public.email_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.email_confirmations
                     where user_id = auth.uid() and confirmed_at is null)
$$;

-- удаление своих данных из облака (номер версии не растёт) остаётся доступным
create or replace function private.require_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.revision > old.revision and not public.email_ok() then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.account_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c private.email_confirmations; v_super boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  v_super := private.is_super(v_uid);
  perform private.blacklist_overdue();
  -- ссылка из письма после срока уже не подтверждает
  if exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
             where m ->> 'method' in ('otp', 'magiclink', 'recovery')) then
    update private.email_confirmations set confirmed_at = now()
    where user_id = v_uid and confirmed_at is null and (deadline >= now() or v_super);
  end if;
  select * into c from private.email_confirmations where user_id = v_uid;
  return jsonb_build_object('confirmed', c.confirmed_at is not null, 'deadline', c.deadline, 'exempt', v_super,
    'blocked', c.confirmed_at is null and not v_super and exists (
      select 1 from private.email_blacklist b join auth.users u on lower(u.email) = b.email where u.id = v_uid));
end $$;

-- спрашивает форма регистрации, чтобы показать понятное сообщение
create function public.email_blocked(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.email_blacklist where email = lower(trim(p_email)))
      or exists (select 1 from auth.users u join private.email_confirmations c on c.user_id = u.id
                 where lower(u.email) = lower(trim(p_email)) and c.confirmed_at is null and c.deadline < now()
                   and not private.is_super(u.id))
$$;

-- сама защита: заблокированную почту не зарегистрировать никаким способом
create function private.reject_blacklisted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.email_blacklist where email = lower(new.email)) then
    raise exception 'email_blocked';
  end if;
  return new;
end $$;
create trigger on_auth_user_blacklist before insert on auth.users
  for each row execute function private.reject_blacklisted();

-- удаление просроченного аккаунта не снимает блокировку
create function private.keep_blacklisted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.blacklist_overdue();
  return old;
end $$;
create trigger on_auth_user_keep_blacklist before delete on auth.users
  for each row execute function private.keep_blacklisted();

create function public.admin_list_blacklist() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  perform private.blacklist_overdue();
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'blockedAt', blocked_at) order by blocked_at desc)
                   from private.email_blacklist), '[]');
end $$;

-- убрать из списка; если аккаунт ещё есть, на подтверждение даётся ещё 3 дня
create function public.admin_unblock_email(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_super_admin();
  update private.email_confirmations c set deadline = now() + interval '3 days'
  from auth.users u
  where u.id = c.user_id and lower(u.email) = lower(trim(p_email)) and c.confirmed_at is null;
  delete from private.email_blacklist where email = lower(trim(p_email));
end $$;

revoke all on function private.is_super(uuid) from public, anon, authenticated;
revoke all on function private.blacklist_overdue() from public, anon, authenticated;
revoke all on function public.email_blocked(text) from public;
revoke all on function public.admin_list_blacklist() from public, anon;
revoke all on function public.admin_unblock_email(text) from public, anon;
grant execute on function public.email_blocked(text) to anon, authenticated, service_role;
grant execute on function public.admin_list_blacklist() to authenticated;
grant execute on function public.admin_unblock_email(text) to authenticated;
