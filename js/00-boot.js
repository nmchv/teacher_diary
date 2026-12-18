/* ===================== ЭКРАН ЗАГРУЗКИ =====================
   Разметка лежит прямо в index.html, чтобы экран был виден до загрузки скриптов.
   Boot.run выполняет шаги по очереди и ждёт каждый из них, в том числе асинхронный:
   сюда позже встают подключение к БД и вход в аккаунт (см. 27-init.js). */
const Boot=(()=>{
 const MIN_VISIBLE_MS=600; /* чтобы экран не мигал на быстрой загрузке */
 const el=id=>document.getElementById(id);
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 /* пока идёт загрузка, страница под экраном недоступна с клавиатуры */
 const lock=on=>document.querySelectorAll('body>header,#app,nmchv-footer,#assistant-toggle').forEach(n=>{n.inert=on});

 function status(text,done,total){
  el('boot-status').textContent=text;
  if(total)el('boot-bar').style.width=Math.round(done/total*100)+'%';
 }
 async function run(steps){
  lock(true);
  const started=performance.now();
  for(let i=0;i<steps.length;i++){
   status(steps[i].text,i,steps.length);
   await pause(16); /* даём браузеру отрисовать подпись */
   await steps[i].run();
  }
  status('Готово',1,1);
  clearTimeout(window.bootWatchdog);
  await pause(Math.max(0,MIN_VISIBLE_MS-(performance.now()-started)));
  lock(false);
  const screen=el('boot-screen');
  screen.classList.add('boot-hidden');
  setTimeout(()=>screen.remove(),300);
  document.documentElement.dataset.ready='1';
 }
 /* Остаёмся на экране загрузки и предлагаем действия: [{label,run,primary}] */
 function fail(title,text,actions){
  clearTimeout(window.bootWatchdog);
  lock(true);
  const screen=el('boot-screen');
  screen.classList.add('boot-failed');
  screen.setAttribute('role','alertdialog');
  status(title);
  window.bootContacts();
  el('boot-slow-title').textContent='Связаться с разработчиком';
  el('boot-slow-text').textContent='';
  el('boot-text').textContent=text;
  el('boot-actions').replaceChildren(...actions.map(a=>{
   const b=document.createElement('button');
   b.type='button';b.textContent=a.label;if(a.primary)b.className='primary';
   b.addEventListener('click',a.run);
   return b;
  }));
 }
 /* Экран загрузки уже в работающем дневнике: исходная разметка из index.html после старта удалена,
    поэтому здесь собирается такая же. Шаги те же, что у run: [{text,run}].
    Если шаг упал, экран закрывается, а ошибка уходит вызывающему. */
 async function show(steps){
  const screen=document.createElement('div');
  screen.className='boot-screen';
  screen.setAttribute('role','status');screen.setAttribute('aria-live','polite');
  screen.innerHTML='<div class="boot-box"><div class="boot-art" aria-hidden="true"><svg viewBox="0 0 132 132" fill="none"><rect x="6" y="6" width="120" height="120" rx="28" fill="#111318" stroke="#252A34" stroke-width="2"/></svg>'+
   '<svg class="boot-sun" viewBox="0 0 132 132" fill="none" stroke="#5B8DEF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="66" cy="66" r="14"/><path d="M66 30v10M66 92v10M30 66h10M92 66h10M40.5 40.5l7 7M84.5 84.5l7 7M40.5 91.5l7-7M84.5 47.5l7-7"/></svg></div>'+
   '<p class="boot-tag">LOADING</p><div class="boot-title">Дневник учителя</div><div class="boot-status"></div>'+
   '<div class="boot-track" aria-hidden="true"><span class="boot-bar"></span></div><div class="boot-brand"><span>nm</span>chv</div></div>';
  const label=screen.querySelector('.boot-status'),bar=screen.querySelector('.boot-bar');
  const set=(text,done,total)=>{label.textContent=text;bar.style.width=Math.round(done/total*100)+'%'};
  screen.classList.add('boot-hidden'); /* появляется плавно */
  document.body.appendChild(screen);
  void screen.offsetWidth;
  screen.classList.remove('boot-hidden');
  lock(true);
  const started=performance.now();
  try{
   for(let i=0;i<steps.length;i++){
    set(steps[i].text,i,steps.length);
    await pause(16);
    await steps[i].run();
   }
   set('Готово',1,1);
   await pause(Math.max(0,MIN_VISIBLE_MS-(performance.now()-started)));
  }finally{
   lock(false);
   screen.classList.add('boot-hidden');
   setTimeout(()=>screen.remove(),300);
  }
  await pause(300); /* дожидаемся, пока экран растает: дальше можно показывать страницу */
 }
 return {run,fail,status,show};
})();
