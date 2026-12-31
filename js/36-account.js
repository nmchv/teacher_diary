/* ===================== ЛИЧНЫЙ КАБИНЕТ ===================== */
const ACC={mode:'in',busy:false,msg:'',msgKind:'',days:30,loading:false,loadedAt:0,more:false};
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
function accFact(value,label){return '<div class="acc-fact"><b>'+value+'</b><span>'+label+'</span></div>'}
function accStatsHtml(){
 let s=CLOUD.stats;
 if(!s)return '<div class="card acc-card acc-skel"><div class="muted">'+(ACC.loading?'Загружаем статистику…':(navigator.onLine?'Статистика пока не загрузилась.':'Статистика появится, когда вернётся интернет.'))+'</div></div>';
 let per=accPeriod(s),streak=Number(s.streakCurrent)||0;
 return '<div class="card acc-card"><div class="acc-head"><h2>Активность</h2>'+accSeg([[30,'30 дней'],[90,'90 дней'],[365,'Год']],ACC.days,'accDays','accSetDays','','Период')+'</div><div class="acc-facts">'+
   accFact(per.days,accPlural(per.days,'активный день','активных дня','активных дней'))+
   accFact(accFmtDur(per.seconds),'в дневнике')+
   accFact(per.sessions,accPlural(per.sessions,'заход','захода','заходов'))+
   accFact(streak,accPlural(streak,'день','дня','дней')+' подряд')+
  '</div>'+accChart(s.daily,ACC.days)+'</div>'+
  '<details class="card collapsible"'+(ACC.more?' open':'')+' ontoggle="ACC.more=this.open"><summary><h2>Подробнее<span class="sc-sub">календарь, облако и устройства</span></h2></summary><div class="cbody">'+
  '<div class="acc-cols">'+
   '<div><h3>Календарь заходов</h3>'+accHeatmap(s.daily)+'</div>'+
   '<div><h3>Всего за всё время</h3><dl class="acc-dl">'+
    '<dt>Аккаунт создан</dt><dd>'+accFmtDay(s.memberSince)+'</dd>'+
    '<dt>Первый заход</dt><dd>'+accFmtDay(s.firstActiveDay)+'</dd>'+
    '<dt>Последний заход</dt><dd>'+accFmtDateTime(s.lastActiveAt)+'</dd>'+
    '<dt>Активных дней</dt><dd>'+(s.activeDaysTotal||0)+'</dd>'+
    '<dt>Лучшая серия</dt><dd>'+(s.streakBest||0)+'</dd>'+
    '<dt>Заходов</dt><dd>'+(s.sessionsTotal||0)+'</dd>'+
    '<dt>Время в дневнике</dt><dd>'+accFmtDur(s.secondsTotal)+'</dd></dl></div>'+
   accCloudCard(s.cloud)+accDevicesCard(s.devices)+
  '</div></div></details>';
}
function accCloudCard(c){
 c=c||{};
 let L=typeof D!=='undefined'&&D?{classes:D.classes.filter(x=>x.type!=='club').length,clubs:D.classes.filter(x=>x.type==='club').length,students:D.students.length,lessons:D.lessons.length,materials:(D.materials||[]).length}:{};
 let row=(name,loc,cl)=>'<tr><td>'+name+'</td><td>'+(loc===undefined?'—':loc)+'</td><td>'+(cl||0)+'</td></tr>';
 return '<div><h3>Браузер и облако</h3><table class="acc-cmp"><thead><tr><th></th><th>Здесь</th><th>В облаке</th></tr></thead><tbody>'+
  row('Классы',L.classes,c.classes)+row('Кружки',L.clubs,c.clubs)+row('Ученики',L.students,c.students)+row('Уроки',L.lessons,c.lessons)+row('Материалы',L.materials,c.materials)+
  '</tbody></table><div class="muted small">Файлы в облаке: '+accFmtBytes(c.filesBytes)+' · версия данных №'+(c.revision||0)+'. Небольшие расхождения в уроках нормальны: в облаке не считаются отменённые.</div></div>';
}
function accDevicesCard(list){
 list=list||[];
 let me=cloudDeviceId();
 return '<div><h3>Устройства</h3>'+(list.length?'<ul class="acc-devices">'+list.map(d=>
  '<li><b>'+e(d.label||'Устройство')+(d.id===me?' <span class="acc-me">это устройство</span>':'')+'</b><span>последний раз '+accFmtDateTime(d.lastSeen)+'</span></li>').join('')+'</ul>':'<div class="muted">Пока ни одного.</div>')+'</div>';
}

