'use strict';
const DomesticPlan=(()=>{
 const cap=k=>k==='give'||k==='flood'?100:999;
 const key=k=>k==='give'?'loy':k;
 const remaining=(k,c)=>Math.max(0,cap(k)-c[key(k)]);
 const effect=(k,c,raw)=>Math.max(0,Math.min(remaining(k,c),raw));
 const amount=(x,res)=>Math.min(Math.max(0,Math.floor(res)),Math.max(10,Math.round(Number(x)||10)));
 const rank=(list,score)=>[...list].sort((a,b)=>score(b)-score(a)||a.id-b.id);
 const valid=(k,c,o,amt,cid,fid,active)=>!!(active&&c&&o&&c.id===cid&&c.f===fid&&!c.deleg&&!o.done&&o.st==='serve'&&o.city===cid&&o.f===fid&&Number.isInteger(amt)&&amt>=10&&amt<=(k==='give'?c.rice:c.gold)&&remaining(k,c)>0);
 return {cap,key,remaining,effect,amount,rank,valid};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DomesticPlan;
