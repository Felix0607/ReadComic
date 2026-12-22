import {authed,dl,inDir,login} from './auth.js';
import {fileDel,fileGet,idb} from './db.js';
import {epubOpen} from './epub.js';
import {pdfOpen} from './pdf.js';
import {bgVal,closeReader,outAnim,reader,set_outAnim,startReader,teardown} from './reader.js';
import {bare} from './shelf.js';
import {folderBooks,now} from './store.js';
import {cacheKey,isCached} from './upload.js';
import {$,IMG,LS,kindOf,loadLib,loadingHide,loadingProg,loadingShow,nsort,toast} from './util.js';

/* ---------- 開書 ---------- */
// 手機裡的那份讀不出來就改從雲端讀
export async function localCopy(k){try{const b=await fileGet(cacheKey(k));if(!b)return null;await b.slice(0,16).arrayBuffer();return b}catch{return null}}
export const TMPKEY='tmp:dl';
export function srcOf(e){
  if(e.src==='local'){
    if(e.kind==='imgs')return{...e,loadFiles:()=>idb.get('files',e.key)};
    return{...e,load:async()=>fileGet(e.key)};
  }
  if(e.kind==='folder')return{...e,load:onp=>dl(e.id,onp,e.size)};
  return{...e,load:async(onp,fresh)=>{
    // fresh：手機裡那份讀不出來，丟掉重新下載
    if(fresh)lruDrop(e.key);
    else{
      if(isCached(e.key)){const b=await readable(await localCopy(e.key));if(b)return b}
      if(lru()[e.key]){const b=await readable(await localCopy(e.key));if(b){lruTouch(e.key,b.size);return b}lruDrop(e.key)}
    }
    // 一邊下載一邊存進手機（整本不放記憶體）：存成緩存，或只是暫存（緩存關閉、檔案比上限大時）
    await fileDel(TMPKEY).catch(()=>{});
    let key=TMPKEY;
    if(fresh&&isCached(e.key))key=cacheKey(e.key);
    else if(cacheCap()&&!isCached(e.key)&&(e.size||0)<=cacheCap()){lruTouch(e.key,e.size||0);lruTrim(e.key);key=e.key}
    // 手機裡沒有，要從雲端下載：提示文字改成「從雲端載入中」
    if(!$('load').hidden)$('loadTxt').textContent='「'+bare(e.name)+'」從雲端載入中…';
    let b;
    try{b=await dl(e.id,onp,e.size,key)}
    catch(err){
      if(key===e.key)lruDrop(e.key);
      if(err?.name==='QuotaExceededError'||/quota|space/i.test(err?.message||''))throw new Error('手機空間不夠存這本，請到設定清掉一些緩存');
      throw err;
    }
    if(key===e.key)lruTouch(e.key,b.size);
    return b;
  }};
}
// Safari 有時會把存在手機裡的大檔內容清掉（讀的時候出現「The object can not be found here.」）：先讀頭尾試試看
export async function readable(b){
  if(!b)return null;
  try{await b.slice(0,64).arrayBuffer();if(b.size>64)await b.slice(b.size-64).arrayBuffer();return b}catch{return null}
}
export const lostBlob=e=>e&&(e.name==='NotFoundError'||e.name==='NotReadableError'||/can ?not be found|could not be read/i.test(e.message||''));
/* 雲端書的本地緩存：看過的書存一份在手機，下次直接開；超過上限先清最久沒看的 */
export const lru=()=>LS.get('lru',{});
export const cacheCap=()=>LS.get('cacheCap',1024)*1024*1024;
export function lruTouch(k,size){const m=lru();m[k]={t:now(),s:size||m[k]?.s||0};LS.set('lru',m)}
export function lruDrop(k){const m=lru();if(!(k in m))return;delete m[k];LS.set('lru',m);if(!isCached(k))fileDel(k).catch(()=>{})}
export async function lruAdd(k,b){
  if(!cacheCap()||isCached(k)||b.size>cacheCap())return false;
  lruTouch(k,b.size);lruTrim(k);
  try{await idb.put('files',k,b)}catch(e){lruDrop(k);toast('沒辦法存到手機：'+(e?.name||e?.message||'空間不足'));return false}
  return true;
}
export function lruTrim(keepKey){
  const m=lru();let tot=Object.values(m).reduce((a,x)=>a+(x.s||0),0);
  for(const[key,v]of Object.entries(m).sort((a,b)=>a[1].t-b[1].t)){
    if(tot<=cacheCap())break;if(key===keepKey)continue;
    tot-=v.s||0;lruDrop(key);
  }
}
export function cacheInfo(){const v=Object.values(lru());return{n:v.length,size:v.reduce((a,x)=>a+(x.s||0),0)}}
export async function clearCache(){for(const k of Object.keys(lru()))lruDrop(k);LS.set('lru',{})}
export function openEntry(e){
  if(e.src==='drive'&&!authed()&&!isCached(e.key)&&!lru()[e.key]){toast('這本在雲端硬碟，請先連接','連接',()=>login(()=>openEntry(e)));return}
  const bs=folderBooks(e.folder),srcs=bs.map(srcOf);
  openSource(srcOf(e),srcs,bs.findIndex(x=>x.key===e.key));
}
// 開書中途按返回或取消：不再打開，也收掉進度條
// iPhone 滑回上一頁時會顯示換頁那一刻的截圖：所以一按書就先換頁（那時書櫃上還沒有進度條）
export let openTok=0;
export const cancelOpen=()=>{openTok++;loadingHide()};
export const cancelBtn=()=>{cancelOpen();openBack()};
export function openPush(){}
// 開書失敗或取消：如果閱讀畫面還沒有書，就滑回書櫃
export function openBack(){if(!reader.hidden&&reader.classList.contains('ld')){if(history.state?.r){set_outAnim(true);history.back()}else closeReader(true)}}
export function readerEnter(name){
  const was=!reader.hidden;
  teardown();reader.classList.add('ld');reader.classList.remove('out','fresh');
  $('rTitle').textContent=bare(name);reader.style.background=bgVal();
  if(!history.state?.r)history.pushState({r:1},'');
  if(!was){reader.hidden=false;document.body.classList.add('reading');reader.classList.remove('in');void reader.offsetWidth;reader.classList.add('in')}
}
export async function readDriveFolder(s,sibs,si){
  let imgs;const tok=++openTok;readerEnter(s.name);
  loadingShow('「'+bare(s.name)+'」開啟中…',cancelBtn);document.body.classList.add('opening');
  try{imgs=(await inDir(s.id,s.drive)).filter(f=>kindOf(f)==='img').sort(nsort)}
  catch(e){if(tok===openTok){toast(e.message);openBack()}return}finally{if(tok===openTok)loadingHide()}
  if(tok!==openTok)return;
  if(!imgs.length){toast('「'+s.name+'」裡沒有圖片');openBack();return}
  startReader({...s,pages:imgs.map(g=>({name:g.name,get:()=>dl(g.id)}))},sibs,si);
}
export async function openSource(s,sibs=null,si=-1){
  if(s.kind==='folder')return readDriveFolder(s,sibs,si);
  const tok=++openTok;readerEnter(s.name);
  loadingShow('「'+bare(s.name)+'」開啟中…',cancelBtn);document.body.classList.add('opening');
  try{
    let r;
    if(s.kind==='imgs'){
      const fs=s.files||await s.loadFiles();
      if(!fs)throw new Error('手機裡的檔案已不在書櫃中，請重新加入');
      r={pages:fs.map(f=>({name:f.name,get:async()=>f}))};
    }else{
      let blob=await s.load((g,t)=>loadingProg(g,t));
      if(!blob)throw new Error('找不到檔案，請重新從手機加入');
      if(tok!==openTok)return;
      try{r=await parseBook(s,blob,false)}
      catch(e){
        // 手機裡那份壞掉了：雲端的書就重新下載一次
        if(!lostBlob(e)||s.src!=='drive')throw e;
        loadingShow('「'+bare(s.name)+'」重新下載…',cancelBtn);
        blob=await s.load((g,t)=>loadingProg(g,t),true);if(tok!==openTok)return;
        r=await parseBook(s,blob,false);
      }
      if(!r)return;
    }
    if(tok!==openTok){try{r.cleanup?.()}catch{}return}
    if(!r.epub&&!r.pages.length)throw new Error('裡面沒有找到圖片');
    startReader({...s,...r},sibs,si);
  }catch(e){if(tok===openTok)toast('開啟失敗：'+e.message)}
  finally{if(tok===openTok){loadingHide();openBack()}}
}
export async function parseBook(s,blob,quiet){
  if(s.kind==='zip'){await loadLib('zip');return{pages:zipPages(await JSZip.loadAsync(blob))}}
  if(s.kind==='pdf')return pdfOpen(blob,s,quiet);
  if(s.kind==='epub')return epubOpen(blob);
  throw new Error('不支援的格式');
}
export function zipPages(z){
  return Object.values(z.files).filter(e=>!e.dir&&IMG.test(e.name)&&!/(^|\/)(__MACOSX|\.)/.test(e.name)).sort(nsort).map(e=>({name:e.name,get:()=>e.async('blob')}));
}
