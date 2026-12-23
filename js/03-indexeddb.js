/* ===================== IndexedDB (файлы материалов) ===================== */
const FILES_DB='teacherDiaryV3Files',FILES_STORE='files';
let _dbp=null;
function openFilesDB(){
 if(_dbp)return _dbp;
 _dbp=new Promise((res,rej)=>{
  let rq=indexedDB.open(FILES_DB,1);
  rq.onupgradeneeded=()=>{rq.result.createObjectStore(FILES_STORE,{keyPath:'id'})};
  rq.onsuccess=()=>res(rq.result);
  rq.onerror=()=>rej(rq.error);
 });
 return _dbp;
}
async function fileStorePut(id,blob){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readwrite');tx.objectStore(FILES_STORE).put({id,blob});tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error)})}
/* Сохранение загруженного пользователем файла: false и сообщение, если не поместился. */
async function fileStoreTryPut(id,file){
 try{await fileStorePut(id,file);return true}
 catch(err){console.warn(err);uiAlert('Не удалось сохранить файл «'+file.name+'»: возможно, в браузере не хватает места.');return false}
}
/* Заменяет все файлы одной транзакцией: при ошибке остаются прежние. */
async function fileStoreReplace(files){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readwrite'),st=tx.objectStore(FILES_STORE);st.clear();files.forEach(f=>st.put(f));tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error)})}
async function fileStoreGet(id){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readonly');let rq=tx.objectStore(FILES_STORE).get(id);rq.onsuccess=()=>res(rq.result?rq.result.blob:null);rq.onerror=()=>rej(rq.error)})}
async function fileStoreDelete(id){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readwrite');tx.objectStore(FILES_STORE).delete(id);tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
async function fileStoreAll(){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readonly');let rq=tx.objectStore(FILES_STORE).getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>rej(rq.error)})}
async function fileStoreKeys(){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readonly');let rq=tx.objectStore(FILES_STORE).getAllKeys();rq.onsuccess=()=>res((rq.result||[]).map(String));rq.onerror=()=>rej(rq.error)})}
async function fileStoreClear(){let db=await openFilesDB();return new Promise((res,rej)=>{let tx=db.transaction(FILES_STORE,'readwrite');tx.objectStore(FILES_STORE).clear();tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error)})}
function blobToBase64(blob){return new Promise((res,rej)=>{let r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)})}
function base64ToBlob(dataUrl){
 if(typeof dataUrl!=='string'||!/^data:/i.test(dataUrl))return Promise.reject(new Error('Некорректные данные файла'));
 return fetch(dataUrl).then(r=>r.blob());
}

