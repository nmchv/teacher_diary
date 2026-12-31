/* ===================== ТАБЛИЦЫ: импорт учеников и выгрузка =====================
   Читаем .xlsx и .csv, пишем .xlsx. Без библиотек: .xlsx — это zip с XML. */

/* ---------- чтение ---------- */
async function unzipEntries(buf){
 const v=new DataView(buf),u=new Uint8Array(buf),text=new TextDecoder();
 let end=u.length-22;
 while(end>=0&&v.getUint32(end,true)!==0x06054b50)end--;
 if(end<0)throw new Error('not zip');
 let p=v.getUint32(end+16,true);
 const files=new Map();
 for(let i=0,n=v.getUint16(end+10,true);i<n;i++){
  const method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nameLen=v.getUint16(p+28,true),local=v.getUint32(p+42,true);
  const name=text.decode(u.subarray(p+46,p+46+nameLen));
  files.set(name,{method,size,start:local+30+v.getUint16(local+26,true)+v.getUint16(local+28,true)});
  p+=46+nameLen+v.getUint16(p+30,true)+v.getUint16(p+32,true);
 }
 return async name=>{
  const f=files.get(name);if(!f)return null;
  if(f.size>20*1024*1024)throw new Error('too big');
  const data=u.subarray(f.start,f.start+f.size);
  if(!f.method)return text.decode(data);
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
 };
}
async function readXlsx(buf){
 const read=await unzipEntries(buf);
 const xml=s=>new DOMParser().parseFromString(s,'application/xml');
 const all=(node,tag)=>[...node.getElementsByTagNameNS('*',tag)];
 /* первый лист по порядку книги, а не по имени файла */
 let path='xl/worksheets/sheet1.xml';
 const book=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 if(book&&rels){
  const first=all(xml(book),'sheet')[0],id=first&&(first.getAttribute('r:id')||first.getAttribute('id'));
  const rel=all(xml(rels),'Relationship').find(r=>r.getAttribute('Id')===id);
  if(rel){const t=rel.getAttribute('Target');path=t.startsWith('/')?t.slice(1):'xl/'+t}
 }
 const sheet=await read(path);if(sheet===null)throw new Error('no sheet');
 const sst=await read('xl/sharedStrings.xml');
 /* подсказки произношения (rPh) в текст ячейки не входят */
 const cellText=node=>all(node,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
 const shared=sst?all(xml(sst),'si').map(cellText):[];
 return all(xml(sheet),'row').map(row=>{
  const out=[];
  all(row,'c').forEach((c,i)=>{
   const letters=(c.getAttribute('r')||'').replace(/\d/g,'');
   const col=letters?[...letters].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1:i;
   if(col>200)return;
   const type=c.getAttribute('t'),val=all(c,'v')[0];
   out[col]=type==='s'?shared[+(val&&val.textContent)]||'':type==='inlineStr'?cellText(c):val?val.textContent:'';
  });
  return Array.from(out,x=>x||'');
 });
}
function readCsv(buf){
 let s;
 try{s=new TextDecoder('utf-8',{fatal:true}).decode(buf)}
 catch(err){s=new TextDecoder('windows-1251').decode(buf)} /* так сохраняет русский Excel */
 s=s.replace(/^\uFEFF/,'');
 const head=s.split('\n')[0];
 const sep=[';','\t',','].map(c=>[c,head.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(quoted){
   if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c;
  }else if(c==='"'&&!cell)quoted=true;
  else if(c===sep){row.push(cell);cell=''}
  else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
  else if(c!=='\r')cell+=c;
 }
 if(cell||row.length){row.push(cell);rows.push(row)}
 return rows;
}

/* ---------- разбор списка учеников ---------- */
const tableNorm=s=>String(s||'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
function tableDate(v){
 v=String(v||'').trim();if(!v)return '';
 let y,m,d,r;
 if((r=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))[,y,m,d]=r;
 else if((r=v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)))[,d,m,y]=r;
 else if(/^\d{5}(\.\d+)?$/.test(v)){const x=new Date(Date.UTC(1899,11,30)+Math.floor(+v)*864e5);y=x.getUTCFullYear();m=x.getUTCMonth()+1;d=x.getUTCDate()}
 else return null;
 const x=new Date(Date.UTC(+y,m-1,+d));
 if(x.getUTCMonth()!==m-1||x.getUTCDate()!==+d)return null;
 return x.toISOString().slice(0,10);
}
/* Строки таблицы -> записи. Без заголовка первый столбец считается ФИО. */
function parseStudentRows(rows){
 rows=rows.filter(r=>r.some(c=>String(c).trim()));
 if(!rows.length)return {list:[],unknown:[],badDates:0,skipped:0};
 const names={'фамилия':'lastName','имя':'firstName','отчество':'middleName','фио':'fio','ученик':'fio','фамилия имя отчество':'fio','фамилия имя':'fio',
  'класс':'classes','классы':'classes','дата рождения':'birthDate','телефон':'phone','телефон ученика':'phone','родитель':'parentName','телефон родителя':'parentPhone','тел. родителя':'parentPhone'};
 const fields=D.settings.fields.student;
 let cols=rows[0].map(h=>{
  const n=tableNorm(h),f=fields.find(x=>tableNorm(x.label)===n&&x.type!=='colleagueLink');
  return names[n]||(f?'field:'+f.key:null);
 });
 let unknown=[];
 if(cols.includes('fio')||cols.includes('lastName')){
  unknown=rows[0].filter((h,i)=>!cols[i]&&String(h).trim());
  rows=rows.slice(1);
 }else cols=['fio'];
 const list=[];let badDates=0,skipped=0;
 rows.forEach(r=>{
  const get={};cols.forEach((c,i)=>{if(c&&String(r[i]||'').trim())get[c]=String(r[i]).trim()});
  const fio=get.fio?parseFio(get.fio):{};
  const x={lastName:get.lastName||fio.lastName||'',firstName:get.firstName||fio.firstName||'',middleName:get.middleName||fio.middleName||'',
   classes:(get.classes||'').split(/[,;]/).map(s=>s.trim()).filter(Boolean),phone:get.phone||'',parentName:get.parentName||'',parentPhone:get.parentPhone||'',fields:{}};
  if(!x.lastName||!x.firstName){skipped++;return}
  cols.forEach(c=>{
   if(!c||!get[c]||!(c==='birthDate'||c.startsWith('field:')))return;
   const key=c==='birthDate'?c:c.slice(6),def=fields.find(f=>f.key===key);
   if(key==='birthDate'||def&&def.type==='date'){const d=tableDate(get[c]);if(d===null)badDates++;else x.fields[key]=d}
   else if(def&&def.type==='boolean')x.fields[key]=/^(да|1|true|\+)$/i.test(get[c]);
   else x.fields[key]=get[c];
  });
  list.push(x);
 });
 return {list,unknown,badDates,skipped};
}
/* Считает, что изменится; с apply=true — меняет. Совпадающих по ФИО не дублирует и не затирает. */
function importStudents(list,defaultClassIds,apply){
 const tutor=!!S.tutorMode;
 const students=apply?D.students:D.students.map(s=>Object.assign({},s,{classIds:[...(s.classIds||[])]}));
 const classes=apply?D.classes:D.classes.slice();
 const classKey=s=>tableNorm(s).replace(/[\s«»"-]/g,'');
 const fio=s=>tableNorm([s.lastName,s.firstName,s.middleName].join(' '));
 const report={added:0,updated:0,same:0,newClasses:[]};
 list.forEach(x=>{
  const ids=tutor?[]:x.classes.map(name=>{
   let c=classes.find(c=>classKey(c.name)===classKey(name));
   if(!c){
    const parsed=parseClassName(name),club=parsed.number===null;
    c={id:uid(),type:club?'club':'class',name:club?name:parsed.number+parsed.letter.toUpperCase(),gradeNumber:parsed.number,
     gradeLetter:club?'':parsed.letter.toUpperCase(),parentClubId:null,subject:'',academicYear:D.settings.academicYear,customFields:{}};
    classes.push(c);report.newClasses.push(c.name);
   }
   return c.id;
  });
  if(!tutor&&!ids.length)ids.push(...defaultClassIds);
  /* полные тёзки в разных классах — разные люди */
  const found=students.find(s=>!!s.tutor===tutor&&fio(s)===fio(x)&&(tutor||!ids.length||!(s.classIds||[]).length||ids.some(id=>s.classIds.includes(id)))
   &&!(x.fields.birthDate&&s.customFields&&s.customFields.birthDate&&s.customFields.birthDate!==x.fields.birthDate));
  if(found){
   let changed=false;
   ids.forEach(id=>{if(!found.classIds.includes(id)){found.classIds.push(id);changed=true}});
   const fill=(obj,key,val)=>{if(val!==''&&val!==undefined&&!obj[key]){if(apply)obj[key]=val;changed=true}};
   Object.keys(x.fields).forEach(k=>fill(found.customFields||{},k,x.fields[k]));
   if(tutor){const info=found.tutorInfo||(apply?(found.tutorInfo={}):{});['phone','parentName','parentPhone'].forEach(k=>fill(info,k,x[k]))}
   report[changed?'updated':'same']++;
   return;
  }
  const s={id:uid(),lastName:x.lastName,firstName:x.firstName,middleName:x.middleName,classIds:[...new Set(ids)],status:'active',customFields:Object.assign({},x.fields)};
  if(tutor){s.tutor=true;s.tutorInfo={phone:x.phone,parentName:x.parentName,parentPhone:x.parentPhone}}
  students.push(s);report.added++;
 });
 report.newClasses=[...new Set(report.newClasses)];
 return report;
}

let _importList=null;
function openStudentImport(){
 _importList=null;
 setModalHtml('Импорт учеников из таблицы',
  '<div class="notice">Файл .xlsx или .csv. В первой строке — заголовки: «ФИО» (или «Фамилия», «Имя», «Отчество»), '+
  (S.tutorMode?'«Дата рождения», «Телефон», «Родитель», «Телефон родителя»':'«Класс», «Дата рождения»')+'. Без заголовков первый столбец считается ФИО.</div>'+
  (S.tutorMode?'':'<label>Класс для строк, где он не указан</label>'+classCheckboxes([]).replace(/class="s-classcheck"/g,'class="import-classcheck" onchange="previewStudentImport()"'))+
  '<label>Файл</label><input id="import-file" type="file" accept=".xlsx,.csv,.txt" onchange="readStudentImport(this)">'+
  '<div id="import-preview" class="small" style="margin-top:10px" role="status"></div>'+
  '<div class="toolbar" style="margin-top:12px"><button class="primary" id="import-go" onclick="doStudentImport()" disabled>Добавить</button>'+
  '<button onclick="downloadImportTemplate()">Скачать образец</button><button onclick="closeModal()">Отмена</button></div>');
}
const importClassIds=()=>[...document.querySelectorAll('.import-classcheck')].filter(x=>x.checked).map(x=>x.value);
async function readStudentImport(input){
 const file=input.files[0],box=document.getElementById('import-preview');
 _importList=null;document.getElementById('import-go').disabled=true;
 if(!file)return;
 try{
  if(file.size>5*1024*1024)throw new Error('too big');
  const buf=await file.arrayBuffer();
  _importList=parseStudentRows(/\.xlsx$/i.test(file.name)?await readXlsx(buf):readCsv(buf));
 }catch(err){console.warn(err);box.textContent='Не удалось прочитать файл. Подойдёт .xlsx или .csv размером до 5 МБ.';return}
 previewStudentImport();
}
function previewStudentImport(){
 if(!_importList)return;
 const p=_importList,box=document.getElementById('import-preview'),r=importStudents(p.list,importClassIds(),false);
 const lines=['Новых учеников: '+r.added+(r.updated?', дополним существующих: '+r.updated:'')+(r.same?', уже есть: '+r.same:'')];
 if(r.newClasses.length)lines.push('Будут созданы классы: '+r.newClasses.join(', '));
 if(p.skipped)lines.push('Пропущено строк без фамилии или имени: '+p.skipped);
 if(p.badDates)lines.push('Не распознано дат (останутся пустыми): '+p.badDates);
 if(p.unknown.length)lines.push('Неизвестные столбцы не переносятся: '+p.unknown.join(', '));
 if(p.list.length)lines.push('Первые строки: '+p.list.slice(0,3).map(studentFioPlain).join('; '));
 box.innerHTML=lines.map(l=>'<div>'+e(l)+'</div>').join('');
 document.getElementById('import-go').disabled=!(r.added+r.updated);
}
function doStudentImport(){
 if(!_importList)return;
 const r=importStudents(_importList.list,importClassIds(),true);
 _importList=null;
 save();closeModal();goto('students');
 uiAlert('Добавлено: '+r.added+(r.updated?', дополнено: '+r.updated:'')+'.');
}

/* ---------- запись .xlsx ---------- */
const CRC_TABLE=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc32(u){let c=-1;for(let i=0;i<u.length;i++)c=CRC_TABLE[(c^u[i])&255]^(c>>>8);return (c^-1)>>>0}
function zipStore(files){
 const enc=new TextEncoder(),parts=[],dir=[];let offset=0,dirSize=0;
 const head=(len,fill)=>{const b=new Uint8Array(len),v=new DataView(b.buffer);fill((o,x)=>v.setUint16(o,x,true),(o,x)=>v.setUint32(o,x,true));return b};
 files.forEach(([name,text])=>{
  const n=enc.encode(name),data=enc.encode(text),crc=crc32(data);
  const local=head(30,(s,l)=>{l(0,0x04034b50);s(4,20);s(6,0x800);s(12,33);l(14,crc);l(18,data.length);l(22,data.length);s(26,n.length)});
  const central=head(46,(s,l)=>{l(0,0x02014b50);s(4,20);s(6,20);s(8,0x800);s(14,33);l(16,crc);l(20,data.length);l(24,data.length);s(28,n.length);l(42,offset)});
  parts.push(local,n,data);dir.push(central,n);
  offset+=30+n.length+data.length;dirSize+=46+n.length;
 });
 const end=head(22,(s,l)=>{l(0,0x06054b50);s(8,files.length);s(10,files.length);l(12,dirSize);l(16,offset)});
 return new Blob([...parts,...dir,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
/* sheets: [{name, rows:[[…]]}], первая строка — заголовки. Всё пишется значениями, формулы не выполняются. */
function xlsxBlob(sheets){
 const esc=s=>e(String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'')).replace(/&#39;/g,"'");
 const col=i=>(i>=26?col(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26);
 const used=new Set();
 sheets=sheets.map(s=>{
  const base=(String(s.name).replace(/[\[\]:*?\/\\']/g,' ').trim()||'Лист').slice(0,28);
  let name=base,i=2;while(used.has(name.toLowerCase()))name=base+' '+i++;
  used.add(name.toLowerCase());return {name,rows:s.rows};
 });
 const X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',
  T='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const sheetXml=rows=>{
  const width=rows.reduce((a,r)=>Math.max(a,r.length),1);
  const widths=Array.from({length:width},(_,i)=>Math.min(45,Math.max(8,...rows.slice(0,200).map(r=>String(r[i]??'').length+2))));
  return X+'<worksheet xmlns="'+M+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+
   widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+
   rows.map((r,y)=>'<row r="'+(y+1)+'">'+r.map((v,x)=>{
    if(v===''||v===null||v===undefined)return '';
    const at=' r="'+col(x)+(y+1)+'"'+(y?'':' s="1"');
    return typeof v==='number'&&isFinite(v)?'<c'+at+'><v>'+v+'</v></c>':'<c'+at+' t="inlineStr"><is><t xml:space="preserve">'+esc(String(v).slice(0,32767))+'</t></is></c>';
   }).join('')+'</row>').join('')+'</sheetData></worksheet>';
 };
 return zipStore([
  ['[Content_Types].xml',X+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+T+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+T+'styles+xml"/>'+
   sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="'+T+'worksheet+xml"/>').join('')+'</Types>'],
  ['_rels/.rels',X+'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml',X+'<workbook xmlns="'+M+'" xmlns:r="'+R+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+esc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels',X+'<Relationships xmlns="'+P+'">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+
   '<Relationship Id="rId'+(sheets.length+1)+'" Type="'+R+'/styles" Target="styles.xml"/></Relationships>'],
  ['xl/styles.xml',X+'<styleSheet xmlns="'+M+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
  ...sheets.map((s,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',sheetXml(s.rows)])
 ]);
}
function saveXlsx(name,sheets){
 const url=URL.createObjectURL(xlsxBlob(sheets)),a=document.createElement('a');
 a.href=url;a.download=name+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadImportTemplate(){
 const head=S.tutorMode?['Фамилия','Имя','Отчество','Дата рождения','Телефон','Родитель','Телефон родителя']:['Фамилия','Имя','Отчество','Класс','Дата рождения'];
 saveXlsx('Образец списка учеников',[{name:'Ученики',rows:[head]}]);
}

/* ---------- что выгружаем ---------- */
/* Поля с оформлением хранятся как HTML — в таблицу идёт только текст. */
function tableCell(f,v){
 if(v===undefined||v===null||v==='')return '';
 if(f.type==='date')return fmtDate(v);
 if(f.type==='boolean')return v?'Да':'';
 if(f.type==='colleagueLink'){const c=D.colleagues.find(x=>x.id===v);return c?studentFioPlain(c):''}
 if(isRich(v))return new DOMParser().parseFromString(String(v).replace(/<(br|\/p|\/div|\/li)[^>]*>/gi,'$&\n'),'text/html').body.textContent.trim();
 return String(v);
}
function gradeCell(g){const t=g?gradeText(g):'';return /^\d+$/.test(t)?+t:t}
function studentSheets(){
 const tutor=!!S.tutorMode,list=sortStudentsList(modeStudents(),'fio');
 const fields=D.settings.fields.student.filter(f=>f.visible);
 const info=s=>s.tutorInfo||{};
 const extra=tutor?['Предмет','Уровень','Цель','Телефон','Родитель','Телефон родителя','Стоимость урока','Баланс']:['Класс'];
 const rows=[['Фамилия','Имя','Отчество',...extra,...fields.map(f=>f.label),'Статус']];
 list.forEach(s=>{
  const mid=tutor?[info(s).subject||'',info(s).level||'',info(s).goal||'',info(s).phone||'',info(s).parentName||'',info(s).parentPhone||'',+info(s).price||0,Math.round(tutorBalance(s.id))]
   :[studentClassObjs(s).map(c=>c.name).join(', ')];
  rows.push([s.lastName,s.firstName,s.middleName||'',...mid,...fields.map(f=>tableCell(f,(s.customFields||{})[f.key])),s.status==='archived'?'Архив':'']);
 });
 return {name:'Ученики',rows};
}
function exportTables(){
 const sheets=[studentSheets()],today=toISO(appNow());
 const byDate=(a,b)=>(a.date+(a.startTime||'')).localeCompare(b.date+(b.startTime||''));
 if(S.tutorMode){
  const name=id=>{const s=P(id);return s?studentFioPlain(s):''};
  sheets.push({name:'Уроки',rows:[['Дата','Начало','Ученик','Тема','Оценка','Присутствие','Стоимость','Отменён']].concat(
   activeLessons().sort(byDate).map(l=>[fmtDate(l.date),l.startTime||'',name(l.classId),l.topic||'',gradeCell((l.grades||{})[l.classId]),(l.attendance||{})[l.classId]==='н'?'н':'',lessonPrice(l),l.cancelled?'Да':'']))});
  sheets.push({name:'Оплаты',rows:[['Дата','Ученик','Сумма','Способ','Комментарий']].concat(
   tutorPayments().slice().sort((a,b)=>a.date.localeCompare(b.date)).map(p=>[fmtDate(p.date),name(p.studentId),+p.amount||0,p.method||'',p.note||'']))});
 }else{
  sortedClasses(D.classes).forEach(c=>{
   const lessons=activeLessons().filter(l=>l.classId===c.id&&!l.cancelled&&l.date<=today).sort(byDate);
   const pupils=peopleInPeriod(c.id,lessons).filter(s=>classIdsEver(s).includes(c.id));
   if(!lessons.length||!pupils.length)return;
   const rows=[['Ученик',...lessons.map(l=>fmtDate(l.date)),'Средняя','Пропусков']];
   pupils.forEach(s=>{
    const nums=[];let missed=0;
    const cells=lessons.map(l=>{
     const g=inPeriod(l,l.grades)[s.id],n=g?gradeNumericValue(g.value):null,away=inPeriod(l,l.attendance)[s.id]==='н',val=gradeCell(g);
     if(n!==null)nums.push(n);if(away)missed++;
     return away?(val===''?'н':'н, '+val):val;
    });
    rows.push([studentFioPlain(s),...cells,nums.length?round2(avg(nums)):'',missed]);
   });
   sheets.push({name:c.name+(c.subject?' '+c.subject:''),rows});
  });
 }
 saveXlsx((S.tutorMode?'Дневник репетитора ':'Дневник учителя ')+today,sheets);
}
