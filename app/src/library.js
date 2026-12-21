import {api,authed,inDir,listAll,login,renderAuth} from './auth.js';
import {queueMissingCovers} from './covers.js';
import {progText} from './db.js';
import {openSource,srcOf} from './open.js';
import {ask,enterFolder,renderShelf} from './shelf.js';
import {addToShelf,curF,delMark,deleteFolders,dropBooks,fById,folders,hidden,inShelf,mkFolder,now,saveFolders,saveLibs,saveShelf,set_shelf,shelf} from './store.js';
import {upInfo,upQ} from './upload.js';
import {$,BOOK,KLABEL,LS,fmtSize,kindOf,loadingHide,loadingProg,loadingShow,nsort,toast} from './util.js';

/* ---------- 雲端資料夾匯入與同步 ---------- */
export async function scanLib(lib,onp){
  const found=[],tree=new Map([[lib.id,{name:lib.name,parent:null}]]),q=[{id:lib.id,name:lib.name,depth:0,parentId:null}];let n=0;
  while(q.length&&n<3000){
    const f=q.shift();n++;onp?.(n,found.length);
    const files=await inDir(f.id,lib.drive);
    const imgs=files.filter(x=>kindOf(x)==='img').sort(nsort);
    const subs=files.filter(x=>kindOf(x)==='folder');
    for(const x of files.filter(x=>BOOK.includes(kindOf(x))))
      found.push({key:'d:'+x.id,name:x.name,kind:kindOf(x),src:'drive',id:x.id,size:+x.size||0,parent:f.id,drive:lib.drive||null,lib:lib.id});
    if(imgs.length&&(imgs.length>=3||!subs.length)&&f.depth>0)
      found.push({key:'d:'+f.id,name:f.name,kind:'folder',src:'drive',id:f.id,size:imgs.reduce((a,x)=>a+(+x.size||0),0),parent:f.parentId,drive:lib.drive||null,lib:lib.id,coverId:imgs[0].id});
    else if(imgs.length&&f.depth===0&&!subs.length)
      found.push({key:'d:'+f.id,name:f.name,kind:'folder',src:'drive',id:f.id,size:imgs.reduce((a,x)=>a+(+x.size||0),0),parent:f.id,drive:lib.drive||null,lib:lib.id,coverId:imgs[0].id});
    if(f.depth<8)for(const s of subs){tree.set(s.id,{name:s.name,parent:f.id});q.push({id:s.id,name:s.name,depth:f.depth+1,parentId:f.id})}
  }
  return{found,tree};
}
// 雲端資料夾 → 書櫃資料夾（需要時才建立）；false 表示使用者刪掉了這個資料夾
export function folderFor(lib,did,tree,h){
  if(!did||did===lib.id){const f=folders.find(x=>x.dsrc===lib.id);return f?f.id:(lib.folder||null)}
  if(h['f:'+did])return false;
  const f=folders.find(x=>x.dsrc===did);if(f)return f.id;
  const t=tree.get(did);if(!t)return lib.folder||null;
  const p=folderFor(lib,t.parent,tree,h);if(p===false)return false;
  const nf=mkFolder(t.name,p,did);nf.lib=lib.id;return nf.id;
}
export let scanning=false;
export async function scanAll(quiet,only){
  const libs=LS.get('libs',[]).filter(l=>only?l.id===only:l.sync!==false);if(!libs.length||scanning)return;
  if(!authed()){if(!quiet)toast('請先連接 Google 雲端硬碟','連接',()=>login(()=>scanAll(false,only)));return}
  scanning=true;
  if(!quiet)loadingShow('讀取雲端資料夾…');
  let added=0,removed=0;
  try{
    for(const lib of libs){
      const{found,tree}=await scanLib(lib,(n,c)=>{if(!quiet){$('loadTxt').textContent=`讀取「${lib.name}」：${n} 個資料夾，找到 ${c} 本`;loadingProg(n%20,20)}});
      const keys=new Set(found.map(e=>e.key));
      const gone=shelf.filter(e=>e.lib===lib.id&&e.src==='drive'&&!keys.has(e.key));
      set_shelf(shelf.filter(e=>!gone.includes(e)));removed+=gone.length;
      const h=hidden();
      for(const e of found){
        if(h[e.key])continue;
        if(inShelf(e.key)){addToShelf(e);continue}
        const fid=folderFor(lib,e.parent,tree,h);if(fid===false)continue;
        addToShelf(e,fid);added++;
      }
    }
    if(!only)LS.set('scanT',now());
  }catch(e){if(!quiet)toast('讀取失敗：'+e.message)}
  finally{scanning=false;loadingHide()}
  saveFolders();saveShelf();renderShelf();renderLibs();queueMissingCovers();
  if(!quiet||added||removed)toast(`雲端資料夾已更新：新增 ${added} 本`+(removed?`，雲端已刪除的 ${removed} 本也移除了`:''));
}
export function autoScan(){if(now()-LS.get('scanT',0)>10*60000)scanAll(true)}
$('rescan').onclick=()=>scanAll(false);
$('setLib').onclick=()=>{
  const top=stack.at(-1);if(!top||top.id==='shared'||top.id==='drives'){toast('請先進入一個資料夾');return}
  const libs=LS.get('libs',[]);let lib=libs.find(l=>l.id===top.id);
  closeDrive();
  if(lib){toast('這個資料夾已經匯入過了，正在更新');scanAll(false,lib.id);return}
  const f=mkFolder(top.id==='root'?'我的雲端硬碟':top.name,curF,top.id);f.lib=top.id;
  const h=hidden();for(const k in h)if(h[k]===top.id)delete h[k];LS.set('hide',h);
  lib={id:top.id,name:f.name,drive:top.drive||null,folder:f.id,sync:$('impSync').checked,mt:now()};
  libs.push(lib);saveLibs(libs);saveFolders();
  enterFolder(f.id);scanAll(false,lib.id);
};
export async function removeLib(id){
  const l=LS.get('libs',[]).find(x=>x.id===id);if(!l)return;
  const name=fById(l.folder)?.name||l.name,n=shelf.filter(e=>e.lib===id).length;
  const c=await ask({title:'刪除「'+name+'」？',note:`從這個雲端資料夾匯入的 ${n} 本書和它的資料夾都會從書櫃移除，也會停止同步。雲端硬碟裡的檔案不會被刪。`,buttons:[{k:'y',label:'刪除',cls:'danger'}]});
  if(c?.k!=='y')return;
  delMark('l',id);saveLibs(LS.get('libs',[]).filter(x=>x.id!==id));
  const h=hidden();for(const k in h)if(h[k]===id)delete h[k];LS.set('hide',h);
  const mine=new Set(folders.filter(f=>f.lib===id||f.id===l.folder).map(f=>f.id));
  await deleteFolders([...mine].filter(fid=>!mine.has(fById(fid)?.parent)));
  await dropBooks(shelf.filter(e=>e.lib===id));
  renderShelf();renderLibs();toast('已刪除「'+name+'」');
}
export function renderLibs(){
  const box=$('libList');box.textContent='';const libs=LS.get('libs',[]);
  if(!libs.length){box.textContent='還沒有。到「雲端硬碟」進入放漫畫的資料夾，按「匯入」。';return}
  for(const l of libs){
    const d=document.createElement('div');const s=document.createElement('span');
    s.textContent=(fById(l.folder)?.name||l.name)+'（'+shelf.filter(e=>e.lib===l.id).length+' 本）';
    const t=document.createElement('span');t.className='note';t.textContent=l.sync!==false?'自動同步':'不自動同步';
    const b=document.createElement('button');b.className='link danger';b.textContent='刪除';b.setAttribute('aria-label','刪除「'+(fById(l.folder)?.name||l.name)+'」');
    b.onclick=()=>removeLib(l.id);
    d.append(s,t,b);box.append(d);
  }
}

