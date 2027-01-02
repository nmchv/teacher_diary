/* ===================== МОБИЛЬНАЯ ВЕРСИЯ =====================
   Только интерфейс. Данные (localStorage / IndexedDB), статусы уроков, оценки,
   КТП и резервные копии — из ../js, поэтому формат всегда совпадает с полной версией.
   Изменения сохраняются сразу, без кнопки «Сохранить» (кроме форм создания и правки). */
const DAY_FULL=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const $=id=>document.getElementById(id);
const val=id=>{const el=$(id);return el?el.value.trim():''};
let route=['day'];
let studentQuery='',showArchivedStudents=false;
let loaded=false;

/* ---------- запуск ---------- */
function start(){
 try{
  loadData();planDefaults();
  S.tutorMode=!!D.settings.tutorMode; /* режим общий с полной версией */
  tutorMigrate();
  repairMissingLessonTimes();
  loaded=true;
 }catch(err){
  console.warn(err);D=null;
  $('view').innerHTML='<div class="card"><h2>Не удалось открыть данные</h2><p class="muted">Мы ничего не меняли и не удаляли. Откройте <a href="../?full=1">полную версию</a> — там можно скачать данные и восстановить их.</p></div>';
  return;
 }
 window.addEventListener('hashchange',()=>{closeModal();render()});
 render();
}
/* Раздел в рамке не перерисовываем: рамка загрузилась бы заново. Исключение — сменился режим
   учитель/репетитор. По этой функции js/35-cloud.js узнаёт и мобильную версию. */
let shownMode;
function keepFrame(){return !!document.querySelector('.frame')&&shownMode===S.tutorMode}
/* Данные могли изменить в полной версии: в соседней вкладке или пока страница лежала в кэше «Назад». */
function reload(){uiWhenIdle(reloadNow)}
function reloadNow(){
 if(!loaded)return;
 try{loadData();planDefaults();S.tutorMode=!!D.settings.tutorMode}catch(err){console.warn(err);location.reload();return}
 if(keepFrame())return;
 /* открытую форму и поле ввода не трогаем, чтобы не потерять набранное */
 if($('modal').firstElementChild)return;
 const a=document.activeElement;
 if(a&&$('view').contains(a)&&a.matches('input,textarea,[contenteditable="true"]'))return;
 render();
}
window.addEventListener('storage',ev=>{if(ev.key===LS_KEY&&ev.newValue)reload()});
window.addEventListener('pageshow',ev=>{if(ev.persisted)reload()});

/* ---------- навигация ---------- */
function go(hash,replace){
 if(replace){history.replaceState(null,'','#'+hash);render()}
 else location.hash=hash;
}
function parseRoute(){
 const r=location.hash.slice(1).split('/').map(decodeURIComponent);
 return r[0]?r:['day'];
}
/* render() вызывают и общие функции (например, после восстановления копии). */
function render(){
 if(!D)return;
 const next=parseRoute(),changed=next.join('/')!==route.join('/');
 const sameScreen=next[0]===route[0]&&next[1]===route[1];
 route=next;
 shownMode=S.tutorMode;
 const s=screen();
 $('bar').innerHTML=(s.back?'<button class="back" onclick="goBack(\''+s.back+'\')" aria-label="Назад">‹</button>':'')+
  '<div class="bar-title"><h1>'+s.title+'</h1>'+(s.sub?'<div class="muted">'+s.sub+'</div>':'')+'</div>'+(s.action||'')+accountButton();
 $('view').innerHTML=s.body;
 document.body.classList.toggle('framed',!!s.frame);
 if(s.frame){const h=()=>document.documentElement.style.setProperty('--frame-h',Math.max(200,innerHeight-$('bar').offsetHeight-$('tabs').offsetHeight)+'px');h();window.onresize=h}
 const tab=route[0]==='full'?({class:'classes',student:'students'}[route[1]]||'day')
  :route[0]==='section'?(['students','finance'].includes(route[1])&&S.tutorMode?route[1]:'more')
  :{day:'day',lesson:'day',classes:'classes',class:'classes',students:'students',student:'students',more:'more'}[route[0]]||'more';
 const tabs=S.tutorMode
  ?[['day','Главная','home','day'],['students','Ученики','students','section/students'],['finance','Оплаты','tag','section/finance'],['more','Ещё','','more']]
  :[['day','Расписание','calendar','day'],['classes','Классы','classes','classes'],['students','Ученики','students','students'],['more','Ещё','','more']];
 $('tabs').innerHTML=tabs.map(t=>'<a href="#'+t[3]+'"'+(t[0]===tab?' class="on" aria-current="page"':'')+'>'+(t[2]?icon(t[2]):'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>')+'<span>'+t[1]+'</span></a>').join('');
 if(changed&&!sameScreen)window.scrollTo(0,0);
}
/* Кнопка личного кабинета в шапке; цвет значка меняет cloudSetState (js/35-cloud.js). */
function accountButton(){
 if(!CLOUD_ON)return '';
 const state=cloudUnconfirmed()?'unconfirmed':CLOUD.state;
 return '<button type="button" id="cloud-btn" class="icon header-account" data-state="'+state+'" onclick="go(\'section/account\')" aria-label="Личный кабинет" title="'+e(cloudStateText())+'">'+icon('account')+'<span class="acc-dot" aria-hidden="true"></span></button>';
}
let visited=0;
window.addEventListener('hashchange',()=>visited++);
function goBack(fallback){
 const frame=document.querySelector('.frame');
 try{if(frame&&frame.contentWindow.embedBack&&frame.contentWindow.embedBack())return}catch(err){console.warn(err)}
 if(visited>0)history.back();else go(fallback,true);
}
/* Разделы полной версии. Они открываются в рамке и работают на тех же данных.
   Что на телефоне недоступно, решает js/42-embed.js. Поля: адрес, название, значок, пометка. */
const SECTIONS=[['planning','Планирование','planning','КТП: просмотр и отметки'],['search','Поиск','search','Уроки, ученики, файлы'],
 ['stats','Статистика','stats','Оценки и посещаемость'],['reports','Ведомости','reports','PDF и печать'],
 ['materials','Материалы','materials','Файлы и ссылки'],['library','Библиотека уроков','library','Готовые планы'],
 ['announcements','Объявления','announcements','Напоминания на уроки'],['work','Работа','work','Совещания и задачи'],
 ['settings','Настройки','settings','Профиль и оценивание'],['account','Личный кабинет','account','Синхронизация']];
