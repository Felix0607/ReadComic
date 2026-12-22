import {coverKeys,coverUrl,makeCover} from './covers.js';
import {progOf,stateOf} from './db.js';
import {renderDrive} from './library.js';
import {cancelBtn,cancelOpen,openSource,srcOf} from './open.js';
import {one,pst} from './pdf.js';
import {ITEM_KEYS,RS,openSet,rsChain,rsGet,rsName,rsSaveObj,rsSrc,setGlobal} from './settings.js';
import {bare,closeAsk,enterFolder,favView,openFav,renderShelf} from './shelf.js';
import {addToShelf,curF,shelf} from './store.js';
import {syncSoon} from './sync.js';
import {moved} from './upload.js';
import {$,LS,loadCancel,set_uiShown,toast,toastAway,uiShown} from './util.js';

/* ---------- 閱讀器 ---------- */
// 看書時一捲動或翻頁，提示和上下的選單就收起來（點畫面中間再叫出來）
export function readMove(){toastAway();if(!reader.hidden&&R.ui&&Date.now()-uiShown>700)setUi(false)}
export const R={gen:0,pages:[],i:0,i2:null,key:'',urls:new Map(),loading:new Map(),thumbs:new Map(),ui:true,chain:[],
  mode:RS.mode,dir:RS.dir,fit:RS.fit,spread:RS.spread,cover:RS.cover,fs:LS.get('fs',100)};
export const stage=$('stage'),reader=$('reader');
export const dir=()=>R.dirOverride||R.dir;
// 套用閱讀設定：這本書 → 所在資料夾（往上找）→ 全部的預設
export function applyRS(){
  R.chain=rsChain(R.key);
  for(const k of ITEM_KEYS)R[k]=rsGet(k,R.chain);
  R.dirOverride=rsSrc('dir',R.chain)?null:R.ppd;
  reader.style.background=bgVal();
  $('dim').style.opacity=(100-RS.bright)/100;
  $('pnum').hidden=!RS.pnum||!R.key;
  wake(!reader.hidden);updPanel();
}
export function bgVal(){
  if(RS.bg!=='auto')return RS.bg;
  const l=LS.get('look','auto');return l==='light'||(l==='auto'&&matchMedia('(prefers-color-scheme: light)').matches)?'#fff':'#000';
}
export function isLight(c){const m=/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(c.length===4?'#'+[...c.slice(1)].map(x=>x+x).join(''):c);if(!m)return false;const[r,g,b]=m.slice(1).map(x=>parseInt(x,16));return .299*r+.587*g+.114*b>150}

/* 閱讀器下方的面板 */
export const ic=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
export const RI={
  back:'<path d="M15 5l-7 7 7 7"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  arrR:'<path d="M4 12h16M14 6l6 6-6 6"/>',arrL:'<path d="M20 12H4M10 6l-6 6 6 6"/>',arrD:'<path d="M12 4v16M6 14l6 6 6-6"/>',
  none:'<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',slide:'<rect x="9" y="5" width="11" height="14" rx="1.5"/><path d="M5.5 9v6M2.5 10.5v3"/>',fade:'<rect x="5" y="5" width="14" height="14" rx="2" stroke-dasharray="2.2 2.6"/>',
  auto:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  palette:'<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-.9-.6-1.3-.6-2.1 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.9 17 3 12 3z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="10" cy="7.5" r="1" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1" fill="currentColor"/>',
  fitC:'<rect x="6.5" y="3" width="11" height="18" rx="1.5"/>',fitW:'<path d="M3 4v16M21 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>',
  sp1:'<rect x="7" y="4" width="10" height="16" rx="1.5"/>',spL:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M12 9v6"/>',sp2:'<rect x="3" y="5" width="8.5" height="14" rx="1"/><rect x="12.5" y="5" width="8.5" height="14" rx="1"/>',
  prev:'<path d="M6 5v14"/><path d="M18 5l-9 7 9 7z"/>',next:'<path d="M18 5v14"/><path d="M6 5l9 7-9 7z"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".8" fill="currentColor"/><circle cx="4.5" cy="12" r=".8" fill="currentColor"/><circle cx="4.5" cy="18" r=".8" fill="currentColor"/>',
  done:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 10"/>',play:'<path d="M7 5l12 7-12 7z"/>',pause:'<path d="M8 5v14M16 5v14"/>',
  gear:'<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><circle cx="12" cy="12" r="3.2"/>'};
