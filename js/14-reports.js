/* ===================== СВОДНЫЕ ВЕДОМОСТИ (НЕСКОЛЬКО КЛАССОВ) ===================== */
function reportsClassList(){
  if(S.tutorMode){
    return tutorStudentsList().map(s=>({id:s.id,name:studentFio(s),subject:'',type:'tutor',gradeNumber:null,gradeLetter:''}));
  }
  return sortedClasses(D.classes.filter(c=>c.type!=='club')).concat(sortedClasses(D.classes.filter(c=>c.type==='club')))
}
/* если выбран и кружок, и его подгруппа — подгруппа уже входит в кружок, второй раз её не печатаем */
function reportsDedupe(list){
 let ids=new Set(list.map(c=>c.id));
 return list.filter(c=>{let p=c.parentClubId,guard=0;while(p&&guard++<20){if(ids.has(p))return false;let pc=C(p);p=pc?pc.parentClubId:null}return true});
}
function reportsSelectedClasses(){return reportsClassList().filter(c=>S.reportsSelClasses.has(c.id))}
function toggleReportClass(id){if(S.reportsSelClasses.has(id))S.reportsSelClasses.delete(id);else S.reportsSelClasses.add(id);reportsRender()}
function selectAllReportClasses(){S.reportsSelClasses=new Set(reportsClassList().map(c=>c.id));reportsRender()}
function clearReportClasses(){S.reportsSelClasses=new Set();reportsRender()}
function setReportLessonDate(id,v){S.reportsLessonDates[id]=v}
function reportClassCard(c,showSubject){
  let on=S.reportsSelClasses.has(c.id);
  let sub=showSubject&&c.subject?'<span class="rp-card-sub">'+e(c.subject)+'</span>':'';
  return '<label class="rp-card'+(on?' on':'')+'" title="'+e(c.name+(c.subject?' · '+c.subject:''))+'"><input type="checkbox" data-rp="c-'+c.id+'" '+(on?'checked':'')+' onchange="toggleReportClass(\''+c.id+'\')"><span class="rp-card-name">'+e(c.name)+'</span>'+sub+'</label>';
}
function reportGradeKey(c){return c.type==='tutor'?'tutor':(c.type==='club'?'club':(c.gradeNumber==null?'other':String(c.gradeNumber)))}
function toggleReportGrade(k){
 let list=reportsClassList().filter(c=>reportGradeKey(c)===k);
 let all=list.every(c=>S.reportsSelClasses.has(c.id));
 list.forEach(c=>{if(all)S.reportsSelClasses.delete(c.id);else S.reportsSelClasses.add(c.id)});
 reportsRender();
}
function reportsPlural(n,one,few,many){
 let d=n%10,h=n%100;
 return n+' '+(d===1&&h!==11?one:(d>=2&&d<=4&&(h<12||h>14)?few:many));
}
/* Перерисовка с сохранением фокуса — чтобы с клавиатуры можно было отмечать классы подряд */
function reportsRender(){
 let k=document.activeElement&&document.activeElement.getAttribute('data-rp');
 render();
 if(k){let el=document.querySelector('[data-rp="'+k+'"]');if(el)el.focus({preventScroll:true})}
}
/* Параллели стоят колонками рядом, как в сетке журнала; кружки — отдельной строкой */
function reportsClassesWidgetHtml(){
 let classes=reportsClassList();
 let groups={},order=[];
 classes.forEach(c=>{let k=reportGradeKey(c);if(!groups[k]){groups[k]=[];order.push(k)}groups[k].push(c)});
 let sel=S.reportsSelClasses;
 /* предмет на карточке нужен, только если у классов он разный; у кружков — всегда */
 let showSubject=new Set(classes.filter(c=>c.type!=='club').map(c=>c.subject).filter(Boolean)).size>1;
 let head=(k,label,title)=>{
  let on=groups[k].every(c=>sel.has(c.id));
  return '<button type="button" class="rp-head'+(on?' on':'')+'" data-rp="g-'+k+'" aria-pressed="'+on+'" onclick="toggleReportGrade(\''+k+'\')" title="'+title+'">'+label+'</button>';
 };
 let cells=k=>groups[k].map(c=>reportClassCard(c,showSubject||k==='club')).join('');
 let quick=(fn,label)=>'<button type="button" class="rp-link" data-rp="'+fn+'" onclick="'+fn+'()">'+label+'</button>';
 let n=reportsSelectedClasses().length;
 let hasClubs=!!groups.club;
 let grades=order.filter(k=>k!=='club'&&k!=='tutor');
 let html='<section class="card rp-picker" aria-label="Классы и кружки">'+
  '<div class="rp-picker-top"><div><h2>Кого печатаем</h2>'+
   '<div class="rp-count" aria-live="polite">'+(n?'Выбрано: '+n+' из '+classes.length:'Нажмите на класс или на номер параллели')+'</div></div>'+
   '<div class="rp-quick">'+quick('selectAllReportClasses','Всё')+(hasClubs&&grades.length?quick('selectOnlyParallels','Только классы')+quick('selectOnlyClubs','Только кружки'):'')+quick('clearReportClasses','Сбросить')+'</div></div>';
 if(grades.length)html+='<div class="rp-grid">'+grades.map(k=>'<div class="rp-col">'+head(k,k==='other'?'Другие':k+' кл.','Выбрать или снять всю параллель')+cells(k)+'</div>').join('')+'</div>';
 if(hasClubs)html+='<div class="rp-row">'+head('club','Кружки','Выбрать или снять все кружки')+cells('club')+'</div>';
 if(groups.tutor)html+='<div class="rp-row">'+head('tutor','Ученики','Выбрать или снять всех учеников')+cells('tutor')+'</div>';
 return html+'</section>';
}
function reportsPeriodWidgetHtml(){
 let quarters=D.settings.quarters||[],today=toISO(new Date());
 let per=reportsPlanResolvePeriod();
 let short=d=>fmtDate(d).slice(0,5);
 let opt=(id,name,dates)=>'<button type="button" class="rp-seg'+(per===id?' on':'')+'" data-rp="p-'+id+'" aria-pressed="'+(per===id)+'" onclick="setReportsPlanPeriod(\''+id+'\')"><b>'+name+'</b><span>'+dates+'</span></button>';
 return '<div class="rp-segs" role="group" aria-label="Период">'+
   quarters.map(q=>opt(q.id,e(q.name),short(q.startDate)+' – '+short(q.endDate))).join('')+
   opt('custom','Свой период','по датам')+
  '</div>'+
  (per==='custom'?'<div class="rp-dates"><label class="rp-date"><span>С</span><input type="date" value="'+e(S.reportsPlanFrom||today)+'" onchange="S.reportsPlanFrom=this.value"></label><label class="rp-date"><span>По</span><input type="date" value="'+e(S.reportsPlanTo||today)+'" onchange="S.reportsPlanTo=this.value"></label></div>':'');
}
function selectOnlyParallels(){
  if(S.tutorMode){S.reportsSelClasses=new Set(tutorStudentsList().map(s=>s.id));reportsRender();return}
  let list=reportsClassList().filter(c=>c.type!=='club');
  S.reportsSelClasses=new Set(list.map(c=>c.id));reportsRender();
}
function selectOnlyClubs(){
  if(S.tutorMode){return}
  let list=reportsClassList().filter(c=>c.type==='club');
  S.reportsSelClasses=new Set(list.map(c=>c.id));reportsRender();
}
function commentMatches(comment,query){
 let norm=x=>String(x||'').toLowerCase().replace(/ё/g,'е');
 let c=norm(comment),toks=norm(query).split(/\s+/).filter(Boolean);
 return toks.length>0&&toks.every(t=>c.includes(t));
}
function collectCommentRows(classes,q){
 let out=[];
 let includeHS=S.reportsIncludeHomeschool!==false;
 classes.forEach(c=>{
  let ps=sortStudentsList(people(c.id),S.studentSort).filter(s=>includeHS||!s.homeschool);
  let ls=activeLessons().filter(l=>l.classId===c.id&&!l.cancelled).sort((a,b)=>a.date.localeCompare(b.date));
  let rows=[];
  ps.forEach(st=>{ls.forEach(l=>{let g=(l.grades||{})[st.id];if(g&&commentMatches(g.comment,q))rows.push({s:st,l,g,bn:((l.behaviorNotes||{})[st.id]||'').trim()})})});
  if(rows.length)out.push({c,rows});
 });
 return out;
}
function commentReportPreviewHtml(){
 let q=(S.reportsComment||'').trim();
 if(!q)return '<div class="muted small">Начните вводить — здесь сразу появятся найденные оценки. Достаточно фрагмента (например, «диагност» или «12 баллов»).</div>';
 let classes=reportsSelectedClasses();
 if(!classes.length)return '<div class="muted small">Выберите классы выше.</div>';
 let groups=collectCommentRows(classes,q);
 let flat=[];groups.forEach(g=>g.rows.forEach(r=>flat.push({c:g.c,r})));
 if(!flat.length)return '<div class="muted small">Ничего не найдено.</div>';
 let LIM=30;
 return '<div class="small" style="margin-bottom:6px"><b>Найдено оценок: '+flat.length+'</b>'+(flat.length>LIM?' <span class="muted">(показаны первые '+LIM+', в печать попадут все)</span>':'')+'</div>'+
  '<div style="overflow:auto"><table class="table"><tr><th>Класс</th><th>Ученик</th><th>Дата</th><th>Оценка</th><th>Комментарий</th></tr>'+
  flat.slice(0,LIM).map(x=>'<tr class="click" onclick="openLessonModal(\''+x.r.l.id+'\')"><td>'+e(x.c.name)+'</td><td>'+studentFio(x.r.s)+'</td><td>'+fmtDate(x.r.l.date)+'</td><td>'+e(gradeText(x.r.g))+'</td><td class="muted">'+e(x.r.g.comment||'')+'</td></tr>').join('')+'</table></div>';
}
function updateCommentReportPreview(){let el=document.getElementById('report-comment-preview');if(el)el.innerHTML=commentReportPreviewHtml()}
function printBehaviorSection(ps,ls){
 let rows=[];
 ps.forEach(st=>{ls.forEach(l=>{let bn=((l.behaviorNotes||{})[st.id]||'').trim();if(bn)rows.push({s:st,l,bn})})});
 if(!rows.length)return '';
 return '<h3 style="font-size:13px;margin-top:12px">Замечания о поведении</h3><table><tr><th>Ученик</th><th>Дата</th><th>Замечание</th></tr>'+
  rows.map(r=>'<tr><td>'+studentFio(r.s)+'</td><td>'+fmtDate(r.l.date)+'</td><td>'+e(r.bn)+'</td></tr>').join('')+'</table>';
}
/* Эскизы печатного листа: по ним видно, как будет выглядеть каждая ведомость.
   Внутри каждого что-то движется (см. .rp-sketch в styles.css), --d — задержка элемента. */
