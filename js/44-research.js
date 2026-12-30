/* ===================== СТАТИСТИКА ДЛЯ ИССЛЕДОВАНИЯ (апробация) =====================
   Включена по умолчанию, отключается в личном кабинете. Отправляются только числа и названия
   кнопок из кода: время, нажатия, заполнение уроков. Имена, оценки и тексты не передаются.
   Сервер: supabase/migrations/20261230000000_research.sql. */
const RESEARCH_KEY='teacher-diary-research';
const RESEARCH_TICK=5,RESEARCH_IDLE=60000,RESEARCH_SESSION_GAP=30*60000;
/* функция приложения → название действия. Считаются запуски (нажатия), а не успешные сохранения. */
const RESEARCH_ACTIONS={
 openNewLesson:'lesson_new',createLesson:'lesson_create',openLessonModal:'lesson_open',saveLessonEdit:'lesson_edit',openDuplicateLesson:'lesson_copy',
 saveGrade:'grade_mobile',savePresentGrade:'grade_present',saveQuickGrade:'grade_quick',startLessonPresent:'lesson_present',
 saveNewClass:'class_add',saveNewStudent:'student_add',saveClass:'class_form_mobile',saveStudent:'student_form_mobile',
 doStudentImport:'excel_import',exportTables:'excel_export',openKtpImport:'ktp_import',printNow:'print',printSavePdf:'pdf_save',
 doBackup:'backup_save',doRestore:'backup_restore',saveAnnouncement:'announcement_add',openFileViewer:'file_open',
 saveTutorPayment:'tutor_payment',startTour:'tour_start'
};

function researchLoad(){
 const user=cloudUser();if(!user)return null;
 let r=cloudLsGet(RESEARCH_KEY);
 if(!r||r.uid!==user.id)r={uid:user.id,on:true};
 r.days=r.days||{};r.lessons=r.lessons||{};r.sessions=r.sessions||{};
 return r;
}
const researchOn=()=>{const r=researchLoad();return !!(r&&r.on)};
/* мобильная версия: её страницы и полная версия, открытая внутри неё */
const researchMobile=()=>/\/m\//.test(location.pathname)||!!(typeof EMBED!=='undefined'&&EMBED);
function researchDay(r){
 const day=toISO(appNow()),d=r.days[day]||(r.days[day]={events:{}});
 const width=Math.min(screen.width,screen.height);
 Object.assign(d,{dirty:true,
  platform:({A:'android',W:'windows',P:'apple'}[APP_PLATFORM]||'web')+(researchMobile()?'-mobile':''),
  screen:width<600?'phone':width<900?'tablet':'desktop',
  mode:S.tutorMode?'tutor':'teacher',
  theme:(document.documentElement.dataset.theme||'').slice(0,32),
  version:APP_VERSION});
 return d;
}
function researchStore(r){
 const trim=(o,n)=>Object.keys(o).sort((a,b)=>(o[a].t||0)-(o[b].t||0)).slice(0,-n).forEach(k=>delete o[k]);
 Object.keys(r.days).sort().slice(0,-120).forEach(k=>delete r.days[k]);
 trim(r.lessons,400);trim(r.sessions,200);
 cloudLsSet(RESEARCH_KEY,r);
}
const researchAdd=(d,name,n)=>{d.events[name]=(d.events[name]||0)+n};
/* заход: пауза больше получаса начинает новый */
function researchSession(r){
 const now=Date.now();
 let key=Object.keys(r.sessions).find(k=>now-r.sessions[k].t<RESEARCH_SESSION_GAP);
 if(!key){
  const at=appNow();key=String(now);
  r.sessions[key]={start:now,seconds:0,clicks:0,hour:at.getHours(),weekday:(at.getDay()+6)%7+1};
 }
 const s=r.sessions[key];s.t=now;s.dirty=true;
 return s;
}
function researchCount(name,click){
 const r=researchLoad();if(!r||!r.on)return;
 researchAdd(researchDay(r),name,1);
 if(click)researchSession(r).clicks++;
 researchStore(r);
}

