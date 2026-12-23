/* ===================== ЛИЧНЫЙ КАБИНЕТ ===================== */
const ACC={mode:'in',busy:false,msg:'',msgKind:'',days:90,loading:false,loadedAt:0,pwOpen:false};
const ACC_VIEW_NAMES={account:'Личный кабинет',class:'Класс',student:'Ученик',lesson:'Урок',classes:'Классы',finance:'Оплаты'};

function accViewName(v){
 let all=(typeof NAV_ITEMS!=='undefined'?NAV_ITEMS:[]).concat(typeof TUTOR_NAV_ITEMS!=='undefined'?TUTOR_NAV_ITEMS:[]);
 let f=all.find(x=>x[0]===v);
 return f?f[1]:(ACC_VIEW_NAMES[v]||v);
}
function accFmtDur(sec){
 sec=Math.round(Number(sec)||0);
 let h=Math.floor(sec/3600),m=Math.round(sec%3600/60);
 if(m===60){h++;m=0}
 return h?h+' ч'+(m?' '+m+' мин':''):(m?m+' мин':'0 мин');
}
function accFmtDay(iso){
 if(!iso)return '—';
 let d=new Date(String(iso).length<=10?iso+'T12:00:00':iso);
 return isNaN(d)?'—':d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
}
function accFmtDateTime(iso){
 if(!iso)return '—';
 let d=new Date(iso);
 return isNaN(d)?'—':d.toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
}
function accFmtBytes(n){
 n=Number(n)||0;
 return n<1024?n+' Б':n<1048576?(n/1024).toFixed(0)+' КБ':(n/1048576).toFixed(1)+' МБ';
}
function accPlural(n,a,b,c){return typeof libPlural==='function'?libPlural(n,a,b,c):(n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?b:c)}


/* Столбики «активные минуты по дням» за выбранный период */
function accChart(daily,days){
 let map={};(daily||[]).forEach(d=>{map[String(d.day).slice(0,10)]=d});
 let end=new Date(toISO(appNow())+'T12:00:00'),bars=[],max=60;
 for(let i=days-1;i>=0;i--){
  let d=new Date(end);d.setDate(d.getDate()-i);
  let key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  let r=map[key],sec=r?Number(r.seconds)||0:0,ses=r?Number(r.sessions)||0:0;
  bars.push({key,sec,ses});if(sec>max*60)max=Math.ceil(sec/60/30)*30;
 }
 const W=720,H=150,gap=days>60?1:3,bw=(W-gap*(days-1))/days;
 let svg=bars.map((b,i)=>{
  let h=b.sec?Math.max(3,b.sec/60/max*H):(b.ses?3:0),x=i*(bw+gap);
  return '<rect x="'+x.toFixed(1)+'" y="'+(H-h).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="2"'+(b.sec||b.ses?'':' class="acc-bar-empty"')+'>'+
   '<title>'+accFmtDay(b.key)+': '+(b.sec?accFmtDur(b.sec):b.ses?'заходов: '+b.ses:'не заходили')+'</title></rect>';
 }).join('');
 return '<svg class="acc-chart" viewBox="0 0 '+W+' '+(H+2)+'" preserveAspectRatio="none" role="img" aria-label="Активность по дням">'+
  '<line x1="0" x2="'+W+'" y1="'+H+'" y2="'+H+'" class="acc-axis"/>'+svg+'</svg>'+
  '<div class="acc-chart-legend"><span>'+accFmtDay(bars[0].key)+'</span><span>до '+Math.round(max)+' мин в день</span><span>сегодня</span></div>';
}

