// 依序載入各模組（底層的工具先載入，畫面相關的後載入）
import './util.js';
import './db.js';
import './rs.js';
import './settings.js';
import './store.js';
import {authed,cid,hosted,login,renderAuth} from './auth.js';
import {autoScan} from './library.js';
import {favView,renderShelf} from './shelf.js';
import {curF,syncOK} from './store.js';
import {autoSync,renderSync,syncNow} from './sync.js';
import {autoUpAll,upPill,upPump} from './upload.js';
import {LS,toast} from './util.js';
import {registerSW} from 'virtual:pwa-register';

/* 啟動 */
history.replaceState(favView?{f:null,fav:1}:{f:curF},'');
renderShelf();renderAuth();renderSync();
upPill();
navigator.storage?.persist?.().catch(()=>{});
// 有新版本時提示更新：Service Worker 會先在背景下載好新版，按「更新」就換成新版
if(hosted&&'serviceWorker' in navigator){
  const update=registerSW({
    onNeedRefresh(){toast('書櫃有新版本','更新',()=>update(true))},
    onRegisteredSW(url,r){if(!r)return;setInterval(()=>r.update(),30*60e3);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')r.update().catch(()=>{})})}
  });
}
if(authed()){(syncOK&&autoSync()?syncNow():Promise.resolve()).finally(()=>{autoScan();upPump();autoUpAll()})}
else if(LS.get('signed',0)&&cid()&&hosted)setTimeout(()=>{if(!authed())toast('雲端硬碟連線已過期','重新連接',()=>login())},800);
