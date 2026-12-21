import {LS} from './util.js';

/* ---------- IndexedDB：手機加入的檔案與封面 ---------- */
export const idb=(()=>{
  let p;
  const db=()=>p||(p=new Promise((ok,no)=>{const r=indexedDB.open('mr',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files');r.result.createObjectStore('covers')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
  const op=async(st,mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(st,mode);const r=fn(t.objectStore(st));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error||new Error('儲存失敗'))})};
  return{get:(s,k)=>op(s,'readonly',x=>x.get(k)),put:(s,k,v)=>op(s,'readwrite',x=>x.put(v,k)),del:(s,k)=>op(s,'readwrite',x=>x.delete(k)),keys:s=>op(s,'readonly',x=>x.getAllKeys()),clear:s=>op(s,'readwrite',x=>x.clear())};
})();

/* 大檔分段存：雲端下載的大檔每 8 MB 存一段，記錄本身只放 {parts,size,type}。
   讀出來時用各段組回一個 Blob（資料在手機儲存空間裡，不佔記憶體）。 */
export const PART=8<<20;
export async function fileGet(k){
  const v=await idb.get('files',k);
  if(!v||!v.parts)return v;
  const ps=[];for(let i=0;i<v.parts;i++){const b=await idb.get('files',k+'#'+i);if(!b)return null;ps.push(b)}
  return new Blob(ps,{type:v.type||''});
}
export async function fileDel(k){
  try{const v=await idb.get('files',k);if(v?.parts)for(let i=0;i<v.parts;i++)await idb.del('files',k+'#'+i)}catch{}
  await idb.del('files',k);
}
// 一邊下載一邊存：記憶體裡最多留一段
export async function fileStream(k,body,onp,total,type){
  await fileDel(k).catch(()=>{});
  const rd=body.getReader();let buf=[],bl=0,got=0,n=0;
  const flush=async()=>{if(!bl)return;await idb.put('files',k+'#'+n,new Blob(buf));n++;buf=[];bl=0};
  try{
    for(;;){const{done,value}=await rd.read();if(done)break;buf.push(value);bl+=value.length;got+=value.length;onp?.(got,total);if(bl>=PART)await flush()}
    await flush();
    await idb.put('files',k,{parts:n,size:got,type:type||''});
  }catch(e){try{rd.cancel()}catch{}for(let i=0;i<=n;i++)await idb.del('files',k+'#'+i).catch(()=>{});throw e}
  return fileGet(k);
}

/* ---------- 閱讀紀錄 ---------- */
// p:<key> = {i,n,done,t}（圖片類）或 {cfi,pct,done,t}（EPUB 文字）
export function progOf(key){return LS.get('p:'+key,null)}
export function stateOf(key){const p=progOf(key);if(!p)return'new';if(p.done)return'done';return'reading'}
export function progRatio(key){const p=progOf(key);if(!p)return 0;if(p.done)return 1;if(p.n)return(p.i+1)/p.n;return p.pct||0}
export function progText(key){
  const p=progOf(key);
  if(!p||p.done)return'';
  if(p.n)return`讀到 ${p.i+1}/${p.n}`;
  if(p.pct!=null)return`讀到 ${Math.round(p.pct*100)}%`;
  return'看過';
}
