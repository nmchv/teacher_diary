/* ===================== РАБОТА: совещания / задачи / коллеги ===================== */
function workPage(){
 let tab=S.workTab||'meetings';
 return '<div class="wk"><div class="top"><div><h1>Работа</h1><div class="muted">Отдельное пространство для административных дел: совещания, задачи, коллеги, документы</div></div></div>'+
  workTilesHtml(['meetings','tasks','colleagues','documents'],tab)+
  (tab==='meetings'?workMeetingsTab():tab==='tasks'?workTasksTab():tab==='colleagues'?workColleaguesTab():tab==='documents'?workDocumentsTab():'')+'</div>';
}
/* сколько дней от сегодня до даты (отрицательное — в прошлом) */
function workDaysTo(date){return Math.round((new Date(date+'T12:00:00')-new Date(toISO(new Date())+'T12:00:00'))/864e5)}
function workInDays(n){return n===0?'сегодня':n===1?'завтра':'через '+n+' '+plural(n,'день','дня','дней')}
/* Крупные плитки вместо вкладок: сразу видно, где что требует внимания */
function workTilesHtml(keys,tab){
 let today=toISO(new Date());
 let tile={
  meetings:()=>{
   let up=D.meetings.filter(m=>m.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
   return {name:'Совещания',ic:'planning',tone:'var(--color-accent)',num:up.length,sub:up.length?'ближайшее '+workInDays(workDaysTo(up[0].date)):'предстоящих нет'};
  },
  tasks:()=>{
   let open=D.workTasks.filter(t=>t.status!=='done');
   let late=open.filter(t=>t.dueDate&&t.dueDate<today).length,now=open.filter(t=>t.dueDate===today).length;
   return {name:'Задачи',ic:'check',tone:late?'var(--color-bad)':'var(--color-warn)',num:open.length,alert:late>0,
    sub:late?'просрочено: '+late+(now?', на сегодня: '+now:''):now?'на сегодня: '+now:open.length?'всё в срок':'открытых нет'};
  },
  colleagues:()=>({name:'Коллеги',ic:'students',tone:'var(--color-ok)',num:D.colleagues.length,sub:D.colleagues.length?'контакты и заметки':'пока никого'}),
  documents:()=>{
   let n=D.documents.length,c=new Set(D.documents.map(d=>d.category||'Без категории')).size;
   return {name:'Документы',ic:'library',tone:'#8b6fd8',num:n,sub:n?c+' '+plural(c,'категория','категории','категорий'):'пока пусто'};
  }
 };
 return '<div class="wk-tiles" role="group" aria-label="Разделы">'+keys.map(k=>{
  let t=tile[k]();
  return '<button type="button" class="wk-tile'+(tab===k?' on':'')+'" style="--tone:'+t.tone+'" aria-pressed="'+(tab===k)+'" onclick="S.workTab=\''+k+'\';render()">'+
   '<span class="wk-tile-name">'+t.name+'</span>'+icon(t.ic)+'<span class="wk-tile-num">'+t.num+'</span><span class="wk-tile-sub'+(t.alert?' alert':'')+'">'+t.sub+'</span></button>';
 }).join('')+'</div>';
}

/* ---- Документы (планирование/отчёты — отдельно от материалов урока) ---- */
function workDocumentsTab(){
 S.docFilter=S.docFilter||{category:'',sort:'date_desc'};
 let f=S.docFilter;
 let cats=[...new Set(D.documents.map(d=>d.category||'Без категории'))].sort((a,b)=>a.localeCompare(b,'ru'));
 let docs=D.documents.filter(d=>!f.category||(d.category||'Без категории')===f.category);
 let sorters={
  date_desc:(a,b)=>b.createdAt.localeCompare(a.createdAt),
  date_asc:(a,b)=>a.createdAt.localeCompare(b.createdAt),
  name:(a,b)=>a.filename.localeCompare(b.filename,'ru'),
  category:(a,b)=>(a.category||'').localeCompare(b.category||'','ru')
 };
 docs=[...docs].sort(sorters[f.sort]||sorters.date_desc);
 return '<div class="card"><div class="top"><h2>Документы</h2><div class="toolbar"><button onclick="document.getElementById(\'doc-upload\').click()">'+icon('plus')+'Загрузить файл</button><input id="doc-upload" type="file" multiple hidden onchange="uploadDocument(this)"></div></div>'+
  '<p class="muted small">Планы, отчёты и другая документация — отдельно от материалов, которые вы используете прямо на уроках.</p>'+
  '<div class="toolbar wk-filters" style="margin-bottom:10px">'+
   '<select onchange="S.docFilter.category=this.value;render()"><option value="">Все категории</option>'+cats.map(c=>'<option value="'+e(c)+'"'+(f.category===c?' selected':'')+'>'+e(c)+'</option>').join('')+'</select>'+
   '<select onchange="S.docFilter.sort=this.value;render()"><option value="date_desc"'+(f.sort==='date_desc'?' selected':'')+'>Сначала новые</option><option value="date_asc"'+(f.sort==='date_asc'?' selected':'')+'>Сначала старые</option><option value="name"'+(f.sort==='name'?' selected':'')+'>По названию</option><option value="category"'+(f.sort==='category'?' selected':'')+'>По категории</option></select>'+
  '</div>'+
  (docs.length?'<div class="wk-docs">'+docs.map(workDocumentRow).join('')+'</div>':'<div class="empty">Документов пока нет.</div>')+
  '</div>';
}
/* цветная метка по типу файла */
function workDocumentRow(d){
 let ext=d.filename.includes('.')?d.filename.split('.').pop().slice(0,4).toLowerCase():'файл';
 let hue={pdf:355,doc:218,docx:218,xls:145,xlsx:145,ppt:25,pptx:25,png:280,jpg:280,jpeg:280}[ext];
 return '<div class="wk-item"><span class="wk-ext" style="--h:'+(hue===undefined?200:hue)+'">'+e(ext)+'</span>'+
  '<div class="wk-item-body"><button type="button" class="wk-title" onclick="openDocument(\''+d.id+'\')" title="Открыть">'+e(d.filename)+'</button>'+
  '<div class="wk-meta"><span class="badge">'+e(d.category||'Без категории')+'</span><span>'+fmtDate(d.createdAt.slice(0,10))+'</span></div></div>'+
  iconBtn('eye','openDocument(\''+d.id+'\')','Открыть')+
  iconBtn('arrowDown','downloadDocument(\''+d.id+'\')','Скачать')+
  iconBtn('edit','renameDocumentCategory(\''+d.id+'\')','Изменить категорию')+
  iconBtn('close','deleteDocumentConfirm(\''+d.id+'\')','Удалить','danger')+'</div>';
}
async function uploadDocument(input){
 for(let f of input.files){
  let did=uid();
  if(!await fileStoreTryPut(did,f))break;
  D.documents.push({id:did,filename:f.name,category:'Без категории',mimeType:f.type,size:f.size,createdAt:new Date().toISOString()});
 }
 save();render();
}
/* Документ открывается в просмотрщике прямо на сайте (js/12b-file-viewer.js). */
async function openDocument(id){
 let d=D.documents.find(x=>x.id===id);if(!d)return;
 let blob=await fileStoreGet(id);
 if(!blob){uiAlert('Файл не найден в хранилище.');return}
 openFileViewer({name:d.filename,type:d.mimeType||blob.type,blob});
}
async function downloadDocument(id){
 let d=D.documents.find(x=>x.id===id);if(!d)return;
 let blob=await fileStoreGet(id);
 if(!blob){uiAlert('Файл не найден в хранилище.');return}
 let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=d.filename;a.click();URL.revokeObjectURL(url);
}
async function renameDocumentCategory(id){
 let d=D.documents.find(x=>x.id===id);
 let nv=await uiPrompt('Категория документа:',d.category||'');
 if(nv!==null){d.category=nv.trim()||'Без категории';save();render()}
}
async function deleteDocumentConfirm(id){
 if(!await uiConfirm('Удалить документ?'))return;
 D.documents=D.documents.filter(x=>x.id!==id);
 fileStoreDelete(id).catch(()=>{});
 save();render();
}

/* ---- Совещания ---- */
function workMeetingsTab(){
 let ms=[...D.meetings].sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
 let today=toISO(new Date());
 let upcoming=ms.filter(m=>m.date>=today),past=ms.filter(m=>m.date<today).reverse();
 let next=upcoming[0],rest=upcoming.slice(1);
 let add='<button class="primary" onclick="openNewMeeting()">'+icon('plus')+'Новое совещание</button>';
 return (next?workNextMeetingHtml(next):'')+
  '<div class="card"><div class="top"><h2>'+(next?'Дальше по плану':'Предстоящие совещания')+'</h2>'+add+'</div>'+
  (rest.length?'<div class="wk-list">'+rest.map(m=>workMeetingRow(m)).join('')+'</div>':'<div class="empty">'+(next?'Других совещаний пока не запланировано.':'Предстоящих совещаний нет.')+'</div>')+'</div>'+
  (past.length?'<div class="card wk-past"><div class="top"><h3>Прошедшие</h3></div><div class="wk-list">'+past.map(m=>workMeetingRow(m)).join('')+'</div></div>':'');
}
function workDateBlock(date){
 let d=new Date(date+'T12:00:00');
 return '<span class="wk-date" title="'+fmtDate(date)+'"><b>'+d.getDate()+'</b><span>'+d.toLocaleDateString('ru-RU',{month:'short'}).replace('.','')+'</span></span>';
}
function workMeetingMeta(m){
 return '<div class="wk-meta">'+[m.time,m.location,m.participants].filter(Boolean).map(x=>'<span>'+e(x)+'</span>').join('')+'</div>';
}
function workNextMeetingHtml(m){
 let weekday=new Date(m.date+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'long'});
 return '<div class="card wk-next">'+workDateBlock(m.date)+
  '<div class="wk-next-body"><div class="wk-kicker"><span class="wk-live"></span>Ближайшее совещание: '+workInDays(workDaysTo(m.date))+', '+weekday+'</div>'+
  '<button type="button" class="wk-title" onclick="openEditMeeting(\''+m.id+'\')">'+e(m.title)+'</button>'+
  workMeetingMeta(m)+(m.agenda?'<div class="wk-agenda">'+e(m.agenda)+'</div>':'')+'</div>'+
  '<div class="toolbar">'+editTextBtn('openEditMeeting(\''+m.id+'\')','Открыть')+iconBtn('close','deleteMeeting(\''+m.id+'\')','Удалить','danger')+'</div></div>';
}
function workMeetingRow(m){
 return '<div class="wk-item" onclick="openEditMeeting(\''+m.id+'\')">'+workDateBlock(m.date)+
  '<div class="wk-item-body"><button type="button" class="wk-title">'+e(m.title)+'</button>'+workMeetingMeta(m)+'</div>'+
  iconBtn('close','event.stopPropagation();deleteMeeting(\''+m.id+'\')','Удалить','danger')+'</div>';
}
function openNewMeeting(){
 setModalHtml('Новое совещание',
  '<label>Тема</label><input id="mt-title" placeholder="Педсовет">'+
  '<label>Дата</label><input id="mt-date" type="date" value="'+e(toISO(new Date()))+'">'+
  '<label>Время</label><input id="mt-time" placeholder="15:30">'+
  '<label>Место / формат</label><input id="mt-loc" placeholder="Каб. 204 / Zoom">'+
  '<label>Участники</label><input id="mt-part" placeholder="Завуч, кл. руководители 5-х классов">'+
  '<label>Повестка / заметки</label><textarea id="mt-agenda" class="autosize"></textarea>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveNewMeeting()">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveNewMeeting(){
 let title=document.getElementById('mt-title').value.trim(),date=document.getElementById('mt-date').value;
 if(!title||!date){uiAlert('Укажите тему и дату.');return}
 D.meetings.push({id:uid(),title,date,time:document.getElementById('mt-time').value.trim(),
  location:document.getElementById('mt-loc').value.trim(),participants:document.getElementById('mt-part').value.trim(),
  agenda:document.getElementById('mt-agenda').value});
 save();closeModal();render();
}
function openEditMeeting(id){
 let m=D.meetings.find(x=>x.id===id);
 setModalHtml('Совещание',
  '<label>Тема</label><input id="mt-title" value="'+e(m.title)+'">'+
  '<label>Дата</label><input id="mt-date" type="date" value="'+e(m.date)+'">'+
  '<label>Время</label><input id="mt-time" value="'+e(m.time||'')+'">'+
  '<label>Место / формат</label><input id="mt-loc" value="'+e(m.location||'')+'">'+
  '<label>Участники</label><input id="mt-part" value="'+e(m.participants||'')+'">'+
  '<label>Повестка / заметки</label><textarea id="mt-agenda" class="autosize">'+e(m.agenda||'')+'</textarea>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditMeeting(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteMeeting(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveEditMeeting(id){
 let m=D.meetings.find(x=>x.id===id);
 m.title=document.getElementById('mt-title').value.trim();m.date=document.getElementById('mt-date').value;
 m.time=document.getElementById('mt-time').value.trim();m.location=document.getElementById('mt-loc').value.trim();
 m.participants=document.getElementById('mt-part').value.trim();m.agenda=document.getElementById('mt-agenda').value;
 save();closeModal();render();
}
async function deleteMeeting(id){if(!await uiConfirm('Удалить совещание?'))return;D.meetings=D.meetings.filter(x=>x.id!==id);save();closeModal();render()}

/* ---- Рабочие задачи ---- */
function priorityLabel(p){return {low:'Низкий',high:'Высокий'}[p]||'Средний'}
function priorityBadgeClass(p){return p==='high'?'red':p==='low'?'':'blue'}
function workTasksTab(){
 let today=toISO(new Date());
 let ts=[...D.workTasks].sort((a,b)=>(a.dueDate||'9999-99-99').localeCompare(b.dueDate||'9999-99-99'));
 let open=ts.filter(t=>t.status!=='done'),done=ts.filter(t=>t.status==='done');
 let groups=[
  ['Просрочено','bad',open.filter(t=>t.dueDate&&t.dueDate<today)],
  ['Сегодня','warn',open.filter(t=>t.dueDate===today)],
  ['Впереди','accent',open.filter(t=>t.dueDate>today)],
  ['Без срока','',open.filter(t=>!t.dueDate)]
 ];
 let head=(title,tone,n)=>'<span>'+title+'</span><i>'+n+'</i>';
 let body=groups.filter(g=>g[2].length).map(g=>'<div class="wk-group"><div class="wk-group-head '+g[1]+'">'+head(g[0],g[1],g[2].length)+'</div><div class="wk-list">'+g[2].map(workTaskRow).join('')+'</div></div>').join('');
 if(done.length)body+='<details class="wk-group"'+(S.workDoneOpen?' open':'')+' ontoggle="S.workDoneOpen=this.open"><summary class="wk-group-head">'+head('Готово','',done.length)+'</summary><div class="wk-list">'+done.map(workTaskRow).join('')+'</div></details>';
 return '<div class="card"><div class="top"><h2>Рабочие задачи</h2><button class="primary" onclick="openNewWorkTask()">'+icon('plus')+'Новая задача</button></div>'+
  (body||'<div class="empty">Задач пока нет.</div>')+'</div>';
}
function workTaskRow(t){
 let done=t.status==='done',days=t.dueDate?workDaysTo(t.dueDate):null,late=!done&&days!==null&&days<0;
 let due=!t.dueDate?'':done||days>1?fmtDate(t.dueDate):late?'опоздание '+(-days)+' '+plural(-days,'день','дня','дней'):workInDays(days);
 let pri=t.priority==='high'?'high':t.priority==='low'?'low':'med';
 return '<div class="wk-item wk-task '+pri+(done?' done':'')+(late?' overdue':'')+'" onclick="openEditWorkTask(\''+t.id+'\')">'+
  '<input type="checkbox" class="wk-check" aria-label="Выполнено" '+(done?'checked':'')+' onclick="event.stopPropagation()" onchange="toggleWorkTaskDone(\''+t.id+'\')">'+
  '<div class="wk-item-body"><button type="button" class="wk-title">'+e(t.title)+'</button><div class="wk-meta">'+
   (t.status==='progress'?'<span class="badge yellow">В работе</span>':'')+
   '<span class="badge '+priorityBadgeClass(t.priority)+'">'+priorityLabel(t.priority)+'</span>'+
   (late?'<span>срок был '+fmtDate(t.dueDate)+'</span>':'')+'</div></div>'+
  (due?'<span class="wk-due"'+(late?' style="color:var(--color-bad)"':days===0&&!done?' style="color:color-mix(in srgb,var(--color-warn) 70%,var(--color-text-primary))"':'')+'>'+due+'</span>':'')+
  iconBtn('close','event.stopPropagation();deleteWorkTask(\''+t.id+'\')','Удалить','danger')+'</div>';
}
function openNewWorkTask(){
 setModalHtml('Новая задача',
  '<label>Задача</label><input id="wt-title" placeholder="Сдать отчёт по успеваемости">'+
  '<label>Срок</label><input id="wt-due" type="date">'+
  '<label>Приоритет</label><select id="wt-pri"><option value="low">Низкий</option><option value="med" selected>Средний</option><option value="high">Высокий</option></select>'+
  '<label>Заметки</label><textarea id="wt-notes" class="autosize"></textarea>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveNewWorkTask()">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveNewWorkTask(){
 let title=document.getElementById('wt-title').value.trim();
 if(!title){uiAlert('Укажите задачу.');return}
 D.workTasks.push({id:uid(),title,dueDate:document.getElementById('wt-due').value,priority:document.getElementById('wt-pri').value,status:'todo',notes:document.getElementById('wt-notes').value});
 save();closeModal();render();
}
function openEditWorkTask(id){
 let t=D.workTasks.find(x=>x.id===id);
 setModalHtml('Задача',
  '<label>Задача</label><input id="wt-title" value="'+e(t.title)+'">'+
  '<label>Срок</label><input id="wt-due" type="date" value="'+e(t.dueDate||'')+'">'+
  '<label>Приоритет</label><select id="wt-pri"><option value="low"'+(t.priority==='low'?' selected':'')+'>Низкий</option><option value="med"'+(t.priority!=='low'&&t.priority!=='high'?' selected':'')+'>Средний</option><option value="high"'+(t.priority==='high'?' selected':'')+'>Высокий</option></select>'+
  '<label>Статус</label><select id="wt-status"><option value="todo"'+(t.status==='todo'?' selected':'')+'>Не начата</option><option value="progress"'+(t.status==='progress'?' selected':'')+'>В работе</option><option value="done"'+(t.status==='done'?' selected':'')+'>Готово</option></select>'+
  '<label>Заметки</label><textarea id="wt-notes" class="autosize">'+e(t.notes||'')+'</textarea>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditWorkTask(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteWorkTask(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveEditWorkTask(id){
 let t=D.workTasks.find(x=>x.id===id);
 t.title=document.getElementById('wt-title').value.trim();t.dueDate=document.getElementById('wt-due').value;
 t.priority=document.getElementById('wt-pri').value;t.status=document.getElementById('wt-status').value;
 t.notes=document.getElementById('wt-notes').value;
 save();closeModal();render();
}
function toggleWorkTaskDone(id){let t=D.workTasks.find(x=>x.id===id);if(t){t.status=t.status==='done'?'todo':'done';save();render()}}
async function deleteWorkTask(id){if(!await uiConfirm('Удалить задачу?'))return;D.workTasks=D.workTasks.filter(x=>x.id!==id);save();closeModal();render()}

/* ---- Коллеги ---- */
function colleagueFio(c){return e(c.lastName)+' '+e(c.firstName)+(c.middleName?' '+e(c.middleName):'')}
function colleagueFioPlain(c){return (c.lastName+' '+c.firstName+(c.middleName?' '+c.middleName:'')).trim()}
function colleagueSearchText(c){
 let parts=[c.lastName||'',c.firstName||'',c.middleName||''];
 let cf=D.settings.fields.colleague.filter(f=>f.visible);
 cf.forEach(f=>{
  let v=c.customFields&&c.customFields[f.key];
  if(v!==undefined&&v!==null&&v!=='')parts.push(String(v));
 });
 return parts.join(' ');
}
function colleagueField(c,key){return (c.customFields&&c.customFields[key])||''}
function hi(text,q){if(!q)return text;let r=new RegExp('('+String(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');return String(text).split(/(<[^>]*>|&#?\w+;)/).map((part,i)=>i%2?part:part.replace(r,'<mark>$1</mark>')).join('')}
function colleagueFormFields(c){
 let cf=D.settings.fields.colleague.filter(f=>f.visible);
 return cf.map(f=>'<label>'+e(f.label)+'</label>'+customFieldInput('clf_'+f.key,f,c.customFields?c.customFields[f.key]:''));
}
function colleagueSearch(val){
 S.colleagueSearch=val;
 render();
 setTimeout(()=>{
  let i=document.getElementById('colleague-search');
  if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length)}catch(e){}}
 },0);
}
/* кружок с инициалами; цвет постоянный для каждого человека */
function workAvatar(c){
 let h=0;for(let ch of String(c.id))h=(h*31+ch.charCodeAt(0))%360;
 return '<span class="wk-avatar" style="--h:'+h+'" aria-hidden="true">'+e((c.lastName||'').charAt(0)+(c.firstName||'').charAt(0))+'</span>';
}
function workColleaguesTab(){
 let cf=D.settings.fields.colleague.filter(f=>f.visible);
 let q=(S.colleagueSearch||'').toLowerCase();
 let cs=[...D.colleagues];
 if(q)cs=cs.filter(c=>colleagueSearchText(c).toLowerCase().includes(q));
 return '<div class="card"><div class="top"><h2>Коллеги</h2><button class="primary" onclick="openNewColleague()">'+icon('plus')+'Добавить коллегу</button></div>'+
  '<div style="margin-bottom:10px"><label style="display:block;font-size:12.5px;font-weight:600;color:var(--color-text-secondary);margin-bottom:5px">Поиск</label><input id="colleague-search" value="'+e(S.colleagueSearch||'')+'" placeholder="ФИО, кабинет и др." oninput="colleagueSearch(this.value)"></div>'+
  '<div style="overflow-x:auto">'+
  (cs.length?'<table class="table restable" id="colleagues-table"><tr><th>ФИО</th>'+cf.map(f=>'<th>'+e(f.label)+'</th>').join('')+'<th style="width:100px;text-align:right"></th></tr>'+
   cs.map(c=>'<tr class="click" onclick="openColleagueCard(\''+c.id+'\')"><td><span class="wk-person">'+workAvatar(c)+'<span>'+hi(colleagueFio(c),q)+'</span></span></td>'+cf.map(f=>{let v=customFieldView(f,c.customFields[f.key]);return '<td>'+hi(v?richTextView(v):'—',q)+'</td>'}).join('')+'<td class="row-actions">'+editBtn('event.stopPropagation();openEditColleague(\''+c.id+'\')','Изменить')+iconBtn('close','event.stopPropagation();deleteColleague(\''+c.id+'\')','Удалить','danger')+'</td></tr>').join('')+'</table>':'<div class="empty">Коллеги пока не добавлены.</div>')+
  '</div></div>';
}
function initColumnResize(tableId,stateKey){
 let table=document.getElementById(tableId);
 if(!table||!table.rows.length)return;
 S[stateKey]=S[stateKey]||{};
 let widths=S[stateKey];
 let headerRow=table.rows[0];
 for(let idx=0;idx<headerRow.cells.length;idx++){
  let th=headerRow.cells[idx];
  if(widths[idx]){
   for(let r=0;r<table.rows.length;r++){let cell=table.rows[r].cells[idx];if(cell)cell.style.width=widths[idx]+'px'}
  }
  if(idx===headerRow.cells.length-1)continue;
  let handle=document.createElement('div');
  handle.className='col-resizer';
  th.appendChild(handle);
  handle.addEventListener('mousedown',function(ev){
   ev.preventDefault();ev.stopPropagation();
   let startX=ev.clientX,startWidth=th.offsetWidth;
   function onMove(e2){
    let newWidth=Math.max(50,startWidth+(e2.clientX-startX));
    for(let r=0;r<table.rows.length;r++){let cell=table.rows[r].cells[idx];if(cell)cell.style.width=newWidth+'px'}
   }
   function onUp(e2){
    document.removeEventListener('mousemove',onMove);
    document.removeEventListener('mouseup',onUp);
    widths[idx]=Math.max(50,startWidth+(e2.clientX-startX));
   }
   document.addEventListener('mousemove',onMove);
   document.addEventListener('mouseup',onUp);
  });
 }
}
function openNewColleague(){
 setModalHtml('Новый коллега',
  '<label>Фамилия</label><input id="cl-last">'+
  '<label>Имя</label><input id="cl-first">'+
  '<label>Отчество</label><input id="cl-mid">'+
  colleagueFormFields({customFields:{}}).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveNewColleague()">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveNewColleague(){
 let last=document.getElementById('cl-last').value.trim(),first=document.getElementById('cl-first').value.trim();
 if(!last||!first){uiAlert('Заполните фамилию и имя.');return}
 let c={id:uid(),lastName:last,firstName:first,middleName:document.getElementById('cl-mid').value.trim(),customFields:{}};
 D.settings.fields.colleague.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('clf_'+f.key);if(el)c.customFields[f.key]=readFieldValue(f,el)});
 D.colleagues.push(c);save();closeModal();render();
}
function openColleagueCard(id){
 let c=D.colleagues.find(x=>x.id===id);
 if(!c)return;
 let cf=D.settings.fields.colleague.filter(f=>f.visible);
 let body='<div class="field-view">'+(cf.map(f=>f.type==='colleagueLink'?'':section(e(f.label),customFieldView(f,c.customFields[f.key]))).join('')||'<div class="muted small">Дополнительных данных пока нет.</div>')+'</div>'+
  '<div class="toolbar" style="margin-top:14px">'+editTextBtn('openEditColleague(\''+id+'\')','Редактировать','primary')+'<button onclick="closeModal()">Закрыть</button></div>';
 setModalHtml(colleagueFio(c),body);
}
function openEditColleague(id){
 let c=D.colleagues.find(x=>x.id===id);
 if(!c)return;
 setModalHtml('Коллега',
  '<label>Фамилия</label><input id="cl-last" value="'+e(c.lastName)+'">'+
  '<label>Имя</label><input id="cl-first" value="'+e(c.firstName)+'">'+
  '<label>Отчество</label><input id="cl-mid" value="'+e(c.middleName||'')+'">'+
  colleagueFormFields(c).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditColleague(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteColleague(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>');
 initAutosize();
}
function saveEditColleague(id){
 let c=D.colleagues.find(x=>x.id===id);
 c.lastName=document.getElementById('cl-last').value.trim();c.firstName=document.getElementById('cl-first').value.trim();
 c.middleName=document.getElementById('cl-mid').value.trim();
 D.settings.fields.colleague.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('clf_'+f.key);if(el)c.customFields[f.key]=readFieldValue(f,el)});
 save();closeModal();render();
}
async function deleteColleague(id){
 if(!await uiConfirm('Удалить коллегу? Ссылки на него (например, «классный руководитель» у классов) тоже будут очищены.'))return;
 D.classes.forEach(cl=>{Object.keys(cl.customFields||{}).forEach(k=>{let fd=fieldByKey('class',k);if(fd&&fd.type==='colleagueLink'&&cl.customFields[k]===id)cl.customFields[k]=''})});
 D.colleagues=D.colleagues.filter(x=>x.id!==id);
 save();closeModal();render();
}

