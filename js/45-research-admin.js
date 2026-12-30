/* ===================== СТАТИСТИКА ДЛЯ СУПЕР-АДМИНИСТРАТОРА =====================
   Карточки по аккаунту в разделе «Админ» и выгрузка в Excel. Права проверяет сервер. */
const RESEARCH_VIEWS={home:'Главная',day:'День',students:'Ученики',classes:'Классы',class:'Класс',student:'Ученик',lesson:'Урок',search:'Поиск',stats:'Статистика',reports:'Ведомости',finance:'Оплаты',planning:'Планирование',materials:'Материалы',library:'Библиотека',announcements:'Объявления',work:'Работа',settings:'Настройки',account:'Личный кабинет',more:'Ещё',backup:'Резервная копия',section:'Разделы (телефон)',full:'Полная версия (телефон)'};
const RESEARCH_BUTTONS={openNewLesson:'Новый урок',newLesson:'Новый урок (телефон)',openLessonModal:'Открыть урок',startEditLesson:'Редактировать урок',saveLessonEdit:'Сохранить урок',closeModal:'Закрыть окно',
 startLessonPresent:'Начать урок',closeLessonPresent:'Завершить показ урока',toggleAtt:'Отметить присутствие',toggleAttBtn:'Отметить присутствие',allPresent:'Все присутствуют',gradeSheet:'Открыть оценку',pickGrade:'Выбрать оценку',saveGrade:'Сохранить оценку',
 shiftWeek:'Листать недели',curWeek:'Текущая неделя',openStudentPage:'Карточка ученика',openClass:'Страница класса',openNewClass:'Новый класс',openNewStudent:'Новый ученик',openStudentImport:'Импорт учеников',exportTables:'Выгрузка в Excel',doBackup:'Резервная копия',
 printNow:'Печать',printSavePdf:'Сохранить PDF',openMaterial:'Открыть материал',toggleTheme:'Сменить тему',toggleTutorMode:'Режим репетитора',other:'Прочие элементы'};
function researchButtonName(k){
 const [fn,view]=k.split(':');
 if((fn==='goto'||fn==='go')&&view)return 'Переход: '+(RESEARCH_VIEWS[view]||view);
 return RESEARCH_BUTTONS[k]||k;
}
const researchTime=sec=>{sec=Math.round(sec||0);const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);return h?h+' ч '+m+' мин':m?m+' мин '+(sec%60)+' с':sec+' с'};

