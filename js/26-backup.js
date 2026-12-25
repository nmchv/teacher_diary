/* ===================== РЕЗЕРВНАЯ КОПИЯ ===================== */
function backupPage(){
 let last=D.settings.lastBackupAt;
 let days=last?Math.max(0,daysBetween(last,toISO(appNow()))):null;
 let fresh=days!==null&&days<=14;
 let ago=days===0?'сегодня':days===1?'вчера':days+' '+libPlural(days,'день','дня','дней')+' назад';
 let row=(ic,title,note,action,cls)=>'<button type="button" class="bk-row'+(cls?' '+cls:'')+'" onclick="'+action+'">'+icon(ic)+
  '<span class="bk-row-main"><b>'+title+'</b><span>'+note+'</span></span>'+icon('right')+'</button>';
 return '<div class="bk">'+
  '<h1>Резервная копия</h1>'+
  '<div class="card bk-main">'+
   '<div class="bk-state '+(fresh?'ok':'old')+'">'+icon(fresh?'check':'clock')+'</div>'+
   '<div class="bk-title">'+(last?'Копия сделана '+ago:'Копии ещё нет')+'</div>'+
   '<div class="bk-sub">'+(last?fmtDate(last)+' · ':'')+'Все данные и файлы материалов в одном файле</div>'+
   '<button type="button" class="primary bk-save" onclick="doBackup()">'+icon('download')+'Скачать копию</button>'+
  '</div>'+
  '<div class="card bk-list">'+
   row('upload','Восстановить из файла','Заменит все текущие данные',"document.getElementById('restore-input').click()")+
   row('refresh','Демонстрационные данные','Пример классов и уроков вместо ваших','loadDemoData()')+
   row('trash','Очистить всё','Удалить все данные без возможности вернуть','clearAllData()','bk-danger')+
  '</div>'+
  '<input id="restore-input" type="file" accept=".json" hidden onchange="doRestore(this)">'+
 '</div>';
}
async function doBackup(){
 let files=await fileStoreAll();
 let filesEncoded=[];
 for(let f of files){filesEncoded.push({id:f.id,data:await blobToBase64(f.blob)})}
 D.settings.lastBackupAt=toISO(appNow());
 D.settings.backupReminder={lastShown:toISO(appNow())};
 save();
 let payload={exportedAt:new Date().toISOString(),app:'teacher-diary',version:3,D,files:filesEncoded};
 let blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
 let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Дневник-учителя-backup-'+D.settings.lastBackupAt+'.json';a.click();URL.revokeObjectURL(url);
 render();
}
async function doRestore(input){
  let f=input.files[0];if(!f)return;
  input.value='';
  if(!await uiConfirm('Импорт заменит все текущие данные в этом браузере и в облаке данными из файла. Продолжить?'))return;
  let r=new FileReader();
  r.onload=async()=>{
   try{
    let payload;
    try{payload=JSON.parse(r.result)}catch(err){throw new BackupError('это не файл резервной копии')}
    await restoreFromPayload(payload);
    if(typeof cloudMarkReplace==='function'&&cloudSession())cloudMarkReplace();
    uiAlert('Данные успешно восстановлены.');
    S.view='home';render();
   }catch(err){console.warn(err);uiAlert(restoreErrorText(err))}
  };
  r.readAsText(f);
}
class BackupError extends Error{}
function restoreErrorText(err){
 return 'Не удалось восстановить данные: '+(err instanceof BackupError?err.message:'файл повреждён или в браузере не хватает места')+'. Текущие данные не изменены.';
}
/* Проверяет файл до того, как что-либо менять. Возвращает копию данных. */
function checkBackup(payload){
 const bad=m=>{throw new BackupError(m)};
 if(!isObj(payload)||!isObj(payload.D))bad('это не файл резервной копии дневника');
 if(payload.app!==undefined&&payload.app!=='teacher-diary')bad('файл создан другим приложением');
 const src=payload.D;
 ['classes','students','lessons'].forEach(k=>{if(!Array.isArray(src[k]))bad('в файле нет раздела «'+k+'»')});
 Object.keys(src).forEach(k=>{
  if(['classes','students','lessons','materials','colleagues','announcements','lessonTemplates'].includes(k)){
   if(!Array.isArray(src[k])||!src[k].every(x=>isObj(x)&&x.id!==undefined))bad('раздел «'+k+'» повреждён');
  }
 });
 if(src.settings!==undefined&&!isObj(src.settings))bad('настройки повреждены');
 /* Идентификаторы и имена ключей попадают в разметку, поэтому спецсимволы в них запрещены. */
 const unsafe=v=>typeof v==='string'&&/["'<>\\`&]/.test(v);
 const walk=(v,depth)=>{
  if(depth>30)bad('слишком глубокая структура');
  if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return}
  if(!isObj(v))return;
  Object.keys(v).forEach(k=>{
   if(k==='__proto__'||unsafe(k))bad('недопустимое имя поля');
   let val=v[k];
   if((k==='id'||k==='key'||/Ids?$/.test(k))&&(Array.isArray(val)?val.some(unsafe):unsafe(val)))bad('недопустимый идентификатор');
   walk(val,depth+1);
  });
 };
 walk(src,0);
 if(payload.files!==undefined&&!(Array.isArray(payload.files)&&payload.files.every(f=>isObj(f)&&typeof f.id==='string'&&!unsafe(f.id)&&/^data:/i.test(f.data))))bad('вложенные файлы повреждены');
 return JSON.parse(JSON.stringify(src));
}
/* Подставляет демонстрационные данные из demo-data.json. Ошибки уходят вызывающему, текущие данные при этом целы. */
async function restoreDemoData(){
  let resp=await fetch('demo-data.json?'+new Date().getTime());
  if(!resp.ok)throw new Error('HTTP '+resp.status);
  /* город для погоды у каждого свой: демо-данные его не меняют */
  let city=D.settings.weatherCity,place=D.settings.weatherPlace;
  await restoreFromPayload(await resp.json());
  if(city!==undefined){D.settings.weatherCity=city;if(place)D.settings.weatherPlace=place;else delete D.settings.weatherPlace;save();initWeather()}
}
async function loadDemoData(){
  if(!await uiConfirm('Загрузка демонстрационных данных заменит все текущие данные приложения. Продолжить?'))return;
  try{
   await restoreDemoData();
   uiAlert('Демонстрационные данные успешно загружены.');
   S.view='home';render();
   }catch(err){uiAlert('Не удалось загрузить демонстрационные данные.');console.warn(err)}
}
async function clearAllData(){
  if(!await uiConfirm('Это полностью удалит все ваши данные: классы, учеников, уроки, оценки, посещаемость, материалы, настройки и всё остальное. Действие необратимо. Рекомендуется вручную сделать резервную копию перед очисткой. Продолжить?'))return;
  try{
    await fileStoreClear();
    const cloudSkip=D.settings.cloudSkip;
    D=defaultData();
    if(cloudSkip)D.settings.cloudSkip=cloudSkip;
    normalizeData();
    planDefaults();
    save();
    uiAlert('Все данные удалены.');
    S.view='home';render();
  }catch(err){uiAlert('Не удалось очистить данные.');console.error(err)}
}
async function restoreFromPayload(payload,opts){
  opts=opts||{};
  const next=checkBackup(payload);
  const files=[];
  for(let fe of (payload.files||[]))files.push({id:fe.id,blob:await base64ToBlob(fe.data)});
  const prev=D,prevRaw=localStorage.getItem(LS_KEY),prevView=S.view;
  try{
    D=next;normalizeData();planDefaults();
    if(!opts.fromCloud&&prev&&prev.settings.cloudSkip)D.settings.cloudSkip=prev.settings.cloudSkip;
    D.settings.tutorMode=!!S.tutorMode; /* режим остаётся тем, в котором сейчас работают */
    S.view='home';S.classId=null;S.studentId=null;S.lessonModal=null;
    S.selectedStudentIds=new Set();
    page(); /* пробная сборка главной: ловит повреждения, которые не видны по структуре */
    if(!save())throw new Error('quota');
    if(!opts.keepFiles)await fileStoreReplace(files);
  }catch(err){
    D=prev;S.view=prevView;
    try{if(prevRaw===null)localStorage.removeItem(LS_KEY);else localStorage.setItem(LS_KEY,prevRaw);unsavedChanges=false;hideSaveError()}catch(e2){console.warn(e2)}
    throw err;
  }
}

function repairMissingLessonTimes(){
 let fixed=0;
 D.lessons.forEach(l=>{
  if(l.lessonNumber&&(!l.startTime||!l.endTime)){
   let t=timeFor(l.lessonNumber);
   if(!l.startTime&&t.start)l.startTime=t.start;
   if(!l.endTime&&t.end)l.endTime=t.end;
   fixed++;
  }
 });
 if(fixed)save();
 return fixed;
}

