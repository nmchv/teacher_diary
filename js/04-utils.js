/* ===================== УТИЛИТЫ ===================== */
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

/* ---- кэш расчётов ----
   Статистика учеников, посещаемость и списки «ученики класса» считаются много раз за один показ страницы
   (сортировка, таблица, отметки 🏆/❗). Результаты держатся, пока данные не менялись: save() и render()
   сбрасывают кэш, а ключ дополнительно учитывает режим, число записей, минуту и часовой пояс. */
let _dataRev=0,_calc=null;
function bumpDataRev(){_dataRev++;_calc=null}
const RU_COLLATOR=new Intl.Collator('ru');
function calc(){
 let tutor=typeof S!=='undefined'&&S&&S.tutorMode?1:0;
 let k=_dataRev+'|'+tutor+'|'+(typeof D!=='undefined'&&D?D.students.length+':'+D.lessons.length:'')+'|'+Math.floor(Date.now()/60000)+'|'+appTz();
 if(!_calc||_calc.key!==k)_calc={key:k,people:null,att:new Map(),attPeople:new Map(),stats:new Map(),byClass:null,tutorBy:null,sById:null};
 return _calc;
}
function studentsByClass(){
 let c=calc();
 if(!c.people){
  let m=new Map();
  D.students.forEach(s=>{if(s.status==='archived')return;new Set(s.classIds||[]).forEach(id=>{let a=m.get(id);if(!a)m.set(id,a=[]);a.push(s)})});
  m.forEach(a=>{let keys=new Map(a.map(s=>[s,s.lastName+s.firstName]));a.sort((x,y)=>RU_COLLATOR.compare(keys.get(x),keys.get(y)))});
  c.people=m;
 }
 return c.people;
}
/* Уроки текущего режима по классу (у репетитора — по ученику). Порядок как в D.lessons. */
function lessonsByClass(){
 let c=calc();
 if(!c.byClass){let m=new Map();activeLessons().forEach(l=>{let a=m.get(l.classId);if(!a)m.set(l.classId,a=[]);a.push(l)});c.byClass=m}
 return c.byClass;
}

/* ---- часовой пояс ----
   Дата и время урока хранятся «как на часах» в часовом поясе преподавателя (D.settings.timezone;
   пусто — пояс устройства). У ученика репетитора может быть свой пояс (tutorInfo.tz): время для него
   только пересчитывается и показывается, в данных урока ничего не меняется. */
let _deviceTz;
function deviceTz(){if(_deviceTz===undefined){try{_deviceTz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(err){_deviceTz=''}}return _deviceTz}
const _tzOk={};
function validTz(tz){
 if(!tz||typeof tz!=='string')return false;
 if(_tzOk[tz]===undefined){try{new Intl.DateTimeFormat('en-US',{timeZone:tz});_tzOk[tz]=true}catch(err){_tzOk[tz]=false}}
 return _tzOk[tz];
}
function appTz(){let tz=typeof D!=='undefined'&&D&&D.settings&&D.settings.timezone;return validTz(tz)?tz:''}
function effTz(tz){return validTz(tz)?tz:(deviceTz()||'UTC')}
const _tzFmts={};
function tzWall(ms,tz){
 let f=_tzFmts[tz]||(_tzFmts[tz]=new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
 let p={};f.formatToParts(ms).forEach(x=>{if(x.type!=='literal')p[x.type]=+x.value});
 return Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute,p.second);
}
function tzOffsetMin(ms,tz){return Math.round((tzWall(ms,tz)-Math.floor(ms/1000)*1000)/60000)}
function wallToInstant(date,time,tz){
 let d=String(date).split('-').map(Number),t=String(time).split(':').map(Number);
 let guess=Date.UTC(d[0],d[1]-1,d[2],t[0]||0,t[1]||0);
 let o1=tzOffsetMin(guess,tz),inst=guess-o1*60000,o2=tzOffsetMin(inst,tz);
 return o2===o1?inst:guess-o2*60000;
}
/* Время «date time» из пояса fromTz в поясе toTz: {date,time,dayShift}. */
function convertWall(date,time,fromTz,toTz){
 fromTz=effTz(fromTz);toTz=effTz(toTz);
 let w=new Date(tzWall(wallToInstant(date,time,fromTz),toTz));
 let p=n=>String(n).padStart(2,'0');
 let nd=w.getUTCFullYear()+'-'+p(w.getUTCMonth()+1)+'-'+p(w.getUTCDate());
 let shift=Math.round((Date.UTC(w.getUTCFullYear(),w.getUTCMonth(),w.getUTCDate())-Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10)))/864e5);
 return {date:nd,time:p(w.getUTCHours())+':'+p(w.getUTCMinutes()),dayShift:shift};
}
/* «Сейчас» по часам выбранного пояса: Date, у которого getHours()/getDate()… дают местное время этого пояса.
   Для времени «сейчас» везде используется он, а не new Date(). */