function accPeriod(s){
 let from=new Date(toISO(appNow())+'T12:00:00');from.setDate(from.getDate()-(ACC.days-1));
 let key=from.getFullYear()+'-'+String(from.getMonth()+1).padStart(2,'0')+'-'+String(from.getDate()).padStart(2,'0');
 let r={days:0,sessions:0,seconds:0};
 (s.daily||[]).forEach(d=>{if(String(d.day).slice(0,10)>=key){r.days++;r.sessions+=Number(d.sessions)||0;r.seconds+=Number(d.seconds)||0}});
 return r;
}
/* Календарь активности: столбцы — недели, строки — дни недели (пн сверху), 26 недель */
function accHeatmap(daily){
 let map={};(daily||[]).forEach(d=>{map[String(d.day).slice(0,10)]=(Number(d.seconds)||0)+(Number(d.sessions)||0)*60});
 let today=new Date(toISO(appNow())+'T12:00:00'),dow=(today.getDay()+6)%7,weeks=26;
 let start=new Date(today);start.setDate(start.getDate()-dow-(weeks-1)*7);
 let max=0;Object.keys(map).forEach(k=>{if(map[k]>max)max=map[k]});
 let cols='',months='',lastM=-1;
 for(let w=0;w<weeks;w++){
  let cells='';
  for(let r=0;r<7;r++){
   let d=new Date(start);d.setDate(d.getDate()+w*7+r);
   if(d>today){cells+='<i class="hm-x"></i>';continue}
   let k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   let v=map[k]||0,lvl=!v?0:Math.min(4,1+Math.floor(v/max*3.999));
   cells+='<i class="hm-'+lvl+'" title="'+accFmtDay(k)+(v?'':' — не заходили')+'"></i>';
   if(r===0&&d.getMonth()!==lastM&&d.getDate()<=7){lastM=d.getMonth();months+='<span style="grid-column:'+(w+1)+'">'+d.toLocaleDateString('ru-RU',{month:'short'}).replace('.','')+'</span>'}
  }
  cols+='<div class="hm-col">'+cells+'</div>';
 }
 return '<div class="hm"><div class="hm-months" style="grid-template-columns:repeat('+weeks+',16px)">'+months+'</div><div class="hm-grid">'+cols+'</div>'+
  '<div class="hm-legend"><span>меньше</span><i class="hm-0"></i><i class="hm-1"></i><i class="hm-2"></i><i class="hm-3"></i><i class="hm-4"></i><span>больше</span></div></div>';
}
function accTile(value,label,ic,tone){return '<div class="acc-tile acc-t-'+(tone||'a')+'"><span class="acc-tile-ic">'+icon(ic||'stats')+'</span><div class="acc-tile-v">'+value+'</div><div class="acc-tile-l">'+label+'</div></div>'}
function accStatsHtml(){
 let s=CLOUD.stats;
 if(!s)return '<div class="card acc-card acc-skel"><div class="muted">'+(ACC.loading?'Загружаем статистику…':(navigator.onLine?'Статистика пока не загрузилась.':'Статистика появится, когда вернётся интернет.'))+'</div></div>';
 let per=accPeriod(s),tops=(s.topViews||[]).slice(0,6),topMax=tops.length?Math.max.apply(null,tops.map(t=>Number(t.count)||0)):1;
 let streak=Number(s.streakCurrent)||0,avg=per.days?per.seconds/per.days:0;
 return '<div class="acc-tiles">'+
   accTile(per.days,accPlural(per.days,'активный день','активных дня','активных дней')+' за период','calendar','a')+
   accTile(accFmtDur(per.seconds),'в дневнике'+(per.days?' · в среднем '+accFmtDur(avg)+' в день':''),'clock','b')+
   accTile(per.sessions,accPlural(per.sessions,'заход','захода','заходов')+' за период','door','c')+
   accTile(streak+' '+accPlural(streak,'день','дня','дней'),'подряд сейчас · рекорд '+(s.streakBest||0),'star','d')+
  '</div>'+
  '<div class="card acc-card"><div class="acc-head"><h2>Активность по дням</h2><div class="acc-seg" role="group" aria-label="Период">'+
   [30,90,365].map(n=>'<button type="button" class="'+(ACC.days===n?'on':'')+'" onclick="accSetDays('+n+')">'+(n===365?'Год':n+' дней')+'</button>').join('')+
  '</div></div>'+accChart(s.daily,ACC.days)+'</div>'+
  '<div class="card acc-card"><div class="acc-head"><h2>Календарь заходов</h2><span class="muted small">последние полгода</span></div>'+accHeatmap(s.daily)+'</div>'+
  '<div class="acc-cols">'+
   '<div class="card acc-card"><h2>Любимые разделы</h2>'+(tops.length?'<div class="acc-bars">'+tops.map(t=>
     '<div class="acc-bar-row"><span class="acc-bar-name">'+e(accViewName(t.view))+'</span><span class="acc-bar-track"><i style="width:'+Math.max(4,Math.round((Number(t.count)||0)/topMax*100))+'%"></i></span><b>'+(t.count||0)+'</b></div>').join('')+'</div>':'<div class="muted">Пока нет данных о переходах между разделами.</div>')+'</div>'+
   '<div class="card acc-card"><h2>Всего за всё время</h2><dl class="acc-dl">'+
    '<dt>Аккаунт создан</dt><dd>'+accFmtDay(s.memberSince)+'</dd>'+
    '<dt>Первый заход</dt><dd>'+accFmtDay(s.firstActiveDay)+'</dd>'+
    '<dt>Последний заход</dt><dd>'+accFmtDateTime(s.lastActiveAt)+'</dd>'+
    '<dt>Активных дней</dt><dd>'+(s.activeDaysTotal||0)+'</dd>'+
    '<dt>Заходов</dt><dd>'+(s.sessionsTotal||0)+'</dd>'+
    '<dt>Время в дневнике</dt><dd>'+accFmtDur(s.secondsTotal)+'</dd></dl></div>'+
  '</div>'+
  '<div class="acc-cols">'+accCloudCard(s.cloud)+accDevicesCard(s.devices)+'</div>';
}
function accCloudCard(c){
 c=c||{};
 let L=typeof D!=='undefined'&&D?{classes:D.classes.filter(x=>x.kind!=='club').length,clubs:D.classes.filter(x=>x.kind==='club').length,students:D.students.length,lessons:D.lessons.length,materials:(D.materials||[]).length}:{};
 let row=(name,loc,cl)=>'<tr><td>'+name+'</td><td>'+(loc===undefined?'—':loc)+'</td><td>'+(cl||0)+'</td></tr>';
 return '<div class="card acc-card"><h2>Браузер и облако</h2><table class="acc-cmp"><thead><tr><th></th><th>Здесь</th><th>В облаке</th></tr></thead><tbody>'+
  row('Классы',L.classes,c.classes)+row('Кружки',L.clubs,c.clubs)+row('Ученики',L.students,c.students)+row('Уроки',L.lessons,c.lessons)+row('Материалы',L.materials,c.materials)+
  '</tbody></table><div class="muted small">Файлы в облаке: '+accFmtBytes(c.filesBytes)+' · версия данных №'+(c.revision||0)+'. Небольшие расхождения в уроках нормальны: в облаке не считаются отменённые.</div></div>';
}
function accDevicesCard(list){
 list=list||[];
 let me=cloudDeviceId();
 return '<div class="card acc-card"><h2>Устройства</h2>'+(list.length?'<ul class="acc-devices">'+list.map(d=>
  '<li><b>'+e(d.label||'Устройство')+(d.id===me?' <span class="acc-me">это устройство</span>':'')+'</b><span>последний раз '+accFmtDateTime(d.lastSeen)+'</span></li>').join('')+'</ul>':'<div class="muted">Пока ни одного.</div>')+'</div>';
}

