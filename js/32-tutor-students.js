/* ===================== РЕЖИМ РЕПЕТИТОРА: УЧЕНИКИ И ОПЛАТЫ ===================== */
openNewStudent=function(classId){if(!S.tutorMode)return _school.openNewStudent(classId);tutorStudentForm(null)};
openEditStudent=function(id){let s=P(id);if(!S.tutorMode||!s||!s.tutor)return _school.openEditStudent(id);tutorStudentForm(id)};
openMassAdd=function(cid){if(!S.tutorMode)return _school.openMassAdd(cid);tutorStudentForm(null)};
openPrintStudentOptions=function(id){if(!S.tutorMode)return _school.openPrintStudentOptions(id);S.tuReport=Object.assign(S.tuReport||{},{studentId:id});goto('reports')};

/* ---- список ---- */
function tutorStudentsPage(){
  let q=(S.q||'').toLowerCase().trim();
  let all=D.students.filter(s=>s.tutor&&(S.showArchived||s.status!=='archived'));
  let list=all.filter(s=>!q||(studentFioPlain(s)+' '+tutorStudentSubline(s)).toLowerCase().includes(q))
    .sort((a,b)=>(a.status==='archived')-(b.status==='archived')||(a.lastName+a.firstName).localeCompare(b.lastName+b.firstName,'ru'));
  let active=tutorStudentsList();
  let weekly=active.reduce((a,s)=>a+(tInfo(s).slots||[]).length,0);
  let debts=active.filter(s=>tutorBalance(s.id)<-0.5);
  let archivedCount=D.students.filter(s=>s.tutor&&s.status==='archived').length;
  return '<div class="top"><div><h1>Ученики</h1><div class="muted">'+active.length+' активных'+(weekly?' · '+tutorPluralLessons(weekly)+' в неделю по постоянному расписанию':'')+(debts.length?' · <span style="color:var(--color-bad)">должников: '+debts.length+'</span>':'')+'</div></div>'+
    '<div class="toolbar"><button type="button" onclick="openStudentImport()">'+icon('upload')+'Импорт из файла</button><button type="button" onclick="exportTables()">'+icon('download')+'Выгрузить в Excel</button>'+addBtn('openNewStudent()','Новый ученик','primary')+'</div></div>'+
    '<div class="tu-filterbar"><input type="search" placeholder="Поиск по имени, предмету, цели" value="'+e(S.q||'')+'" oninput="tutorSearchInput(this.value)">'+
    (archivedCount?'<label class="tu-check" style="margin:0"><input type="checkbox" '+(S.showArchived?'checked':'')+' onchange="S.showArchived=this.checked;render()"> Показать архив ('+archivedCount+')</label>':'')+'</div>'+
    '<div id="tu-sgrid">'+tutorStudentGrid(list)+'</div>';
}
let _tuSearchTimer=0;
function tutorSearchInput(v){S.q=v;S.tuGridLimit=TUTOR_GRID_PAGE;clearTimeout(_tuSearchTimer);_tuSearchTimer=setTimeout(tutorRenderStudentGrid,150)}
function tutorRenderStudentGrid(){
  let q=(S.q||'').toLowerCase().trim();
  let list=D.students.filter(s=>s.tutor&&(S.showArchived||s.status!=='archived')&&(!q||(studentFioPlain(s)+' '+tutorStudentSubline(s)).toLowerCase().includes(q)))
    .sort((a,b)=>(a.status==='archived')-(b.status==='archived')||(a.lastName+a.firstName).localeCompare(b.lastName+b.firstName,'ru'));
  document.getElementById('tu-sgrid').innerHTML=tutorStudentGrid(list);
}
function tutorSlotsText(s){
  let sl=(tInfo(s).slots||[]).slice().sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start));
  return sl.map(x=>TUTOR_DAY_SHORT[x.day]+' '+x.start).join(', ');
}
const TUTOR_GRID_PAGE=60;
function tutorGridMore(all){S.tuGridLimit=all?1e9:(S.tuGridLimit||TUTOR_GRID_PAGE)+TUTOR_GRID_PAGE;tutorRenderStudentGrid()}
function tutorStudentGrid(list){
  if(!list.length)return '<div class="card tu-empty"><div class="tu-empty-ic">'+icon('students')+'</div><h2>'+(S.q?'Никого не нашлось':'Учеников пока нет')+'</h2><p class="muted">'+(S.q?'Попробуйте другой запрос.':'Добавьте ученика: предмет, цель, стоимость и постоянное время занятий. Уроки потом создаются в один клик.')+'</p>'+(S.q?'':addBtn('openNewStudent()','Добавить ученика','primary'))+'</div>';
  let total=list.length,limit=S.tuGridLimit||TUTOR_GRID_PAGE;list=list.slice(0,limit);
  return '<div class="tu-sgrid">'+list.map(s=>{
    let i=tInfo(s),n=tutorNextLesson(s.id),st=tutorStudentStats(s.id);
    let slots=tutorSlotsText(s);
    return '<div class="tu-scard'+(s.status==='archived'?' is-archived':'')+'" style="--c:'+tutorColor(s)+'" role="button" tabindex="0" onclick="openStudentPage(\''+s.id+'\')" onkeydown="activateOnKey(event)">'+
      '<div class="tu-scard-head">'+tutorAvatar(s)+'<div style="min-width:0;flex:1"><div class="tu-scard-name">'+studentFio(s)+'</div><div class="muted small tu-ellipsis">'+e(tutorStudentSubline(s)||'Предмет не указан')+'</div></div>'+
      '<button type="button" class="ibtn" data-ic="edit" onclick="event.stopPropagation();openEditStudent(\''+s.id+'\')" title="Изменить" aria-label="Изменить">'+icon('edit')+'</button></div>'+
      '<div class="tu-scard-rows">'+
        '<div><span>Следующий урок</span><b>'+(n?fmtDateWeekday(n.date)+', '+e(n.startTime):'<span class="muted">не назначен</span>')+'</b></div>'+
        '<div><span>Расписание</span><b>'+(slots?e(slots):'<span class="muted">не задано</span>')+'</b></div>'+
        '<div><span>Стоимость</span><b>'+(i.price?money(i.price)+' / '+(i.duration||tutorSettings().duration)+' мин':'<span class="muted">не указана</span>')+'</b></div>'+
      '</div>'+
      '<div class="tu-scard-foot">'+tutorBalanceBadge(s.id)+'<span class="muted small">'+tutorPluralLessons(st.held)+(st.avgGrade!==null?' · ср. '+round2(st.avgGrade):'')+'</span>'+(s.status==='archived'?'<span class="badge">Архив</span>':'')+'</div>'+
    '</div>';
  }).join('')+'</div>'+(total>list.length?'<div class="toolbar" style="margin-top:12px;align-items:center"><span class="muted small">Показано '+list.length+' из '+total+'</span><button onclick="tutorGridMore()">Показать ещё '+Math.min(TUTOR_GRID_PAGE,total-list.length)+'</button><button onclick="tutorGridMore(true)">Показать всех</button></div>':'');
}