/* ---------- какая кнопка нажата: только имя из кода, надписи не читаются (в них бывают имена) ---------- */
function researchButton(target){
 const el=target&&target.closest&&target.closest('button,a[href],[onclick],input[type=checkbox],input[type=radio],input[type=file],select,summary');
 if(!el)return '';
 const code=el.getAttribute('onclick')||el.getAttribute('onchange')||'';
 const fn=(code.match(/[A-Za-z_]\w*(?=\()/g)||[]).find(n=>!['if','stopPropagation','preventDefault','getElementById','click'].includes(n));
 if(fn){
  const view=(fn==='goto'||fn==='go')&&code.match(/\(\s*'([a-z]+)/);
  return (fn+(view?':'+view[1]:'')).slice(0,50);
 }
 const data=Object.keys(el.dataset)[0];
 if(data)return 'data.'+data.slice(0,30);
 if(/^[a-z][a-z-]{1,30}$/.test(el.id))return 'id.'+el.id;
 const link=(el.getAttribute('href')||'').match(/^#([a-z]+)/);
 return link?'link.'+link[1]:'other';
}

/* ---------- время и заполнение уроков ---------- */
let _researchIdle=Date.now(),_researchForm=0;
function researchView(){
 if(/\/m\//.test(location.pathname))return (location.hash.slice(1).match(/^[a-z]+/)||['day'])[0];
 return String(S.view||'home').replace(/[^\w-]/g,'').slice(0,30);
}
function researchLessonId(){
 if(S.lessonPresentId)return S.lessonPresentId;
 if(S.lessonModal&&S.lessonModal.id)return S.lessonModal.id;
 const m=/\/m\//.test(location.pathname)&&location.hash.match(/^#lesson\/([^/]+)/);
 return m?decodeURIComponent(m[1]):'';
}
/* «Заполнен» — есть тема и отмечена посещаемость (или статус «Заполнен» вручную). */
function researchFill(l){
 const some=o=>Object.keys(o||{}).length?1:0;
 const f={topic:(l.topic||'').trim()?1:0,plan:((l.customFields||{}).planText||'').trim()?1:0,attendance:some(l.attendance),grades:some(l.grades)};
 f.full=(f.topic&&f.attendance)||lessonStatus(l)==='green'?1:0;
 return f;
}
/* seconds — сколько времени урок был открыт; secondsToFull — сколько прошло этого времени до полного заполнения.
   before=1: урок был заполнен ещё до начала наблюдения, в средние не берётся. */
function researchTouchLesson(r,id,seconds){
 const l=typeof L==='function'&&L(id);if(!l)return;
 const f=researchFill(l);
 let x=r.lessons[id];
 if(!x){
  x=r.lessons[id]={seconds:_researchForm,first:Date.now(),before:f.full,full:f.full,secondsToFull:0,fullAt:0};
  _researchForm=0;
 }
 const was=JSON.stringify(x);
 x.seconds+=seconds;
 if(f.full&&!x.full&&!x.fullAt){x.secondsToFull=x.seconds;x.fullAt=Date.now()}
 Object.assign(x,f);
 if(seconds||JSON.stringify(x)!==was){x.dirty=true;x.t=Date.now()}
}
function researchTick(){
 if(document.visibilityState!=='visible'||Date.now()-_researchIdle>RESEARCH_IDLE)return;
 /* в мобильной версии время внутри встроенной полной версии считает она сама */
 if(document.querySelector('.frame'))return;
 const r=researchLoad();if(!r||!r.on)return;
 const d=researchDay(r);
 researchAdd(d,'sec',RESEARCH_TICK);
 researchAdd(d,'hour:'+appNow().getHours(),RESEARCH_TICK);
 researchAdd(d,'view_sec:'+researchView(),RESEARCH_TICK);
 researchSession(r).seconds+=RESEARCH_TICK;
 const id=researchLessonId();
 if(id)researchTouchLesson(r,id,RESEARCH_TICK);
 else if(document.getElementById('nl-date'))_researchForm+=RESEARCH_TICK;
 researchStore(r);
}

let _researchStarted=false;
function researchStart(){
 if(_researchStarted)return;
 _researchStarted=true;
 Object.keys(RESEARCH_ACTIONS).forEach(fn=>{
  const g=window[fn];
  if(typeof g==='function')window[fn]=function(){try{researchCount(RESEARCH_ACTIONS[fn])}catch(err){}return g.apply(this,arguments)};
 });
 /* после сохранения сразу отмечаем, заполнен ли открытый урок */
 const save0=window.save;
 if(typeof save0==='function')window.save=function(){
  const result=save0.apply(this,arguments);
  try{const r=researchLoad(),id=researchLessonId();if(r&&r.on&&id){researchTouchLesson(r,id,0);researchStore(r)}}catch(err){}
  return result;
 };
 document.addEventListener('click',ev=>{try{const name=researchButton(ev.target);if(name)researchCount('click:'+name,true)}catch(err){}},true);
 ['mousemove','keydown','pointerdown','touchstart','scroll'].forEach(ev=>window.addEventListener(ev,()=>{_researchIdle=Date.now()},{passive:true,capture:true}));
 setInterval(researchTick,RESEARCH_TICK*1000);
 /* ошибки — только их число, без текста: в тексте могут оказаться чужие данные */
 window.addEventListener('error',()=>researchCount('js_error'));
 window.addEventListener('unhandledrejection',()=>researchCount('js_error'));
 if(typeof EMBED==='undefined'||!EMBED)researchCount('app_open');
 researchNotice();
 researchRefresh();
}
/* Один раз сообщаем о сборе. Полоска внизу не мешает работать с дневником. */
function researchNotice(){
 const r=researchLoad();
 if(!CLOUD_ON||!r||!r.on||r.seen||(typeof EMBED!=='undefined'&&EMBED)||document.getElementById('research-notice'))return;
 const box=document.createElement('div');
 box.id='research-notice';box.setAttribute('role','status');
 box.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:9000;max-width:640px;margin:auto;padding:12px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:var(--color-background-primary,#fff);color:var(--color-text-primary,#111);border:1px solid var(--color-border,#ccc);border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:13px';
 box.innerHTML='<span style="flex:1 1 260px">Идёт апробация: дневник собирает статистику использования (время, нажатия, заполнение уроков) для выпускной квалификационной работы. Имена, оценки и тексты в неё не входят. Отключить можно в личном кабинете.</span><button type="button" class="primary">Понятно</button>';
 box.querySelector('button').onclick=()=>{const x=researchLoad();if(x){x.seen=true;cloudLsSet(RESEARCH_KEY,x)}box.remove()};
 document.body.appendChild(box);
}
/* Отказ хранится на сервере: выключенное на другом устройстве действует и здесь. */
async function researchRefresh(){
 if(!CLOUD_ON||!cloudUser()||!navigator.onLine)return;
 try{researchSet(await cloudRpc('get_research_consent')!==false)}catch(err){/* миграция ещё не применена */}
}
function researchSet(on){
 const r=researchLoad();if(!r)return;
 const was=r.on;
 r.on=on;
 if(!on){r.days={};r.lessons={};r.sessions={};const box=document.getElementById('research-notice');if(box)box.remove()}
 cloudLsSet(RESEARCH_KEY,r);
 if(was!==on&&S.view==='account'&&!cloudUiBusy())render();
}
const researchNumbers=o=>{const out={};Object.keys(o).forEach(k=>{if(k!=='dirty'&&k!=='t'&&typeof o[k]==='number')out[k]=Math.round(o[k])});return out};
async function researchSend(){
 const r=researchLoad();if(!r||!r.on)return;
 const days=Object.keys(r.days).filter(k=>r.days[k].dirty).sort().map(day=>{const d=Object.assign({day},r.days[day]);delete d.dirty;return d});
 const items=[];
 [['session','sessions'],['lesson','lessons']].forEach(([kind,list])=>Object.keys(r[list]).forEach(key=>{
  if(r[list][key].dirty)items.push({kind,key,data:researchNumbers(r[list][key])});
 }));
 items.splice(600);
 if(!days.length&&!items.length)return;
 try{
  await cloudRpc('record_research',{p_device:cloudDeviceId(),p_days:days,p_items:items});
  /* помечаем отправленное, если за время запроса ничего не поменялось */
  const now=researchLoad();
  days.forEach(s=>{const d=now.days[s.day];if(d&&JSON.stringify(d.events)===JSON.stringify(s.events))d.dirty=false});
  items.forEach(s=>{const x=now[s.kind+'s'][s.key];if(x&&JSON.stringify(researchNumbers(x))===JSON.stringify(s.data))x.dirty=false});
  cloudLsSet(RESEARCH_KEY,now);
 }catch(err){console.warn(err)} /* сбой статистики не должен мешать синхронизации */
}

/* ---------- кабинет участника ---------- */
function researchCardHtml(){
 return '<div class="card acc-card"><h2>Участие в исследовании</h2><div class="acc-rows"><label class="acc-row"><span><b>Передавать статистику использования</b>'+
  '<span>Апробация дневника, выпускная квалификационная работа</span></span><input type="checkbox" class="switch" id="research-switch" '+(researchOn()?'checked':'')+' onchange="researchToggle(this.checked)"></label></div>'+
  '<p class="muted small">Включено по умолчанию. Собираются: дни, часы и длительность работы, открытые разделы, нажатые кнопки, время и полнота заполнения уроков, тип устройства, режим и оформление, число ошибок, число классов, учеников и уроков. Имена, оценки и тексты не входят. Автор дневника видит статистику по аккаунтам, в выгрузке для работы вместо имени и почты — номер. Если выключить, накопленное для исследования удаляется.</p></div>';
}
async function researchToggle(on){
 try{await cloudRpc('set_research_consent',{p_on:on});researchSet(on);if(on)cloudSchedule(800)}
 catch(err){uiAlert('Не получилось сохранить выбор. Проверьте связь и попробуйте ещё раз.')}
 render();
}
