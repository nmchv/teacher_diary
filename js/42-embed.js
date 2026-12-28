/* ===================== РАЗДЕЛЫ ВНУТРИ МОБИЛЬНОЙ ВЕРСИИ =====================
   Работает только с ?embed=… (рамка в m/). Здесь то, чего на телефоне нет:
   редактор ведомостей, импорт из Excel/CSV, создание уроков и материалов
   библиотек, редактирование КТП. На их месте — пояснение про полную версию. */
(function(){
if(!document.documentElement.classList.contains('embed'))return;

const DESKTOP={
 import:'Импорт учеников из Excel и CSV',
 library:'Создание уроков для библиотеки',
 materials:'Добавление файлов и ссылок в библиотеку материалов',
 ktp:'Редактирование КТП: темы, даты, примечания, материалы и импорт',
 print:'Редактор ведомостей: шаблоны, цвета, поля и подписи',
 lessonFiles:'Добавление новых файлов и ссылок'
};
const tail=' — в полной версии сайта на компьютере.';
const noticeHtml=key=>'<div class="desk-note" data-desk="'+key+'">'+icon('warning')+'<span>'+DESKTOP[key]+tail+'</span></div>';
const blocked=key=>function(){uiAlert(DESKTOP[key]+' доступно только в полной версии сайта на компьютере.')};

/* Даже если кнопка где-то осталась, действие не выполнится. */
openStudentImport=blocked('import');
openAddTemplate=blocked('library');
openAddLinkMaterial=uploadToLibrary=blocked('materials');
openAddLinkToLesson=uploadMaterialsToDraft=blocked('lessonFiles');
openKtpEditor=openKtpImport=openPlanDates=planClearDates=planSetDate=planSetNote=blocked('ktp');

/* Материалы темы КТП: можно открыть, нельзя менять. */
planOpenAttach=function(ktpId,classId){
 const entry=planEntry(ktpId,classId)||{};
 const list=(entry.materials||[]).map(M).filter(Boolean);
 setModalHtml('Материалы темы',(list.length?'<div class="materials-list">'+list.map(m=>'<div class="m"><span>'+matIconOf(m)+' '+e(m.filename)+'</span><button onclick="openMaterial(\''+e(m.id)+'\')">Открыть</button></div>').join('')+'</div>':'<div class="empty">К теме ничего не прикреплено.</div>')+noticeHtml('ktp'));
};

function viewNotice(){
 if(S.view==='students')return 'import';
 if(S.view==='library')return 'library';
 if(S.view==='materials')return 'materials';
 if(S.view==='reports'&&!S.tutorMode)return 'print';
 /* у репетитора здесь «Программы», а не КТП — они редактируются как обычно */
 if(S.view==='planning'&&!S.tutorMode)return 'ktp';
 return '';
}
function adjust(){
 const main=document.querySelector('.main');if(!main)return;
 document.documentElement.dataset.view=S.view;
 const all=(sel,fn)=>main.querySelectorAll(sel).forEach(fn);
 const drop=sel=>all(sel,el=>el.remove());
 drop('[onclick^="openStudentImport"],[onclick^="openAddTemplate"],[onclick^="openKtp"],[onclick^="openPlanDates"],[onclick^="planClearDates"]');
 if(S.view==='materials'){drop('#mat-upload,.mat-add,.mat-add-link,.mat-empty-toolbar')}
 if(S.view==='planning'&&!S.tutorMode){
  /* вместо полей ввода — обычный текст */
  all('.pk-table input',el=>{
   const cell=el.parentElement,date=el.type==='date';
   cell.textContent=el.value?(date?fmtDate(el.value):el.value):date?'даты нет':'';
   if(!el.value&&!date)cell.classList.add('is-empty');
  });
  all('.pk-col-lesson',cell=>{if(cell.textContent.trim()==='—')cell.classList.add('is-empty')});
  all('.pk-empty p',el=>{el.textContent='Темы для этой параллели ещё не добавлены.'});
 }
 const key=viewNotice();
 if(key&&!main.querySelector('[data-desk]'))main.insertAdjacentHTML('afterbegin',noticeHtml(key));
}

/* «Назад» мобильной шапки сначала возвращает по экранам внутри рамки. */
const trail=[];
let here=null,returning=false;
const snapshot=()=>({view:S.view,classId:S.classId,studentId:S.studentId,tab:S.tab});
const sameScreen=(a,b)=>a.view===b.view&&a.classId===b.classId&&a.studentId===b.studentId;
const baseRender=render;
render=function(){
 baseRender.apply(this,arguments);
 const next=snapshot();
 if(here&&!returning&&!sameScreen(here,next))trail.push(here);
 here=next;
 adjust();
};
window.embedBack=function(){
 if(typeof PE!=='undefined'&&PE){closePrintEditor();return true}
 if(document.getElementById('modal').firstElementChild){closeModal();return true}
 const prev=trail.pop();if(!prev)return false;
 returning=true;Object.assign(S,prev);
 try{render()}finally{returning=false}
 return true;
};

/* Окна урока и частичные перерисовки (поиск, сравнение классов) идут мимо render(). */
const basePlanCompare=planRefreshCompare;
planRefreshCompare=function(){basePlanCompare.apply(this,arguments);adjust()};
new MutationObserver(()=>{
 const upload=document.getElementById('le-upload');
 if(!upload)return;
 const bar=upload.parentElement;
 upload.remove();
 bar.querySelectorAll('button').forEach(b=>{if(!/pickFromLibrary/.test(b.getAttribute('onclick')||''))b.remove()});
 bar.insertAdjacentHTML('afterend',noticeHtml('lessonFiles'));
}).observe(document.getElementById('modal'),{childList:true,subtree:true});

/* Предпросмотр печати: только готовые листы, PDF и печать — без панели оформления. */
const basePrint=openPrintWindow;
openPrintWindow=function(){
 basePrint.apply(this,arguments);
 const side=document.querySelector('.pe-side');
 if(!side)return;
 side.hidden=true;
 document.querySelector('.pe-main').insertAdjacentHTML('beforebegin',noticeHtml('print'));
};
})();
