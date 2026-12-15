'use strict';
// ===== 컴퓨터 군주 AI =====
const AI = (() => {
  const O = id => Game.O(id), C = id => Game.C(id), S = Game.S;
  async function cityTurn(cid) {
    const c = C(cid), f = c.f; if (f < 0) return;
    const dg = (Game.F(f).human && c.deleg && c.dgx) || {}; // 위임 세부 지시 (병기 제작·탐색·징병 금지, 금 비축)
    const ru = O(Game.F(f).ruler);
    const rsv = Game.F(f).human && c.deleg && c.corps && c.deleg !== 'dom' && c.deleg !== 'def' ? Game.corpLeader(f, c.corps, cid) : null; // 출진을 이끌 군단장(대리)은 내정·탐색에 쓰지 않고 남겨 둔다
    const free = () => Game.serving(cid).filter(o => !o.done && o !== rsv);
    for (const o of Game.serving(cid)) if (o.role !== 'r') o.merit = (o.merit || 0) + 1; // 공적: 사람이 명령을 내릴 때마다 +1 받는 것과 같은 속도
    if (!Game.F(f).human && chance(.5)) { const el = Game.serving(cid).filter(o => o.f === f && Game.rankOk(o) && c.gold >= Game.RANK_COST[(o.rk || 0) + 1] + 1200).sort((x, y) => (y.merit || 0) - (x.merit || 0))[0]; if (el) { c.gold -= Game.RANK_COST[(el.rk || 0) + 1]; Game.promote(el); } } // 컴퓨터도 같은 공적 기준·같은 금액으로 관직을 내린다
    const humanView = Game.G.humans.length > 0;
    const D = Game.G.diff; // 1 보통 2 어려움 0 쉬움
    // 1. 재야 등용
    for (const t of dg.noSearch ? [] : Game.G.offs.filter(o => o.st === 'free' && o.city === cid)) {
      const r = free().sort((a, b) => S(b, 'c') - S(a, 'c'))[0]; if (!r) break;
      r.done = true; if (chance(clamp((0.3 + (S(r, 'c') - 50) / 100 + (S(ru, 'c') - 50) / 120) * (1.2 - Game.aff(ru, t) / 100) * Game.fameMul(f), .05, .9))) { Cmd.join(t, f, cid, rnd(60, 85)); }
    }
    // 2. 탐색
    if (!dg.noSearch && free().length > 1 && chance(.25)) { const r = free().sort((a, b) => S(b, 'c') - S(a, 'c'))[0]; r.done = true; const hid = Game.G.offs.filter(o => o.city === cid && o.st === 'hidden'); if (hid.length && chance(.35 + S(r, 'c') / 250)) { const t = pick(hid); t.st = 'free'; if (chance(.6)) Cmd.join(t, f, cid, rnd(60, 85)); } }
    // 3. 군사 판단
    const pol = Game.F(f).human ? (c.deleg === true ? 'bal' : c.deleg) : null;
    if (pol !== 'dom' && pol !== 'def') await military(cid, f, ru, D);
    if (C(cid).f !== f) return;
    // 4. 징병
    const enemyAdj = CITIES[cid].adj.some(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f));
    const reserve = 200 + Game.serving(cid).length * 15 + (dg.hold ? 1500 : 0);
    // 위협 대응: 인접 적이 강하면 후방 도시에서 병력을 불러온다
    if (enemyAdj) {
      const threat = Math.max(0, ...CITIES[cid].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f)).map(j => War.power(Game.serving(j))));
      const mine = War.power(Game.serving(cid), 1.15 + c.def / 1500);
      const humAdj = CITIES[cid].adj.some(j => C(j).f >= 0 && Game.F(C(j).f).human), G0 = Game.G;
      const stage = !Game.F(f).human && G0.duoSince != null && G0.turnCount - G0.duoSince > 48 && !(humAdj && D <= 1); // 후반 대치: 후방 병력을 전선에 집결(플레이어와 접한 전선은 쉬움·보통에서 제외)
      if (threat > mine * 1.1 || (stage && mine < threat * 3)) {
        const rear = CITIES[cid].adj.filter(j => C(j).f === f && !CITIES[j].adj.some(k => C(k).f >= 0 && C(k).f !== f && !Game.isAlly(f, C(k).f)));
        for (const j of rear) { const mv = Game.serving(j).filter(o => !o.done && o.sol > 1000 && o.id !== C(j).gov && o.role !== 'r').slice(0, stage ? 4 : 2); for (const o of mv) { o.city = cid; o.done = true; } if (mv.length) { const r = Math.floor(C(j).rice * .3); C(j).rice -= r; c.rice += r; } }
      }
    }
    for (const o of free().sort((a, b) => (Game.maxSol(b) - b.sol) - (Game.maxSol(a) - a.sol))) {
      if (dg.noDraft || c.gold < reserve + 100 || c.pop < 50000) break;
      if (o.sol >= Game.maxSol(o) * (enemyAdj ? 0.95 : 0.6)) continue;
      const n = Math.floor(Math.min(Game.maxSol(o) - o.sol, (c.gold - reserve) * 10 * (enemyAdj ? .7 : .4), c.pop / 25, (3000 + D * 1000) * (Game.G.duoSince != null && !Game.F(f).human ? 1 + Math.min(Game.G.humans.some(h => Game.F(h).alive) && D <= 1 ? 0.25 : 1, (Game.G.turnCount - Game.G.duoSince) / 100) : 1)) / 100) * 100;
      if (n < 300) continue;
      c.gold -= Math.ceil(n / 10); c.pop -= n; c.loy = Math.max(0, c.loy - Math.ceil(n / c.pop * 300)); o.tr = Math.round((o.tr * o.sol + 30 * n) / (o.sol + n)); o.sol += n; o.done = true;
      if (!chance(.5)) break;
    }
    // 4-2. 병기 제작: 적과 접한 도시가 금에 여유가 있으면 가끔 병기를 만든다 (쉬움·보통에서 플레이어 도시와 접하면 제작 빈도·보유 한도·기술 단계를 낮춘다)
    const humB = CITIES[cid].adj.some(j => C(j).f >= 0 && Game.F(C(j).f).human), soft = humB && D <= 1;
    if (enemyAdj && !Game.G.dbgNoEng && !dg.noEng && c.gold > reserve + 1200 && chance(soft ? .03 : .08)) { const E = War.eng(c), k = pick(CITIES[cid].w.length && chance(.4) ? ['mong', 'nusun'] : ['cata', 'cbow', 'ram']); if (E[k] < (soft ? 3 : 6)) { const mk = free().find(o => Game.hasSk(o, '발명')); c.gold -= Math.round(War.WPN[k].cost * (mk ? .7 : 1)); E[k]++; if (mk) mk.done = true; } }
    if (enemyAdj && !Game.G.dbgNoEng && !dg.noEng && c.gold > reserve + 2500 && (c.engLv || 0) < (soft ? 1 : 2) && chance(soft ? .015 : .03)) { const iv = free().find(o => Game.hasSk(o, '발명')); if (iv) { c.gold -= 600 * ((c.engLv || 0) + 1); c.engLv = (c.engLv || 0) + 1; iv.done = true; } } // 병기 개량
    if (enemyAdj && chance(.05)) { const ro = Game.serving(cid).filter(o => o.sol > 0 && o.role !== 'r'); if (ro.length) War.drillAdd(f, Battle.aiForm(ro), 4); } // 진형 훈련
    // 5. 훈련
    for (const o of free()) if (o.sol > 0 && o.tr < 85) { o.tr = Math.min(100, o.tr + Math.round(6 + S(o, 'l') / 10)); o.done = true; }
    // 6. 내정
    for (const o of free().slice(0, pol === 'mil' ? Math.ceil(free().length / 2) : 99)) {
      if (c.loy < 55 && c.rice > Game.citySol(cid) / 50 * 12 + 2000) { const r = Math.min(c.rice - Game.citySol(cid) / 50 * 10, 3000); if (r > 200) { c.rice -= r; c.loy = Math.min(100, c.loy + Math.round(r * (0.4 + S(o, 'c') / 100) / Math.max(30, c.pop / 3000))); o.done = true; continue; } }
      if (c.gold < reserve + 50) break;
      const amt = Math.min(c.gold - reserve, 150 + D * 100);
      const opts = (pol === 'def' || (pol && enemyAdj && c.def < 400) ? [['def', 0]] : [['land', c.land / 999], ['comm', c.comm / 999], ['flood', c.flood / 100 + 0.1], ['def', c.def / 999 + (enemyAdj ? -0.15 : 0.25)]]).sort((a, b) => a[1] - b[1]);
      const k = opts[0][0]; const I = S(o, 'i'), W = S(o, 'w');
      const d = k === 'flood' ? amt * (0.4 + I / 100) / 25 : k === 'def' ? amt * (0.4 + (W + I) / 200) / 4 : amt * (0.4 + I / 100) / 6;
      c.gold -= amt; c[k] = Math.min(k === 'flood' ? 100 : 999, c[k] + Math.max(1, Math.round(d * Math.max(.15, 1 - c[k] / (k === 'flood' ? 100 : 999) * .7)))); o.done = true;
    }
    // 7. 포상
    for (const o of Game.serving(cid)) if (o.role !== 'r' && o.loy < 70 && c.gold > 600 + (dg.hold ? 1500 : 0)) { c.gold -= 100; o.loy = Math.min(100, o.loy + Math.max(1, Math.round(100 / 12 * (1 - o.loy / 110)))); }
    // 8. 상인
    if (c.market) { mkS('turn'); const need = Game.citySol(cid) / 50 * 12; if (c.rice < need && c.gold > 800 + (dg.hold ? 1500 : 0)) { const g = Math.min(c.gold - 500 - (dg.hold ? 1500 : 0), 1000); c.gold -= g; c.rice += Math.floor(g / Cmd.ricePrice(cid) * 100); mkS('buyNeed'); } else if (c.rice > need * 4 + 30000 && c.gold < 500) { c.rice -= 10000; c.gold += Math.floor(100 * Cmd.ricePrice(cid) * 0.8); mkS('sellExcess'); } else if (Game.G.mkt && Game.G.mkt.rice <= .85 && c.rice < need * 2.5 && c.gold > 1500 + (dg.hold ? 1500 : 0) && chance(.5)) { c.gold -= 600; c.rice += Math.floor(600 / Cmd.ricePrice(cid) * 100); mkS('buyLow'); } else if (Game.G.mkt && Game.G.mkt.rice >= 1.2 && c.rice > need * 2 + 8000 && chance(.5)) { const n = Math.min(5000, Math.floor((c.rice - need * 1.5) / 100) * 100); if (n >= 100) { c.rice -= n; c.gold += Math.floor(n / 100 * Cmd.ricePrice(cid) * 0.8); mkS('sellHigh'); } } if (c.gold > 3000 + (dg.hold ? 1500 : 0) && chance(.3)) { { const k = chance(.5) ? 'horse' : 'xbow', pr = Cmd.price(k, cid); if (pr <= (k === 'horse' ? 700 : 500)) { c[k]++; c.gold -= pr; mkS('equip'); } } } }
    // 9. 후방 → 전방 병력 이동
    const EGc = endgame(f);
    // 낮은 난이도(쉬움·보통)에서는 플레이어와 접한 전선에 '압도' 증원을 몰아주지 않는다
    const humNear = j => D <= 1 && CITIES[j].adj.some(k => C(k).f >= 0 && Game.F(C(k).f).human);
    if (!enemyAdj && chance(EGc.dom ? 1 : Game.G.turnCount > 180 ? .6 : .35)) {
      let front = CITIES[cid].adj.filter(j => C(j).f === f && CITIES[j].adj.some(k => C(k).f >= 0 && C(k).f !== f));
      if (!front.length) { // 깊은 후방: 전선까지의 거리가 더 가까운 아군 이웃 도시로 한 걸음씩 보낸다(대국의 병력이 후방에 묶이지 않도록)
        const dist = {}; let q = Game.G.cities.filter(x => x.f === f && CITIES[x.id].adj.some(k => C(k).f >= 0 && C(k).f !== f)).map(x => x.id); q.forEach(i => dist[i] = 0);
        while (q.length) { const nq = []; for (const i of q) for (const j of CITIES[i].adj) if (C(j).f === f && dist[j] === undefined) { dist[j] = dist[i] + 1; nq.push(j); } q = nq; }
        if (dist[cid] !== undefined) front = CITIES[cid].adj.filter(j => C(j).f === f && dist[j] !== undefined && dist[j] < dist[cid]);
      }
      const lateM = Game.G.turnCount > 120;
      const t0 = front.length ? front.slice().sort((a, b) => Game.serving(a).length - Game.serving(b).length)[0] : null; // 장수가 적은 전방 도시부터 보강
      const dm = EGc.dom && !(t0 !== null && humNear(t0));
      const pool = lateM ? Game.serving(cid).filter(o => o.id !== c.gov && o.role !== 'r' && o.id !== c.strat) : free(); // 후반에는 이번 달 내정을 맡은 장수도 전방으로 보낸다
      let movers = pool.filter(o => o.sol > (dm ? 0 : lateM ? 500 : 2000) && o.id !== c.gov && o.role !== 'r').slice(0, Math.max(0, Game.serving(cid).length - (dm ? 1 : 2)));
      if (!movers.length && t0 !== null && Game.serving(t0).length < 3 && Game.serving(cid).length > 2) movers = free().filter(o => o.id !== c.gov && o.role !== 'r').slice(0, 1); // 병사가 없어도 장수만이라도 전방으로(전방에서 징병)
      if (front.length && movers.length) { const t = t0; const m = movers.slice(0, dm ? 6 : lateM ? 3 : 2); for (const o of m) { o.city = t; o.done = true; } const tr = Math.floor(c.rice * (dm ? 0.5 : 0.3)); c.rice -= tr; C(t).rice += tr; }
    }
    // 빈 이웃 도시 점령
    const empty = CITIES[cid].adj.filter(j => C(j).f < 0);
    if (empty.length && Game.serving(cid).length >= 2 && chance(.85)) {
      const o = free().filter(x => x.id !== c.gov && x.role !== 'r').sort((a, b) => b.sol - a.sol)[0];
      if (o) { const t = pick(empty); C(t).f = f; o.city = t; o.done = true; C(t).gov = o.id; const g = Math.min(Math.floor(c.gold * .2), dg.hold ? Math.max(0, c.gold - 1500) : 1e9), r = Math.floor(c.rice * .2); c.gold -= g; c.rice -= r; C(t).gold += g; C(t).rice += r; MapView.invalidate(); }
    }
    // 10. 외교
    if (!pol && chance(.04)) await diplomacy(cid, f, ru);
    // 11. 계략·인재 빼오기
    if (!pol && chance(.08)) await scheme(cid, f);
    // 12. 천자 헌상 (명성·관직)
    if (!pol && Game.G.emperor >= 0 && c.gold > 2500 && chance(.05)) { const ef = C(Game.G.emperor).f; if (ef < 0 || ef === f || Game.hostile(f, ef) <= 60) { c.gold -= 500; Game.G.fame[f] = (Game.G.fame[f] || 0) + 5; const T = [0, 8, 20, 36, 56, 80, 110, 150]; let t = Game.G.emperorTitle[f] || 0; while (t < 7 && Game.G.fame[f] >= T[t + 1]) t++; const ot = Game.G.emperorTitle[f] || 0; Game.G.emperorTitle[f] = Math.max(ot, t); if (t > ot && Game.G.humans.length) UI.toast(Game.fname(f) + '이(가) 천자께 「' + Game.TITLES[t] + '」의 관직을 받았습니다'); } }
    Game.fixGov(cid);
  }
  const humAtk = { t: -1, n: 0 };
  // 외교 제안 응답: 설정(묻기/항상 거절/유리할 때만 수락)에 따라 플레이어에게 묻지 않고 처리한다. 항복 권고는 자동으로 받아들이지 않는다.
  async function dipOk(kind, f, t, text, opts) {
    const mode = (typeof Main !== 'undefined' && Main.settings && Main.settings.dipl) || 'ask';
    if (mode === 'ask') return await UI.confirm(text, opts);
    const hs = Game.hostile(f, t); let ok = false;
    if (mode === 'fav') ok = kind === 'wed' ? hs <= 35 + Game.fameDip(f, t) * 100 : kind === 'ally' ? hs <= 40 + Game.fameDip(f, t) * 100 : false;
    UI.toast('외교 자동 응답: ' + Game.fname(f) + '의 ' + ({ wed: '혼인', ally: '동맹', sur: '항복 권고' })[kind] + ' 제안 ' + (ok ? '수락' : '거절'));
    return ok;
  }
  const facSolC = {};
  function facSol(f) { const G = Game.G; if (facSolC.t !== G.turnCount) { facSolC.t = G.turnCount; facSolC.v = {}; for (const o of G.offs) if (o.st === 'serve' && o.f >= 0) facSolC.v[o.f] = (facSolC.v[o.f] || 0) + o.sol; } return facSolC.v[f] || 0; }
  const mkS = k => { const S_ = (Game.G.mktStat = Game.G.mktStat || {}); S_[k] = (S_[k] || 0) + 1; }; // 시장 거래 횟수 집계(균형 점검용)
  const facAtk = {}; // 세력별 이번 달 컴퓨터 대상 공격 수(대국은 한 달 공격 횟수 제한)
  // 후반 결착 보조: 압도적 대국(다음 세력의 3배 이상)이면 'dom', 세 세력 이하로 줄어 오래 대치하면 duoAge가 쌓인다
  function endgame(f) {
    const G = Game.G, al = G.factions.filter(x => x.alive);
    const mine = Game.facCities(f).length, other = Math.max(0, ...al.filter(x => x.id !== f).map(x => Game.facCities(x.id).length));
    const dom = al.length >= 2 && other > 0 && mine >= 3 * other && !Game.F(f).human;
    if (al.length <= 3) { if (G.duoSince == null) G.duoSince = G.turnCount; } else if (G.duoSince != null) delete G.duoSince;
    return { dom, duoAge: G.duoSince != null ? G.turnCount - G.duoSince : 0 };
  }
  async function military(cid, f, ru, D) {
    const c = C(cid);
    const EG = endgame(f);
    const joint = Game.G.joint.find(j => j.f === f && j.until >= Game.G.turnCount && CITIES[cid].adj.includes(j.target) && C(j.target).f !== f && C(j.target).f >= 0);
    const tg = [...new Set([...CITIES[cid].adj, ...CITIES[cid].w])].filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f));
    if (!tg.length) return;
    const rg = (Game.F(f).human && c.deleg && c.dgx && c.dgx.range) || 'free'; // 위임 출진 범위: none 출진 금지 / def 반격만 / weak 약한 이웃만 / free
    if (rg === 'none') return;
    const tgtD = (Game.F(f).human && c.deleg && c.dgx && c.dgx.tgt) || (Game.F(f).human && c.deleg && c.corps && Game.F(f).corp && Game.F(f).corp[c.corps] && Game.F(f).corp[c.corps].tgt) || null; // 위임 출진 목표(도시 또는 세력): 가능하면 우선
    const hum = Game.F(f).human; // 위임된 플레이어 도시: 군주는 출진하지 않고 수비 병력을 남긴다
    if (!hum && Game.G.duoSince != null && Game.G.turnCount - Game.G.duoSince > 48 && !tg.some(j => Game.F(C(j).f).human)) { // 후반 대치: 인접한 아군 후방 도시의 정예를 모아 다성 합동 부대로 출진
      for (const j of CITIES[cid].adj) { if (C(j).f !== f || CITIES[j].adj.some(k => C(k).f >= 0 && C(k).f !== f && !Game.isAlly(f, C(k).f))) continue; const sv = Game.serving(j); const mv = sv.filter(o => !o.done && o.sol > 1500 && o.id !== C(j).gov && o.role !== 'r').sort((a, b) => b.sol - a.sol).slice(0, Math.max(0, Math.min(3, sv.length - 1))); for (const o of mv) { o.city = cid; } if (mv.length) { const r = Math.floor(C(j).rice * .2); C(j).rice -= r; c.rice += r; } }
    }
    const army = Game.serving(cid).filter(o => o.sol > 500 && !o.done && !(o.hold > Game.G.turnCount) && !(hum && o.role === 'r')).sort((a, b) => b.sol * (S(b, 'l') + S(b, 'w')) - a.sol * (S(a, 'l') + S(a, 'w')));
    if (!army.length) return;
    if (!hum && Game.serving(cid).length < 2 && O(Game.F(f).ruler).city !== cid) return; // 장수 한 명뿐인 도시는 출진하지 않는다(도시가 비는 것 방지)
    const foes = CITIES[cid].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f)).length;
    const keep = hum ? Math.max(1, Math.ceil(army.length / (foes > 1 ? 2 : 3))) : (Game.serving(cid).length > 1 ? 1 : 0);
    if (hum && army.length <= keep) return;
    let go = army.slice(0, Math.min(10, Math.max(1, army.length - keep))), cmdGo = null;
    { const cm = hum && c.deleg && c.corps ? Game.corpLeader(f, c.corps, cid) : null; if (cm && army.includes(cm)) { go = [cm, ...go.filter(o => o !== cm)].slice(0, Math.min(10, Math.max(1, army.length - keep))); cmdGo = cm; } } // 군단장이 같은 도시에 있으면 대장으로 출진
    // 후반 대치(3세력 이하): 출진하면서 도시를 텅 비우면 맞은편이 빈 성만 골라 주고받는 소모전이 되므로, 도시 병력의 30%(최대 2,500)는 남기고 출진한다
    if (!hum && Game.G.duoSince != null && go.length > 1) { const tot = Game.serving(cid).reduce((s, o) => s + o.sol, 0), gar = Math.min(2500, tot * (Game.G.dbgGar ?? .3)); let rem = tot - go.reduce((s, o) => s + o.sol, 0); while (go.length > 1 && rem < gar) rem += go.pop().sol;
      if (rem < gar && (Game.G.dbgXfer ?? 1)) { // 그래도 모자라면 출진 부대의 병력 일부를 남는 무장에게 넘겨 수비로 둔다
        const stay = Game.serving(cid).filter(o => !go.includes(o) && o.sol < Game.maxSol(o)).sort((a, b) => S(b, 'l') - S(a, 'l'));
        for (const st of stay) { for (const u of go.slice().reverse()) { const x = Math.min(gar - rem, u.sol - 600, Game.maxSol(st) - st.sol); if (x > 0) { u.sol -= x; st.sol += x; rem += x; } if (rem >= gar) break; } if (rem >= gar) break; }
      } }
    const myP = War.power(go) * (1 + 0.15 * D);
    let best = null, bs = 0;
    for (const t of tg) {
      const T = C(t); const defs = Game.serving(t).filter(o => o.f === T.f);
      const duoW = Game.G.duoSince != null && !hum && !Game.F(T.f).human ? Math.max(0, Game.G.turnCount - Game.G.duoSince - 48) : 0; // 후반 대치: 컴퓨터끼리의 공성은 성벽 효과가 줄어든 것으로 계산(실제 전투와 같은 식)
      const dp = duoW > 0 ? War.power(defs, 1 + (0.15 + T.def / 1500) * Math.max(0.15, 1 - duoW / 120)) + 500 : War.power(defs, 1.15 + T.def / 1500 * (1 - 0.4 * Math.min(1, Math.max(0, ((Game.G.turnCount || 0) - 180) / 180)))) + 500; // 후반에는 공성 기술이 쌓여 성벽 효과가 줄어든다
      let ratio = myP / dp;
      if (rg === 'weak' && ratio < 1.6) continue;
      const tm = !!tgtD && (tgtD.c === t || (tgtD.f !== undefined && T.f === tgtD.f));
      if (tm) ratio *= 1.2;
      if (hum && c.deleg && c.corps) { const cm = Game.corpCmdr(f, c.corps), dp = cm ? null : Game.corpDeputy(f, c.corps); if (cm) ratio *= Game.cmdrMul(cm); else if (dp) ratio *= 1 + (Game.cmdrMul(dp) - 1) * 0.5; } // 군단장의 능력이 위임 판단에 반영
      // 후반 장기 대치: 병력이 훨씬 모자란 쪽은 보급이 말라 공세가 꺾인다(빈 성만 주고받는 소모전 방지). 병력비 0.7 미만이면 최대 -45%
      if (!hum && Game.G.duoSince != null && Game.G.turnCount - Game.G.duoSince > (Game.G.dbgWkAge ?? 72) && !Game.F(T.f).human) { const mine = facSol(f), other = Math.max(1, ...Game.G.factions.filter(x => x.alive && x.id !== f).map(x => facSol(x.id))); const q = mine / other; if (q < 0.7) ratio *= Math.max(0.55, q / 0.7) ** (Game.G.dbgWk ?? 1); }
      if (rg === 'def' && !(((Game.G.hitBy || {})[f] || {})[T.f] != null && Game.G.turnCount - Game.G.hitBy[f][T.f] <= 6)) continue;
      // 25년이 지나 세력이 3개 이하로 줄었는데도 결판이 나지 않으면, 시간이 갈수록 공세가 거세진다(최대 +60%)
      if (!Game.F(T.f).human && Game.G.turnCount > 300 && Game.G.factions.filter(x => x.alive).length <= 3) ratio *= 1 + Math.min(0.6, (Game.G.turnCount - 300) / 150);
      if (joint && joint.target === t) ratio *= 1.6;
      { const gm = Game.grudgeMul(f, T.f); if (gm > 1) ratio *= gm; } // 54차: 동맹을 깬 세력에 대한 보복 — 원한이 남은 동안 공격 우선순위 상승
      if (EG.dom && !Game.F(T.f).human) ratio *= 2.1; // (플레이어에게는 적용하지 않음) // 압도적 대국은 마무리를 서두른다
      if (EG.duoAge > 48 && !Game.F(T.f).human) ratio *= 1 + Math.min(2, (EG.duoAge - 48) / 90); // 3세력 이하의 대치가 10년을 넘기면 점점 공세가 거세져 25년 안에 결판이 난다
      if (Game.F(T.f).human) ratio *= D < 1 ? 0.5 + D * 0.4 : (0.9 + D * 0.05);
      ratio *= TEMPER[Game.O(Game.F(f).ruler).n] || 1; // 군주 성향: 수성형은 원정을 꺼리고 패도형은 적극적
      { const nc = Game.G.cities.length, tShare = Game.facCities(T.f).length / nc, mShare = Game.facCities(f).length / nc; if (tShare >= 0.35 && !(Game.F(T.f).human && D < 1)) ratio *= 1.2; if (mShare >= 0.4 && Game.facCities(T.f).length <= 6 && Game.G.turnCount > 96) ratio *= 1.15; if (mShare >= 0.2 && Game.G.turnCount < 144) ratio *= Math.max(0.55, 1 - (mShare - 0.2) * 2); else if (mShare >= 0.3 && Game.G.turnCount < 240) ratio *= Math.max(0.8, 1 - (mShare - 0.3)); } // 패권 견제 / 대국의 잔존 세력 정리
      if (Game.F(T.f).custom && Game.G.turnCount <= 6) continue; // 신군주 초기 6개월 보호
      if (!Game.F(T.f).human) { const fa = facAtk[f], sh = Game.facCities(f).length / Game.G.cities.length, late = Game.G.turnCount > 150, lim = (sh >= 0.3 ? (late ? 2 : 1) : sh >= 0.18 ? (late ? 3 : 2) : 99) + Math.max(0, Math.floor((Game.G.turnCount - 180) / 48)) + (Game.G.turnCount > 240 && Game.G.factions.filter(x => x.alive).length <= 3 ? 99 : 0); if (fa && fa.t === Game.G.turnCount && fa.n >= lim) continue; }
      if (Game.F(T.f).human && D < 1 && humAtk.t === Game.G.turnCount && humAtk.n >= 1) continue; // 낮은 난이도: 플레이어 공격은 한 달에 한 번까지
      if (Game.F(T.f).human && D < 1 && Game.G.turnCount <= Math.round((1 - D) * 36)) continue; // 낮은 난이도: 초반 유예(입문 36개월, 쉬움 18개월)
      if (Game.F(T.f).human && D < 1 && Game.facCities(T.f).length <= 2 && chance(0.5 - D * 0.4)) continue; // 소국 플레이어 배려
      ratio *= 0.7 + ru.amb / 200;
      if (Game.hostile(f, T.f) > 70) ratio *= 1.15;
      const value = (tm ? 1000 : 0) + ratio + T.pop / 2000000 + (Game.facCities(T.f).length === 1 ? 0.2 : 0) - (Game.F(T.f).human && D < 1 ? (1 - D) * 0.8 : 0); // 낮은 난이도: 다른 목표 우선
      const stall = Game.F(T.f).human && D < 1 ? 0 : Math.min(0.6, Math.max(0, Game.G.turnCount - (Game.G.lastCap ?? Game.G.turnCount) - 6) / 40); // 오랫동안 도시 주인이 바뀌지 않으면 공세 문턱을 낮춰 교착을 푼다
      if (Game.facCities(f).length / Game.G.cities.length >= 0.5 && !Game.F(T.f).human) ratio *= 1.15; // 천하의 절반을 가진 대국은 물량으로 밀어붙인다
      const early = Game.F(T.f).human ? 0 : Math.max(0, 0.3 * (1 - (Game.G.turnCount || 0) / 40));
      // 후반 결착: 15년이 지나면 컴퓨터끼리의 공세 문턱이 점점 낮아지고(30년째 최대), 가장 큰 세력은 더 적극적으로 통일을 노린다
      const lateAge = Game.F(T.f).human ? 0 : Math.min(1, Math.max(0, ((Game.G.turnCount || 0) - 180) / 180));
      if (lateAge > 0) { const top = Math.max(...Game.G.factions.filter(x => x.alive).map(x => Game.facCities(x.id).length)); if (Game.facCities(f).length === top) { ratio *= 1 + 0.45 * lateAge; if (Game.G.factions.filter(x => x.alive).length <= 3) ratio *= 1 + 0.35 * lateAge; if (Game.G.turnCount > 300) ratio *= 1 + Math.min(1, (Game.G.turnCount - 300) / 120); } else ratio *= 1 + 0.15 * lateAge; } // 시나리오 초반 3년여는 컴퓨터끼리 신중하게(군웅할거가 너무 빨리 정리되지 않도록)
      // 후반 결착: 세력이 4개 이하로 줄면 가장 작은 세력이 집중 표적이 된다(삼파전 교착을 끊고 하나씩 정리)
      let vBonus = 0;
      if (lateAge > 0) { const al = Game.G.factions.filter(x => x.alive); if (al.length <= 4 && !Game.F(T.f).human) { const small = Math.min(...al.map(x => Game.facCities(x.id).length)); if (Game.facCities(T.f).length === small) { ratio *= 1 + 0.3 * lateAge; vBonus = 0.6 * lateAge; } } }
      if (ratio > Math.max(0.95 - 0.25 * lateAge - (Game.G.turnCount > 300 && !Game.F(T.f).human ? 0.15 : 0), (D < 1 ? 1.9 - D * 0.4 : 1.5) - stall - 0.45 * lateAge) + early + (Game.F(T.f).human ? 0 : (Game.G.dbgSlow ?? 0.95) * Math.max(0, 1 - (Game.G.turnCount || 0) / 216)) + (hum ? (D < 1 ? 0.6 : 0.3) : 0) && value + vBonus > bs) { bs = value + vBonus; best = t; }
    }
    if (best === null) return;
    const sol = go.reduce((s, o) => s + o.sol, 0);
    const rice = Math.min(c.rice, Math.ceil(sol / 1000 * 10 * 22));
    if (rice < sol / 1000 * 10 * 8) return;
    c.rice -= rice; go.forEach(o => o.done = true);
    if (Game.G.humans.length) { MapView.invalidate(); }
    if (!Game.F(C(best).f).human) { const fa = facAtk[f] && facAtk[f].t === Game.G.turnCount ? facAtk[f] : (facAtk[f] = { t: Game.G.turnCount, n: 0 }); fa.n++; }
    if (Game.F(C(best).f).human) { if (humAtk.t !== Game.G.turnCount) { humAtk.t = Game.G.turnCount; humAtk.n = 0; } humAtk.n++; }
    if (cmdGo && go[0] === cmdGo) { Game.G.flags.cmdrSortie = (Game.G.flags.cmdrSortie || 0) + 1; UI.toast('제' + c.corps + (Game.corpCmdr(f, c.corps) === cmdGo ? '군단장 ' : '군단장 대리 ') + cmdGo.n + ' 출진 → ' + CITIES[best].n); }
    await War.attack(f, cid, best, go, rice, 0);
    Game.addHost(f, C(best).f >= 0 ? C(best).f : f, 10);
  }
  const TEMPER = { 유표: 0.72, 유장: 0.7, 유언: 0.75, 장로: 0.7, 사섭: 0.65, 공손도: 0.75, 한복: 0.7, 도겸: 0.75, 공융: 0.7, 유요: 0.8, 왕랑: 0.75, 유기: 0.75, 유선: 0.8, 조조: 1.1, 동탁: 1.08, 여포: 1.1, 손책: 1.12, 손견: 1.1, 원소: 1.03 };
  async function diplomacy(cid, f, ru) {
    const neigh = [...new Set(Game.facCities(f).flatMap(c => CITIES[c.id].adj).map(j => C(j).f))].filter(x => x >= 0 && x !== f && !Game.isAlly(f, x));
    if (!neigh.length) return;
    const t = pick(neigh);
    if (Game.grudge(f, t)) return; // 54차: 동맹을 깬 상대에게는 다시 동맹·혼담을 청하지 않는다
    const myP = Game.facSol(f), tp = Game.facSol(t);
    // 컴퓨터끼리의 동맹 제한: 대국(30%↑)과는 맺지 않고, 동맹 수에 상한(세력 4개 이하면 1개, 그 외 2개). 모두가 서로 동맹해 전쟁이 멈추는 교착을 막는다
    if (!Game.F(t).human && !Game.F(f).human) { const nc = Game.G.cities.length, sh = x => Game.facCities(x).length / nc, nAl = x => Game.G.factions.filter(y => y.alive && Game.isAlly(x, y.id)).length, cap = Game.G.factions.filter(y => y.alive).length <= 4 ? 1 : 2; if (Game.G.turnCount > 240 && chance(Math.min(0.9, (Game.G.turnCount - 240) / 120))) return; /* 20년 이후 컴퓨터끼리 새 동맹은 점점 드물게 */ if (sh(f) >= 0.3 || sh(t) >= 0.3 || nAl(f) >= cap || nAl(t) >= cap) return; }
    // 같은 세력이 인간 플레이어에게 사신을 너무 자주 보내지 않도록 (6개월 쿨다운)
    if (Game.F(t).human) { const G = Game.G; G.dipAsk = G.dipAsk || {}; const ak = f + '>' + t; if (G.dipAsk[ak] !== undefined && G.turnCount - G.dipAsk[ak] < 6) return; G.dipAsk[ak] = G.turnCount; }
    // 53차: 동맹을 깬 이력이 있는 플레이어에게는 컴퓨터가 동맹·혼담을 덜 청한다(수락률 감점과 같은 이력)
    if (Game.F(t).human && Game.trustPen(t) > 0 && chance(Math.min(0.6, Game.trustPen(t) * 3))) return;
    // 혼인 동맹: 적대가 낮은 이웃에게 혼담을 넣는다
    const wk = Math.min(f, t) + '-' + Math.max(f, t); Game.G.wed = Game.G.wed || {};
    if (!Game.G.wed[wk] && C(cid).gold > 2500 && Game.hostile(f, t) < 45 && chance(.3)) {
      C(cid).gold -= 1000; let ok;
      if (Game.F(t).human) { Audio8.sfx('ok'); ok = await dipOk('wed', f, t, Game.fname(f) + '의 사자가 예물을 싣고 와서 혼인을 청합니다.\n받아들이면 4년간 동맹을 맺고 적대가 크게 줄어듭니다.', { o: ru, img: 'marriage', yes: '혼인 승낙', no: '거절' }); }
      else ok = chance((100 - Game.hostile(f, t)) / 140 + Game.fameDip(f, t) - Game.trustPen(f));
      if (ok) { Game.G.wed[wk] = Game.G.turnCount; Game.setAlly(f, t, 48); Game.addHost(f, t, -60); if (Game.G.humans.length) { MapView.invalidate(); if (Game.F(t).human) await UI.msg('혼례가 성대하게 치러졌습니다. ' + Game.fname(f) + '과(와) 4년간 동맹을 맺었습니다.', { img: 'marriage', o: ru }); else UI.toast(Game.fname(f) + '과(와) ' + Game.fname(t) + '이(가) 혼인 동맹을 맺었습니다'); } }
      else Game.addHost(f, t, 5);
      return;
    }
    // 강대국에는 동맹 제의, 약소국에는 항복 권고
    if (tp > myP * 1.2 || chance(.4)) {
      if (Game.F(t).human) {
        Audio8.sfx('ok');
        const ok = await dipOk('ally', f, t, Game.fname(f) + '의 사자가 와서 동맹을 청합니다. 받아들이시겠습니까?', { o: ru });
        if (ok) { Game.setAlly(f, t, 36); Game.addHost(f, t, -20); UI.toast(Game.fname(f) + '과(와) 동맹을 맺었습니다'); } else Game.addHost(f, t, 5);
      } else { const nc = Game.G.cities.length; const heg = Game.G.factions.find(x => x.alive && x.id !== f && x.id !== t && Game.facCities(x.id).length / nc >= 0.35); if (chance((100 - Game.hostile(f, t)) / (heg ? 90 : 150) + Game.fameDip(f, t) - Game.trustPen(f))) { Game.setAlly(f, t, 36); if (heg && Game.G.humans.length && Game.G.settings !== 0) UI.toast(Game.fname(f) + '과(와) ' + Game.fname(t) + '이(가) ' + Game.fname(heg.id) + '에 맞서 동맹을 맺었습니다'); } }
    } else if ((() => { const la = Game.F(t).human ? 0 : Math.min(1, Math.max(0, (Game.G.turnCount - 300) / 120)); return myP > tp * (4 - 2 * la) && Game.facCities(t).length <= 2 + Math.floor(6 * la) && Game.facCities(f).length >= Game.facCities(t).length * (1 + 1 * (1 - la) + 0.5); })()) { // 25년 이후에는 크게 밀리는 컴퓨터 세력이 항복을 받아들이기 쉬워진다
      if (Game.F(t).human) {
        Audio8.sfx('err');
        const ok = await dipOk('sur', f, t, Game.fname(f) + '의 사자가 항복을 권고합니다... 받아들이시겠습니까?\n(받아들이면 세력이 흡수되어 게임에서 패배합니다)', { o: ru, yes: '항복', no: '거부' });
        if (ok) Cmd.absorb(t, f); else Game.addHost(f, t, 15);
      } else if (chance((100 - O(Game.F(t).ruler).amb) / 400 + Game.fameDip(f, t) / 2)) Cmd.absorb(t, f);
    }
  }
  async function scheme(cid, f) {
    const near = CITIES[cid].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !Game.isAlly(f, C(j).f)); if (!near.length) return;
    const t = pick(near); const T = C(t);
    const agent = Game.serving(cid).filter(o => !o.done).sort((a, b) => S(b, 'i') - S(a, 'i'))[0]; if (!agent || S(agent, 'i') < 60) return;
    agent.done = true;
    const targets = Game.serving(t).filter(o => o.role !== 'r' && !Game.kin(o));
    if (!targets.length) return;
    const human = Game.F(T.f).human;
    // 암살: 드물게, 가장 위협적인 장수를 노린다 (낮은 난이도에서는 플레이어를 노리지 않음)
    if (C(cid).gold > 1500 && chance(.08) && (!human || Game.G.diff >= 1)) {
      const all = Game.serving(t); const vic = (chance(.2) ? all : targets).sort((a, b) => Math.max(S(b, 'w'), S(b, 'i')) - Math.max(S(a, 'w'), S(a, 'i')))[0];
      if (vic) { C(cid).gold -= 500; Game.addHost(f, T.f, 30);
        const guard = Math.max(S(vic, 'w'), ...all.filter(x => x !== vic).map(x => S(x, 'w') * 0.8));
        const p = clamp(0.12 + (S(agent, 'w') + S(agent, 'i')) / 600 - guard / 400 - (vic.role === 'r' ? 0.12 : 0), 0.02, 0.35);
        if (chance(p)) { if (human) { Audio8.sfx('err'); await UI.msg('비보입니다! ' + Game.fname(f) + '이(가) 보낸 자객의 손에 ' + vic.n + josa(vic.n, '이/가').slice(vic.n.length) + ' 쓰러졌습니다...', { img: 'assassin', o: vic }); } else if (Game.G.humans.length && Main.settings.news !== false) UI.toast(vic.n + '이(가) 자객에게 암살당했다는 소문입니다'); await Game.killOfficer(vic, '암살', false); }
        else if (human) await UI.msg(CITIES[t].n + '에서 ' + Game.fname(f) + '의 자객이 붙잡혔습니다! ' + vic.n + '은(는) 무사합니다.', { img: 'assassin', o: vic });
        return; } }
    const tgt = targets.sort((a, b) => a.loy - b.loy)[0];
    if (tgt.loy < 55 && chance(((100 - tgt.loy) / 110) * (1 - tgt.giri / 140) * 0.6)) {
      Cmd.join(tgt, f, cid, rnd(50, 70));
      if (human) await UI.msg(tgt.n + josa(tgt.n, '이/가').slice(tgt.n.length) + ' ' + Game.fname(f) + '의 회유에 넘어가 떠나 버렸습니다!', { o: tgt });
    } else if (tgt.loy < 65 && c_gold(cid) > 800 && chance(.25)) {
      C(cid).gold -= 300; tgt.secret = f; // 내응 공작 (전투 시 배신)
    } else if (chance(.4)) {
      tgt.loy = Math.max(0, tgt.loy - rnd(4, 10));
    }
  }
  const c_gold = cid => C(cid).gold;
  // 컴퓨터끼리의 포로 처형은 천하 전체에서 한 해에 한 명까지(세력별 상한만으로는 세력 수만큼 늘어나므로 전체 상한을 둔다)
  function execOk(by) { const G = Game.G; G.exeY = G.exeY || {}; const k = 'all:' + G.year; if ((G.exeY[k] || 0) >= 1) return false; G.exeY[k] = 1; return true; }
  function handlePrisoner(o, by) {
    const ru = O(Game.F(by).ruler);
    if (o.role === 'r' && o.f >= 0 && Game.alive(o.f)) { if (chance(.07 - ru.giri / 1500 + ru.amb / 1500) && execOk(by)) { Game.killOfficer(o, '처형', o.f >= 0 && Game.F(o.f).human, by); } else release(o); return; }
    const p = o.f < 0 || !Game.alive(o.f) ? 0.65 : Game.kinOf(o, O(Game.F(o.f).ruler)) ? 0 : clamp(0.5 - o.giri / 200 + (S(ru, 'c') - 60) / 150, .05, .8) * (1.2 - Game.aff(ru, o) / 100);
    if (chance(p)) { const home = o.city; Cmd.join(o, by, home, rnd(45, 70)); return; }
    if (chance(Math.max(0.002, .005 + ru.amb / 6000 - ru.giri / 2500)) && execOk(by)) { Game.killOfficer(o, '처형', o.f >= 0 && Game.alive(o.f) && Game.F(o.f).human, by); return; }
    if (chance(.6)) release(o);
  }
  function release(o) { o.by = -1; if (o.f >= 0 && Game.alive(o.f)) { o.st = 'serve'; const h = Game.facCities(o.f)[0]; if (h) o.city = h.id; } else { o.st = 'free'; o.f = -1; } }
  // 매달: 컴퓨터가 잡고 있는 포로를 다시 설득하거나 풀어 준다 (포로가 끝없이 쌓여 장수가 고갈되는 것을 막음)
  function prisonerTick() {
    for (const o of Game.G.offs) {
      if (o.st !== 'captive') continue;
      if (o.by < 0 || !Game.alive(o.by)) { o.st = 'free'; o.by = -1; if (o.f >= 0 && !Game.alive(o.f)) o.f = -1; if (o.f >= 0) { o.st = 'serve'; const h = Game.facCities(o.f)[0]; if (h) o.city = h.id; else { o.st = 'free'; o.f = -1; } } continue; }
      if (Game.F(o.by).human) continue;
      if (o.role === 'r' && o.f >= 0 && Game.alive(o.f)) { if (chance(.2)) release(o); continue; }
      const ru = O(Game.F(o.by).ruler);
      const p = o.f < 0 || !Game.alive(o.f) ? 0.35 : Game.kinOf(o, O(Game.F(o.f).ruler)) ? 0 : clamp(0.25 - o.giri / 400 + (S(ru, 'c') - 60) / 200, .03, .5);
      if (chance(p)) { Cmd.join(o, o.by, o.city >= 0 && C(o.city).f === o.by ? o.city : (Game.facCities(o.by)[0] || {}).id, rnd(45, 70)); continue; }
      if (chance(.12)) release(o);
    }
  }
  return { cityTurn, handlePrisoner, diplomacy, scheme, prisonerTick };
})();
