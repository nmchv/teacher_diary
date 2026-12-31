/* ===================== СЛИЯНИЕ ПРАВОК С ДВУХ УСТРОЙСТВ =====================
   Трёхстороннее слияние: «основа» (то, что было в облаке при последнем обмене),
   «здесь» (этот браузер) и «там» (облако). Что изменила только одна сторона, берётся от неё.
   Спрашиваем пользователя, лишь когда обе стороны по-разному изменили одно и то же поле.
   Удаление против правки — тоже противоречие: удалить или оставить решает пользователь.
   Пока он не решил, ничего не меняется ни здесь, ни в облаке.
   Основа хранится в IndexedDB: вторая копия дневника в localStorage может не поместиться. */

const SYNC_DB='teacherDiarySync';
function syncDb(){
 return new Promise((res,rej)=>{
  const rq=indexedDB.open(SYNC_DB,1);
  rq.onupgradeneeded=()=>rq.result.createObjectStore('base');
  rq.onsuccess=()=>res(rq.result);
  rq.onerror=()=>rej(rq.error);
 });
}
async function syncTx(mode,fn){
 const db=await syncDb();
 try{
  return await new Promise((res,rej)=>{
   const tx=db.transaction('base',mode),rq=fn(tx.objectStore('base'));
   tx.oncomplete=()=>res(rq&&rq.result);
   tx.onerror=tx.onabort=()=>rej(tx.error);
  });
 }finally{db.close()}
}
/* json — уже сериализованные данные: снимок не должен меняться вместе с D. */
async function cloudBaseSet(uid,rev,json){
 try{await syncTx('readwrite',st=>st.put({uid,rev,json},'base'))}
 catch(err){console.warn('Не удалось запомнить основу для слияния:',err)}
}
async function cloudBaseGet(uid,rev){
 try{
  const b=await syncTx('readonly',st=>st.get('base'));
  return b&&b.uid===uid&&b.rev===rev?JSON.parse(b.json):null;
 }catch(err){console.warn(err);return null}
}
async function cloudBaseClear(){
 try{await syncTx('readwrite',st=>{st.delete('pending');return st.delete('base')})}catch(err){console.warn(err)}
}

/* ---------- сравнение ---------- */
const mergeIsObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
/* Облако и браузер по-разному записывают «ничего»: нет поля, '', null, false, {}, []. */
function mergeEmpty(v){
 return v===undefined||v===null||v===''||v===false||(Array.isArray(v)?!v.length:mergeIsObj(v)&&Object.values(v).every(mergeEmpty));
}
function mergeSame(a,b){
 if(a===b)return true;
 if(mergeEmpty(a)||mergeEmpty(b))return mergeEmpty(a)&&mergeEmpty(b);
 if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>mergeSame(x,b[i]));
 if(mergeIsObj(a))return mergeIsObj(b)&&Object.keys(Object.assign({},a,b)).every(k=>mergeSame(a[k],b[k]));
 return false;
}

/* По чему узнаём одну и ту же запись в списке. */
function mergeKeyFn(path){
 const name=path[path.length-1];
 if(name==='planEntries'||name==='planStatus')return x=>x.ktpId&&x.classId?x.ktpId+'|'+x.classId:undefined;
 if(path[0]==='settings'&&path[1]==='fields')return x=>x.key;
 return x=>x.id;
}
/* Списки, где порядок и состав важны целиком, не разбираются по частям. */
const MERGE_ATOMIC=['seating','slots','recurringSlots','pattern','holidays'];
/* Служебные отметки: расхождение в них не повод задавать вопрос. */
const mergeQuiet=path=>path[0]==='settings'&&['lastBackupAt','backupReminder','tutorMode','assistant','textVersion'].includes(path[1]);

