/* ===================== ВЫБОР ПЕРИОДА ДЛЯ ПЕЧАТИ =====================
   Один виджет для «Ведомостей» (key='reports') и печати из раздела класса (key='class'):
   весь период, любой набор четвертей (например, первая и третья) или свои даты. */
function printQuarters(){
 return (D.settings.quarters||[]).filter(q=>q.startDate&&q.endDate).sort((a,b)=>a.startDate.localeCompare(b.startDate));
}
function printPeriodState(key){
 S.printPeriods=S.printPeriods||{};
 const quarters=printQuarters(),today=toISO(new Date());
 let st=S.printPeriods[key];
 if(!st){
  const current=quarters.find(q=>q.startDate<=today&&today<=q.endDate);
  st=S.printPeriods[key]={mode:current?'quarters':'all',ids:current?[current.id]:[],from:(quarters[0]||{}).startDate||schoolYearStart(),to:today};
 }
 st.ids=st.ids.filter(id=>quarters.some(q=>q.id===id));
 return st;
}
function schoolYearStart(){const now=new Date();return (now.getMonth()>=7?now.getFullYear():now.getFullYear()-1)+'-09-01'}
function printPeriodInnerHtml(key){
 const st=printPeriodState(key),quarters=printQuarters();
 const short=d=>fmtDate(d).slice(0,5);
 const opt=(id,on,name,sub)=>'<button type="button" class="pp-opt'+(on?' on':'')+'" data-rp="pp-'+id+'" aria-pressed="'+on+'" onclick="pickPrintPeriod(\''+key+'\',\''+id+'\')"><b>'+name+'</b><span>'+sub+'</span></button>';
 const date=(f,label)=>'<label class="pp-date"><span>'+label+'</span><input type="date" value="'+e(st[f])+'" onchange="printPeriodState(\''+key+'\').'+f+'=this.value;printPeriodChanged(\''+key+'\')"></label>';
 return '<div class="pp-segs" role="group" aria-label="Период печати">'+
   opt('all',st.mode==='all','Весь период','все уроки')+
   quarters.map(q=>opt(q.id,st.mode==='quarters'&&st.ids.includes(q.id),e(q.name),short(q.startDate)+' – '+short(q.endDate))).join('')+
   opt('custom',st.mode==='custom','Свой период','по датам')+
  '</div>'+
  (st.mode==='custom'?'<div class="pp-dates">'+date('from','С')+date('to','По')+'</div>':'')+
  '<div class="pp-hint">'+(quarters.length?'Можно отметить несколько четвертей сразу — например, первую и третью.':'Четверти не настроены (Настройки → Расписание / блокировки → «Четверти учебного года»).')+'</div>';
}
function printPeriodHtml(key){return '<div class="pp" id="pp-'+key+'">'+printPeriodInnerHtml(key)+'</div>'}
/* Перерисовываем только сам виджет, чтобы не сбить остальное в окне. */
function printPeriodChanged(key){
 if(key==='reports'&&typeof updateCommentReportPreview==='function')updateCommentReportPreview();
}
function pickPrintPeriod(key,id){
 const st=printPeriodState(key);
 if(id==='all'||id==='custom')st.mode=id;
 else if(st.mode!=='quarters'){st.mode='quarters';st.ids=[id]}
 else st.ids=st.ids.includes(id)?st.ids.filter(x=>x!==id):st.ids.concat(id);
 const box=document.getElementById('pp-'+key);
 if(box){
  box.innerHTML=printPeriodInnerHtml(key);
  const btn=box.querySelector('[data-rp="pp-'+id+'"]');if(btn)btn.focus({preventScroll:true});
 }
 printPeriodChanged(key);
}
/* {label, has(date)} или {error} */
function printPeriod(key){
 const st=printPeriodState(key);
 const range=(a,b)=>fmtDate(a)+' – '+fmtDate(b);
 if(st.mode==='all')return {label:'весь период',has:()=>true};
 if(st.mode==='custom'){
  if(!st.from||!st.to)return {error:'Укажите обе даты периода.'};
  if(st.from>st.to)return {error:'Дата «с» позже даты «по». Исправьте период.'};
  return {label:range(st.from,st.to),has:d=>d>=st.from&&d<=st.to};
 }
 const chosen=printQuarters().filter(q=>st.ids.includes(q.id));
 if(!chosen.length)return {error:'Отметьте хотя бы одну четверть.'};
 return {label:chosen.map(q=>q.name+' ('+range(q.startDate,q.endDate)+')').join(', '),has:d=>chosen.some(q=>d>=q.startDate&&d<=q.endDate)};
}
/* Период для печати; если выбран неверно — показывает подсказку и возвращает null. */
function printPeriodOrAlert(key){
 const p=printPeriod(key);
 if(p.error){uiAlert(p.error);return null}
 return p;
}