function reportSketch(kind){
 let r=(x,y,w,h,cls,d)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="1.5"'+(cls?' class="'+cls+'"':'')+(d===undefined?'':' style="--d:'+d+'s"')+'/>';
 let body=r(10,8,40,4,'ink');
 if(kind==='full'){
  /* по строкам идёт подсветка, оценки появляются одна за другой */
  body+=r(8,25.5,100,8,'band rows');
  [18,27,36,45,54].forEach((y,i)=>{body+=r(10,y,30,5,i?'':'head');[44,57,70,83,96].forEach((x,j)=>{
   let hot=i&&(i*3+j*5)%4===0;
   body+=r(x,y,10,5,!i?'head':'');if(hot)body+=r(x,y,10,5,'hot pop',(i*.7+j*.25).toFixed(2));
  })});
 }else if(kind==='plan'){
  /* темы «дописываются» строка за строкой */
  [19,31,43,55].forEach((y,i)=>{body+=r(10,y,14,5,'hot pop',i*.5)+r(30,y,[66,52,72,44][i],2.5,'ink type',i*.5)+r(30,y+5,[44,70,38,60][i],2,'type',i*.5+.25)});
 }else if(kind==='lesson'){
  /* выделение переходит от даты к дате */
  body+=r(8,15,34,48,'band cols');
  [10,43,76].forEach((x,j)=>{body+=r(x,18,30,6,'head');[28,37,46,55].forEach((y,i)=>{body+=r(x,y,19,4)+r(x+22,y,8,4,(i+j)%3===0?'hot pop':'',(i+j)%3===0?j*1.4+i*.15:undefined)})});
 }else{
  /* поиск пробегает по строкам и отмечает найденные */
  body+=r(8,16.5,100,8,'band scan');
  [19,29,39,49,59].forEach((y,i)=>{let hot=i===1||i===3;if(hot)body+=r(8,y-2.5,100,8,'band');body+=r(10,y,24,3,hot?'ink':'')+r(40,y,[48,60,36,54,42][i],3,hot?'hot found':'',hot?i*.8:undefined)});
 }
 return '<svg class="rp-sketch rp-sketch-'+kind+'" viewBox="0 0 116 68" aria-hidden="true" focusable="false"><rect class="paper" x="1" y="1" width="114" height="66" rx="5"/>'+body+'</svg>';
}
const REPORT_TYPES=[
 {id:'full',name:'Оценки и посещаемость',hint:'Все уроки за всё время',note:'По таблице на каждый класс, ученики по алфавиту. Замечания о поведении — списком под таблицей.',print:'openPrintFullReport'},
 {id:'plan',name:'План уроков',hint:'Темы и задания за период',note:'По таблице на каждый класс с датами уроков за выбранный период.',print:'openPrintQuarterPlanReport'},
 {id:'lesson',name:'Один урок по датам',hint:'Работа, прошедшая в разные дни',note:'Например, входная контрольная: укажите, когда она была в каждом классе.',print:'openPrintLessonReport'},
 {id:'comment',name:'По комментарию',hint:'Поиск по тексту у оценок',note:'Введите часть слова, несколько слов или число баллов. Регистр не важен.',print:'openPrintCommentReport'}
];
function setReportsType(id){S.reportsType=id;reportsRender()}
function reportsLessonDatesHtml(selected){
 if(!selected.length)return '';
 return '<div class="rp-dates">'+selected.map(c=>'<label class="rp-date"><span>'+e(c.name)+'</span><input type="date" value="'+e(S.reportsLessonDates[c.id]||'')+'" onchange="setReportLessonDate(\''+c.id+'\',this.value)"></label>').join('')+'</div>';
}
function reportsPanelHtml(type,selected){
 let n=selected.length,body='';
 if(type.id==='plan')body=reportsPeriodWidgetHtml()+reportsPlanControlsHtml();
 else if(type.id==='lesson')body=reportsLessonDatesHtml(selected);
 else if(type.id==='comment')body=commentInputHtml('report-comment',S.reportsComment||'',' class="rp-search" aria-label="Комментарий или его часть" oninput="S.reportsComment=this.value;updateCommentReportPreview()"')+
   '<div id="report-comment-preview" class="rp-preview">'+commentReportPreviewHtml()+'</div>';
 let homeschool=type.id==='plan'?'':'<label class="rp-switch"><input type="checkbox" data-rp="homeschool" '+(S.reportsIncludeHomeschool?'checked':'')+' onchange="S.reportsIncludeHomeschool=this.checked;updateCommentReportPreview()"><span>Вместе с учениками на домашнем и семейном обучении</span></label>';
 let who=!n?'Сначала выберите, кого печатать':reportsPlural(n,'таблица','таблицы','таблиц');
 return '<section class="card rp-panel" aria-label="'+type.name+'"><h2>'+type.name+'</h2><p class="rp-note">'+type.note+'</p>'+body+
  '<div class="rp-foot">'+homeschool+
   '<div class="rp-go"><span class="rp-count">'+who+'</span><button type="button" class="primary rp-print" data-rp="print" '+(n?'':'disabled')+' onclick="'+type.print+'()">'+icon('reports')+'<span>Напечатать</span></button></div>'+
  '</div></section>';
}
function reportsPage(){
  let classes=reportsClassList();
  if(!classes.length)return '<div class="top"><div><h1>Ведомости</h1></div></div><div class="card empty">'+(S.tutorMode?'Учеников пока нет.':'Классов пока нет.')+'</div>';
 let selected=reportsSelectedClasses();
 let type=REPORT_TYPES.find(t=>t.id===S.reportsType)||REPORT_TYPES[0];
 /* страница перерисовывается на каждый клик — смещаем фазу, чтобы анимация эскизов не начиналась заново */
 let phase=(-(performance.now()/1000)%6).toFixed(2);
 return '<div class="rp" style="--rp-phase:'+phase+'s"><div class="top"><div><h1>Ведомости</h1><div class="muted">Печать сразу по нескольким классам и кружкам</div></div></div>'+
   reportsClassesWidgetHtml()+
   '<section class="card rp-kinds" aria-label="Что печатаем"><h2>Что печатаем</h2><div class="rp-types" role="group" aria-label="Что печатаем">'+
    REPORT_TYPES.map(t=>'<button type="button" class="rp-type'+(t===type?' on':'')+'" data-rp="t-'+t.id+'" aria-pressed="'+(t===type)+'" onclick="setReportsType(\''+t.id+'\')">'+reportSketch(t.id)+'<b>'+t.name+'</b><span>'+t.hint+'</span></button>').join('')+
   '</div></section>'+
   reportsPanelHtml(type,selected)+'</div>';
}
function openPrintFullReport(){
 let classes=reportsDedupe(reportsSelectedClasses());
 if(!classes.length){alert('Выберите хотя бы один класс или кружок.');return}
 let includeHS=S.reportsIncludeHomeschool!==false;
 let body='<h1>Общая ведомость оценок и посещаемости</h1>';
 classes.forEach(c=>{
  let ps=sortStudentsList(peopleGroup(c.id),S.studentSort).filter(s=>includeHS||!s.homeschool);
  let ls=groupLessons(c.id).filter(l=>!l.cancelled).sort((a,b)=>a.date.localeCompare(b.date));
  let multi=ls.some(l=>l.classId!==c.id);
  body+='<h3>'+e(c.name)+(c.type==='club'?' (кружок)':'')+(c.subject?' · '+e(c.subject):'')+'</h3>';
  if(!ls.length){body+='<p class="muted">Занятий пока нет.</p>';return}
  body+='<table class="matrix"><tr><th>Ученик</th>'+ls.map(l=>'<th>'+fmtDateShort(l.date)+(multi&&C(l.classId)?'<br><span class="muted" style="font-weight:400">'+e(C(l.classId).name)+'</span>':'')+'</th>').join('')+'</tr>'+
   ps.map(s=>'<tr><td>'+studentFio(s)+'</td>'+ls.map(l=>{let g=(l.grades||{})[s.id];let a=(l.attendance||{})[s.id];return '<td>'+(g?e(gradeText(g)):(a==='н'?'Н':''))+'</td>'}).join('')+'</tr>').join('')+
   '</table>'+printBehaviorSection(ps,ls);
 });
 openPrintWindow(printDocTitle(classes.map(c=>c.subject),'Общая ведомость'),body);
}
/* ---- План уроков на четверть через страницу «Ведомости» ---- */
function reportsPlanResolvePeriod(){
 let quarters=D.settings.quarters||[],today=toISO(new Date());
 let per=S.reportsPlanPeriod;
 if(!per||(per!=='custom'&&!quarters.find(q=>q.id===per)))per=(quarters.find(q=>q.startDate<=today&&today<=q.endDate)||quarters[0]||{id:'custom'}).id;
 S.reportsPlanPeriod=per;
 return per;
}
function setReportsPlanPeriod(v){S.reportsPlanPeriod=v;reportsRender()}
function setReportsPlanOpt(k,v){S.reportsPlanOpts[k]=v}
/* Поля урока, кроме тех, что уже есть среди основных колонок плана */
function reportsPlanExtraFields(){
 return D.settings.fields.lesson.filter(f=>f.visible&&!['topic','homework','planText'].includes(f.key));
}
function reportsPlanControlsHtml(){
  let o=S.reportsPlanOpts;
  let chip=(k,label)=>'<label class="rp-chip'+(o[k]?' on':'')+'"><input type="checkbox" data-rp="o-'+k+'" '+(o[k]?'checked':'')+' onchange="setReportsPlanOpt(\''+k+'\',this.checked);this.parentNode.classList.toggle(\'on\',this.checked)"><span>'+e(label)+'</span></label>';
  return '<h3>Колонки в таблице</h3><div class="rp-chips">'+
    chip('num','№ урока по расписанию')+chip('topic','Тема урока')+chip('hw','Домашнее задание')+chip('plan','План урока')+
    reportsPlanExtraFields().map(f=>chip('f_'+f.key,f.label)).join('')+
   '</div><div class="rp-chips rp-chips-extra">'+chip('cancelled','Включать отменённые уроки')+'</div>';
}
function quarterPlanTableHtml(c,from,to,opts){
  let ls=groupLessons(c.id).filter(l=>l.date>=from&&l.date<=to&&(opts.cancelled||!l.cancelled)).sort((a,b)=>a.date.localeCompare(b.date)||(a.lessonNumber||0)-(b.lessonNumber||0));
  if(!ls.length)return '<p class="muted">Уроков за выбранный период нет.</p>';
  let multi=ls.some(l=>l.classId!==c.id);
  let extraFields=reportsPlanExtraFields().filter(f=>opts['f_'+f.key]);
  let colLabels=['Дата'];
  if(multi)colLabels.push('Группа');
  if(opts.num)colLabels.push('№ урока');
  if(opts.topic)colLabels.push('Тема');
  if(opts.hw)colLabels.push('Домашнее задание');
  if(opts.plan)colLabels.push('План урока');
  extraFields.forEach(f=>colLabels.push(f.label));
  return '<table><tr>'+colLabels.map(cl=>'<th>'+e(cl)+'</th>').join('')+'</tr>'+
   ls.map(l=>{
    let cells=[fmtDate(l.date)+(l.cancelled?' <span class="muted">(отменён)</span>':'')];
    if(multi)cells.push(e(C(l.classId)?C(l.classId).name:'—'));
    if(opts.num)cells.push(l.lessonNumber||'—');
    if(opts.topic)cells.push(e(l.topic||'—'));
    if(opts.hw)cells.push(richTextView(lessonField(l,'homework'))||'—');
    if(opts.plan)cells.push(richTextView(lessonField(l,'planText'))||'—');
    extraFields.forEach(f=>{let v=lessonField(l,f.key);cells.push(v?richTextView(v):'—')});
    return '<tr>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
   }).join('')+'</table>';
}
function openPrintQuarterPlanReport(){
 let classes=reportsDedupe(reportsSelectedClasses());
 if(!classes.length){alert('Выберите хотя бы один класс или кружок.');return}
 let quarters=D.settings.quarters||[];
 let per=reportsPlanResolvePeriod(),from,to,periodLabel;
 if(per!=='custom'){
  let q=quarters.find(x=>x.id===per);
  from=q.startDate;to=q.endDate;periodLabel=q.name+' ('+fmtDate(q.startDate)+' – '+fmtDate(q.endDate)+')';
 }else{
  from=S.reportsPlanFrom||toISO(new Date());to=S.reportsPlanTo||toISO(new Date());
  if(from>to){alert('Дата «с» позже даты «по». Исправьте период.');return}
  periodLabel=fmtDate(from)+' – '+fmtDate(to);
 }
 let body='<h1>План уроков</h1><p class="muted">'+e(periodLabel)+'</p>';
 classes.forEach(c=>{
  body+='<h3>'+e(c.name)+(c.type==='club'?' (кружок)':'')+(c.subject?' · '+e(c.subject):'')+'</h3>'+quarterPlanTableHtml(c,from,to,S.reportsPlanOpts);
 });
 openPrintWindow(printDocTitle(classes.map(c=>c.subject),'План уроков'),body);
}
function openPrintLessonReport(){
 let classes=reportsSelectedClasses();
 if(!classes.length){alert('Выберите хотя бы один класс.');return}
 let includeHS=S.reportsIncludeHomeschool!==false;
 let body='<h1>Сводная ведомость по уроку</h1>';
 classes.forEach(c=>{
  let date=S.reportsLessonDates[c.id];
  body+='<h3>'+e(c.name)+(c.subject?' · '+e(c.subject):'')+(date?' · '+fmtDate(date):'')+'</h3>';
  if(!date){body+='<p class="muted">Дата не указана.</p>';return}
  let l=activeLessons().find(x=>x.classId===c.id&&x.date===date&&!x.cancelled);
  if(!l){body+='<p class="muted">Урок на эту дату не найден.</p>';return}
  let ps=sortStudentsList(people(c.id),S.studentSort).filter(s=>includeHS||!s.homeschool);
  let grades=l.grades||{},att=l.attendance||{};
  let bnotes=l.behaviorNotes||{};
  let hasBn=ps.some(s=>(bnotes[s.id]||'').trim());
  body+='<table><tr><th>Ученик</th><th>Оценка</th><th>Посещение</th>'+(hasBn?'<th>Замечание о поведении</th>':'')+'</tr>'+
   ps.map(s=>{let g=grades[s.id],a=att[s.id];return '<tr><td>'+studentFio(s)+'</td><td>'+(g?e(gradeText(g)):'')+'</td><td>'+(a?(a==='н'?'Н':'П'):'')+'</td>'+(hasBn?'<td>'+e(bnotes[s.id]||'')+'</td>':'')+'</tr>'}).join('')+
   '</table>';
 });
 openPrintWindow(printDocTitle(classes.map(c=>c.subject),'Ведомость по уроку'),body);
}
function openPrintCommentReport(){
 let classes=reportsSelectedClasses();
 if(!classes.length){alert('Выберите хотя бы один класс.');return}
 let input=document.getElementById('report-comment');
 let commentText=input?input.value.trim():(S.reportsComment||'').trim();
 if(!commentText){alert('Введите комментарий или его часть.');return}
 let body='<h1>Ведомость по комментарию — «'+e(commentText)+'»</h1>';
 let groups=collectCommentRows(classes,commentText);
 groups.forEach(g=>{
  let hasBn=g.rows.some(r=>r.bn);
  body+='<h3>'+e(g.c.name)+(g.c.subject?' · '+e(g.c.subject):'')+'</h3><table><tr><th>Ученик</th><th>Дата</th><th>Оценка</th><th>Комментарий</th>'+(hasBn?'<th>Замечание о поведении</th>':'')+'</tr>'+
   g.rows.map(r=>'<tr><td>'+studentFio(r.s)+'</td><td>'+fmtDate(r.l.date)+'</td><td>'+e(gradeText(r.g))+'</td><td>'+e(r.g.comment||'')+'</td>'+(hasBn?'<td>'+e(r.bn)+'</td>':'')+'</tr>').join('')+
   '</table>';
 });
 if(!groups.length)body+='<p class="muted">Учеников с таким комментарием не найдено.</p>';
 openPrintWindow(printDocTitle(classes.map(c=>c.subject),'Ведомость по комментарию'),body);
}
function openPrintClassGrades(classId){
 let c=C(classId),includeHS=S.classPrintIncludeHomeschool!==false,ps=sortStudentsList(peopleGroup(classId),S.studentSort).filter(s=>includeHS||!s.homeschool);
 let ls=groupLessons(classId).filter(l=>!l.cancelled).sort((a,b)=>a.date.localeCompare(b.date));
 let multi=ls.some(l=>l.classId!==classId);
 let body='<h1>Ведомость оценок — '+e(c.name)+'</h1>'+
  (ls.length?'<table class="matrix"><tr><th>Ученик</th>'+ls.map(l=>'<th>'+fmtDateShort(l.date)+(multi&&C(l.classId)?'<br><span class="muted" style="font-weight:400">'+e(C(l.classId).name)+'</span>':'')+'</th>').join('')+'</tr>'+
   ps.map(s=>'<tr><td>'+studentFio(s)+'</td>'+ls.map(l=>{let g=(l.grades||{})[s.id];let a=(l.attendance||{})[s.id];return '<td>'+(g?e(gradeText(g)):(a==='н'?'Н':''))+'</td>'}).join('')+'</tr>').join('')+'</table>'+printBehaviorSection(ps,ls):'<p class="muted">Уроков пока нет.</p>');
 openPrintWindow(printDocTitle([c.subject],'Ведомость — '+c.name),body);
}
function copyLessonResultsText(id){
  let l=L(id),cls=C(l.classId),student=S.tutorMode?P(l.classId):null,ps=people(l.classId);
  let grades=l.grades||{};
  let lines=[];
  lines.push('Урок: '+(l.topic||'(без темы)')+' — '+(S.tutorMode?(student?studentFio(student):'—'):(cls?cls.name:'—'))+', '+fmtDate(l.date));
 if(lessonField(l,'planText'))lines.push('Задания/план: '+richPlain(lessonField(l,'planText')));
 D.settings.fields.lesson.filter(f=>f.visible&&!LESSON_KNOWN_KEYS.includes(f.key)).forEach(f=>{let v=lessonField(l,f.key);if(v)lines.push(f.label+': '+v)});
 lines.push('');lines.push('Результаты:');
 let any=false;
 ps.forEach(s=>{let g=grades[s.id];if(g){any=true;lines.push('- '+studentFioPlain(s)+': '+gradeText(g)+(g.comment?' — '+g.comment:''))}});
 if(!any)lines.push('(оценок пока нет)');
 copyTextToClipboard(lines.join('\n'));
}
function copyTextToClipboard(text){
 if(navigator.clipboard&&navigator.clipboard.writeText){
  navigator.clipboard.writeText(text).then(()=>alert('Скопировано в буфер обмена.')).catch(()=>fallbackCopy(text));
 }else fallbackCopy(text);
}
function fallbackCopy(text){
 let ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
 try{document.execCommand('copy')}catch(err){}
 document.body.removeChild(ta);alert('Скопировано в буфер обмена.');
}

