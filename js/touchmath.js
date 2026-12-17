'use strict';
const TouchMath=(()=>{
 function distance(x1,y1,x2,y2){return Math.hypot(x1-x2,y1-y2);}
 function pinch(base,d0,d,min,max){if(!Number.isFinite(base)||!Number.isFinite(d0)||!Number.isFinite(d)||d0<=0)return min;return Math.max(min,Math.min(max,base*d/Math.max(1,d0)));}
 function moved(x,y,sx,sy,threshold=9){return distance(x,y,sx,sy)>threshold;}
 function ownerKey(cities){return cities.map(c=>c.f).join(',');}
 return {distance,pinch,moved,ownerKey};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TouchMath;