function accLocalCard(){
 let a=actLoad(),days=Object.keys(a.days),sec=0,ses=0;
 days.forEach(k=>{sec+=a.days[k].seconds||0;ses+=a.days[k].sessions||0});
 return '<div class="card acc-card"><h2>На этом устройстве</h2><div class="acc-facts">'+
  accFact(days.length,accPlural(days.length,'день','дня','дней')+' с заходами')+accFact(accFmtDur(sec),'времени в дневнике')+accFact(ses,accPlural(ses,'заход','захода','заходов'))+
  '</div><div class="muted small">После входа в аккаунт статистика будет собираться со всех ваших устройств.</div></div>';
}

/* ---------- блок состояния синхронизации (обновляется отдельно от страницы) ---------- */
function accStatusHtml(){
 let st=CLOUD.state,txt=cloudStateText();
 let btns='<button type="button" class="primary" onclick="accSyncNow()"'+(st==='sync'||st==='unconfirmed'?' disabled':'')+'>'+icon('refresh')+'Синхронизировать сейчас</button>';
 if(st==='conflict')btns='<button type="button" class="primary" onclick="accResolve(\'merge\')">Разобрать конфликты</button>'+
  '<button type="button" onclick="accResolve(\'pull\')">Взять облачные данные</button><button type="button" onclick="accResolve(\'push\')">Загрузить мои в облако</button>';
 return '<div class="acc-status acc-st-'+st+'"><span class="acc-dot"></span><div class="acc-status-main"><b>'+e(txt)+'</b>'+
  '<span>'+(CLOUD.error?e(CLOUD.error)+' · ':'')+(CLOUD.lastSync?'последний обмен '+accFmtDateTime(CLOUD.lastSync):'Данные также лежат у вас в браузере')+'</span></div>'+btns+'</div>';
}
function accRefreshStatus(){let el=document.getElementById('acc-status');if(el)el.innerHTML=accStatusHtml();if(CLOUD.state==='idle'&&Date.now()-ACC.loadedAt>5000)accLoadStats(true)}

