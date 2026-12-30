/* ===================== ЗНАКОМСТВО С ДНЕВНИКОМ (ТУР) =====================
   Ассистент-помощник сам переходит по разделам и рассказывает, где что находится.
   Запуск: сам сразу после регистрации и кнопкой «Настройки → Другое» (на телефоне — «Ещё»).
   Общий файл полной и мобильной версий: мобильная задаёт свои шаги в window.TOUR_MOBILE_STEPS.
   Тур ничего не меняет в данных: он только открывает разделы и подсвечивает элементы,
   а в конце возвращает пользователя туда, где он был. */

/* Шаги. view — раздел, tab — вкладка настроек, target — что подсветить (селектор или функция),
   side — раскрыть боковую панель, alt — показать в ней классы и группы, open — раскрыть секции настроек (ключи как у settingsKey), full — подсвечивать блок целиком, даже если он высокий,
   section — заголовок берётся из названия раздела в меню, only — только для одного режима,
   tutor — другой текст для режима репетитора. Шаги разделов, которых нет в режиме, пропускаются. */
const TOUR_STEPS=[
 {view:'home',title:'Добро пожаловать!',text:()=>'Я — '+tourGuideName()+', ваш помощник. За минуту покажу, какие в дневнике есть разделы и как с ними работать. Листайте кнопками или стрелками ← → на клавиатуре, закрыть рассказ можно в любой момент (Esc).'},
 {only:'school',view:'home',target:'.home-header-card',title:'Главная: время, погода, учебный год',text:'Вверху — часы, погода вашего города и ход учебного года. Нажмите на погоду или на учебный год, чтобы открыть подробности.'},
 {only:'school',view:'home',target:'.ws-card',title:'Расписание недели',text:'Здесь расписание на неделю: стрелки в заголовке листают недели, а «Моё расписание» показывает вашу нагрузку по дням. Нажмите на урок — откроется его карточка: тема, план, домашнее задание, посещаемость и оценки. Из карточки можно «Начать урок» — режим для работы прямо в классе.'},
 {only:'school',view:'home',target:'.main .top .toolbar',title:'Быстрые действия',text:'«Новый урок» добавляет урок в расписание. «Настроить главную» — какие блоки показывать на этой странице и в каком порядке.'},
 {only:'tutor',view:'home',target:'.main .top',title:'Главная',text:'Главная — ваш рабочий стол: отсюда начинается день. Тут расписание занятий и быстрые действия.'},
 {view:'home',target:'.header-wrap',title:'Шапка сайта',text:'Переключатель «Учитель / Репетитор» меняет режим дневника, а кнопка справа — тему оформления. Для телефона есть отдельная версия — кнопка «Для телефона».'},
 {view:'home',side:true,target:'.side',title:'Панель разделов',text:'Слева — все разделы дневника. Панель раскрывается, когда вы наводите на неё курсор (на сенсорном экране — касанием).'},
 {only:'school',view:'home',side:true,alt:true,target:'.side',title:'Классы и группы',text:'Кнопка внизу панели переключает её на список классов и кружков. «+» добавляет новый класс, а по названию открывается карточка класса: расписание, ученики и посещаемость.'},
 {only:'tutor',view:'home',side:true,alt:true,target:'.side',title:'Ученики в панели',text:'Кнопка внизу панели переключает её на список ваших учеников — отсюда удобно открывать их карточки.'},
 {section:true,view:'students',text:'Единый список учеников и персональные карточки. Откройте ученика — увидите его оценки, посещаемость и заметки.'},
 {section:true,view:'finance',text:'Начисления за уроки, оплаты и долги учеников — всё в одном месте.'},
 {section:true,view:'search',text:'Поиск сразу по ученикам, урокам и материалам: начните вводить — результаты появятся мгновенно.'},
 {section:true,view:'stats',text:'Графики и сводки: успеваемость, посещаемость, сравнение классов. Период можно выбрать — вся история, четверть, месяц или свои даты. Здесь же появляются мои заметки.',tutor:'Нагрузка, успеваемость и доход за выбранный период.'},
 {section:true,view:'reports',text:'Печать ведомостей сразу по нескольким классам и кружкам. Внешний вид ведомости настраивается в редакторе, а результат можно сохранить в PDF или сразу отправить на печать.',tutor:'Соберите отчёт за период: его можно распечатать, сохранить в PDF или отправить текстом в мессенджер.'},
 {section:true,view:'materials',text:'Общая библиотека файлов и ссылок, сгруппированная по параллелям и категориям. Материал прикрепляется к уроку в один клик.'},
 {section:true,view:'library',text:'Готовые планы уроков. Составьте урок один раз, а потом ставьте его в расписание сразу нескольким классам.'},
 {section:true,view:'planning',text:'Календарно-тематическое планирование: уроки связываются с темами федеральной программы (доступны география, обществознание и история), и видно, какие темы уже пройдены.',tutor:'Планирование занятий и прохождение тем.'},
 {section:true,view:'announcements',text:'Сохраните объявление один раз и расставьте его на нужные уроки или на всю неделю — оно появится вверху режима урока.'},
 {section:true,view:'work',text:'Отдельное пространство для административных дел: совещания, задачи, коллеги и документы.',tutor:'Ваши задачи и документы.'},
 {section:true,view:'backup',target:'.bk',full:true,text:'Данные хранятся в вашем браузере, поэтому время от времени скачивайте резервную копию: она сохраняет всё, включая файлы материалов. Рядом с кнопкой резервной копии есть кнопка «Очистить всё»: она удаляет все данные разом, так что демонстрационные данные можно убрать одним нажатием и начать с чистого дневника. Учтите, что удаляется вообще всё, в том числе ваши собственные записи, поэтому свои данные сначала сохраните копией.'},
 {section:true,view:'settings',tab:'main',target:'.settings-page .set-hero',text:'Профиль, тема, расписание звонков, четверти, шкала оценок, свои поля для учеников и уроков — всё настраивается здесь. В «Другом» есть журнал версий: что нового в каждом выпуске.'},
 {view:'settings',tab:'assistant',open:['Ассистент'],target:'.settings-pane',title:'Ассистент — это я',text:'Меня можно перетаскивать по экрану, а щелчок по мне — новый совет. Здесь выбирают персонажа и частоту советов, а при желании меня можно выключить.'},
 {view:'settings',tab:'other',target:'.tour-anchor',title:'Рассказ можно повторить',text:'Если что-то забудется — зайдите в «Настройки → Другое» и нажмите «Показать, как пользоваться». А здесь можно сразу выбрать, нужны ли вам звуки и падающий снег.'}
];

