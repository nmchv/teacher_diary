/* ===================== РЕЗЕРВНАЯ КОПИЯ ===================== */
function backupPage(){
 return '<div class="top"><div><h1>Резервное копирование</h1><div class="muted">Полный экспорт и импорт всех данных, включая файлы материалов</div></div></div>'+
  '<div class="card"><h2>Экспорт</h2><p class="muted">Создаёт файл со всеми классами, учениками (включая архив), уроками, оценками, посещаемостью, пользовательскими полями, настройками, расписанием/блокировками, шаблонами и библиотекой материалов.</p>'+
   '<p class="small muted">'+(D.settings.lastBackupAt?'Последняя копия: '+fmtDate(D.settings.lastBackupAt):'Резервная копия ещё не создавалась.')+'</p>'+
   '<button class="primary" onclick="doBackup()">'+icon('download')+'Скачать резервную копию</button></div>'+
  '<div class="card"><h2>Импорт</h2><div class="notice">Импорт полностью заменит текущие данные приложения.</div><button onclick="document.getElementById(\'restore-input\').click()">'+icon('upload')+'Восстановить из файла</button><input id="restore-input" type="file" accept=".json" hidden onchange="doRestore(this)"></div>'+
   '<div class="card"><h2>Демонстрационные данные</h2><p class="muted">Загружает демонстрационный набор данных (классы, ученики, уроки, материалы) из файла <code>demo-data.json</code> в корне приложения.</p><button onclick="loadDemoData()">'+icon('refresh')+'Загрузить демонстрационные данные</button></div>'+
   '<div class="card"><h2>Очистка данных</h2><p class="muted">Полностью удаляет все данные пользователя: классы, ученики, уроки, оценки, посещаемость, материалы, настройки и всё прочее. Действие необратимо.</p><div class="notice">Это удалит все данные. Рекомендуется вручную сделать резервную копию перед очисткой.</div><button class="danger" onclick="clearAllData()">'+icon('trash')+'Очистить все данные</button></div>';
}
async function doBackup(){
 let files=await fileStoreAll();
 let filesEncoded=[];
 for(let f of files){filesEncoded.push({id:f.id,data:await blobToBase64(f.blob)})}
 D.settings.lastBackupAt=toISO(new Date());
 D.settings.backupReminder={lastShown:toISO(new Date())};
 save();
 let payload={exportedAt:new Date().toISOString(),app:'teacher-diary',version:3,D,files:filesEncoded};
 let blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
 let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Дневник-учителя-backup-'+D.settings.lastBackupAt+'.json';a.click();URL.revokeObjectURL(url);
 render();
}
function doRestore(input){
  let f=input.files[0];if(!f)return;
  input.value='';
  if(!confirm('Импорт заменит все текущие данные приложения. Продолжить?'))return;
  let r=new FileReader();
  r.onload=async()=>{
   try{
    let payload;
    try{payload=JSON.parse(r.result)}catch(err){throw new BackupError('это не файл резервной копии')}
    await restoreFromPayload(payload);
    alert('Данные успешно восстановлены.');
    S.view='home';render();
   }catch(err){console.warn(err);alert(restoreErrorText(err))}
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
async function loadDemoData(){
  if(!confirm('Загрузка демонстрационных данных заменит все текущие данные приложения. Продолжить?'))return;
  try{
   let resp=await fetch('demo-data.json?'+new Date().getTime());
   if(!resp.ok)throw new Error('HTTP '+resp.status);
   let payload=await resp.json();
   await restoreFromPayload(payload);
   alert('Демонстрационные данные успешно загружены.');
   S.view='home';render();
   }catch(err){alert('Не удалось загрузить демонстрационные данные.');console.warn(err)}
}
async function clearAllData(){
  if(!confirm('Это полностью удалит все ваши данные: классы, учеников, уроки, оценки, посещаемость, материалы, настройки и всё остальное. Действие необратимо. Рекомендуется вручную сделать резервную копию перед очисткой. Продолжить?'))return;
  try{
    await fileStoreClear();
    D=defaultData();
    normalizeData();
    planDefaults();
    save();
    alert('Все данные удалены.');
    S.view='home';render();
  }catch(err){alert('Не удалось очистить данные.');console.error(err)}
}
async function restoreFromPayload(payload){
  const next=checkBackup(payload);
  const files=[];
  for(let fe of (payload.files||[]))files.push({id:fe.id,blob:await base64ToBlob(fe.data)});
  const prev=D,prevRaw=localStorage.getItem(LS_KEY),prevView=S.view;
  try{
    D=next;normalizeData();planDefaults();
    D.settings.tutorMode=!!S.tutorMode; /* режим остаётся тем, в котором сейчас работают */
    S.view='home';S.classId=null;S.studentId=null;S.lessonModal=null;
    S.selectedStudentIds=new Set();
    page(); /* пробная сборка главной: ловит повреждения, которые не видны по структуре */
    if(!save())throw new Error('quota');
    await fileStoreReplace(files);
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

