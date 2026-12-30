/* ===================== ДАННЫЕ ДЛЯ ИССЛЕДОВАНИЯ (только по согласию) =====================
   Считаем, какими функциями пользуются, и отправляем суточные счётчики. Имена учеников, оценки
   и тексты не читаются. Пока пользователь не включил участие в кабинете, ничего не записывается.
   Сервер: supabase/migrations/20261230000000_research.sql. */
const RESEARCH_KEY='teacher-diary-research';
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
 const r=cloudLsGet(RESEARCH_KEY);
 return r&&r.uid===user.id?r:{uid:user.id,on:false,days:{}};
}
const researchOn=()=>{const r=researchLoad();return !!(r&&r.on)};
/* мобильная версия: её страницы и полная версия, открытая внутри неё */
const researchMobile=()=>/\/m\//.test(location.pathname)||!!(typeof EMBED!=='undefined'&&EMBED);
function researchCount(name){
 const r=researchLoad();if(!r||!r.on)return;
 const day=toISO(appNow()),d=r.days[day]||(r.days[day]={events:{}});
 d.events[name]=(d.events[name]||0)+1;
 const width=Math.min(screen.width,screen.height);
 Object.assign(d,{dirty:true,
  platform:({A:'android',W:'windows',P:'apple'}[APP_PLATFORM]||'web')+(researchMobile()?'-mobile':''),
  screen:width<600?'phone':width<900?'tablet':'desktop',
  mode:S.tutorMode?'tutor':'teacher',
  theme:(document.documentElement.dataset.theme||'').slice(0,32),
  version:APP_VERSION});
 Object.keys(r.days).sort().slice(0,-120).forEach(k=>delete r.days[k]);
 cloudLsSet(RESEARCH_KEY,r);
}

let _researchStarted=false;
function researchStart(){
 if(_researchStarted)return;
 _researchStarted=true;
 Object.keys(RESEARCH_ACTIONS).forEach(fn=>{
  const g=window[fn];
  if(typeof g==='function')window[fn]=function(){try{researchCount(RESEARCH_ACTIONS[fn])}catch(err){}return g.apply(this,arguments)};
 });
 /* ошибки — только их число, без текста: в тексте могут оказаться чужие данные */
 window.addEventListener('error',()=>researchCount('js_error'));
 window.addEventListener('unhandledrejection',()=>researchCount('js_error'));
 /* мобильная версия переключает экраны по адресу, а не через goto */
 if(/\/m\//.test(location.pathname)){
  const view=()=>{const v=(location.hash.slice(1).match(/^[a-z]+/)||['day'])[0];researchCount('screen_'+v)};
  window.addEventListener('hashchange',view);
  view();
 }else if(!researchMobile())researchCount('app_open');
 researchRefresh();
}
/* Согласие хранится на сервере: включённое на другом устройстве действует и здесь. */
async function researchRefresh(){
 if(!CLOUD_ON||!cloudUser()||!navigator.onLine)return;
 try{researchSet(await cloudRpc('get_research_consent')===true)}catch(err){/* миграция ещё не применена */}
}
function researchSet(on){
 const r=researchLoad();if(!r)return;
 const was=r.on;
 r.on=on;if(!on)r.days={};
 cloudLsSet(RESEARCH_KEY,r);
 if(was!==on&&S.view==='account'&&!cloudUiBusy())render();
}
async function researchSend(){
 const r=researchLoad();if(!r||!r.on)return;
 const days=Object.keys(r.days).filter(k=>r.days[k].dirty).sort().map(day=>{const d=Object.assign({day},r.days[day]);delete d.dirty;return d});
 if(!days.length)return;
 try{
  await cloudRpc('record_research',{p_device:cloudDeviceId(),p_days:days});
  const now=researchLoad();
  days.forEach(s=>{const d=now.days[s.day];if(d&&JSON.stringify(d.events)===JSON.stringify(s.events))d.dirty=false});
  cloudLsSet(RESEARCH_KEY,now);
 }catch(err){console.warn(err)} /* сбой статистики не должен мешать синхронизации */
}

/* ---------- кабинет ---------- */
function researchCardHtml(){
 return '<div class="card acc-card"><h2>Участие в исследовании</h2><div class="acc-rows"><label class="acc-row"><span><b>Передавать данные об использовании</b>'+
  '<span>Для выпускной квалификационной работы автора дневника</span></span><input type="checkbox" class="switch" id="research-switch" '+(researchOn()?'checked':'')+' onchange="researchToggle(this.checked)"></label></div>'+
  '<p class="muted small">Участие добровольное. Собираются: дни и время работы, открытые разделы, число действий (уроки, оценки, импорт и выгрузка, печать), тип устройства, режим и оформление, число ошибок, а также сколько у вас классов, учеников и уроков. Имена, оценки и тексты в выгрузку не попадают, вместо вашего имени и почты — номер. Если выключить, накопленное для исследования удаляется.</p></div>';
}
async function researchToggle(on){
 try{await cloudRpc('set_research_consent',{p_on:on});researchSet(on);if(on){researchCount('consent_on');cloudSchedule(800)}}
 catch(err){uiAlert('Не получилось сохранить выбор. Проверьте связь и попробуйте ещё раз.')}
 render();
}

/* ---------- выгрузка для супер-администратора ---------- */
async function researchExport(){
 try{
  const x=await cloudRpc('admin_export_research'),days=x.days||[];
  if(!(x.participants||[]).length)return uiAlert('Пока никто не включил участие в исследовании.');
  const long=key=>[].concat(...days.map(d=>Object.entries(d[key]||{}).map(([name,n])=>[d.participant,d.day,d.device,name,+n||0])));
  saveXlsx('Данные исследования '+toISO(appNow()),[
   {name:'Участники',rows:[['Участник','Согласие с','Регистрация','Классов','Учеников','Уроков']].concat(x.participants.map(p=>[p.participant,p.since,p.registered,p.classes,p.students,p.lessons]))},
   {name:'По дням',rows:[['Участник','День','Устройство','Платформа','Экран','Режим','Тема','Версия','Сессий','Активных секунд']].concat(
     days.map(d=>[d.participant,d.day,d.device,d.platform,d.screen,d.mode,d.theme,d.version,d.sessions,d.seconds]))},
   {name:'Действия',rows:[['Участник','День','Устройство','Действие','Раз']].concat(long('events'))},
   {name:'Разделы',rows:[['Участник','День','Устройство','Раздел','Открытий']].concat(long('views'))}
  ]);
 }catch(err){uiAlert('Не получилось выгрузить: '+adminErr(err))}
}
