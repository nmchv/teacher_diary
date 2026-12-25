/* ===================== РЕЖИМ РЕПЕТИТОРА: НАВИГАЦИЯ, ГЛАВНАЯ, КАЛЕНДАРЬ ===================== */
ICON_PATHS.finance='<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17M16 14.5h1.5"/><path d="M6.5 6V5a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 17.5 5v1"/>';
ICON_PATHS.clock='<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
ICON_PATHS.repeat='<path d="M4.5 11V9.5a3 3 0 0 1 3-3h11M15.5 3.5l3 3-3 3M19.5 13v1.5a3 3 0 0 1-3 3h-11M8.5 20.5l-3-3 3-3"/>';
ICON_PATHS.play='<path d="M8 5.5v13l10.5-6.5Z"/>';
ICON_PATHS.print=ICON_PATHS.reports;
ICON_PATHS.copy='<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>';
ICON_PATHS.ban='<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>';
ICON_PATHS.trash='<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 11.5a2 2 0 0 0 2 1.5h5.4a2 2 0 0 0 2-1.5L17.5 7"/>';
ICON_PATHS.phone='<path d="M5 4.5h3l1.5 4-2 1.3a11 11 0 0 0 6.7 6.7l1.3-2 4 1.5v3a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 6.1 1.5 1.5 0 0 1 5 4.5Z"/>';

/* ---- маршрутизация разделов ---- */
function tutorPage(){
  switch(S.view){
    case 'home':return tutorHomePage();
    case 'students':return tutorStudentsPage();
    case 'student':return tutorStudentPage();
    case 'finance':return tutorFinancePage();
    case 'stats':return tutorStatsPage();
    case 'reports':return tutorReportsPage();
    case 'planning':return tutorProgramPage();
    case 'work':return tutorWorkPage();
    case 'classes':return '<div class="card" style="max-width:640px;margin:0 auto">'+tutorSidebarHtml()+'</div>';
    case 'announcements':case 'fullschedule':S.view='home';return tutorHomePage();
  }
  return null;
}

/* ---- боковая панель: список учеников ---- */
function tutorSidebarHtml(){
  let list=tutorStudentsList();
  let html='<div class="classes-head">Ученики <button type="button" onclick="openNewStudent()" aria-label="Добавить ученика" title="Добавить ученика">'+icon('plus')+'</button></div>';
  if(!list.length)return html+'<div class="small muted" style="padding:6px 8px">Учеников пока нет</div>';
  html+='<div class="tu-side-list">';
  list.forEach(s=>{
    let n=tutorNextLesson(s.id);
    html+='<div class="tu-side-row'+(S.view==='student'&&S.studentId===s.id?' active':'')+'"><button type="button" class="tu-side-main" onclick="openStudentPage(\''+s.id+'\')">'+
      '<span class="tu-dot" style="--c:'+tutorColor(s)+'"></span><span class="tu-side-text"><span class="tu-side-name">'+tutorShortName(s)+'</span>'+
      '<span class="tu-side-sub">'+(n?fmtDateWeekday(n.date)+' · '+e(n.startTime):'нет уроков')+'</span></span></button>'+
      '<button type="button" class="tu-side-edit" data-ic="edit" onclick="event.stopPropagation();openEditStudent(\''+s.id+'\')" aria-label="Изменить" title="Изменить">'+icon('edit')+'</button></div>';
  });
  return html+'</div>';
}