const TUTOR_SECTIONS=[['stats','Статистика','stats','Занятия и успехи'],['reports','Отчёты родителям','reports','Текст и печать'],
 ['planning','Программы','planning','Темы учеников'],['materials','Материалы','materials','Файлы и ссылки'],
 ['library','Библиотека уроков','library','Готовые планы'],['search','Поиск','search','Уроки, ученики, файлы'],
 ['work','Задачи и документы','work','Рабочие дела'],['settings','Настройки','settings','Профиль и вид'],['account','Личный кабинет','account','Синхронизация']];
/* вкладки нижней панели репетитора — тоже разделы, но в «Ещё» их нет */
const TAB_SECTIONS=[['students','Ученики'],['finance','Оплаты']];
const sectionList=()=>S.tutorMode?TUTOR_SECTIONS:SECTIONS;
function frameScreen(title,sub,back,url){
 return {back,title,sub,frame:true,body:'<iframe class="frame" title="'+e(title)+'" src="'+e(url)+'"></iframe>'};
}
const FULL_KINDS={lesson:'Урок',class:'Класс',student:'Ученик'};
function screen(){
 const [name,id,tab]=route;
 const sec=name==='section'&&sectionList().concat(S.tutorMode?TAB_SECTIONS:[]).find(x=>x[0]===id);
 if(sec)return frameScreen(sec[1],'',TAB_SECTIONS.some(x=>x[0]===sec[0])?'':'more','../index.html?embed='+sec[0]);
 if(S.tutorMode&&name!=='more')return frameScreen('Главная','','','../index.html?embed=home');
 if(name==='full'&&FULL_KINDS[id]&&tab&&({lesson:L,class:C,student:P}[id])(tab)){
  const back=id==='lesson'?'lesson/'+tab:id+'/'+tab;
  return frameScreen(FULL_KINDS[id]+' — полная версия','',back,'../index.html?embed='+id+'&id='+encodeURIComponent(tab));
 }
 if(name==='lesson'&&L(id)&&!L(id).tutor&&!L(id).archived)return lessonScreen(L(id),tab||'info');
 if(name==='classes')return classesScreen();
 if(name==='class'&&C(id))return classScreen(C(id));
 if(name==='students')return studentsScreen();
 if(name==='student'&&P(id)&&!P(id).tutor)return studentScreen(P(id));
 if(name==='more')return moreScreen();
 return dayScreen(name==='day'&&/^\d{4}-\d\d-\d\d$/.test(id||'')?id:toISO(appNow()));
}
/* Нужна общей restoreFromPayload: пробная сборка экрана ловит повреждённые данные. */
function page(){return dayScreen(toISO(appNow())).body}

/* ---------- общие куски ---------- */
function toast(text){
 if(window.soundPlay)soundPlay('success');
 const t=$('toast');t.textContent=text;t.className='show';
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.className='',1800);
}
function openModal(title,body){
 $('modal').innerHTML='<div class="modalbg" onclick="if(event.target===this)closeModal()"><div class="sheet" role="dialog" aria-modal="true" data-update-modal="other" aria-label="'+e(title)+'"><div class="sheet-head"><h2>'+e(title)+'</h2><button class="icon" onclick="closeModal()" aria-label="Закрыть">'+icon('close')+'</button></div>'+body+'</div></div>';
 document.documentElement.classList.add('locked');
}
function closeModal(){$('modal').innerHTML='';document.documentElement.classList.remove('locked')}
function plural(n,one,few,many){const a=Math.abs(n)%100,b=a%10;return n+' '+(a>10&&a<20?many:b===1?one:b>=2&&b<=4?few:many)}
const realClass=l=>C(l.classId);
function lessonCard(l,label){
 const st=lessonStatus(l),c=realClass(l);
 return '<a class="lesson st-'+st+'" href="#lesson/'+e(l.id)+'"><div class="lesson-when">'+label+'</div><div class="lesson-what"><b>'+e(c?c.name:'—')+(l.flagPractice?' 🧪':'')+(l.flagTest?' 📝':'')+'</b><span>'+(l.cancelled?'Урок отменён':e(l.topic||'(без темы)'))+'</span></div></a>';
}
const byTime=(a,b)=>(a.startTime||'').localeCompare(b.startTime||'');

/* ---------- расписание дня ---------- */
function dayScreen(date){
 const today=toISO(appNow()),monday=mondayOf(date);
 const week=weekDates(monday);
 if(!week.includes(date))week.push(date); /* воскресенье или выключенная суббота */
 const lessons=activeLessons().filter(l=>l.date===date);
 const used=new Set();
 let rows='';
 LESSON_TIMES.forEach(t=>{
  const here=lessons.filter(l=>+l.lessonNumber===t.n);
  const block=findBlock(date,t.n);
  const label='<b>'+t.n+'</b><span>'+t.start+'</span>';
  here.forEach(l=>{used.add(l.id);rows+=lessonCard(l,'<b>'+t.n+'</b><span>'+e(l.startTime||t.start)+'</span>')});
  if(here.length)return;
  if(block)rows+='<div class="lesson blocked"><div class="lesson-when">'+label+'</div><div class="lesson-what"><span>'+e(block.reason)+'</span></div></div>';
  else rows+='<button class="lesson free" onclick="newLesson(\''+date+'\','+t.n+')"><div class="lesson-when">'+label+'</div><div class="lesson-what"><span>'+icon('plus')+'добавить урок</span></div></button>';
 });
 const other=lessons.filter(l=>!used.has(l.id)).sort(byTime);
 const meetings=(D.meetings||[]).filter(m=>m.date===date);
 const strip='<div class="week">'+
  '<button class="icon" onclick="go(\'day/'+addDays(date,-7)+'\',true)" aria-label="Предыдущая неделя">‹</button>'+
  '<div class="week-days">'+week.map(d=>'<button class="'+(d===date?'on ':'')+(d===today?'today':'')+'" onclick="go(\'day/'+d+'\',true)"><small>'+TUTOR_DAY_SHORT[dayIndexOfDate(d)]+'</small><b>'+(+d.slice(8))+'</b><i class="'+(activeLessons().some(l=>l.date===d)?'dot':'')+'"></i></button>').join('')+'</div>'+
  '<button class="icon" onclick="go(\'day/'+addDays(date,7)+'\',true)" aria-label="Следующая неделя">›</button></div>';
 return {
  title:date===today?'Сегодня':DAY_FULL[dayIndexOfDate(date)],
  sub:DAY_FULL[dayIndexOfDate(date)]+', '+fmtDate(date),
  action:date===today?'':'<button class="small-btn" onclick="go(\'day/'+today+'\',true)">Сегодня</button>',
  body:noticesHtml()+strip+rows+
   (other.length?'<h3>Кружки и вне сетки</h3>'+other.map(l=>lessonCard(l,'<b>'+e(l.startTime||'—')+'</b><span>'+e(l.endTime||'')+'</span>')).join(''):'')+
   (meetings.length?'<h3>Совещания</h3>'+meetings.map(m=>'<div class="card">'+(m.time?'<b>'+e(m.time)+'</b> ':'')+e(m.title)+(m.location?'<div class="muted">'+e(m.location)+'</div>':'')+'</div>').join(''):'')+
   '<button class="wide primary" onclick="newLesson(\''+date+'\')">'+icon('plus')+'Новый урок</button>'
 };
}