export const SEGS={
  dir3:[['ltr','arrR','往右翻（美漫）'],['rtl','arrL','往左翻（日漫）'],['scroll','arrD','上下捲動（條漫）']],
  anim:[[false,'none','沒有翻頁動畫'],[true,'slide','滑動'],['fade','fade','淡入']],
  bg:[['auto','auto','背景跟隨外觀'],['#fff','sun','白色背景'],['#000','moon','黑色背景'],['custom','palette','自訂背景顏色']],
  fit:[['contain','fitC','整頁'],['width','fitW','符合寬度']],
  spread:[['off','sp1','單頁'],['land','spL','手機橫放時雙頁'],['on','sp2','雙頁並排']]};
export function buildPanel(){
  for(const el of document.querySelectorAll('#rBot .seg[data-k]')){
    const k=el.dataset.k;
    for(const[v,i,l]of SEGS[k]){
      const b=document.createElement('button');b.innerHTML=ic(RI[i]);b.setAttribute('aria-label',l);b.dataset.v=JSON.stringify(v);
      if(v==='custom'){const c=document.createElement('input');c.type='color';c.setAttribute('aria-label',l);c.oninput=()=>{setGlobal('bg',c.value)};b.append(c)}
      else b.onclick=()=>segSet(k,v,l);
      el.append(b);
    }
  }
  $('rBack').innerHTML=ic(RI.back);$('fsBtn').innerHTML=ic(RI.full);$('tocX').innerHTML=ic(RI.x);
  $('prevCh').innerHTML=ic(RI.prev);$('nextCh').innerHTML=ic(RI.next);
  $('tocBtn').innerHTML=ic(RI.list);$('playBtn').innerHTML=ic(RI.play);$('rsBtn').innerHTML=ic(RI.gear);
  $('endNext').querySelector('i').innerHTML=ic('<path d="M7 5l12 7-12 7z" fill="currentColor"/>');
}
buildPanel();
export function segCur(k){
  if(k==='dir3')return!R.epub&&R.mode==='scroll'?'scroll':dir();
  if(k==='bg')return['auto','#fff','#000'].includes(RS.bg)?RS.bg:'custom';
  if(k==='anim')return RS.anim;
  return R[k];
}
export function updPanel(){
  for(const el of document.querySelectorAll('#rBot .seg[data-k]')){
    const c=JSON.stringify(segCur(el.dataset.k));
    for(const b of el.children){const on=b.dataset.v===c;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  }
  const ci=document.querySelector('#rBot input[type=color]');if(ci&&/^#[\da-f]{6}$/i.test(bgVal()))ci.value=bgVal();
  $('rBright').value=RS.bright;
  const ep=!!R.epub,pg=R.mode==='page'&&!ep;
  $('rowAnim').hidden=$('rowFit').hidden=$('rowSpread').hidden=!pg;$('rowFs').hidden=!ep;
  document.querySelector('#rBot .seg[data-k=dir3]').lastElementChild.hidden=ep;
}
export function segSet(k,v,l){
  let o=null;
  if(k==='dir3'){
    if(v==='scroll'){if(R.mode!=='scroll'){o=setRd('mode','scroll');build()}}
    else{
      const nb=R.mode!=='page'&&!R.epub;if(nb)setRd('mode','page');
      o=setRd('dir',v,!rsSrc('dir',R.chain)&&R.ppd?R.chain[0]:null);
      if(nb)build();else if(R.mode==='page'&&!R.epub)show(R.i);else upd();
    }
  }
  else if(k==='anim'||k==='bg'){setGlobal(k,v);if(k==='bg'&&R.epub)build()}
  else if(k==='fit'){o=setRd('fit',v);stage.className='paged fit-'+R.fit}
  else if(k==='spread'){o=setRd('spread',v);if(R.mode==='page'&&!R.epub)show(R.i)}
  if(!o)toast(l);
  updPanel();
}
$('rBright').oninput=e=>setGlobal('bright',+e.target.value);
// 在閱讀器裡改設定：存回目前生效的那一層（這本書、資料夾，或全部的預設）
export function setRd(k,v,o){
  const s=o||rsSrc(k,R.chain);
  if(s){s.rs={...s.rs,[k]:v};rsSaveObj(s);toast('已套用到「'+rsName(s).slice(0,16)+'」')}
  else setGlobal(k,v);
  applyRS();return s;
}
export let wl=null;
export async function wake(on){
  try{
    if(on&&RS.wake&&!wl&&navigator.wakeLock&&document.visibilityState==='visible'){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null})}
    else if((!on||!RS.wake)&&wl){const w=wl;wl=null;await w.release()}
  }catch{}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!reader.hidden)wake(true)});