/* ---- страница ученика ---- */
function tutorStudentPage(){
  let s=P(S.studentId);
  if(!s||!s.tutor)return '<div class="card empty">Ученик не найден. <a href="#" class="click" onclick="event.preventDefault();goto(\'students\')">К списку учеников</a></div>';
  let i=tInfo(s),st=tutorStudentStats(s.id),bal=tutorBalance(s.id);
  let up=tutorUpcoming(s.id,5);
  let hist=tutorLessonsSorted(s.id,'desc').filter(l=>lessonHasOccurred(l)||l.cancelled);
  let nowTxt=studentNowText(s);
  let chips=[i.subject,i.level,i.goal,tutorFormatLabel(i.format)].filter(Boolean).map(x=>'<span class="tu-tag">'+e(x)+'</span>').join('')+(studentTzOf(s)?'<span class="tu-tag" title="Часовой пояс ученика">'+e(tzCity(studentTzOf(s)))+(nowTxt?' · сейчас '+e(nowTxt):'')+'</span>':'');
  let header='<div class="tu-shead" style="--c:'+tutorColor(s)+'">'+
    textIconBtn('arrowLeft','goto(\'students\')','Все ученики','btn-back')+
    '<div class="tu-shead-row">'+tutorAvatar(s,64)+'<div style="flex:1;min-width:220px"><h1>'+studentFio(s)+(s.status==='archived'?' <span class="badge">Архив</span>':'')+'</h1><div class="tu-tags">'+(chips||'<span class="muted small">Предмет и цель не указаны</span>')+'</div></div>'+
    '<div class="toolbar">'+addBtn('openNewLesson(\''+s.id+'\')','Урок','primary')+textIconBtn('finance','openTutorPayment(\''+s.id+'\')','Оплата')+textIconBtn('reports','openPrintStudentOptions(\''+s.id+'\')','Отчёт')+editTextBtn('openEditStudent(\''+s.id+'\')','Изменить')+'</div></div></div>';
  let kpis='<div class="tu-kpis tu-kpis-row">'+
    tutorKpi(st.held,'уроков проведено',fmtHours(st.minutes))+
    tutorKpi(st.avgGrade===null?'—':round2(st.avgGrade),'средняя оценка',st.gradesCount?st.gradesCount+' оценок':'')+
    tutorKpi(st.attendancePct===null?'—':st.attendancePct+'%','посещаемость',st.missed?'пропусков: '+st.missed:'без пропусков')+
    tutorKpi(Math.abs(bal)<1?'0 ₽':money(Math.abs(bal)),bal<-0.5?'долг':bal>0.5?'предоплата':'баланс',(i.price?money(i.price)+' за урок':''),null,bal<-0.5?'bad':bal>0.5?'ok':'')+
  '</div>';
  let upcoming='<div class="card"><div class="tu-card-head"><h2>Ближайшие уроки</h2>'+addBtn('openNewLesson(\''+s.id+'\')','Назначить')+'</div>'+
    (up.length?'<div class="tu-list">'+up.map(l=>tutorLessonRow(l,true)).join('')+'</div>':'<div class="muted small">Уроков не назначено.'+((i.slots||[]).length?' Можно заполнить неделю по постоянному расписанию на главной.':'')+'</div>')+'</div>';
  let history='<div class="card"><div class="tu-card-head"><h2>История уроков</h2><span class="muted small">'+hist.length+'</span></div>'+
    (hist.length?'<div class="tu-table-wrap"><table class="table tu-table"><thead><tr><th>Дата</th><th>Тема</th><th>ДЗ</th><th>Оценка</th><th>Статус</th><th style="text-align:right">Сумма</th></tr></thead><tbody>'+
      hist.slice(0,S.tuHistAll?9999:15).map(l=>{let g=(l.grades||{})[s.id];let hw=lessonField(l,'homework');
        return '<tr class="click'+(l.cancelled?' is-cancelled':'')+'" onclick="openLessonModal(\''+l.id+'\')"><td class="nowrap">'+fmtDateWeekday(l.date)+'<div class="muted small">'+e(l.startTime||'')+'</div></td><td>'+(l.topic?e(l.topic):'<span class="muted">без темы</span>')+'</td>'+
        '<td class="tu-cell-clip">'+(hw?e(String(hw).replace(/<[^>]+>/g,' ').slice(0,80)):'<span class="muted">—</span>')+'</td><td>'+(g?'<b>'+e(gradeText(g)||'—')+'</b>':'<span class="muted">—</span>')+'</td><td>'+tutorStateBadge(l)+'</td><td class="nowrap" style="text-align:right">'+(tutorLessonCharged(l)?money(lessonPrice(l)):'<span class="muted">—</span>')+'</td></tr>'}).join('')+
      '</tbody></table></div>'+(hist.length>15&&!S.tuHistAll?'<div class="toolbar" style="margin-top:8px"><button onclick="S.tuHistAll=true;render()">Показать все ('+hist.length+')</button></div>':''):'<div class="muted small">Проведённых уроков пока нет.</div>')+'</div>';
  let trend=[];tutorLessonsSorted(s.id,'asc').filter(tutorLessonHeld).forEach(l=>{let g=(l.grades||{})[s.id];let n=g?gradeNumericValue(g.value):null;if(n!==null)trend.push({y:n,label:fmtDateShort(l.date)})});
  let chart=trend.length>=2?'<div class="card"><h2>Динамика оценок</h2>'+svgLineChart(trend.slice(-20),{width:680,height:190})+'</div>':'';
  /* правая колонка */
  let contact=(lab,val,tel)=>val?'<div class="tu-dl-row"><span>'+lab+'</span><b>'+(tel?'<a href="tel:'+e(String(val).replace(/[^\d+]/g,''))+'">'+e(val)+'</a>':e(val))+'</b></div>':'';
  let sf=D.settings.fields.student.filter(f=>f.visible&&f.key!=='nickname'&&f.key!=='birthDate');
  let extra=sf.map(f=>section(e(f.label),customFieldView(f,s.customFields[f.key]))).join('');
  let profile='<div class="card"><div class="tu-card-head"><h2>Профиль</h2>'+editBtn('openEditStudent(\''+s.id+'\')','Изменить')+'</div><div class="tu-dl">'+
    contact('Формат',tutorFormatLabel(i.format))+
    contact('Длительность',(i.duration||tutorSettings().duration)+' мин')+
    contact('Дата рождения',s.customFields.birthDate?fmtDate(s.customFields.birthDate)+' ('+age(s.customFields.birthDate)+' лет)':'')+
    contact('Телефон',i.phone,true)+contact('Связь',i.messenger)+contact('Родитель',i.parentName)+contact('Тел. родителя',i.parentPhone,true)+
    contact('Занимается с',i.startDate?fmtDate(i.startDate):'')+
    '</div>'+(extra?'<div class="tu-extra field-view">'+extra+'</div>':'')+'</div>';
  let slots=(i.slots||[]).slice().sort((a,b)=>a.day-b.day||a.start.localeCompare(b.start));
  let slotsCard='<div class="card"><div class="tu-card-head"><h2>Постоянное расписание</h2>'+editBtn('openEditStudent(\''+s.id+'\')','Изменить')+'</div>'+
    (slots.length?'<div class="tu-slots">'+slots.map(x=>'<div class="tu-slot-pill"><b>'+TUTOR_DAY_FULL[x.day]+'</b><span>'+e(x.start)+'–'+e(addMinStr(x.start,+x.duration||+i.duration||60))+'</span></div>').join('')+'</div>':'<div class="muted small">Не задано. Укажите дни и время — и неделя будет заполняться в один клик.</div>')+'</div>';
  let prog=tutorProgram(s),done=prog.filter(it=>tutorTopicDone(s,it)).length;
  let progCard='<div class="card"><div class="tu-card-head"><h2>Программа</h2><button class="ghost" onclick="S.tuProgStudent=\''+s.id+'\';goto(\'planning\')">Открыть</button></div>'+
    (prog.length?'<div class="tu-progress"><div style="width:'+Math.round(done/prog.length*100)+'%"></div></div><div class="small muted" style="margin-top:6px">Пройдено '+done+' из '+prog.length+' тем'+(tutorNextTopics(s)[0]?' · дальше: <b>'+e(tutorNextTopics(s)[0].title)+'</b>':'')+'</div>':'<div class="muted small">Составьте список тем — будет видно, что пройдено и что впереди.</div>')+'</div>';
  let pays=tutorPayments(s.id).sort((a,b)=>b.date.localeCompare(a.date));
  let payCard='<div class="card"><div class="tu-card-head"><h2>Оплаты</h2>'+addBtn('openTutorPayment(\''+s.id+'\')','Внести')+'</div>'+
    '<div class="tu-dl"><div class="tu-dl-row"><span>Начислено за уроки</span><b>'+money(tutorChargedTotal(s.id))+'</b></div><div class="tu-dl-row"><span>Оплачено</span><b>'+money(tutorPaidTotal(s.id))+'</b></div><div class="tu-dl-row"><span>Итого</span><b>'+tutorBalanceBadge(s.id)+'</b></div></div>'+
    (pays.length?'<div class="tu-list" style="margin-top:10px">'+pays.slice(0,6).map(p=>'<div class="tu-pay-row"><span>'+fmtDate(p.date)+'<span class="muted small"> · '+e(p.method||'')+(p.note?' · '+e(p.note):'')+'</span></span><b>'+money(p.amount)+'</b>'+iconBtn('close','deleteTutorPayment(\''+p.id+'\')','Удалить оплату','danger')+'</div>').join('')+'</div>':'')+'</div>';
  let actions='<div class="toolbar" style="margin-top:4px">'+(s.status==='archived'?'<button onclick="restoreStudent(\''+s.id+'\')">Вернуть из архива</button>':'<button onclick="archiveStudent(\''+s.id+'\')">Перевести в архив</button>')+'</div>';
  return header+kpis+'<div class="tu-cols"><div>'+upcoming+history+chart+'</div><div>'+profile+slotsCard+payCard+progCard+actions+'</div></div>';
}
function tutorLessonRow(l,withDate){
  let s=P(l.classId);
  return '<button type="button" class="tu-lrow" style="--c:'+tutorColor(s)+'" onclick="openLessonModal(\''+l.id+'\')"><span class="tu-lrow-date"><b>'+fmtDateWeekday(l.date)+'</b><span>'+e(l.startTime||'')+'–'+e(l.endTime||'')+'</span>'+(lessonStudentTime(l)?'<span class="muted small" title="Время по часам ученика">у уч.: '+e(studentTimeText(lessonStudentTime(l),true))+'</span>':'')+'</span><span class="tu-lrow-topic">'+(l.topic?e(l.topic):'<span class="muted">Тема не указана</span>')+'</span>'+tutorStateBadge(l)+'</button>';
}

