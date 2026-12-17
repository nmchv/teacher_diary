/* ===================== ПЛАНИРОВАНИЕ УРОКОВ =====================
   Темы КТП общие для параллели по предмету (D.planKtp).
   Дата, примечание и материалы — свои у каждого класса (D.planEntries).
   Ручные отметки «пройдено» — D.planStatus. Урок связан с темой через lesson.ktpId,
   а поля «№ по КТП» и «Дата по КТП» заполняются из этого раздела (ktpSync). */
const KTP_FIELD_KEYS=['ktpNumber','ktpDate'];
const PLAN_WEEKDAYS=['Пн','Вт','Ср','Чт','Пт','Сб'];

/* ---- данные и перенос из старого формата ---- */
function planDefaults(){
  if(!D.planKtp)D.planKtp=[];
  if(!D.planStatus)D.planStatus=[];
  if(!D.planEntries)D.planEntries=[];
  if(!D.planCalendar)D.planCalendar={};
  if(!D.settings.planSettings)D.settings.planSettings={academicYear:D.settings.academicYear};
  if(D.planVersion!==2){planMigrate();D.planVersion=2;}
}
function planNorm(s){return String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')}
function planSameSubject(a,b){return planNorm(a)===planNorm(b)}
/* Старый формат: темы без предмета (planKtp) и отдельное поурочное планирование (planLessons).
   planLessons не удаляется — остаётся в данных и резервных копиях. */
function planMigrate(){
  let fallbackYear=D.settings.planSettings.academicYear||D.settings.academicYear;
  D.planKtp.forEach(k=>{
    if(k.subject&&!k.sourceFederal)return;
    let subjects=D.classes.filter(c=>c.type==='class'&&c.gradeNumber===k.gradeNumber).map(c=>c.subject||'');
    if(!subjects.some(s=>planSameSubject(s,k.subject)))k.subject=subjects[0]||k.subject||'';
  });
  let groups={};
  (D.planLessons||[]).forEach(pl=>{
    let c=C(pl.classId);
    if(!c||!c.gradeNumber)return;
    if(!String(pl.topic||'').trim()&&!pl.date&&!pl.note&&!(pl.materials||[]).length)return;
    let year=c.academicYear||fallbackYear;
    let key=year+'|'+c.gradeNumber+'|'+planNorm(c.subject);
    let g=groups[key]||(groups[key]={year,grade:c.gradeNumber,subject:c.subject||'',byClass:{}});
    (g.byClass[c.id]||(g.byClass[c.id]=[])).push(pl);
  });
  Object.values(groups).forEach(g=>{
    let themes=D.planKtp.filter(k=>k.academicYear===g.year&&k.gradeNumber===g.grade&&planSameSubject(k.subject,g.subject)).sort((a,b)=>(a.order||0)-(b.order||0));
    let hadKtp=themes.length>0;
    /* самый полный список — первым: он станет основой общего КТП */
    Object.keys(g.byClass).sort((a,b)=>g.byClass[b].length-g.byClass[a].length).forEach(classId=>{
      let rows=g.byClass[classId].slice().sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.order||0)-(b.order||0));
      let used=new Set();
      rows.forEach(pl=>{
        let name=String(pl.topic||'').trim()||'Без темы';
        let t=themes.find(x=>!used.has(x.id)&&planSameSubject(x.theme,name));
        if(!t){
          if(hadKtp&&!pl.date&&!pl.note&&!(pl.materials||[]).length)return;
          t={id:uid(),academicYear:g.year,gradeNumber:g.grade,subject:g.subject,theme:name,order:themes.length?Math.max(...themes.map(x=>x.order||0))+1:1};
          themes.push(t);D.planKtp.push(t);
        }
        used.add(t.id);
        if(pl.date||pl.note||(pl.materials||[]).length){
          let en=planEntry(t.id,classId,true);
          if(!en.date)en.date=pl.date||'';
          if(!en.note)en.note=pl.note||'';
          (pl.materials||[]).forEach(m=>{if(!en.materials.includes(m))en.materials.push(m)});
        }
      });
    });
  });
}

/* ---- параллели, темы, даты ---- */
function planYear(){return S.planYear||D.settings.academicYear||''}
function planYears(){
  return [...new Set([D.settings.academicYear,planYear()].concat(D.planKtp.map(k=>k.academicYear)).filter(Boolean))].sort();
}
function planClasses(){
  let list=D.classes.filter(c=>c.type==='class'&&c.gradeNumber);
  let ofYear=list.filter(c=>c.academicYear===planYear());
  return sortedClasses(ofYear.length||planYear()!==D.settings.academicYear?ofYear:list);
}
function planGroupKey(grade,subject){return grade+'|'+planNorm(subject)}
/* Группа = параллель + предмет. Темы без классов тоже показываются, чтобы не «потерялись». */
function planGroups(){
  let map={};
  let add=(grade,subject)=>{
    let key=planGroupKey(grade,subject);
    return map[key]||(map[key]={key,grade,subject:subject||'',classes:[]});
  };
  planClasses().forEach(c=>add(c.gradeNumber,c.subject).classes.push(c));
  D.planKtp.filter(k=>k.academicYear===planYear()).forEach(k=>add(k.gradeNumber,k.subject));
  return Object.values(map).sort((a,b)=>a.grade-b.grade||a.subject.localeCompare(b.subject,'ru'));
}
function planCurrentGroup(){
  let groups=planGroups();
  return groups.find(g=>g.key===S.planGroupKey)||groups.find(g=>planThemes(g).length&&g.classes.length)||groups[0]||null;
}
function planThemes(g,year){
  let y=year||planYear();
  return D.planKtp.filter(k=>k.academicYear===y&&k.gradeNumber===g.grade&&planSameSubject(k.subject,g.subject)).sort((a,b)=>(a.order||0)-(b.order||0));
}
function planThemesForClass(classId){
  let c=C(classId);
  if(!c||c.type!=='class'||!c.gradeNumber)return [];
  return planThemes({grade:c.gradeNumber,subject:c.subject},D.planKtp.some(k=>k.academicYear===c.academicYear)?c.academicYear:D.settings.academicYear);
}
function planEntry(ktpId,classId,create){
  let en=D.planEntries.find(x=>x.ktpId===ktpId&&x.classId===classId);
  if(!en&&create){en={ktpId,classId,date:'',note:'',materials:[]};D.planEntries.push(en);}
  return en||null;
}
function planDate(ktpId,classId){let en=planEntry(ktpId,classId);return en&&en.date||''}
function planLinkedLessons(ktpId,classId){
  return activeLessons().filter(l=>l.ktpId===ktpId&&l.classId===classId&&!l.cancelled).sort((a,b)=>String(a.date).localeCompare(String(b.date))||(a.lessonNumber||0)-(b.lessonNumber||0));
}
/* Состояние темы в классе: done — пройдена, current — отмечена как текущая,
   late — срок по КТП прошёл, planned — урок запланирован, pending — впереди. */
