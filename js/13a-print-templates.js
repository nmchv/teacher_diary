/* ===================== ШАБЛОНЫ ПЕЧАТИ ===================== */
/* Все печатные формы приложения проходят через openPrintWindow(title, bodyHtml).
   Данные (bodyHtml) от шаблона не зависят: шаблон — это только внешний вид.

   Чтобы добавить свой шаблон, допишите объект в PRINT_TEMPLATES:
     id    — латиницей, без пробелов;
     name  — название в списке;
     font  — параметр family для Google Fonts (можно не указывать);
     cols  — сколько колонок с датами помещается: [книжная, альбомная];
     css   — стили. Символ & заменяется на «#sheet.t-<id>».
   Доступные элементы: .mast (шапка: .mast-org, .mast-meta), h1, h3, p, .muted,
   table > thead/tbody, th, td, td.num (№), td.abs («Н»), .part (подпись части таблицы),
   .sign (подпись учителя), .pfooter. */
const PRINT_TEMPLATES=[
 {id:'classic',name:'Официальный',font:'PT+Serif:wght@400;700',cols:[13,21],css:
  '&{font-family:"PT Serif","Times New Roman",serif;color:#000}'+
  '& .mast{flex-direction:column;align-items:center;text-align:center;border-bottom:3px double #000;padding-bottom:8px;margin-bottom:18px}'+
  '& .mast-org{font-size:13px;text-transform:uppercase;letter-spacing:.06em}'+
  '& h1{text-align:center;font-size:20px;text-transform:uppercase;letter-spacing:.03em;margin:0 0 4px}'+
  '& h1+p{text-align:center}'+
  '& h3{font-size:14px;text-align:center;margin:18px 0 6px}'+
  '& th,& td{border:1px solid #000}& th{font-weight:700;text-align:center;vertical-align:middle}'},

 {id:'modern',name:'Современный',font:'Manrope:wght@400;600;800',cols:[12,20],css:
  '&{font-family:Manrope,Arial,sans-serif;color:#16213a}'+
  '& .mast{background:#2448c8;color:#fff;border-radius:12px;padding:14px 18px;margin-bottom:18px}'+
  '& .mast-org{font-weight:800;font-size:15px}'+
  '& h1{font-size:24px;font-weight:800;letter-spacing:-.01em;margin:0 0 4px}'+
  '& h3{font-size:14px;font-weight:800;color:#2448c8;margin:20px 0 8px}'+
  '& th{background:#e8edfc;color:#1c3596;font-weight:800;border-bottom:2px solid #2448c8}'+
  '& td{border-bottom:1px solid #dfe3ef}'+
  '& tbody tr:nth-child(even){background:#f6f7fc}'+
  '& td.abs{color:#c4312b;font-weight:800}'},

 {id:'warm',name:'Тёплый (для родителей)',font:'Lora:wght@500;700&family=Nunito:wght@400;700',cols:[12,20],css:
  '&{font-family:Nunito,Arial,sans-serif;color:#3d2f28;background:#fffaf4}'+
  '& .mast{border-bottom:2px solid #e7c4a8;padding-bottom:10px;margin-bottom:18px;color:#a4552f}'+
  '& .mast-org{font-family:Lora,Georgia,serif;font-weight:700;font-size:15px}'+
  '& h1{font-family:Lora,Georgia,serif;font-size:25px;color:#a4552f;margin:0 0 6px}'+
  '& h3{font-family:Lora,Georgia,serif;font-size:15px;margin:20px 0 8px;padding-left:10px;border-left:4px solid #d98b5f}'+
  '& table{border-collapse:separate;border-spacing:0;background:#fff;border:1px solid #ecd5c2;border-radius:10px}'+
  '& th{background:#fbead9;font-weight:700}& th,& td{border-bottom:1px solid #f1e0d1}'+
  '& th+th,& td+td{border-left:1px solid #f1e0d1}'+
  '& tbody tr:last-child td{border-bottom:0}'+
  '& td.abs{color:#b4432f;font-weight:700}'},

 {id:'notebook',name:'Школьная тетрадь',font:'Neucha&family=PT+Sans:wght@400;700',cols:[12,20],css:
  '&{font-family:"PT Sans",Arial,sans-serif;color:#1b2a52;background:#fff linear-gradient(90deg,transparent 33px,#e26a6a 33px,#e26a6a 35px,transparent 35px);padding-left:48px}'+
  '& .mast{font-family:Neucha,cursive;font-size:16px;border-bottom:1px solid #9bb8e0;padding-bottom:4px;margin-bottom:14px}'+
  '& h1{font-family:Neucha,cursive;font-weight:400;font-size:30px;color:#23419a;margin:0 0 4px}'+
  '& h3{font-family:Neucha,cursive;font-weight:400;font-size:20px;color:#23419a;margin:18px 0 6px}'+
  '& th,& td{border:1px solid #9bb8e0}& th{background:#eaf1fc}'+
  '& td.abs{color:#cc3b3b;font-weight:700}'},

 {id:'compact',name:'Компактный ч/б',font:'PT+Sans+Narrow:wght@400;700',cols:[17,27],css:
  '&{font-family:"PT Sans Narrow","Arial Narrow",Arial,sans-serif;color:#000}'+
  '& .mast{border-bottom:1px solid #000;padding-bottom:3px;margin-bottom:8px;font-size:11px}'+
  '& h1{font-size:16px;margin:0 0 2px}& h3{font-size:13px;margin:10px 0 3px}'+
  '& p{margin:3px 0}'+
  '& th,& td{border:1px solid #888;padding:2px 4px;font-size:11px}& th{background:#e6e6e6}'+
  '& tbody tr:nth-child(even){background:#f4f4f4}'}
];