function mergeValue(base,mine,theirs,path,ctx){
 if(mergeSame(mine,theirs))return mine;
 if(mergeSame(mine,base))return theirs;
 if(mergeSame(theirs,base))return mine;
 /* одна сторона убрала значение, другая изменила — это противоречие, а не повод вернуть удалённое */
 const name=path[path.length-1];
 if(!MERGE_ATOMIC.includes(name)){
  if(mergeIsObj(mine)&&mergeIsObj(theirs)){
   const b=mergeIsObj(base)?base:{},out={};
   Object.keys(Object.assign({},mine,theirs)).forEach(k=>{
    const v=mergeValue(b[k],mine[k],theirs[k],path.concat(k),ctx);
    if(v!==undefined)out[k]=v;
   });
   return out;
  }
  if(Array.isArray(mine)&&Array.isArray(theirs)){
   const b=Array.isArray(base)?base:[];
   if(/Ids$/.test(name))return [...new Set(mine.concat(theirs))].filter(x=>b.includes(x)?mine.includes(x)&&theirs.includes(x):true);
   const key=mergeKeyFn(path),/* при повторяющихся id список по частям не разбираем: одна из записей потерялась бы */
   keyed=list=>list.every(x=>mergeIsObj(x)&&key(x)!==undefined)&&new Set(list.map(key)).size===list.length;
   if(keyed(b)&&keyed(mine)&&keyed(theirs))return mergeList(b,mine,theirs,key,path,ctx);
  }
 }
 /* очки поведения: складываем прибавки с обоих устройств */
 if(path[path.length-2]==='pointsByClass'&&typeof mine==='number'&&typeof theirs==='number')
  return Math.max(0,mine+theirs-(Number(base)||0));
 if(mergeQuiet(path))return mine===undefined?theirs:mine;
 return mergeConflict(path,mine,theirs,ctx);
}
/* Записывает противоречие и возвращает выбранную сторону (без выбора — prefer). */
function mergeConflict(path,mine,theirs,ctx){
 const key=JSON.stringify(path);
 ctx.conflicts.push({path,key,mine,theirs,sig:JSON.stringify([mine===undefined?null:mine,theirs===undefined?null:theirs])});
 return (ctx.choices[key]||ctx.prefer)==='theirs'?theirs:mine;
}
function mergeList(base,mine,theirs,key,path,ctx){
 const index=list=>new Map(list.map(x=>[key(x),x]));
 const b=index(base),m=index(mine),t=index(theirs),out=[];
 new Set([...m.keys(),...t.keys()]).forEach(k=>{
  const mv=m.get(k),tv=t.get(k),bv=b.get(k);
  let v;
  if(mv!==undefined&&tv!==undefined)v=mergeValue(bv,mv,tv,path.concat(k),ctx);
  else{
   const one=mv!==undefined?mv:tv;
   /* новая запись остаётся; удалённая и нетронутая — удаляется; удалённая и изменённая — спрашиваем */
   if(bv===undefined)v=one;
   else if(!mergeSame(one,bv))v=mergeConflict(path.concat(k),mv,tv,ctx);
  }
  if(v!==undefined)out.push(v);
 });
 return out;
}

/* Урок или оплата не должны остаться без класса или ученика, удалённого на другом устройстве. */
function mergeRepairRefs(out,sources){
 const has=(list,id)=>(out[list]||[]).some(x=>x.id===id);
 const revive=(list,id)=>{
  for(const src of sources){
   const found=(src[list]||[]).find(x=>x.id===id);
   if(found){(out[list]=out[list]||[]).push(found);return true}
  }
  return false;
 };
 (out.lessons||[]).forEach(l=>{
  if(!l.classId||has('classes',l.classId)||has('students',l.classId))return;
  if(!revive(l.tutor?'students':'classes',l.classId))revive(l.tutor?'classes':'students',l.classId);
 });
 (out.tutorPayments||[]).forEach(p=>{if(p.studentId&&!has('students',p.studentId))revive('students',p.studentId)});
}

/* Удаление ученика или класса стирает и отметки/уроки. Если пользователь решил запись оставить,
   берём их из той версии, где она не удалялась. */
function mergeRestoreKept(out,conflicts,mine,theirs){
 const has=(list,id)=>(out[list]||[]).some(x=>x.id===id);
 conflicts.forEach(c=>{
  const [list,id]=c.path;
  if(c.path.length!==2||c.mine!==undefined&&c.theirs!==undefined||!has(list,id))return;
  const src=c.mine!==undefined?mine:theirs;
  if(list==='classes'){
   (src.lessons||[]).forEach(l=>{if(l.classId===id&&!has('lessons',l.id))(out.lessons=out.lessons||[]).push(l)});
   (src.students||[]).forEach(s=>{const t=(out.students||[]).find(x=>x.id===s.id);if(t&&(s.classIds||[]).includes(id)&&!(t.classIds||[]).includes(id))t.classIds=(t.classIds||[]).concat(id)});
  }
  if(list==='students'){
   (src.lessons||[]).forEach(l=>{
    const t=(out.lessons||[]).find(x=>x.id===l.id);if(!t)return;
    ['attendance','grades','behaviorNotes'].forEach(k=>{if(l[k]&&l[k][id]!==undefined){t[k]=t[k]||{};if(t[k][id]===undefined)t[k][id]=l[k][id]}});
   });
   (src.transfers||[]).forEach(x=>{if(x.studentId===id&&!has('transfers',x.id))(out.transfers=out.transfers||[]).push(x)});
  }
 });
}
/* prefer: чью версию брать в противоречиях без отдельного выбора; choices: {key:'mine'|'theirs'}. */
function mergeData(base,mine,theirs,prefer,choices){
 const ctx={prefer:prefer||'mine',choices:choices||{},conflicts:[]};
 const data=mergeValue(base,mine,theirs,[],ctx);
 const copy=JSON.parse(JSON.stringify(data));
 mergeRestoreKept(copy,ctx.conflicts,mine,theirs);
 mergeRepairRefs(copy,[mine,theirs,base]);
 return {data:copy,conflicts:ctx.conflicts};
}

