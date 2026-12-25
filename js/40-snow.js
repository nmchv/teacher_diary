/* ===================== НОВОГОДНИЙ СНЕГ =====================
   Снежинки падают поверх страницы на одном холсте без реакции на мышь.
   Сугроб — отдельный элемент <snow-cap> внутри самой карточки: прокручивается и приподнимается
   вместе с ней без участия скрипта. Картинка сугроба перерисовывается, только когда снег прибавился.
   Выключается кнопкой; выбор запоминается в этом браузере. Общий файл полной и мобильной версий. */
(function(){
const KEY='teacher-diary-snow';
/* внутри рамки мобильной версии не рисуем: там уже идёт снег снаружи */
if(/[?&]embed=/.test(location.search))return;
const BIN=6,MAX=13,CAP=15,SURFACES='.main .card, #view .card, #view .lesson';
/* кадр не чаще ~30 раз в секунду: для снега этого достаточно */
const FRAME=1000/30-4;
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let canvas=null,ctx=null,flakes=[],sprites=null,raf=0,last=0,W=0,H=0;
let surfaces=[],targets=[],stale=true,rescan=true,scanned=0,flushed=0,covered=false,observer=null;
let prevTick=0,tick=16,limit=1;
const piles=new Map(); /* ключ карточки → высоты снега; переживает перерисовку экрана */
const dirty=new Set();

function enabled(){
 let v=null;try{v=localStorage.getItem(KEY)}catch(e){}
 return v?v==='on':!reduced.matches;
}
const isDark=()=>document.documentElement.classList.contains('dark');

/* ---- Падающие снежинки ---- */
function sprite(dark,big,spin){
 const c=document.createElement('canvas');c.width=c.height=32;
 const g=c.getContext('2d'),fill=dark?'rgba(238,244,255,.92)':'#fff',line=dark?'rgba(190,210,245,.35)':'rgba(96,130,190,.55)';
 g.translate(16,16);g.lineCap='round';g.beginPath();
 if(!big){g.arc(0,0,13,0,6.283);g.fillStyle=fill;g.fill();g.strokeStyle=line;g.lineWidth=3;g.stroke();return c}
 for(let i=0;i<3;i++){
  const a=spin+i*Math.PI/3,dx=Math.cos(a)*12,dy=Math.sin(a)*12;
  g.moveTo(-dx,-dy);g.lineTo(dx,dy);
 }
 g.strokeStyle=line;g.lineWidth=5;g.stroke();g.strokeStyle=fill;g.lineWidth=2.6;g.stroke();
 return c;
}
function makeSprites(dark){
 return {dark,dot:sprite(dark,false,0),star:[0,1,2,3].map(i=>sprite(dark,true,i*Math.PI/12))};
}
function flake(anywhere){
 const big=Math.random()<.12;
 return {x:Math.random()*W,y:anywhere?Math.random()*H:-10,
  r:big?3.5+Math.random()*2:1+Math.random()*1.8,big,v:28+Math.random()*42,phase:Math.random()*6.3,spin:Math.random()*4};
}
function fill(){
 const n=Math.round(Math.min(90,Math.max(25,W/16))*limit);
 while(flakes.length<n)flakes.push(flake(true));
 flakes.length=n;
}
function resize(){
 const k=Math.min(devicePixelRatio||1,1.5);
 W=innerWidth;H=innerHeight;
 canvas.width=W*k;canvas.height=H*k;ctx.setTransform(k,0,0,k,0,0);
 fill();rescan=true;
}

/* ---- Сугробы на карточках ---- */
function pile(key,width){
 const n=Math.max(1,Math.ceil(width/BIN));
 let p=piles.get(key);
 if(!p||p.length!==n){
  const old=p;p=new Float32Array(n);
  for(let i=0;i<n;i++)p[i]=old?old[Math.min(old.length-1,Math.floor(i*old.length/n))]:1+Math.random()*1.5;
  piles.delete(key);piles.set(key,p);
  if(piles.size>200)piles.delete(piles.keys().next().value);
 }
 return p;
}
/* Снег у краёв сходит на нет, чтобы повторять скругление карточки. */
function draw(s){
 const {width,p}=s,base=CAP-.5;
 let d='M5 '+base;
 for(let i=0;i<p.length;i++){
  const x=Math.min(width,(i+.5)*BIN),h=p[i]*Math.min(1,Math.min(x,width-x)/16);
  d+='L'+Math.min(width-5,Math.max(5,x)).toFixed(1)+' '+(CAP-2-h).toFixed(1);
 }
 d+='L'+(width-5)+' '+base+'Z';
 s.cap._path.setAttribute('d',d);
}
/* SVG живёт в теневом дереве: стили и поиск элементов страницы его не видят.
   При росте снега меняется только контур, поэтому сугроб не моргает. */
function makeCap(){
 const cap=document.createElement('snow-cap');cap.setAttribute('aria-hidden','true');
 cap.attachShadow({mode:'open'}).innerHTML='<style>svg{display:block;width:100%;height:100%;overflow:visible}'+
  'path{fill:#fff;stroke:rgba(96,130,190,.55);stroke-width:.8}'+
  ':host(.dark) path{fill:rgba(238,244,255,.92);stroke:rgba(190,210,245,.35)}</style><svg><path/></svg>';
 cap._path=cap.shadowRoot.querySelector('path');
 return cap;
}
/* Находит карточки и вешает на новые сугроб. Сначала все замеры, потом все изменения. */
function scan(){
 rescan=false;stale=true;
 const seen=new Map(),found=[];
 for(const el of document.querySelectorAll(SURFACES)){
  if(el.parentElement.closest('.card'))continue;
  /* в свёрнутом <details> виден только заголовок, поэтому сугроб живёт в нём */
  const host=el.tagName==='DETAILS'?el.querySelector(':scope>summary'):el;
  const width=el.offsetWidth;
  if(!host||width<60)continue;
  const title=el.querySelector('h2,h3,summary,b');
  let key=title?title.textContent.replace(/\d+/g,'').trim().slice(0,40):'';
  const n=seen.get(key)||0;seen.set(key,n+1);key+='|'+n;
  let cap=host.querySelector(':scope>snow-cap');
  const cs=getComputedStyle(el);
  const p=cap&&cap._p&&cap._width===width?cap._p:pile(key,width);
  found.push({el,host,cap,width,p,fresh:!cap,fixed:cs.position!=='static',
   left:parseFloat(cs.borderLeftWidth)||0,right:parseFloat(cs.borderRightWidth)||0,top:parseFloat(cs.borderTopWidth)||0});
 }
 const dark=isDark();
 surfaces=found.map(s=>{
  if(s.fresh){
   if(!s.fixed)s.el.classList.add('snowy');
   s.cap=makeCap();
   s.host.appendChild(s.cap);
  }
  s.cap.classList.toggle('dark',dark);
  const sign=[s.width,s.left,s.right,s.top].join();
  if(s.cap._sign!==sign||s.cap._p!==s.p){
   s.cap._sign=sign;s.cap._p=s.p;s.cap._width=s.width;
   s.cap.style.left=-s.left+'px';s.cap.style.width=s.width+'px';
   s.cap.style.bottom='calc(100% + '+(s.top-2)+'px)';
   draw(s);
  }
  return s;
 });
}
/* Где сейчас на экране верхние края карточек — нужно только для приземления снежинок. */
function measure(){
 stale=false;
 const main=document.querySelector('.main'),bar=document.getElementById('bar');
 const top=main?main.getBoundingClientRect().top:bar?bar.getBoundingClientRect().bottom:0;
 targets=[];
 for(const s of surfaces){
  if(!s.el.isConnected)continue;
  const r=s.el.getBoundingClientRect();
  if(r.top<top+2||r.top>H||!r.width)continue;
  targets.push({s,left:r.left,top:r.top,width:r.width});
 }
}
function land(s,x){
 const p=s.p,c=Math.floor(x/BIN);
 let grown=0;
 [[0,2.6],[1,2],[2,1.2],[3,.6]].forEach(([d,add])=>{
  for(const i of d?[c-d,c+d]:[c])if(i>=0&&i<p.length){
   const was=p[i];p[i]=Math.min(MAX,was+add*(1-was/(MAX*1.4)));grown+=p[i]-was;
  }
 });
 if(grown>.05)dirty.add(s);
}

/* ---- Кадр ---- */
function frame(now){
 raf=requestAnimationFrame(frame);
 /* на слабых устройствах, где кадры идут редко, оставляем меньше снежинок */
 if(prevTick)tick+=(Math.min(100,now-prevTick)-tick)*.02;
 prevTick=now;
 if(tick>34&&limit>.25){limit/=2;tick=16;fill()}
 if(now-last<FRAME)return;
 const dt=Math.min(.08,(now-(last||now))/1000);last=now;
 if(rescan||now-scanned>700){
  scanned=now;
  /* под открытым окном снег стоит: иначе окно с размытием фона перерисовывалось бы каждый кадр */
  const hidden=!!document.querySelector('.modalbg,body.present-open');
  if(hidden&&!covered)ctx.clearRect(0,0,W,H);
  covered=hidden;
  if(!covered)scan();
 }
 if(covered)return;
 if(stale)measure();
 if(sprites.dark!==isDark()){sprites=makeSprites(isDark());rescan=true}
 ctx.clearRect(0,0,W,H);
 for(let i=0;i<flakes.length;i++){
  const f=flakes[i],py=f.y;
  f.y+=f.v*dt;f.phase+=dt*1.4;f.x+=Math.sin(f.phase)*14*dt;f.spin+=dt;
  let landed=false;
  for(const t of targets){
   const x=f.x-t.left;
   if(x<6||x>t.width-6)continue;
   const edge=t.top-t.s.p[Math.min(t.s.p.length-1,Math.floor(x/BIN))];
   /* часть снежинок пролетает мимо — достаётся и нижним карточкам */
   if(py<edge&&f.y>=edge&&Math.random()<.45){land(t.s,x);landed=true;break}
  }
  if(landed||f.y>H+8||f.x<-12||f.x>W+12){flakes[i]=flake(false);continue}
  const size=f.r*(f.big?3.7:2.3);
  ctx.drawImage(f.big?sprites.star[f.spin&3]:sprites.dot,f.x-size/2,f.y-size/2,size,size);
 }
 if(dirty.size&&now-flushed>300){flushed=now;dirty.forEach(draw);dirty.clear()}
}
const moved=()=>{stale=true};
function start(){
 if(canvas)return;
 canvas=document.createElement('canvas');canvas.id='snow';canvas.className='snow';canvas.setAttribute('aria-hidden','true');
 document.body.appendChild(canvas);ctx=canvas.getContext('2d');
 sprites=makeSprites(isDark());flakes=[];limit=1;tick=16;prevTick=last=scanned=0;resize();
 addEventListener('resize',resize);
 addEventListener('scroll',moved,{capture:true,passive:true});
 /* экран перерисовали — сразу возвращаем сугробы на новые карточки */
 /* сразу, до отрисовки: иначе новые карточки на кадр остались бы без снега */
 observer=new MutationObserver(list=>{
  rescan=true;
  const cards=list.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&(n.matches('.card,.lesson')||n.querySelector('.card,.lesson'))));
  if(cards||surfaces.some(s=>!s.cap.isConnected))scan();
 });
 for(const id of ['app','view','modal']){const n=document.getElementById(id);if(n)observer.observe(n,{childList:true,subtree:true})}
 raf=requestAnimationFrame(frame);
}
function stop(){
 cancelAnimationFrame(raf);
 removeEventListener('resize',resize);removeEventListener('scroll',moved,{capture:true});
 if(observer)observer.disconnect();observer=null;
 if(canvas)canvas.remove();canvas=ctx=null;
 document.querySelectorAll('snow-cap').forEach(c=>c.remove());
 document.querySelectorAll('.snowy').forEach(e=>e.classList.remove('snowy'));
 surfaces=[];targets=[];dirty.clear();
}
function sync(){
 enabled()?start():stop();
 document.querySelectorAll('[data-snow-toggle]').forEach(b=>b.setAttribute('aria-pressed',String(enabled())));
}
window.toggleSnow=function(){
 try{localStorage.setItem(KEY,enabled()?'off':'on')}catch(e){}
 sync();
};
window.snowEnabled=enabled;
window.snowState=()=>({on:!!canvas,flakes:flakes.length,snow:surfaces.map(s=>Math.max(...s.p))});

/* кнопка в шапке полной версии */
const actions=document.querySelector('.header-actions');
if(actions){
 const b=document.createElement('button');
 b.type='button';b.className='snow-toggle';b.setAttribute('data-snow-toggle','');
 b.title='Снег';b.setAttribute('aria-label','Снег');b.textContent='❄';
 b.addEventListener('click',window.toggleSnow);
 actions.prepend(b);
}
sync();
})();
