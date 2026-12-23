/* Подключение к Supabase. Оба значения публичные (ключ anon защищён правилами доступа в БД),
   их безопасно хранить в репозитории. Оставьте пустыми — тогда облако отключено, дневник работает как раньше.
   Где взять: Supabase → Project Settings → API. Подробности: supabase/README.md */
window.TD_CLOUD={
 url:'',      // например: 'https://abcdefghijkl.supabase.co'
 anonKey:''   // ключ «anon public» (или «publishable»)
};
