/* ===================== НАСТРОЙКИ ===================== */
const SETTINGS_TABS=[['main','Основные','user'],['appearance','Внешний вид','palette'],['assistant','Ассистент','paw'],['schedule','Расписание','planning'],['grading','Оценивание','target'],['other','Другое','more']];
const SETTINGS_VERSIONS_TAB=['versions','Журнал версий','history'];
function settingsTabs(){
 let tabs=SETTINGS_TABS.slice();
 if(S.tutorMode)tabs.unshift(['tutor','Репетитор','students']);
 tabs.push(SETTINGS_VERSIONS_TAB);
 return tabs;
}
function settingsPage(){
 let tab=S.settingsTab||(S.tutorMode?'tutor':'main');
 if(!settingsTabs().some(x=>x[0]===tab))tab=S.tutorMode?'tutor':'main';
 /* анимация появления — только при смене вкладки, а не при каждой перерисовке */
 let entering=S._settingsTabShown!==tab;S._settingsTabShown=tab;
 let body=tab==='tutor'?tutorSettingsTab():tab==='main'?settingsMainTab():tab==='appearance'?settingsAppearanceTab():tab==='assistant'?settingsAssistantTab():tab==='schedule'?settingsScheduleTab():tab==='grading'?settingsGradingTab():tab==='versions'?settingsVersionsTab():settingsOtherTab();
 S._setFlash=null;
 return '<div class="settings-page">'+
  '<div class="card set-hero">'+
   '<span class="set-hero-ic"><img src="favicon.svg" alt="" width="34" height="34"></span>'+
   '<div class="set-hero-main"><h1>Настройки</h1><p class="set-hero-sub">Профиль, внешний вид, расписание и оценивание — все параметры приложения в одном месте.</p></div>'+
   '<div class="set-hero-side">'+
    '<span class="set-ver-pill">'+icon('tag')+'<span>Версия '+APP_VERSION_LABEL+'</span></span>'+
    '<button type="button" class="set-ver-btn" onclick="setSettingsTab(\'versions\')">'+icon('history')+'<span>Журнал версий</span></button>'+
   '</div>'+
  '</div>'+
  '<div class="tabs settings-tabs" role="tablist">'+settingsTabs().map(x=>'<button type="button" role="tab" aria-selected="'+(tab===x[0])+'" class="'+(tab===x[0]?'active':'')+'" onclick="setSettingsTab(\''+x[0]+'\')">'+icon(x[2])+'<span>'+x[1]+'</span></button>').join('')+'</div>'+
  '<div class="settings-pane'+(entering?' is-entering':'')+'">'+body+'</div>'+
 '</div>';
}
function setSettingsTab(t){if((S.settingsTab||(S.tutorMode?'tutor':'main'))===t)return;S.settingsTab=t;render()}
function settingsKey(title){return String(title).replace(/[^0-9a-zа-яё]/gi,'')}
/* Значки и подписи блоков по их названиям (ключ — settingsKey(title)) */
const SETTINGS_BLOCK_META={
 'Часовойпояс':['clock','От него зависит «сегодня» и «сейчас идёт урок»; у учеников можно указать свой пояс'],
 'Профиль':['user','ФИО и название школы — подставляются в печатные документы'],
 'Параллеливбиблиотекеуроковиматериалах':['layers','Папки для группировки в библиотеке уроков и материалах'],
 'Поля':['grid','Дополнительные поля учеников, классов, уроков и коллег'],
 'Темаоформления':['palette','Цвета и оформление приложения'],
 'Городдляпогоды':['pin','Город, по которому показывается погода на главной'],
 'Ассистент':['paw','Подсказки, советы и поддержка на экране'],
 'Днинеделиврасписании':['calendar','Какие дни недели считать учебными'],
 'Формальноерасписаниенагрузка':['planning','Нагрузка: уроки классов по дням недели'],
 'Четвертиучебногогода':['clock','Границы четвертей для статистики и графиков'],
 'Блокировкирасписанияканикулывыходные':['lock','Каникулы и выходные, когда уроков нет'],
 'Расписаниезвонков':['bell','Время начала и конца каждого урока'],
 'Шкалаоценок':['star','Значения оценок и категории диаграмм'],
 'Шаблоныкомментариевкоценкам':['chat','Подсказки при вводе комментария к оценке'],
 'Накопительнаясистемабаллов':['target','Баллы за ответы и обмен на оценку'],
 'Обратнаясвязь':['mail','Сообщить об ошибке или предложить идею'],
 'Документыисоглашения':['doc','Соглашения и обработка персональных данных'],
 'Знакомствосдневником':['paw','Рассказ ассистента о том, где что находится'],
 'Приложение':['tag','Версия приложения и журнал изменений'],
 'Рабочеевремя':['clock','Часы работы для календаря недели репетитора'],
 'Урокипоумолчанию':['planning','Длительность и стоимость для новых учеников'],
 'Режимы':['settings','Школьный и репетиторский режимы']
};
/* Раскрытые секции запоминаются, поэтому не схлопываются после каждого изменения.
   iconName — значок в заголовке, hint — короткая подпись под названием,
   opts.open — раскрыта по умолчанию, opts.cls — дополнительный класс секции */
