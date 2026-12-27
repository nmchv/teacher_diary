/* ===================== РЕДАКТОР ПЕЧАТИ ===================== */
/* Листы A4 строятся в iframe: что видно в предпросмотре, то и уходит в PDF и на принтер. */
const PRINT_PREFS_KEY='teacher-diary-print-prefs';
const PRINT_DEFAULTS={tpl:'modern',orient:'auto',scale:100,margin:'normal',density:'normal',colors:{},head:true,num:true,abs:true,sign:true,date:true,pages:true};
const PRINT_MARGINS={narrow:30,normal:45,wide:72};
const PRINT_PADS={compact:2,normal:5,airy:9};
const PRINT_COLORS=['#2448c8','#0f766e','#2f7d32','#a4552f','#b42345','#6d3fc0','#334155','#000000'];
/* размеры листа A4 в px (96 dpi), на пиксель меньше — чтобы принтер не добавлял пустую страницу */
const PRINT_PAGE={w:793,h:1121};
let PE=null;

function printPrefs(){
 let p={};
 try{p=JSON.parse(localStorage.getItem(PRINT_PREFS_KEY))||{}}catch(err){}
 let r=Object.assign({},PRINT_DEFAULTS,p);
 r.colors=Object.assign({},p.colors);
 if(!PRINT_TEMPLATES.some(t=>t.id===r.tpl))r.tpl=PRINT_DEFAULTS.tpl;
 if(!PRINT_MARGINS[r.margin])r.margin='normal';
 if(!PRINT_PADS[r.density])r.density='normal';
 return r;
}
function savePrintPrefs(p){try{localStorage.setItem(PRINT_PREFS_KEY,JSON.stringify(p))}catch(err){}}
function printTemplate(id){return PRINT_TEMPLATES.find(t=>t.id===id)||PRINT_TEMPLATES[0]}

const PRINT_BASE_CSS=
 '*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
 'html,body{margin:0;padding:0;background:transparent;overflow:hidden}'+
 '#pages{display:flex;flex-direction:column;align-items:center;gap:22px;padding:2px 0}'+
 '.page{position:relative;display:flex;flex-direction:column;flex:0 0 auto;background:#fff;box-shadow:0 6px 28px rgba(0,0,0,.28);font-size:calc(12.5px * var(--fs));line-height:1.4;overflow:hidden}'+
 '.page.tall{overflow:visible;box-decoration-break:clone;-webkit-box-decoration-break:clone}'+
 '.pg-body{flex:1;min-height:0;display:flow-root}'+
 '.page.tall .pg-body{flex:0 0 auto}'+
 '.pg-foot{display:flex;justify-content:space-between;gap:12px;flex:0 0 18px;align-items:flex-end;font-size:calc(10px * var(--fs));opacity:.6}'+
 '.page .mast{display:flex;justify-content:space-between;gap:4px 16px;flex-wrap:wrap}'+
 '.page .mast-meta{font-size:calc(12px * var(--fs))}'+
 '.page h1{line-height:1.25}.page h3{line-height:1.3}.page p{margin:8px 0}'+
 '.page .note,.page .val{white-space:pre-wrap}'+
 '.page .ln{margin:0;min-height:1.4em}.page .ln.first{margin-top:8px}'+
 '.page table{width:100%;border-collapse:separate;border-spacing:0;margin-top:6px}'+
 '.page th,.page td{padding:var(--pad) 7px;text-align:left;vertical-align:top;font-size:calc(12px * var(--fs));overflow-wrap:anywhere}'+
 '.page td.num{width:1%;white-space:nowrap;text-align:right;color:#777}'+
 '.page table.matrix th+th+th,.page table.matrix td+td+td{text-align:center;padding-left:2px;padding-right:2px;overflow-wrap:normal}'+
 '.page table.matrix.nonum th+th,.page table.matrix.nonum td+td{text-align:center;padding-left:2px;padding-right:2px}'+
 '.page table.matrix:not(.nonum) td:nth-child(2){white-space:nowrap}'+
 '.page svg{display:block;max-width:100%;height:auto}.page img{max-width:100%}'+
 '.page .muted{opacity:.65}.page .part{margin:10px 0 0;font-size:calc(11px * var(--fs))}'+
 '.page .sign{margin-top:28px;display:flex;gap:10px;align-items:flex-end}'+
 '.page .sign i{flex:0 0 55mm;border-bottom:1px solid currentColor}'+
 '@media print{'+
  '#pages{display:block;padding:0;zoom:1}'+
  'html,body{overflow:visible}'+
  '.page{box-shadow:none;margin:0;break-after:page}'+
  '.page:last-child{break-after:auto}'+
  '.page.tall{height:auto!important}.page tr{break-inside:avoid}'+
 '}';

