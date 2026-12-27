/* Мост для приложения Android: WebView сам не умеет скачивать blob-файлы и печатать. */
(function(){
 var app=window.TDAndroid;if(!app||window.__tdBridge)return;window.__tdBridge=1;
 var blobs={},create=URL.createObjectURL;
 URL.createObjectURL=function(o){var u=create.call(URL,o);if(o instanceof Blob)blobs[u]=o;return u};
 function save(a){
  var href=a.href||'';
  if(!a.hasAttribute('download')||!/^(blob:|data:)/.test(href))return false;
  var name=a.getAttribute('download')||'file';
  var blob=blobs[href]?Promise.resolve(blobs[href]):fetch(href).then(function(r){return r.blob()});
  blob.then(function(b){
   var r=new FileReader();
   r.onload=function(){app.saveFile(name,b.type||'application/octet-stream',String(r.result).split(',')[1]||'')};
   r.readAsDataURL(b);
  }).catch(function(){app.toast('Не удалось сохранить файл')});
  return true;
 }
 var proto=HTMLAnchorElement.prototype,click=proto.click,dispatch=EventTarget.prototype.dispatchEvent;
 proto.click=function(){if(!save(this))click.call(this)};
 proto.dispatchEvent=function(ev){if(ev.type==='click'&&save(this))return true;return dispatch.call(this,ev)};
 document.addEventListener('click',function(ev){
  var a=ev.target.closest&&ev.target.closest('a[download]');
  if(a&&save(a))ev.preventDefault();
 },true);
 window.print=function(){app.print(document.documentElement.outerHTML)};
})();