const PRINT_PREFS_KEY='teacher-diary-print-prefs';
function printPrefs(){
 let p={};
 try{p=JSON.parse(localStorage.getItem(PRINT_PREFS_KEY))||{}}catch(err){}
 return {tpl:PRINT_TEMPLATES.some(t=>t.id===p.tpl)?p.tpl:'modern',orient:['auto','portrait','landscape'].includes(p.orient)?p.orient:'auto',sign:p.sign!==false};
}
function savePrintPrefs(p){try{localStorage.setItem(PRINT_PREFS_KEY,JSON.stringify(p))}catch(err){}}

const PRINT_BASE_CSS=
 '*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
 'body{margin:0;background:#d9dce3;font-family:Arial,sans-serif}'+
 '.toolbar{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;justify-content:center;padding:10px 14px;background:#fff;border-bottom:1px solid #c8ccd6;font-size:13px;color:#222}'+
 '.toolbar label{display:flex;gap:6px;align-items:center}.toolbar select,.toolbar button{font:inherit;padding:6px 10px}'+
 '.toolbar button{background:#2448c8;color:#fff;border:0;border-radius:6px;cursor:pointer}'+
 '.hint{width:100%;text-align:center;font-size:11.5px;color:#666}'+
 '#sheet{margin:18px auto;padding:14mm 12mm;width:210mm;max-width:100%;min-height:297mm;background:#fff;font-size:12.5px;line-height:1.4;box-shadow:0 4px 24px rgba(0,0,0,.18);overflow-x:auto}'+
 '#sheet.landscape{width:297mm;min-height:210mm}'+
 '#sheet .mast{display:flex;justify-content:space-between;gap:4px 16px;flex-wrap:wrap}'+
 '#sheet .mast-meta{font-size:12px}'+
 '#sheet table{width:100%;border-collapse:collapse;margin-top:6px}'+
 '#sheet th,#sheet td{padding:5px 7px;text-align:left;vertical-align:top;font-size:12px;overflow-wrap:anywhere}'+
 '#sheet td.num{width:1%;white-space:nowrap;text-align:right;opacity:.65}'+
 '#sheet table.matrix th+th+th,#sheet table.matrix td+td+td{text-align:center;padding-left:2px;padding-right:2px;overflow-wrap:normal}'+
 '#sheet table.matrix td:nth-child(2){white-space:nowrap}'+
 '#sheet thead{display:table-header-group}#sheet tr{break-inside:avoid}#sheet h3{break-after:avoid}'+
 '#sheet svg{max-width:100%;height:auto}'+
 '#sheet .muted{opacity:.65}#sheet .part{margin:10px 0 0;font-size:11px}'+
 '#sheet .sign{margin-top:28px;display:flex;gap:10px;align-items:flex-end;break-inside:avoid}'+
 '#sheet .sign i{flex:0 0 55mm;border-bottom:1px solid currentColor}'+
 '#sheet .pfooter{margin-top:18px;font-size:11px;opacity:.65}'+
 '@media print{body{background:none}.toolbar{display:none}'+
  '#sheet,#sheet.landscape{width:auto;min-height:0;margin:0;padding:0;box-shadow:none;overflow:visible}'+
  '#sheet.t-notebook{padding-left:48px}}';