/* ---- главная ---- */
const TUTOR_HOME_WIDGETS={
  today:{label:'Сегодня и показатели',render:()=>tutorWidgetToday()},
  schedule:{label:'Календарь недели',render:()=>tutorCalendarCard()},
  todo:{label:'Задачи',render:()=>widgetTasks()},
  birthdays:{label:'Дни рождения учеников',render:()=>widgetBirthdays()},
  clock:{label:'Часы и погода',render:()=>widgetClock()}
};
function tutorHomePage(){
  let name=(D.settings.teacherName||'').trim().split(/\s+/)[1]||'';
  let h=appNow().getHours();
  let hello=h<5?'Доброй ночи':h<12?'Доброе утро':h<18?'Добрый день':'Добрый вечер';
  return '<div class="top"><div><h1>'+hello+(name?', '+e(name):'')+'</h1><div class="muted">'+fmtClockDate(appNow())+'</div></div>'+
    '<div class="toolbar"><button onclick="openTutorHomeConfig()">'+icon('settings')+'Настроить главную</button>'+addBtn('openNewLesson()','Новый урок','primary')+'</div></div>'+
    noticesHtml()+
    backupReminderBanner()+
    (D.settings.tutorHomeWidgets||[]).filter(w=>w.visible&&TUTOR_HOME_WIDGETS[w.key]).map(w=>TUTOR_HOME_WIDGETS[w.key].render()).join('');
}
function openTutorHomeConfig(){
  let ws=D.settings.tutorHomeWidgets;
  setModalHtml('Настроить главную',
    '<div class="muted small" style="margin-bottom:10px">Что показывать на главной и в каком порядке.</div>'+
    ws.map((w,i)=>{let m=TUTOR_HOME_WIDGETS[w.key];if(!m)return'';return '<div class="fieldrow">'+moveBtns('moveTutorWidget('+i+',-1)','moveTutorWidget('+i+',1)',i,ws.length)+'<span class="fname">'+e(m.label)+'</span><label style="display:flex;align-items:center;gap:5px;margin:0;flex:0"><input type="checkbox" style="width:auto" '+(w.visible?'checked':'')+' onchange="toggleTutorWidget(\''+w.key+'\')"> показывать</label></div>'}).join('')+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="closeModal();render()">Готово</button></div>');
}
function moveTutorWidget(i,d){let a=D.settings.tutorHomeWidgets,j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];save();openTutorHomeConfig()}
function toggleTutorWidget(k){let w=D.settings.tutorHomeWidgets.find(x=>x.key===k);w.visible=!w.visible;save();openTutorHomeConfig()}