let tour=null;
/* Показан ли рассказ, помним отдельно от данных дневника (как и выбранную тему):
   резервная копия и сброс данных на это не влияют. */
const TOUR_SEEN_KEY='teacher-diary-tour';
function tourSeen(){try{return localStorage.getItem(TOUR_SEEN_KEY)==='seen'}catch(err){return false}}
function tourMarkSeen(){try{localStorage.setItem(TOUR_SEEN_KEY,'seen')}catch(err){}}
function tourActive(){return !!tour}
function tourGuide(){return typeof assistantSettings==='function'&&ASSISTANT_CHARACTERS[assistantSettings().character]||ASSISTANT_CHARACTERS.dog}
function tourGuideName(){return tourGuide().name}

function tourSteps(){
 const mode=S.tutorMode?'tutor':'school',nav=window.TOUR_MOBILE_STEPS?[]:navItems();
 return (window.TOUR_MOBILE_STEPS||TOUR_STEPS).filter(s=>(!s.only||s.only===mode)&&(!s.section||nav.some(n=>n[0]===s.view))).map(s=>{
  const item=s.section?nav.find(n=>n[0]===s.view):null;
  const text=(S.tutorMode&&s.tutor)||(typeof s.text==='function'?s.text():s.text);
  return Object.assign({},s,{title:s.title||(item?item[1]:''),text});
 });
}