if(document.fullscreenEnabled)$('fsBtn').hidden=false;

export function startReader(b,sibs,si){
  teardown();
  R.gen++;
  Object.assign(R,{b,key:b.key,name:b.name,pages:b.pages||[],epub:b.epub||null,sibs:sibs&&sibs.length>1?sibs:null,si,i:0,cleanup:b.cleanup||null,cfi:null,pct:null,atEnd:false,book:null,rend:null});
  R.ppd=b.ppd==='rtl'||b.ppd==='ltr'?b.ppd:null;
  const saved=progOf(R.key);
  if(!R.epub&&saved&&saved.n===R.pages.length&&saved.i>0&&saved.i<R.pages.length&&!saved.done){R.i=saved.i;toast(`從上次的第 ${saved.i+1} 頁繼續`,'從頭開始',()=>jump(0))}
  $('rTitle').textContent=bare(R.name);
  reader.hidden=false;document.body.classList.add('reading');
  reader.classList.remove('ld','fresh');void reader.offsetWidth;reader.classList.add('fresh');setTimeout(()=>reader.classList.remove('fresh','in'),400);
  addToShelf(b);applyRS();setUi(true);build();save();updCh();
  if(!coverKeys.has(b.key)){const g=b.coverGet?b.coverGet():R.pages[0]?.get();g?.then(x=>makeCover(b.key,one(x))).catch(()=>{})}
}
export function teardown(){
  R.gen++;R.io?.disconnect();R.io=null;R.ro?.disconnect();R.ro=null;R.els=null;
  stopPlay();closeToc();$('endNext').hidden=true;pst.clear();
  for(const u of R.thumbs.values())URL.revokeObjectURL(u);R.thumbs.clear();
  R.heavy=false;for(const u of R.urls.values())revoke(u);R.urls.clear();R.loading.clear();
  try{R.rend?.destroy();R.book?.destroy()}catch{}
  try{R.cleanup?.()}catch{}
  R.cleanup=null;stage.textContent='';
}
// 按返回鍵用滑出動畫；iPhone 滑動返回時系統已經有動畫，就直接關
export let outAnim=false;
export function closeReader(anim){
  if(loadCancel===cancelBtn)cancelOpen();
  teardown();wake(false);
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  document.body.classList.remove('reading');renderShelf();if(!$('drivePanel').hidden)renderDrive();
  if(reader.hidden)return;
  if(!anim){reader.hidden=true;reader.classList.remove('in','fresh','out','ld');return}
  reader.classList.remove('in','fresh');reader.classList.add('out');
  setTimeout(()=>{if(reader.classList.contains('out')){reader.hidden=true;reader.classList.remove('out','ld')}},260);
}
addEventListener('popstate',e=>{if(!$('load').hidden&&loadCancel===cancelBtn)cancelOpen();if(!reader.hidden){const a=outAnim;outAnim=false;closeReader(a);return}if(!$('aDlg').hidden)closeAsk(null);const f=e.state&&'f' in e.state?e.state.f:null,fv=!!e.state?.fav;if(fv){if(!favView)openFav(true)}else if(f!==curF||favView)enterFolder(f,true)});
$('rBack').onclick=()=>{if(history.state?.r){outAnim=true;history.back()}else closeReader(true)};
$('fsBtn').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():reader.requestFullscreen()).catch(()=>{})};

export function setUi(v){if(v)set_uiShown(Date.now());R.ui=v;reader.classList.toggle('noui',!v);
  requestAnimationFrame(()=>document.documentElement.style.setProperty('--rbh',$('rBot').offsetHeight+'px'));
  updPanel();}
