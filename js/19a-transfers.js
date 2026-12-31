/* ===================== ПЕРЕВОД УЧЕНИКОВ МЕЖДУ КЛАССАМИ =====================
   Общий файл полной и мобильной версий.
   D.transfers: {id, studentId, fromClassId, toClassId, fromName, toName, date, comment, createdAt, hadFrom, hadTo}.
   s.classIds — нынешние классы (как и раньше). Где ученик был в прошлом, считается по переводам:
   с даты перевода он в новом классе, до неё — в старом. Без переводов всё работает по-прежнему.
   Записи в уроках (оценки, посещаемость, заметки) перевод не удаляет и не переносит. */
const transfersOf=sid=>(D.transfers||[]).filter(t=>t.studentId===sid)
 .sort((a,b)=>a.date.localeCompare(b.date)||String(a.createdAt).localeCompare(String(b.createdAt)));
/* Приходы и уходы ученика по одному классу, по порядку. */
function classEvents(sid,cid){
 const out=[];
 transfersOf(sid).forEach(t=>{
  if(t.fromClassId===cid)out.push({date:t.date,into:false,t});
  if(t.toClassId===cid)out.push({date:t.date,into:true,t});
 });
 return out;
}
function enrolledOn(s,cid,date){
 const ev=(D.transfers||[]).length?classEvents(s.id,cid):[];
 if(!ev.length)return (s.classIds||[]).includes(cid);
 let inside=!ev[0].into; /* до первого события: уходит — значит был, приходит — значит не был */
 ev.forEach(x=>{if(!date||x.date<=date)inside=x.into});
 return inside;
}
/* Все классы, где ученик числится или числился по переводам. */
function classIdsEver(s){
 const ids=new Set(s.classIds||[]);
 if((D.transfers||[]).length)transfersOf(s.id).forEach(t=>{ids.add(t.fromClassId);ids.add(t.toClassId)});
 return [...ids];
}
/* Уроки, которые засчитываются ученику: только за время, когда он был в классе. */
function studentLessons(s,lessons){
 const ids=new Set(classIdsEver(s));
 return lessons.filter(l=>!l.tutor&&ids.has(l.classId)&&enrolledOn(s,l.classId,l.date));
}
/* Запись об ученике в уроке, где он по переводу тогда не числился. */
function outOfPeriod(sid,l){
 if(l.tutor||!(D.transfers||[]).length||!classEvents(sid,l.classId).length)return false;
 const s=P(sid);
 return !!s&&!enrolledOn(s,l.classId,l.date);
}
/* Оценки/заметки урока без тех, что не относятся к периоду обучения, — для итогов класса. */
function inPeriod(l,obj){
 if(!obj||!(D.transfers||[]).length)return obj||{};
 return Object.fromEntries(Object.entries(obj).filter(([sid])=>!outOfPeriod(sid,l)));
}
/* Список для ведомости за период: все, кто был в классе (или группе кружка) на каком-то из уроков,
   и те, кто числится сейчас и без переводов. */
function peopleInPeriod(cid,lessons){
 const current=peopleGroup(cid);
 if(S.tutorMode||!(D.transfers||[]).length)return current;
 const ids=groupIds(cid);
 return D.students.filter(s=>{
  if(s.status==='archived'||s.tutor)return false;
  if(!ids.some(i=>classEvents(s.id,i).length))return (s.classIds||[]).some(i=>ids.includes(i));
  return lessons.some(l=>enrolledOn(s,l.classId,l.date));
 }).sort((a,b)=>RU_COLLATOR.compare(a.lastName+a.firstName,b.lastName+b.firstName));
}

