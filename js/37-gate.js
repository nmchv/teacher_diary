/* ===================== ВХОД ОБЯЗАТЕЛЕН =====================
   Без аккаунта дневник не открывается: поверх страницы окно входа и регистрации.
   Общий файл полной и мобильной версий; не зависит от данных дневника (D).
   Если сессия уже есть, дневник открывается и без интернета.
   Это защита интерфейса: данные в облаке защищают правила доступа в базе. */
const GATE_OWNER_KEY='teacher-diary-owner'; /* чьи записи лежат в этом браузере */
const GATE={box:null,mode:'in',busy:false,uid:null,waiting:[],account:null,note:'',agreed:{},verifyEmail:null,verifyPass:null};
/* Документы, без согласия с которыми аккаунт не создать. Файлы кладутся в docs/ (см. docs/README.md). */
const GATE_DOCS=[
 {key:'terms',file:'terms.pdf',title:'Пользовательское соглашение',label:'Принимаю пользовательское соглашение'},
 {key:'privacy',file:'privacy.pdf',title:'Политика обработки персональных данных',label:'Ознакомлен(а) с политикой обработки персональных данных'},
 {key:'consent',file:'consent.pdf',title:'Согласие на обработку персональных данных',label:'Даю согласие на обработку персональных данных'}
];
const gateAgreed=()=>GATE_DOCS.every(d=>GATE.agreed[d.key]);
const GATE_OAUTH_FAILED='Вход не завершён: окно закрыто или сервис вернул ошибку. Попробуйте ещё раз.';
const GATE_AGREE_MSG='Чтобы создать аккаунт, отметьте все три пункта о документах.';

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
  if(k.startsWith(LS_KEY)||k.startsWith(LS_KEY_V2)||k===CLOUD_META_KEY||k===ACTIVITY_KEY||k==='teacher-diary-research'||k==='teacher-diary-print-prefs')localStorage.removeItem(k);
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
 let failed='';
 try{if(await cloudVkFinish()==='cancelled')failed='Вход отменён или не завершён. Попробуйте ещё раз.'}catch(err){failed=gateErrText(err);if(err.code==='consent_required')GATE.mode='up'}
 if(cloudSession())await cloudCheckSession();
 if(cloudSession()){
  const ok=await gateClaim();
  if(ok){
   GATE.account=await cloudAccountStatus();
   if(!cloudOverdue(GATE.account)){gateWatch();return}
   GATE.mode='confirm';
  }else await cloudSignOut();
 }
 GATE.note=failed;
 await gateShow();
 gateWatch();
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
  document.documentElement.dataset.locked='1'; /* под окном ничего из дневника не видно */
  GATE.box=box;
  const note=GATE.note;GATE.note='';
  gateRender(note,note?'err':'');
  box.showModal();
 });
}
function gateClose(){
 const box=GATE.box;if(!box)return;
 GATE.box=null;box.close();box.remove();
 document.querySelectorAll('.gate-doc').forEach(d=>d.remove());
 delete document.documentElement.dataset.locked;
 GATE.waiting.splice(0).forEach(done=>done());
}
const gateHead=lead=>'<p class="gate-brand"><span>nm</span>chv</p><h1 id="gate-title">Дневник учителя</h1><p class="gate-lead">'+lead+'</p>';
function gateRender(msg,kind){
  if(GATE.mode==='confirm')return gateRenderConfirm(msg,kind);
  if(GATE.mode==='verify')return gateRenderVerify(msg,kind);
 const up=GATE.mode==='up',email=(GATE.box.querySelector('[name=email]')||{}).value||'';
 const keep=GATE.box.querySelector('[name=remember]'),remember=keep?keep.checked:cloudRemembered();
 GATE.box.innerHTML='<form class="gate-card" novalidate>'+
  gateHead(up?'Создайте аккаунт, чтобы открыть дневник.':'Войдите в аккаунт, чтобы открыть дневник.')+
  '<div class="gate-tabs"><button type="button" data-mode="in" aria-pressed="'+!up+'">Вход</button><button type="button" data-mode="up" aria-pressed="'+up+'">Регистрация</button></div>'+
  (up?'<label>Как к вам обращаться<input name="name" type="text" autocomplete="name" maxlength="60"></label>':'')+
  '<label>Почта<input name="email" type="email" autocomplete="email" required></label>'+
  '<label>Пароль'+(up?' (от 8 символов)':'')+'<input name="password" type="password" autocomplete="'+(up?'new-password':'current-password')+'" required></label>'+
  (up?'<p class="gate-hint">Подтвердите почту в течение 3 дней кодом из письма. До этого в облако не сохраняется, а после 3 дней почта блокируется.</p>':'')+
  '<label class="gate-check"><input name="remember" type="checkbox">Оставаться в системе</label>'+
  (up?'<fieldset class="gate-docs"><legend>Документы</legend>'+GATE_DOCS.map(d=>'<div class="gate-agree"><label class="gate-check"><input type="checkbox" data-agree="'+d.key+'"'+(GATE.agreed[d.key]?' checked':'')+'>'+d.label+'</label><button type="button" class="gate-link" data-doc="'+d.key+'" aria-label="Открыть: '+d.title+'">Открыть</button></div>').join('')+'</fieldset>':'')+
  '<p class="gate-msg" role="status"></p>'+
  '<button type="submit" class="gate-go">'+(up?'Создать аккаунт':'Войти')+'</button>'+
  (up?'':'<button type="button" class="gate-link">Забыли пароль?</button>')+
  '<p class="gate-or">или</p>'+
  '<div class="gate-oauth">'+
  '<button type="button" class="gate-vk" data-provider="vkid"><i class="gate-ico gate-ico-vk" aria-hidden="true"></i><span>'+(up?'Регистрация':'Войти')+' через ВКонтакте</span></button>'+
  '<button type="button" class="gate-okru" data-provider="ok_ru"><i class="gate-ico gate-ico-ok" aria-hidden="true"></i><span>'+(up?'Регистрация':'Войти')+' через Одноклассники</span></button></div>'+
  '</form>';
 const form=GATE.box.querySelector('form');
 form.elements.email.value=email;
 form.elements.remember.checked=remember;
 form.addEventListener('submit',gateSubmit);
 form.querySelectorAll('[data-agree]').forEach(c=>c.addEventListener('change',()=>{GATE.agreed[c.dataset.agree]=c.checked;if(gateAgreed())gateSay('')}));
 form.querySelectorAll('[data-doc]').forEach(b=>b.addEventListener('click',()=>gateShowDoc(GATE_DOCS.find(d=>d.key===b.dataset.doc))));
 form.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(GATE.busy)return;GATE.mode=b.dataset.mode;gateRender()}));
 const forgot=form.querySelector('.gate-link');if(forgot)forgot.addEventListener('click',gateForgot);
 form.querySelectorAll('[data-provider]').forEach(btn=>btn.addEventListener('click',async()=>{
  const provider=btn.dataset.provider; /* провайдер задаётся только нажатой кнопкой */
  cloudSetRemember(form.elements.remember.checked);
  if(up&&!gateAgreed())return gateSay(GATE_AGREE_MSG,'err');
  if(GATE.vkPopup)return GATE.vkPopup(provider); /* окно входа надо открыть прямо по нажатию, без await */
  try{await cloudVkStart(provider,up&&gateAgreed())}catch(err){gateSay(gateErrText(err),'err')}
 }));
 gateSay(msg||(navigator.onLine?'':'Нет интернета. Чтобы войти, нужна связь.'),kind||(navigator.onLine?'':'err'));
 gateOAuth(form);
}
/* ВКонтакте и Одноклассники — две отдельные кнопки, каждая открывает только свой способ. Библиотека лежит у нас (js/vendor) и грузится только для окна входа;
   пока её нет (и в приложении Android, где всплывающие окна не работают) кнопка переходит на сайт VK ID. */