/* Сводка по строкам «по дням» и записям об уроках и заходах. */
function researchSummary(x){
 const days={},hours=Array(24).fill(0),weekdays=Array(7).fill(0),buttons={},views={},actions={};
 const add=(o,k,n)=>{o[k]=(o[k]||0)+n};
 (x.days||[]).forEach(d=>{
  const day=days[d.day]||(days[d.day]={seconds:0,sessions:0,clicks:0,active:0,measured:0});
  day.active+=+d.seconds||0;day.sessions+=+d.sessions||0;
  Object.entries(d.events||{}).forEach(([k,n])=>{
   n=+n||0;const [type,...rest]=k.split(':'),name=rest.join(':');
   if(k==='sec')day.measured+=n;
   else if(type==='hour'){hours[+name]+=n;weekdays[(new Date(d.day+'T00:00:00Z').getUTCDay()+6)%7]+=n}
   else if(type==='view_sec')add(views,name,n);
   else if(type==='click'){add(buttons,name,n);day.clicks+=n}
   else add(actions,k,n);
  });
 });
 /* время: подробный счётчик, а за дни до его появления — прежний */
 Object.values(days).forEach(d=>d.seconds=d.measured||d.active);
 const list=kind=>(x.items||[]).filter(i=>i.kind===kind).map(i=>Object.assign({key:i.key,participant:i.participant},i.data));
 const lessons=list('lesson'),sessions=list('session');
 const done=lessons.filter(l=>!l.before&&l.fullAt);
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
 const total=Object.values(days).reduce((s,d)=>s+d.seconds,0);
 const active=Object.values(days).filter(d=>d.seconds>0||d.sessions>0).length;
 return {days,hours,weekdays,buttons,views,actions,lessons,sessions,done,total,active,
  perDay:active?total/active:0,perSession:avg(sessions.map(s=>s.seconds||0)),perLesson:avg(done.map(l=>l.secondsToFull||0)),
  clicks:Object.values(buttons).reduce((s,n)=>s+n,0)};
}
const researchSorted=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]);
function researchBars(title,rows,fmt){
 const max=Math.max(1,...rows.map(r=>r[1]));
 return '<section><h3>'+title+'</h3>'+(rows.some(r=>r[1])?rows.map(r=>'<div class="rs-bar"><span>'+e(r[0])+'</span><i><b style="width:'+(r[1]/max*100).toFixed(1)+'%"></b></i><em>'+e(String(fmt?fmt(r[1]):r[1]))+'</em></div>').join(''):'<p class="muted small">Пока нет данных.</p>')+'</section>';
}
/* x — ответ admin_user_research, d — данные пользователя из облака */
function researchUserHtml(x,d){
 if(!x)return '<p class="muted small">Статистика недоступна: примените миграцию 20261230000000_research.sql.</p>';
 const s=researchSummary(x),lessons=(d.lessons||[]).filter(l=>!l.cancelled),classes=d.classes||[];
 const share=test=>lessons.length?Math.round(lessons.filter(test).length/lessons.length*100)+'%':'—';
 const tile=(value,label)=>'<div class="rs-tile"><b>'+value+'</b><span>'+label+'</span></div>';
 const lessonName=key=>{const l=(d.lessons||[]).find(l=>l.id===key);if(!l)return 'удалённый урок';return fmtDate(l.date)+' '+((classes.find(c=>c.id===l.classId)||{}).name||'')};
 const some=o=>Object.keys(o||{}).length>0;
 return '<div class="rs"><div class="acc-actions"><button type="button" onclick="researchSwitchUser('+!!x.off+')">'+(x.off?'Включить сбор у этого пользователя':'Выключить сбор у этого пользователя')+'</button>'+(x.off?'<span class="muted small">Сбор выключен</span>':'')+'</div><div class="rs-tiles">'+
   tile(researchTime(s.total),'всего в приложении')+tile(s.active,'дней работы')+tile(researchTime(s.perDay),'в среднем за день')+
   tile(researchTime(s.perSession),'средний заход ('+s.sessions.length+')')+tile(s.done.length?researchTime(s.perLesson):'—','до полного заполнения урока ('+s.done.length+')')+tile(s.clicks,'нажатий')+
   tile(share(l=>(l.topic||'').trim()),'уроков с темой')+tile(share(l=>some(l.attendance)),'с посещаемостью')+tile(share(l=>some(l.grades)),'с оценками')+'</div>'+
  '<div class="rs-cols">'+
  researchBars('По дням (последние 14 с активностью)',Object.keys(s.days).sort().slice(-14).map(k=>[fmtDate(k),s.days[k].seconds]),researchTime)+
  researchBars('В какое время',s.hours.map((v,h)=>[h+':00',v]).filter(r=>r[1]),researchTime)+
  researchBars('Дни недели',['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((n,i)=>[n,s.weekdays[i]]),researchTime)+
  researchBars('Разделы по времени',researchSorted(s.views).slice(0,10).map(r=>[RESEARCH_VIEWS[r[0]]||r[0],r[1]]),researchTime)+
  researchBars('Частые кнопки',researchSorted(s.buttons).slice(0,12).map(r=>[researchButtonName(r[0]),r[1]]))+
  researchBars('Время на уроки (последние)',s.lessons.slice().sort((a,b)=>b.first-a.first).slice(0,12).map(l=>[lessonName(l.key)+(l.full?' ✓':''),l.seconds]),researchTime)+
  '</div></div>';
}

function researchSheets(x){
 const s=researchSummary(x),days=x.days||[],stamp=t=>{if(!t)return '';const d=new Date(t),p=n=>String(n).padStart(2,'0');return p(d.getDate())+'.'+p(d.getMonth()+1)+'.'+d.getFullYear()+' '+p(d.getHours())+':'+p(d.getMinutes())};
 const min=sec=>Math.round((sec||0)/6)/10,yes=v=>v?'Да':'';
 const summary=(x.participants||[]).map(p=>{
  const one=researchSummary({days:days.filter(d=>d.participant===p.participant),items:(x.items||[]).filter(i=>i.participant===p.participant)});
  return [p.participant,p.registered,p.classes,p.students,p.lessons,one.active,min(one.total),min(one.perDay),one.sessions.length,min(one.perSession),one.done.length,min(one.perLesson),one.clicks];
 });
 const long=pick=>[].concat(...days.map(d=>pick(d).map(r=>[d.participant,d.day,d.device,...r])));
 const events=type=>d=>Object.entries(d.events||{}).filter(([k])=>k.startsWith(type+':')).map(([k,n])=>[k.slice(type.length+1),+n]);
 return [
  {name:'Сводка',rows:[['Участник','Регистрация','Классов','Учеников','Уроков','Дней работы','Всего, мин','Минут в день','Заходов','Средний заход, мин','Заполнено уроков','До заполнения урока, мин','Нажатий']].concat(summary)},
  {name:'По дням',rows:[['Участник','День','Устройство','Платформа','Экран','Режим','Тема','Версия','Сессий','Активных минут']].concat(
    days.map(d=>[d.participant,d.day,d.device,d.platform,d.screen,d.mode,d.theme,d.version,d.sessions,min((d.events||{}).sec||d.seconds)]))},
  {name:'По часам',rows:[['Участник','День','Устройство','Час','Минут']].concat(long(d=>events('hour')(d).map(([h,n])=>[+h,min(n)])))},
  {name:'Кнопки',rows:[['Участник','День','Устройство','Кнопка','Код','Нажатий']].concat(long(d=>events('click')(d).map(([k,n])=>[researchButtonName(k),k,n])))},
  {name:'Кнопки всего',rows:[['Кнопка','Код','Нажатий']].concat(researchSorted(s.buttons).map(([k,n])=>[researchButtonName(k),k,n]))},
  {name:'Разделы',rows:[['Участник','День','Устройство','Раздел','Минут']].concat(long(d=>events('view_sec')(d).map(([v,n])=>[RESEARCH_VIEWS[v]||v,min(n)])))},
  {name:'Действия',rows:[['Участник','День','Устройство','Действие','Раз']].concat(long(d=>Object.entries(d.events||{}).filter(([k])=>k!=='sec'&&!k.includes(':')).map(([k,n])=>[k,+n])))},
  {name:'Уроки',rows:[['Участник','Урок (код)','Впервые открыт','Открыт, мин','Заполнен','До заполнения, мин','Заполнен до наблюдения','Тема','План','Посещаемость','Оценки']].concat(
    s.lessons.map(l=>[l.participant,l.key,stamp(l.first),min(l.seconds),yes(l.full),l.fullAt?min(l.secondsToFull):'',yes(l.before),yes(l.topic),yes(l.plan),yes(l.attendance),yes(l.grades)]))},
  {name:'Заходы',rows:[['Участник','Начало','День недели (1=Пн)','Час','Минут','Нажатий']].concat(
    s.sessions.map(v=>[v.participant,stamp(v.start),v.weekday,v.hour,min(v.seconds),v.clicks||0]))}
 ];
}
async function researchExport(){
 try{
  const x=await cloudRpc('admin_export_research');
  if(!(x.participants||[]).length)return uiAlert('Участников пока нет.');
  saveXlsx('Данные исследования '+toISO(appNow()),researchSheets(x));
 }catch(err){uiAlert('Не получилось выгрузить: '+adminErr(err))}
}

/* ---------- выключатели сбора (видны только супер-администратору) ---------- */
let _researchAll=null; /* null — ещё не знаем */
function researchAdminHtml(){
 if(_researchAll===null)setTimeout(researchStatus,0);
 return '<div class="card acc-card"><h2>Данные для ВКР</h2><p class="muted small">Обезличенная таблица Excel по участникам апробации. Статистика одного аккаунта — по кнопке «Открыть» у пользователя.'+
  (_researchAll===false?' <b>Сбор сейчас выключен у всех.</b>':'')+'</p><div class="acc-actions"><button type="button" onclick="researchExport()">Выгрузить данные исследования</button>'+
  (_researchAll===null?'':'<button type="button" onclick="researchSwitchAll()">'+(_researchAll?'Выключить сбор у всех':'Включить сбор у всех')+'</button>')+'</div></div>';
}
let _researchAsking=false;
async function researchStatus(){
 if(_researchAsking)return;
 _researchAsking=true;
 try{_researchAll=await cloudRpc('admin_research_status')===true;adminPaint()}
 catch(err){/* миграция ещё не применена */}
 _researchAsking=false;
}
async function researchSwitchAll(){
 const on=!_researchAll;
 if(!await uiConfirm(on?'Включить сбор статистики у всех?':'Выключить сбор статистики у всех? Уже собранное останется.'))return;
 try{await cloudRpc('admin_set_research',{p_user:null,p_on:on});_researchAll=on;adminPaint()}
 catch(err){uiAlert('Не получилось: '+adminErr(err))}
}
async function researchSwitchUser(on){
 const id=ADMIN.open;if(!id)return;
 try{
  await cloudRpc('admin_set_research',{p_user:id,p_on:on});
  const usage=await cloudRpc('admin_user_research',{p_user:id});
  if(ADMIN.open===id){ADMIN.usage=usage;adminPaint()}
 }catch(err){uiAlert('Не получилось: '+adminErr(err))}
}