export function build(){
  R.io?.disconnect();R.io=null;R.ro?.disconnect();R.ro=null;R.els=null;
  if(R.epub)return buildEpub();
  R.i2=null;
  if(R.mode==='page'){stage.className='paged fit-'+R.fit;stage.innerHTML='<div id="pwrap"><img id="pimg" alt="" draggable="false"><img id="pimg2" alt="" draggable="false" hidden><div id="pstack"></div></div><div id="spin" class="spin" hidden></div><div id="ptxt"></div>';show(R.i)}
  else buildScroll();
  setUi(R.ui);
}
export function url(i){
  if(R.urls.has(i))return Promise.resolve(R.urls.get(i));
  if(R.loading.has(i))return R.loading.get(i);
  const g=R.gen;
  const p=R.pages[i].get().then(b=>{
    if(g!==R.gen)return null;
    if(Array.isArray(b)||b.w*b.h>16e6)R.heavy=true;
    const u=Array.isArray(b)?b.map(x=>{const v=new String(URL.createObjectURL(x));v.w=x.w;v.h=x.h;return v}):URL.createObjectURL(b);R.urls.set(i,u);R.loading.delete(i);evict();return u;
  },e=>{if(g===R.gen)R.loading.delete(i);throw e});
  R.loading.set(i,p);return p;
}
export function revoke(u){for(const x of[].concat(u))URL.revokeObjectURL(''+x)}
export function stripImg(x){const m=document.createElement('img');m.alt='';m.draggable=false;m.decoding='async';m.loading='lazy';if(x.w){m.width=x.w;m.height=x.h;m.style.height='auto'}m.src=''+x;return m}
export function evict(){
  for(const[k,u]of R.urls)if(Math.abs(k-R.i)>(R.heavy?4:24)){
    const d=R.els?.[k];
    // 釋放記憶體時保留原本的高度（min-height 也要拿掉，不然短的頁會被撐高，畫面就會往下跳）
    if(d){d.style.height=d.offsetHeight+'px';d.style.minHeight='0';d.querySelectorAll('img').forEach((m,j)=>j?m.remove():m.removeAttribute('src'));d.dataset.ok='';d.classList.remove('ok')}
    revoke(u);R.urls.delete(k);
  }
}
// 雙頁並排：手機橫放（或設定成總是）時一次顯示兩頁
export function spreadOn(){return R.mode==='page'&&!R.epub&&(R.spread==='on'||(R.spread==='land'&&innerWidth>innerHeight))}
export function pairOf(i){
  if(!spreadOn())return[i,i];
  const n=R.pages.length,s=R.cover?(i===0?0:i-((i-1)%2)):i-i%2;
  return[s,R.cover&&s===0?0:Math.min(s+1,n-1)];
}
export async function show(i,d=0){
  i=Math.max(0,Math.min(R.pages.length-1,i));
  const[s,e]=pairOf(i);R.i=s;R.i2=e;upd();
  const g=R.gen,w=$('pwrap'),a=$('pimg'),b=$('pimg2'),sp=$('spin');if(!a)return;
  w.classList.toggle('two',e>s);w.classList.toggle('rtl',dir()==='rtl');
  sp.hidden=R.urls.has(s)&&(e===s||R.urls.has(e));
  {const t=$('ptxt');if(t&&!pst.has(s+1))t.textContent=sp.hidden?'':'載入中…'}
  try{
    const[u1,u2]=await Promise.all([url(s),e>s?url(e):null]);
    if(g!==R.gen||R.i!==s)return;
    const st=$('pstack'),tall=Array.isArray(u1)||Array.isArray(u2);
    w.classList.toggle('tall',tall);st.textContent='';
    if(tall){for(const x of[].concat(u1,u2||[]))st.append(stripImg(x));a.removeAttribute('src');b.hidden=true}
    else{a.src=u1;b.hidden=!u2;if(u2)b.src=u2;else b.removeAttribute('src')}
    stage.scrollTop=0;
    if(d&&RS.anim){w.style.setProperty('--fx',(d>0)===(dir()==='rtl')?-1:1);w.classList.remove('an','af');void w.offsetWidth;w.classList.add(RS.anim==='fade'?'af':'an')}
  }
  catch(err){if(g===R.gen&&R.i===s)toast('第 '+(s+1)+' 頁載入失敗','重試',()=>show(s))}
  finally{if(g===R.gen&&R.i===s){sp.hidden=true;const t=$('ptxt');if(t)t.textContent=''}}
  for(const k of[1,2,3,4])if(e+k<R.pages.length)url(e+k).catch(()=>{});
  for(const k of[1,2])if(s-k>=0)url(s-k).catch(()=>{});
}
addEventListener('resize',()=>{
  if(reader.hidden||R.epub||R.mode!=='page'||R.spread!=='land')return;
  const[s,e]=pairOf(R.i);if(s!==R.i||e!==R.i2)show(R.i);
});
export function buildScroll(){
  stage.className='scroll';stage.textContent='';
  const box=document.createElement('div');box.className='vlist';
  R.els=R.pages.map((p,i)=>{const d=document.createElement('div');d.className='vp';d.dataset.i=i;const n=document.createElement('span');n.textContent=i+1;const im=document.createElement('img');im.alt='';im.draggable=false;d.append(n,im);box.append(d);return d});
  stage.append(box);
  R.io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting)loadV(+e.target.dataset.i)},{root:stage,rootMargin:'200% 0px'});
  R.els.forEach(e=>R.io.observe(e));
  // iPhone 的 Safari 不會自動固定畫面：上方的頁高度一變，看到的內容就會跳。自己把差的距離補回來
  const hs=new WeakMap();R.ro?.disconnect();
  R.ro=new ResizeObserver(es=>{let dy=0;const top=stage.scrollTop;
    for(const e of es){const d=e.target,h=d.offsetHeight,o=hs.get(d);hs.set(d,h);if(o!=null&&h!==o&&d.offsetTop+o<=top+1)dy+=h-o}
    if(dy)stage.scrollTop=top+dy});
  R.els.forEach(e=>R.ro.observe(e));
  const start=R.i;requestAnimationFrame(()=>R.els?.[start]?.scrollIntoView());
  upd();
}
export async function loadV(i){
  const d=R.els?.[i];if(!d||d.dataset.ok)return;d.dataset.ok='1';
  const g=R.gen;
  try{
    const u=await url(i);if(g!==R.gen||!u)return;const us=[].concat(u),im=d.querySelector('img');
    let left=us.length;const done=()=>{if(--left<=0){d.classList.add('ok');d.style.height=''}};
    if(us[0].w){im.width=us[0].w;im.height=us[0].h;im.style.height='auto';im.loading='lazy'}
    im.onload=done;im.onerror=done;im.src=''+us[0];
    if(us.length>1){d.classList.add('ok');d.style.height=''}
    for(const x of us.slice(1))d.append(stripImg(x));
  }
  catch{d.dataset.ok='';d.querySelector('span').textContent=(i+1)+'：載入失敗，點一下重試'}
}
export let scT=0;
stage.addEventListener('scroll',()=>{
  readMove();
  if(!R.els||scT)return;
  scT=requestAnimationFrame(()=>{scT=0;if(!R.els)return;
    const c=stage.scrollTop+stage.clientHeight/2;let k=0;
    for(let j=0;j<R.els.length;j++){if(R.els[j].offsetTop<=c)k=j;else break}
    if(k!==R.i){R.i=k;upd()}
    const bot=stage.scrollTop+stage.clientHeight>=stage.scrollHeight-4&&R.i===R.pages.length-1;
    if(bot)markDone(true);
    updEnd(stage.scrollTop+stage.clientHeight>=stage.scrollHeight-60&&R.i===R.pages.length-1);
  });
},{passive:true});

