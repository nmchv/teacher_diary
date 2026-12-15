/* ===================== ПРОСМОТР ФАЙЛОВ ПРЯМО В ПРИЛОЖЕНИИ =====================
   openFileViewer({name,type,blob}) открывает файл на весь экран поверх любого окна
   (урока, списка материалов), закрытие возвращает туда, где человек был.
   PDF листается как в обычном просмотрщике (PDF.js: страницы рисуются по мере прокрутки,
   есть масштаб и переход на страницу); Word (.docx), изображения, текст, аудио и видео
   показываются как есть. Для остальных форматов (xlsx, pptx, doc…) браузер ничего показать
   не может — предлагается скачать. Библиотеки лежат в js/vendor и подгружаются только
   при первом открытии нужного формата. Подключается и в полной, и в мобильной версии. */
const FV_VER='1';
const FV_BASE=((document.currentScript&&document.currentScript.src)||'/js/12b-file-viewer.js').replace(/[^\/]*$/,'');
const FV_PAD=10;            /* поля вокруг страниц, px */
const FV_MAXW=980;          /* ширина страницы «по ширине» на большом экране, px */
const FV_ZOOMS=[.5,.75,1,1.25,1.5,2,3];
const FV_TEXT_MAX=3e6;      /* больше этого текст обрезается (байт) */
let fvState=null,fvPdfjsP=null,fvMammothP=null;

function fvKind(name,type){
 const ext=(String(name||'').split('.').pop()||'').toLowerCase(),t=String(type||'').toLowerCase();
 if(t==='application/pdf'||ext==='pdf')return 'pdf';
 if(ext==='docx'||t.includes('wordprocessingml.document'))return 'docx';
 if(t.startsWith('image/')||['png','jpg','jpeg','gif','webp','bmp','svg','avif'].includes(ext))return 'image';
 if(t.startsWith('audio/')||['mp3','wav','ogg','m4a','aac','flac'].includes(ext))return 'audio';
 if(t.startsWith('video/')||['mp4','webm','mov','m4v','ogv'].includes(ext))return 'video';
 if((t.startsWith('text/')&&!/rtf/.test(t))||['txt','md','csv','tsv','log','json'].includes(ext))return 'text';
 return 'other';
}
function fvDownloadBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function fvMk(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el}

/* Открыть файл. blob — Blob файла; name — имя (по нему определяется формат, если нет type). */
function openFileViewer(o){
 fvClose();
 const st=fvState={name:String(o.name||'Файл'),blob:o.blob,kind:fvKind(o.name,o.type||(o.blob&&o.blob.type)),cleanup:[],closed:false,prevFocus:document.activeElement};
 const root=fvMk('div','fv');root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Просмотр файла: '+st.name);
 const bar=fvMk('div','fv-bar'),title=fvMk('div','fv-title',st.name);title.title=st.name;
 const tools=fvMk('div','fv-tools'),acts=fvMk('div','fv-acts');
 const dl=fvMk('button','fv-btn','Скачать');dl.type='button';dl.onclick=()=>fvDownloadBlob(st.blob,st.name);
 const close=fvMk('button','fv-btn fv-close','×');close.type='button';close.setAttribute('aria-label','Закрыть');close.title='Закрыть (Esc)';close.onclick=fvClose;
 acts.append(dl,close);
 bar.append(title,tools,acts);
 const body=fvMk('div','fv-body');body.tabIndex=0;
 body.appendChild(fvMk('div','fv-msg','Загрузка…'));
 root.append(bar,body);
 Object.assign(st,{root,body,tools});
 document.body.appendChild(root);
 document.documentElement.classList.add('fv-lock');
 st.onKey=ev=>fvKey(ev);
 document.addEventListener('keydown',st.onKey,true);
 body.focus({preventScroll:true});
 fvRender(st).catch(err=>{
  console.warn(err);
  if(!st.closed)fvMessage(st,err&&err.name==='PasswordException'?'Файл защищён паролем. Скачайте его и откройте в программе.':'Не удалось показать файл. Его можно скачать и открыть в другой программе.');
 });
}
function fvClose(){
 const st=fvState;if(!st)return;
 fvState=null;st.closed=true;
 document.removeEventListener('keydown',st.onKey,true);
 st.cleanup.forEach(fn=>{try{fn()}catch(x){}});
 st.root.remove();
 document.documentElement.classList.remove('fv-lock');
 try{if(st.prevFocus&&st.prevFocus.isConnected)st.prevFocus.focus({preventScroll:true})}catch(x){}
}
function fvKey(ev){
 const st=fvState;if(!st)return;
 if(ev.key==='Escape'){ev.stopPropagation();ev.preventDefault();fvClose();return}
 if(ev.key==='Tab'){   /* Tab не выходит за пределы просмотрщика */
  const f=[...st.root.querySelectorAll('button,input')].filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!f.length)return;
  const first=f[0],last=f[f.length-1],cur=document.activeElement;
  if(!st.root.contains(cur)){ev.preventDefault();first.focus()}
  else if(ev.shiftKey&&(cur===first||cur===st.body)){ev.preventDefault();last.focus()}
  else if(!ev.shiftKey&&cur===last){ev.preventDefault();first.focus()}
  return;
 }
 if(st.pdf&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey&&!(ev.target&&ev.target.tagName==='INPUT')){
  if(ev.key==='+'||ev.key==='='){ev.preventDefault();st.pdf.zoomBy(1)}
  else if(ev.key==='-'||ev.key==='_'){ev.preventDefault();st.pdf.zoomBy(-1)}
  else if(ev.key==='0'){ev.preventDefault();st.pdf.zoomTo(1)}
 }
}
/* Сообщение вместо содержимого (с кнопкой «Скачать» уже в шапке). */
function fvMessage(st,text){
 st.pdf=null;st.tools.replaceChildren();
 const box=fvMk('div','fv-msg');box.appendChild(fvMk('p',null,text));
 const b=fvMk('button','fv-btn fv-btn-main','Скачать файл');b.type='button';b.onclick=()=>fvDownloadBlob(st.blob,st.name);box.appendChild(b);
 st.body.replaceChildren(box);
}
async function fvRender(st){
 const k=st.kind;
 if(k==='pdf')return fvPdf(st);
 if(k==='docx')return fvDocx(st);
 if(k==='text')return fvText(st);
 if(k==='image'||k==='audio'||k==='video')return fvMedia(st);
 const ext=(st.name.split('.').pop()||'').toLowerCase();
 fvMessage(st,'Файлы этого типа'+(ext&&ext!==st.name.toLowerCase()?' (.'+ext+')':'')+' браузер не показывает: нужна программа вроде Word, Excel или PowerPoint. Скачайте файл и откройте его там.');
}

