/* ===================== РЕЖИМ РЕПЕТИТОРА: УРОКИ ===================== */
/* Обёртки: в режиме репетитора вызываются свои окна, в школьном — прежние. */
const _school={
  quickCreateLesson:quickCreateLesson,openNewLesson:openNewLesson,renderLessonModal:renderLessonModal,
  cancelLesson:cancelLesson,restoreCancelledLesson:restoreCancelledLesson,openDuplicateLesson:openDuplicateLesson,
  openPlaceTemplateInSchedule:openPlaceTemplateInSchedule,copyLessonResultsText:copyLessonResultsText,
  openNewStudent:openNewStudent,openEditStudent:openEditStudent,openMassAdd:openMassAdd,openStudentPage:openStudentPage,
  openPrintStudentOptions:openPrintStudentOptions,settingsPage:settingsPage,workPage:workPage,openClass:openClass
};
quickCreateLesson=function(date,n){if(!S.tutorMode)return _school.quickCreateLesson(date,n);if(!checkNotBlocked(date,null))return;openNewLesson(null,{date})};
openNewLesson=function(presetId,opts){if(!S.tutorMode)return _school.openNewLesson(presetId);tutorLessonForm(presetId,opts||{})};
renderLessonModal=function(){
  if(!S.tutorMode||!S.lessonModal)return _school.renderLessonModal();
  let l=L(S.lessonModal.id);
  if(!l||!l.tutor)return _school.renderLessonModal();
  tutorRenderLesson(l);
};
cancelLesson=function(id){if(!S.tutorMode)return _school.cancelLesson(id);tutorCancelDialog(id)};
restoreCancelledLesson=function(id){
  if(!S.tutorMode)return _school.restoreCancelledLesson(id);
  let l=L(id);if(!l)return;l.cancelled=false;delete l.cancelCharged;delete l.cancelReason;save();renderModalOnly();render();
};
openDuplicateLesson=function(id){if(!S.tutorMode)return _school.openDuplicateLesson(id);tutorRepeatDialog(id)};
openClass=function(id){if(S.tutorMode&&P(id)){openStudentPage(id);return}return _school.openClass(id)};

