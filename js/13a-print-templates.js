/* ===================== ШАБЛОНЫ ПЕЧАТИ ===================== */
/* Все печатные формы вызывают openPrintWindow(title, bodyHtml) — это окно редактора
   (13b-print-editor.js). Данные от шаблона не зависят: шаблон — только внешний вид.

   Свой шаблон — это объект в PRINT_TEMPLATES:
     id     — латиницей, без пробелов;
     name   — название; hint — короткое пояснение;
     font   — параметр family для Google Fonts; faces — названия этих шрифтов;
     accent — основной цвет (пользователь может его поменять), в css это var(--accent);
     cols   — сколько колонок с датами помещается: [книжная, альбомная];
     css    — стили. & заменяется на «.page.t-<id>». Размеры шрифта пишите как
              calc(14px * var(--fs)), чтобы работал ползунок «Размер текста».
   Доступные элементы: .mast (.mast-org, .mast-meta), h1, h3, p, .muted, .note,
   table > thead/tbody, th, td, td.num (№), td.abs («Н»), .part, .sign, .pg-foot. */
const PRINT_TEMPLATES=[
 {id:'classic',name:'Официальный',hint:'Строгий, с рамками',font:'PT+Serif:wght@400;700',faces:['PT Serif'],accent:'#000000',cols:[13,21],css:
  '&{font-family:"PT Serif","Times New Roman",serif;color:#000}'+
  '& .mast{flex-direction:column;align-items:center;text-align:center;border-bottom:3px double var(--accent);padding-bottom:8px;margin-bottom:18px}'+
  '& .mast-org{font-size:calc(13px * var(--fs));text-transform:uppercase;letter-spacing:.06em}'+
  '& h1{text-align:center;font-size:calc(20px * var(--fs));text-transform:uppercase;letter-spacing:.03em;margin:0 0 4px;color:var(--accent)}'+
  '& h1+p,& .note{text-align:center}'+
  '& h3{font-size:calc(14px * var(--fs));text-align:center;margin:18px 0 6px;color:var(--accent)}'+
  '& th,& td{border:0 solid #000;border-width:0 1px 1px 0}& tr>*:first-child{border-left-width:1px}& thead th{border-top-width:1px}& th{font-weight:700;text-align:center;vertical-align:middle}'},

 {id:'modern',name:'Современный',hint:'Цветная шапка, зебра',font:'Manrope:wght@400;600;800',faces:['Manrope'],accent:'#2448c8',cols:[12,20],css:
  '&{font-family:Manrope,Arial,sans-serif;color:#16213a}'+
  '& .mast{background:var(--accent);color:#fff;border-radius:12px;padding:14px 18px;margin-bottom:18px}'+
  '& .mast-org{font-weight:800;font-size:calc(15px * var(--fs))}'+
  '& h1{font-size:calc(24px * var(--fs));font-weight:800;margin:0 0 4px}'+
  '& h3{font-size:calc(14px * var(--fs));font-weight:800;color:var(--accent);margin:20px 0 8px}'+
  '& th{background:#eef1f8;color:var(--accent);font-weight:800;border-bottom:2px solid var(--accent)}'+
  '& td{border-bottom:1px solid #dfe3ef}'+
  '& tbody tr:nth-child(even){background:#f6f7fc}'+
  '& td.abs{color:#c4312b;font-weight:800}'},

 {id:'warm',name:'Тёплый',hint:'Для родителей',font:'Lora:wght@500;700&family=Nunito:wght@400;700',faces:['Lora','Nunito'],accent:'#a4552f',cols:[12,20],css:
  '&{font-family:Nunito,Arial,sans-serif;color:#3d2f28;background:#fffaf4}'+
  '& .mast{border-bottom:2px solid var(--accent);padding-bottom:10px;margin-bottom:18px;color:var(--accent)}'+
  '& .mast-org{font-family:Lora,Georgia,serif;font-weight:700;font-size:calc(15px * var(--fs))}'+
  '& h1{font-family:Lora,Georgia,serif;font-size:calc(25px * var(--fs));color:var(--accent);margin:0 0 6px}'+
  '& h3{font-family:Lora,Georgia,serif;font-size:calc(15px * var(--fs));margin:20px 0 8px;padding-left:10px;border-left:4px solid var(--accent)}'+
  '& table{background:#fff}'+
  '& th{background:#fbead9;font-weight:700}& th,& td{border:0 solid #ecd5c2;border-width:0 1px 1px 0}& tr>*:first-child{border-left-width:1px}& thead th{border-top-width:1px}'+
  '& td.abs{color:#b4432f;font-weight:700}'},

 {id:'notebook',name:'Тетрадь',hint:'Поля и клетка',font:'Neucha&family=PT+Sans:wght@400;700',faces:['Neucha','PT Sans'],accent:'#23419a',cols:[12,20],css:
  '&{font-family:"PT Sans",Arial,sans-serif;color:#1b2a52}'+
  '& .redline{position:absolute;top:0;bottom:0;left:30px;width:2px;background:#e26a6a}'+
  '& .mast{font-family:Neucha,cursive;font-size:calc(16px * var(--fs));border-bottom:1px solid #9bb8e0;padding-bottom:4px;margin-bottom:14px}'+
  '& h1{font-family:Neucha,cursive;font-weight:400;font-size:calc(30px * var(--fs));color:var(--accent);margin:0 0 4px}'+
  '& h3{font-family:Neucha,cursive;font-weight:400;font-size:calc(20px * var(--fs));color:var(--accent);margin:18px 0 6px}'+
  '& th,& td{border:0 solid #9bb8e0;border-width:0 1px 1px 0}& tr>*:first-child{border-left-width:1px}& thead th{border-top-width:1px}& th{background:#eaf1fc}'+
  '& td.abs{color:#cc3b3b;font-weight:700}'},

 {id:'compact',name:'Компактный',hint:'Ч/б, экономит бумагу',font:'PT+Sans+Narrow:wght@400;700',faces:['PT Sans Narrow'],accent:'#000000',cols:[16,26],css:
  '&{font-family:"PT Sans Narrow","Arial Narrow",Arial,sans-serif;color:#000}'+
  '& .mast{border-bottom:1px solid #000;padding-bottom:3px;margin-bottom:8px;font-size:calc(11px * var(--fs))}'+
  '& h1{font-size:calc(17px * var(--fs));margin:0 0 2px;color:var(--accent)}& h3{font-size:calc(13px * var(--fs));margin:10px 0 3px;color:var(--accent)}'+
  '& p{margin:3px 0}'+
  '& th,& td{border:0 solid #888;border-width:0 1px 1px 0}& tr>*:first-child{border-left-width:1px}& thead th{border-top-width:1px}& th,& td{padding-top:2px;padding-bottom:2px;font-size:calc(11px * var(--fs))}& th{background:#e6e6e6}'+
  '& tbody tr:nth-child(even){background:#f4f4f4}'}
];
