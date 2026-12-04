/* ===================== НАСТРОЙКИ ===================== */
const SETTINGS_TABS=[['main','Основные'],['appearance','Внешний вид'],['schedule','Расписание'],['grading','Оценивание'],['other','Другое']];
function settingsPage(){
 let tab=S.settingsTab||'main';
 /* анимация появления — только при смене вкладки, а не при каждой перерисовке */
 let entering=S._settingsTabShown!==tab;S._settingsTabShown=tab;
 let body=tab==='main'?settingsMainTab():tab==='appearance'?settingsAppearanceTab():tab==='schedule'?settingsScheduleTab():tab==='grading'?settingsGradingTab():settingsOtherTab();
 S._setFlash=null;
 return '<div class="top"><div><h1>Настройки</h1><div class="muted small">Версия 5.0</div></div></div>'+
  '<div class="tabs settings-tabs" role="tablist">'+SETTINGS_TABS.map(x=>'<button type="button" role="tab" aria-selected="'+(tab===x[0])+'" class="'+(tab===x[0]?'active':'')+'" onclick="setSettingsTab(\''+x[0]+'\')">'+x[1]+'</button>').join('')+'</div>'+
  '<div class="settings-pane'+(entering?' is-entering':'')+'">'+body+'</div>';
}
function setSettingsTab(t){if((S.settingsTab||'main')===t)return;S.settingsTab=t;render()}
function settingsKey(title){return String(title).replace(/[^0-9a-zа-яё]/gi,'')}
/* Раскрытые секции запоминаются, поэтому не схлопываются после каждого изменения */
function settingsBlock(title,body){
 let k=settingsKey(title),open=!!(S.settingsOpen&&S.settingsOpen[k]);
 return '<section class="settings-section'+(open?' settings-section--open':'')+'">'+
  '<h2 class="settings-head" role="button" tabindex="0" aria-expanded="'+open+'" onclick="toggleSettingsSection(this,\''+k+'\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();toggleSettingsSection(this,\''+k+'\')}"><span class="settings-title">'+title+'</span>'+icon('down','sec-che')+'</h2>'+
  '<div class="settings-body"><div class="settings-inner"><div class="settings-pad">'+body+'</div></div></div></section>';
}
function toggleSettingsSection(h,k){
 S.settingsOpen=S.settingsOpen||{};
 let sec=h.parentElement,open=!sec.classList.contains('settings-section--open');
 sec.classList.toggle('settings-section--open',open);
 h.setAttribute('aria-expanded',open);
 S.settingsOpen[k]=open;
}
/* ---- Общие элементы секций ---- */
function settingsToggle(text,checked,onchange){
 return '<label class="set-toggle"><span>'+text+'</span><input type="checkbox" class="switch" '+(checked?'checked':'')+' onchange="'+onchange+'"></label>';
}
/* mv(i,dir) возвращает код вызова перемещения строки */
function settingsRow(list,i,len,mv,actions,content){
 return '<div class="set-row'+(S._setFlash===list+':'+i?' is-flash':'')+'">'+moveBtns(mv(i,-1),mv(i,1),i,len)+
  '<span class="set-row-text">'+content+'</span><span class="set-row-actions">'+actions+'</span></div>';
}
function settingsList(list,arr,mv,rm,emptyText,content){
 if(!arr.length)return '<div class="empty">'+(emptyText||'Список пуст.')+'</div>';
 return '<div class="set-list">'+arr.map((g,i)=>settingsRow(list,i,arr.length,(k,d)=>mv+'('+k+','+d+')',iconBtn('close',rm+'('+i+')','Удалить','danger'),content?content(g,i):e(g))).join('')+'</div>';
}
function settingsAddRow(inputId,placeholder,onclick,label){
 return '<div class="set-add"><input id="'+inputId+'" placeholder="'+placeholder+'" onkeydown="if(event.key===\'Enter\'){event.preventDefault();'+onclick+'}">'+addBtn(onclick,label)+'</div>';
}
function settingsMoved(list,j){S._setFlash=list+':'+j}

