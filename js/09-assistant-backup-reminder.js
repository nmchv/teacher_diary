/* ---- Ассистент ---- */
function assistantSettings(){if(!D.settings.assistant)D.settings.assistant={enabled:true,character:'dog',freq:20,lastTipAt:null,peeked:false,motivation:true,notes:{enabled:true,classCompare:true,attendance:true,behaviorClass:true,strongStudents:true,weakStudents:true,absences:true,behaviorStudent:true,classes:[]}};return D.settings.assistant}
let assistantTimer=null,assistantPos=null;
/* Состояние только на время открытой страницы: что уже говорил, здоровался ли, сколько раз тыкали */
let assistantRecent=[],assistantGreeted=false,assistantBackupSaid=false,assistantPokes=[],assistantThanksTimer=null;
/* Случайная реплика из набора; недавно сказанные пропускаются, пока в наборе есть свежие */
function assistantPickFrom(pool){
 if(!pool||!pool.length)return null;
 let fresh=pool.filter(t=>assistantRecent.indexOf(t)<0);
 let src=fresh.length?fresh:pool.filter(t=>t!==assistantRecent[assistantRecent.length-1]);
 if(!src.length)src=pool;
 let t=src[Math.floor(Math.random()*src.length)];
 assistantRecent.push(t);
 if(assistantRecent.length>80)assistantRecent.shift();
 return t;
}
function assistantVoice(){return ASSISTANT_CHAR_VOICE[assistantSettings().character]||ASSISTANT_CHAR_VOICE.dog}
/* Иногда реплика начинается с «вступления» в духе выбранного персонажа */
function assistantWithOpener(text){
 if(!text||Math.random()>=0.3)return text;
 let o=assistantVoice().open;
 return o[Math.floor(Math.random()*o.length)]+' '+text;
}
function assistantGreeting(){
 let h=appNow().getHours();
 let part=h>=5&&h<11?'morning':h>=11&&h<17?'day':h>=17&&h<23?'evening':'night';
 let g=assistantPickFrom(ASSISTANT_GREETINGS[part]);
 let c=assistantContextLine();
 return c?g+' '+c:g;
}
/* Реплика по данным дневника: пока только число уроков на сегодня. Если данных нет — null */
function assistantContextLine(){
 try{
  let today=toISO(appNow());
  let n=activeLessons().filter(l=>!l.cancelled&&l.date===today).length;
  if(!n)return null;
  let w=S.tutorMode?plural(n,'занятие','занятия','занятий'):plural(n,'урок','урока','уроков');
  return assistantPickFrom(['Сегодня в дневнике '+n+' '+w+'. Вы справитесь!','На сегодня записано: '+n+' '+w+'. Хорошего дня!','Сегодня у вас '+n+' '+w+' — я за вас болею.']);
 }catch(err){return null}
}
function assistantCalendarLine(){
 let d=appNow();
 return assistantPickFrom([].concat(ASSISTANT_WEEKDAY[d.getDay()]||[],ASSISTANT_MONTH[d.getMonth()]||[]));
}
function initAssistant(){
 let a=assistantSettings();
 let wrap=document.getElementById('assistant-wrap');
 if(!a.enabled){wrap.classList.add('hidden');document.getElementById('assistant-toggle').classList.add('show');return}
 document.getElementById('assistant-toggle').classList.remove('show');
 wrap.classList.remove('hidden');
 wrap.classList.toggle('peeked',!!a.peeked);
 renderAssistantChar();
 if(assistantTimer)clearInterval(assistantTimer);
 assistantTimer=setInterval(assistantAutoTip,Math.max(3,a.freq||20)*60000);
}
function renderAssistantChar(collapsedBubble){
 let a=assistantSettings();
 let ch=ASSISTANT_CHARACTERS[a.character]||ASSISTANT_CHARACTERS.dog;
 let wrap=document.getElementById('assistant-wrap');
 wrap.classList.toggle('peeked',!!a.peeked);
 let charOnclick=a.peeked?'assistantUnpeek()':'assistantPoke()';
 let charTitle=a.peeked?'Выглядывает — нажмите, чтобы показать снова':(e(ch.name)+' — нажмите за советом');
 wrap.innerHTML=(collapsedBubble?'<div class="assistant-bubble" id="assistant-bubble">'+collapsedBubble+'</div>':'')+
  '<div class="assistant-char" id="assistant-char" title="'+charTitle+'" onclick="'+charOnclick+'">'+ch.emoji+'</div>';
 makeAssistantDraggable();
}
function pickTip(){
 /* Про резервную копию — один раз за открытую страницу: раньше «Другой совет» повторял его до самой копии.
    Текст идёт через e(), так что значок в него вставлять нельзя. */
 if(!assistantBackupSaid&&shouldShowBackupReminder()){assistantBackupSaid=true;return{text:'Давно не было резервной копии. Загляните в раздел «Резервная копия», это займёт пару секунд.',kind:'tip'}}
 /* Первое появление за сессию — приветствие по времени суток */
 if(!assistantGreeted){assistantGreeted=true;return{text:assistantGreeting(),kind:'tip'}}
 let a=assistantSettings();
 let r=Math.random(),t=null,kind='tip';
 if(a.motivation!==false&&r<0.25){t=assistantPickFrom(ASSISTANT_MOTIVATION);kind='motivation'}
 else if(r<0.37)t=assistantPickFrom(assistantVoice().lines);
 else if(r<0.50)t=assistantWithOpener(assistantPickFrom(ASSISTANT_FUN));
 else if(r<0.62)t=assistantCalendarLine();
 else if(r<0.70)t=assistantContextLine();
 if(!t){kind='tip';t=assistantWithOpener(assistantPickFrom(ASSISTANT_TIPS))}
 return{text:t,kind:kind};
}
function assistantSpeak(forcedText,forcedKind){
 let a=assistantSettings();
 clearTimeout(assistantThanksTimer);
 if(a.peeked){a.peeked=false;cloudQuietSave()}
 let picked=forcedText?{text:forcedText,kind:forcedKind||'tip'}:pickTip();
 let text=picked.text,kind=picked.kind;
 let ch=ASSISTANT_CHARACTERS[a.character]||ASSISTANT_CHARACTERS.dog;
 let wrap=document.getElementById('assistant-wrap');
 wrap.classList.remove('peeked');
 wrap.classList.toggle('assistant-motivation',kind==='motivation');
 let label=kind==='motivation'?icon('heart')+' '+e(ch.name):e(ch.name);
 wrap.innerHTML='<div class="assistant-bubble" id="assistant-bubble"><b>'+label+'</b><br>'+e(text)+
  '<div class="abtn-row"><button onclick="assistantSpeak()">Другой совет</button><button onclick="assistantMotivate()">'+icon('heart')+'Поддержка</button><button onclick="assistantHideBubble()">Спасибо!</button></div>'+
  '<div class="abtn-row"><button onclick="assistantPeek()">'+icon('eyeoff')+'Спрятать частично</button><button onclick="assistantHide()">Отключить</button><button onclick="assistantShowSettings()">'+icon('settings')+'</button></div></div>'+
  '<div class="assistant-char talk" id="assistant-char" title="Нажмите за советом" onclick="assistantPoke()">'+ch.emoji+'</div>';
 makeAssistantDraggable();
 a.lastTipAt=toISO(appNow());cloudQuietSave();
}
function assistantMotivate(){assistantSpeak(assistantPickFrom(ASSISTANT_MOTIVATION),'motivation')}
/* Частые клики по персонажу: после пятого за восемь секунд он просит не торопиться */
function assistantPoke(){
 let now=Date.now();
 assistantPokes=assistantPokes.filter(t=>now-t<8000);
 assistantPokes.push(now);
 if(assistantPokes.length>=5){assistantPokes=[];assistantSpeak(assistantPickFrom(ASSISTANT_POKED),'tip');return}
 assistantSpeak();
}
/* «Спасибо!»: короткий ответ без кнопок, через пару секунд пузырь сам исчезает */
function assistantHideBubble(){
 clearTimeout(assistantThanksTimer);
 let line=assistantPickFrom(ASSISTANT_THANKS);
 if(!line){renderAssistantChar();return}
 renderAssistantChar(e(line));
 assistantThanksTimer=setTimeout(()=>{let b=document.getElementById('assistant-bubble');if(b&&!b.querySelector('.abtn-row'))renderAssistantChar()},3200);
}
function assistantAutoTip(){
 let a=assistantSettings();
 if(!a.enabled||a.peeked)return;
 if(typeof tourActive==='function'&&tourActive())return;
 assistantSpeak();
}
function assistantHide(){D.settings.assistant.enabled=false;save();initAssistant()}
function assistantShow(){D.settings.assistant.enabled=true;D.settings.assistant.peeked=false;save();initAssistant();assistantSpeak(assistantPickFrom(ASSISTANT_RETURN))}
function assistantPeek(){let a=assistantSettings();a.peeked=true;save();renderAssistantChar()}
function assistantUnpeek(){let a=assistantSettings();a.peeked=false;save();assistantSpeak(assistantPickFrom(ASSISTANT_UNPEEK))}
function assistantShowSettings(){S.view='settings';S.settingsTab='appearance';render()}
function makeAssistantDraggable(){
 let el=document.getElementById('assistant-char');
 if(!el)return;
 let wrap=document.getElementById('assistant-wrap');
 let dragging=false,startX,startY,origRight,origBottom;
 el.onmousedown=function(ev){
  ev.preventDefault();dragging=true;
  let r=wrap.getBoundingClientRect();
  startX=ev.clientX;startY=ev.clientY;
  origRight=window.innerWidth-r.right;origBottom=window.innerHeight-r.bottom;
  document.onmousemove=function(ev2){
   if(!dragging)return;
   let dx=ev2.clientX-startX,dy=ev2.clientY-startY;
   wrap.style.right=Math.max(4,origRight-dx)+'px';
   wrap.style.bottom=Math.max(4,origBottom-dy)+'px';
  };
  document.onmouseup=function(){dragging=false;document.onmousemove=null;document.onmouseup=null};
 };
}
function daysBetween(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000)}
function shouldShowBackupReminder(){
 let today=toISO(appNow());
 let last=D.settings.lastBackupAt;
 let daysSinceBackup=last?daysBetween(last,today):Infinity;
 if(daysSinceBackup<7)return false;
 let lastShown=D.settings.backupReminder&&D.settings.backupReminder.lastShown;
 let daysSinceShown=lastShown?daysBetween(lastShown,today):Infinity;
 return daysSinceShown>=7;
}
function dismissBackupReminder(){D.settings.backupReminder={lastShown:toISO(appNow())};save();render()}
function backupReminderBanner(){
 if(!shouldShowBackupReminder())return'';
 let last=D.settings.lastBackupAt;
 return '<div class="notice" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 12px;flex-wrap:nowrap">'+
  '<span style="font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+icon('archive')+''+(last?'Копия от '+fmtDate(last)+' — пора обновить':'Резервная копия ещё не создавалась')+'</span>'+
  '<span style="display:flex;gap:6px;flex:0 0 auto;white-space:nowrap"><button class="primary" style="padding:5px 10px;font-size:12px" onclick="goto(\'backup\')">Сделать копию</button><button style="padding:5px 10px;font-size:12px" onclick="dismissBackupReminder()">Позже</button></span></div>';
}

