/* ===================== НОВОГОДНИЙ СНЕГ =====================
   Снежинки падают поверх страницы и накапливаются на верхнем краю карточек.
   Один холст без реакции на мышь. Выключается кнопкой; выбор запоминается в этом браузере.
   Общий файл полной и мобильной версий. */
(function(){
const KEY='teacher-diary-snow';
/* внутри рамки мобильной версии не рисуем: там уже идёт снег снаружи */
if(/[?&]embed=/.test(location.search))return;
const BIN=6,MAX=13,SURFACES='.main .card, #view .card, #view .lesson';
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let canvas=null,ctx=null,flakes=[],raf=0,last=0,surfaces=[],scanned=0,W=0,H=0;
const piles=new WeakMap();

function enabled(){
 let v=null;try{v=localStorage.getItem(KEY)}catch(e){}
 return v?v==='on':!reduced.matches;
}
function resize(){
 const k=Math.min(devicePixelRatio||1,2);
 W=innerWidth;H=innerHeight;
 canvas.width=W*k;canvas.height=H*k;ctx.setTransform(k,0,0,k,0,0);
 const n=Math.min(130,Math.max(35,Math.round(W/11)));
 while(flakes.length<n)flakes.push(flake(true));
 flakes.length=n;
}
function flake(anywhere){
 const big=Math.random()<.12;
 return {x:Math.random()*innerWidth,y:anywhere?Math.random()*innerHeight:-10,py:0,
  r:big?3.5+Math.random()*2:1+Math.random()*1.8,big,v:28+Math.random()*42,phase:Math.random()*6.3,spin:Math.random()*6.3};
}
/* Сугроб карточки: высота снега по отрезкам её верхнего края. */
function pile(el,width){
 let p=piles.get(el);
 const n=Math.max(1,Math.ceil(width/BIN));
 if(!p||p.length!==n){
  const old=p;p=new Float32Array(n);
  for(let i=0;i<n;i++)p[i]=old?old[Math.min(old.length-1,i)]:1+Math.random()*1.5;
  piles.set(el,p);
 }
 return p;
}
function land(p,x){
 const c=Math.round(x/BIN);
 [[0,2.6],[1,2],[2,1.2],[3,.6]].forEach(([d,add])=>{
  for(const i of d?[c-d,c+d]:[c])if(i>=0&&i<p.length)p[i]=Math.min(MAX,p[i]+add*(1-p[i]/(MAX*1.4)));
 });
}
/* Видимые карточки и границы области, в которой они прокручиваются. */
function visibleSurfaces(now){
 if(now-scanned>600){
  scanned=now;
  surfaces=[...document.querySelectorAll(SURFACES)].filter(el=>!el.parentElement.closest('.card'));
 }
 const main=document.querySelector('.main'),bar=document.getElementById('bar');
 const top=main?main.getBoundingClientRect().top:bar?bar.getBoundingClientRect().bottom:0;
 const out=[];
 for(const el of surfaces){
  if(!el.isConnected)continue;
  const r=el.getBoundingClientRect();
  if(r.width<60||r.top<top+2||r.top>H)continue;
  out.push({el,r,p:pile(el,r.width)});
 }
 return out;
}
/* Снег у краёв сходит на нет, чтобы повторять скругление карточки. */
const heightAt=(p,i,width)=>{const x=Math.min(width,(i+.5)*BIN);return p[i]*Math.min(1,Math.min(x,width-x)/16)};
function drawPile(s){
 const {r,p}=s;
 ctx.beginPath();ctx.moveTo(r.left+5,r.top+1.5);
 for(let i=0;i<p.length;i++){
  const x=r.left+Math.min(r.width-5,Math.max(5,(i+.5)*BIN));
  ctx.lineTo(x,r.top-heightAt(p,i,r.width));
 }
 ctx.lineTo(r.right-5,r.top+1.5);ctx.closePath();ctx.fill();ctx.stroke();
}
function drawFlake(f){
 ctx.beginPath();
 if(!f.big){ctx.arc(f.x,f.y,f.r,0,6.283);ctx.fill();ctx.stroke();return}
 for(let i=0;i<3;i++){
  const a=f.spin+i*Math.PI/3,dx=Math.cos(a)*f.r*1.4,dy=Math.sin(a)*f.r*1.4;
  ctx.moveTo(f.x-dx,f.y-dy);ctx.lineTo(f.x+dx,f.y+dy);
 }
 const line=ctx.strokeStyle;
 ctx.lineWidth=2.4;ctx.stroke();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=1.2;ctx.stroke();
 ctx.strokeStyle=line;ctx.lineWidth=.8;
}
function frame(now){
 raf=requestAnimationFrame(frame);
 const dt=Math.min(.05,(now-(last||now))/1000);last=now;
 const dark=document.documentElement.classList.contains('dark');
 ctx.clearRect(0,0,W,H);
 ctx.fillStyle=dark?'rgba(238,244,255,.92)':'#fff';
 ctx.strokeStyle=dark?'rgba(190,210,245,.35)':'rgba(96,130,190,.55)';
 ctx.lineWidth=.8;ctx.lineCap='round';
 const list=visibleSurfaces(now);
 list.forEach(drawPile);
 for(let i=0;i<flakes.length;i++){
  const f=flakes[i];
  f.py=f.y;f.y+=f.v*dt;f.phase+=dt*1.4;f.x+=Math.sin(f.phase)*14*dt;f.spin+=dt*.5;
  let landed=false;
  for(const s of list){
   const x=f.x-s.r.left;
   if(x<6||x>s.r.width-6)continue;
   const edge=s.r.top-s.p[Math.min(s.p.length-1,Math.floor(x/BIN))];
   /* часть снежинок пролетает мимо — достаётся и нижним карточкам */
   if(f.py<edge&&f.y>=edge&&Math.random()<.45){land(s.p,x);landed=true;break}
  }
  if(landed||f.y>H+8||f.x<-12||f.x>W+12){flakes[i]=flake(false);continue}
  drawFlake(f);
 }
}
function start(){
 if(canvas)return;
 canvas=document.createElement('canvas');canvas.id='snow';canvas.className='snow';canvas.setAttribute('aria-hidden','true');
 document.body.appendChild(canvas);ctx=canvas.getContext('2d');
 flakes=[];resize();addEventListener('resize',resize);
 last=0;raf=requestAnimationFrame(frame);
}
function stop(){
 cancelAnimationFrame(raf);removeEventListener('resize',resize);
 if(canvas)canvas.remove();canvas=ctx=null;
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
window.snowState=()=>({on:!!canvas,flakes:flakes.length,snow:surfaces.map(el=>{const p=piles.get(el);return p?Math.max(...p):0})});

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