let _nowC={at:0,ms:0,tz:''};
function appNow(){
 let tz=appTz();
 if(!tz||tz===deviceTz())return new Date();
 let t=Date.now();
 if(_nowC.tz!==tz||t-_nowC.at>1000){
  let w=new Date(tzWall(t,tz));
  _nowC={at:t,tz,ms:new Date(w.getUTCFullYear(),w.getUTCMonth(),w.getUTCDate(),w.getUTCHours(),w.getUTCMinutes(),w.getUTCSeconds()).getTime()};
 }
 return new Date(_nowC.ms+(t-_nowC.at));
}
const TZ_PRESETS=[['Europe/Kaliningrad','Калининград'],['Europe/Moscow','Москва'],['Europe/Samara','Самара'],['Asia/Yekaterinburg','Екатеринбург'],['Asia/Omsk','Омск'],['Asia/Novosibirsk','Новосибирск'],['Asia/Krasnoyarsk','Красноярск'],['Asia/Irkutsk','Иркутск'],['Asia/Yakutsk','Якутск'],['Asia/Vladivostok','Владивосток'],['Asia/Magadan','Магадан'],['Asia/Kamchatka','Камчатка'],
 ['Europe/Minsk','Минск'],['Europe/Kyiv','Киев'],['Europe/Chisinau','Кишинёв'],['Asia/Tbilisi','Тбилиси'],['Asia/Yerevan','Ереван'],['Asia/Baku','Баку'],['Asia/Almaty','Алматы'],['Asia/Tashkent','Ташкент'],['Asia/Bishkek','Бишкек'],
 ['Europe/Istanbul','Стамбул'],['Asia/Dubai','Дубай'],['Asia/Jerusalem','Иерусалим'],['Europe/London','Лондон'],['Europe/Berlin','Берлин'],['Europe/Paris','Париж'],['Europe/Madrid','Мадрид'],['Europe/Prague','Прага'],['Asia/Bangkok','Бангкок'],['Asia/Shanghai','Шанхай'],['Asia/Tokyo','Токио'],['Australia/Sydney','Сидней'],
 ['America/New_York','Нью-Йорк'],['America/Chicago','Чикаго'],['America/Denver','Денвер'],['America/Los_Angeles','Лос-Анджелес'],['America/Toronto','Торонто']];
