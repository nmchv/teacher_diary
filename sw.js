/* Service worker: дневник открывается без интернета.
   Оболочка приложения (HTML, CSS, JS) кладётся в кэш и обновляется при каждом заходе с сетью.
   Запросы к Supabase и к чужим сайтам не кэшируются — за данные отвечает js/35-cloud.js. */
const CACHE='teacher-diary-shell-v1';
const SHELL=['./','index.html','favicon.svg','demo-data.json'];

self.addEventListener('install',ev=>{
 ev.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',ev=>{
 ev.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',ev=>{
 const req=ev.request,url=new URL(req.url);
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
