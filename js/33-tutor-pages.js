/* ===================== РЕЖИМ РЕПЕТИТОРА: ОПЛАТЫ, СТАТИСТИКА, ОТЧЁТЫ, ПРОГРАММЫ, НАСТРОЙКИ ===================== */
const RU_MONTHS=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const RU_MONTHS_SHORT=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
function monthBounds(ym){let [y,m]=ym.split('-').map(Number);return {from:ym+'-01',to:toISO(new Date(y,m,0,12)),y,m}}
function shiftMonth(ym,d){let [y,m]=ym.split('-').map(Number);let dt=new Date(y,m-1+d,1,12);return dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')}

/* ---- Оплаты ---- */
function tutorFinancePage(){
  let ym=S.tuMonth||toISO(new Date()).slice(0,7),mb=monthBounds(ym);
  let all=D.students.filter(s=>s.tutor);
  let charged=tutorChargedTotal(null,mb.from,mb.to),paid=tutorPaidTotal(null,mb.from,mb.to);
  let held=tutorAllLessons().filter(l=>tutorLessonHeld(l)&&l.date>=mb.from&&l.date<=mb.to);
  let planned=tutorAllLessons().filter(l=>!l.cancelled&&!lessonHasOccurred(l)&&l.date>=mb.from&&l.date<=mb.to).reduce((a,l)=>a+lessonPrice(l),0);
  let bals=all.map(s=>({s,b:tutorBalance(s.id)}));
  let debt=bals.filter(x=>x.b<-0.5).reduce((a,x)=>a-x.b,0),pre=bals.filter(x=>x.b>0.5).reduce((a,x)=>a+x.b,0);
  /* доход за 6 месяцев */
  let bars=[];for(let k=5;k>=0;k--){let m=shiftMonth(ym,-k),b=monthBounds(m);bars.push({label:RU_MONTHS_SHORT[b.m-1],value:Math.round(tutorChargedTotal(null,b.from,b.to)),color:m===ym?'var(--color-accent)':'rgb(91 141 239 / .45)'})}
  let rows=bals.filter(x=>x.s.status!=='archived'||Math.abs(x.b)>0.5).sort((a,b)=>a.b-b.b);
  let pays=tutorPayments().filter(p=>p.date>=mb.from&&p.date<=mb.to).sort((a,b)=>b.date.localeCompare(a.date));
  return '<div class="top"><div><h1>Оплаты</h1><div class="muted">Начисления за уроки, оплаты и долги учеников</div></div>'+
    '<div class="toolbar">'+addBtn('openTutorPayment()','Внести оплату','primary')+'</div></div>'+
    '<div class="tu-monthnav"><button type="button" class="ws-arrow" onclick="S.tuMonth=\''+shiftMonth(ym,-1)+'\';render()" aria-label="Предыдущий месяц">'+icon('left')+'</button><b>'+RU_MONTHS[mb.m-1]+' '+mb.y+'</b><button type="button" class="ws-arrow" onclick="S.tuMonth=\''+shiftMonth(ym,1)+'\';render()" aria-label="Следующий месяц">'+icon('right')+'</button>'+
    (ym!==toISO(new Date()).slice(0,7)?'<button type="button" class="tu-chip-btn" onclick="S.tuMonth=null;render()">Текущий месяц</button>':'')+'</div>'+
    '<div class="tu-kpis tu-kpis-row">'+
      tutorKpi(money(charged),'начислено за месяц',tutorPluralLessons(held.length)+(planned?' · ещё '+money(planned)+' в плане':''))+
      tutorKpi(money(paid),'получено оплат',pays.length?pays.length+' платежей':'')+
      tutorKpi(money(debt),'долги сейчас',bals.filter(x=>x.b<-0.5).length+' уч.',null,debt?'bad':'')+
      tutorKpi(money(pre),'предоплаты сейчас',bals.filter(x=>x.b>0.5).length+' уч.',null,pre?'ok':'')+
    '</div>'+
    '<div class="tu-cols">'+
    '<div><div class="card"><div class="tu-card-head"><h2>Баланс учеников</h2><span class="muted small">за всё время</span></div>'+
      (rows.length?'<div class="tu-table-wrap"><table class="table tu-table"><thead><tr><th>Ученик</th><th style="text-align:right">Уроков в месяце</th><th style="text-align:right">Начислено</th><th style="text-align:right">Оплачено</th><th style="text-align:right">Баланс</th><th></th></tr></thead><tbody>'+
        rows.map(x=>{let s=x.s;let lm=tutorAllLessons(s.id).filter(l=>tutorLessonHeld(l)&&l.date>=mb.from&&l.date<=mb.to).length;
          return '<tr><td><button type="button" class="tu-namebtn" onclick="openStudentPage(\''+s.id+'\')"><span class="tu-dot" style="--c:'+tutorColor(s)+'"></span>'+studentFio(s)+'</button></td><td style="text-align:right">'+lm+'</td><td style="text-align:right" class="nowrap">'+money(tutorChargedTotal(s.id,mb.from,mb.to))+'</td><td style="text-align:right" class="nowrap">'+money(tutorPaidTotal(s.id,mb.from,mb.to))+'</td><td style="text-align:right">'+tutorBalanceBadge(s.id,true)+'</td><td style="text-align:right"><button class="tu-mini" onclick="openTutorPayment(\''+s.id+'\')">Оплата</button></td></tr>'}).join('')+
      '</tbody></table></div>':'<div class="muted small">Учеников пока нет.</div>')+'</div></div>'+
    '<div><div class="card"><h2>Доход по месяцам</h2>'+svgBarChart(bars,{width:420,height:200})+'<div class="muted small">Сумма проведённых уроков (и отмен с оплатой).</div></div>'+
    '<div class="card"><div class="tu-card-head"><h2>Платежи за месяц</h2></div>'+
      (pays.length?'<div class="tu-list">'+pays.map(p=>{let s=P(p.studentId);return '<div class="tu-pay-row"><span><b>'+(s?tutorShortName(s):'—')+'</b><span class="muted small"> · '+fmtDate(p.date)+' · '+e(p.method||'')+(p.note?' · '+e(p.note):'')+'</span></span><b>'+money(p.amount)+'</b>'+iconBtn('close','deleteTutorPayment(\''+p.id+'\')','Удалить оплату','danger')+'</div>'}).join('')+'</div>':'<div class="muted small">В этом месяце оплат не было.</div>')+
    '</div></div></div>';
}

/* ---- Статистика ---- */
function tutorPeriod(){
  let p=S.tuStatsPeriod||'month',today=toISO(new Date());
  if(p==='month')return {from:today.slice(0,8)+'01',to:today,label:'этот месяц'};
  if(p==='3m')return {from:addDays(today,-91),to:today,label:'3 месяца'};
  if(p==='year'){let y=new Date().getMonth()>=8?new Date().getFullYear():new Date().getFullYear()-1;return {from:y+'-09-01',to:today,label:'учебный год'}}
  return {from:'0000-01-01',to:today,label:'всё время'};
}
function tutorStatsPage(){
  let r=tutorPeriod();
  let ls=tutorAllLessons().filter(l=>l.date>=r.from&&l.date<=r.to&&lessonHasOccurred(l));
  let held=ls.filter(l=>!l.cancelled),cancelled=ls.filter(l=>l.cancelled);
  let missed=held.filter(l=>(l.attendance||{})[l.classId]==='н');
  let mins=held.filter(l=>(l.attendance||{})[l.classId]!=='н').reduce((a,l)=>a+lessonMinutes(l),0);
  let gv=[];held.forEach(l=>{let g=(l.grades||{})[l.classId];let n=g?gradeNumericValue(g.value):null;if(n!==null)gv.push(n)});
  let income=ls.filter(tutorLessonCharged).reduce((a,l)=>a+lessonPrice(l),0);
  let byDay=[0,0,0,0,0,0,0];held.forEach(l=>byDay[dayIndexOfDate(l.date)]+=lessonMinutes(l)/60);
  let dayBars=byDay.map((h,i)=>({label:TUTOR_DAY_SHORT[i],value:Math.round(h*10)/10,color:'var(--color-accent)'}));
  let hw={done:0,partial:0,none:0};held.forEach(l=>{if(l.hwCheck)hw[l.hwCheck]++});
  let hwTotal=hw.done+hw.partial+hw.none;
  let rows=D.students.filter(s=>s.tutor).map(s=>{
    let sl=held.filter(l=>l.classId===s.id);
    let g=[];sl.forEach(l=>{let x=(l.grades||{})[s.id];let n=x?gradeNumericValue(x.value):null;if(n!==null)g.push(n)});
    return {s,n:sl.length,mins:sl.filter(l=>(l.attendance||{})[s.id]!=='н').reduce((a,l)=>a+lessonMinutes(l),0),avg:avg(g),miss:sl.filter(l=>(l.attendance||{})[s.id]==='н').length,
      canc:cancelled.filter(l=>l.classId===s.id).length,inc:ls.filter(l=>l.classId===s.id&&tutorLessonCharged(l)).reduce((a,l)=>a+lessonPrice(l),0)};
  }).filter(x=>x.n||x.canc).sort((a,b)=>b.inc-a.inc||b.n-a.n);
  let periods=[['month','Этот месяц'],['3m','3 месяца'],['year','Учебный год'],['all','Всё время']];
  return '<div class="top"><div><h1>Статистика</h1><div class="muted">Нагрузка, успеваемость и доход за '+r.label+'</div></div></div>'+
    '<div class="tu-chips" style="margin-bottom:14px">'+periods.map(p=>'<button type="button" class="tu-chip'+((S.tuStatsPeriod||'month')===p[0]?' on':'')+'" onclick="S.tuStatsPeriod=\''+p[0]+'\';render()">'+p[1]+'</button>').join('')+'</div>'+
    '<div class="tu-kpis tu-kpis-row tu-kpis-6">'+
      tutorKpi(held.length,'уроков проведено',fmtHours(mins))+
      tutorKpi(money(income),'начислено')+
      tutorKpi(gv.length?round2(avg(gv)):'—','средняя оценка',gv.length+' оценок')+
      tutorKpi(held.length?Math.round((held.length-missed.length)/held.length*100)+'%':'—','посещаемость',missed.length?'пропусков: '+missed.length:'')+
      tutorKpi(cancelled.length,'отмен',cancelled.filter(l=>l.cancelCharged).length?cancelled.filter(l=>l.cancelCharged).length+' с оплатой':'')+
      tutorKpi(hwTotal?Math.round(hw.done/hwTotal*100)+'%':'—','ДЗ выполнено',hwTotal?'проверено '+hwTotal:'отмечайте в уроке')+
    '</div>'+
    '<div class="tu-cols tu-cols-even"><div class="card"><h2>Часы по дням недели</h2>'+svgBarChart(dayBars,{width:460,height:200})+'</div>'+
    '<div class="card"><h2>Домашние задания</h2>'+(hwTotal?'<div class="tu-hwbar"><span style="flex:'+hw.done+';background:var(--color-ok)"></span><span style="flex:'+hw.partial+';background:var(--color-warn)"></span><span style="flex:'+hw.none+';background:var(--color-bad)"></span></div>'+
      '<div class="tu-legend3"><span><i style="background:var(--color-ok)"></i>Выполнено: '+hw.done+'</span><span><i style="background:var(--color-warn)"></i>Частично: '+hw.partial+'</span><span><i style="background:var(--color-bad)"></i>Не выполнено: '+hw.none+'</span></div>':'<div class="muted small">Отмечайте «Прошлое ДЗ» в карточке проведённого урока — здесь появится картина по выполнению.</div>')+'</div></div>'+
    '<div class="card"><h2>По ученикам</h2>'+(rows.length?'<div class="tu-table-wrap"><table class="table tu-table"><thead><tr><th>Ученик</th><th style="text-align:right">Уроков</th><th style="text-align:right">Часов</th><th style="text-align:right">Средняя</th><th style="text-align:right">Пропуски</th><th style="text-align:right">Отмены</th><th style="text-align:right">Начислено</th></tr></thead><tbody>'+
      rows.map(x=>'<tr class="click" onclick="openStudentPage(\''+x.s.id+'\')"><td><span class="tu-namebtn"><span class="tu-dot" style="--c:'+tutorColor(x.s)+'"></span>'+studentFio(x.s)+'</span></td><td style="text-align:right">'+x.n+'</td><td style="text-align:right">'+(Math.round(x.mins/6)/10)+'</td><td style="text-align:right">'+(x.avg===null?'—':round2(x.avg))+'</td><td style="text-align:right">'+(x.miss||'—')+'</td><td style="text-align:right">'+(x.canc||'—')+'</td><td style="text-align:right" class="nowrap">'+money(x.inc)+'</td></tr>').join('')+
      '</tbody></table></div>':'<div class="muted small">За этот период проведённых уроков нет.</div>')+'</div>';
}

/* ---- Отчёты родителям ---- */
function tutorReportState(){
  let today=toISO(new Date());
  S.tuReport=S.tuReport||{};
  let r=S.tuReport;
  if(!r.studentId||!P(r.studentId))r.studentId=(tutorStudentsList()[0]||{}).id;
  if(!r.from)r.from=today.slice(0,8)+'01';
  if(!r.to)r.to=today;
  if(!r.opts)r.opts={topic:true,hw:true,grade:true,comment:true,results:false,pay:false};
  if(r.note===undefined)r.note='';
  return r;
}
function tutorReportData(r){
  let s=P(r.studentId);
  let ls=tutorLessonsSorted(r.studentId,'asc').filter(l=>l.date>=r.from&&l.date<=r.to&&(lessonHasOccurred(l)||l.cancelled));
  return {s,ls,st:(()=>{let held=ls.filter(l=>!l.cancelled),pres=held.filter(l=>(l.attendance||{})[s.id]!=='н');let g=[];held.forEach(l=>{let x=(l.grades||{})[s.id];let n=x?gradeNumericValue(x.value):null;if(n!==null)g.push(n)});
    return {held:held.length,present:pres.length,miss:held.length-pres.length,mins:pres.reduce((a,l)=>a+lessonMinutes(l),0),avg:avg(g),charged:ls.filter(tutorLessonCharged).reduce((a,l)=>a+lessonPrice(l),0),paid:tutorPaidTotal(s.id,r.from,r.to)}})()};
}
function tutorReportsPage(){
  if(!tutorStudentsList().length)return '<div class="top"><div><h1>Отчёты родителям</h1></div></div><div class="card empty">Добавьте учеников — и здесь можно будет собрать отчёт за любой период.</div>';
  let r=tutorReportState(),d=tutorReportData(r),s=d.s,o=r.opts;
  let presets=[['Этот месяц',toISO(new Date()).slice(0,8)+'01',toISO(new Date())],['Прошлый месяц',shiftMonth(toISO(new Date()).slice(0,7),-1)+'-01',monthBounds(shiftMonth(toISO(new Date()).slice(0,7),-1)).to],['Последние 2 недели',addDays(toISO(new Date()),-14),toISO(new Date())]];
  let opt=(k,l)=>'<label class="tu-check"><input type="checkbox" '+(o[k]?'checked':'')+' onchange="S.tuReport.opts.'+k+'=this.checked;render()"> '+l+'</label>';
  let strip=x=>e(String(x||'').replace(/<[^>]+>/g,' ').trim());
  let cols=['Дата'];if(o.topic)cols.push('Тема');if(o.grade)cols.push('Оценка');if(o.hw)cols.push('Домашнее задание');if(o.results)cols.push('Что разобрали');if(o.pay)cols.push('Сумма');
  let table=d.ls.length?'<div class="tu-table-wrap"><table class="table tu-table"><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+d.ls.map(l=>{
    let g=(l.grades||{})[s.id],miss=(l.attendance||{})[s.id]==='н';
    let c='<td class="nowrap">'+fmtDate(l.date)+(l.cancelled?'<div class="small muted">отменён</div>':miss?'<div class="small" style="color:var(--color-bad)">пропуск</div>':'')+'</td>';
    if(o.topic)c+='<td>'+e(l.topic||'—')+'</td>';
    if(o.grade)c+='<td>'+(g?'<b>'+e(gradeText(g)||'')+'</b>'+(o.comment&&g.comment?'<div class="small muted">'+e(g.comment)+'</div>':''):'—')+'</td>';
    if(o.hw)c+='<td>'+(strip(lessonField(l,'homework'))||'—')+(l.hwCheck?'<div class="small muted">прошлое ДЗ: '+TUTOR_HW_STATUS.find(x=>x[0]===l.hwCheck)[1].toLowerCase()+'</div>':'')+'</td>';
    if(o.results)c+='<td>'+(strip(lessonField(l,'doneWhat'))||'—')+'</td>';
    if(o.pay)c+='<td class="nowrap">'+(tutorLessonCharged(l)?money(lessonPrice(l)):'—')+'</td>';
    return '<tr>'+c+'</tr>';
  }).join('')+'</tbody></table></div>':'<div class="muted small">За выбранный период уроков нет.</div>';
  return '<div class="top"><div><h1>Отчёты родителям</h1><div class="muted">Соберите отчёт за период — распечатайте, сохраните в PDF или отправьте текстом в мессенджер</div></div></div>'+
    '<div class="tu-cols tu-cols-report"><div><div class="card">'+
      '<label style="margin-top:0">Ученик</label><select onchange="S.tuReport.studentId=this.value;render()">'+tutorStudentOptions(r.studentId)+'</select>'+
      '<label>Период</label><div class="tu-form-row" style="margin:0"><div><input type="date" value="'+r.from+'" onchange="S.tuReport.from=this.value;render()"></div><div><input type="date" value="'+r.to+'" onchange="S.tuReport.to=this.value;render()"></div></div>'+
      '<div class="tu-chips" style="margin-top:8px">'+presets.map(p=>'<button type="button" class="tu-chip'+(r.from===p[1]&&r.to===p[2]?' on':'')+'" onclick="S.tuReport.from=\''+p[1]+'\';S.tuReport.to=\''+p[2]+'\';render()">'+p[0]+'</button>').join('')+'</div>'+
      '<label>Что включить</label><div class="tu-checks">'+opt('topic','Темы уроков')+opt('grade','Оценки')+opt('comment','Комментарии к оценкам')+opt('hw','Домашние задания')+opt('results','Что разобрали')+opt('pay','Суммы и оплаты')+'</div>'+
      '<label>Комментарий преподавателя</label><textarea class="autosize" placeholder="Успехи, над чем работаем, рекомендации" oninput="S.tuReport.note=this.value">'+e(r.note)+'</textarea>'+
      '<div class="toolbar" style="margin-top:14px">'+textIconBtn('reports','tutorPrintReport()','Печать / PDF','primary')+textIconBtn('copy','tutorCopyReport()','Скопировать текстом')+'</div>'+
    '</div></div>'+
    '<div><div class="card tu-report-preview"><div class="tu-card-head"><div><h2 style="margin:0">'+studentFio(s)+'</h2><div class="muted small">'+e(tutorStudentSubline(s))+' · '+fmtDate(r.from)+' — '+fmtDate(r.to)+'</div></div></div>'+
      '<div class="tu-kpis tu-kpis-row" style="margin:12px 0">'+tutorKpi(d.st.held,'уроков',fmtHours(d.st.mins))+tutorKpi(d.st.avg===null?'—':round2(d.st.avg),'средняя оценка')+tutorKpi(d.st.miss,'пропусков')+(o.pay?tutorKpi(money(d.st.charged),'к оплате','оплачено '+money(d.st.paid)):'')+'</div>'+
      table+'</div></div></div>';
}
function tutorPrintReport(){
  let r=tutorReportState(),d=tutorReportData(r),s=d.s,o=r.opts;
  let strip=x=>e(String(x||'').replace(/<[^>]+>/g,' ').trim());
  let cols=['Дата'];if(o.topic)cols.push('Тема');if(o.grade)cols.push('Оценка');if(o.hw)cols.push('Домашнее задание');if(o.results)cols.push('Что разобрали');if(o.pay)cols.push('Сумма');
  let rows=d.ls.map(l=>{let g=(l.grades||{})[s.id],miss=(l.attendance||{})[s.id]==='н';
    let c='<td>'+fmtDate(l.date)+(l.cancelled?'<br><span class="muted">отменён</span>':miss?'<br><span class="muted">пропуск</span>':'')+'</td>';
    if(o.topic)c+='<td>'+e(l.topic||'—')+'</td>';
    if(o.grade)c+='<td>'+(g?e(gradeText(g))+(o.comment&&g.comment?'<br><span class="muted">'+e(g.comment)+'</span>':''):'—')+'</td>';
    if(o.hw)c+='<td>'+(strip(lessonField(l,'homework'))||'—')+'</td>';
    if(o.results)c+='<td>'+(strip(lessonField(l,'doneWhat'))||'—')+'</td>';
    if(o.pay)c+='<td>'+(tutorLessonCharged(l)?money(lessonPrice(l)):'—')+'</td>';
    return '<tr>'+c+'</tr>'}).join('');
  let i=tInfo(s);
  let body='<h1>Отчёт о занятиях</h1><p class="muted">'+e(studentFioPlain(s))+(i.subject?' · '+e(i.subject):'')+(i.level?' · '+e(i.level):'')+'<br>Период: '+fmtDate(r.from)+' — '+fmtDate(r.to)+(D.settings.teacherName?'<br>Преподаватель: '+e(D.settings.teacherName):'')+'</p>'+
    '<h3>Итоги</h3><p>Проведено уроков: <b>'+d.st.held+'</b> ('+fmtHours(d.st.mins)+'). Пропусков: <b>'+d.st.miss+'</b>.'+(d.st.avg!==null?' Средняя оценка: <b>'+round2(d.st.avg)+'</b>.':'')+
    (o.pay?'<br>Сумма за период: <b>'+money(d.st.charged)+'</b>, оплачено: <b>'+money(d.st.paid)+'</b>. Текущий баланс: <b>'+money(tutorBalance(s.id))+'</b>.':'')+'</p>'+
    (r.note?'<h3>Комментарий преподавателя</h3><p>'+nl2br(r.note)+'</p>':'')+
    (rows?'<h3>Уроки</h3><table><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr>'+rows+'</table>':'');
  openPrintWindow('Отчёт — '+studentFioPlain(s),body);
}
function tutorCopyReport(){
  let r=tutorReportState(),d=tutorReportData(r),s=d.s,o=r.opts,L2=[];
  let strip=x=>String(x||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  L2.push('Отчёт о занятиях: '+s.firstName+' '+s.lastName+', '+fmtDate(r.from)+' — '+fmtDate(r.to));
  L2.push('Проведено уроков: '+d.st.held+' ('+fmtHours(d.st.mins)+'), пропусков: '+d.st.miss+(d.st.avg!==null?', средняя оценка: '+round2(d.st.avg):''));
  if(o.pay)L2.push('Сумма за период: '+money(d.st.charged)+', оплачено: '+money(d.st.paid)+', баланс: '+money(tutorBalance(s.id)));
  if(r.note){L2.push('');L2.push(r.note)}
  if(d.ls.length){L2.push('');d.ls.forEach(l=>{let g=(l.grades||{})[s.id];let p=[fmtDateShort(l.date)];
    if(l.cancelled)p.push('отменён');else if((l.attendance||{})[s.id]==='н')p.push('пропуск');
    if(o.topic&&l.topic)p.push(l.topic);if(o.grade&&g&&g.value)p.push('оценка '+gradeText(g)+(o.comment&&g.comment?' ('+g.comment+')':''));
    if(o.hw&&lessonField(l,'homework'))p.push('ДЗ: '+strip(lessonField(l,'homework')));
    L2.push('• '+p.join(' — '))})}
  copyTextToClipboard(L2.join('\n'));
}

/* ---- Программы (список тем для каждого ученика) ---- */
function tutorProgramPage(){
  let list=tutorStudentsList();
  if(!list.length)return '<div class="top"><div><h1>Программы</h1></div></div><div class="card empty">Добавьте учеников — для каждого можно составить список тем.</div>';
  if(!S.tuProgStudent||!P(S.tuProgStudent))S.tuProgStudent=list[0].id;
  let s=P(S.tuProgStudent),prog=tutorProgram(s);
  let done=prog.filter(it=>tutorTopicDone(s,it)).length;
  let items=prog.map((it,idx)=>{
    let l=tutorTopicLesson(s,it),isDone=!!l||!!it.done;
    let planned=!isDone&&tutorAllLessons(s.id).find(x=>!x.cancelled&&!lessonHasOccurred(x)&&(x.planTopicId===it.id||(x.topic||'').trim().toLowerCase()===it.title.trim().toLowerCase()));
    return '<div class="tu-prog-row'+(isDone?' is-done':'')+'">'+moveBtns('tutorMoveTopic('+idx+',-1)','tutorMoveTopic('+idx+',1)',idx,prog.length)+
      '<label class="tu-prog-check"><input type="checkbox" '+(isDone?'checked':'')+(l?' disabled title="Пройдено на уроке"':'')+' onchange="tutorToggleTopic(\''+it.id+'\')"><span class="tu-prog-num">'+(idx+1)+'</span><span class="tu-prog-title">'+e(it.title)+'</span></label>'+
      '<span class="tu-prog-meta">'+(l?'<a href="#" class="click" onclick="event.preventDefault();openLessonModal(\''+l.id+'\')">урок '+fmtDateShort(l.date)+'</a>':planned?'<a href="#" class="click" onclick="event.preventDefault();openLessonModal(\''+planned.id+'\')">запланирован на '+fmtDateShort(planned.date)+'</a>':'')+'</span>'+
      editBtn('tutorRenameTopic(\''+it.id+'\')','Переименовать')+iconBtn('close','tutorDeleteTopic(\''+it.id+'\')','Удалить тему','danger')+'</div>';
  }).join('');
  return '<div class="top"><div><h1>Программы</h1><div class="muted">Список тем для каждого ученика. Тема отмечается пройденной автоматически, когда проходит урок с такой темой.</div></div></div>'+
    '<div class="tu-chips tu-student-chips">'+list.map(x=>'<button type="button" class="tu-chip'+(x.id===s.id?' on':'')+'" onclick="S.tuProgStudent=\''+x.id+'\';render()"><span class="tu-dot" style="--c:'+tutorColor(x)+'"></span>'+tutorShortName(x)+' <span class="muted">'+(tutorProgram(x).length?tutorProgram(x).filter(it=>tutorTopicDone(x,it)).length+'/'+tutorProgram(x).length:'')+'</span></button>').join('')+'</div>'+
    '<div class="tu-cols"><div><div class="card"><div class="tu-card-head"><div><h2 style="margin:0">'+studentFio(s)+'</h2><div class="muted small">'+e(tutorStudentSubline(s))+'</div></div><span class="muted small">'+done+' из '+prog.length+'</span></div>'+
      (prog.length?'<div class="tu-progress" style="margin:10px 0 14px"><div style="width:'+Math.round(done/prog.length*100)+'%"></div></div><div class="tu-prog">'+items+'</div>':'<div class="muted small" style="margin-top:10px">Тем пока нет — добавьте их справа.</div>')+
    '</div></div>'+
    '<div><div class="card"><h2>Добавить темы</h2><p class="muted small">По одной теме на строку — можно вставить сразу всю программу.</p><textarea id="tp-topics" class="autosize" style="min-height:140px" placeholder="Линейные уравнения\nКвадратные уравнения\nСистемы уравнений"></textarea>'+
      '<div class="toolbar" style="margin-top:10px">'+addBtn('tutorAddTopics()','Добавить','primary')+'</div></div>'+
      (tutorNextTopics(s)[0]?'<div class="card"><h2>Следующая тема</h2><p><b>'+e(tutorNextTopics(s)[0].title)+'</b></p><div class="toolbar">'+addBtn('tutorPlanTopic(\''+tutorNextTopics(s)[0].id+'\')','Назначить урок')+'</div></div>':'')+
    '</div></div>';
}
function tutorProgS(){return P(S.tuProgStudent)}
function tutorAddTopics(){
  let s=tutorProgS(),t=document.getElementById('tp-topics').value.split('\n').map(x=>x.replace(/^\s*\d+[.)]\s*/,'').trim()).filter(Boolean);
  if(!t.length)return;t.forEach(title=>tutorProgram(s).push({id:uid(),title,done:false}));save();render();
}
function tutorToggleTopic(id){let it=tutorProgram(tutorProgS()).find(x=>x.id===id);if(it){it.done=!it.done;save();render()}}
function tutorRenameTopic(id){let it=tutorProgram(tutorProgS()).find(x=>x.id===id);let v=prompt('Название темы:',it.title);if(v&&v.trim()){it.title=v.trim();save();render()}}
function tutorDeleteTopic(id){if(!confirm('Удалить тему из программы?'))return;let s=tutorProgS();tInfo(s).program=tutorProgram(s).filter(x=>x.id!==id);save();render()}
function tutorMoveTopic(i,d){let a=tutorProgram(tutorProgS()),j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];save();render()}
function tutorPlanTopic(id){
  let s=tutorProgS(),it=tutorProgram(s).find(x=>x.id===id);
  tutorLessonForm(s.id,{});document.getElementById('tl-topic').value=it.title;
}