/* ---------- незавершённые решения (переживают перезапуск) ---------- */
async function mergePendingGet(uid){
 try{const p=await syncTx('readonly',st=>st.get('pending'));return p&&p.uid===uid?p.choices:{}}
 catch(err){console.warn(err);return {}}
}
async function mergePendingSet(uid,choices){
 try{await syncTx('readwrite',st=>st.put({uid,choices},'pending'))}catch(err){console.warn(err)}
}
async function mergePendingClear(){
 try{await syncTx('readwrite',st=>st.delete('pending'))}catch(err){console.warn(err)}
}
/* Сохранённый выбор действует, только пока обе версии не изменились. */
function mergeRestoreChoices(conflicts,saved){
 const out={};
 conflicts.forEach(c=>{const s=saved[c.key];if(s&&s.sig===c.sig)out[c.key]=s.side});
 return out;
}

/* ---------- как назвать противоречие ---------- */
const MERGE_SECTIONS=[['students','Ученики'],['classes','Классы'],['lessons','Уроки'],['grades','Оценки'],['attendance','Посещаемость'],['schedule','Расписание'],['tutor','Репетиторство'],['other','Другое']];
const MERGE_LISTS={lessons:'Урок',students:'Ученик',classes:'Класс',materials:'Материал',workTasks:'Задача',meetings:'Совещание',transfers:'Перевод',
 tutorPayments:'Оплата',colleagues:'Коллега',announcements:'Объявление',lessonTemplates:'Урок из библиотеки',planKtp:'Тема планирования',scheduleBlocks:'Блок расписания',documents:'Документ'};
const MERGE_FIELDS={topic:'тема',date:'дата',startTime:'начало',endTime:'конец',lessonNumber:'номер урока',classId:'класс',classIds:'классы',
 lastName:'фамилия',firstName:'имя',middleName:'отчество',status:'статус',homeschool:'домашнее обучение',name:'название',subject:'предмет',
 homework:'домашнее задание',planText:'план',notes:'заметки',phone:'телефон',birthDate:'дата рождения',behaviorNotes:'заметка о поведении',
 value:'оценка',comment:'комментарий',cancelled:'отмена',title:'название',text:'текст',seating:'рассадка',recurringSlots:'расписание'};
function mergeLabel(c,sources){
 const p=c.path,list=p[0];
 const find=(l,id)=>{for(const d of sources){const x=((d&&d[l])||[]).find(x=>x&&x.id===id);if(x)return x}};
 const fio=id=>{const s=find('students',id);return s?s.lastName+' '+s.firstName:'ученик'};
 const item=find(list,p[1]);
 let title=MERGE_LISTS[list]||'Настройки',section='other';
 if(item){
  if(list==='students')title='Ученик '+fio(p[1]);
  else if(list==='lessons')title='Урок '+fmtDate(item.date)+(item.topic?' «'+item.topic+'»':'');
  else if(list==='transfers')title='Перевод: '+fio(item.studentId);
  else if(item.name||item.title)title+=' '+(item.name||item.title);
 }
 if(list==='students'||list==='transfers')section='students';
 if(list==='classes')section=p[2]==='recurringSlots'?'schedule':'classes';
 if(list==='scheduleBlocks'||list==='settings'&&['formalSchedule','lessonTimes','quarters'].includes(p[1]))section='schedule';
 if(list==='tutorPayments'||list==='settings'&&p[1]==='tutor'||item&&item.tutor)section='tutor';
 if(list==='lessons'){
  if(section!=='tutor')section='lessons';
  if(p[2]==='grades'){section='grades';title='Оценка: '+fio(p[3])+' · '+title}
  else if(p[2]==='attendance'){section='attendance';title='Посещаемость: '+fio(p[3])+' · '+title}
 }
 const fields=p.slice(2).filter(k=>k!=='customFields'&&k!=='grades'&&k!=='attendance'&&!find('students',k)).map(k=>MERGE_FIELDS[k]||k);
 if(fields.length)title+=' — '+fields.join(', ');
 else if(list==='settings')title+=' — '+p.slice(1).join(', ');
 return {title,section,list};
}
function mergeShow(v,c,sources){
 const other=c.mine===undefined?c.theirs:c.mine;
 if(v===undefined)return 'Удалено';
 if(c.mine===undefined||c.theirs===undefined){
  if(mergeIsObj(other)||Array.isArray(other))return 'Оставлено и изменено';
 }
 if(c.path[2]==='attendance'&&typeof v==='string')return v==='н'?'Отсутствовал':'Присутствовал';
 const name=id=>{for(const d of sources){const x=((d&&d.classes)||[]).find(x=>x.id===id);if(x)return x.name}return id};
 const key=c.path[c.path.length-1];
 if(key==='classId')return name(v);
 if(key==='classIds')return v.map(name).join(', ')||'без класса';
 if(v===true)return 'Да';
 if(v===false||v===''||v===null)return v===false?'Нет':'пусто';
 if(mergeIsObj(v))return v.value!==undefined?String(v.value)+(v.comment?' ('+v.comment+')':''):Object.values(v).filter(x=>x&&typeof x!=='object').slice(0,4).join(', ')||'изменено';
 if(Array.isArray(v))return v.map(x=>mergeIsObj(x)?x.name||x.title||'запись':x).join(', ')||'пусто';
 const s=typeof richPlain==='function'?richPlain(String(v)):String(v);
 return s.length>300?s.slice(0,300)+'…':s;
}

