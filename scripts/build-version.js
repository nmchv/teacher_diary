const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const {execFileSync}=require('child_process');

const ROOT=path.resolve(__dirname,'..');
const VERSION_FILE=path.join(ROOT,'version.json');
const HTML_FILES=['index.html','m/index.html'];
const SW_FILE=path.join(ROOT,'sw.js');

function run(cmd,args){
 return execFileSync(cmd,args,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
}

function gitInfo(){
 try{
  const sha=run('git',['rev-parse','HEAD']).slice(0,12)||'nogit';
  let dirty='';
  try{
   dirty=run('git',['status','--porcelain'])?'-dirty':'';
  }catch(e){}
  return {sha,dirty};
 }catch(e){
  const rnd=crypto.randomBytes(4).toString('hex');
  return {sha:'nogit-'+rnd,dirty:''};
 }
}

function appVersion(){
 try{
  const src=fs.readFileSync(path.join(ROOT,'js/01-constants.js'),'utf8');
  const m=src.match(/const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  if(m)return m[1];
 }catch(e){}
 return '0.0.0';
}

function buildId(){
 const now=new Date();
 const ts=now.getFullYear().toString().padStart(4,'0')+
  (now.getMonth()+1).toString().padStart(2,'0')+
  now.getDate().toString().padStart(2,'0')+
  now.getHours().toString().padStart(2,'0')+
  now.getMinutes().toString().padStart(2,'0')+
  now.getSeconds().toString().padStart(2,'0')+
  now.getMilliseconds().toString().padStart(3,'0');
 const git=gitInfo();
 return ts+'-'+git.sha+git.dirty;
}

function setMeta(html,name,content){
 const tag=`<meta name="${name}" content="${content}">`;
 const re=new RegExp(`<meta\\s+name="${name}"\\s+content="[^"]*"\\s*>`);
 if(re.test(html))return html.replace(re,tag);
 // ставим сразу после charset, чтобы метка была видна раньше скриптов
 return html.replace('<meta charset="utf-8">','<meta charset="utf-8">\n'+tag,1);
}

function updateSwCache(build){
 const hash=crypto.createHash('sha256').update(build).digest('hex').slice(0,12);
 const cacheName='teacher-diary-shell-'+hash;
 const src=fs.readFileSync(SW_FILE,'utf8');
 const re=/const\s+CACHE\s*=\s*'[^']*';/;
 if(!re.test(src))throw new Error('В sw.js не найдена строка const CACHE=...');
 fs.writeFileSync(SW_FILE,src.replace(re,`const CACHE='${cacheName}';`));
 return cacheName;
}

function main(){
 const build=buildId();
 const version=`${appVersion()}.${Date.now()}`;
 const json=JSON.stringify({version,build:build},null,2)+'\n';
 fs.writeFileSync(VERSION_FILE,json);

 for(const file of HTML_FILES){
  const p=path.join(ROOT,file);
  let html=fs.readFileSync(p,'utf8');
  const next=setMeta(setMeta(html,'app-build',build),'app-version',version);
  if(next!==html)fs.writeFileSync(p,next);
 }

 const cacheName=updateSwCache(build);

 process.stdout.write(`version.json: ${version} / ${build}\n`);
 process.stdout.write(`Service Worker cache: ${cacheName}\n`);
 for(const file of HTML_FILES)process.stdout.write(`${file}: app-build=${build}\n`);
}

main();