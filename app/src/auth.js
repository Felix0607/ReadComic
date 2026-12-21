import {fileStream} from './db.js';
import {CLIENT_ID} from './config.js';
import {queueMissingCovers} from './covers.js';
import {autoScan,openRoot,stack} from './library.js';
import {openSet} from './settings.js';
import {set_syncOK,syncOK} from './store.js';
import {autoSync,renderSync,syncNow} from './sync.js';
import {autoUpAll,upPump} from './upload.js';
import {$,LS,script,toast} from './util.js';

/* ---------- Google 登入 ---------- */
export const API='https://www.googleapis.com/drive/v3/';
export const APPD='https://www.googleapis.com/auth/drive.appdata';
export const FILES='https://www.googleapis.com/auth/drive.file';
export const SCOPE='https://www.googleapis.com/auth/drive.readonly '+APPD+' '+FILES;
export let upOK=false;
export let token=null,tokExp=0,tc=null;
export const cid=()=>CLIENT_ID||LS.get('cid','');
export const authed=()=>!!token&&Date.now()<tokExp;
try{const s=JSON.parse(localStorage.getItem('mr:tok')||'null');if(s&&s.v===2&&s.exp>Date.now()+60000){token=s.t;tokExp=s.exp;set_syncOK(!!s.sync);upOK=!!s.up}}catch{}
export const hosted=/^https:$/.test(location.protocol)||location.hostname==='localhost';
$('origin').textContent=hosted?location.origin:'https://你的帳號.github.io（請先上傳到 GitHub Pages，再用那個網址打開這頁）';
if(!hosted)$('needCid').textContent='現在是直接開啟檔案的預覽，Google 不允許這樣登入。請把 index.html 上傳到 GitHub Pages，再用 https://你的帳號.github.io/… 的網址打開。';$('cid').value=cid();
export let afterLogin=null;
export function initGis(){
  if(!cid()||!hosted)return;
  script('https://accounts.google.com/gsi/client').then(()=>{
    tc=google.accounts.oauth2.initTokenClient({client_id:cid(),scope:SCOPE,callback:r=>{
      if(r.error){toast('登入失敗：'+r.error);return}
      token=r.access_token;tokExp=Date.now()+(r.expires_in-60)*1000;
      const gs=(r.scope||'').split(' ');set_syncOK(gs.includes(APPD));upOK=gs.includes(FILES);
      try{localStorage.setItem('mr:tok',JSON.stringify({v:2,t:token,exp:tokExp,sync:syncOK,up:upOK}))}catch{}
      LS.set('signed',1);renderAuth();renderSync();
      const f=afterLogin;afterLogin=null;
      if(f)f();else if(!$('drivePanel').hidden&&!stack.length)openRoot('root');
      (syncOK&&autoSync()?syncNow():Promise.resolve()).finally(()=>{autoScan();queueMissingCovers();upPump();autoUpAll()});
    },error_callback:e=>{if(e?.type==='popup_failed_to_open')toast('登入視窗被擋住了，請允許彈出視窗')}});
  }).catch(()=>toast('無法載入 Google 登入'));
}
initGis();
export function login(then,consent){
  afterLogin=typeof then==='function'?then:null;
  if(!cid()){openSet('src');toast('請先填入 Google 用戶端 ID');return}
  if(!hosted){toast('預覽模式無法登入 Google，請用 GitHub Pages 的網址打開');return}
  if(!tc){toast('Google 登入程式還在載入，請稍候再按一次');return}
  tc.requestAccessToken({prompt:consent===true?'consent':''});
}
export function needLogin(){token=null;try{localStorage.removeItem('mr:tok')}catch{};renderAuth();renderSync();toast('Google 登入已過期','重新登入',()=>login())}
export function renderAuth(){
  const on=authed();
  $('driveLogin').hidden=on;$('browser').hidden=!on;$('logoutBtn').hidden=!on;
  $('needCid').hidden=!!cid()&&hosted;
  $('loginBtn').textContent=LS.get('signed',0)?'重新連接 Google 雲端硬碟':'連接 Google 雲端硬碟';
}
$('loginBtn').onclick=()=>login();
$('logoutBtn').onclick=()=>{try{google.accounts.oauth2.revoke(token,()=>{})}catch{};token=null;set_syncOK(false);upOK=false;LS.del('signed');try{localStorage.removeItem('mr:tok')}catch{};renderAuth();renderSync();toast('已登出')};
$('saveCid').onclick=()=>{const v=$('cid').value.trim();if(!/\.apps\.googleusercontent\.com$/.test(v)){toast('用戶端 ID 應該以 .apps.googleusercontent.com 結尾');return}LS.set('cid',v);tc=null;initGis();renderAuth();toast('已儲存，可以連接雲端硬碟了')};

export async function authFetch(u,o={}){
  if(!authed()){needLogin();throw new Error('需要重新登入 Google')}
  const r=await fetch(u,{...o,headers:{...(o.headers||{}),Authorization:'Bearer '+token}});
  if(r.status===401){needLogin();throw new Error('需要重新登入 Google')}
  if(!r.ok){let m='';try{m=(await r.json()).error.message}catch{}throw new Error('Google 雲端硬碟錯誤 '+r.status+(m?'：'+m:''))}
  return r;
}
export async function api(path,params={}){const u=new URL(API+path);for(const[k,v]of Object.entries(params))u.searchParams.set(k,v);return(await authFetch(u)).json()}
export async function dl(id,onp,total=0,storeKey=null){
  const r=await authFetch(API+'files/'+encodeURIComponent(id)+'?alt=media&supportsAllDrives=true');
  total=+r.headers.get('Content-Length')||total;
  // 指定 storeKey：一邊下載一邊分段存進手機，不把整本放在記憶體（大檔才不會閃退）
  if(storeKey&&r.body)return fileStream(storeKey,r.body,onp,total,r.headers.get('Content-Type'));
  if(!onp||!r.body)return r.blob();
  const rd=r.body.getReader(),ch=[];let got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;onp(got,total)}
  return new Blob(ch);
}
export function norm(f){if(f.mimeType==='application/vnd.google-apps.shortcut'&&f.shortcutDetails)return{...f,id:f.shortcutDetails.targetId,mimeType:f.shortcutDetails.targetMimeType};return f}
export async function listAll(q,extra={}){
  const out=[];let pt='';
  do{const d=await api('files',{q,pageSize:1000,fields:'nextPageToken,files(id,name,mimeType,size,modifiedTime,shortcutDetails)',supportsAllDrives:true,includeItemsFromAllDrives:true,...extra,...(pt?{pageToken:pt}:{})});out.push(...d.files);pt=d.nextPageToken}while(pt);
  return out.map(norm);
}
export const inDir=(id,drive)=>listAll(`'${id}' in parents and trashed=false`,drive?{corpora:'drive',driveId:drive}:{});