/* ---------- сборка документа ---------- */
function printEnhance(doc,root,o){
 root.querySelectorAll('table').forEach(t=>{
  if(!t.rows.length||t.tHead)return;
  let head=t.createTHead();head.appendChild(t.rows[0]);
  if(head.rows[0].cells[0].textContent.trim()==='Ученик'){
   if(o.num)Array.from(t.rows).forEach((tr,i)=>{
    if(tr.cells.length<2)return;
    let c=doc.createElement(i?'td':'th');
    c.className='num';c.textContent=i?i:'№';
    tr.prepend(c);
   });
   else t.classList.add('nonum');
  }
  if(o.abs)t.querySelectorAll('td').forEach(td=>{if(td.textContent.trim()==='Н')td.classList.add('abs')});
 });
}
/* Широкую ведомость режем по датам: колонки № и «Ученик» повторяются в каждой части */
function printSplitMatrix(doc,table,per){
 let keep=table.classList.contains('nonum')?1:2;
 let total=table.rows[0].cells.length-keep;
 if(total<=per)return;
 for(let from=0;from<total;from+=per){
  let part=table.cloneNode(true);
  Array.from(part.rows).forEach(tr=>{
   for(let i=tr.cells.length-1;i>=keep;i--)if(i-keep<from||i-keep>=from+per)tr.deleteCell(i);
  });
  let cap=doc.createElement('p');cap.className='part muted';
  cap.textContent='Даты '+(from+1)+'–'+Math.min(from+per,total)+' из '+total;
  table.before(cap,part);
 }
 table.remove();
}
const PRINT_BLOCKS=/^(div|p|ul|ol|table|h[1-6]|svg|blockquote|pre|hr)$/i;
/* Разбираем контейнер на блоки; свободный текст между ними тоже сохраняем */
function printSplitNodes(doc,root){
 let out=[],loose=null;
 let flush=()=>{if(loose&&loose.textContent.trim())out.push(...printSplitText(doc,loose));loose=null};
 Array.from(root.childNodes).forEach(n=>{
  if(n.nodeType===1&&PRINT_BLOCKS.test(n.tagName)){flush();out.push(...printSplitText(doc,n));return}
  if(n.nodeType===8)return;
  if(!loose){loose=doc.createElement('div');loose.className='ln'}
  loose.appendChild(n);
 });
 flush();
 return out;
}
/* Длинные тексты (план урока, домашнее задание) режем на строки и пункты списка,
   чтобы они переносились на следующий лист, а не тянули один лист вниз */