export function upd(){
  const n=R.pages.length,s=$('slider'),e=R.mode==='page'&&R.i2!=null?R.i2:R.i;
  const txt=(e>R.i?`${R.i+1}-${e+1}`:`${R.i+1}`)+' / '+n;
  $('rCount').textContent=txt;$('pnum').textContent=txt;
  s.max=n;s.value=R.i+1;s.disabled=false;
  s.style.direction=(R.mode==='page'&&dir()==='rtl')?'rtl':'ltr';
  if(e===n-1&&R.mode==='page')markDone(true,true);
  if(R.mode==='page')updEnd(e===n-1);
  save();
}
export function save(){
  const old=progOf(R.key)||{};
  const p=R.epub?{cfi:R.cfi||old.cfi||null,pct:R.pct??old.pct??0}:{i:R.i,n:R.pages.length};
  p.done=!!old.done;p.t=Date.now();
  LS.set('p:'+R.key,p);updMark();syncSoon(20000);
}
export function markDone(v,quiet){
  const p=progOf(R.key)||{};if(!!p.done===v)return;
  p.done=v;p.t=Date.now();LS.set('p:'+R.key,p);updMark();syncSoon();
}
export function updMark(){}
export function jump(i){
  if(R.epub)return;
  if(R.mode==='page')show(i);
  else{R.i=i;R.els?.[i]?.scrollIntoView();upd()}
}
export function go(d){
  readMove();
  if(R.epub)return epNav(d);
  if(R.mode!=='page'){stage.scrollBy({top:d*stage.clientHeight*.85,behavior:'smooth'});return}
  const n=d>0?(R.i2??R.i)+1:R.i-1;
  if(n>=R.pages.length){atEnd();return}
  if(n<0){toast('已經是第一頁');return}
  show(n,d);
}
export function atEnd(){
  markDone(true,true);
  if(R.sibs&&R.si<R.sibs.length-1)updEnd(true);
  else toast('已經是最後一頁');
}
export function updCh(){$('prevCh').disabled=!R.sibs||R.si<=0;$('nextCh').disabled=!R.sibs||R.si>=R.sibs.length-1}
export function openSib(d){const j=R.si+d;let s=R.sibs?.[j];if(!s)return;const nk=moved[s.key],e=nk&&shelf.find(x=>x.key===nk);if(e)s=R.sibs[j]=srcOf(e);openSource(s,R.sibs,j)}
$('prevCh').onclick=()=>openSib(-1);$('nextCh').onclick=()=>openSib(1);
$('slider').oninput=e=>{if(R.epub)$('rCount').textContent=Math.round(e.target.value/10)+'%';else $('rCount').textContent=`${e.target.value} / ${R.pages.length}`};
$('slider').onchange=e=>{
  if(R.epub){if(R.book?.locations.length())R.rend.display(R.book.locations.cfiFromPercentage(e.target.value/1000))}
  else jump(+e.target.value-1);
};

