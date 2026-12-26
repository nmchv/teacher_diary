/* ===================== СЛИЯНИЕ ПРАВОК С ДВУХ УСТРОЙСТВ =====================
   Трёхстороннее слияние: «основа» (то, что было в облаке при последнем обмене),
   «здесь» (этот браузер) и «там» (облако). Что изменила только одна сторона, берётся от неё.
   Спрашиваем пользователя, лишь когда обе стороны по-разному изменили одно и то же поле.
   Удаление против правки: остаётся исправленное, чтобы ничего не пропало молча.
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
 try{await syncTx('readwrite',st=>st.delete('base'))}catch(err){console.warn(err)}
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
 if(mine===undefined)return theirs;
 if(theirs===undefined)return mine;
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
 if(!mergeQuiet(path))ctx.conflicts.push(path);
 return ctx.prefer==='theirs'&&!mergeQuiet(path)?theirs:mine;
}
function mergeList(base,mine,theirs,key,path,ctx){
 const index=list=>new Map(list.map(x=>[key(x),x]));
 const b=index(base),m=index(mine),t=index(theirs),out=[];
 new Set([...m.keys(),...t.keys()]).forEach(k=>{
  const mv=m.get(k),tv=t.get(k),bv=b.get(k);
  if(mv!==undefined&&tv!==undefined)out.push(mergeValue(bv,mv,tv,path.concat(k),ctx));
  else{
   const one=mv!==undefined?mv:tv;
   /* новая запись остаётся; удалённая на другой стороне — только если её здесь меняли */
   if(bv===undefined||!mergeSame(one,bv))out.push(one);
  }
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

/* prefer: чью версию брать в настоящих противоречиях ('mine' | 'theirs'). */
function mergeData(base,mine,theirs,prefer){
 const ctx={prefer:prefer||'mine',conflicts:[]};
 const data=mergeValue(base,mine,theirs,[],ctx);
 const copy=JSON.parse(JSON.stringify(data));
 mergeRepairRefs(copy,[mine,theirs,base]);
 return {data:copy,conflicts:ctx.conflicts};
}

/* Короткое описание противоречий для окна с вопросом. */
function mergeDescribe(conflicts,data){
 const names={lessons:'урок',students:'ученик',classes:'класс',materials:'материал',workTasks:'задача',meetings:'совещание',
  tutorPayments:'оплата',colleagues:'коллега',announcements:'объявление',lessonTemplates:'урок из библиотеки',planKtp:'тема планирования',settings:'настройки'};
 const seen=new Set();
 conflicts.forEach(p=>{
  const item=(data[p[0]]&&Array.isArray(data[p[0]])?data[p[0]]:[]).find(x=>x.id===p[1]);
  let title=item?(p[0]==='students'?item.lastName+' '+item.firstName:p[0]==='lessons'?fmtDate(item.date)+(item.topic?' «'+item.topic+'»':''):item.name||item.title||''):'';
  seen.add((names[p[0]]||'данные')+(title?' '+title:''));
 });
 const list=[...seen];
 return list.slice(0,5).join('; ')+(list.length>5?' и ещё '+(list.length-5):'');
}
