/* Service worker: дневник открывается без интернета.
   Оболочка приложения (HTML, CSS, JS) кладётся в кэш и обновляется при каждом заходе с сетью.
   Запросы к Supabase и к чужим сайтам не кэшируются — за данные отвечает js/35-cloud.js. */
const CACHE='teacher-diary-shell-9b9d0e1a2961';
/* Заглушка технических работ лежит на сайте админки. Держим её копию, чтобы она работала и без сети. */
const GUARD='https://www.admin.nmchv.ru/maintenance.js';
async function saveGuard(){
 const resp=await fetch(GUARD,{mode:'cors',cache:'no-cache',signal:AbortSignal.timeout(4000)});
 if(!resp.ok)throw new Error('guard '+resp.status);
 await (await caches.open(CACHE)).put(GUARD,resp.clone());
 return resp;
}
const SHELL=['./','index.html','m/','m/index.html','m/wide.html','favicon.svg','demo-data.json'];
/* Скрипты и стили берём из самих страниц (с теми же ?v=): при первом заходе они
   грузятся раньше, чем service worker начинает перехватывать запросы. */
async function assets(cache){
 const list=new Set();
 for(const page of ['index.html','m/index.html']){
  const html=await (await fetch(page,{cache:'no-cache'})).text();
  const base=new URL(page,self.registration.scope);
  for(const m of html.matchAll(/(?:src|href)=["']([^"':]+\.(?:js|css)(?:\?v=\d+)?)["']|css:'([^']+)'/g)){
   const url=new URL(m[1]||m[2],base);
   if(url.origin===location.origin)list.add(url.href);
  }
 }
 await cache.addAll([...list]);
}

self.addEventListener('install',ev=>{
 ev.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL).then(()=>assets(c)).then(()=>saveGuard().catch(()=>{}))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',ev=>{
 ev.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',ev=>{
 const req=ev.request,url=new URL(req.url);
 if(url.pathname.endsWith('/version.json')){
  ev.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response('{"version":"","build":""}',{status:504,headers:{'content-type':'application/json'}})));
  return;
 }
 if(req.url===GUARD){ev.respondWith(saveGuard().catch(()=>caches.match(GUARD).then(r=>r||fetch(req))));return}
 if(req.method!=='GET'||url.origin!==location.origin)return;
 /* «сначала сеть, при сбое — кэш»: пользователь всегда получает свежую версию, если есть интернет */
 ev.respondWith(fetch(req).then(resp=>{
  if(resp&&resp.ok&&resp.type==='basic'){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(req,copy))}
  return resp;
 }).catch(()=>caches.match(req,{ignoreSearch:false}).then(r=>r||caches.match(req,{ignoreSearch:true})).then(r=>{
  if(r)return r;
  if(req.mode==='navigate')return caches.match('index.html').then(x=>x||caches.match('./'));
  return Response.error();
 })));
});