/* ---- Задачи и документы ---- */
function tutorWorkPage(){
  let tab=S.workTab==='documents'?'documents':'tasks';S.workTab=tab;
  return '<div class="top"><div><h1>Задачи и документы</h1><div class="muted">Дела, напоминания и файлы, не привязанные к конкретному уроку</div></div></div>'+
    '<div class="tabs">'+[['tasks','Задачи'],['documents','Документы']].map(x=>'<button class="'+(tab===x[0]?'active':'')+'" onclick="S.workTab=\''+x[0]+'\';render()">'+x[1]+'</button>').join('')+'</div>'+
    (tab==='tasks'?workTasksTab():workDocumentsTab());
}

/* ---- Настройки: вкладка «Репетитор» ---- */
function tutorSettingsTab(){
  let st=tutorSettings();
  return settingsBlock('Рабочее время',
      '<p class="muted small">По этим часам строится календарь недели на главной. Уроки вне рабочего времени всё равно будут видны — календарь расширится.</p>'+
      '<div class="tu-form-row"><div><label>Начало дня</label><input type="time" value="'+e(st.workStart)+'" onchange="tutorSetSetting(\'workStart\',this.value)"></div><div><label>Конец дня</label><input type="time" value="'+e(st.workEnd)+'" onchange="tutorSetSetting(\'workEnd\',this.value)"></div>'+
      '<div><label>Шаг при клике по календарю</label><select onchange="tutorSetSetting(\'step\',+this.value)">'+[15,30,60].map(m=>'<option value="'+m+'"'+(st.step===m?' selected':'')+'>'+m+' мин</option>').join('')+'</select></div></div>'+
      '<label>Дни в календаре</label><div class="tu-chips">'+TUTOR_DAY_SHORT.map((d,i)=>'<button type="button" class="tu-chip'+(st.days.includes(i)?' on':'')+'" aria-pressed="'+st.days.includes(i)+'" onclick="tutorToggleDay('+i+')">'+d+'</button>').join('')+'</div>')+
    settingsBlock('Уроки по умолчанию',
      '<p class="muted small">Подставляется для новых учеников, если у ученика не указано своё.</p>'+
      '<div class="tu-form-row"><div><label>Длительность урока, мин</label><input type="number" min="15" step="15" value="'+st.duration+'" onchange="tutorSetSetting(\'duration\',Math.max(15,+this.value||60))"></div><div><label>Стоимость урока, ₽</label><input type="number" min="0" step="50" value="'+(st.price||'')+'" onchange="tutorSetSetting(\'price\',+this.value||0)"></div></div>')+
    settingsBlock('Профиль',
      '<label for="teacher-name">Ваше ФИО</label><input id="teacher-name" value="'+e(D.settings.teacherName||'')+'" placeholder="Иванова Мария Петровна" onchange="setTeacherName(this.value)">'+
      '<p class="muted small">Подставляется в отчёты для родителей и в приветствие на главной.</p>')+
    settingsBlock('Режимы',
      '<p class="muted small">Школьный и репетиторский режимы хранят учеников и уроки отдельно. Переключаться можно кнопкой «Репетитор» в шапке — данные не теряются.</p>'+
      '<div class="toolbar"><button type="button" onclick="toggleTutorMode()">'+(S.tutorMode?'Перейти в школьный режим':'Перейти в режим репетитора')+'</button></div>');
}
function tutorSetSetting(k,v){tutorSettings()[k]=v;save()}
function tutorToggleDay(i){let st=tutorSettings();let k=st.days.indexOf(i);if(k>=0){if(st.days.length===1)return;st.days.splice(k,1)}else st.days.push(i);st.days.sort();save();render()}
