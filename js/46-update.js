(function(){
'use strict';
if(window.__tdUpdateLoaded)return;
window.__tdUpdateLoaded=true;

var NOTICE_TEXT='Доступно обновление дневника. Обновите страницу вручную.';
var NOTICE_TEXT_DIRTY='Доступно обновление дневника. Сохраните изменения и обновите страницу вручную.';

var metaBuild=document.querySelector('meta[name="app-build"]');
var CURRENT_BUILD=metaBuild?(metaBuild.getAttribute('content')||''):'';
var BUILD_KNOWN=CURRENT_BUILD.length>0&&CURRENT_BUILD.indexOf('__TD_BUILD__')===-1;

var isMobilePath=/\/m(\/|$)/.test(window.location.pathname);
var ROOT=new URL(isMobilePath?'../':'./',window.location.href);
var VERSION_URL=new URL('version.json',ROOT);

var CHECK_MS=60000;

var STATE={latest:null,checkInFlight:null,notified:false,toastEl:null};

var outsideDirty=new WeakSet();
var lessonTouched=false;

function getS(){
 try{return (typeof S!=='undefined'&&S)||null}catch(err){return null}
}

function isEditable(el){
 if(!el||!el.tagName)return false;
 var tag=el.tagName;
 if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return true;
 return el.isContentEditable===true;
}

function inModal(el){
 return !!(el&&el.closest&&el.closest('#modal,.sheet'));
}

document.addEventListener('input',function(e){
 var t=e.target;
 if(!isEditable(t))return;
 if(inModal(t)){
  var s=getS();
  if(s&&s.lessonModal&&s.lessonModal.mode==='edit')lessonTouched=true;
  return;
 }
 outsideDirty.add(t);
},true);

document.addEventListener('change',function(e){
 var t=e.target;
 if(!isEditable(t))return;
 if(inModal(t))return;
 outsideDirty.delete(t);
},true);

function modalBox(){
 var modal=document.getElementById('modal');
 if(!modal)return null;
 return modal.querySelector('.modal,.sheet');
}

function modalDirty(){
 var box=modalBox();
 if(!box){
  lessonTouched=false;
  return false;
 }
 var kind=box.getAttribute?box.getAttribute('data-update-modal'):null;
 if(kind==='lesson-view'){
  lessonTouched=false;
  return false;
 }
 if(kind==='lesson-edit')return lessonTouched;
 return true;
}

function gateHasInput(){
 var gate=document.getElementById('gate');
 if(!gate||!gate.open)return false;
 var inputs=gate.querySelectorAll('input,textarea,select');
 for(var i=0;i<inputs.length;i++){
  if(inputs[i].value!=='')return true;
 }
 return false;
}

function safety(){
 var gate=document.getElementById('gate');
 if(gate&&gate.open){
  if(gateHasInput())return 'busy';
  return 'clean';
 }
 if(document.querySelector('dialog[open]'))return 'dirty';
 if(modalDirty())return 'dirty';
 if(outsideDirty.size>0)return 'dirty';
 return 'clean';
}

function shellReady(){
 if(document.documentElement.getAttribute('data-ready')==='1')return true;
 var gate=document.getElementById('gate');
 if(gate&&gate.open&&!gateHasInput())return true;
 return false;
}

function cacheBust(){
 return '_='+(Date.now().toString(36))+Math.random().toString(36).slice(2,8);
}

function fetchJson(url){
 return fetch(url+(url.indexOf('?')===-1?'?':'&')+cacheBust(),{
  cache:'no-store',
  headers:{'cache':'no-store','pragma':'no-cache'}
 }).then(function(r){
  if(!r.ok)throw new Error('HTTP '+r.status);
  return r.json();
 });
}

function parseVersion(data){
 if(!data||typeof data!=='object')return null;
 var build=typeof data.build==='string'?data.build.trim():'';
 var version=typeof data.version==='string'?data.version.trim():'';
 if(!/^[A-Za-z0-9._-]{1,128}$/.test(build))return null;
 if(version&&!/^[A-Za-z0-9._-]{1,128}$/.test(version))return null;
 return {build:build,version:version};
}

function ensureToast(){
 if(STATE.toastEl&&STATE.toastEl.isConnected)return STATE.toastEl;
 var d=document.createElement('div');
 d.id='td-update-toast';
 d.setAttribute('role','status');
 d.setAttribute('aria-live','polite');
 d.style.cssText='position:fixed;left:50%;bottom:16px;transform:translate(-50%,10px);z-index:2147483000;max-width:min(480px,calc(100vw - 32px));padding:12px 16px;border-radius:12px;background:#171a21;color:#f2f4f7;border:1px solid #343c4c;box-shadow:0 12px 32px rgba(0,0,0,.45);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;opacity:0;transition:opacity .18s ease,transform .18s ease;pointer-events:none;display:flex;align-items:flex-start;gap:12px';
 document.body.appendChild(d);
 STATE.toastEl=d;
 return d;
}

function showToast(text,opts){
 opts=opts||{};
 var d=ensureToast();
 d.textContent='';
 var span=document.createElement('span');
 span.style.flex='1 1 auto';
 span.textContent=text;
 d.appendChild(span);
 clearTimeout(d._hideTimer);
 d.style.opacity='1';
 d.style.transform='translate(-50%,0)';
 if(!opts.sticky){
  d._hideTimer=setTimeout(hideToast,opts.ms||6000);
 }
}

function hideToast(){
 var d=STATE.toastEl;
 if(!d)return;
 clearTimeout(d._hideTimer);
 d.style.opacity='0';
 d.style.transform='translate(-50%,10px)';
 setTimeout(function(){
  if(d.isConnected&&d.style.opacity==='0')d.remove();
  if(STATE.toastEl===d)STATE.toastEl=null;
 },220);
}

function notifyUpdate(){
 if(STATE.notified)return;
 STATE.notified=true;
 showToast(safety()==='dirty'?NOTICE_TEXT_DIRTY:NOTICE_TEXT,{ms:12000});
}

async function check(){
 if(STATE.checkInFlight)return STATE.checkInFlight;
 STATE.checkInFlight=(async function(){
  try{
   var data=await fetchJson(VERSION_URL.href);
   var latest=parseVersion(data);
   if(!latest)return false;
   if(!BUILD_KNOWN)return false;
   if(latest.build===CURRENT_BUILD){
    STATE.latest=null;
    return false;
   }
   STATE.latest=latest;
   if(!shellReady())return true;
   notifyUpdate();
   return true;
  }catch(err){
   return false;
  }
 })();
 try{
  return await STATE.checkInFlight;
 }finally{
  STATE.checkInFlight=null;
 }
}

function start(){
 if(!BUILD_KNOWN){
  console.warn('Обновление: не найдена метка сборки app-build. Проверка отключена до запуска сборки.');
 }
 function checkWhenReady(){
  if(shellReady()){
   check();
   return;
  }
  setTimeout(checkWhenReady,1000);
 }
 checkWhenReady();
 setInterval(function(){
  if(document.visibilityState==='visible')check();
 },CHECK_MS);
 document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible')check();
 });
 window.addEventListener('pageshow',function(){check();});
 window.addEventListener('online',function(){check();});
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);
else start();

window.UpdateDiary={
 check:check,
 safety:safety,
 isDirty:function(){return safety()==='dirty'},
 currentBuild:CURRENT_BUILD,
 state:STATE
};
})();