/* 自動播放：單頁模式定時翻頁，條漫模式慢慢往下捲；點一下畫面就停 */
export function startPlay(){
  stopPlay();R.play=1;$('playBtn').innerHTML=ic(RI.pause);$('playBtn').setAttribute('aria-label','停止自動播放');
  setUi(false);toast('自動播放中・點一下畫面停止');
  if(R.mode==='scroll'&&!R.epub){
    let last=performance.now(),acc=0;
    const step=t=>{
      if(!R.play)return;acc+=RS.autoSpd*Math.min(100,t-last)/1000;last=t;
      const k=Math.floor(acc);if(k){stage.scrollTop+=k;acc-=k}
      if(stage.scrollTop+stage.clientHeight>=stage.scrollHeight-2&&R.i>=R.pages.length-1){stopPlay();atEnd();return}
      R.raf=requestAnimationFrame(step);
    };
    R.raf=requestAnimationFrame(step);
  }else R.timer=setInterval(()=>{
    if(!R.epub&&(R.i2??R.i)>=R.pages.length-1){stopPlay();atEnd();return}
    if(R.epub&&R.atEnd){stopPlay();atEnd();return}
    go(1);
  },RS.autoSec*1000);
}
export function stopPlay(){
  if(!R.play)return;R.play=0;cancelAnimationFrame(R.raf);clearInterval(R.timer);
  $('playBtn').innerHTML=ic(RI.play);$('playBtn').setAttribute('aria-label','自動播放');
}
export function playTap(){if(!R.play)return false;stopPlay();R.stopT=Date.now();toast('已停止自動播放');return true}
stage.addEventListener('pointerdown',playTap,true);
$('playBtn').onclick=()=>R.play?stopPlay():startPlay();
$('rsBtn').onclick=()=>{stopPlay();openSet('read')};

/* 看到最後一頁：有下一本就浮出「看下一本」 */
export function updEnd(at){
  const nx=at&&R.sibs?.[R.si+1],el=$('endNext');
  if(!nx){el.hidden=true;el.dataset.k='';return}
  if(el.dataset.k===nx.key&&!el.hidden)return;
  el.dataset.k=nx.key;el.querySelector('b').textContent=bare(nx.name);
  const im=el.querySelector('img');im.removeAttribute('src');
  coverUrl(moved[nx.key]||nx.key).then(u=>{if(u&&el.dataset.k===nx.key)im.src=u});
  el.hidden=false;
}
$('endNext').onclick=()=>{$('endNext').hidden=true;openSib(1)};

