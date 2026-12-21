import {LS} from './util.js';

/* ---------- IndexedDB：手機加入的檔案與封面 ---------- */
export const idb=(()=>{
  let p;
  const db=()=>p||(p=new Promise((ok,no)=>{const r=indexedDB.open('mr',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files');r.result.createObjectStore('covers')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
  const op=async(st,mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(st,mode);const r=fn(t.objectStore(st));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error||new Error('儲存失敗'))})};
  return{get:(s,k)=>op(s,'readonly',x=>x.get(k)),put:(s,k,v)=>op(s,'readwrite',x=>x.put(v,k)),del:(s,k)=>op(s,'readwrite',x=>x.delete(k)),keys:s=>op(s,'readonly',x=>x.getAllKeys()),clear:s=>op(s,'readwrite',x=>x.clear())};
})();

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
