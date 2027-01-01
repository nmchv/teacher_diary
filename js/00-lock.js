/* ===================== БЛОКИРОВКА ИЗ ПАНЕЛИ АДМИНИСТРАТОРА =====================
   Свой скрипт в составе приложения: кэшируется service worker и не зависит от чужого сайта.
   Спрашивает get_app_lock() при запуске, каждые 20 секунд и при возвращении на вкладку.
   Последнее «заблокировано» запоминается и действует без сети, пока сервер не ответит «открыто».
   Сервер: supabase/migrations/20270101000000_admin_panel.sql. */
(function(){
 const KEY='teacher-diary-lock',cfg=window.TD_CLOUD||{};
 if(!cfg.url||!cfg.anonKey)return;
 let box=null,state=null,busy=false;

 function show(message){
  if(!box){
   box=document.createElement('dialog');
   box.id='app-lock';
   box.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding:32px 24px;box-sizing:border-box;background:#08090B;color:#F4F5F7;font:16px/1.6 system-ui,sans-serif;text-align:center;overflow:auto';
   const title=document.createElement('h1'),text=document.createElement('p');
   title.textContent='Дневник временно закрыт';
   title.style.cssText='font-size:28px;margin:25vh 0 12px';
   text.style.cssText='max-width:480px;margin:0 auto;color:#9299A7;white-space:pre-line;overflow-wrap:anywhere';
   box.append(title,text);
   box.addEventListener('cancel',ev=>ev.preventDefault());
   box.addEventListener('close',()=>{if(state&&state.locked&&box)box.showModal()});
  }
  box.querySelector('p').textContent=message||'Доступ приостановлен администратором. Ваши данные сохранены.';
  if(!box.isConnected)document.documentElement.appendChild(box);
  if(!box.open)box.showModal();
 }
 function apply(next){
  state=next;
  if(next.locked)show(next.message);
  else if(box){const old=box;box=null;old.close();old.remove()}
 }
 async function check(){
  if(busy)return;busy=true;
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),8000);
  try{
   const res=await fetch(cfg.url+'/rest/v1/rpc/get_app_lock',{method:'POST',cache:'no-store',signal:stop.signal,
    headers:{apikey:cfg.anonKey,'Content-Type':'application/json'},body:'{}'});
   if(res.ok){
    const data=await res.json(),next={locked:data.locked===true,message:String(data.message||'')};
    try{localStorage.setItem(KEY,JSON.stringify(next))}catch(err){}
    apply(next);
   }
  }catch(err){/* нет сети — остаётся последнее известное состояние */}
  finally{clearTimeout(timer);busy=false}
 }

 try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&saved.locked)apply(saved)}catch(err){}
 check();
 setInterval(check,20000);
 addEventListener('online',check);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
})();