function settingsBlock(title,body,iconName,hint,opts){
 opts=opts||{};
 let k=settingsKey(title);
 let meta=SETTINGS_BLOCK_META[k]||[];
 if(!iconName)iconName=meta[0];
 if(!hint)hint=meta[1];
 let saved=S.settingsOpen?S.settingsOpen[k]:undefined;
 let open=saved!==undefined?!!saved:!!opts.open;
 return '<section class="settings-section'+(open?' settings-section--open':'')+(opts.cls?' '+opts.cls:'')+'">'+
  '<h2 class="settings-head" role="button" tabindex="0" aria-expanded="'+open+'" onclick="toggleSettingsSection(this,\''+k+'\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();toggleSettingsSection(this,\''+k+'\')}">'+
   (iconName?'<span class="settings-ic">'+icon(iconName)+'</span>':'')+
   '<span class="settings-title-main"><span class="settings-title">'+title+'</span>'+(hint?'<span class="settings-hint">'+hint+'</span>':'')+'</span>'+
   icon('down','sec-che')+'</h2>'+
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

function settingsTimezoneBlock(){
 let cur=appTz();
 return settingsBlock('Часовой пояс',
  '<label for="app-tz">Ваш часовой пояс</label>'+tzSelectHtml('app-tz',cur,'Как на устройстве ('+tzName(deviceTz()||'UTC')+')','setAppTimezone(this.value)')+
  '<p class="muted small">По нему считаются «сегодня», «сейчас идёт урок», проведённые и предстоящие уроки, а время уроков в расписании — это время по этим часам. Сейчас у вас: <b>'+fmtClockTime(appNow())+'</b>. Если ученик репетитора живёт в другом поясе, укажите его в карточке ученика — рядом с уроками появится его время.</p>');
}
function settingsMainTab(){
 let sub=S.fieldsSub||'student';
 let entering=S._fieldsSubShown!==sub;S._fieldsSubShown=sub;
 let levels=D.settings.libraryGradeLevels||[];
 return settingsTimezoneBlock()+settingsBlock('Профиль',
   '<label for="teacher-name">Ваше ФИО</label>'+
   '<input id="teacher-name" value="'+e(D.settings.teacherName||'')+'" placeholder="Иванова Мария Петровна" onchange="setTeacherName(this.value)">'+
   '<p class="muted small">ФИО подставляется в шапки печатных отчётов и ведомостей.</p>'+
   '<label for="school-name">Название школы</label>'+
   '<input id="school-name" value="'+e(D.settings.schoolName||'')+'" placeholder="МБОУ СОШ № 1" onchange="D.settings.schoolName=this.value.trim();save()">'+
   '<p class="muted small">Необязательно. Появится в шапке при печати.</p>')+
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
async function renameField(entity,key){
 let f=fieldByKey(entity,key);
 let nv=await uiPrompt('Новое название поля:',f.label);
 if(nv&&nv.trim()){f.label=nv.trim();save();render()}
}
async function deleteField(entity,key){
 if(!await uiConfirm('Удалить пользовательское поле? Введённые данные в этом поле будут скрыты.'))return;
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
 if(!label){uiAlert('Укажите название поля.');return}
 let type=document.getElementById('nf-type').value;
 let options=type==='select'?document.getElementById('nf-opts').value.split(',').map(x=>x.trim()).filter(Boolean):undefined;
 D.settings.fields[entity].push({key:'custom_'+uid(),label,type,system:false,visible:true,options});
 save();closeModal();render();
}
const ASSISTANT_NOTE_OPTIONS=[['classCompare','Сравнение классов по средней оценке'],['attendance','Посещаемость ниже 75% по классам'],['behaviorClass','Заметки о поведении по классам'],['strongStudents','Сильные ученики по оценкам'],['weakStudents','Ученикам нужна поддержка (оценки ниже среднего)'],['absences','Ученики с множеством пропусков'],['behaviorStudent','Ученики с заметками о поведении']];
function settingsAppearanceTab(){
 return settingsBlock('Тема оформления',
   '<div class="toolbar" role="group" aria-label="Тема оформления">'+
   TeacherDiaryTheme.list.map(t=>'<button type="button" class="'+(D.settings.colorMode===t.id?'primary':'')+'" aria-pressed="'+(D.settings.colorMode===t.id)+'" onclick="TeacherDiaryTheme.choose(\''+t.id+'\')">'+t.name+'</button>').join('')+
   '</div><p class="muted small">Тему можно выбрать и из списка в шапке.</p>')+
   settingsBlock('Город для погоды',
   citySearchHtml()+
   '<p class="muted small">Погода и поиск городов работают через сервис Open-Meteo, прогноз обновляется каждые 10 минут.</p>');
}
function settingsAssistantTab(){
 let as=assistantSettings();
 return settingsBlock('Ассистент',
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
   '<p class="muted small">Кнопка «Спрятать частично» у ассистента оставляет его выглядывающим с края экрана — нажмите на него снова, чтобы вернуть полностью. Чтобы выключить совсем — выключите переключатель «Показывать ассистента» выше.</p>'+
   '<div class="toolbar"><button type="button" class="primary" onclick="assistantSpeak()">Спросить совет прямо сейчас</button><button type="button" onclick="assistantMotivate()">'+icon('heart')+'Попросить поддержку</button><button type="button" onclick="assistantPeek()">'+icon('eyeoff')+'Спрятать частично</button></div>');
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
   '<div class="toolbar"><button type="button" class="danger" onclick="resetLessonTimes()">Сбросить к умолчанию</button></div>');
}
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
 if(!name||!start||!end){uiAlert('Заполните название и обе даты.');return}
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
async function deleteQuarter(id){if(!await uiConfirm('Удалить четверть?'))return;D.settings.quarters=D.settings.quarters.filter(x=>x.id!==id);save();closeModal();render()}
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
 if(!reason||!start){uiAlert('Укажите название и дату.');return}
 let numsRaw=document.getElementById('b-nums').value.trim();
 let nums=numsRaw?numsRaw.split(',').map(x=>+x.trim()).filter(Boolean):[];
 D.scheduleBlocks.push({id:uid(),reason,startDate:start,endDate:end,lessonNumbers:nums});
 save();closeModal();render();
}
async function deleteBlock(id){if(!await uiConfirm('Удалить блокировку?'))return;D.scheduleBlocks=D.scheduleBlocks.filter(b=>b.id!==id);save();render()}
function getLessonTimes(){return D.settings.lessonTimes||JSON.parse(JSON.stringify(LESSON_TIMES));}
function ensureLessonTimes(){if(!D.settings.lessonTimes)D.settings.lessonTimes=JSON.parse(JSON.stringify(LESSON_TIMES));return D.settings.lessonTimes;}
function setLessonTimeStart(i,v){let t=ensureLessonTimes()[i];if(t){t.start=v;save();render()}}
function setLessonTimeEnd(i,v){let t=ensureLessonTimes()[i];if(t){t.end=v;save();render()}}
function addLessonTime(){
 let n=document.getElementById('lt-num').value.trim(),s=document.getElementById('lt-start').value,en=document.getElementById('lt-end').value;
 if(!n||!s||!en){uiAlert('Укажите номер, начало и конец.');return}
 let times=ensureLessonTimes();
 if(times.some(x=>x.n===+n)){uiAlert('Такой номер урока уже есть.');return}
 times.push({n:+n,start:s,end:en});
 times.sort((a,b)=>a.n-b.n);
 save();render();
}
function removeLessonTime(i){let times=ensureLessonTimes();times.splice(i,1);save();render();}
function moveLessonTime(i,dir){let times=ensureLessonTimes();let j=i+dir;if(j<0||j>=times.length)return;[times[i],times[j]]=[times[j],times[i]];settingsMoved('time',j);save();render();}
async function resetLessonTimes(){if(!await uiConfirm('Сбросить расписание звонков к значениям по умолчанию?'))return;delete D.settings.lessonTimes;save();render()}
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
  return settingsBlock('Знакомство с дневником',
    '<p class="muted small">Ассистент-помощник сам проведёт по экранам дневника и расскажет, где какие функции и как ими пользоваться. Это займёт около минуты, закрыть рассказ можно в любой момент.</p>'+
    '<div class="toolbar">'+textIconBtn('paw','startTour()','Показать, как пользоваться','primary')+'</div>',
    null,null,{open:true,cls:'tour-anchor'})+
    settingsBlock('Приложение',
    '<div class="set-app-row"><span class="set-ver-pill">'+icon('tag')+'<span>Версия '+APP_VERSION_LABEL+'</span></span>'+
    '<span class="muted small">Текущий выпуск приложения. Полный список изменений по каждой версии — в журнале версий.</span></div>'+
    '<div class="toolbar">'+textIconBtn('history','setSettingsTab(\'versions\')','Открыть журнал версий','primary')+'</div>')+
    settingsBlock('Обратная связь',
    '<p class="muted small">Нашли ошибку или есть предложение? Напишите нам через форму обратной связи.</p>'+
    '<div class="toolbar"><button type="button" class="primary" onclick="openFeedbackForm()">Открыть форму обратной связи</button></div>')+
    settingsBlock('Документы и соглашения',
    '<p class="muted small">Здесь будут размещены документы: соглашение на использование, обработка персональных данных и прочие договора. Раздел заполняется.</p>'+
    '<div class="empty">Документы скоро появятся.</div>');
}
/* ---- Журнал версий: что появилось в каждом выпуске приложения ---- */
const CHANGELOG_KIND={new:['Новое','spark','k-new'],improved:['Улучшено','wrench','k-improved'],fixed:['Исправлено','shield','k-fixed']};
function settingsVersionsTab(){
 let items=APP_CHANGELOG.map(r=>{
  let rows=r.items.map(it=>{
   let k=CHANGELOG_KIND[it[0]]||CHANGELOG_KIND.new;
   return '<div class="ver-item"><span class="ver-kind '+k[2]+'">'+icon(k[1])+'<span>'+k[0]+'</span></span><span class="ver-text">'+e(it[1])+'</span></div>';
  }).join('');
  return settingsBlock('Версия '+r.v+' — '+r.title,'<div class="ver-items">'+rows+'</div>','tag',r.date+(r.current?' · текущая версия':''),{open:!!r.current,cls:'ver-section'+(r.current?' ver-current':'')});
 }).join('');
 return '<div class="ver-intro">'+
  '<span class="ver-intro-ic">'+icon('history')+'</span>'+
  '<div class="ver-intro-main"><div class="ver-intro-t">Журнал версий</div>'+
  '<p class="muted small">Что появлялось в каждом выпуске «Дневника учителя». Нажмите на версию, чтобы раскрыть список изменений.</p></div>'+
  '<span class="set-ver-pill">'+icon('tag')+'<span>Сейчас: '+APP_VERSION_LABEL+'</span></span>'+
  '</div>'+
 '<div class="ver-list">'+items+'</div>';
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
/* Настоящая форма обратной связи (сервис «Формы»), встроенная прямо в дневник. */
const FEEDBACK_FORM_URL='https://www.forms.nmchv.ru/form/TERRA12Q';
function openFeedbackForm(){
  setModalHtml('Обратная связь',
    '<div class="feedback-frame"><span>Загружаем форму…</span><iframe src="'+FEEDBACK_FORM_URL+'" title="Форма обратной связи"></iframe></div>'+
    '<p class="muted small feedback-alt">Форма не открылась? <a href="'+FEEDBACK_FORM_URL+'" target="_blank" rel="noopener noreferrer">Открыть в новой вкладке</a> или напишите в <a href="https://t.me/a_nemichev" target="_blank" rel="noopener noreferrer">Telegram</a>.</p>',true);
  /* щелчок мимо окна не закрывает его: иначе пропадёт уже набранное в форме */
  document.querySelector('#modal .modalbg').onclick=null;
}
/* Ссылка на форму в подвале тоже открывает её внутри дневника (с Ctrl/⌘ — как обычно, в новой вкладке). */
document.addEventListener('click',ev=>{
  if(ev.defaultPrevented||ev.button||ev.ctrlKey||ev.metaKey||ev.shiftKey||!document.documentElement.dataset.ready)return;
  const a=ev.composedPath().find(n=>n.tagName==='A');
  if(!a||a.href!==FEEDBACK_FORM_URL||a.closest('#modal'))return;
  ev.preventDefault();
  openFeedbackForm();
});
function gradeOptionsHtml(selected){
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 return levels.map(n=>'<option value="'+e(n)+'"'+(String(selected)===String(n)?' selected':'')+'>'+e(n)+'</option>').join('');
}
/* ---- Библиотека уроков: оформление в стиле раздела «Статистика» ---- */
Object.assign(ICON_PATHS,{
 libHw:'<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M9.5 20v-4.5h5V20"/>',
 libTrash:'<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15.5 5v2M6.5 7l.8 11.5a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7M10 11v5.5M14 11v5.5"/>'
});
const LIB_COLORS=['var(--color-accent)','var(--color-ok)','#8b6cf0','var(--color-warn)','#1fb5c9','#e56aa0'];
function libView(){return S.libraryView||(S.libraryView={kind:'lessons',libmetric:'name',sortDir:'asc',open:{},parsOpen:{},openFields:{}})}
function libSetView(key,val){libView()[key]=val;if(key==='kind')S.libraryClassFilter='';render()}
function libSetFilter(key,val){if(key==='parallel')S.libraryClassFilter=val;render()}
/* Карточка параллели в верхнем блоке: показывает только эту параллель
   и сразу раскрывает все её уроки; разделы уроков остаются приоткрытыми (5 строк) */
function libOpenParallelCard(key){
 let v=libView();v.open=v.open||{};v.parsOpen=v.parsOpen||{};v.openFields=v.openFields||{};
 if(!key||(S.libraryClassFilter||'')===key){S.libraryClassFilter='';render();return}
 S.libraryClassFilter=key;
 v.parsOpen[key]=true;
 (D.lessonTemplates||[]).filter(t=>libParallelKey(t)===key).forEach(t=>{
  v.open[t.id]=true;
  Object.keys(v.openFields).forEach(k=>{if(k.startsWith(t.id+':'))delete v.openFields[k]});
 });
 render();
}
function libSearch(v){S.librarySearch=v;libView().focusSearch=true;render()}
function libResetFilters(){S.libraryClassFilter='';S.librarySearch='';render()}
function libToggleSortDir(){let v=libView();v.sortDir=v.sortDir==='desc'?'asc':'desc';render()}
function setLibraryGradeFilter(v){libSetFilter('parallel',v)}
function libReduced(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)}
/* Анимация — только при входе в раздел и смене фильтра/сортировки,
   а не при каждом символе поиска и не при раскрытии строки или параллели */