function printTemplatesCss(){
 return PRINT_TEMPLATES.map(t=>t.css.replace(/&/g,'#sheet.t-'+t.id)).join('');
}
/* Широкую ведомость режем по датам: колонки № и «Ученик» повторяются в каждой части */
function printSplitMatrix(doc,table,per){
 let total=table.rows[0].cells.length-2;
 if(total<=per)return;
 for(let from=0;from<total;from+=per){
  let part=table.cloneNode(true);
  Array.from(part.rows).forEach(tr=>{
   for(let i=tr.cells.length-1;i>=2;i--)if(i-2<from||i-2>=from+per)tr.deleteCell(i);
  });
  let cap=doc.createElement('p');cap.className='part muted';
  cap.textContent='Даты '+(from+1)+'–'+Math.min(from+per,total)+' из '+total;
  table.before(cap,part);
 }
 table.remove();
}
/* Приводим таблицы к единой разметке: thead, № по порядку, отметки «Н» */
function printEnhanceTables(doc,sheet){
 sheet.querySelectorAll('table').forEach(t=>{
  if(!t.rows.length)return;
  let head=t.createTHead();head.appendChild(t.rows[0]);
  if(head.rows[0].cells[0].textContent.trim()==='Ученик'){
   Array.from(t.rows).forEach((tr,i)=>{
    if(tr.cells.length<2)return;
    let c=doc.createElement(i?'td':'th');
    c.className='num';c.textContent=i?i:'№';
    tr.prepend(c);
   });
  }
  t.querySelectorAll('td').forEach(td=>{if(td.textContent.trim()==='Н')td.classList.add('abs')});
 });
}
function printRender(doc,bodyHtml,prefs){
 let t=PRINT_TEMPLATES.find(x=>x.id===prefs.tpl);
 let sheet=doc.getElementById('sheet');
 let org=(D.settings.schoolName||'').trim(),teacher=(D.settings.teacherName||'').trim();
 let today=fmtDate(toISO(new Date()));
 sheet.innerHTML=
  '<div class="mast"><span class="mast-org">'+e(org||'Дневник учителя')+'</span><span class="mast-meta">'+(teacher?e(teacher)+' · ':'')+today+'</span></div>'+
  bodyHtml+
  (prefs.sign?'<div class="sign"><span>Учитель</span><i></i><span>'+e(teacher)+'</span></div>':'')+
  '<div class="pfooter">Дата составления: '+today+'</div>';
 printEnhanceTables(doc,sheet);
 let widest=Math.max(0,...Array.from(sheet.querySelectorAll('table'),x=>x.rows.length?x.rows[0].cells.length:0));
 let landscape=prefs.orient==='landscape'||(prefs.orient==='auto'&&widest>8);
 sheet.className='t-'+t.id+(landscape?' landscape':'');
 sheet.querySelectorAll('table.matrix').forEach(x=>printSplitMatrix(doc,x,t.cols[landscape?1:0]));
 doc.getElementById('pagestyle').textContent='@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:12mm;@bottom-right{content:counter(page) " / " counter(pages);font-size:9px;color:#777}}';
}
function openPrintWindow(title,bodyHtml){
 let w=window.open('','_blank');
 if(!w){alert('Браузер заблокировал всплывающее окно. Разрешите всплывающие окна для печати.');return}
 let prefs=printPrefs(),doc=w.document;
 let option=(v,label,cur)=>'<option value="'+v+'"'+(v===cur?' selected':'')+'>'+label+'</option>';
 let fonts=PRINT_TEMPLATES.filter(t=>t.font).map(t=>'family='+t.font).join('&amp;');
 doc.write('<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title)+'</title>'+
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?'+fonts+'&amp;display=swap">'+
  '<style>'+PRINT_BASE_CSS+printTemplatesCss()+'</style><style id="pagestyle"></style></head><body>'+
  '<div class="toolbar">'+
   '<label>Шаблон <select id="p-tpl">'+PRINT_TEMPLATES.map(t=>option(t.id,e(t.name),prefs.tpl)).join('')+'</select></label>'+
   '<label>Лист <select id="p-orient">'+option('auto','авто',prefs.orient)+option('portrait','книжный',prefs.orient)+option('landscape','альбомный',prefs.orient)+'</select></label>'+
   '<label><input type="checkbox" id="p-sign"'+(prefs.sign?' checked':'')+'> Строка подписи</label>'+
   '<button type="button" id="p-print">Печать / Сохранить в PDF</button>'+
   '<div class="hint">В диалоге печати отключите «Верхние и нижние колонтитулы».</div>'+
  '</div><main id="sheet"></main></body></html>');
 doc.close();
 let by=id=>doc.getElementById(id);
 let apply=()=>{
  prefs={tpl:by('p-tpl').value,orient:by('p-orient').value,sign:by('p-sign').checked};
  savePrintPrefs(prefs);
  printRender(doc,bodyHtml,prefs);
 };
 ['p-tpl','p-orient','p-sign'].forEach(id=>by(id).onchange=apply);
 by('p-print').onclick=()=>(doc.fonts?doc.fonts.ready:Promise.resolve()).then(()=>w.print());
 printRender(doc,bodyHtml,prefs);
}