function printSplitText(doc,el){
 if(el.matches('ul,ol')){
  let start=+el.getAttribute('start')||1;
  return Array.from(el.childNodes).filter(x=>x.nodeType===1||x.textContent.trim()).map((li,i)=>{let l=el.cloneNode(false);if(el.tagName==='OL')l.setAttribute('start',start+i);l.className='ln';l.appendChild(li);return l});
 }
 if(!el.matches('p,div')||el.matches('.note,.sign,.mast,.muted'))return[el];
 if(Array.from(el.children).some(x=>PRINT_BLOCKS.test(x.tagName)))return printSplitNodes(doc,el);
 if(el.classList.contains('val')){
  let walk=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT),texts=[],n;
  while((n=walk.nextNode()))texts.push(n);
  texts.forEach(t=>{
   if(!t.data.includes('\n'))return;
   let parts=[];t.data.split('\n').forEach((x,i)=>{if(i)parts.push(doc.createElement('br'));parts.push(doc.createTextNode(x))});
   t.replaceWith(...parts);
  });
 }
 if(!el.querySelector(':scope>br'))return[el];
 let lines=[],line=null;
 let next=()=>{line=el.cloneNode(false);line.classList.add('ln');lines.push(line)};
 next();
 Array.from(el.childNodes).forEach(n=>{if(n.nodeName==='BR')next();else line.appendChild(n)});
 while(lines.length>1&&!lines[lines.length-1].textContent.trim())lines.pop();
 lines[0].classList.add('first');
 return lines;
}
function printIsHeading(el){return el&&(/^H[1-3]$/.test(el.tagName)||el.classList.contains('part'))}
/* Раскладываем блоки по листам; таблицы переносятся построчно с повтором заголовка */
function printPaginate(blocks,newPage){
 let page=newPage();
 let fits=()=>page.body.scrollHeight<=page.body.clientHeight+1;
 /* заголовок не оставляем внизу листа в одиночестве */
 let turn=()=>{
  let carry=[],b=page.body;
  while(printIsHeading(b.lastElementChild)){carry.unshift(b.lastElementChild);b.lastElementChild.remove()}
  if(!b.children.length){carry.forEach(x=>b.appendChild(x));if(carry.length)return;return}
  page=newPage();carry.forEach(x=>page.body.appendChild(x));
 };
 let onlyHeadings=self=>Array.from(page.body.children).every(x=>x===self||printIsHeading(x)||x.classList.contains('mast'));
 let tall=()=>{if(!fits()){page.el.classList.add('tall');page.el.style.minHeight=page.el.style.height;page.el.style.height='auto';page=newPage()}};
 blocks.forEach(block=>{
  page.body.appendChild(block);
  if(fits())return;
  block.remove();
  if(block.tagName==='TABLE'&&block.tBodies[0]&&block.tBodies[0].rows.length){
   let rows=Array.from(block.tBodies[0].rows);
   let shell=()=>{let t=block.cloneNode(false);if(block.tHead)t.appendChild(block.tHead.cloneNode(true));t.appendChild(t.ownerDocument.createElement('tbody'));page.body.appendChild(t);return t};
   let t=shell();
   rows.forEach(row=>{
    t.tBodies[0].appendChild(row);
    if(fits())return;
    /* строка выше целого листа: такой лист растягиваем, дальше идём с нового */
    if(t.tBodies[0].rows.length===1&&onlyHeadings(t)){tall();t=shell();return}
    row.remove();
    if(!t.tBodies[0].rows.length)t.remove();
    turn();t=shell();t.tBodies[0].appendChild(row);
    if(!fits()&&onlyHeadings(t)){tall();t=shell()}
   });
   if(!t.tBodies[0].rows.length)t.remove();else tall();
   return;
  }
  if(!onlyHeadings())turn();
  page.body.appendChild(block);
  tall();
 });
 /* пустой лист в конце не нужен */
 let pages=page.el.parentNode.children;
 if(pages.length>1&&!page.body.children.length)page.el.remove();
}
function printBuild(){
 let st=PE,o=st.opts,doc=st.doc,t=printTemplate(o.tpl);
 let src=doc.createElement('div');src.innerHTML=st.body;
 let h1=src.querySelector('h1');
 if(h1){
  h1.textContent=st.title;
  if(st.note.trim()){
   let n=doc.createElement('p');n.className='note';n.textContent=st.note.trim();
   let after=h1.nextElementSibling&&h1.nextElementSibling.classList.contains('muted')?h1.nextElementSibling:h1;
   after.after(n);
  }
  if(!st.title.trim())h1.remove();
 }
 printEnhance(doc,src,o);
 let widest=Math.max(0,...Array.from(src.querySelectorAll('table'),x=>x.rows.length?x.rows[0].cells.length:0));
 let land=o.orient==='landscape'||(o.orient==='auto'&&widest>8);
 let w=land?PRINT_PAGE.h:PRINT_PAGE.w,h=land?PRINT_PAGE.w:PRINT_PAGE.h;
 let m=PRINT_MARGINS[o.margin],left=m+(t.id==='notebook'?18:0),fs=o.scale/100;
 let per=Math.max(4,Math.floor(t.cols[land?1:0]*(w-left-m)/(w-90)/fs));
 src.querySelectorAll('table.matrix').forEach(x=>printSplitMatrix(doc,x,per));

 let today=fmtDate(toISO(appNow()));
 let org=(D.settings.schoolName||'').trim(),teacher=st.teacher.trim();
 let blocks=printSplitNodes(doc,src);
 let make=html=>{let d=doc.createElement('div');d.innerHTML=html;return d.firstElementChild};
 if(o.head)blocks.unshift(make('<div class="mast"><span class="mast-org">'+e(org||'Дневник учителя')+'</span><span class="mast-meta">'+(teacher?e(teacher)+' · ':'')+today+'</span></div>'));
 if(o.sign)blocks.push(make('<div class="sign"><span>Учитель</span><i></i><span>'+e(teacher)+'</span></div>'));

 let pages=doc.getElementById('pages');pages.innerHTML='';
 pages.style.setProperty('--fs',fs);
 pages.style.setProperty('--pad',PRINT_PADS[o.density]+'px');
 pages.style.setProperty('--accent',o.colors[t.id]||t.accent);
 printPaginate(blocks,()=>{
  let el=doc.createElement('div');el.className='page t-'+t.id;
  el.style.cssText='width:'+w+'px;height:'+h+'px;padding:'+m+'px '+m+'px '+Math.max(14,m-18)+'px '+left+'px';
  el.innerHTML=(t.id==='notebook'?'<span class="redline"></span>':'')+'<div class="pg-body"></div><div class="pg-foot"><span></span><span></span></div>';
  pages.appendChild(el);
  return {el,body:el.querySelector('.pg-body')};
 });
 let all=pages.querySelectorAll('.page');
 all.forEach((p,i)=>{
  let f=p.querySelector('.pg-foot').children;
  f[0].textContent=o.date?'Дата составления: '+today:'';
  f[1].textContent=o.pages&&all.length>1?(i+1)+' / '+all.length:'';
 });
 st.land=land;st.pageW=w;st.count=all.length;
 doc.getElementById('pagestyle').textContent='@page{size:A4 '+(land?'landscape':'portrait')+';margin:0}';
 st.el.querySelector('.pe-count').textContent=reportsPlural(all.length,'лист','листа','листов')+' · A4 '+(land?'альбомный':'книжный');
 printFit();
}
/* Масштаб предпросмотра задаётся снаружи, на сам документ он не влияет */
function printFit(){
 if(!PE||!PE.pageW)return;
 let box=PE.el.querySelector('.pe-scroll'),holder=PE.el.querySelector('.pe-holder'),f=PE.frame;
 let w=PE.pageW+60;
 f.style.width=w+'px';
 let k=PE.zoom||Math.min(1.15,Math.max(.2,box.clientWidth/w));
 let h=PE.doc.getElementById('pages').scrollHeight+8;
 f.style.height=h+'px';f.style.transform='scale('+k+')';
 holder.style.width=w*k+'px';holder.style.height=h*k+'px';
 PE.k=k;
 PE.el.querySelector('.pe-zoomval').textContent=Math.round(k*100)+'%';
}
function printZoom(step){
 if(!PE)return;
 PE.zoom=step?Math.min(2,Math.max(.25,(PE.k||1)+step)):0;
 printFit();
}
/* Перед разбивкой на листы дожидаемся шрифтов — от них зависит высота строк */
async function printRefresh(){
 let st=PE;if(!st)return;
 let seq=++st.seq,t=printTemplate(st.opts.tpl);
 let wait=ms=>new Promise(r=>setTimeout(r,ms));
 await Promise.race([st.fontsCss,wait(2500)]);
 if(st.doc.fonts){
  let loads=[];
  t.faces.forEach(n=>['400','700','800'].forEach(wt=>loads.push(st.doc.fonts.load(wt+' 12px "'+n+'"','Абв123').catch(()=>{}))));
  await Promise.race([Promise.all(loads),wait(2500)]);
 }
 if(PE!==st||seq!==st.seq)return;
 printBuild();
 st.ready=true;
 st.el.querySelectorAll('.pe-act').forEach(b=>b.disabled=false);
}
function printLater(){clearTimeout(PE.timer);PE.timer=setTimeout(printRefresh,250)}

