'use strict';
// ===== 커맨드 (원작 키보드 메뉴를 모두 터치로) =====
const Cmd = (() => {
  const G = () => Game.G, O = id => Game.O(id), C = id => Game.C(id), S = Game.S;
  const msg = (t, o) => UI.msg(t, o ? { o } : {});
  const ruler = f => O(Game.F(f).ruler);
  const avail = cid => Game.serving(cid).filter(o => !o.done);
  const adv = (cid, p) => { // 군사 조언
    const c = C(cid); const s = c.strat >= 0 ? O(c.strat) : null; if (!s) return null;
    const err = (100 - S(s, 'i')) / 250 * (1 - 0.06 * (s.rk || 0)); const q = clamp(p + (Math.random() * 2 - 1) * err, 0, 1);
    const pc = Math.round(q * 20) * 5; return { o: s, pc, t: (q > .75 ? '틀림없이 성공할 것입니다.' : q > .5 ? '아마 성공할 것입니다.' : q > .25 ? '성공은 장담할 수 없습니다.' : '성공할 가망은 거의 없습니다.') + ' (성공 가능성 약 ' + pc + '%)' };
  };
  async function advise(cid, p) { const a = adv(cid, p); if (a) await UI.msg(a.t, { o: a.o, auto: 2200 }); }
  async function pickOff(cid, title, opts = {}) {
    let list = (opts.fac ? Game.facOffs(C(cid).f).filter(o => o.st === 'serve') : opts.all ? Game.serving(cid) : avail(cid)).filter(opts.filter || (() => true));
    if (!list.length) { Audio8.sfx('err'); await msg(opts.none || '실행할 수 있는 무장이 없습니다.'); return null; }
    const cols = Game.offCols(opts.cols || ['n', 'role', 'w', 'i', 'c', 'sol', 'tr', 'loy']);
    if (opts.score) cols.splice(1, 0, { k: 'recommend', label: '예상 효과', v: opts.score, f: o => '+' + fmt(opts.score(o)) });
    const r = await UI.table(title, cols, list, { multi: opts.multi, max: opts.max, info: opts.info, search: list.length >= 7 ? o => o.n : false, searchPh: '무장 이름 검색', sortKey: opts.score ? 'recommend' : null, officerCards:true });
    return r ? (opts.multi ? r : r[0]) : null;
  }
  const done = o => { o.done = true; o.merit = (o.merit || 0) + 1; };
  const dimin = (cur, max) => Math.max(0.15, 1 - cur / max * 0.7);
  // 목적지 예상 날씨 열(51차): 이번 달 전투 날씨 확률과 가장 조심할 악천후의 효과 요약
  const wxCols = () => [{ k: 'wx', label: '예상 날씨', v: c => { const q = Battle.forecast(c.id); return q.list[0][1] + (q.top === '맑음' ? 0 : 0); }, f: c => Battle.forecast(c.id).text }, { k: 'wxf', label: '조심할 날씨', v: c => { const q = Battle.forecast(c.id); return q.bad ? q.bad.p : 0; }, f: c => { const b = Battle.forecast(c.id).bad; return b ? b.w + ' ' + b.p + '% — ' + b.fx : '악천후 적음'; } }];
  async function pickCity(title, ids, extra, wx) {
    if (!ids.length) return null;
    wx = wx === true || (wx === 'auto' && ids.length <= 10); // 53차: 'auto'는 후보가 10곳 이하일 때만 예상 날씨 열을 붙인다(표가 너무 넓어지지 않게)
    MapView.setHighlight(ids);
    const rows = ids.map(id => C(id));
    const r = await UI.table(title, [{ k: 'n', label: '도시', f: c => CITIES[c.id].n }, { k: 'f', label: '세력', f: c => Game.fname(c.f) }, { k: 'sol', label: '병사', v: c => Game.known(Game.viewF(),c.id)?Game.citySol(c.id):-1, f: c => Game.known(Game.viewF(),c.id)?fmt(Game.citySol(c.id)):Game.near(Game.viewF(),c.id)?Game.approxN(Math.round(Game.citySol(c.id)/5000)*5000):'?' }, { k: 'def', label: '방어', v: c => Game.known(Game.viewF(),c.id)?c.def:-1,f:c=>Game.known(Game.viewF(),c.id)?c.def:'?' }, ...(extra || []), ...(wx ? wxCols() : [])], rows, wx ? { width: 'min(100%,64em)', text: Game.G.month + '월 예상 날씨 — 도시 위도·계절 반영, 실제 전투에서는 이 확률로 정해집니다' } : { width: 'min(100%,40em)' });
    MapView.setHighlight([]);
    return r ? r[0].id : null;
  }
  // ===================== 군사 =====================
  const draftLimit = (c,o) => Math.floor(Math.min(Game.maxSol(o)-o.sol, c.pop/20, c.gold*10)/100)*100;
  const trained = o => Math.min(100,o.tr+Math.round(6+S(o,'l')/10+S(o,'w')/20));
  async function military(cid) {
    const plan = await Orders.military(cid,avail(cid),draftLimit,trained);
    if (!plan) return;
    const {key,o,ready} = plan;
    if (key === 'all') {
      if (await UI.confirm(ready.map(x=>x.n).join(' · ')+'\n'+ready.length+'명의 행동을 사용해 훈련합니까?')) return train(cid,ready);
      return;
    }
    if (key === 'draft') return draft(cid,o);
    if (key === 'train') return train(cid,o ? [o] : null);
    return ({war,move,trans,dist,drill,supply})[key](cid);
  }
  // 61차: 출진 직전 아군 대 적 전력 비교 (정보가 없는 적은 대략값)
  function cmpText(offs, t, f, jd) {
    const T = C(t), en = Game.serving(t).filter(o => o.f === T.f), kn = Game.known(f, t), sol = offs.reduce((a, o) => a + o.sol, 0), es = Game.citySol(t);
    const av = (L, k) => L.length ? Math.round(L.reduce((a, o) => a + S(o, k), 0) / L.length) : 0, mx = (L, k) => L.reduce((a, o) => Math.max(a, S(o, k)), 0), tn = v => Math.floor(v / 10) * 10 + '대';
    const ln = (k, nm) => nm + ' 평균 ' + av(offs, k) + ' (최고 ' + mx(offs, k) + ')  vs  ' + (kn ? '평균 ' + av(en, k) + ' (최고 ' + mx(en, k) + ')' : '약 ' + tn(av(en, k)) + ' (최고 ' + tn(mx(en, k)) + ' 안팎)');
    return CITIES[t].n + ' 공략 — 아군 ' + offs.length + '명  vs  적 ' + (kn ? en.length + '명' : '약 ' + (Math.max(1, Math.round(en.length / 3) * 3)) + '명') + '\n병력  ' + fmt(sol) + '  vs  ' + (kn ? fmt(es) : Game.approxN(Math.max(5000, Math.round(es / 5000) * 5000))) + (kn && es > 0 ? '  (아군/적 ×' + (sol / Math.max(1, es)).toFixed(1) + ')' : '') + '\n' + ln('w', '무력') + '\n' + ln('i', '지력') + (kn ? '\n도시 방어 ' + T.def : '\n(적정을 몰라 대략값입니다)') + (jd ? '\n\n군사 ' + jd.sv.n + '의 승산 평가 [' + jd.grade + ']\n' + (jd.known ? '' : '적정이 불분명하나, ') + jd.line : '') + '\n\n이대로 출진하시겠습니까?';
  }
  function marchPanel(cid,t,offs,jd){
    return new Promise(resolve=>{
      const c=C(cid), f=c.f, sol=offs.reduce((n,o)=>n+o.sol,0), daily=Math.max(1,Math.ceil(sol/1000*10));
      const naval=CITIES[cid].w.includes(t), E=War.eng(c), ks=naval?['mong','nusun']:['ram','cata','cbow'], wp={};
      let rice=Math.min(c.rice,daily*30),gold=0,lead=offs[0],closed=false;
      const order=()=>[lead,...offs.filter(o=>o!==lead)];
      const capacity=()=>Battle.weaponCandidates(order(),cid,naval).length;
      const total=()=>ks.reduce((a,k)=>a+(wp[k]||0),0);
      const body=el('div',{class:'marchpanel marchnew'}), summary=el('div',{class:'marchsummary'}), off=el('div',{class:'marchofficers'}), weapons=el('div',{class:'marchweapons'}), fields=el('div',{class:'marchfields'}), hint=el('div',{class:'marchhint'}), assignment=el('div',{class:'weaponassignment','aria-live':'polite'});
      const finish=v=>{if(closed)return;closed=true;h.close();resolve(v)};
      function update(){
        summary.replaceChildren(el('b',{},CITIES[cid].n+' → '+CITIES[t].n),el('span',{},'출진 '+fmt(sol)+'명 · 잔류 '+fmt(Math.max(0,Game.citySol(cid)-sol))+'명'),el('span',{},'군량 '+Math.floor(rice/daily)+'일분 · 잔여 '+fmt(c.rice-rice)+'섬 · 금 '+fmt(c.gold-gold)));
        hint.textContent=(rice<daily*30?'군량 30일 미만 · ':'')+(offs.length>=Game.serving(cid).length?'잔류 무장 없음 · ':'')+(jd?jd.sv.n+' ['+jd.grade+'] '+jd.line:'군사 없음 · 전력 비교 참고');
      }
      function normalize(){
        let cap=capacity();
        for(const k of ks){wp[k]=Math.max(0,Math.min(wp[k]||0,E[k],cap));cap-=wp[k];}
      }
      function drawOff(){
        off.replaceChildren(...offs.map(o=>{
          const b=UI.btn([UI.portraitImg(o),el('span',{},o.n),el('small',{},fmt(o.sol)+(o===lead?' · 총대장':''))],()=>{lead=o;normalize();drawOff();drawWeapons();},o===lead?'sel':'');
          b.setAttribute('aria-pressed',o===lead);return b;
        }));
      }
      function field(label,max,initial,step,set,presets=[]){
        const input=el('input',{type:'text',inputmode:'numeric',value:initial,'aria-label':label}),range=el('input',{type:'range',min:0,max,step:1,value:initial,'aria-label':label+' 슬라이더'});
        const apply=n=>{const parsed=Number(String(n).replace(/,/g,'')),v=clamp(Math.round(Number.isFinite(parsed)?parsed:0),0,max);input.value=v;range.value=v;set(v);update()};
        input.addEventListener('change',()=>apply(input.value));input.addEventListener('blur',()=>apply(input.value));range.addEventListener('input',()=>apply(+range.value===max?max:Math.round(+range.value/step)*step));
        return el('div',{class:'marchfield'},el('label',{},label+' / '+fmt(max),input),range,el('div',{class:'marchpresets'},...presets.map(([l,n])=>UI.btn(l,()=>apply(n)))));
      }
      fields.append(field('군량',c.rice,rice,100,v=>rice=v,[['10일',daily*10],['20일',daily*20],['30일',daily*30]]),field('금',c.gold,gold,10,v=>gold=v,[['0',0],['500',500],['최대',c.gold]]));
      function drawWeapons(){
        const cap=capacity(), assign=Battle.weaponAssignments(order(),cid,naval,'att',wp);
        weapons.replaceChildren();
        const auto=UI.btn('자동 편성',()=>{let room=cap;for(const k of ks){wp[k]=Math.min(E[k],room);room-=wp[k];}drawWeapons();},'gold');
        auto.disabled=!cap||!ks.some(k=>E[k]>0);
        const clear=UI.btn('해제',()=>{for(const k of ks)wp[k]=0;drawWeapons()});clear.disabled=!total();
        weapons.append(el('div',{class:'marchweaponhead'},el('b',{},(naval?'함선':'병기')+' '+total()+'/'+cap+'기'),auto,clear));
        for(const k of ks.filter(k=>E[k]>0)){
          const n=wp[k]||0,minus=UI.btn('−',()=>{wp[k]=n-1;drawWeapons()}),plus=UI.btn('+',()=>{wp[k]=n+1;drawWeapons()});
          minus.disabled=!n;plus.disabled=n>=E[k]||total()>=cap;
          minus.setAttribute('aria-label',War.WPN[k].n+' 감소');plus.setAttribute('aria-label',War.WPN[k].n+' 증가');
          weapons.append(el('div',{class:'marchweapon'},el('img',{src:UXArt.url('unit-'+k+'-0'),alt:''}),el('div',{},el('b',{},War.WPN[k].n+' '+n+'/'+E[k]),el('small',{},War.WPN[k].d)),minus,plus));
        }
        assignment.replaceChildren(el('small',{},cap?'보병 무장에게 자동 배정 · 총대장 제외':'운용 가능한 보병 무장 없음'));
        for(const [o,k] of assign)assignment.append(el('span',{},o.n+' · '+War.WPN[k].n));
      }
      const enemy=Game.known(f,t)?Game.serving(t).filter(o=>o.f===C(t).f):null;
      const ratio=enemy?War.power(offs)/Math.max(1,War.power(enemy,1.15+C(t).def/1500)+500):null;
      const strength=el('div',{class:'marchstrength'},ratio===null?'기초 전력비 · 적 정보 부족':'기초 전력비 '+ratio.toFixed(2)+'배',el('small',{},'훈련 · 능력 · 무장도 · 도시 방어 반영 / 병기·전술 제외'));
      const left=el('div',{class:'marchcolumn content'},el('b',{},'총대장 선택'),off,fields,strength,el('div',{class:'marchcompare'},cmpText(offs,t,f,null).replace(/\n\n이대로 출진하시겠습니까\?$/,'')));
      const right=el('div',{class:'marchcolumn content'},weapons,assignment);
      body.append(summary,el('div',{class:'marchcolumns'},left,right),hint);
      const h=UI.custom(body,{title:naval?'수상전 출진 준비':'공성전 출진 준비',cls:'marchdialog',style:{width:'min(100%,58em)'}});h.cancel=()=>finish(null);
      h.box.append(el('div',{class:'mbtns'},UI.btn('취소',()=>finish(null),'red'),UI.btn('출진',()=>finish({rice,gold,lead,wp:{...wp}}),'gold')));
      drawOff();drawWeapons();update();
    });
  }
  async function war(cid, pre) { // pre = 목표 도시(미리보기 카드의 「출진 대상으로」): 목표 선택 표를 건너뛴다
    const c = C(cid), f = c.f;
    const tg = CITIES[cid].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f));
    if (!tg.length) { await msg(CITIES[cid].adj.some(j => C(j).f < 0) ? '인접한 적 도시가 없습니다. 빈 도시는 [이동]으로 점령할 수 있습니다.' : '공격할 수 있는 인접 도시가 없습니다.'); return; }
    const t = pre != null && tg.includes(pre) ? pre : await pickCity('출진할 목표 도시', tg, null, true); if (t === null) return;
    const offs = await pickOff(cid, '출진 무장 선택 (최대 10명, 첫 번째가 총대장)', { multi: true, max: 10, filter: o => o.sol > 0, none: '병사를 거느린 무장이 없습니다.', info: s => '병력 ' + fmt(s.reduce((a, o) => a + o.sol, 0)) + (War.jointPairs(s).length ? ' · 의형제 합동 출진 ' + War.jointPairs(s).slice(0, 2).map(p => p[0].n + '·' + p[1].n).join(', ') + ' (공격 +4%, 수비 +3%)' : '') });
    if (!offs) return;
    const sol = offs.reduce((a,o)=>a+o.sol,0);
    let jd = null; // 62차: 군사의 승산 평가(등급·문장)를 출진 전 전력 비교에서도 다시 보여 준다 (같은 판단 결과를 재사용)
    { // 군사의 승산 판단 (군사의 지력이 낮을수록 오차가 크다)
      const sv = c.strat >= 0 ? O(c.strat) : null, T = C(t);
      if (sv) {
        const known = Game.known(f, t), dp = War.power(Game.serving(t).filter(o => o.f === T.f), 1.15 + T.def / 1500) + 500;
        const err = (100 - S(sv, 'i')) / 200, ratio = (War.power(offs) / dp) * (1 + (Math.random() * 2 - 1) * err) * (known ? 1 : 0.9);
        const line = ratio > 1.8 ? '압도적으로 우세합니다. 어렵지 않게 이길 것입니다.' : ratio > 1.15 ? '승산이 있습니다. 다만 방심은 금물입니다.' : ratio > 0.8 ? '접전이 되겠습니다. 병력을 더 모으는 편이 안전합니다.' : '적의 방비가 만만치 않습니다. 지금 출진하면 패할 공산이 큽니다.';
        jd = { sv, grade: ratio > 1.8 ? 'S 압도' : ratio > 1.15 ? 'A 유리' : ratio > 0.8 ? 'B 접전' : 'C 불리', line, known };
        // 군사 평가를 통합 준비창에서 표시한다.
      }
    }
    const prep=await marchPanel(cid,t,offs,jd);if(!prep)return;
    const {rice,gold,lead,wp}=prep,order=[lead,...offs.filter(o=>o!==lead)];
    const risks=[];
    if(order.length>=Game.serving(cid).length)risks.push('잔류 무장이 없어 패배하면 도시를 잃을 수 있습니다.');
    if(rice<Math.ceil(sol/1000*10)*30)risks.push('군량이 30일분에 미치지 못합니다.');
    if(risks.length&&!await UI.confirm(risks.join('\n')+'\n출진합니까?',{title:'출진 위험 확인',yes:'출진',no:'취소'}))return;
    if(c.f!==f||C(t).f<0||C(t).f===f||Game.isAlly(f,C(t).f)||Object.entries(wp).some(([k,n])=>n>War.eng(c)[k])||Object.values(wp).reduce((a,n)=>a+n,0)>Battle.weaponCandidates(order,cid,CITIES[cid].w.includes(t)).length||c.rice<rice||c.gold<gold||order.some(o=>o.done||o.city!==cid||o.f!==f||o.sol<=0)){UI.toast('출진 조건이 변경되었습니다');return;}
    c.rice -= rice; c.gold -= gold; order.forEach(done);
    Audio8.sfx('march'); await UI.msg(lead.n + ' 등 ' + offs.length + '명이 ' + CITIES[t].n + '을(를) 향해 출진합니다!', { img: 'march', auto: 1400 }); await MapView.fly(cid, t, 'army', Game.factionColor(f));
    await War.attack(f, cid, t, order, rice, gold, wp);
  }
  async function move(cid) {
    const c = C(cid), f = c.f;
    const tg = CITIES[cid].adj.filter(j => C(j).f === f || C(j).f < 0);
    if (!tg.length) { await msg('이동할 수 있는 인접 도시(아군 또는 빈 도시)가 없습니다.'); return; }
    const t = await pickCity('이동할 도시 (빈 도시는 점령)', tg, null, true); if (t === null) return;
    const offs = await pickOff(cid, '이동할 무장', { multi: true, max: 10 }); if (!offs) return;
    const all = Game.serving(cid);
    if (offs.length >= all.length) { if (!await UI.confirm(CITIES[cid].n + '을(를) 비우고 모두 이동합니까? (도시는 무주지가 됩니다)')) return; }
    const plan = await Orders.cargo(cid,t,offs);
    if (!plan) return;
    const {gold,rice} = plan;
    const T = C(t);
    if (T.f < 0) { T.f = f; T.gov = -1; T.strat = -1; MapView.invalidate(); }
    for (const o of offs) { o.city = t; done(o); }
    c.gold -= gold; c.rice -= rice; T.gold += gold; T.rice += rice;
    if (c.gov >= 0 && O(c.gov).city !== cid) c.gov = -1;
    Game.fixGov(cid); Game.fixGov(t);
    if (offs.some(o => o.role === 'r')) { T.gov = Game.F(f).ruler; }
    Audio8.sfx('march'); await MapView.fly(cid, t, 'army', Game.factionColor(C(t).f >= 0 ? C(t).f : f)); await msg(offs.map(o => o.n).join(', ') + ' 이(가) ' + CITIES[t].n + '(으)로 이동했습니다.');
    if (C(cid).f !== f) Main.endTurn();
  }
  async function draft(cid, selected) {
    const c = C(cid);
    const o = selected || await pickOff(cid, '징병할 무장', { filter: o => o.sol < Game.maxSol(o) }); if (!o) return;
    const mx = draftLimit(c,o);
    if (mx < 100) { await msg('징병할 수 없습니다. (금 또는 인구 부족)'); return; }
    const n = await UI.number(o.n + ' 부대 징병', { min: 100, max: mx, value: Math.min(mx, 2000), step: 100, unit: '명', text: '병사 10명당 금 1. 최대 병력 ' + fmt(Game.maxSol(o)), extra: v => '비용 금 ' + fmt(Math.ceil(v / 10)) + ' / 민충 -' + Math.min(c.loy, Math.ceil(v / (c.pop-v) * 300)) });
    if (n === null) return;
    c.gold -= Math.ceil(n / 10); c.pop -= n; c.loy = Math.max(0, c.loy - Math.ceil(n / c.pop * 300));
    o.tr = Math.round((o.tr * o.sol + 30 * n) / (o.sol + n)); o.sol += n; done(o);
    Audio8.sfx('coin'); await msg(o.n + ' 부대에 병사 ' + fmt(n) + '명을 징병했습니다.', o);
  }
  async function train(cid, selected) {
    const offs = selected || await pickOff(cid, '훈련할 무장 (복수 선택)', { multi: true, filter: o => o.sol > 0 && o.tr < 100, none: '훈련할 부대가 없습니다.' }); if (!offs) return;
    const res = [];
    for (const o of offs) { o.tr = trained(o); done(o); res.push(o.n + ' 훈련 ' + o.tr); }
    Audio8.sfx('ok'); await msg('훈련 완료\n' + res.join('\n'));
  }
  // 병기 보급: 인접한 아군 도시들에서 한 종류의 병기를 이 도시(전선·출진 도시)로 모아 온다 (기당 금 20, 보관 한도 12기, 인접 도시 간이라 파손 없음)
  async function supply(cid, o0) {
    const c = C(cid), E = War.eng(c), W = War.WPN, srcs = CITIES[cid].adj.map(j => C(j)).filter(x => x.f === c.f);
    if (!srcs.length) { await msg('인접한 아군 도시가 없어 병기를 모아 올 수 없습니다. (멀리 있는 병기는 군사 → 수송으로 옮깁니다)'); return; }
    const have = k => srcs.reduce((s, x) => s + War.eng(x)[k], 0);
    const items = Object.keys(W).map(k => ({ label: W[k].n + '  (여기 ' + E[k] + '기)', sub: '인접 아군 도시 ' + have(k) + '기 · 기당 수송비 금 20' + (W[k].sea && !CITIES[cid].w.length ? ' · 물가 도시만' : E[k] >= 12 ? ' · 보관 한도' : ''), value: k, disabled: have(k) < 1 || E[k] >= 12 || (!!W[k].sea && !CITIES[cid].w.length) }));
    if (!items.some(i => !i.disabled)) { await msg('인접 아군 도시에 옮겨 올 병기가 없거나 이 도시의 보관 한도(종류별 12기)가 찼습니다.\n(병기는 내정 → 병기 제작으로 만들고, 먼 도시의 병기는 군사 → 수송으로 보냅니다)'); return; }
    const k = await UI.menu('병기 보급 → ' + CITIES[cid].n + ' (인접 아군 도시에서 모아 옵니다)', items, { cols: 1 }); if (!k) return;
    const mx = Math.min(have(k), 12 - E[k], Math.floor(c.gold / 20));
    if (mx < 1) { await msg('수송비(기당 금 20)가 부족합니다.'); return; }
    const o = o0 || await pickOff(cid, '보급 책임자'); if (!o) return;
    const n = await UI.number(W[k].n + ' 보급 수량 (기당 금 20)', { min: 0, max: mx, value: mx, step: 1 }); if (!n) return;
    let need = n; const got = [];
    for (const s of srcs.sort((a, b) => War.eng(b)[k] - War.eng(a)[k])) { const t = Math.min(need, War.eng(s)[k]); if (t > 0) { War.eng(s)[k] -= t; need -= t; got.push(CITIES[s.id].n + ' ' + t + '기'); } if (!need) break; }
    E[k] += n; c.gold -= n * 20; done(o); Audio8.sfx('march');
    await msg(W[k].n + ' ' + n + '기를 ' + CITIES[cid].n + '(으)로 모았습니다.\n(' + got.join(', ') + ' · 금 ' + n * 20 + ')', o);
    if (Object.keys(W).some(x => have(x) >= 1 && E[x] < 12 && !(W[x].sea && !CITIES[cid].w.length)) && c.gold >= 20 && await UI.confirm('다른 병기도 이어서 모으겠습니까? (같은 책임자)', { yes: '이어서', no: '그만' })) return supply(cid, o);
  }
  // 진형 훈련: 금 150으로 진형 숙련도를 올린다 (지휘 무장의 통솔·지력, 진형에 맞는 특기가 있으면 더 오른다). 숙련도가 높을수록 진형 효과가 커진다
  async function drill(cid) {
    const c = C(cid), f = c.f, FM = Battle.FORMS, fn = x => (x.endsWith('진') ? x : x + '진');
    const k = await UI.menu('진형 훈련 (금 150) · 숙련도가 높을수록 진형 효과가 커집니다', ['어린', '방진', '학익'].map(k => ({ label: fn(k), sub: '숙련 ' + War.drillOf(f, k) + ' / 100 · ' + FM[k].d, value: k })), { cols: 1 }); if (!k) return;
    if (War.drillOf(f, k) >= 100) { await msg(fn(k) + '은 이미 숙련도가 최고입니다.'); return; }
    if (c.gold < 150) { await msg('훈련 비용(금 150)이 부족합니다.'); return; }
    const o = await pickOff(cid, fn(k) + ' 훈련을 지휘할 무장', { cols: ['n', 'l', 'i', 'w', 'sk'] }); if (!o) return;
    const bon = { 어린: ['기마', '무쌍'], 방진: ['철벽'], 학익: ['궁병'] }[k].some(s => Game.hasSk(o, s)) ? 3 : 0;
    const gain = Math.round(4 + S(o, 'l') / 25 + S(o, 'i') / 30 + bon);
    c.gold -= 150; const g = War.drillAdd(f, k, gain); if (o.sol > 0) o.tr = Math.min(100, o.tr + 3); done(o);
    Audio8.sfx('ok'); await msg(o.n + '의 지휘로 ' + fn(k) + ' 훈련을 마쳤습니다.\n숙련도 +' + g + ' → ' + War.drillOf(f, k) + ' / 100' + (bon ? '\n(진형에 맞는 특기로 훈련이 더 잘 되었습니다)' : ''), o);
  }
  async function dist(cid) {
    const all = Game.serving(cid); if (all.length < 2) { await msg('무장이 2명 이상 있어야 합니다.'); return; }
    const a = await UI.table('병사를 줄 무장', Game.offCols(['n', 'sol', 'tr']), all.filter(o => o.sol > 0)); if (!a) return;
    const b = await UI.table('병사를 받을 무장', Game.offCols(['n', 'sol', 'tr']), all.filter(o => o !== a[0])); if (!b) return;
    const A = a[0], B = b[0]; const mx = Math.min(A.sol, Game.maxSol(B) - B.sol);
    if (mx <= 0) { await msg(B.n + '의 부대는 더 받을 수 없습니다.'); return; }
    const n = await UI.number(A.n + ' → ' + B.n, { min: 0, max: mx, value: Math.min(mx, Math.round(A.sol / 2)), step: 100, unit: '명' }); if (!n) return;
    B.tr = Math.round((B.tr * B.sol + A.tr * n) / (B.sol + n)); A.sol -= n; B.sol += n;
    Audio8.sfx('ok'); UI.toast('배분 완료');
  }
  async function trans(cid, pre) { // pre = { to, rice }: 보고 바로가기에서 받는 도시와 쌀 권장량을 미리 정해 주는 인자 (그 밖의 흐름은 그대로)
    const c = C(cid), f = c.f;
    const own = Game.facCities(f).filter(x => x.id !== cid).map(x => x.id);
    if (!own.length) { await msg('수송할 아군 도시가 없습니다.'); return; }
    const t = pre && pre.to != null && own.includes(pre.to) ? pre.to : await pickCity('수송할 도시', own, null, 'auto'); if (t === null) return;
    const o = pre && pre.auto ? (avail(cid).filter(x => x.role !== 'r')[0] || avail(cid)[0]) : await pickOff(cid, '수송 책임자' + (pre ? ' (' + CITIES[cid].n + ' → ' + CITIES[t].n + ')' : '')); if (!o) return false;
    const plan = pre?.auto ? {gold:0,rice:Math.min(c.rice,pre.rice),mv:{}} : await Orders.cargo(cid,t,null,pre);
    if (!plan) return;
    const {gold,rice,mv} = plan;
    const dist = CITIES[cid].adj.includes(t) ? 0 : 0.05;
    const E = War.eng(c), ET = War.eng(C(t)), lostW = {};
    for (const k in mv) { let ok = mv[k]; if (dist) { ok = 0; for (let i = 0; i < mv[k]; i++) if (!chance(0.1)) ok++; } lostW[k] = mv[k] - ok; E[k] -= mv[k]; ET[k] = Math.min(12, ET[k] + ok); }
    c.gold -= gold; c.rice -= rice; C(t).gold += Math.floor(gold * (1 - dist)); C(t).rice += Math.floor(rice * (1 - dist)); done(o);
    if (pre && pre.auto) { Audio8.sfx('coin'); return true; }
    Audio8.sfx('march'); await MapView.fly(cid, t, 'cart', '#fff', 1100);
    Audio8.sfx('coin'); await msg(CITIES[t].n + ' 도착 · 금 ' + fmt(Math.floor(gold*(1-dist))) + ', 쌀 ' + fmt(Math.floor(rice*(1-dist))) + (Object.keys(mv).length ? '\n병기: ' + Object.keys(mv).map(k => War.WPN[k].n + ' ' + (mv[k] - lostW[k]) + '기').join(', ') + (Object.values(lostW).some(v => v) ? ' (파손 ' + Object.values(lostW).reduce((a, b) => a + b, 0) + '기)' : '') : '') + (dist ? '\n(먼 길이라 일부 손실이 있었습니다)' : ''), o);
  }
  // 일괄 수송(45차): 부족한 직할 도시마다 쌀이 남는 인접 도시를 골라 계획을 세우고, 요약을 보여 준 뒤 기존 수송 명령(trans, auto 인자)으로 하나씩 실행한다
  function shipPlan(f, mode) {
    const foe = c => CITIES[c.id].adj.some(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f)), tg = c => Math.round(Game.citySol(c.id) / 50 * (foe(c) ? 14 : 8) + (foe(c) ? 2500 : 1000));
    const mine = Game.facCities(f), rem = new Map(mine.map(c => [c.id, Math.max(0, c.rice - tg(c) * 1.1)])), slots = new Map(mine.map(c => [c.id, avail(c.id).length]));
    const need = mine.filter(c => !c.deleg).map(c => ({ c, n: tg(c) - c.rice, ratio: (tg(c) - c.rice) / tg(c), front: foe(c) })).filter(x => x.n >= 500).sort(mode === 'front' ? (a, b) => (b.front - a.front) || (b.ratio - a.ratio) || (b.n - a.n) : mode === 'ratio' ? (a, b) => (b.ratio - a.ratio) || (b.n - a.n) : (a, b) => b.n - a.n), plan = [];
    for (const { c: T, n, ratio, front } of need) { let left = n; for (let k = 0; k < 2 && left >= 500; k++) { const R = CITIES[T.id].adj.map(j => C(j)).filter(r => r.f === f && rem.get(r.id) >= 500 && slots.get(r.id) > 0).sort((a, b) => rem.get(b.id) - rem.get(a.id))[0]; if (!R) break; const amt = Math.floor(Math.min(rem.get(R.id), left) / 100) * 100; if (amt < 500) break; plan.push({ from: R.id, to: T.id, rice: amt, need: n, ratio, front }); rem.set(R.id, rem.get(R.id) - amt); slots.set(R.id, slots.get(R.id) - 1); left -= amt; } }
    return { plan, need };
  }
  async function bulkShip(f) {
    if (!Main.turnActive) { UI.toast('지금은 명령할 수 없습니다 — 내 차례에 열어 주십시오'); return; }
    const n0 = shipPlan(f).need; if (!n0.length) { await msg('군량이 모자란 직할 도시가 없습니다.'); return; }
    const nf = n0.filter(x => x.front).length, PRI = { front: '전선 도시 우선', ratio: '부족률 우선', amt: '부족량 우선' };
    const mode = await UI.menu('일괄 수송 — 우선순위 (부족 도시 ' + n0.length + '곳)', [{ label: PRI.front, value: 'front', sub: '적과 맞닿은 도시 ' + nf + '곳을 먼저 채움 (그 안에서는 부족률 순)' }, { label: PRI.ratio, value: 'ratio', sub: '필요량 대비 쌀이 가장 비는 도시부터' }, { label: PRI.amt, value: 'amt', sub: '모자란 쌀이 가장 많은 도시부터 (기본)' }], { cols: 1, cancelLabel: '취소' });
    if (!mode) return; Main.settings.bulkpri = mode;
    const { plan, need } = shipPlan(f, mode);
    if (!plan.length) { await msg('군량이 모자란 직할 도시가 ' + need.length + '곳 있지만, 쌀이 남고 행동할 무장이 있는 인접 도시가 없어 보낼 수 없습니다.\n(군단 지시의 보급선이나 개별 수송을 쓰십시오)'); return; }
    const tot = plan.reduce((a, p) => a + p.rice, 0), left = need.filter(x => !plan.some(p => p.to === x.c.id)).length;
    plan.forEach((p, i) => { p.i = i + 1; }); await UI.table('일괄 수송 요약 — ' + PRI[mode] + ' · ' + plan.length + '건 · 쌀 ' + fmt(tot), [{ k: 'i', label: '순서' }, { k: 't', label: '받는 도시', f: p => CITIES[p.to].n + (p.front ? ' (전선)' : '') }, { k: 'r', label: '보내는 도시', f: p => CITIES[p.from].n }, { k: 'rice', label: '쌀', v: p => p.rice, f: p => fmt(p.rice) }, { k: 'ratio', label: '부족률', v: p => p.ratio, f: p => Math.round(p.ratio * 100) + '%' }], plan, { view: () => { }, okLabel: '다음', text: '보낼 곳마다 인접 도시의 무장 한 명이 수송합니다 (손실 없음). 위에서부터 차례로 실행합니다.' + (left ? ' 보낼 도시가 없는 부족 도시 ' + left + '곳은 제외됩니다.' : ''), height: '40vh' });
    if (!await UI.confirm('위 ' + plan.length + '건(쌀 ' + fmt(tot) + ')을 한꺼번에 수송합니까?\n(수송 책임자의 행동을 한 번씩 씁니다)', { yes: '실행', no: '취소' })) return;
    let ok = 0, sent = 0; for (const p of plan) { const T = C(p.to), r0 = T.rice; if (await trans(p.from, { to: p.to, rice: p.rice, auto: true })) { ok++; sent += T.rice - r0; } }
    Audio8.sfx('ok'); await msg('일괄 수송 완료 — ' + ok + '건 · 쌀 ' + fmt(sent) + '이 도착했습니다.' + (ok < plan.length ? '\n(무장이 없어 ' + (plan.length - ok) + '건은 보내지 못했습니다)' : ''));
    if (G0() >= 0) Main.refresh(G0());
  }
  const G0 = () => Game.G.humans.length ? (Game.G.cur >= 0 ? Game.G.cur : Game.facCities(Game.G.humans[0])[0].id) : -1;
  // 무장 비교표(45차): 내 세력 무장을 능력·등급·전적·성장으로 정렬해 본다
  // 무장 비교표(45차) + 세력 탭·첩보 제한(46차): 타국 무장은 첩보(밀정·동맹)로 알게 된 도시의 무장만 능력·전적을 보여 주고, 그 밖은 ?로 가린다
  async function offCompare(f) {
    const kn = o => o.f === f || Game.known(f, o.city), gr = o => Game.officerGrade(o), bt = o => { if (!kn(o)) return -2; const r = o.rec || {}, n = (r.bw || 0) + (r.bl || 0); return n ? Math.round((r.bw || 0) * 100 / n) : -1; };
    const st = k => o => kn(o) ? S(o, k) : -1, sf = k => o => kn(o) ? S(o, k) : '?';
    const cols = [{ k: 'n', label: '이름', f: o => o.n + (o.role === 'r' ? '★' : '') }, { k: 'ct', label: '소재', v: o => o.city, f: o => o.city >= 0 ? CITIES[o.city].n : '-' }, { k: 'g', label: '등급', v: o => kn(o) ? gr(o).sum : -1, f: o => kn(o) ? gr(o).g + ' (' + gr(o).sum + ')' : '?' }, { k: 'w', label: '무력', v: st('w'), f: sf('w') }, { k: 'i', label: '지력', v: st('i'), f: sf('i') }, { k: 'c', label: '매력', v: st('c'), f: sf('c') }, { k: 'l', label: '육전', v: st('l'), f: sf('l') },
      { k: 'bt', label: '전투', v: bt, f: o => { if (!kn(o)) return '?'; const r = o.rec || {}; return (r.bw || r.bl) ? (r.bw || 0) + '승' + (r.bl || 0) + '패' : '-'; } }, { k: 'dl', label: '일기토', v: o => { if (!kn(o)) return -99; const r = o.rec || {}; return (r.dw || 0) * 10 - (r.dl || 0); }, f: o => { if (!kn(o)) return '?'; const r = o.rec || {}; return (r.dw || r.dl || r.dd) ? (r.dw || 0) + '-' + (r.dl || 0) + (r.dd ? '-' + r.dd : '') : '-'; } }, { k: 'gw', label: '성장', v: o => { if (!kn(o)) return -100; const g = Game.officerGrowth(o); return g === null ? -99 : g; }, f: o => { if (!kn(o)) return '?'; const g = Game.officerGrowth(o); return g === null ? '-' : (g > 0 ? '+' : '') + g; } }];
    const FL = [{ label: '전체', fn: () => true }, { label: 'S·A급', fn: o => kn(o) && gr(o).sum >= 300 }, { label: '성장 중', fn: o => kn(o) && (Game.officerGrowth(o) || 0) > 0 }, { label: '전적 있음', fn: o => kn(o) && (bt(o) >= 0 || ((o.rec || {}).dw || 0) + ((o.rec || {}).dl || 0) > 0) }, { label: '첩보 파악', fn: o => o.f !== f && kn(o) }];
    const all = Game.G.offs.filter(o => o.st === 'serve' && o.f >= 0), fs = [...new Set(all.map(o => o.f))].filter(x => x !== f).sort((a, b) => Game.facCities(b).length - Game.facCities(a).length || a - b);
    const tabs = [f, ...fs].map(x => { const rs = all.filter(o => o.f === x); return { label: (x === f ? '우리 ' : Game.fname(x).replace(/군$/, '') + ' ') + rs.length, rows: rs, note: () => x === f ? '우리 세력 무장 ' + rs.length + '명' : Game.fname(x) + ' — 능력이 파악된 무장 ' + rs.filter(kn).length + '/' + rs.length + '명 (밀정을 심은 도시·동맹국만 보임, 나머지는 ?)' }; });
    await UI.table('무장 비교표 (세력 탭 · 머리글 탭: 정렬 · 행 탭: 상세)', cols, [], { tabs, view: o => { offDetail(o, { mask: !kn(o) }); }, okLabel: '닫기', width: 'min(100%,60em)', filters: FL, search: true, searchPh: '이름 검색', height: '50vh' });
  }
  // ===================== 내정 =====================
  const _wic = {};
  function wpIcon(k) { // 병기 12x12 도트 아이콘 (원작)
    if (_wic[k]) return _wic[k];
    const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12; const g = cv.getContext('2d'); const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (k === 'cata') { R('#7c5028', 1, 9, 10, 2); R('#302010', 2, 10, 2, 2); R('#302010', 8, 10, 2, 2); R('#5c3818', 5, 4, 2, 5); R('#a07040', 2, 3, 7, 1); R('#a07040', 2, 2, 1, 1); R('#9c9ca4', 0, 0, 3, 3); R('#8c6030', 9, 3, 2, 1); R('#c8c8d0', 10, 4, 1, 3); }
    else if (k === 'cbow') { R('#7c5028', 1, 9, 10, 2); R('#302010', 2, 10, 2, 2); R('#302010', 8, 10, 2, 2); R('#5c3818', 3, 6, 6, 2); R('#a07040', 8, 1, 1, 8); R('#e8e0c8', 9, 2, 1, 6); R('#c8c8d0', 0, 6, 8, 1); R('#e0c040', 0, 5, 1, 3); }
    else if (k === 'mong') { R('#5c3818', 0, 8, 12, 3); R('#302010', 1, 11, 10, 1); R('#6c5a40', 2, 3, 8, 5); R('#8c7a58', 2, 3, 8, 1); R('#4c3c28', 4, 4, 1, 3); R('#4c3c28', 7, 4, 1, 3); R('#c8c8d0', 0, 6, 3, 2); }
    else if (k === 'nusun') { R('#6c4020', 0, 9, 12, 2); R('#302010', 1, 11, 10, 1); R('#8c5c2c', 2, 5, 8, 4); R('#c8a060', 2, 5, 8, 1); R('#5c3818', 3, 1, 6, 1); R('#5c3818', 3, 2, 1, 3); R('#5c3818', 8, 2, 1, 3); R('#b04030', 4, 2, 4, 2); R('#3c2818', 10, 0, 1, 8); R('#b04030', 10, 0, 2, 2); }
    else { R('#8c6030', 1, 2, 10, 2); R('#5c3818', 2, 4, 1, 5); R('#5c3818', 9, 4, 1, 5); R('#7c5028', 1, 5, 8, 3); R('#c8c8d0', 9, 5, 3, 3); R('#a07040', 1, 5, 8, 1); R('#302010', 2, 9, 3, 3); R('#302010', 7, 9, 3, 3); }
    return _wic[k] = cv.toDataURL();
  }
  async function engMake(cid) {
    const c = C(cid), E = War.eng(c), W = War.WPN, sea = CITIES[cid].w.length > 0, lv = c.engLv || 0;
    const items = Object.keys(W).map(k => ({ label: el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '.4em' } }, el('img', { class: 'bico px', src: wpIcon(k), alt: '' }), W[k].n + '  ' + E[k] + '기'), sub: (W[k].sea && !sea ? '물가 도시에서만 제작 · ' : '') + '금 ' + W[k].cost + '/기 · ' + W[k].d, value: k, disabled: !!W[k].sea && !sea }));
    items.push({ label: '병기 개량', value: 'upg', sub: lv >= 3 ? '최고 단계 (Lv 3)' : '발명 특기 무장 · Lv ' + lv + ' → ' + (lv + 1) + ' · 금 ' + 600 * (lv + 1), disabled: lv >= 3 });
    const t = await UI.menu('병기 (보유: 투석기 ' + E.cata + ' · 연노 ' + E.cbow + ' · 충차 ' + E.ram + ' · 몽충 ' + E.mong + ' · 누선 ' + E.nusun + ' / 기술 Lv ' + lv + ')', items, { cols: 2 });
    if (!t) return;
    if (t === 'upg') {
      const cost = 600 * (lv + 1);
      const o = await pickOff(cid, '병기 개량 담당 (발명 특기 무장)', { cols: ['n', 'i', 'w', 'sk'], filter: x => Game.hasSk(x, '발명'), none: '이 도시에 행동 가능한 발명 특기 무장이 없습니다. (수련으로 발명을 익히거나 다른 도시에서 불러 오십시오)' }); if (!o) return;
      if (c.gold < cost) { await msg('금이 부족합니다. (필요 ' + cost + ')'); return; }
      if (!await UI.confirm('병기 기술을 Lv ' + (lv + 1) + '로 개량합니까? (금 ' + cost + ')\n효과: 병기 공격 +8%, 병기 방어 +6%, 성문 피해 +12% (단계마다)')) return;
      c.gold -= cost; c.engLv = lv + 1; done(o); Audio8.play('event');
      await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 설계를 고쳐 ' + CITIES[cid].n + '의 병기 기술이 Lv ' + c.engLv + '이(가) 되었습니다!', { o }); return;
    }
    if (E[t] >= 12) { await msg('이 도시에는 ' + W[t].n + '을(를) 12기까지만 보관할 수 있습니다.'); return; }
    const o = await pickOff(cid, W[t].n + ' 제작 담당 무장', { cols: ['n', 'i', 'w', 'sk'] }); if (!o) return;
    const inv = Game.hasSk(o, '발명'), unit = Math.round(W[t].cost * (inv ? 0.7 : 1)), mx = Math.min(12 - E[t], 6, Math.floor(c.gold / unit));
    if (mx < 1) { await msg('금이 부족합니다. (1기 ' + unit + ')'); return; }
    const n = await UI.number(W[t].n + ' 제작', { min: 1, max: mx, value: 1, step: 1, extra: x => '금 ' + fmt(x * unit) + (inv ? ' · 발명 특기: 비용 -30%' + (x >= 3 ? ', 1기 덤' : ' (3기 이상이면 1기 덤)') : '') }); if (!n) return;
    const got = Math.min(12 - E[t], n + (inv && n >= 3 ? 1 : 0)); c.gold -= n * unit; E[t] += got; done(o); Audio8.sfx('coin');
    await msg(W[t].n + ' ' + got + '기를 완성했습니다. (보유 ' + E[t] + '기)', o);
  }
  const DOM_LABEL={land:'개간',flood:'치수',comm:'상업 투자',give:'시혜',def:'축성',tax:'세율',eng:'병기 제작'};
  function domesticPanel(cid,initial){
    return new Promise(resolve=>{
      const c=C(cid),fid=c.f;let k=initial||'land',amt=0,chosen=null,closed=false;const body=el('div',{class:'dompanel content'}),menu=el('div',{class:'domtabs'}),status=el('div',{class:'domstatus'}),inputs=el('div',{class:'dominputs'}),off=el('div',{class:'domofficers'}),hint=el('div',{class:'domhint'}),foot=el('div',{class:'domfoot'});let input,slider,exec;
      const res=()=>k==='give'?c.rice:c.gold,raw=o=>preview(k,c,o,amt),gain=o=>DomesticPlan.effect(k,c,raw(o)),list=()=>DomesticPlan.rank(avail(cid),gain);
      const finish=v=>{if(closed)return;closed=true;h.close();resolve(v)};
      function drawStatus(){const a=DomesticPlan.key(k);status.replaceChildren(el('b',{},DOM_LABEL[k]+' · '+CITIES[cid].n),el('span',{},'현재 '+c[a]+' / '+DomesticPlan.cap(k)+' · '+(k==='give'?'쌀 ':'금 ')+fmt(res())+' · 미행동 '+avail(cid).length+'명'));hint.textContent=chosen?chosen.n+' · 예상 +'+gain(chosen)+' ('+c[a]+' → '+(c[a]+gain(chosen))+') · 남는 '+(k==='give'?'쌀 ':'금 ')+fmt(res()-amt):'행동할 무장이 없습니다.';exec.disabled=!DomesticPlan.valid(k,c,chosen,amt,cid,fid,Game.G.cur===cid&&Main.turnActive)||!chosen||gain(chosen)<=0;}
      function drawOff(){const ranked=list();if(!ranked.includes(chosen))chosen=ranked[0]||null;off.replaceChildren(...ranked.map((o,i)=>UI.btn([UI.portraitImg(o),el('div',{},el('b',{},o.n+(i===0?' · 추천':'')),el('small',{},'지력 '+S(o,'i')+' · 매력 '+S(o,'c')),el('strong',{},'+'+gain(o)))],()=>{chosen=o;drawOff();drawStatus()},o===chosen?'sel':'')));drawStatus();}
      function apply(x){amt=DomesticPlan.amount(x,res());input.value=amt;slider.value=amt;drawOff();}
      function drawInputs(){input=el('input',{type:'text',inputmode:'numeric',value:amt,'aria-label':'투입량'});slider=el('input',{type:'range',min:Math.min(10,res()),max:res(),step:1,value:amt});input.addEventListener('change',()=>apply(input.value));slider.addEventListener('input',()=>apply(slider.value));const defaults=k==='give'?[100,500,1000,2000]:[50,100,200,500];inputs.replaceChildren(el('label',{},k==='give'?'나눠줄 쌀':'투입할 금',input),slider,el('div',{class:'dompresets'},...defaults.map(v=>UI.btn(fmt(v),()=>apply(v))),UI.btn('최대',()=>apply(res()))));}
      function switchTo(v){k=v;amt=DomesticPlan.amount(v==='give'?1000:200,res());chosen=null;menu.replaceChildren(...Object.keys(DOM_LABEL).map(a=>UI.btn([el('img',{src:UXArt.url('domestic-'+a),alt:''}),DOM_LABEL[a]],()=>a==='tax'||a==='eng'?finish({other:a}):switchTo(a),a===k?'sel':'')));drawInputs();drawOff();}
      body.append(menu,status,inputs,el('b',{},'담당 무장 · 예상 효과순'),off,hint);
      const h=UI.custom(body,{title:'내정 지휘',style:{width:'min(100%,60em)'}});h.cancel=()=>finish(null);
      exec=UI.btn('실행',()=>{if(input.value!==String(amt))apply(input.value);if(DomesticPlan.valid(k,c,chosen,amt,cid,fid,Game.G.cur===cid&&Main.turnActive)&&gain(chosen)>0)finish({k,o:chosen,amt});},'gold');
      foot.append(UI.btn('닫기',h.cancel),exec);h.box.append(foot);switchTo(k);
    });
  }
  function applyDomestic(cid,v,o,amt){const c=C(cid),isGive=v==='give';const d=DomesticPlan.effect(v,c,preview(v,c,o,amt));if(d<=0)return 0;if(isGive){if(c.loy<90&&(c.fameGive||-9)<=Game.G.turnCount-3){c.fameGive=Game.G.turnCount;Game.addFame(c.f,1,'시혜(인정): '+CITIES[cid].n);}c.rice-=amt;c.loy+=d;}else{c.gold-=amt;c[v]+=d;}done(o);Audio8.sfx('ok');return d;}
  async function domestic(cid, pre) {
    const c=C(cid);
    if(!Main.settings.classicUI&&(!pre||['land','flood','comm','give','def'].includes(pre))){let next=pre;while(Game.G.cur===cid&&Main.turnActive&&c.f===Game.viewF()&&!c.deleg){const plan=await domesticPanel(cid,next);if(!plan)return;if(plan.other){await domestic(cid,plan.other);return;}if(!DomesticPlan.valid(plan.k,c,plan.o,plan.amt,cid,c.f,Game.G.cur===cid&&Main.turnActive)){UI.toast('내정 조건이 변경되었습니다');return;}const d=applyDomestic(cid,plan.k,plan.o,plan.amt);if(!d)return;UI.toast(plan.o.n+' · '+DOM_LABEL[plan.k]+' +'+d);next=plan.k;if(!avail(cid).length)return;Main.refresh(cid);}return;}
    const v = pre || await UI.menu('내정', [
      { label: '개간', value: 'land', sub: '토지 ' + c.land }, { label: '치수', value: 'flood', sub: '치수 ' + c.flood }, { label: '상업 투자', value: 'comm', sub: '상업 ' + c.comm },
      { label: '시혜', value: 'give', sub: '민충 ' + c.loy }, { label: '축성', value: 'def', sub: '방어 ' + c.def }, { label: '세율', value: 'tax', sub: ['낮음', '보통', '높음'][c.tax ?? 1] }, { label: '병기 제작', value: 'eng', sub: '투석기·연노·충차' }], { cols: 3 });
    if (!v) return;
    if (v === 'eng') { await engMake(cid); return; }
    if (v === 'tax') { // 세율: 행동력은 쓰지 않는다. 높이면 수입↑·민심↓, 낮추면 수입↓·민심↑
      const t = await UI.menu('세율 (' + CITIES[cid].n + ')', [{ label: '낮음', value: 0, sub: '수입 -30% · 민충 점차 상승' }, { label: '보통', value: 1, sub: '기본' }, { label: '높음', value: 2, sub: '수입 +30% · 민충 점차 하락' }]);
      if (t === null || t === undefined) return; c.tax = t; Audio8.sfx('ok'); UI.toast(CITIES[cid].n + ' 세율: ' + ['낮음', '보통', '높음'][t]); return;
    }
    const isGive = v === 'give';
    const o = await pickOff(cid, { land: '개간', flood: '치수', comm: '상업 투자', give: '시혜', def: '축성' }[v] + ' 담당 무장', { cols: ['n', 'i', 'w', 'c', 'sk', 'loy'], score: o => preview(v, c, o, Math.min(isGive ? c.rice : c.gold, isGive ? 1000 : 200)) }); if (!o) return;
    const res = isGive ? c.rice : c.gold;
    if (res < 10) { await msg(isGive ? '쌀이 부족합니다.' : '금이 부족합니다.'); return; }
    const amt = await UI.number(isGive ? '백성에게 나눌 쌀' : '투입할 금', { min: 10, max: res, value: Math.min(res, isGive ? 1000 : 200), step: 10, extra: x => '예상 효과 +' + preview(v, c, o, x) });
    if(amt===null)return;const d=applyDomestic(cid,v,o,amt);if(!d){UI.toast('이미 최대 수치입니다');return;}
    await msg({ land: '토지가', flood: '치수가', comm: '상업이', give: '민충이', def: '방어가' }[v] + ' ' + d + ' 올랐습니다.', o);
  }
  function preview(v, c, o, x) { // 특기 보정(발명 +15%, 상업/농정/축성 전문)
    const m = (Game.hasSk(o, '발명') && v !== 'give' ? 1.15 : 1) * ((v === 'comm' && Game.hasSk(o, '상업')) ? 1.25 : (v === 'land' || v === 'flood') && Game.hasSk(o, '농정') ? 1.25 : v === 'def' && Game.hasSk(o, '축성') ? 1.3 : 1);
    return Math.max(1, Math.round(preview0(v, c, o, x) * m));
  }
  function preview0(v, c, o, x) {
    const I = S(o, 'i'), W = S(o, 'w'), Ch = S(o, 'c');
    if (v === 'land') return Math.max(1, Math.round(x * (0.4 + I / 100) / 6 * dimin(c.land, 999)));
    if (v === 'comm') return Math.max(1, Math.round(x * (0.4 + I / 100) / 6 * dimin(c.comm, 999)));
    if (v === 'flood') return Math.max(1, Math.round(x * (0.4 + I / 100) / 25 * dimin(c.flood, 100)));
    if (v === 'def') return Math.max(1, Math.round(x * (0.4 + (W + I) / 200) / 4 * dimin(c.def, 999)));
    if (v === 'give') return Math.max(1, Math.round(x * (0.4 + Ch / 100) / Math.max(30, c.pop / 3000) * dimin(c.loy, 100)));
  }
  // ===================== 인사 =====================
  async function personnel(cid) {
    const v = await UI.menu('인사', [
      { label: '탐색', value: 'search', sub: '인재·보물' }, { label: '등용', value: 'recruit' }, { label: '포상', value: 'reward' }, { label: '몰수', value: 'confis', sub: '보물 회수' },
      { label: '호출', value: 'call', sub: '타 도시 무장 이동' }, { label: '해고', value: 'fire' }, { label: '임명', value: 'appoint', sub: '태수·군사·신분' }, { label: '포로 처리', value: 'pris' }, { label: '연회', value: 'feast', sub: '충성·민심' }, { label: '수련', value: 'study', sub: '특기 습득' }, { label: '사제', value: 'mentor', sub: '스승·제자' }, { label: '결의', value: 'oath', sub: '의형제 맺기' }, { label: '관직', value: 'rankm', sub: '공적에 따른 승진' }, { label: '전법', value: 'tacs', sub: '전법 수련' }, { label: '후계', value: 'heirm', sub: '후계자 지정' }], { cols: 3 });
    const m = { search, recruit, reward, confis, call, fire, appoint, pris, feast, study, mentor, oath, rankm, tacs, heirm };
    if (v) return m[v](cid);
  }
  // 관직(후기 시스템): 전투·명령으로 쌓은 공적이 기준에 닿으면 군주가 관직을 내린다. 병력 상한·능력치가 오르고 충성이 오른다. 컴퓨터도 같은 기준·같은 금액
  const rkLine = rk => Game.RANK[rk] + ' — 공적 ' + Game.RANK_MERIT[rk] + ' · 금 ' + Game.RANK_COST[rk] + ' · 병력 상한 +' + Game.RANK_SOL[rk] + ' · 능력치 +' + Game.RANK_ST[rk];
  async function rankm(cid) {
    const c = C(cid), f = c.f, G = Game.G; const ls = () => Game.facOffs(f).filter(o => o.role !== 'r');
    const elig = () => ls().filter(o => Game.rankOk(o));
    const v = await UI.menu('관직 (금 ' + fmt(c.gold) + ')', [{ label: '관직 수여', value: 'one', sub: '무장을 골라 한 단계 승진' }, { label: '일괄 승진', value: 'all', sub: elig().length + '명 승진 가능', disabled: !elig().length }, { label: '관직표', value: 'tab', sub: '관직별 기준·효과' }], { cols: 1 }); if (!v) return;
    const give = async o => {
      const nx = (o.rk || 0) + 1, vf = Game.F(f);
      const hb = Game.maxSol(o), h0 = ['w', 'i', 'l', 'v', 'c'].map(k => S(o, k));
      Game.promote(o); const h1 = ['w', 'i', 'l', 'v', 'c'].map(k => S(o, k)); Audio8.sfx('gong');
      await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' ' + Game.RANK[nx] + '에 임명되었습니다.\n병력 상한 ' + fmt(hb) + ' → ' + fmt(Game.maxSol(o)) + ' · 무력 ' + h0[0] + '→' + h1[0] + ' 지력 ' + h0[1] + '→' + h1[1] + ' 육전 ' + h0[2] + '→' + h1[2] + '\n충성 +6', { o, auto: 2600 });
    };
    if (v === 'tab') {
      await UI.table('관직표', [{ k: 'n', label: '관직', f: r => r.rk + ' ' + r.n }, { k: 'm', label: '공적' }, { k: 'g', label: '금' }, { k: 's', label: '병력 상한' }, { k: 'a', label: '능력치' }], [1, 2, 3, 4, 5, 6].map(rk => ({ rk, n: Game.RANK[rk], m: Game.RANK_MERIT[rk], g: Game.RANK_COST[rk], s: '+' + Game.RANK_SOL[rk], a: '+' + Game.RANK_ST[rk] })), { view: () => { }, okLabel: '닫기', banner: undefined }); return;
    }
    if (v === 'all') {
      let list = elig().sort((a, b) => (b.merit || 0) - (a.merit || 0)), tot = 0, sel = [];
      for (const o of list) { const cost = Game.RANK_COST[(o.rk || 0) + 1]; if (tot + cost <= c.gold) { tot += cost; sel.push(o); } }
      if (!sel.length) { await msg('금이 부족합니다.'); return; }
      if (!await UI.confirm(sel.length + '명을 한 단계씩 승진시킵니다. (금 ' + fmt(tot) + ')\n' + sel.slice(0, 6).map(o => o.n + ' → ' + Game.RANK[(o.rk || 0) + 1]).join(', ') + (sel.length > 6 ? ' 외' : ''))) return;
      c.gold -= tot; for (const o of sel) await give(o); return;
    }
    const o = await pickOff(cid, '관직을 내릴 무장 (공적 순)', { all: true, filter: x => x.f === f && x.role !== 'r', cols: ['n', 'rk', 'merit', 'sol', 'loy'], none: '관직을 내릴 무장이 없습니다.' }); if (!o) return;
    const nx = (o.rk || 0) + 1; if (nx > 6) { await msg(o.n + '은(는) 이미 최고 관직(대장군)입니다.', o); return; }
    if ((o.merit || 0) < Game.RANK_MERIT[nx]) { await msg(o.n + '의 공적은 ' + (o.merit || 0) + '입니다. ' + Game.RANK[nx] + '에는 공적 ' + Game.RANK_MERIT[nx] + '이 필요합니다.\n(전투와 명령 수행으로 공적이 쌓입니다)', o); return; }
    if (c.gold < Game.RANK_COST[nx]) { await msg('금이 부족합니다. (필요 ' + Game.RANK_COST[nx] + ')', o); return; }
    if (!await UI.confirm(o.n + '에게 ' + Game.RANK[nx] + '을(를) 내립니까?\n' + rkLine(nx))) return;
    c.gold -= Game.RANK_COST[nx]; await give(o);
  }
  // 천수 경고: 매년 1월, 정사 때 정해진 수명(o.d)이 3년 안으로 다가온 무장이 있으면 알려 준다 (사람 세력만). 후계·사제를 챙길 시간을 준다
  function heirLost(f, n) { // 지정한 후계자를 잃었을 때의 안내 카드
    const ru = Game.O(Game.F(f).ruler); Audio8.sfx('gong'); UI.advice(ru, '지정한 후계자 ' + n + josa(n, '이/가').slice(n.length) + ' 곁을 떠났습니다. 후계자를 다시 지정하십시오. (후계가 비면 기존 승계 규칙을 씁니다)', () => heirm(Game.facCities(f)[0].id), '후계자 상실 · ' + n, '후계자 지정');
  }
  function lifeWarn(f) {
    const G = Game.G; const old = Game.facOffs(f).filter(o => o.st === 'serve' && o.d - G.year <= 3 && o.d - G.year >= -2 && !o.ill).sort((a, b) => (b.role === 'r') - (a.role === 'r') || (S(b, 'w') + S(b, 'i') + S(b, 'c') + S(b, 'l')) - (S(a, 'w') + S(a, 'i') + S(a, 'c') + S(a, 'l')));
    if (!old.length) return false; const o = old[0], left = o.d - G.year;
    Audio8.sfx('gong'); UI.advice(o, Game.age(o) + '세 — ' + (left > 0 ? '천수가 약 ' + left + '년 남았습니다.' : '천수가 다해 언제 쓰러질지 모릅니다.') + ' 후계와 제자를 챙기십시오.' + (old.length > 1 ? ' (그 밖에 ' + (old.length - 1) + '명)' : ''), () => heirm(Game.facCities(f)[0].id), '천수 경고 · ' + o.n, '후계자 지정');
    return true;
  }
  // 군사의 월례 조언: 군사를 임명한 세력에게 매달 가장 급한 건의 하나를 알려 준다 (설정에서 끌 수 있음)
  function monthlyAdvice(f) {
    if (Main.settings.advice === false) return;
    if (!Game.facCities(f).some(c => c.strat >= 0)) return;
    const { tips, adv0 } = counselData(f); tips.sort((a, b) => b[0] - a[0]); const t = tips.find(x => x[0] >= 2) || tips[0]; if (!t) return;
    UI.advice(adv0, (t[0] >= 3 ? '[시급] ' : t[0] === 2 ? '[중요] ' : '') + t[1], () => counsel(f));
  }
  // 후계자 지정: 군주가 생전에 정해 두면 사후 그 무장이 우선 승계한다(없으면 기존 규칙). 컴퓨터도 군주가 50세가 되면 같은 기준으로 정해 둔다
  async function heirm(cid) {
    const f = C(cid).f, FF = Game.F(f), ru = ruler(f), cur = Game.heirOk(f) ? O(FF.heir) : null;
    const v = await UI.menu('후계자 — 군주 ' + ru.n + ' (' + Game.age(ru) + '세)', [{ label: '후계자 지정', value: 'set', sub: cur ? '현재: ' + cur.n + ' (교육 ' + (cur.hg || 0) + '/8)' : '지정 없음 — 사후에 직접 지명' }, { label: '지정 해제', value: 'clr', sub: '기존 승계 규칙으로', disabled: !cur }, { label: '교육 방향: ' + (({ i: '지력', l: '통솔', w: '무력', c: '정치' })[FF.heirFocus] || '자동'), value: 'focus', sub: '후계자가 매달 집중해 키울 능력 (지력·통솔·무력·정치)' }], { cols: 1, text: cur ? '지정한 후계자 ' + cur.n + ' (매력 ' + S(cur, 'c') + ' · 충성 ' + cur.loy + ')' : '생전에 후계자를 정해 두면 승계 때 혼란이 적습니다. (후보는 15세 이상)' }); if (!v) return;
    if (v === 'focus') {
      const FN = { i: '지력', l: '통솔', w: '무력', c: '정치' };
      const k = await UI.menu('교육 방향 — 후계자가 매달 집중해 키울 능력', [...Object.keys(FN).map(x => ({ label: FN[x] + (FF.heirFocus === x ? ' ✔' : ''), value: x, sub: cur ? '현재 ' + S(cur, x) : '후계자 미지정' })), { label: '자동 (지력·통솔)', value: 'auto', sub: '무작위로 지력 또는 통솔' }], { cols: 2 }); if (!k) return;
      if (k === 'auto') delete FF.heirFocus; else FF.heirFocus = k; UI.toast('교육 방향: ' + (k === 'auto' ? '자동' : FN[k])); return;
    }
    if (v === 'clr') { FF.heir = -1; UI.toast('후계자 지정을 해제했습니다'); return; }
    const o = await pickOff(cid, '후계자로 지정할 무장', { fac: true, filter: x => x.f === f && x.role !== 'r' && Game.age(x) >= 15, cols: ['n', 'age', 'w', 'i', 'c', 'loy'], none: '후계자로 지정할 무장이 없습니다.' }); if (!o) return;
    if (!await UI.confirm(o.n + josa(o.n, '을/를').slice(o.n.length) + ' 후계자로 지정합니까?\n(충성 +5, 군주가 죽으면 이 무장이 먼저 뒤를 잇습니다)')) return;
    FF.heir = o.id; o.loy = Math.min(100, o.loy + 5); Audio8.sfx('gong'); await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 후계자로 지정되었습니다.', { o }); const gl = Game.heirGrudge(f, o); if (gl.length) { Audio8.sfx('err'); await UI.msg('후계 불만 — ' + gl.map(g => g.o.n + '(충성 -' + g.d + ')').join(', ') + '\n후계자에서 밀린 유력 가신이 서운해합니다. (매년 1월 조금씩 더 떨어질 수 있음)', { o: gl[0].o }); }
  }
  // 전법 수련: 금 100. 전법을 아는 무장이 같은 도시에 있으면 성공이 쉽고, 스승이 알면 더 쉽다. 실패하면 경험이 쌓여 다음에 유리
  async function tacs(cid) {
    const c = C(cid);
    const o = await pickOff(cid, '전법을 익힐 무장 (전법 최대 3)', { cols: ['n', 'w', 'i', 'c', 'l', 'tac'] }); if (!o) return;
    if (c.gold < 100) { await msg('수련 비용(금 100)이 부족합니다.'); return; }
    const have = Game.tac(o); if (have.length >= 3) { await msg(o.n + '은(는) 이미 전법을 3개 익혔습니다.', o); return; }
    const k = await UI.menu('익힐 전법 (금 100) · 현재 ' + (have.join('·') || '없음'), Object.keys(Game.TAC).map(x => { const has = have.includes(x), can = Game.canTac(o, x); return { label: x, value: x, sub: has ? '이미 익힘' : can ? '성공 약 ' + Math.round(Game.tacP(o, x, cid) * 20) * 5 + '% · ' + Game.TAC[x] : '조건 부족 · ' + Game.TAC_NEED[x], disabled: has || !can }; }), { cols: 1 }); if (!k) return;
    c.gold -= 100; done(o);
    if (chance(Game.tacP(o, k, cid))) { Game.learnTac(o, k); Audio8.play('event'); await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 수련 끝에 전법 「' + k + '」을 익혔습니다!\n' + Game.TAC[k], { img: 'ev_skill', o }); }
    else { o.tacp = o.tacp || {}; o.tacp[k] = (o.tacp[k] || 0) + 1; Audio8.sfx('err'); await UI.msg(o.n + '의 수련은 아직 부족합니다. (다음 시도 성공 약 ' + Math.round(Game.tacP(o, k, cid) * 20) * 5 + '%)', { o }); }
  }
  // 명성: 세력 순위와 내 명성의 오르내린 내역
  async function fameView(f) {
    const G = Game.G, v = await UI.menu('명성 — ' + Game.fname(f) + ' ' + (G.fame[f] || 0) + ' (' + Game.fameTitle(f) + ')', [{ label: '세력별 명성', value: 'rank', sub: '칭호·등용 보정' }, { label: '내 명성 내역', value: 'log', sub: '최근 오르내림' }], { cols: 1 }); if (!v) return;
    if (v === 'rank') { const rows = G.factions.filter(x => x.alive).map(x => ({ n: Game.fname(x.id), v: G.fame[x.id] || 0, t: Game.fameTitle(x.id), m: '×' + Game.fameMul(x.id).toFixed(2) })).sort((a, b) => b.v - a.v); await UI.table('세력별 명성 (등용 성공률 보정 ×0.90~1.35)', [{ k: 'n', label: '세력' }, { k: 'v', label: '명성' }, { k: 't', label: '칭호' }, { k: 'm', label: '등용 보정' }], rows, { view: () => { }, okLabel: '닫기' }); return; }
    const L = (G.fameLog || []).slice().reverse().map((e, i) => ({ i: e.y + '년 ' + e.m + '월', d: (e.d >= 0 ? '+' : '') + e.d, w: e.why })); if (!L.length) { await msg('아직 명성이 오르내린 기록이 없습니다.\n(승전·방어·시혜·선정으로 오르고 처형·패전으로 내립니다)'); return; }
    await UI.table('내 명성 내역', [{ k: 'i', label: '때' }, { k: 'd', label: '증감' }, { k: 'w', label: '까닭' }], L, { view: () => { }, okLabel: '닫기' });
  }
  // 결의(의형제): 상성이 잘 맞는 두 무장이 형제의 의를 맺는다 (금 500, 한 모임 최대 3명). 의형제는 곁에서 싸우면 공격 +10%·방어 +8%이고, 군주와 맺으면 충성이 100으로 고정된다
  async function oath(cid) {
    const c = C(cid), G = Game.G; G.oaths = G.oaths || [];
    const grp = o => G.oaths.find(g => g.includes(o.id));
    if (c.gold < 500) { await msg('결의의 잔치 비용(금 500)이 부족합니다.'); return; }
    const a = await pickOff(cid, '의형제를 맺을 무장 (첫 번째)', { all: true, cols: ['n', 'w', 'i', 'c', 'l'], filter: o => o.f === c.f && (!grp(o) || grp(o).length < 3), none: '결의할 수 있는 무장이 없습니다.' }); if (!a) return;
    const ok = o => o.f === c.f && o.id !== a.id && !Game.kinOf(a, o) && Game.aff(a, o) <= 25 && (!grp(o) || (!grp(a) && grp(o).length < 3)) && (!grp(a) || (!grp(o) && grp(a).length < 3));
    const b = await pickOff(cid, josa(a.n, '과/와') + ' 형제가 될 무장 (상성이 잘 맞는 사람만 표시)', { all: true, cols: ['n', 'w', 'i', 'c', 'l'], filter: ok, none: josa(a.n, '과/와') + ' 상성이 맞는(차이 25 이하) 무장이 없거나 이미 형제의 의를 맺었습니다.' }); if (!b) return;
    if (!await UI.confirm(josa(a.n, '과/와') + ' ' + b.n + josa(b.n, '이/가').slice(b.n.length) + ' 형제의 의를 맺습니까?\n(금 500 · 곁에서 함께 싸우면 공격 +10%·방어 +8% · 둘 다 충성 +5' + (a.role === 'r' || b.role === 'r' ? ' · 군주와의 결의라 충성이 100으로 고정됩니다' : '') + ')', { yes: '결의한다', no: '그만둔다' })) return;
    const g = grp(a) || grp(b); if (g) { if (!g.includes(a.id)) g.push(a.id); if (!g.includes(b.id)) g.push(b.id); } else G.oaths.push([a.id, b.id]);
    c.gold -= 500; for (const o of [a, b]) if (o.role !== 'r') o.loy = Math.min(100, o.loy + 5); done(a); Audio8.sfx('fanfare');
    await msg(josa(a.n, '과/와') + ' ' + b.n + josa(b.n, '이/가').slice(b.n.length) + ' 도원의 뜻을 따라 의형제를 맺었습니다!', { img: 'festival', o: a });
  }
  // 사제: 앞선 능력치를 가진 동료를 스승으로 모신다. 같은 도시에 있으면 달마다 스승이 앞선 능력치가 조금씩 오르고(최대 100), 스승이 아는 특기는 수련 성공률이 더 오른다. 스승 한 명에 제자 2명까지
  async function mentor(cid) {
    const all = Game.serving(cid).filter(o => o.f === C(cid).f), NM = { w: '무력', i: '지력', l: '육전', c: '매력' };
    const st = await pickOff(cid, '제자로 삼을 무장', { all: true, cols: ['n', 'w', 'i', 'l', 'c', 'sk'], filter: o => Game.age(o) < 50, none: '제자로 삼을 수 있는 젊은 무장(50세 미만)이 없습니다.' }); if (!st) return;
    if (st.mentor >= 0 && O(st.mentor) && O(st.mentor).st === 'serve') { if (await UI.confirm(st.n + '은(는) ' + O(st.mentor).n + '에게 배우고 있습니다.\n사제 관계를 끊겠습니까?', { yes: '끊는다', no: '그대로' })) { st.mentor = -1; await msg('사제 관계를 끊었습니다.'); } return; }
    const gaps = t => ['w', 'i', 'l', 'c'].filter(k => t[k] - st[k] >= 8);
    const cnt = t => Game.G.offs.filter(x => x.mentor === t.id && x.st === 'serve').length;
    const tch = await pickOff(cid, st.n + '의 스승이 될 무장', { all: true, cols: ['n', 'w', 'i', 'l', 'c', 'sk'], filter: t => t.id !== st.id && gaps(t).length && cnt(t) < 2, none: '가르칠 만큼 앞선(능력치 8 이상 차이) 무장이 없거나, 스승마다 제자가 이미 2명입니다.' }); if (!tch) return;
    const ks = gaps(tch).map(k => NM[k] + ' ' + st[k] + '→' + tch[k]).join(', ');
    if (!await UI.confirm(tch.n + '을(를) ' + st.n + '의 스승으로 삼겠습니까?\n같은 도시에 있는 동안 달마다 가르침을 받아 (' + ks + ') 중 하나가 오를 수 있습니다.', { yes: '사제를 맺는다', no: '그만둔다' })) return;
    st.mentor = tch.id; done(st); Audio8.sfx('ok');
    await msg(tch.n + josa(tch.n, '이/가').slice(tch.n.length) + ' ' + st.n + '의 스승이 되었습니다.\n(같은 도시에 있는 동안 능력치가 자라고, ' + tch.n + '이(가) 아는 특기는 수련 성공률이 +15%p 오릅니다)', tch);
  }
  // 수련·학문: 능력치 조건을 채운 무장이 새 특기를 익힌다 (금 100, 시도마다 경험이 쌓여 성공률이 오르고, 같은 특기를 가진 동료가 있으면 스승 효과)
  async function study(cid) {
    const c = C(cid);
    const o = await pickOff(cid, '수련·학문을 할 무장', { cols: ['n', 'w', 'i', 'c', 'l', 'sk'] }); if (!o) return;
    if (c.gold < 100) { await msg('수련 비용(금 100)이 부족합니다.'); return; }
    if (Game.sk(o).length >= 4) { await msg(o.n + '은(는) 이미 특기를 4개 익혔습니다.', o); return; }
    const kind = await UI.menu('수련 종류 → ' + o.n + ' (특기 ' + (Game.sk(o).join('·') || '없음') + ')', [{ label: '무예 수련', value: 'martial', sub: '무쌍·기마·궁병·수군·철벽' }, { label: '학문 정진', value: 'study', sub: '신산·화계·발명·첩보·치료·탐색·외교·상업·농정·축성' }], { cols: 1 }); if (!kind) return;
    const k = await UI.menu('익힐 특기 (금 100)', Game.SK_KIND[kind].map(x => { const has = Game.hasSk(o, x), can = Game.canLearn(o, x); return { label: x, value: x, sub: has ? '이미 익힘' : can ? '성공 약 ' + Math.round(Game.learnP(o, x, cid) * 20) * 5 + '%' + (((o.skp && o.skp[x]) || 0) ? ' · 경험 ' + o.skp[x] : '') : '조건: ' + Game.SK_REQT[x], disabled: !can }; }), { cols: 2 }); if (!k) return;
    c.gold -= 100; done(o);
    if (chance(Game.learnP(o, k, cid))) { Game.learn(o, k); Audio8.play('event'); await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 정진 끝에 「' + k + '」 특기를 익혔습니다!\n' + Game.SKILL_D[k], { img: 'ev_skill', o }); }
    else { o.skp = o.skp || {}; o.skp[k] = (o.skp[k] || 0) + 1; Audio8.sfx('err'); await UI.msg(o.n + '의 수련은 아직 부족합니다. (경험 ' + o.skp[k] + ' · 다음 시도 성공 약 ' + Math.round(Game.learnP(o, k, cid) * 20) * 5 + '%)\n같은 특기를 가진 동료가 있으면 가르침을 받아 더 빨리 익힙니다.', o); }
  }
  // 연회: 도시의 무장 모두를 불러 잔치를 연다 (금 소모, 충성·민심 상승, 6개월에 한 번)
  async function feast(cid) {
    const c = C(cid), sv = Game.serving(cid).filter(o => o.f === c.f);
    const cost = 300 + sv.length * 120;
    if ((c.feastAt ?? -99) > Game.G.turnCount - 6) { await msg('연회를 연 지 얼마 되지 않았습니다. (6개월에 한 번)'); return; }
    if (sv.length < 2) { await msg('불러 모을 무장이 부족합니다.'); return; }
    if (c.gold < cost) { await msg('금이 부족합니다. (' + cost + ' 필요)'); return; }
    if (!await UI.confirm('연회를 열어 ' + CITIES[cid].n + '의 무장 ' + sv.length + '명을 위로하겠습니까?\n(금 ' + cost + ' · 충성 상승, 민심 +2)', { yes: '연회', no: '그만둔다' })) return;
    c.gold -= cost; c.feastAt = Game.G.turnCount; c.loy = Math.min(100, c.loy + 2);
    for (const o of sv) if (o.role !== 'r') o.loy = Math.min(100, o.loy + Math.max(1, Math.round(6 * (1 - o.loy / 110))));
    Audio8.sfx('fanfare'); await UI.msg('성대한 연회에 무장들의 사기가 크게 올랐습니다. (충성 상승)', { img: 'festival', o: O(c.gov >= 0 ? c.gov : sv[0].id) });
  }
  async function search(cid) {
    const o = await pickOff(cid, '탐색할 무장', { cols: ['n', 'i', 'c', 'w', 'sk'] }); if (!o) return;
    done(o); Audio8.sfx('tap');
    const hid = Game.G.offs.filter(x => x.city === cid && x.st === 'hidden');
    if (hid.length && chance(0.3 + S(o, 'c') / 250 + S(o, 'i') / 400 + (Game.hasSk(o, '탐색') ? .12 : 0))) {
      const t = pick(hid); t.st = 'free';
      await UI.msg('재야의 인재 ' + t.n + josa(t.n, '을/를').slice(t.n.length) + ' 발견했습니다!\n무력 ' + S(t, 'w') + ' 지력 ' + S(t, 'i') + ' 매력 ' + S(t, 'c'), { o: t });
      if (await UI.confirm(t.n + josa(t.n, '을/를').slice(t.n.length) + ' 등용하겠습니까?\n(성공 가능성: ' + pLabel(recruitP(o, t, C(cid).f) + 0.1) + ')', { o })) await tryRecruit(cid, o, t, true);
      return;
    }
    const it = Game.G.items.find(i => i.owner < 0 && i.city === cid && i.fac === undefined);
    if (it && chance(.25 + S(o, 'i') / 400)) { const I = ITEMS[it.id]; it.owner = o.id; it.city = -1; if (o.item >= 0) { Game.G.items[o.item].owner = -1; Game.G.items[o.item].fac = C(cid).f; } o.item = it.id; Audio8.sfx('fanfare'); await UI.msg('보물 「' + I.n + '」(' + I.k + ')을 발견했습니다! ' + o.n + '이(가) 보관합니다.', { o }); return; }
    if (chance(.25)) { const g = rnd(20, 120); C(cid).gold += g; Audio8.sfx('coin'); await UI.msg('숨겨진 금 ' + g + '을(를) 찾았습니다.', { o }); return; }
    await UI.msg('아무것도 찾지 못했습니다.', { o });
  }
  function recruitP(rec, t, f) {
    const ru = ruler(f);
    const af = 1.2 - Game.aff(ru, t) / 100; // 상성
    if (t.st === 'free') return clamp((0.3 + (S(rec, 'c') - 50) / 100 + (S(ru, 'c') - 50) / 120 - (t.amb > 85 ? .1 : 0)) * af * Game.fameMul(f), 0.05, 0.95);
    if (Game.kin(t)) return 0;
    return af * clamp(((100 - t.loy) / 110) * (1 - t.giri / 140) + (S(rec, 'c') - 60) / 250, 0.01, 0.9);
  }
  const pLabel = p => p >= .6 ? '높음' : p >= .3 ? '보통' : p >= .12 ? '낮음' : '매우 낮음';
  async function tryRecruit(cid, rec, t, fromSearch) {
    const f = C(cid).f;
    // 삼고초려
    if (t.n === '제갈량' && t.st === 'free' && (ruler(f).n === '유비' || rec.n === '유비')) {
      Game.G.visits.kongming = (Game.G.visits.kongming || 0) + 1;
      if (Game.G.visits.kongming === 1) { await UI.msg('융중의 초가집을 찾았으나, 어린 동자가 나와 "선생께서는 아침 일찍 길을 떠나셨습니다" 하고 고개를 숙입니다.\n(1번째 방문 — 다시 찾아가 봅시다)', { img: 'sangu' }); return false; }
      if (Game.G.visits.kongming === 2) { await UI.msg('눈보라를 무릅쓰고 다시 찾아갔으나, 맞이한 이는 공명의 아우였습니다.\n장비가 투덜대지만 유비는 정중히 편지를 남기고 돌아섭니다. (2번째 방문)', { img: 'sangu_snow' }); return false; }
      Audio8.play('event'); await UI.msg('세 번째 방문. 봄볕 아래 낮잠에서 깬 와룡 선생이 지도를 펼쳐 천하를 셋으로 나누는 계책을 들려주고, 마침내 출사를 승낙했습니다!', { img: 'sangu', o: t });
      join(t, f, cid, 100); return true;
    }
    let p = recruitP(rec, t, f); if (fromSearch) p += 0.1;
    if (chance(p)) { join(t, f, t.st === 'free' ? cid : rec.city, t.st === 'free' ? rnd(65, 90) : rnd(50, 75)); Audio8.sfx('fanfare'); await UI.msg(t.n + josa(t.n, '이/가').slice(t.n.length) + ' 휘하에 들어왔습니다.\n「부족하지만 힘을 보태겠습니다.」', { o: t, img: 'recruit' }); return true; }
    if (t.st === 'serve') t.loy = Math.max(0, t.loy - rnd(0, 3));
    Audio8.sfx('err'); await UI.msg(t.st === 'serve' ? '두 주군을 섬길 수는 없소!\n(충성도가 높은 무장은 설득이 어렵습니다. 이간·매수로 충성을 낮춰 보십시오)' : '지금은 때가 아닌 듯합니다.\n(매력이 높은 무장이 직접 청하면 성공 가능성이 올라갑니다)', { o: t }); return false;
  }
  function join(t, f, cid, loy) {
    const oldCity = t.city, oldF = t.f;
    if (t.st === 'serve') { const oc = C(oldCity); if (oc.gov === t.id) oc.gov = -1; if (oc.strat === t.id) oc.strat = -1; t.sol = Math.floor(t.sol * 0); }
    t.st = 'serve'; t.f = f; t.city = cid; t.loy = loy; t.done = true; t.by = -1;
    if (t.role === 'r') t.role = t.w > t.i ? 'g' : 's';
    if (oldF >= 0 && oldCity >= 0) Game.fixGov(oldCity);
  }
  async function recruit(cid) {
    const f = C(cid).f;
    const v = await UI.menu('등용 대상', [{ label: '재야 무장 (이 도시)', value: 'free' }, { label: '타국 무장', value: 'enemy' }]); if (!v) return;
    let list = v === 'free' ? Game.G.offs.filter(o => o.st === 'free' && o.city === cid) : Game.G.offs.filter(o => o.st === 'serve' && o.f !== f && o.f >= 0 && o.role !== 'r');
    if (!list.length) { await msg(v === 'free' ? '이 도시에 발견된 재야 무장이 없습니다. [탐색]으로 찾아보십시오.' : '대상이 없습니다.'); return; }
    const t = await UI.table('등용할 무장', Game.offCols(v === 'free' ? ['n', 'age', 'w', 'i', 'c', 'l'] : ['n', 'fac', 'city', 'w', 'i', 'c', 'loy'], { reveal: true }), list); if (!t) return;
    const rec = await pickOff(cid, '등용하러 갈 무장', { cols: ['n', 'c', 'i', 'sk'] }); if (!rec) return;
    await advise(cid, recruitP(rec, t[0], f));
    done(rec); await tryRecruit(cid, rec, t[0], false);
  }
  async function reward(cid) {
    const c = C(cid), f = c.f;
    const o = await pickOff(cid, '포상할 무장', { all: true, filter: x => x.role !== 'r', cols: ['n', 'loy', 'w', 'i', 'item'] }); if (!o) return;
    const tre = Game.G.items.filter(i => i.owner < 0 && i.fac === f);
    const v = await UI.menu(o.n + ' 포상', [{ label: '금', value: 'gold' }, { label: '보물', value: 'item', disabled: !tre.length, sub: tre.length + '개' }, { label: '치료', value: 'heal', disabled: !o.ill, sub: o.ill ? '금 300' : '병중 아님' }]); if (!v) return;
    if (v === 'heal') {
      if (c.gold < 300) { await msg('금이 부족합니다. (300 필요)'); return; }
      c.gold -= 300; o.ill = 0; if (o._bk) { for (const k of ['i', 'w', 'c', 'l', 'v']) o[k] = Math.max(o[k], o._bk[k]); o._bk = null; } o.loy = Math.min(100, o.loy + 4);
      Audio8.sfx('ok'); await UI.msg('명의를 불러 정성껏 치료하자 ' + o.n + josa(o.n, '이/가').slice(o.n.length) + ' 자리를 털고 일어났습니다. (충성 ' + o.loy + ')', { img: 'ev_heal', o }); return;
    }
    if (v === 'gold') {
      const g = await UI.number('하사할 금', { min: 10, max: c.gold, value: Math.min(c.gold, 100), step: 10, extra: x => '충성 +' + Math.max(1, Math.round(x / 12 * (1 - o.loy / 110))) }); if (!g) return;
      const d = Math.max(1, Math.round(g / 12 * (1 - o.loy / 110))); c.gold -= g; o.loy = Math.min(100, o.loy + d);
      Audio8.sfx('coin'); await UI.msg('황공하옵니다. (충성 ' + o.loy + ')', { o });
    } else {
      const r = await UI.menu('하사할 보물', tre.map(i => ({ label: ITEMS[i.id].n, sub: ITEMS[i.id].k, value: i }))); if (!r) return;
      if (o.item >= 0) { Game.G.items[o.item].owner = -1; Game.G.items[o.item].fac = f; }
      r.owner = o.id; delete r.fac; o.item = r.id; o.loy = Math.min(100, o.loy + 18);
      Audio8.sfx('fanfare'); await UI.msg('「' + ITEMS[r.id].n + '」을(를) 하사받다니, 이 은혜 목숨으로 갚겠습니다! (충성 ' + o.loy + ')', { o });
    }
  }
  async function confis(cid) {
    const f = C(cid).f;
    const o = await pickOff(cid, '보물을 몰수할 무장', { all: true, filter: x => x.item >= 0, cols: ['n', 'item', 'loy'], none: '보물을 가진 무장이 없습니다.' }); if (!o) return;
    const it = Game.G.items[o.item]; it.owner = -1; it.fac = f; it.city = -1; o.item = -1;
    if (o.role !== 'r') o.loy = Math.max(0, o.loy - 15);
    Audio8.sfx('cancel'); await UI.msg('「' + ITEMS[it.id].n + '」을(를) 국고에 넣었습니다.' + (o.role !== 'r' ? ' (' + o.n + ' 충성 ' + o.loy + ')' : ''), { o });
  }
  async function call(cid) {
    const f = C(cid).f;
    const list = Game.facOffs(f).filter(o => o.city !== cid && !o.done && Game.C(o.city).gov !== o.id);
    if (!list.length) { await msg('호출할 수 있는 무장이 없습니다. (태수는 호출할 수 없습니다)'); return; }
    const r = await UI.table('호출할 무장 (병사와 함께 이동)', Game.offCols(['n', 'city', 'w', 'i', 'sol']), list, { multi: true, max: 10 }); if (!r) return;
    for (const o of r) { const from = o.city; o.city = cid; done(o); Game.fixGov(from); }
    Audio8.sfx('march'); await msg(r.map(o => o.n).join(', ') + ' 이(가) ' + CITIES[cid].n + '에 도착했습니다.');
  }
  async function fire(cid) {
    const o = await pickOff(cid, '해고할 무장', { all: true, filter: x => x.role !== 'r', cols: ['n', 'w', 'i', 'loy', 'sol'] }); if (!o) return;
    if (!await UI.confirm(o.n + josa(o.n, '을/를').slice(o.n.length) + ' 해고합니까? (병사는 다른 무장에게 넘어갑니다)')) return;
    const sol = o.sol; o.sol = 0; const other = Game.serving(cid).find(x => x !== o); if (other) other.sol += sol;
    if (o.item >= 0) { Game.G.items[o.item].owner = -1; Game.G.items[o.item].fac = C(cid).f; o.item = -1; }
    o.st = 'free'; o.f = -1; o.loy = 0; Game.fixGov(cid);
    await UI.msg('...그동안 신세 많았습니다.', { o });
  }
  async function appoint(cid) {
    const c = C(cid);
    const v = await UI.menu('임명', [{ label: '태수 임명', value: 'gov', sub: c.gov >= 0 ? O(c.gov).n : '없음' }, { label: '군사 임명', value: 'strat', sub: c.strat >= 0 ? O(c.strat).n : '없음' }, { label: '신분 변경', value: 'role' }]); if (!v) return;
    if (v === 'gov') {
      if (c.gov >= 0 && O(c.gov).role === 'r') { await msg('군주가 있는 도시의 태수는 군주입니다.'); return; }
      const o = await pickOff(cid, '새 태수', { all: true, cols: ['n', 'role', 'c', 'w', 'i', 'loy'] }); if (!o) return; c.gov = o.id; o.loy = Math.min(100, o.loy + 3); Audio8.sfx('ok'); await UI.msg('태수의 중책, 맡겨 주십시오.', { o });
    } else if (v === 'strat') {
      const o = await pickOff(cid, '새 군사 (지력 75 이상)', { all: true, filter: x => S(x, 'i') >= 75 && x.role !== 'r', cols: ['n', 'i', 'role'], none: '지력 75 이상인 무장이 없습니다.' }); if (!o) return; c.strat = o.id; Audio8.sfx('ok'); await UI.msg('계책은 제게 맡겨 주십시오.', { o });
    } else {
      const o = await pickOff(cid, '신분을 바꿀 무장', { all: true, filter: x => x.role !== 'r', cols: ['n', 'role', 'w', 'i', 'merit'] }); if (!o) return;
      const opts = [{ label: '장군', value: 'g', disabled: !(S(o, 'w') >= 75 || S(o, 'l') >= 80), sub: '무력75/육전80' }, { label: '군사', value: 's', disabled: S(o, 'i') < 80, sub: '지력80' }, { label: '무관', value: 'm' }, { label: '문관', value: 'c' }];
      const r = await UI.menu(o.n + ' 신분 (현재 ' + ROLE_NAME[o.role] + ')', opts); if (!r) return;
      o.role = r; if (o.sol > Game.maxSol(o)) { const ex = o.sol - Game.maxSol(o); o.sol -= ex; const other = Game.serving(cid).find(x => x !== o); if (other) other.sol += ex; }
      Audio8.sfx('ok'); await UI.msg(ROLE_NAME[r] + '(으)로 임명되었습니다. 최대 병력 ' + fmt(Game.maxSol(o)), { o });
    }
  }
  async function pris(cid) {
    const f = C(cid).f;
    const list = Game.G.offs.filter(o => o.st === 'captive' && o.by === f);
    if (!list.length) { await msg('포로가 없습니다.'); return; }
    const r = await UI.table('포로', Game.offCols(['n', 'fac', 'city', 'w', 'i', 'c']), list); if (!r) return;
    await handlePrisoner(r[0], f, cid);
  }
  async function handlePrisoner(o, f, cid) {
    if (o.n === '맹획' && Game.facOffs(f).some(x => x.n === '제갈량')) {
      const G = Game.G; G.flags.meng = (G.flags.meng || 0) + 1;
      if (G.flags.meng >= 7) { Audio8.play('event'); await UI.msg('일곱 번째로 붙잡힌 맹획이 마침내 무릎을 꿇었습니다.\n「승상의 하늘 같은 위엄, 남만은 다시는 배반하지 않겠습니다!」', { img: 'qizong', o }); join(o, f, cid, 100); return; }
      await UI.msg('맹획을 ' + G.flags.meng + '번째로 사로잡았습니다. 「이번에는 운이 나빴을 뿐이다!」\n(놓아주면 언젠가 진심으로 복종할지도 모릅니다)', { img: 'qizong', o });
    } else await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 포박되어 끌려왔습니다.', { img: 'prisoner', o, auto: 1800 });
    const v = await UI.menu(o.n + ' 처우', [{ label: '등용 (설득)', value: 'rec' }, { label: '석방', value: 'rel' }, { label: '처형', value: 'exe', cls: 'red' }, { label: '보류', value: null }], { cancel: false, text: '무력 ' + S(o, 'w') + ' 지력 ' + S(o, 'i') + ' 매력 ' + S(o, 'c') + (o.f >= 0 ? ' / 소속 ' + Game.fname(o.f) : '') });
    if (v === 'rec') {
      const p = o.f < 0 || !Game.alive(o.f) ? 0.7 : Game.kinOf(o, O(Game.F(o.f).ruler)) ? 0 : clamp(0.55 - o.giri / 200 + (S(ruler(f), 'c') - 60) / 150, 0.05, 0.85) * (1.2 - Game.aff(ruler(f), o) / 100);
      if (o.role === 'r' && Game.alive(o.f)) { await UI.msg('군주는 항복하지 않소!', { o }); return; }
      if (chance(p)) { join(o, f, cid, rnd(45, 70)); Audio8.sfx('fanfare'); await UI.msg('목숨을 살려 주신 은혜, 잊지 않겠습니다.', { o }); }
      else { Audio8.sfx('err'); await UI.msg('차라리 죽이시오!', { o }); }
    } else if (v === 'rel') {
      o.st = Game.alive(o.f) && o.f >= 0 ? 'serve' : 'free'; o.by = -1;
      if (o.st === 'serve') { const home = Game.facCities(o.f)[0]; o.city = home ? home.id : o.city; Game.addHost(f, o.f, -8); } else { o.f = -1; }
      for (const x of Game.facOffs(f)) if (x.giri > 70) x.loy = Math.min(100, x.loy + 1);
      await UI.msg('이 은혜는 잊지 않겠소.', { o });
    } else if (v === 'exe') {
      if (!await UI.confirm(o.n + josa(o.n, '을/를').slice(o.n.length) + ' 처형합니까?')) return;
      for (const x of Game.facOffs(f)) if (x.giri > 70) x.loy = Math.max(0, x.loy - 2);
      if (o.f >= 0) Game.addHost(f, o.f, 25);
      o.st = 'captive'; await Game.killOfficer(o, '처형', true, f);
    }
  }
  // ===================== 외교 =====================
  // 동맹 추천(50차): 공동의 적(둘 다 적대 60↑), 국력비(병력+도시×3000, 첩보 없으면 대략값), 우호도(적대 수치가 낮을수록)로 「동맹하면 유리한 상대」를 매긴다
  function allyRec(f, x) {
    const G = Game.G, pow = y => (Game.facSeen(f, y) ? Game.facSol(y) : Math.round(Game.facSol(y) / 10000) * 10000) + Game.facCities(y).length * 3000, q = pow(x) / Math.max(1, pow(f)), host = Game.hostile(f, x);
    const common = G.factions.filter(e => e.alive && e.id !== f && e.id !== x && Game.hostile(f, e.id) >= 60 && Game.hostile(x, e.id) >= 60), adj = Game.facCities(x).some(c => CITIES[c.id].adj.some(j => C(j).f === f));
    const br = Game.breakRec(x), trust = br ? Math.round(Math.min(30, 16 + 8 * (br.n - 1)) * Math.max(0.35, 1 - Game.trustAge(x) / 240)) : 0;
    const pts = Math.round(Math.min(2, common.length) * 22 + Math.min(1.6, Math.max(0.4, q)) / 1.6 * 28 + (100 - host) * 0.28 + (adj ? 10 : 0) - (host > 70 ? 15 : 0) - trust - (Game.grudge(x, f) ? 20 : 0));
    const why = [common.length ? '공동의 적 ' + common.slice(0, 2).map(e => Game.fname(e.id).replace(/군$/, '')).join('·') : null, q >= 1.2 ? '국력 우세(×' + q.toFixed(1) + ')' : q <= 0.6 ? '국력 열세(×' + q.toFixed(1) + ')' : '국력 비슷', host < 30 ? '우호적' : host > 70 ? '적대적' : null, adj ? '국경을 맞댐' : null, br ? '과거 동맹 파기' + (br.n > 1 ? '(' + br.n + '회)' : '') : null, Game.grudge(x, f) ? '상대의 원한' : null].filter(Boolean).join(' · ');
    return { pts, trust, mark: pts >= 75 ? '◎ 강력 추천' : pts >= 55 ? '○ 유리' : pts >= 38 ? '△ 보통' : '× 불리', why };
  }
  const AMENDS_ITEM = 1500, AMENDS_FULL = 1500; // 56차: 보물 1개 = 금 1500 상당, 완전 해소 기준
  const amendsP = (env, T, f, worth) => { const r = Game.grudge(T, f); return clamp((Game.hasSk(env, '외교') ? .1 : 0) + 0.12 + (S(env, 'c') - 50) / 220 + worth / 3000 + Game.fameDip(f, T) - Game.hostile(f, T) / 500 - (r ? Math.min(3, r.n - 1) * 0.06 : 0), 0.05, 0.9); };
  async function diplomacy(cid) {
    const c = C(cid), f = c.f;
    const grudgeNote = () => Game.grudgePen(T, f) > 0 ? '\n(상대가 동맹 파기를 원망하고 있어 수락률 −' + Math.round(Game.grudgePen(T, f) * 100) + '%p)' : ''; // 54차
    const amendNote = () => Game.amendsBonus(T, f) > 0 ? '\n(화해 사절의 효과로 수락률 +' + Math.round(Game.amendsBonus(T, f) * 100) + '%p, ' + Math.ceil(Game.amendsLeft(T, f) / 12 * 10) / 10 + '년 남음)' : ''; // 57차
    const trustNote = () => amendNote() + grudgeNote() + (Game.trustPen(f) > 0 ? '\n(과거 동맹 파기로 신뢰가 낮아 수락률 −' + Math.round(Game.trustPen(f) * 100) + '%p)' : ''); // 53차: 거절 문구에도 이력 영향을 밝힌다
    const v = await UI.menu('외교', [{ label: '동맹', value: 'ally' }, { label: '혼인 동맹', value: 'wed', sub: '금 1000·장기 동맹' }, { label: '공동작전', value: 'joint' }, { label: '원조 요청', value: 'aid', sub: '동맹국에 금·쌀' }, { label: '화친 (선물)', value: 'gift' }, { label: '포로 교환', value: 'swap' }, { label: '화해 사절', value: 'amends', sub: '금·보물로 원한 풀기' }, { label: '항복 권고', value: 'surr' }, { label: '동맹 파기', value: 'break' }, { label: '천자 헌상', value: 'trib', sub: '관직·명성' }, { label: '관계 일람', value: 'rel' }], { cols: 4, text: '관직: ' + Game.TITLES[Game.G.emperorTitle[f] || 0] + ' · 명성 ' + Math.round(Game.G.fame[f] || 0) });
    if (!v) return;
    if (v === 'trib') { await tribute(cid); return; }
    if (v === 'rel') { await relations(f); return; }
    const others = Game.G.factions.filter(x => x.alive && x.id !== f);
    if (!others.length) return;
    const myP = Game.facSol(f) + Game.facCities(f).length * 3000, facRows = others.map(x => ({ f: x.id, n: Game.fname(x.id), cities: Game.facCities(x.id).length, seen: Game.facSeen(f, x.id), sol: Game.facSeen(f, x.id) ? Game.facSol(x.id) : Math.round(Game.facSol(x.id) / 10000) * 10000, host: Game.hostile(f, x.id), ally: Game.isAlly(f, x.id), fm: Math.round(Game.G.fame[x.id] || 0) }));
    const cols = [{ k: 'n', label: '세력' }, { k: 'cities', label: '도시' }, { k: 'sol', label: '병력', f: r => r.seen ? fmt(r.sol) : Game.approxN(r.sol) }, { k: 'pw', label: '아군 대비', v: r => r.sol + r.cities * 3000, f: r => { const q = (r.sol + r.cities * 3000) / Math.max(1, myP); return (r.seen ? '' : '약 ') + '×' + q.toFixed(1); } }, { k: 'host', label: '적대', f: r => Math.round(r.host) }, { k: 'fm', label: '명성(교섭)', f: r => r.fm + ' (' + (Game.fameDip(f, r.f) >= 0 ? '+' : '') + Math.round(Game.fameDip(f, r.f) * 100) + '%)' }, { k: 'ally', label: '관계', f: r => r.ally ? '동맹' : '-' }];
    const filt = { aid: r => r.ally, wed: r => !(Game.G.wed || {})[Math.min(f, r.f) + '-' + Math.max(f, r.f)], ally: r => !r.ally, joint: r => r.ally, break: r => r.ally, swap: r => Game.G.offs.some(o => o.st === 'captive' && o.by === r.f && o.f === f), amends: r => Game.grudgeLeft(r.f, f) > 0 };
    const rows = facRows.filter(filt[v] || (() => true)), rec = v === 'ally' || v === 'wed';
    if (v === 'amends') cols.push({ k: 'gr', label: '원한', v: r => Game.grudgeLeft(r.f, f), f: r => Game.grudgeText(r.f, f) }); // 56차
    if (rec && rows.some(r => Game.amendsBonus(r.f, f) > 0)) cols.push({ k: 'am', label: '화해 효과', v: r => Game.amendsBonus(r.f, f), f: r => Game.amendsBonus(r.f, f) > 0 ? '+' + Math.round(Game.amendsBonus(r.f, f) * 100) + '%p (' + Math.ceil(Game.amendsLeft(r.f, f) / 12 * 10) / 10 + '년)' : '-' }); // 57차
    if (rec) { rows.forEach(r => Object.assign(r, allyRec(f, r.f))); rows.sort((a, b) => b.pts - a.pts); cols.push({ k: 'pts', label: '추천', v: r => r.pts, f: r => r.mark }, { k: 'why', label: '근거' }); }
    if (!rows.length) { await msg(v === 'joint' || v === 'break' || v === 'aid' ? '동맹 세력이 없습니다.' : v === 'swap' ? '상대에게 잡힌 아군 포로가 없습니다.' : v === 'amends' ? '우리에게 원한을 품은 세력이 없습니다.' : '대상이 없습니다.'); return; }
    const t = await UI.table('대상 세력' + (rec ? ' — 동맹하면 유리한 상대 순' : ''), cols, rows, rec ? { width: 'min(100%,62em)', text: '추천 근거: 공동의 적 · 국력비 · 우호도 · 신뢰 이력(과거 동맹 파기는 감점) (머리글 탭: 정렬)'+(Game.trustPen(f)>0?' — 우리가 동맹을 깬 이력이 있어 수락률 −'+Math.round(Game.trustPen(f)*100)+'%p (동맹·혼인 동맹·공동작전·원조에 적용)':'')+'' } : {}); if (!t) return; const T = t[0].f, TR = ruler(T);
    if (v === 'break') { if (!await UI.confirm(Game.fname(T) + '과(와)의 동맹을 파기합니까? (신의를 잃습니다)')) return; Game.breakAlly(f, T); Game.addHost(f, T, 35); for (const x of Game.facOffs(f)) if (x.giri > 80) x.loy = Math.max(0, x.loy - 3); MapView.redraw(); await msg('동맹을 파기했습니다.'); return; }
    const env = await pickOff(cid, '사자로 보낼 무장', { cols: ['n', 'c', 'i', 'sk'] }); if (!env) return;
    const myPow = Game.facSol(f) + Game.facCities(f).length * 3000, thPow = Game.facSol(T) + Game.facCities(T).length * 3000;
    if (v === 'aid') {
      const rich = Game.facCities(T).sort((a, b) => b.gold - a.gold)[0];
      const pa = clamp(0.3 + S(env, 'c') / 200 - Game.hostile(f, T) / 200 + (rich && rich.gold > 2000 ? 0.15 : -0.2) - Game.trustPen(f) - Game.grudgePen(T, f), 0.05, 0.9);
      await advise(cid, pa); done(env);
      if (!rich || !chance(pa)) { Audio8.sfx('err'); await UI.msg(TR.n + josa(TR.n, '은/는').slice(TR.n.length) + ' "우리도 여유가 없소" 하며 원조를 거절했습니다.', { o: TR }); return; }
      const g = Math.min(1000, Math.floor(rich.gold * 0.2)), rc = Math.min(10000, Math.floor(rich.rice * 0.15));
      rich.gold -= g; rich.rice -= rc; c.gold += g; c.rice += rc; Game.addHost(f, T, 5);
      Audio8.sfx('coin'); await UI.msg(Game.fname(T) + '에서 원조 물자가 도착했습니다!\n금 ' + fmt(g) + ', 쌀 ' + fmt(rc), { o: TR }); return;
    }
    if (v === 'wed') {
      if (c.gold < 1000) { await msg('혼인 동맹에는 예물로 금 1000이 필요합니다.'); return; }
      const h = Game.hostile(f, T); const pw = clamp(0.25 + S(env, 'c') / 250 + (thPow > myPow ? -0.1 : 0.15) - h / 150 + Game.fameDip(f, T) - Game.trustPen(f) - Game.grudgePen(T, f) + Game.amendsBonus(T, f) + (Game.isAlly(f, T) ? 0.2 : 0) + ((Game.G.emperorTitle[f] || 0) - (Game.G.emperorTitle[T] || 0)) * 0.03, 0.03, 0.85);
      await advise(cid, pw); c.gold -= 1000; done(env);
      if (!chance(pw)) { Game.addHost(f, T, 5); Audio8.sfx('err'); await UI.msg(TR.n + josa(TR.n, '은/는').slice(TR.n.length) + ' 혼담을 정중히 거절했습니다. (예물은 돌려받지 못했습니다)' + trustNote(), { o: TR }); return; }
      Game.G.wed = Game.G.wed || {}; Game.G.wed[Math.min(f, T) + '-' + Math.max(f, T)] = Game.G.turnCount;
      Game.setAlly(f, T, 48); Game.addHost(f, T, -60); Game.G.fame[f] = (Game.G.fame[f] || 0) + 5;
      Audio8.sfx('fanfare'); await UI.msg('양가의 혼례가 성대하게 치러졌습니다!\n' + Game.fname(f) + '과(와) ' + Game.fname(T) + '이(가) 혼인으로 맺어져 4년간 동맹을 맺습니다. (적대 크게 감소, 명성 +5)', { img: 'marriage', o: TR }); MapView.redraw(); return;
    }
    if (v === 'gift') {
      const g = await UI.number('선물할 금', { min: 50, max: c.gold, value: Math.min(c.gold, 300), step: 10 }); if (!g) return;
      c.gold -= g; done(env); const d = Math.round(g / 15 * (0.6 + S(env, 'c') / 100) * (1 + Game.fameDip(f, T) * 2)); Game.addHost(f, T, -d);
      Audio8.sfx('coin'); await UI.msg(Game.fname(T) + '과의 적대심이 ' + d + ' 줄었습니다.', { o: TR }); return;
    }
    if (v === 'amends') { // 56차: 화해 사절 — 금·보물 예물. 표시 성공률 = 실제 성공률(amendsP 하나만 쓴다)
      const rec = Game.grudge(T, f); if (!rec) { await msg('이미 원한이 풀렸습니다.'); return; }
      const tre = Game.G.items.filter(i => i.owner < 0 && i.fac === f), left = Game.grudgeLeft(T, f);
      const way = await UI.menu('화해 사절의 예물', [{ label: '금', value: 'gold' }, { label: '보물', value: 'item', disabled: !tre.length, sub: tre.length ? tre.length + '개 · 금 ' + AMENDS_ITEM + ' 상당' : '창고에 보물 없음' }], { text: Game.fname(T) + ' — ' + Game.grudgeText(T, f) + '\n성공하면 원한 기간이 절반으로 줄고(최소 6개월 단축), 예물이 금 ' + AMENDS_FULL + ' 상당 이상이거나 남은 기간이 1년 이하면 완전히 풀립니다. 실패하면 금은 절반을 잃습니다.' }); if (!way) return;
      let g = 0, it = null;
      if (way === 'gold') { if (c.gold < 100) { await msg('금이 부족합니다. (100 이상)'); return; } g = await UI.number('예물로 보낼 금', { min: 100, max: c.gold, value: Math.min(c.gold, 600), step: 50, extra: x => '성공률 ' + Math.round(amendsP(env, T, f, x) * 100) + '%' + (x >= AMENDS_FULL ? ' · 완전히 풀림' : '') }); if (!g) return; }
      else { it = await UI.menu('예물로 보낼 보물', tre.map(i => ({ label: ITEMS[i.id].n, sub: ITEMS[i.id].k + ' · 성공률 ' + Math.round(amendsP(env, T, f, AMENDS_ITEM) * 100) + '%', value: i }))); if (!it) return; }
      const worth = g + (it ? AMENDS_ITEM : 0), p = amendsP(env, T, f, worth);
      await advise(cid, p); done(env);
      if (await ask(T, Game.fname(f) + '이(가) 화해를 청하며 ' + (it ? '보물 「' + ITEMS[it.id].n + '」' : '금 ' + g) + '을(를) 보냈습니다. 받아들이시겠습니까?', p)) {
        c.gold -= g; C(Game.facCities(T)[0].id).gold += g; if (it) { it.fac = T; }
        const full = worth >= AMENDS_FULL || left <= 12; if (full) rec.until = Game.G.turnCount - 1; else rec.until = Game.G.turnCount + Math.min(left - 6, Math.ceil(left / 2)) ;
        Game.addHost(f, T, -15); Game.setAmends(T, f, full ? 0.06 : 0.04, 24); Audio8.sfx('fanfare'); MapView.invalidate();
        await UI.msg(full ? '지난 일은 잊겠소. 이제 원한은 접어 두겠소.\n(' + Game.fname(T) + '의 원한이 완전히 풀렸습니다. 적대 −15, 2년간 동맹·혼인 동맹 수락률 +6%p)' : '귀공의 성의는 알겠소. 하나 아직 마음이 다 풀린 것은 아니오.\n(' + Game.fname(T) + '의 원한이 ' + Game.grudgeText(T, f) + '으로 줄었습니다. 적대 −15, 2년간 동맹·혼인 동맹 수락률 +4%p)', { o: TR, img: 'alliance' });
      } else { const lost = Math.floor(g / 2); c.gold -= lost; await UI.msg('이제 와서 무슨 낯으로 화해를 청하는가! 사자는 돌려보내라.' + (lost ? '\n(금 ' + lost + ' 손실)' : '') + trustNote(), { o: TR }); }
      return;
    }
    let p = 0, gift = 0;
    if (v === 'ally') { gift = await UI.number('함께 보낼 선물 (금)', { min: 0, max: c.gold, value: Math.min(c.gold, 200), step: 10 }); if (gift === null) return; p = clamp((100 - Game.hostile(f, T)) / 100 * 0.6 + (S(env, 'c') - 50) / 150 + gift / 3000 + Game.fameDip(f, T) - Game.trustPen(f) - Game.grudgePen(T, f) + Game.amendsBonus(T, f) - (TR.amb > 80 && myPow < thPow ? .2 : 0), 0.02, 0.95); }
    if (v === 'joint') {
      const tg = [...new Set(Game.facCities(T).flatMap(x => CITIES[x.id].adj))].filter(j => C(j).f >= 0 && C(j).f !== f && C(j).f !== T);
      if (!tg.length) { await msg('동맹국 인근에 공격 목표가 없습니다.'); return; }
      const tc = await pickCity('공동작전 목표', tg, null, 'auto'); if (tc === null) return;
      p = clamp((Game.hasSk(env, '외교') ? .12 : 0) + 0.5 + (S(env, 'c') - 50) / 120 - Game.hostile(f, T) / 200 + Game.fameDip(f, T) - Game.trustPen(f) - Game.grudgePen(T, f), 0.1, 0.9);
      await advise(cid, p); done(env);
      if (await ask(T, Game.fname(f) + '이(가) ' + CITIES[tc].n + ' 공동 공격을 요청합니다. 응하시겠습니까?', p)) { Game.G.joint.push({ f: T, target: tc, until: Game.G.turnCount + 2 }); Audio8.sfx('ok'); await UI.msg('좋소. 함께 ' + CITIES[tc].n + '을(를) 칩시다.', { o: TR }); }
      else await UI.msg('지금은 어렵소.' + trustNote(), { o: TR });
      return;
    }
    if (v === 'swap') {
      const mine = Game.G.offs.filter(o => o.st === 'captive' && o.by === T && o.f === f);
      const r = await UI.table('돌려받을 아군 무장', Game.offCols(['n', 'w', 'i']), mine); if (!r) return;
      gift = await UI.number('몸값 (금)', { min: 0, max: c.gold, value: Math.min(c.gold, 300), step: 10 }); if (gift === null) return;
      const theirs = Game.G.offs.filter(o => o.st === 'captive' && o.by === f && o.f === T);
      p = clamp((Game.hasSk(env, '외교') ? .12 : 0) + 0.2 + gift / 1500 + theirs.length * 0.25 + (S(env, 'c') - 50) / 150, 0.05, 0.95);
      await advise(cid, p); done(env);
      if (await ask(T, Game.fname(f) + '이(가) ' + r[0].n + '의 반환을 요청합니다 (금 ' + gift + (theirs.length ? ', 포로 교환' : '') + ').', p)) {
        c.gold -= gift; C(Game.facCities(T)[0].id).gold += gift; const o = r[0]; o.st = 'serve'; o.by = -1; o.city = cid; o.done = true;
        if (theirs.length) { const x = theirs[0]; x.st = 'serve'; x.by = -1; x.city = Game.facCities(T)[0].id; }
        Audio8.sfx('ok'); await UI.msg('다시 주군을 모실 수 있게 되었습니다!', { o });
      } else await UI.msg('거절하오.', { o: TR });
      return;
    }
    if (v === 'surr') {
      p = clamp((myPow / Math.max(1, thPow) - 3) / 6 + (100 - TR.amb) / 300 + (S(env, 'c') - 60) / 200 + Game.fameDip(f, T), 0, 0.9);
      if (Game.facCities(T).length > 3) p *= 0.3;
      await advise(cid, p); done(env);
      if (await ask(T, Game.fname(f) + '이(가) 항복을 권고합니다. 받아들이시겠습니까? (세력이 흡수됩니다)', p, true)) {
        Audio8.play('event'); await UI.msg('대세는 이미 기울었소... 항복하겠소.', { o: TR });
        absorb(T, f); return;
      }
      Game.addHost(f, T, 15); await UI.msg('무례하구나! 돌아가 전하라, 끝까지 싸우겠다고!', { o: TR }); return;
    }
    // 동맹
    await advise(cid, p); done(env);
    if (await ask(T, Game.fname(f) + '이(가) 동맹을 청합니다' + (gift ? ' (선물 금 ' + gift + ')' : '') + '. 받아들이시겠습니까?', p)) {
      c.gold -= gift; Game.setAlly(f, T, 36); Game.addHost(f, T, -20); Audio8.sfx('fanfare'); await UI.msg(Game.fname(T) + '과(와) 동맹이 성립했습니다.\n「좋소. 귀국과 동맹을 맺겠소. (3년)」', { o: TR, img: 'alliance' });
    } else { c.gold -= Math.floor(gift / 2); await UI.msg('동맹은 생각이 없소.' + trustNote(), { o: TR }); }
  }
  // 천자에게 금·쌀을 헌상하여 명성과 관직을 얻는다
  const FAME_T = [0, 8, 20, 36, 56, 80, 110, 150, 999];
  async function tribute(cid) {
    const c = C(cid), f = c.f, G = Game.G;
    if (G.emperor < 0) { await msg('한 왕조는 이미 멸망하여 헌상할 천자가 없습니다.'); return; }
    const ef = C(G.emperor).f;
    if (ef >= 0 && ef !== f && !Game.isAlly(f, ef) && Game.hostile(f, ef) > 60) { await msg('천자를 끼고 있는 ' + Game.fname(ef) + '과(와) 적대 중이라 사자가 길을 지날 수 없습니다.'); return; }
    const env = await pickOff(cid, '헌상 사자', { cols: ['n', 'c', 'i', 'sk'] }); if (!env) return;
    const g = await UI.number('헌상할 금 (' + CITIES[G.emperor].n + '의 천자께)', { min: 100, max: c.gold, value: Math.min(c.gold, 500), step: 50, extra: x => '명성 +' + Math.round(x / 100 * (0.7 + S(env, 'c') / 120)) }); if (!g) return;
    c.gold -= g; done(env); if (ef >= 0 && ef !== f) { C(G.emperor).gold += Math.floor(g / 3); Game.addHost(f, ef, -3); }
    const d = Math.round(g / 100 * (0.7 + S(env, 'c') / 120)); G.fame[f] = (G.fame[f] || 0) + d;
    const old = G.emperorTitle[f] || 0; let nt = old; while (nt < 7 && G.fame[f] >= FAME_T[nt + 1]) nt++;
    Audio8.sfx('coin');
    if (nt > old) { G.emperorTitle[f] = nt; for (const o of Game.facOffs(f)) o.loy = Math.min(100, o.loy + 2); Audio8.play('event'); await UI.msg('천자께서 크게 기뻐하시어 ' + ruler(f).n + '에게 「' + Game.TITLES[nt] + '」의 관직을 내리셨습니다!\n(군주 매력 +' + (nt - old) * 2 + ', 무장 충성 +2)', { img: 'emperor', o: ruler(f) }); }
    else await UI.msg('헌상을 마쳤습니다. 명성 +' + d + ' (다음 관직까지 ' + Math.max(0, FAME_T[old + 1] - G.fame[f]) + ')', { o: env });
  }
  async function relations(f) {
    const G = Game.G;
    await UI.table('외교 관계', [{ k: 'n', label: '세력' }, { k: 't', label: '관직' }, { k: 'r', label: '관계' }, { k: 'h', label: '적대' }, { k: 'j', label: '공동작전' }],
      G.factions.filter(x => x.alive && x.id !== f).map(x => { const k = Math.min(f, x.id) + '-' + Math.max(f, x.id); return { n: Game.fname(x.id), t: Game.TITLES[G.emperorTitle[x.id] || 0], r: Game.isAlly(f, x.id) ? '동맹 (' + G.ally[k] + '개월)' : Game.hostile(f, x.id) >= 70 ? '적대' : '중립', h: Math.round(Game.hostile(f, x.id)), j: G.joint.filter(j => j.f === x.id && j.until >= G.turnCount).map(j => CITIES[j.target].n).join(',') || '-' }; }), { view: () => { } });
  }
  let lastP = null; // 시험용: 마지막 교섭의 수락률
  async function ask(T, text, p, hard) { // 상대가 인간이면 직접 묻기
    lastP = p;
    if (Game.F(T).human) return UI.confirm('[' + Game.fname(T) + ' 플레이어에게]\n' + text, { o: ruler(T) });
    return chance(p);
  }
  function absorb(T, f) {
    const G = Game.G;
    for (const c of G.cities) if (c.f === T) { c.f = f; c.deleg = false; }
    for (const o of G.offs) if (o.f === T && o.st === 'serve') { o.f = f; o.loy = rnd(45, 75); if (o.role === 'r') { o.role = o.w > o.i ? 'g' : 's'; o.loy = 60; } }
    for (const it of G.items) if (it.fac === T) it.fac = f;
    G.factions[T].alive = false; for (const k in G.ally) if (k.split('-').includes(String(T))) delete G.ally[k];
    for (const c of G.cities) if (c.f === f) Game.fixGov(c.id);
    MapView.invalidate();
  }
  // ===================== 계략 =====================
  async function scheme(cid) {
    const c = C(cid), f = c.f;
    const v = await UI.menu('계략', [{ label: '이간', value: 'rift', sub: '충성 저하' }, { label: '유언비어', value: 'rumor', sub: '민심 교란' }, { label: '선동', value: 'incite', sub: '반란 유도' }, { label: '매수', value: 'bribe', sub: '금으로 회유' }, { label: '방화', value: 'arson', sub: '군량·방어 소각' }, { label: '밀정', value: 'spy', sub: '정보 수집 1년' }, { label: '내응 공작', value: 'mole', sub: '전투 시 배신' }, { label: '암살', value: 'kill', sub: '금 500·고위험' }], { cols: 4 });
    if (!v) return;
    const near = new Set(); for (const j of CITIES[cid].adj) { near.add(j); for (const k of CITIES[j].adj) near.add(k); }
    const tgs = [...near].filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f));
    if (!tgs.length) { await msg('계략을 걸 수 있는 적 도시가 근처(2칸 이내)에 없습니다.'); return; }
    const t = await pickCity('계략 대상 도시', tgs, null, 'auto'); if (t === null) return;
    const T = C(t), tf = T.f;
    const o = await pickOff(cid, '계략을 실행할 무장', { cols: ['n', 'i', 'c', 'w', 'sk'] }); if (!o) return;
    const defI = Math.max(30, ...Game.serving(t).map(x => S(x, 'i')));
    const base = clamp(0.35 + (S(o, 'i') - defI) / 100, 0.03, 0.9);
    let target = null;
    if (v === 'rift' || v === 'bribe' || v === 'mole' || v === 'kill') {
      const list = Game.serving(t).filter(x => (v === 'kill' || x.role !== 'r') && x.secret !== f && (v === 'kill' || !Game.kin(x))); if (!list.length) { await msg('대상 무장이 없습니다.'); return; }
      const r = await UI.table('대상 무장', Game.offCols(['n', 'w', 'i', 'loy', 'sol']), list); if (!r) return; target = r[0];
    }
    if (v === 'incite') { target = T.gov >= 0 ? O(T.gov) : null; if (!target || target.role === 'r') { await msg('그 도시는 군주가 직접 다스리고 있어 선동할 수 없습니다.'); return; } }
    let gold = 0;
    if (v === 'kill') {
      if (c.gold < 500) { await msg('암살에는 금 500이 필요합니다.'); return; }
      const guard = Math.max(S(target, 'w'), ...Game.serving(t).filter(x => x !== target).map(x => S(x, 'w') * 0.8));
      const pk = clamp(0.12 + (S(o, 'w') + S(o, 'i')) / 600 - guard / 400 - (target.role === 'r' ? 0.12 : 0), 0.02, 0.45);
      await advise(cid, pk);
      if (!await UI.confirm(target.n + '을(를) 암살합니까?\n실패하면 ' + o.n + '이(가) 붙잡히거나 목숨을 잃을 수 있고, 세력간 적대가 크게 오릅니다.', { o: target })) return;
      c.gold -= 500; done(o); Game.addHost(f, tf, 30);
      if (chance(pk)) { Audio8.sfx('ok'); await UI.msg('달 없는 밤, 자객이 ' + CITIES[t].n + '의 담장을 넘었습니다...\n' + target.n + ' 암살에 성공했습니다!', { img: 'assassin', o: target }); await Game.killOfficer(target, '암살', false); MapView.invalidate(); return; }
      Audio8.sfx('err');
      if (chance(0.5)) { o.st = 'captive'; o.by = tf; o.city = t; await UI.msg('자객이 발각되었습니다! ' + o.n + '이(가) ' + Game.fname(tf) + '에게 붙잡혔습니다.', { img: 'assassin', o }); }
      else if (chance(0.4) && o.role !== 'r') { await UI.msg('자객이 발각되어 ' + o.n + '이(가) 목숨을 잃었습니다...', { img: 'assassin', o }); await Game.killOfficer(o, '암살 실패', false); }
      else await UI.msg('호위병에게 들켜 암살은 실패했지만, ' + o.n + '은(는) 간신히 빠져나왔습니다.', { img: 'assassin', o });
      return;
    }
    if (v === 'spy') { gold = Math.min(c.gold, 100); if (c.gold < 100) { await msg('밀정을 보내려면 금 100이 필요합니다.'); return; } }
    if (v === 'bribe' || v === 'mole') { gold = await UI.number(v === 'mole' ? '내응 공작에 쓸 금' : '매수에 쓸 금', { min: 100, max: c.gold, value: Math.min(c.gold, 500), step: 10 }); if (!gold) return; }
    const spyB = Game.hasSk(o, '첩보') ? .12 : 0;
    const p0 = v === 'spy' ? clamp(0.55 + (S(o, 'i') - defI) / 120, 0.2, 0.95) : v === 'mole' ? clamp(gold / (target.loy * 30 + 400) * (1 - target.giri / 120) + (S(o, 'i') - 60) / 300, 0.01, 0.8) : v === 'rift' ? base * (1.2 - target.loy / 120) + 0.1 : v === 'rumor' ? base + 0.1 : v === 'incite' ? base * ((100 - target.loy) / 60) * (target.amb / 100) : v === 'bribe' ? clamp(gold / (target.loy * 25 + 300) * (1 - target.giri / 130), 0.01, 0.85) : base;
    const p = clamp(p0 + spyB, 0, 0.97);
    await advise(cid, clamp(p, 0, 1)); done(o); if (gold) c.gold -= gold;
    if (v !== 'spy') Game.addHost(f, tf, 6);
    const ok = chance(clamp(p, 0, 0.95));
    if (!ok) { Audio8.sfx('err'); await UI.msg('계략이 간파당했습니다...', { o }); return; }
    Audio8.sfx('ok');
    if (v === 'spy') { Game.G.spies[f + '-' + t] = 12; const T2 = C(t); await UI.msg(CITIES[t].n + '에 밀정을 심었습니다. 앞으로 1년간 이 도시의 정보가 보고됩니다.\n금 ' + fmt(T2.gold) + ' 쌀 ' + fmt(T2.rice) + ' 병사 ' + fmt(Game.citySol(t)) + ' 방어 ' + T2.def + '\n무장: ' + Game.serving(t).map(x => x.n + '(' + x.loy + ')').join(', '), { img: 'spy', o }); MapView.invalidate(); return; }
    if (v === 'mole') { target.secret = f; await UI.msg(target.n + josa(target.n, '이/가').slice(target.n.length) + ' 은밀히 내응을 약속했습니다.\n' + CITIES[t].n + '을(를) 공격하면 전투 중에 아군으로 돌아섭니다.', { img: 'scheme', o: target }); return; }
    if (v === 'rift') { const d = rnd(6, 16); target.loy = Math.max(0, target.loy - d); await UI.msg(target.n + '의 충성이 ' + d + ' 떨어졌습니다. (현재 ' + target.loy + ')', { o }); }
    if (v === 'rumor') { const d = rnd(8, 18); T.loy = Math.max(0, T.loy - d); for (const x of Game.serving(t)) if (x.role !== 'r') x.loy = Math.max(0, x.loy - rnd(0, 4)); await UI.msg(CITIES[t].n + '에 유언비어가 퍼져 민충이 ' + d + ' 떨어졌습니다.', { o }); }
    if (v === 'incite') { await Game.rebel(target); await UI.msg(target.n + '이(가) 선동에 넘어가 ' + CITIES[t].n + '에서 독립했습니다!', { o: target }); }
    if (v === 'bribe') { join(target, f, cid, rnd(40, 60)); await UI.msg('귀공의 성의에 감복했소. 이제부터 함께하겠소.', { o: target }); }
    if (v === 'arson') { const r = Math.floor(T.rice * rnd(15, 35) / 100), d = Math.floor(T.def * rnd(10, 25) / 100); T.rice -= r; T.def -= d; Audio8.sfx('fire'); await UI.msg(CITIES[t].n + '의 창고에 불을 질렀습니다! 쌀 -' + fmt(r) + ', 방어 -' + d, { o }); }
    MapView.invalidate();
  }
  // ===================== 상인 =====================
  // 특산물·시세: 북방(위도 36 이상)은 군마, 남방(31 미만)은 쌀, 그 사이는 노·강노가 특산(해당 도시에서 20% 싸게 구입). 시세는 달마다 변동
  const SPEC = cid => { const lat = CITIES[cid].lat; return lat >= 36 ? 'horse' : lat < 31 ? 'rice' : (cid % 2 ? 'xbow' : 'sxbow'); };
  const SPEC_N = { horse: '군마', rice: '쌀', xbow: '노', sxbow: '강노' };
  const idx = k => ((Game.G.mkt || {})[k]) || 1;
  const trend = k => { const p = (Game.G.mktP || {})[k] || 1, d = idx(k) - p; return d > .02 ? '▲' : d < -.02 ? '▼' : '─'; };
  function price(k, cid) { return Math.round({ horse: 700, xbow: 500, sxbow: 900 }[k] * idx(k) * (cid !== undefined && SPEC(cid) === k ? .8 : 1) / 10) * 10; }
  function hint() { const o = []; const M = Game.G.mkt || {}; const nm = { rice: '쌀', horse: '군마', xbow: '노', sxbow: '강노' }; for (const k of ['rice', 'horse', 'xbow', 'sxbow']) { const m = M[k] || 1; if (m >= 1.15) o.push(nm[k] + ' 비쌈' + (k === 'rice' ? '→팔 때' : '→구입 보류')); else if (m <= .88) o.push(nm[k] + ' 쌈→' + (k === 'rice' ? '사 둘 때' : '살 때')); } return o.length ? o.join(' · ') : '시세 안정'; }
  function ricePrice(cid) { const m = Game.G.month, base = m >= 9 && m <= 11 ? 4 : m === 12 || m <= 3 ? 6 : 9; return Math.max(2, Math.round(base * idx('rice') * (cid !== undefined && SPEC(cid) === 'rice' ? .8 : 1))); } // 금/100섬
  async function merchant(cid) {
    const c = C(cid);
    if (!c.market) { await msg('이 도시에는 상인이 없습니다. (상인이 있는 도시: ' + CITIES.filter(x => Game.C(x.id).market && Game.C(x.id).f === c.f).map(x => x.n).join(', ') + ')'); return; }
    const pr = ricePrice(cid), sp = SPEC(cid);
    { const G = Game.G; G.flags.merchY = G.flags.merchY || {}; if (G.flags.merchY[cid] !== G.year) { G.flags.merchY[cid] = G.year; await UI.msg('상인이 반갑게 맞이합니다. 「좋은 물건 많습니다요, 나리!」', { img: 'merchant', auto: 1600 }); } }
    const tg = k => (sp === k ? ' ★특산' : '') + ' ' + trend(k), pg = k => '금 ' + price(k, cid) + '/부대 (기준 ' + { xbow: 500, sxbow: 900, horse: 700 }[k] + ')' + tg(k);
    const v = await UI.menu('상인 (쌀 100섬 = 금 ' + pr + ') — ' + hint(), [{ label: '쌀 구입', value: 'buy', sub: '금 ' + pr + '/100섬' + tg('rice') }, { label: '쌀 매각', value: 'sell', sub: '금 ' + Math.round(pr * .8 * 10) / 10 + '/100섬' }, { label: '노 구입', value: 'xbow', sub: pg('xbow') }, { label: '강노 구입', value: 'sxbow', sub: pg('sxbow') }, { label: '군마 구입', value: 'horse', sub: pg('horse') }, { label: '무구 정비', value: 'arms', sub: '무장도↑' }], { cols: 3, text: CITIES[cid].n + ' 특산: ' + SPEC_N[sp] + ' (20% 저렴) · 시세 변동: 달마다 ▲오름 ▼내림\n보유: 노 ' + c.xbow + ' / 강노 ' + c.sxbow + ' / 군마 ' + c.horse });
    if (!v) return;
    if (v === 'buy') { const mx = Math.floor(c.gold / pr) * 100; if (mx < 100) { await msg('금이 부족합니다.'); return; } const n = await UI.number('구입할 쌀', { min: 100, max: mx, value: Math.min(mx, 5000), step: 100, unit: '섬', extra: x => '금 ' + fmt(x / 100 * pr) }); if (!n) return; c.gold -= Math.ceil(n / 100 * pr); c.rice += n; Audio8.sfx('coin'); UI.toast('쌀 ' + fmt(n) + ' 구입'); return; }
    if (v === 'sell') { if (c.rice < 100) { await msg('쌀이 부족합니다.'); return; } const n = await UI.number('매각할 쌀', { min: 100, max: Math.floor(c.rice / 100) * 100, value: Math.min(Math.floor(c.rice / 100) * 100, 5000), step: 100, unit: '섬', extra: x => '금 +' + fmt(Math.floor(x / 100 * pr * 0.8)) }); if (!n) return; c.rice -= n; c.gold += Math.floor(n / 100 * pr * 0.8); Audio8.sfx('coin'); UI.toast('쌀 ' + fmt(n) + ' 매각'); return; }
    if (v === 'arms') {
      const o = await pickOff(cid, '무구를 정비할 부대', { all: true, filter: x => x.sol > 0 && x.arms < 100, cols: ['n', 'sol', 'arms'] }); if (!o) return;
      const cost = Math.ceil(o.sol / 100) * 3;
      const n = await UI.number(o.n + ' 무장도 올리기 (현재 ' + o.arms + ')', { min: 1, max: Math.min(100 - o.arms, Math.floor(c.gold / cost)), value: Math.min(10, 100 - o.arms), step: 1, extra: x => '금 ' + fmt(x * cost) }); if (!n) return;
      c.gold -= n * cost; o.arms += n; Audio8.sfx('coin'); UI.toast(o.n + ' 무장도 ' + o.arms); return;
    }
    const pri = price(v, cid), mx = Math.floor(c.gold / pri);
    if (mx < 1) { await msg('금이 부족합니다.'); return; }
    const n = await UI.number({ xbow: '노', sxbow: '강노', horse: '군마' }[v] + ' 구입 (1개 = 1부대 장비)', { min: 1, max: Math.min(mx, 20), value: 1, step: 1, extra: x => '금 ' + fmt(x * pri) }); if (!n) return;
    c.gold -= n * pri; c[v] += n; Audio8.sfx('coin'); UI.toast('구입 완료');
  }
  // ===================== 정보 =====================
  async function info(cid) {
    const f = C(cid).f;
    const v = await UI.menu('정보', [{ label: '도시 일람', value: 'city' }, { label: '아군 무장', value: 'mine' }, { label: '타국 무장', value: 'theirs' }, { label: '세력 일람', value: 'fac' }, { label: '재야·포로', value: 'free' }, { label: '보물 일람', value: 'items' }, { label: '군주 순위', value: 'rank' }, { label: '연표', value: 'hist', sub: '지나간 사건' }, { label: '명성', value: 'fame', sub: Game.fameTitle(f) }, { label: '월간 보고', value: 'rep', sub: '지난달 보고 전체' }, { label: '무장 비교표', value: 'cmp', sub: '능력·등급·전적·성장 정렬' }, { label: '군량 일괄 수송', value: 'bulk', sub: '부족한 직할 도시' }, { label: '군사 건의', value: 'counsel', sub: '군사의 조언' }, { label: '천하 형세', value: 'balance', sub: '세력 비교' }], { cols: 4 });
    if (v === 'fame') { await fameView(f); return; }
    if (v === 'cmp') { await offCompare(f); return; }
    if (v === 'bulk') { await bulkShip(f); return; }
    if (v === 'rep') { const R = Game.G.lastReport; if (!R) { await msg('아직 보고가 없습니다.'); return; } await UI.table('월간 보고 — ' + R.y + '년 ' + R.m + '월', [{ k: 'i', label: '#' }, { k: 't', label: '내용' }], R.list.map((t, i) => ({ i: i + 1, t })), { view: r => Game.reportGo(r.t, false), okLabel: '확인', cancelLabel: '닫기', text: '항목을 탭하면 그 도시로 지도가 이동합니다' }); return; }
    if (v === 'counsel') { await counsel(f); return; }
    if (v === 'balance') { await balance(f); return; }
    if (v === 'rank') { await ranking(f); return; }
    if (v === 'hist') { const H = (Game.G.hist || []).slice().reverse(); if (!H.length) { await msg('아직 기록된 사건이 없습니다.'); return; }
      const r = await UI.table('연표 (탭하면 그림 보기)', [{ k: 'd', label: '날짜', f: h => h.y + '년 ' + (h.m || 1) + '월' }, { k: 't', label: '사건', f: h => h.t }], H, { banner: 'seasons', thumb: h => h.img ? el('img', { class: 'thm ev', alt: '', src: 'assets/img/' + h.img + '.png' }) : el('img', { class: 'thm cas', alt: '', src: UI.itemIcon('서적') }) }); if (r) await UI.msg(r[0].y + '년 ' + r[0].m + '월\n' + r[0].t, { img: r[0].img, noHist: true }); return; }
    if (v === 'city') { const r = await UI.table('도시 일람 (탭하여 상세)', [{ k: 'n', label: '도시', f: c => CITIES[c.id].n }, { k: 'f', label: '세력', f: c => Game.fname(c.f) }, { k: 'gold', label: '금', v: c => Game.known(f, c.id) ? c.gold : -1, f: c => Game.hide(f, c.id, fmt(c.gold)) }, { k: 'rice', label: '쌀', v: c => Game.known(f, c.id) ? c.rice : -1, f: c => Game.hide(f, c.id, fmt(c.rice)) }, { k: 'pop', label: '인구', v: c => c.pop, f: c => fmt(c.pop / 10000) + '만' }, { k: 'sol', label: '병사', v: c => Game.known(f, c.id) ? Game.citySol(c.id) : Game.near(f, c.id) ? Math.round(Game.citySol(c.id) / 1000) * 1000 : -1, f: c => Game.hide(f, c.id, Game.citySol(c.id), x => fmt(Math.round(x / 1000) * 1000)) }, { k: 'loy', label: '민충', v: c => Game.known(f, c.id) ? c.loy : -1, f: c => Game.hide(f, c.id, c.loy) }], Game.G.cities, { width: 'min(100%,56em)', thumb: c => el('img', { class: 'thm cas', alt: '', src: UI.castleIcon(c.f >= 0 ? Game.factionColor(c.f) : '#777', c.pop >= 140000 ? 2 : c.pop >= 60000 ? 1 : 0) }) }); if (r) await cityDetail(r[0].id); }
    if (v === 'mine') await offList(Game.facOffs(f), '아군 무장', ['n', 'role', 'city', 'age', 'w', 'i', 'c', 'l', 'v', 'loy', 'sol', 'tr', 'arms', 'item']);
    if (v === 'theirs') { const cols = Game.offCols(['n', 'fac', 'city', 'age', 'w', 'i', 'c', 'l', 'v', 'loy', 'sol']); await UI.table('타국 무장 (탭하여 상세)', cols, Game.G.offs.filter(o => o.st === 'serve' && o.f !== f), { view: o => { offDetail(o); }, okLabel: '닫기', width: 'min(100%,60em)' }); }
    if (v === 'free') await offList(Game.G.offs.filter(o => o.st === 'free' || o.st === 'captive'), '재야·포로 무장', ['n', 'fac', 'city', 'age', 'w', 'i', 'c'], 'recruit');
    if (v === 'fac') await UI.table('세력 일람', [{ k: 'n', label: '세력' }, { k: 'cities', label: '도시' }, { k: 'offs', label: '무장' }, { k: 'sol', label: '병력', v: r => Game.facSeen(f, r.fid) ? r.sol : Math.round(r.sol / 10000) * 10000, f: r => Game.facSeen(f, r.fid) ? fmt(r.sol) : Game.approxN(r.sol) }, { k: 'gold', label: '금', v: r => Game.facSeen(f, r.fid) ? r.gold : Math.round(r.gold / 10000) * 10000, f: r => Game.facSeen(f, r.fid) ? fmt(r.gold) : Game.approxN(r.gold) }, { k: 'rel', label: '관계' }, { k: 'trust', label: '신의' }, { k: 'gr', label: '원한' }], Game.G.factions.filter(x => x.alive).map(x => ({ gr: Game.grudgeText(x.id, f) ? '상대의 ' + Game.grudgeText(x.id, f) : Game.grudgeText(f, x.id) ? '우리의 ' + Game.grudgeText(f, x.id) : '-', trust: Game.trustText(x.id) || '-', fid: x.id, ruler: x.ruler, n: Game.fname(x.id) + (x.human ? ' (P)' : ''), cities: Game.facCities(x.id).length, offs: Game.facOffs(x.id).length, sol: Game.facSol(x.id), gold: Game.facCities(x.id).reduce((s, c) => s + c.gold, 0), rel: x.id === f ? '자국' : Game.isAlly(f, x.id) ? '동맹' : '적대 ' + Math.round(Game.hostile(f, x.id)) })), { view: () => { }, thumb: r => UI.bannerImg(Game.factionColor(r.fid), Game.portrait(Game.O(r.ruler))) });
    if (v === 'items') await UI.table('보물 일람', [{ k: 'n', label: '보물' }, { k: 'k', label: '종류' }, { k: 'b', label: '효과' }, { k: 'w', label: '소유' }], Game.G.items.map(it => ({ n: ITEMS[it.id].n, k: ITEMS[it.id].k, b: Object.entries(ITEMS[it.id].b).map(([k, v]) => ({ w: '무력', i: '지력', c: '매력', l: '육전', v: '수전' })[k] + '+' + v).join(' '), w: it.owner >= 0 ? O(it.owner).n : it.fac !== undefined ? Game.fname(it.fac) + ' 국고' : '행방불명' })), { view: () => { }, banner: 'emperor', thumb: r => el('img', { class: 'thm cas', alt: '', src: UI.itemIcon(r.k) }) });
  }
  // 군사 건의: 군사(없으면 지력이 가장 높은 무장)가 현재 형세를 보고 시급한 일을 짚어 준다
  function counselData(f) {
    const mine = Game.facCities(f), tips = [];
    const adv0 = (mine.map(c => c.strat >= 0 ? O(c.strat) : null).filter(Boolean).sort((a, b) => S(b, 'i') - S(a, 'i'))[0]) || Game.facOffs(f).filter(o => o.role !== 'r').sort((a, b) => S(b, 'i') - S(a, 'i'))[0] || ruler(f);
    const nm = c => CITIES[c.id].n;
    for (const c of mine) {
      const sv = Game.serving(c.id), sol = Game.citySol(c.id);
      const foes = CITIES[c.id].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f));
      const thr = Math.max(0, ...foes.map(j => War.power(Game.serving(j)))), me = War.power(sv, 1.15 + c.def / 1500);
      if (foes.length && thr > me * 1.1) tips.push([3, nm(c) + '은(는) 인접한 적의 병력이 우리보다 많습니다. 징병하거나 후방에서 증원해야 합니다.']);
      if (c.rice < sol / 50 * 6) tips.push([3, nm(c) + '의 군량이 곧 바닥납니다. 쌀을 수송하거나 상인에게서 사들이십시오.']);
      if (c.loy < 45) tips.push([2, nm(c) + '의 민심이 흉흉합니다. 시혜를 베풀어 민충을 올리십시오.']);
      if (!sv.length) tips.push([3, nm(c) + '에는 지킬 장수가 없습니다. 서둘러 장수를 보내십시오.']);
      if (c.gold > 20000 && !foes.length) tips.push([1, nm(c) + '에 금이 넘칩니다. 내정에 투자하거나 전방으로 수송하십시오.']);
      for (const o of Game.G.offs.filter(o => o.st === 'free' && o.city === c.id)) tips.push([2, nm(c) + '에 재야 무장 ' + o.n + '이(가) 있습니다. 등용을 시도해 보십시오.']);
      if (foes.length) for (const j of foes) { const T = C(j); if (Game.known(f, j) && War.power(Game.serving(j), 1.15 + T.def / 1500) * 1.4 < War.power(sv.filter(o => o.sol > 500)) && sv.some(o => o.sol > 2000)) tips.push([1, CITIES[j].n + '(' + Game.fname(T.f) + ')은(는) 방비가 허술합니다. ' + nm(c) + '에서 출진하면 승산이 있습니다.' + (() => { const a = adv(c.id, clamp(War.power(sv.filter(o => o.sol > 500)) / (War.power(Game.serving(j), 1.15 + T.def / 1500) + 500) / 2.2, 0, 1)); return a ? ' (승산 약 ' + a.pc + '%)' : ''; })()]); }
    }
    { const up = Game.facOffs(f).filter(o => Game.rankOk(o)); if (up.length) tips.push([2, '공적을 쌓은 ' + up.slice(0, 3).map(o => o.n).join(', ') + (up.length > 3 ? ' 외 ' + (up.length - 3) + '명' : '') + '에게 관직을 내릴 수 있습니다. (인사 → 관직)']); }
    const lowLoy = Game.facOffs(f).filter(o => o.role !== 'r' && o.loy < 50);
    if (lowLoy.length) tips.push([2, '충성이 낮은 무장이 ' + lowLoy.length + '명 있습니다. (' + lowLoy.slice(0, 3).map(o => o.n).join(', ') + ') 포상이나 관직으로 달래십시오.']);
    return { tips, adv0 };
  }
  async function counsel(f) {
    const { tips, adv0 } = counselData(f);
    tips.sort((a, b) => b[0] - a[0]);
    const rows = tips.slice(0, 8).map((t, i) => ({ i: i + 1, p: t[0] >= 3 ? '시급' : t[0] === 2 ? '중요' : '참고', t: fixJosa(t[1]) }));
    if (!rows.length) { await UI.msg('주공, 지금은 특별히 급한 일이 없습니다. 내실을 다지며 때를 기다리십시오.', { o: adv0 }); return; }
    await UI.msg('주공, 현재 형세를 살펴보니 건의드릴 일이 ' + rows.length + '가지 있습니다.', { o: adv0, auto: 1600 });
    await UI.table('군사 건의 — ' + adv0.n, [{ k: 'i', label: '#' }, { k: 'p', label: '중요도' }, { k: 't', label: '건의' }], rows, { banner: 'council', view: () => { }, okLabel: '닫기' });
  }
  // 천하 형세: 세력별 도시·병력·장수 비율을 막대로 비교
  async function balance(f) {
    const G = Game.G, al = G.factions.filter(x => x.alive), totC = G.cities.length;
    const rows = al.map(x => { const seen = Game.facSeen(f, x.id), o = Game.facOffs(x.id).length, sol = Game.facSol(x.id); return { fid: x.id, n: Game.fname(x.id) + (x.human ? ' (P)' : ''), c: Game.facCities(x.id).length, seen, o: seen ? o : Math.max(5, Math.round(o / 5) * 5), oReal: o, sol: seen ? sol : Math.round(sol / 10000) * 10000 }; }).sort((a, b) => b.c - a.c || b.sol - a.sol); // 첩보가 없는 세력의 병력·장수는 대략값(49차)
    const maxS = Math.max(1, ...rows.map(r => r.sol)), maxC = Math.max(1, ...rows.map(r => r.c));
    const bar = (v, m) => '▮'.repeat(Math.max(v > 0 ? 1 : 0, Math.round(v / m * 12))) + '▯'.repeat(12 - Math.max(v > 0 ? 1 : 0, Math.round(v / m * 12)));
    const rel = r => r.fid === f ? '아군' : Game.isAlly(f, r.fid) ? '동맹' : Game.hostile(f, r.fid) > 70 ? '적대' : '-';
    await UI.msg('천하의 형세를 한눈에 살펴봅니다.', { img: 'seasons', auto: 1200 });
    await UI.table('천하 형세 (도시 ' + totC + '곳 중 중립 ' + G.cities.filter(c => c.f < 0).length + '곳)', [{ k: 'n', label: '세력' }, { k: 'cb', label: '도시', f: r => r.c + ' ' + bar(r.c, maxC), v: r => r.c }, { k: 'sb', label: '병력', f: r => bar(r.sol, maxS), v: r => r.sol }, { k: 'o', label: '장수', f: r => r.seen ? r.o : '약 ' + r.o }, { k: 'rel', label: '관계', f: rel }], rows, { banner: 'ranking', view: () => { }, okLabel: '닫기' });
  }
  async function ranking(f) {
    const G = Game.G;
    const rows = G.factions.filter(x => x.alive).map(x => { const ru = O(x.ruler); const cs = Game.facCities(x.id); const sol = Game.facSol(x.id), gold = cs.reduce((s, c) => s + c.gold, 0), fame = Math.round(G.fame[x.id] || 0); return { trust: Game.trustText(x.id) || '-', f: x.id, n: ru.n + (x.human ? ' (P)' : ''), t: Game.TITLES[G.emperorTitle[x.id] || 0], cities: cs.length, offs: Game.facOffs(x.id).length, sol, gold, fame, age: Game.age(ru), score: Math.round(cs.length * 120 + sol / 80 + gold / 60 + fame * 6 + Game.facOffs(x.id).length * 15 + (G.emperorTitle[x.id] || 0) * 40) }; }).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => r.rank = i + 1);
    await UI.msg('천하의 형세를 살펴봅니다.', { img: 'ranking', auto: 1400 });
    await UI.table('군주 순위', [{ k: 'rank', label: '순위' }, { k: 'n', label: '군주' }, { k: 'age', label: '나이' }, { k: 't', label: '관직' }, { k: 'cities', label: '도시' }, { k: 'offs', label: '무장' }, { k: 'sol', label: '병력', v: r => Game.facSeen(f, r.f) ? r.sol : Math.round(r.sol / 10000) * 10000, f: r => Game.facSeen(f, r.f) ? fmt(r.sol) : Game.approxN(r.sol) }, { k: 'fame', label: '명성' }, { k: 'trust', label: '신의' }, { k: 'score', label: '국력', v: r => Game.facSeen(f, r.f) ? r.score : Math.round(r.score / 100) * 100, f: r => Game.facSeen(f, r.f) ? r.score : '약 ' + fmt(Math.round(r.score / 100) * 100) }], rows, { view: () => { }, width: 'min(100%,58em)' });
  }
  const OFF_FILTERS = [{ label: '전체', fn: () => true }, { label: '무관', fn: o => Game.offSeen(o) && S(o, 'w') >= S(o, 'i') }, { label: '문관', fn: o => Game.offSeen(o) && S(o, 'i') > S(o, 'w') }, { label: '행동 가능', fn: o => o.st === 'serve' && !o.done }, { label: '충성<70', fn: o => o.st === 'serve' && o.role !== 'r' && o.loy < 70 }, { label: '무력 80+', fn: o => S(o, 'w') >= 80 }, { label: '지력 80+', fn: o => S(o, 'i') >= 80 }];
  async function offList(list, title, cols, banner) { await UI.table(title + ' (머리글 탭: 정렬 · 행 탭: 상세)', Game.offCols(cols), list, { banner, view: o => { offDetail(o); }, okLabel: '닫기', width: 'min(100%,60em)', filters: list.length > 8 ? OFF_FILTERS : null }); }
  // 성장 추이 그래프(44차): 1월마다 쌓은 능력 기록 + 현재 값을 도트풍 꺾은선으로 그린다 (캔버스 176x72, 이모지·외부 글꼴 의존 없음)
  function growthChart(o) {
    const G = Game.G, pts = (o.gh || []).map(p => p.slice()), cur = [G.year, o.w, o.i, o.c, o.l, o.v];
    if (pts.length && pts[pts.length - 1][0] === G.year) pts[pts.length - 1] = cur; else pts.push(cur);
    if (pts.length < 2) return el('span', { style: 'font-size:.85em;color:#bcd;grid-column:2 / -1' }, '2년 이상 기록되면 그래프가 나타납니다 (1월마다 기록)');
    const NM = ['무력', '지력', '매력', '육전', '수전'], CL = ['#ff6a5a', '#6ab4ff', '#8de06a', '#ffd23a', '#5ce0e0'], W = 176, H = 72, L = 18, R = 6, T = 6, B = 12;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = 'width:100%;max-width:20em;image-rendering:pixelated;background:#0a1030;border:2px solid #3a4aa0;display:block';
    const g = cv.getContext('2d'); g.fillStyle = '#0a1030'; g.fillRect(0, 0, W, H);
    let lo = 999, hi = 0; for (const p of pts) for (let k = 1; k <= 5; k++) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); }
    lo = Math.max(0, lo - 4); hi = Math.min(120, hi + 4); if (hi - lo < 10) { hi += 5; lo = Math.max(0, lo - 5); }
    const X = i => Math.round(L + (W - L - R) * (pts.length === 1 ? 0 : i / (pts.length - 1))), Y = v => Math.round(T + (H - T - B) * (1 - (v - lo) / (hi - lo)));
    g.font = '8px monospace'; g.textBaseline = 'middle'; g.fillStyle = '#7f8fd0'; g.strokeStyle = '#1c2a70'; g.lineWidth = 1;
    for (let q = 0; q <= 3; q++) { const v = Math.round(lo + (hi - lo) * q / 3), y = Y(v) + .5; g.beginPath(); for (let x = L; x < W - R; x += 4) { g.moveTo(x, y); g.lineTo(x + 2, y); } g.stroke(); g.textAlign = 'right'; g.fillText(String(v), L - 3, y); }
    g.textAlign = 'center'; g.textBaseline = 'top'; pts.forEach((p, i) => { if (pts.length <= 4 || i % 2 === pts.length % 2 || i === pts.length - 1) g.fillText(String(p[0]).slice(-2), X(i), H - B + 3); });
    const chg = [], dd = k => cur[k] - pts[0][k];
    for (let k = 1; k <= 5; k++) { const ch = dd(k) !== 0; g.strokeStyle = CL[k - 1]; g.fillStyle = CL[k - 1]; g.lineWidth = ch ? 2 : 1; g.globalAlpha = ch ? 1 : .45; g.beginPath(); pts.forEach((p, i) => { const x = X(i), y = Y(p[k]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); pts.forEach((p, i) => g.fillRect(X(i) - 1, Y(p[k]) - 1, 3, 3)); g.globalAlpha = 1; chg.push(el('span', { style: 'color:' + CL[k - 1] + ';white-space:nowrap' }, NM[k - 1] + ' ' + cur[k] + (ch ? '(' + (dd(k) > 0 ? '+' : '') + dd(k) + ')' : ''))); }
    return el('div', { style: 'grid-column:2 / -1' }, cv, el('div', { style: 'display:flex;flex-wrap:wrap;gap:.2em .7em;font-size:.8em;margin-top:.25em' }, ...chg));
  }
  function offDetail(o, opt) {
    return new Promise(res => {
      const mk = opt && opt.mask !== undefined ? !!opt.mask : !Game.offSeen(o); // 첩보가 없는 타국 무장: 능력·인물평·전적·성장을 가린다(46차, 47차에 모든 화면으로 확대)
      const kv = el('div', { class: 'kv' });
      const add = (k, v) => kv.append(el('b', {}, k), el('span', {}, v));
      add('신분', o.st === 'serve' ? ROLE_NAME[o.role] : { free: '재야', captive: '포로', hidden: '미발견', dead: '사망' }[o.st] || '-'); add('나이', Game.age(o) + '세');
      if (mk) { add('인물평', '? (첩보 또는 밀정이 필요합니다)'); add('전적', '?'); add('성장', '?'); } else { const pf = Game.officerProfile(o); if (pf) add('인물평', pf); const rc = Game.officerRecord(o); if (rc) kv.append(el('b', {}, '전적'), el('span', { style: 'font-size:.9em;white-space:pre-line' }, rc)); if (o.st !== 'unborn') kv.append(el('b', {}, '성장'), growthChart(o)); }
      add('무력', mk ? '?' : S(o, 'w')); add('지력', mk ? '?' : S(o, 'i')); add('매력', mk ? '?' : S(o, 'c')); add('육전', mk ? '?' : S(o, 'l')); add('수전', mk ? '?' : S(o, 'v')); const vf = Game.viewF(), kn = o.st !== 'serve' || o.city < 0 || Game.known(vf, o.city);
      if (o.st === 'serve' && o.d - Game.G.year <= 3) add('천수', o.d - Game.G.year > 0 ? '약 ' + (o.d - Game.G.year) + '년 (노쇠)' : '다했음 — 언제든 쓰러질 수 있음'); if (o.role !== 'r') add('관직', o.rk ? Game.RANK[o.rk] + ' (병력 상한 +' + Game.RANK_SOL[o.rk] + ' · 능력치 +' + Game.RANK_ST[o.rk] + ')' : '없음'); add('공적', o.merit || 0); add('전법', Game.tac(o).length ? Game.tac(o).map(k => k + (Game.tacLv(o, k) ? ' Lv' + Game.tacLv(o, k) : '')).join(' · ') : '없음'); if (o.role === 'r' && Game.heirOk(o.f)) add('후계자', O(Game.F(o.f).heir).n); if (o.role === 'r' && o.f >= 0) add('칭호', Game.fameTitle(o.f) + ' (명성 ' + ((Game.G.fame || {})[o.f] || 0) + ')'); add('특기', Game.sk(o).length ? Game.sk(o).join(' · ') : '없음'); add('건강', o.ill ? '병중 (' + o.ill + '개월)' : '양호'); add('가족', (o.sp ? '혼인' : '미혼') + (o.kids ? ' · 자녀 ' + o.kids : '')); add('충성', o.role === 'r' ? '-' : kn ? o.loy : '?');
      if (o.role === 'r' && o.f >= 0 && Game.trustText(o.f)) add('신의', Game.trustText(o.f) + (Game.F(o.f).human ? ' — 동맹 교섭의 수락률이 낮아집니다' : ' — 동맹 추천에서 감점됩니다'));
      add('병사', kn ? fmt(o.sol) : '?'); add('훈련', o.tr); add('무장도', o.arms); add('소속', Game.fname(o.f)); add('소재', o.city >= 0 ? CITIES[o.city].n : '-'); add('보물', o.item >= 0 ? ITEMS[o.item].n : '없음'); add('상성', o.f >= 0 && Game.F(o.f) ? (o.role === 'r' ? '-' : '주군과 ' + Game.affText(o, O(Game.F(o.f).ruler)) + (Game.kin(o) ? ' (혈족·충성 고정)' : '')) : (Game.viewF() >= 0 ? '우리 주군과 ' + Game.affText(o, O(Game.F(Game.viewF()).ruler)) : '-')); 
      { const og = (Game.G.oaths || []).find(g => g.includes(o.id)); if (og && og.length > 1) add('의형제', og.filter(i => i !== o.id).map(i => O(i).n).join(', ')); }
      { const tc = o.mentor >= 0 && O(o.mentor) && O(o.mentor).st === 'serve' ? O(o.mentor) : null, ss = Game.G.offs.filter(x => x.mentor === o.id && x.st === 'serve'); if (tc) add('스승', tc.n + (tc.city === o.city ? '' : ' (다른 도시 · 성장 중단)')); if (ss.length) add('제자', ss.map(x => x.n + (x.city === o.city ? '' : '(타 도시)')).join(', ')); }
      if (Game.sk(o).length) kv.append(el('b', {}, '특기 효과'), el('span', { style: 'font-size:.85em;white-space:pre-line' }, Game.sk(o).map(k => k + ': ' + Game.SKILL_D[k]).join('\n')));
      const h = UI.custom(el('div', { class: 'ofcard' }, el('div', { class: 'col' }, UI.portraitImg(o), o.rk ? el('div', { style: 'text-align:center' }, UI.rankIcon(o.rk)) : null), kv), { title: o.n, style: { width: 'min(100%,36em)' } });
      h.box.append(el('div', { class: 'mbtns' }, UI.btn('닫기', () => { h.close(); res(); }, 'gold'))); h.cancel = () => { h.close(); res(); };
    });
  }
  async function cityDetail(cid) {
    const c = C(cid);
    const vf = Game.viewF(), H = (v, ap) => Game.hide(vf, cid, v, ap), r1k = v => fmt(Math.round(v / 1000) * 1000);
    const lines = [Game.fname(c.f) + (c.f >= 0 ? ' (' + Game.TITLES[Game.G.emperorTitle[c.f] || 0] + ')' : '') + (Game.G.emperor === cid ? '  ★천자 소재' : '') + (vf >= 0 && Game.G.spies[vf + '-' + cid] ? '  [밀정 ' + Game.G.spies[vf + '-' + cid] + '개월]' : ''), '태수: ' + (c.gov >= 0 ? O(c.gov).n : '-') + '  군사: ' + (c.strat >= 0 ? H(O(c.strat).n) : '-'), '금 ' + H(fmt(c.gold)) + '  쌀 ' + H(fmt(c.rice)) + '  인구 ' + fmt(c.pop), '민충 ' + H(c.loy) + '  토지 ' + c.land + '  치수 ' + c.flood + '  상업 ' + c.comm + '  방어 ' + H(c.def, x => Math.round(x / 50) * 50), '무장 ' + H(Game.serving(cid).length) + '명  병사 ' + H(Game.citySol(cid), r1k) + (c.market ? '  [상인]' : ''), '노 ' + H(c.xbow) + '  강노 ' + H(c.sxbow) + '  군마 ' + H(c.horse)];
    if (c.eng && c.eng.cata + c.eng.cbow + c.eng.ram + (c.eng.mong || 0) + (c.eng.nusun || 0) > 0 && Game.known(vf, cid)) lines.push('병기: 투석기 ' + c.eng.cata + ' · 연노 ' + c.eng.cbow + ' · 충차 ' + c.eng.ram + ' · 몽충 ' + (c.eng.mong || 0) + ' · 누선 ' + (c.eng.nusun || 0) + ' (기술 Lv ' + (c.engLv || 0) + ')');
    if (!Game.known(vf, cid)) lines.push('※ 정보 부족: [계략→밀정]으로 자세히 알 수 있습니다.');
    await UI.msg(lines.join('\n'), { title: CITIES[cid].n, center: true, o: c.gov >= 0 ? O(c.gov) : null });
  }
  // ===================== 위임 / 시스템 =====================
  // 위임 도시별 출진 목표 편집: 표에서 도시(여럿 가능)를 고르면 그 도시들과 맞닿은 적 도시·세력 중에서 목표를 정해 한꺼번에 적용한다
  // 군단 지시: 위임 도시를 군단(제1~4)으로 묶고, 군단 단위로 방침·범위·세부 지시·출진 목표를 한꺼번에 바꾼다 (기존 출진 목표 표를 확장)
  async function corpCmdrPick(sel, k) {
    const f = sel[0].f, FF = Game.F(f), used = new Set(Object.keys(FF.corp || {}).filter(n => +n !== k && Game.corpCmdr(f, +n)).map(n => FF.corp[n].cmdr));
    const o = await pickOff(sel[0].id, '제' + k + '군단장 (통솔·지력·무력이 높을수록 위임 판단이 좋아집니다)', { fac: true, filter: x => x.f === f && x.role !== 'r' && Game.age(x) >= 15 && !used.has(x.id), cols: ['n', 'age', 'l', 'w', 'i', 'c', 'loy'], none: '군단장으로 삼을 무장이 없습니다.' }); if (!o) return;
    FF.corp = FF.corp || {}; (FF.corp[k] = FF.corp[k] || {}).cmdr = o.id; o.loy = Math.min(100, o.loy + 3); Audio8.sfx('gong');
    await UI.msg('제' + k + '군단장에 ' + o.n + josa(o.n, '을/를').slice(o.n.length) + ' 임명했습니다.\n위임 출진 판단 병력비 ×' + Game.cmdrMul(o).toFixed(2) + ' · 군단 안 병력 재배치 한도 ' + (1500 + Math.round(60 * Game.S(o, 'l'))).toLocaleString() + '명/월 (매월 자동)', { o });
  }
  const supOn = (f, k) => !(Game.F(f).corp && Game.F(f).corp[k] && Game.F(f).corp[k].sup === false);
  async function corpDepPick(sel, k) {
    const f = sel[0].f, FF = Game.F(f), cur = Game.corpDeputy(f, k), man = FF.corp && FF.corp[k] && FF.corp[k].dep >= 0;
    const v = await UI.menu('제' + k + '군단장 대리' + (cur ? ' — 현재 ' + cur.n + (man ? ' (수동)' : ' (자동)') : ''), [{ label: '직접 지정', value: 'set', sub: '세력 무장 표에서 고름' }, { label: '자동 (통솔 최고)', value: 'auto', sub: '군단 안에서 통솔이 가장 높은 무장' }], { cols: 1 }); if (!v) return;
    FF.corp = FF.corp || {}; const p = FF.corp[k] = FF.corp[k] || {};
    if (v === 'auto') { delete p.dep; const d = Game.corpDeputy(f, k); UI.toast('대리 자동 지정' + (d ? ': ' + d.n : '')); return; }
    const o = await pickOff(sel[0].id, '제' + k + '군단장 대리 (군단장이 없거나 다른 도시에 있을 때 대신 이끕니다)', { fac: true, filter: x => x.f === f && x.role !== 'r' && Game.age(x) >= 15 && !(Game.corpCmdr(f, k) && Game.corpCmdr(f, k).id === x.id), cols: ['n', 'age', 'l', 'w', 'i', 'c', 'loy'], none: '대리로 삼을 무장이 없습니다.' }); if (!o) return;
    p.dep = o.id; Audio8.sfx('ok'); await msg(o.n + josa(o.n, '을/를').slice(o.n.length) + ' 제' + k + '군단장 대리로 지정했습니다.\n(대리는 위임 판단 보정이 군단장의 절반)', { o });
  }
  async function corpMove(f, k) {
    const r = Game.corpsShift(f, k, true);
    if (!r.length) { await msg('옮길 병력이 없습니다. (군단에 후방 도시와 전선 도시가 함께 있어야 하고, 후방에는 1,500명 이상 남깁니다)'); return; }
    Audio8.sfx('ok'); await msg('제' + k + '군단 병력 재배치\n' + r.map(m => m[0] + ' → ' + m[1] + ' ' + fmt(m[2]) + '명').join('\n') + '\n(후방 쌀 10%를 수송비로 씁니다)');
  }
  async function editTargets(rows) {
    const corpTgt = c => (c.corps && Game.F(c.f).corp && Game.F(c.f).corp[c.corps] && Game.F(c.f).corp[c.corps].tgt) || null; const tn = c => { const t = (c.dgx && c.dgx.tgt) || corpTgt(c); return t ? (t.c !== undefined ? CITIES[t.c].n : Game.fname(t.f) + ' 전체') : '-'; };
    const PN = { bal: '균형', dom: '내정', mil: '군비', def: '방어' }, RN = { weak: '약한 이웃', def: '방어 한정', none: '출진 금지' }, KN = k => k ? '제' + k + '군단' : '미편성';
    const OPT = [['noEng', '병기 제작 금지'], ['noSearch', '인재 탐색 금지'], ['noDraft', '징병 금지'], ['hold', '금 비축']];
    for (;;) {
      const del = rows.filter(c => c.deleg); if (!del.length) return;
      const ks = [...new Set(del.map(c => c.corps || 0))].sort();
      const sm = k => { const l = del.filter(c => (c.corps || 0) === k), c0 = l[0], cm = k ? Game.corpCmdr(c0.f, k) : null, dp = k ? Game.corpDeputy(c0.f, k) : null, dpm = dp && Game.F(c0.f).corp && Game.F(c0.f).corp[k] && Game.F(c0.f).corp[k].dep === dp.id; return (k ? (cm ? '군단장 ' + cm.n + '(통솔 ' + Game.S(cm, 'l') + ') · ' : '군단장 없음 · ') + (dp ? '대리 ' + dp.n + '(통솔 ' + Game.S(dp, 'l') + (dpm ? '' : ' 자동') + ') · ' : '') : '') + l.length + '개 도시 · 방침 ' + (PN[c0.deleg] || '균형') + ' · 범위 ' + (RN[c0.dgx && c0.dgx.range] || '자유') + ' · 목표 ' + tn(c0) + ' · 병력 ' + fmt(l.reduce((a, c) => a + Game.citySol(c.id), 0)) + (l.some(c => (PN[c.deleg] || '균형') !== (PN[c0.deleg] || '균형')) ? ' (방침 혼재)' : ''); };
      const top = await UI.menu('군단 지시 — 위임 도시 ' + del.length + '개', [...ks.map(k => ({ label: KN(k), sub: sm(k), value: 'k' + k })), { label: '도시를 골라 일괄 변경', sub: '표에서 여러 도시를 골라 군단 배정·방침·범위·목표를 정함', value: 't' }], { cols: 1 }); if (!top) return;
      let sel;
      if (top === 't') { sel = await UI.table('도시 선택 (여러 개 선택 가능)', [{ k: 'n', label: '도시', f: c => CITIES[c.id].n }, { k: 'k', label: '군단', f: c => c.corps ? c.corps + '군단' : '-' }, { k: 'd', label: '방침', f: c => PN[c.deleg] || '균형' }, { k: 'r', label: '범위', f: c => RN[c.dgx && c.dgx.range] || '자유' }, { k: 't', label: '목표', f: tn }, { k: 's', label: '병력', f: c => fmt(Game.citySol(c.id)) }], del, { multi: true }); if (!sel || !sel.length) continue; }
      else sel = del.filter(c => (c.corps || 0) === +top.slice(1));
      const lab = top === 't' ? sel.map(c => CITIES[c.id].n).slice(0, 4).join('·') + (sel.length > 4 ? ' 외 ' + (sel.length - 4) : '') : KN(+top.slice(1));
      const w = await UI.menu('변경 항목 — ' + lab + ' (' + sel.length + '개 도시)', [{ label: '군단·방침 일괄 설정', value: 'plan', sub: '군단 배정 · 방침 · 출진 범위 · 세부 지시' }, { label: '출진 목표', value: 'tgt', sub: top === 't' || top === 'k0' ? '공략 우선 도시·세력' : '군단 전체의 공략 우선 도시·세력' }, ...(top !== 't' && top !== 'k0' ? [{ label: '군단장 임명', value: 'cmdr', sub: '능력이 위임 출진 판단에 반영' }, { label: '군단장 대리', value: 'dep', sub: '군단장 부재 시 대신 이끔 (자동: 통솔 최고)' }, { label: '병력 재배치', value: 'mv', sub: '군단 안 후방 병력을 전선 도시로' }, { label: '군량 보급선 ' + (supOn(sel[0].f, +top.slice(1)) ? '● 켬' : '○ 끔'), value: 'sup', sub: '군단 안 군량을 전선 도시로 자동 수송 (손실 10~20%)' }] : [])], { cols: 1 }); if (!w) continue;
      if (w === 'cmdr') { await corpCmdrPick(sel, +top.slice(1)); }
      else if (w === 'dep') { await corpDepPick(sel, +top.slice(1)); }
      else if (w === 'sup') { const FF = Game.F(sel[0].f), k = +top.slice(1); FF.corp = FF.corp || {}; const p = FF.corp[k] = FF.corp[k] || {}; if (p.sup === false) delete p.sup; else p.sup = false; UI.toast(KN(k) + ' 군량 보급선 ' + (p.sup === false ? '끔' : '켬')); }
      else if (w === 'mv') { await corpMove(sel[0].f, +top.slice(1)); }
      else if (w === 'plan') {
        const changes = await Orders.policy(sel,lab,PN,RN,OPT);
        if (!changes) continue;
        for (const c of sel) for (const [key,v] of changes) {
          if (key === 'corps') { if (v) c.corps=v; else delete c.corps; }
          else if (key === 'deleg') c.deleg=v;
          else {
            c.dgx = c.dgx || {};
            if (key === 'range' && v === 'free') delete c.dgx.range;
            else c.dgx[key]=v;
          }
        }
        UI.toast(sel.length+'개 도시 · '+changes.size+'개 지시 변경');
      }
      else {
        const B = new Map(); for (const c of sel) for (const j of new Set([...CITIES[c.id].adj, ...CITIES[c.id].w])) { const T = C(j); if (T.f >= 0 && T.f !== c.f && !Game.isAlly(c.f, T.f)) B.set(j, T.f); }
        if (!B.size) { await msg('고른 도시와 맞닿은 공략할 적 도시가 없습니다.'); continue; }
        const items = [{ label: '지정 안 함', value: 'x' }, ...[...B.keys()].map(j => ({ label: CITIES[j].n, sub: Game.fname(B.get(j)), value: 'c' + j })), ...[...new Set(B.values())].map(fx => ({ label: Game.fname(fx) + ' 전체', sub: '이 세력의 도시를 우선', value: 'f' + fx }))];
        const t = await UI.menu('출진 목표 (' + lab + ')', items, { cols: 2 }); if (!t) continue;
        if (top !== 't' && top !== 'k0') { const FF = Game.F(sel[0].f), k = +top.slice(1); FF.corp = FF.corp || {}; const cp = FF.corp[k] = FF.corp[k] || {}; if (t === 'x') delete cp.tgt; else cp.tgt = t[0] === 'c' ? { c: +t.slice(1) } : { f: +t.slice(1) }; for (const c of sel) if (c.dgx) delete c.dgx.tgt; UI.toast(t === 'x' ? KN(k) + ' 목표 해제' : KN(k) + ' 출진 목표 지정 (맞닿은 도시가 있는 곳에서 우선 공략)'); continue; }
        let n = 0; for (const c of sel) { c.dgx = c.dgx || {}; if (t === 'x') delete c.dgx.tgt; else { const tg = t[0] === 'c' ? { c: +t.slice(1) } : { f: +t.slice(1) }; const adjT = new Set([...CITIES[c.id].adj, ...CITIES[c.id].w]); if (tg.c !== undefined ? adjT.has(tg.c) : [...adjT].some(j => C(j).f === tg.f)) { c.dgx.tgt = tg; n++; } } }
        UI.toast(t === 'x' ? '목표를 해제했습니다 (' + sel.length + '곳)' : '목표 지정: ' + n + '곳 (맞닿지 않은 도시는 제외)');
      }
    }
  }
  async function corpsOrders(f) { const rows = Game.facCities(f); if (!rows.some(c => c.deleg)) { UI.toast('위임한 도시가 없습니다 — 위임 메뉴에서 먼저 도시를 위임하십시오'); return; } await editTargets(rows); }
  async function delegate(cid) {
    const f = C(cid).f;
    const rows = Game.facCities(f);
    const mode = await UI.menu('위임 대상', [{ label: '도시를 골라서 위임', value: 'pick', sub: '표에서 선택' }, { label: '모든 도시 위임 (이 도시 제외)', value: 'allx', sub: '지금 도시만 직접 명령' }, { label: '모든 도시 위임', value: 'all', sub: '전 도시를 태수에게 (위임 중지 단추로 해제)' }, { label: '모든 위임 해제', value: 'none' }, ...(rows.some(c => c.deleg) ? [{ label: '군단 지시', value: 'tgts', sub: '군단 편성·방침·범위·목표를 군단 단위로' }] : [])], { cols: 1 }); if (!mode) return;
    if (mode === 'tgts') { await editTargets(rows); return; }
    const r = mode === 'allx' ? rows.filter(c => c.id !== cid) : mode === 'all' ? [...rows] : mode === 'none' ? [] : await UI.table('위임할 도시 선택 (선택된 도시는 태수가 자동 통치)', [{ k: 'n', label: '도시', f: c => CITIES[c.id].n }, { k: 'gov', label: '태수', f: c => c.gov >= 0 ? O(c.gov).n : '-' }, { k: 'sol', label: '병사', v: c => Game.serving(c.id).reduce((s, o) => s + o.sol, 0), f: c => Game.serving(c.id).reduce((s, o) => s + o.sol, 0).toLocaleString() }, { k: 'gold', label: '금', f: c => c.gold.toLocaleString() }, { k: 'rice', label: '쌀', f: c => c.rice.toLocaleString() }, { k: 'loy', label: '민충', f: c => Math.round(c.loy) }, { k: 'd', label: '상태', v: c => c.deleg ? 1 : 0, f: c => c.deleg ? '위임 · ' + ({ bal: '균형', dom: '내정', mil: '군비', def: '방어' }[c.deleg] || '균형') : '직할' }], rows, { multi: true, preselect: rows.filter(c => c.deleg), min: 0, okLabel: '적용' });
    if (!r) return;
    let pol = 'bal';
    if (r.length) { pol = await UI.menu('위임 방침 (원작의 위임 지시)', [{ label: '균형', value: 'bal', sub: '내정·군비 고르게' }, { label: '내정 중시', value: 'dom', sub: '출진하지 않음' }, { label: '군비 중시', value: 'mil', sub: '징병·훈련·공격' }, { label: '방어 전념', value: 'def', sub: '축성·징병만' }], { cols: 2 }); if (!pol) return; }
    let dgx = {};
    if (r.length) { // 세부 지시: 항목을 눌러 켜고 끈다
      const OPT = [['noEng', '병기 제작 금지', '금을 병기에 쓰지 않음'], ['noSearch', '인재 탐색 금지', '탐색·등용을 하지 않음'], ['noDraft', '징병 금지', '병력을 늘리지 않음'], ['hold', '금 비축', '금 1,500을 남겨 둠']], RG = [['free', '자유', '판단에 맡김'], ['weak', '약한 이웃만', '병력이 1.6배 이상 앞설 때만'], ['def', '방어 한정', '최근 6개월 안에 쳐들어온 세력에게만 반격'], ['none', '출진 금지', '출진하지 않음']];
      const tgtName = () => dgx.tgt ? (dgx.tgt.c !== undefined ? CITIES[dgx.tgt.c].n : Game.fname(dgx.tgt.f) + ' 전체') : '없음';
      const border = () => { const o = new Map(); for (const c of r) for (const j of new Set([...CITIES[c.id].adj, ...CITIES[c.id].w])) { const T = C(j); if (T.f >= 0 && T.f !== c.f && !Game.isAlly(c.f, T.f)) o.set(j, T.f); } return o; };
      for (;;) {
        const v = await UI.menu('위임 세부 지시 (눌러서 켜고 끕니다)', [...OPT.map(([k, n, d]) => ({ label: (dgx[k] ? '✔ ' : '　') + n, sub: d, value: k })), { label: '출진 목표: ' + tgtName(), sub: '지정한 도시·세력을 가능하면 우선 공략 (눌러서 고름)', value: 'tgt' }, { label: '출진 범위: ' + RG.find(x => x[0] === (dgx.range || 'free'))[1], sub: RG.find(x => x[0] === (dgx.range || 'free'))[2] + ' (눌러서 바꿈)', value: 'range' }, { label: '완료', value: 'ok', sub: Object.keys(dgx).filter(k => dgx[k]).length ? '위 지시를 적용' : '세부 지시 없음' }], { cols: 1 });
        if (!v || v === 'ok') break;
        if (v === 'tgt') { const B = border(); if (!B.size) { await msg('위임할 도시 가까이에 공략할 적 도시가 없습니다.'); continue; } const items = [{ label: '지정 안 함', value: 'x' }, ...[...B.keys()].map(j => ({ label: CITIES[j].n, sub: Game.fname(B.get(j)), value: 'c' + j })), ...[...new Set(B.values())].map(fx => ({ label: Game.fname(fx) + ' 전체', sub: '이 세력의 도시를 우선', value: 'f' + fx }))]; const w = await UI.menu('출진 목표 (위임 도시와 맞닿은 적)', items, { cols: 2 }); if (!w) continue; if (w === 'x') delete dgx.tgt; else dgx.tgt = w[0] === 'c' ? { c: +w.slice(1) } : { f: +w.slice(1) }; continue; }
        if (v === 'range') { const i = RG.findIndex(x => x[0] === (dgx.range || 'free')); const n = RG[(i + 1) % RG.length][0]; if (n === 'free') delete dgx.range; else dgx.range = n; continue; } dgx[v] = !dgx[v];
      }
    }
    for (const c of rows) { c.deleg = r.includes(c) ? pol : false; c.dgx = r.includes(c) ? { ...dgx } : null; }
    UI.toast('위임 설정: ' + r.length + '개 도시 · ' + ({ bal: '균형', dom: '내정 중시', mil: '군비 중시', def: '방어 전념' })[pol] + (Object.keys(dgx).some(k => dgx[k]) ? ' · 세부 지시 ' + Object.keys(dgx).filter(k => dgx[k]).length + '개' : '')); Main.refresh(cid);
    if (C(cid).deleg) { await msg('이 도시는 이제 태수가 통치합니다.'); Main.endTurn(); }
  }
  return { _cmp: cmpText, get _lastP() { return lastP; }, corpsOrders, allyRec, bulkShip, offCompare, heirLost, wpIcon, tryRecruit, military, domestic, personnel, diplomacy, scheme, merchant, info, delegate, offDetail, cityDetail, handlePrisoner, monthlyAdvice, lifeWarn, heirm, rankm, join, absorb, war, move, draft, train, dist, trans, drill, price, search, recruit, reward, appoint, ricePrice };
})();