/* ---------- окно разрешения конфликтов ----------
   Ответ: {key:'mine'|'theirs'} по всем конфликтам или null («решить позже»). */
function mergeDialog({conflicts,sources,choices,info,onChange}){
 return new Promise(resolve=>{
  const picked=Object.assign({},choices),rows=conflicts.map(c=>Object.assign({c},mergeLabel(c,sources)));
  const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const box=make('dialog','ui-dialog merge-dialog');box.setAttribute('aria-label','Конфликты синхронизации');
  const button=(text,run,cls)=>{const b=make('button',cls,text);b.type='button';b.addEventListener('click',run);return b};
  const head=make('div','merge-head'),list=make('div','merge-list'),count=make('p','merge-count');
  head.append(make('h2','','Конфликтов синхронизации: '+conflicts.length),
   make('p','merge-note','Остальные изменения объединятся сами. Пока вы не примените решения, обе версии остаются как есть. '+(info||'')));
  const bulk=make('div','merge-bar');
  const all=side=>{rows.forEach(r=>{picked[r.c.key]=side});onChange(picked);draw()};
  bulk.append(button('Выбрать все локальные',()=>all('mine'),'merge-all-mine'),button('Выбрать все облачные',()=>all('theirs'),'merge-all-theirs'));
  const filter=make('div','merge-bar');
  const select=make('select');select.setAttribute('aria-label','Раздел');
  select.append(new Option('Все разделы',''));
  MERGE_SECTIONS.forEach(([key,name])=>{const n=rows.filter(r=>r.section===key).length;if(n)select.append(new Option(name+' ('+n+')',key))});
  const search=make('input');search.type='search';search.placeholder='Поиск по ученику или записи';search.setAttribute('aria-label',search.placeholder);
  filter.append(select,search);
  const apply=button('Применить решения',()=>box.close('apply'),'primary merge-apply');
  const actions=make('div','ui-dialog-actions');
  actions.append(button('Решить позже',()=>box.close(''),'merge-later'),apply);
  const state=()=>{
   const n=rows.filter(r=>picked[r.c.key]).length;
   count.textContent='Решено '+n+' из '+rows.length;apply.disabled=n<rows.length;
  };
  const draw=()=>{
   list.textContent='';
   const q=search.value.trim().toLowerCase();
   const shown=rows.filter(r=>(!select.value||r.section===select.value)&&r.title.toLowerCase().includes(q));
   shown.forEach((r,i)=>{
    const item=make('fieldset','merge-item');
    const sec=MERGE_SECTIONS.find(s=>s[0]===r.section)[1];
    item.append(make('legend','',r.title),make('span','merge-section',sec));
    const sides=make('div','merge-sides');
    [['mine','Локальная версия',r.c.mine],['theirs','Облачная версия',r.c.theirs]].forEach(([side,name,value])=>{
     const label=make('label','merge-side'),radio=make('input');
     radio.type='radio';radio.name='merge-'+rows.indexOf(r);radio.value=side;radio.checked=picked[r.c.key]===side;
     radio.addEventListener('change',()=>{picked[r.c.key]=side;onChange(picked);state()});
     label.append(radio,make('b','',name),make('span','',mergeShow(value,r.c,sources)));
     sides.append(label);
    });
    item.append(sides);list.append(item);
   });
   if(!shown.length)list.append(make('p','merge-note','Ничего не найдено.'));
   state();
  };
  select.addEventListener('change',draw);search.addEventListener('input',draw);
  head.append(bulk,filter,count);
  box.append(head,list,actions);
  box.addEventListener('close',()=>{const ok=box.returnValue==='apply';box.remove();resolve(ok?picked:null)});
  document.body.appendChild(box);draw();box.showModal();
 });
}