/* ---------- новый урок ---------- */
function newLesson(date,num,classId){
 if(!D.classes.length){uiAlert('Сначала создайте класс.');go('classes');return}
 const selected=classId&&C(classId)?classId:(sortedClasses(D.classes.filter(c=>c.type!=='club'))[0]||sortedClasses(D.classes)[0]).id;
 const free=num||LESSON_TIMES.map(t=>t.n).find(n=>!findBlock(date,n)&&!activeLessons().some(l=>l.date===date&&+l.lessonNumber===n))||1;
 openModal('Новый урок',
  '<label for="nl-date">Дата</label><input id="nl-date" type="date" value="'+e(date)+'">'+
  '<label for="nl-class">Класс</label><select id="nl-class" onchange="newLessonClassChanged()">'+classOptionsHtml(selected)+'</select>'+
  '<div id="nl-grid"><label for="nl-num">№ урока</label><select id="nl-num" onchange="newLessonNumChanged()">'+LESSON_TIMES.map(t=>'<option value="'+t.n+'"'+(t.n===free?' selected':'')+'>'+t.n+' ('+t.start+'–'+t.end+')</option>').join('')+'</select></div>'+
  '<div class="row"><div><label for="nl-start">Начало</label><input id="nl-start" type="time"></div><div><label for="nl-end">Конец</label><input id="nl-end" type="time"></div></div>'+
  '<div id="nl-ktp-block">'+ktpPickerHtml('nl-ktp',selected,'','nl-topic')+'</div>'+
  '<label for="nl-topic">Тема урока</label><input id="nl-topic">'+
  '<button class="wide primary" onclick="createLesson()">Создать</button>');
 newLessonClassChanged(true);
}
function newLessonNumChanged(){const t=timeFor(val('nl-num'));$('nl-start').value=t.start;$('nl-end').value=t.end}
function newLessonClassChanged(first){
 const c=C(val('nl-class')),club=c&&c.type==='club';
 $('nl-grid').style.display=club?'none':'';
 if(club){$('nl-start').value='';$('nl-end').value=''}else newLessonNumChanged();
 if(first!==true){$('nl-ktp-block').innerHTML=ktpPickerHtml('nl-ktp',val('nl-class'),'','nl-topic');$('nl-topic').value=''}
}
async function createLesson(){
 const date=val('nl-date'),classId=val('nl-class'),c=C(classId);
 if(!date||!c){uiAlert('Заполните дату и класс.');return}
 const club=c.type==='club',num=club?null:+val('nl-num');
 if(club&&!val('nl-start')){uiAlert('Укажите время начала.');return}
 if(!checkNotBlocked(date,num))return;
 if(!club&&activeLessons().some(l=>l.date===date&&+l.lessonNumber===num)&&!await uiConfirm('На этот урок уже есть запись. Добавить ещё одну?'))return;
 const l={id:uid(),date,lessonNumber:num,startTime:val('nl-start'),endTime:val('nl-end'),classId,topic:val('nl-topic'),customFields:{},attendance:{},grades:{},materialIds:[]};
 ktpApplyToLesson(l,ktpPickValue('nl-ktp'));
 D.lessons.push(l);save();closeModal();go('lesson/'+l.id);
}

