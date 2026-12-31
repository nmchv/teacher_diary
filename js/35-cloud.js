/* ===================== ОБЛАКО (Supabase): вход, синхронизация, активность =====================
   Дневник по-прежнему работает на localStorage и без интернета. Облако — копия «как резервная»,
   которая подтягивается сама: после каждого изменения (с задержкой), при появлении сети и при открытии.
   Библиотек не нужно: используется обычный fetch к Auth / PostgREST / Storage Supabase.
   Все записи в БД идут только через функции import_backup / record_activity (см. supabase/migrations). */

const CLOUD_CFG=window.TD_CLOUD||{};
const CLOUD_ON=!!(CLOUD_CFG.url&&CLOUD_CFG.anonKey);
const CLOUD_SESSION_KEY='teacher-diary-cloud-session';
const CLOUD_META_KEY='teacher-diary-cloud-meta';
const ACTIVITY_KEY='teacher-diary-activity';
const CLOUD_BUCKET='user-files';
const CLOUD_REMEMBER_KEY='teacher-diary-remember'; /* «Оставаться в системе» */
const CLOUD_ACCOUNT_KEY='teacher-diary-account';   /* подтверждена ли почта: {uid,confirmed,deadline} */
const CLOUD_VK_KEY='teacher-diary-vk';             /* проверочные значения на время ухода на сайт ВК */

/* state: off — облако не настроено; out — не вошли; idle — всё отправлено; wait — есть неотправленное;
   sync — идёт обмен; unconfirmed — почта не подтверждена, в облако не пишем; offline — нет сети; conflict — нужно решение; error — сбой */
const CLOUD={deferred:false,linkNote:'',state:CLOUD_ON?'out':'off',error:'',lastSync:null,pendingPull:false,applying:false,recovery:false,stats:null};
let _cloudTimer=null,_cloudBusy=false,_cloudAgain=false;
/* Свои правки уходят через CLOUD_PUSH_DELAY после сохранения, чужие проверяются раз в CLOUD_POLL_MS. */
const CLOUD_PUSH_DELAY=800,CLOUD_POLL_MS=5000;

function cloudLsGet(key){try{return JSON.parse(localStorage.getItem(key))}catch(err){return null}}
function cloudLsSet(key,val){try{localStorage.setItem(key,JSON.stringify(val));return true}catch(err){return false}}
/* Сессия лежит в localStorage («Оставаться в системе») или в sessionStorage — тогда она живёт,
   пока открыта вкладка, и при следующем заходе нужно войти снова. */
function cloudTabSession(){try{return JSON.parse(sessionStorage.getItem(CLOUD_SESSION_KEY))}catch(err){return null}}
function cloudSession(){return cloudTabSession()||cloudLsGet(CLOUD_SESSION_KEY)}
function cloudRemembered(){try{return localStorage.getItem(CLOUD_REMEMBER_KEY)==='1'}catch(err){return false}}
function cloudSetRemember(on){try{localStorage.setItem(CLOUD_REMEMBER_KEY,on?'1':'0')}catch(err){}}
function cloudDropSession(){
 try{sessionStorage.removeItem(CLOUD_SESSION_KEY)}catch(err){}
 try{localStorage.removeItem(CLOUD_SESSION_KEY)}catch(err){}
}
function cloudPutSession(s,remember){
 cloudDropSession();
 if(remember)cloudLsSet(CLOUD_SESSION_KEY,s);
 else try{sessionStorage.setItem(CLOUD_SESSION_KEY,JSON.stringify(s))}catch(err){}
}
/* Адрес дневника без /m/: сюда возвращают письма и ВКонтакте. */
/* В приложении Android страницы лежат внутри него, поэтому ссылки из писем и вход через ВК ведут на сайт. */
function cloudSiteUrl(){if(window.TDAndroid)return 'https://www.teacher.nmchv.ru/';return location.origin+location.pathname.replace(/m\/(index\.html)?$/,'').replace(/index\.html$/,'')}
function cloudUser(){let s=cloudSession();return s&&s.user?s.user:null}
function cloudMeta(){let m=cloudLsGet(CLOUD_META_KEY);return m&&typeof m==='object'?m:{}}
function cloudSetMeta(patch){let m=Object.assign(cloudMeta(),patch);cloudLsSet(CLOUD_META_KEY,m);return m}
function cloudDeviceId(){
 let m=cloudMeta();
 if(!m.device){
  let id=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  m=cloudSetMeta({device:id});
 }
 return m.device;
}
function cloudDeviceLabel(){
 let ua=navigator.userAgent||'',b=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Браузер';
 let o=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'';
 return b+(o?' · '+o:'');
}

