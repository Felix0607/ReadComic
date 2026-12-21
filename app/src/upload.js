import {API,api,authFetch,authed,dl,login,upOK} from './auth.js';
import {coverKeys,dropCover} from './covers.js';
import {fileDel,fileGet,idb,progOf} from './db.js';
import {openDrive} from './library.js';
import {lru} from './open.js';
import {R,reader} from './reader.js';
import {rsChain} from './settings.js';
import {ask,bare,renderShelfSoon} from './shelf.js';
import {fById,now,saveFolders,saveShelf,shelf} from './store.js';
import {UP,coverUp,syncSoon} from './sync.js';
import {$,LS,fmtSize,loadLib,loadingHide,loadingProg,loadingShow,toast} from './util.js';

/* ---------- 手機的書上傳到雲端硬碟「書櫃」資料夾 ---------- */
// 這台裝置留著的雲端書（離線也能看）：只記在這台裝置，不同步
export const cachedMap=()=>LS.get('cached',{});
export const isCached=k=>!!cachedMap()[k];
export const cacheKey=k=>{const v=cachedMap()[k];return typeof v==='string'?v:k};
export function setCached(k,v){const m=cachedMap();if(v)m[k]=typeof v==='string'?v:1;else delete m[k];LS.set('cached',m)}
export async function mkDriveFolder(name,parent,props){
  const r=await authFetch(API+'files?fields=id',{method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8'},
    body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',...(parent?{parents:[parent]}:{}),...(props?{appProperties:props}:{})})});
  return(await r.json()).id;
}
export const dfOK=new Set();
export async function dfAlive(id){
  if(dfOK.has(id))return true;
  try{const f=await api('files/'+id,{fields:'id,trashed'});if(f.trashed)return false;dfOK.add(id);return true}catch{return false}
}
// 雲端硬碟裡的「書櫃」資料夾（用 appProperties 認，不會跟你自己同名的資料夾搞混）
export async function upRoot(){
  const id=LS.get('upRoot','');if(id&&await dfAlive(id))return id;
  const d=await api('files',{q:"appProperties has { key='mrRoot' and value='1' } and trashed=false and mimeType='application/vnd.google-apps.folder'",fields:'files(id)',pageSize:5});
  const nid=d.files[0]?.id||await mkDriveFolder('書櫃',null,{mrRoot:'1'});
  dfOK.add(nid);LS.set('upRoot',nid);return nid;
}
// 書櫃資料夾對應到雲端硬碟裡同樣結構的資料夾（對應關係存在資料夾上，會同步到其他裝置）
export async function driveDir(fid){
  if(!fid)return upRoot();
  const f=fById(fid);if(!f)return upRoot();
  if(f.up&&await dfAlive(f.up))return f.up;
  const p=await driveDir(f.parent);
  f.up=await mkDriveFolder(f.name,p);dfOK.add(f.up);f.mt=now();saveFolders();
  return f.up;
}
// 可續傳上傳：每次送 8MB，網路斷掉會重試
export async function upFile(blob,name,parent,onp,st={}){
  const size=blob.size,mime=blob.type||'application/octet-stream';
  const put=async(h,body)=>{
    for(let t=0;;t++){
      try{return await fetch(st.loc,{method:'PUT',headers:h,body})}
      catch(e){if(t>=4){const x=new Error('網路中斷');x.net=true;throw x}await new Promise(ok=>setTimeout(ok,1000*2**t))}
    }
  };
  let off=0;
  if(st.loc){// 之前傳到一半：問雲端硬碟收到哪裡
    const r=await put({'Content-Range':`bytes */${size}`},null);
    if(r.ok)return(await r.json()).id;
    if(r.status===308){const rg=r.headers.get('Range');off=rg?+rg.split('-')[1]+1:0}
    else st.loc=null;
  }
  if(!st.loc){
    let r;
    try{r=await authFetch(UP+'?uploadType=resumable&supportsAllDrives=true',{method:'POST',
      headers:{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(size)},
      body:JSON.stringify({name,parents:[parent]})})}
    catch(e){if(e instanceof TypeError){const x=new Error('網路中斷');x.net=true;throw x}throw e}
    st.loc=r.headers.get('Location');if(!st.loc)throw new Error('雲端硬碟沒有回應上傳位置');
  }
  const CH=8*1024*1024;
  for(;;){
    const end=Math.min(off+CH,size);
    const res=await put({'Content-Range':size?`bytes ${off}-${end-1}/${size}`:'bytes */0'},blob.slice(off,end));
    if(res.status===308){const rg=res.headers.get('Range');off=rg?+rg.split('-')[1]+1:end;onp?.(off,size);continue}
    if(res.ok){onp?.(size,size);return(await res.json()).id}
    if(res.status>=500){await new Promise(ok=>setTimeout(ok,2000));continue}
    if(res.status===404||res.status===410){st.loc=null;throw new Error('上傳逾時，請再傳一次')}
    throw new Error('上傳失敗（'+res.status+'）');
  }
}
export async function localBlob(e){
  const v=e.kind==='imgs'?await idb.get('files',e.key):await fileGet(e.key);
  if(!v)throw new Error('手機裡找不到「'+e.name+'」的檔案');
  if(e.kind!=='imgs')return{blob:v,name:e.name,kind:e.kind};
  // 圖片資料夾打包成 CBZ 再上傳（不壓縮，速度快）
  await loadLib('zip');const z=new JSZip();
  v.forEach((f,i)=>z.file(String(i+1).padStart(4,'0')+'_'+f.name,f));
  return{blob:await z.generateAsync({type:'blob',compression:'STORE',mimeType:'application/vnd.comicbook+zip'}),name:e.name+'.cbz',kind:'zip'};
}
// 上傳後把書換成雲端的書：閱讀進度、密碼、封面、閱讀設定都跟著搬過去
export async function toCloud(e,id,parent,info,keep){
  const old=e.key,nk='d:'+id;
  const p=progOf(old);if(p){p.t=now();LS.set('p:'+nk,p)}LS.del('p:'+old);
  const pw=LS.get('pw:'+old,null);if(pw){LS.set('pw:'+nk,pw);LS.del('pw:'+old)}
  // iPhone 的資料庫：從裡面讀出的 Blob 直接存到別的 key 再刪掉原本的會壞掉，所以要複製內容
  try{const c=await idb.get('covers',old);if(c){await idb.put('covers',nk,new Blob([await c.arrayBuffer()],{type:c.type||'image/jpeg'}));coverKeys.add(nk);coverUp(nk)}}catch{}
  dropCover(old);moved[old]=nk;
  if(!reader.hidden&&R.key===old){R.key=nk;R.b={...R.b,key:nk};R.chain=rsChain(nk)}
  // 兩邊都留：手機的檔案留在原本的位置，只記下對應
  if(keep&&e.kind!=='imgs')setCached(nk,old);
  else{if(keep){await idb.put('files',nk,info.blob);setCached(nk,true)}try{await fileDel(old)}catch{}}
  Object.assign(e,{key:nk,src:'drive',id,parent,kind:info.kind,name:info.name,size:info.blob.size,drive:null,lib:null,mt:now()});
  saveShelf();
}
// 上傳在背景排隊進行，可以繼續看書；關掉 App 後下次打開會接著傳
export const upQ=LS.get('upQ',[]),moved={};
export let upRun=false,upCur=null,upDone=0,upFail=[];
export function upSave(){LS.set('upQ',upQ.map(x=>({key:x.key,keep:x.keep})))}
// 上傳進度顯示在右上角的雲朵（雲朵加上箭頭、進度環和百分比）
export function upPill(){
  const d=$('driveBtn');
  if(!upQ.length){d.classList.remove('up');d.setAttribute('aria-label','雲端硬碟');d.title='雲端硬碟';return}
  const tot=upDone+upQ.length,pct=upCur&&upCur.t?Math.floor(upCur.g/upCur.t*100):0;
  const all=Math.min(100,Math.floor((upDone+pct/100)/tot*100));
  d.classList.add('up');
  d.style.setProperty('--off',(125.7*(1-(upRun?all:0)/100)).toFixed(1));
  d.querySelector('.pc').textContent=upRun?all+'%':'暫停';
  const t=upRun?`上傳中 ${upDone+1}/${tot}，${all}%`:`等待上傳 ${upQ.length} 本`;d.setAttribute('aria-label',t);d.title=t;
}
export async function upInfo(){
  if(!upRun){upPump();if(!upRun)return}
  const names=upQ.map(x=>bare(shelf.find(e=>e.key===x.key)?.name||'')).filter(Boolean);
  const pct=upCur&&upCur.t?Math.floor(upCur.g/upCur.t*100):0;
  const r=await ask({title:`上傳中 ${upDone+1}/${upDone+upQ.length}`,note:'正在傳：'+(names[0]||'')+`（${pct}%）`+(names.length>1?'\n接著：'+names.slice(1,7).join('、')+(names.length>7?'…':''):'')+'\n\n上傳會在背景進行，可以繼續看書。請不要把 App 滑掉；滑掉的話，下次打開會接著傳。',buttons:[
    {k:'drive',label:'打開雲端硬碟'},{k:'stop',label:'取消還沒開始的上傳',cls:'danger'}]});
  if(r?.k==='drive')openDrive();
  if(r?.k==='stop'){upQ.splice(1);upSave();upPill();toast('已取消，目前這本傳完就停')}
}
export async function uploadBooks(es,how){
  es=es.filter(e=>e.src==='local'&&!upQ.some(x=>x.key===e.key));
  if(!es.length){toast('選取的書都已經在雲端或正在上傳');return}
  if(!authed()||!upOK){
    toast(!authed()?'要先連接 Google 雲端硬碟':'需要允許「建立雲端硬碟檔案」的權限','連接',()=>login(()=>uploadBooks(es,how),authed()));
    return;
  }
  const total=es.reduce((a,e)=>a+(e.size||0),0);
  let keep=how;
  if(keep===undefined){
    const r=await ask({title:`上傳 ${es.length} 本到雲端硬碟`,note:`共約 ${fmtSize(total)}，會放在雲端硬碟的「書櫃」資料夾（照書櫃的資料夾結構）。上傳會在背景進行，可以繼續看書。上傳完成後，手機裡的那份要？`,buttons:[
      {k:'del',label:'刪掉手機那份（改從雲端讀）',cls:'pri'},
      {k:'keep',label:'兩邊都留（離線也能看）'}]});
    if(!r)return;keep=r.k==='keep';
    if(LS.get('autoUp',false))LS.set('autoUpKeep',keep);
  }
  for(const e of es)upQ.push({key:e.key,keep});
  upSave();upPill();
  if(upRun)toast(`已排進上傳（共 ${upQ.length} 本），可以繼續看書`);else toast('開始在背景上傳，可以繼續看書');
  upPump();
}
// 開啟「自動上傳」時：還只在手機的書也自動排進上傳（剛失敗 3 次的那本隔 10 分鐘再試）
const upSkip=new Map();
export function autoUpAll(ask){
  if(!LS.get('autoUp',false)||!authed()||!upOK)return;
  const es=shelf.filter(e=>e.src==='local'&&!upQ.some(x=>x.key===e.key)&&!(Date.now()-(upSkip.get(e.key)||0)<10*60e3));
  if(!es.length)return;
  // 開關剛打開時問一次「手機那份要刪還是留」；之後照那次的選擇（沒問過就兩邊都留）
  if(ask)return uploadBooks(es);
  const keep=LS.get('autoUpKeep',true);
  for(const e of es)upQ.push({key:e.key,keep});
  upSave();upPill();toast(`自動上傳 ${es.length} 本還沒上傳的書`);
  upPump();
}
export async function upPump(){
  if(upRun||!upQ.length)return;
  if(!authed()||!upOK){upPill();toast('上傳暫停：需要重新連接雲端硬碟','連接',()=>login(upPump,authed()));return}
  upRun=true;let wl=null;try{wl=await navigator.wakeLock?.request('screen')}catch{}
  try{
    while(upQ.length){
      if(!authed()){toast('上傳暫停：雲端硬碟連線過期','重新連接',()=>login(upPump));break}
      const it=upQ[0],e=shelf.find(x=>x.key===it.key);
      if(!e||e.src!=='local'){upQ.shift();upSave();continue}
      upCur={g:0,t:e.size||0};upPill();
      try{
        const info=it.info||(it.info=await localBlob(e));
        const parent=it.parent||(it.parent=await driveDir(e.folder));
        const id=await upFile(info.blob,info.name,parent,(g,t)=>{upCur.g=g;upCur.t=t;upPill()},it);
        await toCloud(e,id,parent,info,it.keep);
        upQ.shift();upSave();upDone++;renderShelfSoon();syncSoon(3000);
      }catch(err){
        if(err.net){toast('網路中斷，上傳暫停，連上網路後會繼續');break}
        if(/重新登入/.test(err.message||''))break;
        // 失敗自動重試：排到最後，等一下再傳；同一本連續失敗 3 次才先跳過（下次打開 app 會再自動試）
        it.tries=(it.tries||0)+1;upQ.shift();
        if(it.tries<3){it.info=null;upQ.push(it);upSave();await new Promise(ok=>setTimeout(ok,5000*it.tries));continue}
        upSave();upFail.push(bare(e.name)+'：'+(err.message||err));upSkip.set(e.key,Date.now());
      }
    }
  }finally{upRun=false;upCur=null;try{await wl?.release()}catch{}}
  upPill();
  if(!upQ.length&&(upDone||upFail.length)){
    const d=upDone,f=upFail;upDone=0;upFail=[];
    if(f.length)toast(`上傳完成 ${d} 本，${f.length} 本失敗`,'看原因',()=>ask({title:`${f.length} 本上傳失敗`,note:f.slice(0,6).join('\n'),buttons:[{k:'ok',label:'好',cls:'pri'}]}));
    else toast(`已上傳 ${d} 本到雲端硬碟「書櫃」`);
  }
}
addEventListener('online',()=>upPump());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){upPump();autoUpAll()}});
// 雲端的書下載一份到手機（離線看），或刪掉手機那份
export async function keepOffline(e){
  if(!authed()){toast('要先連接 Google 雲端硬碟','連接',()=>login(()=>keepOffline(e)));return}
  loadingShow('下載「'+bare(e.name)+'」到手機…');
  try{const m=lru();delete m[e.key];LS.set('lru',m);await dl(e.id,(g,t)=>loadingProg(g,t),e.size,e.key);setCached(e.key,true);toast('已存到手機，離線也能看')}
  catch(err){toast('下載失敗：'+err.message)}finally{loadingHide()}
}
export async function dropOffline(e){try{await fileDel(cacheKey(e.key))}catch{}setCached(e.key,false);toast('已刪除手機裡的那份，之後從雲端讀')}
