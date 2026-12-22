// 從網址下載：Google 雲端硬碟分享連結（用登入的帳號下載），或一般的檔案網址（對方網站要允許）
import {authed,api,dl,login} from './auth.js';
import {onLocal} from './addfiles.js';
import {ask,closeAsk} from './shelf.js';
import {$,ext,loadingHide,loadingProg,loadingShow,toast} from './util.js';

const OK=/^(pdf|epub|cbz|zip|jpe?g|png|gif|webp|avif|bmp)$/;
// 從雲端硬碟的各種連結找出檔案 ID
export function driveId(u){
  if(!/(^|\.)google\.com$/.test(u.hostname))return null;
  if(/\/folders\//.test(u.pathname))return{folder:true};
  const m=u.pathname.match(/\/d\/([\w-]{10,})/)||[null,u.searchParams.get('id')];
  return m[1]?{id:m[1]}:null;
}
// 沒有副檔名時看檔頭判斷
async function sniff(b){
  const h=new Uint8Array(await b.slice(0,64).arrayBuffer()),s=String.fromCharCode(...h);
  if(s.startsWith('%PDF'))return'pdf';
  if(s.startsWith('PK'))return s.includes('mimetypeapplication/epub+zip')?'epub':'cbz';
  if(h[0]===0xFF&&h[1]===0xD8)return'jpg';
  if(s.startsWith('\x89PNG'))return'png';
  if(s.startsWith('<'))return'html';
  return'';
}
function nameFrom(r,u){
  const cd=r.headers.get('Content-Disposition')||'';
  const m=cd.match(/filename\*=UTF-8''([^;]+)/i)||cd.match(/filename="?([^";]+)"?/i);
  let n='';try{n=decodeURIComponent(m?m[1]:u.pathname.split('/').filter(Boolean).pop()||'')}catch{n=m?m[1]:''}
  return n.trim()||'下載的書';
}
async function readAll(r,onp,sig){
  const total=+r.headers.get('Content-Length')||0;
  if(!r.body)return r.blob();
  const rd=r.body.getReader(),ch=[];let got=0;
  for(;;){if(sig.aborted)throw new DOMException('','AbortError');const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;onp(got,total)}
  return new Blob(ch);
}
export async function fromUrl(pre=''){
  const r=await ask({title:'從網址下載',note:'貼上下載連結：Google 雲端硬碟的分享連結，或直接下載 PDF、CBZ、ZIP、EPUB 的網址。下載好會直接放進書櫃。',
    input:pre,ph:'https://…',buttons:[{k:'ok',label:'下載',cls:'pri'},{k:'g',label:'開 Google 找',now:()=>open('https://www.google.com/','_blank')}]});
  if(!r||r.k!=='ok')return;
  let s=(r.v||'').trim();if(!s)return;
  if(!/^https?:\/\//i.test(s))s='https://'+s;
  let u;try{u=new URL(s)}catch{toast('這不是網址');return}
  const ac=new AbortController();let stop=false;
  const msg=t=>{$('loadTxt').textContent=t};
  loadingShow('從網址下載中…',()=>{stop=true;ac.abort();loadingHide()});
  const onp=(g,t)=>{loadingProg(g,t);msg('從網址下載中… '+(g/1048576).toFixed(1)+' MB'+(t?' / '+(t/1048576).toFixed(1)+' MB':''))};
  let blob,name;
  try{
    const d=driveId(u);
    if(d?.folder){loadingHide();toast('這是資料夾連結：請用「從雲端硬碟匯入資料夾」');return}
    if(d){
      if(!authed()){loadingHide();toast('要先登入 Google 才能下載雲端硬碟的連結');login(()=>fromUrl(s));return}
      const m=await api('files/'+encodeURIComponent(d.id),{fields:'name,size,mimeType',supportsAllDrives:true});
      if(m.error)throw new Error(m.error.code===404?'找不到這個檔案（可能沒有分享給你）':m.error.message);
      if(/^application\/vnd\.google-apps\./.test(m.mimeType))throw new Error('這是 Google 文件，不是書');
      name=m.name;blob=await dl(d.id,onp,+m.size||0);
    }else{
      let res;
      try{res=await fetch(u,{signal:ac.signal})}catch(e){if(stop)return;throw new Error('這個網站不讓 app 直接下載。請在 Safari 下載後，用「從手機加入檔案」→「下載項目」加入')}
      if(!res.ok)throw new Error('下載失敗（'+res.status+'）');
      name=nameFrom(res,u);blob=await readAll(res,onp,ac.signal);
    }
    if(stop)return;
    const f=await fixName(blob,name);
    if(f==='html')throw new Error('這個網址是網頁，不是檔案。請找真正的下載連結（通常是按「下載」按鈕的那個）');
    if(!f)throw new Error('看不出這是什麼檔案（支援 PDF、CBZ、ZIP、EPUB、圖片）');
    loadingHide();
    await onLocal([f]);
  }catch(e){if(stop||e?.name==='AbortError')return;loadingHide();toast('下載失敗：'+(e?.message||e))}
}

// 檔名沒有看得懂的副檔名 → 看檔頭補上
async function fixName(blob,name){
  if(OK.test(ext(name)))return blob instanceof File&&blob.name===name?blob:new File([blob],name,{type:blob.type||''});
  const k=await sniff(blob);if(!k||k==='html')return k;
  return new File([blob],(name||'貼上的檔案').replace(/\.[a-z0-9]{1,5}$/i,'')+'.'+k,{type:blob.type||''});
}
const filesOf=cd=>{const out=[...(cd?.files||[])];if(!out.length)for(const it of cd?.items||[])if(it.kind==='file'){const f=it.getAsFile();if(f)out.push(f)}return out};
async function addPasted(fs){
  const ok=[];for(const f of fs){const g=await fixName(f,f.name);if(g&&g!=='html')ok.push(g)}
  if(!ok.length){toast('貼上的不是書（支援 PDF、CBZ、ZIP、EPUB、圖片）');return}
  await onLocal(ok);
}
// 讀剪貼簿（按「貼上」按鈕的當下呼叫一次，iPhone 會跳確認泡泡）
async function readClipFiles(){
  try{
    const items=await navigator.clipboard.read(),fs=[];let text='';
    for(const it of items){
      const t=it.types.find(t=>!t.startsWith('text/'));
      if(t){const b=await it.getType(t);fs.push(new File([b],'貼上的檔案',{type:t}))}
      else if(!text&&it.types.includes('text/plain'))text=await (await it.getType('text/plain')).text();
    }
    return{fs,text};
  }catch{try{return{fs:[],text:await navigator.clipboard.readText()}}catch{return null}}
}
export async function pasteFiles(){
  const inp=$('aIn');let clipP=null;
  inp.onpaste=e=>{const fs=filesOf(e.clipboardData);if(fs.length){e.preventDefault();closeAsk({k:'files',fs})}
    else{const t=e.clipboardData?.getData('text/plain')?.trim();if(/^https?:\/\//i.test(t||'')){e.preventDefault();closeAsk({k:'url',v:t})}}};
  try{
    const r=await ask({title:'貼上檔案',note:'在「檔案」App 長按書，選「拷貝」，回到這裡長按下面的框框選「貼上」。也可以貼上下載網址。',input:'',ph:'長按這裡，選「貼上」',
      buttons:[{k:'clip',label:'貼上',cls:'pri',now:()=>{clipP=readClipFiles()}}]});
    if(!r)return;
    if(r.k==='files')return addPasted(r.fs);
    let text=r.v||'';
    if(r.k==='clip'){const c=await clipP;if(c?.fs?.length)return addPasted(c.fs);text=c?.text||text}
    text=(text||'').trim();
    if(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+\S*$/i.test(text))return fromUrl(text);
    toast(r.k==='clip'?'剪貼簿裡沒有檔案。請長按框框，選「貼上」':'沒有貼上檔案');
  }finally{inp.onpaste=null}
}
// 電腦或 iPad 鍵盤：在書櫃直接按 ⌘V／Ctrl+V 貼上檔案
document.addEventListener('paste',e=>{
  if(!$('reader').hidden||!$('aDlg').hidden||/^(INPUT|TEXTAREA)$/.test(e.target?.tagName))return;
  const fs=filesOf(e.clipboardData);if(fs.length){e.preventDefault();addPasted(fs)}
});