/* ---------- урок ---------- */
/* Кого показывать в уроке: состав класса без «домашников» плюс те, у кого уже есть записи. */
function roster(l){return lessonRoster(l,attendablePeople(l.classId,l.date))}
function lessonScreen(l,tab){
 const c=realClass(l);
 const tabs='<div class="seg" role="tablist">'+[['info','Урок'],['att','Посещаемость'],['grades','Оценки']]
  .map(t=>'<button role="tab" aria-selected="'+(t[0]===tab)+'" class="'+(t[0]===tab?'on':'')+'" onclick="go(\'lesson/'+e(l.id)+'/'+t[0]+'\',true)">'+t[1]+'</button>').join('')+'</div>';
 return {
  back:'day/'+e(l.date),
  title:e(c?c.name:'—'),
  sub:fmtDate(l.date)+(l.lessonNumber?' · '+l.lessonNumber+'-й урок':'')+(l.startTime?' · '+e(l.startTime)+(l.endTime?'–'+e(l.endTime):''):''),
  action:'<button class="small-btn" onclick="lessonMenu(\''+e(l.id)+'\')">Изменить</button>',
  body:(l.cancelled?'<div class="notice">Урок отменён и не учитывается в статистике.</div>':'')+
   (l.announcementText?'<div class="notice">'+icon('megaphone')+''+richTextView(l.announcementText)+'</div>':'')+
   tabs+(tab==='att'?attendanceTab(l):tab==='grades'?gradesTab(l):infoTab(l))
 };
}
function statusOptions(l){
 return [['','Авто (по плану)'],['red','🔴 Не подготовлено'],['yellow','🟡 Частично подготовлено'],['blue','🔵 Подготовлено'],['green','🟢 Заполнено']]
  .map(o=>'<option value="'+o[0]+'"'+((l.manualStatus||'')===o[0]?' selected':'')+'>'+o[1]+'</option>').join('');
}
function infoTab(l){
 const id=e(l.id);
 const fields=D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key));
 const mats=(l.materialIds||[]).map(M).filter(Boolean);
 return '<div class="card"><label for="ls-topic">Тема урока</label><input id="ls-topic" value="'+e(l.topic)+'" onchange="setLessonProp(\''+id+'\',\'topic\',this.value.trim())">'+
   '<div id="ls-ktp-block">'+ktpPickerHtml('ls-ktp',l.classId,l.ktpId,'ls-topic',l.id)+'</div>'+
   '<label for="ls-status">Статус</label><select id="ls-status" onchange="setStatus(\''+id+'\',this.value)">'+statusOptions(l)+'</select>'+
   '<label class="check"><input type="checkbox" '+(l.flagPractice?'checked':'')+' onchange="setLessonProp(\''+id+'\',\'flagPractice\',this.checked)">'+icon('flask')+'Практическая работа</label>'+
   '<label class="check"><input type="checkbox" '+(l.flagTest?'checked':'')+' onchange="setLessonProp(\''+id+'\',\'flagTest\',this.checked)">'+icon('test')+'Контрольная / проверочная</label></div>'+
  '<div class="card" data-lesson="'+id+'">'+fields.map(f=>fieldHtml('lf_'+f.key,f,(l.customFields||{})[f.key])).join('')+'</div>'+
  (mats.length?'<div class="card"><h2>Материалы</h2>'+mats.map(m=>'<button class="wide" onclick="openMat(\''+e(m.id)+'\')">'+matIconOf(m)+' '+e(m.filename)+'</button>').join('')+'</div>':'');
}
/* Поле с подписью. Обычный текст редактируется в textarea, текст с оформлением — как есть. */
function fieldHtml(domId,f,value){
 const v=value===undefined||value===null?'':value;
 const label='<label for="'+domId+'">'+e(f.label)+'</label>';
 if(f.type==='longtext'){
  if(isRich(v))return label+'<div id="'+domId+'" class="rich" contenteditable="true" data-key="'+e(f.key)+'">'+sanitizeHtml(v)+'</div>';
  return label+'<textarea id="'+domId+'" rows="2" data-key="'+e(f.key)+'">'+e(v)+'</textarea>';
 }
 return label+customFieldInput(domId,f,v).replace('id="','data-key="'+e(f.key)+'" id="');
}
function readField(f){
 const el=$('pf_'+f.key)||$('lf_'+f.key);
 if(!el)return undefined;
 return el.tagName==='DIV'?readFieldValue(f,el):el.value;
}
/* Поля урока сохраняются по мере набора: телефон может закрыть вкладку в любой момент. */
document.addEventListener('input',ev=>{
 const el=ev.target;
 if(el.matches('textarea')){el.style.height='auto';el.style.height=(el.scrollHeight+2)+'px'}
 const box=el.closest('[data-lesson]');
 if(!box||!el.dataset.key)return;
 const l=L(box.dataset.lesson),f=fieldByKey('lesson',el.dataset.key);
 if(!l||!f)return;
 l.customFields[f.key]=el.isContentEditable?readFieldValue(f,el):el.value;
 save();
});
function setLessonProp(id,key,value){const l=L(id);if(!l)return;l[key]=value;save();toast('Сохранено')}
document.addEventListener('change',ev=>{
 if(ev.target.id!=='ls-ktp')return;
 const l=L(route[1]);if(!l)return;
 ktpApplyToLesson(l,ev.target.value);l.topic=val('ls-topic');save();toast('Сохранено');
});
function setStatus(id,v){
 const l=L(id);if(!l)return;
 l.manualStatus=v||null;l.manuallyCompleted=v==='green';
 save();toast('Сохранено');
}
function openMat(id){
 const m=M(id);if(!m)return;
 openMaterial(id);
}

/* ---------- посещаемость ---------- */
function attendanceTab(l){
 const ps=roster(l),att=l.attendance||{},occurred=lessonHasOccurred(l);
 if(!ps.length)return '<p class="empty">В классе нет учеников.</p>';
 const absent=ps.filter(s=>att[s.id]==='н').length,marked=ps.some(s=>att[s.id]);
 return '<div class="summary">'+(marked?'Отсутствуют: <b>'+absent+'</b> из '+ps.length:'Посещаемость ещё не отмечена')+'</div>'+
  '<div class="list">'+ps.map(s=>{const v=att[s.id];
   return '<button class="person" onclick="toggleAtt(\''+e(l.id)+'\',\''+e(s.id)+'\')"><span>'+studentFio(s)+'</span><span class="mark '+(v==='н'?'bad':v?'ok':'')+'">'+(v==='н'?'Не был':v?'Был':occurred?'Не отмечен':'—')+'</span></button>'}).join('')+'</div>'+
  '<button class="wide" onclick="allPresent(\''+e(l.id)+'\')">Отметить всех присутствующими</button>'+
  '<p class="muted hint">Нажмите на ученика, чтобы отметить отсутствие. Остальные неотмеченные станут «был».</p>';
}
/* Как при сохранении в полной версии: у кого отметки не было, тот присутствует. */
function fillPresent(l){roster(l).forEach(s=>{if(!l.attendance[s.id])l.attendance[s.id]='+'})}
function toggleAtt(lid,sid){
 const l=L(lid);if(!l)return;
 const next=l.attendance[sid]==='н'?'+':'н';
 fillPresent(l);l.attendance[sid]=next;
 save();render();
}
async function allPresent(lid){
 const l=L(lid);if(!l)return;
 if(Object.values(l.attendance).includes('н')&&!await uiConfirm('Сбросить отметки об отсутствии на этом уроке?'))return;
 roster(l).forEach(s=>l.attendance[s.id]='+');
 save();render();
}

