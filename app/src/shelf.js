import {canDir} from './addfiles.js';
import {coverKeys,coverUrl,dropCover,makeCover,queueCover} from './covers.js';
import {progOf,progRatio,progText,stateOf} from './db.js';
import {openDrive,renderLibs,scanAll} from './library.js';
import {openEntry} from './open.js';
import {fromUrl,pasteFiles} from './urldl.js';
import {openSet} from './settings.js';
import {booksUnder,curF,deleteFolders,dropBooks,fById,folderBooks,folders,mkFolder,moveTo,now,removeFromShelf,repair,saveFolders,saveLibs,saveShelf,set_curF,shelf,subFolders} from './store.js';
import {coverGone,syncSoon} from './sync.js';
import {dropOffline,isCached,keepOffline,uploadBooks} from './upload.js';
import {$,KLABEL,LS,fmtSize,iOS,loadingHide,loadingShow,nsort,toast} from './util.js';

/* ---------- 書櫃畫面 ---------- */
// favView：正在看「我的最愛」（不是真的資料夾，curF 仍是 null）
export let favView=LS.get('favView',false)&&!curF;
export let filter='all',view=LS.get('view','list'),selecting=false;export const sel=new Map();
export const hue=s=>{let h=0;for(const c of s)h=(h*31+c.codePointAt(0))%360;return h};
export const SVG={
  heart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3c-.4 0-8.8-4.9-8.8-11A4.9 4.9 0 0 1 12 6.5a4.9 4.9 0 0 1 8.8 2.8c0 6.1-8.4 11-8.8 11z"/></svg>',
  heartOn:'<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3c-.4 0-8.8-4.9-8.8-11A4.9 4.9 0 0 1 12 6.5a4.9 4.9 0 0 1 8.8 2.8c0 6.1-8.4 11-8.8 11z"/></svg>',
  cloudOk:'<svg class="cok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="已在雲端"><title>已在雲端</title><path d="M7 18.5a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9.5z"/><path d="M9.3 13.6l1.9 1.9 3.6-3.6"/></svg>',
  folder:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  doc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>',
  list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8" fill="currentColor"/><circle cx="4.5" cy="12" r=".8" fill="currentColor"/><circle cx="4.5" cy="18" r=".8" fill="currentColor"/></svg>',
  grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/></svg>'
};
export const CAT='<svg aria-hidden="true" viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><path d="M8.4 31.2C5.8 27.4 6.3 20.6 11.2 16.8c1.5-1.1 2.7-2.2 3.3-3.7L14.4 6.3l3.1 2.7c.9-.3 1.9-.3 2.9 0l2.9-2.5-.1 4c.5.8.8 1.6.9 2.5-.6.5-1.3.8-2.1.9-.3 2-.5 4.6-.2 7.4.3 3 .8 6.1.7 9.8"/><path d="M20.7 31.2h2.2"/><path d="M8.4 31.2h7c-.5-2.6.3-5.1 2.4-6.7"/><path d="M8.4 31.2c-4.2.2-6.3-2.4-5.4-5.4.5-1.7 1.9-2.6 3.3-2.5"/><path d="M18.9 10.9c.5.4 1.2.4 1.7 0" stroke-width=".6"/><path d="M24.4 30.6c1.3-.8 2.7-.8 4 .1 1.3-.9 2.7-.9 4-.1l-.3-3.9c-1.3-.7-2.6-.7-3.7.2-1.1-.9-2.4-.9-3.7-.2z" stroke-width=".9"/><path d="M28.4 26.9v3.8" stroke-width=".6"/></svg>';
export const ymd=t=>{if(!t)return'';const d=new Date(t);return`${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`};
export const bare=n=>n.replace(/\.[a-z0-9]{2,4}$/i,'');
export function firstBooks(id,n=6,out=[]){
  for(const e of folderBooks(id)){if(out.length>=n)return out;out.push(e)}
  for(const f of folders.filter(x=>x.parent===id).sort(nsort)){if(out.length>=n)break;firstBooks(f.id,n,out)}
  return out;
}
export function coverEl(keys,label,seed){
  const cv=document.createElement('span');cv.className='cv';cv.style.setProperty('--c',`hsl(0 0% ${24+hue(seed||label)%16}%)`);
  const ph=document.createElement('span');ph.className='ph';ph.innerHTML=CAT;
  const t=document.createElement('span');t.className='t';t.textContent=label;ph.append(t);cv.append(ph);
  const k=keys.find(x=>coverKeys.has(x));
  if(k)coverUrl(k).then(u=>{if(!u)return;const im=document.createElement('img');im.alt='';im.decoding='async';
    // 封面讀不出來（例如 iPhone 資料庫裡的圖壞掉）→ 丟掉重新產生
    im.onerror=()=>{im.remove();cv.classList.remove('has');dropCover(k);const e=shelf.find(x=>x.key===k);if(e)queueCover(e,true)};
    im.src=u;cv.prepend(im);cv.classList.add('has')});
  return cv;
}
export const lastRead=es=>Math.max(0,...es.map(e=>progOf(e.key)?.t||0));
export function itemsHere(){
  const q=$('q').value.trim().toLowerCase();
  let fs,bs;
  if(q){fs=folders.filter(f=>f.name.toLowerCase().includes(q));bs=shelf.filter(e=>e.name.toLowerCase().includes(q))}
  else if(favView){fs=folders.filter(f=>f.fav);bs=shelf.filter(e=>e.fav)}
  else{fs=folders.filter(f=>(f.parent||null)===curF);bs=folderBooks(curF)}
  const under=new Map(fs.map(f=>[f.id,booksUnder(f.id)]));
  if(filter!=='all'){bs=bs.filter(e=>stateOf(e.key)===filter);fs=fs.filter(f=>under.get(f.id).some(e=>stateOf(e.key)===filter))}
  const srt=$('sortSel').value;
  const fA=f=>Math.max(f.added||0,...under.get(f.id).map(e=>e.added||0));
  const cmpF=srt==='namedesc'?(a,b)=>nsort(b,a):srt==='recent'?(a,b)=>(lastRead(under.get(b.id))-lastRead(under.get(a.id)))||nsort(a,b):srt==='added'?(a,b)=>(fA(b)-fA(a))||nsort(a,b):nsort;
  const cmpB=srt==='namedesc'?(a,b)=>nsort(b,a):srt==='recent'?(a,b)=>((progOf(b.key)?.t||0)-(progOf(a.key)?.t||0))||nsort(a,b):srt==='added'?(a,b)=>((b.added||0)-(a.added||0))||nsort(a,b):nsort;
  return{fs:fs.sort(cmpF),bs:bs.sort(cmpB),under,q};
}
export function itemEl(o){
  const isF=o.t==='f',x=isF?o.f:o.e,sk=(isF?'f:':'b:')+(isF?x.id:x.key);
  const it=document.createElement('div');it.className='it'+(sel.has(sk)?' on':'');it.setAttribute('role','listitem');
  const main=document.createElement('button');main.className='main';
  const tx=document.createElement('span');tx.className='tx';
  const nm=document.createElement('span');nm.className='nm';
  const mt=document.createElement('span');mt.className='mt';
  const bt=document.createElement('span');bt.className='bt';
  let cv;
  if(isF){
    const under=o.under||booksUnder(x.id),fb=firstBooks(x.id);
    cv=coverEl(['f:'+x.id,...fb.map(e=>e.key)],x.name,x.name);
    fb.slice(0,1).forEach(e=>queueCover(e,true));
    nm.textContent=x.name;
    const subs=folders.filter(f=>f.parent===x.id).length,direct=folderBooks(x.id).length;
    mt.textContent=[ymd(Math.max(x.added||0,...under.map(e=>e.added||0))),(subs+direct)+' 項'].filter(Boolean).join('・');
    bt.innerHTML=SVG.folder+(under.length&&under.every(e=>e.src==='drive')?SVG.cloudOk:'');
    main.setAttribute('aria-label','資料夾：'+x.name);
  }else{
    cv=coverEl([x.key],bare(x.name),fById(x.folder)?.name||x.name);
    nm.textContent=bare(x.name);
    mt.textContent=[KLABEL[x.kind]||'',x.size?fmtSize(x.size):'',x.src==='local'?'只在手機':'',ymd(x.added)].filter(Boolean).join('・');
    bt.innerHTML=SVG.doc+(x.src==='drive'?SVG.cloudOk:'');
    const st=stateOf(x.key);
    if(st==='reading'){const r=progRatio(x.key),pb=document.createElement('span');pb.className='pb';const i=document.createElement('i');i.style.width=Math.max(2,r*100)+'%';pb.append(i);const pc=document.createElement('span');pc.textContent=Math.round(r*100)+'%';bt.append(pb,pc)}
  }
  tx.append(nm,mt,bt);main.append(cv,tx);
  // 長按（約 0.5 秒）跳出選單，放開後不會打開
  let lpT=0,lpFired=false,lpX=0,lpY=0;
  const lpCancel=()=>{clearTimeout(lpT);lpT=0};
  main.addEventListener('touchstart',ev=>{if(selecting)return;lpFired=false;const t=ev.touches[0];lpX=t.clientX;lpY=t.clientY;
    lpT=setTimeout(()=>{lpT=0;lpFired=true;navigator.vibrate?.(10);isF?folderMenu(x):bookMenu(x)},500)},{passive:true});
  main.addEventListener('touchmove',ev=>{const t=ev.touches[0];if(Math.hypot(t.clientX-lpX,t.clientY-lpY)>10)lpCancel()},{passive:true});
  main.addEventListener('touchend',ev=>{lpCancel();if(lpFired&&ev.cancelable)ev.preventDefault()});
  main.addEventListener('touchcancel',lpCancel);
  main.addEventListener('contextmenu',ev=>{ev.preventDefault();if(!lpFired&&!selecting){lpFired=true;isF?folderMenu(x):bookMenu(x)}});
  main.onclick=()=>{
    if(lpFired){lpFired=false;return}
    if(selecting){sel.has(sk)?sel.delete(sk):sel.set(sk,{t:o.t,id:isF?x.id:x.key});it.classList.toggle('on',sel.has(sk));updSel();return}
    isF?enterFolder(x.id):openEntry(x);
  };
  const ck=document.createElement('span');ck.className='ck';ck.textContent='✓';
  const mo=document.createElement('button');mo.className='more';mo.innerHTML=SVG.more;mo.setAttribute('aria-label','更多：'+x.name);
  mo.onclick=ev=>{ev.stopPropagation();isF?folderMenu(x):bookMenu(x)};
  // 右下角愛心：加入／移出我的最愛
  // 網格：放在封面右下角（封面在按鈕裡，所以用 span 當按鈕）；列表：放在這一列右下角
  const g=view==='grid',hv=document.createElement(g?'span':'button');hv.className='fav'+(x.fav?' on':'');hv.innerHTML=x.fav?SVG.heartOn:SVG.heart;
  hv.setAttribute('aria-label',(x.fav?'移出我的最愛：':'加入我的最愛：')+(isF?x.name:bare(x.name)));hv.setAttribute('aria-pressed',!!x.fav);
  if(g){hv.setAttribute('role','button');hv.tabIndex=0;for(const t of['touchstart','touchend','contextmenu'])hv.addEventListener(t,ev=>ev.stopPropagation())}
  hv.onclick=ev=>{ev.stopPropagation();ev.preventDefault();if(!selecting)toggleFav(o.t,x)};
  if(g)cv.append(hv);
  it.append(ck,main,mo);if(!g)it.append(hv);return it;
}
export function toggleFav(t,x){
  if(x.fav)delete x.fav;else x.fav=1;
  x.mt=now();t==='f'?saveFolders():saveShelf();
  renderShelf();toast(x.fav?'已加入我的最愛':'已移出我的最愛');
}
export function openFav(noHist){
  if(selecting){selecting=false;sel.clear()}
  set_curF(null);LS.set('curF',null);favView=true;LS.set('favView',true);
  if(!noHist)history.pushState({f:null,fav:1},'');
  renderShelf();scrollTo({top:0});
}
export let rsT=0;
export function renderShelfSoon(){clearTimeout(rsT);rsT=setTimeout(renderShelf,250)}
export function renderPath(n){
  const p=$('path');p.textContent='';
  const chain=[];for(let f=fById(curF);f&&chain.length<50;f=fById(f.parent))chain.unshift(f);
  const q=$('q').value.trim();
  const crumbs=[{id:null,name:'全部'},...chain.map(f=>({id:f.id,name:f.name}))];
  if(favView&&!q)crumbs.push({id:'?',name:'我的最愛'});
  if(q)crumbs.push({id:'?',name:'搜尋結果'});
  crumbs.forEach((c,i)=>{
    if(i){const s=document.createElement('span');s.className='sep';s.textContent='›';p.append(s)}
    if(i===crumbs.length-1){const b=document.createElement('b');b.textContent=c.name+' ';const k=document.createElement('span');k.className='n';k.textContent=n;b.append(k);p.append(b)}
    else{const b=document.createElement('button');b.textContent=c.name;b.onclick=()=>{if(q){$('q').value=''}enterFolder(c.id)};p.append(b)}
  });
  $('fMore').hidden=!curF||!!q;
}
export function renderShelf(){
  repair();
  const empty=!shelf.length&&!folders.length;
  $('intro').hidden=!empty;$('introAdd').hidden=!empty;$('shelfTools').hidden=empty;
  $('rescan').hidden=!LS.get('libs',[]).some(l=>l.sync!==false);
  const scope=curF?booksUnder(curF):shelf;
  const{fs,bs,under,q}=itemsHere();
  renderHero(!!q);renderPath(fs.length+bs.length);
  const box=$('items');box.className='items '+view+(selecting?' selecting':'');box.textContent='';
  const frag=document.createDocumentFragment();
  for(const f of fs)frag.append(itemEl({t:'f',f,under:under.get(f.id)}));
  for(const e of bs)frag.append(itemEl({t:'b',e}));
  box.append(frag);
  for(const e of bs.slice(0,30).reverse())queueCover(e,true);
  const nm=$('noMatch');nm.hidden=empty||fs.length+bs.length>0;
  nm.textContent=q?'沒有符合的書':favView?'還沒有加入我的最愛。按書或資料夾右下角的愛心就能加入。':'這個資料夾是空的。可以用上面的按鈕加入書、建立子資料夾，或把其他書搬進來。';
  $('viewBtn').innerHTML=view==='list'?SVG.grid:SVG.list;$('viewBtn').setAttribute('aria-label',view==='list'?'切換成網格':'切換成清單');
  // 頂部愛心：在我的最愛裡時是實心
  $('favBtn').innerHTML=favView?SVG.heartOn:SVG.heart;$('favBtn').setAttribute('aria-pressed',favView);
  updSel();
}
export function renderHero(searching){
  const h=$('hero');h.textContent='';
  let best=null,bt=0;
  for(const e of shelf){const p=progOf(e.key);if(p&&!p.done&&(p.t||0)>bt){bt=p.t||0;best=e}}
  h.hidden=!best||!!curF||favView||searching;if(h.hidden)return;
  const cvw=coverEl([best.key],bare(best.name),fById(best.folder)?.name||best.name);
  const d=document.createElement('div');
  const sm=document.createElement('small');sm.textContent='繼續閱讀'+(fById(best.folder)?'・'+fById(best.folder).name:'');
  const b=document.createElement('b');b.textContent=bare(best.name);
  const pt=document.createElement('small');pt.textContent=progText(best.key);
  const pb=document.createElement('div');pb.className='pb';const i=document.createElement('i');i.style.width=progRatio(best.key)*100+'%';pb.append(i);
  const go=document.createElement('button');go.className='btn pri';go.textContent='繼續看';go.onclick=()=>openEntry(best);
  d.append(sm,b,pt,pb,go);h.append(cvw,d);
}
export function enterFolder(id,noHist){
  id=id&&fById(id)?id:null;
  if(selecting){selecting=false;sel.clear()}
  set_curF(id);LS.set('curF',id);favView=false;LS.set('favView',false);
  if(!noHist)history.pushState({f:id},'');
  renderShelf();scrollTo({top:0});
}
$('q').oninput=renderShelfSoon;
$('sortSel').value=LS.get('sort2','name');
$('sortSel').onchange=e=>{LS.set('sort2',e.target.value);renderShelf()};
$('viewBtn').onclick=()=>{view=view==='list'?'grid':'list';LS.set('view',view);renderShelf()};
$('favBtn').onclick=()=>{if(favView)enterFolder(null);else openFav()};
$('fMore').onclick=()=>{const f=fById(curF);if(f)folderMenu(f)};
export async function newFolderDlg(){
  const r=await ask({title:'新增資料夾',note:curF?'建立在「'+fById(curF).name+'」裡面':'建立在最外層',input:'',buttons:[{k:'ok',label:'建立',cls:'pri'}]});
  const v=r?.v?.trim();if(!v)return;
  mkFolder(v,curF);saveFolders();renderShelf();toast('已建立「'+v+'」');
}
$('addBtn').onclick=async()=>{
  const where=curF?'放進「'+fById(curF).name+'」':'放在最外層';
  const r=await ask({title:'加入',note:'新加入的東西會'+where,buttons:[
    {k:'drive',label:'從雲端硬碟匯入資料夾'},
    {k:'file',label:'從手機加入檔案',now:()=>$('fileIn').click()},
    {k:'paste',label:'貼上檔案',kb:true},
    {k:'url',label:'從網址下載',kb:true},
    canDir&&{k:'dir',label:'加入手機資料夾',now:()=>$('dirIn').click()},
    {k:'folder',label:'新增資料夾',kb:true}]});
  if(r?.k==='drive')openDrive();else if(r?.k==='url')fromUrl();else if(r?.k==='paste')pasteFiles();else if(r?.k==='folder')newFolderDlg();
};