function planCell(ktpId,classId){
  let lessons=planLinkedLessons(ktpId,classId);
  let held=lessons.filter(lessonHasOccurred);
  let mark=D.planStatus.find(x=>x.ktpId===ktpId&&x.classId===classId);
  let ktpDate=planDate(ktpId,classId);
  let base={lessons,ktpDate,manual:false};
  if(held.length)return Object.assign(base,{state:'done',date:held[held.length-1].date,lesson:held[held.length-1]});
  if(mark&&mark.status==='done')return Object.assign(base,{state:'done',manual:true,date:''});
  let next=lessons[0]||null;
  if(ktpDate&&ktpDate<toISO(new Date()))return Object.assign(base,{state:'late',date:ktpDate,lesson:next});
  if(next)return Object.assign(base,{state:'planned',date:next.date,lesson:next});
  if(mark&&mark.status==='current')return Object.assign(base,{state:'current',manual:true,date:ktpDate});
  return Object.assign(base,{state:'pending',date:ktpDate});
}
const PLAN_STATE_LABEL={done:'Пройдено',current:'Текущая тема',planned:'Урок запланирован',late:'Срок по КТП прошёл',pending:'Ещё не пройдено'};
function planClassStats(themes,c){
  let cells=themes.map(t=>planCell(t.id,c.id));
  let today=toISO(new Date());
  let done=cells.filter(x=>x.state==='done').length;
  return {c,cells,total:themes.length,done,
    pct:themes.length?Math.round(done/themes.length*100):0,
    due:cells.filter(x=>x.ktpDate&&x.ktpDate<today).length,
    late:cells.filter(x=>x.state==='late').length,
    ahead:cells.filter(x=>x.state==='done'&&x.ktpDate&&x.ktpDate>today).length,
    dated:cells.filter(x=>x.ktpDate).length};
}

/* ---- связь уроков с КТП ----
   Вызывается из save(): номер и дата по КТП всегда соответствуют разделу. */
function ktpSync(){
  if(!D||!D.planKtp||!D.lessons)return;
  let byId=new Map(D.planKtp.map(k=>[k.id,k]));
  let numbers=new Map(),counters={};
  D.planKtp.slice().sort((a,b)=>(a.order||0)-(b.order||0)).forEach(k=>{
    let key=k.academicYear+'|'+planGroupKey(k.gradeNumber,k.subject);
    counters[key]=(counters[key]||0)+1;numbers.set(k.id,counters[key]);
  });
  let dates=new Map((D.planEntries||[]).map(x=>[x.ktpId+'|'+x.classId,x.date||'']));
  D.lessons.forEach(l=>{
    if(!l.ktpId)return;
    l.customFields=l.customFields||{};
    if(!byId.has(l.ktpId)){delete l.ktpId;l.customFields.ktpNumber='';l.customFields.ktpDate='';return}
    l.customFields.ktpNumber=String(numbers.get(l.ktpId));
    l.customFields.ktpDate=dates.get(l.ktpId+'|'+l.classId)||'';
  });
}
function ktpApplyToLesson(l,ktpId){
  planDefaults();
  l.customFields=l.customFields||{};
  if(ktpId)l.ktpId=ktpId;
  else if(l.ktpId){delete l.ktpId;l.customFields.ktpNumber='';l.customFields.ktpDate='';}
}
/* Выбор темы в формах урока */
function ktpPickerHtml(domId,classId,selectedId,topicId,lessonId){
  planDefaults();
  let c=C(classId);
  if(!c||c.type!=='class')return '';
  let themes=planThemesForClass(classId);
  if(!themes.length)return '<label>Тема по КТП</label><div class="ktp-pick-empty">Для «'+e(c.name)+'» КТП ещё не заполнено — это делается в разделе «Планирование уроков».</div>';
  let used=new Set(activeLessons().filter(l=>l.classId===classId&&l.ktpId&&!l.cancelled&&l.id!==lessonId).map(l=>l.ktpId));
  let manual=new Set(D.planStatus.filter(x=>x.classId===classId&&x.status==='done').map(x=>x.ktpId));
  let nextFound=false;
  let opts=themes.map((t,i)=>{
    let taken=used.has(t.id)||manual.has(t.id),mark='';
    if(taken)mark=icon('check')+' ';
    else if(!nextFound){nextFound=true;mark='→ ';}
    let d=planDate(t.id,classId);
    return '<option value="'+t.id+'"'+(t.id===selectedId?' selected':'')+'>'+mark+(i+1)+'. '+e(t.theme)+(d?' ('+fmtDateShort(d)+')':'')+'</option>';
  }).join('');
  let selected=themes.some(t=>t.id===selectedId)?selectedId:'';
  return '<label for="'+domId+'">Тема по КТП</label>'+
    '<select id="'+domId+'" class="ktp-pick" data-prev="'+e(selected)+'" onchange="ktpPickChanged(this,\''+classId+'\',\''+(topicId||'')+'\')"><option value="">— без связи с КТП —</option>'+opts+'</select>'+
    '<div class="ktp-pick-info" id="'+domId+'-info">'+ktpPickInfo(selected,classId)+'</div>';
}
function ktpPickInfo(ktpId,classId){
  if(!ktpId)return '<span class="muted">'+icon('check')+'— уже есть урок или отметка, → — следующая по порядку</span>';
  let themes=planThemesForClass(classId),i=themes.findIndex(t=>t.id===ktpId);
  if(i<0)return '';
  let d=planDate(ktpId,classId);
  return '<span class="ktp-chip">№ по КТП: <b>'+(i+1)+'</b></span><span class="ktp-chip">Дата по КТП: <b>'+(d?fmtDate(d):'не задана')+'</b></span><div class="ktp-pick-full">'+e(themes[i].theme)+'</div>';
}
function ktpPickChanged(sel,classId,topicId){
  let info=document.getElementById(sel.id+'-info');
  if(info)info.innerHTML=ktpPickInfo(sel.value,classId);
  let topic=topicId&&document.getElementById(topicId);
  if(topic){
    let prev=D.planKtp.find(k=>k.id===sel.dataset.prev);
    let next=D.planKtp.find(k=>k.id===sel.value);
    /* свою формулировку темы не перезаписываем */
    if(!topic.value.trim()||(prev&&topic.value.trim()===prev.theme.trim()))topic.value=next?next.theme:'';
  }
  sel.dataset.prev=sel.value;
}
function ktpPickValue(domId){let el=document.getElementById(domId);return el?el.value:''}
function ktpLessonSummary(l){
  planDefaults();
  if(!l.ktpId){
    let n=l.customFields&&l.customFields.ktpNumber,d=l.customFields&&l.customFields.ktpDate;
    if(n||d)return '<div class="ktp-lesson"><span class="ktp-lesson-label">КТП (заполнено вручную)</span>'+(n?'<span class="ktp-chip">№ <b>'+e(n)+'</b></span>':'')+(d?'<span class="ktp-chip">Дата <b>'+fmtDate(d)+'</b></span>':'')+'</div>';
    return planThemesForClass(l.classId).length?'<div class="ktp-lesson empty-link"><span>Тема КТП не выбрана</span><button onclick="startEditLesson()">Выбрать тему</button></div>':'';
  }
  let t=D.planKtp.find(k=>k.id===l.ktpId);if(!t)return '';
  let d=l.customFields.ktpDate;
  return '<div class="ktp-lesson"><span class="ktp-lesson-label">КТП</span><span class="ktp-chip">№ <b>'+e(l.customFields.ktpNumber)+'</b></span><span class="ktp-chip">Дата <b>'+(d?fmtDate(d):'не задана')+'</b></span>'+
    (d&&l.date>d&&!l.cancelled?'<span class="ktp-chip late">позже плана</span>':'')+
    '<div class="ktp-pick-full">'+e(t.theme)+'</div></div>';
}

