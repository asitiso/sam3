'use strict';
// Reconstruct the chosen path from Dijkstra predecessors without altering movement rules.
const RoutePreview=(()=>{
  function path(prev,start,end){const a=[];let k=end;const visited=new Set();while(k!=null&&!visited.has(k)){visited.add(k);const xy=k.split(',').map(Number);if(xy.length!==2||xy.some(v=>!Number.isInteger(v)))return [];a.push(xy);if(k===start)return a.reverse();k=prev.get(k);}return [];}
  function valid(p,u,reach){return !!(p&&u&&u.alive&&!u.moved&&!u.acted&&p.unit===u&&p.reach===reach&&reach&&reach.has(p.key));}
  return {path,valid};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoutePreview;