/* 多選 */
export function updSel(){
  $('selBar').hidden=!selecting;$('selBtn').setAttribute('aria-pressed',selecting);
  $('selN').textContent=`已選 ${sel.size} 項`;$('selMove').disabled=$('selDel').disabled=!sel.size;
  document.body.style.paddingBottom=selecting?'84px':'';
}
$('selBtn').onclick=()=>{selecting=!selecting;sel.clear();renderShelf()};
$('selDone').onclick=()=>{selecting=false;sel.clear();renderShelf()};
$('selAll').onclick=()=>{const{fs,bs}=itemsHere();for(const f of fs)sel.set('f:'+f.id,{t:'f',id:f.id});for(const e of bs)sel.set('b:'+e.key,{t:'b',id:e.key});renderShelf()};
$('selUp').onclick=()=>{const xs=[...sel.values()];const es=[...new Set([...xs.filter(x=>x.t==='f').flatMap(x=>booksUnder(x.id)),...shelf.filter(e=>xs.some(x=>x.t==='b'&&x.id===e.key))])];uploadBooks(es).then(()=>{selecting=false;sel.clear();renderShelf()})};
$('selMove').onclick=async()=>{if(await moveDlg([...sel.values()])){selecting=false;sel.clear();renderShelf()}};
$('selDel').onclick=async()=>{
  const xs=[...sel.values()],fids=xs.filter(x=>x.t==='f').map(x=>x.id),es=shelf.filter(e=>xs.some(x=>x.t==='b'&&x.id===e.key));
  const n=fids.reduce((a,id)=>a+booksUnder(id).length,0)+es.length;
  const r=await ask({title:`移除選取的 ${xs.length} 項？`,note:`共 ${n} 本書會從書櫃移除`+(fids.length?`，${fids.length} 個資料夾也會刪除`:'')+'。手機加入的檔案會一併刪除；雲端硬碟裡的檔案不會被刪。',buttons:[{k:'y',label:'移除',cls:'danger'}]});
  if(r?.k!=='y')return;
  await deleteFolders(fids);await dropBooks(es);selecting=false;sel.clear();renderShelf();renderLibs();toast('已移除');
};