/* ---------- изображения, аудио, видео ---------- */
function fvMedia(st){
 const url=URL.createObjectURL(st.blob);st.cleanup.push(()=>URL.revokeObjectURL(url));
 let el;
 if(st.kind==='image'){
  el=new Image();el.className='fv-img';el.alt=st.name;el.title='Нажмите, чтобы увеличить или вернуть по размеру окна';
  el.onclick=()=>st.body.classList.toggle('fv-actual');
  el.onerror=()=>{if(!st.closed)fvMessage(st,'Браузер не может показать это изображение. Скачайте файл.')};
  el.src=url;
 }else{
  el=document.createElement(st.kind);el.className='fv-av';el.controls=true;el.src=url;
  el.onerror=()=>{if(!st.closed)fvMessage(st,'Браузер не может воспроизвести этот файл. Скачайте его.')};
 }
 st.body.replaceChildren(el);
 st.body.classList.add('fv-center');
}

/* ---------- текст ---------- */
async function fvDecode(blob){
 const buf=await blob.arrayBuffer(),cut=buf.byteLength>FV_TEXT_MAX,v=new Uint8Array(cut?buf.slice(0,FV_TEXT_MAX):buf);
 let enc='utf-8';
 if(v[0]===0xFF&&v[1]===0xFE)enc='utf-16le';else if(v[0]===0xFE&&v[1]===0xFF)enc='utf-16be';
 if(enc==='utf-8'){
  try{return {text:new TextDecoder('utf-8',{fatal:true}).decode(v,{stream:true}),cut}}
  catch(x){enc='windows-1251'}   /* старые .txt из Windows */
 }
 return {text:new TextDecoder(enc).decode(v),cut};
}
async function fvText(st){
 const r=await fvDecode(st.blob);
 if(st.closed)return;
 const wrap=fvMk('div','fv-textwrap'),pre=fvMk('pre','fv-text',r.text);
 if(r.cut)wrap.appendChild(fvMk('p','fv-note','Файл большой, показано начало. Весь файл — по кнопке «Скачать».'));
 wrap.appendChild(pre);
 st.body.replaceChildren(wrap);
}

