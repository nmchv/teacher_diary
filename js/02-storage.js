/* ===================== ХРАНИЛИЩЕ ===================== */
/* Выбранная ранее тема, а при первом заходе — стандартная тёмная. */
function startColorMode(){
 try{return localStorage.getItem('teacher-diary-theme')||'dark'}catch(e){return 'dark'}
}
function defaultData(){
 return {version:3,classes:[],students:[],lessons:[],materials:[],scheduleBlocks:[],lessonTemplates:[],announcements:[],
  meetings:[],workTasks:[],colleagues:[],transfers:[],
  planKtp:[],planStatus:[],planEntries:[],planLessons:[],federalKtp:[],planCalendar:{},
  settings:{colorMode:startColorMode(),weatherCity:'Ростов-на-Дону',academicYear:'2026–2027',
   lastBackupAt:null,backupReminder:{lastShown:null},
   assistant:{enabled:true,character:'dog',freq:20,lastTipAt:null,peeked:false,motivation:true},
   planSettings:{academicYear:'2026–2027',visible:{materials:true,note:true},widths:{num:56,date:130,topic:300,materials:200,note:220}},
   fields:{student:STUDENT_FIELDS_DEFAULT(),class:CLASS_FIELDS_DEFAULT(),lesson:LESSON_FIELDS_DEFAULT(),colleague:COLLEAGUE_FIELDS_DEFAULT()}}};
}
let D=null;
/* Сохранённые данные не читаются. Приложение в этом случае ничего не записывает,
   пока пользователь сам не решит, что делать (см. 27-init.js). */
class DataCorruptError extends Error{}
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);

function loadData(){
 let raw=localStorage.getItem(LS_KEY);
 if(!raw){D=defaultData();migrateFromV2();normalizeData();return}
 try{
  let parsed=JSON.parse(raw);
  if(!isObj(parsed))throw new Error('не объект');
  D=parsed;normalizeData();
 }catch(err){D=null;throw new DataCorruptError(err.message)}
}

/* Приводит D к актуальной структуре: и при запуске, и после импорта,
   и после изменений из другой вкладки. */
