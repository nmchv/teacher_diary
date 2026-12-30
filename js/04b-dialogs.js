/* ===================== СОБСТВЕННЫЕ ОКНА ВМЕСТО БРАУЗЕРНЫХ =====================
   uiAlert(текст)                 — сообщение с кнопкой «Понятно»;
   uiConfirm(текст)               — вопрос, ответ true / false;
   uiPrompt(текст, значение)      — ввод строки, ответ строка или null (отмена).
   Все три возвращают Promise. Окно — <dialog> поверх всего (в том числе режима урока и печати). */
function uiDialog({kind,message,value,okLabel,danger}){
 return new Promise(resolve=>{
  const prevFocus=document.activeElement;
  const box=document.createElement('dialog');
  box.className='ui-dialog'+(danger?' is-danger':'');
  const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const mark=make('div','ui-dialog-mark',kind==='alert'?'i':kind==='prompt'?'✎':danger?'!':'?');
  mark.setAttribute('aria-hidden','true');
  const text=make('p','ui-dialog-text',String(message));
  text.id='ui-dialog-text-'+(++uiDialog.seq);
  box.setAttribute('aria-labelledby',text.id);
  const form=make('form');form.method='dialog';
  form.append(mark,text);
  let input=null;
  if(kind==='prompt'){
   input=make('input','ui-dialog-input');input.value=value==null?'':value;
   input.setAttribute('aria-labelledby',text.id);form.append(input);
  }
  const actions=make('div','ui-dialog-actions');
  let cancel=null;
  if(kind!=='alert'){
   cancel=make('button','','Отмена');cancel.type='button';
   cancel.addEventListener('click',()=>box.close(''));
   actions.append(cancel);
  }
  const ok=make('button',danger?'danger':'primary',okLabel);ok.value='ok';
  actions.append(ok);form.append(actions);box.append(form);
  box.addEventListener('close',()=>{
   const yes=box.returnValue==='ok';
   box.remove();
   if(prevFocus&&prevFocus.isConnected&&prevFocus.focus)prevFocus.focus({preventScroll:true});
   resolve(kind==='prompt'?(yes?input.value:null):kind==='confirm'?yes:undefined);
  });
  document.body.appendChild(box);
  box.showModal();
  if(window.soundPlay)soundPlay('alert');
  if(input){input.focus();input.select()}
  else (danger&&cancel?cancel:ok).focus();
 });
}
uiDialog.seq=0;
function uiAlert(message){return uiDialog({kind:'alert',message,okLabel:'Понятно'})}
function uiConfirm(message){
 const m=String(message);
 const danger=/удалит|^удалить|очистить|заменит|заменены|архивировать|убрать|сбросить|начать с пустым/i.test(m);
 const okLabel=/^удалить|удалит все/i.test(m)?'Удалить':/^очистить/i.test(m)?'Очистить':/^сбросить/i.test(m)?'Сбросить':'Продолжить';
 return uiDialog({kind:'confirm',message:m,okLabel,danger});
}
function uiPrompt(message,value){return uiDialog({kind:'prompt',message,value,okLabel:'Сохранить'})}
/* Пока открыто окно, клавиши не должны доходить до страницы под ним (Esc, горячие клавиши). */
window.addEventListener('keydown',ev=>{if(document.querySelector('dialog.ui-dialog[open]'))ev.stopPropagation()},true);
/* Выполнить после того, как пользователь ответит на открытые окна и действие по ответу завершится. */
function uiWhenIdle(fn){
 if(!document.querySelector('dialog.ui-dialog[open]')){fn();return}
 setTimeout(()=>uiWhenIdle(fn),200);
}