/* ---- страница раздела ---- */
function planningPage(){
  planDefaults();
  let groups=planGroups(),g=planCurrentGroup();
  let years=planYears();
  let top='<div class="top"><div><h1>Планирование уроков</h1><div class="muted small">Календарно-тематическое планирование и прохождение тем по классам</div></div>'+
    (years.length>1?'<select class="pk-year" aria-label="Учебный год" onchange="S.planYear=this.value;S.planGroupKey=null;render()">'+years.map(y=>'<option'+(y===planYear()?' selected':'')+'>'+e(y)+'</option>').join('')+'</select>':'<span class="pk-year-label">'+e(planYear())+'</span>')+
    '</div>';
  if(!g)return '<div class="plan-wrap">'+top+'<div class="card empty">Для учебного года «'+e(planYear())+'» нет классов. Создайте классы в боковой панели «Классы и группы».</div></div>';
  S.planGroupKey=g.key;
  let multiSubject=new Set(groups.map(x=>planNorm(x.subject))).size>1;
  let tabs='<div class="pk-groups" role="tablist" aria-label="Параллель">'+groups.map(x=>'<button type="button" role="tab" aria-selected="'+(x.key===g.key)+'" class="pk-group'+(x.key===g.key?' on':'')+'" onclick="planSelectGroup(this.dataset.key)" data-key="'+e(x.key)+'"><b>'+x.grade+' класс</b><span>'+e(multiSubject?(x.subject||'без предмета'):(x.classes.map(c=>c.name).join(' · ')||'нет классов'))+'</span></button>').join('')+'</div>';
  let themes=planThemes(g);
  if(!themes.length){
    return '<div class="plan-wrap">'+top+tabs+'<div class="card pk-card pk-empty">'+icon('planning','pk-empty-icon')+
      '<h2>КТП для '+g.grade+' классов'+(g.subject?' · '+e(g.subject):'')+' пока нет</h2>'+
      '<p class="muted">Темы добавляются один раз и сразу появляются у всей параллели'+(g.classes.length?': '+g.classes.map(c=>e(c.name)).join(', '):'')+'. Даты настраиваются отдельно для каждого класса.</p>'+
      '<div class="toolbar"><button class="primary" onclick="openKtpImport()">Импортировать федеральное КТП</button><button onclick="openKtpEditor()">Ввести темы вручную</button></div></div></div>';
  }
  return '<div class="plan-wrap">'+top+tabs+
    '<section class="card pk-card" id="pk-compare">'+planCompareHtml(g,themes)+'</section>'+
    '<section class="card pk-card" id="pk-ktp">'+planKtpHtml(g,themes)+'</section>'+
    '</div>';
}
function planSelectGroup(key){S.planGroupKey=key;S.planScroll=null;render()}
function planSelectClass(id){S.planClassId=id;render()}

