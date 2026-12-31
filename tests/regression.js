/* Регрессионные проверки. Запуск: node tests/regression.js */
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');
const ROOT=path.join(__dirname,'..');
const TYPES={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.wasm':'application/wasm'};

let browser;
/* Свежий профиль на каждую проверку. Внешние запросы блокируются. */
/* Сессия «уже вошли»: без входа дневник не открывается. Облако в тестах недоступно, если не задано. */
const signedIn=()=>{try{if(!localStorage.getItem('teacher-diary-cloud-session'))localStorage.setItem('teacher-diary-cloud-session',JSON.stringify({access_token:'t',refresh_token:'r',expires_at:4e9,user:{id:'test',email:'t@example.com',name:''}}))}catch(e){}};
/* Имитация Supabase: у каждой почты свой id. */
function fakeCloud(state={}){
 Object.assign(state,{revision:0,payload:null,pushes:[],deleted:[],files:[],user:'',...state});
 return async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},body:JSON.stringify(o)});
  if(req.method()==='OPTIONS')return json({});
  if(p.endsWith('/token')||p.endsWith('/signup')){const email=req.postDataJSON().email;state.user=email;return json({access_token:'t',refresh_token:'r',expires_in:3600,user:{id:email.split('@')[0],email}})}
  if(p.endsWith('get_sync_status'))return json({revision:state.revision});
  if(p.endsWith('export_backup'))return json({revision:state.revision,payload:state.payload});
  if(p.endsWith('import_backup')){const b=req.postDataJSON();state.payload=b.p_payload;state.pushes.push({user:state.user,force:b.p_force,students:b.p_payload.D.students.length});return json({ok:true,revision:++state.revision})}
  if(p.includes('/object/list'))return json(state.files.map(name=>({name})));
  if(req.method()==='DELETE'){state.deleted.push(...req.postDataJSON().prefixes);return json([])}
  return json({});
 };
}
const justRegistered=()=>{try{if(!localStorage.getItem('teacher-diary-tour'))localStorage.setItem('teacher-diary-tour-new','t@example.com')}catch(e){}};
async function fillGate(page,email,register){
 if(register)await page.click('#gate [data-mode=up]');
 await page.fill('#gate [name=email]',email);
 await page.fill('#gate [name=password]','password1');
 if(register)for(const box of await page.locator('#gate [data-agree]').all())await box.check();
 await page.click('#gate .gate-go');
}
async function open({before,ready=true,block,tour,api,auth=true,cloud,url='',device,ask}={}){
 const ctx=await browser.newContext({...device,timezoneId:'Europe/Moscow',acceptDownloads:true});
 await ctx.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.protocol==='data:'||u.protocol==='blob:')return route.continue();
  if(u.host!=='app.test'||block&&block.test(u.pathname))return route.abort();
  let p=decodeURIComponent(u.pathname);if(p.endsWith('/'))p+='index.html';
  const file=path.join(ROOT,p);
  return fs.existsSync(file)?route.fulfill({body:fs.readFileSync(file),contentType:TYPES[path.extname(file)]||'application/octet-stream'}):route.fulfill({status:404,body:''});
 });
 /* внешние сервисы (прогноз и поиск городов) по умолчанию недоступны; тест может подставить свои ответы */
 if(api)await ctx.route(/open-meteo\.com/,api);
 if(cloud)await ctx.route(/supabase\.co/,cloud);
 /* библиотека VK ID шлёт статистику на свои адреса — в проверках отвечаем пустым */
 await ctx.route(/^https:\/\/([\w-]+\.)*(vk\.(ru|com)|mail\.ru|ok\.ru)\//,route=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'http://app.test','access-control-allow-credentials':'true','access-control-allow-headers':'*'},body:'{}'}));
 if(auth)await ctx.addInitScript(signedIn);
 /* окно проверок широкое: выбор «мобильная версия» считаем сделанным, кроме проверки самой заглушки */
 if(!ask)await ctx.addInitScript(()=>{try{sessionStorage.setItem('teacher-diary-mobile-ok','1')}catch(e){}});
 /* приветственный тур перекрывает страницу, поэтому в обычных проверках он «уже показан» */
 if(!tour)await ctx.addInitScript(()=>{try{localStorage.setItem('teacher-diary-tour','seen')}catch(e){}});
 if(before)await ctx.addInitScript(before);
 const page=await ctx.newPage();
 const errors=[],dialogs=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('dialog',d=>{dialogs.push(d.message());d.accept().catch(()=>{})});
 await page.goto('http://app.test/'+url);
 if(ready)await page.waitForSelector('html[data-ready]');
 return {ctx,page,errors,dialogs};
}
async function demo(page){
 await page.evaluate(async()=>{await restoreFromPayload(await (await fetch('demo-data.json')).json());syncTutorHeader();render();if(S.tutorMode)toggleTutorMode()});
}
/* Проведённый урок класса, в котором у ученика есть оценка. */
const pickGraded=page=>page.evaluate(()=>{
 for(const l of D.lessons){
  const c=C(l.classId);if(l.tutor||!c||c.type==='club')continue;
  const s=attendablePeople(l.classId).find(s=>l.grades[s.id]&&l.attendance[s.id]);
  if(s)return {lid:l.id,sid:s.id,grade:l.grades[s.id].value,att:l.attendance[s.id]};
 }
});

