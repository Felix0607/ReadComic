import {LS} from './util.js';

export const RSD={mode:'page',dir:'rtl',fit:'contain',spread:'land',cover:true,tap:true,swipe:true,anim:true,bg:'#000',bright:100,wake:true,pnum:false,autoSec:5,autoSpd:80};
export const RS={...RSD,mode:LS.get('mode','page'),dir:LS.get('dir','rtl'),fit:LS.get('fit','contain'),...LS.get('rs',{})};