/* ---- форма нового урока ---- */
function tutorStudentOptions(sel){let list=tutorStudentsList(),cur=sel&&P(sel);if(cur&&!list.some(s=>s.id===sel))list=list.concat(cur);return list.map(s=>'<option value="'+s.id+'"'+(s.id===sel?' selected':'')+'>'+e(studentFioPlain(s))+'</option>').join('')}
function tutorDurationChips(prefix){
  return '<div class="tu-chips" role="group" aria-label="Длительность">'+[45,60,90,120].map(m=>'<button type="button" class="tu-chip" data-dur="'+m+'" onclick="tutorSetDuration(\''+prefix+'\','+m+')">'+(m<60?m+' мин':m%60?Math.floor(m/60)+',5 ч':(m/60)+' ч')+'</button>').join('')+'</div>';
}
function tutorSetDuration(p,m){
  let st=document.getElementById(p+'-start'),en=document.getElementById(p+'-end');
  if(!st.value){uiAlert('Сначала укажите время начала.');return}
  en.value=addMinStr(st.value,m);tutorFormRefresh(p);
}
function tutorFormDuration(p){
  let a=timeToMin(document.getElementById(p+'-start').value),b=timeToMin(document.getElementById(p+'-end').value);
  return (a!==null&&b!==null&&b>a)?b-a:null;
}
function tutorStartChanged(p){
  let el=document.getElementById(p+'-start'),en=document.getElementById(p+'-end');
  let dur=+(el.dataset.dur||0)||tutorSettings().duration;
  if(el.value)en.value=addMinStr(el.value,dur);
  tutorFormRefresh(p);
}
function tutorFormRefresh(p){
  let dur=tutorFormDuration(p);
  let st=document.getElementById(p+'-start');if(st&&dur)st.dataset.dur=dur;
  document.querySelectorAll('.tu-chip[data-dur]').forEach(b=>b.classList.toggle('on',+b.dataset.dur===dur));
  let box=document.getElementById(p+'-conflict');if(!box)return;
  let d=document.getElementById(p+'-date').value,a=st.value,b=document.getElementById(p+'-end').value;
  let exc=(S.lessonModal&&S.lessonModal.draft)?S.lessonModal.draft.id:null;
  let c=d&&a?tutorConflicts(d,a,b,exc):[];
  let blk=d?findBlock(d,null):null;
  box.innerHTML=blk?'<div class="tu-warn">Этот день заблокирован: «'+e(blk.reason)+'».</div>':
    c.length?'<div class="tu-warn">Пересекается с уроком: '+c.map(l=>tutorShortName(P(l.classId))+' '+e(l.startTime)+'–'+e(l.endTime)).join(', ')+'</div>':
    (dur?'<div class="tu-ok">Длительность: '+fmtHours(dur)+'</div>':'');
  let sidEl=document.getElementById(p+'-student');
  let sid=sidEl?sidEl.value:(S.lessonModal&&S.lessonModal.draft?S.lessonModal.draft.classId:'');
  let si=d&&a?studentTimeFor(sid,d,a,b):null;
  if(si)box.innerHTML+='<div class="tu-ok">У ученика (<b>'+e(si.city)+'</b>, '+tzOffsetLabel(si.tz)+') это будет <b>'+studentTimeText(si,true)+'</b>'+(si.date!==d?', '+fmtDate(si.date):'')+'</div>';
}
function tutorFormStudentChanged(p){
  let s=P(document.getElementById(p+'-student').value);if(!s)return;
  let i=tInfo(s);
  let pr=document.getElementById(p+'-price');if(pr)pr.placeholder=i.price?String(i.price):'0';
  let st=document.getElementById(p+'-start');
  if(st&&i.duration){st.dataset.dur=i.duration;if(st.value)document.getElementById(p+'-end').value=addMinStr(st.value,+i.duration)}
  let dl=document.getElementById(p+'-topics');
  if(dl)dl.innerHTML=tutorNextTopics(s).map(t=>'<option value="'+e(t.title)+'">').join('');
  let hint=document.getElementById(p+'-topic-hint');
  if(hint){let n=tutorNextTopics(s)[0];hint.innerHTML=n?'Следующая тема программы: <a href="#" class="click" onclick="event.preventDefault();document.getElementById(\''+p+'-topic\').value=this.dataset.t" data-t="'+e(n.title)+'">'+e(n.title)+'</a>':''}
  tutorFormRefresh(p);
}
async function tutorLessonForm(presetId,o){
  let list=tutorStudentsList();
  if(!list.length){if(await uiConfirm('Сначала добавьте ученика. Открыть форму нового ученика?'))openNewStudent();return}
  let sid=presetId||o.studentId||(S.view==='student'&&S.studentId&&P(S.studentId)&&P(S.studentId).tutor?S.studentId:list[0].id);
  let s=P(sid),i=tInfo(s);
  let date=o.date||toISO(appNow());
  let start=o.start||'';
  if(!start){let slot=(i.slots||[]).find(x=>+x.day===dayIndexOfDate(date));start=slot?slot.start:'16:00'}
  let dur=+i.duration||tutorSettings().duration;
  setModalHtml('Новый урок',
    '<label>Ученик</label><select id="tl-student" onchange="tutorFormStudentChanged(\'tl\')">'+tutorStudentOptions(sid)+'</select>'+
    '<div class="tu-form-row">'+
      '<div><label>Дата</label><input id="tl-date" type="date" value="'+date+'" onchange="tutorFormRefresh(\'tl\')"></div>'+
      '<div><label>Начало</label><input id="tl-start" type="time" value="'+e(start)+'" data-dur="'+dur+'" onchange="tutorStartChanged(\'tl\')"></div>'+
      '<div><label>Окончание</label><input id="tl-end" type="time" value="'+e(addMinStr(start,dur))+'" onchange="tutorFormRefresh(\'tl\')"></div>'+
    '</div>'+tutorDurationChips('tl')+'<div id="tl-conflict"></div>'+
    '<label>Тема урока</label><input id="tl-topic" list="tl-topics" placeholder="Можно оставить пустой и заполнить позже"><datalist id="tl-topics"></datalist><div id="tl-topic-hint" class="small muted"></div>'+
    '<div class="tu-form-row">'+
      '<div><label>Стоимость, ₽</label><input id="tl-price" type="number" min="0" step="50" placeholder="'+(i.price||0)+'"><div class="small muted">Пусто — по цене ученика</div></div>'+
      '<div><label>Повторять</label><select id="tl-repeat"><option value="0">Только этот урок</option><option value="4">Каждую неделю, 4 недели</option><option value="8">Каждую неделю, 8 недель</option><option value="12">Каждую неделю, 12 недель</option></select></div>'+
    '</div>'+
    '<label>План урока</label><textarea id="tl-plan" class="autosize" placeholder="Что разобрать на уроке"></textarea>'+
    '<div class="toolbar" style="margin-top:16px"><button class="primary" onclick="tutorCreateLesson()">Создать урок</button><button onclick="closeModal()">Отмена</button></div>');
  tutorFormStudentChanged('tl');
  initAutosize();
}
async function tutorCreateLesson(){
  let sid=document.getElementById('tl-student').value,date=document.getElementById('tl-date').value;
  let start=document.getElementById('tl-start').value,end=document.getElementById('tl-end').value;
  if(!sid||!date||!start){uiAlert('Укажите ученика, дату и время начала.');return}
  if(!end||timeToMin(end)<=timeToMin(start))end=addMinStr(start,tutorSettings().duration);
  if(!checkNotBlocked(date,null))return;
  let c=tutorConflicts(date,start,end);
  if(c.length&&!await uiConfirm('В это время уже стоит урок ('+c.map(l=>studentFioPlain(P(l.classId))+' '+l.startTime).join(', ')+'). Всё равно создать?'))return;
  let s=P(sid),topic=document.getElementById('tl-topic').value.trim();
  let item=topic?tutorProgram(s).find(t=>t.title.trim().toLowerCase()===topic.toLowerCase()):null;
  let price=document.getElementById('tl-price').value;
  let plan=document.getElementById('tl-plan').value;
  let first=newTutorLesson({date,startTime:start,endTime:end,studentId:sid,topic,price,planTopicId:item?item.id:null,customFields:plan?{planText:plan}:{}});
  D.lessons.push(first);S._tuLastCreated=first.id;
  let rep=+document.getElementById('tl-repeat').value,made=0,skip=[];
  for(let k=1;k<=rep;k++){
    let d=addDays(date,7*k);
    if(findBlock(d,null)){skip.push(fmtDate(d)+' — '+findBlock(d,null).reason);continue}
    if(tutorConflicts(d,start,end).length){skip.push(fmtDate(d)+' — время занято');continue}
    D.lessons.push(newTutorLesson({date:d,startTime:start,endTime:end,studentId:sid,price}));made++;
  }
  save();closeModal();render();
  if(rep)uiAlert('Создан урок и ещё '+made+' повторов.'+(skip.length?'\nПропущено:\n'+skip.join('\n'):''));
  else openLessonModal(first.id);
}