function normalizeData(){
 const def=defaultData();
 ['classes','students','lessons','materials','scheduleBlocks','lessonTemplates','announcements','meetings','workTasks','colleagues','documents','todos','transfers'].forEach(k=>{
  D[k]=Array.isArray(D[k])?D[k].filter(isObj):[];
 });
 if(!isObj(D.settings))D.settings={};
 Object.keys(def.settings).forEach(k=>{if(D.settings[k]===undefined&&k!=='assistant'&&k!=='planSettings')D.settings[k]=def.settings[k]});
 if(!isObj(D.settings.fields))D.settings.fields=def.settings.fields;
 Object.keys(def.settings.fields).forEach(k=>{if(!Array.isArray(D.settings.fields[k]))D.settings.fields[k]=def.settings.fields[k]});
 D.students.forEach(s=>{if(!isObj(s.customFields))s.customFields={}});
 D.classes.forEach(c=>{if(!isObj(c.customFields))c.customFields={}});
 D.lessons.forEach(l=>{
  ['customFields','attendance','grades'].forEach(k=>{if(!isObj(l[k]))l[k]={}});
  if(!Array.isArray(l.materialIds))l.materialIds=[];
 });
 if(!D.materials)D.materials=[];
 if(!D.scheduleBlocks)D.scheduleBlocks=[];
 if(!D.lessonTemplates)D.lessonTemplates=[];
 if(!D.announcements)D.announcements=[];
 if(!D.settings.presentLayout)D.settings.presentLayout={left:['plan','extra','homework'],right:['whoToAsk','grade','attendance','points','behavior','seating']};
 if(!D.settings.presentLayoutClub)D.settings.presentLayoutClub={left:['plan','extra','homework'],right:['whoToAsk','grade','attendance','points','behavior','seating']};
 [D.settings.presentLayout,D.settings.presentLayoutClub].forEach(layout=>{
  if(layout&&!layout.left.includes('behavior')&&!layout.right.includes('behavior'))layout.right.push('behavior');
 });
 if(!D.settings.gradeScale)D.settings.gradeScale=[...GRADE_OPTIONS_DEFAULT];
 if(!D.settings.gradeCommentTemplates)D.settings.gradeCommentTemplates=[...GRADE_COMMENT_TEMPLATES_DEFAULT];
 if(!D.settings.libraryGradeLevels)D.settings.libraryGradeLevels=[...LIBRARY_GRADE_LEVELS_DEFAULT];
 if(D.settings.showSaturday===undefined)D.settings.showSaturday=true;
 if(!D.settings.formalSchedule)D.settings.formalSchedule=[];
if(!D.settings.colorMode)D.settings.colorMode=startColorMode();
if(D.settings.weatherCity===undefined)D.settings.weatherCity=WEATHER_DEFAULT_CITY;
if(D.settings.lastBackupAt===undefined)D.settings.lastBackupAt=null;
 if(!D.settings.backupReminder)D.settings.backupReminder={lastShown:null};
 D.students.forEach(s=>{if(!s.classIds){s.classIds=s.classId?[s.classId]:[];delete s.classId}});
 D.classes.forEach(c=>{if(!c.type)c.type='class'});
 D.classes.forEach(c=>{if(c.gradeNumber===undefined){let p=parseClassName(c.name);c.gradeNumber=p.number;c.gradeLetter=p.letter}});
 if(!D.documents)D.documents=[];
 if(!D.settings.quarters)D.settings.quarters=[];
 if(!D.todos)D.todos=[];
 if(!D.meetings)D.meetings=[];
 if(!D.workTasks)D.workTasks=[];
 if(D.todos.length){
  D.todos.forEach(t=>D.workTasks.push({id:t.id||uid(),title:t.text,dueDate:'',priority:'med',status:t.done?'done':'todo',notes:''}));
  D.todos=[];
 }
 if(!D.colleagues)D.colleagues=[];
 if(!D.settings.fields.colleague)D.settings.fields.colleague=COLLEAGUE_FIELDS_DEFAULT();
 D.colleagues.forEach(c=>{
  if(!c.customFields){
   c.customFields={position:c.position||'',birthDate:c.birthDate||'',phone:c.phone||'',email:c.email||'',notes:c.notes||''};
   delete c.position;delete c.birthDate;delete c.phone;delete c.email;delete c.notes;
  }
 });
 let headTeacherField=D.settings.fields.class.find(f=>f.key==='headTeacher');
 if(headTeacherField&&headTeacherField.type!=='colleagueLink')headTeacherField.type='colleagueLink';
 if(!D.settings.fields.student.find(f=>f.key==='nickname'))D.settings.fields.student.unshift({key:'nickname',label:'Никнейм (как называть в рассадке)',type:'text',system:false,visible:true});
 if(!D.settings.fields.lesson.find(f=>f.key==='ktpNumber'))D.settings.fields.lesson.unshift({key:'ktpNumber',label:'№ по КТП',type:'number',system:false,visible:true});
 if(!D.settings.fields.lesson.find(f=>f.key==='ktpDate'))D.settings.fields.lesson.splice(1,0,{key:'ktpDate',label:'Дата по КТП',type:'date',system:false,visible:true});
 if(!D.settings.homeWidgets)D.settings.homeWidgets=[{key:'clock',visible:true},{key:'schedule',visible:true},{key:'todo',visible:true},{key:'birthdays',visible:true}];
 if(!D.settings.teacherName)D.settings.teacherName='';
if(!D.settings.pointsThreshold)D.settings.pointsThreshold=5;
if(!D.settings.assistant)D.settings.assistant={enabled:true,character:'dog',freq:20,lastTipAt:null,peeked:false,motivation:true,notes:{enabled:true,classCompare:true,attendance:true,behaviorClass:true,strongStudents:true,weakStudents:true,absences:true,behaviorStudent:true,classes:[]}};
  if(D.settings.assistant.peeked===undefined)D.settings.assistant.peeked=false;
  if(D.settings.assistant.motivation===undefined)D.settings.assistant.motivation=true;
  if(!D.settings.assistant.notes)D.settings.assistant.notes={enabled:true,classCompare:true,attendance:true,behaviorClass:true,strongStudents:true,weakStudents:true,absences:true,behaviorStudent:true,classes:[]};
  D.materials.forEach(m=>{if(m.gradeNumber===undefined)m.gradeNumber=null});
  if(!D.planKtp)D.planKtp=[];
  if(!D.planStatus)D.planStatus=[];
  if(!D.planLessons)D.planLessons=[];
  if(!D.federalKtp)D.federalKtp=[];
  if(!D.planCalendar)D.planCalendar={};
  if(!D.settings.planSettings)D.settings.planSettings={academicYear:D.settings.academicYear,visible:{materials:true,note:true},widths:{num:56,date:130,topic:300,materials:200,note:220}};
 decodeStoredEntities();
 scrubFixedFormats();
}

/* Прежние версии сохраняли «&», «<» и «>» в больших полях как &amp; &lt; &gt;,
   и так они и показывались на экране. Один раз возвращаем обычные символы. */
function decodeStoredEntities(){
 if(D.settings.textVersion>=1)return;
 const names={amp:'&',lt:'<',gt:'>',nbsp:' '};
 const dec=v=>{
  if(typeof v!=='string'||isRich(v))return v;
  for(let i=0;i<5&&/&(amp|lt|gt|nbsp);/.test(v);i++)v=v.replace(/&(amp|lt|gt|nbsp);/g,(m,n)=>names[n]);
  return v;
 };
 const fix=(obj,entity)=>{if(isObj(obj))D.settings.fields[entity].filter(f=>f.type==='longtext').forEach(f=>{if(obj[f.key])obj[f.key]=dec(obj[f.key])})};
 D.lessons.forEach(l=>{fix(l.customFields,'lesson');if(l.announcementText)l.announcementText=dec(l.announcementText)});
 D.lessonTemplates.forEach(t=>fix(t.fields,'lesson'));
 D.students.forEach(s=>fix(s.customFields,'student'));
 D.classes.forEach(c=>fix(c.customFields,'class'));
 D.colleagues.forEach(c=>fix(c.customFields,'colleague'));
 D.announcements.forEach(a=>{if(a.text)a.text=dec(a.text)});
 D.settings.textVersion=1;
}