/* ---------- оценки ---------- */
function gradeMax(l){return l.gradeMax!=null?l.gradeMax:((Object.values(l.grades||{}).find(g=>g&&g.max)||{}).max||'')}
function gradesTab(l){
 const ps=roster(l),grades=l.grades||{},notes=l.behaviorNotes||{},max=gradeMax(l);
 if(!ps.length)return '<p class="empty">В классе нет учеников.</p>';
 return '<div class="card"><label for="gm">Максимум баллов за работу (необязательно)</label><input id="gm" inputmode="decimal" placeholder="Напр. 20" value="'+(max===''?'':e(fmtPts(max)))+'" onchange="setGradeMax(\''+e(l.id)+'\',this.value)"></div>'+
  '<div class="list">'+ps.map(s=>{const g=grades[s.id];
   const extra=[g&&g.comment,notes[s.id]&&'Поведение: '+notes[s.id],l.attendance[s.id]==='н'&&'Не был на уроке'].filter(Boolean).join(' · ');
   return '<button class="person" onclick="gradeSheet(\''+e(l.id)+'\',\''+e(s.id)+'\')"><span>'+studentFio(s)+(extra?'<small>'+e(extra)+'</small>':'')+'</span><span class="mark '+(g?'grade':'')+'">'+(g&&gradeText(g)?e(gradeText(g)):icon('plus')+'')+'</span></button>'}).join('')+'</div>';
}
function setGradeMax(lid,raw){
 const l=L(lid);if(!l)return;
 const m=parsePts(raw);
 if(m){l.gradeMax=m;Object.values(l.grades).forEach(g=>{if(g.points!=null)g.max=m})}
 else{delete l.gradeMax;Object.values(l.grades).forEach(g=>delete g.max)}
 save();render();
}
function gradeSheet(lid,sid){
 const l=L(lid),s=P(sid);if(!l||!s)return;
 const g=l.grades[sid]||{},max=gradeMax(l);
 const scale=D.settings.gradeScale&&D.settings.gradeScale.length?D.settings.gradeScale:GRADE_OPTIONS_DEFAULT;
 const tpls=D.settings.gradeCommentTemplates||GRADE_COMMENT_TEMPLATES_DEFAULT;
 openModal(studentFioPlain(s),
  '<div class="chips">'+scale.map(v=>'<button type="button" class="chip'+(String(g.value||'')===v?' on':'')+'" data-v="'+e(v)+'" onclick="pickGrade(this)">'+e(v)+'</button>').join('')+'</div>'+
  '<div class="row"><div><label for="g-val">Оценка</label><input id="g-val" value="'+e(g.value||'')+'"></div>'+
  '<div><label for="g-pts">Баллы'+(max!==''?' из '+e(fmtPts(max)):'')+'</label><input id="g-pts" inputmode="decimal" value="'+(g.points!=null?e(fmtPts(g.points)):'')+'"></div></div>'+
  '<label for="g-com">Комментарий к оценке</label><input id="g-com" value="'+e(g.comment||'')+'">'+
  '<select aria-label="Шаблон комментария" onchange="if(this.value)document.getElementById(\'g-com\').value=this.value"><option value="">Вставить из шаблонов…</option>'+tpls.map(t=>'<option value="'+e(t)+'">'+e(t)+'</option>').join('')+'</select>'+
  '<label for="g-beh">Заметка о поведении</label><input id="g-beh" value="'+e(l.behaviorNotes&&l.behaviorNotes[sid]||'')+'" placeholder="Не влияет на оценку">'+
  '<button class="wide primary" onclick="saveGrade(\''+e(lid)+'\',\''+e(sid)+'\')">Готово</button>');
}
function pickGrade(btn){
 const input=$('g-val'),on=input.value===btn.dataset.v;
 input.value=on?'':btn.dataset.v;
 btn.parentElement.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',!on&&c===btn));
}
async function saveGrade(lid,sid){
 const l=L(lid);if(!l){closeModal();render();return}
 const v=val('g-val'),com=val('g-com'),pts=val('g-pts'),max=gradeMax(l),beh=val('g-beh');
 if(pts&&parsePts(pts)===null){uiAlert('Баллы — это число, например 7 или 7,5.');return}
 if(com&&!v&&!pts){uiAlert('Комментарий сохраняется вместе с оценкой или баллами.');return}
 if(max!==''&&parsePts(pts)>max&&!await uiConfirm('Баллов больше максимума. Сохранить всё равно?'))return;
 if(v||parsePts(pts)!==null)l.grades[sid]=buildGrade(v,com,pts,max);else delete l.grades[sid];
 l.behaviorNotes=l.behaviorNotes||{};
 if(beh)l.behaviorNotes[sid]=beh;else delete l.behaviorNotes[sid];
 save();closeModal();render();toast('Сохранено');
}

