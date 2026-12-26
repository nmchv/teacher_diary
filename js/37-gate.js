/* ===================== ВХОД ОБЯЗАТЕЛЕН =====================
   Без аккаунта дневник не открывается: поверх страницы окно входа и регистрации.
   Общий файл полной и мобильной версий; не зависит от данных дневника (D).
   Если сессия уже есть, дневник открывается и без интернета.
   Это защита интерфейса: данные в облаке защищают правила доступа в базе. */
const GATE_OWNER_KEY='teacher-diary-owner'; /* чьи записи лежат в этом браузере */
const GATE={box:null,mode:'in',busy:false,uid:null,waiting:[]};

function gateHasLocalData(){
 let raw=null;
 try{raw=localStorage.getItem(LS_KEY)||localStorage.getItem(LS_KEY_V2)}catch(err){}
 if(!raw)return false;
 try{
  const d=JSON.parse(raw);
  return ['classes','students','lessons','materials','workTasks','announcements','colleagues'].some(k=>d[k]&&d[k].length);
 }catch(err){return true} /* повреждённые данные тоже чужому не отдаём */
}
async function gateWipeLocal(){
 await fileStoreClear();
 await cloudBaseClear();
 Object.keys(localStorage).forEach(k=>{
  if(k.startsWith(LS_KEY)||k.startsWith(LS_KEY_V2)||k===CLOUD_META_KEY||k===ACTIVITY_KEY||k==='teacher-diary-print-prefs')localStorage.removeItem(k);
 });
}
/* Пускает вошедшего к записям этого браузера. false — пользователь передумал, 'wiped' — чужие записи удалены. */
async function gateClaim(){
 const user=cloudUser(),meta=cloudMeta();
 let owner=null;try{owner=localStorage.getItem(GATE_OWNER_KEY)}catch(err){}
 owner=owner||meta.uid||null;
 let result=true;
 if(owner&&owner!==user.id&&gateHasLocalData()){
  const lost=meta.dirty?' У того аккаунта есть изменения, не отправленные в облако: они пропадут. Чтобы сохранить их, отмените и войдите под тем аккаунтом.':'';
  if(!await uiConfirm('В этом браузере лежат записи другого аккаунта. Удалить их отсюда и открыть ваш дневник?'+lost))return false;
  await gateWipeLocal();result='wiped';
 }
 localStorage.setItem(GATE_OWNER_KEY,user.id);
 GATE.uid=user.id;
 return result;
}

