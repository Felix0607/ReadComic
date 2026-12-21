import {authed} from './auth.js';
import {coverKeys,coverTried,coverUrls} from './covers.js';
import {idb,progOf} from './db.js';
import {renderLibs} from './library.js';
import {cacheInfo,clearCache,lruTrim} from './open.js';
import {R,applyRS,build,reader,stage} from './reader.js';
import {bare,renderShelf} from './shelf.js';
import {curF,fById,folders,inShelf,now,saveFolders,saveShelf,set_curF,set_folders,set_shelf,shelf,syncOK} from './store.js';
import {mergeIn,renderSync,snapshot} from './sync.js';
import {$,LS,fmtSize,toast} from './util.js';

/* ---------- 設定 ---------- */
/* 閱讀設定：全部的預設值存在這台裝置；書或資料夾可以另外設定（存在書櫃資料裡，會一起同步） */
import {RSD,RS} from './rs.js';
export {RSD,RS};
export const ON_OFF=[[true,'開'],[false,'關']];
export const RSDEF=[
  {h:'預設閱讀方式',rows:[
    {k:'mode',l:'翻頁方式',o:[['page','單頁翻頁'],['scroll','上下捲動（條漫）']]},
    {k:'dir',l:'翻頁方向',o:[['rtl','右翻（日漫）'],['ltr','左翻（美漫）']]},
    {k:'fit',l:'縮放',o:[['contain','整頁'],['width','符合寬度']]}]},
  {h:'雙頁並排',note:'只用在「單頁翻頁」。第一頁單獨顯示可以讓之後的左右頁對齊原本的跨頁。',rows:[
    {k:'spread',l:'雙頁顯示',o:[['off','關閉'],['land','手機橫放時'],['on','總是']]},
    {k:'cover',l:'第一頁單獨顯示（封面）',o:ON_OFF}]},
  {h:'點擊與翻頁',all:1,note:'點畫面中間可以叫出或收起選單。電腦可以用方向鍵、空白鍵翻頁；iPhone 的網頁沒辦法用音量鍵翻頁。',rows:[
    {k:'tap',l:'點畫面左右兩側翻頁',o:ON_OFF},
    {k:'swipe',l:'左右滑動翻頁',o:ON_OFF},
    {k:'anim',l:'翻頁動畫',o:[[false,'無'],[true,'滑動'],['fade','淡入']]}]},
  {h:'畫面',all:1,rows:[
    {k:'bg',l:'背景顏色',o:[['auto','跟隨外觀'],['#000','黑'],['#2a2a2a','深灰'],['#fff','白']]},
    {k:'bright',l:'亮度',r:[30,100]},
    {k:'wake',l:'閱讀時螢幕不自動關閉',o:ON_OFF},
    {k:'pnum',l:'收起選單時顯示頁碼',o:ON_OFF}]},
  {h:'自動播放',all:1,note:'在閱讀畫面按下方的播放鍵開始，點一下畫面就停止。',rows:[
    {k:'autoSec',l:'翻頁間隔',o:[[3,'3 秒'],[5,'5 秒'],[8,'8 秒'],[12,'12 秒'],[20,'20 秒']]},
    {k:'autoSpd',l:'捲動速度（條漫）',o:[[30,'很慢'],[50,'慢'],[80,'中'],[130,'快'],[200,'很快']]}]}];
export const ITEM_KEYS=['mode','dir','fit','spread','cover'];
export const rsLabel=(k,v)=>{for(const g of RSDEF)for(const r of g.rows)if(r.k===k)return(r.o?.find(x=>x[0]===v)||[,''])[1];return ''};
export function fChain(f){const o=[];while(f){o.push(f);f=fById(f.parent)}return o}
export function rsChain(key){const e=shelf.find(x=>x.key===key);return e?[e,...fChain(fById(e.folder))]:[]}
export const rsSrc=(k,ch)=>ch.find(o=>o.rs&&k in o.rs)||null;
export const rsGet=(k,ch)=>{const s=rsSrc(k,ch);return s?s.rs[k]:RS[k]};
export const rsName=o=>'key' in o?bare(o.name):o.name;
export function rsSaveObj(o){o.mt=now();if('key' in o)saveShelf();else saveFolders()}
export function setGlobal(k,v){RS[k]=v;LS.set('rs',RS);if(!reader.hidden)applyRS()}