/* ---------- действия с уроком ---------- */
function lessonMenu(id){
 const l=L(id);if(!l)return;
 const c=realClass(l),club=c&&c.type==='club';
 openModal('Урок',
  '<label for="ed-date">Дата</label><input id="ed-date" type="date" value="'+e(l.date)+'">'+
  (club?'':'<label for="ed-num">№ урока</label><select id="ed-num" onchange="const t=timeFor(this.value);document.getElementById(\'ed-start\').value=t.start;document.getElementById(\'ed-end\').value=t.end">'+LESSON_TIMES.map(t=>'<option value="'+t.n+'"'+(+l.lessonNumber===t.n?' selected':'')+'>'+t.n+' ('+t.start+'–'+t.end+')</option>').join('')+'</select>')+
  '<div class="row"><div><label for="ed-start">Начало</label><input id="ed-start" type="time" value="'+e(l.startTime||'')+'"></div><div><label for="ed-end">Конец</label><input id="ed-end" type="time" value="'+e(l.endTime||'')+'"></div></div>'+
  '<button class="wide primary" onclick="moveLesson(\''+e(id)+'\')">Сохранить время</button>'+
  '<button class="wide" onclick="closeModal();go(\'full/lesson/'+e(id)+'\')">Полный режим: показ, печать, материалы</button>'+
  '<button class="wide" onclick="copyLesson(\''+e(id)+'\')">Копировать результаты</button>'+
  '<button class="wide" onclick="cancelToggle(\''+e(id)+'\')">'+(l.cancelled?'Урок всё же состоялся':'Урок отменён')+'</button>'+
  '<button class="wide danger" onclick="archiveLesson(\''+e(id)+'\')">В архив</button>');
}
function moveLesson(id){
 const l=L(id);if(!l)return;
 const date=val('ed-date'),num=$('ed-num')?+val('ed-num'):null;
 if(!date){uiAlert('Укажите дату.');return}
 if((date!==l.date||num!==(l.lessonNumber||null))&&!checkNotBlocked(date,num))return;
 l.date=date;l.lessonNumber=num;l.startTime=val('ed-start');l.endTime=val('ed-end');
 save();closeModal();render();toast('Сохранено');
}
function copyLesson(id){
 const l=L(id),c=realClass(l);
 const lines=['Урок: '+(l.topic||'(без темы)')+' — '+(c?c.name:'—')+', '+fmtDate(l.date)];
 D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key)).forEach(f=>{const v=richPlain(l.customFields[f.key]||'');if(v)lines.push(f.label+': '+v)});
 lines.push('','Результаты:');
 const graded=roster(l).filter(s=>l.grades[s.id]);
 graded.forEach(s=>{const g=l.grades[s.id];lines.push('- '+studentFioPlain(s)+': '+gradeText(g)+(g.comment?' — '+g.comment:''))});
 if(!graded.length)lines.push('(оценок пока нет)');
 if(!navigator.clipboard){uiAlert('Браузер не разрешает копирование.');return}
 navigator.clipboard.writeText(lines.join('\n')).then(()=>{closeModal();toast('Скопировано')},()=>uiAlert('Не удалось скопировать.'));
}
async function cancelToggle(id){
 const l=L(id);if(!l)return;
 if(!l.cancelled&&!await uiConfirm('Отметить урок как отменённый? Тема и план сохранятся, в статистику урок не войдёт.'))return;
 l.cancelled=!l.cancelled;save();closeModal();render();
}
async function archiveLesson(id){
 const l=L(id);if(!l)return;
 if(!await uiConfirm('Убрать урок в архив? 30 дней его можно восстановить в полной версии: «Работа → Архив уроков».'))return;
 l.archived=true;l.archivedAt=toISO(appNow());save();closeModal();go('day/'+l.date,true);
}

/* ---------- классы ---------- */
function classesScreen(){
 const section=(title,kind)=>{
  const list=sortedClasses(D.classes.filter(c=>c.type===kind));
  return list.length?'<h3>'+title+'</h3><div class="list">'+list.map(c=>'<a class="person" href="#class/'+e(c.id)+'"><span>'+e(c.name)+'<small>'+e(c.subject||'')+'</small></span><span class="muted">'+plural(peopleGroup(c.id).length,'ученик','ученика','учеников')+' ›</span></a>').join('')+'</div>':'';
 };
 return {title:'Классы',body:(section('Классы','class')+section('Кружки и секции','club')||'<p class="empty">Классов пока нет. Добавьте первый или перенесите данные с компьютера во вкладке «Ещё».</p>')+
  '<button class="wide primary" onclick="classForm()">'+icon('plus')+'Новый класс</button>'};
}
function classScreen(c){
 const ps=peopleGroup(c.id);
 const ls=groupLessons(c.id).sort((a,b)=>b.date.localeCompare(a.date)||byTime(b,a));
 const counted=ls.filter(l=>!l.cancelled);
 const grades=[];counted.forEach(l=>Object.values(inPeriod(l,l.grades)).forEach(g=>{const n=gradeNumericValue(g.value);if(n!==null)grades.push(n)}));
 const att=avgAttendance(counted);
 return {back:'classes',title:e(c.name),sub:e([c.subject,c.academicYear].filter(Boolean).join(' · ')),
  action:'<button class="small-btn" onclick="classForm(\''+e(c.id)+'\')">Изменить</button>',
  body:'<div class="stats">'+stat(ps.length,'учеников')+stat(round2(avg(grades)),'средняя')+stat(attendanceShort(att),'посещаемость')+'</div>'+
   '<button class="wide primary" onclick="newLesson(\''+toISO(appNow())+'\',0,\''+e(c.id)+'\')">'+icon('plus')+'Новый урок</button>'+
   '<button class="wide" onclick="go(\'full/class/'+e(c.id)+'\')">Полная страница класса: рассадка, таблицы, статистика</button>'+
   '<h3>Ученики</h3>'+(ps.length?'<div class="list">'+ps.map(studentRow).join('')+'</div>':'<p class="empty">Учеников пока нет.</p>')+
   '<button class="wide" onclick="studentForm(\'\',\''+e(c.id)+'\')">'+icon('plus')+'Добавить ученика</button>'+
   '<h3>Уроки</h3>'+(ls.length?ls.slice(0,30).map(l=>lessonCard(l,'<b>'+fmtDateShort(l.date)+'</b><span>'+e(l.startTime||'')+'</span>')).join('')+(ls.length>30?'<p class="muted hint">Показаны последние 30 из '+ls.length+'.</p>':''):'<p class="empty">Уроков пока нет.</p>')};
}
function stat(n,t){return '<div class="card"><b>'+n+'</b><span>'+t+'</span></div>'}
function classForm(id){
 const c=id?C(id):null,club=c&&c.type==='club';
 openModal(c?'Изменить класс':'Новый класс',
  (c?'':'<label for="c-type">Тип</label><select id="c-type" onchange="const k=this.value===\'club\';document.getElementById(\'c-class\').hidden=k;document.getElementById(\'c-club\').hidden=!k"><option value="class">Класс</option><option value="club">Кружок / секция</option></select>')+
  '<div id="c-class"'+(club?' hidden':'')+'><div class="row"><div><label for="c-num">Номер</label><input id="c-num" type="number" inputmode="numeric" min="1" max="11" value="'+e(c&&c.gradeNumber||'')+'"></div><div><label for="c-letter">Литера</label><input id="c-letter" value="'+e(c&&c.gradeLetter||'')+'"></div></div></div>'+
  '<div id="c-club"'+(club?'':' hidden')+'><label for="c-name">Название</label><input id="c-name" value="'+e(club?c.name:'')+'"></div>'+
  '<label for="c-subj">Предмет</label><input id="c-subj" value="'+e(c?c.subject||'':'География')+'">'+
  '<button class="wide primary" onclick="saveClass(\''+e(id||'')+'\')">Сохранить</button>');
}
function saveClass(id){
 const old=id?C(id):null,type=old?old.type:val('c-type');
 let name,gradeNumber=null,gradeLetter='';
 if(type==='club'){name=val('c-name');if(!name){uiAlert('Укажите название кружка.');return}}
 else{const num=val('c-num');if(!num){uiAlert('Укажите номер класса.');return}gradeNumber=+num;gradeLetter=val('c-letter');name=num+gradeLetter}
 const c=old||{id:uid(),type,parentClubId:null,academicYear:D.settings.academicYear,customFields:{}};
 Object.assign(c,{name,gradeNumber,gradeLetter,subject:val('c-subj')});
 if(!old)D.classes.push(c);
 save();closeModal();if(old)render();else go('class/'+c.id);
}