/* Что подсвечивать: заданный элемент или заголовок раздела. Нет на экране — null (подсказка по центру). */
function tourTarget(st){
 let t=st.target;
 if(t===undefined&&st.section)t=()=>document.querySelector('.main .top')||document.querySelector('.main > *');
 let el=null;
 try{el=typeof t==='function'?t():t?document.querySelector(t):null}catch(err){el=null}
 return el&&el.getClientRects().length?el:null;
}

function startTour(){
 if(tour)return;
 if(typeof EMBED!=='undefined'&&EMBED)return;
 if(document.body.classList.contains('present-open'))return;
 if(typeof closeModal==='function')closeModal();
 const layer=document.createElement('div');
 layer.id='tour';layer.className='tour nospot';
 layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-label','Знакомство с дневником');
 layer.innerHTML=
  '<div class="tour-block"></div><div class="tour-spot"></div>'+
  '<div class="tour-guide no-anim"><div class="tour-bubble">'+
   '<div class="tour-head"><div class="tour-char" aria-hidden="true"></div><div><div class="tour-prog"></div><h3 class="tour-title"></h3></div></div>'+
   '<p class="tour-text" aria-live="polite"></p>'+
   '<div class="tour-extra" hidden><button type="button" data-extra="sound"></button><button type="button" data-extra="snow"></button></div>'+
   '<div class="tour-bar" aria-hidden="true"><i></i></div>'+
   '<div class="tour-actions"><button type="button" class="tour-skip">Пропустить</button><span class="tour-gap"></span>'+
    '<button type="button" class="tour-prev">Назад</button><button type="button" class="primary tour-next">Далее</button></div>'+
  '</div></div>';
 const q=s=>layer.querySelector(s);
 tour={
  i:0,steps:tourSteps(),key:null,posTimer:null,layer,
  guide:q('.tour-guide'),spot:q('.tour-spot'),
  saved:{hash:location.hash,view:S.view,classId:S.classId,studentId:S.studentId,tab:S.tab,settingsTab:S.settingsTab,alt:typeof altNav!=='undefined'&&altNav,open:S.settingsOpen?Object.assign({},S.settingsOpen):undefined}
 };
 /* клики и прокрутка не должны доходить до страницы под рассказом; без этого
    боковая панель закрылась бы от нажатия на кнопку «Далее» */
 layer.addEventListener('pointerdown',ev=>ev.stopPropagation());
 layer.addEventListener('wheel',ev=>ev.preventDefault(),{passive:false});
 q('.tour-skip').onclick=()=>tourEnd();
 q('.tour-prev').onclick=()=>tourGo(-1);
 q('.tour-next').onclick=()=>tourGo(1);
 q('[data-extra=sound]').onclick=()=>{toggleSound();tourExtras()};
 q('[data-extra=snow]').onclick=()=>{toggleSnow();tourExtras()};
 document.body.appendChild(layer);
 document.body.classList.add('tour-open');
 document.addEventListener('keydown',tourKey,true);
 document.addEventListener('focusin',tourFocusGuard,true);
 window.addEventListener('resize',tourOnResize);
 tourShow(0,true);
}

function tourGo(d){
 if(!tour)return;
 const n=tour.i+d;
 if(n>=tour.steps.length){tourEnd();return}
 if(n<0)return;
 tourShow(n,false);
}

function tourKey(ev){
 if(!tour)return;
 if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();tourEnd()}
 else if(ev.key==='ArrowRight'){ev.preventDefault();ev.stopPropagation();tourGo(1)}
 else if(ev.key==='ArrowLeft'){ev.preventDefault();ev.stopPropagation();tourGo(-1)}
}
function tourFocusGuard(ev){
 if(tour&&!tour.layer.contains(ev.target)){const b=tour.layer.querySelector('.tour-next');if(b)b.focus({preventScroll:true})}
}
function tourOnResize(){tourPlace(false)}

