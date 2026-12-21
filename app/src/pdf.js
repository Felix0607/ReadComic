import {R} from './reader.js';
import {$,LS,loadLib,loadingHide,loadingShow} from './util.js';

/* PDF（含密碼，輸入一次就記住） */
export let pwResolve=null;
export function askPassword(name,wrong){
  $('pwName').textContent=name;$('pwErr').hidden=!wrong;$('pw').value='';
  $('pwDlg').hidden=false;loadingHide();setTimeout(()=>$('pw').focus(),50);
  return new Promise(r=>pwResolve=r);
}
$('pwForm').onsubmit=e=>{e.preventDefault();const v=$('pw').value;if(!v)return;$('pwDlg').hidden=true;pwResolve?.({pw:v,remember:$('pwRem').checked})};
$('pwCancel').onclick=()=>{$('pwDlg').hidden=true;pwResolve?.(null)};
/* PDF 加密（沒有開啟密碼的那種）：用檔案裡的資訊算出鑰匙，把圖片解開 */
export function md5(u){
  const K=new Uint32Array(64),S=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*2**32)>>>0;
  const l=u.length,n=((l+8)>>6)+1,w=new Uint32Array(n*16);
  for(let i=0;i<l;i++)w[i>>2]|=u[i]<<((i%4)*8);
  w[l>>2]|=0x80<<((l%4)*8);w[n*16-2]=(l*8)>>>0;w[n*16-1]=Math.floor(l/2**29);
  let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
  for(let o=0;o<w.length;o+=16){
    let a=a0,b=b0,c=c0,d=d0;
    for(let i=0;i<64;i++){
      let f,g;
      if(i<16){f=(b&c)|(~b&d);g=i}else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16}else if(i<48){f=b^c^d;g=(3*i+5)%16}else{f=c^(b|~d);g=(7*i)%16}
      const t=d;d=c;c=b;const x=(a+f+K[i]+w[o+g])>>>0,s=S[(i>>4)*4+(i%4)];b=(b+((x<<s)|(x>>>(32-s))))>>>0;a=t;
    }
    a0=(a0+a)>>>0;b0=(b0+b)>>>0;c0=(c0+c)>>>0;d0=(d0+d)>>>0;
  }
  const r=new Uint8Array(16);[a0,b0,c0,d0].forEach((v,i)=>{for(let j=0;j<4;j++)r[i*4+j]=(v>>>(8*j))&255});return r;
}
export function rc4(key,data){
  const S=new Uint8Array(256);for(let i=0;i<256;i++)S[i]=i;
  for(let i=0,j=0;i<256;i++){j=(j+S[i]+key[i%key.length])&255;const t=S[i];S[i]=S[j];S[j]=t}
  const out=new Uint8Array(data.length);
  for(let k=0,i=0,j=0;k<data.length;k++){i=(i+1)&255;j=(j+S[i])&255;const t=S[i];S[i]=S[j];S[j]=t;out[k]=data[k]^S[(S[i]+S[j])&255]}
  return out;
}
export const cat=(...a)=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
export const bstr=s=>Uint8Array.from(s,c=>c.charCodeAt(0)&255);
export const PDFPAD=Uint8Array.from([0x28,0xBF,0x4E,0x5E,0x4E,0x75,0x8A,0x41,0x64,0x00,0x4E,0x56,0xFF,0xFA,0x01,0x08,0x2E,0x2E,0x00,0xB6,0xD0,0x68,0x3E,0x80,0x2F,0x0C,0xA9,0xFE,0x64,0x53,0x69,0x7A]);
export async function aesDec(key,data,iv,nopad){
  const k=await crypto.subtle.importKey('raw',key,'AES-CBC',false,nopad?['encrypt','decrypt']:['decrypt']);
  if(nopad){
    // WebCrypto 一定要有 padding：補一個加密過的 padding 區塊，解開後就是原文
    const last=data.slice(data.length-16),pad=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:last},k,new Uint8Array(0)));
    data=cat(data,pad.slice(0,16));
  }
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},k,data));
}
export async function aesEncNoPad(key,iv,data){
  const k=await crypto.subtle.importKey('raw',key,'AES-CBC',false,['encrypt']);
  const e=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},k,data));return e.slice(0,data.length);
}
export const sha=async(n,u)=>new Uint8Array(await crypto.subtle.digest(n,u));
export async function hash6(pw,salt,ud){
  let K=await sha('SHA-256',cat(pw,salt,ud));
  for(let i=0;;i++){
    const one=cat(pw,K,ud),K1=new Uint8Array(one.length*64);for(let j=0;j<64;j++)K1.set(one,j*one.length);
    const E=await aesEncNoPad(K.slice(0,16),K.slice(16,32),K1);
    let m=0;for(let j=0;j<16;j++)m+=E[j];
    K=await sha(['SHA-256','SHA-384','SHA-512'][m%3],E);
    if(i>=63&&E[E.length-1]<=i-31)break;
  }
  return K.slice(0,32);
}
export async function pdfCrypt(enc,id0){
  const S=x=>x&&x.str!=null?bstr(x.str):new Uint8Array(0);
  if(enc.Filter!=='/Standard')throw new Error('不支援的加密方式');
  const V=enc.V||0,Rv=enc.R||2;
  let alg='rc4',key;
  const cf=n=>{const f=enc.CF?.[n?.slice(1)];return f?.CFM}
  if(V===4||V===5){
    const sm=enc.StmF||'/Identity';
    if(sm==='/Identity')alg='none';else{const m=cf(sm);alg=m==='/AESV2'?'aes':m==='/AESV3'?'aes256':m==='/V2'?'rc4':m==='/None'?'none':null}
    if(!alg)throw new Error('不支援的加密方式');
  }
  const O=S(enc.O),U=S(enc.U);
  if(Rv>=5){
    const pw=new Uint8Array(0);
    const chk=Rv===6?await hash6(pw,U.slice(32,40),new Uint8Array(0)):await sha('SHA-256',cat(pw,U.slice(32,40)));
    if(chk.some((x,i)=>x!==U[i]))throw new Error('需要密碼才能打開');
    const ik=Rv===6?await hash6(pw,U.slice(40,48),new Uint8Array(0)):await sha('SHA-256',cat(pw,U.slice(40,48)));
    key=await aesDec(ik,S(enc.UE).slice(0,32),new Uint8Array(16),true);
    alg='aes256';
  }else{
    const n=Rv===2?5:(enc.Length||40)/8,P=(enc.P|0)>>>0;
    let h=md5(cat(PDFPAD,O,Uint8Array.from([P&255,(P>>8)&255,(P>>16)&255,P>>>24]),id0,Rv>=4&&enc.EncryptMetadata===false?Uint8Array.from([255,255,255,255]):new Uint8Array(0)));
    if(Rv>=3)for(let i=0;i<50;i++)h=md5(h.slice(0,n));
    key=h.slice(0,n);
    // 驗證「不用密碼」是否正確
    let ok;
    if(Rv===2)ok=rc4(key,PDFPAD).every((x,i)=>x===U[i]);
    else{let x=rc4(key,md5(cat(PDFPAD,id0)));for(let i=1;i<=19;i++)x=rc4(key.map(b=>b^i),x);ok=x.every((v,i)=>v===U[i])}
    if(!ok)throw new Error('需要密碼才能打開');
  }
  return{alg,async dec(data,num,gen){
    if(alg==='none')return data;
    let k=key;
    if(alg!=='aes256'){const ex=Uint8Array.from([num&255,(num>>8)&255,(num>>16)&255,gen&255,(gen>>8)&255]);k=md5(cat(key,ex,alg==='aes'?bstr('sAlT'):new Uint8Array(0))).slice(0,Math.min(key.length+5,16))}
    if(alg==='rc4')return rc4(k,data);
    if(data.length<32)return new Uint8Array(0);
    return aesDec(k,data.slice(16,16+Math.floor((data.length-16)/16)*16),data.slice(0,16));
  }};
}
/* PDF 直接取圖：條漫／掃描的 PDF 每頁通常就是一張 JPEG。
   直接把那張 JPEG 從檔案裡切出來交給手機顯示（硬體解碼），不必用 pdf.js 慢慢重畫。
   看不懂或不是整頁圖片的頁面，再交給 pdf.js 畫。 */