/* ---------- ученики ---------- */
function studentRow(s){
 return '<a class="person" href="#student/'+e(s.id)+'"><span>'+studentFio(s)+'<small>'+e(studentClassNames(s))+(s.homeschool?' · домашнее обучение':'')+(s.status==='archived'?' · архив':'')+'</small></span><span class="muted">›</span></a>';
}
let studentLimit=100;
function studentMore(){studentLimit+=100;document.getElementById('st').innerHTML=studentList()}
function studentSearch(v){studentQuery=v;studentLimit=100;clearTimeout(studentSearch.t);studentSearch.t=setTimeout(()=>{document.getElementById('st').innerHTML=studentList()},150)}
function studentList(){
 const q=studentQuery.toLowerCase();
 const list=modeStudents().filter(s=>(showArchivedStudents||s.status!=='archived')&&[s.lastName,s.firstName,s.middleName].join(' ').toLowerCase().includes(q))
  .sort((a,b)=>RU_COLLATOR.compare(a.lastName+a.firstName,b.lastName+b.firstName));
 return list.length?'<div class="list">'+list.slice(0,studentLimit).map(studentRow).join('')+'</div>'+(list.length>studentLimit?'<button class="wide" onclick="studentMore()">Показать ещё ('+(list.length-studentLimit)+')</button>':''):'<p class="empty">Ученики не найдены.</p>';
}
function studentsScreen(){
 return {title:'Ученики',body:'<input type="search" aria-label="Поиск по ФИО" placeholder="Поиск по ФИО" value="'+e(studentQuery)+'" oninput="studentSearch(this.value)">'+
  '<label class="check"><input type="checkbox" '+(showArchivedStudents?'checked':'')+' onchange="showArchivedStudents=this.checked;render()">Показывать архив</label>'+
  '<div id="st">'+studentList()+'</div><button class="wide primary" onclick="studentForm()">'+icon('plus')+'Новый ученик</button>'};
}
function studentScreen(s){
 const st=studentStats(s.id);
 const ls=activeLessons().filter(l=>(l.grades||{})[s.id]||(l.attendance||{})[s.id]==='н'||(l.behaviorNotes||{})[s.id]).sort((a,b)=>b.date.localeCompare(a.date));
 const fields=D.settings.fields.student.filter(f=>f.visible&&s.customFields[f.key]);
 return {back:'students',title:e(s.lastName+' '+s.firstName),sub:e(studentClassNames(s))+(s.status==='archived'?' · архив':''),
  action:'<button class="small-btn" onclick="studentForm(\''+e(s.id)+'\')">Изменить</button>',
  body:'<div class="stats">'+stat(round2(st.avgGrade),'средняя')+stat(st.attendancePct===null?'—':st.attendancePct+'%','посещаемость')+stat(st.absences,'пропусков')+'</div>'+
   (fields.length?'<div class="card">'+fields.map(f=>'<div class="field"><small>'+e(f.label)+'</small>'+(f.type==='longtext'?richTextView(s.customFields[f.key]):e(customFieldView(f,s.customFields[f.key])))+'</div>').join('')+'</div>':'')+
   '<h3>Оценки, пропуски, замечания</h3>'+(ls.length?'<div class="list">'+ls.slice(0,50).map(l=>{const g=l.grades[s.id],c=C(l.classId);
     const note=[g&&g.comment,(l.behaviorNotes||{})[s.id],l.attendance[s.id]==='н'&&'Не был'].filter(Boolean).join(' · ');
     return '<a class="person" href="#lesson/'+e(l.id)+'/grades"><span>'+fmtDate(l.date)+' · '+e(c?c.name:'—')+'<small>'+e(l.topic||'(без темы)')+(note?' — '+e(note):'')+'</small></span><span class="mark '+(g?'grade':'')+'">'+(g?e(gradeText(g)):'')+'</span></a>'}).join('')+'</div>':'<p class="empty">Пока ничего нет.</p>')+
   (s.tutor?'':'<button class="wide" onclick="openTransfer(\''+e(s.id)+'\')">Перевести в другой класс</button>')+
   '<button class="wide" onclick="go(\'full/student/'+e(s.id)+'\')">Полная карточка ученика</button>'+
   '<button class="wide" onclick="archiveToggle(\''+e(s.id)+'\')">'+(s.status==='archived'?'Вернуть из архива':'В архив')+'</button>'};
}
function studentForm(id,classId){
 const s=id?P(id):null,ids=s?s.classIds||[]:classId?[classId]:[];
 const fields=D.settings.fields.student.filter(f=>f.visible);
 openModal(s?'Изменить ученика':'Новый ученик',
  '<label for="s-last">Фамилия</label><input id="s-last" value="'+e(s?s.lastName:'')+'">'+
  '<label for="s-first">Имя</label><input id="s-first" value="'+e(s?s.firstName:'')+'">'+
  '<label for="s-mid">Отчество</label><input id="s-mid" value="'+e(s?s.middleName||'':'')+'">'+
  (D.classes.length?'<h3>Классы</h3>'+sortedClasses(D.classes).map(c=>'<label class="check"><input type="checkbox" class="s-class" value="'+e(c.id)+'"'+(ids.includes(c.id)?' checked':'')+'>'+e(c.name)+'</label>').join(''):'')+
  '<label class="check"><input type="checkbox" id="s-home"'+(s&&s.homeschool?' checked':'')+'>Домашнее / семейное обучение</label>'+
  fields.map(f=>fieldHtml('pf_'+f.key,f,s?s.customFields[f.key]:'')).join('')+
  '<button class="wide primary" onclick="saveStudent(\''+e(id||'')+'\')">Сохранить</button>');
}
async function saveStudent(id){
 const last=val('s-last'),first=val('s-first');
 if(!last||!first){uiAlert('Заполните фамилию и имя.');return}
 const old=id?P(id):null;
 const s=old||{id:uid(),status:'active',customFields:{}};
 if(old&&!await classEditAllowed(old,[...document.querySelectorAll('.s-class')].filter(x=>x.checked).map(x=>x.value)))return;
 Object.assign(s,{lastName:last,firstName:first,middleName:val('s-mid'),homeschool:$('s-home').checked,
  classIds:[...document.querySelectorAll('.s-class')].filter(x=>x.checked).map(x=>x.value)});
 D.settings.fields.student.filter(f=>f.visible).forEach(f=>{const v=readField(f);if(v!==undefined)s.customFields[f.key]=v});
 if(!old)D.students.push(s);
 save();closeModal();render();toast('Сохранено');
}
async function archiveToggle(id){
 const s=P(id);if(!s)return;
 if(s.status!=='archived'&&!await uiConfirm('Убрать ученика в архив? Оценки и посещаемость сохранятся.'))return;
 s.status=s.status==='archived'?'active':'archived';
 save();render();
}