/* ---- форма ученика ---- */
function tutorSlotRow(sl){
  sl=sl||{day:0,start:'16:00',duration:''};
  return '<div class="tu-slot-edit"><select class="tu-sl-day">'+TUTOR_DAY_FULL.map((d,i)=>'<option value="'+i+'"'+(+sl.day===i?' selected':'')+'>'+d+'</option>').join('')+'</select>'+
    '<input type="time" class="tu-sl-start" value="'+e(sl.start)+'"><input type="number" class="tu-sl-dur" min="15" step="15" placeholder="мин" value="'+e(sl.duration||'')+'" title="Длительность, мин (пусто — как у ученика)">'+
    '<button type="button" class="ibtn danger" data-ic="close" onclick="this.parentElement.remove()" title="Убрать" aria-label="Убрать">'+icon('close')+'</button></div>';
}
function tutorStudentForm(id){
  let s=id?P(id):{lastName:'',firstName:'',middleName:'',customFields:{},tutorInfo:{}};
  let i=s.tutorInfo||{};
  let col=i.color||(id?tutorColor(s):TUTOR_COLORS[tutorStudentsList().length%TUTOR_COLORS.length]);
  let goalsDl='<datalist id="ts-goals">'+TUTOR_GOALS.map(g=>'<option value="'+e(g)+'">').join('')+'</datalist>';
  let subjDl='<datalist id="ts-subjects">'+[...new Set(D.students.filter(x=>x.tutor&&x.tutorInfo&&x.tutorInfo.subject).map(x=>x.tutorInfo.subject))].map(v=>'<option value="'+e(v)+'">').join('')+'</datalist>';
  let sf=D.settings.fields.student.filter(f=>f.visible&&f.key!=='nickname');
  setModalHtml(id?'Ученик: '+e(studentFioPlain(s)):'Новый ученик',
    '<div class="tu-form-sec"><h3>Основное</h3>'+
      '<div class="tu-form-row"><div><label>Фамилия</label><input id="ts-last" value="'+e(s.lastName)+'"></div><div><label>Имя</label><input id="ts-first" value="'+e(s.firstName)+'"></div><div><label>Отчество</label><input id="ts-mid" value="'+e(s.middleName||'')+'" placeholder="необязательно"></div></div>'+
      '<div class="tu-form-row"><div><label>Предмет</label><input id="ts-subject" list="ts-subjects" value="'+e(i.subject||'')+'" placeholder="Математика"></div>'+subjDl+
      '<div><label>Класс / уровень</label><input id="ts-level" value="'+e(i.level||'')+'" placeholder="9 класс, B1…"></div>'+
      '<div><label>Цель</label><input id="ts-goal" list="ts-goals" value="'+e(i.goal||'')+'" placeholder="ОГЭ"></div>'+goalsDl+'</div>'+
      '<label>Цвет в расписании</label><div class="tu-colors">'+TUTOR_COLORS.map(c=>'<label class="tu-color" style="--c:'+c+'"><input type="radio" name="ts-color" value="'+c+'"'+(c===col?' checked':'')+'><span></span></label>').join('')+'</div>'+
    '</div>'+
    '<div class="tu-form-sec"><h3>Занятия и оплата</h3>'+
      '<div class="tu-form-row"><div><label>Стоимость урока, ₽</label><input id="ts-price" type="number" min="0" step="50" value="'+e(i.price||'')+'" placeholder="'+(tutorSettings().price||'1500')+'"></div>'+
      '<div><label>Длительность, мин</label><input id="ts-dur" type="number" min="15" step="15" value="'+e(i.duration||'')+'" placeholder="'+tutorSettings().duration+'"></div>'+
      '<div><label>Формат</label><select id="ts-format"><option value="">—</option>'+TUTOR_FORMATS.map(f=>'<option value="'+f[0]+'"'+(i.format===f[0]?' selected':'')+'>'+f[1]+'</option>').join('')+'</select></div></div>'+
      '<label>Часовой пояс ученика</label>'+tzSelectHtml('ts-tz',i.tz||'','Как у меня ('+(appTz()?tzName(appTz()):'часовой пояс устройства')+')')+'<div class="small muted" style="margin-bottom:8px">Если ученик живёт в другом поясе, рядом с уроками будет показано его время. Время урока и расписание всегда задаются по вашим часам.</div>'+
      '<label>Постоянное расписание</label><div id="ts-slots">'+(i.slots||[]).map(tutorSlotRow).join('')+'</div>'+
      '<button type="button" class="btn-ic" data-ic="plus" onclick="document.getElementById(\'ts-slots\').insertAdjacentHTML(\'beforeend\',tutorSlotRow())">'+icon('plus')+'<span>Добавить день</span></button>'+
      '<div class="tu-form-row"><div><label>Занимается с</label><input id="ts-startdate" type="date" value="'+e(i.startDate||'')+'"></div><div></div></div>'+
    '</div>'+
    '<div class="tu-form-sec"><h3>Контакты</h3>'+
      '<div class="tu-form-row"><div><label>Телефон ученика</label><input id="ts-phone" type="tel" value="'+e(i.phone||'')+'"></div><div><label>Мессенджер / связь</label><input id="ts-msg" value="'+e(i.messenger||'')+'" placeholder="@telegram, Zoom-ссылка…"></div></div>'+
      '<div class="tu-form-row"><div><label>Родитель</label><input id="ts-parent" value="'+e(i.parentName||'')+'" placeholder="Имя, кем приходится"></div><div><label>Телефон родителя</label><input id="ts-pphone" type="tel" value="'+e(i.parentPhone||'')+'"></div></div>'+
    '</div>'+
    (sf.length?'<div class="tu-form-sec"><h3>Дополнительно</h3>'+sf.map(f=>'<label>'+e(f.label)+'</label>'+customFieldInput('sf_'+f.key,f,s.customFields?s.customFields[f.key]:'')).join('')+'</div>':'')+
    '<div class="toolbar" style="margin-top:16px"><button class="primary" onclick="tutorSaveStudent('+(id?'\''+id+'\'':'null')+')">Сохранить</button><button onclick="closeModal()">Отмена</button>'+
    (id?'<span style="flex:1"></span><button class="danger" onclick="tutorDeleteStudent(\''+id+'\')">Удалить ученика</button>':'')+'</div>',true);
  initAutosize();
}
function tutorSaveStudent(id){
  let v=x=>(document.getElementById(x)||{}).value||'';
  let last=v('ts-last').trim(),first=v('ts-first').trim();
  if(!last||!first){uiAlert('Укажите фамилию и имя.');return}
  let s=id?P(id):{id:uid(),tutor:true,classIds:[],status:'active',customFields:{},tutorInfo:{}};
  s.lastName=last;s.firstName=first;s.middleName=v('ts-mid').trim();
  let i=tInfo(s);
  i.subject=v('ts-subject').trim();i.level=v('ts-level').trim();i.goal=v('ts-goal').trim();
  let c=document.querySelector('input[name="ts-color"]:checked');if(c)i.color=c.value;
  i.price=v('ts-price')===''?0:+v('ts-price');i.duration=v('ts-dur')===''?null:+v('ts-dur');i.format=v('ts-format');
  i.tz=validTz(v('ts-tz'))?v('ts-tz'):'';i.startDate=v('ts-startdate');i.phone=v('ts-phone').trim();i.messenger=v('ts-msg').trim();i.parentName=v('ts-parent').trim();i.parentPhone=v('ts-pphone').trim();
  i.slots=[...document.querySelectorAll('#ts-slots .tu-slot-edit')].map(r=>({day:+r.querySelector('.tu-sl-day').value,start:r.querySelector('.tu-sl-start').value,duration:+r.querySelector('.tu-sl-dur').value||null})).filter(x=>x.start);
  D.settings.fields.student.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('sf_'+f.key);if(el)s.customFields[f.key]=readFieldValue(f,el)});
  if(!id)D.students.push(s);
  save();closeModal();
  if(!id){S.view='student';S.studentId=s.id}
  render();
}
async function tutorDeleteStudent(id){
  let n=tutorAllLessons(id).length;
  if(!await uiConfirm('Удалить ученика навсегда'+(n?' вместе с '+tutorPluralLessons(n)+' и оплатами':'')+'? Обычно достаточно перевести в архив. Действие необратимо.'))return;
  D.students=D.students.filter(s=>s.id!==id);
  D.lessons=D.lessons.filter(l=>!(l.tutor&&l.classId===id));
  D.tutorPayments=tutorPayments().filter(p=>p.studentId!==id);
  save();closeModal();goto('students');
}