/* ---------- настройки ---------- */
function printSet(key,val){
 if(!PE)return;
 PE.opts[key]=val;savePrintPrefs(PE.opts);printPanelSync();printRefresh();
}
function printSetColor(c){
 if(!PE)return;
 PE.opts.colors[PE.opts.tpl]=c;savePrintPrefs(PE.opts);printPanelSync();printRefresh();
}
function printSetText(key,val){
 if(!PE)return;
 if(key==='school'){D.settings.schoolName=val.trim();save()}else PE[key]=val;
 printLater();
}
function printReset(){
 if(!PE)return;
 PE.opts=Object.assign({},PRINT_DEFAULTS,{colors:{}});savePrintPrefs(PE.opts);PE.zoom=0;printPanelSync();printRefresh();
}
function printThumb(t){
 let c=t.accent,r=(x,y,w,h,f)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"/>';
 let b=r(0,0,60,44,t.id==='warm'?'#fffaf4':'#fff'),line=t.id==='classic'?'#333':t.id==='notebook'?'#9bb8e0':t.id==='warm'?'#ecd5c2':'#d5d9e4';
 if(t.id==='modern')b+='<rect x="5" y="4" width="50" height="9" rx="2.5" fill="'+c+'"/>';
 else if(t.id==='classic')b+=r(17,5,26,2.5,'#222')+r(5,10,50,.8,'#222')+r(5,12,50,.8,'#222');
 else if(t.id==='notebook')b+=r(7,0,1,44,'#e26a6a')+r(11,6,28,3.5,c)+r(11,12,44,.8,line);
 else if(t.id==='warm')b+=r(5,5,30,3.5,c)+r(5,11,50,1,c);
 else b+=r(5,5,24,3,'#000')+r(5,10,50,.8,'#000');
 let x=t.id==='notebook'?11:5,wd=55-x,n=t.id==='compact'?6:4,rh=t.id==='compact'?4:5.6;
 for(let i=0;i<n;i++){
  let y=16+i*rh;
  if(!i)b+=r(x,y,wd,rh,t.id==='warm'?'#fbead9':t.id==='classic'?'#fff':'#e9edf6');
  b+=r(x,y,wd,.6,line)+r(x+2,y+rh/2-.7,13,1.4,'#8a90a0');
 }
 b+=r(x,16+n*rh,wd,.6,line);
 if(t.id==='classic'||t.id==='notebook'||t.id==='warm'||t.id==='compact')[0,18,28,38].concat(wd).forEach(d=>{if(x+d<=55)b+=r(x+d,16,.6,n*rh,line)});
 return '<svg viewBox="0 0 60 44" aria-hidden="true">'+b+'</svg>';
}
function printSeg(key,items){
 return '<div class="pe-seg" role="group">'+items.map(i=>'<button type="button" data-k="'+key+'" data-v="'+i[0]+'" onclick="printSet(\''+key+'\',\''+i[0]+'\')">'+i[1]+'</button>').join('')+'</div>';
}
function printSwitch(key,label){
 return '<label class="pe-switch"><span>'+label+'</span><input type="checkbox" class="switch" data-s="'+key+'" onchange="printSet(\''+key+'\',this.checked)"></label>';
}
function printPanelHtml(){
 return '<div class="pe-group"><h3>Шаблон</h3><div class="pe-tpls">'+
   PRINT_TEMPLATES.map(t=>'<button type="button" class="pe-tpl" data-k="tpl" data-v="'+t.id+'" onclick="printSet(\'tpl\',\''+t.id+'\')">'+printThumb(t)+'<b>'+e(t.name)+'</b><span>'+e(t.hint)+'</span></button>').join('')+
  '</div></div>'+
  '<div class="pe-group"><h3>Цвет</h3><div class="pe-colors">'+
   PRINT_COLORS.map(c=>'<button type="button" class="pe-color" data-c="'+c+'" style="--c:'+c+'" aria-label="Цвет '+c+'" onclick="printSetColor(\''+c+'\')"></button>').join('')+
   '<label class="pe-color pe-pick" title="Свой цвет"><input type="color" oninput="printSetColor(this.value)"></label></div></div>'+
  '<div class="pe-group"><h3>Страница</h3>'+
   '<div class="pe-label">Ориентация</div>'+printSeg('orient',[['auto','Авто'],['portrait','Книжная'],['landscape','Альбомная']])+
   '<div class="pe-label">Поля</div>'+printSeg('margin',[['narrow','Узкие'],['normal','Обычные'],['wide','Широкие']])+
   '<div class="pe-label">Высота строк</div>'+printSeg('density',[['compact','Плотно'],['normal','Обычно'],['airy','Свободно']])+
   '<div class="pe-label">Размер текста: <b class="pe-scaleval"></b></div>'+
   '<input type="range" class="pe-range" min="80" max="130" step="5" oninput="this.previousElementSibling.querySelector(\'b\').textContent=this.value+\'%\';PE.opts.scale=+this.value;savePrintPrefs(PE.opts);printLater()">'+
  '</div>'+
  '<div class="pe-group"><h3>Тексты</h3>'+
   '<label>Заголовок<input type="text" data-t="title" oninput="printSetText(\'title\',this.value)"></label>'+
   '<label>Школа<input type="text" data-t="school" placeholder="МБОУ СОШ № 1" oninput="printSetText(\'school\',this.value)"></label>'+
   '<label>Учитель<input type="text" data-t="teacher" placeholder="Иванова Мария Петровна" oninput="printSetText(\'teacher\',this.value)"></label>'+
   '<label>Примечание под заголовком<textarea data-t="note" rows="2" placeholder="Необязательно" oninput="printSetText(\'note\',this.value)"></textarea></label>'+
  '</div>'+
  '<div class="pe-group"><h3>Показывать</h3>'+
   printSwitch('head','Шапку')+printSwitch('num','Номера по порядку')+printSwitch('abs','Выделять «Н»')+printSwitch('sign','Строку подписи')+printSwitch('date','Дату составления')+printSwitch('pages','Номера страниц')+
  '</div>'+
  '<button type="button" class="ghost pe-reset" onclick="printReset()">Сбросить оформление</button>';
}
function printPanelSync(){
 let o=PE.opts,el=PE.el,color=o.colors[o.tpl]||printTemplate(o.tpl).accent;
 el.querySelectorAll('[data-k]').forEach(b=>{let on=o[b.dataset.k]===b.dataset.v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 el.querySelectorAll('[data-s]').forEach(x=>x.checked=!!o[x.dataset.s]);
 el.querySelectorAll('[data-c]').forEach(b=>b.classList.toggle('on',b.dataset.c===color));
 el.querySelector('.pe-pick input').value=color;
 el.querySelector('.pe-pick').classList.toggle('on',!PRINT_COLORS.includes(color));
 el.querySelector('.pe-range').value=o.scale;
 el.querySelector('.pe-scaleval').textContent=o.scale+'%';
}

/* ---------- PDF и печать ---------- */
function printLoadScript(doc,src){
 return new Promise((ok,fail)=>{
  let s=doc.createElement('script');s.src=new URL(src,location.href).href;s.onload=ok;
  s.onerror=()=>{s.remove();fail(new Error('Не удалось загрузить '+src))};
  doc.head.appendChild(s);
 });
}
function printFileName(){
 let n=(PE.title.trim()||PE.name||'Документ').replace(/[^\p{L}\p{N} ._-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
 return (n||'Документ')+' '+fmtDate(toISO(appNow()))+'.pdf';
}
/* Где разрезать слишком высокий лист, чтобы не разрубить строку текста */
function printCutPoints(page,height){
 let top=page.getBoundingClientRect().top,doc=page.ownerDocument,boxes=[];
 let walk=doc.createTreeWalker(page,NodeFilter.SHOW_TEXT),range=doc.createRange(),n;
 while((n=walk.nextNode())){range.selectNodeContents(n);Array.from(range.getClientRects()).forEach(r=>boxes.push([r.top-top,r.bottom-top]))}
 page.querySelectorAll('tr,svg,img').forEach(x=>{let r=x.getBoundingClientRect();boxes.push([r.top-top,r.bottom-top])});
 let cuts=[0],total=page.offsetHeight;
 while(total-cuts[cuts.length-1]>height+2){
  let from=cuts[cuts.length-1],y=from+height,hit;
  while((hit=boxes.find(b=>b[0]<y-.5&&b[1]>y+.5&&b[0]>from+40)))y=hit[0];
  cuts.push(Math.floor(y));
 }
 return cuts;
}
async function printSavePdf(){
 let st=PE;if(!st||!st.ready||st.busy)return;
 st.busy=true;
 let btn=st.el.querySelector('.pe-save span'),label=btn.textContent;
 st.el.querySelectorAll('.pe-act').forEach(b=>b.disabled=true);
 st.el.classList.add('pe-busy');
 try{
  btn.textContent='Готовлю…';
  clearTimeout(st.timer);await printRefresh();
  /* html2canvas должен работать внутри iframe: стили сайта (img{display:block})
     сбивают у него базовую линию, и текст в PDF съезжает вниз */
  let win=st.frame.contentWindow;
  if(!win.html2canvas)await printLoadScript(st.doc,'js/vendor/html2canvas.min.js?v=1.4.1');
  if(!window.jspdf)await printLoadScript(document,'js/vendor/jspdf.umd.min.js?v=4.2.1');
  let land=st.land,pw=land?297:210,ph=land?210:297;
  let pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:land?'landscape':'portrait',compress:true});
  pdf.setProperties({title:st.title||st.name});
  let pages=Array.from(st.doc.querySelectorAll('.page')),first=true;
  for(let i=0;i<pages.length;i++){
   if(PE!==st)return;
   btn.textContent='Лист '+(i+1)+' из '+pages.length;
   let p=pages[i],canvas=await win.html2canvas(p,{scale:2.4,backgroundColor:'#ffffff',useCORS:true,logging:false,
    onclone:d=>d.querySelectorAll('.page').forEach(x=>x.style.boxShadow='none')});
   let sheet=land?PRINT_PAGE.w:PRINT_PAGE.h;
   let cuts=p.classList.contains('tall')?printCutPoints(p,sheet-20):[0];
   let k=canvas.width/p.offsetWidth;
   for(let j=0;j<cuts.length;j++){
    let y=Math.round(cuts[j]*k),end=j+1<cuts.length?Math.round(cuts[j+1]*k):canvas.height;
    let part=document.createElement('canvas');
    part.width=canvas.width;part.height=Math.round(sheet*k);
    let g=part.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,part.width,part.height);
    let h=Math.min(end-y,part.height);
    g.drawImage(canvas,0,y,canvas.width,h,0,j?Math.round(20*k/2):0,canvas.width,h);
    if(!first)pdf.addPage('a4',land?'landscape':'portrait');
    first=false;
    pdf.addImage(part.toDataURL('image/jpeg',.92),'JPEG',0,0,pw,ph,undefined,'FAST');
   }
  }
  pdf.save(printFileName());
 }catch(err){
  console.error(err);
  uiAlert('Не получилось собрать PDF. Нажмите «Печать» и выберите «Сохранить как PDF».\n\n'+(err&&err.message||err));
 }finally{
  st.busy=false;btn.textContent=label;st.el.classList.remove('pe-busy');
  st.el.querySelectorAll('.pe-act').forEach(b=>b.disabled=false);
 }
}
function printNow(){
 if(!PE||!PE.ready||PE.busy)return;
 let w=PE.frame.contentWindow;
 if(window.TDAndroid){TDAndroid.print(PE.doc.documentElement.outerHTML);return}
 w.focus();w.print();
}

/* ---------- окно ---------- */
function printKeys(ev){
 if(ev.key==='Escape'&&PE){ev.preventDefault();ev.stopPropagation();closePrintEditor()}
}
function closePrintEditor(){
 if(!PE)return;
 let st=PE;PE=null;clearTimeout(st.timer);
 window.removeEventListener('resize',printFit);
 document.removeEventListener('keydown',printKeys,true);
 st.el.remove();
 document.documentElement.classList.remove('pe-open');
 if(st.focus&&st.focus.isConnected)st.focus.focus({preventScroll:true});
}
function openPrintWindow(name,bodyHtml){
 closePrintEditor();
 let probe=document.createElement('div');probe.innerHTML=bodyHtml;
 let h1=probe.querySelector('h1');
 let el=document.createElement('div');
 el.className='pe';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Предпросмотр печати');
 el.innerHTML=
  '<header class="pe-top"><div class="pe-title"><h2>Предпросмотр</h2><span>'+e(name)+'</span></div>'+
   '<div class="pe-actions">'+
    '<button type="button" class="primary btn-ic pe-act pe-save" disabled onclick="printSavePdf()"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.500-4.500M12 15l-4.500-4.500M5 20h14"/></svg><span>Сохранить в PDF</span></button>'+
    '<button type="button" class="btn-ic pe-act" disabled onclick="printNow()"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3M7 14h10v6H7Z"/></svg><span>Печать</span></button>'+
    '<button type="button" class="pe-close" aria-label="Закрыть" title="Закрыть (Esc)" onclick="closePrintEditor()">'+icon('close')+'</button>'+
   '</div></header>'+
  '<div class="pe-main"><aside class="pe-side" aria-label="Оформление">'+printPanelHtml()+'</aside>'+
   '<section class="pe-stage"><div class="pe-bar"><span class="pe-count" aria-live="polite">Готовлю листы…</span>'+
     '<span class="pe-zoom"><button type="button" onclick="printZoom(-.1)" aria-label="Мельче">−</button><button type="button" class="pe-zoomval" onclick="printZoom(0)" title="По ширине">100%</button><button type="button" onclick="printZoom(.1)" aria-label="Крупнее">+</button></span></div>'+
    '<div class="pe-scroll"><div class="pe-holder"><iframe title="Листы документа" scrolling="no"></iframe></div></div></section></div>';
 let focus=document.activeElement;
 document.body.appendChild(el);
 document.documentElement.classList.add('pe-open');
 let frame=el.querySelector('iframe'),doc=frame.contentDocument;
 let fonts=PRINT_TEMPLATES.filter(t=>t.font).map(t=>'family='+t.font).join('&amp;');
 let css=PRINT_TEMPLATES.map(t=>t.css.replace(/&/g,'.page.t-'+t.id)).join('');
 doc.open();
 doc.write('<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>'+e(name)+'</title>'+
  '<link id="fonts" rel="stylesheet" href="https://fonts.googleapis.com/css2?'+fonts+'&amp;display=swap" crossorigin="anonymous">'+
  '<style>'+PRINT_BASE_CSS+css+'</style><style id="pagestyle"></style></head><body><div id="pages"></div></body></html>');
 doc.close();
 let link=doc.getElementById('fonts');
 PE={el,frame,doc,name,body:bodyHtml,opts:printPrefs(),title:h1?h1.textContent:name,note:'',teacher:D.settings.teacherName||'',seq:0,zoom:0,focus,
  fontsCss:new Promise(r=>{link.onload=r;link.onerror=r})};
 el.querySelector('[data-t="title"]').value=PE.title;
 el.querySelector('[data-t="school"]').value=D.settings.schoolName||'';
 el.querySelector('[data-t="teacher"]').value=PE.teacher;
 printPanelSync();
 window.addEventListener('resize',printFit);
 document.addEventListener('keydown',printKeys,true);
 doc.addEventListener('keydown',printKeys,true);
 el.querySelector('.pe-close').focus({preventScroll:true});
 printRefresh();
}