/* ---------- изменения ---------- */
const transferClassName=(t,side)=>(C(t[side+'ClassId'])||{}).name||t[side+'Name']||'удалённый класс';
function unseat(cid,sid){
 const seats=(C(cid)||{}).seating&&C(cid).seating.seats;
 if(seats)Object.keys(seats).forEach(k=>{if(seats[k]===sid)delete seats[k]});
}
/* Откуда можно перевести: нынешние классы и те, где остались записи (прежний перевод «галочками»). */
function transferSources(s){
 const ids=new Set(s.classIds||[]);
 D.lessons.forEach(l=>{if(!l.tutor&&((l.grades||{})[s.id]||(l.attendance||{})[s.id]||(l.behaviorNotes||{})[s.id]))ids.add(l.classId)});
 return sortedClasses([...ids].map(C).filter(Boolean));
}
/* Текст ошибки или '' — можно переводить. */
function transferError(s,from,to,date){
 if(!C(from)||!C(to))return 'Выберите текущий и новый класс.';
 if(from===to)return 'Новый класс совпадает с текущим.';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'Укажите дату перевода.';
 if(date>toISO(appNow()))return 'Дата перевода не может быть в будущем.';
 const last=classEvents(s.id,from).concat(classEvents(s.id,to)).map(x=>x.date).sort().pop();
 if(last&&date<last)return 'По этим классам уже есть перевод от '+fmtDate(last)+'. Дата не может быть раньше.';
 const a=classEvents(s.id,from).pop(),b=classEvents(s.id,to).pop();
 if(a&&!a.into)return 'Ученик уже переведён из этого класса.';
 if(b&&b.into)return 'Ученик уже переведён в этот класс.';
 return '';
}
/* Сколько отметок окажется вне периода обучения: они сохранятся, но в итоги не войдут. */
function transferHidden(sid,from,to,date){
 return D.lessons.filter(l=>(l.classId===from&&l.date>=date||l.classId===to&&l.date<date)&&
  ((l.grades||{})[sid]||(l.attendance||{})[sid]==='н'||(l.behaviorNotes||{})[sid])).length;
}
function applyTransfer(sid,from,to,date,comment){
 const s=D.students.find(x=>x.id===sid),error=transferError(s,from,to,date);
 if(error)return error;
 const ids=new Set(s.classIds||[]);
 D.transfers.push({id:uid(),studentId:sid,fromClassId:from,toClassId:to,fromName:C(from).name,toName:C(to).name,date,
  comment:comment||'',createdAt:new Date().toISOString(),hadFrom:ids.has(from),hadTo:ids.has(to)});
 ids.delete(from);ids.add(to);s.classIds=[...ids];
 unseat(from,sid);
 save();return '';
}
/* Отменить можно перевод, после которого ученика из этих классов больше не переводили. */
function transferIsLast(t){
 const all=transfersOf(t.studentId),after=all.slice(all.findIndex(x=>x.id===t.id)+1);
 return !after.some(x=>[x.fromClassId,x.toClassId].some(c=>c===t.fromClassId||c===t.toClassId));
}
function cancelTransfer(id){
 const t=(D.transfers||[]).find(x=>x.id===id);
 if(!t)return 'Перевод не найден.';
 if(!transferIsLast(t))return 'Сначала отмените более поздние переводы.';
 const s=D.students.find(x=>x.id===t.studentId),ids=new Set(s.classIds||[]);
 if(!t.hadTo)ids.delete(t.toClassId);
 if(t.hadFrom!==false&&C(t.fromClassId))ids.add(t.fromClassId);
 s.classIds=[...ids];
 if(!t.hadTo)unseat(t.toClassId,s.id);
 D.transfers=D.transfers.filter(x=>x.id!==id);
 save();return '';
}
function changeTransferDate(id,date){
 const t=(D.transfers||[]).find(x=>x.id===id);
 if(!t)return 'Перевод не найден.';
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'Укажите дату перевода.';
 if(date>toISO(appNow()))return 'Дата перевода не может быть в будущем.';
 const all=transfersOf(t.studentId),i=all.findIndex(x=>x.id===id);
 const near=list=>list.filter(x=>[x.fromClassId,x.toClassId].some(c=>c===t.fromClassId||c===t.toClassId)).map(x=>x.date);
 const min=near(all.slice(0,i)).pop(),max=near(all.slice(i+1))[0];
 if(min&&date<min)return 'Дата не может быть раньше предыдущего перевода ('+fmtDate(min)+').';
 if(max&&date>max)return 'Дата не может быть позже следующего перевода ('+fmtDate(max)+').';
 t.date=date;save();return '';
}
/* Смена классов «галочками» в карточке ученика. false — не сохранять. */
async function classEditAllowed(s,next){
 const before=new Set(s.classIds||[]),after=new Set(next);
 const back=[...after].find(c=>!before.has(c)&&classEvents(s.id,c).length&&!classEvents(s.id,c).pop().into);
 if(back){uiAlert('Из класса «'+(C(back)||{}).name+'» ученик переведён. Отмените перевод в «Истории обучения» или оформите новый.');return false}
 const removed=[...before].filter(c=>!after.has(c)),added=[...after].filter(c=>!before.has(c));
 const recorded=c=>D.lessons.some(l=>l.classId===c&&((l.grades||{})[s.id]||(l.attendance||{})[s.id]));
 if(added.length&&removed.some(recorded))
  return uiConfirm('Это перевод в другой класс? Тогда нажмите «Отмена» и выберите «Перевести в другой класс» — так сохранятся даты. «ОК» — просто исправить состав без истории.');
 return true;
}

