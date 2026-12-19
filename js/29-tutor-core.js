/* ===================== РЕЖИМ РЕПЕТИТОРА: ДАННЫЕ И ОБЩИЕ ФУНКЦИИ =====================
   Ученик репетитора: s.tutor=true, без классов; профиль в s.tutorInfo.
   Урок репетитора: l.tutor=true, l.classId = id ученика (так работают посещаемость/оценки).
   Оплаты: D.tutorPayments=[{id,studentId,date,amount,method,note}].
   Баланс ученика = оплачено − стоимость проведённых уроков (и отмен «с оплатой»).
*/
const TUTOR_COLORS=['#2c5fd0','#1f9d68','#d6404a','#c98a0a','#8b5cf6','#0e9fb5','#db5a8a','#5f6f86','#e07a2e','#3f8f3a'];
const TUTOR_DAY_FULL=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const TUTOR_DAY_SHORT=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const TUTOR_GOALS=['ОГЭ','ЕГЭ','ВПР','Олимпиада','Подтянуть оценки','Подготовка к школе','Разговорный язык','Для себя'];
const TUTOR_FORMATS=[['online','Онлайн'],['offline','Очно у меня'],['visit','На выезде']];
const TUTOR_PAY_METHODS=['Перевод','Наличные','Карта','Другое'];
const TUTOR_HW_STATUS=[['done','Выполнено'],['partial','Частично'],['none','Не выполнено']];

function tutorSettings(){
  let st=D.settings.tutor;
  if(!st){
    st=D.settings.tutor={workStart:D.settings.tutorWorkStart||'09:00',workEnd:D.settings.tutorWorkEnd||'21:00',days:[0,1,2,3,4,5],duration:60,price:0,step:30};
  }
  if(!Array.isArray(st.days)||!st.days.length)st.days=[0,1,2,3,4,5];
  if(!st.duration)st.duration=60;
  if(st.price==null)st.price=0;
  if(!st.step)st.step=30;
  return st;
}
function tInfo(s){if(!s.tutorInfo)s.tutorInfo={};return s.tutorInfo}
function tutorColor(s){
  if(!s)return TUTOR_COLORS[7];
  if(s.tutorInfo&&s.tutorInfo.color)return s.tutorInfo.color;
  let h=0;String(s.id).split('').forEach(ch=>h=(h*31+ch.charCodeAt(0))>>>0);
  return TUTOR_COLORS[h%TUTOR_COLORS.length];
}
function tutorInitials(s){return ((s.lastName||'')[0]||'')+((s.firstName||'')[0]||'')}
function tutorShortName(s){return s?(e(s.firstName)+' '+e(s.lastName)):'—'}
function tutorAvatar(s,size){return '<span class="tu-ava" style="--c:'+tutorColor(s)+(size?';--s:'+size+'px':'')+'" aria-hidden="true">'+e(tutorInitials(s))+'</span>'}
function tutorStudentSubline(s){
  let i=s&&s.tutorInfo||{};
  return [i.subject,i.level,i.goal].filter(Boolean).join(' · ');
}
function tutorFormatLabel(v){let f=TUTOR_FORMATS.find(x=>x[0]===v);return f?f[1]:''}
function money(n){n=Math.round(+n||0);return (n<0?'−':'')+Math.abs(n).toLocaleString('ru-RU')+' ₽'}
function tutorPluralLessons(n){let a=Math.abs(n)%100,b=a%10;if(a>10&&a<20)return n+' уроков';if(b===1)return n+' урок';if(b>=2&&b<=4)return n+' урока';return n+' уроков'}
function fmtHours(min){let h=Math.floor(min/60),m=Math.round(min%60);return h?(h+' ч'+(m?' '+m+' мин':'')):(m+' мин')}
function addMinStr(t,mins){let m=timeToMin(t);if(m===null)return '';m=Math.max(0,Math.min(23*60+59,m+mins));return minToTimeStr(m)}
function fmtDateWeekday(d){return TUTOR_DAY_SHORT[dayIndexOfDate(d)]+', '+fmtDateShort(d)}

/* ---- уроки ---- */
function tutorLessonStudent(l){return P(l.classId)}
function lessonMinutes(l){
  let a=timeToMin(l.startTime),b=timeToMin(l.endTime);
  if(a!==null&&b!==null&&b>a)return b-a;
  let s=tutorLessonStudent(l);
  return (s&&s.tutorInfo&&+s.tutorInfo.duration)||tutorSettings().duration;
}
function lessonPrice(l){
  if(l.price!==undefined&&l.price!==null&&l.price!=='')return +l.price||0;
  let s=tutorLessonStudent(l);
  return (s&&s.tutorInfo&&+s.tutorInfo.price)||0;
}
function tutorLessonHeld(l){return !l.cancelled&&lessonHasOccurred(l)}
function tutorLessonCharged(l){return l.cancelled?!!l.cancelCharged:lessonHasOccurred(l)}
/* ---- часовой пояс ученика ----
   Время урока хранится по часам преподавателя (Настройки → Часовой пояс). Если у ученика указан свой пояс,
   то по нему время только пересчитывается и показывается — в самом уроке ничего не меняется. */