let _vkSdk=null;
function gateVkSdk(){
 if(window.VKIDSDK)return Promise.resolve(window.VKIDSDK);
 return _vkSdk||(_vkSdk=new Promise((resolve,reject)=>{
  const s=document.createElement('script');
  s.src=cloudSiteUrl()+'js/vendor/vkid-sdk.js?v=2.6.14';
  s.onload=()=>window.VKIDSDK?resolve(window.VKIDSDK):reject(new Error('VK ID SDK'));
  s.onerror=()=>{_vkSdk=null;s.remove();reject(new Error('VK ID SDK не загрузился'))};
  document.head.appendChild(s);
 }));
}
async function gateOAuth(form){
 GATE.vkPopup=null;
 if(window.TDAndroid||!CLOUD_CFG.vkAppId||!navigator.onLine)return;
 try{
  const VKID=await gateVkSdk();
  if(!form.isConnected)return; /* пока грузилась, окно перерисовали */
  const v=cloudVkPrepare();
  const accept=()=>GATE.mode==='up'&&gateAgreed();
  VKID.Config.init({app:Number(CLOUD_CFG.vkAppId),redirectUrl:v.redirect,state:v.state,codeVerifier:v.verifier,
   responseMode:VKID.ConfigResponseMode.Callback,source:VKID.ConfigSource.LOWCODE,scope:'vkid.personal_info email'});
  GATE.vkPopup=provider=>VKID.Auth.login({provider})
   .then(p=>gateOAuthDone(p,Object.assign(v,{accept:accept()}),form.elements.remember.checked))
   .catch(err=>{console.warn('VK ID:',err);gateSay(GATE_OAUTH_FAILED,'err')}); /* в том числе закрытое окно входа */
 }catch(err){console.warn('VK ID:',err)}
}
async function gateOAuthDone(payload,v,remember){
 if(GATE.busy||!GATE.box)return;
 GATE.busy=true;gateSay('Подождите…');
 cloudSetRemember(remember);
 try{
  await cloudVkLogin(payload.code,payload.device_id,v);
  await gateEnter();
 }catch(err){
  if(err.code==='consent_required')GATE.mode='up';
  if(GATE.box)gateRender(gateErrText(err),'err');
 }
 finally{GATE.busy=false}
}
/* Три дня прошли, а почта не подтверждена: она в чёрном списке, дневник закрыт, пока её не уберёт администратор. */
function gateRenderConfirm(msg,kind){
 const email=(cloudUser()||{}).email||'';
 GATE.box.innerHTML='<form class="gate-card" novalidate>'+
  gateHead('Доступ к дневнику закрыт.')+
  '<p class="gate-hint gate-mail"></p>'+
  '<p class="gate-msg" role="status"></p>'+
  '<button type="button" class="gate-go" data-act="check">Проверить снова</button>'+
  '<button type="button" class="gate-link" data-act="out">Выйти</button></form>';
 GATE.box.querySelector('.gate-mail').textContent='Почту '+email+' не подтвердили за 3 дня, и она заблокирована. Разблокировать может только администратор.';
 GATE.box.querySelector('form').addEventListener('submit',ev=>ev.preventDefault());
 const on=(act,run)=>GATE.box.querySelector('[data-act='+act+']').addEventListener('click',run);
 on('check',async()=>{
  gateSay('Проверяем…');
  GATE.account=await cloudAccountStatus();
  if(cloudOverdue(GATE.account))gateSay('Пока заблокирована.','err');
  else{gateClose();gateBanner()}
 });
 on('out',async()=>{await cloudSignOut();GATE.mode='in';if(GATE.box)gateRender()});
 gateSay(msg,kind);
}
/* Регистрация: код из письма вводится прямо здесь, без входа в аккаунт. */
function gateRenderVerify(msg,kind){
  const email=GATE.verifyEmail||'';
  GATE.box.innerHTML='<form class="gate-card" novalidate>'+
   gateHead('Подтвердите почту')+
   '<p class="gate-hint">Мы отправили код на '+email+'. Введите его здесь.</p>'+
   '<label>Код из письма<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></label>'+
   '<p class="gate-msg" role="status"></p>'+
   '<button type="submit" class="gate-go">Подтвердить</button>'+
   '<button type="button" class="gate-link" data-act="send">Отправить код повторно</button>'+
   '</form>';
  const form=GATE.box.querySelector('form');
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();if(GATE.busy)return;
    const code=form.elements.code.value.replace(/\s/g,'');
    if(!/^\d{6,10}$/.test(code))return gateSay('Введите код из письма.','err');
    GATE.busy=true;gateSay('Проверяем…');
    try{
      await cloudVerifyCode(email,code);
      try{await cloudConfirmPassword(GATE.verifyPass)}catch(err){}
      await gateEnter();
      GATE.verifyEmail=null;GATE.verifyPass=null;
    }catch(err){gateSay(gateErrText(err),'err')}
    finally{GATE.busy=false}
  });
  GATE.box.querySelector('[data-act=send]').addEventListener('click',async()=>{
    try{await cloudSendConfirm(email);gateSay('Код отправлен на '+email+'.','ok')}
    catch(err){gateSay(gateErrText(err),'err')}
  });
  gateSay(msg,kind);
}
/* Пока почта не подтверждена — полоска с напоминанием. Скрыть её нельзя. */
function gateBanner(){
 let bar=document.getElementById('confirm-bar');
 const st=GATE.account,user=cloudUser();
 if(!st||st.confirmed||!user||GATE.box||typeof EMBED!=='undefined'&&EMBED){if(bar)bar.remove();return}
 if(bar)return;
 bar=document.createElement('div');bar.id='confirm-bar';bar.className='confirm-bar';bar.setAttribute('role','status');
 /* Код и пароль — на разных шагах: если поля стоят рядом, менеджер паролей принимает поле кода за логин
    и вписывает туда почту, а клавиатура не предлагает код из письма. */
 bar.innerHTML='<span></span><form novalidate><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Код из письма" aria-label="Код из письма">'+
  '<button type="submit">Подтвердить</button></form><button type="button" data-act="send">Отправить код</button>';
 const text=bar.querySelector('span');
 const until=new Date(st.deadline).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
 text.textContent='Подтвердите почту '+user.email+(st.exempt?'.':' до '+until+', иначе она будет заблокирована.')+' Введите код из письма. Письма нет — нажмите «Отправить код». Пока в облако не сохраняется.';
 const form=bar.querySelector('form');
 let step='code';
 const done=async()=>{
  GATE.account=await cloudAccountStatus(true);
  if(!GATE.account||!GATE.account.confirmed)return false;
  gateBanner();cloudSetState('sync');cloudSync({force:true});return true;
 };
 const askPassword=()=>{
  step='password';
  /* скрытое поле с почтой: менеджер паролей знает, от какого аккаунта нужен пароль */
  form.innerHTML='<input class="confirm-user" type="email" name="username" autocomplete="username" readonly tabindex="-1" aria-hidden="true">'+
   '<input name="password" type="password" autocomplete="current-password" placeholder="Ваш пароль" aria-label="Пароль">'+
   '<button type="submit">Подтвердить</button>';
  form.elements.username.value=user.email;
  bar.querySelector('[data-act=send]').hidden=true;
  text.textContent='Код принят. Теперь введите пароль от аккаунта '+user.email+'.';
  form.elements.password.focus();
 };
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(step==='code'){
   const code=form.elements.code.value.replace(/\s/g,'');
   if(!/^\d{6,10}$/.test(code)){text.textContent='Введите код из письма.';return}
   text.textContent='Проверяем…';
   try{
    await cloudVerifyCode(user.email,code);
    if(!await done())askPassword(); /* сервер без миграции 20261229 подтверждает по самому коду */
   }catch(err){text.textContent=gateErrText(err)}
   return;
  }
  const pass=form.elements.password.value;
  if(!pass){text.textContent='Введите пароль.';return}
  text.textContent='Проверяем…';
  try{
   await cloudConfirmPassword(pass);
   if(!await done())text.textContent='Подтвердить не получилось. Обновите страницу и запросите новый код.';
  }catch(err){text.textContent=gateErrText(err)}
 });
 bar.querySelector('[data-act=send]').addEventListener('click',async()=>{
  try{await cloudSendConfirm(user.email);text.textContent='Код отправлен на '+user.email+'. Введите его.'}
  catch(err){text.textContent=gateErrText(err)}
 });
 document.body.appendChild(bar);
}
/* timer: по расписанию спрашиваем только неподтверждённого; при запуске и возврате на вкладку — всегда,
   потому что администратор мог сбросить подтверждение. */