function tzOffsetLabel(tz,ms){
 let m=tzOffsetMin(ms||Date.now(),effTz(tz)),a=Math.abs(m);
 return 'UTC'+(m<0?'−':'+')+Math.floor(a/60)+(a%60?':'+String(a%60).padStart(2,'0'):'');
}
function tzCity(tz){
 if(!tz)return'';
 let p=TZ_PRESETS.find(x=>x[0]===tz);if(p)return p[1];
 return String(tz).split('/').pop().replace(/_/g,' ');
}
function tzName(tz){return tzCity(tz)+' ('+tzOffsetLabel(tz)+')'}
function tzAllZones(){
 try{if(Intl.supportedValuesOf)return Intl.supportedValuesOf('timeZone')}catch(err){}
 return[];
}
/* <select> с часовыми поясами. autoLabel — подпись для пустого значения. */
function tzSelectHtml(id,value,autoLabel,onchange){
 let known=new Set(TZ_PRESETS.map(x=>x[0]));
 let opt=(v,label)=>'<option value="'+e(v)+'"'+(v===value?' selected':'')+'>'+e(label)+'</option>';
 let rest=tzAllZones().filter(z=>!known.has(z)&&z!=='UTC');
 let extra=value&&!known.has(value)&&!rest.includes(value)?opt(value,tzName(value)):'';
 return '<select id="'+id+'"'+(onchange?' onchange="'+onchange+'"':'')+'>'+opt('',autoLabel)+
  '<optgroup label="Популярные">'+TZ_PRESETS.map(x=>opt(x[0],x[1]+' ('+tzOffsetLabel(x[0])+')')).join('')+'</optgroup>'+
  (rest.length?'<optgroup label="Все остальные">'+rest.map(z=>opt(z,z.replace(/_/g,' ')+' ('+tzOffsetLabel(z)+')')).join('')+'</optgroup>':'')+extra+'</select>';
}
function setAppTimezone(v){
 if(v&&!validTz(v))v='';
 D.settings.timezone=v||'';
 save();
 S.weekStart=mondayOf(toISO(appNow()));
 render();
}
const e=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const nl2br=x=>e(x).replace(/\n/g,'<br>');
/* ---- форматированный текст ----
   Всё, что выводится как HTML, проходит через sanitizeHtml: остаются только теги
   форматирования и никаких атрибутов, кроме проверенных адреса ссылки и картинки.
   Значение без таких тегов — обычный текст. */
const RICH_TAGS=new Set(['b','strong','i','em','u','s','strike','br','div','p','ul','ol','li','span','a','img',
 'h1','h2','h3','h4','h5','h6','blockquote','pre','code','sub','sup','mark','hr','table','thead','tbody','tr','td','th']);