/* ---------- окна ---------- */
function transferDialog(title,fields,okLabel,submit){
 const box=document.createElement('dialog');
 box.className='ui-dialog transfer-dialog';box.setAttribute('aria-label',title);
 box.innerHTML='<form novalidate><h2>'+e(title)+'</h2>'+fields+'<p class="pw-msg" role="status"></p>'+
  '<div class="ui-dialog-actions"><button type="button" data-act="close">Отмена</button><button type="submit" class="primary">'+e(okLabel)+'</button></div></form>';
 box.querySelector('[data-act=close]').addEventListener('click',()=>box.close());
 box.addEventListener('close',()=>box.remove());
 box.querySelector('form').addEventListener('submit',ev=>{
  ev.preventDefault();
  const error=submit(box.querySelector('form').elements,box);
  if(error)box.querySelector('.pw-msg').textContent=error;
  else if(error===''){box.close();render()}
 });
 document.body.appendChild(box);box.showModal();
 return box;
}
const transferField=(label,control)=>'<label class="pw-field"><span>'+label+'</span>'+control+'</label>';
function openTransfer(sid){
 const s=P(sid),sources=transferSources(s);
 if(!sources.length){uiAlert('Ученик не числится ни в одном классе.');return}
 if(D.classes.length<2){uiAlert('Нужен ещё хотя бы один класс.');return}
 const opts=list=>list.map(c=>'<option value="'+e(c.id)+'">'+e(c.name)+(c.subject?' ('+e(c.subject)+')':'')+'</option>').join('');
 let warned='';
 const box=transferDialog('Перевести в другой класс',
  transferField('Ученик','<input value="'+studentFio(s)+'" readonly>')+
  transferField('Текущий класс','<select name="from">'+opts(sources)+'</select>')+
  transferField('Новый класс','<select name="to"><option value="">Выберите класс</option>'+opts(sortedClasses(D.classes))+'</select>')+
  transferField('Дата перевода','<input name="date" type="date" value="'+toISO(appNow())+'" max="'+toISO(appNow())+'">')+
  transferField('Комментарий (необязательно)','<input name="comment" maxlength="300">'),
  'Перевести ученика',f=>{
   const from=f.from.value,to=f.to.value,date=f.date.value;
   const error=transferError(s,from,to,date);
   if(error)return error;
   const n=transferHidden(sid,from,to,date),key=from+to+date;
   if(n&&warned!==key){warned=key;return 'Уроков с отметками вне периода обучения: '+n+'. Отметки сохранятся, но в итоги классов не войдут. Нажмите кнопку ещё раз, чтобы перевести.'}
   return applyTransfer(sid,from,to,date,f.comment.value.trim());
  });
 return box;
}
function openTransferDate(id){
 const t=D.transfers.find(x=>x.id===id);
 transferDialog('Изменить дату перевода',
  '<p class="muted small">'+e(transferClassName(t,'from'))+' → '+e(transferClassName(t,'to'))+'</p>'+
  transferField('Дата перевода','<input name="date" type="date" value="'+e(t.date)+'" max="'+toISO(appNow())+'">'),
  'Сохранить',f=>changeTransferDate(id,f.date.value));
}
async function askCancelTransfer(id){
 const t=D.transfers.find(x=>x.id===id);
 if(!await uiConfirm('Отменить перевод '+transferClassName(t,'from')+' → '+transferClassName(t,'to')+' от '+fmtDate(t.date)+'? Ученик вернётся в прежний класс, отметки в уроках сохранятся.'))return;
 const error=cancelTransfer(id);
 if(error)uiAlert(error);else render();
}