/* ---- блок 1: сравнение классов ---- */
function planStatusPill(s){
  if(s.late)return '<span class="pk-pill bad">отстаёт: '+s.late+'</span>';
  if(!s.dated)return '<span class="pk-pill">даты не заданы</span>';
  if(s.ahead)return '<span class="pk-pill ok">опережает: '+s.ahead+'</span>';
  return '<span class="pk-pill ok">по плану</span>';
}
function planSetFilter(f){S.planFilter=f;S.planScroll=0;planRefreshCompare()}
function planRefreshCompare(){
  let box=document.getElementById('pk-compare'),g=planCurrentGroup();
  if(!box||!g)return;
  box.innerHTML=planCompareHtml(g,planThemes(g));
  planAfterRender();
}
function planCompareHtml(g,themes){
  if(!g.classes.length)return '<h2>Сравнение классов</h2><div class="empty">В этой параллели нет классов с предметом «'+e(g.subject)+'». Проверьте предмет и учебный год в настройках класса.</div>';
  let stats=g.classes.map(c=>planClassStats(themes,c));
  let summary='<div class="pk-summary">'+stats.map(s=>{
    let planPct=Math.round(s.due/s.total*100);
    return '<div class="pk-stat"><div class="pk-stat-top"><b>'+e(s.c.name)+'</b>'+planStatusPill(s)+'</div>'+
      '<div class="pk-stat-num">'+s.done+'<span> из '+s.total+' тем · '+s.pct+'%</span></div>'+
      '<div class="pk-bar" title="Пройдено '+s.done+', по КТП к сегодняшнему дню — '+s.due+'"><i style="width:'+s.pct+'%"></i>'+(s.dated?'<u style="left:'+planPct+'%"></u>':'')+'</div>'+
      '<div class="pk-stat-foot">'+(s.dated?'по плану к сегодня: '+s.due:'отметка плана появится после дат')+'</div></div>';
  }).join('')+'</div>';
  let filter=S.planFilter||'all';
  let rows=themes.map((t,i)=>({t,i,cells:stats.map(s=>s.cells[i])})).filter(r=>{
    let done=r.cells.filter(x=>x.state==='done').length;
    if(filter==='open')return done<r.cells.length;
    if(filter==='diff')return done>0&&done<r.cells.length;
    return true;
  });
  let filters=[['all','Все темы'],['open','Не пройденные'],['diff','Расхождения']].map(f=>'<button type="button" class="'+(filter===f[0]?'on':'')+'" aria-pressed="'+(filter===f[0])+'" onclick="planSetFilter(\''+f[0]+'\')">'+f[1]+'</button>').join('');
  let legend='<div class="pk-legend"><span><i class="s-done">'+icon('check')+'</i>пройдено</span><span><i class="s-planned">◷</i>урок запланирован</span><span><i class="s-late">!</i>срок по КТП прошёл</span><span><i class="s-pending"></i>впереди</span></div>';
  let body=rows.map(r=>'<tr data-open="'+(r.cells.some(x=>x.state!=='done')?1:0)+'"><th scope="row" class="pk-theme"><span class="pk-num">'+(r.i+1)+'</span><span>'+e(r.t.theme)+'</span></th>'+
    r.cells.map((x,j)=>{
      let c=g.classes[j];
      let mark={done:icon('check')+'',planned:'◷',late:'!',current:'●',pending:''}[x.state];
      let text=x.date?fmtDateShort(x.date):(x.manual&&x.state==='done'?'отмечено':'');
      let title=c.name+' · '+PLAN_STATE_LABEL[x.state]+(x.ktpDate?' · по КТП '+fmtDate(x.ktpDate):'')+(x.lessons.length?' · нажмите, чтобы открыть урок':x.state==='done'?' · нажмите, чтобы снять отметку':' · нажмите, чтобы отметить пройденной');
      return '<td><button type="button" class="pk-cell s-'+x.state+'" title="'+e(title)+'" aria-label="'+e(title)+'" onclick="planCellClick(\''+r.t.id+'\',\''+c.id+'\')">'+(mark?'<b>'+mark+'</b>':'')+'<span>'+text+'</span></button></td>';
    }).join('')+'</tr>').join('');
  return '<div class="pk-head"><div><h2>Сравнение классов</h2><div class="muted small">'+g.grade+' классы'+(g.subject?' · '+e(g.subject):'')+'. Пройденные темы отмечаются сами, когда проведён связанный с темой урок.</div></div><div class="pk-seg">'+filters+'</div></div>'+
    summary+legend+
    (rows.length?'<div class="pk-scroll" id="pk-scroll"><table class="pk-matrix" style="min-width:'+(260+g.classes.length*92)+'px"><thead><tr><th class="pk-theme">Тема по КТП</th>'+g.classes.map(c=>'<th class="pk-class">'+e(c.name)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>':
      '<div class="empty">'+(filter==='diff'?'Расхождений нет — классы идут одинаково.':'Все темы пройдены.')+'</div>');
}
function planCellClick(ktpId,classId){
  let x=planCell(ktpId,classId);
  if(x.lessons.length){openLessonModal((x.lesson||x.lessons[0]).id);return}
  let i=D.planStatus.findIndex(s=>s.ktpId===ktpId&&s.classId===classId);
  let wasDone=i>=0&&D.planStatus[i].status==='done';
  if(i>=0)D.planStatus.splice(i,1);
  if(!wasDone)D.planStatus.push({ktpId,classId,status:'done'});
  save();planRefreshCompare();
}
/* Положение прокрутки таблицы сохраняется; при первом открытии — к первой непройденной теме. */
function planAfterRender(){
  let box=document.getElementById('pk-scroll');if(!box)return;
  if(S.planScroll==null){
    let row=box.querySelector('tr[data-open="1"]');
    if(row){let prev=row.previousElementSibling||row;S.planScroll=Math.max(0,prev.offsetTop-box.querySelector('thead').offsetHeight);}
    else S.planScroll=0;
  }
  box.scrollTop=S.planScroll;
  box.onscroll=()=>{S.planScroll=box.scrollTop};
}

/* ---- блок 2: КТП ---- */
function planKtpHtml(g,themes){
  let c=g.classes.find(x=>x.id===S.planClassId)||g.classes[0]||null;
  if(c)S.planClassId=c.id;
  let head='<div class="pk-head"><div><h2>Календарно-тематическое планирование</h2><div class="muted small">Список тем общий для параллели · тем: '+themes.length+'</div></div>'+
    '<div class="toolbar">'+editTextBtn('openKtpEditor()','Редактировать темы')+'<button class="primary" onclick="openKtpImport()">Импорт федерального КТП</button></div></div>';
  let classBar='';
  if(c){
    let dated=themes.filter(t=>planDate(t.id,c.id)).length;
    classBar='<div class="pk-classbar"><div class="pk-seg" aria-label="Класс">'+g.classes.map(x=>'<button type="button" class="'+(x.id===c.id?'on':'')+'" aria-pressed="'+(x.id===c.id)+'" onclick="planSelectClass(\''+x.id+'\')">'+e(x.name)+'</button>').join('')+'</div>'+
      '<span class="muted small" id="pk-dated">Даты заданы: '+dated+' из '+themes.length+'</span>'+
      '<div class="toolbar"><button onclick="openPlanDates(\''+c.id+'\')">Расставить даты по расписанию</button>'+(dated?'<button onclick="planClearDates(\''+c.id+'\')">Очистить даты</button>':'')+'</div></div>';
  }
  let rows=themes.map((t,i)=>{
    let en=c&&planEntry(t.id,c.id)||{};
    let lessons=c?planLinkedLessons(t.id,c.id):[];
    let mats=(en.materials||[]).filter(id=>M(id)).length;
    return '<tr><td class="pk-col-num">'+(i+1)+'</td><td class="pk-col-theme">'+e(t.theme)+'</td>'+
      (c?'<td class="pk-col-date"><input type="date" class="pk-input'+(en.date?'':' blank')+'" aria-label="Дата темы '+(i+1)+' для '+e(c.name)+'" value="'+e(en.date||'')+'" onchange="planSetDate(\''+t.id+'\',\''+c.id+'\',this)" onblur="planRefreshCompare()"></td>'+
        '<td class="pk-col-lesson">'+(lessons.map(l=>'<button type="button" class="pk-lesson'+(lessonHasOccurred(l)?' held':'')+'" onclick="openLessonModal(\''+l.id+'\')" title="Открыть урок">'+fmtDateShort(l.date)+'</button>').join('')||'<span class="muted">—</span>')+'</td>'+
        '<td class="pk-col-note"><input class="pk-input" placeholder="—" aria-label="Примечание" value="'+e(en.note||'')+'" onchange="planSetNote(\''+t.id+'\',\''+c.id+'\',this.value)"></td>'+
        '<td class="pk-col-mat"><button type="button" class="pk-mat'+(mats?' has':'')+'" onclick="planOpenAttach(\''+t.id+'\',\''+c.id+'\')" title="Материалы">'+icon('materials')+(mats?'<span>'+mats+'</span>':'')+'</button></td>':'')+
      '</tr>';
  }).join('');
  return head+classBar+'<div class="pk-table-wrap"><table class="pk-table'+(c?'':' noclass')+'"><thead><tr><th class="pk-col-num">№</th><th class="pk-col-theme">Тема</th>'+
    (c?'<th class="pk-col-date">Дата · '+e(c.name)+'</th><th class="pk-col-lesson">Уроки</th><th class="pk-col-note">Примечание</th><th class="pk-col-mat" aria-label="Материалы"></th>':'')+
    '</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
/* Без полной перерисовки, чтобы не сбивать фокус во время ввода даты */
function planSetDate(ktpId,classId,input){
  planEntry(ktpId,classId,true).date=input.value||'';
  input.classList.toggle('blank',!input.value);
  save();
  let themes=planThemesForClass(classId),el=document.getElementById('pk-dated');
  if(el)el.textContent='Даты заданы: '+themes.filter(t=>planDate(t.id,classId)).length+' из '+themes.length;
}
function planSetNote(ktpId,classId,value){planEntry(ktpId,classId,true).note=value.trim();save()}
async function planClearDates(classId){
  let c=C(classId);if(!c||!await uiConfirm('Очистить все даты КТП для класса '+c.name+'?'))return;
  D.planEntries.forEach(x=>{if(x.classId===classId)x.date=''});
  save();render();
}

/* ---- редактор тем ---- */
function openKtpEditor(){
  let g=planCurrentGroup();if(!g)return;
  S.ktpEdit={key:g.key,grade:g.grade,subject:g.subject,year:planYear(),paste:'',themes:planThemes(g).map(t=>({id:t.id,theme:t.theme}))};
  renderKtpEditor();
}
function renderKtpEditor(){
  let s=S.ktpEdit;
  let old=document.querySelector('#modal .modal'),top=old&&old.querySelector('.ktp-editor')?old.scrollTop:0;
  let rows=s.themes.map((t,i)=>'<div class="ktp-edit-row"><span class="pk-num">'+(i+1)+'</span><input value="'+e(t.theme)+'" aria-label="Тема '+(i+1)+'" oninput="S.ktpEdit.themes['+i+'].theme=this.value">'+
    moveBtns('ktpMoveTheme('+i+',-1)','ktpMoveTheme('+i+',1)',i,s.themes.length)+
    iconBtn('close','ktpDeleteTheme('+i+')','Удалить','danger')+'</div>').join('');
  setModalHtml('Темы КТП · '+s.grade+' класс'+(s.subject?' · '+e(s.subject):''),
    '<div class="ktp-editor">'+(rows||'<div class="muted small">Тем пока нет.</div>')+
    '<div class="toolbar" style="margin-top:10px"><button type="button" onclick="ktpAddTheme()">'+icon('plus')+'Добавить тему</button></div>'+
    '<label>Вставить список из Word или Excel — каждая строка станет темой</label>'+
    '<textarea id="ktp-paste" style="min-height:100px" oninput="S.ktpEdit.paste=this.value">'+e(s.paste)+'</textarea>'+
    '<div class="toolbar" style="margin-top:8px"><button type="button" onclick="ktpAppendPaste()">Добавить из списка</button></div>'+
    '<div class="toolbar ktp-editor-foot"><button class="primary" onclick="ktpSaveEditor()">Сохранить</button><button onclick="closeModal()">Отмена</button></div></div>',true);
  let modal=document.querySelector('#modal .modal');if(modal)modal.scrollTop=top;
}
function ktpMoveTheme(i,dir){let a=S.ktpEdit.themes,j=i+dir;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];renderKtpEditor()}
function ktpDeleteTheme(i){S.ktpEdit.themes.splice(i,1);renderKtpEditor()}
function ktpAddTheme(){
  S.ktpEdit.themes.push({id:null,theme:''});renderKtpEditor();
  let inputs=document.querySelectorAll('.ktp-edit-row input');
  if(inputs.length)inputs[inputs.length-1].focus();
}
function ktpParseText(text){return String(text||'').split(/\r\n|\r|\n/).map(l=>l.split('\t')[0].trim()).filter(Boolean)}
function ktpAppendPaste(){
  let list=ktpParseText(S.ktpEdit.paste);
  if(!list.length){uiAlert('Вставьте список тем в поле.');return}
  list.forEach(theme=>S.ktpEdit.themes.push({id:null,theme}));
  S.ktpEdit.paste='';renderKtpEditor();
}
/* Заменяет список тем группы. Темы с прежним id сохраняют даты, отметки и связи с уроками. */
function planReplaceThemes(g,year,list){
  let old=planThemes(g,year);
  let keep=new Set(list.map(t=>t.id).filter(Boolean));
  let removed=new Set(old.filter(t=>!keep.has(t.id)).map(t=>t.id));
  D.planKtp=D.planKtp.filter(k=>!removed.has(k.id));
  D.planStatus=D.planStatus.filter(x=>!removed.has(x.ktpId));
  D.planEntries=D.planEntries.filter(x=>!removed.has(x.ktpId));
  list.forEach((t,i)=>{
    let k=t.id&&D.planKtp.find(x=>x.id===t.id);
    if(k){k.theme=t.theme;k.order=i+1;}
    else D.planKtp.push({id:uid(),academicYear:year,gradeNumber:g.grade,subject:g.subject,theme:t.theme,order:i+1});
  });
}
function planUsedCount(ids){
  let set=new Set(ids);
  return D.lessons.filter(l=>set.has(l.ktpId)).length+D.planStatus.filter(x=>set.has(x.ktpId)).length+
    D.planEntries.filter(x=>set.has(x.ktpId)&&(x.date||x.note||(x.materials||[]).length)).length;
}
async function ktpSaveEditor(){
  let s=S.ktpEdit;
  let list=s.themes.map(t=>({id:t.id,theme:t.theme.trim()})).filter(t=>t.theme);
  let keep=new Set(list.map(t=>t.id));
  let removed=planThemes(s,s.year).filter(t=>!keep.has(t.id)).map(t=>t.id);
  if(planUsedCount(removed)&&!await uiConfirm('У удаляемых тем есть даты, отметки или связанные уроки — эти данные тем пропадут (сами уроки останутся). Сохранить?'))return;
  planReplaceThemes(s,s.year,list);
  S.planScroll=null;
  save();closeModal();render();
}

/* ===================== ИМПОРТ ФЕДЕРАЛЬНЫХ ПРОГРАММ ИЗ РЕПОЗИТОРИЯ =====================
   Программы хранятся в public/programs/ как JSON-файлы. Код автоматически сканирует
   репозиторий через GitHub API и подхватывает все JSON-файлы — добавление новой
   программы сводится к созданию нового файла, правки кода не требуют. */
const FED_REPO_OWNER='nmchv';
const FED_REPO_NAME='teacher_diary';
const FED_PROGRAMS_DIR='public/programs';

async function fedListProgramFiles(){
  let branches=['main','master'];
  let lastErr;
  for(let br of branches){
    let url=`https://api.github.com/repos/${FED_REPO_OWNER}/${FED_REPO_NAME}/git/trees/${br}?recursive=1`;
    let resp;
    try{resp=await fetch(url);}
    catch(err){lastErr=err;continue;}
    if(!resp.ok){lastErr=new Error('HTTP '+resp.status);continue;}
    let data;
    try{data=await resp.json();}catch(err){lastErr=err;continue;}
    let files=(data.tree||[]).filter(item=>
      item.type==='blob'&&
      item.path.startsWith(FED_PROGRAMS_DIR+'/')&&
      item.path.toLowerCase().endsWith('.json')
    );
    return files.map(item=>item.path);
  }
  throw lastErr||new Error('Не удалось получить список файлов из репозитория.');
}

async function fedLoadIndex(){
  let files;
  try{files=await fedListProgramFiles();}
  catch(err){
    // Запасной список из index.json, если GitHub API недоступен (например, исчерпан лимит запросов)
    try{
      let resp=await fetch('public/programs/index.json?t='+Date.now());
      if(!resp.ok)throw err;
      files=(await resp.json()).map(p=>'public/programs/'+p.file);
    }catch(e2){throw err}
  }
  if(!files.length)throw new Error('В репозитории не найдено файлов программ.');

  let programs=[];
  for(let file of files){
    try{
      let data=await fedLoadProgram(file);
      let themes=data.themes||data.topics||[];
      if(!Array.isArray(themes)||!themes.length)continue;
      programs.push({
        id:file.replace(/\//g,'-').replace('.json',''),
        file:file,
        name:data.name||'Без названия',
        subject:data.subject||'Предмет',
        grade:data.grade||null,
        themeCount:themes.length,
        hours:data.totals&&data.totals.practical_hours!=null?Math.round(data.totals.practical_hours):(data.hours||'—'),
        themes:themes
      });
    }catch(e){
      // пропускаем битые файлы
    }
  }
  if(!programs.length)throw new Error('В репозитории не найдено корректных программ с темами.');
  return programs;
}

async function fedLoadProgram(file){
  let url = file.startsWith('public/programs/') ? file : ('public/programs/'+file);
  let resp;
  try{resp=await fetch(url+'?t='+Date.now());}
  catch(err){throw new Error('Не удалось загрузить файл программы.');}
  if(!resp.ok)throw new Error('Файл программы не найден на сервере.');
  let data;
  try{data=await resp.json();}catch(err){throw new Error('Некорректный JSON в файле программы.');}
  return data;
}

function fedNormalizeThemes(p){
  if(!p||typeof p!=='object')throw new Error('Программа не содержит данных.');
  let themes=p.themes||p.topics;
  if(!Array.isArray(themes)||!themes.length)throw new Error('В программе нет тем для импорта.');
  return themes.map((t,i)=>{
    let name,order;
    if(t&&typeof t==='object'){
      name=String(t.theme||t.title||'').trim();
      order=t.order!=null?t.order:t.number!=null?t.number:i+1;
    }else{
      name=String(t||'').trim();order=i+1;
    }
    if(!name)throw new Error('Тема №'+(i+1)+' задана без названия.');
    return{order:Number(order),theme:name};
  }).sort((a,b)=>a.order-b.order||a.theme.localeCompare(b.theme,'ru'));
}

/* ---- импорт федерального КТП — сразу на всю параллель ---- */
let fedCache=null;
function openKtpImport(){
  let g=planCurrentGroup();if(!g)return;
  S.federalImport={group:{key:g.key,grade:g.grade,subject:g.subject,classes:g.classes},year:planYear(),selected:null};
  if(fedCache){renderKtpImport();return}
  setModalHtml('Импорт федерального КТП','<div class="muted" style="padding:20px 0" id="fed-loading">Загрузка программ из репозитория…</div>',true);
  fedLoadIndex().then(list=>{
    fedCache=list;
    if(document.getElementById('fed-loading'))renderKtpImport();
  }).catch(err=>{
    if(document.getElementById('fed-loading')){uiAlert(err.message);closeModal();}
  });
}
function renderKtpImport(){
  let s=S.federalImport,g=s.group;
  let progs=fedCache.filter(p=>Number(p.grade)===g.grade).sort((a,b)=>(planSameSubject(b.subject,g.subject)-planSameSubject(a.subject,g.subject))||a.subject.localeCompare(b.subject,'ru'));
  if(!s.selected){let match=progs.find(p=>planSameSubject(p.subject,g.subject));if(match)s.selected=match.id;}
  let sel=progs.find(p=>p.id===s.selected)||null;
  let existing=planThemes(g,s.year).length;
  let list=progs.map(p=>'<label class="fed-item'+(p.id===s.selected?' on':'')+'"><input type="radio" name="fed-prog" '+(p.id===s.selected?'checked':'')+' onchange="S.federalImport.selected=\''+e(p.id)+'\';renderKtpImport()"><span><b>'+e(p.subject)+' · '+e(p.grade)+' класс</b><span class="muted small">'+e(p.name)+' · тем: '+p.themes.length+'</span></span></label>').join('');
  let preview=sel?'<details class="fed-preview"><summary>Посмотреть темы</summary><ol>'+fedNormalizeThemes(sel).map(t=>'<li>'+e(t.theme)+'</li>').join('')+'</ol></details>':'';
  setModalHtml('Импорт федерального КТП',
    '<div class="fed-target">Темы получит вся параллель: <b>'+(g.classes.map(c=>e(c.name)).join(', ')||g.grade+' классы')+'</b>'+(g.subject?' · '+e(g.subject):'')+'</div>'+
    (list||'<div class="empty">Для '+g.grade+' класса в репозитории нет федеральных программ.</div>')+preview+
    (sel&&existing?'<div class="notice" style="margin-top:12px">Сейчас в КТП тем: '+existing+'. «Заменить» сохранит даты, отметки и связи с уроками у тем с совпадающими названиями.</div>':'')+
    '<div class="toolbar" style="margin-top:14px">'+(sel?(existing?'<button class="primary" onclick="doKtpImport(\'replace\')">Заменить КТП</button><button onclick="doKtpImport(\'append\')">Добавить в конец</button>':'<button class="primary" onclick="doKtpImport(\'replace\')">Импортировать для всей параллели</button>'):'')+'<button onclick="closeModal()">Отмена</button></div>',true);
}
async function doKtpImport(mode){
  let s=S.federalImport,g=s.group;
  let prog=fedCache.find(p=>p.id===s.selected);if(!prog){uiAlert('Выберите программу.');return}
  let names;
  try{names=fedNormalizeThemes(prog).map(t=>t.theme)}catch(err){uiAlert(err.message);return}
  let old=planThemes(g,s.year),list;
  if(mode==='append')list=old.map(t=>({id:t.id,theme:t.theme})).concat(names.map(theme=>({id:null,theme})));
  else{
    let used=new Set();
    list=names.map(theme=>{
      let m=old.find(t=>!used.has(t.id)&&planSameSubject(t.theme,theme));
      if(m)used.add(m.id);
      return {id:m?m.id:null,theme};
    });
    let removed=old.filter(t=>!used.has(t.id)).map(t=>t.id);
    if(planUsedCount(removed)&&!await uiConfirm('У части тем, которых нет в новой программе, есть даты, отметки или связанные уроки — эти данные пропадут (сами уроки останутся). Заменить?'))return;
  }
  planReplaceThemes(g,s.year,list);
  S.planScroll=null;
  save();closeModal();render();
}

/* ---- расстановка дат по расписанию класса ---- */
/* Сколько уроков класса приходится на каждый день недели */
function planWeekPattern(c){
  let counts=[0,0,0,0,0,0];
  (c.recurringSlots||[]).forEach(s=>{if(s.day>=0&&s.day<6)counts[s.day]++});
  return counts;
}
function planCalendarFor(c){
  let saved=D.planCalendar[c.id]||{};
  let quarters=(D.settings.quarters||[]).filter(q=>q.startDate&&q.endDate);
  let y=parseInt(planYear(),10)||new Date().getFullYear();
  let other=Object.values(D.planCalendar).find(x=>x.academicYear===planYear()&&(x.holidays||[]).length);
  let pattern=saved.pattern;
  if(!pattern){
    pattern=planWeekPattern(c);
    if(!pattern.some(Boolean)&&saved.lessonDays&&saved.startDate)pattern=PLAN_WEEKDAYS.map((_,i)=>saved.lessonDays.includes(i)?1:0);
  }
  let sameYear=!saved.academicYear||saved.academicYear===planYear();
  return {academicYear:planYear(),pattern:pattern.slice(),
    startDate:sameYear&&saved.startDate||quarters.map(q=>q.startDate).sort()[0]||(y+'-09-01'),
    endDate:sameYear&&saved.endDate||(y+1)+'-05-31',
    holidays:JSON.parse(JSON.stringify(sameYear&&saved.holidays||other&&other.holidays||[]))};
}
/* Перерывы между соседними четвертями — каникулы */
function planQuarterGaps(){
  let q=(D.settings.quarters||[]).filter(x=>x.startDate&&x.endDate).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  let gaps=[];
  for(let i=1;i<q.length;i++){
    let from=addDays(q[i-1].endDate,1),to=addDays(q[i].startDate,-1);
    if(from<=to)gaps.push({startDate:from,endDate:to});
  }
  return gaps;
}
/* Список учебных слотов: дата повторяется столько раз, сколько уроков в этот день */
function planSlots(cal){
  let out=[];
  if(!cal.startDate||!cal.endDate||cal.startDate>cal.endDate)return out;
  let c=C(S.planDatesClass);
  let off=planQuarterGaps().concat(cal.holidays.filter(h=>h.startDate).map(h=>({startDate:h.startDate,endDate:h.endDate||h.startDate})));
  for(let d=cal.startDate,n=0;d<=cal.endDate&&n<500;d=addDays(d,1),n++){
    let day=dayIndexOfDate(d),count=day<6?(+cal.pattern[day]||0):0;
    if(!count||off.some(p=>d>=p.startDate&&d<=p.endDate))continue;
    let periods=(c&&c.recurringSlots||[]).filter(s=>s.day===day).map(s=>s.period);
    for(let i=0;i<count;i++)if(!findBlock(d,periods[i]||null))out.push(d);
  }
  return out;
}
function openPlanDates(classId){
  let c=C(classId);if(!c)return;
  S.planDatesClass=classId;
  S.planDates=planCalendarFor(c);
  renderPlanDates();
}
function renderPlanDates(){
  let c=C(S.planDatesClass),cal=S.planDates;
  let fromSchedule=planWeekPattern(c).some(Boolean);
  let days=PLAN_WEEKDAYS.map((d,i)=>'<label class="pk-day"><span>'+d+'</span><select onchange="S.planDates.pattern['+i+']=+this.value;planDatesSummary()">'+[0,1,2,3].map(n=>'<option value="'+n+'"'+(+cal.pattern[i]===n?' selected':'')+'>'+(n||'—')+'</option>').join('')+'</select></label>').join('');
  let holidays=cal.holidays.map((h,i)=>'<div class="pk-holiday"><input placeholder="Название" value="'+e(h.name||'')+'" oninput="S.planDates.holidays['+i+'].name=this.value"><input type="date" aria-label="Начало" value="'+e(h.startDate||'')+'" onchange="S.planDates.holidays['+i+'].startDate=this.value;planDatesSummary()"><input type="date" aria-label="Окончание" value="'+e(h.endDate||'')+'" onchange="S.planDates.holidays['+i+'].endDate=this.value;planDatesSummary()"><button type="button" class="danger" title="Удалить" onclick="S.planDates.holidays.splice('+i+',1);renderPlanDates()">'+icon('close')+'</button></div>').join('');
  setModalHtml('Даты КТП · '+e(c.name),
    '<div class="row"><div><label>С какой даты</label><input type="date" value="'+e(cal.startDate)+'" onchange="S.planDates.startDate=this.value;planDatesSummary()"></div><div><label>По какую дату</label><input type="date" value="'+e(cal.endDate)+'" onchange="S.planDates.endDate=this.value;planDatesSummary()"></div></div>'+
    '<label>Уроков в каждый день недели'+(fromSchedule?' (по расписанию класса)':'')+'</label><div class="pk-days">'+days+'</div>'+
    '<label>Каникулы и неучебные дни (для одного дня достаточно даты начала)</label>'+holidays+
    '<div class="toolbar"><button type="button" onclick="S.planDates.holidays.push({name:\'\',startDate:\'\',endDate:\'\'});renderPlanDates()">'+icon('plus')+'Период</button></div>'+
    '<div class="muted small" style="margin-top:8px">Перерывы между четвертями из настроек и заблокированные периоды расписания пропускаются автоматически.</div>'+
    '<div id="pk-dates-summary"></div>'+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="planApplyDates()">Расставить даты</button><button onclick="closeModal()">Отмена</button></div>',true);
  planDatesSummary();
}
function planDatesSummary(){
  let box=document.getElementById('pk-dates-summary');if(!box)return;
  let themes=planThemesForClass(S.planDatesClass),slots=planSlots(S.planDates);
  let used=Math.min(slots.length,themes.length);
  let html='<div class="pk-dates-result">Тем: <b>'+themes.length+'</b> · учебных уроков в периоде: <b>'+slots.length+'</b>';
  if(used)html+=' · с '+fmtDate(slots[0])+' по '+fmtDate(slots[used-1]);
  if(themes.length>slots.length)html+='<div class="danger">Без даты останутся темы: '+(themes.length-slots.length)+'</div>';
  html+='</div>';
  if(used)html+='<details class="fed-preview"><summary>Предпросмотр</summary><ol>'+themes.map((t,i)=>'<li><b>'+(slots[i]?fmtDate(slots[i]):'без даты')+'</b> — '+e(t.theme)+'</li>').join('')+'</ol></details>';
  box.innerHTML=html;
}
async function planApplyDates(){
  let classId=S.planDatesClass,cal=S.planDates;
  let themes=planThemesForClass(classId),slots=planSlots(cal);
  if(!slots.length){uiAlert('Нет ни одного учебного дня. Проверьте период и дни недели.');return}
  if(themes.some(t=>planDate(t.id,classId))&&!await uiConfirm('Существующие даты КТП этого класса будут заменены. Продолжить?'))return;
  themes.forEach((t,i)=>{planEntry(t.id,classId,true).date=slots[i]||''});
  D.planCalendar[classId]=cal;
  save();closeModal();render();
}

/* ---- материалы темы (свои у каждого класса) ---- */
function planOpenAttach(ktpId,classId){
  let en=planEntry(ktpId,classId)||{};
  let have=(en.materials||[]).map(id=>M(id)).filter(Boolean);
  let args='\''+ktpId+'\',\''+classId+'\'';
  let t=D.planKtp.find(k=>k.id===ktpId),c=C(classId);
  setModalHtml('Материалы темы',
    '<div class="muted small" style="margin-bottom:10px">'+e(c?c.name:'')+' · '+e(t?t.theme:'')+'</div>'+
    '<div class="toolbar" style="margin-bottom:10px"><button onclick="document.getElementById(\'pl-upload\').click()">Загрузить файл</button>'+
    '<input id="pl-upload" type="file" multiple hidden onchange="planUploadFiles('+args+',this)">'+
    '<button onclick="planOpenAddLink('+args+')">'+icon('link')+'Ссылка</button><button onclick="planPickLibrary('+args+')">Из библиотеки</button></div>'+
    '<div class="materials-list">'+(have.map(m=>'<div class="m"><span>'+matIconOf(m)+' '+e(m.filename)+'</span><span class="toolbar" style="flex:0 0 auto"><button onclick="openMaterial(\''+m.id+'\')">Открыть</button><button class="danger" onclick="planDetachMaterial('+args+',\''+m.id+'\')">Убрать</button></span></div>').join('')||'<div class="empty small">Материалов нет</div>')+'</div>'+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="closeModal();render()">Готово</button></div>');
}
function planAddMaterial(ktpId,classId,mid){
  let en=planEntry(ktpId,classId,true);
  en.materials=en.materials||[];
  if(!en.materials.includes(mid))en.materials.push(mid);
}
async function planUploadFiles(ktpId,classId,input){
  for(let f of input.files){
    let mid=uid();if(!await fileStoreTryPut(mid,f))break;
    D.materials.push({id:mid,filename:f.name,category:C(classId)?C(classId).name:'Без категории',mimeType:f.type,size:f.size,createdAt:new Date().toISOString()});
    planAddMaterial(ktpId,classId,mid);
  }
  save();render();planOpenAttach(ktpId,classId);
}
function planOpenAddLink(ktpId,classId){
  let c=C(classId);
  setModalHtml('Добавить ссылку',
    '<label>Название</label><input id="pl-link-name" placeholder="Видео по теме">'+
    '<label>Ссылка (URL)</label><input id="pl-link-url" placeholder="https://...">'+
    '<label>Категория</label><input id="pl-link-cat" value="'+e(c?c.name:'')+'">'+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="planSaveAddLink(\''+ktpId+'\',\''+classId+'\')">Добавить</button><button onclick="planOpenAttach(\''+ktpId+'\',\''+classId+'\')">Отмена</button></div>');
}
function planSaveAddLink(ktpId,classId){
  let name=document.getElementById('pl-link-name').value.trim();let url=document.getElementById('pl-link-url').value.trim();
  if(!name||!url){uiAlert('Укажите название и ссылку.');return}
  if(!/^https?:\/\//i.test(url))url='https://'+url;
  let mid=uid();D.materials.push({id:mid,filename:name,category:document.getElementById('pl-link-cat').value.trim()||'Без категории',isLink:true,url,mimeType:'',size:0,createdAt:new Date().toISOString()});
  planAddMaterial(ktpId,classId,mid);save();render();planOpenAttach(ktpId,classId);
}
function planPickLibrary(ktpId,classId){
  let have=new Set((planEntry(ktpId,classId)||{}).materials||[]);
  let avail=D.materials.filter(m=>!have.has(m.id));
  let args='\''+ktpId+'\',\''+classId+'\'';
  setModalHtml('Выбрать из библиотеки',(avail.length?
    '<div class="materials-list">'+avail.map(m=>'<label class="m" style="cursor:pointer"><span style="display:flex;align-items:center;gap:8px"><input type="checkbox" class="pll-cb" value="'+m.id+'" style="width:auto">'+matIconOf(m)+' '+e(m.filename)+' <span class="muted small">('+e(m.category||'')+')</span></span></label>').join('')+'</div>':'<div class="empty">В библиотеке нет файлов.</div>')+
    '<div class="toolbar" style="margin-top:12px">'+(avail.length?'<button class="primary" onclick="planSaveLibrary('+args+')">Добавить выбранные</button>':'')+'<button onclick="planOpenAttach('+args+')">Назад</button></div>');
}
function planSaveLibrary(ktpId,classId){
  document.querySelectorAll('.pll-cb').forEach(cb=>{if(cb.checked)planAddMaterial(ktpId,classId,cb.value)});
  save();render();planOpenAttach(ktpId,classId);
}
function planDetachMaterial(ktpId,classId,mid){
  let en=planEntry(ktpId,classId);if(!en)return;
  en.materials=(en.materials||[]).filter(x=>x!==mid);save();render();planOpenAttach(ktpId,classId);
}