function cancelLesson(id){
 let l=L(id);if(!l)return;
 if(l.cancelled){alert('Этот урок уже отменён.');return}
 if(!confirm('Отметить урок как отменённый?\n\nОн останется в расписании (будет закрашен серым) вместе со своей темой, планом, домашним заданием и заметками, но не будет учитываться в статистике. Ничего не будет автоматически перенесено на другие уроки — при необходимости перенесите план на следующий урок вручную.'))return;
 l.cancelled=true;
 save();closeModal();render();
}
function restoreCancelledLesson(id){
 let l=L(id);if(!l)return;
 if(!confirm('Отметить, что урок всё же состоялся? Тема/план и т.д. НЕ вернутся автоматически на прежнее место — при необходимости перенесите их обратно вручную.'))return;
 l.cancelled=false;
 save();closeModal();render();
}
function archiveLessonConfirm(id){
 if(!confirm('Архивировать урок? Он исчезнет из расписания и статистики, но не удалится сразу — хранится в архиве 30 дней и потом удаляется автоматически. Восстановить можно в любой момент в разделе «Работа → Архив уроков».'))return;
 let l=L(id);if(!l)return;
 l.archived=true;l.archivedAt=toISO(new Date());
 save();closeModal();render();
}
function restoreLessonFromArchive(id){
 let l=L(id);if(!l)return;
 l.archived=false;delete l.archivedAt;
 save();render();
}
function purgeLessonForever(id){
 if(!confirm('Удалить урок навсегда, минуя архив? Это действие необратимо.'))return;
 D.lessons=D.lessons.filter(x=>x.id!==id);
 save();render();
}