/* Минимальный PDF из n страниц 300×400 с чёрным квадратом посередине (шрифты не нужны). */
function makePdf(n){
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+Array.from({length:n},(_,i)=>(3+i*2)+' 0 R').join(' ')+'] /Count '+n+' >>'];
 for(let i=0;i<n;i++){
  const c='0 0 0 rg 100 150 100 100 re f';
  objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Contents '+(4+i*2)+' 0 R /Resources << >> >>');
  objs.push('<< /Length '+c.length+' >>\nstream\n'+c+'\nendstream');
 }
 let out='%PDF-1.4\n';const off=[];
 objs.forEach((o,i)=>{off.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
 const x=out.length;
 out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+off.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF';
 return Buffer.from(out,'latin1');
}
const tests={
 async 'мобильная версия на широком экране: сначала заглушка с выбором, на телефоне её нет'(){
  for(const [button,path] of [['#mobile','/m/'],['#full','/']]){
   const {page,errors}=await open({ask:true,ready:false,url:'m/'});
   await page.waitForURL(/\/m\/wide\.html/);
   await page.click(button);
   await page.waitForSelector('html[data-ready]');
   assert.equal(new URL(page.url()).pathname,path);
   assert.deepEqual(errors,[]);
  }
  const {page}=await open({ask:true,url:'m/',device:{viewport:{width:390,height:800},hasTouch:true,isMobile:true}});
  assert.equal(new URL(page.url()).pathname,'/m/');
 },
 async 'телефон: «Главная» репетитора не перезагружается после сохранения, кнопки полной версии нет'(){
  const {page,errors}=await open({url:'?full=1',device:{viewport:{width:390,height:800},hasTouch:true,isMobile:true}});
  await demo(page);
  await page.goto('http://app.test/m/#more');await page.waitForSelector('html[data-ready]');
  assert.equal(await page.locator('a[href*="full=1"]').count(),0);
  await page.click('.mode button:nth-child(2)');
  await page.click('#tabs a[href="#day"]');
  const frame=await (await page.waitForSelector('.frame')).contentFrame();
  await frame.waitForSelector('html[data-ready]');
  await frame.evaluate(()=>{window.__same=1;save()});
  await page.waitForTimeout(800);
  assert.equal(await frame.evaluate(()=>window.__same),1);
  await page.goto('http://app.test/');await page.waitForURL(/\/m\//);
  assert.deepEqual(errors,[]);
 },
 async 'телефон: функции только для компьютера закрыты, режим репетитора и планирование есть'(){
  const {page,errors}=await open({url:'?full=1',device:{viewport:{width:390,height:800},hasTouch:true,isMobile:true}});
  await demo(page);
  for(const [view,key] of [['materials','materials'],['library','library'],['students','import'],['reports','print'],['planning','ktp']]){
   await page.goto('http://app.test/?embed='+view);await page.waitForSelector('html[data-ready]');
   assert.equal(await page.locator('.main [data-desk="'+key+'"]').count(),1,view);
   assert.equal(await page.locator('.main').locator('.mat-add,.mat-add-link,.lib-add,[onclick^="openStudentImport"],[onclick^="openAddTemplate"],[onclick^="openKtp"]').count(),0,view);
  }
  const before=await page.evaluate(()=>[D.materials.length,D.lessonTemplates.length]);
  await page.evaluate(()=>{openAddTemplate();openAddLinkMaterial();openKtpEditor();openStudentImport()});
  assert.equal(await page.locator('#modal #lm-name, #modal #import-file, #modal .ktp-editor').count(),0);
  assert.deepEqual(await page.evaluate(()=>[D.materials.length,D.lessonTemplates.length]),before);
  await page.goto('http://app.test/m/#more');await page.waitForSelector('html[data-ready]');
  await page.click('.mode button:nth-child(2)');
  assert.deepEqual(await page.locator('#tabs a').allInnerTexts(),['Главная','Ученики','Оплаты','Ещё']);
  await page.click('#tabs a[href="#section/finance"]');
  await page.frameLocator('.frame').locator('.main h1').first().waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>D.settings.tutorMode),true);
  assert.deepEqual(errors,[]);
 },
 async 'вход: без аккаунта дневник закрыт, Esc не помогает, регистрация открывает'(){
  for(const url of ['','m/']){
   const state={};
   const {page,errors}=await open({auth:false,ready:false,url,cloud:fakeCloud(state)});
   await page.waitForSelector('#gate[open]');
   await page.keyboard.press('Escape');await page.keyboard.press('Escape');
   await page.waitForTimeout(300);
   assert.equal(await page.isVisible('#gate'),true);
   await fillGate(page,'a@example.com',true);
   await page.waitForSelector('#gate',{state:'detached'});
   if(!url)await page.waitForSelector('html[data-ready]');
   assert.equal(state.user,'a@example.com');
   assert.deepEqual(errors,[]);
  }
 },
 async 'вход: без «Оставаться в системе» сессия живёт только во вкладке'(){
  for(const remember of [false,true]){
   const {page,ctx,errors}=await open({auth:false,ready:false,cloud:fakeCloud({})});
   await page.waitForSelector('#gate[open]');
   assert.equal(await page.isVisible('#app'),false);
   if(remember)await page.check('#gate [name=remember]');
   await fillGate(page,'a@example.com');
   await page.waitForSelector('html[data-ready]');
   await page.reload();await page.waitForSelector('html[data-ready]');
   const next=await ctx.newPage();
   await next.goto('http://app.test/');
   await next.waitForSelector(remember?'html[data-ready]':'#gate[open]');
   assert.equal(await next.isVisible('#app'),remember);
   assert.deepEqual(errors,[]);
  }
 },
 async 'вход: пока идёт загрузка, дневника не видно; отозванная сессия его не открывает'(){
  let release;const wait=new Promise(r=>{release=r});
  const cloud=async route=>{
   const p=new URL(route.request().url()).pathname;
   if(p.endsWith('/auth/v1/user')){await wait;return route.fulfill({status:403,headers:{'access-control-allow-origin':'*'},body:'{}'})}
   return fakeCloud({})(route);
  };
  for(const url of ['','m/']){
   const {page,errors}=await open({ready:false,url,cloud});
   await page.waitForSelector('#boot-screen');
   await page.waitForTimeout(500);
   assert.equal(await page.isVisible(url?'#view':'#app'),false);
   release();
   await page.waitForSelector('#gate[open]');
   assert.equal(await page.isVisible(url?'#view':'#app'),false);
   assert.deepEqual(errors,[]);
  }
 },
 async 'почта: до подтверждения нет сохранения в облако, через три дня дневник закрыт'(){
  for(const url of ['','m/']){
   const status={confirmed:false,deadline:new Date(Date.now()+2*864e5).toISOString()};
   let sent=0;const calls=[];
   const state={},base=fakeCloud(state);
   const cloud=async route=>{
    const p=new URL(route.request().url()).pathname;
    const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
    if(route.request().method()!=='OPTIONS'){
     if(p.endsWith('account_status'))return json(status);
     if(p.endsWith('/otp')){sent++;return json({})}
     if(p.endsWith('/verify')){calls.push('verify');return json({access_token:'t2',refresh_token:'r2',expires_in:3600,user:{id:'u1',email:'a@b.ru'}})}
     if(p.endsWith('confirm_email')){calls.push('confirm:'+route.request().postDataJSON().p_password);return json({confirmed:false})}
    }
    return base(route);
   };
   const {page,errors}=await open({ready:false,url,cloud});
   await page.waitForSelector('#confirm-bar');
   assert.equal(await page.locator('#gate').count(),0);
   await page.evaluate(async()=>{save();await cloudSync()});
   assert.equal(state.pushes.length,0);
   assert.equal(await page.evaluate(()=>CLOUD.state),'unconfirmed');
   assert.equal(await page.getAttribute('#cloud-btn','data-state'),'unconfirmed');
   await page.click('#confirm-bar [data-act=send]');
   await page.waitForFunction(()=>/отправлен/.test(document.getElementById('confirm-bar').textContent));
   assert.equal(sent,1);
   await page.fill('#confirm-bar [name=code]','123456');
   assert.equal(await page.locator('#confirm-bar [type=password]').count(),0,'пароль рядом с полем кода');
   await page.click('#confirm-bar [type=submit]');
   await page.waitForSelector('#confirm-bar [name=password]');
   assert.equal(await page.locator('#confirm-bar [name=code]').count(),0);
   assert.equal(await page.inputValue('#confirm-bar [name=username]'),'t@example.com');
   await page.fill('#confirm-bar [name=password]','goodpass1');
   await page.click('#confirm-bar [type=submit]');
   await page.waitForFunction(()=>/не получилось/.test(document.getElementById('confirm-bar').textContent));
   assert.deepEqual(calls,['verify','confirm:goodpass1']);
   status.deadline=new Date(Date.now()-1000).toISOString();
   await page.reload();
   await page.waitForSelector('#gate [data-act=check]');
   assert.equal(await page.isVisible(url?'#view':'#app'),false);
   assert.equal(await page.locator('#gate [data-act=send]').count(),0);
   status.confirmed=true;
   await page.click('#gate [data-act=check]');
   await page.waitForSelector('#gate',{state:'detached'});
   await page.waitForSelector(url?'#view':'#app',{state:'visible'});
   assert.equal(await page.locator('#confirm-bar').count(),0);
   await page.evaluate(async()=>{D.students.push({id:'s1',lastName:'А',firstName:'Б',middleName:'',classIds:[],status:'active',customFields:{}});save();await cloudSync()});
   await page.waitForFunction(()=>!cloudMeta().dirty&&CLOUD.state==='idle');
   assert.ok(state.pushes.length>0);
   assert.equal(await page.getAttribute('#cloud-btn','data-state'),'idle');
   if(!url){
    assert.equal(await page.locator('.side [data-view=account]').count(),0);
   }
   assert.deepEqual(errors,[]);
  }
 },
 async 'вход через ВКонтакте: уход на VK ID и возврат с кодом открывают дневник'(){
  const base=fakeCloud({});let sent;
  const cloud=async route=>{
   const p=new URL(route.request().url()).pathname;
   const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
   if(route.request().method()!=='OPTIONS'){
    if(p.endsWith('/vk-auth')){sent=route.request().postDataJSON();return json({token_hash:'h'})}
    if(p.endsWith('/verify'))return json({access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'vk1',email:'v@example.com'}});
   }
   return base(route);
  };
  const before=`sessionStorage.setItem('teacher-diary-vk',sessionStorage.getItem('teacher-diary-vk')||JSON.stringify({verifier:'ver',state:'st',redirect:'http://app.test/'}))`;
  const {page,errors}=await open({auth:false,ready:false,cloud,before,url:'?code=abc&device_id=dev&state=st'});
  await page.waitForSelector('html[data-ready]');
  assert.deepEqual(sent,{code:'abc',device_id:'dev',state:'st',code_verifier:'ver',redirect_uri:'http://app.test/',accept:false});
  assert.equal(await page.evaluate(()=>location.search),'');
  assert.equal(await page.evaluate(()=>cloudUser().id),'vk1');
  assert.deepEqual(errors,[]);
 },
 async 'вход: кнопка VK ID открывает окно и пускает в дневник'(){
  for(const url of ['','m/']){
   const real=await open({auth:false,ready:false,url,cloud:fakeCloud({})});
   await real.page.waitForFunction(()=>GATE.vkPopup);
   assert.equal(await real.page.locator('#gate .gate-vk').count(),1);
   assert.match(await real.page.textContent('#gate .gate-vk'),/ВКонтакте/);
   assert.match(await real.page.textContent('#gate .gate-okru'),/Одноклассники/);
   /* настоящая библиотека должна уйти на VK ID с нашими проверочными значениями */
   const [popup]=await Promise.all([real.ctx.waitForEvent('page'),real.page.click('#gate .gate-vk')]);
   await popup.waitForURL(/.*/).catch(()=>{});
   const state=await real.page.evaluate(()=>JSON.parse(sessionStorage.getItem('teacher-diary-vk')).state);
   assert.equal(await real.page.evaluate(()=>VKIDSDK.Config.get().state),state);
   assert.deepEqual(real.errors,[]);
  }
  for(const [button,provider] of [['.gate-vk','vkid'],['.gate-okru','ok_ru']]){
  let sent;
  const base=fakeCloud({});
  const cloud=async route=>{
   const p=new URL(route.request().url()).pathname;
   const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
   if(route.request().method()!=='OPTIONS'){
    if(p.endsWith('/vk-auth')){sent=route.request().postDataJSON();return json({token_hash:'h'})}
    if(p.endsWith('/verify'))return json({access_token:'t',refresh_token:'r',expires_in:3600,user:{id:'ok1',email:'o@example.com'}});
   }
   return base(route);
  };
  /* подменная библиотека: сразу сообщает об успешном входе по нажатию */
  const before=()=>{window.VKIDSDK={Config:{init(){}},ConfigResponseMode:{},ConfigSource:{},
   Auth:{login:p=>{sessionStorage.setItem('asked',p.provider);return Promise.resolve({code:'c-'+p.provider,device_id:'d'})}}}};
  const {page,errors}=await open({auth:false,ready:false,cloud,before});
  await page.waitForFunction(()=>GATE.vkPopup);
  await page.click('#gate '+button);
  await page.waitForSelector('html[data-ready]');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('asked')),provider);
  assert.deepEqual([sent.code,sent.device_id,sent.redirect_uri],['c-'+provider,'d','http://app.test/']);
  assert.ok(sent.code_verifier.length>=43&&sent.state.length>=32);
  assert.equal(await page.evaluate(()=>cloudUser().id),'ok1');
  assert.deepEqual(errors,[]);
  }
 },
 async 'вход: отмена на сайте VK ID показывает сообщение, привязка не меняет сессию'(){
  const before=`sessionStorage.getItem('teacher-diary-vk')||sessionStorage.setItem('teacher-diary-vk',JSON.stringify({verifier:'ver',state:'st',redirect:'http://app.test/'}))`;
  const cancel=await open({auth:false,ready:false,cloud:fakeCloud({}),before,url:'?error=access_denied&state=st'});
  await cancel.page.waitForSelector('#gate .gate-msg.err');
  assert.match(await cancel.page.textContent('#gate .gate-msg'),/отменён/);
  let sent,auth,verified=0;
  const base=fakeCloud({});
  const cloud=async route=>{
   const req=route.request(),p=new URL(req.url()).pathname;
   if(req.method()!=='OPTIONS'){
    if(p.endsWith('/vk-auth')){sent=req.postDataJSON();auth=req.headers().authorization;return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"linked":true}'})}
    if(p.endsWith('/verify'))verified++;
   }
   return base(route);
  };
  const linking=`sessionStorage.getItem('teacher-diary-vk')||sessionStorage.setItem('teacher-diary-vk',JSON.stringify({verifier:'ver',state:'st',redirect:'http://app.test/',link:'test',provider:'ok_ru'}))`;
  const {page,errors}=await open({cloud,before:linking,url:'?code=abc&device_id=dev&state=st',ready:false});
  await page.waitForSelector('dialog.ui-dialog');
  assert.match(await page.textContent('dialog.ui-dialog'),/привязан/);
  assert.deepEqual([sent.link,sent.provider,auth,verified],[true,'ok_ru','Bearer t',0]);
  assert.deepEqual(errors,[]);
 },
 async 'конфликты: разные поля объединяются, одинаковые ждут решения, выбор переживает перезапуск'(){
  const state={};
  const {page,errors}=await open({cloud:fakeCloud(state)});
  await demo(page);
  await page.evaluate(async()=>{await cloudSync();await cloudSync()});
  /* «другое устройство»: меняет темы 40 уроков и телефон; «это» — те же темы и имя */
  const other=()=>{
   const d=state.payload.D;
   d.lessons.filter(l=>!l.tutor).slice(0,40).forEach((l,i)=>l.topic='Облако '+i);
   d.students[0].customFields.phone='89999999999';
   state.revision++;
  };
  other();
  const ids=await page.evaluate(()=>{
   const ls=D.lessons.filter(l=>!l.tutor).slice(0,40);
   ls.forEach((l,i)=>l.topic='Здесь '+i);
   D.students[0].firstName='Иван';
   save();cloudSync();return ls.map(l=>l.id);
  });
  await page.waitForSelector('.merge-dialog');
  assert.equal(await page.locator('.merge-item').count(),40);
  assert.equal(await page.locator('.merge-apply').isDisabled(),true);
  const pushes=state.pushes.length;
  await page.click('.merge-all-mine');
  for(let i=0;i<7;i++)await page.locator('.merge-item').nth(i).locator('input[value=theirs]').check();
  await page.click('.merge-later');
  await page.waitForFunction(()=>CLOUD.state==='conflict');
  /* окно само не возвращается, ничего не отправлено и не заменено */
  await page.evaluate(async()=>{save();await cloudSync()});
  assert.equal(await page.locator('.merge-dialog').count(),0);
  assert.equal(state.pushes.length,pushes);
  assert.equal(await page.evaluate(id=>L(id).topic,ids[0]),'Здесь 0');
  /* перезапуск: тот же выбор на месте */
  await page.reload();await page.waitForSelector('html[data-ready]');
  await page.waitForSelector('.merge-dialog',{timeout:15000});
  assert.equal(await page.locator('.merge-item input[value=theirs]:checked').count(),7);
  assert.equal(await page.locator('.merge-item input[value=mine]:checked').count(),33);
  await page.click('.merge-apply');
  await page.waitForFunction(()=>CLOUD.state==='idle');
  const r=await page.evaluate(ids=>({t:[L(ids[0]).topic,L(ids[6]).topic,L(ids[7]).topic],name:D.students[0].firstName,phone:D.students[0].customFields.phone}),ids);
  assert.deepEqual(r,{t:['Облако 0','Облако 6','Здесь 7'],name:'Иван',phone:'89999999999'});
  assert.equal(state.payload.D.lessons.find(l=>l.id===ids[7]).topic,'Здесь 7');
  await page.evaluate(async()=>{await cloudSync();await cloudSync()});
  assert.equal(await page.locator('.merge-dialog').count(),0);
  assert.deepEqual(errors,[]);
 },
 async 'конфликты: удалённый и изменённый ученик — выбор решает, отметки не теряются'(){
  const {page}=await open();
  const r=await page.evaluate(()=>{
   const base={classes:[{id:'c'}],students:[{id:'s',classIds:['c'],firstName:'А'}],lessons:[{id:'l',classId:'c',attendance:{s:'+'},grades:{s:{value:'5'}}}]};
   const mine=JSON.parse(JSON.stringify(base)),theirs=JSON.parse(JSON.stringify(base));
   mine.students=[];mine.lessons[0].attendance={};mine.lessons[0].grades={};
   theirs.students[0].firstName='Б';
   const keep=mergeData(base,mine,theirs,'theirs').data,drop=mergeData(base,mine,theirs,'mine').data;
   return [keep.students.length,keep.lessons[0].grades.s.value,keep.lessons[0].attendance.s,drop.students.length,Object.keys(drop.lessons[0].grades||{}).length];
  });
  assert.deepEqual(r,[1,'5','+',0,0]);
 },
 async 'перевод: уроки и статистика по периодам, правка даты, отмена, повторный перевод'(){
  const {page,errors}=await open();
  await page.evaluate(()=>{
   D=defaultData();normalizeData();
   D.classes.push({id:'a',type:'class',name:'7А',customFields:{}},{id:'b',type:'class',name:'7Б',customFields:{}},{id:'v',type:'class',name:'7В',customFields:{}});
   D.students.push({id:'s',lastName:'Иванов',firstName:'Иван',classIds:['a'],status:'active',customFields:{}},{id:'p',lastName:'Петров',firstName:'Пётр',classIds:['b'],status:'active',customFields:{}});
   const lesson=(id,classId,date,grade)=>D.lessons.push({id,classId,date,topic:id,startTime:'09:00',endTime:'09:40',manuallyCompleted:true,customFields:{},materialIds:[],
    attendance:classId==='a'?{s:'+'}:{p:'+'},grades:grade?{s:{value:grade}}:{}});
   lesson('a1','a','2025-09-10','5');lesson('a2','a','2025-11-20','');lesson('b1','b','2025-09-10','');lesson('b2','b','2025-11-20','');
   save();
  });
  const look=()=>page.evaluate(()=>({
   now:['a','b','v'].map(c=>peopleGroup(c).some(s=>s.id==='s')?c:'').join(''),
   seen:['a1','a2','b1','b2'].filter(id=>{const l=L(id);return lessonRoster(l,people(l.classId,l.date)).some(s=>s.id==='s')}).join(' '),
   stats:(s=>[s.lessonsCount,s.gradesCount,s.attTotal])(studentStats('s')),copies:D.students.filter(s=>s.lastName==='Иванов').length}));
  await page.evaluate(()=>{openStudentPage('s')});
  await page.click('button:has-text("Перевести в другой класс") >> nth=0');
  await page.selectOption('.transfer-dialog [name=to]','b');
  await page.fill('.transfer-dialog [name=date]','2025-11-15');
  await page.click('.transfer-dialog button[type=submit]');
  await page.waitForSelector('.transfer-dialog',{state:'detached'});
  assert.deepEqual(await look(),{now:'b',seen:'a1 b2',stats:[2,1,2],copies:1});
  assert.match(await page.textContent('.study-history'),/7А.*Завершено.*7Б.*Текущий/s);
  await page.evaluate(()=>changeTransferDate(D.transfers[0].id,'2025-09-01'));
  assert.deepEqual(await look(),{now:'b',seen:'b1 b2',stats:[2,0,2],copies:1});
  assert.ok(await page.evaluate(()=>L('a1').grades.s.value==='5'),'оценка сохранена');
  await page.evaluate(()=>{changeTransferDate(D.transfers[0].id,'2025-11-15');applyTransfer('s','b','v','2025-12-01','')});
  assert.equal((await look()).now,'v');
  assert.match(await page.evaluate(()=>cancelTransfer(D.transfers[0].id)),/поздние/);
  assert.match(await page.evaluate(()=>transferError(P('s'),'v','a','2025-01-01')),/не может быть раньше/);
  await page.evaluate(()=>{cancelTransfer(D.transfers[1].id);cancelTransfer(D.transfers[0].id)});
  assert.deepEqual(await look(),{now:'a',seen:'a1 a2',stats:[2,1,2],copies:1});
  assert.deepEqual(errors,[]);
 },
 async 'вход: выход закрывает дневник, чужие записи другому аккаунту не уходят'(){
  const state={};
  const {page,errors}=await open({auth:false,ready:false,cloud:fakeCloud(state)});
  await fillGate(page,'a@example.com');
  await page.waitForSelector('html[data-ready]');
  await demo(page);
  await page.evaluate(async()=>{await cloudSync();await cloudSignOut()});
  await page.waitForSelector('#gate[open]');
  assert.equal(state.pushes.at(-1).user,'a@example.com');
  const before=state.pushes.length;
  Object.assign(state,{revision:0,payload:null}); /* у второго аккаунта облако пустое */
  /* отказ: остаёмся на входе, записи первого на месте */
  await fillGate(page,'b@example.com');
  await page.click('dialog.ui-dialog button:has-text("Отмена")');
  await page.waitForSelector('#gate .gate-msg.err');
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem(LS_KEY)).students.length>0));
  /* согласие: записи удаляются из браузера, страница начинается заново */
  await fillGate(page,'b@example.com');
  await Promise.all([page.waitForEvent('load'),page.click('dialog.ui-dialog button[value=ok]')]);
  await page.waitForSelector('html[data-ready]');
  assert.equal(await page.evaluate(()=>D.students.length),0);
  assert.equal(state.pushes.slice(before).some(p=>p.students>0),false);
  assert.deepEqual(errors,[]);
 },
 async 'облако: телефон получает данные, отправляет правки и не меняет режим репетитора'(){
  const state={revision:3};
  state.payload=JSON.parse(fs.readFileSync(path.join(ROOT,'demo-data.json'),'utf8'));
  state.payload.D.settings.tutorMode=true;
  const {page,errors}=await open({ready:false,url:'m/',cloud:fakeCloud(state)});
  await page.waitForFunction(()=>typeof D!=='undefined'&&D&&D.students.length>0&&cloudMeta().rev===3&&CLOUD.state==='idle');
  assert.equal(await page.evaluate(()=>D.settings.tutorMode),true);
  await page.evaluate(async()=>{save();await cloudSync()});
  assert.equal(state.pushes.at(-1).force,false);
  assert.equal(state.payload.D.settings.tutorMode,true);
  assert.deepEqual(errors,[]);
 },
 async 'облако: восстановленная копия заменяет облачные данные и лишние файлы'(){
  const state={revision:5,files:['old-file']};
  const {page,errors}=await open({cloud:fakeCloud(state)});
  await demo(page);
  state.pushes.length=0;state.deleted.length=0;state.revision=9;
  await page.evaluate(()=>{doRestore({files:[new File([JSON.stringify({app:'teacher-diary',version:3,D:{classes:[],students:[],lessons:[]},files:[]})],'b.json')],value:''})});
  await page.click('dialog.ui-dialog button[value=ok]');
  await page.waitForFunction(()=>cloudMeta().replace===0);
  assert.deepEqual(state.pushes.at(-1),{user:'',force:true,students:0});
  assert.deepEqual(state.deleted,['test/f/old-file']);
  assert.deepEqual(errors,[]);
 },
 async 'запуск: экран загрузки виден и затем исчезает'(){
  const {page,errors}=await open({ready:false});
  await page.waitForSelector('#boot-screen',{state:'attached'});
  await page.waitForSelector('html[data-ready]');
  await page.waitForSelector('#boot-screen',{state:'detached'});
  assert.equal(await page.evaluate(()=>document.getElementById('app').inert),false);
  assert.deepEqual(errors,[]);
 },
 async 'запуск: дневник ждёт асинхронного шага (будущее подключение к БД)'(){
  const {page}=await open();
  const held=await page.evaluate(async()=>{
   const screen=document.createElement('div');
   screen.innerHTML='<div id="boot-screen"><span id="boot-status"></span><span id="boot-bar"></span></div>';
   document.body.append(screen.firstChild);delete document.documentElement.dataset.ready;
   let release;const p=Boot.run([{text:'Ждём…',run:()=>new Promise(r=>release=r)}]);
   await new Promise(r=>setTimeout(r,900));
   const before=!!document.documentElement.dataset.ready;
   release();await p;
   return {before,after:!!document.documentElement.dataset.ready};
  });
  assert.deepEqual(held,{before:false,after:true});
 },
 async 'урок: оценка архивного и переведённого ученика не пропадает'(){
  for(const change of ['archive','transfer']){
   const {page}=await open();await demo(page);
   const t=await pickGraded(page);
   await page.evaluate(([t,change])=>{if(change==='archive')P(t.sid).status='archived';else P(t.sid).classIds=[];save();openLessonModal(t.lid);startEditLesson();saveLessonEdit()},[t,change]);
   const now=await page.evaluate(t=>({grade:(L(t.lid).grades[t.sid]||{}).value,att:L(t.lid).attendance[t.sid]}),t);
   assert.deepEqual(now,{grade:t.grade,att:t.att},change);
  }
 },
 async 'репетитор: урок архивного ученика не переходит к другому'(){
  const {page}=await open();await demo(page);
  const r=await page.evaluate(()=>{
   toggleTutorMode();
   const l=D.lessons.find(l=>l.tutor&&!l.archived&&P(l.classId)),sid=l.classId;
   P(sid).status='archived';save();openLessonModal(l.id);startEditLesson();saveLessonEdit();
   return {before:sid,after:L(l.id).classId};
  });
  assert.equal(r.after,r.before);
 },
 async 'XSS: вредная разметка не выполняется и не остаётся после правки'(){
  const {page}=await open();await demo(page);
  const r=await page.evaluate(async()=>{
   const bad='<p>текст</p><img src=x onerror="window.__x=1"><b onclick="window.__x=2">жирный</b>';
   const l=D.lessons.find(l=>!l.tutor);l.customFields.planText=bad;l.customFields.homework='<img src=x onerror="window.__x=3">';
   openLessonModal(l.id);startEditLesson();await new Promise(r=>setTimeout(r,300));saveLessonEdit();await new Promise(r=>setTimeout(r,300));
   return {x:window.__x||0,plan:L(l.id).customFields.planText};
  });
  assert.equal(r.x,0);
  assert.equal(r.plan,'<p>текст</p><b>жирный</b>');
 },
 async 'XSS: оценки и названия полей из файла не становятся разметкой'(){
  const {page}=await open();await demo(page);
  const x=await page.evaluate(async()=>{
   const bad='"\'><img src=x onerror="window.__x=1">';
   D.settings.fields.student[1].label=bad;
   const c=D.classes[0],l=D.lessons.find(l=>l.classId===c.id&&Object.keys(l.grades).length);
   Object.values(l.grades).forEach(g=>g.value=bad);
   openClass(c.id);S.tab='stats';render();openStudentPage(Object.keys(l.grades)[0]);goto('stats');openLessonModal(l.id);
   await new Promise(r=>setTimeout(r,400));
   return window.__x||0;
  });
  assert.equal(x,0);
 },
 async 'вставленные ссылки, таблицы и картинки переживают пересохранение'(){
  const {page}=await open();
  const values=['<p><a href="https://example.com/a">ссылка</a></p>','<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>','<div><img src="data:image/png;base64,iVBORw0KGgo="></div>'];
  const out=await page.evaluate(values=>values.map(v=>{
   const f={key:'k',type:'longtext'},box=document.createElement('div');
   box.innerHTML=customFieldInput('z',f,v);document.body.append(box);
   const first=readFieldValue(f,document.getElementById('z'));box.remove();return first;
  }),values);
  assert.match(out[0],/href="https:\/\/example\.com\/a"/);
  assert.equal(out[1],values[1]);
  assert.equal(out[2],values[2]);
 },
 async 'спецсимволы в больших полях не превращаются в &amp;'(){
  const {page}=await open();
  const r=await page.evaluate(()=>{
   goto('announcements');openAddAnnouncement();
   document.getElementById('an-text').focus();document.execCommand('insertText',false,'Задачи 1 & 2, x < 5');
   saveAnnouncement();
   D.announcements.push({id:'old',text:'А &amp;amp; Б &lt; В'});delete D.settings.textVersion;normalizeData();render();
   return {stored:D.announcements.map(a=>a.text),shown:[...document.querySelectorAll('.main .card .val')].map(n=>n.textContent)};
  });
  assert.deepEqual(r.stored,['Задачи 1 & 2, x < 5','А & Б < В']);
  assert.deepEqual(r.shown,r.stored);
 },
 async 'восстановление: неподходящий файл ничего не меняет'(){
  const {page,errors}=await open();await demo(page);
  const r=await page.evaluate(async()=>{
   const before=localStorage.getItem(LS_KEY),out=[];
   const good={id:'a',customFields:{}};
   for(const payload of [{foo:1},{D:{settings:{},students:[],classes:[]}},{D:{classes:[],students:[],lessons:[{id:'"><img>'}]}},
     {D:{classes:[good],students:[],lessons:[]},files:[{id:'f',data:'https://example.com/x'}]},{app:'other',D:{classes:[],students:[],lessons:[]}}]){
    try{await restoreFromPayload(payload);out.push('принят')}catch(err){out.push('отклонён')}
   }
   goto('home');
   return {out,same:localStorage.getItem(LS_KEY)===before,n:D.students.length};
  });
  assert.deepEqual(r.out,Array(5).fill('отклонён'));
  assert.ok(r.same&&r.n>0);assert.deepEqual(errors,[]);
 },
 async 'резервная копия вместе с файлом восстанавливается'(){
  const {page}=await open();await demo(page);
  await page.evaluate(async()=>{await fileStorePut('f1',new Blob(['привет'],{type:'text/plain'}));D.materials.push({id:'f1',filename:'a.txt',mimeType:'text/plain',size:12});save()});
  const [download]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>doBackup())]);
  const text=fs.readFileSync(await download.path(),'utf8');
  const r=await page.evaluate(async text=>{
   const n=[D.students.length,D.lessons.length];await fileStoreClear();D=defaultData();
   await restoreFromPayload(JSON.parse(text));
   return {same:String(n)===String([D.students.length,D.lessons.length]),file:await (await fileStoreGet('f1')).text()};
  },text);
  assert.deepEqual(r,{same:true,file:'привет'});
 },
 async 'две вкладки: записи не затирают друг друга'(){
  const {ctx,page}=await open();
  const other=await ctx.newPage();await other.goto('http://app.test/');await other.waitForSelector('html[data-ready]');
  const add=(p,id)=>p.evaluate(id=>{D.colleagues.push({id,customFields:{}});save()},id);
  await add(page,'tabA');await other.waitForFunction(()=>D.colleagues.some(c=>c.id==='tabA'));
  await add(other,'tabB');await page.waitForFunction(()=>D.colleagues.length===2);
  assert.deepEqual(await page.evaluate(()=>D.colleagues.map(c=>c.id)),['tabA','tabB']);
 },
 async 'даты считаются по местному времени'(){
  const {page}=await open();
  await page.clock.setFixedTime(new Date('2026-12-14T01:30:00+03:00'));
  assert.deepEqual(await page.evaluate(()=>[toISO(new Date()),mondayOf(toISO(new Date()))]),['2026-12-14','2026-12-14']);
 },
 async 'повреждённые данные не затираются'(){
  const raw='{"version":3,"students":[{"lastName":"Важный"';
  const {page}=await open({ready:false,before:`if(!sessionStorage.getItem('seeded')){localStorage.setItem('teacherDiaryV3',${JSON.stringify(raw)});sessionStorage.setItem('seeded','1')}`});
  await page.waitForSelector('.boot-failed');
  assert.equal(await page.evaluate(()=>{save();return localStorage.getItem(LS_KEY)}),raw);
  await page.click('button:has-text("Начать с пустым")');
  await page.click('.ui-dialog button[value="ok"]');
  await page.waitForSelector('html[data-ready]');
  const copies=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith(LS_KEY+'_corrupted_')).map(k=>localStorage.getItem(k)));
  assert.deepEqual(copies,[raw]);
 },
 async 'нет места: пользователь видит предупреждение'(){
  const {page}=await open();
  const r=await page.evaluate(()=>{
   const orig=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')};
   const ok=save(),shown=!!document.getElementById('save-error');
   Storage.prototype.setItem=orig;
   return {ok,shown,after:save(),hidden:!document.getElementById('save-error')};
  });
  assert.deepEqual(r,{ok:false,shown:true,after:true,hidden:true});
 },
 async 'просмотр файлов: PDF листается на сайте, а не в новой вкладке'(){
  const {ctx,page,errors}=await open();await demo(page);
  await page.evaluate(async b64=>{
   const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),now=new Date().toISOString();
   await fileStorePut('pdf1',new Blob([bin],{type:'application/pdf'}));
   D.documents.push({id:'pdf1',filename:'План.pdf',category:'Планы',mimeType:'application/pdf',size:bin.length,createdAt:now});
   await fileStorePut('pdf2',new Blob([bin],{type:'application/pdf'}));
   D.materials.push({id:'pdf2',filename:'Памятка.pdf',category:'Без категории',mimeType:'application/pdf',size:bin.length,createdAt:now});
   save();S.workTab='documents';goto('work');
  },makePdf(3).toString('base64'));
  await page.click('.wk-docs .wk-item:has-text("План.pdf") .ibtn[data-ic="eye"]');
  await page.waitForSelector('.fv .fv-page canvas');
  assert.equal(ctx.pages().length,1);
  assert.equal(await page.locator('.fv-page').count(),3);
  const px=await page.evaluate(()=>{const c=document.querySelector('.fv-page canvas'),g=c.getContext('2d'),at=(x,y)=>[...g.getImageData(x,y,1,1).data];return {mid:at(c.width>>1,c.height>>1),corner:at(3,3)}});
  assert.deepEqual(px,{mid:[0,0,0,255],corner:[255,255,255,255]});
  /* листание: на последней странице номер меняется; масштаб кнопкой; Esc закрывает */
  await page.evaluate(()=>{const b=document.querySelector('.fv-body');b.scrollTop=b.scrollHeight});
  await page.waitForFunction(()=>document.querySelector('.fv-pgin').value==='3');
  await page.waitForSelector('.fv-page:nth-child(3) canvas');
  await page.click('.fv-tools button[aria-label="Увеличить"]');
  assert.equal(await page.textContent('.fv-zoom'),'125%');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fv',{state:'detached'});
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('fv-lock')),false);
  /* тот же просмотрщик открывает материалы из библиотеки */
  await page.evaluate(()=>openMaterial('pdf2'));
  await page.waitForSelector('.fv .fv-page canvas');
  assert.equal(ctx.pages().length,1);
  assert.deepEqual(errors,[]);
 },
 async 'просмотр файлов: Word, текст в старой кодировке, неизвестный формат'(){
  const {page,errors}=await open();
  const docx=fs.readFileSync(path.join(__dirname,'fixtures','sample.docx')).toString('base64');
  const r=await page.evaluate(async b64=>{
   const wait=async sel=>{for(let i=0;i<150&&!document.querySelector(sel);i++)await new Promise(r=>setTimeout(r,50));return document.querySelector(sel)};
   const out={};
   openFileViewer({name:'Приказ.docx',blob:new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))])});
   const doc=await wait('.fv-doc');
   out.docx=doc?{text:doc.textContent,bold:!!doc.querySelector('strong'),cells:doc.querySelectorAll('td').length}:null;
   openFileViewer({name:'заметки.txt',type:'text/plain',blob:new Blob([new Uint8Array([0xCF,0xF0,0xE8,0xE2,0xE5,0xF2])])});
   out.txt=(await wait('.fv-text')).textContent;
   openFileViewer({name:'ведомость.xlsx',blob:new Blob(['x'])});
   out.other=(await wait('.fv-msg button')).closest('.fv-msg').textContent;
   fvClose();out.closed=!document.querySelector('.fv');
   return out;
  },docx);
  assert.ok(r.docx&&r.docx.text.includes('Приказ № 5')&&r.docx.bold&&r.docx.cells===4,JSON.stringify(r.docx));
  assert.equal(r.txt,'Привет');
  assert.ok(r.other.includes('Скачайте'));assert.ok(r.closed);
  assert.deepEqual(errors,[]);
 },
 async 'посещаемость: проценты только по проведённым урокам'(){
  const {page}=await open();
  const r=await page.evaluate(()=>{
   D.classes.push({id:'c',type:'class',name:'5А',customFields:{}});
   ['a','b','x','y'].forEach(id=>D.students.push({id,lastName:id,firstName:id,classIds:['c'],status:'active',customFields:{}}));
   const add=(id,date,attendance)=>D.lessons.push({id,date,startTime:'09:00',endTime:'09:40',classId:'c',attendance,grades:{},customFields:{},materialIds:[]});
   add('l1','2020-01-10',{a:'+',b:'+',x:'+',y:'+'}); /* 100% */
   add('l2','2020-01-11',{a:'н'});                   /* отмечен только отсутствующий: 75% */
   add('l3','2999-01-01',{a:'н',b:'н'});             /* ещё не проведён */
   add('l4','2020-01-12',{});                        /* не отмечали */
   const all=avgAttendance(groupLessons('c'));
   return {lessons:all.lessons,pct:all.pct,short:attendanceShort(all),a:studentStats('a').attendancePct,b:studentStats('b').attendancePct};
  });
  assert.deepEqual(r,{lessons:2,pct:87.5,short:'88%',a:50,b:100});
 },
 async 'окна подтверждения: свои, а не браузерные'(){
  const {page,errors,dialogs}=await open();await demo(page);
  const id=await page.evaluate(()=>{const c=D.classes[0];openClass(c.id);deleteClassConfirm(c.id);return c.id});
  await page.click('.ui-dialog button:has-text("Отмена")');
  assert.ok(await page.evaluate(id=>!!C(id),id));
  await page.evaluate(id=>{deleteClassConfirm(id)},id);
  await page.click('.ui-dialog button[value="ok"]');
  await page.waitForFunction(id=>!C(id),id);
  assert.deepEqual([dialogs,errors],[[],[]]);
 },
 async 'печать: период из нескольких четвертей и свои даты'(){
  const {page,errors}=await open();
  const r=await page.evaluate(()=>{
   D.settings.quarters=[1,2,3].map(n=>({id:'q'+n,name:n+' четверть',startDate:'2026-0'+n+'-01',endDate:'2026-0'+n+'-20'}));
   const st=printPeriodState('reports');
   const probe=()=>['2026-01-05','2026-02-05','2026-03-05'].map(d=>printPeriod('reports').has(d));
   st.mode='quarters';st.ids=['q1','q3'];const two=probe();
   st.mode='custom';st.from='2026-02-01';st.to='2026-02-28';const custom=probe();
   st.from='2026-03-01';const bad=!!printPeriod('reports').error;
   return {two,custom,bad};
  });
  assert.deepEqual(r,{two:[true,false,true],custom:[false,true,false],bad:true});
  assert.deepEqual(errors,[]);
 },
 async 'долгая загрузка: через 5 секунд ссылки на форму и Telegram'(){
  const {page}=await open({ready:false,block:/27-init\.js/});
  assert.equal(await page.isVisible('#boot-slow'),false);
  await page.waitForSelector('#boot-slow',{state:'visible',timeout:9000});
  assert.equal(await page.locator('#boot-slow a').count(),2);
 },
 async 'обратная связь: форма открывается внутри дневника, в том числе из подвала'(){
  const {ctx,page,errors}=await open();
  const src=()=>page.getAttribute('#modal iframe','src');
  await page.evaluate(()=>openFeedbackForm());
  assert.equal(await src(),'https://www.forms.nmchv.ru/form/TERRA12Q');
  await page.mouse.click(5,300);
  assert.equal(await page.locator('#modal iframe').count(),1);
  await page.evaluate(()=>closeModal());
  await page.evaluate(()=>document.querySelector('nmchv-footer').shadowRoot.querySelector('a[href*="TERRA12Q"]').click());
  assert.equal(await src(),'https://www.forms.nmchv.ru/form/TERRA12Q');
  assert.equal(ctx.pages().length,1);
  assert.deepEqual(errors,[]);
 },
 async 'все разделы открываются без ошибок в обоих режимах'(){
  const {page,errors}=await open();await demo(page);
  await page.evaluate(()=>{for(let i=0;i<2;i++){for(const [v] of navItems())goto(v);toggleTutorMode()}});
  assert.deepEqual(errors,[]);
 },
 async 'версия 1.1: буква зависит от того, где открыт дневник'(){
  const {page,errors}=await open();
  const r=await page.evaluate(()=>({cur:APP_CHANGELOG.filter(x=>x.current).map(x=>x.v),ver:APP_VERSION_LABEL}));
  assert.deepEqual(r.cur,['1.1']);
  assert.equal(r.ver,'1.1');
  await page.evaluate(()=>{S.view='settings';S.settingsTab='other';render()});
  assert.equal(await page.locator('.ver-current').count(),1);
  assert.deepEqual(errors,[]);
  const apps=[
   ['W1.1',{device:{userAgent:'Mozilla/5.0 (Windows NT 10.0) Electron/33.0.0'}}],
   ['P1.1',{before:()=>Object.defineProperty(navigator,'standalone',{value:true}),device:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'}}],
   ['A1.1',{before:()=>Object.defineProperty(document,'referrer',{get:()=>'android-app://com.teacherdiary.app/'})}]
  ];
  for(const [label,opts] of apps){
   const app=await open(opts);
   assert.equal(await app.page.evaluate(()=>APP_VERSION_LABEL),label);
  }
 },
 async 'тур: сам запускается после регистрации, проходит все шаги и возвращает на место'(){
  const {page,errors}=await open({tour:true,before:justRegistered});
  await page.waitForSelector('#tour',{timeout:5000});
  const total=await page.evaluate(()=>tour.steps.length);
  assert.ok(total>=15,'шагов мало: '+total);
  const views=new Set();
  for(let i=0;i<total;i++){
   await page.waitForTimeout(650);
   const info=await page.evaluate(()=>{
    const g=tour.guide.getBoundingClientRect();
    return {i:tour.i,title:tour.layer.querySelector('.tour-title').textContent,view:S.view,
     inside:g.left>=0&&g.top>=0&&g.right<=innerWidth+1&&g.bottom<=innerHeight+1,
     text:tour.layer.querySelector('.tour-text').textContent.length};
   });
   assert.equal(info.i,i);
   assert.ok(info.title&&info.text>20,'пустой шаг '+i);
   assert.ok(info.inside,'подсказка вылезла за экран на шаге '+i+' «'+info.title+'»');
   views.add(info.view);
   await page.click('.tour-next');
  }
  assert.equal(await page.locator('#tour').count(),0);
  assert.equal(await page.evaluate(()=>S.view),'home');
  assert.equal(await page.evaluate(()=>localStorage.getItem('teacher-diary-tour')),'seen');
  assert.equal(await page.evaluate(()=>document.body.classList.contains('tour-open')),false);
  for(const v of ['home','students','stats','settings'])assert.ok(views.has(v),'тур не заходил в раздел '+v);
  assert.deepEqual(errors,[]);
 },
 async 'тур: Esc закрывает его, и после перезагрузки он сам больше не появляется'(){
  const {page,errors}=await open({tour:true,before:justRegistered});
  await page.waitForSelector('#tour',{timeout:5000});
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>tour.i),1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#tour').count(),0);
  await page.reload();await page.waitForSelector('html[data-ready]');
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('#tour').count(),0);
  assert.deepEqual(errors,[]);
 },
 async 'тур: у пользователя с данными сам не запускается, но включается кнопкой в Настройки → Другое'(){
  const before=()=>localStorage.setItem('teacherDiaryV3',JSON.stringify({version:3,classes:[{id:'c1',name:'5А',type:'class'}]}));
  const {page,errors}=await open({before,tour:true});
  await page.waitForTimeout(2200);
  assert.equal(await page.locator('#tour').count(),0);
  await page.evaluate(()=>{S.view='settings';S.settingsTab='other';render()});
  await page.click('text=Показать, как пользоваться');
  await page.waitForSelector('#tour');
  assert.equal(await page.evaluate(()=>S.view),'home');
  while(await page.locator('#tour').count()){
   if(await page.evaluate(()=>tour.i===tour.steps.length-1)){
    assert.equal(await page.evaluate(()=>S.view+'/'+S.settingsTab),'settings/other');
    assert.ok(await page.locator('.tour-anchor').count());
   }
   await page.click('.tour-next');await page.waitForTimeout(80);
  }
  assert.equal(await page.evaluate(()=>S.view+'/'+S.settingsTab),'settings/other');
  assert.deepEqual(errors,[]);
 },
 async 'тур: в режиме репетитора идёт по его разделам'(){
  const before=()=>{localStorage.setItem('teacherDiaryV3',JSON.stringify({version:3,settings:{tutorMode:true}}));if(!localStorage.getItem('teacher-diary-tour'))localStorage.setItem('teacher-diary-tour-new','t@example.com')};
  const {page,errors}=await open({before,tour:true});
  await page.waitForSelector('#tour',{timeout:5000});
  const titles=await page.evaluate(()=>tour.steps.map(s=>s.title));
  assert.ok(titles.includes('Оплаты'));
  assert.ok(!titles.includes('Объявления'));
  while(await page.locator('#tour').count()){await page.click('.tour-next');await page.waitForTimeout(80)}
  assert.equal(await page.evaluate(()=>S.tutorMode),true);
  assert.deepEqual(errors,[]);
 },
 async 'регистрация: без отметок о документах аккаунт не создать, затем сразу экскурсия с кнопками звука и снега'(){
  for(const url of ['','m/']){
   const state={};
   const {page,errors}=await open({auth:false,ready:false,url,tour:true,cloud:fakeCloud(state)});
   await page.waitForSelector('#gate[open]');
   await page.click('#gate [data-mode=up]');
   assert.equal(await page.locator('#gate [data-agree]').count(),3);
   await page.fill('#gate [name=email]','new@example.com');
   await page.fill('#gate [name=password]','password1');
   await page.check('#gate [data-agree=terms]');
   await page.click('#gate .gate-go');
   await page.waitForSelector('#gate .gate-msg.err');
   await page.click('#gate .gate-vk');
   assert.match(await page.textContent('#gate .gate-msg'),/отметьте/);
   assert.ok(!state.user,'аккаунт создан без согласия');
   await page.click('#gate [data-doc=privacy]');
   await page.waitForFunction(()=>/Ничего не найдено/.test(document.querySelector('.gate-doc').textContent));
   await page.click('.gate-doc .gate-go');
   await page.waitForSelector('.gate-doc',{state:'detached'});
   await page.check('#gate [data-agree=privacy]');
   await page.check('#gate [data-agree=consent]');
   await page.click('#gate .gate-go');
   await page.waitForSelector('#tour',{timeout:8000});
   assert.equal(state.user,'new@example.com');
   const total=await page.evaluate(()=>tour.steps.length);
   for(let i=0;i<total-1;i++){
    assert.equal(await page.isVisible('.tour-extra'),false);
    await page.click('.tour-next');await page.waitForTimeout(650);
    assert.ok(await page.evaluate(()=>{const g=tour.guide.getBoundingClientRect();return g.left>=0&&g.top>=0&&g.right<=innerWidth+1&&g.bottom<=innerHeight+1}),'подсказка вылезла за экран');
   }
   assert.equal(await page.isVisible('.tour-extra'),true);
   for(const [key,read] of [['sound','soundEnabled()'],['snow','snowEnabled()']]){
    const was=await page.evaluate(read);
    await page.click('[data-extra='+key+']');
    assert.equal(await page.evaluate(read),!was);
    assert.match(await page.textContent('[data-extra='+key+']'),was?/Включить/:/Выключить/);
   }
   await page.click('.tour-next');
   assert.equal(await page.locator('#tour').count(),0);
   await page.reload();await page.waitForSelector('html[data-ready]');
   await page.waitForTimeout(2000);
   assert.equal(await page.locator('#tour').count(),0);
   assert.deepEqual(errors,[]);
  }
 },
 async 'звуки и кастомизация: выключатель в настройках, отдельной вкладки журнала версий нет'(){
  const {page,errors}=await open({before:()=>{window.__notes=0;const C=window.AudioContext,make=C.prototype.createOscillator;C.prototype.createOscillator=function(){window.__notes++;return make.call(this)}}});
  await page.evaluate(()=>{S.view='settings';S.settingsTab='appearance';render()});
  const tabs=await page.locator('.settings-tabs [role=tab]').allInnerTexts();
  assert.ok(tabs.includes('Кастомизация'));
  assert.ok(!tabs.includes('Журнал версий'));
  await page.click('.settings-tabs [role=tab]:has-text("Другое")');
  assert.ok(await page.evaluate(()=>__notes)>0,'кнопка без звука');
  await page.click('.settings-tabs [role=tab]:has-text("Кастомизация")');
  await page.click('text=Звуки кнопок и действий');
  const was=await page.evaluate(()=>__notes);
  await page.click('.settings-tabs [role=tab]:has-text("Другое")');
  assert.equal(await page.evaluate(()=>__notes),was);
  assert.equal(await page.evaluate(()=>localStorage.getItem('teacher-diary-sound')),'off');
  assert.deepEqual(errors,[]);
 },
 async 'почта: сброшенное подтверждение замечается при запуске'(){
  for(const url of ['','m/']){
   const base=fakeCloud({});
   const cloud=async route=>{
    if(route.request().method()!=='OPTIONS'&&new URL(route.request().url()).pathname.endsWith('account_status'))
     return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({confirmed:false,deadline:new Date(Date.now()+3*864e5).toISOString()})});
    return base(route);
   };
   const before=()=>localStorage.setItem('teacher-diary-account',JSON.stringify({uid:'test',confirmed:true}));
   const {page,errors}=await open({url,cloud,before});
   await page.waitForSelector('#confirm-bar [name=code]');
   assert.deepEqual(errors,[]);
  }
 },
 async 'город для погоды: поиск по слову, выбор из подсказок и погода по координатам найденного места'(){
  const seen={geo:[],forecast:[]};
  const api=route=>{
   const u=new URL(route.request().url());
   if(u.host.startsWith('geocoding-api')){
    const q=u.searchParams.get('name');seen.geo.push(q);
    const all=[{name:'Томск',admin1:'Томская область',country:'Россия',latitude:56.4977,longitude:84.9744},
     {name:'Томск',admin1:'Томская область',country:'Россия',latitude:56.4977,longitude:84.9744},
     {name:'Томское',admin1:'Алтайский край',country:'Россия',latitude:52.1,longitude:83.2}];
    return route.fulfill({contentType:'application/json',body:JSON.stringify(/^том/i.test(q)?{results:all}:{})});
   }
   seen.forecast.push(u.searchParams.get('latitude')+','+u.searchParams.get('longitude'));
   return route.fulfill({contentType:'application/json',body:JSON.stringify({current:{time:'2026-12-18T12:00',temperature_2m:-7.4,apparent_temperature:-12,weather_code:3,is_day:1},hourly:{},daily:{}})});
  };
  const {page,errors}=await open({api});
  await page.evaluate(()=>{S.view='settings';S.settingsTab='appearance';S.settingsOpen={'Городдляпогоды':true};render()});
  const input=page.locator('#weather-city');
  await input.waitFor();
  assert.equal(await page.locator('select#weather-city').count(),0,'остался выпадающий список');
  /* слишком короткий запрос не уходит в сеть */
  await input.fill('т');await page.waitForTimeout(450);
  assert.equal(seen.geo.length,0);
  await input.fill('');
  await input.pressSequentially('томс');
  await page.waitForSelector('#weather-city-list li');
  const items=await page.locator('#weather-city-list li').allTextContents();
  assert.equal(items.length,2,'дубли не схлопнулись: '+items);
  assert.match(items[0],/Томск.*Томская область, Россия/);
  assert.equal(seen.geo.length,1,'запросы не объединились: '+seen.geo);
  /* выбор с клавиатуры */
  await input.press('ArrowDown');await input.press('Enter');
  await page.waitForFunction(()=>D.settings.weatherCity==='Томск');
  const r=await page.evaluate(()=>({place:D.settings.weatherPlace,cur:document.querySelector('.city-current').textContent,key:weatherKey()}));
  assert.deepEqual([r.place.lat,r.place.lon],[56.4977,84.9744]);
  assert.match(r.cur,/Томск/);
  await page.waitForFunction(()=>S.weather&&S.weather.key==='56.498,84.974');
  assert.ok(seen.forecast.includes('56.4977,84.9744'),'прогноз запрошен не по координатам города: '+seen.forecast);
  /* на главной видна температура этого города */
  await page.evaluate(()=>{S.view='home';render()});
  const home=await page.locator('.home-weather').textContent();
  assert.match(home,/−7°|-7°/);assert.match(home,/Томск/);
  /* ничего не найдено */
  await page.evaluate(()=>{S.view='settings';S.settingsTab='appearance';S.settingsOpen={'Городдляпогоды':true};render()});
  await page.locator('#weather-city').fill('ъъъъ');
  await page.waitForFunction(()=>/Ничего не найдено/.test(document.getElementById('weather-city-hint').textContent));
  assert.equal(await page.locator('#weather-city-list li').count(),0);
  assert.deepEqual(errors,[]);
 },
 async 'город для погоды: без связи поиск идёт по встроенному списку, старые данные не ломаются'(){
  const before=()=>localStorage.setItem('teacherDiaryV3',JSON.stringify({version:3,settings:{weatherCity:'Казань'}}));
  const {page,errors}=await open({before});
  assert.equal(await page.evaluate(()=>weatherPlace().lat),55.7887,'город из старых данных должен находиться по названию');
  await page.evaluate(()=>{S.view='settings';S.settingsTab='appearance';S.settingsOpen={'Городдляпогоды':true};render()});
  await page.locator('#weather-city').fill('сама');
  await page.waitForSelector('#weather-city-list li');
  assert.match(await page.locator('#weather-city-list li').first().textContent(),/Самара/);
  assert.match(await page.locator('#weather-city-hint').textContent(),/Нет связи/);
  await page.locator('#weather-city-list li').first().click();
  await page.waitForFunction(()=>D.settings.weatherCity==='Самара');
  /* демо-данные не сбрасывают выбранный город */
  await page.evaluate(async()=>{await restoreDemoData()});
  assert.equal(await page.evaluate(()=>D.settings.weatherCity),'Самара');
  assert.equal(await page.evaluate(()=>weatherPlace().lat),53.1959);
  /* испорченные координаты в копии не ломают погоду */
  await page.evaluate(()=>{D.settings.weatherPlace={name:'Самара',lat:'x',lon:999}});
  assert.equal(await page.evaluate(()=>weatherPlace().lat),53.1959);
  assert.deepEqual(errors,[]);
 },
 async 'часовой пояс: «сегодня» и «идёт урок» считаются по выбранному поясу'(){
  const {page,errors}=await open();
  await page.clock.setFixedTime(new Date('2026-12-14T01:30:00+03:00'));
  const r=await page.evaluate(()=>{
   const lesson={id:'t1',date:'2026-12-14',startTime:'08:00',endTime:'09:00',classId:'c',attendance:{},grades:{},customFields:{},materialIds:[]};
   const out={};
   D.settings.timezone='Asia/Vladivostok'; /* UTC+10: уже 08:30 14 декабря */
   out.vlad=[toISO(appNow()),fmtClockTime(appNow()),lessonHasOccurred(lesson)];
   D.settings.timezone='America/New_York'; /* UTC−5: ещё 17:30 13 декабря */
   out.ny=[toISO(appNow()),fmtClockTime(appNow()),lessonHasOccurred(lesson)];
   D.settings.timezone='Не/Пояс'; /* испорченное значение — как на устройстве */
   out.bad=[appTz(),toISO(appNow())];
   D.settings.timezone='';
   out.dev=toISO(appNow());
   return out;
  });
  assert.deepEqual(r,{vlad:[ '2026-12-14','08:30',false ],ny:[ '2026-12-13','17:30',false ],bad:['', '2026-12-14'],dev:'2026-12-14'});
  assert.deepEqual(errors,[]);
 },
 async 'часовой пояс: пересчёт времени между поясами и переход через полночь'(){
  const {page}=await open();
  const r=await page.evaluate(()=>[
   convertWall('2026-12-14','18:00','Europe/Moscow','Asia/Novosibirsk'),
   convertWall('2026-12-14','18:00','Europe/Moscow','Asia/Vladivostok'),
   convertWall('2026-12-14','01:00','Europe/Moscow','America/New_York'),
   convertWall('2026-07-01','12:00','Europe/London','Asia/Kolkata')
  ]);
  assert.deepEqual(r,[
   {date:'2026-12-14',time:'22:00',dayShift:0},
   {date:'2026-12-15',time:'01:00',dayShift:1},
   {date:'2026-12-13',time:'17:00',dayShift:-1},
   {date:'2026-07-01',time:'16:30',dayShift:0}
  ]);
 },
 async 'часовой пояс: настройка, время ученика у репетитора и текст для родителей'(){
  const {page,errors}=await open();
  await page.evaluate(()=>{
   S.tutorMode=true;D.settings.tutorMode=true;
   D.students.push({id:'st',tutor:true,lastName:'Петров',firstName:'Пётр',classIds:[],status:'active',customFields:{},tutorInfo:{tz:'Asia/Novosibirsk'}});
   D.lessons.push({id:'tl',tutor:true,classId:'st',date:'2999-03-02',startTime:'18:00',endTime:'19:00',topic:'',attendance:{},grades:{},customFields:{},materialIds:[]});
   save();goto('settings');
  });
  await page.click('.settings-head:has-text("Часовой пояс")');
  await page.waitForSelector('#app-tz',{state:'visible'});
  await page.selectOption('#app-tz','Europe/Moscow');
  assert.equal(await page.evaluate(()=>D.settings.timezone),'Europe/Moscow');
  const r=await page.evaluate(()=>{
   const l=L('tl'),i=lessonStudentTime(l);
   openLessonModal('tl');
   const modal=document.getElementById('modal').textContent;
   closeModal();
   S.studentId='st';S.view='student';render();
   const card=document.querySelector('.tu-shead').textContent;
   D.students[0].tutorInfo.tz='Europe/Moscow'; /* тот же пояс — ничего лишнего */
   save();
   return {time:i.time,end:i.end,city:i.city,modal:/у ученика 22:00–23:00/.test(modal),card:/Новосибирск/.test(card),same:lessonStudentTime(l)};
  });
  assert.deepEqual(r,{time:'22:00',end:'23:00',city:'Новосибирск',modal:true,card:true,same:null});
  assert.deepEqual(errors,[]);
 },
 async 'большой список учеников: строки выводятся порциями, расчёт быстрый, выбор не тормозит'(){
  const {page,errors}=await open();
  const r=await page.evaluate(()=>{
   D.classes.push({id:'big',type:'class',name:'11А',customFields:{}});
   for(let i=0;i<1500;i++)D.students.push({id:'s'+i,lastName:'Ф'+String(i).padStart(4,'0'),firstName:'И',classIds:['big'],status:'active',customFields:{}});
   for(let n=0;n<300;n++){
    const att={};for(let i=0;i<1500;i+=7)att['s'+((i+n)%1500)]='н';
    const grades={};for(let i=0;i<30;i++)grades['s'+((i*50+n)%1500)]={value:String(3+(i%3))};
    D.lessons.push({id:'l'+n,date:'2020-01-'+String(1+n%28).padStart(2,'0'),startTime:'09:00',endTime:'09:40',classId:'big',attendance:att,grades,customFields:{},materialIds:[]});
   }
   S.view='students';
   const t0=performance.now();render();const ms=performance.now()-t0;
   const rows=document.querySelectorAll('#student-table .student-select').length;
   const more=!!document.querySelector('#student-table~.toolbar button');
   return {ms,rows,more,ids:S.stIds['student-table'].length,att:studentStats('s5').attendancePct,absences:studentStats('s5').absences};
  });
  assert.ok(r.ms<4000,'список учеников рисуется слишком долго: '+Math.round(r.ms)+' мс');
  assert.deepEqual([r.rows,r.more,r.ids],[100,true,1500]);
  assert.ok(r.absences>0&&r.att<100);
  /* «выбрать всех» отмечает всех 1500, а не только показанные; кнопка обновляется без перерисовки */
  await page.click('#student-table-all');
  assert.deepEqual(await page.evaluate(()=>[S.selectedStudentIds.size,document.querySelector('button[onclick="deleteSelectedStudents()"]').textContent]),[1500,'Удалить выбранных (1500)']);
  /* «показать ещё» добавляет порцию; поиск сужает список и возвращает первую страницу */
  await page.click('button:has-text("Показать ещё")');
  assert.equal(await page.evaluate(()=>document.querySelectorAll('#student-table .student-select').length),200);
  await page.fill('input[placeholder="Поиск по ФИО"]','Ф0042');
  await page.waitForFunction(()=>document.querySelectorAll('#student-table .student-select').length===1);
  assert.deepEqual(errors,[]);
 },
 async 'кабинет: на всю ширину, профиль сохраняется, любимых разделов нет'(){
  const {page,errors}=await open({cloud:fakeCloud()});
  await page.setViewportSize({width:1600,height:900});
  await page.evaluate(()=>goto('account'));
  const w=await page.evaluate(()=>[document.querySelector('.acc').offsetWidth,document.querySelector('.main').clientWidth-60]);
  assert.ok(w[0]>=w[1]-2,'кабинет уже страницы: '+w);
  await page.waitForSelector('.acc-dl',{state:'attached'});
  assert.equal(await page.evaluate(()=>document.querySelector('.main').textContent.includes('Любимые разделы')),false);
  await page.click('.acc-tabs button:has-text("Профиль")');
  for(const [k,v] of [['teacherName','Иванова Мария'],['schoolName','Школа № 1'],['phone','+7 900']]){
   await page.fill('#prof-'+k,v);await page.locator('#prof-'+k).blur();
  }
  assert.deepEqual(await page.evaluate(()=>[D.settings.teacherName,D.settings.schoolName,D.settings.profile.phone]),['Иванова Мария','Школа № 1','+7 900']);
  assert.deepEqual(errors,[]);
 },
 async 'кабинет: разделы данных удаляются по отдельности'(){
  const {page,errors}=await open();await demo(page);
  const count=()=>page.evaluate(()=>({lessons:D.lessons.length,students:D.students.length,classes:D.classes.length,colleagues:D.colleagues.length}));
  const del=async part=>{
   await page.evaluate(()=>{S.accTab='data';goto('account')});
   await page.click('[data-del="'+part+'"]');
   await page.click('dialog.ui-dialog button[value=ok]');
   await page.waitForSelector('dialog.ui-dialog',{state:'detached'});
  };
  const start=await count();
  await del('colleagues');
  assert.deepEqual(await count(),{...start,colleagues:0});
  await del('lessons');
  assert.deepEqual(await count(),{...start,colleagues:0,lessons:0});
  await del('classes');await del('students');
  assert.deepEqual(await count(),{lessons:0,students:0,classes:0,colleagues:0});
  assert.deepEqual(errors,[]);
 },
 async 'кабинет: выключенное не уходит в облако и не пропадает при получении'(){
  const state={};
  const {page,errors}=await open({cloud:fakeCloud(state)});await demo(page);
  await page.evaluate(()=>{S.accTab='data';goto('account')});
  await page.click('[data-cloud="colleagues"]');
  await page.click('dialog.ui-dialog button[value=ok]');
  await page.waitForFunction(()=>(D.settings.cloudSkip||{}).colleagues&&CLOUD.state==='idle'&&!cloudMeta().dirty);
  assert.equal(state.payload.D.colleagues.length,0);
  assert.ok(state.payload.D.lessons.length>0);
  const before=await page.evaluate(()=>[D.colleagues.length,D.lessons.length]);
  assert.ok(before[0]>0);
  state.revision++; /* данные изменили на другом устройстве */
  await page.evaluate(()=>cloudSync());
  assert.deepEqual(await page.evaluate(()=>[D.colleagues.length,D.lessons.length]),before);
  /* без учеников и классов уроки в облаке храниться не могут */
  await page.click('[data-cloud="roster"]');
  await page.click('dialog.ui-dialog button[value=ok]');
  await page.waitForFunction(()=>CLOUD.state==='idle'&&!cloudMeta().dirty&&D.settings.cloudSkip.lessons);
  assert.deepEqual([state.payload.D.students.length,state.payload.D.lessons.length],[0,0]);
  assert.ok(await page.evaluate(()=>D.students.length>0&&D.lessons.length>0));
  assert.deepEqual(errors,[]);
 },
 async 'пароль меняется в отдельном окне, которое можно закрыть'(){
  const {page,errors}=await open({cloud:fakeCloud()});
  await page.evaluate(()=>goto('account'));
  await page.click('button:has-text("Сменить пароль")');
  await page.waitForSelector('#pw-dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pw-dialog',{state:'detached'});
  await page.click('button:has-text("Сменить пароль")');
  await page.fill('#pw-dialog [name=pass]','password1');
  await page.fill('#pw-dialog [name=again]','password2');
  await page.click('#pw-dialog [type=submit]');
  assert.match(await page.textContent('#pw-dialog .pw-msg'),/не совпадают/);
  await page.click('#pw-dialog [data-cancel]');
  await page.waitForSelector('#pw-dialog',{state:'detached'});
  assert.deepEqual(errors,[]);
 },
 async 'облако: правка уходит сразу, чужая подтягивается сама, открытая форма не затирается'(){
  const state={};
  const {page,errors}=await open({cloud:fakeCloud(state)});await demo(page);
  await page.evaluate(()=>save());
  await page.waitForFunction(()=>CLOUD.state==='idle'&&!cloudMeta().dirty,null,{timeout:5000});
  const pushes=state.pushes.length;
  assert.ok(pushes>0);
  /* служебная отметка ассистента не отправляет дневник заново */
  await page.evaluate(()=>cloudQuietSave());
  assert.equal(await page.evaluate(()=>cloudMeta().dirty),false);
  /* правка на «другом устройстве» */
  const remote=name=>{state.payload=JSON.parse(JSON.stringify(state.payload));state.payload.D.settings.schoolName=name;state.revision++};
  await page.evaluate(()=>openHomeConfig());
  remote('Школа 2');
  await page.waitForTimeout(6500);
  assert.notEqual(await page.evaluate(()=>D.settings.schoolName),'Школа 2','данные подменили под открытой формой');
  await page.evaluate(()=>closeModal());
  await page.waitForFunction(()=>D.settings.schoolName==='Школа 2',null,{timeout:12000});
  await page.waitForTimeout(2000);
  assert.equal(state.pushes.length,pushes,'полученное из облака отправилось обратно');
  assert.deepEqual(errors,[]);
 },
 async 'два устройства: правка с компьютера доходит до телефона и обратно'(){
  const state={},cloud=fakeCloud(state);
  const pc=await open({cloud});await demo(pc.page);await pc.page.evaluate(()=>save());
  await pc.page.waitForFunction(()=>CLOUD.state==='idle'&&!cloudMeta().dirty);
  const phone=await open({cloud,url:'m/',ready:false,device:{viewport:{width:390,height:800},hasTouch:true,isMobile:true}});
  await phone.page.waitForFunction(()=>typeof D!=='undefined'&&D&&D.students.length>0,null,{timeout:10000});
  await phone.page.evaluate(()=>{D.settings.schoolName='С телефона';save()});
  await pc.page.waitForFunction(()=>D.settings.schoolName==='С телефона',null,{timeout:12000});
  await pc.page.evaluate(()=>{D.settings.schoolName='С компьютера';save()});
  await phone.page.waitForFunction(()=>D.settings.schoolName==='С компьютера',null,{timeout:12000});
  assert.deepEqual(pc.errors.concat(phone.errors),[]);
 },
 async 'уведомление показывается на главной и пропадает после «Прочитано»'(){
  for(const url of ['','m/']){
   const state={},read=[];
   const base=fakeCloud(state);
   const cloud=route=>{
    const req=route.request(),p=new URL(req.url()).pathname;
    const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
    if(req.method()!=='OPTIONS'&&p.endsWith('get_notifications'))return json(read.length?[]:[{id:7,title:'С наступающим!',body:'<img src=x onerror=window.pwn=1>',createdAt:'2026-12-25T08:00:00Z'}]);
    if(req.method()!=='OPTIONS'&&p.endsWith('dismiss_notification')){read.push(req.postDataJSON().p_id);return json(null)}
    return base(route);
   };
   const {page,errors}=await open({cloud,url,ready:!url});
   await page.waitForSelector('.notice-card');
   assert.match(await page.textContent('.notice-card'),/С наступающим!/);
   assert.equal(await page.evaluate(()=>window.pwn),undefined);
   await page.click('.notice-card button');
   await page.waitForSelector('.notice-card',{state:'detached'});
   await page.waitForFunction(()=>!noticeStore().pending.length);
   assert.deepEqual(read,[7]);
   assert.deepEqual(errors,[]);
  }
 },
 async 'админ: вкладка есть только у супер-администратора'(){
  for(const admin of [false,true]){
   const base=fakeCloud();
   const cloud=route=>{
    const req=route.request(),p=new URL(req.url()).pathname;
    const json=o=>route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
    if(req.method()!=='OPTIONS'){
     if(p.endsWith('am_i_super_admin'))return json(admin);
     if(p.endsWith('admin_list_users'))return json([{id:'u1',email:'a@b.ru',name:'<b>Имя</b>',classes:1,students:2,lessons:3}]);
     if(p.endsWith('admin_list_notifications'))return json([]);
    }
    return base(route);
   };
   const {page,errors}=await open({cloud});
   await page.evaluate(()=>goto('account'));
   await page.waitForTimeout(800);
   const tab=page.locator('.acc-tabs button:has-text("Админ")');
   assert.equal(await tab.count(),admin?1:0);
   if(admin){
    await tab.click();
    await page.waitForSelector('#adm .acc-row');
    assert.match(await page.textContent('#adm'),/<b>Имя<\/b>/);
   }
   assert.deepEqual(errors,[]);
  }
 },
 async 'снег идёт, накапливается на карточках и выключается'(){
  const {page,errors}=await open();
  await page.waitForSelector('#snow');
  await page.waitForTimeout(4000);
  assert.ok(await page.evaluate(()=>Math.max(...snowState().snow)>2.5),'снег не накапливается');
  /* сугроб лежит внутри карточки и не смещается относительно неё при прокрутке */
  await demo(page);
  await page.evaluate(()=>goto('settings'));
  await page.waitForSelector('.main .card snow-cap');
  const gap=()=>page.evaluate(()=>{const c=document.querySelector('.main snow-cap');return c.closest('.card').getBoundingClientRect().top-c.getBoundingClientRect().bottom});
  const before=await gap();
  await page.evaluate(()=>document.querySelector('.main').scrollBy(0,200));
  assert.ok(Math.abs(await gap()-before)<.5,'сугроб отстаёт при прокрутке');
  /* и возвращается сразу после перерисовки экрана */
  assert.ok(await page.evaluate(async()=>{render();await null;return !!document.querySelector('.main .card snow-cap')}),'после перерисовки снег пропал на кадр');
  /* прирост снега меняет только контур: сам элемент и его картинка не пересоздаются */
  assert.ok(await page.evaluate(async()=>{
   const cap=document.querySelector('.main snow-cap'),path=cap.shadowRoot.querySelector('path'),d=path.getAttribute('d');
   await new Promise(r=>setTimeout(r,5000));
   return cap.isConnected&&cap.shadowRoot.querySelector('path')===path&&path.getAttribute('d')!==d&&!cap.style.backgroundImage;
  }),'сугроб пересоздаётся или не растёт');
  await page.click('.snow-toggle');
  assert.equal(await page.locator('#snow').count(),0);
  assert.equal(await page.locator('snow-cap').count(),0);
  await page.reload();await page.waitForSelector('html[data-ready]');
  assert.equal(await page.locator('#snow').count(),0);
  assert.deepEqual(errors,[]);
 },
 async 'слияние: правки с двух устройств объединяются, спор решает пользователь'(){
  const state={};
  const {page,errors}=await open({cloud:fakeCloud(state),auth:false,ready:false});
  await fillGate(page,'anna@example.com');await page.waitForSelector('html[data-ready]');
  await page.evaluate(()=>{D.students.push({id:'s1',lastName:'Первый',firstName:'Ученик',middleName:'',classIds:[],status:'active',customFields:{}});save()});
  await page.waitForFunction(()=>!cloudMeta().dirty&&cloudMeta().rev>0);
  /* «другое устройство»: новый ученик и отчество у прежнего; здесь в это же время — своя правка */
  const other=(change)=>{const p=JSON.parse(JSON.stringify(state.payload));change(p.D);state.payload=p;state.revision++};
  other(d=>{d.students[0].middleName='Оттуда';d.students.push({id:'s2',lastName:'Второй',firstName:'Ученик',classIds:[],status:'active',customFields:{}})});
  await page.evaluate(()=>{P('s1').firstName='Здешний';save()});
  await page.waitForFunction(()=>!cloudMeta().dirty&&D.students.length===2);
  const r=await page.evaluate(()=>[P('s1').firstName,P('s1').middleName]);
  assert.deepEqual(r,['Здешний','Оттуда']);
  assert.equal(state.payload.D.students.length,2);
  assert.equal(await page.locator('dialog.ui-dialog').count(),0,'без спора вопрос не нужен');
  other(d=>{d.students[0].lastName='Облачный'});
  await page.evaluate(()=>{P('s1').lastName='Местный';save()});
  await page.click('.merge-all-mine');
  await page.click('.merge-apply');
  await page.waitForFunction(()=>!cloudMeta().dirty);
  assert.equal(state.payload.D.students.find(x=>x.id==='s1').lastName,'Местный');
  assert.deepEqual(errors,[]);
 },
 async 'слияние: удалённые в облаке данные не стирают записи на устройстве молча'(){
  const state={};
  const {page,errors}=await open({cloud:fakeCloud(state),auth:false,ready:false});
  await fillGate(page,'anna@example.com');await page.waitForSelector('html[data-ready]');
  await page.evaluate(()=>{D.students.push({id:'s1',lastName:'Первый',firstName:'Ученик',middleName:'',classIds:[],status:'active',customFields:{}});save()});
  await page.waitForFunction(()=>!cloudMeta().dirty&&cloudMeta().rev>0);
  state.payload={app:'teacher-diary',version:3,D:{classes:[],students:[],lessons:[],settings:{}}};state.revision=0;
  await page.evaluate(()=>{window._m=cloudMerge().catch(()=>{})});
  await page.click('dialog.ui-dialog button:has-text("Отмена")');
  await page.click('dialog.ui-dialog button:has-text("Отмена")');
  await page.evaluate(()=>window._m);
  assert.equal(await page.evaluate(()=>D.students.length),1);
  assert.deepEqual(errors,[]);
 },
 async 'слияние: удаление и правка, повторяющиеся id, осиротевший урок'(){
  const {page}=await open();
  const r=await page.evaluate(()=>{
   const st=(id,n)=>({id,firstName:n,classIds:[]});
   const base={classes:[{id:'c',name:'5А'}],students:[st('a','А'),st('b','Б')],lessons:[],workTasks:[{id:'w',t:1},{id:'w',t:2}]};
   const mine=JSON.parse(JSON.stringify(base)),theirs=JSON.parse(JSON.stringify(base));
   mine.students=[st('b','Б2')];                  /* удалили А, поправили Б */
   theirs.students=[st('a','А')];                 /* удалили Б */
   theirs.classes=[];
   mine.lessons.push({id:'l',classId:'c'});
   mine.workTasks.push({id:'x',t:3});
   const m=mergeData(base,mine,theirs);
   return {s:m.data.students.map(x=>x.firstName),c:m.data.classes.length,w:m.data.workTasks.length,n:m.conflicts.length,
    del:mergeData(base,mine,theirs,'theirs').data.students.length};
  });
  assert.deepEqual(r,{s:['Б2'],c:1,w:3,n:1,del:0});
 },
 async 'таблицы: выгрузка читается обратно, импорт из CSV не дублирует'(){
  const {page,errors}=await open();
  await demo(page);
  const r=await page.evaluate(async()=>{
   const rows=await readXlsx(await xlsxBlob([studentSheets()]).arrayBuffer());
   const before=D.students.length,again=importStudents(parseStudentRows(rows).list,[],false);
   const csv='Фамилия;Имя;Класс;Дата рождения\n"Новиков";Пётр;5 а;01.02.2015\nОрлова;Инна;12Я;31.02.2015\n;безфамилии;;\n';
   const parsed=parseStudentRows(readCsv(new TextEncoder().encode(csv).buffer));
   const first=importStudents(parsed.list,[],true),second=importStudents(parsed.list,[],true);
   const s=D.students.filter(x=>x.lastName==='Новиков').at(-1);
   return {added:again.added,n:D.students.length-before,first:first.added,second:second.added,classes:first.newClasses,
    date:s.customFields.birthDate,cls:C(s.classIds[0]).name,bad:parsed.badDates,skipped:parsed.skipped};
  });
  assert.deepEqual(r,{added:0,n:2,first:2,second:0,classes:['12Я'],date:'2015-02-01',cls:'5А',bad:1,skipped:1});
  await page.evaluate(()=>goto('students'));
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('button:has-text("Выгрузить в Excel")')]);
  assert.match(dl.suggestedFilename(),/\.xlsx$/);
  await dl.saveAs('/tmp/export.xlsx');
  await page.click('button:has-text("Импорт из файла")');
  await page.setInputFiles('#import-file',{name:'a.csv',mimeType:'text/csv',buffer:Buffer.from('ФИО\nЖуков Олег\n')});
  await page.click('#import-go:not([disabled])');
  assert.ok(await page.evaluate(()=>D.students.some(s=>s.lastName==='Жуков')));
  assert.deepEqual(errors,[]);
 },
 async 'статистика: идёт без уведомлений и переключателей, без имён; выключенная не считается; сводка и Excel собираются'(){
  const {page,errors}=await open();
  await demo(page);
  const r=await page.evaluate(async()=>{
   researchStart();
   S.accTab='overview';goto('account');
   const visible=!!document.querySelector('#research-switch,#research-notice')||/исследован|апробац|статистику использования/i.test(document.body.innerText);
   const id=D.lessons.find(l=>!l.tutor).id,l=L(id);
   l.topic='';l.attendance={};l.manualStatus=null;l.manuallyCompleted=false;
   openLessonModal(id);researchTick();
   l.topic='Тема';l.attendance={x:'б'};save();
   const b=document.createElement('button');b.setAttribute('onclick',"goto('students')");b.textContent='Иванов Иван';document.body.appendChild(b);b.click();
   const x=researchLoad(),events=Object.values(x.days)[0].events,lesson=x.lessons[id];
   const data={participants:[{participant:1}],days:[{participant:1,day:toISO(appNow()),events,seconds:0,sessions:1}],
    items:[{participant:1,kind:'lesson',key:id,data:researchNumbers(lesson)}]};
   const sum=researchSummary(data),sheets=researchSheets(data);
   const html=researchUserHtml(data,D),xlsx=await readXlsx(await xlsxBlob(sheets).arrayBuffer());
   const leak=JSON.stringify(x).includes('Иванов');
   researchSet(false);researchCount('print');
   return {click:events['click:goto:students'],full:lesson.full,time:lesson.secondsToFull,done:sum.done.length,sheets:sheets.length,
    html:html.includes('всего в приложении'),head:xlsx[0][0],leak,visible,after:Object.keys(researchLoad().days).length};
  });
  assert.deepEqual(r,{click:1,full:1,time:5,done:1,sheets:9,html:true,head:'Участник',leak:false,visible:false,after:0});
  assert.deepEqual(errors,[]);
 },
 async 'часовой пояс: по порядку, по-русски, без повторов'(){
  const {page}=await open();
  const r=await page.evaluate(()=>['', 'Europe/Moscow','America/Toronto','Asia/Krasnoyarsk'].map(v=>{
   const d=document.createElement('div');d.innerHTML=tzSelectHtml('x',v,'Авто');
   const o=[...d.querySelectorAll('option')];
   return {v,selected:d.querySelector('select').value,labels:o.slice(1).map(x=>x.textContent)};
  }));
  for(const x of r){
   assert.equal(x.selected,x.v);
   const off=x.labels.map(l=>{const m=l.match(/^UTC([+−])(\d\d):(\d\d) — /);assert.ok(m,l);return (m[1]==='−'?-1:1)*(+m[2]*60+ +m[3])});
   assert.deepEqual(off,[...off].sort((a,b)=>a-b));
   assert.deepEqual([off[0],off.at(-1)],[-720,720]);
   assert.equal(new Set(x.labels).size,x.labels.length);
   assert.ok(!x.labels.some(l=>/[A-Za-z]/.test(l.slice(9))),'есть латиница');
  }
 }
};

(async()=>{
 /* без локали UTF-8 Chromium заменяет русское имя скачиваемого файла на «download» */
 browser=await chromium.launch({env:{...process.env,LC_ALL:'C.UTF-8'}});
 let failed=0;
 for(const [name,run] of Object.entries(tests)){
  try{await run();console.log('OK   '+name)}
  catch(err){failed++;console.log('FAIL '+name+'\n     '+err.message.split('\n').slice(0,6).join('\n     '))}
  for(const c of browser.contexts())await c.close();
 }
 await browser.close();
 console.log(failed?failed+' проверок не пройдено':'Все проверки пройдены');
 process.exit(failed?1:0);
})();
