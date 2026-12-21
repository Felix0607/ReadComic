import {autoUpAll} from './upload.js';
import {API,api,authFetch,authed,login,upOK} from './auth.js';
import {coverKeys,dropCover,makeCover} from './covers.js';
import {idb,progOf} from './db.js';
import {renderLibs} from './library.js';
import {renderShelf} from './shelf.js';
import {curF,fById,folders,hidden,now,repair,set_curF,set_folders,set_shelf,set_syncT,shelf,syncOK,syncT} from './store.js';
import {$,LS,toast} from './util.js';

/* ---------- 雲端同步：資料夾、書櫃、閱讀進度、封面存到雲端硬碟的隱藏應用程式資料區 ---------- */
export const UP='https://www.googleapis.com/upload/drive/v3/files';
export let syncBusy=false,syncAgain=false,rIdx=new Map();
export const autoSync=()=>LS.get('autoSync',true);
export function syncSoon(ms=4000){if(!syncOK||!autoSync())return;clearTimeout(syncT);set_syncT(setTimeout(syncNow,ms))}
let lastPull=Date.now();
addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'&&syncT){clearTimeout(syncT);set_syncT(0);syncNow()}
  // 回到 app：拿別台裝置的變動（最多一分鐘一次）
  else if(document.visibilityState==='visible'&&authed()&&syncOK&&autoSync()&&Date.now()-lastPull>60e3){lastPull=Date.now();syncNow()}
});
export const cname=k=>'cover-'+btoa(unescape(encodeURIComponent(k))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')+'.jpg';
export const syncable=k=>/^[df]:/.test(k);
export function coverUp(key){
  if(!syncable(key))return;
  const t=now(),lc=LS.get('lcov',{}),rc=LS.get('rcov',{});lc[key]=t;rc[key]=t;LS.set('lcov',lc);LS.set('rcov',rc);
  const p=LS.get('cpend',[]);if(!p.includes(key)){p.push(key);LS.set('cpend',p)}
  syncSoon();
}
export function coverGone(key){
  if(!syncable(key))return;
  const t=now(),lc=LS.get('lcov',{}),rc=LS.get('rcov',{});lc[key]=t;rc[key]=-t;LS.set('lcov',lc);LS.set('rcov',rc);
  LS.set('cpend',LS.get('cpend',[]).filter(k=>k!==key));
  const id=rIdx.get(cname(key));if(id&&syncOK&&authed()){rIdx.delete(cname(key));authFetch(API+'files/'+id,{method:'DELETE'}).catch(()=>{})}
  syncSoon();
}
// 封面若已經在雲端（別的裝置抓過），直接拿來用
export async function cloudCover(key){
  if(!syncOK||!syncable(key))return false;
  const id=rIdx.get(cname(key));if(!id)return false;
  try{const b=await (await authFetch(API+'files/'+id+'?alt=media')).blob();const lc=LS.get('lcov',{});lc[key]=Math.abs(LS.get('rcov',{})[key]||now());LS.set('lcov',lc);return await makeCover(key,b,{force:true,raw:true,fromCloud:true})}catch{return false}
}
export async function listApp(){
  const out=new Map();let pt='';
  do{const d=await api('files',{spaces:'appDataFolder',fields:'nextPageToken,files(id,name)',pageSize:1000,...(pt?{pageToken:pt}:{})});for(const f of d.files)out.set(f.name,f.id);pt=d.nextPageToken}while(pt);
  return out;
}
export async function appPut(name,blob){
  const id=rIdx.get(name);
  if(id){await authFetch(UP+'/'+id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':blob.type||'application/octet-stream'},body:blob});return}
  const fd=new FormData();
  fd.append('metadata',new Blob([JSON.stringify({name,parents:['appDataFolder']})],{type:'application/json'}));
  fd.append('file',blob);
  const r=await authFetch(UP+'?uploadType=multipart&fields=id',{method:'POST',body:fd});
  rIdx.set(name,(await r.json()).id);
}
export function snapshot(){
  const prog={};
  try{for(const k of Object.keys(localStorage))if(k.startsWith('mr:p:d:'))prog[k.slice(5)]=JSON.parse(localStorage.getItem(k))}catch{}
  return{v:2,t:now(),folders,books:shelf.filter(e=>e.src==='drive'),libs:LS.get('libs',[]),hide:hidden(),del:LS.get('del',{f:{},b:{}}),prog,covers:LS.get('rcov',{})};
}
export function mergeIn(r){
  const del=LS.get('del',{f:{},b:{}});
  del.l=del.l||{};
  for(const t of['f','b','l'])for(const[k,v]of Object.entries(r.del?.[t]||{}))if(!(del[t][k]>=v))del[t][k]=v;
  LS.set('del',del);
  const fm=new Map(folders.map(f=>[f.id,f]));
  for(const f of r.folders||[]){const m=fm.get(f.id);if(!m||(f.mt||0)>(m.mt||0))fm.set(f.id,f)}
  set_folders([...fm.values()].filter(f=>!(del.f[f.id]>=(f.mt||0))));
  const bm=new Map(shelf.map(e=>[e.key,e]));
  for(const e of r.books||[]){const m=bm.get(e.key);if(!m||(e.mt||0)>(m.mt||0))bm.set(e.key,e)}
  set_shelf([...bm.values()].filter(e=>e.src!=='drive'||!(del.b[e.key]>=(e.mt||0))));
  // 兩台裝置各自掃描產生的同一個雲端資料夾 → 合併
  const byD=new Map();
  for(const f of [...folders].sort((a,b)=>(a.added||0)-(b.added||0))){
    if(!f.dsrc)continue;const k=byD.get(f.dsrc);
    if(!k){byD.set(f.dsrc,f);continue}
    for(const x of folders)if(x.parent===f.id)x.parent=k.id;
    for(const e of shelf)if(e.folder===f.id)e.folder=k.id;
    for(const l of LS.get('libs',[]))if(l.folder===f.id)l.folder=k.id;
    set_folders(folders.filter(x=>x!==f));
  }
  const lm=new Map(LS.get('libs',[]).map(l=>[l.id,l]));
  for(const l of r.libs||[]){const m=lm.get(l.id);if(!m||(l.mt||0)>(m.mt||0))lm.set(l.id,l)}
  LS.set('libs',[...lm.values()].filter(l=>!(del.l[l.id]>=(l.mt||0))&&(!l.folder||folders.some(f=>f.id===l.folder))));
  LS.set('hide',{...(r.hide||{}),...hidden()});
  for(const[k,p]of Object.entries(r.prog||{})){const c=progOf(k);if(!c||(p.t||0)>(c.t||0))LS.set('p:'+k,p)}
  const rc=LS.get('rcov',{});
  for(const[k,t]of Object.entries(r.covers||{}))if(Math.abs(t)>Math.abs(rc[k]||0))rc[k]=t;
  LS.set('rcov',rc);
  repair();LS.set('folders',folders);LS.set('shelf',shelf);
  if(!fById(curF))set_curF(null);
}
export async function syncNow(manual){
  set_syncT(0);
  if(!syncOK||!authed()){if(manual)toast('請先連接 Google 雲端硬碟');return}
  if(syncBusy){syncAgain=true;return}
  syncBusy=true;renderSync('同步中…');
  try{
    rIdx=await listApp();
    const id=rIdx.get('library.json');
    if(id)mergeIn(await (await authFetch(API+'files/'+id+'?alt=media')).json());
    // 上傳還沒上傳的封面
    for(const k of LS.get('cpend',[])){
      const b=await idb.get('covers',k).catch(()=>null);
      if(b)await appPut(cname(k),b);
      LS.set('cpend',LS.get('cpend',[]).filter(x=>x!==k));
    }
    await appPut('library.json',new Blob([JSON.stringify(snapshot())],{type:'application/json'}));
    LS.set('syncAt',now());
    // 別的裝置換過的封面（例如資料夾封面）
    const rc=LS.get('rcov',{}),lc=LS.get('lcov',{});
    for(const[k,t]of Object.entries(rc)){
      if(Math.abs(t)<=(lc[k]||0))continue;
      if(t<0){dropCover(k);lc[k]=-t;LS.set('lcov',lc);continue}
      if(k.startsWith('f:')||coverKeys.has(k)||shelf.some(e=>e.key===k))await cloudCover(k);
    }
    renderShelf();renderLibs();
    if(manual)toast('已同步');
  }catch(e){if(manual)toast('同步失敗：'+e.message)}
  finally{syncBusy=false;renderSync();if(syncAgain){syncAgain=false;syncSoon(1500)}}
}
export function renderSync(msg){
  const t=$('syncTxt');if(!t)return;
  const at=LS.get('syncAt',0);
  t.textContent=msg||(!authed()&&LS.get('signed',0)?'Google 的連線每小時會過期一次（這是 Google 的安全規定）。按下面的按鈕重新連接，不用再輸入帳號密碼。':!authed()?'連接 Google 雲端硬碟後，書櫃的資料夾、閱讀進度和封面會自動同步到你的雲端硬碟（存在隱藏的應用程式資料區，不會出現在你的檔案列表）。手機加入的檔案本身不會上傳。'
    :!syncOK?'這次登入沒有允許同步權限。請按下面的按鈕重新連接，並勾選「查看、建立及刪除…應用程式資料」那一項。'
    :(autoSync()?'已開啟自動同步。':'自動同步已關閉。')+(at?'上次同步：'+new Date(at).toLocaleString():''));
  $('syncBtn').textContent=!authed()?(LS.get('signed',0)?'重新連接':'連接 Google 雲端硬碟'):!syncOK?'重新連接並允許同步':'立即同步';
  // 已連接而且自動同步：不需要按鈕
  $('syncBtn').hidden=authed()&&syncOK&&autoSync();
  $('autoSync').checked=autoSync();
}
$('autoUp').onchange=e=>{LS.set('autoUp',e.target.checked);if(!e.target.checked)return;if(!authed()||!upOK){toast('記得先連接 Google 雲端硬碟，並允許建立檔案的權限','連接',()=>login(()=>autoUpAll(true),authed()));return}autoUpAll(true)};
$('autoSync').onchange=e=>{LS.set('autoSync',e.target.checked);renderSync();if(e.target.checked&&authed()&&syncOK)syncNow()};
$('syncBtn').onclick=()=>{if(!authed()||!syncOK)login(()=>syncNow(true),!syncOK&&authed());else syncNow(true)};
