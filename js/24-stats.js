/* Значки заметок ассистента — из общего набора */
const NOTE_ICONS={'💤':'clock','📊':'stats','📉':'stats','⚠️':'warning','⭐':'star','🤝':'students','🚪':'door','❗':'alert','✅':'check'};
/* ===================== СТАТИСТИКА ===================== */
function periodRange(){
 let f=S.statsFilter;
 let now=new Date();
 if(f.period==='month'){let from=new Date(now.getFullYear(),now.getMonth(),1);return{from:toISO(from),to:toISO(now)}}
 if(f.period==='year'){let y=now.getMonth()>=7?now.getFullYear():now.getFullYear()-1;return{from:y+'-09-01',to:toISO(now)}}
 if(f.period==='custom')return{from:f.from||'0000-01-01',to:f.to||'9999-12-31'};
 let q=(D.settings.quarters||[]).find(x=>x.id===f.period);
 if(q)return{from:q.startDate,to:q.endDate};
 return{from:'0000-01-01',to:'9999-12-31'};
}
function filteredLessons(){
 let f=S.statsFilter,r=periodRange();
 return activeLessons().filter(l=>!l.cancelled&&l.date>=r.from&&l.date<=r.to&&(!f.classId||groupIds(f.classId).includes(l.classId)));
}
function assistantStatsAnalysis(){
  let r=periodRange();
  let a=assistantSettings(),n=a.notes||{};
  if(n.enabled===false)return[];
  let classFilter=n.classes&&n.classes.length?new Set(n.classes):null;
  let ls=filteredLessons();
 if(!ls.length)return[{tone:'info',icon:'💤',title:'Пока нет данных',text:'Пока нет данных за выбранный период — как только появятся уроки с оценками и посещаемостью, я смогу сделать выводы.',chips:[]}];
 let notes=[];
  let classRows=D.classes.map(c=>{
   if(classFilter&&!classFilter.has(c.id))return null;
   let cls_ls=groupLessons(c.id).filter(l=>!l.cancelled&&l.date>=r.from&&l.date<=r.to);
  let gv=[];cls_ls.forEach(l=>Object.values(l.grades||{}).forEach(g=>{let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}));
  let att=avgAttendance(cls_ls),attPct=att?att.pct:null;
  let behaviorCount=0;cls_ls.forEach(l=>{behaviorCount+=Object.keys(l.behaviorNotes||{}).length});
   return{c,avg:avg(gv),att:attPct,attInfo:att,behaviorCount,lessonsCount:cls_ls.length};
  }).filter(Boolean).filter(x=>x.lessonsCount>0);
  if(n.classCompare!==false&&classRows.length>1){
  let withAvg=classRows.filter(x=>x.avg!==null);
  if(withAvg.length>1){
   let best=[...withAvg].sort((a,b)=>b.avg-a.avg)[0];
   let worst=[...withAvg].sort((a,b)=>a.avg-b.avg)[0];
   if(best.c.id!==worst.c.id&&(best.avg-worst.avg)>=0.7){
    notes.push({tone:'info',icon:'📊',title:'Разница между классами',text:'Заметная разница между классами: в «'+e(best.c.name)+'» средняя оценка '+round2(best.avg)+', а в «'+e(worst.c.name)+'» — '+round2(worst.avg)+'. Возможно, стоит присмотреться, что помогает в одном классе и чего не хватает в другом.',
     chips:[{kind:'class',id:best.c.id,label:best.c.name+' · '+round2(best.avg)},{kind:'class',id:worst.c.id,label:worst.c.name+' · '+round2(worst.avg)}]});
   }
   }
  }
   if(n.attendance!==false){
   let lowAtt=classRows.filter(x=>x.att!==null&&x.att<75);
   if(lowAtt.length)notes.push({tone:'warn',icon:'📉',title:'Низкая посещаемость',text:'На уроке в среднем меньше 75% учеников: '+lowAtt.map(x=>e(x.c.name)+' ('+attendanceShort(x.attInfo)+')').join(', ')+'. Возможно, стоит выяснить причину пропусков.',
   chips:lowAtt.map(x=>({kind:'class',id:x.c.id,label:x.c.name}))});
  }
  if(n.behaviorClass!==false){
   let highBeh=classRows.filter(x=>x.behaviorCount>=3).sort((a,b)=>b.behaviorCount-a.behaviorCount);
   if(highBeh.length)notes.push({tone:'warn',icon:'⚠️',title:'Поведение по классам',text:'Больше всего заметок о поведении накопилось в классах: '+highBeh.slice(0,3).map(x=>e(x.c.name)+' ('+x.behaviorCount+')').join(', ')+'.',
   chips:highBeh.slice(0,3).map(x=>({kind:'class',id:x.c.id,label:x.c.name+' ('+x.behaviorCount+')'}))});
  }
  let students=modeStudents().filter(s=>s.status!=='archived'&&(!classFilter||(s.classIds||[]).some(i=>classFilter.has(i))));
 let studentRows=students.map(s=>{
  let sls=activeLessons().filter(l=>(s.classIds||[]).includes(l.classId)&&!l.cancelled&&l.date>=r.from&&l.date<=r.to);
  let gv=[];sls.forEach(l=>{let g=(l.grades||{})[s.id];if(g){let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}});
  let at=0,ap=0;sls.forEach(l=>{let v=(l.attendance||{})[s.id];if(v){at++;if(v!=='н')ap++}});
  let behaviorCount=0;sls.forEach(l=>{if((l.behaviorNotes||{})[s.id])behaviorCount++});
  return{s,avg:avg(gv),attPct:at?ap/at*100:null,absences:at-ap,behaviorCount,lessonsCount:sls.length};
 }).filter(x=>x.lessonsCount>0);
  let allAvg=avg(studentRows.map(x=>x.avg).filter(x=>x!==null));
  if(n.strongStudents!==false&&allAvg){
   let strong=studentRows.filter(x=>x.avg!==null&&x.avg-allAvg>=1).sort((a,b)=>b.avg-a.avg).slice(0,3);
   if(strong.length)notes.push({tone:'good',icon:'⭐',title:'Выше среднего',text:'Стабильно выше среднего по оценкам: '+strong.map(x=>studentFio(x.s)).join(', ')+'.',
    chips:strong.map(x=>({kind:'student',id:x.s.id,label:studentFioPlain(x.s)+' · '+round2(x.avg)}))});
  }
  if(n.weakStudents!==false&&allAvg){
   let weak=studentRows.filter(x=>x.avg!==null&&allAvg-x.avg>=1).sort((a,b)=>a.avg-b.avg).slice(0,3);
   if(weak.length)notes.push({tone:'warn',icon:'🤝',title:'Нужна поддержка',text:'Возможно, нужна дополнительная поддержка: '+weak.map(x=>studentFio(x.s)).join(', ')+' — их средняя заметно ниже общей по выборке.',
    chips:weak.map(x=>({kind:'student',id:x.s.id,label:studentFioPlain(x.s)+' · '+round2(x.avg)}))});
  }
  if(n.absences!==false){
   let manyAbs=studentRows.filter(x=>x.absences>=3).sort((a,b)=>b.absences-a.absences).slice(0,3);
 if(manyAbs.length)notes.push({tone:'alert',icon:'🚪',title:'Много пропусков',text:'Много пропусков за период: '+manyAbs.map(x=>studentFio(x.s)+' ('+x.absences+')').join(', ')+'.',
   chips:manyAbs.map(x=>({kind:'student',id:x.s.id,label:studentFioPlain(x.s)+' ('+x.absences+')'}))});
  }
  if(n.behaviorStudent!==false){
   let manyBeh=studentRows.filter(x=>x.behaviorCount>=2).sort((a,b)=>b.behaviorCount-a.behaviorCount).slice(0,3);
 if(manyBeh.length)notes.push({tone:'alert',icon:'❗',title:'Стоит поговорить лично',text:'Несколько заметок о поведении подряд: '+manyBeh.map(x=>studentFio(x.s)+' ('+x.behaviorCount+')').join(', ')+' — возможно, стоит поговорить лично.',
   chips:manyBeh.map(x=>({kind:'student',id:x.s.id,label:studentFioPlain(x.s)+' ('+x.behaviorCount+')'}))});
   }
  if(!notes.length)notes.push({tone:'good',icon:'✅',title:'Всё ровно',text:'Пока ничего тревожного не вижу — картина по оценкам, посещаемости и поведению выглядит ровно за выбранный период.',chips:[]});
 return notes;
}
/* ---------- Оформление раздела ---------- */
function statsView(){
 return S.statsView||(S.statsView={tab:'overview',metric:'avg',rating:'top'});
}
function statsSet(key,val){statsView()[key]=val;render()}
function statsSetFilter(key,val){S.statsFilter[key]=val;render()}
/* Анимация играет только при входе в раздел и смене того, что реально поменялось,
   а не при каждой перерисовке (закрытие окна, фоновое обновление и т. п.). */