export let setCtx=null,setFromMain=true,setCur='main';
export const PAGES={main:'設定',read:'閱讀設定',src:'書源設定',sync:'雲端同步',look:'外觀',data:'紀錄與空間'};
export function setPage(p,ctx){
  setCtx=ctx||null;
  for(const d of document.querySelectorAll('#setPanel .sp'))d.hidden=d.dataset.p!==p;
  $('setTitle').textContent=ctx?'「'+rsName(ctx).slice(0,14)+'」的閱讀設定':PAGES[p];
  setCur=p;
  if(p==='main')renderSetMain();
  if(p==='read')renderRS();
  if(p==='src')renderLibs();
  if(p==='sync'){renderSync();$('autoUp').checked=LS.get('autoUp',false)}
  if(p==='look')renderLook();
  if(p==='data'){$('cacheCap').value=LS.get('cacheCap',1024);const c=cacheInfo();$('cacheTxt').textContent=c.n?`${c.n} 本・${fmtSize(c.size)}`:'沒有'}
  if(p==='data')navigator.storage?.estimate?.().then(e=>{$('usage').textContent=`書櫃共 ${shelf.length} 本，手機加入的書佔用約 ${fmtSize(e.usage||0)}`+(e.quota?`（可用上限約 ${fmtSize(e.quota)}）`:'')}).catch(()=>{$('usage').textContent=`書櫃共 ${shelf.length} 本`});
  $('setPanel').scrollTop=0;
}
export function renderSetMain(){
  $('vRead').textContent=rsLabel('dir',RS.dir).replace(/（.*/,'')+'・'+rsLabel('mode',RS.mode).replace(/（.*/,'');
  const n=LS.get('libs',[]).length;$('vSrc').textContent=n?n+' 個資料夾':'';
  $('vSync').textContent=!authed()?'未連接':syncOK?'已開啟':'需要重新連接';
  $('vLook').textContent=LOOKS.find(x=>x[0]===LS.get('look','auto'))[1];
  $('vData').textContent=shelf.length+' 本';
}
export function openSet(page='main',ctx){
  $('setPanel').hidden=false;document.body.classList.add('sheeted');
  setFromMain=page==='main';setPage(page,ctx);
}
$('setBtn').onclick=()=>openSet();
export function closeSet(){
  $('setPanel').hidden=true;document.body.classList.remove('sheeted');setCtx=null;
  if(!reader.hidden&&R.key){applyRS();if(!R.epub&&(stage.classList.contains('scroll')!==(R.mode==='scroll')||R.mode==='page'))build()}
}
$('setBack').onclick=()=>{if(setCur==='main'||!setFromMain)closeSet();else setPage('main')};
for(const b of document.querySelectorAll('#setPanel .si[data-go]'))b.onclick=()=>setPage(b.dataset.go);

/* 閱讀設定頁（全部的預設，或某本書／資料夾自己的設定） */
export function renderRS(){
  const box=$('rsBox');box.textContent='';
  const ctx=setCtx,up=ctx?('key' in ctx?fChain(fById(ctx.folder)):fChain(fById(ctx.parent))):null;
  if(ctx){
    const p=document.createElement('p');p.className='note sn';
    p.textContent=('key' in ctx?'只套用在這本書。':'套用在這個資料夾裡所有的書和子資料夾。')+'選「跟隨」會使用'+(up.length?'上層資料夾「'+up[0].name+'」或':'')+'「設定 › 閱讀設定」的預設。';
    box.append(p);
  }
  for(const g of RSDEF){
    if(ctx&&g.all)continue;
    const h=document.createElement('h4');h.className='sh';h.textContent=g.h;box.append(h);
    const sg=document.createElement('div');sg.className='sg noic';
    for(const r of g.rows){
      if(ctx&&!ITEM_KEYS.includes(r.k))continue;
      const row=document.createElement('label');row.className='si';
      const t=document.createElement('span');t.textContent=r.l;row.append(t);
      const cur=ctx?(ctx.rs&&r.k in ctx.rs?ctx.rs[r.k]:undefined):RS[r.k];
      if(r.r){
        const inp=document.createElement('input');inp.type='range';inp.min=r.r[0];inp.max=r.r[1];inp.value=cur;inp.setAttribute('aria-label',r.l);
        const v=document.createElement('em');v.textContent=cur+'%';
        inp.oninput=()=>{v.textContent=inp.value+'%';setGlobal(r.k,+inp.value)};
        row.append(inp,v);
      }else if(!ctx&&r.o===ON_OFF){
        const sw=document.createElement('span');sw.className='sw';
        const inp=document.createElement('input');inp.type='checkbox';inp.setAttribute('role','switch');inp.checked=!!cur;inp.setAttribute('aria-label',r.l);
        inp.onchange=()=>setGlobal(r.k,inp.checked);
        sw.append(inp,document.createElement('i'));row.append(sw);
      }else{
        const sel=document.createElement('select');sel.setAttribute('aria-label',r.l);
        const opts=r.o.map(([v,l])=>[JSON.stringify(v),l]);
        if(ctx)opts.unshift(['','跟隨（'+rsLabel(r.k,rsGet(r.k,up)).replace(/（.*/,'')+'）']);
        if(!ctx&&cur!==undefined&&!r.o.some(x=>x[0]===cur))opts.push([JSON.stringify(cur),'自訂']);
        for(const[v,l]of opts){const o=document.createElement('option');o.value=v;o.textContent=l;sel.append(o)}
        sel.value=cur===undefined?'':JSON.stringify(cur);
        sel.onchange=()=>{
          const v=sel.value===''?undefined:JSON.parse(sel.value);
          if(!ctx){setGlobal(r.k,v);return}
          ctx.rs={...ctx.rs};if(v===undefined)delete ctx.rs[r.k];else ctx.rs[r.k]=v;
          if(!Object.keys(ctx.rs).length)delete ctx.rs;
          rsSaveObj(ctx);
        };
        row.append(sel);
      }
      sg.append(row);
    }
    box.append(sg);
    if(g.note&&!ctx){const n=document.createElement('p');n.className='note sn';n.textContent=g.note;box.append(n)}
  }
  if(ctx){
    const sg=document.createElement('div');sg.className='sg';
    const b=document.createElement('button');b.className='si';b.innerHTML='<span>全部改回「跟隨」</span>';
    b.onclick=()=>{delete ctx.rs;rsSaveObj(ctx);renderRS();toast('已改回跟隨')};
    sg.append(b);box.append(sg);
  }else{
    const n=document.createElement('p');n.className='note sn';n.textContent='某本書或某個資料夾想用不同的方式看（例如美漫左翻、條漫上下捲動），在書櫃按它的「⋯」→「閱讀設定」。';box.append(n);
  }
}