/* ---------- Word (.docx) ---------- */
function fvLoadMammoth(){
 if(window.mammoth)return Promise.resolve(window.mammoth);
 if(!fvMammothP)fvMammothP=new Promise((res,rej)=>{
  const s=document.createElement('script');
  s.src=FV_BASE+'vendor/mammoth.browser.min.js?v='+FV_VER;
  s.onload=()=>window.mammoth?res(window.mammoth):rej(new Error('mammoth'));
  s.onerror=()=>rej(new Error('mammoth'));
  document.head.appendChild(s);
 }).catch(err=>{fvMammothP=null;throw err});
 return fvMammothP;
}
async function fvDocx(st){
 const mammoth=await fvLoadMammoth();
 const res=await mammoth.convertToHtml({arrayBuffer:await st.blob.arrayBuffer()});
 if(st.closed)return;
 const art=fvMk('article','fv-doc');
 /* разметка из документа проходит ту же очистку, что и все тексты в дневнике */
 if(typeof sanitizeHtml==='function')art.innerHTML=sanitizeHtml(res.value||'');
 else art.textContent=String(res.value||'').replace(/<[^>]+>/g,' ');
 if(!art.textContent.trim()&&!art.querySelector('img,table')){fvMessage(st,'В документе нечего показать. Скачайте файл и откройте его в Word.');return}
 const wrap=fvMk('div','fv-docwrap');
 wrap.append(fvMk('p','fv-note','Показан текст с основным оформлением. Колонтитулы, рамки и сложная вёрстка могут выглядеть иначе — точный вид даст скачанный файл.'),art);
 st.body.replaceChildren(wrap);
}