/* Кнопки последнего шага: подпись говорит, что произойдёт по нажатию. */
function tourExtras(){
 if(!tour)return;
 const q=k=>tour.layer.querySelector('[data-extra='+k+']');
 q('sound').textContent=soundEnabled()?'🔊 Выключить звук':'🔇 Включить звук';
 q('snow').textContent=snowEnabled()?'❄ Выключить снежинки':'❄ Включить снежинки';
}

/* Открывает раздел шага. Ошибка в одном разделе не должна ломать весь рассказ. */
function tourNavigate(st){
 const t=tour;
 try{
  if(window.TOUR_MOBILE_STEPS){if(location.hash.slice(1)!==st.view)go(st.view,true);return}
  const key=st.view+'|'+(st.tab||'');
  if(st.tab)S.settingsTab=st.tab;
  if(st.open){S.settingsOpen=S.settingsOpen||{};st.open.forEach(k=>{S.settingsOpen[k]=true})}
  if(altNav!==!!st.alt){altNav=!!st.alt;syncSidebar()}
  if(t.key!==key){t.key=key;goto(st.view)}
  setSideOpen(!!st.side);
 }catch(err){console.warn('Знакомство с дневником: не удалось открыть раздел',err)}
}

function tourShow(i,first){
 const t=tour;if(!t)return;
 t.i=Math.max(0,Math.min(i,t.steps.length-1));
 const st=t.steps[t.i],last=t.i===t.steps.length-1,L=t.layer;
 tourNavigate(st);
 L.querySelector('.tour-char').textContent=tourGuide().emoji;
 L.querySelector('.tour-prog').textContent='Шаг '+(t.i+1)+' из '+t.steps.length;
 L.querySelector('.tour-title').textContent=st.title;
 L.querySelector('.tour-text').textContent=st.text;
 L.querySelector('.tour-bar i').style.width=((t.i+1)/t.steps.length*100)+'%';
 L.querySelector('.tour-prev').disabled=t.i===0;
 L.querySelector('.tour-next').textContent=last?'Готово':'Далее';
 L.querySelector('.tour-skip').style.visibility=last?'hidden':'visible';
 L.querySelector('.tour-extra').hidden=!last;
 if(last)tourExtras();
 clearTimeout(t.posTimer);
 tourPlace(true,first);
 /* боковая панель раскрывается плавно, а страница могла дорисоваться: чуть позже подсветка уточняется */
 t.posTimer=setTimeout(()=>tourPlace(false),st.side?420:200);
 const ch=L.querySelector('.tour-char');
 ch.classList.remove('hop');void ch.offsetWidth;ch.classList.add('hop');
 const next=L.querySelector('.tour-next');
 if(next)next.focus({preventScroll:true});
}