function statsAnimFlags(){
 let f=S.statsFilter,v=statsView(),main=document.querySelector('.main');
 let entering=!main||main._view!=='stats';
 let head=[f.period,f.classId,f.from,f.to,S.tutorMode].join('|');
 let body=[head,v.tab,v.metric,v.rating,f.sortClasses,f.sortDirClasses].join('|');
 let flags={head:entering||v.headKey!==head,body:entering||v.bodyKey!==body};
 v.headKey=head;v.bodyKey=body;
 return flags;
}
/* Дополнительные иконки раздела (в общем наборе их нет) */
Object.assign(ICON_PATHS,{
 stBook:'<path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h13v14.5H6A1.5 1.5 0 0 0 4.5 20Z"/><path d="M4.5 20A1.5 1.5 0 0 1 6 18.5h13"/>',
 stStar:'<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7Z"/>',
 stUserX:'<circle cx="9.5" cy="8.5" r="3.5"/><path d="M3 19.5c.6-3.3 3-5 6.5-5 1.2 0 2.2.2 3.1.6M16.5 14l4.5 4.5M21 14l-4.5 4.5"/>',
 stFlag:'<path d="M5.5 20V4.5M5.5 5h11l-2 3.5 2 3.5h-11"/>',
 stCalendar:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
 stSort:'<path d="M4 7h10M4 12h7M4 17h4M17 6v12M14 15l3 3 3-3"/>'
});
function statsReduced(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)}
/* Ползунок под активным пунктом переключателя плавно переезжает на новое место.
   Страница перерисовывается целиком, поэтому прошлое положение хранится отдельно. */
