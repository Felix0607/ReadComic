import {API,api,authFetch,authed,dl,token} from './auth.js';
import {fileGet,idb} from './db.js';
import {localCopy,parseBook} from './open.js';
import {one} from './pdf.js';
import {renderShelf,renderShelfSoon} from './shelf.js';
import {inShelf,shelf} from './store.js';
import {cloudCover,coverUp} from './sync.js';
import {IMG,LS,loadLib,nsort,res} from './util.js';

/* ---------- 封面（壓縮成小張 JPEG 存在手機，並同步到雲端） ---------- */
export const coverKeys=new Set(),coverUrls=new Map(),coverTried=new Set();
idb.keys('covers').then(ks=>{ks.forEach(k=>coverKeys.add(k));renderShelf();queueMissingCovers()}).catch(()=>{});
export async function coverUrl(key){
  if(coverUrls.has(key))return coverUrls.get(key);
  const b=await idb.get('covers',key).catch(()=>null);if(!b)return null;
  const u=URL.createObjectURL(b);coverUrls.set(key,u);return u;
}
export function dropCover(key){
  coverKeys.delete(key);coverTried.delete(key);
  const u=coverUrls.get(key);if(u){URL.revokeObjectURL(u);coverUrls.delete(key)}
  idb.del('covers',key).catch(()=>{});
}
export async function makeCover(key,blob,o={}){
  if(!blob||(coverKeys.has(key)&&!o.force))return false;
  const u=URL.createObjectURL(blob);
  try{
    const im=new Image();im.src=u;await im.decode();
    const W=300,H=450,c=document.createElement('canvas');c.width=W;c.height=H;
    let sx=0,sw=im.naturalWidth;const sh=im.naturalHeight;
    if(!o.raw&&sw>sh*1.15){sw=sw/2;sx=sw}
    const r=Math.max(W/sw,H/sh),dw=sw*r,dh=sh*r;
    c.getContext('2d').drawImage(im,sx,0,sw,sh,(W-dw)/2,(H-dh)/2,dw,dh);
    const out=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.8));
    await idb.put('covers',key,out);
    const old=coverUrls.get(key);if(old){URL.revokeObjectURL(old);coverUrls.delete(key)}
    coverKeys.add(key);renderShelfSoon();
    if(!o.fromCloud)coverUp(key);
    return true;
  }catch{return false}finally{URL.revokeObjectURL(u)}
}
export const coverQ=[];export let coverRun=0;
export function wantCover(e){return!coverKeys.has(e.key)&&!coverTried.has(e.key)&&(e.src==='local'||authed())}
export function queueCover(e,front){
  if(!e||!wantCover(e))return;
  const i=coverQ.findIndex(x=>x.key===e.key);
  if(i>=0){if(!front)return;coverQ.splice(i,1)}
  front?coverQ.unshift(e):coverQ.push(e);runCovers();
}
export function queueMissingCovers(){for(const e of shelf)queueCover(e)}
export function runCovers(){
  while(coverRun<2&&coverQ.length){
    coverRun++;
    (async()=>{
      try{
        while(coverQ.length){
          const e=coverQ.shift();
          if(!inShelf(e.key)||!wantCover(e))continue;
          coverTried.add(e.key);
          try{await makeCover(e.key,await coverBlob(e))}catch{}
        }
      }finally{coverRun--}
    })();
  }
}
export async function firstPage(e,blob){
  if(!blob)return null;
  const r=await parseBook(e,blob,true);if(!r)return null;
  try{return one(r.coverGet?await r.coverGet():await r.pages[0]?.get())}finally{try{r.cleanup?.()}catch{}}
}
export async function coverBlob(e){
  if(e.src==='local'){
    if(e.kind==='imgs'){const fs=await idb.get('files',e.key);return fs?.[0]||null}
    return firstPage(e,await fileGet(e.key));
  }
  if(await cloudCover(e.key))return null;
  if(e.kind==='folder')return e.coverId?dl(e.coverId):null;
  {const lc=await localCopy(e.key);if(lc)return firstPage(e,lc)}
  if(e.kind==='pdf'){
    const t=await driveThumb(e.id);if(t)return t;
    try{const b=await pdfFirstRemote(e);if(b)return b}catch{}
  }else{
    try{const b=await zipCoverRemote(e);if(b)return b}catch{}
  }
  // 太大的書不整本下載（iPhone 記憶體會不夠）
  if((e.size||0)>64e6)return null;
  return firstPage(e,await dl(e.id));
}
// PDF：先試雲端硬碟自己產生的縮圖
export async function driveThumb(id){
  try{
    const m=await api('files/'+encodeURIComponent(id),{fields:'thumbnailLink',supportsAllDrives:true});
    if(!m.thumbnailLink)return null;
    const r=await fetch(m.thumbnailLink.replace(/=s\d+$/,'=s900'));if(!r.ok)return null;
    const b=await r.blob();return b.type.startsWith('image/')&&b.size>2000?b:null;
  }catch{return null}
}
// PDF：只讀需要的部分來畫第一頁（伺服器不支援時 pdf.js 會整本下載）
export async function pdfFirstRemote(e){
  await loadLib('pdf');
  const pws=[LS.get('pw:'+e.key,null),...LS.get('pws',[])].filter((x,i,a)=>x&&a.indexOf(x)===i);
  const task=pdfjsLib.getDocument({url:API+'files/'+encodeURIComponent(e.id)+'?alt=media&supportsAllDrives=true',httpHeaders:{Authorization:'Bearer '+token},disableAutoFetch:true,disableStream:true,rangeChunkSize:262144});
  task.onPassword=upd=>{const p=pws.shift();if(p)upd(p);else task.destroy()};
  const doc=await task.promise;
  try{
    const p=await doc.getPage(1),v1=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(3,900/Math.max(v1.width,1))});
    const c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
    const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    await p.render({canvasContext:ctx,viewport:v}).promise;
    return await new Promise(ok=>c.toBlob(ok,'image/jpeg',.9));
  }finally{doc.destroy()}
}
// CBZ／EPUB：用 Range 只讀 ZIP 目錄和封面那一張
export async function rangeGet(id,a,b){
  if(b<a)return new Uint8Array(0);
  const r=await authFetch(API+'files/'+encodeURIComponent(id)+'?alt=media&supportsAllDrives=true',{headers:{Range:`bytes=${a}-${b}`}});
  if(r.status!==206){try{r.body?.cancel()}catch{}throw new Error('不支援部分下載')}
  return new Uint8Array(await r.arrayBuffer());
}
export async function rzip(id,size){
  const tl=Math.min(size,65557),t=await rangeGet(id,size-tl,size-1);
  let p=-1;for(let i=t.length-22;i>=0;i--)if(t[i]===0x50&&t[i+1]===0x4b&&t[i+2]===5&&t[i+3]===6){p=i;break}
  if(p<0)throw new Error('zip');
  const dv=new DataView(t.buffer,t.byteOffset,t.byteLength);
  const cnt=dv.getUint16(p+10,true),cs=dv.getUint32(p+12,true),co=dv.getUint32(p+16,true);
  if(co===0xffffffff||cnt===0xffff)throw new Error('zip64');
  const c=await rangeGet(id,co,co+cs-1),cv=new DataView(c.buffer,c.byteOffset,c.byteLength),td=new TextDecoder(),ents=[];
  let q=0;
  for(let i=0;i<cnt&&q+46<=c.length;i++){
    if(cv.getUint32(q,true)!==0x02014b50)break;
    const m=cv.getUint16(q+10,true),csz=cv.getUint32(q+20,true),nl=cv.getUint16(q+28,true),el=cv.getUint16(q+30,true),cl=cv.getUint16(q+32,true),off=cv.getUint32(q+42,true);
    ents.push({name:td.decode(c.subarray(q+46,q+46+nl)),m,csz,off});q+=46+nl+el+cl;
  }
  const read=async x=>{
    const h=await rangeGet(id,x.off,x.off+29),hv=new DataView(h.buffer,h.byteOffset,h.byteLength);
    const st=x.off+30+hv.getUint16(26,true)+hv.getUint16(28,true),d=await rangeGet(id,st,st+x.csz-1);
    if(x.m===0)return new Blob([d]);
    if(x.m===8)return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    throw new Error('zip method');
  };
  return{ents,read};
}
export async function zipCoverRemote(e){
  if(!e.size||!('DecompressionStream' in window))throw new Error('skip');
  const z=await rzip(e.id,e.size);
  const isImg=n=>IMG.test(n)&&!/(^|\/)(__MACOSX|\.)/.test(n);
  if(e.kind==='zip'){const x=z.ents.filter(y=>isImg(y.name)).sort(nsort)[0];return x?z.read(x):null}
  const get=n=>z.ents.find(y=>y.name===n);
  const txt=async n=>{const x=get(n);return x?(await z.read(x)).text():null};
  const P=new DOMParser(),cont=await txt('META-INF/container.xml');if(!cont)return null;
  const opfPath=P.parseFromString(cont,'application/xml').getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');
  const os=opfPath&&await txt(opfPath);if(!os)return null;
  const opf=P.parseFromString(os,'application/xml'),items={};
  for(const it of opf.getElementsByTagNameNS('*','item'))items[it.getAttribute('id')]={href:res(opfPath,it.getAttribute('href')),type:it.getAttribute('media-type')||'',props:it.getAttribute('properties')||''};
  const mc=[...opf.getElementsByTagNameNS('*','meta')].find(m=>m.getAttribute('name')==='cover')?.getAttribute('content');
  const vs=Object.values(items);
  const h=vs.find(i=>/cover-image/.test(i.props))?.href||items[mc]?.href||vs.find(i=>i.type.startsWith('image/')&&/cover/i.test(i.href))?.href||vs.find(i=>i.type.startsWith('image/'))?.href;
  const x=h&&get(h);return x?z.read(x):null;
}
