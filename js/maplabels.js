'use strict';
const MapLabels=(()=>{
 const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
 function layout(items,w,h){const placed=[],out=[];if(w<8||h<8)return out;for(const a of [...items].sort((a,b)=>b.priority-a.priority||a.id-b.id)){const ww=Math.min(a.w,w-4),hh=a.h;const candidates=[[a.x-ww/2,a.y+a.gap],[a.x-ww/2,a.y-a.gap-hh],[a.x+a.gap,a.y-hh/2],[a.x-a.gap-ww,a.y-hh/2]];for(const [x,y] of candidates){const r={id:a.id,x:Math.max(2,Math.min(w-ww-2,x)),y,w:ww,h:hh};if(y<2||y+hh>h-2||placed.some(p=>overlap(p,r)))continue;placed.push(r);out.push(r);break;}}return out;}
 function hit(items,x,y){return [...items].reverse().find(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h)?.id??-1;}
 return {layout,hit,overlap};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MapLabels;