/* ---------- вкладки «Профиль» и «Данные» ---------- */
const ACC_TABS=[['overview','Обзор'],['profile','Профиль'],['data','Данные']];
function accTab(){
 const t=S.accTab||'overview';
 return t==='admin'&&!isSuperAdmin()?'overview':t;
}
/* Переключатель с ползунком, как в статистике (statsPlaceThumbs двигает ползунок). */
function accSeg(items,current,key,fn,cls,label){
 return '<div class="st-seg'+(cls?' '+cls:'')+'" data-seg="'+key+'" role="group" aria-label="'+label+'"><span class="st-seg-thumb" aria-hidden="true"></span>'+
  items.map(o=>'<button type="button" class="'+(current===o[0]?'on':'')+'" aria-pressed="'+(current===o[0])+'" onclick="'+fn+'('+(typeof o[0]==='number'?o[0]:"'"+o[0]+"'")+')">'+o[1]+'</button>').join('')+'</div>';
}
function accTabsHtml(){
 const tabs=isSuperAdmin()?ACC_TABS.concat([['admin','Админ']]):ACC_TABS;
 return accSeg(tabs,accTab(),'accTab','accSetTab','acc-tabs','Разделы кабинета');
}
/* Содержимое вкладки появляется плавно только при входе в кабинет и смене вкладки. */
function accBody(html){
 const main=document.querySelector('.main'),tab=accTab();
 const go=!main||main._view!=='account'||ACC.shownTab!==tab;
 ACC.shownTab=tab;
 return '<div class="st-body'+(go?' st-go':'')+'">'+html+'</div>';
}
function accAfterRender(){
 statsPlaceThumbs(false);
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>statsPlaceThumbs(true));
 /* дальше карточки обновляются на месте (статистика, синхронизация) — повторять появление не нужно */
 const body=document.querySelector('.acc .st-go');
 if(body)setTimeout(()=>body.classList.remove('st-go'),700);
}
window.addEventListener('resize',()=>{if(document.querySelector('.acc'))statsPlaceThumbs(true)});
function accSetTab(t){S.accTab=t;render()}
/* [ключ, подпись, тип, подсказка]; ФИО и школа лежат в общих настройках, остальное — в settings.profile */
const PROFILE_FIELDS=[
 ['teacherName','ФИО','text','Иванова Мария Петровна'],['schoolName','Школа','text','МБОУ СОШ № 1'],
 ['position','Должность','text','учитель истории'],['subjects','Предметы','text','история, обществознание'],
 ['birthDate','Дата рождения','date',''],['phone','Телефон','tel','+7 900 000-00-00'],
 ['email','Почта для связи','email','name@example.com'],['about','О себе','longtext','']
];
const profileShared=k=>k==='teacherName'||k==='schoolName';
function accProfileValue(k){return (profileShared(k)?D.settings[k]:(D.settings.profile||{})[k])||''}
function setProfileField(k,v){
 v=String(v).trim();
 if(profileShared(k))D.settings[k]=v;
 else D.settings.profile=Object.assign({},D.settings.profile,{[k]:v});
 save();
}
function accProfileHtml(){
 return '<div class="card acc-card"><h2>Мои данные</h2><div class="acc-grid">'+PROFILE_FIELDS.map(f=>{
   let attrs='id="prof-'+f[0]+'" onchange="setProfileField(\''+f[0]+'\',this.value)"';
   return '<label'+(f[2]==='longtext'?' class="acc-wide"':'')+'>'+f[1]+(f[2]==='longtext'?'<textarea rows="3" '+attrs+'>'+e(accProfileValue(f[0]))+'</textarea>'
     :'<input type="'+f[2]+'" '+attrs+' placeholder="'+f[3]+'" value="'+e(accProfileValue(f[0]))+'">')+'</label>';
  }).join('')+'</div><p class="muted small">Сохраняется сразу. ФИО и школа подставляются в печатные документы, все поля необязательны.</p></div>';
}