/* 頁面縮圖、電子書目錄、同系列的集數 */
export function openToc(tab){
  stopPlay();
  const tabs=[];
  if(R.epub)tabs.push(['toc','目錄']);else tabs.push(['pages','頁面']);
  if(R.sibs)tabs.push(['sibs','集數']);
  tab=tab||tabs[0][0];
  const tb=$('tocTabs');tb.textContent='';
  for(const[k,l]of tabs){const b=document.createElement('button');b.textContent=l;b.setAttribute('role','tab');b.classList.toggle('on',k===tab);b.setAttribute('aria-selected',k===tab);b.onclick=()=>openToc(k);tb.append(b)}
  const body=$('tocBody');body.textContent='';R.tio?.disconnect();R.tio=null;
  $('toc').hidden=false;
  if(tab==='pages'){
    const g=document.createElement('div');g.className='tg';let cur=null;
    R.pages.forEach((p,i)=>{
      const b=document.createElement('button');b.className='tp'+(i===R.i?' cur':'');b.dataset.i=i;
      b.innerHTML='<i></i><span>'+(i+1)+'</span>';b.setAttribute('aria-label','第 '+(i+1)+' 頁');
      b.onclick=()=>{closeToc();jump(i)};g.append(b);if(i===R.i)cur=b;
    });
    body.append(g);
    const gen=R.gen;
    R.tio=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){R.tio.unobserve(e.target);const i=+e.target.dataset.i;
      thumbOf(i).then(u=>{if(gen===R.gen&&u)e.target.firstChild.style.backgroundImage='url("'+u+'")'}).catch(()=>{})}},{root:body,rootMargin:'300px 0px'});
    for(const b of g.children)R.tio.observe(b);
    requestAnimationFrame(()=>cur?.scrollIntoView({block:'center'}));
  }else if(tab==='toc'){
    const l=document.createElement('div');l.className='tl';
    const walk=(items,d)=>{for(const it of items||[]){const b=document.createElement('button');b.className='lv'+Math.min(d,2);const s=document.createElement('span');s.textContent=(it.label||'').trim();b.append(s);b.onclick=()=>{closeToc();R.rend?.display(it.href)};l.append(b);walk(it.subitems,d+1)}};
    walk(R.book?.navigation?.toc,0);
    if(!l.children.length){const p=document.createElement('p');p.className='note';p.textContent='這本書沒有目錄';l.append(p)}
    body.append(l);
  }else{
    const l=document.createElement('div');l.className='tl';let cur=null;
    R.sibs.forEach((s,j)=>{
      const b=document.createElement('button');if(j===R.si){b.className='cur';cur=b}
      const im=document.createElement('img');im.alt='';const t=document.createElement('span');t.textContent=bare(s.name);
      const st=stateOf(moved[s.key]||s.key),m=document.createElement('small');m.textContent=j===R.si?'正在看':'';m.style.color='#888';
      b.append(im,t,m);coverUrl(moved[s.key]||s.key).then(u=>{if(u)im.src=u});
      b.onclick=()=>{closeToc();if(j!==R.si)openSib(j-R.si)};l.append(b);
    });
    body.append(l);requestAnimationFrame(()=>cur?.scrollIntoView({block:'center'}));
  }
}
export function closeToc(){$('toc').hidden=true;R.tio?.disconnect();R.tio=null;$('tocBody').textContent=''}
export async function thumbOf(i){
  if(R.thumbs.has(i))return R.thumbs.get(i);
  const p=R.pages[i];const b=p.thumb?await p.thumb():one(await p.get());if(!b)return null;
  const u=URL.createObjectURL(b);R.thumbs.set(i,u);return u;
}
$('tocBtn').onclick=()=>openToc();
$('tocX').onclick=closeToc;