/* ---------- 雲端硬碟瀏覽（選書櫃資料夾、單獨開書） ---------- */
export const ROOTS={root:'我的雲端硬碟',shared:'與我共用',drives:'共用雲端硬碟'};
export let stack=[],cur=[];
export function openDrive(){$('drivePanel').hidden=false;document.body.classList.add('sheeted');renderAuth();if(authed()&&!stack.length)openRoot('root')}
export function closeDrive(){$('drivePanel').hidden=true;document.body.classList.remove('sheeted');renderShelf()}
$('driveBtn').onclick=()=>{if(upQ.length)upInfo();else openDrive()};$('addDrive').onclick=openDrive;$('driveClose').onclick=closeDrive;
export function openRoot(r){stack=[{id:r,name:ROOTS[r]}];for(const b of $('tabs').children)b.setAttribute('aria-pressed',b.dataset.r===r);loadDir()}
$('tabs').onclick=e=>{const r=e.target.closest('button')?.dataset.r;if(r)openRoot(r)};
export function renderCrumbs(){
  const c=$('crumbs');c.textContent='';
  stack.forEach((s,i)=>{if(i){const sp=document.createElement('span');sp.textContent='›';c.append(sp)}const b=document.createElement('button');b.textContent=s.name;b.onclick=()=>{stack=stack.slice(0,i+1);loadDir()};c.append(b)});
  const top=stack.at(-1);$('curName').textContent=top.name;$('impBox').hidden=['shared','drives'].includes(top.id);
}
export async function loadDir(){
  const top=stack.at(-1);renderCrumbs();
  $('status').textContent='載入中…';$('grid').textContent='';
  try{
    let files;
    if(top.id==='shared')files=await listAll('sharedWithMe and trashed=false');
    else if(top.id==='drives'){const d=await api('drives',{pageSize:100});files=d.drives.map(x=>({id:x.id,name:x.name,mimeType:'application/vnd.google-apps.folder',driveRoot:x.id}))}
    else files=await inDir(top.id,top.drive);
    if(stack.at(-1)!==top)return;
    cur=files;renderDrive();
  }catch(e){$('status').textContent=e.message}
}
export function renderDrive(){
  if(!stack.length)return;
  const top=stack.at(-1),g=$('grid');g.textContent='';
  const items=cur.filter(f=>kindOf(f)==='folder'||BOOK.includes(kindOf(f))).sort((a,b)=>((kindOf(b)==='folder')-(kindOf(a)==='folder'))||nsort(a,b));
  const imgs=cur.filter(f=>kindOf(f)==='img').length;
  const books=items.filter(f=>kindOf(f)!=='folder').map(f=>({key:'d:'+f.id,name:f.name,kind:kindOf(f),src:'drive',id:f.id,size:+f.size||0,parent:['root','shared','drives'].includes(top.id)?null:top.id,drive:top.drive||null}));
  for(const f of items){
    const k=kindOf(f),b=document.createElement('button');b.className='item k-'+k;
    const ic=document.createElement('span');ic.className='ic';ic.textContent=k==='folder'?'資料夾':KLABEL[k];
    const nm=document.createElement('span');nm.className='nm';nm.textContent=f.name;
    const sub=document.createElement('span');sub.className='sub';
    if(k==='folder')b.onclick=()=>{stack.push({id:f.id,name:f.name,drive:f.driveRoot||top.drive});loadDir()};
    else{const e=books.find(x=>x.id===f.id);sub.textContent=inShelf(e.key)?progText(e.key):fmtSize(e.size);b.onclick=()=>openSource(srcOf(e),books.map(srcOf),books.indexOf(e))}
    b.append(ic,nm,sub);g.append(b);
  }
  $('status').textContent=items.length?(imgs?`這個資料夾另有 ${imgs} 張圖片，匯入時會當成一本書。`:''):(imgs?`這個資料夾有 ${imgs} 張圖片，匯入後會當成一本書。`:'這裡沒有漫畫檔案');
}