/* ---------- сеть ---------- */
class CloudOffline extends Error{}
class CloudPostponed extends Error{}
class CloudAuthError extends Error{constructor(m,code){super(m);this.code=code||''}}
const CLOUD_ERR={
 invalid_credentials:'Неверная почта или пароль.',user_already_exists:'Такая почта уже зарегистрирована. Войдите.',
 email_exists:'Такая почта уже зарегистрирована. Войдите.',weak_password:'Пароль слишком простой: нужно не меньше 8 символов.',
 email_not_confirmed:'Почта не подтверждена. Введите код из письма.',over_request_rate_limit:'Слишком много попыток. Подождите минуту.',
 over_email_send_rate_limit:'Письмо уже отправляли. Подождите минуту.',validation_failed:'Проверьте адрес почты.',same_password:'Новый пароль совпадает со старым.',
 signup_disabled:'Регистрация отключена.',otp_expired:'Код неверный или устарел. Запросите новый.',
 email_blocked:'Эта почта заблокирована: её не подтвердили за 3 дня. Разблокировать может только администратор.',
 consent_required:'Такого аккаунта ещё нет. Отметьте согласие с документами и нажмите кнопку регистрации через ВКонтакте или Одноклассники.',
 vk_linked_elsewhere:'Этот профиль уже привязан к другому аккаунту дневника.',link_unconfirmed:'Сначала подтвердите почту этого аккаунта.',
 vk_email_taken:'Такая почта уже зарегистрирована. Войдите по почте и паролю, затем привяжите соцсеть в личном кабинете.',vk_failed:'Вход через VK ID или Одноклассники не подтверждён. Попробуйте ещё раз.'
};
async function cloudRaw(path,opts,token){
 opts=opts||{};
 let headers=Object.assign({apikey:CLOUD_CFG.anonKey,Authorization:'Bearer '+(token||CLOUD_CFG.anonKey)},opts.headers||{});
 let body=opts.body;
 if(body!==undefined&&!(body instanceof Blob)&&typeof body!=='string'){body=JSON.stringify(body);headers['Content-Type']='application/json'}
 let resp;
 try{resp=await fetch(CLOUD_CFG.url.replace(/\/$/,'')+path,{method:opts.method||'GET',headers,body})}
 catch(err){throw new CloudOffline('нет связи')}
 return resp;
}
async function cloudErrFrom(resp){
 let j=null;try{j=await resp.json()}catch(err){}
 let code=j&&(j.error_code||j.code)||'';
 let msg=CLOUD_ERR[code]||(j&&(j.msg||j.message||j.error_description||j.error))||('Ошибка '+resp.status);
 return new CloudAuthError(msg,code||String(resp.status));
}
function cloudStoreSession(j,refresh){
 if(!j||!j.access_token)return null;
 let s={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),
  user:{id:j.user&&j.user.id,email:j.user&&j.user.email,name:j.user&&j.user.user_metadata&&j.user.user_metadata.display_name||''}};
 cloudPutSession(s,refresh?!cloudTabSession():cloudRemembered());return s;
}
/* Токен обновляется заранее. Нет сети — работаем со старым, отправка просто отложится. */
async function cloudToken(){
 let s=cloudSession();if(!s)throw new CloudAuthError('нужно войти','no_session');
 if(s.expires_at-60>Date.now()/1000)return s.access_token;
 let resp=await cloudRaw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}});
 if(!resp.ok){
  if(resp.status>=500)throw new CloudOffline('сервер недоступен');
  cloudDropSession();
  cloudSetState('out');
  if(typeof gateLock==='function')gateLock();
  throw new CloudAuthError('Сессия истекла. Войдите снова.','session_expired');
 }
 let j=await resp.json();
 if(j.user&&s.user&&s.user.name){j.user.user_metadata=Object.assign({display_name:s.user.name},j.user.user_metadata)}
 cloudStoreSession(j,true);
 return j.access_token;
}
async function cloudRpc(name,args){
 let token=await cloudToken();
 let resp=await cloudRaw('/rest/v1/rpc/'+name,{method:'POST',body:args||{}},token);
 if(resp.status>=500)throw new CloudOffline('сервер недоступен');
 if(!resp.ok){let e=await cloudErrFrom(resp);if(resp.status===401){e.code='session_expired'}throw e}
 let t=await resp.text();return t?JSON.parse(t):null;
}

