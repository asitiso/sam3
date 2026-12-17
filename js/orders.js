'use strict';
const Orders = (() => {
  function panel(title, build) {
    return new Promise(resolve => {
      const body = el('div', {class:'orderbody content'});
      const h = UI.custom(body, {title, cls:'orders', style:{width:'min(100%,760px)'}});
      function finish(value) { h.close(); resolve(value); }
      h.cancel = () => finish(null);
      build(body, finish, h.box);
    });
  }

  // 금·쌀과 병기는 확정 전까지 계획에만 기록한다.
  function cargo(cid, t, officers, pre) {
    const c = Game.C(cid), dest = Game.C(t), moving = !!officers;
    const far = !moving && !CITIES[cid].adj.includes(t);
    const arrive = n => Math.floor(n * (far ? .95 : 1));
    const values = {gold:0, rice:clamp(pre?.rice || 0, 0, c.rice)};
    const route = CITIES[cid].n + ' → ' + CITIES[t].n;
    return panel(route + (moving ? ' · 이동 ' + officers.length + '명' : far ? ' · 원거리 수송' : ' · 인접 수송'), (body, finish, box) => {
      const summary = el('div', {class:'orderinfo','aria-live':'polite'});
      const send = UI.btn(moving ? '이동 확정' : '수송 확정', () => {
        const {gold,rice,...items} = values;
        const mv = Object.fromEntries(Object.entries(items).filter(([,n]) => n > 0));
        finish({gold,rice,mv});
      }, 'gold');
      function refresh() {
        send.disabled = !moving && !Object.values(values).some(Boolean);
        const {gold,rice} = values;
        summary.textContent = '잔여 금 ' + fmt(c.gold-gold) + ' · 쌀 ' + fmt(c.rice-rice)
          + '  /  도착 금 ' + fmt(arrive(gold)) + ' · 쌀 ' + fmt(arrive(rice));
      }
      function row(key, label, max, step, stock) {
        values[key] ??= 0;
        const amount = el('strong');
        const slider = el('input',{type:'range',min:0,max,step:1,'aria-label':label});
        const set = n => {
          values[key] = clamp(n,0,max);
          slider.value = values[key];
          amount.textContent = fmt(values[key]);
          refresh();
        };
        slider.oninput = () => set(+slider.value === max ? max : Math.round(slider.value / step)*step);
        const exact = UI.btn([label,amount,el('small',{},stock)], async () => {
          const n = await UI.number(label,{min:0,max,value:values[key],step});
          if(n !== null) set(n);
        });
        body.append(el('div',{class:'cargorow'}, exact, slider,
          UI.btn('0',()=>set(0)), UI.btn('절반',()=>set(Math.floor(max/2))), UI.btn('최대',()=>set(max))));
        set(values[key]);
      }
      if(moving) body.append(el('div',{},officers.map(o=>o.n).join(' · ')+'  /  병력 '+fmt(officers.reduce((s,o)=>s+o.sol,0))));
      if(far) body.append(el('div',{},'금·쌀 5% 손실 후 소수점 버림 · 병기 1기당 파손 확률 10%'));
      if(!pre) row('gold','금',c.gold,10,'보유 '+fmt(c.gold));
      row('rice','쌀',c.rice,100,'보유 '+fmt(c.rice));
      if(!moving) for(const [k,w] of Object.entries(War.WPN)) {
        const have = c.eng?.[k] || 0, there = dest.eng?.[k] || 0;
        if(!have) continue;
        if((w.sea && !CITIES[t].w.length) || there >= 12) {
          body.append(el('small',{},w.n+' · '+(there>=12?'도착지 보관 한도':'물가 도시만 가능')));
        } else row(k,w.n,Math.min(have,12-there),1,'보유 '+have+' · 도착지 '+there);
      }
      body.append(el('small',{},'수량 버튼을 누르면 직접 조절할 수 있습니다.'));
      box.append(el('div',{class:'orderfoot'},summary,send));
    });
  }

  function policy(sel, label, policies, ranges, options) {
    return panel(label+' · '+sel.length+'개 도시', (body, finish, box) => {
      const changes = new Map();
      const save = UI.btn('일괄 적용',()=>finish(changes),'gold');
      save.disabled = true;
      function group(key, name, read, choices) {
        const current = new Set(sel.map(read));
        const line = el('div',{class:'policyrow'});
        const title = el('b',{},name);
        function paint() {
          const changed = changes.has(key);
          const value = changed ? changes.get(key) : [...current][0];
          title.textContent = name + (changed ? ' *' : current.size > 1 ? ' · 혼재' : '');
          line.replaceChildren(title);
          for(const [v,n] of choices) {
            const active = (changed || current.size === 1) && value === v;
            const b = UI.btn(n,()=>{
              if(active || (current.size===1 && current.has(v))) changes.delete(key);
              else changes.set(key,v);
              save.disabled = !changes.size;
              paint();
            },active?'gold':'');
            b.setAttribute('aria-pressed',active);
            line.append(b);
          }
        }
        paint(); body.append(line);
      }
      group('corps','군단',c=>c.corps||0,[0,1,2,3,4].map(n=>[n,n?n+'군단':'해제']));
      group('deleg','방침',c=>c.deleg,Object.entries(policies));
      group('range','출진',c=>c.dgx?.range||'free',Object.entries({free:'자유',...ranges}));
      for(const [k,n] of options) group(k,n,c=>!!c.dgx?.[k],[[true,'켬'],[false,'끔']]);
      box.append(el('div',{class:'orderfoot'},'별표 항목만 변경 · 다시 누르면 변경 취소',save));
    });
  }

  function military(cid, available, limit, gain) {
    const c = Game.C(cid);
    return panel(CITIES[cid].n+' 군사 · 행동 가능 '+available.length+'명 · 금 '+fmt(c.gold), (body,finish)=>{
      const actions = el('div',{class:'orderactions'});
      for(const [key,name] of Object.entries({war:'출진',move:'이동',trans:'수송',dist:'배분',drill:'진형 훈련',supply:'병기 보급'}))
        actions.append(UI.btn(name,()=>finish({key})));
      body.append(actions,el('div',{class:'orderinfo'},Object.entries(War.WPN).map(([k,w])=>w.n+' '+(c.eng?.[k]||0)).join('  ·  ')));
      const ready = available.filter(o=>o.sol>0 && o.tr<100);
      const multi = UI.btn('선택 훈련',()=>finish({key:'train'}));
      multi.disabled = !ready.length;
      const all = UI.btn('전원 훈련 '+ready.length+'명',()=>finish({key:'all',ready}));
      all.disabled = !ready.length;
      body.append(el('div',{class:'trooprow'},el('b',{},'부대별 명령 · 실행 시 행동 소모'),multi,all));
      for(const o of available) {
        const mx = limit(c,o);
        const draft = UI.btn(mx?'징병 '+fmt(mx):'징병 불가',()=>finish({key:'draft',o}));
        draft.disabled = !mx;
        const train = UI.btn(ready.includes(o)?'훈련 → '+gain(o):'훈련 불가',()=>finish({key:'train',o}));
        train.disabled = !ready.includes(o);
        body.append(el('div',{class:'trooprow'},el('span',{},el('b',{},o.n),' · '+fmt(o.sol)+' / '+fmt(Game.maxSol(o))+'명 · 훈련 '+o.tr),draft,train));
      }
    });
  }
  return {cargo, policy, military};
})();