/* 點擊、滑動、鍵盤 */
export function tapAt(x,w){
  if(!RS.tap){setUi(!R.ui);return}
  const r=x/w;
  if(r<.3)go(dir()==='rtl'?1:-1);
  else if(r>.7)go(dir()==='rtl'?-1:1);
  else setUi(!R.ui);
}
stage.addEventListener('click',e=>{
  if(R.epub||Date.now()-(R.stopT||0)<600)return;
  if(R.mode==='page')return tapAt(e.clientX,innerWidth);
  const vp=e.target.closest('.vp');
  if(vp&&!vp.dataset.ok&&!vp.classList.contains('ok')){loadV(+vp.dataset.i);return}
  setUi(!R.ui);
});
export let tx=0,ty=0,tt=0;
export function tStart(e){const t=e.changedTouches[0];tx=t.clientX;ty=t.clientY;tt=Date.now()}
export function tEnd(e){
  if(Date.now()-(R.stopT||0)<600)return;
  if(!RS.swipe||(R.mode!=='page'&&!R.epub))return;
  if(window.visualViewport&&visualViewport.scale>1.05)return;
  const t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;
  if(Math.abs(dx)>60&&Math.abs(dy)<70&&Date.now()-tt<700){let d=dx<0?1:-1;if(dir()==='rtl')d=-d;go(d);R.swiped=Date.now()}
}
stage.addEventListener('touchstart',tStart,{passive:true});
stage.addEventListener('touchmove',readMove,{passive:true});
stage.addEventListener('touchend',tEnd,{passive:true});
export function key(k){
  if(k==='Escape'){$('rBack').click();return true}
  const r=dir()==='rtl';
  if(k==='ArrowRight'&&(R.mode==='page'||R.epub))go(r?-1:1);
  else if(k==='ArrowLeft'&&(R.mode==='page'||R.epub))go(r?1:-1);
  else if(k===' '||k==='PageDown')go(1);
  else if(k==='PageUp')go(-1);
  else return false;
  return true;
}
addEventListener('keydown',e=>{if(reader.hidden||!$('pwDlg').hidden||!$('aDlg').hidden||e.target.tagName==='SELECT'||e.target.type==='range')return;if(key(e.key))e.preventDefault()});

/* EPUB 文字模式 */
export function buildEpub(){
  stage.className='';stage.innerHTML='<div id="epv"></div>';
  const book=ePub(R.epub),g=R.gen;R.book=book;
  const rend=book.renderTo('epv',{width:'100%',height:'100%',spread:'none',flow:'paginated',allowScriptedContent:false});R.rend=rend;
  rend.themes.default({body:{color:(isLight(bgVal())?'#111':'#e6e6e6')+' !important',background:bgVal()+' !important','line-height':'1.8 !important'},a:{color:'#ff8a84 !important'},'img':{'max-width':'100% !important'}});
  rend.themes.fontSize(R.fs+'%');
  const saved=progOf(R.key);
  rend.display(saved?.cfi||undefined).catch(()=>rend.display());
  if(saved?.cfi)toast(`從上次的 ${Math.round((saved.pct||0)*100)}% 繼續`,'從頭開始',()=>rend.display());
  const s=$('slider');s.max=1000;s.disabled=true;s.style.direction='ltr';$('rCount').textContent='…';
  rend.on('relocated',loc=>{
    if(g!==R.gen)return;
    R.cfi=loc.start.cfi;R.atEnd=!!loc.atEnd;
    if(book.locations.length()){R.pct=epPct(book,R.cfi);s.value=Math.round(R.pct*1000);$('rCount').textContent=$('pnum').textContent=Math.round(R.pct*100)+'%'}
    if(R.atEnd)markDone(true,true);
    updEnd(R.atEnd);save();
  });
  book.ready.then(()=>book.locations.generate(1200)).then(()=>{
    if(g!==R.gen)return;s.disabled=false;
    if(R.cfi){R.pct=epPct(book,R.cfi);s.value=Math.round(R.pct*1000);$('rCount').textContent=Math.round(R.pct*100)+'%';save()}
  }).catch(()=>{});
  rend.on('click',e=>{
    if(playTap())return;
    if(Date.now()-(R.swiped||0)<400)return;
    const fr=e.view?.frameElement;const x=(fr?fr.getBoundingClientRect().left:0)+e.clientX;
    tapAt(x,innerWidth);
  });
  rend.on('touchstart',tStart);rend.on('touchend',tEnd);
  rend.on('keydown',e=>key(e.key));
  setUi(R.ui);
}
export function epPct(book,cfi){const n=book.locations.length();if(n<2)return 0;const i=book.locations.locationFromCfi(cfi);return Math.max(0,Math.min(1,(i<0?0:i)/(n-1)))}
export function epNav(d){if(!R.rend)return;if(d>0){if(R.atEnd){atEnd();return}R.rend.next()}else R.rend.prev()}
$('fsDown').onclick=()=>{R.fs=Math.max(70,R.fs-10);LS.set('fs',R.fs);R.rend?.themes.fontSize(R.fs+'%')};
$('fsUp').onclick=()=>{R.fs=Math.min(200,R.fs+10);LS.set('fs',R.fs);R.rend?.themes.fontSize(R.fs+'%')};

export function set_outAnim(v){outAnim=v}
