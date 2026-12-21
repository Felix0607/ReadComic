import {authed,login,upOK} from './auth.js';
import {queueCover} from './covers.js';
import {idb} from './db.js';
import {openEntry} from './open.js';
import {ask,enterFolder,renderShelf} from './shelf.js';
import {addToShelf,curF,fById,mkFolder,saveFolders,shelf} from './store.js';
import {uploadBooks} from './upload.js';
import {$,BOOK,IMG,LS,ext,guessGroup,iOS,kindOf,loadLib,loadingHide,loadingProg,loadingShow,nsort,toast} from './util.js';

/* ---------- 手機檔案加入書櫃（放進目前所在的資料夾） ---------- */
export const canDir='webkitdirectory' in document.createElement('input')&&!iOS;
export const localKey=f=>'l:'+f.name+':'+f.size;
// 一般的 .zip（不是 .cbz）裡如果有多本書或多個圖片資料夾，就照裡面的資料夾結構展開
export async function expandZip(f){
  if(ext(f.name)!=='zip')return null;
  await loadLib('zip');
  const z=await JSZip.loadAsync(f);
  const ents=Object.values(z.files).filter(e=>!e.dir&&!/(^|\/)(__MACOSX|\.)/.test(e.name));
  const inner=ents.filter(e=>BOOK.includes(kindOf({name:e.name})));
  const dirs=new Set(ents.filter(e=>IMG.test(e.name)).map(e=>e.name.split('/').slice(0,-1).join('/')));
  if(!inner.length&&dirs.size<2)return null;
  const base=f.name.replace(/\.zip$/i,''),out=[];
  // 壓縮檔裡只有一個最外層資料夾時，不再多包一層
  const tops=new Set(ents.map(e=>e.name.split('/')[0]));
  const strip=tops.size===1&&ents.every(e=>e.name.includes('/'));
  for(const e of ents){
    const k=kindOf({name:e.name});if(!BOOK.includes(k)&&k!=='img')continue;
    const name=e.name.split('/').pop(),rel=strip?e.name:base+'/'+e.name;
    out.push({f:new File([await e.async('blob')],name),rel,zipped:true});
  }
  return out;
}
export async function onLocal(files){
  let items=[...files].map(f=>({f,rel:f.webkitRelativePath||f.name}));
  // 展開資料夾壓縮檔
  const zips=items.filter(x=>ext(x.f.name)==='zip');
  if(zips.length){
    loadingShow('讀取壓縮檔…');
    try{for(const x of zips){const ex=await expandZip(x.f).catch(()=>null);if(ex){items=items.filter(y=>y!==x).concat(ex)}}}
    finally{loadingHide()}
  }
  const books=items.filter(x=>BOOK.includes(kindOf(x.f)));
  const g=new Map();
  for(const x of items.filter(x=>kindOf(x.f)==='img')){
    const p=x.rel.split('/');const d=p.length>1?p.slice(0,-1).join('/'):'';
    if(!g.has(d))g.set(d,[]);g.get(d).push(x.f);
  }
  if(!books.length&&!g.size){toast('沒有找到可以閱讀的檔案（支援 CBZ、ZIP、PDF、EPUB、圖片）');return}
  let base=curF;
  // 一次選了多本（沒有資料夾結構）→ 問要不要放進新資料夾
  if(!items.some(x=>x.rel.includes('/'))&&books.length+(g.size?1:0)>1){
    const guess=guessGroup(books.map(x=>x.f.name));
    const r=await ask({title:`加入 ${books.length+(g.size?1:0)} 本`,note:'要放進一個新資料夾嗎？可以改名稱。',input:guess==='新資料夾'?'':guess,ph:'新資料夾',buttons:[{k:'new',label:'放進新資料夾',cls:'pri'},{k:'here',label:curF?'直接放在「'+fById(curF).name+'」':'直接放在最外層'}]});
    if(!r)return;
    if(r.k==='new')base=mkFolder(r.v.trim()||'新資料夾',curF).id;
  }
  const dirF=new Map();
  const ensure=path=>{
    if(!path)return base;
    if(dirF.has(path))return dirF.get(path);
    const parts=path.split('/'),id=mkFolder(parts.at(-1),ensure(parts.slice(0,-1).join('/'))).id;
    dirF.set(path,id);return id;
  };
  const entries=[];
  loadingShow('放上書櫃…');
  try{
    let n=0;const total=books.length+g.size;
    for(const x of books){
      const f=x.f,p=x.rel.split('/');
      const e={key:x.zipped?'l:'+x.rel+':'+f.size:localKey(f),name:f.name,kind:kindOf(f),src:'local',size:f.size};
      await idb.put('files',e.key,f);entries.push([e,ensure(p.slice(0,-1).join('/'))]);loadingProg(++n,total);
    }
    for(const[d,fs]of g){
      const parts=d?d.split('/'):[],sum=fs.reduce((a,f)=>a+f.size,0);
      const e={key:'l:'+(d||'img')+':'+fs.length+':'+sum,name:parts.at(-1)||'選取的圖片',kind:'imgs',src:'local',size:sum};
      await idb.put('files',e.key,fs.sort(nsort));entries.push([e,ensure(parts.slice(0,-1).join('/'))]);loadingProg(++n,total);
    }
  }catch(err){toast('放上書櫃失敗：'+(err.message||err)+'（可能是手機空間不足）')}
  finally{loadingHide()}
  for(const[e,fid]of entries)addToShelf(e,fid);
  saveFolders();renderShelf();entries.forEach(([e])=>queueCover(shelf.find(x=>x.key===e.key)));
  if(entries.length&&LS.get('autoUp',false)){const es=entries.map(([e])=>shelf.find(x=>x.key===e.key)).filter(Boolean);if(authed()&&upOK)uploadBooks(es,LS.get('autoUpKeep',undefined)??undefined);else toast('自動上傳需要先連接 Google 雲端硬碟','連接',()=>login(()=>uploadBooks(es),authed()))}
  else if(entries.length===1&&!dirF.size&&base===curF)openEntry(shelf.find(x=>x.key===entries[0][0].key));
  else if(entries.length){if(base!==curF&&!dirF.size)enterFolder(base);toast(`已放上書櫃 ${entries.length} 本`)}
}
$('fileIn').onchange=e=>{onLocal(e.target.files);e.target.value=''};
$('dirIn').onchange=e=>{onLocal(e.target.files);e.target.value=''};