function accLocalCard(){
 let a=actLoad(),days=Object.keys(a.days),sec=0,ses=0;
 days.forEach(k=>{sec+=a.days[k].seconds||0;ses+=a.days[k].sessions||0});
 return '<div class="card acc-card"><h2>На этом устройстве</h2><div class="acc-tiles acc-tiles-sm">'+
  accTile(days.length,accPlural(days.length,'день','дня','дней')+' с заходами','calendar','a')+accTile(accFmtDur(sec),'времени в дневнике','clock','b')+accTile(ses,accPlural(ses,'заход','захода','заходов'),'door','c')+
  '</div><div class="muted small">После входа в аккаунт статистика будет собираться со всех ваших устройств.</div></div>';
}

/* ---------- блок состояния синхронизации (обновляется отдельно от страницы) ---------- */
function accStatusHtml(){
 let st=CLOUD.state,txt=cloudStateText();
 let btns='<button type="button" class="primary" onclick="accSyncNow()"'+(st==='sync'?' disabled':'')+'>'+icon('refresh')+'Синхронизировать сейчас</button>';
 if(st==='conflict')btns='<button type="button" class="primary" onclick="accResolve(\'pull\')">Взять облачные данные</button><button type="button" onclick="accResolve(\'push\')">Загрузить мои в облако</button>';
 return '<div class="acc-status acc-st-'+st+'"><span class="acc-dot"></span><div class="acc-status-main"><b>'+e(txt)+'</b>'+
  '<span>'+(CLOUD.error?e(CLOUD.error)+' · ':'')+(CLOUD.lastSync?'последний обмен '+accFmtDateTime(CLOUD.lastSync):'Данные также лежат у вас в браузере')+'</span></div>'+btns+'</div>';
}
function accRefreshStatus(){let el=document.getElementById('acc-status');if(el)el.innerHTML=accStatusHtml();if(CLOUD.state==='idle'&&Date.now()-ACC.loadedAt>5000)accLoadStats(true)}

