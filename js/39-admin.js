/* ===================== СУПЕР-АДМИНИСТРАТОР (вкладка личного кабинета) =====================
   Права проверяет сервер (supabase/migrations/…_super_admin.sql); здесь только интерфейс.
   Всё, что пришло от других пользователей, выводится только через e(). */
const ADMIN={uid:null,is:false,users:null,notices:null,blacklist:[],open:null,data:null,files:[],draftTitle:'',draftBody:'',error:'',loading:false};

function isSuperAdmin(){const u=cloudUser();return !!u&&ADMIN.uid===u.id&&ADMIN.is}
/* Спрашиваем у сервера один раз за вход. */
async function adminCheck(){
 const u=cloudUser();
 if(!u||ADMIN.uid===u.id||!navigator.onLine)return;
 try{
  const is=await cloudRpc('am_i_super_admin');
  Object.assign(ADMIN,{uid:u.id,is:is===true,users:null,notices:null,open:null,data:null});
  if(ADMIN.is&&S.view==='account'&&!cloudUiBusy())render();
 }catch(err){/* миграция 4 ещё не применена или нет связи */}
}
const adminErr=err=>err instanceof CloudOffline?'Нет связи с сервером.':(err&&err.message||'Не получилось.');
function adminPaint(){const h=document.getElementById('adm');if(h&&!cloudUiBusy())h.innerHTML=adminInnerHtml()}
async function adminLoad(){
 if(ADMIN.loading)return;
 ADMIN.loading=true;ADMIN.error='';
 try{
  const r=await Promise.all([cloudRpc('admin_list_users'),cloudRpc('admin_list_notifications')]);
  ADMIN.users=r[0]||[];ADMIN.notices=r[1]||[];
  ADMIN.blacklist=await cloudRpc('admin_list_blacklist')||[];
 }catch(err){ADMIN.error=adminErr(err);ADMIN.users=ADMIN.users||[];ADMIN.notices=ADMIN.notices||[]}
 ADMIN.loading=false;adminPaint();
}
function adminTabHtml(){
 if(!ADMIN.users&&!ADMIN.loading)setTimeout(adminLoad,0);
 return '<div id="adm">'+adminInnerHtml()+'</div>';
}
function adminInnerHtml(){
 const send='<div class="card acc-card"><h2>Новое уведомление</h2><form class="adm-form" onsubmit="adminSend(event)">'+
  '<input id="adm-title" maxlength="120" placeholder="Заголовок" aria-label="Заголовок" value="'+e(ADMIN.draftTitle)+'" oninput="ADMIN.draftTitle=this.value">'+
  '<textarea id="adm-body" rows="3" maxlength="2000" placeholder="Текст" aria-label="Текст" oninput="ADMIN.draftBody=this.value">'+e(ADMIN.draftBody)+'</textarea>'+
  '<div class="acc-actions"><button type="submit" class="primary">Отправить всем</button></div></form>'+
  ((ADMIN.notices||[]).length?'<div class="acc-rows">'+ADMIN.notices.map(n=>
    '<div class="acc-row"><div><b>'+e(n.title)+'</b><span>'+noticeDate(n.createdAt)+' · прочитали: '+Number(n.reads)+'</span></div>'+
    '<button type="button" class="danger" onclick="adminRecall('+Number(n.id)+')">Отозвать</button></div>').join('')+'</div>':'')+'</div>';
 let users='<div class="card acc-card"><div class="acc-head"><h2>Пользователи'+(ADMIN.users?' · '+ADMIN.users.length:'')+'</h2><button type="button" onclick="adminReload()">Обновить</button></div>';
 if(ADMIN.error)users+='<p class="acc-msg err">'+e(ADMIN.error)+'</p>';
 users+=!ADMIN.users?'<p class="muted">Загружаем…</p>':'<div class="acc-rows">'+ADMIN.users.map((u,i)=>
   '<div class="acc-row"><div><b>'+e(u.name||u.email)+'</b><span>'+e(u.email)+(u.school?' · '+e(u.school):'')+' · классов '+Number(u.classes)+', учеников '+Number(u.students)+', уроков '+Number(u.lessons)+
   ' · был '+accFmtDateTime(u.lastActiveAt)+'</span></div><button type="button" onclick="adminOpen('+i+')">'+(ADMIN.open===u.id?'Скрыть':'Открыть')+'</button></div>'+
   (ADMIN.open===u.id?adminUserHtml(u):'')).join('')+'</div>';
 const research='<div class="card acc-card"><h2>Данные для ВКР</h2><p class="muted small">Обезличенная таблица Excel по участникам апробации. Статистика одного аккаунта — по кнопке «Открыть» у пользователя.</p><div class="acc-actions"><button type="button" onclick="researchExport()">Выгрузить данные исследования</button></div></div>';
 return send+research+adminBlacklistHtml()+users+'</div>';
}
function adminBlacklistHtml(){
 const list=ADMIN.blacklist||[];
 return '<div class="card acc-card" id="adm-black"><h2>Чёрный список почт'+(list.length?' · '+list.length:'')+'</h2>'+(list.length?'<div class="acc-rows">'+list.map((b,i)=>
   '<div class="acc-row"><div><b>'+e(b.email)+'</b><span>не подтверждена, заблокирована '+accFmtDateTime(b.blockedAt)+'</span></div><button type="button" onclick="adminUnblock('+i+')">Разблокировать</button></div>').join('')+'</div>'
   :'<p class="muted">Пусто.</p>')+'</div>';
}
async function adminUnblock(i){
 const b=ADMIN.blacklist[i];if(!b)return;
 if(!await uiConfirm('Убрать '+b.email+' из чёрного списка? На подтверждение будет ещё 3 дня.'))return;
 try{await cloudRpc('admin_unblock_email',{p_email:b.email});await adminLoad()}
 catch(err){uiAlert(adminErr(err))}
}
function adminUserHtml(u){
 if(!ADMIN.data)return '<div class="adm-user muted">Загружаем данные…</div>';
 const d=(ADMIN.data.payload||{}).D||{},students=d.students||[],lessons=d.lessons||[],classes=d.classes||[];
 const names=list=>list.map(s=>e([s.lastName,s.firstName,s.middleName].filter(Boolean).join(' '))).join(', ')||'—';
 const clsName=id=>(classes.find(c=>c.id===id)||{}).name||'';
 const recent=lessons.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,20);
 const self=u.id===cloudUser().id;
 return '<div class="adm-user">'+
  '<div class="acc-actions"><button type="button" onclick="adminDownload()">Скачать все данные</button>'+
   '<button type="button" onclick="document.getElementById(\'adm-file\').click()">Заменить из копии</button>'+
   '<input id="adm-file" type="file" accept=".json,application/json" hidden onchange="adminReplace(this)">'+
   (self?'':'<button type="button" class="danger" onclick="adminDeleteUser()">Удалить аккаунт</button>')+'</div>'+
  (typeof researchUserHtml==='function'?'<details open><summary>Работа в приложении</summary>'+researchUserHtml(ADMIN.usage,d)+'</details>':'')+
  classes.map(c=>'<details><summary>'+e(c.name)+'</summary><p>'+names(students.filter(s=>(s.classIds||[]).includes(c.id)))+'</p></details>').join('')+
  (students.some(s=>!(s.classIds||[]).length)?'<details><summary>Ученики без класса</summary><p>'+names(students.filter(s=>!(s.classIds||[]).length))+'</p></details>':'')+
  (recent.length?'<details><summary>Последние уроки</summary><ul>'+recent.map(l=>'<li>'+e(l.date)+' '+e(clsName(l.classId))+' — '+e(l.topic||'без темы')+'</li>').join('')+'</ul></details>':'')+
  (ADMIN.files.length?'<details><summary>Файлы · '+ADMIN.files.length+'</summary><ul>'+ADMIN.files.map((f,i)=>'<li><button type="button" class="link" onclick="adminFile('+i+')">'+e(f.label)+'</button></li>').join('')+'</ul></details>':'')+
  '<p class="muted small">Остальное (оценки, посещаемость, заметки, настройки) — в скачанном файле.</p></div>';
}
function adminReload(){ADMIN.users=null;ADMIN.open=null;ADMIN.data=null;adminPaint();adminLoad()}
async function adminSend(ev){
 ev.preventDefault();
 const title=ADMIN.draftTitle.trim(),body=ADMIN.draftBody.trim();
 if(!title)return uiAlert('Введите заголовок уведомления.');
 if(!await uiConfirm('Отправить уведомление «'+title+'» всем пользователям?'))return;
 try{
  await cloudRpc('admin_send_notification',{p_title:title,p_body:body});
  ADMIN.draftTitle='';ADMIN.draftBody='';
  await adminLoad();noticeRefresh();
  uiAlert('Уведомление отправлено.');
 }catch(err){uiAlert('Не отправлено: '+adminErr(err))}
}
async function adminRecall(id){
 if(!await uiConfirm('Убрать это уведомление у всех пользователей?'))return;
 try{await cloudRpc('admin_delete_notification',{p_id:id});await adminLoad();noticeRefresh()}
 catch(err){uiAlert(adminErr(err))}
}
async function adminStorage(path,opts){
 const resp=await cloudRaw('/storage/v1/object/'+path,opts,await cloudToken());
 if(!resp.ok)throw await cloudErrFrom(resp);
 return resp;
}
async function adminListFiles(uid){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const page=await (await adminStorage('list/'+CLOUD_BUCKET,{method:'POST',body:{prefix:uid+'/f',limit:1000,offset}})).json();
  rows.push(...page.filter(r=>r&&r.name));
  if(page.length<1000)return rows.map(r=>r.name);
 }
}
async function adminOpen(i){
 const u=ADMIN.users[i];
 if(ADMIN.open===u.id){ADMIN.open=null;ADMIN.data=null;adminPaint();return}
 ADMIN.open=u.id;ADMIN.data=null;ADMIN.files=[];adminPaint();
 try{
  const data=await cloudRpc('admin_get_user',{p_user:u.id});
  const names=await adminListFiles(u.id);
  const usage=await cloudRpc('admin_user_research',{p_user:u.id}).catch(()=>null);
  if(ADMIN.open!==u.id)return;
  ADMIN.usage=usage;
  const d=(data.payload||{}).D||{},known=new Map((d.materials||[]).concat(d.documents||[]).map(m=>[String(m.id),m.filename||m.name||m.title]));
  ADMIN.data=data;
  ADMIN.files=names.map(n=>({name:n,label:known.get(cloudSafeDecode(n))||cloudSafeDecode(n)}));
 }catch(err){ADMIN.open=null;uiAlert('Не получилось открыть: '+adminErr(err))}
 adminPaint();
}
function adminSaveBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function adminOpenedUser(){return (ADMIN.users||[]).find(u=>u.id===ADMIN.open)}
function adminDownload(){
 const u=adminOpenedUser();if(!u||!ADMIN.data||!ADMIN.data.payload)return uiAlert('У этого пользователя в облаке пока нет данных.');
 adminSaveBlob(new Blob([JSON.stringify(ADMIN.data.payload)],{type:'application/json'}),'diary-'+String(u.email).replace(/[^\w.@-]/g,'_')+'-'+toISO(appNow())+'.json');
}
async function adminFile(i){
 const f=ADMIN.files[i];if(!f)return;
 try{
  const resp=await adminStorage('authenticated/'+CLOUD_BUCKET+'/'+ADMIN.open+'/f/'+encodeURIComponent(cloudSafeDecode(f.name)),{});
  adminSaveBlob(await resp.blob(),String(f.label).replace(/[\\/:*?"<>|]/g,'_'));
 }catch(err){uiAlert('Не получилось скачать: '+adminErr(err))}
}
async function adminReplace(input){
 const file=input.files[0],u=adminOpenedUser();input.value='';
 if(!file||!u)return;
 let payload;
 try{payload=JSON.parse(await file.text());checkBackup(payload)}
 catch(err){return uiAlert('Это не подходящий файл резервной копии.')}
 if(!await uiConfirm('Данные пользователя '+u.email+' в облаке будут заменены содержимым файла. Продолжить?'))return;
 try{
  delete payload.files;
  await cloudRpc('admin_import_user',{p_user:u.id,p_payload:payload});
  adminReload();uiAlert('Данные заменены. Пользователь получит их при следующей синхронизации.');
 }catch(err){uiAlert('Не получилось: '+adminErr(err))}
}
async function adminDeleteUser(){
 const u=adminOpenedUser();if(!u)return;
 if(!await uiConfirm('Удалить аккаунт '+u.email+' навсегда вместе со всеми данными?'))return;
 const typed=await uiPrompt('Для подтверждения введите почту: '+u.email,'');
 if(typed===null||typed.trim().toLowerCase()!==String(u.email).toLowerCase())return uiAlert('Почта не совпала, аккаунт не удалён.');
 try{
  const names=await adminListFiles(u.id);
  if(names.length)await adminStorage(CLOUD_BUCKET,{method:'DELETE',body:{prefixes:names.map(n=>u.id+'/f/'+n)}});
  await cloudRpc('admin_delete_user',{p_user:u.id});
  adminReload();
 }catch(err){uiAlert('Не получилось удалить: '+adminErr(err))}
}