/* ---- карточка урока ---- */
function tutorRenderLesson(l){
  let s=P(l.classId),edit=S.lessonModal.mode==='edit';
  let dur=lessonMinutes(l);
  let head='<div class="tu-lhead" style="--c:'+tutorColor(s)+'">'+
    '<div class="tu-lhead-main">'+tutorAvatar(s,44)+'<div style="min-width:0"><h2>'+(edit?'Редактирование урока':e(l.topic||'Урок без темы'))+'</h2>'+
    '<div class="muted small"><a href="#" class="click" onclick="event.preventDefault();closeModal();openStudentPage(\''+(s?s.id:'')+'\')">'+(s?e(studentFioPlain(s)):'—')+'</a> · '+TUTOR_DAY_FULL[dayIndexOfDate(l.date)]+', '+fmtDate(l.date)+' · '+e(l.startTime||'')+(l.endTime?'–'+e(l.endTime):'')+' ('+fmtHours(dur)+')'+(lessonStudentTime(l)?' · <span title="Время по часам ученика">у ученика '+e(studentTimeText(lessonStudentTime(l)))+'</span>':'')+'</div></div></div>'+
    '<button class="closebtn" onclick="closeModal()" aria-label="Закрыть">'+icon('close')+'</button></div>';
  document.getElementById('modal').innerHTML='<div class="modalbg" onclick="if(event.target===this)closeModal()"><div class="modal wide tu-lmodal">'+head+(edit?tutorLessonEditBody(l):tutorLessonViewBody(l))+'</div></div>';
  initAutosize();
  if(edit)tutorFormRefresh('le');
}
function tutorLessonViewBody(l){
  let s=P(l.classId),sid=l.classId,st=tutorLessonState(l),occurred=lessonHasOccurred(l);
  let att=(l.attendance||{})[sid],g=(l.grades||{})[sid];
  let hw=lessonField(l,'homework');
  let prevHw=l.hwCheck?TUTOR_HW_STATUS.find(x=>x[0]===l.hwCheck):null;
  let chips='<div class="tu-lchips">'+tutorStateBadge(l)+
    '<span class="badge">'+money(lessonPrice(l))+(l.price==null||l.price===''?' · по цене ученика':'')+'</span>'+
    (s?tutorBalanceBadge(s.id):'')+
    (l.flagTest?'<span class="badge red">'+icon('test')+'Проверочная</span>':'')+
    (l.cancelReason?'<span class="badge">Причина: '+e(l.cancelReason)+'</span>':'')+'</div>';
  let quick='';
  if(occurred&&!l.cancelled){
    quick='<div class="tu-quick">'+
      '<div class="tu-quick-item"><span class="tu-quick-label">Посещение</span><div class="tu-seg">'+
        '<button type="button" class="'+(att!=='н'?'on':'')+'" onclick="tutorSetAttendance(\''+l.id+'\',\'+\')">Был</button>'+
        '<button type="button" class="'+(att==='н'?'on bad':'')+'" onclick="tutorSetAttendance(\''+l.id+'\',\'н\')">Пропустил</button></div></div>'+
      '<div class="tu-quick-item"><span class="tu-quick-label">Оценка</span><div class="tu-seg">'+
        ((D.settings.gradeScale||GRADE_OPTIONS_DEFAULT).filter(v=>/^\d+$/.test(v)).slice(0,5).map(v=>'<button type="button" class="'+(g&&g.value===v?'on':'')+'" onclick="tutorSetGrade(\''+l.id+'\',\''+v+'\')">'+v+'</button>').join(''))+
        '</div></div>'+
      '<div class="tu-quick-item"><span class="tu-quick-label">Прошлое ДЗ</span><div class="tu-seg">'+
        TUTOR_HW_STATUS.map(x=>'<button type="button" class="'+(l.hwCheck===x[0]?'on'+(x[0]==='none'?' bad':''):'')+'" onclick="tutorSetHwCheck(\''+l.id+'\',\''+x[0]+'\')">'+x[1]+'</button>').join('')+
        '</div></div>'+
    '</div>';
  }
  let prep=section(fLabel('lesson','planText','План урока'),lessonField(l,'planText'))+section(fLabel('lesson','stages','Этапы'),lessonField(l,'stages'));
  let results=section(fLabel('lesson','doneWhat','Что успели'),lessonField(l,'doneWhat'))+
    section(fLabel('lesson','notDone','Что не успели'),lessonField(l,'notDone'))+
    section(fLabel('lesson','workedWell','Что сработало лучше'),lessonField(l,'workedWell'))+
    section(fLabel('lesson','difficult','Что было сложным'),lessonField(l,'difficult'))+
    section(fLabel('lesson','notes','Заметки'),lessonField(l,'notes'))+extraLessonFieldsView(l);
  let gradeHtml=g&&(g.value||g.comment||g.points!=null)?'<div class="tu-grade"><span class="tu-grade-val">'+e(gradeText(g)||'—')+'</span>'+(g.comment?'<span class="muted">'+e(g.comment)+'</span>':'')+'</div>':'';
  let mats=(l.materialIds||[]).length?lessonMaterialsView(l):'';
  let blocks=
    (prep?'<section class="tu-lsec"><h3>Подготовка</h3>'+prep+'</section>':'')+
    '<section class="tu-lsec"><h3>Домашнее задание</h3>'+(hw?'<div class="val">'+richTextView(hw)+'</div>':'<div class="muted small">Не задано.</div>')+(prevHw?'<div class="small" style="margin-top:6px">Проверка прошлого ДЗ: <b>'+prevHw[1]+'</b></div>':'')+'</section>'+
    (gradeHtml?'<section class="tu-lsec"><h3>Оценка</h3>'+gradeHtml+'</section>':'')+
    (results?'<section class="tu-lsec"><h3>Итоги урока</h3>'+results+'</section>':'')+
    (mats?'<section class="tu-lsec"><h3>Материалы</h3>'+mats+'</section>':'');
  let empty=!prep&&!hw&&!results&&!gradeHtml&&!mats;
  return chips+quick+
    (l.announcementText?'<div class="notice">'+icon('megaphone')+''+richTextView(l.announcementText)+'</div>':'')+
    '<div class="tu-lsecs">'+blocks+'</div>'+
    (empty?'<div class="muted small" style="margin:6px 0 0">Заполните план, домашнее задание и итоги — кнопка «Редактировать».</div>':'')+
    '<div class="toolbar tu-lactions">'+
      editTextBtn('startEditLesson()','Редактировать','primary')+
      textIconBtn('play','startLessonPresent(\''+l.id+'\')','Начать урок')+
      textIconBtn('repeat','openDuplicateLesson(\''+l.id+'\')','Повторить / перенести')+
      textIconBtn('copy','copyLessonResultsText(\''+l.id+'\')','Текст для родителей')+
      (l.cancelled?'<button onclick="restoreCancelledLesson(\''+l.id+'\')">'+icon('undo')+'Урок состоялся</button>':textIconBtn('ban','cancelLesson(\''+l.id+'\')','Отменить урок'))+
      '<button class="danger" onclick="archiveLessonConfirm(\''+l.id+'\')">Удалить</button>'+
    '</div>';
}
function tutorSetAttendance(id,v){let l=L(id);l.attendance=l.attendance||{};l.attendance[l.classId]=v;save();renderModalOnly();render()}
function tutorSetGrade(id,v){
  let l=L(id);l.grades=l.grades||{};let g=l.grades[l.classId];
  if(g&&g.value===v){delete l.grades[l.classId]}else l.grades[l.classId]=Object.assign({comment:''},g||{},{value:v});
  save();renderModalOnly();render();
}
function tutorSetHwCheck(id,v){let l=L(id);l.hwCheck=l.hwCheck===v?null:v;save();renderModalOnly()}

