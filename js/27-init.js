/* ===================== ЗАПУСК ===================== */
console.log('Дневник учителя — версия '+APP_VERSION_LABEL);

/* Место для подключения к БД. Сейчас данные лежат в этом браузере, ждать нечего.
   Функция может быть асинхронной: экран загрузки дождётся её. Ошибка покажет экран сбоя. */
async function connectStorage(){
 /* Облако не блокирует запуск: без интернета дневник открывается из этого браузера. */
 if(typeof cloudInitEarly==='function')cloudInitEarly();
}
/* Место для входа в аккаунт: здесь же можно показать форму и дождаться пользователя. */
async function signIn(){await authGate()}

/* Внутри мобильной версии (?embed=раздел[&id=…]) — только режим учителя, без планирования уроков. */
const EMBED=(function(){const q=new URLSearchParams(location.search);return q.has('embed')?{view:q.get('embed'),id:q.get('id')||''}:null})();
function loadDiary(){
 loadData();
 planDefaults();
 S.tutorMode=EMBED?false:!!D.settings.tutorMode;
 tutorMigrate();
 if(EMBED&&EMBED.view!=='planning'&&EMBED.view!=='lesson'&&EMBED.view!=='home')S.view=EMBED.view;
 if(EMBED&&EMBED.view==='class'&&C(EMBED.id)){S.classId=EMBED.id;S.tab='lessons'}
 if(EMBED&&EMBED.view==='student'&&P(EMBED.id))S.studentId=EMBED.id;
 if(EMBED&&EMBED.view==='lesson'&&L(EMBED.id)&&C(L(EMBED.id).classId)){S.view='class';S.classId=L(EMBED.id).classId;S.tab='lessons'}
}
/* Новое устройство: сначала забираем записи из облака, но не держим экран дольше 8 секунд. */
async function firstPull(){
 if(EMBED||!cloudSession()||cloudHasLocalData()||!navigator.onLine)return;
 await Promise.race([cloudSync(),new Promise(r=>setTimeout(r,8000))]);
}
function showDiary(){
 syncTutorHeader();
 if(typeof TeacherDiaryTheme!=='undefined'&&TeacherDiaryTheme.themes.indexOf(D.settings.colorMode)!==-1){
  TeacherDiaryTheme.set(D.settings.colorMode,false);
 }
 purgeOldArchivedLessons();
 repairMissingLessonTimes();
 render();
 if(typeof cloudStart==='function')cloudStart();
 if(EMBED&&EMBED.view==='lesson'&&L(EMBED.id))openLessonModal(EMBED.id);
 if(EMBED)return;
 initWeather();
 initAssistant();
 if(typeof tourAutoStart==='function')tourAutoStart();
}

function downloadRawData(){
 let url=URL.createObjectURL(new Blob([localStorage.getItem(LS_KEY)||''],{type:'application/json'}));
 let a=document.createElement('a');a.href=url;a.download='Дневник-учителя-повреждённые-данные-'+toISO(appNow())+'.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function startEmpty(){
 if(!await uiConfirm('Начать с пустым дневником? Повреждённые данные останутся в браузере отдельной копией, но лучше сначала скачать их.'))return;
 try{
  localStorage.setItem(LS_KEY+'_corrupted_'+Date.now(),localStorage.getItem(LS_KEY));
  localStorage.removeItem(LS_KEY);
 }catch(err){
  if(!await uiConfirm('Сохранить отдельную копию не удалось. Всё равно удалить повреждённые данные?'))return;
  localStorage.removeItem(LS_KEY);
 }
 location.reload();
}
function showBootError(err){
 console.warn('Ошибка запуска:',err);
 let reload={label:'Обновить страницу',run:()=>location.reload(),primary:true};
 if(err instanceof DataCorruptError){
  Boot.fail('Сохранённые данные повреждены','Мы ничего не меняли и не удаляли. Скачайте данные, чтобы не потерять их, а затем можно начать с пустым дневником и восстановить резервную копию.',
   [{label:'Скачать данные',run:downloadRawData,primary:true},{label:'Начать с пустым',run:startEmpty}]);
 }else{
  Boot.fail('Не удалось загрузить дневник','Ваши данные не удалялись. Обновите страницу. Если не поможет, обратитесь к разработчику.',[reload]);
 }
}

/* Дневник открыт в двух вкладках: подхватываем сохранённое в другой, чтобы не затереть. */
window.addEventListener('storage',ev=>{
 if(!D||ev.key!==LS_KEY||!ev.newValue||!document.documentElement.dataset.ready)return;
 /* пока открыт вопрос пользователю, данные под ним не подменяем */
 uiWhenIdle(applyOtherTabData);
});
function applyOtherTabData(){
 const value=localStorage.getItem(LS_KEY);
 if(!value)return;
 const prev=D,editing=S.lessonModal&&S.lessonModal.mode==='edit';
 const editedBefore=editing&&JSON.stringify(L(S.lessonModal.draft.id));
 try{D=JSON.parse(value);normalizeData();planDefaults()}
 catch(err){D=prev;console.warn(err);return}
 if(editing&&editedBefore!==JSON.stringify(L(S.lessonModal.draft.id)))S.lessonModal.externalChange=true;
 if(S.view==='class'&&!C(S.classId)||S.view==='student'&&!P(S.studentId))S.view='home';
 /* открытое окно не перерисовываем, чтобы не потерять набранное */
 const modal=S.lessonModal;S.lessonModal=null;
 render();
 S.lessonModal=modal;
}

Boot.run([
 {text:'Подключаемся…',run:connectStorage},
 {text:'Проверяем вход…',run:signIn},
 {text:'Загружаем данные…',run:loadDiary},
 {text:'Получаем данные из облака…',run:firstPull},
 {text:'Открываем дневник…',run:showDiary}
]).catch(showBootError);
