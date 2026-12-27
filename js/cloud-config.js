/* Подключение к Supabase. Оба значения публичные (ключ anon защищён правилами доступа в БД),
   их безопасно хранить в репозитории. Оставьте пустыми — тогда облако отключено, дневник работает как раньше.
   Где взять: Supabase → Project Settings → API. Подробности: supabase/README.md */
window.TD_CLOUD={
 url:'https://lvfsfzqispsfwjldnwsu.supabase.co',
 anonKey:'sb_publishable_X_CaDv8esndoUf1hMJenow_ZbC5z_PN',
 /* ID приложения VK ID (публичный). Пусто — кнопка ВКонтакте сообщает, что вход не настроен. */
 vkAppId:'54993840'
};