/* Ставит подсветку на цель шага, а ассистента — рядом с ней. */
function tourPlace(scroll,instant){
 const t=tour;if(!t)return;
 const st=t.steps[t.i],guide=t.guide,spot=t.spot,L=t.layer;
 const vw=window.innerWidth,vh=window.innerHeight,pad=8,gap=16,edge=12;
 const el=tourTarget(st);
 let r=null;
 if(el){
  if(scroll){
   /* у страницы липкая шапка: при прокрутке «к началу» оставляем под неё отступ */
   const prev=el.style.scrollMarginTop;
   try{
    el.style.scrollMarginTop='84px';
    el.scrollIntoView({block:el.getBoundingClientRect().height>vh*.7?'start':'center',inline:'nearest',behavior:'instant'});
   }catch(err){}
   el.style.scrollMarginTop=prev;
  }
  r=el.getBoundingClientRect();
 }
 L.classList.toggle('nospot',!r);
 if(instant)guide.classList.add('no-anim');
 let sx=0,sy=0,sw=0,sh=0;
 if(r){
  sx=Math.max(4,r.left-pad);sy=Math.max(4,r.top-pad);
  sw=Math.max(0,Math.min(vw-4,r.right+pad)-sx);sh=Math.max(0,Math.min(vh-4,r.bottom+pad)-sy);
  /* высокий широкий блок (большая карточка, вкладка настроек): подсвечиваем его верх, чтобы ассистенту нашлось место рядом */
  if(!st.full&&sh>vh*.6&&sw>vw*.35)sh=Math.round(vh*.42);
  spot.style.cssText='left:'+sx+'px;top:'+sy+'px;width:'+sw+'px;height:'+sh+'px';
 }
 const gw=guide.offsetWidth,gh=guide.offsetHeight;
 const clampX=x=>Math.max(edge,Math.min(x,vw-gw-edge)),clampY=y=>Math.max(edge,Math.min(y,vh-gh-edge));
 let left=clampX((vw-gw)/2),top=clampY((vh-gh)/2);
 if(r){
  const spots={
   below:{x:clampX(sx+sw/2-gw/2),y:sy+sh+gap,ok:sy+sh+gap+gh<=vh-edge},
   above:{x:clampX(sx+sw/2-gw/2),y:sy-gap-gh,ok:sy-gap-gh>=edge},
   right:{x:sx+sw+gap,y:clampY(sy+sh/2-gh/2),ok:sx+sw+gap+gw<=vw-edge},
   left:{x:sx-gap-gw,y:clampY(sy+sh/2-gh/2),ok:sx-gap-gw>=edge}
  };
  /* цель у левого края (боковая панель) — ассистент справа от неё */
  const order=sx<vw*.3&&sw<vw*.35?['right','below','above','left']:['below','above','right','left'];
  const pick=order.find(k=>spots[k].ok);
  if(pick){left=spots[pick].x;top=spots[pick].y}
  else{left=clampX((vw-gw)/2);top=clampY(vh-gh-edge)}
 }
 guide.style.left=Math.round(left)+'px';guide.style.top=Math.round(top)+'px';
 if(instant){void guide.offsetWidth;guide.classList.remove('no-anim')}
}

function tourEnd(){
 const t=tour;if(!t)return;
 tour=null;
 clearTimeout(t.posTimer);
 document.removeEventListener('keydown',tourKey,true);
 document.removeEventListener('focusin',tourFocusGuard,true);
 window.removeEventListener('resize',tourOnResize);
 t.layer.remove();
 document.body.classList.remove('tour-open');
 /* возвращаем человека туда, где он был до рассказа */
 try{
  if(window.TOUR_MOBILE_STEPS)go(t.saved.hash.slice(1)||'day',true);
  else{
   altNav=!!t.saved.alt;
   setSideOpen(false);
   S.view=t.saved.view;S.classId=t.saved.classId;S.studentId=t.saved.studentId;S.tab=t.saved.tab;S.settingsTab=t.saved.settingsTab;S.settingsOpen=t.saved.open;
   syncSidebar();render();
  }
 }catch(err){console.warn('Знакомство с дневником: не удалось вернуть экран',err)}
 tourMarkSeen();
 try{localStorage.removeItem(CLOUD_TOUR_KEY)}catch(err){}
 try{if(assistantSettings().enabled)assistantSpeak('Вот и всё! Если что-то забудется — щёлкните по мне или загляните в «Настройки → Другое»: там рассказ можно включить снова.')}catch(err){}
}

/* Сам рассказ запускается только у того, кто только что зарегистрировался, при первом входе в дневник. */
function tourPending(){
 let email='';try{email=localStorage.getItem(CLOUD_TOUR_KEY)||''}catch(err){}
 const user=cloudUser();
 return !!(email&&user&&String(user.email||'').toLowerCase()===email);
}
function tourAutoStart(){
 if(typeof EMBED!=='undefined'&&EMBED)return;
 if(!D||!tourPending())return;
 setTimeout(()=>uiWhenIdle(()=>{
  if(!tour&&tourPending()&&!document.body.classList.contains('present-open')&&!document.querySelector('dialog[open]'))startTour();
 }),1200);
}