/* ---------- PDF ---------- */
function fvLoadPdfjs(){
 if(!fvPdfjsP)fvPdfjsP=import(FV_BASE+'vendor/pdf.min.js?v='+FV_VER).then(m=>{
  m.GlobalWorkerOptions.workerSrc=FV_BASE+'vendor/pdf.worker.min.js?v='+FV_VER;
  return m;
 }).catch(err=>{fvPdfjsP=null;throw err});
 return fvPdfjsP;
}
async function fvPdf(st){
 const pdfjs=await fvLoadPdfjs();
 if(st.closed)return;
 const task=pdfjs.getDocument({data:new Uint8Array(await st.blob.arrayBuffer()),wasmUrl:FV_BASE+'vendor/pdfjs-wasm/',isEvalSupported:false});
 st.cleanup.push(()=>{task.destroy().catch(()=>{})});
 const pdf=await task.promise;
 if(st.closed)return;
 const n=pdf.numPages,body=st.body;
 const first=(await pdf.getPage(1)).getViewport({scale:1});
 const sizes=Array.from({length:n},()=>({w:first.width,h:first.height}));
 let zoom=1,lastW=0;

 /* страницы: пустые рамки нужного размера, рисуются при приближении к экрану */
 const holder=fvMk('div','fv-pages');holder.style.padding=FV_PAD+'px';
 const pages=sizes.map((s,i)=>{const el=fvMk('div','fv-page');el.dataset.n=i+1;holder.appendChild(el);return {el,visible:false,busy:false,done:0,failW:0,task:null}});
 body.replaceChildren(holder);
 body.classList.remove('fv-center');

 const curW=()=>Math.max(120,Math.min(body.clientWidth-2*FV_PAD,FV_MAXW)*zoom);
 const sizePage=(i,w)=>{const p=pages[i].el,s=sizes[i];p.style.width=w+'px';p.style.height=(w*s.h/s.w)+'px'};
 const layout=()=>{const w=curW();pages.forEach((p,i)=>sizePage(i,w))};

 async function draw(i){
  const p=pages[i];
  if(p.busy||st.closed)return;
  const want=curW();
  if(p.done===want||p.failW===want)return;
  p.busy=true;
  try{
   const page=await pdf.getPage(i+1);
   if(st.closed)return;
   const v1=page.getViewport({scale:1});
   sizes[i]={w:v1.width,h:v1.height};sizePage(i,want);
   let scale=want/v1.width*Math.min(window.devicePixelRatio||1,2);
   if(v1.width*v1.height*scale*scale>16e6)scale=Math.sqrt(16e6/(v1.width*v1.height));   /* предел памяти canvas на iPhone */
   const vp=page.getViewport({scale});
   const c=document.createElement('canvas');c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);
   p.task=page.render({canvasContext:c.getContext('2d'),viewport:vp});
   await p.task.promise;
   if(st.closed)return;
   p.el.replaceChildren(c);p.done=want;
   page.cleanup();
  }catch(err){
   if(!(err&&err.name==='RenderingCancelledException')){p.failW=want;console.warn('PDF, страница '+(i+1),err)}
  }finally{
   p.busy=false;p.task=null;
   if(!st.closed&&p.visible&&p.done!==curW()&&p.failW!==curW())draw(i);   /* за время отрисовки изменился масштаб или страница ушла и вернулась */
  }
 }
 function release(i){   /* страница далеко от экрана: освобождаем память, рамка остаётся */
  const p=pages[i];
  if(p.task)try{p.task.cancel()}catch(x){}
  if(p.done){p.el.replaceChildren();p.done=0}
 }
 const io=new IntersectionObserver(es=>{
  es.forEach(en=>{const i=+en.target.dataset.n-1,p=pages[i];p.visible=en.isIntersecting;if(p.visible)draw(i);else release(i)});
 },{root:body,rootMargin:'120% 0px 120% 0px'});
 pages.forEach(p=>io.observe(p.el));
 st.cleanup.push(()=>{io.disconnect();pages.forEach(p=>{if(p.task)try{p.task.cancel()}catch(x){}})});

 /* панель: масштаб и переход на страницу */
 const out=fvMk('button','fv-btn','−'),inn=fvMk('button','fv-btn','+'),fit=fvMk('button','fv-btn fv-fit','По ширине'),zl=fvMk('span','fv-zoom','100%');
 out.type=inn.type=fit.type='button';out.title='Уменьшить (−)';inn.title='Увеличить (+)';fit.title='Вернуть по ширине (0)';
 out.setAttribute('aria-label','Уменьшить');inn.setAttribute('aria-label','Увеличить');
 const pg=fvMk('input','fv-pgin');pg.type='number';pg.min=1;pg.max=n;pg.value=1;pg.setAttribute('aria-label','Номер страницы');
 const pgl=fvMk('span','fv-pgof','из '+n);
 const grpZ=fvMk('div','fv-grp'),grpP=fvMk('div','fv-grp');
 grpZ.append(out,zl,inn,fit);grpP.append(pg,pgl);
 st.tools.replaceChildren(grpP,grpZ);

 function setZoom(z){
  z=Math.min(FV_ZOOMS[FV_ZOOMS.length-1],Math.max(FV_ZOOMS[0],z));
  if(z===zoom)return;
  const hr=body.scrollHeight?body.scrollTop/body.scrollHeight:0,cx=body.scrollWidth?(body.scrollLeft+body.clientWidth/2)/body.scrollWidth:.5;
  zoom=z;zl.textContent=Math.round(zoom*100)+'%';
  layout();
  body.scrollTop=hr*body.scrollHeight;body.scrollLeft=cx*body.scrollWidth-body.clientWidth/2;
  pages.forEach((p,i)=>{if(p.visible)draw(i)});
  updatePage();
 }
 const zoomBy=d=>{let k=FV_ZOOMS.findIndex(x=>x>=zoom-1e-6);if(k<0)k=FV_ZOOMS.length-1;if(FV_ZOOMS[k]<zoom-1e-6)k++;setZoom(FV_ZOOMS[Math.max(0,Math.min(FV_ZOOMS.length-1,k+d))])};
 out.onclick=()=>zoomBy(-1);inn.onclick=()=>zoomBy(1);fit.onclick=()=>setZoom(1);
 st.pdf={zoomBy,zoomTo:setZoom};

 let cur=1,raf=0;
 function updatePage(){
  raf=0;
  const mid=body.scrollTop+body.clientHeight/2;
  let k=0;
  while(k<n-1&&pages[k].el.offsetTop+pages[k].el.offsetHeight<mid)k++;
  cur=k+1;if(document.activeElement!==pg)pg.value=cur;
 }
 body.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(updatePage)},{passive:true});
 const go=()=>{const v=Math.min(n,Math.max(1,Math.round(+pg.value)||cur));pg.value=v;body.scrollTop=pages[v-1].el.offsetTop-FV_PAD;body.focus({preventScroll:true})};
 pg.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();go()}});
 pg.addEventListener('change',go);

 /* поворот экрана и изменение окна */
 layout();lastW=body.clientWidth;
 let rt=0;
 const ro=new ResizeObserver(()=>{
  if(Math.abs(body.clientWidth-lastW)<3)return;
  clearTimeout(rt);rt=setTimeout(()=>{if(st.closed)return;lastW=body.clientWidth;layout();pages.forEach((p,i)=>{if(p.visible)draw(i)})},150);
 });
 ro.observe(body);
 st.cleanup.push(()=>{ro.disconnect();clearTimeout(rt);if(raf)cancelAnimationFrame(raf)});
}