const RICH_RE=new RegExp('<\\/?(?:'+[...RICH_TAGS,'font'].join('|')+')(?=[\\s\\/>])[^>]*>','i');
const DROP_TAGS=new Set(['script','style','iframe','object','embed','template','noscript','svg','math','title','textarea','select']);
const VOID_TAGS=new Set(['br','hr','img']);
const SAFE_HREF=/^(https?:|mailto:|tel:)/i;
const SAFE_SRC=/^(https?:|data:image\/(png|jpe?g|gif|webp);)/i;
const isRich=v=>RICH_RE.test(String(v??''));
function sanitizeHtml(html){
 const doc=new DOMParser().parseFromString('<body>'+String(html??''),'text/html');
 const walk=(node,depth)=>{
  let out='';
  node.childNodes.forEach(ch=>{
   if(ch.nodeType===3){out+=e(ch.nodeValue);return}
   if(ch.nodeType!==1)return;
   let tag=ch.localName;
   if(DROP_TAGS.has(tag))return;
   if(depth>40){out+=e(ch.textContent);return}
   if(tag==='section'||tag==='article')tag='div';
   if(tag==='img'){
    let src=ch.getAttribute('src')||'';
    if(SAFE_SRC.test(src))out+='<img src="'+e(src)+'">';
   }else if(VOID_TAGS.has(tag))out+='<'+tag+'>';
   else if(tag==='a'){
    let href=ch.getAttribute('href')||'',inner=walk(ch,depth+1);
    out+=SAFE_HREF.test(href)?'<a href="'+e(href)+'" target="_blank" rel="noopener noreferrer">'+inner+'</a>':inner;
   }
   else if(RICH_TAGS.has(tag))out+='<'+tag+'>'+walk(ch,depth+1)+'</'+tag+'>';
   else out+=walk(ch,depth+1);
  });
  return out;
 };
 return walk(doc.body,0);
}
function richTextView(val){
 if(!val)return'';
 return isRich(val)?sanitizeHtml(val):nl2br(val);
}
/* Тот же текст без разметки — для копирования и текстовых отчётов. */
function richPlain(val){
 let s=String(val??'');
 if(!isRich(s))return s;
 let doc=new DOMParser().parseFromString('<body>'+sanitizeHtml(s).replace(/<br>|<\/(div|p|li|tr|h[1-6])>/g,'$&\n').replace(/<\/t[dh]>/g,'$& '),'text/html');
 return doc.body.textContent.replace(/ /g,' ').replace(/\n{2,}/g,'\n').trim();
}
const C=i=>D.classes.find(x=>x.id===i);
function parseClassName(name){
 let m=String(name||'').match(/^\s*(\d+)\s*(.*)$/);
 if(m)return{number:+m[1],letter:m[2].trim()};
 return{number:null,letter:String(name||'').trim()};
}
function compareClasses(a,b){
 let an=a.gradeNumber,bn=b.gradeNumber;
 if(an!=null&&bn!=null&&an!==bn)return an-bn;
 if(an!=null&&bn==null)return -1;
 if(an==null&&bn!=null)return 1;
 return (a.gradeLetter||a.name||'').localeCompare(b.gradeLetter||b.name||'','ru')||(a.name||'').localeCompare(b.name||'','ru');
}
function sortedClasses(list){return [...list].sort(compareClasses)}
function clubsSidebarHtml(){
 let clubs=sortedClasses(D.classes.filter(c=>c.type==='club'));
 if(!clubs.length)return '<div class="small muted label" style="padding:6px 8px">Кружков пока нет</div>';
 let byParent={};
 clubs.forEach(c=>{if(c.parentClubId){(byParent[c.parentClubId]=byParent[c.parentClubId]||[]).push(c)}});
 let clubIds=new Set(clubs.map(c=>c.id));
 let row=(c,indent)=>'<div class="classrow" style="padding-left:'+(indent*14)+'px"><button class="label" onclick="openClass(\''+c.id+'\')">'+(indent?'↳ ':'')+e(c.name)+'</button><button class="label" onclick="event.stopPropagation();openEditClass(\''+c.id+'\')">⋯</button></div>';
 let html='';
 clubs.filter(c=>!c.parentClubId||!clubIds.has(c.parentClubId)).forEach(c=>{
  html+=row(c,0);
  (byParent[c.id]||[]).forEach(g=>html+=row(g,1));
 });
 return html;
}
function classOptionsHtml(selectedId){
 let classes=sortedClasses(D.classes.filter(c=>c.type!=='club'));
 let clubs=sortedClasses(D.classes.filter(c=>c.type==='club'));
 let opt=c=>'<option value="'+c.id+'"'+(c.id===selectedId?' selected':'')+'>'+e(c.name)+'</option>';
 let html='';
 if(classes.length)html+='<optgroup label="Классы">'+classes.map(opt).join('')+'</optgroup>';
 if(clubs.length)html+='<optgroup label="Кружки">'+clubs.map(opt).join('')+'</optgroup>';
 return html;
}
const P=i=>{
 let c=calc();
 if(!c.sById)c.sById=new Map(D.students.map(s=>[s.id,s]));
 return c.sById.get(i)||D.students.find(x=>x.id===i);
};
const L=i=>D.lessons.find(x=>x.id===i);
/* Уроки и ученики делятся на два пространства: школьное и репетиторское (флаг tutor).
   В каждом режиме видны только «свои» данные. */
