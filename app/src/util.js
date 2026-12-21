export const $=i=>document.getElementById(i);
export const LS={get(k,d){try{const v=localStorage.getItem('mr:'+k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem('mr:'+k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem('mr:'+k)}catch{}}};
try{navigator.storage?.persist?.()}catch{}

export const IMG=/\.(jpe?g|png|gif|webp|bmp|avif)$/i;
export const coll=new Intl.Collator('zh-Hant',{numeric:true,sensitivity:'base'});
export const nsort=(a,b)=>coll.compare(a.name,b.name);
export const ext=n=>((n||'').match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase()||'';
export function kindOf(f){
  const e=ext(f.name),m=f.mimeType||f.type||'';
  if(m==='application/vnd.google-apps.folder')return'folder';
  if(e==='pdf'||m==='application/pdf')return'pdf';
  if(e==='epub'||m==='application/epub+zip')return'epub';
  if(e==='cbz'||e==='zip'||/zip|cbz|comicbook/.test(m))return'zip';
  if(IMG.test(f.name)||m.startsWith('image/'))return'img';
  return'';
}
export const BOOK=['zip','pdf','epub'];
export const KLABEL={folder:'圖片',imgs:'圖片',zip:'CBZ',pdf:'PDF',epub:'EPUB'};
export const fmtSize=b=>b>1073741824?(b/1073741824).toFixed(1)+' GB':b>1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';
export const res=(base,rel)=>{try{return decodeURIComponent(new URL(rel,'http://x/'+base).pathname.slice(1))}catch{return rel}};
export const VOL=/[\s_\-.・:：]*(?:第\s*[\d０-９一二三四五六七八九十百零〇]+\s*[卷集話话冊册巻部回章輯]|vol(?:ume)?\.?\s*\d+|v\d+|ch(?:apter)?\.?\s*\d+|#?\d+(?:\.\d+)?)\s*(?:[(（\[【][^)）\]】]*[)）\]】]\s*)*$/i;
export function guessSeries(name,folder){
  let base=name.replace(/\.[a-z0-9]{2,4}$/i,'').trim();
  const s=base.replace(VOL,'').replace(/[\s_\-.・:：]+$/,'').trim();
  if(s&&s!==base)return s;
  return folder||base;
}

// 一次選了多本：都是同一系列就用系列名稱，否則用檔名共同的開頭，都對不上就叫「新資料夾」
export function guessGroup(names){
  if(!names.length)return'新資料夾';
  const ser=names.map(n=>guessSeries(n,'')),bases=names.map(n=>n.replace(/\.[a-z0-9]{2,4}$/i,'').trim());
  if(names.length>1&&ser.every(x=>x&&x===ser[0])&&ser[0]!==bases[0])return ser[0];
  if(names.length===1)return ser[0]||'新資料夾';
  const strip=x=>x.replace(/^[\s\d.、:：\-_()（）\[\]【】#]+/,'');
  let p=strip(bases[0]);for(const b of bases.slice(1).map(strip)){let i=0;while(i<p.length&&p[i]===b[i])i++;p=p.slice(0,i)}
  p=p.replace(VOL,'').replace(/[\s_\-.・:：、(（\[【第]+$/,'').trim();
  return [...p].length>=2?p:'新資料夾';
}

/* ---------- 小工具 ---------- */
export const iOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export let tT;
export function toast(m,label,fn){
  const t=$('toast');t.textContent='';
  const s=document.createElement('span');s.textContent=m;t.append(s);
  if(label){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{t.hidden=true;fn()};t.append(b)}
  t.hidden=false;tShown=Date.now();clearTimeout(tT);tT=setTimeout(()=>t.hidden=true,label?7000:3200);
}
// 看書時一捲動或翻頁，提示和上下的選單就收起來（點畫面中間再叫出來）
export let tShown=0,uiShown=0;
export function toastAway(){if(!$('toast').hidden&&Date.now()-tShown>900){$('toast').hidden=true;clearTimeout(tT)}}
export function loadingShow(m,cancel){$('loadTxt').textContent=m;$('loadBar').firstElementChild.style.width='0';$('load').hidden=false;loadCancel=cancel||null;$('loadX').hidden=!cancel}
export function loadingProg(g,t){$('loadBar').firstElementChild.style.width=t?Math.min(100,g/t*100)+'%':'50%'}
export function loadingHide(){$('load').hidden=true;loadCancel=null;document.body.classList.remove('opening')}
export let loadCancel=null;
$('loadX').onclick=()=>{const f=loadCancel;loadingHide();f?.()};

// 套件跟著 App 一起打包，用到時才載入（不再從外部網站下載）
export const libP={};
export function script(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('無法載入 '+src))};document.head.append(s)})}
export function loadLib(n){
  return libP[n]||(libP[n]=(async()=>{
    if(n==='zip')window.JSZip=(await import('jszip')).default;
    else if(n==='pdf'){
      const [P,w]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.js?url')]);
      const L=P.GlobalWorkerOptions?P:P.default;L.GlobalWorkerOptions.workerSrc=w.default;window.pdfjsLib=L;
    }else if(n==='epub'){await loadLib('zip');window.ePub=(await import('epubjs')).default}
  })().catch(e=>{libP[n]=null;throw e}));
}

export function set_uiShown(v){uiShown=v}