/* ---------- страница ---------- */
function accountPage(){
 if(!CLOUD_ON){
  return '<div class="acc"><h1>Личный кабинет</h1><div class="card acc-card"><h2>Облако пока не подключено</h2>'+
   '<p class="muted">Чтобы данные хранились в облаке и синхронизировались между устройствами, подключите проект Supabase: заполните <code>js/cloud-config.js</code> (адрес проекта и публичный ключ). Инструкция — в <code>supabase/README.md</code>.</p>'+
   '<p class="muted">Пока всё работает как раньше: данные хранятся в этом браузере, резервные копии можно делать вручную.</p></div>'+accLocalCard()+'</div>';
 }
 let u=cloudUser();
 if(!u)return '<div class="acc"><div class="acc-welcome"><div class="acc-pitch"><h1>Личный кабинет</h1><p class="acc-lead">Ваши данные всегда под рукой: на любом устройстве и даже без интернета.</p><ul class="acc-perks">'+
  '<li>'+icon('refresh')+'<div><b>Синхронизация</b><span>Классы, уроки, оценки и материалы сохраняются в облаке сами.</span></div></li>'+
  '<li>'+icon('wifi-off')+'<div><b>Работает без сети</b><span>Дневник открывается офлайн, а изменения отправятся, когда появится интернет.</span></div></li>'+
  '<li>'+icon('stats')+'<div><b>Ваша статистика</b><span>Сколько дней вы в дневнике, какие разделы любите, календарь заходов.</span></div></li>'+
  '<li>'+icon('download')+'<div><b>Резервные копии остаются</b><span>Файл с копией можно скачать в любой момент, как раньше.</span></div></li></ul></div>'+accAuthCard()+'</div>'+accLocalCard()+'</div>';
 if(!CLOUD.stats&&!ACC.loading)setTimeout(()=>accLoadStats(),0);
 let ini=(u.name||u.email||'?').trim().charAt(0).toUpperCase();
 return '<div class="acc"><div class="acc-hero"><div class="acc-avatar" aria-hidden="true">'+e(ini)+'</div>'+
  '<div class="acc-hero-main"><h1>'+e(u.name||'Личный кабинет')+'</h1><div class="acc-hero-sub">'+e(u.email||'')+'</div></div>'+
  '<button type="button" class="acc-hero-btn" onclick="accSignOut()">'+icon('door')+'Выйти</button></div>'+
  '<div class="card acc-card" id="acc-status">'+accStatusHtml()+'</div>'+
  (CLOUD.recovery||ACC.pwOpen?accPasswordCard():'')+
  '<div id="acc-stats">'+accStatsHtml()+'</div>'+
  '<div class="card acc-card"><h2>Аккаунт</h2><div class="acc-actions">'+
   '<button type="button" onclick="accTogglePw()">Сменить пароль</button>'+
   '<button type="button" onclick="accDeleteCloud()">Удалить данные из облака</button>'+
   '<button type="button" class="danger" onclick="accDeleteAccount()">Удалить аккаунт</button></div>'+
   '<div class="muted small">Данные в этом браузере при этом не удаляются. Резервные копии файлом по-прежнему доступны в разделе «Резервная копия».</div></div></div>';
}
function accAuthCard(){
 let up=ACC.mode==='up';
 return '<div class="card acc-card acc-auth"><div class="acc-seg acc-seg-wide" role="tablist">'+
  '<button type="button" role="tab" class="'+(up?'':'on')+'" onclick="accMode(\'in\')">Вход</button>'+
  '<button type="button" role="tab" class="'+(up?'on':'')+'" onclick="accMode(\'up\')">Регистрация</button></div>'+
  '<form onsubmit="accSubmit(event)" novalidate>'+
  (up?'<label>Как к вам обращаться<input id="acc-name" type="text" autocomplete="name" maxlength="60"></label>':'')+
  '<label>Почта<input id="acc-email" type="email" autocomplete="email" required></label>'+
  '<label>Пароль'+(up?' (от 8 символов)':'')+'<input id="acc-pass" type="password" autocomplete="'+(up?'new-password':'current-password')+'" minlength="8" required></label>'+
  '<div id="acc-msg" class="acc-msg '+ACC.msgKind+'" role="status">'+e(ACC.msg)+'</div>'+
  '<button type="submit" class="primary" id="acc-go">'+(up?'Создать аккаунт':'Войти')+'</button>'+
  (up?'':'<button type="button" class="link" onclick="accForgot()">Забыли пароль?</button>')+
  '</form><div class="muted small">Дневник работает и без входа. Вход нужен, чтобы данные сохранялись в облаке и были на всех устройствах.</div></div>';
}
function accPasswordCard(){
 return '<div class="card acc-card"><h2>'+(CLOUD.recovery?'Задайте новый пароль':'Смена пароля')+'</h2><form onsubmit="accSavePw(event)" novalidate>'+
  '<label>Новый пароль (от 8 символов)<input id="acc-newpass" type="password" autocomplete="new-password" minlength="8" required></label>'+
  '<div id="acc-msg" class="acc-msg '+ACC.msgKind+'" role="status">'+e(ACC.msg)+'</div>'+
  '<button type="submit" class="primary">Сохранить пароль</button></form></div>';
}

