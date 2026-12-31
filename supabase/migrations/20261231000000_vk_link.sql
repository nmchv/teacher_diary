-- Привязка входа через ВКонтакте и Одноклассники к существующему аккаунту.
-- У одного аккаунта может быть несколько профилей VK ID; один профиль — только у одного аккаунта.
alter table private.vk_accounts drop constraint if exists vk_accounts_user_id_key;
alter table private.vk_accounts add column if not exists provider text not null default 'vkid';

-- Только для функции vk-auth. В отличие от vk_link_user, почту НЕ подтверждает,
-- а к неподтверждённому аккаунту ничего не привязывает.
create or replace function public.vk_attach_user(p_vk_id text, p_user uuid, p_provider text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if not exists (select 1 from private.email_confirmations where user_id = p_user and confirmed_at is not null)
     and not private.is_super(p_user) then
    return 'link_unconfirmed';
  end if;
  insert into private.vk_accounts (vk_id, user_id, provider) values (p_vk_id, p_user, p_provider)
    on conflict (vk_id) do nothing;
  select user_id into v_owner from private.vk_accounts where vk_id = p_vk_id;
  return case when v_owner = p_user then 'ok' else 'vk_linked_elsewhere' end;
end $$;

revoke all on function public.vk_attach_user(text, uuid, text) from public, anon, authenticated;
grant execute on function public.vk_attach_user(text, uuid, text) to service_role;