function statsPlaceThumbs(instant){
 let mem=statsView().segPos||(statsView().segPos={});
 document.querySelectorAll('.st-seg[data-seg]').forEach(seg=>{
  let on=seg.querySelector('button.on'),thumb=seg.querySelector('.st-seg-thumb');
  if(!on||!thumb)return;
  let key=seg.dataset.seg,now={x:on.offsetLeft,w:on.offsetWidth},prev=mem[key];
  let put=p=>{thumb.style.width=p.w+'px';thumb.style.transform='translateX('+p.x+'px)'};
  if(!instant&&prev&&(prev.x!==now.x||prev.w!==now.w)&&!statsReduced()){
   thumb.style.transition='none';put(prev);thumb.getBoundingClientRect();thumb.style.transition='';
   requestAnimationFrame(()=>put(now));
  }else put(now);
  mem[key]=now;
 });
}
/* Выпадающие списки в шапке: открываются и закрываются без перерисовки страницы */
function statsPickClose(){
 document.querySelectorAll('.st-pick.open').forEach(b=>{
  b.classList.remove('open');
  let t=b.querySelector('.st-pick-btn');if(t)t.setAttribute('aria-expanded','false');
 });
}
function statsPickToggle(btn){
 let box=btn.closest('.st-pick'),open=!box.classList.contains('open');
 statsPickClose();
 if(!open)return;
 box.classList.add('open');btn.setAttribute('aria-expanded','true');
 let menu=box.querySelector('.st-pick-menu'),on=menu.querySelector('.on');
 if(on)menu.scrollTop=on.offsetTop-(menu.clientHeight-on.offsetHeight)/2;
}
if(!window._statsBound){
 window._statsBound=true;
 document.addEventListener('click',ev=>{if(!ev.target.closest('.st-pick'))statsPickClose()});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape')statsPickClose()});
 window.addEventListener('resize',()=>{if(document.querySelector('.stats-page'))statsPlaceThumbs(true)});
}
/* Числа «набегают» от нуля. В разметке уже стоит итоговое значение.
   data-delay — задержка старта в миллисекундах (для чисел над столбиками). */