async function gateRecheck(timer){
 if(!GATE.uid||GATE.box||!cloudSession())return;
 if(timer===true&&GATE.account&&GATE.account.confirmed)return;
 GATE.account=await cloudAccountStatus(true);
 if(cloudOverdue(GATE.account)){GATE.mode='confirm';gateShow();gateBanner();return}
 gateBanner();
 if(GATE.account&&!GATE.account.confirmed)cloudSetState('unconfirmed');
}
function gateWatch(){
 gateBanner();
 gateRecheck();
 if(GATE.watching)return;GATE.watching=true;
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')gateRecheck()});
 setInterval(()=>gateRecheck(true),30000); /* подтвердить могли на другом устройстве */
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
 if(up&&!gateAgreed())return gateSay(GATE_AGREE_MSG,'err');
 GATE.busy=true;gateSay('Подождите…');
 cloudSetRemember(f.remember.checked);
 try{
   if(up){
    const r=await cloudSignUp(email,pass,f.name.value.trim());
    if(!r.confirmed){GATE.verifyEmail=email;GATE.verifyPass=pass;GATE.mode='verify';gateRender('Мы отправили код на '+email+'. Введите его здесь.','ok');return}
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
 GATE.account=await cloudAccountStatus();
 if(cloudOverdue(GATE.account)){GATE.mode='confirm';gateRender();return}
 gateClose();
 if(running){gateBanner();cloudSetState('sync');cloudSync({force:true});if(typeof tourAutoStart==='function')tourAutoStart()}
}
/* Документ открывается прямо здесь, поверх окна регистрации. Пока файла нет — так и пишем. */
async function gateShowDoc(doc){
 const box=document.createElement('dialog');
 box.className='gate gate-doc';box.setAttribute('aria-label',doc.title);
 box.innerHTML='<div class="gate-card"><h2></h2><div class="gate-doc-body"><p class="gate-hint" role="status">Ищем документ…</p></div><button type="button" class="gate-go">Закрыть</button></div>';
 box.querySelector('h2').textContent=doc.title;
 box.querySelector('.gate-go').addEventListener('click',()=>box.close());
 box.addEventListener('close',()=>box.remove());
 document.body.appendChild(box);box.showModal();
 const url=cloudSiteUrl()+'docs/'+doc.file,body=box.querySelector('.gate-doc-body');
 let found=false;
 try{found=(await fetch(url,{method:'HEAD',cache:'no-cache'})).ok}catch(err){}
 if(!found){body.firstElementChild.textContent='Ничего не найдено.';return}
 const link=document.createElement('a');
 link.href=url;link.target='_blank';link.rel='noopener';link.textContent='Открыть в отдельной вкладке';
 body.textContent='';body.append(link);
 /* встроенный просмотр PDF есть не везде (многие телефоны): там остаётся ссылка */
 if(navigator.pdfViewerEnabled!==false&&matchMedia('(min-width:700px)').matches){
  const frame=document.createElement('iframe');frame.src=url;frame.title=doc.title;body.append(frame);
 }
}
async function gateForgot(){
 const email=GATE.box.querySelector('[name=email]').value.trim();
 if(!gateEmailOk(email))return gateSay('Сначала введите почту выше.','err');
 try{await cloudRecover(email);gateSay('Если такая почта есть, мы отправили на неё ссылку для нового пароля.','ok')}
 catch(err){gateSay(gateErrText(err),'err')}
}
/* Вышли из аккаунта или сессия истекла — дневник снова закрывается. */
function gateLock(){if(CLOUD_ON&&GATE.uid&&!GATE.box){GATE.mode='in';gateShow();gateBanner()}}
window.addEventListener('storage',ev=>{
 /* в другой вкладке вошли под другим аккаунтом: записи в браузере уже его */
 if(ev.key===GATE_OWNER_KEY&&GATE.uid&&ev.newValue&&ev.newValue!==GATE.uid){location.reload();return}
 if(ev.key!==CLOUD_SESSION_KEY||!GATE.uid)return;
 const user=cloudUser();
 if(!user)gateLock();
 else if(user.id!==GATE.uid)location.reload();
 else if(GATE.mode!=='confirm')gateClose();
});
