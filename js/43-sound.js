/* ===================== ЗВУКИ ИНТЕРФЕЙСА =====================
   Короткие сигналы на кнопки, переключатели, списки и окна. Файлов нет: звук строится
   через Web Audio. Выключаются в «Настройки → Кастомизация»; выбор запоминается в этом браузере.
   Общий файл полной и мобильной версий. */
(function(){
const KEY='teacher-diary-sound';
/* ноты: [частота, начало, длительность] в секундах */
const SOUNDS={click:[[660,0,.05]],on:[[520,0,.05],[780,.05,.07]],off:[[780,0,.05],[520,.05,.07]],
 alert:[[587,0,.09],[440,.09,.12]],success:[[660,0,.07],[990,.07,.11]]};
let ctx=null;
function enabled(){try{return localStorage.getItem(KEY)!=='off'}catch(err){return true}}
function play(name){
 if(!enabled())return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 /* до первого касания браузер звук не разрешает */
 if(!Audio||navigator.userActivation&&!navigator.userActivation.hasBeenActive)return;
 try{
  ctx=ctx||new Audio();
  if(ctx.state==='suspended')ctx.resume();
  for(const [freq,at,len] of SOUNDS[name]||SOUNDS.click){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+at;
   osc.type='sine';osc.frequency.value=freq;
   gain.gain.setValueAtTime(.0001,t);
   gain.gain.exponentialRampToValueAtTime(.06,t+.008);
   gain.gain.exponentialRampToValueAtTime(.0001,t+len);
   osc.connect(gain).connect(ctx.destination);
   osc.start(t);osc.stop(t+len+.02);
  }
 }catch(err){console.warn('Звук:',err)}
}
window.soundPlay=play;
window.soundEnabled=enabled;
window.setSoundEnabled=function(on){
 try{localStorage.setItem(KEY,on?'on':'off')}catch(err){}
 if(on)play('success');
};
window.toggleSound=function(){window.setSoundEnabled(!enabled())};

const CLICKABLE='button,a[href],[role=button],[role=tab],[role=menuitem],[role=menuitemradio],[role=option],[role=switch],summary,[onclick],#assistant-toggle';
/* на этапе перехвата: часть окон не пропускает нажатия дальше */
window.addEventListener('click',ev=>{
 const el=ev.target.closest&&ev.target.closest(CLICKABLE);
 /* щелчок по затемнению вокруг окна — не кнопка */
 if(el&&!el.disabled&&!el.classList.contains('modalbg'))play('click');
},true);
window.addEventListener('change',ev=>{
 const el=ev.target;
 if(el.type==='checkbox'||el.type==='radio')play(el.checked?'on':'off');
 else if(el.tagName==='SELECT')play('click');
},true);
})();