/* Поля с заранее известным форматом: посторонние значения (например, из чужого
   файла) убираются, чтобы они не попали в разметку. */
function scrubFixedFormats(){
 const unsafe=v=>typeof v==='string'&&/["'<>]/.test(v);
 D.lessons.forEach(l=>{
  ['date','startTime','endTime'].forEach(k=>{if(unsafe(l[k]))l[k]=''});
  if(typeof l.date!=='string')l.date='';
  if(l.manualStatus&&!['red','yellow','blue','green'].includes(l.manualStatus))l.manualStatus=null;
  Object.keys(l.attendance).forEach(id=>{if(l.attendance[id]!=='+'&&l.attendance[id]!=='н')delete l.attendance[id]});
 });
 D.students.forEach(s=>{let i=s.tutorInfo;if(isObj(i)&&i.color&&!/^#[0-9a-f]{3,8}$/i.test(i.color))delete i.color});
}

/* Возвращает false, если записать не удалось (например, кончилось место). */
let unsavedChanges=false;
function save(){
 if(!D)return false;
 if(typeof bumpDataRev==='function')bumpDataRev();
 if(typeof ktpSync==='function')ktpSync();
 if(typeof tutorNormalize==='function')tutorNormalize();
 try{localStorage.setItem(LS_KEY,JSON.stringify(D))}
 catch(err){console.warn('Не удалось сохранить данные:',err);unsavedChanges=true;showSaveError();return false}
 if(unsavedChanges){unsavedChanges=false;hideSaveError()}
 return true;
}
function showSaveError(){
 if(document.getElementById('save-error'))return;
 let box=document.createElement('div');box.id='save-error';box.className='save-error';box.setAttribute('role','alert');
 box.innerHTML='<span><b>Изменения не сохранены:</b> в браузере не осталось места или запись запрещена. Скачайте резервную копию, пока вкладка открыта.</span>'+
  '<button type="button" class="primary" onclick="doBackup()">Скачать копию</button>';
 document.body.appendChild(box);
}
function hideSaveError(){let box=document.getElementById('save-error');if(box)box.remove()}
window.addEventListener('beforeunload',ev=>{if(unsavedChanges){ev.preventDefault();ev.returnValue=''}});

function migrateFromV2(){
 try{
  let rawV2=localStorage.getItem(LS_KEY_V2);
  if(!rawV2)return;
  let V2=JSON.parse(rawV2);
  let filesV2=JSON.parse(localStorage.getItem(LS_KEY_V2+'_files')||'[]');
  let classIdMap={};
  (V2.classes||[]).forEach(c=>{
   let nc={id:c.id,name:c.name,subject:c.subject||'',academicYear:c.year||D.settings.academicYear,customFields:{}};
   D.classes.push(nc);classIdMap[c.id]=c.id;
  });
  (V2.students||[]).forEach(s=>{
   D.students.push({id:s.id,lastName:s.last||'',firstName:s.first||'',middleName:s.middle||'',
    classIds:s.classId?[s.classId]:[],status:s.active===false?'archived':'active',
    customFields:{birthDate:s.birth||'',developmentFeatures:s.dev||'',learningFeatures:s.learn||'',
     strengths:s.strength||'',difficulties:s.diff||'',notes:s.notes||''}});
  });
  (V2.lessons||[]).forEach(l=>{
   let attendance={};
   (D.students.filter(s=>(s.classIds||[]).includes(l.classId))).forEach(s=>{attendance[s.id]=(l.absent||[]).includes(s.id)?'н':'+'});
   let grades={};
   (V2.grades||[]).filter(g=>g.lessonId===l.id).forEach(g=>{grades[g.studentId]={value:g.value,comment:g.comment||''}});
   let materialIds=[];
   filesV2.filter(f=>f.lessonId===l.id).forEach(f=>{
    let mid=uid();
    D.materials.push({id:mid,filename:f.name,category:'Из версии 2',mimeType:'',size:0,createdAt:new Date().toISOString(),legacyData:f.data});
    materialIds.push(mid);
   });
   D.lessons.push({id:l.id,date:l.date,lessonNumber:null,startTime:'',endTime:'',classId:l.classId,topic:l.topic||'',
    customFields:{planText:l.plan||'',stages:l.planned||'',doneWhat:l.done||'',notDone:l.notdone||'',
     homework:l.hw||'',workedWell:l.good||'',difficult:l.hard||'',notes:l.notes||''},
    attendance:l.after?attendance:{},grades,materialIds});
  });
  save();
 }catch(err){console.error('Ошибка миграции из v2:',err)}
}