function statsAfterRender(){
 statsPlaceThumbs(false);
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>statsPlaceThumbs(true));
 /* Если заметок больше, чем помещается, нижний край списка плавно затухает */
 document.querySelectorAll('.st-note-list').forEach(l=>{
  let upd=()=>l.classList.toggle('more',l.scrollHeight-l.scrollTop-l.clientHeight>8);
  upd();l.addEventListener('scroll',upd,{passive:true});
 });
 if(statsReduced())return;
 document.querySelectorAll('.st-go [data-count]').forEach(el=>{
  let to=+el.dataset.count,dec=+el.dataset.dec||0,suf=el.dataset.suffix||'',delay=+el.dataset.delay||0,t0=null;
  let show=x=>{el.textContent=(Math.round(x*Math.pow(10,dec))/Math.pow(10,dec))+suf};
  show(0);
  let step=t=>{
   if(!el.isConnected)return;
   if(t0===null)t0=t;
   let k=Math.min(1,Math.max(0,(t-t0-delay)/900));
   show(to*(1-Math.pow(1-k,3)));
   if(k<1)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
 });
}
function statNum(n,dec,suffix){
 if(n===null||n===undefined)return '<span>—</span>';
 let val=Math.round(n*Math.pow(10,dec||0))/Math.pow(10,dec||0);
 return '<span data-count="'+val+'" data-dec="'+(dec||0)+'" data-suffix="'+(suffix||'')+'">'+val+(suffix||'')+'</span>';
}
/* Плитка со сводным числом: цветной значок, крупное число, подпись */
function statsTile(ic,n,label,color,i){
 return '<div class="st-tile" style="--i:'+i+';--c:'+color+'"><span class="st-tile-ic">'+icon(ic)+'</span>'+
  '<span class="st-tile-txt"><b class="st-tile-n">'+n+'</b><span class="st-tile-l">'+label+'</span></span></div>';
}
/* Кольцо с числом внутри. Не кликабельное: это просто показатель. */
function statsRing(pct,value,label,color){
 let p=pct===null?0:Math.max(0,Math.min(100,pct));
 return '<div class="st-ring" style="--rc:'+color+'"><span class="st-ring-pic"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="st-ring-bg" cx="60" cy="60" r="52"/>'+
  (p>0?'<circle class="st-ring-val" cx="60" cy="60" r="52" pathLength="100" style="stroke:'+color+';stroke-dasharray:'+p+' 100"/>':'')+
  '</svg><span class="st-ring-num">'+value+'</span></span><span class="st-ring-label">'+label+'</span></div>';
}
function statsSeg(items,current,key,cls){
 return '<div class="st-seg'+(cls?' '+cls:'')+'" data-seg="'+key+'"><span class="st-seg-thumb" aria-hidden="true"></span>'+
  items.map(o=>'<button type="button" class="'+(current===o[0]?'on':'')+'" aria-pressed="'+(current===o[0])+'" onclick="statsSet(\''+key+'\',\''+o[0]+'\')">'+o[1]+'</button>').join('')+'</div>';
}
/* Выпадающий список-«пилюля». items: [значение, подпись (уже экранированная)] или {g:'Заголовок группы'}. */
function statsPick(key,label,ic,items,current){
 let opts=items.filter(x=>Array.isArray(x));
 let cur=opts.find(o=>String(o[0])===String(current))||opts[0];
 if(!cur)return '';
 return '<div class="st-pick"><button type="button" class="st-pick-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="'+e(label)+'" onclick="statsPickToggle(this)">'+
  icon(ic)+'<span class="st-pick-val">'+cur[1]+'</span><span class="st-pick-chev" aria-hidden="true"></span></button>'+
  '<div class="st-pick-menu" role="listbox" aria-label="'+e(label)+'">'+items.map(o=>Array.isArray(o)
   ?'<button type="button" role="option" class="'+(o===cur?'on':'')+'" aria-selected="'+(o===cur)+'" data-v="'+e(o[0])+'" onclick="statsSetFilter(\''+key+'\',this.dataset.v)">'+o[1]+'</button>'
   :'<div class="st-pick-group">'+o.g+'</div>').join('')+'</div></div>';
}

