/* ===================== УВЕДОМЛЕНИЯ ОТ АДМИНИСТРАТОРА =====================
   Приходят из облака и висят на главной, пока пользователь не нажмёт «Прочитано».
   Общий файл полной и мобильной версий. Последний список хранится в браузере, чтобы
   он был виден и без сети; отметки «прочитано» без сети уходят позже. */
const NOTICE_KEY='teacher-diary-notices';
const NOTICE_POLL_MS=20000;
let _noticeBusy=false;

function noticeStore(){
 const user=cloudUser(),s=cloudLsGet(NOTICE_KEY);
 if(user&&s&&s.uid===user.id)return s;
 return {uid:user?user.id:null,list:[],pending:[]};
}
function noticesHtml(){
 const s=noticeStore();
 const list=(s.list||[]).filter(n=>!(s.pending||[]).includes(n.id));
 return '<div id="notices">'+list.map(n=>
  '<div class="card notice-card" role="status"><span class="notice-ic">'+icon('announcements')+'</span>'+
  '<div class="notice-main"><b>'+e(n.title)+'</b>'+(n.body?'<p>'+e(n.body)+'</p>':'')+'<span class="muted small">'+noticeDate(n.createdAt)+'</span></div>'+
  '<button type="button" class="primary" onclick="noticeDismiss('+Number(n.id)+')">Прочитано</button></div>').join('')+'</div>';
}
function noticeDate(iso){
 const d=new Date(iso);
 return isNaN(d)?'':d.toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
}
/* Обновляет только блок уведомлений, не трогая остальную страницу. */
function noticePaint(){
 const host=document.getElementById('notices');
 if(host)host.outerHTML=noticesHtml();
}
async function noticeRefresh(){
 if(_noticeBusy||!CLOUD_ON||!cloudSession()||!navigator.onLine)return;
 _noticeBusy=true;
 try{
  let s=noticeStore();
  for(const id of s.pending.slice()){
   await cloudRpc('dismiss_notification',{p_id:id});
   s=noticeStore();s.pending=s.pending.filter(x=>x!==id);s.list=s.list.filter(n=>n.id!==id);
   cloudLsSet(NOTICE_KEY,s);
  }
  const list=await cloudRpc('get_notifications');
  s=noticeStore();
  const next=Array.isArray(list)?list:[];
  if(JSON.stringify(next)!==JSON.stringify(s.list)){s.list=next;cloudLsSet(NOTICE_KEY,s);noticePaint()}
 }catch(err){/* нет связи или на сервере ещё не применена миграция 4 — попробуем позже */}
 finally{_noticeBusy=false}
}
function noticeDismiss(id){
 const s=noticeStore();
 if(!s.pending.includes(id))s.pending.push(id);
 cloudLsSet(NOTICE_KEY,s);noticePaint();noticeRefresh();
}
function noticeStart(){
 if(!CLOUD_ON||(typeof EMBED!=='undefined'&&EMBED))return;
 noticeRefresh();
 setInterval(()=>{if(document.visibilityState==='visible')noticeRefresh()},NOTICE_POLL_MS);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')noticeRefresh()});
 window.addEventListener('online',noticeRefresh);
 window.addEventListener('storage',ev=>{if(ev.key===NOTICE_KEY)noticePaint()});
}