function libAnimFlags(){
 let v=libView(),main=document.querySelector('.main');
 let entering=!main||main._view!=='library';
 /* При каждом входе в раздел всё закрыто: и параллели, и уроки внутри них */
 if(entering){v.open={};v.parsOpen={};v.openFields={}}
 let head=[v.kind,S.libraryClassFilter||'',S.tutorMode,(D.lessonTemplates||[]).length,libFieldsList().length].join('|');
 let body=[head,v.libmetric,v.sortDir].join('|');
 let flags={head:entering||v.headKey!==head,body:entering||v.bodyKey!==body};
 v.headKey=head;v.bodyKey=body;
 return flags;
}
function libSeg(items,current,key,cls){
 return '<div class="st-seg'+(cls?' '+cls:'')+'" data-seg="'+key+'"><span class="st-seg-thumb" aria-hidden="true"></span>'+
  items.map(o=>'<button type="button" class="'+(current===o[0]?'on':'')+'" aria-pressed="'+(current===o[0])+'" onclick="libSetView(\''+key+'\',\''+o[0]+'\')">'+o[1]+'</button>').join('')+'</div>';
}
function libPick(label,ic,items,current){
 let opts=items.filter(x=>Array.isArray(x));
 let cur=opts.find(o=>String(o[0])===String(current))||opts[0];
 if(!cur)return '';
 return '<div class="st-pick"><button type="button" class="st-pick-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="'+e(label)+'" onclick="statsPickToggle(this)">'+
  icon(ic)+'<span class="st-pick-val">'+cur[1]+'</span><span class="st-pick-chev" aria-hidden="true"></span></button>'+
  '<div class="st-pick-menu" role="listbox" aria-label="'+e(label)+'">'+items.map(o=>Array.isArray(o)
   ?'<button type="button" role="option" class="'+(o===cur?'on':'')+'" aria-selected="'+(o===cur)+'" data-v="'+e(o[0])+'" onclick="libSetFilter(\'parallel\',this.dataset.v)">'+o[1]+'</button>'
   :'<div class="st-pick-group">'+o.g+'</div>').join('')+'</div></div>';
}
function libFieldText(v){
 if(Array.isArray(v))return v.map(libFieldText).join(' ');
 if(v===null||v===undefined)return '';
 return String(v).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
}
function libFieldsList(){return D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key))}
function libFilledCount(t,lf){lf=lf||libFieldsList();return lf.filter(f=>libFieldText(t.fields&&t.fields[f.key])).length}
/* Урок библиотеки относится к кружку, если у него есть clubId или «параллель» — не номер
   класса (например, кружок, добавленный в параллели названием). Старые записи не переписываются. */
