'use strict';
const MapLabels = (() => {
  const overlap = (a,b) => a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y;
  function layout(items,w,h,obstacles=[]) {
    const out=[];
    if(w<8 || h<8) return out;
    const blocked=obstacles.slice();
    for(const a of items) {
      if(a.x<0 || a.y<0 || a.x>w || a.y>h) continue;
      const size = a.gap*.85;
      blocked.push({x:a.x-size,y:a.y-size,w:size*2,h:size*2});
    }
    for(const a of [...items].sort((a,b)=>b.priority-a.priority || a.id-b.id)) {
      if(a.x<0 || a.y<0 || a.x>w || a.y>h) continue;
      const ww=Math.min(a.w,w-4),hh=a.h;
      const candidates=[[a.x-ww/2,a.y+a.gap],[a.x-ww/2,a.y-a.gap-hh],
        [a.x+a.gap,a.y-hh/2],[a.x-a.gap-ww,a.y-hh/2]];
      // 화면 끝에서 옆 이름표가 밀렸을 때 같은 줄의 남은 공간을 먼저 활용한다.
      for(const dx of [2,-2,6,-6,12,-12]) candidates.push([a.x-ww/2+dx,a.y+a.gap],[a.x-ww/2+dx,a.y-a.gap-hh]);
      for(const [x,y] of candidates) {
        const r={id:a.id,x:Math.max(2,Math.min(w-ww-2,x)),y,w:ww,h:hh};
        if(y<2 || y+hh>h-2 || blocked.some(p=>overlap(p,r))) continue;
        blocked.push({x:r.x-2,y:r.y-2,w:ww+4,h:hh+4});
        out.push(r);
        break;
      }
    }
    return out;
  }
  function hit(items,x,y) {
    return [...items].reverse().find(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h)?.id??-1;
  }
  return {layout,hit,overlap};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MapLabels;