/* ---------- вход, регистрация, выход ---------- */
/* Кому показать экскурсию: тому, кто только что зарегистрировался (отметку снимает сам рассказ). */
const CLOUD_TOUR_KEY='teacher-diary-tour-new';
function cloudMarkNewUser(email){try{localStorage.setItem(CLOUD_TOUR_KEY,String(email||'').toLowerCase())}catch(err){}}
async function cloudSignUp(email,password,name){
 const check=await cloudRaw('/rest/v1/rpc/email_blocked',{method:'POST',body:{p_email:email}});
 if(check.ok&&await check.json()===true)throw new CloudAuthError(CLOUD_ERR.email_blocked,'email_blocked');
 let resp=await cloudRaw('/auth/v1/signup',{method:'POST',body:{email,password,data:{display_name:name||'',agreements_accepted_at:new Date().toISOString()}}});
 if(!resp.ok)throw await cloudErrFrom(resp);
 let j=await resp.json();
 cloudMarkNewUser(email);
 if(j&&j.access_token){
  cloudStoreSession(j);
  /* пустили сразу — отправляем письмо, по ссылке из которого почта считается подтверждённой */
  try{await cloudSendConfirm(email)}catch(err){console.warn('Письмо для подтверждения:',err)}
  return{confirmed:true};
 }
 return{confirmed:false};
}
async function cloudSignIn(email,password){
 let resp=await cloudRaw('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
 if(!resp.ok)throw await cloudErrFrom(resp);
 cloudStoreSession(await resp.json());
}
async function cloudSendConfirm(email){
 let resp=await cloudRaw('/auth/v1/otp?redirect_to='+encodeURIComponent(cloudSiteUrl()),{method:'POST',body:{email,create_user:false}});
 if(!resp.ok)throw await cloudErrFrom(resp);
}
/* Подтверждение почты в два шага: код из письма доказывает доступ к ящику, пароль — что аккаунт ваш. */
async function cloudVerifyCode(email,code){
 let resp=await cloudRaw('/auth/v1/verify',{method:'POST',body:{type:'email',email,token:code}});
 if(!resp.ok)throw await cloudErrFrom(resp);
 cloudStoreSession(await resp.json(),true);
}
async function cloudConfirmPassword(password){
 try{await cloudRpc('confirm_email',{p_password:password})}
 catch(err){if(/wrong_password/.test(err.message))throw new CloudAuthError('Неверный пароль. Забыли его — выйдите и нажмите «Забыли пароль?».','wrong_password');throw err}
}
/* Проверяет у сервера, что сохранённая сессия ещё действует. Без сети верим сохранённой. */
function cloudWithin(ms,promise){return Promise.race([promise,new Promise((r,no)=>setTimeout(()=>no(new CloudOffline('долго нет ответа')),ms))])}
async function cloudCheckSession(){
 if(!navigator.onLine)return;
 try{
  await cloudWithin(6000,(async()=>{
   const token=await cloudToken();
   const resp=await cloudRaw('/auth/v1/user',{},token);
   if(resp.status===401||resp.status===403)cloudDropSession();
  })());
 }catch(err){console.warn('Проверка входа:',err)}
}
/* Подтверждена ли почта. null — узнать не у кого, ограничений нет. */
async function cloudAccountStatus(fresh){
 const user=cloudUser();if(!user)return null;
 let saved=cloudLsGet(CLOUD_ACCOUNT_KEY);
 if(!saved||saved.uid!==user.id)saved=null;
 /* fresh: спросить сервер, даже если раньше почта была подтверждена — подтверждение могли сбросить */
 if(!navigator.onLine||!fresh&&saved&&saved.confirmed)return saved;
 try{
  const r=await cloudWithin(6000,cloudRpc('account_status'));
  if(!r||typeof r.confirmed!=='boolean')return saved;
  saved={uid:user.id,confirmed:r.confirmed,deadline:r.deadline,blocked:r.blocked===true,exempt:r.exempt===true};
  cloudLsSet(CLOUD_ACCOUNT_KEY,saved);
 }catch(err){console.warn('Подтверждение почты:',err)}
 return saved;
}
const cloudOverdue=st=>!!(st&&!st.confirmed&&!st.exempt&&(st.blocked||Date.now()>Date.parse(st.deadline)));
/* Почта вошедшего точно не подтверждена: в облако ничего не пишем. */
function cloudUnconfirmed(){
 const user=cloudUser(),st=cloudLsGet(CLOUD_ACCOUNT_KEY);
 return !!(user&&st&&st.uid===user.id&&!st.confirmed);
}

/* ---------- вход через ВКонтакте (VK ID, PKCE; код меняет на сессию функция supabase/functions/vk-auth) ---------- */
const cloudB64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
/* Проверочные значения одного входа. Лежат в sessionStorage: если VK вернёт не в окно виджета,
   а переходом на сайт, вход завершит cloudVkFinish. */
function cloudVkPrepare(accept,extra){
 const random=()=>cloudB64(crypto.getRandomValues(new Uint8Array(48)));
 const v=Object.assign({verifier:random(),state:random(),redirect:cloudSiteUrl(),accept:!!accept},extra);
 sessionStorage.setItem(CLOUD_VK_KEY,JSON.stringify(v));
 return v;
}
/* link — привязать способ входа к уже открытому аккаунту, а не входить заново. */
async function cloudVkStart(provider,accept,link){
 if(!CLOUD_CFG.vkAppId)throw new CloudAuthError('Вход через VK ID пока не настроен.','vk_off');
 if(!navigator.onLine)throw new CloudOffline('нет связи');
 const v=cloudVkPrepare(accept,{provider:provider||'vkid',link:link&&cloudUser()?cloudUser().id:''});
 const challenge=cloudB64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v.verifier)));
 (link?window.top:window).location.assign('https://id.vk.ru/authorize?'+new URLSearchParams({response_type:'code',client_id:CLOUD_CFG.vkAppId,redirect_uri:v.redirect,
  state:v.state,code_challenge:challenge,code_challenge_method:'S256',scope:'vkid.personal_info email',
  /* то же, что добавляет официальный виджет VK ID */
  provider:provider||'vkid',prompt:'login',sdk_type:'vkid',v:'2.6.14',app_id:CLOUD_CFG.vkAppId}));
}
/* Код VK ID (ВКонтакте или Одноклассники) меняет на сессию только сервер: браузеру он на слово не верит. */
async function cloudVkLogin(code,deviceId,v){
 const body={code,device_id:deviceId,state:v.state,code_verifier:v.verifier,redirect_uri:v.redirect,accept:!!v.accept};
 if(v.link){
  /* привязка: владение аккаунтом доказывает открытая сессия, владение профилем — код VK ID */
  if(!cloudUser()||cloudUser().id!==v.link)throw new CloudAuthError('Привязка отменена: сначала войдите в аккаунт, к которому привязываете.','link_session');
  const r=await cloudRaw('/functions/v1/vk-auth',{method:'POST',body:Object.assign(body,{link:true,provider:v.provider})},await cloudToken());
  if(!r.ok)throw await cloudErrFrom(r);
  return;
 }
 let resp=await cloudRaw('/functions/v1/vk-auth',{method:'POST',body});
 if(!resp.ok)throw await cloudErrFrom(resp);
 const link=await resp.json();
 resp=await cloudRaw('/auth/v1/verify',{method:'POST',body:{type:'magiclink',token_hash:link.token_hash}});
 if(!resp.ok)throw await cloudErrFrom(resp);
 const session=await resp.json(),made=Date.parse(session.user&&session.user.created_at);
 cloudStoreSession(session);
 if(Math.abs(Date.now()-made)<120000)cloudMarkNewUser(session.user.email);
}
/* Вернулись с сайта ВК. false — это обычный заход. */
async function cloudVkFinish(){
 let q=new URLSearchParams(location.search),v=null;
 try{v=JSON.parse(sessionStorage.getItem(CLOUD_VK_KEY))}catch(err){}
 if(q.get('payload'))try{q=new URLSearchParams(JSON.parse(q.get('payload')))}catch(err){}
 if(!v||q.get('state')!==v.state&&!(q.get('error')&&!q.get('state')))return false;
 sessionStorage.removeItem(CLOUD_VK_KEY);
 history.replaceState(null,'',location.pathname);
 if(!q.get('code')){ /* отменили на сайте ВК или сервис вернул ошибку */
  if(v.link)CLOUD.linkNote='Привязка отменена или не завершена.';
  return 'cancelled';
 }
 try{await cloudVkLogin(q.get('code'),q.get('device_id'),v)}
 catch(err){if(!v.link)throw err;CLOUD.linkNote=err.message;return false}
 if(v.link)CLOUD.linkNote=(v.provider==='ok_ru'?'Одноклассники':'ВКонтакте')+': способ входа привязан.';
 return true;
}
async function cloudRecover(email){
 let resp=await cloudRaw('/auth/v1/recover?redirect_to='+encodeURIComponent(cloudSiteUrl()),{method:'POST',body:{email}});
 if(!resp.ok)throw await cloudErrFrom(resp);
}
async function cloudSetPassword(password){
 let token=await cloudToken();
 let resp=await cloudRaw('/auth/v1/user',{method:'PUT',body:{password}},token);
 if(!resp.ok)throw await cloudErrFrom(resp);
 /* пароль сменили по ссылке из письма: доступ к почте и пароль есть, можно подтвердить */
 if(cloudUnconfirmed())try{await cloudRpc('confirm_email',{p_password:password})}catch(err){console.warn('Подтверждение почты:',err)}
}
async function cloudSignOut(){
 let s=cloudSession();
 if(s){try{await cloudRaw('/auth/v1/logout',{method:'POST'},s.access_token)}catch(err){}}
 cloudDropSession();
 CLOUD.stats=null;CLOUD.error='';cloudSetState('out');
 if(typeof gateLock==='function')gateLock();
}
/* Ссылка из письма (подтверждение почты / сброс пароля) приходит в #access_token=… */
function cloudReadHash(){
 if(!CLOUD_ON||!/access_token=/.test(location.hash))return;
 let q=new URLSearchParams(location.hash.slice(1));
 let at=q.get('access_token');if(!at)return;
 let user=null;
 try{user=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(at.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch(err){}
 const old=cloudSession();
 cloudPutSession({access_token:at,refresh_token:q.get('refresh_token'),expires_at:Number(q.get('expires_at'))||Math.floor(Date.now()/1000)+Number(q.get('expires_in')||3600),
  user:{id:user&&user.sub,email:user&&user.email,name:user&&user.user_metadata&&user.user_metadata.display_name||''}},cloudRemembered()||!!(old&&!cloudTabSession()&&old.user&&user&&old.user.id===user.sub));
 CLOUD.recovery=q.get('type')==='recovery';
 history.replaceState(null,'',location.pathname+location.search);
}

/* ---------- состояние ---------- */
function cloudSetState(st,err){
 if(st!=='out'&&st!=='off'&&cloudUnconfirmed()){st='unconfirmed';err=''}
 CLOUD.state=st;CLOUD.error=err||'';
 let btn=document.getElementById('cloud-btn');
 if(btn){btn.dataset.state=st;btn.title=cloudStateText()}
 if(typeof S!=='undefined'&&S&&S.view==='account'&&typeof accRefreshStatus==='function')accRefreshStatus();
}
function cloudStateText(){
 return({off:'Облако не настроено',out:'Вы не вошли — данные хранятся только в этом браузере',idle:'Всё сохранено в облаке',wait:'Есть изменения, отправим при подключении',
  sync:'Синхронизация…',unconfirmed:'Почта не подтверждена — в облако не сохраняется',offline:'Нет сети — отправим, когда появится',conflict:'Нужно выбрать, какую версию оставить',error:'Ошибка синхронизации'})[CLOUD.state]||'';
}

/* ---------- что считать «данными» ---------- */
function cloudHasLocalData(){
 if(typeof D==='undefined'||!D)return false;
 return D.classes.length+D.students.length+D.lessons.length+(D.materials||[]).length+(D.workTasks||[]).length+(D.announcements||[]).length>0;
}
/* Что можно не загружать в облако (D.settings.cloudSkip). lists — разделы данных; needs — что отключается вместе:
   без классов и учеников облако не может хранить уроки и планирование. */
const CLOUD_GROUPS=[
 {key:'roster',label:'Классы, кружки и ученики',note:'вместе с оплатами',lists:['classes','students','tutorPayments','transfers'],needs:['lessons','planning']},
 {key:'lessons',label:'Уроки',note:'с оценками и посещаемостью',lists:['lessons']},
 {key:'planning',label:'Планирование уроков',lists:['planKtp','planStatus','planEntries','planLessons','federalKtp','planCalendar']},
 {key:'library',label:'Библиотека уроков',lists:['lessonTemplates']},
 {key:'materials',label:'Материалы и их файлы',lists:['materials']},
 {key:'colleagues',label:'Коллеги',lists:['colleagues']},
 {key:'announcements',label:'Объявления',lists:['announcements']},
 {key:'work',label:'Совещания, задачи и документы',lists:['meetings','workTasks','documents']},
 {key:'profile',label:'Личные данные профиля',note:'ФИО, школа, контакты',lists:[]}
];
const PROFILE_SETTINGS=['teacherName','schoolName','profile'];
const cloudSkipOf=d=>(d&&d.settings&&d.settings.cloudSkip)||{};
/* Копия данных без того, что пользователь не разрешил загружать. */
function cloudFilter(data){
 const skip=cloudSkipOf(data);
 if(!CLOUD_GROUPS.some(g=>skip[g.key]))return data;
 const out=Object.assign({},data,{settings:Object.assign({},data.settings)});
 CLOUD_GROUPS.forEach(g=>{if(skip[g.key])g.lists.forEach(k=>{if(out[k]!==undefined)out[k]=k==='planCalendar'?{}:[]})});
 if(skip.roster)out.settings.formalSchedule=[];
 if(skip.profile)PROFILE_SETTINGS.forEach(k=>delete out.settings[k]);
 return out;
}
/* При получении из облака: то, чего там намеренно нет, берём из этого браузера. */
function cloudKeepLocal(remote,local){
 const skip=cloudSkipOf(remote);
 if(!local||!CLOUD_GROUPS.some(g=>skip[g.key]))return remote;
 CLOUD_GROUPS.forEach(g=>{if(skip[g.key])g.lists.forEach(k=>{if(local[k]!==undefined)remote[k]=local[k]})});
 const set=remote.settings,mine=local.settings||{};
 if(skip.roster)set.formalSchedule=mine.formalSchedule||[];
 if(skip.profile)PROFILE_SETTINGS.forEach(k=>{if(mine[k]!==undefined)set[k]=mine[k]});
 /* ссылки на незагружаемое облако не хранит — возвращаем их из местной копии */
 const relink=(list,keys)=>{
  const byId=new Map((local[list]||[]).map(x=>[x.id,x]));
  (remote[list]||[]).forEach(x=>{const old=byId.get(x.id);if(old)keys.forEach(k=>{if(old[k]!==undefined)x[k]=old[k]})});
 };
 if(skip.materials){
  relink('lessons',['materialIds']);relink('lessonTemplates',['materialIds']);
  const at=x=>x.ktpId+'|'+x.classId,byKey=new Map((local.planEntries||[]).map(x=>[at(x),x]));
  (remote.planEntries||[]).forEach(x=>{const old=byKey.get(at(x));if(old)x.materials=old.materials});
 }
 if(skip.planning)relink('lessons',['ktpId']);
 return remote;
}
function cloudBuildPayload(){
 let print=null;try{print=JSON.parse(localStorage.getItem('teacher-diary-print-prefs'))}catch(err){}
 return{app:'teacher-diary',version:3,exportedAt:new Date().toISOString(),D:cloudFilter(D),extras:{printPrefs:print||{},tourSeen:localStorage.getItem('teacher-diary-tour')==='seen'}};
}
function cloudMarkDirty(){
 if(CLOUD.applying)return;
 let m=cloudMeta();
 cloudSetMeta({dirty:true,seq:(m.seq||0)+1});
 if(CLOUD_ON&&cloudSession()){
  if(CLOUD.state!=='conflict')cloudSetState(navigator.onLine?'wait':'offline');
  cloudSchedule(CLOUD_PUSH_DELAY);
 }
}
/* Служебные отметки (когда ассистент давал совет) — не повод отправлять весь дневник заново. */
function cloudQuietSave(){
 const was=CLOUD.applying;CLOUD.applying=true;
 try{save()}finally{CLOUD.applying=was}
}
function cloudSchedule(ms){clearTimeout(_cloudTimer);_cloudTimer=setTimeout(()=>cloudSync(),ms)}

/* Пользователь восстановил локальную копию: она заменяет облачную без вопросов.
   Отметка переживает перезагрузку, поэтому срабатывает и после работы без интернета. */
function cloudMarkReplace(){
 cloudSetMeta({replace:Date.now()});
 cloudMarkDirty();
 cloudSync();
}

/* ---------- синхронизация ---------- */
function cloudSyncLocked(fn){
 if(navigator.locks&&navigator.locks.request)return navigator.locks.request('teacher-diary-cloud-sync',fn);
 return fn();
}
async function cloudSync(opts){
 opts=opts||{};
 if(!CLOUD_ON||!cloudSession())return;
 if(_cloudBusy){_cloudAgain=true;return}
 if(!navigator.onLine){cloudSetState('offline');return}
 _cloudBusy=true;clearTimeout(_cloudTimer);
 if(CLOUD.state!=='conflict'||opts.resolve)cloudSetState('sync');
 try{
  await cloudSyncLocked(()=>cloudSyncInner(opts));
 }catch(err){
  if(err instanceof CloudPostponed){/* состояние «нужно решение» уже выставлено */}
  else if(err instanceof CloudOffline)cloudSetState('offline');
  else if(/email_not_confirmed/.test(err&&err.message)){cloudSetState('unconfirmed');if(typeof gateRecheck==='function')gateRecheck()}
  else if(err instanceof CloudAuthError&&(err.code==='session_expired'||err.code==='no_session'))cloudSetState('out');
  else{console.warn('Синхронизация:',err);cloudSetState('error',err&&err.message||'сбой')}
 }finally{_cloudBusy=false}
 /* пока шёл обмен, сохранили что-то ещё — отправляем следом */
 const again=_cloudAgain;_cloudAgain=false;
 if(CLOUD.pendingPull)cloudSchedule(3000);
 else if((again||cloudMeta().dirty)&&(CLOUD.state==='idle'||CLOUD.state==='wait'))cloudSchedule(CLOUD_PUSH_DELAY);
}
/* Открыта форма или набирается текст: чужие данные сейчас подставлять нельзя, пропадёт набранное. */
function cloudUiBusy(){
 /* раздел, открытый в рамке мобильной версии: там тоже может быть набранный текст */
 const frame=document.querySelector('iframe.frame');
 try{if(frame&&frame.contentWindow.cloudUiBusy&&frame.contentWindow.cloudUiBusy())return true}catch(err){}
 if(typeof S!=='undefined'&&S.lessonModal&&S.lessonModal.mode==='edit')return true;
 if(['modal','present'].some(id=>{const n=document.getElementById(id);return !!(n&&n.firstElementChild)}))return true;
 if(document.body.classList.contains('tour-open')||document.querySelector('dialog.ui-dialog[open]'))return true;
 const a=document.activeElement;
 if(!a)return false;
 if(a.isContentEditable)return true;
 return a.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file])')&&a.value!==a.defaultValue;
}
/* Лёгкая проверка «не появилось ли новое на другом устройстве»: один маленький запрос. */
async function cloudPoll(){
 if(!cloudSession()||!navigator.onLine||document.visibilityState!=='visible'||_cloudBusy||CLOUD.state==='conflict')return;
 const m=cloudMeta(),user=cloudUser();
 if(cloudUnconfirmed())return;
 if(CLOUD.state==='unconfirmed'){cloudSync();return} /* только что подтвердили */
 if(m.dirty||m.replace||m.uid!==user.id){cloudSync();return}
 try{
  const st=await cloudRpc('get_sync_status');
  if((Number(st.revision)||0)>(cloudMeta().rev||0)){if(!cloudUiBusy())cloudSync()}
  else if(CLOUD.state==='offline'||CLOUD.state==='error')cloudSetState('idle');
 }catch(err){if(err instanceof CloudOffline)cloudSetState('offline')}
}
async function cloudSyncInner(opts){
 let user=cloudUser(),st=await cloudRpc('get_sync_status'),remote=Number(st.revision)||0;
 let m=cloudMeta(),linked=m.uid===user.id,local=cloudHasLocalData();
 let action=null; /* 'push' | 'pull' | 'force' | null */
 if(opts.resolve)CLOUD.deferred=false;
 const replace=m.replace||0;
 /* Почта не подтверждена: ничего не отправляем, только получаем то, что можно взять без потерь. */
 if(cloudUnconfirmed()){
  if(!replace&&!m.dirty&&remote>0&&(linked?remote>(m.rev||0):!local)&&!cloudUiBusy())await cloudPull();
  cloudSetState('unconfirmed');return;
 }
 if(replace)action='force';
 else if(opts.resolve==='pull')action='pull';
 else if(opts.resolve==='push')action='force';
 else if(!linked){
  if(remote===0)action=local?'push':null;
  else if(!local)action='pull';
  else action=await cloudAskConflict(true);
  if(action===null&&remote===0&&!local)cloudSetMeta({uid:user.id,rev:0,dirty:false});
 }else if(remote>(m.rev||0)){
  action=m.dirty?'merge':'pull';
 }else if(m.dirty||opts.force)action='push';
 if(action==='merge'){
  if(!opts.resolve&&cloudUiBusy()){CLOUD.pendingPull=true;cloudSetState('wait');return}
  CLOUD.pendingPull=false;
  await cloudMerge();
 }else if(action==='wait'){cloudSetState('conflict');return}
 else if(action==='pull'){
  if(!opts.resolve&&cloudUiBusy()){CLOUD.pendingPull=true;cloudSetState('wait');return}
  CLOUD.pendingPull=false;
  await cloudPull();
 }else if(action==='push'||action==='force'){
  await cloudPush(action==='force');
 }
 if(cloudMeta().uid===user.id){
  await cloudSyncFiles(!!replace);
  if(replace&&cloudMeta().replace===replace)cloudSetMeta({replace:0});
  await cloudSendActivity();
  if(typeof researchSend==='function')await researchSend();
 }
 /* всё совпадает с облаком, а основы для слияния ещё нет (дневник обновился) — запоминаем */
 const now=cloudMeta();
 if(now.uid===user.id&&!now.dirty&&now.rev===remote&&!await cloudBaseGet(user.id,now.rev))
  await cloudBaseSet(user.id,now.rev,JSON.stringify(cloudFilter(D)));
 CLOUD.lastSync=new Date().toISOString();
 cloudSetState(cloudMeta().dirty?'wait':'idle');
}
/* Спрашивает, какую версию оставить. 'pull' / 'force' / 'wait' (решить позже). */
async function cloudAskConflict(firstLink){
 let intro=firstLink?'В облаке уже есть данные этого аккаунта, и в этом браузере тоже есть записи.':'Данные в облаке изменились на другом устройстве, а здесь есть несохранённые изменения.';
 let take=await uiDialog({kind:'confirm',okLabel:'Взять облачные',message:intro+' Заменить данные в этом браузере облачными?'});
 if(take)return 'pull';
 let keep=await uiDialog({kind:'confirm',okLabel:'Загрузить мои',message:'Тогда загрузить данные из этого браузера в облако? Облачная версия будет заменена.'});
 return keep?'force':'wait';
}
async function cloudPush(force,retry){
 let m=cloudMeta(),user=cloudUser(),seq=m.seq||0;
 /* снимок «как отправили»: пока идёт запрос, D может измениться */
 const sent=JSON.stringify(cloudBuildPayload());
 let res=await cloudRpc('import_backup',{p_payload:JSON.parse(sent),p_base_revision:force||m.uid!==user.id?null:(m.rev||0),p_force:!!force,p_device:cloudDeviceId()});
 if(res&&res.conflict){
  if((retry||0)<3)return cloudMerge((retry||0)+1);
  cloudSetState('conflict');throw new CloudPostponed('postponed');
 }
 if(!res||!res.ok)throw new Error('облако отклонило данные');
 let now=cloudMeta();
 cloudSetMeta({uid:user.id,rev:res.revision,dirty:(now.seq||0)!==seq});
 await cloudBaseSet(user.id,res.revision,JSON.stringify(JSON.parse(sent).D));
 if(res.skipped&&res.skipped.lessons)console.warn('Облако пропустило уроков:',res.skipped.lessons);
}
/* Подставляет данные из облака (или слитые), не уводя пользователя с открытого раздела. */
async function cloudApply(payload){
 CLOUD.applying=true;
 try{
  let view=S.view,cls=S.classId,stu=S.studentId;
  if(payload.D&&payload.D.settings)cloudKeepLocal(payload.D,D);
  await restoreFromPayload(payload,{keepFiles:true,fromCloud:true});
  let x=payload.extras||{};
  if(x.printPrefs&&typeof x.printPrefs==='object'&&Object.keys(x.printPrefs).length)localStorage.setItem('teacher-diary-print-prefs',JSON.stringify(x.printPrefs));
  if(x.tourSeen){try{localStorage.setItem('teacher-diary-tour','seen')}catch(err){}}
  /* режим учитель/репетитор у мобильной версии общий с полной: берём его из облака */
  if(typeof keepFrame==='function'){S.tutorMode=D.settings.tutorMode=!!(payload.D.settings||{}).tutorMode;save()}
  S.view=view;S.classId=cls;S.studentId=stu;
  if(S.view==='class'&&!C(S.classId)||S.view==='student'&&!P(S.studentId))S.view='home';
 }finally{CLOUD.applying=false}
}
function cloudRedraw(){
 if(typeof initWeather==='function')try{initWeather()}catch(err){}
 if(typeof keepFrame==='function'&&keepFrame())return;
 render();
}
async function cloudPull(){
 const seq=cloudMeta().seq||0;
 let user=cloudUser(),res=await cloudRpc('export_backup');
 if(cloudMeta().replace){cloudSchedule(300);return} /* копию восстановили, пока шёл запрос */
 if(!res||!res.payload){cloudSetMeta({uid:user.id,rev:res?res.revision:0,dirty:false});return}
 await new Promise(resolve=>uiWhenIdle(resolve));
 /* пока ждали ответ, здесь что-то сохранили: не затираем, следующий обмен разберётся */
 if((cloudMeta().seq||0)!==seq){cloudSchedule(300);return}
 await cloudApply(res.payload);
 cloudSetMeta({uid:user.id,rev:res.revision,dirty:false});
 await cloudBaseSet(user.id,res.revision,JSON.stringify(cloudFilter(D)));
 cloudRedraw();
}
/* Объединить нельзя: пользователь выбирает версию целиком. */
async function cloudChoose(){
 const a=await cloudAskConflict(false);
 if(a==='pull')return cloudPull();
 if(a==='force')return cloudPush(true);
 cloudSetState('conflict');throw new CloudPostponed('postponed');
}
/* Когда и откуда пришла облачная версия. Время отдельной правки дневник не хранит. */
async function cloudConflictInfo(){
 try{
  const st=await cloudRpc('get_sync_status');
  if(!st||!st.updatedAt)return '';
  let device='';
  if(st.deviceId){
   try{const stats=await cloudRpc('get_account_stats',{p_days:1});device=((stats&&stats.devices||[]).find(d=>d.id===st.deviceId)||{}).label||''}catch(err){}
  }
  return 'Облачная версия отправлена '+new Date(st.updatedAt).toLocaleString('ru-RU')+(device?' с устройства «'+device+'»':'')+'; локальная — это устройство.';
 }catch(err){return ''}
}
/* И здесь, и в облаке есть новое: объединяем и отправляем результат. */
async function cloudMerge(retry){
 const user=cloudUser(),m=cloudMeta();
 const base=m.uid===user.id?await cloudBaseGet(user.id,m.rev||0):null;
 if(!base)return cloudChoose(); /* не с чем сравнивать */
 const res=await cloudRpc('export_backup');
 if(cloudMeta().replace){cloudSchedule(300);return}
 /* номер версии не вырос — облачные данные удаляли. Это не повод стирать записи здесь: спрашиваем. */
 if(!res||!res.payload||!(res.revision>(m.rev||0)))return cloudChoose();
 await new Promise(resolve=>uiWhenIdle(resolve));
 const theirs=res.payload.D;
 const run=(prefer,choices)=>{
  const copy=x=>{const c=JSON.parse(JSON.stringify(x));c.settings=c.settings||{};return c};
  const b=copy(base),mine=copy(D),t=copy(theirs);
  /* что не загружается в облако, в слиянии не участвует: пустой раздел там — не удаление */
  const skip=mergeData({s:cloudSkipOf(b)},{s:cloudSkipOf(mine)},{s:cloudSkipOf(t)},prefer).data.s||{};
  [b,mine,t].forEach(x=>{x.settings.cloudSkip=skip});
  return mergeData(cloudFilter(b),cloudFilter(mine),cloudFilter(t),prefer,choices);
 };
 let merged=run('mine');
 if(merged.conflicts.length){
  /* окно закрыли «решить позже»: не открываем его на каждое сохранение, только по кнопке или после перезапуска */
  if(CLOUD.deferred){cloudSetState('conflict');throw new CloudPostponed('postponed')}
  const sources=()=>[D,theirs,base],info=await cloudConflictInfo();
  let saved=await mergePendingGet(user.id);
  for(;;){
   const choices=mergeRestoreChoices(merged.conflicts,saved);
   const sigs=new Map(merged.conflicts.map(c=>[c.key,c.sig]));
   const keep=picked=>{
    saved={};Object.keys(picked).forEach(k=>{saved[k]={side:picked[k],sig:sigs.get(k)}});
    mergePendingSet(user.id,saved);
   };
   cloudSetState('conflict');
   const picked=await mergeDialog({conflicts:merged.conflicts,sources:sources(),choices,info,onChange:keep});
   if(!picked){CLOUD.deferred=true;cloudSetState('conflict');throw new CloudPostponed('postponed')}
   keep(picked);
   /* считаем заново: пока окно было открыто, данные могли измениться */
   merged=run('mine',picked);
   if(merged.conflicts.every(c=>picked[c.key]&&sigs.get(c.key)===c.sig))break;
  }
  cloudSetState('sync');
 }
 await cloudApply(Object.assign({},res.payload,{D:merged.data}));
 /* основа теперь — то, что лежит в облаке; объединённое ещё нужно отправить */
 cloudSetMeta({uid:user.id,rev:res.revision,dirty:true});
 await cloudBaseSet(user.id,res.revision,JSON.stringify(theirs));
 await mergePendingClear();CLOUD.deferred=false;
 cloudRedraw();
 await cloudPush(false,retry);
}