/* что можно удалить по отдельности: [ключ, подпись, что ещё изменится, счётчик] */
const DATA_PARTS=[
 ['lessons','Уроки','Вместе с оценками и посещаемостью',()=>D.lessons.length],
 ['students','Ученики','Их оценки, посещаемость, оплаты и репетиторские занятия',()=>D.students.length],
 ['classes','Классы и кружки','Вместе с их уроками и расписанием; ученики останутся',()=>D.classes.length],
 ['colleagues','Коллеги','Ссылки на них в карточках очистятся',()=>D.colleagues.length],
 ['materials','Материалы','Вместе с файлами',()=>D.materials.length],
 ['library','Библиотека уроков','Уроки в расписании не меняются',()=>D.lessonTemplates.length],
 ['planning','Планирование уроков','Темы, даты и отметки КТП',()=>D.planKtp.length],
 ['announcements','Объявления','',()=>D.announcements.length],
 ['work','Совещания, задачи и документы','Вместе с файлами документов',()=>D.meetings.length+D.workTasks.length+D.documents.length]
];
function accDataHtml(){
 let skip=D.settings.cloudSkip||{},forced={};
 CLOUD_GROUPS.forEach(g=>{if(skip[g.key])(g.needs||[]).forEach(k=>forced[k]=g.label)});
 let cloud=!CLOUD_ON?'':'<div class="card acc-card"><h2>Что загружать в облако</h2><div class="acc-rows">'+CLOUD_GROUPS.map(g=>{
   let note=forced[g.key]?'Отключено вместе с «'+forced[g.key]+'»':g.note||'';
   return '<label class="acc-row"><span><b>'+g.label+'</b><span>'+note+'</span></span><input type="checkbox" class="switch" data-cloud="'+g.key+'" '+(skip[g.key]?'':'checked')+(forced[g.key]?' disabled':'')+' onchange="accSetUpload(\''+g.key+'\',this.checked)"></label>';
  }).join('')+'</div><p class="muted small">Выключенное хранится только в этом браузере и не появится на других устройствах. Сделайте резервную копию, чтобы не потерять его.</p>'+
  (cloudUser()?'<div class="acc-actions"><button type="button" class="danger" onclick="accDeleteCloud()">Удалить все данные из облака</button></div>':'')+'</div>';
 let del='<div class="card acc-card"><h2>Удалить по отдельности</h2><div class="acc-rows">'+DATA_PARTS.map(p=>{
   let n=p[3]();
   return '<div class="acc-row"><div><b>'+p[1]+' · '+n+'</b><span>'+p[2]+'</span></div><button type="button" class="danger" data-del="'+p[0]+'" onclick="accDeletePart(\''+p[0]+'\')"'+(n?'':' disabled')+'>Удалить</button></div>';
  }).join('')+'</div><p class="muted small">Удаление действует и в облаке после синхронизации.</p><div class="acc-actions"><button type="button" onclick="doBackup()">Сначала скачать копию</button></div></div>';
 return '<div class="acc-cols">'+del+cloud+'</div>';
}
async function accSetUpload(key,on){
 let g=CLOUD_GROUPS.find(x=>x.key===key);
 if(!on&&!await uiConfirm('«'+g.label+'»: данные будут убраны из облака и останутся только в этом браузере. Продолжить?'))return render();
 let skip=Object.assign({},D.settings.cloudSkip);
 if(on)delete skip[key];
 else{skip[key]=true;(g.needs||[]).forEach(k=>skip[k]=true)}
 /* уроки и планирование не могут быть в облаке без классов */
 if(on&&(key==='lessons'||key==='planning'))delete skip.roster;
 if(on&&key==='roster'){delete skip.lessons;delete skip.planning}
 D.settings.cloudSkip=skip;
 save();render();
 cloudSync({force:true});
}
/* Удаляет один раздел и ссылки на него. Возвращает идентификаторы файлов, которые больше не нужны. */
function deleteDataPart(part){
 let files=[];
 const clearLessonRefs=()=>D.lessons.forEach(l=>{l.attendance={};l.grades={};delete l.behaviorNotes;delete l.asked});
 if(part==='lessons')D.lessons=[];
 else if(part==='students'){
  clearLessonRefs();
  D.lessons=D.lessons.filter(l=>!l.tutor);
  D.students=[];D.tutorPayments=[];D.transfers=[];
  D.classes.forEach(c=>{if(c.seating)c.seating.seats={}});
  S.studentId=null;S.selectedStudentIds=new Set();
 }else if(part==='classes'){
  D.lessons=D.lessons.filter(l=>l.tutor);
  D.classes=[];D.transfers=[];D.planStatus=[];D.planEntries=[];D.planLessons=[];D.planCalendar={};
  D.settings.formalSchedule=[];
  if(D.settings.assistant&&D.settings.assistant.notes)D.settings.assistant.notes.classes=[];
  D.students.forEach(s=>{s.classIds=[];delete s.pointsByClass});
  S.classId=null;
 }else if(part==='colleagues'){
  [['class',D.classes],['student',D.students],['lesson',D.lessons]].forEach(([entity,list])=>list.forEach(x=>Object.keys(x.customFields||{}).forEach(k=>{
   let fd=fieldByKey(entity,k);if(fd&&fd.type==='colleagueLink')x.customFields[k]='';
  })));
  D.colleagues=[];
 }else if(part==='materials'){
  files=D.materials.map(m=>m.id);D.materials=[];
  D.lessons.concat(D.lessonTemplates).forEach(x=>{x.materialIds=[]});
  (D.planEntries||[]).concat(D.planLessons||[]).forEach(x=>{x.materials=[]});
 }else if(part==='library')D.lessonTemplates=[];
 else if(part==='planning'){
  D.lessons.forEach(l=>{if(l.ktpId){delete l.ktpId;delete l.customFields.ktpNumber;delete l.customFields.ktpDate}});
  D.planKtp=[];D.planStatus=[];D.planEntries=[];D.planLessons=[];D.federalKtp=[];D.planCalendar={};
 }else if(part==='announcements')D.announcements=[];
 else if(part==='work'){
  files=D.documents.map(m=>m.id);D.meetings=[];D.workTasks=[];D.documents=[];
 }
 return files;
}
async function accDeletePart(part){
 let p=DATA_PARTS.find(x=>x[0]===part);
 if(!await uiConfirm('Удалить «'+p[1]+'» ('+p[3]()+')? '+(p[2]?p[2]+'. ':'')+'Вернуть можно будет только из резервной копии.'))return;
 let files=deleteDataPart(part);
 if(files.length&&CLOUD_ON)cloudSetMeta({drop:(cloudMeta().drop||[]).concat(files)});
 if(!save())return;
 for(let id of files)await fileStoreDelete(id).catch(()=>{});
 render();
}