function studentTzOf(s){let tz=s&&s.tutorInfo&&s.tutorInfo.tz;return validTz(tz)?tz:''}
function studentTimeFor(sid,date,start,end){
  let tz=studentTzOf(P(sid));if(!tz||!date||!start)return null;
  let my=appTz(),a=convertWall(date,start,my,tz);
  if(a.date===date&&a.time===start)return null;
  let b=end?convertWall(date,end,my,tz):null;
  return {tz,city:tzCity(tz),date:a.date,time:a.time,end:b?b.time:'',dayShift:a.dayShift};
}
function lessonStudentTime(l){return studentTimeFor(l.classId,l.date,l.startTime,l.endTime)}
function studentTimeText(i,short){
  if(!i)return '';
  let day=i.dayShift>0?' (на следующий день)':i.dayShift<0?' (накануне)':'';
  return i.time+(i.end?'–'+i.end:'')+day+(short?'':' · '+i.city+', '+tzOffsetLabel(i.tz));
}
/* Какое сейчас время у ученика, например «14:05 (+4 ч к вам)». Пусто, если пояс не задан или совпадает. */
function studentNowText(s){
  let tz=studentTzOf(s);if(!tz)return '';
  let t=Date.now(),mine=tzOffsetMin(t,effTz(appTz())),his=tzOffsetMin(t,tz),d=his-mine;
  if(!d)return '';
  let w=new Date(tzWall(t,tz)),p=n=>String(n).padStart(2,'0');
  let h=Math.abs(d)/60,diff=(d>0?'+':'−')+(Number.isInteger(h)?h:h.toFixed(1))+' ч';
  return p(w.getUTCHours())+':'+p(w.getUTCMinutes())+' ('+diff+' к вам)';
}
function tutorLessonState(l){
  if(l.cancelled)return {key:'cancelled',label:l.cancelCharged?'Отменён · оплачивается':'Отменён',cls:''};
  if(lessonHasOccurred(l)){
    if((l.attendance||{})[l.classId]==='н')return {key:'missed',label:'Пропуск',cls:'red'};
    return {key:'done',label:'Проведён',cls:'green'};
  }
  let now=appNow(),today=toISO(now),nm=now.getHours()*60+now.getMinutes();
  if(l.date===today&&timeToMin(l.startTime)!==null&&nm>=timeToMin(l.startTime))return {key:'live',label:'Идёт сейчас',cls:'blue'};
  return {key:'planned',label:'Запланирован',cls:'blue'};
}
function tutorStateBadge(l){let st=tutorLessonState(l);return '<span class="badge '+st.cls+'">'+st.label+'</span>'}
function tutorAllLessons(sid){
  if(!sid)return D.lessons.filter(l=>l.tutor&&!l.archived);
  let c=calc();
  if(!c.tutorBy){let m=new Map();D.lessons.forEach(l=>{if(!l.tutor||l.archived)return;let a=m.get(l.classId);if(!a)m.set(l.classId,a=[]);a.push(l)});c.tutorBy=m}
  return (c.tutorBy.get(sid)||[]).slice();
}
function tutorLessonsSorted(sid,dir){let d=dir==='asc'?1:-1;return tutorAllLessons(sid).sort((a,b)=>d*((a.date+(a.startTime||'')).localeCompare(b.date+(b.startTime||''))))}
function tutorUpcoming(sid,limit){
  let now=appNow(),today=toISO(now),nm=now.getHours()*60+now.getMinutes();
  let ls=tutorLessonsSorted(sid,'asc').filter(l=>!l.cancelled&&(l.date>today||(l.date===today&&(timeToMin(l.endTime)===null||timeToMin(l.endTime)>nm))));
  return limit?ls.slice(0,limit):ls;
}
function tutorNextLesson(sid){return tutorUpcoming(sid,1)[0]||null}
function tutorLessonsOn(date){return tutorAllLessons().filter(l=>l.date===date).sort((a,b)=>(a.startTime||'').localeCompare(b.startTime||''))}
function tutorConflicts(date,start,end,exceptId){
  let a=timeToMin(start),b=timeToMin(end);if(a===null)return[];if(b===null||b<=a)b=a+tutorSettings().duration;
  return tutorLessonsOn(date).filter(l=>l.id!==exceptId&&!l.cancelled).filter(l=>{
    let x=timeToMin(l.startTime),y=timeToMin(l.endTime);if(x===null)return false;if(y===null||y<=x)y=x+60;
    return x<b&&a<y;
  });
}
function newTutorLesson(o){
  return {id:uid(),tutor:true,date:o.date,lessonNumber:null,startTime:o.startTime||'',endTime:o.endTime||'',classId:o.studentId,topic:o.topic||'',
    price:(o.price===''||o.price==null)?null:+o.price,customFields:o.customFields||{},attendance:{},grades:{},materialIds:[],planTopicId:o.planTopicId||null};
}

