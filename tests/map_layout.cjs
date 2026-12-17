const m=require('../js/maplabels'),assert=require('node:assert');
for(const w of [640,800,960]){
  const items=Array.from({length:46},(_,i)=>({id:i,x:20+i%9*65,y:15+Math.floor(i/9)*55,w:58,h:17,gap:11,priority:i===3?100:0}));
  const out=m.layout(items,w,360);
  assert.equal(out.length,46);
  for(const a of out){
    assert.equal(m.hit(out,a.x+3,a.y+4),a.id);
    assert(!out.some(b=>a!==b&&m.overlap(a,b)));
  }
  const weather={x:0,y:24,w:60,h:20};
  assert(!m.layout(items,w,360,[weather]).some(r=>m.overlap(weather,r)));
  assert.equal(m.layout([{...items[0],x:-30}],w,360).length,0);
}