export async function pdfDirect(blob){
  const td=new TextDecoder('latin1');
  const rd=async(a,n)=>td.decode(new Uint8Array(await blob.slice(a,Math.min(blob.size,a+n)).arrayBuffer()));
  const rdb=async(a,n)=>new Uint8Array(await blob.slice(a,a+n).arrayBuffer());
  // ---- 解析 PDF 物件語法 ----
  const DL=/[\s\/\[\]<>(){}%]/;
  function parse(s,i){
    const ws=()=>{for(;;){while(i<s.length&&/\s/.test(s[i]))i++;if(s[i]==='%'){while(i<s.length&&s[i]!=='\n'&&s[i]!=='\r')i++}else break}};
    const val=()=>{
      ws();if(i>=s.length)throw 0;
      const c=s[i];
      if(c==='/'){let j=i+1;while(j<s.length&&!DL.test(s[j]))j++;const n=s.slice(i,j);i=j;return n}
      if(c==='<'&&s[i+1]==='<'){i+=2;const o={};for(;;){ws();if(i>=s.length)throw 0;if(s[i]==='>'&&s[i+1]==='>'){i+=2;return o}const k=val();o[k.slice(1)]=val()}}
      if(c==='<'){const j=s.indexOf('>',i);if(j<0)throw 0;let h=s.slice(i+1,j).replace(/\s/g,'');if(h.length%2)h+='0';i=j+1;let o='';for(let k=0;k<h.length;k+=2)o+=String.fromCharCode(parseInt(h.substr(k,2),16));return{str:o}}
      if(c==='['){i++;const a=[];for(;;){ws();if(i>=s.length)throw 0;if(s[i]===']'){i++;return a}a.push(val())}}
      if(c==='('){let d=0,o='';i++;
        for(;i<s.length;i++){const ch=s[i];
          if(ch==='\\'){const e=s[++i];const M={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f'};
            if(e in M)o+=M[e];else if(/[0-7]/.test(e)){let k=e;while(k.length<3&&/[0-7]/.test(s[i+1]))k+=s[++i];o+=String.fromCharCode(parseInt(k,8)&255)}
            else if(e==='\r'){if(s[i+1]==='\n')i++}else if(e!=='\n')o+=e;continue}
          if(ch==='(')d++;else if(ch===')'){if(d===0){i++;return{str:o}}d--}
          o+=ch}
        throw 0}
      const m=/^[+-]?(\d+\.?\d*|\.\d+)/.exec(s.slice(i,i+40));
      if(m){i+=m[0].length;const r=/^\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(i,i+30));if(r&&/^\d+$/.test(m[0])){i+=r[0].length;return{r:+m[0]}}return+m[0]}
      for(const w of['true','false','null'])if(s.startsWith(w,i)){i+=w.length;return w==='true'?true:w==='false'?false:null}
      throw 0;
    };
    const v=val();return{v,i};
  }
  async function inflate(u){
    const ds=new DecompressionStream('deflate');
    return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(ds)).arrayBuffer());
  }
  function unpredict(u,p){
    if(!p||!p.Predictor||p.Predictor<10)return u;
    const cols=(p.Columns||1)*(p.Colors||1)*((p.BitsPerComponent||8)/8),bpp=Math.max(1,(p.Colors||1)*((p.BitsPerComponent||8)/8)),rows=Math.floor(u.length/(cols+1));
    const out=new Uint8Array(rows*cols);
    for(let r=0;r<rows;r++){
      const t=u[r*(cols+1)],src=r*(cols+1)+1,dst=r*cols;
      for(let c=0;c<cols;c++){
        const x=u[src+c],a=c>=bpp?out[dst+c-bpp]:0,b=r?out[dst-cols+c]:0,cc=r&&c>=bpp?out[dst-cols+c-bpp]:0;
        let v=x;
        if(t===1)v=x+a;else if(t===2)v=x+b;else if(t===3)v=x+((a+b)>>1);
        else if(t===4){const pp=a+b-cc,pa=Math.abs(pp-a),pb=Math.abs(pp-b),pc=Math.abs(pp-cc);v=x+(pa<=pb&&pa<=pc?a:pb<=pc?b:cc)}
        out[dst+c]=v&255;
      }
    }
    return out;
  }
  const xr=new Map(),cache=new Map();let crypt=null;
  // 讀某個位置的「n g obj」：回傳值，若是 stream 也回傳資料起點
  async function objAt(off){
    for(let n=4096;;n*=4){
      const s=await rd(off,n);
      const h=/^\s*(\d+)\s+(\d+)\s+obj/.exec(s);if(!h)throw new Error('bad obj');
      let r;try{r=parse(s,h[0].length)}catch(e){if(off+n>=blob.size||n>4e6)throw new Error('bad obj');continue}
      const m=/^\s*stream(\r\n|\n|\r)/.exec(s.slice(r.i,r.i+20));
      return{v:r.v,start:m?off+r.i+m[0].length:-1,num:+h[1],gen:+h[2]};
    }
  }
  async function streamData(o){
    const d=o.v,len=await res(d.Length);
    let u=await rdb(o.start,len);
    if(crypt&&d.Type!=='/XRef')u=await crypt.dec(u,o.num,o.gen);
    const f=[].concat(d.Filter||[]);if(f.length>1||(f[0]&&f[0]!=='/FlateDecode'))throw new Error('filter');
    if(f[0]){u=await inflate(u);u=unpredict(u,await res(d.DecodeParms))}
    return u;
  }
  const stms=new Map();
  async function get(n){
    if(cache.has(n))return cache.get(n);
    const e=xr.get(n);let v=null;
    if(e&&e.o!=null)v=(await objAt(e.o)).v;
    else if(e&&e.s!=null){
      let st=stms.get(e.s);
      if(!st){const o=await objAt(xr.get(e.s).o);const u=await streamData(o);const s=td.decode(u);const hd=s.slice(0,o.v.First).trim().split(/\s+/).map(Number);st={s,first:o.v.First,offs:new Map()};for(let k=0;k<hd.length;k+=2)st.offs.set(hd[k],hd[k+1]);stms.set(e.s,st)}
      const p=st.offs.get(n);if(p!=null)v=parse(st.s,st.first+p).v;
    }
    cache.set(n,v);return v;
  }
  const res=async v=>v&&typeof v==='object'&&'r' in v&&!Array.isArray(v)?get(v.r):v;
  // ---- xref ----
  const tail=await rd(Math.max(0,blob.size-4096),4096);
  const sx=/startxref\s+(\d+)/.exec(tail.slice(tail.lastIndexOf('startxref')));if(!sx)throw new Error('找不到 startxref');
  let trailer=null;const seen=new Set();
  async function readXref(off){
    if(seen.has(off))return null;seen.add(off);
    const head=await rd(off,16);
    if(/^\s*xref/.test(head)){
      for(let n=65536;;n*=4){
        const s=await rd(off,n),t=s.indexOf('trailer');
        if(t<0){if(off+n>=blob.size)return null;continue}
        let tr;try{tr=parse(s,t+7).v}catch{if(off+n>=blob.size)return null;continue}
        const tk=s.slice(s.indexOf('xref')+4,t).trim().split(/\s+/);
        for(let k=0;k<tk.length;){const a=+tk[k],c=+tk[k+1];k+=2;for(let j=0;j<c;j++,k+=3)if(tk[k+2]==='n'&&!xr.has(a+j))xr.set(a+j,{o:+tk[k]})}
        if(tr.XRefStm)await readXref(tr.XRefStm);
        return tr;
      }
    }
    const o=await objAt(off),d=o.v;if(d.Type!=='/XRef')return null;
    const u=await streamData(o),W=d.W,idx=d.Index||[0,d.Size],w=W[0]+W[1]+W[2];
    let p=0;
    const rdN=k=>{let x=0;for(let j=0;j<k;j++)x=x*256+u[p++];return x};
    for(let k=0;k<idx.length;k+=2)for(let j=0;j<idx[k+1];j++){
      if(p+w>u.length)break;
      const t=W[0]?rdN(W[0]):1,a=rdN(W[1]),b=rdN(W[2]),n=idx[k]+j;
      if(xr.has(n))continue;
      if(t===1)xr.set(n,{o:a});else if(t===2)xr.set(n,{s:a,x:b});
    }
    return d;
  }
  for(let off=+sx[1];off;){const tr=await readXref(off);if(!tr)break;trailer=trailer||tr;off=tr.Prev||0}
  if(!trailer)throw new Error('讀不到目錄表（xref）');
  if(trailer.Encrypt){const id=await res(trailer.ID);crypt=await pdfCrypt(await res(trailer.Encrypt),id?.[0]?.str!=null?bstr(id[0].str):new Uint8Array(0))}
  // ---- 頁面 ----
  const pages=[];
  async function walk(node,inh,depth){
    if(!node||depth>40||pages.length>20000)return;
    const r=node.Resources!==undefined?node.Resources:inh.r,mb=node.MediaBox||inh.mb,rot=node.Rotate!==undefined?node.Rotate:inh.rot;
    if(node.Kids)for(const k of await res(node.Kids))await walk(await res(k),{r,mb,rot},depth+1);
    else pages.push({r,mb,rot,c:node.Contents});
  }
  const root=await res(trailer.Root);await walk(await res(root?.Pages),{},0);
  if(!pages.length)throw new Error('讀不到頁面');
  const F=w=>({why:w});
  async function img(i){
    const pg=pages[i];if(!pg)return F('找不到這頁');if((await res(pg.rot))%360)return F('頁面有旋轉');
    const xo=await res((await res(pg.r))?.XObject);if(!xo)return F('這頁沒有圖片（文字或向量）');
    const names=Object.keys(xo);if(!names.length||names.length>60)return F('圖片數量 '+names.length);
    const ims=[];
    for(const nm of names){
      const ref=xo[nm];if(!ref||ref.r==null)return F('圖片參照異常');
      const e=xr.get(ref.r);if(!e||e.o==null)return F('圖片位置異常');
      const o=await objAt(e.o),d=o.v;
      if(d.Subtype!=='/Image'||o.start<0)return F('內容是 '+(d.Subtype||'?')+'，不是單純圖片');
      const f=[].concat(d.Filter||[]);const fl=f.length===2&&f[0]==='/FlateDecode'&&f[1]==='/DCTDecode';const dp=[].concat(await res(d.DecodeParms)||[]);if(fl&&dp[0]&&(await res(dp[0]))?.Predictor>1)return F('圖片格式 FlateDecode（有 predictor）');if(!(f.length===1&&f[0]==='/DCTDecode')&&!fl)return F('圖片格式 '+(f.join('+')||'未壓縮')+' '+d.Width+'×'+d.Height);
      if(d.SMask||d.Mask||d.Decode||d.ImageMask)return F('圖片有透明遮罩');
      let cs=await res(d.ColorSpace);
      if(Array.isArray(cs)&&cs[0]==='/ICCBased'){const ic=xr.get(cs[1]?.r);const n=ic?.o!=null?(await objAt(ic.o)).v.N:3;if(n===4)return F('CMYK 圖片')}
      else if(cs==='/DeviceCMYK'||(Array.isArray(cs)&&cs[0]!=='/ICCBased'))return F('色彩格式 '+(Array.isArray(cs)?cs[0]:cs));
      ims.push({nm,start:o.start,len:await res(d.Length),w:await res(d.Width),h:await res(d.Height),num:o.num,gen:o.gen,fl});
    }
    if(ims.length>1){
      // 多張圖：照內容裡畫出來的順序，由上往下接
      let cs='';for(const c of [].concat(pg.c||[])){const e=c.r!=null?xr.get(c.r):null;if(!e||e.o==null)return F('頁面內容異常');cs+=td.decode(await streamData(await objAt(e.o)))+'\n'}
      const ord=[];const re=/\/([^\s\/\[\]<>(){}%]+)\s+Do\b/g;let m;while((m=re.exec(cs)))ord.push(m[1]);
      ims.sort((a,b)=>ord.indexOf(a.nm.slice?a.nm:a.nm)-ord.indexOf(b.nm));
      if(ims.some(x=>!ord.includes(x.nm))||ims.some(x=>x.w!==ims[0].w))return F('多張圖片排列不規則');
    }
    const mb=(await res(pg.mb))||[0,0,612,792],pw=Math.abs(mb[2]-mb[0]),ph=Math.abs(mb[3]-mb[1]);
    const H=ims.reduce((a,x)=>a+x.h,0);
    if(!pw||!ph||Math.abs((ims[0].w/H)/(pw/ph)-1)>.03)return F('圖片沒有填滿整頁');
    return ims;
  }
  async function jpeg(x){
    let b;
    if((crypt&&crypt.alg!=='none')||x.fl){
      let u=await rdb(x.start,x.len);
      if(crypt&&crypt.alg!=='none')u=await crypt.dec(u,x.num,x.gen);
      if(x.fl)u=await inflate(u);
      b=new Blob([u],{type:'image/jpeg'});
    }else b=blob.slice(x.start,x.start+x.len,'image/jpeg');
    b.w=x.w;b.h=x.h;return b;
  }
  return{n:pages.length,img,jpeg,enc:!!crypt};
}
// 把直接取出的 JPEG 變成可以顯示的圖片：太大張的（iPhone 會縮小顯示而變糊）用手機內建解碼切成幾段
export const BIGPX=16e6;
// 載入狀態：寫在頁面的佔位文字上（條漫）或轉圈圈下面（單頁），方便知道卡在哪一步
export const pst=new Map();export let pstT=0;
export function pstat(n,m,t0){
  if(!m){pst.delete(n)}else pst.set(n,{m,t0:t0||pst.get(n)?.t0||Date.now()});
  pdraw();if(pst.size&&!pstT)pstT=setInterval(()=>{if(!pst.size){clearInterval(pstT);pstT=0}pdraw()},1000);
}
export function pdraw(){
  if(typeof R==='undefined')return;
  for(const[n,{m,t0}]of pst){
    const txt=n+'：'+m+'（'+Math.round((Date.now()-t0)/1000)+' 秒）';
    const d=R.els?.[n-1];if(d&&!d.classList.contains('ok'))d.querySelector('span').textContent=txt;
    if(R.mode==='page'&&R.i===n-1){const p=$('ptxt');if(p)p.textContent=txt}
  }
  const p=$('ptxt');if(p&&R.mode==='page'&&!pst.has(R.i+1))p.textContent='';
}
export async function directPage(dir,ims){
  // 原圖直接顯示，超長的也不切段
  const bs=[];for(const x of ims)bs.push(await dir.jpeg(x));return bs.length===1?bs[0]:bs;
}
export async function directThumb(dir,ims){
  const x=ims[0],j=await dir.jpeg(x);
  if(x.w*x.h<=4e6)return j;
  const bm=await createImageBitmap(j);
  try{
    const sc=240/bm.width,c=document.createElement('canvas');c.width=240;c.height=Math.ceil(Math.min(bm.height*sc,360));
    c.getContext('2d').drawImage(bm,0,0,bm.width,c.height/sc,0,0,240,c.height);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));c.width=c.height=0;return b;
  }finally{bm.close?.()}
}
// 用 pdf.js 開啟（有密碼、或有頁面不能直接取圖時才需要）
export async function pdfDoc(blob,s,quiet){
  await loadLib('pdf');
  const cands=[LS.get('pw:'+s.key,null),...LS.get('pws',[])].filter((x,i,a)=>x&&a.indexOf(x)===i);
  let used=null,remember=true,cancelled=false,triedSaved=false;
  let task;
  if(blob.size>24e6){
    // 大檔案不整本讀進記憶體（iPhone 會被關掉），只讀需要的那幾段
    const tr=new pdfjsLib.PDFDataRangeTransport(blob.size,new Uint8Array(await blob.slice(0,Math.min(blob.size,1<<20)).arrayBuffer()));
    tr.requestDataRange=(b,e)=>{blob.slice(b,e).arrayBuffer().then(x=>tr.onDataRange(b,new Uint8Array(x)),()=>{})};
    task=pdfjsLib.getDocument({range:tr,length:blob.size,disableAutoFetch:true,disableStream:true,rangeChunkSize:1<<20});
  }else task=pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())});
  task.onPassword=(update,reason)=>{
    if(cands.length){used=cands.shift();triedSaved=true;update(used);return}
    if(quiet){cancelled=true;task.destroy();return}
    askPassword(s.name,reason===2&&!triedSaved).then(r=>{
      triedSaved=false;
      if(!r){cancelled=true;task.destroy();return}
      used=r.pw;remember=r.remember;loadingShow('開啟「'+s.name+'」…');update(r.pw);
    });
  };
  let doc;
  try{doc=await task.promise}catch(e){if(cancelled)return null;throw e}
  if(used&&remember){LS.set('pw:'+s.key,used);const all=LS.get('pws',[]);if(!all.includes(used)){all.unshift(used);LS.set('pws',all.slice(0,20))}}
  return{doc,used};
}
export async function pdfOpen(blob,s,quiet){
  // 先試直接取圖：成功的話完全不用載入 pdf.js，開書快很多
  let dir=null,dwhy='';
  if(typeof DecompressionStream==='undefined')dwhy='這個 iOS 版本不支援直接取圖';
  else try{dir=await pdfDirect(blob)}catch(e){dwhy=e?.message||'結構讀取失敗';dir=null}
  let docP=null,doc=null;
  const getDoc=()=>docP||(docP=pdfDoc(blob,s,!!dir||quiet).then(r=>{if(!r)throw new Error('PDF 無法開啟');doc=r.doc;return r}));
  if(!dir){const r=await pdfDoc(blob,s,quiet);if(!r)return null;docP=Promise.resolve(r);doc=r.doc;if(r.used)dwhy='PDF 有密碼'}
  const n=dir?dir.n:doc.numPages;
  const dget=async i=>{if(!dir)return{why:dwhy};try{return await dir.img(i-1)}catch(e){return{why:'讀取失敗：'+(e?.message||e)}}};
  const sz=ims=>ims.map(x=>x.w+'×'+x.h).join('+');
  const pages=[];
  for(let i=1;i<=n;i++)pages.push({name:'p'+i,
    get:async()=>{
      const t0=Date.now();pstat(i,'讀取頁面結構…');
      const r=await dget(i);
      if(!r.why){
        pstat(i,'JPEG '+sz(r)+'，直接顯示中…');
        try{const b=await pdfQueue(i,()=>directPage(dir,r));pstat(i,'');return b}
        catch(e){pstat(i,'JPEG '+sz(r)+' 直接顯示失敗（'+(e?.message||e)+'），改用 PDF 元件畫（較慢）…',t0)}
      }else pstat(i,'無法直接顯示：'+r.why+'。改用 PDF 元件畫（較慢）…',t0);
      return pdfRender((await getDoc()).doc,i);
    },
    thumb:async()=>{const r=await dget(i);if(!r.why)try{return await pdfQueue(i,()=>directThumb(dir,r))}catch{}return pdfThumb((await getDoc()).doc,i)}});
  return{pages,cleanup:()=>{docP?.then(r=>r.doc.destroy()).catch(()=>{})}};
}
// 依螢幕實際解析度畫 PDF；超長的條漫頁切成好幾段，不必為了塞進上限而縮小（縮小就會糊）
// 手機記憶體有限：一次只畫一頁，離目前位置最近的先畫
export const pdfQ=[];export let pdfBusy=false;
export function pdfQueue(n,fn){return new Promise((res,rej)=>{pdfQ.push({n,fn,res,rej});pdfRun()})}
export function pdfRender(doc,n){return pdfQueue(n,()=>pdfDraw(doc,n))}
export function pdfThumb(doc,n){return new Promise((res,rej)=>{pdfQ.push({n,fn:async()=>{
  const p=await doc.getPage(n),v1=p.getViewport({scale:1}),s=240/v1.width,c=document.createElement('canvas');
  c.width=240;c.height=Math.ceil(Math.min(v1.height*s,360));
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  try{await p.render({canvasContext:ctx,viewport:p.getViewport({scale:s})}).promise}finally{p.cleanup()}
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));c.width=c.height=0;return b;
},res,rej});pdfRun()})}
export async function pdfRun(){
  if(pdfBusy)return;pdfBusy=true;
  while(pdfQ.length){
    const at=R.i||0;
    pdfQ.sort((a,b)=>Math.abs(a.n-1-at)-Math.abs(b.n-1-at));
    const t=pdfQ.shift();
    try{t.res(await t.fn())}catch(e){t.rej(e)}
  }
  pdfBusy=false;
}
export async function pdfDraw(doc,n){
  const p=await doc.getPage(n),v1=p.getViewport({scale:1});
  const tw=Math.min(1800,Math.max(1000,innerWidth*(devicePixelRatio||1)));
  let s=tw/v1.width;
  const MAX=40e6;if(v1.width*v1.height*s*s>MAX)s=Math.sqrt(MAX/(v1.width*v1.height));
  const W=Math.ceil(v1.width*s),H=Math.ceil(v1.height*s);
  const SH=Math.max(256,Math.floor(4e6/W)),out=[],N=Math.ceil(H/SH),base=(pst.get(n)?.m||'PDF 元件畫').replace(/…$/,'');
  try{
    for(let y=0;y<H;y+=SH){
      pstat(n,base+'：第 '+(out.length+1)+'/'+N+' 段…');
      const h=Math.min(SH,H-y),c=document.createElement('canvas');c.width=W;c.height=h;
      const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,h);
      await p.render({canvasContext:ctx,viewport:p.getViewport({scale:s,offsetY:-y})}).promise;
      const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));c.width=c.height=0;
      b.w=W;b.h=h;out.push(b);
    }
  }finally{p.cleanup();pstat(n,'')}
  return out.length===1?out[0]:out;
}
export const one=x=>Array.isArray(x)?x[0]:x;
