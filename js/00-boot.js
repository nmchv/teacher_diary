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
 return {run,fail,status};
})();
