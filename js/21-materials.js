/* ===================== БИБЛИОТЕКА МАТЕРИАЛОВ ===================== */
Object.assign(ICON_PATHS,{
 matDoc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
 matPpt:'<path d="M4 8V4h11v4M11 16h8M11 12h8M5 12v4M5 8v4"/><path d="M17 8l-5 5 5 5M9 8v8M13 8v8"/>',
 matLink:'<path d="M14 7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h7M9.5 9.5l4 4M9.5 13l4-4"/>',
 matFile:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M5 8h8M5 12h6"/>'
});
const MAT_COLORS=['var(--color-accent)','var(--color-ok)','#8b6cf0','#c98a0a','#1fb5c9','#e56aa0'];
function setMaterialsGradeFilter(v){S.materialsGradeFilter=v;render()}
function materialsView(){return S.materialsView||(S.materialsView={tab:'all',open:{}})}
function materialsSet(key,val){materialsView()[key]=val;render()}
function materialsAnimFlags(){
 let f=S.materialsGradeFilter||'',v=materialsView(),main=document.querySelector('.main');
 let entering=!main||main._view!=='materials';
 let head=[f,v.tab,(D.materials||[]).length].join('|');
 let body=[head,v.tab].join('|');
 let flags={head:entering||v.headKey!==head,body:entering||v.bodyKey!==body};
 v.headKey=head;v.bodyKey=body;
 return flags;
}
function matSeg(items,current,key,cls){
 return '<div class="st-seg'+(cls?' '+cls:'')+'" data-seg="'+key+'"><span class="st-seg-thumb" aria-hidden="true"></span>'+
  items.map(o=>'<button type="button" class="'+(current===o[0]?'on':'')+'" aria-pressed="'+(current===o[0])+'" onclick="materialsSet(\''+key+'\',\''+o[0]+'\')">'+o[1]+'</button>').join('')+'</div>';
}
function matPick(label,ic,items,current){
 let opts=items.filter(x=>Array.isArray(x));
 let cur=opts.find(o=>String(o[0])===String(current))||opts[0];
 if(!cur)return '';
 return '<div class="st-pick"><button type="button" class="st-pick-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="'+e(label)+'" onclick="matPickToggle(this)">'+
  icon(ic)+'<span class="st-pick-val">'+cur[1]+'</span><span class="st-pick-chev" aria-hidden="true"></span></button>'+
  '<div class="st-pick-menu" role="listbox" aria-label="'+e(label)+'">'+items.map(o=>Array.isArray(o)
   ?'<button type="button" role="option" class="'+(o===cur?'on':'')+'" aria-selected="'+(o===cur)+'" data-v="'+e(o[0])+'" onclick="setMaterialsGradeFilter(this.dataset.v)">'+o[1]+'</button>'
   :'<div class="st-pick-group">'+o.g+'</div>').join('')+'</div></div>';
}
function matPickClose(){
 document.querySelectorAll('.st-pick.open').forEach(b=>{
  b.classList.remove('open');
  let t=b.querySelector('.st-pick-btn');if(t)t.setAttribute('aria-expanded','false');
 });
}
function matPickToggle(btn){
 let box=btn.closest('.st-pick'),open=!box.classList.contains('open');
 matPickClose();
 if(!open)return;
 box.classList.add('open');btn.setAttribute('aria-expanded','true');
}
function matReduced(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)}
function matRowHtml(m,i,color){
 let isLink=m.isLink;
 let size=m.size?Math.round(m.size/1024)+' КБ':'';
 let info=(isLink?'ссылка':size)+(m.category?' · '+e(m.category):'');
 return '<div class="mat-lrow-wrap" style="--i:'+i+';--c:'+color+'">'+
  '<div class="mat-lrow" onclick="openMaterial(\''+m.id+'\')" title="'+e(m.filename)+'">'+
   '<span class="mat-card-ic">'+(isLink?icon('link')+'':matIcon(m.filename))+'</span>'+
   '<span class="mat-lrow-main"><span class="mat-card-name">'+e(m.filename)+'</span><span class="mat-card-info">'+info+'</span></span>'+
   '<div class="mat-actions">'+
    '<button type="button" class="mat-open" onclick="event.stopPropagation();openMaterial(\''+m.id+'\')" title="'+(isLink?'Перейти':'Открыть')+'">'+icon('eye')+'</button>'+
    '<button type="button" class="mat-edit" onclick="event.stopPropagation();openEditMaterial(\''+m.id+'\')" title="Изменить">'+icon('edit')+'</button>'+
    '<button type="button" class="mat-del" onclick="event.stopPropagation();deleteMaterialConfirm(\''+m.id+'\')" title="Удалить">'+icon('close')+'</button>'+
   '</div>'+
  '</div>'+
 '</div>';
}
function matTypeOf(m){
 if(m.isLink)return 'link';
 let ext=(String(m.filename||'').split('.').pop()||'').toLowerCase();
 if(ext==='pdf')return 'pdf';
 if(ext==='ppt'||ext==='pptx')return 'ppt';
 return 'other';
}
function matTypeLabel(t){return {pdf:'PDF',ppt:'Презентация',link:'Ссылка',other:'Другое'}[t]||'Другое'}
function matTypeIcon(t){return {pdf:'matDoc',ppt:'matPpt',link:'link',other:'matFile'}[t]||'matFile'}
function matTypeColor(t,i){return {pdf:'var(--color-accent)',ppt:'#8b6cf0',link:'#c98a0a',other:'var(--color-warn)'}[t]||MAT_COLORS[i%MAT_COLORS.length]}
function materialsPage(){
 let f=S.materialsGradeFilter||'';
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 let v=materialsView();
 let anim=materialsAnimFlags();
 let mats=D.materials||[];
 let keyOf=m=>{let k=m.gradeNumber===null||m.gradeNumber===undefined||m.gradeNumber===''?'__none__':String(m.gradeNumber);return k};
 let filtered=mats.filter(m=>{let k=keyOf(m);if(f==='')return true;if(f==='__none__')return k==='__none__';return k===f;});
 if(v.tab==='files')filtered=filtered.filter(m=>!m.isLink);
 else if(v.tab==='links')filtered=filtered.filter(m=>m.isLink);
 let files=filtered.filter(m=>!m.isLink).length;
 let links=filtered.filter(m=>m.isLink).length;
 let cats=new Set(filtered.map(m=>m.category||'Без категории')).size;
 let gradeItems=[['','Все параллели'],['__none__','Без параллели']].concat(levels.map(n=>[String(n),e(n)+'-е классы']));
 let top='<div class="top st-head"><div><h1>Материалы</h1><div class="muted mat-sub">Общая библиотека файлов и ссылок, сгруппированная по параллелям и категориям — прикрепляйте материалы к урокам в один клик</div></div>'+
  '<div class="mat-head-actions">'+
   matPick('Параллель','classes',gradeItems,f)+
   '<input id="mat-upload" type="file" multiple hidden onchange="uploadToLibrary(this)">'+
   addBtn('document.getElementById(\'mat-upload\').click()','Загрузить файл','primary mat-add')+
   '<button type="button" class="mat-add-link" onclick="openAddLinkMaterial()">'+icon('link')+'Добавить ссылку</button>'+
  '</div></div>';
 let hero='<div class="card st-hero mat-hero'+(anim.head?' st-go':'')+'"><div class="st-hero-side"><div class="st-tiles">'+
  statsTile('library',statNum(filtered.length),'Материалов','var(--color-accent)',0)+
  statsTile('doc',statNum(files),'Файлов','var(--color-ok)',1)+
  statsTile('link',statNum(links),'Ссылок','#c98a0a',2)+
  statsTile('tag',statNum(cats),'Категорий','#8b6cf0',3)+
  '</div></div></div>';
 let tabs=matSeg([['all','Все'],['files','Файлы'],['links','Ссылки']],v.tab,'tab','mat-tabs');
 let groups={};
 filtered.forEach(m=>{let k=keyOf(m);(groups[k]=groups[k]||[]).push(m)});
 let sections=[];
 levels.forEach(n=>{let k=String(n);if(!groups[k])return;sections.push({title:n+'-е классы',key:k,items:groups[k]});delete groups[k];});
 if(!f){
  Object.keys(groups).forEach(k=>{if(k==='__none__')return;sections.push({title:k+' (параллель убрана из настроек)',key:k,items:groups[k]});});
 }
 if(groups.__none__&&(!f||f==='__none__')){sections.push({title:'Без параллели',key:'__none__',items:groups.__none__});}
 let body;
 if(!sections.length){
  body='<div class="card mat-empty"><span class="mat-empty-ic">'+icon('library')+'</span><div class="mat-empty-t">В библиотеке пока нет материалов</div><div class="muted small">Загружайте файлы или добавляйте ссылки — они будут доступны для прикрепления к урокам.</div><div class="toolbar mat-empty-toolbar" style="margin-top:12px">'+addBtn('document.getElementById(\'mat-upload\').click()','Загрузить файл','primary mat-add')+'<button type="button" class="mat-add-link" style="margin-left:8px" onclick="openAddLinkMaterial()">'+icon('link')+'Добавить ссылку</button></div></div>';
 }else{
  body=sections.map((sec,si)=>{
   let typesMap={};
   sec.items.forEach(m=>{let t=matTypeOf(m);(typesMap[t]=typesMap[t]||[]).push(m)});
   let typeOrder=['pdf','ppt','link','other'];
   let typeNames=typeOrder.filter(t=>typesMap[t]).concat(Object.keys(typesMap).filter(t=>!typeOrder.includes(t)));
   let color=MAT_COLORS[si%MAT_COLORS.length];
   let open=!!(materialsView().open||{})[sec.key];
   return '<section class="card mat-par'+(open?' open':'')+'" data-mat-par="'+e(sec.key)+'" style="--i:'+si+';--c:'+color+'" aria-label="'+e(sec.title)+'">'+
    '<button type="button" class="mat-par-head" onclick="matTogglePar(this)" aria-expanded="'+open+'" title="'+e(sec.title)+'">'+
     '<span class="mat-par-ic">'+icon('classes')+'</span>'+
     '<span class="mat-par-main"><span class="mat-par-title">'+e(sec.title)+'</span><span class="mat-par-sub">'+sec.items.length+' '+libPlural(sec.items.length,'материал','материала','материалов')+'</span></span>'+
          '<span class="mat-card-chev" aria-hidden="true"></span>'+
    '</button>'+
    '<div class="mat-card-body"><div class="mat-card-body-in">'+
     typeNames.map((t,ti)=>{
      let items=typesMap[t];
      let tcolor=matTypeColor(t,ti);
      return '<div class="mat-type-group" style="--i:'+ti+';--c:'+tcolor+'">'+
       '<div class="mat-type-head">'+icon(matTypeIcon(t))+'<span>'+matTypeLabel(t)+' <span class="muted small">('+items.length+')</span></span></div>'+
       '<div class="mat-type-list">'+items.map((m,mi)=>matRowHtml(m,mi,tcolor)).join('')+'</div>'+
      '</div>';
     }).join('')+
     '</div></div></section>';
  }).join('');
 }
 return '<div class="stats-page materials-page">'+top+hero+tabs+'<div class="st-body'+(anim.body?' st-go':'')+'">'+body+'</div></div>';
}
function materialGradeOptionsHtml(selected){
 let levels=(D.settings.libraryGradeLevels&&D.settings.libraryGradeLevels.length)?D.settings.libraryGradeLevels:LIBRARY_GRADE_LEVELS_DEFAULT;
 return '<option value="">— без параллели —</option>'+levels.map(n=>'<option value="'+e(n)+'"'+(String(selected)===String(n)?' selected':'')+'>'+e(n)+'</option>').join('');
}
function openAddLinkMaterial(presetCategory,presetGrade){
 setModalHtml('Добавить ссылку',
  '<label>Название</label><input id="lm-name" placeholder="Видео по теме «Атмосфера»">'+
  '<label>Ссылка (URL)</label><input id="lm-url" placeholder="https://...">'+
  '<label>Параллель (папка в библиотеке материалов)</label><select id="lm-grade">'+materialGradeOptionsHtml(presetGrade||'')+'</select>'+
  '<label>Категория</label><input id="lm-cat" value="'+e(presetCategory||'')+'" placeholder="Например, название класса или темы">'+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveLinkMaterial()">Добавить</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveLinkMaterial(){
 let name=document.getElementById('lm-name').value.trim();
 let url=document.getElementById('lm-url').value.trim();
 if(!name||!url){uiAlert('Укажите название и ссылку.');return}
 if(!/^https?:\/\//i.test(url))url='https://'+url;
 let mid=uid();
 let gradeVal=document.getElementById('lm-grade')?document.getElementById('lm-grade').value:'';
 D.materials.push({id:mid,filename:name,category:document.getElementById('lm-cat').value.trim()||'Без категории',gradeNumber:gradeVal||null,isLink:true,url,mimeType:'',size:0,createdAt:new Date().toISOString()});
 save();closeModal();render();
 return mid;
}
async function uploadToLibrary(input){
 for(let f of input.files){
  let mid=uid();
  if(!await fileStoreTryPut(mid,f))break;
  D.materials.push({id:mid,filename:f.name,category:'Без категории',gradeNumber:null,mimeType:f.type,size:f.size,createdAt:new Date().toISOString()});
 }
 save();render();
}
function openEditMaterial(mid){
 let m=D.materials.find(x=>x.id===mid);if(!m)return;
 setModalHtml('Изменить материал',
  '<label>Название</label><input id="em-name" value="'+e(m.filename)+'">'+
  '<label>Параллель (папка в библиотеке материалов)</label><select id="em-grade">'+materialGradeOptionsHtml(m.gradeNumber||'')+'</select>'+
  '<label>Категория</label><input id="em-cat" value="'+e(m.category||'')+'" placeholder="Например, название класса или темы">'+
  (m.isLink?'<label>Ссылка (URL)</label><input id="em-url" value="'+e(m.url||'')+'">':'')+
  '<div class="toolbar" style="margin-top:14px"><button class="primary" onclick="saveEditMaterial(\''+mid+'\')">Сохранить</button><button onclick="closeModal()">Отмена</button></div>');
}
function saveEditMaterial(mid){
 let m=D.materials.find(x=>x.id===mid);if(!m)return;
 let name=document.getElementById('em-name').value.trim();
 if(!name){uiAlert('Укажите название.');return}
 m.filename=name;
 m.category=document.getElementById('em-cat').value.trim()||'Без категории';
 m.gradeNumber=document.getElementById('em-grade').value||null;
 if(m.isLink){
  let url=document.getElementById('em-url').value.trim();
  if(url){if(!/^https?:\/\//i.test(url))url='https://'+url;m.url=url}
 }
 save();closeModal();render();
}
async function deleteMaterialConfirm(mid){
 if(!await uiConfirm('Удалить файл из библиотеки? Он также будет убран из всех уроков, где использовался.'))return;
   D.lessons.forEach(l=>{if(l.materialIds)l.materialIds=l.materialIds.filter(x=>x!==mid)});
  (D.planEntries||[]).concat(D.planLessons||[]).forEach(l=>{if(l.materials)l.materials=l.materials.filter(x=>x!==mid)});
 D.materials=D.materials.filter(m=>m.id!==mid);
 fileStoreDelete(mid).catch(()=>{});
 save();render();
}
function matTogglePar(btn){
 let wrap=btn.closest('[data-mat-par]');if(!wrap)return;
 let open=!wrap.classList.contains('open');
 wrap.classList.toggle('open',open);
 btn.setAttribute('aria-expanded',String(open));
 let v=materialsView();v.open=v.open||{};v.open[wrap.dataset.matPar]=open;
}
function materialsAfterRender(){
 statsPlaceThumbs(false);
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>statsPlaceThumbs(true));
 if(matReduced())return;
 document.querySelectorAll('.materials-page .st-go [data-count]').forEach(el=>{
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
if(!window._matBound){
 window._matBound=true;
 document.addEventListener('click',ev=>{if(!ev.target.closest('.st-pick'))matPickClose()});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape')matPickClose();});
}
