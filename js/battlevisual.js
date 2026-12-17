'use strict';
// 화면 연출만 담당한다. 난수, 병력, 이동 비용 등 게임 상태는 변경하지 않는다.
const BattleVisual = (() => {
  function arrow(g,ax,ay,bx,by,s,color,alpha=1){
    const angle=Math.atan2(by-ay,bx-ax), length=Math.hypot(bx-ax,by-ay);
    if(length<1) return;
    const r=Math.min(length*.45,s*.65), x=bx-Math.cos(angle)*r, y=by-Math.sin(angle)*r;
    g.save();g.globalAlpha=alpha;g.strokeStyle=color;g.fillStyle=color;g.lineWidth=Math.max(1.5,s*.12);g.lineCap='round';
    g.beginPath();g.moveTo(ax+Math.cos(angle)*r,ay+Math.sin(angle)*r);g.lineTo(x,y);g.stroke();
    g.beginPath();g.moveTo(x,y);g.lineTo(x-Math.cos(angle-.55)*r,y-Math.sin(angle-.55)*r);g.lineTo(x-Math.cos(angle+.55)*r,y-Math.sin(angle+.55)*r);g.closePath();g.fill();g.restore();
  }
  function foot(g,x,y,s,color,acted,lead){
    g.save();g.globalAlpha=acted?.55:.9;g.fillStyle='rgba(5,12,10,.60)';
    g.beginPath();g.ellipse(x,y+s*.21,s*.67,s*.32,0,0,Math.PI*2);g.fill();
    g.strokeStyle=color;g.lineWidth=Math.max(1.2,s*.08);g.stroke();
    if(lead){g.strokeStyle='#ffdf91';g.beginPath();g.ellipse(x,y+s*.21,s*.76,s*.38,0,0,Math.PI*2);g.stroke();}
    g.restore();
  }
  function impact(g,ax,ay,bx,by,s,p,kind,type){
    const artillery=type==='cata', projectile=kind==='volley'||artillery;
    const t=Math.min(1,p/.55), impact=Math.max(0,(p-.45)/.55), color=artillery?'#e4c29a':kind==='gate'?'#e6bc84':'#ffde9b';
    g.save();
    if(projectile && p<.6){
      for(let i=0;i<(artillery?1:3);i++){
        const v=Math.max(0,t-i*.1),x=ax+(bx-ax)*v,y=ay+(by-ay)*v-Math.sin(Math.PI*v)*s*(artillery?2.2:.85);
        g.globalAlpha=1-v*.3;g.fillStyle=color;g.beginPath();g.arc(x,y,Math.max(1.5,s*(artillery?.16:.07)),0,Math.PI*2);g.fill();
        if(!artillery)arrow(g,x-(bx-ax)*.12,y-(by-ay)*.12,x,y,s*.45,color,.85);
      }
    }
    if(impact>0 || !projectile){
      const q=projectile?impact:p, r=s*(.15+q*1.15);
      g.globalAlpha=(1-q)*.9;g.strokeStyle=color;g.lineWidth=Math.max(1,s*.1*(1-q));
      g.beginPath();g.ellipse(bx,by,r,r*.55,0,0,Math.PI*2);g.stroke();
      g.fillStyle=color;
      for(let i=0;i<8;i++){const a=i*Math.PI/4;const x=bx+Math.cos(a)*r,y=by+Math.sin(a)*r*.65;g.fillRect(x,y,Math.max(1,s*.11*(1-q)),Math.max(1,s*.11*(1-q)));}
    }
    g.restore();
  }
  return {arrow,foot,impact};
})();