function settingsMainTab(){
 let sub=S.fieldsSub||'student';
 let entering=S._fieldsSubShown!==sub;S._fieldsSubShown=sub;
 let levels=D.settings.libraryGradeLevels||[];
 return settingsBlock('Профиль',
   '<label for="teacher-name">Ваше ФИО</label>'+
   '<input id="teacher-name" value="'+e(D.settings.teacherName||'')+'" placeholder="Иванова Мария Петровна" onchange="setTeacherName(this.value)">'+
   '<p class="muted small">ФИО подставляется в шапки печатных отчётов и ведомостей.</p>')+
   settingsBlock('Параллели в библиотеке уроков и материалах',
   '<p class="muted small">Список папок-параллелей для группировки и фильтра в разделах «Библиотека уроков» и «Материалы». Уберите лишние или добавьте свои — например «10А спецкласс».</p>'+
   settingsList('grade',levels,'moveGradeLevel','removeGradeLevel','Параллелей пока нет.')+
   settingsAddRow('new-grade-level','например, 10','addGradeLevel()','Добавить параллель'))+
   settingsBlock('Поля',
   '<div class="tabs tabs-sub">'+[['student','Поля учеников'],['class','Поля классов'],['lesson','Поля уроков'],['colleague','Поля коллег']].map(x=>'<button type="button" class="'+(sub===x[0]?'active':'')+'" onclick="setFieldsSub(\''+x[0]+'\')">'+x[1]+'</button>').join('')+'</div>'+
   '<div class="fields-pane'+(entering?' is-entering':'')+'">'+fieldsEditor(sub)+'</div>');
}
function setFieldsSub(v){if((S.fieldsSub||'student')===v)return;S.fieldsSub=v;render()}
function fieldsEditor(entity){
 let fields=D.settings.fields[entity];
 return '<div class="set-list">'+fields.map((f,i)=>settingsRow('field-'+entity,i,fields.length,(k,d)=>'moveField(\''+entity+'\','+k+','+d+')',
   '<label class="switch-inline" title="Показывать поле"><input type="checkbox" class="switch" '+(f.visible?'checked':'')+' onchange="toggleFieldVisible(\''+entity+'\',\''+f.key+'\')"><span>видимо</span></label>'+
   editBtn('renameField(\''+entity+'\',\''+f.key+'\')','Переименовать')+
   (f.system?'<span class="ibtn-ph" aria-hidden="true"></span>':iconBtn('close','deleteField(\''+entity+'\',\''+f.key+'\')','Удалить поле','danger')),
   '<span class="fname">'+e(f.label)+'</span><small class="muted">'+fieldTypeLabel(f.type)+(f.system?' · системное':'')+'</small>'
  )).join('')+
  '</div><div class="toolbar">'+addBtn('openAddField(\''+entity+'\')','Добавить поле','primary')+'</div>';
}
function fieldTypeLabel(t){return {text:'короткий текст',longtext:'длинный текст',number:'число',date:'дата',boolean:'да/нет',select:'выбор из списка',colleagueLink:'коллега (ссылка)'}[t]||t}
function moveField(entity,i,dir){
 let arr=D.settings.fields[entity];let j=i+dir;if(j<0||j>=arr.length)return;
 [arr[i],arr[j]]=[arr[j],arr[i]];settingsMoved('field-'+entity,j);save();render();
}
function toggleFieldVisible(entity,key){
 let f=fieldByKey(entity,key);f.visible=!f.visible;save();
}
function renameField(entity,key){
 let f=fieldByKey(entity,key);
 let nv=prompt('Новое название поля:',f.label);
 if(nv&&nv.trim()){f.label=nv.trim();save();render()}
}
function deleteField(entity,key){
 if(!confirm('Удалить пользовательское поле? Введённые данные в этом поле будут скрыты.'))return;
 D.settings.fields[entity]=D.settings.fields[entity].filter(f=>f.key!==key);save();render();
}
function openAddField(entity){
 setModalHtml('Новое поле',
  '<label>Название</label><input id="nf-label">'+
  '<label>Тип</label><select id="nf-type"><option value="text">Короткий текст</option><option value="longtext">Длинный текст</option><option value="number">Число</option><option value="date">Дата</option><option value="boolean">Да/нет</option><option value="select">Выбор из списка</option><option value="colleagueLink">Коллега (ссылка на карточку)</option></select>'+
  '<div id="nf-opts-wrap" style="display:none"><label>Варианты (через запятую)</label><input id="nf-opts"></div>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveNewField(\''+entity+'\')">Добавить</button><button onclick="closeModal()">Отмена</button></div>');
 document.getElementById('nf-type').onchange=e2=>{document.getElementById('nf-opts-wrap').style.display=e2.target.value==='select'?'block':'none'};
}
function saveNewField(entity){
 let label=document.getElementById('nf-label').value.trim();
 if(!label){alert('Укажите название поля.');return}
 let type=document.getElementById('nf-type').value;
 let options=type==='select'?document.getElementById('nf-opts').value.split(',').map(x=>x.trim()).filter(Boolean):undefined;
 D.settings.fields[entity].push({key:'custom_'+uid(),label,type,system:false,visible:true,options});
 save();closeModal();render();
}
const ASSISTANT_NOTE_OPTIONS=[['classCompare','Сравнение классов по средней оценке'],['attendance','Посещаемость ниже 75% по классам'],['behaviorClass','Заметки о поведении по классам'],['strongStudents','Сильные ученики по оценкам'],['weakStudents','Ученикам нужна поддержка (оценки ниже среднего)'],['absences','Ученики с множеством пропусков'],['behaviorStudent','Ученики с заметками о поведении']];
function settingsAppearanceTab(){
 let as=assistantSettings();
 return settingsBlock('Тема оформления',
   '<div class="toolbar" role="group" aria-label="Тема оформления">'+
   TeacherDiaryTheme.list.map(t=>'<button type="button" class="'+(D.settings.colorMode===t.id?'primary':'')+'" aria-pressed="'+(D.settings.colorMode===t.id)+'" onclick="TeacherDiaryTheme.choose(\''+t.id+'\')">'+t.name+'</button>').join('')+
   '</div><p class="muted small">Тему можно выбрать и из списка в шапке.</p>')+
   settingsBlock('Город для погоды',
   '<label for="weather-city">Город, по которому показывать погоду на главной</label>'+
   '<select id="weather-city" onchange="setWeatherCity(this.value)">'+
   Object.keys(WEATHER_CITY_COORDS).map(c=>'<option value="'+e(c)+'"'+(D.settings.weatherCity===c?' selected':'')+'>'+e(c)+'</option>').join('')+
   '</select><p class="muted small">Погода обновляется каждые 10 минут через сервис Open-Meteo.</p>')+
   settingsBlock('🐾 Ассистент',
   '<p class="muted small">Помощник, как в старых версиях Windows — время от времени подскажет полезную мелочь или скажет пару тёплых слов. Можно перетаскивать по экрану, кликнуть — новый совет.</p>'+
   '<div class="set-list">'+
    settingsToggle('Показывать ассистента',as.enabled,'setAssistantEnabled(this.checked)')+
    settingsToggle('Поддерживающие и мотивационные сообщения',as.motivation!==false,'setAssistantMotivation(this.checked)')+
   '</div>'+
   '<div class="set-group"><label>Персонаж</label><div class="toolbar">'+
   Object.keys(ASSISTANT_CHARACTERS).map(k=>'<button type="button" class="'+(as.character===k?'primary':'')+'" aria-pressed="'+(as.character===k)+'" onclick="setAssistantChar(\''+k+'\')">'+ASSISTANT_CHARACTERS[k].emoji+' '+ASSISTANT_CHARACTERS[k].name+'</button>').join('')+
   '</div></div>'+
   '<div class="set-group"><label>Как часто напоминать о себе</label><div class="toolbar">'+
   [[10,'10 мин'],[20,'20 мин'],[40,'40 мин'],[60,'1 час']].map(o=>'<button type="button" class="'+(as.freq===o[0]?'primary':'')+'" aria-pressed="'+(as.freq===o[0])+'" onclick="setAssistantFreq('+o[0]+')">'+o[1]+'</button>').join('')+
   '</div></div>'+
   '<div class="set-group"><h3>Заметки ассистента в статистике</h3>'+
   '<div class="set-list">'+settingsToggle('Показывать заметки ассистента',as.notes.enabled!==false,'setAssistantNotesEnabled(this.checked)')+'</div>'+
   '<p class="muted small">Что показывать:</p>'+
   '<div class="set-list">'+ASSISTANT_NOTE_OPTIONS.map(o=>settingsToggle(o[1],as.notes[o[0]]!==false,'setAssistantNote(\''+o[0]+'\',this.checked)')).join('')+'</div>'+
   '<p class="muted small">Классы для анализа (пусто — все классы):</p>'+
   (D.classes.length?'<div class="set-list set-scroll">'+D.classes.map(c=>settingsToggle(e(c.name),as.notes.classes&&as.notes.classes.includes(c.id),'toggleAssistantNoteClass(\''+c.id+'\')')).join('')+'</div>':'<div class="empty">Классов пока нет.</div>')+
   '</div>'+
   '<p class="muted small">Кнопка «🫥 Спрятать частично» у ассистента оставляет его выглядывающим с края экрана — нажмите на него снова, чтобы вернуть полностью. Чтобы выключить совсем — выключите переключатель «Показывать ассистента» выше.</p>'+
   '<div class="toolbar"><button type="button" class="primary" onclick="assistantSpeak()">Спросить совет прямо сейчас</button><button type="button" onclick="assistantMotivate()">💛 Попросить поддержку</button><button type="button" onclick="assistantPeek()">🫥 Спрятать частично</button></div>');
}
function setAssistantEnabled(v){assistantSettings().enabled=v;if(v)assistantSettings().peeked=false;save();initAssistant()}
function setAssistantMotivation(v){assistantSettings().motivation=v;save()}
function setAssistantChar(k){assistantSettings().character=k;save();initAssistant();render()}
function setAssistantFreq(n){assistantSettings().freq=n;save();initAssistant();render()}
/* переключатели сами показывают новое состояние — перерисовка не нужна, анимация не сбивается */
function setAssistantNotesEnabled(v){let n=assistantSettings().notes;n.enabled=v;save()}
function setAssistantNote(k,v){let n=assistantSettings().notes;n[k]=v;save()}
function toggleAssistantNoteClass(id){let n=assistantSettings().notes;n.classes=n.classes||[];let i=n.classes.indexOf(id);if(i>=0)n.classes.splice(i,1);else n.classes.push(id);save()}
function settingsScheduleTab(){
 let times=getLessonTimes();
 return settingsBlock('Дни недели в расписании',
   '<div class="set-list">'+settingsToggle('Показывать субботу как учебный день',D.settings.showSaturday,'toggleShowSaturday(this.checked)')+'</div>'+
   '<p class="muted small">Если выключить — суббота уберётся из недельного расписания, свободной таблицы «Расписание класса» и списка дней для авторасстановки.</p>')+
   settingsBlock('Формальное расписание (нагрузка)',
   '<p class="muted small">Задайте формальное расписание: какие уроки и для каких классов проходят в каждый день недели. Эта таблица показывается по кнопке «Моё расписание» на главной.</p>'+
   (D.settings.formalSchedule&&D.settings.formalSchedule.length?'<div class="muted small">Записей в формальном расписании: <b>'+D.settings.formalSchedule.length+'</b></div>':'<div class="empty">Формальное расписание пока не задано.</div>')+
   '<div class="toolbar">'+editTextBtn('openEditFormalSchedule()','Настроить формальное расписание','primary')+'</div>')+
   settingsBlock('Четверти учебного года',
   '<p class="muted small">Задайте границы четвертей один раз — тогда в статистике и на графиках оценок можно будет точно фильтровать «по четверти» вместо приблизительного периода.</p>'+
   (D.settings.quarters.length?'<table class="table set-table"><thead><tr><th>Название</th><th>С</th><th>По</th><th></th></tr></thead><tbody>'+
     D.settings.quarters.map(q=>'<tr><td>'+e(q.name)+'</td><td>'+fmtDate(q.startDate)+'</td><td>'+fmtDate(q.endDate)+'</td><td class="set-actions">'+editBtn('openEditQuarter(\''+q.id+'\')','Изменить четверть')+iconBtn('close','deleteQuarter(\''+q.id+'\')','Удалить четверть','danger')+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">Четверти пока не заданы.</div>')+
   '<div class="toolbar">'+addBtn('openAddQuarter()','Добавить четверть','primary')+'</div>')+
   settingsBlock('Блокировки расписания (каникулы, выходные)',
   (D.scheduleBlocks.length?'<table class="table set-table"><thead><tr><th>Причина</th><th>С</th><th>По</th><th>Уроки</th><th></th></tr></thead><tbody>'+
    D.scheduleBlocks.map(b=>'<tr><td>'+e(b.reason)+'</td><td>'+fmtDate(b.startDate)+'</td><td>'+fmtDate(b.endDate)+'</td><td>'+(b.lessonNumbers&&b.lessonNumbers.length?b.lessonNumbers.join(', '):'весь день')+'</td><td class="set-actions">'+iconBtn('close','deleteBlock(\''+b.id+'\')','Удалить блокировку','danger')+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">Блокировок пока нет.</div>')+
   '<div class="toolbar">'+addBtn('openAddBlock()','Добавить блокировку','primary')+'</div>')+
   settingsBlock('Расписание звонков',
   '<p class="muted small">Время начала и конца каждого урока. Порядок уроков можно менять стрелками, удалять лишние или добавлять новые.</p>'+
   settingsList('time',times,'moveLessonTime','removeLessonTime','Уроков нет — добавьте первый или сбросьте к умолчанию.',(t,i)=>
    '<b class="set-num">Урок '+t.n+'</b>'+
    '<label class="set-time"><span>Начало</span><input type="time" value="'+e(t.start)+'" onchange="setLessonTimeStart('+i+',this.value)"></label>'+
    '<label class="set-time"><span>Конец</span><input type="time" value="'+e(t.end)+'" onchange="setLessonTimeEnd('+i+',this.value)"></label>')+
   '<div class="set-add">'+
    '<label class="set-field"><span>Номер урока</span><input id="lt-num" type="number" min="1" class="w-num"></label>'+
    '<label class="set-field"><span>Начало</span><input id="lt-start" type="time" class="w-time"></label>'+
    '<label class="set-field"><span>Конец</span><input id="lt-end" type="time" class="w-time"></label>'+
    addBtn('addLessonTime()','Добавить урок')+
   '</div>'+
   '<div class="toolbar"><button type="button" class="danger" onclick="resetLessonTimes()">Сбросить к умолчанию</button></div>')+
    settingsBlock('Рабочие часы репетитора',
    '<p class="muted small">Укажите начало и конец рабочего дня. По этим часам строится таблица недельного расписания в режиме репетитора.</p>'+
    '<div class="row" style="display:flex;gap:12px;align-items:flex-end">'+
     '<div style="flex:1"><label>Начало рабочего дня</label><input type="time" id="tutor-work-start" value="'+e(D.settings.tutorWorkStart||'08:00')+'" onchange="setTutorWorkStart(this.value)"></div>'+
     '<div style="flex:1"><label>Конец рабочего дня</label><input type="time" id="tutor-work-end" value="'+e(D.settings.tutorWorkEnd||'22:00')+'" onchange="setTutorWorkEnd(this.value)"></div>'+
    '</div>');
}
function setTutorWorkStart(v){D.settings.tutorWorkStart=v;save();render()}
function setTutorWorkEnd(v){D.settings.tutorWorkEnd=v;save();render()}
function toggleShowSaturday(val){D.settings.showSaturday=val;save()}
function openAddQuarter(){
 setModalHtml('Новая четверть',
  '<label>Название</label><input id="q-name" placeholder="1 четверть">'+
  '<label>С</label><input id="q-start" type="date">'+
  '<label>По</label><input id="q-end" type="date">'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveNewQuarter()">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveNewQuarter(){
 let name=document.getElementById('q-name').value.trim(),start=document.getElementById('q-start').value,end=document.getElementById('q-end').value;
 if(!name||!start||!end){alert('Заполните название и обе даты.');return}
 D.settings.quarters.push({id:uid(),name,startDate:start,endDate:end});
 save();closeModal();render();
}
function openEditQuarter(id){
 let q=D.settings.quarters.find(x=>x.id===id);
 setModalHtml('Четверть',
  '<label>Название</label><input id="q-name" value="'+e(q.name)+'">'+
  '<label>С</label><input id="q-start" type="date" value="'+e(q.startDate)+'">'+
  '<label>По</label><input id="q-end" type="date" value="'+e(q.endDate)+'">'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditQuarter(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteQuarter(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveEditQuarter(id){
 let q=D.settings.quarters.find(x=>x.id===id);
 q.name=document.getElementById('q-name').value.trim();q.startDate=document.getElementById('q-start').value;q.endDate=document.getElementById('q-end').value;
 save();closeModal();render();
}
function deleteQuarter(id){if(!confirm('Удалить четверть?'))return;D.settings.quarters=D.settings.quarters.filter(x=>x.id!==id);save();closeModal();render()}
function openAddBlock(){
 setModalHtml('Новая блокировка расписания',
  '<label>Название/причина</label><input id="b-reason" placeholder="Каникулы">'+
  '<label>С</label><input id="b-start" type="date">'+
  '<label>По</label><input id="b-end" type="date">'+
  '<label>Номера уроков (через запятую, пусто = весь день)</label><input id="b-nums" placeholder="1,2,3">'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveBlock()">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveBlock(){
 let reason=document.getElementById('b-reason').value.trim(),start=document.getElementById('b-start').value,end=document.getElementById('b-end').value||start;
 if(!reason||!start){alert('Укажите название и дату.');return}
 let numsRaw=document.getElementById('b-nums').value.trim();
 let nums=numsRaw?numsRaw.split(',').map(x=>+x.trim()).filter(Boolean):[];
 D.scheduleBlocks.push({id:uid(),reason,startDate:start,endDate:end,lessonNumbers:nums});
 save();closeModal();render();
}
function deleteBlock(id){if(!confirm('Удалить блокировку?'))return;D.scheduleBlocks=D.scheduleBlocks.filter(b=>b.id!==id);save();render()}
function getLessonTimes(){return D.settings.lessonTimes||JSON.parse(JSON.stringify(LESSON_TIMES));}
function ensureLessonTimes(){if(!D.settings.lessonTimes)D.settings.lessonTimes=JSON.parse(JSON.stringify(LESSON_TIMES));return D.settings.lessonTimes;}
function setLessonTimeStart(i,v){let t=ensureLessonTimes()[i];if(t){t.start=v;save();render()}}
function setLessonTimeEnd(i,v){let t=ensureLessonTimes()[i];if(t){t.end=v;save();render()}}
function addLessonTime(){
 let n=document.getElementById('lt-num').value.trim(),s=document.getElementById('lt-start').value,en=document.getElementById('lt-end').value;
 if(!n||!s||!en){alert('Укажите номер, начало и конец.');return}
 let times=ensureLessonTimes();
 if(times.some(x=>x.n===+n)){alert('Такой номер урока уже есть.');return}
 times.push({n:+n,start:s,end:en});
 times.sort((a,b)=>a.n-b.n);
 save();render();
}
function removeLessonTime(i){let times=ensureLessonTimes();times.splice(i,1);save();render();}
function moveLessonTime(i,dir){let times=ensureLessonTimes();let j=i+dir;if(j<0||j>=times.length)return;[times[i],times[j]]=[times[j],times[i]];settingsMoved('time',j);save();render();}
function resetLessonTimes(){if(!confirm('Сбросить расписание звонков к значениям по умолчанию?'))return;delete D.settings.lessonTimes;save();render()}
function settingsGradingTab(){
  return settingsBlock('Шкала оценок',
    '<p class="muted small">Значения, которые предлагаются при выставлении оценки, и категории в диаграмме «Распределение оценок». Порядок — как в списке ниже.</p>'+
    settingsList('scale',D.settings.gradeScale||[],'moveGradeScale','removeGradeScale','Шкала пуста.')+
    settingsAddRow('new-grade-scale','например, 3/4 или зачёт','addGradeScale()','Добавить значение'))+
    settingsBlock('Шаблоны комментариев к оценкам',
    '<p class="muted small">Варианты, которые подсказываются при вводе комментария к оценке. Можно всегда напечатать и свой текст.</p>'+
    settingsList('comment',D.settings.gradeCommentTemplates||[],'moveCommentTemplate','removeCommentTemplate','Шаблонов пока нет.')+
    settingsAddRow('new-comment-template','например, Не сдал(а) работу','addCommentTemplate()','Добавить вариант'))+
    settingsBlock('Накопительная система баллов',
    '<label for="points-threshold">Порог обмена баллов на оценку</label><input id="points-threshold" type="number" min="1" class="w-num" value="'+(D.settings.pointsThreshold||5)+'" onchange="setPointsThreshold(this.value)">'+
    '<p class="muted small">Используется в режиме «Начать урок» — баллы можно ставить за короткие ответы, а по достижении порога обменять на полноценную оценку.</p>');
}
function settingsOtherTab(){
  return settingsBlock('Обратная связь',
    '<p class="muted small">Нашли ошибку или есть предложение? Напишите нам через форму обратной связи.</p>'+
    '<div class="toolbar"><button type="button" class="primary" onclick="openFeedbackForm()">Открыть форму обратной связи</button></div>')+
    settingsBlock('Документы и соглашения',
    '<p class="muted small">Здесь будут размещены документы: соглашение на использование, обработка персональных данных и прочие договора. Раздел заполняется.</p>'+
    '<div class="empty">Документы скоро появятся.</div>');
}
function addGradeScale(){
 let el=document.getElementById('new-grade-scale');
 let v=el.value.trim();
 if(!v)return;
 D.settings.gradeScale=D.settings.gradeScale||[];
 if(!D.settings.gradeScale.includes(v))D.settings.gradeScale.push(v);
 save();render();
}
function removeGradeScale(i){D.settings.gradeScale.splice(i,1);save();render()}
function moveGradeScale(i,dir){let arr=D.settings.gradeScale;let j=i+dir;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];settingsMoved('scale',j);save();render()}
function addCommentTemplate(){
 let el=document.getElementById('new-comment-template');
 let v=el.value.trim();
 if(!v)return;
 D.settings.gradeCommentTemplates=D.settings.gradeCommentTemplates||[];
 if(!D.settings.gradeCommentTemplates.includes(v))D.settings.gradeCommentTemplates.push(v);
 save();render();
}
function removeCommentTemplate(i){D.settings.gradeCommentTemplates.splice(i,1);save();render()}
function moveCommentTemplate(i,dir){let arr=D.settings.gradeCommentTemplates;let j=i+dir;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];settingsMoved('comment',j);save();render()}
function addGradeLevel(){
 let el=document.getElementById('new-grade-level');
 let v=el.value.trim();
 if(!v)return;
 D.settings.libraryGradeLevels=D.settings.libraryGradeLevels||[];
 if(!D.settings.libraryGradeLevels.includes(v))D.settings.libraryGradeLevels.push(v);
 save();render();
}
function removeGradeLevel(i){D.settings.libraryGradeLevels.splice(i,1);save();render()}
function moveGradeLevel(i,dir){let arr=D.settings.libraryGradeLevels;let j=i+dir;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];settingsMoved('grade',j);save();render()}
function setTeacherName(v){D.settings.teacherName=v.trim();save()}
function setPointsThreshold(v){D.settings.pointsThreshold=Math.max(1,+v||5);save()}
function setWeatherCity(v){D.settings.weatherCity=v;save();initWeather();render()}
function openFeedbackForm(){
  setModalHtml('Обратная связь',
    '<p class="muted small">Опишите проблему или предложение. Сообщение отправится разработчику.</p>'+
    '<textarea id="feedback-text" rows="6" style="margin-top:8px" placeholder="Напишите здесь…"></textarea>'+
    '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="sendFeedback()">Отправить</button><button onclick="closeModal()">Отмена</button></div>');
}
function sendFeedback(){
  let text=document.getElementById('feedback-text').value.trim();
  if(!text){alert('Напишите сообщение.');return}
  closeModal();
  alert('Сообщение отправлено. Спасибо!');
}

function gradeOptionsHtml(selected){
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 return levels.map(n=>'<option value="'+e(n)+'"'+(String(selected)===String(n)?' selected':'')+'>'+e(n)+'</option>').join('');
}
function templateCardHtml(t){
 let lf=D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key));
 let details=lf.map(f=>section(f.label,t.fields[f.key])).join('');
 return '<div class="card"><details class="dblock" style="margin:0"><summary><span><b>'+e(t.name)+'</b>'+(t.topic?' <span class="muted small">· '+e(t.topic)+'</span>':'')+'</span></summary>'+
  '<div class="dbody">'+(details||'<div class="muted small">Поля пока не заполнены.</div>')+'</div></details>'+
  '<div class="toolbar" style="margin-top:12px;flex-wrap:wrap"><button class="primary" style="flex:1;min-width:200px" onclick="openPlaceTemplateInSchedule(\''+t.id+'\')">📅 Разместить в расписании</button>'+editTextBtn('openEditTemplate(\''+t.id+'\')','Изменить','','flex:1;min-width:120px')+'<button class="danger" style="flex:1;min-width:120px" onclick="deleteTemplate(\''+t.id+'\')">Удалить</button></div>'+
  '</div>';
}
function setLibraryGradeFilter(v){S.libraryClassFilter=v;render()}
function lessonLibraryPage(){
 let filter=S.libraryClassFilter||'';
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 let gradeOpts=levels.map(n=>'<option value="'+e(n)+'"'+(filter===String(n)?' selected':'')+'>'+n+'-е классы</option>').join('');
 let filterHtml='<select onchange="setLibraryGradeFilter(this.value)" style="width:auto;display:inline-block"><option value=""'+(filter===''?' selected':'')+'>Все параллели</option><option value="__none__"'+(filter==='__none__'?' selected':'')+'>Без параллели</option>'+gradeOpts+'</select>';
 if(!D.lessonTemplates.length){
  return '<div class="top"><div><h1>Библиотека уроков</h1><div class="muted">Составьте урок заранее (тема, план, домашнее задание и т.д.), а потом сразу расставьте его по расписанию — в том числе одновременно на несколько параллельных классов</div></div>'+
   '<button class="primary" onclick="openAddTemplate()">＋ Новый урок в библиотеку</button></div>'+
   '<div class="card empty">В библиотеке пока нет уроков.</div>';
 }
 let groups={};
 D.lessonTemplates.forEach(t=>{let key=(t.gradeNumber===null||t.gradeNumber===undefined||t.gradeNumber==='')?'__none__':String(t.gradeNumber);(groups[key]=groups[key]||[]).push(t)});
 let sections=[];
 levels.forEach(n=>{
  let key=String(n);
  if(!groups[key])return;
  if(filter&&filter!==key)return;
  sections.push({title:n+'-е классы',items:groups[key]});
  delete groups[key];
 });
 if(!filter){
  Object.keys(groups).forEach(key=>{
   if(key==='__none__')return;
   sections.push({title:key+' (параллель убрана из настроек)',items:groups[key]});
  });
 }
 if(groups.__none__&&(!filter||filter==='__none__')){
  sections.push({title:'Без параллели',items:groups.__none__});
 }
 let body=sections.length?sections.map(sec=>
  '<h3 style="margin:18px 0 8px">'+e(sec.title)+' <span class="muted small">('+sec.items.length+')</span></h3>'+
  sec.items.map(templateCardHtml).join('')
 ).join(''):'<div class="card empty">В этой папке пока нет уроков.</div>';
 return '<div class="top"><div><h1>Библиотека уроков</h1><div class="muted">Составьте урок заранее (тема, план, домашнее задание и т.д.), а потом сразу расставьте его по расписанию — в том числе одновременно на несколько параллельных классов</div></div>'+
  '<button class="primary" onclick="openAddTemplate()">＋ Новый урок в библиотеку</button></div>'+
  '<div class="toolbar" style="margin-bottom:6px">Параллель: '+filterHtml+'</div>'+
  body;
}
function templateFormFields(t){
 let lf=D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key));
 return lf.map(f=>'<label>'+e(f.label)+'</label>'+customFieldInput('t-lf_'+f.key,f,t.fields?t.fields[f.key]:''));
}
function openAddTemplate(){
 setModalHtml('Новый урок в библиотеку',
  '<label>Название (для себя, в списке библиотеки)</label><input id="t-name" placeholder="Стандартный урок географии">'+
  '<label>Параллель (папка в библиотеке)</label><select id="t-grade"><option value="">— без параллели —</option>'+gradeOptionsHtml('')+'</select>'+
  '<label>Тема урока</label><input id="t-topic" placeholder="Атмосфера Земли">'+
  templateFormFields({fields:{}}).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveTemplate()">Сохранить в библиотеку</button><button onclick="closeModal()">Отмена</button></div>',true);
 initAutosize();
}
function saveTemplate(){
 let name=document.getElementById('t-name').value.trim();
 if(!name){alert('Укажите название.');return}
 let fields={};
 D.settings.fields.lesson.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('t-lf_'+f.key);if(el)fields[f.key]=readFieldValue(f,el)});
 let gradeVal=document.getElementById('t-grade').value;
 D.lessonTemplates.push({id:uid(),name,gradeNumber:gradeVal||null,topic:document.getElementById('t-topic').value.trim(),fields});
 save();closeModal();render();
}
function openEditTemplate(id){
 let t=D.lessonTemplates.find(x=>x.id===id);if(!t)return;
 setModalHtml('Урок в библиотеке',
  '<label>Название (для себя, в списке библиотеки)</label><input id="t-name" value="'+e(t.name)+'">'+
  '<label>Параллель (папка в библиотеке)</label><select id="t-grade"><option value="">— без параллели —</option>'+gradeOptionsHtml(t.gradeNumber||'')+'</select>'+
  '<label>Тема урока</label><input id="t-topic" value="'+e(t.topic||'')+'">'+
  templateFormFields(t).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditTemplate(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteTemplate(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>',true);
 initAutosize();
}
function saveEditTemplate(id){
 let t=D.lessonTemplates.find(x=>x.id===id);if(!t)return;
 t.name=document.getElementById('t-name').value.trim();
 let gradeVal=document.getElementById('t-grade').value;
 t.gradeNumber=gradeVal||null;
 t.topic=document.getElementById('t-topic').value.trim();
 let fields={};
 D.settings.fields.lesson.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('t-lf_'+f.key);if(el)fields[f.key]=readFieldValue(f,el)});
 t.fields=fields;
 save();closeModal();render();
}
function deleteTemplate(id){if(!confirm('Удалить урок из библиотеки?'))return;D.lessonTemplates=D.lessonTemplates.filter(t=>t.id!==id);save();closeModal();render()}
function applyTemplateToDraft(tid){
 let t=D.lessonTemplates.find(x=>x.id===tid);if(!t)return;
 let d=S.lessonModal.draft;
 let topicIsEmpty=!d.topic||!String(d.topic).trim();
 if(t.topic&&topicIsEmpty)d.topic=t.topic;
 d.customFields=d.customFields||{};
 Object.keys(t.fields||{}).forEach(k=>{
  let cur=d.customFields[k];
  let isEmpty=cur===undefined||cur===null||cur===''||(Array.isArray(cur)&&cur.length===0);
  if(isEmpty)d.customFields[k]=t.fields[k];
 });
 renderModalOnly();
}

/* ---- Размещение урока из библиотеки сразу на несколько классов ---- */
function openPlaceTemplateInSchedule(templateId){
 let t=D.lessonTemplates.find(x=>x.id===templateId);if(!t)return;
 let today=toISO(new Date());
 let classesHtml='<label>В какие классы и на какое время поставить урок «'+e(t.name)+'»</label><table class="table"><tr><th></th><th>Класс</th><th>Дата</th><th>№ урока</th></tr>'+
   sortedClasses(D.classes.filter(c=>c.type!=='club')).map(c=>'<tr><td><input type="checkbox" class="tpl-c" data-class="'+c.id+'" style="width:auto"></td><td>'+e(c.name)+'</td><td><input type="date" class="tpl-date" data-class="'+c.id+'" value="'+today+'"></td><td><select class="tpl-num" data-class="'+c.id+'">'+LESSON_TIMES.map(x=>'<option value="'+x.n+'">'+x.n+'</option>').join('')+'</select></td></tr>').join('')+
   '</table>';
 setModalHtml('Разместить урок в расписании',classesHtml+'<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="confirmPlaceTemplate(\''+templateId+'\')">Создать уроки</button><button onclick="closeModal()">Отмена</button></div>',true);
}
function confirmPlaceTemplate(templateId){
 let t=D.lessonTemplates.find(x=>x.id===templateId);if(!t)return;
 let created=0,skipped=[];
 document.querySelectorAll('.tpl-c').forEach(cb=>{
  if(!cb.checked)return;
  let classId=cb.dataset.class;
  let date=document.querySelector('.tpl-date[data-class="'+classId+'"]').value;
  let num=+document.querySelector('.tpl-num[data-class="'+classId+'"]').value;
  let blk=findBlock(date,num);
  if(blk){skipped.push(C(classId).name+' — заблокировано («'+blk.reason+'»)');return}
  if(activeLessons().find(x=>x.date===date&&+x.lessonNumber===num)){skipped.push(C(classId).name+' — слот уже занят');return}
  let time=timeFor(num);
  let nl={id:uid(),date,lessonNumber:num,startTime:time.start,endTime:time.end,classId,topic:t.topic||'',
   customFields:{...t.fields},attendance:{},grades:{},materialIds:[]};
  D.lessons.push(nl);created++;
 });
 save();closeModal();
   alert('Создано уроков: '+created+(skipped.length?'.\nПропущено:\n'+skipped.join('\n'):''));
   render();
}

/* ---- Формальное расписание (нагрузка) ---- */
function openEditFormalSchedule(){
  let days=D.settings.showSaturday?6:5;
  let dayLabels=DAY_NAMES.slice(0,days);
  let classesHtml=sortedClasses(D.classes).map(c=>'<option value="'+c.id+'">'+e(c.name)+'</option>').join('');
  let grid='';
  dayLabels.forEach((dn,di)=>{
   grid+='<div style="display:flex;flex-direction:column;gap:3px"><div style="font-weight:600;color:var(--color-text-secondary);font-size:12px;text-transform:uppercase;letter-spacing:.05em">'+dn+'</div>'+
    LESSON_TIMES.map(t=>'<div style="display:flex;gap:5px;align-items:center"><span style="width:28px;text-align:right;font-size:11px;color:var(--color-text-secondary)">'+t.n+'.</span><select style="flex:1;padding:6px;border:1px solid var(--color-border);border-radius:var(--radius-sm);background:var(--color-surface);color:var(--color-text-primary);font-size:12px" onchange="setFormalSlot('+di+','+t.n+',this.value)"><option value="">—</option>'+classesHtml+'</select></div>').join('')+
    '</div>';
  });
  setModalHtml('Формальное расписание',
   '<div style="display:flex;gap:16px;flex-wrap:wrap">'+grid+'</div>'+
   '<p class="muted small" style="margin-top:12px">Выберите класс для каждого урока в каждый день. Пусто — урока нет. Кружки и секции отображаются автоматически из классов с типом «club».</p>'+
   '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="closeModal()">Закрыть</button></div>',true);
}
function setFormalSlot(day,lessonNum,classId){
  let idx=D.settings.formalSchedule.findIndex(x=>x.day===day&&x.lessonNum===lessonNum);
  if(classId){
   let cls=C(classId);
   if(idx>=0){D.settings.formalSchedule[idx].classId=classId;D.settings.formalSchedule[idx].className=cls?cls.name:''}
   else D.settings.formalSchedule.push({day,lessonNum,classId,className:C(classId)?C(classId).name:''});
  }else{
   if(idx>=0)D.settings.formalSchedule.splice(idx,1);
  }
  save();
}