function libClubKey(t){
 let c=t.clubId?C(t.clubId):null;
 if(c)return 'club:'+c.id;
 let g=String(t.gradeNumber===null||t.gradeNumber===undefined?'':t.gradeNumber).trim();
 if(!g||/^\d/.test(g))return '';
 let same=D.classes.find(x=>x.type==='club'&&x.name.trim().toLowerCase()===g.toLowerCase());
 return same?'club:'+same.id:'club:~'+g;
}
function libIsClubKey(key){return String(key).startsWith('club:')}
function libClubName(key){
 if(key.startsWith('club:~'))return key.slice(6);
 let c=C(key.slice(5));return c?c.name:'Кружок';
}
function libParallelKey(t){return libClubKey(t)||((t.gradeNumber===null||t.gradeNumber===undefined||t.gradeNumber==='')?'__none__':String(t.gradeNumber))}
function libParallelTitle(key,levels){
 if(key==='__none__')return 'Без параллели';
 if(libIsClubKey(key))return libClubName(key);
 if((levels||[]).map(String).includes(key))return key+'-е классы';
 return key+' (параллель убрана из настроек)';
}
function libParallelOrder(all,levels){
 let order=levels.map(String).filter(k=>all.some(t=>libParallelKey(t)===k));
 let extra=[...new Set(all.map(libParallelKey))].filter(k=>k!=='__none__'&&!order.includes(k))
  .sort((a,b)=>libIsClubKey(a)&&libIsClubKey(b)?libClubName(a).localeCompare(libClubName(b),'ru'):(parseFloat(a)-parseFloat(b))||a.localeCompare(b,'ru'));
 order=order.concat(extra);
 if(all.some(t=>libParallelKey(t)==='__none__'))order.push('__none__');
 return order;
}
function libMatches(t,q,lf){
 if(!q||!q.trim())return true;
 let parts=[t.name||'',t.topic||''];
 (lf||libFieldsList()).forEach(f=>parts.push(libFieldText(t.fields&&t.fields[f.key])));
 return parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
function libColorIdx(key,order){let i=order.indexOf(key);return i<0?0:i}
function libActionsHtml(t){
 return '<button type="button" class="primary lib-place" onclick="openPlaceTemplateInSchedule(\''+t.id+'\')">'+icon('planning')+'<span>Разместить в расписании</span></button>'+
  '<button type="button" class="lib-print" onclick="openPrintTemplateOptions(\''+t.id+'\')" title="Распечатать урок" aria-label="Распечатать урок">'+icon('reports')+'<span>Печать</span></button>'+
  editTextBtn('openEditTemplate(\''+t.id+'\')','Изменить','lib-edit')+
  '<button type="button" class="danger lib-del" onclick="deleteTemplate(\''+t.id+'\')" title="Удалить урок из библиотеки" aria-label="Удалить урок из библиотеки">'+icon('libTrash')+'<span>Удалить</span></button>';
}
function libCardFieldsHtml(t,lf){
 let v=libView();v.openFields=v.openFields||{};
 let items=lf.map(f=>{
  let val=t.fields?t.fields[f.key]:'';
  if(!section(e(f.label),val))return '';
  let open=!!v.openFields[t.id+':'+f.key];
  return '<div class="lib-field'+(open?' open':'')+'" data-lib-field="'+e(t.id+':'+f.key)+'">'+
   '<button type="button" class="lib-field-head" data-lib-toggle onclick="libToggleField(this)" aria-expanded="'+open+'" title="'+e(f.label)+'"><span class="lib-field-title">'+e(f.label)+'</span><span class="lib-card-chev" aria-hidden="true"></span></button>'+
   '<div class="lib-card-body"><div class="lib-card-body-in"><div class="lib-field-val">'+richTextView(val)+'</div></div></div>'+
   '<button type="button" class="lib-more-btn" data-lib-toggle onclick="libToggleField(this)" aria-expanded="'+open+'"><span class="lib-more-t">'+(open?'Свернуть':'Открыть подробнее')+'</span><span class="lib-card-chev" aria-hidden="true"></span></button></div>';
 }).join('');
 return items||'<div class="muted small lib-fields-empty">Поля пока не заполнены.</div>';
}
/* Раздел урока — тоже выпадающий список, без перерисовки страницы */
function libToggleField(btn){
 let wrap=btn.closest('[data-lib-field]');if(!wrap)return;
 let open=!wrap.classList.contains('open');
 wrap.classList.toggle('open',open);
 wrap.querySelectorAll('[data-lib-toggle]').forEach(b=>b.setAttribute('aria-expanded',String(open)));
 let t=wrap.querySelector('.lib-more-t');if(t)t.textContent=open?'Свернуть':'Открыть подробнее';
 let v=libView();v.openFields=v.openFields||{};v.openFields[wrap.dataset.libField]=open;
 if(open)wrap.classList.remove('lib-field-full');else libMeasureField(wrap);
}
/* Кнопка «Открыть подробнее» нужна только если текст не помещается в 5 строк:
   высота измеряется по факту (зависит от ширины экрана и шрифта) */
function libMeasureField(wrap){
 let val=wrap.querySelector('.lib-field-val');if(!val)return;
 wrap.classList.toggle('lib-field-full',!wrap.classList.contains('open')&&val.offsetHeight<=122);
}
function libMeasureFields(){document.querySelectorAll('.lib-field').forEach(libMeasureField)}
function libListRowHtml(t,i,color,lf,levels){
 let filled=libFilledCount(t,lf),total=lf.length,pct=total?Math.round(filled/total*100):0;
 let open=!!libView().open[t.id];
 return '<div class="lib-lrow-wrap'+(open?' open':'')+'" data-lib-card="'+t.id+'" style="--i:'+Math.min(i,14)+';--c:'+color+'">'+
  '<button type="button" class="lib-lrow" onclick="libToggleCard(this)" aria-expanded="'+open+'" title="'+e(t.name)+'">'+
   '<span class="lib-card-ic sm">'+icon('library')+'</span>'+
   '<span class="lib-lrow-main"><span class="lib-card-name">'+e(t.name)+'</span>'+
   '<span class="lib-card-topic'+(t.topic?'':' muted')+'">'+(t.topic?e(t.topic):'Без темы')+'</span></span>'+
   '<span class="lib-fill"><span class="lib-fill-track"><span class="lib-fill-bar" style="width:'+pct+'%"></span></span><span class="lib-fill-l">'+filled+' из '+total+'</span></span>'+
   '<span class="lib-card-chev" aria-hidden="true"></span></button>'+
  '<div class="lib-card-body"><div class="lib-card-body-in"><div class="lib-fields">'+libCardFieldsHtml(t,lf)+'</div><div class="lib-actions">'+libActionsHtml(t)+'</div></div></div></div>';
}
/* Раскрытие карточки/строки без перерисовки страницы: высота едет плавно, анимации списка не повторяются */
function libToggleCard(btn){
 let wrap=btn.closest('[data-lib-card]');if(!wrap)return;
 let open=!wrap.classList.contains('open');
 wrap.classList.toggle('open',open);
 btn.setAttribute('aria-expanded',String(open));
 libView().open[wrap.dataset.libCard]=open;
}
/* Выпадающая секция параллели: сворачивание/разворачивание тоже без перерисовки,
   состояние запоминается; при активном поиске секция с совпадениями всегда раскрыта */
function libTogglePar(btn){
 let wrap=btn.closest('[data-lib-par]');if(!wrap)return;
 let open=!wrap.classList.contains('open');
 wrap.classList.toggle('open',open);
 btn.setAttribute('aria-expanded',String(open));
 let v=libView();v.parsOpen=v.parsOpen||{};v.parsOpen[wrap.dataset.libPar]=open;
}
function libParSectionHtml(sec,i,color,lf,levels,q){
 let v=libView();
 let open=q?true:(v.parsOpen||{})[sec.key]===true;
 let filled=sec.items.reduce((s,t)=>s+libFilledCount(t,lf),0);
 let total=sec.items.length*lf.length;
 let pct=total?Math.round(filled/total*100):0;
 let rows=sec.items.map((t,j)=>libListRowHtml(t,j,color,lf,levels)).join('');
 return '<section class="card lib-par'+(open?' open':'')+'" data-lib-par="'+e(sec.key)+'" style="--i:'+i+';--c:'+color+'" aria-label="'+e(sec.title)+'">'+
  '<button type="button" class="lib-par-head" onclick="libTogglePar(this)" aria-expanded="'+open+'" title="'+e(sec.title)+'">'+
   '<span class="lib-par-ic">'+(sec.key==='__none__'?icon('classes'):libIsClubKey(sec.key)?icon('students'):e(sec.key))+'</span>'+
   '<span class="lib-par-main"><span class="lib-par-title">'+e(sec.title)+'</span><span class="lib-par-sub">'+sec.items.length+' '+libCount(sec.items.length,libIsClubKey(sec.key))+' · заполнено '+pct+'%</span></span>'+
   
   '<span class="lib-card-chev" aria-hidden="true"></span></button>'+
  '<div class="lib-card-body"><div class="lib-card-body-in"><div class="lib-rows">'+rows+'</div></div></div></section>';
}
function libPlural(n,one,few,many){let a=n%10,b=n%100;return a===1&&b!==11?one:a>=2&&a<=4&&(b<10||b>=20)?few:many}
function libCount(n,club){return club?libPlural(n,'занятие','занятия','занятий'):libPlural(n,'урок','урока','уроков')}
/* Крупно — номер параллели, мелко — сколько в ней уроков и насколько они заполнены */
function libParallelsBar(all,levels,order,lf){
 let filter=S.libraryClassFilter||'';
 return '<div class="lib-pars">'+order.map(k=>{
  let items=all.filter(t=>libParallelKey(t)===k),n=items.length;
  let total=n*lf.length,pct=total?Math.round(items.reduce((s,t)=>s+libFilledCount(t,lf),0)/total*100):0;
  let none=k==='__none__',on=filter===k;
  let club=libIsClubKey(k);
  return '<button type="button" class="lib-leg'+(on?' on':'')+(club?' club':'')+'" style="--c:'+LIB_COLORS[libColorIdx(k,order)%LIB_COLORS.length]+'" aria-pressed="'+on+'" data-key="'+e(on?'':k)+'" onclick="libOpenParallelCard(this.dataset.key)" title="'+e(libParallelTitle(k,levels))+(on?' — показать все':' — показать только это')+'">'+
   '<span class="lib-leg-grade">'+(none?'—':e(club?libClubName(k):k))+'</span>'+
   '<span class="lib-leg-name">'+(none?'без параллели':club?'кружок':'класс')+'</span>'+
   '<span class="lib-leg-count">'+n+' '+libCount(n,club)+'</span>'+
   '<span class="lib-leg-track" aria-hidden="true"><i style="width:'+pct+'%"></i></span>'+
   '<span class="lib-leg-pct">заполнено '+pct+'%</span></button>';
 }).join('')+'</div>';
}
function libHeroHtml(filt,all,lf,levels,order,anim,club){
 if(!all.length)return '';
 let n=filt.length;
 let withPlan=filt.filter(t=>libFieldText(t.fields&&t.fields.planText)).length;
 let withHw=filt.filter(t=>libFieldText(t.fields&&t.fields.homework)).length;
 let item=(val,label)=>'<span class="lib-sum-item"><b>'+val+'</b> '+label+'</span>';
 return '<div class="card lib-hero'+(anim.head?' st-go':'')+'">'+
  '<div class="lib-sum">'+item(n,libCount(n,club))+item(withPlan,'с планом')+item(withHw,'с домашним заданием')+'</div>'+
  libParallelsBar(all,levels,order,lf)+'</div>';
}
function libAfterRender(){
 statsPlaceThumbs(false);
 libMeasureFields();
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{statsPlaceThumbs(true);libMeasureFields()});
 let v=libView();
 if(v.focusSearch){v.focusSearch=false;let inp=document.getElementById('lib-search');if(inp){inp.focus();let len=inp.value.length;try{inp.setSelectionRange(len,len)}catch(err){}}}
 if(libReduced())return;
 document.querySelectorAll('.library-page .st-go [data-count]').forEach(el=>{
  let to=+el.dataset.count,dec=+el.dataset.dec||0,suf=el.dataset.suffix||'',t0=null;
  let show=x=>{el.textContent=(Math.round(x*Math.pow(10,dec))/Math.pow(10,dec))+suf};
  show(0);
  let step=t=>{
   if(!el.isConnected)return;
   if(t0===null)t0=t;
   let k=Math.min(1,Math.max(0,(t-t0)/900));
   show(to*(1-Math.pow(1-k,3)));
   if(k<1)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
 });
}
if(!window._libBound){
 window._libBound=true;
 window.addEventListener('resize',()=>{if(document.querySelector('.library-page')){statsPlaceThumbs(true);libMeasureFields()}});
}
function lessonLibraryPage(){
 let lf=libFieldsList();
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 let every=D.lessonTemplates||[];
 let v=libView();
 /* В школьном режиме кружки живут на своей вкладке и не смешиваются с уроками по параллелям. */
 let split=!S.tutorMode&&(D.classes.some(c=>c.type==='club')||every.some(t=>libClubKey(t)));
 let clubTab=split&&v.kind==='clubs';
 let all=split?every.filter(t=>!!libClubKey(t)===clubTab):every;
 let filter=S.libraryClassFilter||'';
 let q=S.librarySearch||'';
 let anim=libAnimFlags();
 let order=libParallelOrder(all,levels);
 let byParallel=all.filter(t=>!filter||libParallelKey(t)===filter);
 let hero=libHeroHtml(byParallel,all,lf,levels,order,anim,clubTab);
 let pickItems;
 if(clubTab)pickItems=[['','Все кружки']].concat(order.map(k=>[k,e(libClubName(k))]));
 else{
  pickItems=[['','Все параллели']].concat(levels.filter(n=>all.some(t=>libParallelKey(t)===String(n))).map(n=>[String(n),e(n)+'-е классы']));
  order.filter(k=>k!=='__none__'&&!levels.map(String).includes(k)).forEach(k=>pickItems.push([k,e(libParallelTitle(k,levels))]));
  if(all.some(t=>libParallelKey(t)==='__none__')||filter==='__none__')pickItems.push(['__none__','Без параллели']);
 }
 let kindSwitch=split?'<div class="lib-kind">'+libSeg([['lessons','Уроки <b>'+every.filter(t=>!libClubKey(t)).length+'</b>'],['clubs','Кружки и секции <b>'+every.filter(t=>libClubKey(t)).length+'</b>']],clubTab?'clubs':'lessons','kind')+'</div>':'';
 let head='<div class="top st-head"><div><h1>Библиотека уроков</h1><div class="muted lib-sub">'+(clubTab?'Заготовки занятий кружков и секций — отдельно от уроков по классам':'Готовые планы уроков: составьте заранее, а потом расставьте по расписанию — хоть сразу на несколько параллельных классов')+'</div></div>'+
  '<div class="lib-head-actions">'+
   '<label class="lib-search">'+icon('search')+'<input id="lib-search" type="search" placeholder="Поиск по урокам…" value="'+e(q)+'" oninput="libSearch(this.value)" aria-label="Поиск по урокам"></label>'+
   libPick(clubTab?'Кружок':'Параллель','classes',pickItems,filter)+
   addBtn('openAddTemplate()',clubTab?'Новое занятие':'Новый урок','primary lib-add')+
  '</div></div>';
 let shown=all.filter(t=>(!filter||libParallelKey(t)===filter)&&libMatches(t,q,lf));
 let sections=order.map(k=>({key:k,title:libParallelTitle(k,levels),items:shown.filter(t=>libParallelKey(t)===k)})).filter(s=>s.items.length);
 let body;
 if(!all.length&&clubTab){
  body='<div class="card lib-empty"><span class="lib-empty-ic">'+icon('students')+'</span><div class="lib-empty-t">Для кружков пока нет занятий</div><div class="muted small">Заготовьте занятие кружка — оно будет храниться отдельно от уроков</div><button type="button" class="primary lib-add" onclick="openAddTemplate()">'+icon('plus')+'<span>Новое занятие</span></button></div>';
 }else if(!all.length){
  body='<div class="card lib-empty"><span class="lib-empty-ic">'+icon('library')+'</span><div class="lib-empty-t">В библиотеке пока нет уроков</div><div class="muted small">Составьте первый урок: тему, план, домашнее задание — а потом в один клик ставьте его в расписание сразу нескольким классам</div><button type="button" class="primary lib-add" onclick="openAddTemplate()">'+icon('plus')+'<span>Новый урок в библиотеку</span></button></div>';
 }else if(!shown.length){
  body='<div class="card lib-empty"><span class="lib-empty-ic">'+icon('search')+'</span><div class="lib-empty-t">Ничего не нашлось</div><div class="muted small">По выбранным условиям и запросу «'+e(q)+'» ничего нет. Попробуйте смягчить условия.</div><button type="button" class="lib-reset" onclick="libResetFilters()">Сбросить фильтр и поиск</button></div>';
 }else{
  let cnt={};shown.forEach(t=>cnt[t.id]=libFilledCount(t,lf));
  let dir=v.sortDir==='desc'?-1:1;
  let byName=(a,b)=>(a.name||'').localeCompare(b.name||'','ru');
  sections.forEach(sec=>sec.items.sort((a,b)=>v.libmetric==='filled'?((cnt[a.id]-cnt[b.id])||byName(a,b))*dir:byName(a,b)*dir));
  let sortCard='<div class="lib-sort-card"><div class="st-bar-head lib-sort-head">'+
   libSeg([['name','По названию'],['filled','По заполненности']],v.libmetric,'libmetric')+
   '<button type="button" class="sort-dir-btn" aria-label="Направление сортировки" onclick="libToggleSortDir()">'+icon(v.sortDir==='asc'?'arrowUp':'arrowDown')+'</button></div></div>';
  body=sortCard+sections.map((sec,i)=>libParSectionHtml(sec,i,LIB_COLORS[libColorIdx(sec.key,order)%LIB_COLORS.length],lf,levels,q&&q.trim())).join('');
 }
 return '<div class="stats-page library-page">'+head+kindSwitch+hero+'<div class="st-body'+(anim.body?' st-go':'')+'">'+body+'</div></div>';
}
/* Куда положить заготовку: параллель или кружок. */
function templateTargetOptions(selected){
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 let opt=(value,label)=>'<option value="'+e(value)+'"'+(value===selected?' selected':'')+'>'+e(label)+'</option>';
 let pars=levels.map(String).filter(n=>/^\d/.test(n));
 if(selected&&selected!=='__none__'&&!libIsClubKey(selected)&&!pars.includes(selected))pars.push(selected);
 let clubs=sortedClasses(D.classes.filter(c=>c.type==='club')).map(c=>'club:'+c.id);
 levels.map(String).filter(n=>!/^\d/.test(n)).forEach(n=>{let k=libClubKey({gradeNumber:n});if(!clubs.includes(k))clubs.push(k)});
 if(libIsClubKey(selected)&&!clubs.includes(selected))clubs.push(selected);
 return opt('__none__','— без параллели —')+'<optgroup label="Уроки: параллель">'+pars.map(n=>opt(n,n)).join('')+'</optgroup>'+
  (clubs.length?'<optgroup label="Кружки и секции">'+clubs.map(k=>opt(k,libClubName(k))).join('')+'</optgroup>':'');
}
function readTemplateTarget(t){
 let v=document.getElementById('t-grade').value;
 delete t.clubId;
 if(v.startsWith('club:~'))t.gradeNumber=v.slice(6);
 else if(v.startsWith('club:')){t.clubId=v.slice(5);t.gradeNumber=null}
 else t.gradeNumber=v==='__none__'?null:v;
 return t;
}
function templateFormFields(t){
 let lf=D.settings.fields.lesson.filter(f=>f.visible&&!KTP_FIELD_KEYS.includes(f.key));
 return lf.map(f=>'<label>'+e(f.label)+'</label>'+customFieldInput('t-lf_'+f.key,f,t.fields?t.fields[f.key]:''));
}
function libDefaultTarget(){
 let f=S.libraryClassFilter||'';
 if(f)return f;
 if(libView().kind==='clubs'){let c=sortedClasses(D.classes.filter(c=>c.type==='club'))[0];if(c)return 'club:'+c.id}
 return '__none__';
}
function openAddTemplate(){
 setModalHtml('Новый урок в библиотеку',
  '<label>Название (для себя, в списке библиотеки)</label><input id="t-name" placeholder="Стандартный урок географии">'+
  '<label>Параллель или кружок</label><select id="t-grade">'+templateTargetOptions(libDefaultTarget())+'</select>'+
  '<label>Тема урока</label><input id="t-topic" placeholder="Атмосфера Земли">'+
  templateFormFields({fields:{}}).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveTemplate()">Сохранить в библиотеку</button><button onclick="closeModal()">Отмена</button></div>',true);
 initAutosize();
}
function saveTemplate(){
 let name=document.getElementById('t-name').value.trim();
 if(!name){uiAlert('Укажите название.');return}
 let fields={};
 D.settings.fields.lesson.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('t-lf_'+f.key);if(el)fields[f.key]=readFieldValue(f,el)});
 let item=readTemplateTarget({id:uid(),name,gradeNumber:null,topic:document.getElementById('t-topic').value.trim(),fields});
 D.lessonTemplates.push(item);
 libView().kind=libClubKey(item)?'clubs':'lessons';S.libraryClassFilter='';
 save();closeModal();render();
}
function openEditTemplate(id){
 let t=D.lessonTemplates.find(x=>x.id===id);if(!t)return;
 setModalHtml('Урок в библиотеке',
  '<label>Название (для себя, в списке библиотеки)</label><input id="t-name" value="'+e(t.name)+'">'+
  '<label>Параллель или кружок</label><select id="t-grade">'+templateTargetOptions(libParallelKey(t))+'</select>'+
  '<label>Тема урока</label><input id="t-topic" value="'+e(t.topic||'')+'">'+
  templateFormFields(t).join('')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditTemplate(\''+id+'\')">Сохранить</button><button class="danger" onclick="deleteTemplate(\''+id+'\')">Удалить</button><button onclick="closeModal()">Отмена</button></div>',true);
 initAutosize();
}
function saveEditTemplate(id){
 let t=D.lessonTemplates.find(x=>x.id===id);if(!t)return;
 t.name=document.getElementById('t-name').value.trim();
 readTemplateTarget(t);
 libView().kind=libClubKey(t)?'clubs':'lessons';S.libraryClassFilter='';
 t.topic=document.getElementById('t-topic').value.trim();
 let fields={};
 D.settings.fields.lesson.filter(f=>f.visible).forEach(f=>{let el=document.getElementById('t-lf_'+f.key);if(el)fields[f.key]=readFieldValue(f,el)});
 t.fields=fields;
 save();closeModal();render();
}
async function deleteTemplate(id){if(!await uiConfirm('Удалить урок из библиотеки?'))return;D.lessonTemplates=D.lessonTemplates.filter(t=>t.id!==id);save();closeModal();render()}
/* ---- Печать урока из библиотеки: тот же редактор PDF, что и в ведомостях ---- */
function openPrintTemplateOptions(id){
 setModalHtml('Что напечатать',
  '<label class="attrow"><span>План урока</span><input type="checkbox" id="pt-plan" checked style="width:auto"></label>'+
  '<label class="attrow"><span>Домашнее задание</span><input type="checkbox" id="pt-hw" checked style="width:auto"></label>'+
  '<label class="attrow"><span>Остальные заполненные поля урока</span><input type="checkbox" id="pt-extra" checked style="width:auto"></label>'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="openPrintTemplate(\''+id+'\')">'+icon('print')+'Печать</button><button onclick="closeModal()">Отмена</button></div>');
}
function openPrintTemplate(id){
 let opts={plan:true,hw:true,extra:true};
 if(document.getElementById('pt-plan'))opts={plan:document.getElementById('pt-plan').checked,hw:document.getElementById('pt-hw').checked,extra:document.getElementById('pt-extra').checked};
 let t=D.lessonTemplates.find(x=>x.id===id);if(!t)return;
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 let val=key=>(t.fields&&t.fields[key])||'';
 let lf=libFieldsList();
 let sections=(opts.plan&&val('planText')?'<h3>'+fLabel('lesson','planText','План урока')+'</h3><p>'+richTextView(val('planText'))+'</p>':'')+
  (opts.hw&&val('homework')?'<h3>'+fLabel('lesson','homework','Домашнее задание')+'</h3><p>'+richTextView(val('homework'))+'</p>':'')+
  (opts.extra?lf.filter(f=>!['planText','homework'].includes(f.key)).map(f=>section(e(f.label),customFieldView(f,val(f.key)))).join(''):'');
 let body='<h1>'+e(t.topic||t.name||'Урок без темы')+'</h1><p class="muted">'+e(libParallelTitle(libParallelKey(t),levels))+(t.topic&&t.name?' · '+e(t.name):'')+'</p>'+
  (val('ktpNumber')?'<p class="muted">№ по КТП: '+e(val('ktpNumber'))+(val('ktpDate')?' · дата по КТП: '+fmtDate(val('ktpDate')):'')+'</p>':'')+
  (sections||'<p class="muted">Заполненных полей не выбрано.</p>');
 openPrintWindow(printDocTitle([],t.topic||t.name||'Урок'),body);
 closeModal();
}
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
 let today=toISO(appNow());
 let key=libClubKey(t);
 if(key&&!S.tutorMode&&D.classes.some(c=>c.type==='club')){
  let clubs=sortedClasses(D.classes.filter(c=>c.type==='club'));
  setModalHtml('Разместить занятие в расписании',
   '<label>Для каких кружков поставить «'+e(t.name)+'»</label><table class="table"><tr><th></th><th>Кружок</th><th>Дата</th><th>Начало</th><th>Конец</th></tr>'+
   clubs.map(c=>'<tr><td><input type="checkbox" class="tpl-c" data-class="'+c.id+'" style="width:auto"'+(key==='club:'+c.id?' checked':'')+'></td><td>'+e(c.name)+'</td><td><input type="date" class="tpl-date" data-class="'+c.id+'" value="'+today+'"></td><td><input type="time" class="tpl-start" data-class="'+c.id+'" value="15:30"></td><td><input type="time" class="tpl-end" data-class="'+c.id+'" value="16:10"></td></tr>').join('')+
   '</table><div class="toolbar" style="margin-top:14px"><button class="primary" onclick="confirmPlaceTemplate(\''+templateId+'\')">Создать занятия</button><button onclick="closeModal()">Отмена</button></div>',true);
  return;
 }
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
  let startEl=document.querySelector('.tpl-start[data-class="'+classId+'"]');
  if(startEl){
   let startTime=startEl.value,endTime=document.querySelector('.tpl-end[data-class="'+classId+'"]').value,name=C(classId).name;
   if(!date||!startTime){skipped.push(name+' — не указаны дата или время');return}
   let blk=findBlock(date,null);
   if(blk){skipped.push(name+' — заблокировано («'+blk.reason+'»)');return}
   if(activeLessons().find(x=>x.date===date&&!x.lessonNumber&&x.classId===classId&&x.startTime===startTime)){skipped.push(name+' — занятие в это время уже есть');return}
   D.lessons.push({id:uid(),date,lessonNumber:null,startTime,endTime,classId,topic:t.topic||'',customFields:{...t.fields},attendance:{},grades:{},materialIds:[]});
   created++;return;
  }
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
   uiAlert('Создано уроков: '+created+(skipped.length?'.\nПропущено:\n'+skipped.join('\n'):''));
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
