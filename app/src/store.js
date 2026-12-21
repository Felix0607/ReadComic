import {dropCover} from './covers.js';
import {idb} from './db.js';
import {lruDrop} from './open.js';
import {renderShelf} from './shelf.js';
import {syncSoon} from './sync.js';
import {cacheKey,isCached,setCached} from './upload.js';
import {LS,guessSeries,nsort} from './util.js';

/* ---------- 書櫃資料 ---------- */
// shelf:   [{key,name,kind,src:'local'|'drive',id,size,parent,drive,lib,coverId,added,mt,folder}]
// folders: [{id,name,parent,added,mt,dsrc,lib}]  dsrc：對應的雲端硬碟資料夾 id；lib：屬於哪個匯入的雲端資料夾
export let syncOK=false,syncT=0;
export const now=()=>Date.now();
export const uid=()=>now().toString(36)+Math.random().toString(36).slice(2,7);
export let shelf=LS.get('shelf',null);
if(!shelf){shelf=[];for(const r of LS.get('recent',[]))shelf.push({key:r.key,name:r.name,kind:r.kind,series:guessSeries(r.name,''),src:r.local?'local':'drive',id:r.id,size:r.size,parent:r.parent,drive:r.drive,added:r.t||now()})}
export let folders=LS.get('folders',null);
export function mkFolder(name,parent,dsrc){const f={id:uid(),name,parent:parent||null,added:now(),mt:now()};if(dsrc)f.dsrc=dsrc;folders.push(f);return f}
if(!folders){
  // 舊版：依系列自動分成資料夾
  folders=[];
  for(const e of shelf)e.added=e.added||now();
  const by=new Map();for(const e of shelf){const s=e.series||'';if(!by.has(s))by.set(s,[]);by.get(s).push(e)}
  for(const[s,bs]of by){
    if(!s||bs.length<2){bs.forEach(e=>e.folder=null);continue}
    const f=mkFolder(s,null);
    const ps=new Set(bs.map(e=>e.parent)),ls=new Set(bs.map(e=>e.lib));
    if(bs.every(e=>e.src==='drive')&&ps.size===1&&[...ps][0]){f.dsrc=[...ps][0];if(ls.size===1&&[...ls][0])f.lib=[...ls][0]}
    bs.forEach(e=>e.folder=f.id);
  }
  LS.set('libs',LS.get('libs',[]).map(l=>({folder:null,sync:true,...l})));
  LS.set('folders',folders);LS.set('shelf',shelf);
}
export const fById=id=>id?folders.find(f=>f.id===id)||null:null;
export function repair(){
  for(const f of folders)if(f.parent&&(!fById(f.parent)||f.parent===f.id))f.parent=null;
  for(const e of shelf)if(e.folder&&!fById(e.folder))e.folder=null;
}
repair();
export const saveShelf=()=>{LS.set('shelf',shelf);syncSoon()};
export const saveFolders=()=>{LS.set('folders',folders);syncSoon()};
export const saveLibs=l=>{LS.set('libs',l);syncSoon()};
export const inShelf=k=>shelf.some(e=>e.key===k);
export let curF=LS.get('curF',null);if(!fById(curF))curF=null;
export function addToShelf(b,folder){
  const old=shelf.find(e=>e.key===b.key);
  const e={key:b.key,name:b.name,kind:b.kind,src:b.src||(String(b.key).startsWith('l:')?'local':'drive'),id:b.id||null,size:b.size||0,parent:b.parent||null,drive:b.drive||null,lib:b.lib||null,coverId:b.coverId||null};
  if(old)Object.assign(old,{...e,name:old.rn?old.name:e.name,lib:e.lib||old.lib,coverId:e.coverId||old.coverId});
  else shelf.push({...e,folder:folder===undefined?curF:folder,added:now(),mt:now()});
  saveShelf();
}
export function subFolders(id){const out=[id];for(let i=0;i<out.length;i++)for(const f of folders)if(f.parent===out[i])out.push(f.id);return out}
export function booksUnder(id){const ids=new Set(subFolders(id));return shelf.filter(e=>ids.has(e.folder))}
export const folderBooks=id=>shelf.filter(e=>(e.folder||null)===(id||null)).sort(nsort);
// 被手動移除的雲端書／資料夾：{key 或 'f:'+雲端資料夾id : libId}，重新同步時不再加回
export const hidden=()=>LS.get('hide',{});
export function hideKeys(es){const h=hidden(),libs=LS.get('libs',[]);for(const e of es)if(e.lib&&libs.some(l=>l.id===e.lib))h[e.key]=e.lib;LS.set('hide',h)}
export function delMark(t,k){const d=LS.get('del',{f:{},b:{}});(d[t]||(d[t]={}))[k]=now();LS.set('del',d)}
export async function dropBooks(es){
  if(!es.length)return;
  const keys=new Set(es.map(e=>e.key));
  hideKeys(es);
  shelf=shelf.filter(e=>!keys.has(e.key));
  for(const e of es){
    if(e.src==='drive'){delMark('b',e.key);if(isCached(e.key)){const ck=cacheKey(e.key);setCached(e.key,false);try{await idb.del('files',ck)}catch{}}lruDrop(e.key);}
    else{LS.del('p:'+e.key);LS.del('pw:'+e.key);try{await idb.del('files',e.key)}catch{}}
    dropCover(e.key);
  }
  saveShelf();
}
export async function removeFromShelf(key){await dropBooks(shelf.filter(e=>e.key===key));renderShelf()}
export async function deleteFolders(ids){
  const all=new Set(ids.flatMap(subFolders));
  const libs=LS.get('libs',[]),gone=libs.filter(l=>all.has(l.folder)||[...all].some(id=>fById(id)?.dsrc===l.id));
  if(gone.length){
    const g=new Set(gone.map(l=>l.id));gone.forEach(l=>delMark('l',l.id));saveLibs(libs.filter(l=>!g.has(l.id)));
    const h=hidden();for(const k in h)if(g.has(h[k]))delete h[k];LS.set('hide',h);
  }
  const h=hidden(),left=LS.get('libs',[]);
  for(const id of all){const f=fById(id);if(f?.dsrc&&f.lib&&left.some(l=>l.id===f.lib))h['f:'+f.dsrc]=f.lib}
  LS.set('hide',h);
  if(all.has(curF)){let f=fById(curF);while(f&&all.has(f.id))f=fById(f.parent);curF=f?f.id:null;LS.set('curF',curF)}
  const es=shelf.filter(e=>all.has(e.folder));
  for(const id of all){delMark('f',id);dropCover('f:'+id)}
  folders=folders.filter(f=>!all.has(f.id));saveFolders();
  await dropBooks(es);
}
export function moveTo(items,dest){
  dest=dest||null;let n=0;
  for(const x of items){
    if(x.t==='f'){const f=fById(x.id);if(!f||subFolders(f.id).includes(dest))continue;f.parent=dest;f.mt=now();n++}
    else{const e=shelf.find(y=>y.key===x.id);if(e){e.folder=dest;e.mt=now();n++}}
  }
  saveFolders();saveShelf();return n;
}

export function set_curF(v){curF=v}
export function set_syncOK(v){syncOK=v}
export function set_syncT(v){syncT=v}
export function set_folders(v){folders=v}
export function set_shelf(v){shelf=v}