function statsPage(){
 let f=S.statsFilter,v=statsView();
 let anim=statsAnimFlags();
 let r=periodRange();
 let ls=filteredLessons();
 let gradeVals=[],distVals=[];ls.forEach(l=>Object.values(l.grades||{}).forEach(g=>{if(!g.value)return;distVals.push(g.value);let n=gradeNumericValue(g.value);if(n!==null)gradeVals.push(n)}));
 let att=avgAttendance(ls),attPct=att?att.pct:null;
 let single=S.tutorMode; /* у репетитора на занятии один ученик — считаем долю */
 let behaviorCount=0;ls.forEach(l=>{behaviorCount+=Object.keys(l.behaviorNotes||{}).length});
 let activeStudents=modeStudents().filter(s=>s.status!=='archived').length;
 let avgGrade=avg(gradeVals);
 let scope=f.classId?'class':'global',scopeId=f.classId||'';

 let hero='<div class="card st-hero'+(anim.head?' st-go':'')+'">'+
  '<div class="st-rings">'+
   statsRing(avgGrade===null?null:avgGrade/5*100,statNum(avgGrade,2),'Средняя оценка','var(--color-accent)')+
   statsRing(attPct,single||!att?statNum(attPct,1,'%'):statNum(att.present,1),single||!att?'Посещаемость':'из '+fmtAvg(att.total)+' на уроке','var(--color-ok)')+
  '</div>'+
  '<div class="st-hero-side"><div class="st-tiles">'+
   statsTile('stBook',statNum(ls.length),'Уроков','var(--color-accent)',0)+
   statsTile('stStar',statNum(gradeVals.length),'Оценок','#8b6cf0',1)+
   statsTile('stUserX',statNum(att?att.absent:null,1),'Нет на уроке в среднем','var(--color-warn)',2)+
   statsTile('stFlag',statNum(behaviorCount),'Замечаний','var(--color-bad)',3)+
   statsTile('classes',statNum(D.classes.length),'Классов','#1fb5c9',4)+
   statsTile('students',statNum(activeStudents),'Учеников','var(--color-ok)',5)+
  '</div>'+statsReadinessBar(ls)+'</div></div>';

 let tabs=statsSeg([['overview','Обзор'],['classes',S.tutorMode?'По ученикам':'Классы'],['students','Рейтинги']],v.tab,'tab','st-tabs');
 let body;
 if(v.tab==='classes')body=statsClassesCard();
 else if(v.tab==='students')body=studentsLeaderboardCard();
 else{
  let notes=statsAssistantCard();
  body='<div class="st-cols'+(notes?'':' one')+'">'+statsGradesCard(gradeDistData(distVals,scope,scopeId,r.from,r.to))+notes+'</div>';
 }
 return '<div class="stats-page"><div class="top st-head"><h1>Статистика</h1>'+statsFilterBar()+'</div>'+
  hero+tabs+'<div class="st-body'+(anim.body?' st-go':'')+'">'+body+'</div></div>';
}
function statsFilterBar(){
 let f=S.statsFilter;
 let periods=[['all','Весь период'],['year','Учебный год']].concat((D.settings.quarters||[]).map(q=>[q.id,e(q.name)]),[['month','Месяц'],['custom','Свой период']]);
 let who;
 if(S.tutorMode){
  who=statsPick('classId','Ученик','students',[['','Все ученики']].concat(tutorStudentsList().map(s=>[s.id,e(studentFio(s))])),f.classId);
 }else{
  let items=[['','Все классы']];
  let cls=sortedClasses(D.classes.filter(c=>c.type!=='club')),clubs=sortedClasses(D.classes.filter(c=>c.type==='club'));
  if(cls.length){items.push({g:'Классы'});cls.forEach(c=>items.push([c.id,e(c.name)]))}
  if(clubs.length){items.push({g:'Кружки'});clubs.forEach(c=>items.push([c.id,e(c.name)]))}
  who=statsPick('classId','Класс','classes',items,f.classId);
 }
 return '<div class="st-filters">'+
  statsPick('period','Период','stCalendar',periods,f.period)+who+
  (f.period==='custom'?'<label class="st-date"><span>с</span><input type="date" aria-label="С" value="'+e(f.from)+'" onchange="statsSetFilter(\'from\',this.value)"></label><label class="st-date"><span>по</span><input type="date" aria-label="По" value="'+e(f.to)+'" onchange="statsSetFilter(\'to\',this.value)"></label>':'')+
  '</div>';
}
/* Готовность уроков: цветная полоса и под ней четыре чётко читаемых показателя */
function statsReadinessBar(ls){
 if(!ls.length)return '';
 let parts=[['green','Заполнены','var(--color-ok)'],['blue','Подготовлены','var(--color-accent)'],['yellow','Частично','var(--color-warn)'],['red','Не подготовлены','var(--color-bad)']]
  .map(p=>({label:p[1],color:p[2],n:ls.filter(l=>lessonStatus(l)===p[0]).length}));
 return '<div class="st-ready"><div class="st-ready-title">Готовность уроков</div>'+
  '<div class="st-ready-bar">'+parts.filter(p=>p.n).map(p=>'<span style="flex:'+p.n+';background:'+p.color+'" title="'+p.label+': '+p.n+'"></span>').join('')+'</div>'+
  '<div class="st-legend">'+parts.map(p=>'<div class="st-leg'+(p.n?'':' zero')+'" style="--c:'+p.color+'"><span class="st-leg-n"><i></i>'+p.n+'</span><span class="st-leg-l">'+p.label+'</span></div>').join('')+'</div></div>';
}
/* Распределение оценок: столбики «вырастают» с упругим отскоком, число едет на их верхушке и набегает от нуля,
   по блеску проходит блик. Кнопка столбика открывает список «кому и когда». */