/* 通用對話框 */
export let aRes=null;
export function ask({title,note='',input,buttons,left,ph=''}){
  $('aT').textContent=title;$('aN').textContent=note;$('aN').hidden=!note;
  const inp=$('aIn');inp.hidden=input==null;inp.value=input??'';inp.placeholder=ph;
  const box=$('aActs');box.textContent='';
  for(const b of buttons.filter(Boolean)){
    const el=document.createElement('button');el.className='btn'+(b.cls?' '+b.cls:'')+(left?' left':'');el.textContent=b.label;
    el.onclick=()=>{if(b.now)b.now();if(b.kb)$('kbP').focus();closeAsk({k:b.k,v:inp.value})};box.append(el);
  }
  const c=document.createElement('button');c.className='btn';c.textContent='取消';c.onclick=()=>closeAsk(null);box.append(c);
  $('aDlg').hidden=false;
  // iPhone 只有在點按的當下叫出鍵盤：前一個按鈕先把鍵盤叫出來（kbP），這裡再接手
  const kb=document.activeElement===$('kbP');
  if(input!=null&&(kb||!iOS)){inp.focus();try{inp.setSelectionRange(0,inp.value.length)}catch{}}
  else if(kb)$('kbP').blur();
  return new Promise(r=>{aRes?.(null);aRes=r});
}
export function closeAsk(v){if(document.activeElement===$('aIn'))$('aIn').blur();$('aDlg').hidden=true;const r=aRes;aRes=null;r?.(v)}
$('aDlg').onclick=e=>{if(e.target.id==='aDlg')closeAsk(null)};
$('aIn').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('aActs').firstElementChild?.click()}};

