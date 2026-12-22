// 從網址下載：Google 雲端硬碟分享連結（用登入的帳號下載），或一般的檔案網址（對方網站要允許）
import {authed,api,dl,login} from './auth.js';
import {onLocal} from './addfiles.js';
import {ask} from './shelf.js';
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
    let x=ext(name);
    if(!OK.test(x)){const k=await sniff(blob);
      if(k==='html')throw new Error('這個網址是網頁，不是檔案。請找真正的下載連結（通常是按「下載」按鈕的那個）');
      if(!k)throw new Error('看不出這是什麼檔案（支援 PDF、CBZ、ZIP、EPUB、圖片）');
      name=name.replace(/\.[a-z0-9]{1,5}$/i,'')+'.'+k}
    loadingHide();
    await onLocal([new File([blob],name,{type:blob.type||''})]);
  }catch(e){if(stop||e?.name==='AbortError')return;loadingHide();toast('下載失敗：'+(e?.message||e))}
}
