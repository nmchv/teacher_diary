-- Все аккаунты заново подтверждают почту кодом из письма и паролем (public.confirm_email).
-- 3 дня отсчитываются не от установки миграции, а от первого захода в дневник после неё:
-- иначе тот, кто не заходил несколько дней, попал бы в чёрный список, ничего не увидев.
-- Не затрагиваются: аккаунты VK ID (у них нет пароля) и почты из чёрного списка (остаются заблокированными).

-- сначала фиксируем тех, у кого прежний срок уже вышел: сброс не должен их разблокировать
select private.blacklist_overdue();

alter table private.email_confirmations add column restart boolean not null default false;

update private.email_confirmations c
set confirmed_at = null, deadline = 'infinity', restart = true
from auth.users u
where u.id = c.user_id
  and not exists (select 1 from private.vk_accounts v where v.user_id = c.user_id)
  and not exists (select 1 from private.email_blacklist b where b.email = lower(u.email));

create or replace function public.account_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c private.email_confirmations; v_super boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  v_super := private.is_super(v_uid);
  perform private.blacklist_overdue();
  update private.email_confirmations set deadline = now() + interval '3 days', restart = false
  where user_id = v_uid and restart;
  select * into c from private.email_confirmations where user_id = v_uid;
  return jsonb_build_object('confirmed', c.confirmed_at is not null, 'deadline', c.deadline, 'exempt', v_super,
    'blocked', c.confirmed_at is null and not v_super and exists (
      select 1 from private.email_blacklist b join auth.users u on lower(u.email) = b.email where u.id = v_uid));
end $$;