export async function moveDlg(items){
  const block=new Set(items.filter(x=>x.t==='f').flatMap(x=>subFolders(x.id)));
  const opts=[{k:'__root',label:'全部（最外層）'}];
  (function walk(pid,d){for(const f of folders.filter(x=>(x.parent||null)===pid).sort(nsort)){if(block.has(f.id))continue;opts.push({k:f.id,label:'　'.repeat(d)+'▸ '+f.name});walk(f.id,d+1)}})(null,0);
  opts.push({k:'__new',label:'＋ 新資料夾…',kb:true});
  const r=await ask({title:`搬移 ${items.length} 項到…`,buttons:opts,left:true});
  if(!r)return false;
  let dest=r.k==='__root'?null:r.k;
  if(r.k==='__new'){
    const n=await ask({title:'新資料夾名稱',note:curF?'建立在「'+fById(curF).name+'」裡面':'建立在最外層',input:'',buttons:[{k:'ok',label:'建立並搬進去',cls:'pri'}]});
    const v=n?.v?.trim();if(!v)return false;dest=mkFolder(v,curF).id;
  }
  const c=moveTo(items,dest);renderShelf();toast(`已搬移 ${c} 項到「${dest?fById(dest).name:'全部'}」`);return true;
}

/* 單本選單 */
export async function bookMenu(e){
  const st=stateOf(e.key);
  const r=await ask({title:bare(e.name),note:[fById(e.folder)?.name,KLABEL[e.kind],e.size?fmtSize(e.size):'',e.src==='drive'?'雲端硬碟':'手機',progText(e.key)].filter(Boolean).join('・'),buttons:[
    {k:'open',label:st==='reading'?'繼續閱讀':'開始閱讀',cls:'pri'},
    st!=='new'&&{k:'restart',label:'從頭開始讀'},
    {k:'rename',label:'改名',kb:true},
    {k:'move',label:'搬移到…'},
    {k:'cover',label:'更換封面（從手機選圖片）',now:()=>pickCover(e.key)},
    {k:'google',label:'到 Google 找封面圖片',now:()=>window.open('https://www.google.com/search?tbm=isch&q='+encodeURIComponent(bare(e.name)+' 漫畫 封面'),'_blank')},
    customCov(e.key)&&{k:'uncover',label:'改回自動封面（用書的第一頁）'},
    {k:'rs',label:'閱讀設定（只套用這本）'+(e.rs?'・已自訂':'')},
    e.src==='local'&&{k:'up',label:'上傳到雲端硬碟'},
    e.src==='drive'&&(isCached(e.key)?{k:'unoff',label:'刪除手機裡的那份（改從雲端讀）'}:{k:'off',label:'下載到手機（離線也能看）'}),
    {k:'del',label:'從書櫃移除',cls:'danger'}]});
  if(!r)return;
  if(r.k==='open')openEntry(e);
  else if(r.k==='restart'){LS.del('p:'+e.key);openEntry(e)}
  else if(r.k==='mark'){const p=progOf(e.key)||{i:0,n:0};p.done=!p.done;if(!p.done){p.i=0;p.pct=0;p.cfi=null}p.t=now();LS.set('p:'+e.key,p);syncSoon();renderShelf()}
  else if(r.k==='move')moveDlg([{t:'b',id:e.key}]);
  else if(r.k==='rename'){
    const ex=(/\.[a-z0-9]{2,4}$/i.exec(e.name)||[''])[0];
    const x=await ask({title:'書名',input:bare(e.name),buttons:[{k:'ok',label:'儲存',cls:'pri'}]});
    const v=x?.v?.trim();
    // 只改書櫃裡顯示的名稱（rn 記號讓雲端同步、重新掃描時不會改回去）
    if(v&&v!==bare(e.name)){e.name=v+ex;e.rn=1;e.mt=now();saveShelf();renderShelf();toast('已改名')}
  }
  else if(r.k==='google')pasteCover(e.key,bare(e.name));
  else if(r.k==='uncover'){setCustomCov(e.key,false);dropCover(e.key);coverGone(e.key);renderShelf();queueCover(e,true)}
  else if(r.k==='rs')openSet('read',e);
  else if(r.k==='up')uploadBooks([e]);
  else if(r.k==='off')keepOffline(e);
  else if(r.k==='unoff')dropOffline(e);
  else if(r.k==='del'){
    const c=await ask({title:'移除「'+bare(e.name)+'」？',note:e.src==='local'?'手機加入的檔案也會一併刪除。':'雲端硬碟裡的檔案不會被刪，之後同步也不會再加回來。',buttons:[{k:'y',label:'移除',cls:'danger'}]});
    if(c?.k==='y'){await removeFromShelf(e.key);toast('已移除')}
  }
}