/* ---- оплаты ---- */
function openTutorPayment(sid){
  let list=tutorStudentsList();
  if(!list.length){uiAlert('Сначала добавьте ученика.');return}
  sid=sid||list[0].id;
  let s=P(sid),bal=tutorBalance(sid),price=tInfo(s).price||0;
  let sugg=bal<-0.5?-bal:price*4;
  setModalHtml('Оплата',
    '<label>Ученик</label><select id="tp-student" onchange="openTutorPayment(this.value)">'+tutorStudentOptions(sid)+'</select>'+
    '<div class="tu-pay-bal">Сейчас: '+tutorBalanceBadge(sid)+'</div>'+
    '<div class="tu-form-row"><div><label>Сумма, ₽</label><input id="tp-amount" type="number" min="0" step="50" value="'+(sugg?Math.round(sugg):'')+'"></div><div><label>Дата</label><input id="tp-date" type="date" value="'+toISO(appNow())+'"></div></div>'+
    (price?'<div class="tu-chips">'+[1,4,8].map(k=>'<button type="button" class="tu-chip" onclick="document.getElementById(\'tp-amount\').value='+price*k+'">'+(k===1?'1 урок':k+' уроков')+' · '+money(price*k)+'</button>').join('')+(bal<-0.5?'<button type="button" class="tu-chip" onclick="document.getElementById(\'tp-amount\').value='+Math.round(-bal)+'">Погасить долг</button>':'')+'</div>':'')+
    '<div class="tu-form-row"><div><label>Способ</label><select id="tp-method">'+TUTOR_PAY_METHODS.map(m=>'<option>'+m+'</option>').join('')+'</select></div><div><label>Комментарий</label><input id="tp-note" placeholder="напр. за декабрь"></div></div>'+
    '<div class="toolbar" style="margin-top:16px"><button class="primary" onclick="saveTutorPayment()">Сохранить оплату</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveTutorPayment(){
  let amount=+document.getElementById('tp-amount').value;
  if(!amount||amount<=0){uiAlert('Укажите сумму.');return}
  tutorPayments();
  D.tutorPayments.push({id:uid(),studentId:document.getElementById('tp-student').value,date:document.getElementById('tp-date').value||toISO(appNow()),amount,method:document.getElementById('tp-method').value,note:document.getElementById('tp-note').value.trim()});
  save();closeModal();render();
}
async function deleteTutorPayment(id){if(!await uiConfirm('Удалить запись об оплате?'))return;D.tutorPayments=tutorPayments().filter(p=>p.id!==id);save();render()}