function statsGradesCard(data){
 let max=Math.max(1,...data.map(d=>d.value));
 let total=data.reduce((s,d)=>s+d.value,0);
 let cols=total>0?'<div class="st-columns">'+data.map((d,i)=>{
  let click=d.onclick&&d.value>0;
  let pct=Math.round(d.value/total*100);
  let delay=i*80;
  let tip='Оценка «'+d.label+'»: '+d.value+' ('+pct+'%)'+(click?' — показать, кому и когда':'');
  return '<'+(click?'button type="button" onclick="'+e(d.onclick)+'"':'div')+' class="st-col'+(click?' click':'')+(d.value?'':' zero')+'" style="--i:'+i+';--c:'+d.color+'" title="'+e(tip)+'">'+
   '<span class="st-col-plot">'+
    (d.value?'<span class="st-col-fill" style="height:'+(d.value/max*100).toFixed(1)+'%;animation-delay:'+(delay+120)+'ms">'+
     '<span class="st-col-num" data-count="'+d.value+'" data-delay="'+(delay+280)+'" style="animation-delay:'+(delay+520)+'ms">'+d.value+'</span>'+
     '<span class="st-col-bar" style="--shine:'+(delay+900)+'ms"></span></span>':'')+
   '</span>'+
   '<span class="st-col-label">'+e(d.label)+'</span>'+
   '<span class="st-col-pct">'+(d.value?pct+'%':'')+'</span></'+(click?'button':'div')+'>';
 }).join('')+'</div>':'<div class="empty">За выбранный период оценок нет.</div>';
 return '<div class="card st-grades"><div class="st-card-head"><h2>Распределение оценок</h2>'+
  (total>0?'<span class="st-pill">Всего <b data-count="'+total+'">'+total+'</b></span>':'')+'</div>'+cols+'</div>';
}
/* Заметки ассистента: всегда на виду, без раскрывающихся блоков */
function statsAssistantCard(){
 let ch=ASSISTANT_CHARACTERS[assistantSettings().character]||ASSISTANT_CHARACTERS.dog;
 let notes=assistantStatsAnalysis();
 if(!notes.length)return '';
 return '<div class="card st-notes"><div class="st-card-head"><span class="st-card-ic">'+ch.emoji+'</span><h2>Заметки ассистента</h2></div>'+
  '<div class="st-note-list'+(notes.length===1?' one':'')+'">'+notes.map((n,i)=>{
   let chips=n.chips&&n.chips.length;
   return '<div class="st-note tone-'+n.tone+'" style="--i:'+i+'"><span class="st-note-ic">'+icon(NOTE_ICONS[n.icon]||'bulb')+'</span>'+
    '<div class="st-note-main"><div class="st-note-title">'+n.title+'</div>'+
    '<div class="st-note-text'+(chips?' clamp':'')+'">'+n.text+'</div>'+
    (chips?'<div class="st-chips">'+n.chips.map(c=>'<button type="button" class="st-chip" onclick="'+(c.kind==='class'?'openClass':'openStudentPage')+'(\''+c.id+'\')">'+icon(c.kind==='class'?'school':'user')+e(c.label)+'</button>').join('')+'</div>':'')+
    '</div></div>';
  }).join('')+'</div></div>';
}
function statsClassesCard(){
  let f=S.statsFilter,r=periodRange();
  let rows;
  if(S.tutorMode){
    rows=tutorStudentsList().map(s=>{
      let ls=tutorLessons(s.id).filter(l=>l.date>=r.from&&l.date<=r.to);
      let gv=[];ls.forEach(l=>Object.values(l.grades||{}).forEach(g=>{let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}));
      let att=avgAttendance(ls),attPct=att?att.pct:null;
      let behaviorCount=0;ls.forEach(l=>{behaviorCount+=Object.keys(l.behaviorNotes||{}).length});
      return {c:s,studentsCount:1,lessonsCount:ls.length,avgGrade:avg(gv),att,attendancePct:attPct===null?null:Math.round(attPct*10)/10,behaviorCount,
        planned:ls.filter(l=>lessonStatus(l)==='red').length,partial:ls.filter(l=>lessonStatus(l)==='yellow').length,prepared:ls.filter(l=>lessonStatus(l)==='blue').length,done:ls.filter(l=>lessonStatus(l)==='green').length};
    });
  }else{
    rows=D.classes.map(c=>{
      let ls=groupLessons(c.id).filter(l=>!l.cancelled&&l.date>=r.from&&l.date<=r.to);
      let gv=[];ls.forEach(l=>Object.values(l.grades||{}).forEach(g=>{let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}));
      let att=avgAttendance(ls),attPct=att?att.pct:null;
      let behaviorCount=0;ls.forEach(l=>{behaviorCount+=Object.keys(l.behaviorNotes||{}).length});
      return {c,studentsCount:peopleGroup(c.id).length,lessonsCount:ls.length,avgGrade:avg(gv),att,attendancePct:attPct===null?null:Math.round(attPct*10)/10,behaviorCount,
        planned:ls.filter(l=>lessonStatus(l)==='red').length,partial:ls.filter(l=>lessonStatus(l)==='yellow').length,prepared:ls.filter(l=>lessonStatus(l)==='blue').length,done:ls.filter(l=>lessonStatus(l)==='green').length};
    });
  }
  let v=statsView(),f2=S.statsFilter;
  let metrics={
   avg:{label:'Средняя',get:x=>x.avgGrade,max:5,fmt:x=>round2(x),color:'var(--color-accent)'},
   att:{label:'Посещаемость',get:x=>x.attendancePct,max:100,fmt:(v,x)=>v===null?'—':S.tutorMode?v+'%':attendanceShort(x.att),color:'var(--color-ok)'},
   lessons:{label:'Уроки',get:x=>x.lessonsCount,fmt:x=>x,color:'var(--color-accent)'},
   behavior:{label:'Замечания',get:x=>x.behaviorCount,fmt:x=>x,color:'var(--color-bad)'}
  };
  let m=metrics[v.metric]||metrics.avg;
  let byValue=f2.sortClasses!=='name';
  let dir=f2.sortDirClasses==='desc'?-1:1;
  let byName=(a,b)=>S.tutorMode?(a.c.lastName+a.c.firstName).localeCompare(b.c.lastName+b.c.firstName,'ru'):compareClasses(a.c,b.c);
  rows.sort((a,b)=>(byValue?(m.get(a)||0)-(m.get(b)||0):byName(a,b))*dir);
  let max=m.max||Math.max(1,...rows.map(m.get));
  let list=rows.map((x,i)=>{
   let val=m.get(x);
   return '<button type="button" class="st-row" style="--i:'+i+'" onclick="'+(S.tutorMode?'openStudentPage':'openClass')+'(\''+x.c.id+'\')" title="Уроков: '+x.lessonsCount+' · средняя: '+round2(x.avgGrade)+' · на уроке в среднем: '+(x.attendancePct===null?'—':S.tutorMode?x.attendancePct+'%':attendanceShort(x.att)+' ('+x.attendancePct+'%)')+' · замечаний: '+x.behaviorCount+'">'+
    '<span class="st-row-name">'+e(S.tutorMode?studentFio(x.c):x.c.name)+'</span>'+
    '<span class="st-row-track"><span class="st-row-bar" style="width:'+((val||0)/max*100).toFixed(1)+'%;background:'+m.color+'"></span></span>'+
    '<span class="st-row-val">'+m.fmt(val,x)+'</span></button>';
  }).join('');
  return '<div class="card"><div class="st-bar-head">'+
   statsSeg(Object.keys(metrics).map(k=>[k,metrics[k].label]),v.metric,'metric')+
   '<div class="st-sort">'+statsPick('sortClasses','Сортировка','stSort',[['name','По алфавиту'],['value','По значению']],byValue?'value':'name')+
   '<button type="button" class="sort-dir-btn" aria-label="Направление сортировки" onclick="statsSetFilter(\'sortDirClasses\',S.statsFilter.sortDirClasses===\'asc\'?\'desc\':\'asc\')">'+icon(f2.sortDirClasses==='asc'?'arrowUp':'arrowDown')+'</button></div></div>'+
   (rows.length?'<div class="st-rows">'+list+'</div>':'<div class="empty">'+(S.tutorMode?'Учеников пока нет.':'Классов пока нет.')+'</div>')+'</div>';
}
function studentsLeaderboardCard(){
 let f=S.statsFilter,r=periodRange();
 let students=modeStudents().filter(s=>s.status!=='archived'&&(!f.classId||(s.classIds||[]).some(i=>groupIds(f.classId).includes(i))));
 let rows=students.map(s=>{
  let ls=activeLessons().filter(l=>(s.classIds||[]).includes(l.classId)&&!l.cancelled&&l.date>=r.from&&l.date<=r.to);
  let gv=[];ls.forEach(l=>{let g=(l.grades||{})[s.id];if(g){let n=gradeNumericValue(g.value);if(n!==null)gv.push(n)}});
  let at=0,ap=0;ls.forEach(l=>{let v=(l.attendance||{})[s.id];if(v){at++;if(v!=='н')ap++}});
  return {s,avgGrade:avg(gv),gradesCount:gv.length,attendancePct:at?Math.round(ap/at*1000)/10:null,absences:at-ap,lessonsCount:ls.length};
 }).filter(x=>x.lessonsCount>0);
 let v=statsView();
 let kinds=[['top','Лучшие'],['low','Нужна помощь'],['att','Посещаемость'],['behavior','Поведение']];
 let parallels={};
 if(!S.tutorMode)D.classes.filter(c=>c.type!=='club').forEach(c=>{
  let m=c.name.match(/^(\d+)/);
  if(m)(parallels[m[1]]=parallels[m[1]]||[]).push(c.id);
 });
 if(Object.keys(parallels).length)kinds.push(['parallel','Параллели']);
 let kind=kinds.some(k=>k[0]===v.rating)?v.rating:'top';
 let graded=rows.filter(x=>x.avgGrade!==null);
 let best=list=>[...list].sort((a,b)=>b.avgGrade-a.avgGrade);
 let body='';
 if(kind==='behavior')body=behaviorLeaderboardCard();
 else if(kind==='parallel'){
  body=Object.keys(parallels).sort((a,b)=>+a-+b).map(g=>{
   let list=graded.filter(x=>(x.s.classIds||[]).some(i=>parallels[g].includes(i)));
   return list.length?'<div class="st-parallel"><h3>Параллель '+g+'</h3>'+statsRankList(best(list).slice(0,3),'avg')+'</div>':'';
  }).join('');
  if(body)body='<div class="st-parallels">'+body+'</div>';
 }else{
  let list=kind==='top'?best(graded):kind==='low'?[...graded].sort((a,b)=>a.avgGrade-b.avgGrade):rows.filter(x=>x.attendancePct!==null).sort((a,b)=>a.attendancePct-b.attendancePct);
  if(list.length)body=statsRankList(list.slice(0,5),kind==='att'?'att':'avg');
 }
 return '<div class="card">'+statsSeg(kinds,kind,'rating')+(body||'<div class="empty">Недостаточно данных для рейтинга.</div>')+'</div>';
}
function statsRankList(rows,type){
 return '<div class="rank-list">'+rows.map((r,i)=>{
  let pct=type==='att'?r.attendancePct:r.avgGrade/5*100;
  return '<div class="rank-row'+(i<3?' top'+(i+1):'')+'" style="--i:'+i+'" onclick="openStudentPage(\''+r.s.id+'\')"><div class="rank-pos">'+(i+1)+'</div><div class="rank-avatar">'+e(studentInitials(r.s))+'</div><div><div class="rank-name">'+studentFio(r.s)+'</div><div class="rank-sub">'+e(studentClassNames(r.s))+'</div></div>'+
   '<div class="st-meter"><span style="width:'+Math.min(100,pct).toFixed(1)+'%"></span></div><div class="st-rank-val">'+(type==='att'?r.attendancePct+'%':round2(r.avgGrade))+'</div></div>';
 }).join('')+'</div>';
}
function openClass(id){if(S.tutorMode){S.view='student';S.studentId=id;S.classId=null;render();return}S.view='class';S.classId=id;S.tab='lessons';render()}
function studentInitials(s){return ((s.lastName||'')[0]||'')+((s.firstName||'')[0]||'')}
function behaviorLeaderboardData(){
 let ls=filteredLessons();
 let map={};
 ls.forEach(l=>{
  let bn=l.behaviorNotes||{};
  Object.keys(bn).forEach(sid=>{
   let txt=(bn[sid]||'').trim();if(!txt)return;
   let s=P(sid);if(!s)return;
   if(!map[sid])map[sid]={s,count:0,items:[]};
   map[sid].count++;
   map[sid].items.push({date:l.date,cls:C(l.classId),note:txt,lessonId:l.id});
  });
 });
 let rows=Object.values(map).sort((a,b)=>b.count-a.count||(a.s.lastName+a.s.firstName).localeCompare(b.s.lastName+b.s.firstName,'ru'));
 rows.forEach(r=>r.items.sort((a,b)=>b.date.localeCompare(a.date)));
 return rows;
}
function behaviorLeaderboardCard(){
 let rows=behaviorLeaderboardData();
 if(!rows.length)return '<div class="empty">За выбранный период замечаний о поведении нет.</div>';
 return '<div class="rank-list">'+rows.slice(0,5).map((r,i)=>
   '<div class="rank-row'+(i<3?' top'+(i+1):'')+'" style="--i:'+i+'" onclick="showBehaviorDetail(\''+r.s.id+'\')"><div class="rank-pos">'+(i+1)+'</div><div class="rank-avatar">'+e(studentInitials(r.s))+'</div><div><div class="rank-name">'+studentFio(r.s)+'</div><div class="rank-sub">'+e(studentClassNames(r.s))+'</div></div><div class="rank-count">'+r.count+'</div></div>'
  ).join('')+'</div>'+
  '<button type="button" class="st-more" onclick="showAllBehavior()">Все ученики ('+rows.length+')</button>';
}
function showAllBehavior(){
 let rows=behaviorLeaderboardData();
 setModalHtml('Все ученики с замечаниями о поведении',
  '<div class="muted small" style="margin-bottom:10px">Всего за выбранный период: <b>'+rows.length+'</b> учеников</div>'+
  '<div style="overflow:auto"><table class="table"><tr><th>Ученик</th><th>Класс</th><th>Кол-во замечаний</th></tr>'+
  rows.map(r=>'<tr class="click" onclick="closeModal();showBehaviorDetail(\''+r.s.id+'\')"><td>'+studentFio(r.s)+'</td><td>'+e(studentClassNames(r.s))+'</td><td>'+r.count+'</td></tr>').join('')+
  '</table></div><div class="toolbar" style="margin-top:14px"><button onclick="closeModal()">Закрыть</button></div>',true);
}
function showBehaviorDetail(sid){
 let rows=behaviorLeaderboardData();
 let r=rows.find(x=>x.s.id===sid);
 if(!r)return;
 setModalHtml(studentFio(r.s)+' — замечания о поведении',
  '<div class="muted small" style="margin-bottom:10px">Всего за выбранный период: <b>'+r.count+'</b></div>'+
  '<div style="overflow:auto"><table class="table"><tr><th>Дата</th><th>Класс</th><th>Замечание</th></tr>'+
  r.items.map(it=>'<tr class="click" onclick="closeModal();openLessonModal(\''+it.lessonId+'\')"><td>'+fmtDate(it.date)+'</td><td>'+(it.cls?e(it.cls.name):'—')+'</td><td>'+e(it.note)+'</td></tr>').join('')+
  '</table></div><div class="toolbar" style="margin-top:14px"><button class="primary" onclick="closeModal();openStudentPage('+"'"+sid+"'"+')">Открыть профиль ученика</button><button onclick="closeModal()">Закрыть</button></div>',true);
}