/* ---- редактирование ---- */
function tutorLessonEditBody(l){
  let d=S.lessonModal.draft,sid=d.classId,g=(d.grades||{})[sid]||{},att=(d.attendance||{})[sid];
  let occurred=lessonHasOccurred(d);
  let lf=D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key));
  let first=['planText','stages','homework'],rest=lf.filter(f=>!first.includes(f.key));
  let fld=f=>'<label>'+e(f.label)+'</label>'+customFieldInput('lf_'+f.key,f,d.customFields[f.key]);
  return '<div class="tu-form-grid">'+
    '<div><label>Ученик</label><select id="le-student">'+tutorStudentOptions(sid)+'</select></div>'+
    '<div><label>Дата</label><input id="le-date" type="date" value="'+e(d.date)+'" onchange="tutorFormRefresh(\'le\')"></div>'+
    '<div><label>Начало</label><input id="le-start" type="time" value="'+e(d.startTime||'')+'" data-dur="'+lessonMinutes(d)+'" onchange="tutorStartChanged(\'le\')"></div>'+
    '<div><label>Окончание</label><input id="le-end" type="time" value="'+e(d.endTime||'')+'" onchange="tutorFormRefresh(\'le\')"></div>'+
    '</div>'+tutorDurationChips('le')+'<div id="le-conflict"></div>'+
    '<div class="tu-form-row"><div style="flex:2"><label>Тема урока</label><input id="le-topic" value="'+e(d.topic||'')+'"></div>'+
    '<div><label>Стоимость, ₽</label><input id="le-price" type="number" min="0" step="50" value="'+(d.price==null?'':e(d.price))+'" placeholder="'+e(lessonPrice(Object.assign({},d,{price:null})))+'"></div></div>'+
    '<label style="display:flex;align-items:center;gap:8px;margin-top:12px;color:var(--color-text-primary)"><input type="checkbox" id="le-test" '+(d.flagTest?'checked':'')+' style="width:auto">'+icon('test')+'Проверочная / пробник</label>'+
    (D.lessonTemplates.length?'<label>Подставить из библиотеки уроков</label><select onchange="if(this.value){syncDraftFromForm();applyTemplateToDraft(this.value)};this.value=\'\'"><option value="">— выбрать —</option>'+D.lessonTemplates.map(t=>'<option value="'+t.id+'">'+e(t.name)+'</option>').join('')+'</select>':'')+
    lf.filter(f=>first.includes(f.key)).map(fld).join('')+
    '<h3 class="tu-subhead">Результат урока</h3>'+
    '<div class="tu-form-row">'+
      '<div><label>Посещение</label><select id="le-att"><option value="">'+(occurred?'Был на уроке':'— урок ещё не прошёл —')+'</option><option value="н"'+(att==='н'?' selected':'')+'>Пропустил</option></select></div>'+
      '<div><label>Проверка прошлого ДЗ</label><select id="le-hw"><option value="">—</option>'+TUTOR_HW_STATUS.map(x=>'<option value="'+x[0]+'"'+(d.hwCheck===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></div>'+
    '</div>'+
    '<div class="tu-form-row"><div style="flex:0 0 110px"><label>Оценка</label>'+gradeInputHtml('le-grade',g.value,'style="width:100%"')+'</div>'+
      '<div style="flex:0 0 140px"><label>Баллы</label><input id="le-points" inputmode="decimal" value="'+(g.points!=null?e(fmtPts(g.points)):'')+'" placeholder="напр. 18/20"></div>'+
      '<div style="flex:1"><label>Комментарий к оценке</label>'+commentInputHtml('le-gcomment',g.comment)+'</div></div>'+
    rest.map(fld).join('')+
    '<h3 class="tu-subhead">Материалы</h3>'+lessonMaterialsEdit(d)+
    '<div class="toolbar" style="margin-top:18px"><button class="primary" onclick="saveLessonEdit()">Сохранить</button><button onclick="cancelEditLesson()">Отмена</button></div>';
}
function tutorReadDraft(d){
  let el;
  if(el=document.getElementById('le-student'))d.classId=el.value;
  if(el=document.getElementById('le-date'))d.date=el.value;
  if(el=document.getElementById('le-start'))d.startTime=el.value;
  if(el=document.getElementById('le-end'))d.endTime=el.value;
  if(el=document.getElementById('le-topic'))d.topic=el.value.trim();
  if(el=document.getElementById('le-price'))d.price=el.value===''?null:+el.value;
  if(el=document.getElementById('le-test'))d.flagTest=el.checked;
  if(el=document.getElementById('le-hw'))d.hwCheck=el.value||null;
  D.settings.fields.lesson.filter(f=>f.visible).forEach(f=>{let x=document.getElementById('lf_'+f.key);if(x)d.customFields[f.key]=readFieldValue(f,x)});
  let sid=d.classId;
  d.attendance={};d.grades={};
  if(el=document.getElementById('le-att')){if(el.value==='н')d.attendance[sid]='н';else if(lessonHasOccurred(d))d.attendance[sid]='+'}
  let gv=(document.getElementById('le-grade')||{}).value||'',gc=(document.getElementById('le-gcomment')||{}).value||'';
  let pr=(document.getElementById('le-points')||{}).value||'',pts=null,max=null;
  if(pr.trim()){let p=pr.split('/');pts=parsePts(p[0]);max=p[1]?parsePts(p[1]):null}
  gv=gv.trim();gc=gc.trim();
  if(gv||pts!==null||gc){let g={value:gv,comment:gc};if(pts!==null){g.points=pts;if(max)g.max=max}d.grades[sid]=g}
  let s=P(sid);
  if(s&&d.topic){let it=tutorProgram(s).find(t=>t.title.trim().toLowerCase()===d.topic.toLowerCase());if(it)d.planTopicId=it.id}
}
const _syncDraftFromForm=syncDraftFromForm;
syncDraftFromForm=function(){
  let d=S.lessonModal&&S.lessonModal.draft;
  if(S.tutorMode&&d&&d.tutor){tutorReadDraft(d);return}
  _syncDraftFromForm();
};
const _saveLessonEdit=saveLessonEdit;
saveLessonEdit=async function(){
  let d=S.lessonModal&&S.lessonModal.draft;
  if(!(S.tutorMode&&d&&d.tutor))return _saveLessonEdit();
  let blocked=lessonEditBlocked(d);
  if(blocked&&(blocked===true||await blocked))return;
  tutorReadDraft(d);
  if(!d.date||!d.startTime){uiAlert('Укажите дату и время начала.');return}
  if(!d.endTime||timeToMin(d.endTime)<=timeToMin(d.startTime))d.endTime=addMinStr(d.startTime,tutorSettings().duration);
  let orig=L(d.id);
  if((d.date!==orig.date)&&!checkNotBlocked(d.date,null))return;
  let c=tutorConflicts(d.date,d.startTime,d.endTime,d.id);
  if(c.length&&(d.date!==orig.date||d.startTime!==orig.startTime||d.endTime!==orig.endTime)&&!await uiConfirm('В это время уже стоит другой урок. Сохранить всё равно?'))return;
  let i=D.lessons.findIndex(x=>x.id===d.id);D.lessons[i]=d;
  save();S.lessonModal.mode='view';S.lessonModal.draft=null;renderModalOnly();render();
};

/* ---- отмена ---- */
function tutorCancelDialog(id){
  let l=L(id);
  setModalHtml('Отменить урок',
    '<div class="notice">'+e(studentFioPlain(P(l.classId)))+' · '+fmtDate(l.date)+' '+e(l.startTime||'')+'</div>'+
    '<label>Причина</label><input id="tc-reason" list="tc-reasons" placeholder="Болезнь, перенос…"><datalist id="tc-reasons"><option value="Болезнь"><option value="Перенос по просьбе ученика"><option value="Перенос по моей инициативе"><option value="Каникулы / отъезд"></datalist>'+
    '<label class="tu-check"><input type="checkbox" id="tc-charge"> Поздняя отмена — урок оплачивается ('+money(lessonPrice(l))+')</label>'+
    '<div class="muted small">Отменённый урок остаётся в расписании серым. Если урок переносится — лучше открыть «Повторить / перенести».</div>'+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="tutorConfirmCancel(\''+id+'\')">Отменить урок</button><button onclick="openLessonModal(\''+id+'\')">Назад</button></div>');
}
function tutorConfirmCancel(id){
  let l=L(id);l.cancelled=true;l.cancelCharged=document.getElementById('tc-charge').checked;
  l.cancelReason=document.getElementById('tc-reason').value.trim();
  save();openLessonModal(id);render();
}

/* ---- повтор / перенос ---- */
function tutorRepeatDialog(id){
  let l=L(id);
  setModalHtml('Повторить или перенести урок',
    '<div class="notice">'+e(studentFioPlain(P(l.classId)))+' · '+fmtDate(l.date)+' '+e(l.startTime||'')+'–'+e(l.endTime||'')+'</div>'+
    '<div class="tu-form-row"><div><label>Новая дата</label><input id="tr-date" type="date" value="'+addDays(l.date,7)+'"></div>'+
    '<div><label>Начало</label><input id="tr-start" type="time" value="'+e(l.startTime||'')+'"></div>'+
    '<div><label>Окончание</label><input id="tr-end" type="time" value="'+e(l.endTime||'')+'"></div></div>'+
    '<label class="tu-check"><input type="checkbox" id="tr-plan" checked> Скопировать план и материалы</label>'+
    '<div class="toolbar" style="margin-top:14px">'+
      '<button class="primary" onclick="tutorDoRepeat(\''+id+'\',false)">Создать копию</button>'+
      '<button onclick="tutorDoRepeat(\''+id+'\',true)">Перенести этот урок</button>'+
      '<button onclick="openLessonModal(\''+id+'\')">Назад</button></div>'+
    '<div class="muted small" style="margin-top:8px">«Перенести» меняет дату и время у этого урока. «Создать копию» — новый урок с той же темой.</div>');
}
async function tutorDoRepeat(id,move){
  let l=L(id),date=document.getElementById('tr-date').value,start=document.getElementById('tr-start').value,end=document.getElementById('tr-end').value;
  if(!date||!start){uiAlert('Укажите дату и время.');return}
  if(!end||timeToMin(end)<=timeToMin(start))end=addMinStr(start,lessonMinutes(l));
  if(!checkNotBlocked(date,null))return;
  let c=tutorConflicts(date,start,end,move?id:null);
  if(c.length&&!await uiConfirm('В это время уже стоит урок. Продолжить?'))return;
  if(move){l.date=date;l.startTime=start;l.endTime=end;l.attendance={};save();openLessonModal(id);render();return}
  let copyPlan=document.getElementById('tr-plan').checked;
  let nl=newTutorLesson({date,startTime:start,endTime:end,studentId:l.classId,topic:l.topic,price:l.price,planTopicId:l.planTopicId,
    customFields:copyPlan?{planText:lessonField(l,'planText'),stages:lessonField(l,'stages')}:{}});
  if(copyPlan)nl.materialIds=[...(l.materialIds||[])];
  D.lessons.push(nl);save();openLessonModal(nl.id);render();
}

/* ---- текст для родителей ---- */
copyLessonResultsText=function(id){
  let l=L(id);
  if(!S.tutorMode||!l||!l.tutor)return _school.copyLessonResultsText(id);
  let s=P(l.classId),g=(l.grades||{})[l.classId],lines=[];
  let sti=lessonStudentTime(l);
  lines.push('Урок '+fmtDate(sti?sti.date:l.date)+(l.startTime?' в '+(sti?sti.time+' по вашему времени':l.startTime):'')+(s?' — '+s.firstName:''));
  if(l.cancelled)lines.push('Урок отменён'+(l.cancelReason?': '+l.cancelReason:'')+'.');
  if((l.attendance||{})[l.classId]==='н')lines.push('Ученик пропустил урок.');
  if(l.topic)lines.push('Тема: '+l.topic);
  let strip=x=>String(x||'').replace(/<[^>]+>/g,' ').replace(/\s+\n/g,'\n').trim();
  if(lessonField(l,'doneWhat'))lines.push('Что разобрали: '+strip(lessonField(l,'doneWhat')));
  if(l.hwCheck)lines.push('Домашнее задание с прошлого урока: '+TUTOR_HW_STATUS.find(x=>x[0]===l.hwCheck)[1].toLowerCase()+'.');
  if(g&&(g.value||g.points!=null))lines.push('Оценка: '+gradeText(g)+(g.comment?' — '+g.comment:''));
  else if(g&&g.comment)lines.push('Комментарий: '+g.comment);
  if(lessonField(l,'homework'))lines.push('Домашнее задание: '+strip(lessonField(l,'homework')));
  let n=tutorUpcoming(l.classId).find(x=>x.id!==l.id&&x.date>=l.date);
  if(n){let ni=lessonStudentTime(n),nd=ni?ni.date:n.date;lines.push('Следующий урок: '+TUTOR_DAY_FULL[dayIndexOfDate(nd)].toLowerCase()+', '+fmtDate(nd)+' в '+(ni?ni.time+' по вашему времени':n.startTime)+'.')}
  copyTextToClipboard(lines.join('\n'));
};

/* ---- библиотека уроков: поставить ученику ---- */
openPlaceTemplateInSchedule=function(tid){
  if(!S.tutorMode)return _school.openPlaceTemplateInSchedule(tid);
  let t=D.lessonTemplates.find(x=>x.id===tid);if(!t)return;
  if(!tutorStudentsList().length){uiAlert('Сначала добавьте ученика.');return}
  tutorLessonForm(null,{});
  document.querySelector('#modal h2').textContent='Урок из библиотеки: '+t.name;
  document.getElementById('tl-topic').value=t.topic||'';
  document.getElementById('tl-plan').value=(t.fields&&t.fields.planText)||'';
  document.querySelector('#modal .toolbar .primary').setAttribute('onclick','tutorCreateLesson();tutorApplyTemplateToLast(\''+tid+'\')');
  initAutosize();
};
function tutorApplyTemplateToLast(tid){
  let t=D.lessonTemplates.find(x=>x.id===tid);if(!t)return;
  let l=L(S._tuLastCreated);if(!l)return;
  Object.keys(t.fields||{}).forEach(k=>{if(!l.customFields[k])l.customFields[k]=t.fields[k]});save();
  if(S.lessonModal)renderModalOnly();
}