async function accLink(provider){
 try{await cloudVkStart(provider,false,true)}catch(err){uiAlert(err instanceof CloudOffline?'Нет связи. Проверьте интернет.':err.message)}
}

/* ---------- страница ---------- */
function accountPage(){
 if(!CLOUD_ON){
  return '<div class="acc"><h1>Личный кабинет</h1><div class="card acc-card"><h2>Облако пока не подключено</h2>'+
   '<p class="muted">Чтобы данные хранились в облаке и синхронизировались между устройствами, подключите проект Supabase: заполните <code>js/cloud-config.js</code> (адрес проекта и публичный ключ). Инструкция — в <code>supabase/README.md</code>.</p>'+
   '<p class="muted">Пока всё работает как раньше: данные хранятся в этом браузере, резервные копии можно делать вручную.</p></div>'+accTabsHtml()+accBody(S.accTab==='profile'?accProfileHtml():S.accTab==='data'?accDataHtml():accLocalCard())+'</div>';
 }
 let u=cloudUser();
 if(!u)return '<div class="acc"><div class="acc-welcome"><div class="acc-pitch"><h1>Личный кабинет</h1><p class="acc-lead">Ваши данные всегда под рукой: на любом устройстве и даже без интернета.</p><ul class="acc-perks">'+
  '<li>'+icon('refresh')+'<div><b>Синхронизация</b><span>Классы, уроки, оценки и материалы сохраняются в облаке сами.</span></div></li>'+
  '<li>'+icon('wifi-off')+'<div><b>Работает без сети</b><span>Дневник открывается офлайн, а изменения отправятся, когда появится интернет.</span></div></li>'+
  '<li>'+icon('stats')+'<div><b>Ваша статистика</b><span>Сколько дней вы в дневнике, календарь заходов.</span></div></li>'+
  '<li>'+icon('download')+'<div><b>Резервные копии остаются</b><span>Файл с копией можно скачать в любой момент, как раньше.</span></div></li></ul></div>'+accAuthCard()+'</div>'+accLocalCard()+'</div>';
 if(!CLOUD.stats&&!ACC.loading)setTimeout(()=>accLoadStats(),0);
 setTimeout(adminCheck,0);
 if(CLOUD.recovery)setTimeout(accPasswordDialog,0);
 let name=D.settings.teacherName||u.name,tab=accTab();
 let body=tab==='profile'?accProfileHtml():tab==='data'?accDataHtml():tab==='admin'?adminTabHtml():
  '<div class="card acc-card" id="acc-status">'+accStatusHtml()+'</div>'+
  '<div id="acc-stats">'+accStatsHtml()+'</div>'+
  (CLOUD_CFG.vkAppId?'<div class="card acc-card"><h2>Способы входа</h2><div class="acc-actions">'+
   '<button type="button" data-link="vkid" onclick="accLink(\'vkid\')">Привязать ВКонтакте</button>'+
   '<button type="button" data-link="ok_ru" onclick="accLink(\'ok_ru\')">Привязать Одноклассники</button></div>'+
   '<div class="muted small">После привязки можно входить в этот же аккаунт через соцсеть. Дубликат аккаунта не создаётся.</div></div>':'')+
  '<div class="card acc-card"><h2>Аккаунт</h2><div class="acc-actions">'+
   '<button type="button" onclick="accPasswordDialog()">Сменить пароль</button>'+
   '<button type="button" class="danger" onclick="accDeleteAccount()">Удалить аккаунт</button></div>'+
   '<div class="muted small">Данные в этом браузере при этом не удаляются.</div></div>';
 return '<div class="acc"><div class="top"><div><h1>Личный кабинет</h1><div class="muted">'+e(name?name+' · ':'')+e(u.email||'')+'</div></div>'+
  '<div class="toolbar"><button type="button" onclick="accSignOut()">'+icon('door')+'Выйти</button></div></div>'+
  accTabsHtml()+accBody(body)+'</div>';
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
  '</form><div class="muted small">Данные сохраняются в этом браузере и в облаке, поэтому доступны на всех устройствах.</div></div>';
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
/* Новый пароль задаётся в отдельном окне: его можно закрыть кнопкой «Отмена» или Esc. */
function accPasswordDialog(){
 if(document.getElementById('pw-dialog'))return;
 const box=document.createElement('dialog');
 box.id='pw-dialog';box.className='ui-dialog';box.setAttribute('aria-labelledby','pw-title');
 const field=(name,label)=>'<label class="pw-field">'+label+'<input name="'+name+'" type="password" autocomplete="new-password" required></label>';
 box.innerHTML='<form novalidate><h2 id="pw-title">'+(CLOUD.recovery?'Задайте новый пароль':'Смена пароля')+'</h2>'+
  field('pass','Новый пароль (от 8 символов)')+field('again','Повторите пароль')+
  '<p class="pw-msg" role="status"></p><div class="ui-dialog-actions"><button type="button" data-cancel>Отмена</button><button type="submit" class="primary">Сохранить</button></div></form>';
 const form=box.querySelector('form'),msg=box.querySelector('.pw-msg'),go=form.querySelector('[type=submit]');
 box.querySelector('[data-cancel]').addEventListener('click',()=>box.close());
 box.addEventListener('close',()=>{CLOUD.recovery=false;box.remove()});
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  const p=form.elements.pass.value;
  if(p.length<8){msg.textContent='Пароль — не меньше 8 символов.';return}
  if(p!==form.elements.again.value){msg.textContent='Пароли не совпадают.';return}
  go.disabled=true;msg.textContent='';
  try{await cloudSetPassword(p);box.close();uiAlert('Пароль изменён.')}
  catch(err){msg.textContent=err instanceof CloudOffline?'Нет связи с сервером.':err.message;go.disabled=false}
 });
 document.body.appendChild(box);
 box.showModal();
}
async function accSignOut(){
 if(CLOUD.state==='wait'||cloudMeta().dirty){
  if(!await uiConfirm('Есть изменения, которые ещё не ушли в облако. Они останутся в этом браузере, но на других устройствах их не будет. Выйти?'))return;
 }
 await cloudSignOut();render();
}
function accSyncNow(){cloudSync({force:true})}
function accResolve(which){cloudSync({resolve:which,force:true})}
function accSetDays(n){ACC.days=n;let host=document.getElementById('acc-stats');if(host){host.innerHTML=accStatsHtml();statsPlaceThumbs(false)}else render()}
async function accLoadStats(quiet){
 if(ACC.loading||!cloudSession()||!navigator.onLine)return;
 ACC.loading=true;
 try{await cloudFetchStats(365);ACC.loadedAt=Date.now()}
 catch(err){console.warn('Статистика:',err)}
 ACC.loading=false;
 let host=document.getElementById('acc-stats');
 if(host){host.innerHTML=accStatsHtml();statsPlaceThumbs(false)}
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