function tutorWidgetToday(){
  let now=appNow(),today=toISO(now),nm=now.getHours()*60+now.getMinutes();
  let ls=tutorLessonsOn(today);
  let monday=mondayOf(today),sunday=addDays(monday,6);
  let weekLs=tutorAllLessons().filter(l=>!l.cancelled&&l.date>=monday&&l.date<=sunday);
  let weekMin=weekLs.reduce((a,l)=>a+lessonMinutes(l),0);
  let mFrom=today.slice(0,8)+'01',mTo=toISO(new Date(now.getFullYear(),now.getMonth()+1,0,12));
  let earned=tutorChargedTotal(null,mFrom,today);
  let planned=tutorAllLessons().filter(l=>!l.cancelled&&l.date>=mFrom&&l.date<=mTo&&!lessonHasOccurred(l)).reduce((a,l)=>a+lessonPrice(l),0);
  let debts=tutorStudentsList().map(s=>tutorBalance(s.id)).filter(b=>b<-0.5);
  let debtSum=debts.reduce((a,b)=>a-b,0);
  let next=ls.find(l=>!l.cancelled&&(timeToMin(l.endTime)===null||timeToMin(l.endTime)>nm));
  let headline;
  if(!tutorStudentsList().length)headline='Добавьте первого ученика — и здесь появится план на день.';
  else if(!ls.filter(l=>!l.cancelled).length)headline='Сегодня уроков нет.';
  else if(next){let st=P(next.classId),t=timeToMin(next.startTime);headline=(t!==null&&t<=nm?'Сейчас идёт урок':'Следующий урок в <b>'+e(next.startTime)+'</b>')+' — '+tutorShortName(st)+(next.topic?' · '+e(next.topic):'');}
  else headline='Все уроки на сегодня проведены 👏';
  let agenda=ls.length?'<div class="tu-agenda">'+ls.map(l=>{
    let s=P(l.classId),st=tutorLessonState(l);
    return '<button type="button" class="tu-agenda-row tu-st-'+st.key+'" style="--c:'+tutorColor(s)+'" onclick="openLessonModal(\''+l.id+'\')">'+
      '<span class="tu-agenda-time">'+e(l.startTime||'—')+'<small>'+e(l.endTime||'')+'</small></span>'+
      '<span class="tu-agenda-bar"></span>'+
      '<span class="tu-agenda-body"><b>'+tutorShortName(s)+'</b><span class="muted small">'+(l.topic?e(l.topic):'Тема не указана')+(lessonStudentTime(l)?' · у ученика '+e(studentTimeText(lessonStudentTime(l),true)):'')+'</span></span>'+
      '<span class="badge '+st.cls+'">'+st.label+'</span></button>';
  }).join('')+'</div>':'<div class="tu-empty-day">'+(tutorStudentsList().length?'Свободный день. Можно назначить урок — кнопка «Новый урок» или клик по календарю.':'')+'</div>';
  return '<div class="card tu-today">'+
    '<div class="tu-today-main"><div class="tu-eyebrow">Сегодня</div><div class="tu-headline">'+headline+'</div>'+agenda+'</div>'+
    '<div class="tu-kpis">'+
      tutorKpi(weekLs.length,'уроков на неделе',fmtHours(weekMin)+' занятий')+
      tutorKpi(money(earned),'заработано в этом месяце',planned?'ещё '+money(planned)+' запланировано':'')+
      tutorKpi(debts.length?money(debtSum):'0 ₽','долги учеников',debts.length?debts.length+' уч.':'всё оплачено','finance',debts.length?'bad':'')+
      tutorKpi(tutorStudentsList().length,'активных учеников','','students')+
    '</div></div>';
}
function tutorKpi(val,label,sub,go,tone){
  return '<div class="tu-kpi'+(tone?' tu-kpi-'+tone:'')+(go?' click':'')+'"'+(go?' onclick="goto(\''+go+'\')" role="button" tabindex="0" onkeydown="activateOnKey(event)"':'')+'><div class="tu-kpi-val">'+val+'</div><div class="tu-kpi-label">'+label+'</div>'+(sub?'<div class="tu-kpi-sub">'+sub+'</div>':'')+'</div>';
}