/* ---------- перенос данных и настройки ---------- */
function moreScreen(){
 const last=D.settings.lastBackupAt;
 return {title:'Ещё',body:
  '<div class="seg mode" role="group" aria-label="Режим">'+[[false,'Учитель'],[true,'Репетитор']].map(m=>'<button class="'+(S.tutorMode===m[0]?'on':'')+'" aria-pressed="'+(S.tutorMode===m[0])+'" onclick="setMode('+m[0]+')">'+m[1]+'</button>').join('')+'</div>'+
  '<div class="tiles">'+sectionList().map(x=>'<a class="tile" href="#section/'+x[0]+'">'+icon(x[2])+'<b>'+x[1]+'</b><small>'+x[3]+'</small></a>').join('')+'</div>'+
  '<div class="card desk-only"><h2>Только на компьютере</h2><p class="muted">Эти функции доступны в полной версии сайта на десктопе:</p><ul><li>редактор ведомостей</li><li>импорт из Excel и CSV</li><li>создание уроков и материалов для библиотек</li><li>редактирование КТП</li></ul></div>'+
  '<div class="card"><h2>Перенос данных</h2><p class="muted">Пока данные хранятся только на этом устройстве. Чтобы перенести их с компьютера: там скачайте резервную копию, перешлите файл на телефон и загрузите здесь. Обратно — так же.</p>'+
   '<div class="notice">Загрузка копии заменяет всё, что есть на этом устройстве. Изменения с двух устройств не объединяются.</div>'+
   '<button class="wide primary" onclick="doBackup()">Скачать копию с телефона</button>'+
   '<button class="wide" onclick="document.getElementById(\'restore-input\').click()">Загрузить копию из файла</button>'+
   '<input id="restore-input" type="file" accept=".json,application/json" hidden onchange="doRestore(this)">'+
   '<p class="muted hint">'+(last?'Последняя копия: '+fmtDate(last):'Копия ещё не создавалась.')+'</p></div>'+
  '<div class="card"><h2>На главный экран</h2><p class="muted">iPhone: «Поделиться» → «На экран „Домой“». Android: меню браузера → «Добавить на главный экран». На iPhone у такого значка своё хранилище, отдельное от Safari: выберите что-то одно.</p></div>'+
  '<div class="card"><button class="wide" onclick="toggleTheme()">Сменить тему: светлая / тёмная</button><button class="wide" onclick="toggleSnow()">Снег: включить / выключить</button><button class="wide" onclick="toggleSound()">Звуки: включить / выключить</button><button class="wide" id="tour-again" onclick="startTour()">Показать, как пользоваться</button></div>'};
}
function setMode(tutor){
 if(S.tutorMode===tutor)return;
 S.tutorMode=tutor;D.settings.tutorMode=tutor;save();render();window.scrollTo(0,0);
}
function toggleTheme(){
 const dark=document.documentElement.classList.toggle('dark');
 D.settings.colorMode=dark?'dark':'light';
 try{localStorage.setItem('teacher-diary-theme',D.settings.colorMode)}catch(err){}
 save();
}

/* Шаги экскурсии на телефоне (движок — js/34-tour.js). view здесь — адрес после #. */
window.TOUR_MOBILE_STEPS=[
 {view:'day',title:'Добро пожаловать!',text:()=>'Я — '+tourGuideName()+', ваш помощник. За минуту покажу, где что находится. Листайте кнопками «Далее» и «Назад».'},
 {only:'school',view:'day',target:'.week',title:'Расписание дня',text:'Выберите день недели — ниже появятся уроки. Нажмите на свободный номер, чтобы добавить урок, или на урок, чтобы отметить посещаемость и оценки.'},
 {view:'day',target:'#tabs',title:'Нижняя панель',text:'Здесь главные разделы. В «Ещё» — всё остальное.'},
 {only:'school',view:'classes',target:'#tabs a[href="#classes"]',title:'Классы',text:'Добавьте классы и кружки — с них удобно начинать.'},
 {only:'school',view:'students',target:'#tabs a[href="#students"]',title:'Ученики',text:'Список учеников и их карточки с оценками и посещаемостью.'},
 {view:'more',target:'#view .tiles',title:'Остальные разделы',text:'Планирование, статистика, ведомости, материалы, настройки и личный кабинет.'},
 {view:'more',target:'#tour-again',title:'Рассказ можно повторить',text:'Кнопка «Показать, как пользоваться» в разделе «Ещё» запустит его снова. А здесь можно сразу выбрать, нужны ли вам звуки и падающий снег.'}
];

/* Сначала вход в аккаунт, потом данные. */
(async function(){
 cloudInitEarly();
 await authGate();
 start();
 if(loaded){cloudStart();tourAutoStart()}
 /* Экран загрузки лежит в m/index.html — убираем, когда страница нарисована (или показана ошибка). */
 clearTimeout(window.bootWatchdog);
 document.documentElement.dataset.ready='1';
 const screen=$('boot-screen');
 if(!screen)return;
 screen.classList.add('boot-hidden');
 setTimeout(()=>screen.remove(),300);
})();