/* 外觀 */
export const LOOKS=[['auto','跟隨系統'],['light','淺色'],['dark','深色']];
export function applyLook(){
  const v=LS.get('look','auto');document.documentElement.style.colorScheme=v==='auto'?'light dark':v;
  // 手動選了淺色或深色：狀態列的顏色也跟著（iPhone 只認顏色值的變化，所以直接換掉 content）
  const C={light:'#f4f4f4',dark:'#0d0d0d'};
  for(const m of document.querySelectorAll('meta[name=theme-color]')){
    if(!m.dataset.m){m.dataset.m=m.media;m.dataset.c=m.content}
    if(v==='auto'){m.media=m.dataset.m;m.content=m.dataset.c}else{m.removeAttribute('media');m.content=C[v]}
  }
}
export function renderLook(){
  const box=$('lookBox');box.textContent='';box.className='sg noic';
  for(const[v,l]of LOOKS){
    const b=document.createElement('button');b.className='si';b.setAttribute('role','radio');b.setAttribute('aria-checked',LS.get('look','auto')===v);
    b.innerHTML='<span></span><i class="ck"></i>';b.firstChild.textContent=l;
    b.onclick=()=>{LS.set('look',v);applyLook();renderLook()};box.append(b);
  }
}
applyLook();
$('cacheCap').onchange=e=>{LS.set('cacheCap',+e.target.value);if(!+e.target.value)clearCache();else lruTrim();setPage('data')};
$('cacheClr').onclick=async()=>{await clearCache();setPage('data');toast('已清除緩存')};
$('expBtn').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot())],{type:'application/json'}));
  a.download='漫畫書櫃紀錄.json';document.body.append(a);a.click();a.remove();
};
$('impIn').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const d=JSON.parse(await f.text());
    if(d.v===2)mergeIn(d);
    else for(const[k,v]of Object.entries(d)){
      if(k==='mr:shelf'){for(const x of JSON.parse(v))if(!inShelf(x.key)&&x.src==='drive')shelf.push({...x,folder:null})}
      else if(k==='mr:libs'){const mine=LS.get('libs',[]);for(const l of JSON.parse(v))if(!mine.some(m=>m.id===l.id))mine.push({folder:null,sync:true,...l});LS.set('libs',mine)}
      else if(k.startsWith('mr:p:')){const cur=progOf(k.slice(5)),nv=JSON.parse(v);if(!cur||(nv.t||0)>(cur.t||0))localStorage.setItem(k,v)}
    }
    saveShelf();saveFolders();renderShelf();renderLibs();toast('已匯入紀錄');
  }catch{toast('檔案格式不正確')}
};
$('clrAll').onclick=()=>{
  toast('確定清空書櫃、資料夾、閱讀紀錄和手機加入的檔案？','清空',async()=>{
    try{Object.keys(localStorage).filter(k=>k.startsWith('mr:')&&k!=='mr:cid'&&k!=='mr:signed'&&k!=='mr:tok').forEach(k=>localStorage.removeItem(k))}catch{}
    try{await idb.clear('files');await idb.clear('covers')}catch{}
    set_shelf([]);set_folders([]);set_curF(null);coverKeys.clear();coverTried.clear();
    for(const u of coverUrls.values())URL.revokeObjectURL(u);coverUrls.clear();
    LS.set('folders',[]);renderShelf();renderLibs();toast('已清空這台裝置的資料（雲端同步的資料不受影響）');
  });
};