/* ---- календарь недели ---- */
const TU_HOUR_PX=56;
function tutorWeekDates(monday){return tutorSettings().days.slice().sort((a,b)=>a-b).map(i=>addDays(monday,i))}
function tutorCalRange(dates){
  let st=tutorSettings();
  let a=timeToMin(st.workStart),b=timeToMin(st.workEnd);
  if(a===null||b===null||b<=a){a=540;b=1260}
  dates.forEach(d=>tutorLessonsOn(d).forEach(l=>{
    let x=timeToMin(l.startTime),y=x===null?null:x+lessonMinutes(l);
    if(x!==null){a=Math.min(a,Math.floor(x/60)*60);b=Math.max(b,Math.ceil(y/60)*60)}
  }));
  return {start:Math.floor(a/60)*60,end:Math.min(24*60,Math.ceil(b/60)*60)};
}
/* раскладка пересекающихся уроков по дорожкам */
function tutorLayoutDay(ls){
  let items=ls.filter(l=>timeToMin(l.startTime)!==null).map(l=>{let a=timeToMin(l.startTime);return {l,a,b:a+lessonMinutes(l),lane:0,lanes:1}}).sort((x,y)=>x.a-y.a||y.b-x.b);
  let groups=[],cur=[],curEnd=-1;
  items.forEach(it=>{if(cur.length&&it.a>=curEnd){groups.push(cur);cur=[];curEnd=-1}cur.push(it);curEnd=Math.max(curEnd,it.b)});
  if(cur.length)groups.push(cur);
  groups.forEach(g=>{let ends=[];g.forEach(it=>{let k=ends.findIndex(e2=>e2<=it.a);if(k<0){k=ends.length;ends.push(it.b)}else ends[k]=it.b;it.lane=k});g.forEach(it=>it.lanes=ends.length)});
  return items;
}
function tutorCalendarCard(){
  let students=tutorStudentsList();
  let dates=tutorWeekDates(S.weekStart);
  let now=appNow(),today=toISO(now),nm=now.getHours()*60+now.getMinutes();
  let r=tutorCalRange(dates),H=TU_HOUR_PX,height=(r.end-r.start)/60*H;
  let weekLs=tutorAllLessons().filter(l=>l.date>=dates[0]&&l.date<=dates[dates.length-1]&&!l.cancelled);
  let weekMin=weekLs.reduce((a,l)=>a+lessonMinutes(l),0);
  let hasSlots=students.some(s=>(tInfo(s).slots||[]).length);
  let head='<div class="tu-cal-corner"></div>'+dates.map(d=>{
    let di=dayIndexOfDate(d),isT=d===today,cnt=tutorLessonsOn(d).filter(l=>!l.cancelled).length;
    let blk=findBlock(d,null);
    return '<div class="tu-cal-dayhead'+(isT?' is-today':'')+(di>=5?' is-weekend':'')+'"><span class="tu-cal-dn">'+TUTOR_DAY_SHORT[di]+'</span><span class="tu-cal-dd">'+new Date(d+'T12:00:00').getDate()+'</span>'+
      (blk?'<span class="tu-cal-cnt tu-cal-blk" title="'+e(blk.reason)+'">'+e(blk.reason)+'</span>':cnt?'<span class="tu-cal-cnt">'+tutorPluralLessons(cnt)+'</span>':'<span class="tu-cal-cnt muted">свободно</span>')+'</div>';
  }).join('');
  let axis='<div class="tu-cal-axis" style="height:'+height+'px">';
  for(let m=r.start;m<r.end;m+=60)axis+='<span style="top:'+((m-r.start)/60*H)+'px">'+minToTimeStr(m)+'</span>';
  axis+='</div>';
  let cols=dates.map(d=>{
    let isT=d===today,blk=findBlock(d,null);
    let past=d<today;
    let items=tutorLayoutDay(tutorLessonsOn(d));
    let ev=items.map(it=>{
      let l=it.l,s=P(l.classId),st=tutorLessonState(l);
      let top=(it.a-r.start)/60*H,h=Math.max((it.b-it.a)/60*H-3,24);
      let w=100/it.lanes;
      let short=h<46;
      return '<button type="button" class="tu-ev tu-st-'+st.key+(short?' is-short':'')+'" style="--c:'+tutorColor(s)+';top:'+top+'px;height:'+h+'px;left:calc('+(it.lane*w)+'% + 2px);width:calc('+w+'% - 4px)" onclick="event.stopPropagation();openLessonModal(\''+l.id+'\')" title="'+e((s?studentFioPlain(s):'')+' · '+l.startTime+'–'+l.endTime+(l.topic?' · '+l.topic:''))+'">'+
        '<span class="tu-ev-time">'+e(l.startTime)+(short?'':'–'+e(l.endTime||''))+'</span>'+
        '<span class="tu-ev-name">'+(l.cancelled?icon('ban')+' ':'')+tutorShortName(s)+'</span>'+
        (!short&&l.topic?'<span class="tu-ev-topic">'+e(l.topic)+'</span>':'')+
      '</button>';
    }).join('');
    let nowLine=(isT&&nm>=r.start&&nm<=r.end)?'<div class="tu-now" style="top:'+((nm-r.start)/60*H)+'px"></div>':'';
    let pastShade=past?'<div class="tu-past-shade" style="height:100%"></div>':(isT&&nm>r.start?'<div class="tu-past-shade" style="height:'+(Math.min(nm,r.end)-r.start)/60*H+'px"></div>':'');
    return '<div class="tu-cal-col'+(isT?' is-today':'')+(blk?' is-blocked':'')+'" style="height:'+height+'px;--hour:'+H+'px" data-date="'+d+'" data-start="'+r.start+'" onclick="tutorCalClick(event,this)">'+pastShade+ev+nowLine+'</div>';
  }).join('');
  let range=fmtDateShort(dates[0])+' — '+fmtDateShort(dates[dates.length-1]);
  let isCur=S.weekStart===mondayOf(today);
  return '<div class="card tu-cal-card">'+
    '<div class="tu-cal-top">'+
      '<div><h2 style="margin:0">Расписание недели</h2><div class="muted small">'+tutorPluralLessons(weekLs.length)+' · '+fmtHours(weekMin)+'</div></div>'+
      '<div class="ws-head-nav">'+
        '<button type="button" class="ws-arrow" onclick="shiftWeek(-1)" aria-label="Предыдущая неделя" title="Предыдущая неделя">'+icon('left')+'</button>'+
        '<span class="ws-title">'+range+'</span>'+
        '<button type="button" class="ws-arrow" onclick="shiftWeek(1)" aria-label="Следующая неделя" title="Следующая неделя">'+icon('right')+'</button>'+
        (isCur?'':'<button type="button" class="tu-chip-btn" onclick="curWeek()">Сегодня</button>')+
      '</div>'+
      '<div class="toolbar" title="Создать уроки на эту неделю по постоянному расписанию учеников">'+(hasSlots?textIconBtn('repeat','tutorFillWeek()','Заполнить неделю'):'')+'</div>'+
    '</div>'+
    (students.length?'':'<div class="notice" style="margin-top:12px">Учеников пока нет. '+'<a href="#" class="click" style="color:var(--color-accent);font-weight:600" onclick="event.preventDefault();openNewStudent()">Добавить ученика</a> — затем кликните по свободному времени в календаре, чтобы назначить урок.</div>')+
    '<div class="tu-cal-scroll"><div class="tu-cal" style="--days:'+dates.length+'">'+
      head+axis+cols+
    '</div></div>'+
    (students.length?'<div class="tu-cal-legend">'+students.map(s=>'<button type="button" class="tu-legend-item" onclick="openStudentPage(\''+s.id+'\')"><span class="tu-dot" style="--c:'+tutorColor(s)+'"></span>'+tutorShortName(s)+'</button>').join('')+'<span class="muted small tu-cal-hint">Кликните по свободному времени, чтобы назначить урок</span></div>':'')+
  '</div>';
}
function tutorCalClick(ev,col){
  if(!tutorStudentsList().length){openNewStudent();return}
  let rect=col.getBoundingClientRect();
  let y=ev.clientY-rect.top;
  let step=tutorSettings().step||30;
  let m=+col.dataset.start+Math.floor(y/TU_HOUR_PX*60/step)*step;
  let d=col.dataset.date;
  if(!checkNotBlocked(d,null))return;
  openNewLesson(null,{date:d,start:minToTimeStr(m)});
}
/* создать уроки недели по постоянному расписанию учеников */
function tutorFillWeek(){
  let monday=S.weekStart,created=0,skipped=[];
  tutorStudentsList().forEach(s=>{
    let i=tInfo(s);
    (i.slots||[]).forEach(sl=>{
      let d=addDays(monday,+sl.day);
      if(i.startDate&&d<i.startDate)return;
      if(findBlock(d,null)){skipped.push(studentFioPlain(s)+', '+fmtDateWeekday(d)+' — '+findBlock(d,null).reason);return}
      if(tutorAllLessons(s.id).some(l=>l.date===d&&l.startTime===sl.start))return;
      let end=addMinStr(sl.start,+sl.duration||+i.duration||tutorSettings().duration);
      if(tutorConflicts(d,sl.start,end).length){skipped.push(studentFioPlain(s)+', '+fmtDateWeekday(d)+' '+sl.start+' — время занято');return}
      D.lessons.push(newTutorLesson({date:d,startTime:sl.start,endTime:end,studentId:s.id}));created++;
    });
  });
  save();render();
  uiAlert((created?'Создано уроков: '+created+'.':'Новых уроков не создано — на этой неделе всё уже стоит в расписании.')+(skipped.length?'\n\nПропущено:\n'+skipped.join('\n'):''));
}