/* Ждёт, пока в дневник войдут. */
async function authGate(){
 if(!CLOUD_ON)return;
 if(cloudSession()){
  const ok=await gateClaim();
  if(ok)return;
  await cloudSignOut();
 }
 await gateShow();
}
function gateShow(){
 return new Promise(resolve=>{
  GATE.waiting.push(resolve);
  if(GATE.box)return;
  clearTimeout(window.bootWatchdog);
  const box=document.createElement('dialog');
  box.id='gate';box.className='gate';
  box.setAttribute('aria-labelledby','gate-title');
  box.addEventListener('cancel',ev=>ev.preventDefault()); /* Esc не закрывает */
  box.addEventListener('close',()=>{if(GATE.box===box)box.showModal()});
  document.body.appendChild(box);
  GATE.box=box;
  gateRender();
  box.showModal();
 });
}
function gateClose(){
 const box=GATE.box;if(!box)return;
 GATE.box=null;box.close();box.remove();
 GATE.waiting.splice(0).forEach(done=>done());
}
function gateRender(msg,kind){
 const up=GATE.mode==='up',email=(GATE.box.querySelector('[name=email]')||{}).value||'';
 GATE.box.innerHTML='<form class="gate-card" novalidate>'+
  '<p class="gate-brand"><span>nm</span>chv</p><h1 id="gate-title">Дневник учителя</h1>'+
  '<p class="gate-lead">'+(up?'Создайте аккаунт, чтобы открыть дневник.':'Войдите в аккаунт, чтобы открыть дневник.')+'</p>'+
  '<div class="gate-tabs"><button type="button" data-mode="in" aria-pressed="'+!up+'">Вход</button><button type="button" data-mode="up" aria-pressed="'+up+'">Регистрация</button></div>'+
  (up?'<label>Как к вам обращаться<input name="name" type="text" autocomplete="name" maxlength="60"></label>':'')+
  '<label>Почта<input name="email" type="email" autocomplete="email" required></label>'+
  '<label>Пароль'+(up?' (от 8 символов)':'')+'<input name="password" type="password" autocomplete="'+(up?'new-password':'current-password')+'" required></label>'+
  '<p class="gate-msg" role="status"></p>'+
  '<button type="submit" class="gate-go">'+(up?'Создать аккаунт':'Войти')+'</button>'+
  (up?'':'<button type="button" class="gate-link">Забыли пароль?</button>')+
  '</form>';
 const form=GATE.box.querySelector('form');
 form.elements.email.value=email;
 form.addEventListener('submit',gateSubmit);
 form.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(GATE.busy)return;GATE.mode=b.dataset.mode;gateRender()}));
 const forgot=form.querySelector('.gate-link');if(forgot)forgot.addEventListener('click',gateForgot);
 gateSay(msg||(navigator.onLine?'':'Нет интернета. Чтобы войти в первый раз, нужна связь.'),kind||(navigator.onLine?'':'err'));
}
function gateSay(msg,kind){
 const el=GATE.box&&GATE.box.querySelector('.gate-msg');
 if(el){el.textContent=msg||'';el.className='gate-msg '+(kind||'')}
}
const gateEmailOk=v=>/^\S+@\S+\.\S+$/.test(v);
const gateErrText=err=>err instanceof CloudOffline?'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.':(err.message||'Не получилось.');
async function gateSubmit(ev){
 ev.preventDefault();if(GATE.busy)return;
 const f=ev.target.elements,email=f.email.value.trim(),pass=f.password.value,up=GATE.mode==='up';
 if(!gateEmailOk(email))return gateSay('Введите адрес почты.','err');
 if(up&&pass.length<8)return gateSay('Пароль — не меньше 8 символов.','err');
 if(!pass)return gateSay('Введите пароль.','err');
 GATE.busy=true;gateSay('Подождите…');
 try{
  if(up){
   const r=await cloudSignUp(email,pass,f.name.value.trim());
   if(!r.confirmed){GATE.mode='in';gateRender('Мы отправили письмо со ссылкой. Подтвердите почту и войдите.','ok');return}
  }else await cloudSignIn(email,pass);
  await gateEnter();
 }catch(err){gateSay(gateErrText(err),'err')}
 finally{GATE.busy=false}
}
async function gateEnter(){
 const before=GATE.uid,ok=await gateClaim();
 if(!ok){await cloudSignOut();gateSay('Войдите под тем аккаунтом, чьи записи лежат в этом браузере.','err');return}
 /* дневник уже открыт с чужими записями в памяти: начинаем заново */
 if(before&&(ok==='wiped'||before!==cloudUser().id)){location.reload();return}
 const running=!!before;
 gateClose();
 if(running){cloudSetState('sync');cloudSync({force:true})}
}
async function gateForgot(){
 const email=GATE.box.querySelector('[name=email]').value.trim();
 if(!gateEmailOk(email))return gateSay('Сначала введите почту выше.','err');
 try{await cloudRecover(email);gateSay('Если такая почта есть, мы отправили на неё ссылку для нового пароля.','ok')}
 catch(err){gateSay(gateErrText(err),'err')}
}
/* Вышли из аккаунта или сессия истекла — дневник снова закрывается. */
function gateLock(){if(CLOUD_ON&&GATE.uid&&!GATE.box){GATE.mode='in';gateShow()}}
window.addEventListener('storage',ev=>{
 if(ev.key!==CLOUD_SESSION_KEY||!GATE.uid)return;
 const user=cloudUser();
 if(!user)gateLock();
 else if(user.id!==GATE.uid)location.reload();
 else gateClose();
});