function activeLessons(){let t=!!S.tutorMode;return D.lessons.filter(l=>!l.archived&&!!l.tutor===t)}
function modeStudents(){let t=!!S.tutorMode;return D.students.filter(s=>!!s.tutor===t)}
function purgeOldArchivedLessons(){
 let today=toISO(appNow());
 D.lessons=D.lessons.filter(l=>{
  if(!l.archived)return true;
  return daysBetween(l.archivedAt||today,today)<30;
 });
}
const M=i=>D.materials.find(x=>x.id===i);
function fmtDate(x){if(!x)return'—';let d=new Date(x+'T12:00:00');if(isNaN(d))return'—';return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear()}
function fmtDateShort(x){let d=new Date(x+'T12:00:00');return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')}
function age(x){if(!x)return'—';let b=new Date(x+'T12:00:00'),n=new Date(),a=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()==b.getMonth()&&n.getDate()<b.getDate()))a--;return a>=0&&a<130?a:'—'}
/* Дата по местному времени устройства (не по UTC). */
function toISO(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function mondayOf(dateStr){let d=new Date(dateStr+'T12:00:00');let day=d.getDay();let diff=(day===0?-6:1-day);d.setDate(d.getDate()+diff);return toISO(d)}
function addDays(dateStr,n){let d=new Date(dateStr+'T12:00:00');d.setDate(d.getDate()+n);return toISO(d)}
function weekDates(monday){return (D.settings.showSaturday?[0,1,2,3,4,5]:[0,1,2,3,4]).map(i=>addDays(monday,i))}
function dayIndexOfDate(dateStr){let d=new Date(dateStr+'T12:00:00');let day=d.getDay();return day===0?6:day-1} // 0=Пн..4=Пт,5=Сб,6=Вс
function timeFor(n){let t=LESSON_TIMES.find(x=>x.n===+n);return t?{start:t.start,end:t.end}:{start:'',end:''}}
function fieldDefs(entity){return D.settings.fields[entity]}
function visibleFields(entity){return fieldDefs(entity).filter(f=>f.visible).sort((a,b)=>0)}
function fieldByKey(entity,key){return fieldDefs(entity).find(f=>f.key===key)}
function people(cid){if(S.tutorMode){let s=P(cid);return s&&s.status!=='archived'?[s]:[]}return (studentsByClass().get(cid)||[]).slice()}
function groupIds(cid){let out=[cid],q=[cid];while(q.length){let par=q.shift();D.classes.forEach(c=>{if(c.parentClubId===par&&!out.includes(c.id)){out.push(c.id);q.push(c.id)}})}return out}
function hasChildGroups(cid){return groupIds(cid).length>1}
function groupLessons(cid){if(S.tutorMode){return activeLessons().filter(l=>l.classId===cid&&!l.archived)}let ids=groupIds(cid);return activeLessons().filter(l=>ids.includes(l.classId))}
function peopleGroup(cid){if(S.tutorMode){let s=P(cid);return s&&s.status!=='archived'?[s]:[]}let ids=groupIds(cid);return D.students.filter(s=>s.status!=='archived'&&(s.classIds||[]).some(i=>ids.includes(i))).sort((a,b)=>(a.lastName+a.firstName).localeCompare(b.lastName+b.firstName,'ru'))}
function attendablePeople(cid){let m=calc().attPeople,a=m.get(cid);if(!a)m.set(cid,a=people(cid).filter(s=>!s.homeschool));return a.slice()}
function studentClassObjs(s){return (s.classIds||[]).map(id=>C(id)).filter(Boolean)}
function studentClassNames(s){if(s&&s.tutor)return tutorStudentSubline(s)||'Индивидуальные занятия';let cs=studentClassObjs(s);return cs.length?cs.map(c=>c.name+(c.subject?' ('+c.subject+')':'')).join(', '):'Без класса'}
function studentFio(s){return e(s.lastName)+' '+e(s.firstName)+(s.middleName?' '+e(s.middleName):'')}
function avg(nums){if(!nums.length)return null;return nums.reduce((a,b)=>a+b,0)/nums.length}
function round2(n){return n===null||n===undefined?'—':Math.round(n*100)/100}

/* ---- Режим репетитора: один ученик = один "класс" ---- */
function tutorStudentId(){return S.tutorMode?S.studentId:null}
function tutorStudent(cid){return P(cid)}
function tutorLessons(studentId){return activeLessons().filter(l=>l.classId===studentId&&!l.archived).sort((a,b)=>b.date.localeCompare(a.date))}
function tutorStudentsList(){
  return D.students.filter(s=>s.tutor&&s.status!=='archived').sort((a,b)=>(a.lastName+a.firstName).localeCompare(b.lastName+b.firstName,'ru'))
}

