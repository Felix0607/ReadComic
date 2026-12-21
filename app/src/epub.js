import {loadLib,res} from './util.js';

/* EPUB：漫畫型（每頁一張圖）用圖片閱讀；文字型用 epub.js */
export async function epubOpen(blob){
  await loadLib('zip');
  const z=await JSZip.loadAsync(blob),P=new DOMParser();
  const cont=await z.file('META-INF/container.xml')?.async('text');
  if(!cont)throw new Error('不是有效的 EPUB 檔');
  const opfPath=P.parseFromString(cont,'application/xml').getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');
  const opf=P.parseFromString(await z.file(opfPath).async('text'),'application/xml');
  const items={};
  for(const it of opf.getElementsByTagNameNS('*','item'))items[it.getAttribute('id')]={href:res(opfPath,it.getAttribute('href')),type:it.getAttribute('media-type')||'',props:it.getAttribute('properties')||''};
  const metaCover=[...opf.getElementsByTagNameNS('*','meta')].find(m=>m.getAttribute('name')==='cover')?.getAttribute('content');
  const coverHref=Object.values(items).find(i=>/cover-image/.test(i.props))?.href||items[metaCover]?.href;
  const ppd=opf.getElementsByTagNameNS('*','spine')[0]?.getAttribute('page-progression-direction');
  const spine=[...opf.getElementsByTagNameNS('*','itemref')].map(r=>items[r.getAttribute('idref')]).filter(Boolean);
  const imgs=[];let texty=0;
  for(const it of spine){
    if(it.type.startsWith('image/')){imgs.push(it.href);continue}
    const f=z.file(it.href);if(!f)continue;
    const src=await f.async('text');
    let d=P.parseFromString(src,'application/xhtml+xml');
    if(d.getElementsByTagName('parsererror').length)d=P.parseFromString(src,'text/html');
    const body=d.getElementsByTagNameNS('*','body')[0]||d.documentElement;
    const txt=(body.textContent||'').replace(/\s+/g,'');
    const refs=[...d.getElementsByTagNameNS('*','img')].map(e=>e.getAttribute('src'))
      .concat([...d.getElementsByTagNameNS('*','image')].map(e=>e.getAttributeNS('http://www.w3.org/1999/xlink','href')||e.getAttribute('xlink:href')||e.getAttribute('href'))).filter(Boolean);
    if(refs.length&&txt.length<40)refs.forEach(r=>imgs.push(res(it.href,r)));else texty++;
  }
  const uniq=imgs.filter((h,i)=>h!==imgs[i-1]&&z.file(h));
  const coverGet=coverHref&&z.file(coverHref)?()=>z.file(coverHref).async('blob'):uniq.length?()=>z.file(uniq[0]).async('blob'):null;
  if(uniq.length&&texty<=spine.length*0.3)return{pages:uniq.map(h=>({name:h,get:()=>z.file(h).async('blob')})),ppd,coverGet};
  await loadLib('epub');
  return{pages:[],epub:await blob.arrayBuffer(),ppd,coverGet};
}