/* ---------- действия ---------- */
function accSay(msg,kind){
 ACC.msg=msg||'';ACC.msgKind=kind||'';
 let el=document.getElementById('acc-msg');if(el){el.textContent=ACC.msg;el.className='acc-msg '+ACC.msgKind}
}
function accMode(m){ACC.mode=m;ACC.msg='';ACC.msgKind='';render()}
async function accSubmit(ev){
 ev.preventDefault();if(ACC.busy)return;
 let email=(document.getElementById('acc-email').value||'').trim(),pass=document.getElementById('acc-pass').value||'';
 let name=ACC.mode==='up'?(document.getElementById('acc-name').value||'').trim():'';
 if(!/^\S+@\S+\.\S+$/.test(email))return accSay('Введите адрес почты.','err');
 if(pass.length<8)return accSay('Пароль — не меньше 8 символов.','err');
 if(!navigator.onLine)return accSay('Нет интернета. Войти можно, когда он появится.','err');
 ACC.busy=true;accSay('Подождите…','');
 try{
  if(ACC.mode==='up'){
   let r=await cloudSignUp(email,pass,name);
   if(!r.confirmed){ACC.mode='in';accSay('Мы отправили письмо со ссылкой. Подтвердите почту и войдите.','ok');ACC.busy=false;return render()}
  }else await cloudSignIn(email,pass);
  ACC.msg='';CLOUD.stats=null;ACC.loadedAt=0;
  cloudSetState(navigator.onLine?'sync':'offline');
  render();cloudSync({force:true});
 }catch(err){accSay(err instanceof CloudOffline?'Нет связи с сервером. Попробуйте позже.':(err.message||'Не получилось.'),'err')}
 ACC.busy=false;
}
async function accForgot(){
 let email=(document.getElementById('acc-email').value||'').trim();
 if(!/^\S+@\S+\.\S+$/.test(email))return accSay('Сначала введите почту выше.','err');
 try{await cloudRecover(email);accSay('Если такая почта есть, мы отправили на неё ссылку для нового пароля.','ok')}
 catch(err){accSay(err instanceof CloudOffline?'Нет связи с сервером.':err.message,'err')}
}
function accTogglePw(){ACC.pwOpen=!ACC.pwOpen;ACC.msg='';render()}
async function accSavePw(ev){
 ev.preventDefault();
 let p=document.getElementById('acc-newpass').value||'';
 if(p.length<8)return accSay('Пароль — не меньше 8 символов.','err');
 try{await cloudSetPassword(p);CLOUD.recovery=false;ACC.pwOpen=false;ACC.msg='';render();uiAlert('Пароль изменён.')}
 catch(err){accSay(err instanceof CloudOffline?'Нет связи с сервером.':err.message,'err')}
}
async function accSignOut(){
 if(CLOUD.state==='wait'||cloudMeta().dirty){
  if(!await uiConfirm('Есть изменения, которые ещё не ушли в облако. Они останутся в этом браузере, но на других устройствах их не будет. Выйти?'))return;
 }
 await cloudSignOut();render();
}
function accSyncNow(){cloudSync({force:true})}
function accResolve(which){cloudSync({resolve:which,force:true})}
function accSetDays(n){ACC.days=n;let host=document.getElementById('acc-stats');if(host)host.innerHTML=accStatsHtml();else render()}
async function accLoadStats(quiet){
 if(ACC.loading||!cloudSession()||!navigator.onLine)return;
 ACC.loading=true;
 try{await cloudFetchStats(365);ACC.loadedAt=Date.now()}
 catch(err){console.warn('Статистика:',err)}
 ACC.loading=false;
 let host=document.getElementById('acc-stats');
 if(host)host.innerHTML=accStatsHtml();
}
async function accDeleteCloud(){
 if(!await uiConfirm('Удалить все данные из облака: классы, уроки, материалы и файлы? Данные в этом браузере останутся, и при следующей синхронизации загрузятся заново.'))return;
 try{await cloudDeleteData();ACC.loadedAt=0;render();uiAlert('Данные в облаке удалены.')}
 catch(err){uiAlert('Не получилось удалить: '+(err instanceof CloudOffline?'нет связи с сервером.':err.message))}
}
async function accDeleteAccount(){
 if(!await uiConfirm('Удалить аккаунт навсегда вместе со всеми данными в облаке и статистикой? Вернуть их будет нельзя. Данные в этом браузере останутся.'))return;
 let typed=await uiPrompt('Для подтверждения введите вашу почту: '+(cloudUser()||{}).email,'');
 if(typed===null||String(typed).trim().toLowerCase()!==String((cloudUser()||{}).email||'').toLowerCase())return uiAlert('Почта не совпала, аккаунт не удалён.');
 try{await cloudDeleteAccount();render();uiAlert('Аккаунт удалён.')}
 catch(err){uiAlert('Не получилось удалить: '+(err instanceof CloudOffline?'нет связи с сервером.':err.message))}
}