// 書自己選過封面的記號（才會出現「改回自動封面」）
export const customCov=k=>LS.get('ccov',[]).includes(k);
export function setCustomCov(k,v){const a=LS.get('ccov',[]).filter(x=>x!==k);if(v)a.push(k);LS.set('ccov',a)}
/* 資料夾選單 */
export function pickCover(key){
  const inp=$('cvIn');
  inp.onchange=async()=>{
    const f=inp.files[0];inp.value='';if(!f)return;
    if(await makeCover(key,f,{force:true,raw:true})){if(!key.startsWith('f:'))setCustomCov(key,true);toast('已更換封面');renderShelf()}else toast('這張圖片無法使用');
  };
  inp.click();
}
// 從剪貼簿（圖片或圖片網址）設定封面
export let clipP=null;
export async function readClip(){
  // 只在點按當下呼叫一次（iPhone 會跳「貼上」確認泡泡，之後再讀就不算點按了）
  if(navigator.clipboard?.read){
    try{
      const items=await navigator.clipboard.read();
      for(const it of items){const im=it.types.find(t=>t.startsWith('image/'));if(im)return{blob:await it.getType(im)}}
      for(const t of['text/uri-list','text/plain','text/html'])for(const it of items)if(it.types.includes(t)){
        const v=await (await it.getType(t)).text();
        if(t==='text/html'){const m=v.match(/<img[^>]+src=["']([^"']+)/i)||v.match(/href=["']([^"']+)/i);if(m)return{text:m[1]}}
        else if(imgUrlOf(v))return{text:v};
      }
      return{text:''};
    }catch(e){return{err:e}}
  }
  try{return{text:await navigator.clipboard.readText()}}catch(e){return{err:e}}
}
// 在輸入框長按「貼上」：系統貼上一定拿得到圖片（不受網頁讀剪貼簿的限制）
export function pasteData(cd){
  for(const it of cd?.items||[])if(it.kind==='file'&&it.type.startsWith('image/')){const f=it.getAsFile();if(f)return{blob:f}}
  const h=cd?.getData('text/html');if(h){const m=h.match(/<img[^>]+src=["']([^"']+)/i);if(m)return{text:m[1]}}
  const t=cd?.getData('text/uri-list')||cd?.getData('text/plain');return t?{text:t}:null;
}
export function imgUrlOf(t){
  t=(t||'').trim();const m=t.match(/https?:\/\/\S+|data:image\/[^\s]+/);if(!m)return null;
  let u=m[0];
  try{const x=new URL(u);const w=x.searchParams.get('imgurl')||x.searchParams.get('mediaurl');if(w)u=w}catch{}
  return u;
}
export async function urlImage(u){
  try{const r=await fetch(u);if(r.ok){const b=await r.blob();if(b.type.startsWith('image/'))return b}}catch{}
  // 大多數網站不允許網頁直接讀圖片，改透過圖片轉送服務 wsrv.nl 取得
  const r=await fetch('https://wsrv.nl/?url='+encodeURIComponent(u)+'&w=900&output=jpg');
  if(!r.ok)throw new Error('讀不到這張圖片');
  return r.blob();
}
export async function pasteCover(key,name){
  const inp=$('aIn');
  inp.onpaste=e=>{const d=pasteData(e.clipboardData);if(d?.blob){e.preventDefault();closeAsk({k:'img',blob:d.blob})}else if(d?.text&&imgUrlOf(d.text)){e.preventDefault();closeAsk({k:'url',v:d.text})}};
  try{for(;;){
    const r=await ask({title:'貼上「'+name+'」的封面',note:'在 Google 圖片長按喜歡的圖，選「拷貝」，回到這裡按「貼上」，再點一下 iPhone 跳出的「貼上」小泡泡（這是 iPhone 規定的確認）。',input:'',ph:'長按這裡貼上圖片或圖片網址',buttons:[
      {k:'clip',label:'貼上',cls:'pri',now:()=>{clipP=readClip()}},
      {k:'url',label:'使用上面的網址'}]});
    if(!r)return;
    let blob=r.blob||null,text=r.v;
    if(r.k==='clip'){const c=await clipP;if(c?.blob)blob=c.blob;else text=c?.text||''}
    try{
      if(!blob){const u=imgUrlOf(text);if(!u){toast(r.k==='clip'?'讀不到剪貼簿，請長按輸入框選「貼上」':'請貼上圖片或圖片網址');continue}loadingShow('讀取圖片…');blob=await urlImage(u)}
      if(await makeCover(key,blob,{force:true,raw:true})){if(!key.startsWith('f:'))setCustomCov(key,true);loadingHide();toast('已更換封面');renderShelf();return}
      throw new Error('這張圖片無法使用');
    }catch(e){loadingHide();toast((e.message||'讀取失敗')+'，換一張試試')}
  }}finally{inp.onpaste=null}
}
export async function folderMenu(f){
  const libs=LS.get('libs',[]),lib=libs.find(l=>l.folder===f.id),n=booksUnder(f.id).length,nl=booksUnder(f.id).filter(e=>e.src==='local').length,custom=coverKeys.has('f:'+f.id);
  const r=await ask({title:f.name,note:`共 ${n} 本`+(lib?'・從雲端硬碟匯入'+(lib.sync!==false?'（自動同步新檔案）':''):''),buttons:[
    {k:'cover',label:custom?'更換封面（從手機選圖片）':'上傳封面（從手機選圖片）',cls:'pri',now:()=>pickCover('f:'+f.id)},
    {k:'google',label:'到 Google 找封面圖片',now:()=>window.open('https://www.google.com/search?tbm=isch&q='+encodeURIComponent(f.name+' 漫畫 封面'),'_blank')},
    custom&&{k:'uncover',label:'改回自動封面（用第一本書的封面）'},
    {k:'rename',label:'改名',kb:true},
    {k:'move',label:'搬移到…'},
    {k:'rs',label:'閱讀設定（套用到裡面所有的書）'+(f.rs?'・已自訂':'')},
    nl&&{k:'up',label:`上傳到雲端硬碟（${nl} 本只在手機）`},
    lib&&{k:'sync',label:lib.sync!==false?'關閉自動同步雲端新檔案':'開啟自動同步雲端新檔案'},
    lib&&{k:'pull',label:'立即從雲端更新'},
    {k:'del',label:'刪除資料夾',cls:'danger'}]});
  if(!r)return;
  if(r.k==='google')pasteCover('f:'+f.id,f.name);
  else if(r.k==='uncover'){dropCover('f:'+f.id);coverGone('f:'+f.id);renderShelf()}
  else if(r.k==='rename'){
    const x=await ask({title:'資料夾名稱',input:f.name,buttons:[{k:'ok',label:'儲存',cls:'pri'}]});
    const v=x?.v?.trim();if(v&&v!==f.name){f.name=v;f.mt=now();saveFolders();renderShelf()}
  }
  else if(r.k==='move')moveDlg([{t:'f',id:f.id}]);
  else if(r.k==='rs')openSet('read',f);
  else if(r.k==='up')uploadBooks(booksUnder(f.id));
  else if(r.k==='sync'){lib.sync=lib.sync===false;lib.mt=now();saveLibs(libs);renderShelf();renderLibs();toast(lib.sync?'已開啟：雲端新增的檔案會自動加進來':'已關閉自動同步');if(lib.sync)scanAll(false,lib.id)}
  else if(r.k==='pull')scanAll(false,lib.id);
  else if(r.k==='del'){
    const c=await ask({title:'刪除「'+f.name+'」？',note:`裡面的子資料夾和 ${n} 本書都會從書櫃移除。手機加入的檔案會一併刪除；雲端硬碟裡的檔案不會被刪`+(lib?'，這個雲端資料夾也會停止同步。':'。'),buttons:[{k:'y',label:'刪除',cls:'danger'}]});
    if(c?.k==='y'){await deleteFolders([f.id]);renderShelf();renderLibs();toast('已刪除「'+f.name+'」')}
  }
}
