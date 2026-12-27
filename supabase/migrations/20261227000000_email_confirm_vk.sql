-- Подтверждение почты в течение 3 дней и вход через ВКонтакте.
-- В Supabase «Confirm email» выключается: пользователь входит сразу, а подтверждением считается
-- вход по ссылке из письма (в токене тогда стоит способ входа otp).

create table private.email_confirmations (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  deadline     timestamptz not null default now() + interval '3 days',
  confirmed_at timestamptz
);
-- уже зарегистрированным даём 3 дня с момента установки
insert into private.email_confirmations (user_id) select id from auth.users;

create function private.start_email_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.email_confirmations (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_confirmation after insert on auth.users
  for each row execute function private.start_email_confirmation();

create function public.account_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c private.email_confirmations;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
             where m ->> 'method' in ('otp', 'magiclink', 'recovery')) then
    update private.email_confirmations set confirmed_at = now() where user_id = v_uid and confirmed_at is null;
  end if;
  select * into c from private.email_confirmations where user_id = v_uid;
  return jsonb_build_object('confirmed', c.confirmed_at is not null, 'deadline', c.deadline);
end $$;

create function public.email_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.email_confirmations
                     where user_id = auth.uid() and confirmed_at is null and deadline < now())
$$;

-- после срока без подтверждения в облако писать нельзя (читать и удалить аккаунт можно)
create function private.require_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.email_ok() then raise exception 'email_not_confirmed' using errcode = '42501'; end if;
  return new;
end $$;
create trigger sync_state_require_email before update on public.sync_state
  for each row execute function private.require_email();
create policy "user-files: confirmed email to insert" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'user-files' or public.email_ok());
create policy "user-files: confirmed email to update" on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'user-files' or public.email_ok());

-- связь аккаунта с ВКонтакте; доступна только функции vk-auth (service_role)
create table private.vk_accounts (
  vk_id   text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade
);
create function public.vk_find_user(p_vk_id text) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from private.vk_accounts where vk_id = p_vk_id
$$;
create function public.vk_link_user(p_vk_id text, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.vk_accounts (vk_id, user_id) values (p_vk_id, p_user);
  update private.email_confirmations set confirmed_at = now() where user_id = p_user;
end $$;

revoke all on function public.account_status() from public, anon;
revoke all on function public.email_ok() from public, anon;
revoke all on function public.vk_find_user(text) from public, anon, authenticated;
revoke all on function public.vk_link_user(text, uuid) from public, anon, authenticated;
grant execute on function public.account_status() to authenticated;
grant execute on function public.email_ok() to authenticated;
grant execute on function public.vk_find_user(text) to service_role;
grant execute on function public.vk_link_user(text, uuid) to service_role;