/* ---- оплаты ---- */
function tutorPayments(sid){if(!D.tutorPayments)D.tutorPayments=[];return D.tutorPayments.filter(p=>!sid||p.studentId===sid)}
function tutorChargedTotal(sid,from,to){
  return tutorAllLessons(sid).filter(l=>tutorLessonCharged(l)&&(!from||l.date>=from)&&(!to||l.date<=to)).reduce((a,l)=>a+lessonPrice(l),0);
}
function tutorPaidTotal(sid,from,to){
  return tutorPayments(sid).filter(p=>(!from||p.date>=from)&&(!to||p.date<=to)).reduce((a,p)=>a+(+p.amount||0),0);
}
function tutorBalance(sid){return tutorPaidTotal(sid)-tutorChargedTotal(sid)}
function tutorBalanceBadge(sid,short){
  let b=tutorBalance(sid);
  if(Math.abs(b)<1)return '<span class="badge">'+(short?'0 ₽':'Баланс 0 ₽')+'</span>';
  if(b<0)return '<span class="badge red" title="Долг ученика">'+(short?'':'Долг ')+money(-b)+'</span>';
  return '<span class="badge green" title="Предоплата">'+(short?'+':'Предоплата ')+money(b)+'</span>';
}

/* ---- программа ученика ---- */
function tutorProgram(s){let i=tInfo(s);if(!Array.isArray(i.program))i.program=[];return i.program}
function tutorTopicLesson(s,item){
  let t=(item.title||'').trim().toLowerCase();
  return tutorLessonsSorted(s.id,'asc').find(l=>tutorLessonHeld(l)&&(l.planTopicId===item.id||(t&&(l.topic||'').trim().toLowerCase()===t)))||null;
}
function tutorTopicDone(s,item){return !!item.done||!!tutorTopicLesson(s,item)}
function tutorNextTopics(s){return tutorProgram(s).filter(it=>!tutorTopicDone(s,it)&&!tutorAllLessons(s.id).some(l=>!l.cancelled&&l.planTopicId===it.id))}

/* ---- статистика ученика ---- */
function tutorStudentStats(sid){
  let ls=tutorAllLessons(sid);
  let held=ls.filter(tutorLessonHeld);
  let present=held.filter(l=>(l.attendance||{})[sid]!=='н');
  let missed=held.length-present.length;
  let gv=[];held.forEach(l=>{let g=(l.grades||{})[sid];if(g){let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}});
  let minutes=present.reduce((a,l)=>a+lessonMinutes(l),0);
  return {held:held.length,present:present.length,missed,cancelled:ls.filter(l=>l.cancelled).length,minutes,avgGrade:avg(gv),gradesCount:gv.length,
    attendancePct:held.length?Math.round(present.length/held.length*100):null};
}

/* ---- миграция и нормализация ---- */
function tutorMigrate(){
  if(!D.tutorPayments)D.tutorPayments=[];
  tutorSettings();
  let classIds=new Set(D.classes.map(c=>c.id));
  let changed=false;
  D.students.forEach(s=>{
    if(!s.tutor&&(s.classIds||[]).length===1&&s.classIds[0]===s.id){s.tutor=true;s.classIds=[];changed=true}
  });
  let clones={};
  D.lessons.forEach(l=>{
    if(l.tutor||classIds.has(l.classId))return;
    let s=P(l.classId);if(!s)return;
    if(!s.tutor){
      if((s.classIds||[]).some(id=>classIds.has(id))){
        if(!clones[s.id]){let c=JSON.parse(JSON.stringify(s));c.id=uid();c.tutor=true;c.classIds=[];D.students.push(c);clones[s.id]=c.id}
        let nid=clones[s.id];
        ['attendance','grades','behaviorNotes'].forEach(k=>{if(l[k]&&l[k][s.id]!==undefined){l[k][nid]=l[k][s.id];delete l[k][s.id]}});
        l.classId=nid;
      }else{s.tutor=true;s.classIds=[]}
    }
    l.tutor=true;l.lessonNumber=null;changed=true;
  });
  D.students.filter(s=>s.tutor).forEach(s=>tInfo(s));
  if(!D.settings.tutorHomeWidgets)D.settings.tutorHomeWidgets=[{key:'today',visible:true},{key:'schedule',visible:true},{key:'todo',visible:true},{key:'birthdays',visible:true},{key:'clock',visible:false}];
  if(changed)save();
}
function tutorNormalize(){
  if(!D||!D.lessons)return;
  D.lessons.forEach(l=>{if(!l.tutor){let s=D.students.find(x=>x.id===l.classId);if(s&&s.tutor){l.tutor=true;l.lessonNumber=null}}});
}

/* ---- шапка и переключение режима ---- */
function syncTutorHeader(){
  const btn=document.getElementById('header-btn-tutor');
  if(btn)btn.setAttribute('aria-checked',String(!!S.tutorMode));
  const name=document.querySelector('.brand-name');
  if(name)name.textContent=S.tutorMode?'Дневник репетитора':'Дневник учителя';
  document.title=S.tutorMode?'Дневник репетитора':'Дневник учителя';
  document.body.classList.toggle('tutor-mode',!!S.tutorMode);
}