/* ---------- «История обучения» ---------- */
/* Периоды по классам: {cid, from, to} — to это дата ухода (не включительно). */
function studyPeriods(s){
 const out=[];
 classIdsEver(s).forEach(cid=>{
  const ev=classEvents(s.id,cid);
  let open=!ev.length||!ev[0].into?{cid,from:'',to:''}:null;
  ev.forEach(x=>{
   if(x.into){if(!open)open={cid,from:x.date,to:'',name:x.t.toName}}
   else if(open){open.to=x.date;open.name=x.t.fromName;out.push(open);open=null}
  });
  if(open)out.push(open);
 });
 return out.sort((a,b)=>a.from.localeCompare(b.from));
}
function studyHistoryHtml(s){
 if(s.tutor)return '';
 const all=activeLessons().filter(l=>!l.cancelled),moves=transfersOf(s.id);
 const rows=studyPeriods(s).map(p=>{
  const ls=all.filter(l=>l.classId===p.cid&&(!p.from||l.date>=p.from)&&(!p.to||l.date<p.to));
  const nums=ls.map(l=>(l.grades||{})[s.id]).filter(Boolean).map(g=>gradeNumericValue(g.value)).filter(n=>n!==null);
  const att=studentAttendance(s.id,ls);
  const period=p.from&&p.to?fmtDate(p.from)+' – '+fmtDate(addDays(p.to,-1)):p.from?'с '+fmtDate(p.from):p.to?'по '+fmtDate(addDays(p.to,-1)):'всё время';
  return '<tr><td>'+period+'</td><td>'+e((C(p.cid)||{}).name||p.name||'удалённый класс')+'</td><td>'+(p.to?'Завершено':'Текущий')+'</td><td>'+nums.length+
   '</td><td>'+round2(avg(nums))+'</td><td>'+(att.pct===null?'—':Math.round(att.pct)+'%')+'</td><td>'+att.absences+'</td></tr>';
 }).join('');
 return '<div class="card study-history"><h2>История обучения</h2><div class="table-scroll"><table class="table"><tr><th>Период</th><th>Класс</th><th>Статус</th><th>Оценок</th><th>Средняя</th><th>Посещ.</th><th>Пропусков</th></tr>'+rows+'</table></div>'+
  (moves.length?'<h3>Переводы</h3>'+moves.map(t=>'<div class="study-move"><span><b>'+fmtDate(t.date)+'</b> '+e(transferClassName(t,'from'))+' → '+e(transferClassName(t,'to'))+(t.comment?' · '+e(t.comment):'')+'</span>'+
   '<button type="button" onclick="openTransferDate(\''+e(t.id)+'\')">Изменить дату</button>'+
   (transferIsLast(t)?'<button type="button" onclick="askCancelTransfer(\''+e(t.id)+'\')">Отменить перевод</button>':'')+'</div>').join(''):'')+
  '<div class="toolbar"><button type="button" onclick="openTransfer(\''+e(s.id)+'\')">Перевести в другой класс</button></div></div>';
}
