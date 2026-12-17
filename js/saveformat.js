'use strict';
// Versioned, local-only portable save format. Old {meta,G} slots remain readable.
const SaveFormat=(()=>{
  const format='sam3-save',version=1,limit=8*1024*1024;
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  function validate(g){
    if(!obj(g)||!Number.isInteger(g.year)||g.year<180||g.year>9999||!Number.isInteger(g.month)||g.month<0||g.month>12)throw Error('연도·월 정보 오류');
    for(const k of ['cities','offs','factions','humans','rel','items'])if(!Array.isArray(g[k]))throw Error(k+' 데이터 누락');
    if(!g.cities.length||!g.offs.length||!g.factions.length||!g.humans.length||g.cities.length>500||g.offs.length>10000||g.factions.length>1000)throw Error('게임 데이터 크기 오류');
    if(!g.cities.every((c,i)=>obj(c)&&c.id===i&&Number.isInteger(c.f)&&c.f>=-1&&c.f<g.factions.length&&['gold','rice','pop'].every(k=>Number.isFinite(c[k])&&c[k]>=0)))throw Error('도시 정보 오류');
    if(!g.factions.every((v,i)=>obj(v)&&v.id===i&&Number.isInteger(v.ruler)&&v.ruler>=0&&v.ruler<g.offs.length))throw Error('세력 정보 오류');
    if(!g.offs.every((o,i)=>obj(o)&&o.id===i&&typeof o.n==='string'))throw Error('무장 정보 오류');
    if(!g.humans.every(h=>Number.isInteger(h)&&h>=0&&h<g.factions.length))throw Error('플레이어 정보 오류');
    if(g.queue!=null&&(!Array.isArray(g.queue)||!g.queue.every(i=>Number.isInteger(i)&&i>=0&&i<g.cities.length)||!Number.isInteger(g.qpos)||g.qpos<0||g.qpos>g.queue.length))throw Error('턴 진행 정보 오류');
    return g;
  }
  function read(raw){if(typeof raw!=='string'||raw.length>limit)throw Error('저장 파일 크기 오류');const d=JSON.parse(raw);if(!obj(d))throw Error('저장 파일 형식 오류');if(d.format!==undefined&&(d.format!==format||d.version!==version))throw Error('지원하지 않는 저장 형식');if(!obj(d.meta))throw Error('저장 메타 정보 누락');validate(d.G);return d;}
  function write(g,meta){validate(g);return JSON.stringify({format,version,meta,G:g});}
  return {read,write,validate,limit};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SaveFormat;