/* ---------- файлы материалов: IndexedDB <-> Storage user-files/<uid>/f/<id> ---------- */
function cloudSafeDecode(n){try{return decodeURIComponent(n)}catch(err){return n}}
async function cloudSyncFiles(replace){
 let user=cloudUser(),token=await cloudToken(),base='/storage/v1/object/';
 let remote=new Set(),offset=0;
 for(;;){
  let resp=await cloudRaw(base+'list/'+CLOUD_BUCKET,{method:'POST',body:{prefix:user.id+'/f',limit:1000,offset,sortBy:{column:'name',order:'asc'}}},token);
  if(!resp.ok)throw await cloudErrFrom(resp);
  let rows=await resp.json();rows.forEach(r=>{if(r&&r.name)remote.add(r.name)});
  if(rows.length<1000)break;offset+=1000;
 }
 let localIds=await fileStoreKeys();
 const path=id=>base+CLOUD_BUCKET+'/'+user.id+'/f/'+encodeURIComponent(id);
 const skip=cloudSkipOf(D),dropped=cloudMeta().drop||[];
 const blocked=new Set(dropped);
 if(skip.materials)D.materials.forEach(m=>blocked.add(m.id));
 if(skip.work)D.documents.forEach(m=>blocked.add(m.id));
 const gone=[...remote].filter(n=>blocked.has(n)||blocked.has(cloudSafeDecode(n)));
 if(gone.length){
  let resp=await cloudRaw(base+CLOUD_BUCKET,{method:'DELETE',body:{prefixes:gone.map(n=>user.id+'/f/'+n)}},token);
  if(!resp.ok)throw await cloudErrFrom(resp);
  gone.forEach(n=>remote.delete(n));
 }
 if(dropped.length)cloudSetMeta({drop:(cloudMeta().drop||[]).filter(id=>!dropped.includes(id))});
 for(let id of localIds){
  if(remote.has(id)||blocked.has(id))continue;
  let blob=await fileStoreGet(id);if(!blob)continue;
  if(blob.size>50*1024*1024)continue;
  let resp=await cloudRaw(path(id),{method:'POST',body:blob,headers:{'Content-Type':blob.type||'application/octet-stream','x-upsert':'true'}},token);
  if(!resp.ok&&resp.status!==409){let e=await cloudErrFrom(resp);console.warn('Файл не загружен',id,e.message)}
 }
 let have=new Set(localIds);
 if(replace){
  /* файлы, которых нет в восстановленной копии, из облака убираем */
  let extra=[...remote].filter(n=>!have.has(n)&&!have.has(cloudSafeDecode(n))).map(n=>user.id+'/f/'+n);
  if(extra.length){
   let resp=await cloudRaw(base+CLOUD_BUCKET,{method:'DELETE',body:{prefixes:extra}},token);
   if(!resp.ok)throw await cloudErrFrom(resp);
  }
  return;
 }
 for(let name of remote){
  let id=name;try{id=decodeURIComponent(name)}catch(err){}
  if(have.has(id)||/["'<>\\`&]/.test(id))continue;
  let resp=await cloudRaw(base+'authenticated/'+CLOUD_BUCKET+'/'+user.id+'/f/'+encodeURIComponent(id),{},token);
  if(resp.ok)await fileStorePut(id,await resp.blob());
 }
}
async function cloudWipeFiles(){
 let user=cloudUser(),token=await cloudToken(),names=[];
 let resp=await cloudRaw('/storage/v1/object/list/'+CLOUD_BUCKET,{method:'POST',body:{prefix:user.id+'/f',limit:1000}},token);
 if(resp.ok)(await resp.json()).forEach(r=>names.push(user.id+'/f/'+r.name));
 if(names.length)await cloudRaw('/storage/v1/object/'+CLOUD_BUCKET,{method:'DELETE',body:{prefixes:names}},token);
}

/* ---------- активность: считаем локально, отправляем абсолютные итоги за день ---------- */
let _actIdle=Date.now(),_actTimer=null;
function actLoad(){let a=cloudLsGet(ACTIVITY_KEY);if(!a||typeof a!=='object'||typeof a.days!=='object'||!a.days)a={days:{}};return a}
function actToday(a){
 let day=toISO(appNow());
 if(!a.days[day])a.days[day]={sessions:0,seconds:0,views:{},first:new Date().toISOString(),last:new Date().toISOString(),dirty:true};
 return a.days[day];
}
function actBump(fn){
 let a=actLoad(),d=actToday(a);fn(d);d.last=new Date().toISOString();d.dirty=true;
 /* хвост старше 120 дней не нужен */
 let keys=Object.keys(a.days).sort();while(keys.length>120)delete a.days[keys.shift()];
 cloudLsSet(ACTIVITY_KEY,a);
}
function actCountView(v){if(typeof v==='string'&&/^[\w-]{1,32}$/.test(v))actBump(d=>{d.views[v]=(d.views[v]||0)+1})}
function actStart(){
 if(typeof EMBED!=='undefined'&&EMBED)return;
 actBump(d=>{d.sessions++});
 actCountView(S.view);
 ['mousemove','keydown','pointerdown','touchstart','scroll'].forEach(ev=>window.addEventListener(ev,()=>{_actIdle=Date.now()},{passive:true,capture:true}));
 _actTimer=setInterval(()=>{
  if(document.visibilityState!=='visible'||Date.now()-_actIdle>60000)return;
  actBump(d=>{d.seconds=Math.min(86400,d.seconds+10)});
 },10000);
 let g=window.goto;
 if(typeof g==='function')window.goto=function(v){actCountView(v);return g.apply(this,arguments)};
}
async function cloudSendActivity(){
 let a=actLoad(),days=[];
 Object.keys(a.days).sort().forEach(k=>{let d=a.days[k];if(d.dirty)days.push({day:k,sessions:d.sessions,seconds:d.seconds,views:d.views,first:d.first,last:d.last})});
 if(!days.length)return;
 await cloudRpc('record_activity',{p_device:cloudDeviceId(),p_label:cloudDeviceLabel(),p_days:days.slice(-120)});
 /* помечаем отправленное, если за время запроса ничего не поменялось */
 let b=actLoad();
 days.forEach(s=>{let d=b.days[s.day];if(d&&d.sessions===s.sessions&&d.seconds===s.seconds)d.dirty=false});
 cloudLsSet(ACTIVITY_KEY,b);
}
async function cloudFetchStats(days){
 CLOUD.stats=await cloudRpc('get_account_stats',{p_days:days||90});
 return CLOUD.stats;
}
async function cloudDeleteData(){
 await cloudRpc('delete_cloud_data');
 await cloudBaseClear();
 try{await cloudWipeFiles()}catch(err){console.warn(err)}
 cloudSetMeta({rev:0,dirty:cloudHasLocalData()});
 CLOUD.stats=null;
}
async function cloudDeleteAccount(){
 try{await cloudWipeFiles()}catch(err){console.warn(err)}
 await cloudRpc('delete_account');
 await cloudBaseClear();
 cloudDropSession();
 try{localStorage.removeItem(CLOUD_META_KEY);localStorage.removeItem(GATE_OWNER_KEY)}catch(err){}
 CLOUD.stats=null;cloudSetState('out');
 gateLock();
}

/* ---------- запуск ---------- */
function cloudStart(){
 if(typeof D==='undefined')return;
 let g=window.save;
 if(typeof g==='function'&&!g._cloud){
  window.save=function(){let r=g.apply(this,arguments);if(r!==false)cloudMarkDirty();return r};window.save._cloud=true;
 }
 /* Другая вкладка сохранила свои правки: отметку «не отправлено» она ставит сама.
    Здесь только помогаем отправить — иначе вкладки по кругу пересылали бы полученное из облака. */
 window.addEventListener('storage',ev=>{if(ev.key===LS_KEY&&ev.newValue&&cloudSession()&&cloudMeta().dirty)cloudSchedule(1500)});
 actStart();
 if(typeof researchStart==='function')researchStart();
 if(!CLOUD_ON)return;
 if(typeof noticeStart==='function')noticeStart();
 if(typeof adminCheck==='function')adminCheck();
 window.addEventListener('online',()=>{cloudSetState(cloudSession()?'sync':'out');cloudSchedule(300)});
 window.addEventListener('offline',()=>{if(cloudSession())cloudSetState('offline')});
 /* вернулись на вкладку — сразу берём новое; свернули (телефон, переключение) — сразу отправляем своё */
 document.addEventListener('visibilitychange',()=>{
  if(!cloudSession())return;
  if(document.visibilityState==='visible')cloudSchedule(300);
  else if(cloudMeta().dirty)cloudSync();
 });
 window.addEventListener('pagehide',()=>{if(cloudSession()&&cloudMeta().dirty)cloudSync()});
 if(typeof EMBED==='undefined'||!EMBED)setInterval(cloudPoll,CLOUD_POLL_MS);
 setInterval(()=>{if(cloudSession()&&document.visibilityState==='visible')cloudSync({force:false})},120000);
 if(cloudSession()){
  cloudSetState(cloudMeta().dirty?(navigator.onLine?'wait':'offline'):(navigator.onLine?'idle':'offline'));
  cloudSchedule(800);
 }
 if(CLOUD.recovery&&typeof goto==='function')goto('account');
 if(CLOUD.linkNote){uiAlert(CLOUD.linkNote);CLOUD.linkNote=''}
}
function cloudInitEarly(){
 cloudReadHash();
 if(CLOUD_ON&&cloudSession())CLOUD.state=navigator.onLine?'idle':'offline';
}
