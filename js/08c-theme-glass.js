/* ===================== ПРЕЛОМЛЕНИЕ ДЛЯ ТЕМЫ «ЖИДКОЕ СТЕКЛО» =====================
   Для каждого стеклянного блока строится карта смещения под его размер и скругление,
   из неё — SVG-фильтр, который подставляется в backdrop-filter через --lg-lens.
   Формула изгиба и расщепление цвета взяты из Glisse (https://github.com/0kzh/glisse),
   MIT License, Copyright (c) 2026 Kelvin Zhang.
   SVG-фильтры в backdrop-filter работают только в Chromium (Chrome, Edge, Яндекс, Opera).
   В Safari и Firefox остаётся матовое стекло из css/theme-glass.css.
*/
(function(){
  'use strict';
  var root=document.documentElement;
  var chromium=/Chrome\/|Chromium\//.test(navigator.userAgent);
  var solid=window.matchMedia&&window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  if(!chromium||solid||!window.ResizeObserver)return;

  var SELECTOR='.site-header,.side,.card,.modal:not(.sheet),.theme-list,.assistant-bubble';
  var MAX_AREA=900000;   /* большие блоки остаются матовыми: преломление на них тормозит прокрутку */
  var NS='http://www.w3.org/2000/svg';
  var defs=null,seq=0,active=false,frame=0;
  var items=new Map();   /* элемент -> ключ фильтра */
  var filters={};        /* ключ -> {id,node,users} */

  function node(name,attrs){
    var n=document.createElementNS(NS,name);
    for(var k in attrs)n.setAttribute(k,attrs[k]);
    return n;
  }
  function container(){
    if(defs)return defs;
    var s=node('svg',{width:0,height:0,'aria-hidden':'true',style:'position:absolute;width:0;height:0;overflow:hidden'});
    defs=s.appendChild(node('defs',{}));
    document.body.appendChild(s);
    return defs;
  }
  /* Красный канал — сдвиг по X, зелёный — по Y, 128 — без сдвига. */
  function map(w,h,radius,band){
    var c=document.createElement('canvas');c.width=w;c.height=h;
    var ctx=c.getContext('2d'),img=ctx.createImageData(w,h),d=img.data;
    var turn=Math.max(radius,band);
    turn=Math.min(turn,w/2,h/2);
    for(var y=0,i=0;y<h;y++)for(var x=0;x<w;x++,i+=4){
      var px=x+.5-w/2,py=y+.5-h/2;
      var qx=Math.abs(px)-w/2+radius,qy=Math.abs(py)-h/2+radius;
      var edge=Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius;
      var t=Math.min(1,Math.max(0,-edge/band));
      var pull=1-Math.sqrt((2-t)*t),nx=0,ny=0;
      if(pull>0){
        var rx=Math.abs(px)-w/2+turn,ry=Math.abs(py)-h/2+turn;
        if(rx>0&&ry>0){var len=Math.hypot(rx,ry);nx=Math.sign(px)*rx/len;ny=Math.sign(py)*ry/len;}
        else if(rx>ry)nx=Math.sign(px);else ny=Math.sign(py);
      }
      d[i]=Math.round(127.5-nx*pull*127.5);
      d[i+1]=Math.round(127.5-ny*pull*127.5);
      d[i+2]=128;d[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    return c.toDataURL();
  }
  function build(w,h,radius){
    var band=Math.max(6,Math.min(30,Math.min(w,h)*.3));
    var id='lg-lens-'+(++seq);
    var f=node('filter',{id:id,x:0,y:0,width:w,height:h,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
    var im=node('feImage',{x:0,y:0,width:w,height:h,preserveAspectRatio:'none',result:'map'});
    im.setAttribute('href',map(w,h,radius,band));
    f.appendChild(im);
    /* три прохода: красный гнётся чуть сильнее синего — цветная кайма, как у настоящего стекла */
    [['r',1.07,'1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
     ['g',1,   '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
     ['b',.93, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']].forEach(function(p){
      f.appendChild(node('feDisplacementMap',{'in':'SourceGraphic',in2:'map',scale:(band*2*p[1]).toFixed(1),xChannelSelector:'R',yChannelSelector:'G',result:'d'+p[0]}));
      f.appendChild(node('feColorMatrix',{'in':'d'+p[0],type:'matrix',values:p[2],result:p[0]}));
    });
    f.appendChild(node('feComposite',{'in':'r',in2:'g',operator:'arithmetic',k2:1,k3:1,result:'rg'}));
    f.appendChild(node('feComposite',{'in':'rg',in2:'b',operator:'arithmetic',k2:1,k3:1}));
    container().appendChild(f);
    return {id:id,node:f,users:0};
  }
  function release(el){
    var key=items.get(el);
    if(key&&filters[key]&&--filters[key].users<=0){filters[key].node.remove();delete filters[key];}
    items.set(el,'');
    el.style.removeProperty('--lg-lens');
  }
  function fit(el){
    if(!active||!items.has(el))return;
    var header=el.classList.contains('site-header');
    /* стекло шапки лежит в ::before с отступами 6px 10px */
    var w=Math.round(el.offsetWidth-(header?20:0)),h=Math.round(el.offsetHeight-(header?12:0));
    if(w<24||h<24||w*h>MAX_AREA){release(el);return;}
    var radius=header?h/2:Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||0,w/2,h/2);
    var key=w+'x'+h+'r'+Math.round(radius);
    if(items.get(el)===key)return;
    release(el);
    var f=filters[key]||(filters[key]=build(w,h,radius));
    f.users++;
    items.set(el,key);
    el.style.setProperty('--lg-lens','url(#'+f.id+')');
  }
  /* Пересчёт с паузой, чтобы не строить карты на каждом кадре анимации ширины. */
  var pending=new Set(),timer;
  var resize=new ResizeObserver(function(entries){
    entries.forEach(function(e){pending.add(e.target);});
    clearTimeout(timer);
    timer=setTimeout(function(){pending.forEach(fit);pending.clear();},120);
  });
  function scan(){
    frame=0;
    if(!active)return;
    items.forEach(function(key,el){
      if(!el.isConnected){resize.unobserve(el);release(el);items.delete(el);}
    });
    var found=document.querySelectorAll(SELECTOR);
    for(var i=0;i<found.length;i++){
      if(!items.has(found[i])){items.set(found[i],'');resize.observe(found[i]);}
    }
  }
  var observer=new MutationObserver(function(){if(!frame)frame=requestAnimationFrame(scan);});
  function start(){
    if(active||!document.body)return;
    active=true;
    root.classList.add('lg-refract');
    observer.observe(document.body,{childList:true,subtree:true});
    scan();
  }
  function stop(){
    if(!active)return;
    active=false;
    root.classList.remove('lg-refract');
    observer.disconnect();resize.disconnect();clearTimeout(timer);pending.clear();
    items.forEach(function(key,el){release(el);});
    items.clear();
  }
  function sync(){if(root.classList.contains('glass'))start();else stop();}
  window.addEventListener('teacher-diary:themechange',sync);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync);else sync();
})();
