-- Защита от перехвата аккаунта. Почта считается подтверждённой, только если у вошедшего есть и то и другое:
--   1) доступ к почте (сессия получена по коду или ссылке из письма),
--   2) пароль аккаунта.
-- Тот, кто зарегистрировал чужую почту, не получит письмо; владелец почты не знает чужой пароль
-- и подтвердит аккаунт только после смены пароля. account_status() больше ничего не подтверждает сам.

create or replace function public.account_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c private.email_confirmations; v_super boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  v_super := private.is_super(v_uid);
  perform private.blacklist_overdue();
  select * into c from private.email_confirmations where user_id = v_uid;
  return jsonb_build_object('confirmed', c.confirmed_at is not null, 'deadline', c.deadline, 'exempt', v_super,
    'blocked', c.confirmed_at is null and not v_super and exists (
      select 1 from private.email_blacklist b join auth.users u on lower(u.email) = b.email where u.id = v_uid));
end $$;

create function public.confirm_email(p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
                 where m ->> 'method' in ('otp', 'magiclink', 'recovery')) then
    raise exception 'need_email_code' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_uid
                 and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)) then
    raise exception 'wrong_password' using errcode = '42501';
  end if;
  update private.email_confirmations set confirmed_at = now()
  where user_id = v_uid and confirmed_at is null and (deadline >= now() or private.is_super(v_uid));
  -- при первом подтверждении завершаем все остальные входы в этот аккаунт
  if found and v_sid is not null then
    delete from auth.sessions where user_id = v_uid and id <> v_sid;
  end if;
  return public.account_status();
end $$;

revoke all on function public.confirm_email(text) from public, anon;
grant execute on function public.confirm_email(text) to authenticated;
