'use strict';
// ===== 전쟁 처리 (출진 → 전투 → 점령/포로) =====
const War = (() => {
  const O = id => Game.O(id), C = id => Game.C(id), S = Game.S;
  // ===== 병기 (중기 시스템, 원작 구성): 도시에서 제작해 출진 때 편성한다 =====
  const WPN = { cata: { n: '투석기', cost: 400, d: '사거리 3 · 성문과 성내 부대에 강함' }, cbow: { n: '연노', cost: 350, d: '사거리 3 · 강력한 원거리 사격' }, ram: { n: '충차', cost: 300, d: '성문 파괴 특화 · 화살에 강함' }, mong: { n: '몽충', cost: 350, d: '수전 · 젖은 가죽을 씌운 돌격선 (화공·화살에 강함)', sea: 1 }, nusun: { n: '누선', cost: 450, d: '수전 · 사거리 2 누각선 (화공에 약함)', sea: 1 } };
  const eng = c => { const e = c.eng || (c.eng = {}); for (const k of ['cata', 'cbow', 'ram', 'mong', 'nusun']) e[k] = e[k] || 0; return e; };
  // 진형 숙련도: 세력마다 진형별 0~100 (기본 30). 전투에서 쓰거나 '진형 훈련'으로 오르고, 진형 효과의 크기가 (0.7 + 숙련/100)배가 된다 (쉬움·보통의 컴퓨터는 60까지)
  const jointPairs = l => { const r = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (Game.oathOf(l[i], l[j])) r.push([l[i], l[j]]); return r; }; // 같은 출진군에 든 의형제 쌍
  const drillOf = (f, k) => { const d = Game.G.drill && Game.G.drill[f]; return d && d[k] !== undefined ? d[k] : 30; };
  const drillAdd = (f, k, n) => { if (f < 0 || !k || k === '장사') return 0; const G = Game.G, d = (G.drill = G.drill || {}), m = (d[f] = d[f] || {}), cap = !Game.F(f).human && G.diff <= 1 ? 60 : 100, cur = drillOf(f, k); m[k] = Math.max(cur, Math.min(cap, cur + n)); return m[k] - cur; };
  const wpB = w => Math.min(.3, ((w && w.cata) || 0) * .04 + ((w && w.cbow) || 0) * .04 + ((w && w.ram) || 0) * .03 + ((w && w.mong) || 0) * .03 + ((w && w.nusun) || 0) * .04);
  function power(units, defBonus = 1) { return units.reduce((s, o) => s + o.sol * (0.6 + o.tr / 250) * (0.6 + (S(o, 'l') + S(o, 'w') / 2) / 250) * (0.8 + o.arms / 500), 0) * defBonus; }
  async function attack(...a) { try { return await attackInner(...a); } finally { Game.setQuiet(false); } }
  async function attackInner(attF, fromCid, tgt, offs, rice, gold, wp) {
    const T = C(tgt), defF = T.f;
    const attHuman = Game.F(attF).human, defHuman = defF >= 0 && Game.F(defF).human;
    if (defF >= 0) { const G = Game.G; G.hitBy = G.hitBy || {}; (G.hitBy[defF] = G.hitBy[defF] || {})[attF] = G.turnCount; } // 누가 언제 쳐들어왔는지(위임 '방어 한정' 반격 판정용)
    let defs = Game.serving(tgt).filter(o => o.f === defF);
    // 내응: 미리 포섭한 무장이 공격측으로 돌아섬
    const moles = defs.filter(o => o.secret === attF && o.role !== 'r' && o.id !== T.gov);
    if (moles.length && defs.length > moles.length) {
      defs = defs.filter(o => !moles.includes(o));
      for (const m of moles) { const sol = m.sol; delete m.secret; Cmd.join(m, attF, fromCid, rnd(60, 80)); m.sol = sol; offs.push(m); }
      if (attHuman || defHuman) { Audio8.sfx('gong'); await UI.msg('내응! ' + moles.map(m => m.n).join(', ') + josa(moles[moles.length - 1].n, '이/가').slice(moles[moles.length - 1].n.length) + ' 성 안에서 배신하여 ' + Game.fname(attF) + ' 편으로 돌아섰습니다!', { img: 'scheme', o: moles[0] }); }
    }
    // 적벽 연출
    const naval = CITIES[fromCid].w.includes(tgt);
    const dm = defHuman && !attHuman ? (Main.settings.defb || 'ask') : 'ask', autoDef = dm === 'auto'; // 방어전 처리: 묻기 / 자동 결판 / 자동 배치 후 관전
    const watch = Main.settings.watch || 'off';
    const view = !attHuman && !defHuman && Game.G.humans.some(h => Game.alive(h)) && (watch === 'all' || (watch === 'near' && [tgt, ...CITIES[tgt].adj].some(j => C(j).f >= 0 && Game.F(C(j).f).human)));
    if (dm !== 'ask') Game.setQuiet(true);
    const show = attHuman || (defHuman && !autoDef) || view;
    if (autoDef) UI.toast(Game.fname(attF) + '의 ' + offs[0].n + ' ' + fmt(offs.reduce((a, o) => a + o.sol, 0)) + '이(가) ' + CITIES[tgt].n + '에 쳐들어왔습니다 — 자동 결판');
    if (show) {
      MapView.centerOn(tgt); MapView.setMarks([{ c: tgt, t: '⚔', blink: true }]);
      Audio8.play('battle');
      if (!attHuman) await MapView.fly(fromCid, tgt, 'army', Game.factionColor(attF));
      if (defHuman && !attHuman) { await UI.msg(Game.fname(attF) + '의 ' + offs[0].n + josa(offs[0].n, '이/가').slice(offs[0].n.length) + ' ' + fmt(offs.reduce((a, o) => a + o.sol, 0)) + '의 병력으로 ' + CITIES[tgt].n + '에 쳐들어왔습니다!', { o: offs[0] }); }
    }
    if (!defs.length || defs.every(o => o.sol <= 0)) {
      // 무혈 입성
      const res = { winner: 0, att: offs, def: [], captured: defs.map(o => ({ o, by: attF })), killed: [] };
      if (attHuman || defHuman) await UI.msg(CITIES[tgt].n + '에는 지키는 병사가 없었습니다. 무혈 입성!');
      await finish(attF, defF, fromCid, tgt, offs, defs, res, rice, gold); MapView.setMarks([]); return res;
    }
    let chosen = defs;
    if (defHuman && dm === 'ask') {
      const pre = defs.filter(o => o.sol > 0).sort((a, b) => b.sol - a.sol).slice(0, 10);
      const r = await UI.table(CITIES[tgt].n + ' 방어 무장 선택 (최대 10명, 첫 번째가 대장)', Game.offCols(['n', 'w', 'i', 'l', 'sol', 'tr']), defs.filter(o => o.sol > 0), { multi: true, max: 10, preselect: pre, cancelLabel: '자동 선택', noAll: true });
      chosen = r && r.length ? r : pre;
    } else chosen = defs.filter(o => o.sol > 0).sort((a, b) => (b.role === 'r') - (a.role === 'r') || b.sol - a.sol).slice(0, 10);
    // 대장: 군주 > 태수 > 첫 번째
    const ru = chosen.find(o => o.role === 'r') || chosen.find(o => o.id === T.gov) || chosen[0];
    chosen = [ru, ...chosen.filter(o => o !== ru)];
    // 병기 편성: 공격측은 출진 도시 보유분에서(플레이어 지정 또는 자동), 수비측은 도시 보유분에서 투입
    const EA = eng(C(fromCid)), ET = eng(T), wpA = {}, wpD = {}, lostA = {}, lostD = {};
    const soft = Game.G.diff <= 1; // 쉬움·보통: 컴퓨터의 병기 투입을 플레이어 상대로는 줄인다
    const capA = !attHuman && defHuman && soft ? 1 : 99, capDk = attHuman && !defHuman && soft ? 2 : 3;
    {
      const LA = naval ? ['mong', 'nusun'] : ['ram', 'cata', 'cbow'], LD = naval ? ['nusun', 'mong'] : ['cbow', 'cata'];
      let cap = wp ? Battle.weaponCandidates(offs, fromCid, naval, 'att').length : Math.floor(offs.length / 2);
      if(show) cap=Math.min(cap,Battle.weaponCandidates(offs,fromCid,naval,'att').length);
      for (const k of LA) { const want = wp ? (wp[k] || 0) : Math.min(EA[k], (k === 'ram' || k === 'mong') ? 2 : 1 + Math.floor(offs.length / 6)); const n = Math.max(0, Math.min(want, EA[k], cap, capA)); wpA[k] = n; EA[k] -= n; cap -= n; }
      let capD = Math.floor(chosen.length / 2);
      if(show) capD=Math.min(capD,Battle.weaponCandidates(chosen,tgt,naval,'def').length);
      for (const k of LD) { const n = Math.max(0, Math.min(ET[k], capD, capDk)); wpD[k] = n; capD -= n; }
    }
    const xpB = {}; let res;
    const hev = await History.battle(attF, defF, tgt, offs, chosen, naval, attHuman || defHuman || view);
    const wx0 = Battle.rollWeather(tgt); // 전투 날씨를 미리 정해 시작 알림에 보여 준다(49차)
    if (show) {
      await UI.msg(CITIES[tgt].n + ' ' + (naval ? '수상전' : '공성전') + ' 개시!\n' + Game.fname(attF) + ' ' + fmt(offs.reduce((a, o) => a + o.sol, 0)) + ' 대 ' + Game.fname(defF) + ' ' + fmt(chosen.reduce((a, o) => a + o.sol, 0)) + '\n날씨: ' + wx0.text + '\n효과: ' + wx0.fx, { img: [...offs, ...chosen].some(o => o.tribe || (o.f >= 0 && Game.F(o.f).tribe)) ? 'nanman_battle' : naval ? 'naval' : 'siege', auto: 2200 });
      let fa = Battle.aiForm(offs), fd = Battle.aiForm(chosen, fa);
      if (attHuman && !(Game.C(fromCid) && Game.C(fromCid).deleg)) fa = await Battle.pickForm(fromCid, offs, fd, Game.fname(attF)); else if (attHuman) fa = Battle.aiForm(offs, fd);
      if (defHuman && dm === 'ask') fd = await Battle.pickForm(tgt, chosen, fa, Game.fname(defF));
      res = await Battle.run({ xp: xpB, wx0: wx0.w, city: tgt, from: fromCid, naval, chibi: hev.chibi, watch: view, att: { f: attF, offs, rice, human: attHuman, form: fa, wp: wpA, lost: lostA, elv: !attHuman && defHuman && soft ? Math.min(1, C(fromCid).engLv || 0) : (C(fromCid).engLv || 0), auto: attHuman && Game.C(fromCid) && Game.C(fromCid).deleg }, def: { f: defF, offs: chosen, rice: T.rice, human: defHuman, auto: defHuman && dm === 'deploy', form: fd, wp: wpD, lost: lostD, elv: attHuman && !defHuman && soft ? Math.min(1, T.engLv || 0) : (T.engLv || 0) } });
      drillAdd(attF, fa, 3); drillAdd(defF, fd, 3);
      Main.showMain();
    } else { res = autoResolve(attF, defF, tgt, offs, chosen, wpA, wpD); if (hev.chibi && res.winner === 0 && chance(.7)) { res.winner = 1; offs.forEach(o => o.sol = Math.floor(o.sol * .4)); } }
    { // 병기 정산: 전투에서 파괴된 병기는 사라지고, 살아남은 병기는 승자가 거둔다
      if (!show) for (const k of Object.keys(wpA)) { lostA[k] = res.winner === 0 ? Math.floor(wpA[k] / 3) : Math.ceil(wpA[k] / 2); lostD[k] = res.winner === 0 ? (wpD[k] || 0) : Math.floor((wpD[k] || 0) / 3); }
      for (const k of ['cata', 'cbow', 'ram', 'mong', 'nusun']) {
        const sA = Math.max(0, (wpA[k] || 0) - (lostA[k] || 0)), sD = Math.max(0, (wpD[k] || 0) - (lostD[k] || 0)), rest = Math.max(0, ET[k] - (wpD[k] || 0));
        if (res.winner === 0) ET[k] = Math.min(12, sA + Math.floor((rest + sD) / 2)); else { ET[k] = Math.min(12, rest + sD); EA[k] = Math.min(12, EA[k] + sA); }
      }
    }
    try { Game.recBattle(offs, chosen, res.winner); } catch (e) { }
    await finish(attF, defF, fromCid, tgt, offs, chosen, res, res.rice ?? rice, gold);
    for (const { o, k } of tacFromBattle(xpB, [...offs, ...chosen])) if (show && o.f >= 0 && Game.F(o.f) && Game.F(o.f).human) { Audio8.play('event'); await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 전투의 경험으로 전법 「' + k + '」을 익혔습니다!\n' + Game.TAC[k], { img: 'ev_skill', o }); }
    if (show) for (const { o, k } of learnFromBattle(xpB, [...offs, ...chosen])) if (o.f >= 0 && Game.F(o.f) && Game.F(o.f).human) { Audio8.play('event'); await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 전투의 경험으로 「' + k + '」 특기를 익혔습니다!\n' + Game.SKILL_D[k], { img: 'ev_skill', o }); }
    MapView.setMarks([]);
    return res;
  }
  // 전투 경험으로 특기 습득: 활약한 만큼 확률이 오르고, 능력치 조건을 채운 무장만 익힌다
  function tacFromBattle(xp, offs) { // 전법: 쓰거나 맞아 보면 익힌다
    const out = [];
    for (const o of offs) { const e = xp[o.id]; if (!e || o.st !== 'serve') continue;
      for (const k of Object.keys(Game.TAC)) { const sc = 3 * (e['use_' + k] || 0) + .7 * (e['seen_' + k] || 0); if (sc > 0 && Game.canTac(o, k) && chance(Math.min(.4, .07 * sc))) { Game.learnTac(o, k); out.push({ o, k }); break; } } }
    return out;
  }
  function learnFromBattle(xp, offs) {
    const out = [];
    for (const o of offs) {
      const e = xp[o.id]; if (!e || o.st !== 'serve') continue;
      const sc = { 무쌍: (e.melee || 0) + 2 * (e.kill || 0), 궁병: e.ranged || 0, 기마: e.ride || 0, 수군: e.naval || 0, 철벽: e.guard || 0, 화계: 2 * (e.fire || 0), 신산: e.trick || 0, 치료: 2 * (e.heal || 0), 첩보: 2 * (e.scout || 0) };
      const ks = Object.keys(sc).filter(k => sc[k] > 0 && Game.canLearn(o, k)).sort((a, b) => sc[b] - sc[a]);
      for (const k of ks) if (chance(Math.min(.5, .05 * sc[k]))) { Game.learn(o, k); out.push({ o, k }); break; }
    }
    return out;
  }
  const G_year = () => Game.G.year;
  function autoResolve(attF, defF, tgt, offs, defs, wpA, wpD) {
    const T = C(tgt);
    const duo = Game.G.duoSince != null && !Game.F(attF).human && defF >= 0 && !Game.F(defF).human ? Math.max(0, Game.G.turnCount - Game.G.duoSince - 48) : 0; // 후반 대치(4년↑): 컴퓨터끼리의 전투에서만 성벽 효과를 점점 줄여 도시가 오가며 결판이 나게 한다
    const ek = !Game.F(attF).human && defF >= 0 && !Game.F(defF).human ? (Game.G.dbgEk ?? .2) : 1; // 컴퓨터끼리의 자동 결판에서는 병기 효과를 절반으로 (천하통일이 지나치게 빨라지지 않게)
    const rvA = Game.G.revenge && Game.G.revenge[attF], rvD = Game.G.revenge && Game.G.revenge[defF], rkA = rvA && rvA.t === defF && rvA.until >= Game.G.turnCount ? 1.1 : 1, rkD = rvD && rvD.t === attF && rvD.until >= Game.G.turnCount ? 1.1 : 1;
    const jkA = jointPairs(offs).length ? 1.04 : 1, jkD = jointPairs(defs).length ? 1.04 : 1; // 의형제 합동 출진
    const a = power(offs) * rkA * jkA * (1 + 0.1 * (Game.G.diff - 1)) * (1 + wpB(wpA) * ek), d = power(defs, 1 + (0.15 + T.def / 1500) * Math.max(0.15, 1 - duo / 120)) * rkD * jkD * (1 + wpB(wpD) * .8 * ek);
    const r = a / (a + d), pw = Math.pow(r, 1.7) / (Math.pow(r, 1.7) + Math.pow(1 - r, 1.7));
    const attWin = chance(pw);
    const captured = [];
    const lose = (list, k) => list.forEach(o => o.sol = Math.max(0, Math.floor(o.sol * (1 - k * (0.8 + Math.random() * 0.4)))));
    if (attWin) { lose(offs, (1 - r) * 0.6); lose(defs, 0.75); defs.forEach(o => { if (chance(o.role === 'r' ? .08 : .35)) captured.push({ o, by: attF }); }); }
    else { lose(defs, r * 0.6); lose(offs, 0.7); offs.forEach(o => { if (chance(o.role === 'r' ? .05 : .2)) captured.push({ o, by: defF }); }); }
    return { winner: attWin ? 0 : 1, captured, killed: [], rice: undefined };
  }
  async function finish(attF, defF, fromCid, tgt, offs, defs, res, rice, gold) {
    const T = C(tgt);
    const humanInvolved = Game.F(attF).human || (defF >= 0 && Game.F(defF).human);
    { const gs = Game.G.stats = Game.G.stats || { won: 0, lost: 0, cap: 0 }, aH = Game.F(attF).human, dH = defF >= 0 && Game.F(defF).human; // 전적 기록(명예의 전당 점수에 반영)
      if (aH) { if (res.winner === 0) gs.won++; else gs.lost++; } if (dH) { if (res.winner === 1) gs.won++; else gs.lost++; }
      gs.cap += res.captured.filter(c => c.by >= 0 && Game.F(c.by) && Game.F(c.by).human).length; }
    for (const o of offs) o.merit = (o.merit || 0) + (res.winner === 0 ? 10 : 3); // 전투 공적
    if (res.winner === 0 && offs[0]) offs[0].merit += 5;
    for (const o of defs || []) if (o && typeof o === 'object' && o.id !== undefined) o.merit = (o.merit || 0) + (res.winner === 1 ? 10 : 3);
    if (res.winner === 0) { Game.addFame(attF, 2, '승전: ' + T.n + ' 점령'); if (defF >= 0) Game.addFame(defF, -2, '패전: ' + T.n + ' 상실'); } else { if (defF >= 0) Game.addFame(defF, 1, '방어 성공: ' + T.n); Game.addFame(attF, -1, '패전: ' + T.n + ' 공략 실패'); }
    const capIds = new Set(res.captured.map(c => c.o.id));
    for (const k of res.killed || []) capIds.delete(k.id);
    if (res.winner === 0) {
      if (Game.G.duoSince != null && !Game.F(attF).human) for (const o of offs) o.hold = Game.G.turnCount + (Game.G.dbgHold ?? 2); // 후반 대치: 점령한 부대는 두 달간 성을 지켜 되빼앗기는 소모전을 막는다
      // 남은 수비 무장 처리
      const allDef = Game.serving(tgt).filter(o => o.f === defF);
      const flee = CITIES[tgt].adj.filter(j => C(j).f === defF);
      for (const o of allDef) {
        if (capIds.has(o.id)) continue;
        if (flee.length && chance(o.role === 'r' ? 0.95 : 0.75)) { o.city = pick(flee); }
        else { res.captured.push({ o, by: attF }); capIds.add(o.id); }
      }
      T.f = attF; T.gov = -1; T.strat = -1; T.deleg = false; Game.G.lastCap = Game.G.turnCount;
      T.gold = Math.floor(T.gold * 0.7) + gold; T.rice = Math.floor(T.rice * 0.7) + Math.max(0, rice); T.loy = Math.max(0, T.loy - 10); T.def = Math.floor(T.def * 0.8);
      for (const o of offs) if (!capIds.has(o.id) && o.st === 'serve') { o.city = tgt; }
      // 출진한 도시가 비면 한 명은 돌아가 지킨다 (빈 도시가 중립으로 떨어지는 것 방지)
      if (C(fromCid).f === attF && !Game.serving(fromCid).length) { const back = offs.filter(o => o.st === 'serve' && o.city === tgt && o.role !== 'r').sort((a, b) => a.sol - b.sol)[0]; if (back && offs.filter(o => o.st === 'serve' && o.city === tgt).length >= 2) { back.city = fromCid; C(fromCid).gov = back.id; } }
      Game.fixGov(tgt);
      const lead = offs.find(o => o.st === 'serve' && o.city === tgt); if (lead && T.gov < 0) T.gov = lead.id;
      if (offs.some(o => o.role === 'r' && o.city === tgt)) T.gov = Game.F(attF).ruler;
      if (!humanInvolved && Game.G.humans.length && Main.settings.news !== false) UI.toast(Game.fname(attF) + '이(가) ' + CITIES[tgt].n + '을(를) 점령했습니다');
      if (humanInvolved) { const hw = Game.F(attF).human; Audio8.play(hw ? 'win' : 'lose'); await UI.msg(Game.fname(attF) + josa(Game.fname(attF), '이/가').slice(Game.fname(attF).length) + ' ' + CITIES[tgt].n + '을(를) 점령했습니다!' + (Game.G.emperor === tgt ? '\n천자를 손에 넣었습니다! (명성 상승)' : ''), { o: offs[0], img: hw ? 'victory' : 'siege' }); }
      if (Game.G.emperor === tgt) { Game.G.fame[attF] = (Game.G.fame[attF] || 0) + 10; }
    } else {
      const home = C(fromCid).f === attF ? fromCid : (Game.facCities(attF)[0] || {}).id;
      for (const o of offs) if (!capIds.has(o.id) && o.st === 'serve') { if (home !== undefined) o.city = home; }
      if (home !== undefined) C(home).rice += Math.max(0, rice), C(home).gold += gold;
      if (humanInvolved) { Audio8.play(Game.F(attF).human && !(defF >= 0 && Game.F(defF).human) ? 'lose' : 'win'); await UI.msg(CITIES[tgt].n + ' 방어에 성공했습니다. ' + Game.fname(attF) + '은(는) 퇴각했습니다.', { o: defs[0],img:'victory' }); }
    }
    // 포로
    for (const { o, by } of res.captured) {
      if (o.st === 'dead') continue;
      const oc = o.city >= 0 ? C(o.city) : null;
      if (oc && oc.gov === o.id) oc.gov = -1; if (oc && oc.strat === o.id) oc.strat = -1;
      o.st = 'captive'; o.by = by; o.city = tgt; o.sol = 0;
    }
    { // 전후 보고: 포로로 잡힌 무장이 지닌 보물은 사로잡은 쪽이 몰수한다
      const isH = by => by >= 0 && Game.F(by) && Game.F(by).human, mineC = res.captured.filter(c => isH(c.by)), lostC = res.captured.filter(c => !isH(c.by) && (Game.F(c.o.f) && Game.F(c.o.f).human));
      const gain = [], loss = [];
      for (const { o, by } of res.captured) if (o.item >= 0 && by >= 0 && o.st === 'captive') { const it = Game.G.items[o.item]; it.owner = -1; it.fac = by; it.city = -1; (isH(by) ? gain : loss).push(ITEMS[it.id].n); o.item = -1; }
      if (humanInvolved && (mineC.length || lostC.length || gain.length || loss.length)) {
        const L = [];
        if (mineC.length) L.push('포로 획득: ' + mineC.map(c => c.o.n).join(', '));
        if (lostC.length) L.push('아군 포로: ' + lostC.map(c => c.o.n).join(', '));
        if (gain.length) L.push('노획한 보물: ' + gain.join(', '));
        if (loss.length) L.push('빼앗긴 보물: ' + loss.join(', '));
        await UI.msg('【전후 보고】 ' + CITIES[tgt].n + ' 전투\n' + L.join('\n'), { img: 'prisoner', auto: 3200 });
      }
    }
    if (defF >= 0 && Game.alive(defF) && !Game.facCities(defF).length) {
      // 멸망
      if (humanInvolved) await UI.msg(Game.fname(defF) + '이(가) 멸망했습니다.');
      const ru = O(Game.F(defF).ruler);
      if (ru.st === 'serve') { ru.st = 'captive'; ru.by = attF; ru.city = tgt; res.captured.push({ o: ru, by: attF }); }
      Game.destroyFaction(defF, attF);
      for (const c of res.captured) if (c.o.f === defF) c.o.f = -1;
    }
    // (사로잡힌 군주의 후계는 포로 처우 결과를 본 뒤에 정한다: 풀려나면 그대로 군주)
    // 포로 처우
    for (const { o, by } of res.captured) {
      if (o.st !== 'captive' || o.by !== by) continue;
      if (by >= 0 && Game.alive(by) && Game.F(by).human) { if (Game.quiet()) { (Game.G.qlog = Game.G.qlog || []).push('포로 ' + o.n + ' 보류 — 정보 → 포로 처리에서 처우를 정하십시오'); UI.toast('포로 ' + o.n + ' — 보류 (자동 처리 중)'); } else { Audio8.sfx('gong'); await Cmd.handlePrisoner(o, by, o.city); } } // (포박 안내 그림은 handlePrisoner 안에서 한 번만 보여 준다)
      else if (by >= 0) AI.handlePrisoner(o, by);
    }
    for (const ff of [defF, attF]) if (ff >= 0 && Game.alive(ff)) { const ru = O(Game.F(ff).ruler); if (ru.st !== 'serve') await Game.succession(ff); }
    if (C(fromCid).f === attF) Game.fixGov(fromCid);
    if (defF >= 0) for (const c of Game.facCities(defF)) Game.fixGov(c.id);
    MapView.invalidate(); Main.refresh(Game.G.cur);
  }
  return { attack, autoResolve, power, WPN, eng, learnFromBattle, drillOf, drillAdd, jointPairs };
})();

// ===== 헥스 전술 전투 =====
const Battle = (() => {
  let COLS = 17, ROWS = 11;
  // 화면비에 맞춰 전장 크기를 정한다 (4:3은 세로로, 초광폭은 가로로 확장 → 항상 화면을 가득 채움)
  function fitGrid() { COLS=17; ROWS=11; } // 전술 규칙은 화면 크기가 아닌 고정 전장에 의해 결정
  const TER = { P: { n: '평지', cost: [1, 1, 1], def: 1.0, burn: .22 }, G: { n: '초원', cost: [1, 1, 1], def: 1.0, burn: .38 }, F: { n: '숲', cost: [2, 3, 2], def: 1.2, burn: .5 }, M: { n: '산', cost: [3, 5, 3], def: 1.4, burn: .08 }, W: { n: '강', cost: [3, 4, 3], def: .9, burn: 0 }, B: { n: '다리', cost: [1, 1, 1], def: 1.0, burn: .1 }, L: { n: '성벽', cost: [99, 99, 99], def: 2, burn: 0 }, D: { n: '성문', cost: [1, 1, 1], def: 1.6, burn: .05 }, K: { n: '본성', cost: [1, 1, 1], def: 1.9, burn: 0 }, T: { n: '성내', cost: [1, 1, 1], def: 1.35, burn: .15 }, V: { n: '마을', cost: [1, 1, 1], def: 1.2, burn: .35 } };
  // ===== 전투 진형 (중기 시스템, 원작 구성) : 어린 > 방진 > 학익 > 어린 =====
  const FORMS = { 어린: { d: '근접 공격 +8%', beat: '방진' }, 방진: { d: '받는 피해 -8%', beat: '학익' }, 학익: { d: '원거리 공격 +10%', beat: '어린' }, 장사: { d: '약점도 강점도 없음', beat: null } };
  const FN = k => (k.endsWith('진') ? k : k + '진');
  // 진형 배치: 슬롯 우선순위(낮을수록 먼저). f=맨 앞줄 기준 깊이(0=최전열), dy=중앙 행과의 거리
  function shapeKey(form, f, dy) {
    const a = Math.abs(dy);
    if (form === '어린') return f * 3 + a + (a > f ? 20 : 0);           // 쐐기: 선두가 뾰족하게 앞으로
    if (form === '학익') { const g = 2 - f; return g * 3 + a + (a > g ? 20 : 0); } // 날개: 대장은 뒤 중앙, 양 날개가 앞으로
    if (form === '장사') return a * 4 + f;                                 // 종대: 중앙 한 줄로 길게
    return a + Math.abs(f - 1) * 1.2;                                      // 방진(기본): 중앙에 네모나게 뭉침
  }
  const formEdge = (a, b) => a && b && a !== b ? (FORMS[a].beat === b ? 1 : FORMS[b].beat === a ? -1 : 0) : 0;
  const counterOf = f => Object.keys(FORMS).find(k => FORMS[k].beat === f) || '장사';
  function aiForm(offs, foe) {
    const n = k => offs.filter(o => Game.hasSk(o, k) || (ABIL[o.n] || []).includes(k)).length, sc = { 어린: n('기마') + n('무쌍') + .3, 학익: n('궁병') * 1.5 + .3, 방진: n('철벽') * 1.5 + .6, 장사: .4 };
    const lead = offs[0]; if (foe && lead && lead.i >= 75 && chance(.5)) return counterOf(foe);
    let t = Object.values(sc).reduce((x, y) => x + y, 0) * Math.random(); for (const k in sc) { t -= sc[k]; if (t <= 0) return k; } return '방진';
  }
  async function pickForm(cid, myOffs, foeForm, title) { // 군사가 적 진형을 추측해 조언
    const c = Game.C(cid), st = c && c.strat >= 0 ? Game.O(c.strat) : null; let hint = '';
    if (st) { const acc = Math.min(.95, .5 + st.i / 220); const guess = chance(acc) ? foeForm : Object.keys(FORMS)[rnd(0, 3)]; hint = '\n군사 ' + st.n + ': 적은 「' + FN(guess) + '」을 펼칠 듯합니다. ' + (guess !== '장사' ? '「' + FN(counterOf(guess)) + '」이 유리합니다.' : '특별히 유리한 진은 없습니다.') + ' (정확도 약 ' + Math.round(acc * 100) + '%)'; }
    const v = await UI.menu(title + ' 진형 선택', Object.keys(FORMS).map(k => ({ art: UXArt.url('formation-'+({어린:'wedge',학익:'wing',방진:'square',장사:'column'}[k])), label: FN(k), sub: (k === '장사' ? '' : '숙련 ' + War.drillOf(c ? c.f : -1, k) + ' · ') + FORMS[k].d + (FORMS[k].beat ? ' · ' + FN(FORMS[k].beat) + '에 유리' : ''), value: k })), { cols: 2, text: '상성: 어린진 > 방진 > 학익진 > 어린진 (유리한 쪽 공격 +10%)' + hint, cancel: false });
    return v || '장사';
  }
  const TYPE = { inf: { n: '보병', mp: 6, atk: 1, ci: 0 }, cav: { n: '기병', mp: 8, atk: 1.25, ci: 1 }, xbow: { n: '노병', mp: 5, atk: .9, ci: 2, range: 2 }, sxbow: { n: '강노병', mp: 5, atk: 1.05, ci: 2, range: 3 }, beast: { n: '맹수병', mp: 7, atk: 1.3, ci: 0 }, rattan: { n: '등갑병', mp: 6, atk: 1.05, ci: 0 }, tiger: { n: '호표기', mp: 8, atk: 1.2, ci: 1 }, cata: { n: '투석기', mp: 3, atk: 1.0, ci: 0, range: 3 }, cbow: { n: '연노', mp: 4, atk: 1.4, ci: 2, range: 3 }, ram: { n: '충차', mp: 5, atk: .75, ci: 0 }, mong: { n: '몽충', mp: 5, atk: 1.1, ci: 0 }, nusun: { n: '누선', mp: 4, atk: 1.3, ci: 0, range: 2 } };
  const WPT = ['cata', 'cbow', 'ram', 'mong', 'nusun'];
  const isTribe = o => !!(o.tribe || (o.f >= 0 && Game.F(o.f) && Game.F(o.f).tribe));
  const DIRS = [[[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]], [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]]];
  const WIND_N = ['동', '북동', '북서', '서', '남서', '남동'];
  const nb = (x, y) => DIRS[y & 1].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < COLS && b < ROWS);
  const cube = (x, y) => { const q = x - (y - (y & 1)) / 2; return [q, y, -q - y]; };
  const dist = (a, b, c, d) => { const p = cube(a, b), q = cube(c, d); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); };
  let B = null; // 전투 상태
  let cv, ctx, view = { s: 20, ox: 0, oy: 0, z: 1, px: 0, py: 0 }, dirty = true, tiles = {};
  const S = Game.S;
  function genMap(cid, attLeft, naval, from) {
    const R = mulberry(cid * 131 + 7);
    const m = Array.from({ length: ROWS }, () => Array(COLS).fill('P'));
    const ci = CITIES[cid];
    const mtn = ['한중', '하변', '재동', '성도', '영안', '상용', '건녕', '운남', '천수', '안정', '서량', '진양', '대현', '강주'].includes(ci.n);
    const blob = (t, n, r) => { for (let k = 0; k < n; k++) { const cx = Math.floor(R() * COLS), cy = Math.floor(R() * ROWS); for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (dist(x, y, cx, cy) <= r && R() < .75) m[y][x] = t; } };
    // 도시별 지형 성격 (원작처럼 지역마다 전장 분위기가 다르게)
    const N = ci.n;
    const prof = ['운남', '건녕', '남해', '계양'].includes(N) ? 'jungle' : ['서량', '천수', '안정'].includes(N) ? 'frontier' : ['북평', '남피', '업', '평원', '진류', '복양', '하비', '서주', '양평', '북해', '초'].includes(N) ? 'plain' : ['건업', '오', '회계', '시상', '여강', '강하', '강릉', '장사', '수춘', '무릉'].includes(N) ? 'lake' : mtn ? 'mtn' : 'mixed';
    if (prof === 'jungle') { blob('F', 14, 2); blob('G', 4, 1); blob('M', 3, 1); }
    else if (prof === 'frontier') { blob('G', 12, 2); blob('F', 2, 1); blob('M', 5, 1); }
    else if (prof === 'plain') { blob('G', 4, 1); blob('F', 4, 1); blob('M', 1, 1); }
    else if (prof === 'lake') { blob('G', 5, 2); blob('F', 6, 1); blob('M', 2, 1); if (!naval) { for (let k = 0; k < 2; k++) { const cx = Math.floor(COLS * (0.3 + R() * 0.4)), cy = Math.floor(R() * ROWS); for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (dist(x, y, cx, cy) <= 1 + (R() < .5 ? 1 : 0)) m[y][x] = 'W'; } } }
    else { blob('G', 6, 2); blob('F', mtn ? 6 : 8, 1 + (R() < .5 ? 1 : 0)); blob('M', mtn ? 9 : 3, mtn ? 2 : 1); }
    const big = ['낙양', '장안', '허창', '업', '건업', '성도', '양양'].includes(N);
    const river = naval || ci.w.length > 0 || R() < .3;
    const kx = attLeft ? COLS - 5 : 4, ky = Math.floor(ROWS / 2);
    if (river) {
      const rx0 = naval ? (attLeft ? 3 : COLS - 4) : (attLeft ? Math.floor(COLS * 0.42) : COLS - 1 - Math.floor(COLS * 0.42));
      let rx = rx0;
      for (let y = 0; y < ROWS; y++) { const w = naval ? 5 : 1; for (let k = 0; k < w; k++) { const xx = clamp(rx + k - (w >> 1), 0, COLS - 1); m[y][xx] = 'W'; } if (!naval && R() < .4) rx += R() < .5 ? -1 : 1; rx = clamp(rx, rx0 - 1, rx0 + 1); }
      if (!naval) { for (const by of [Math.floor(ROWS * 0.2), Math.floor(ROWS * 0.75)]) for (let x = 0; x < COLS; x++) if (m[by][x] === 'W') m[by][x] = 'B'; }
    }
    // 성
    const KR = big ? 2 : 1; // 대도시는 성이 더 크다
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const d = dist(x, y, kx, ky); if (d <= KR) m[y][x] = 'T'; else if (d === KR + 1) m[y][x] = 'L'; else if (d === KR + 2 && (m[y][x] === 'M' || m[y][x] === 'W')) m[y][x] = 'P'; }
    m[ky][kx] = 'K';
    // 성문 (공격측 방향 + 반대측)
    const gx = attLeft ? kx - KR - 1 : kx + KR + 1; m[ky][gx] = 'D';
    const ring = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (m[y][x] === 'L') ring.push([x, y]);
    const back = ring.filter(([x, y]) => (attLeft ? x > kx : x < kx) && Math.abs(y - ky) >= 1).sort(() => R() - .5)[0]; if (back) m[back[1]][back[0]] = 'D';
    const side = ring.filter(([x, y]) => y === ky - KR - 1 || y === ky + KR + 1).sort(() => R() - .5)[0]; if (side) m[side[1]][side[0]] = 'D';
    // 마을
    for (let k = 0, tries = 0; k < 3 && tries < 60; tries++) { const x = Math.floor(R() * COLS), y = Math.floor(R() * ROWS); if ((m[y][x] === 'P' || m[y][x] === 'G') && dist(x, y, kx, ky) >= KR + 3) { m[y][x] = 'V'; k++; } }
    // 공격측 진입로 정리
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < 3; x++) { const xx = attLeft ? x : COLS - 1 - x; if (m[y][xx] === 'M' || (m[y][xx] === 'W' && !naval)) m[y][xx] = 'P'; }
    return { m, kx, ky, KR };
  }
  function assignTypes(offs, city) {
    const c = Game.C(city); let x = c.xbow, s = c.sxbow, h = c.horse;
    const types = new Map();
    const byW = offs.slice().sort((a, b) => S(b, 'w') - S(a, 'w')), byI = offs.slice().sort((a, b) => S(b, 'i') - S(a, 'i'));
    for (const o of byW) if (h > 0 && S(o, 'w') >= 60) { types.set(o, 'cav'); h--; }
    for (const o of byI) if (!types.has(o) && s > 0) { types.set(o, 'sxbow'); s--; } else if (!types.has(o) && x > 0) { types.set(o, 'xbow'); x--; }
    return o => isTribe(o) ? (S(o, 'w') >= 85 ? 'beast' : S(o, 'w') >= 74 ? 'tiger' : 'rattan') : types.get(o) || (o.item >= 0 && ITEMS[o.item].mv ? 'cav' : 'inf');
  }
  // 출진 준비, 재고 차감 및 전투 배치는 동일한 운용 인원을 사용한다.
  function weaponCandidates(offs, city, naval=false, side='att') {
    const base=assignTypes(offs,city);
    return offs.filter((o,i)=>i>0 && !isTribe(o) && base(o)==='inf' && !(naval && side==='def' && i%2===0))
      .sort((a,b)=>b.sol-a.sol);
  }
  function weaponAssignments(offs,city,naval,side,wp) {
    const candidates=weaponCandidates(offs,city,naval,side), m=new Map();
    let i=0;
    for(const k of ['ram','cata','cbow','mong','nusun']) for(let n=0;n<(wp[k]||0)&&i<candidates.length;n++) m.set(candidates[i++],k);
    return m;
  }
  function run(setup) {
    return new Promise(resolve => {
      const { city, from, naval } = setup;
      const attLeft = CITIES[from].lon <= CITIES[city].lon;
      fitGrid();
      const map = genMap(city, attLeft, naval, from);
      const G = Game.G;
      const sea = Main.settings.bseason === false ? '여름' : SEASON(G.month);
      B = { setup, map: map.m, kx: map.kx, ky: map.ky, attLeft, naval, day: 1, side: 0, units: [], fire: Array.from({ length: ROWS }, () => Array(COLS).fill(0)), gate: {}, rice: [setup.att.rice, setup.def.rice], human: [setup.att.human, setup.def.human], auto: [!!setup.att.auto, !!setup.def.auto], f: [setup.att.f, setup.def.f], log: [], sel: null, mode: 'idle', reach: null, targets: null, resolve, over: false, wind: rnd(0, 5), ws: rnd(0, 3), weather: '맑음', captured: [], killed: [], season: sea, anim: [], reinf: [0, 0], city, form: [setup.att.form || null, setup.def.form || null] };
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (B.map[y][x] === 'D') B.gate[x + ',' + y] = 300 + Game.C(city).def;
      const tA0 = assignTypes(setup.att.offs, from), tD0 = assignTypes(setup.def.offs, city);
      const wmA = weaponAssignments(setup.att.offs,from,naval,'att',setup.att.wp||{}),
        wmD = weaponAssignments(setup.def.offs,city,naval,'def',setup.def.wp||{});
      const tA = o => wmA.get(o) || tA0(o), tD = o => wmD.get(o) || tD0(o);
      // 배치
      const attSlots = []; const mid = Math.floor(ROWS / 2); for (let x = naval ? 1 : 0; x < (naval ? 5 : 3); x++) for (let y = 0; y < ROWS; y++) { const xx = attLeft ? x : COLS - 1 - x; if (!naval || map.m[y][xx] === 'W') attSlots.push([xx, y]); }
      attSlots.sort((a, b) => Math.abs(a[1] - mid) - Math.abs(b[1] - mid) + (Math.abs(a[0] - (attLeft ? 1 : COLS - 2)) - Math.abs(b[0] - (attLeft ? 1 : COLS - 2))) * 2);
      if (!naval && setup.att.form) { const fk = p => shapeKey(setup.att.form, 2 - (attLeft ? p[0] : COLS - 1 - p[0]), p[1] - mid); attSlots.sort((p, q) => fk(p) - fk(q)); } // 진형 모양대로 배치
      const defSlots = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const d = dist(x, y, map.kx, map.ky); if (d <= (map.KR || 1)) defSlots.push([x, y, d]); }
      defSlots.sort((a, b) => a[2] - b[2]);
      if (setup.def.form) { const ah = p => (attLeft ? map.kx - p[0] : p[0] - map.kx), fd = setup.def.form; const dk = p => p[2] === 0 ? -99 : fd === '어린' ? p[2] - 0.6 * ah(p) : fd === '학익' ? p[2] - 0.35 * Math.abs(p[1] - map.ky) : fd === '장사' ? p[2] + 0.8 * Math.abs(p[1] - map.ky) - 0.2 * ah(p) : p[2]; defSlots.sort((p, q) => dk(p) - dk(q)); } // 수비측도 진형에 따라 성 안 자리를 고른다
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (dist(x, y, map.kx, map.ky) === (map.KR || 1) + 2 && B.map[y][x] !== 'W') defSlots.push([x, y, 3]);
      const mk = (o, side, [x, y], type, i) => ({ elv: WPT.includes(type) ? ((side ? setup.def : setup.att).elv || 0) : 0, o, side, x, y, sol: o.sol, type, moved: false, acted: false, conf: 0, alive: true, lead: i === 0, id: side + '-' + o.id, boat: B.map[y][x] === 'W', sol0: o.sol });
      setup.att.offs.forEach((o, i) => { const sl = attSlots.find(([x, y]) => !unitAt(x, y) && TER[B.map[y][x]].cost[0] < 50) || attSlots[i]; B.units.push(mk(o, 0, sl, tA(o), i)); });
      // 수상전: 수비측 절반(대장 제외)은 성 쪽 강가에 함선으로 배치
      const defWater = []; if (naval) { for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (map.m[y][x] === 'W') defWater.push([x, y, Math.abs(x - map.kx)]); defWater.sort((a, b) => a[2] - b[2] || Math.abs(a[1] - map.ky) - Math.abs(b[1] - map.ky)); }
      setup.def.offs.forEach((o, i) => { let sl = null; if (naval && i > 0 && i % 2 === 1) sl = defWater.find(([x, y]) => !unitAt(x, y)); if (!sl) sl = defSlots.find(([x, y]) => !unitAt(x, y)) || defSlots[i]; B.units.push(mk(o, 1, sl, tD(o), i)); });
      // 관직 효과
      B.titleB = [0, 1].map(sd => { const t = (Game.G.emperorTitle && Game.G.emperorTitle[B.f[sd]]) || 0; return t >= 4 ? (t - 3) * 0.03 : 0; });
      if (setup.chibi) { B.wind = B.attLeft ? 3 : 0; B.ws = 3; for (const u of B.units.filter(u => u.side === 0).slice(0, 4)) { B.fire[u.y][u.x] = 3; burnUnit(u); } log('적벽의 화공! 연환으로 묶인 함대가 불타오른다!'); }
      // 복병: 컴퓨터 수비측은 숲에 부대를 숨겨 둔다
      if (!setup.def.human) {
        const defU = B.units.filter(u => u.side === 1 && !u.lead && B.map[u.y][u.x] !== 'W');
        const forest = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const d = dist(x, y, map.kx, map.ky); if (B.map[y][x] === 'F' && d >= 3 && d <= 7 && !unitAt(x, y)) forest.push([x, y]); }
        shuffle(forest);
        for (const u of defU.slice(0, defU.length >= 4 ? 2 : defU.length >= 2 ? 1 : 0)) { const p = forest.pop(); if (!p) break; u.x = p[0]; u.y = p[1]; u.hid = true; }
      }
      newWeather(setup.wx0);
      buildScreen();
      log('전투 개시! ' + Game.fname(B.f[0]) + ' 대 ' + Game.fname(B.f[1]));
      { const jp = []; for (const sd of [0, 1]) { const us = B.units.filter(u => u.side === sd); for (const [x, y] of War.jointPairs(us.map(u => u.o))) jp.push(x.n + '·' + y.n); } if (jp.length) log('★ 의형제 합동 출진: ' + jp.slice(0, 2).join(', ') + ' — 공격 +4% · 수비 +3%'); }
      { const seen = new Set(); for (const u of B.units) for (const z of B.units) if (u.side === z.side && u.id !== z.id && Game.kinOf(u.o, z.o) && !seen.has(z.o.n + '/' + u.o.n)) { seen.add(u.o.n + '/' + z.o.n); if (seen.size <= 2) log('★ ' + u.o.n + '·' + z.o.n + ': 형제의 의 — 곁에서 싸우면 사기가 오른다'); } }
      for (const sd of [0, 1]) { const rv = Game.G.revenge && Game.G.revenge[B.f[sd]]; if (rv && rv.t === B.f[1 - sd] && rv.until >= Game.G.turnCount) log('★ ' + rv.by + ': 의형제 ' + rv.n + '의 복수! — ' + Game.fname(B.f[sd]) + ' 공격 +12%'); }
      if (B.form[0] && B.form[1]) { const e = formEdge(B.form[0], B.form[1]); log('진형: ' + Game.fname(B.f[0]) + ' ' + FN(B.form[0]) + '(숙련 ' + pEff(0, B.form[0]) + ') 대 ' + Game.fname(B.f[1]) + ' ' + FN(B.form[1]) + '(숙련 ' + pEff(1, B.form[1]) + ')' + (e > 0 ? ' — 공격군 상성 우위!' : e < 0 ? ' — 수비군 상성 우위!' : '')); }
      for (const u of B.units) { const ks = [...new Set([...(ABIL[u.o.n] || []), ...Game.sk(u.o)])]; if (ks.length) log('★ ' + u.o.n + ' 특기: ' + ks.map(k => k + '(' + (Game.SKILL_D[k] || ABIL_D[k]) + ')').join(', ')); }
      for (const sd of [0, 1]) if (B.titleB[sd]) log(Game.fname(B.f[sd]) + ' 관직(' + Game.TITLES[Game.G.emperorTitle[B.f[sd]]] + ') 위세: 공격 +' + Math.round(B.titleB[sd] * 100) + '%');
      Audio8.play(B.units.some(u => isTribe(u.o)) ? 'nanman' : naval ? 'naval' : (Math.random() < .5 ? 'siege' : 'battle'));
      setTimeout(async () => { if (B && !localStorage.getItem('sam3pwa_bhint') && [0, 1].some(sd => B.human[sd] && !B.auto[sd])) { localStorage.setItem('sam3pwa_bhint', '1'); await UI.msg('【첫 전투 안내 1/3】 아군 부대를 탭하면 이동할 수 있는 칸이 파랗게 표시됩니다. 파란 칸을 탭하여 경로를 확인하고, 한 번 더 탭하거나 이동 버튼으로 이동하세요. 설정에서 즉시 이동도 선택할 수 있습니다.', { noHist: true }); await UI.msg('【첫 전투 안내 2/3】 이동 후 오른쪽 행동 버튼(공격·화계·계략·일기토·고무…)을 고릅니다. 버튼을 길게 누르면 설명이 나옵니다.', { noHist: true }); await UI.msg('【첫 전투 안내 3/3】 적 총대장을 패주시키거나 적을 전멸시키면 승리합니다. 공격측은 본성 칸을 점령해도 이기며, 30일이 지나거나 군량이 떨어지면 집니다. 행동을 마치면 [턴 종료 ▶]를 누르세요.', { noHist: true }); } if (B) phase(); }, 300);
    });
  }
  const unitAt = (x, y) => B.units.find(u => u.alive && u.x === x && u.y === y);
  const enemyAdj = (u, x, y) => nb(x, y).some(([a, b]) => { const e = unitAt(a, b); return e && e.side !== u.side; });
  // 전투 날씨 확률(48차): 기존 계절 분포에 지도 날씨의 지역 차이를 더한다 — 우기 지역(남방 5~9월, 중원 7월)은 비가 늘고, 북방 겨울(그리고 3·11월 북쪽 끝)은 눈이 늘어난다
  function weatherProbs(season, city, month) {
    const win = season === '겨울';
    const p = win ? { 맑음: .55, 흐림: .25, 눈: .2 } : season === '여름' ? { 맑음: .56, 흐림: .22, 비: .22 } : { 맑음: .56, 흐림: .22, 비: .13, 안개: .09 };
    if (city >= 0 && CITIES[city] && !(typeof Main !== 'undefined' && Main.settings && Main.settings.bseason === false)) {
      const la = CITIES[city].lat, dr = month >= 5 && month <= 9 ? MapView.wxDens('rain', la, month) : 0, ds = [12, 1, 2, 3, 11].includes(month) ? MapView.wxDens('snow', la, month) : 0;
      if (dr > 0 && !win) { p.비 = (p.비 || 0) + .3 * dr; p.맑음 -= .2 * dr; p.흐림 -= .1 * dr; }
      if (win && la < 30) { p.눈 = .04; p.비 = .06; p.맑음 = .6; p.흐림 = .3; } // 남방의 겨울은 눈이 거의 없다
      if (ds > 0) { p.눈 = (p.눈 || 0) + (win ? .3 : .15) * ds; p.맑음 -= (win ? .2 : .1) * ds; p.흐림 -= (win ? .1 : .05) * ds; }
    }
    return p;
  }
  // 날씨 효과표(50차): 전투 규칙과 알림 문구가 같은 표를 읽는다. mv 이동력, cavmv 기병 추가 이동력, ranged 원거리 공격 배율, river 강 이동비용, nofire 화계 불가, douse 불길 소멸, fireP 화계 성공률 보정, spread 불길 번짐 배율
  const WX_FX = { 맑음: { fireP: .05, spread: 1.2 }, 흐림: {}, 비: { mv: -1, ranged: .8, river: 1, nofire: 1, douse: 1 }, 눈: { mv: -1, cavmv: -1, ranged: .8, nofire: 1 }, 안개: { ranged: .85, fireP: -.08, spread: .8 } };
  const wxf = () => WX_FX[B.weather] || {};
  function wxFxText(w) {
    const x = WX_FX[w] || {}, p = [];
    if (x.mv) p.push('이동력 ' + x.mv + (x.cavmv ? ' (기병 ' + (x.mv + x.cavmv) + ')' : ''));
    if (x.ranged) p.push('원거리 공격 −' + Math.round((1 - x.ranged) * 100) + '%');
    if (x.river) p.push('강 건너기 +' + x.river);
    if (x.nofire) p.push('화계 불가'); if (x.douse) p.push('번진 불이 꺼짐');
    if (x.fireP) p.push('화계 성공 ' + (x.fireP > 0 ? '+' : '−') + Math.round(Math.abs(x.fireP) * 100) + '%p');
    if (x.spread) p.push('불길 번짐 ×' + x.spread);
    return p.length ? p.join(' · ') : '특별한 효과 없음 (시야만 어둑함)';
  }
  const WX_WHY = {
    남방우기: ['남방 우기', '남녘의 장맛비', '습한 남쪽의 우기'], 장마: ['중원 장마철', '강가에 퍼붓는 장맛비', '길게 이어지는 장마'], 혹한: ['북방의 혹한', '삭풍 속의 큰 눈', '북녘의 폭설'], 북겨울: ['북방 겨울', '눈 덮인 북쪽의 겨울', '북쪽 들판의 눈발'], 추위: ['겨울 추위', '때아닌 눈발', '얼어붙은 겨울 하늘'], 철지난눈: ['북쪽 끝의 철 지난 눈', '계절을 거스른 눈', '북녘의 이른 눈·늦은 눈'], 남겨울: ['따뜻한 남방 겨울', '푸근한 남녘의 겨울'],
    맑음: { 봄: ['화창한 봄볕', '꽃바람 부는 봄'], 여름: ['쨍쨍한 여름', '뜨거운 한낮'], 가을: ['높고 맑은 가을 하늘', '선선한 가을바람'], 겨울: ['맑고 찬 겨울 하늘', '시린 겨울 햇살'] },
    흐림: { 봄: ['잔뜩 흐린 봄날', '꽃샘 구름'], 여름: ['후텁지근한 먹구름', '무더운 흐린 날'], 가을: ['쓸쓸한 가을 구름', '회색빛 가을 하늘'], 겨울: ['낮게 깔린 겨울 구름', '눈을 머금은 하늘'] },
    비: { 봄: ['봄비', '궂은 봄비'], 여름: ['한여름 소나기', '쏟아지는 여름비'], 가을: ['스산한 가을비', '추적추적 내리는 비'], 겨울: ['차가운 겨울비', '얼어붙을 듯한 비'] },
    안개: { 봄: ['자욱한 봄 안개', '새벽 물안개'], 여름: ['눅눅한 안개', '강가의 짙은 안개'], 가을: ['자욱한 가을 안개', '서리 낀 새벽 안개'], 겨울: ['얼어붙은 안개', '찬 안개'] },
    눈: { 봄: ['늦은 봄눈'], 여름: ['괴이한 눈'], 가을: ['이른 첫눈'], 겨울: ['함박눈', '소복이 쌓이는 눈'] }
  };
  const wxPick = a => a[Math.floor(Math.random() * a.length)];
  // 전투 시작 알림용: 날씨를 미리 굴리고 이유를 한 줄로 설명한다(49차). 같은 날씨가 1일째 하늘이 된다
  function rollWeather(city) {
    const G = Game.G, bs = !(typeof Main !== 'undefined' && Main.settings && Main.settings.bseason === false), m = G.month, season = bs ? SEASON(m) : '여름', pr = weatherProbs(season, city, m);
    let r = Math.random(), w = '맑음'; for (const k in pr) { if (r < pr[k]) { w = k; break; } r -= pr[k]; }
    const la = CITIES[city] ? CITIES[city].lat : 33, win = season === '겨울'; let why = wxPick((WX_WHY[w] || WX_WHY.맑음)[season] || ['날씨']);
    if (bs) {
      if (w === '비' && !win && m >= 5 && m <= 9 && MapView.wxDens('rain', la, m) > 0) why = wxPick(WX_WHY[la < 30 ? '남방우기' : '장마']);
      else if (w === '눈') why = wxPick(WX_WHY[win ? (la >= 37 ? '혹한' : la >= 34 ? '북겨울' : '추위') : '철지난눈']);
      else if (w === '맑음' && win && la < 30) why = wxPick(WX_WHY.남겨울);
    }
    return { w, why, text: why + ' — ' + w, fx: wxFxText(w) };
  }
  // 목적지 이번 달 예상 날씨(51차): 전투 날씨 확률표를 그대로 읽어 확률 순으로 돌려준다. bad는 확률 15% 이상인 악천후 중 가장 높은 것
  function forecast(city, month) {
    const G = Game.G, m = month || G.month, bs = !(typeof Main !== 'undefined' && Main.settings && Main.settings.bseason === false), season = bs ? SEASON(m) : '여름', pr = weatherProbs(season, city, m);
    const tot = Object.values(pr).reduce((a, b) => a + Math.max(0, b), 0) || 1, list = Object.entries(pr).map(([w, p]) => [w, Math.round(Math.max(0, p) / tot * 100)]).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]);
    const badL = list.filter(a => a[0] !== '맑음' && a[0] !== '흐림' && a[1] >= 15), bad = badL.length ? { w: badL[0][0], p: badL[0][1], fx: wxFxText(badL[0][0]).split(' · ').filter(x => !/강 건너기|불이 꺼짐/.test(x)).join(' · ').replace('이동력', '이동').replace('원거리 공격', '원거리') } : null;
    return { month: m, season, list, top: list[0][0], text: list.slice(0, 3).map(a => a[0] + ' ' + a[1] + '%').join(' · '), bad };
  }
  // 상단 「날씨」 버튼(51차): 지금 하늘의 효과와 바람, 이 지역 이번 달 날씨 분포를 한 번에 본다
  function wxInfo() {
    if (!B) return;
    const q = forecast(B.setup.city, Game.G.month);
    UI.toast('하늘: ' + B.weather + ' — ' + wxFxText(B.weather) + '\n바람: ' + WIND_N[B.wind] + '풍 ' + '●'.repeat(B.ws) + ' (불길은 바람 방향으로 번집니다)\n이번 달 ' + (CITIES[B.setup.city] || {}).n + ' 날씨 분포: ' + q.text, 6500);
  }
  // 전투 중 날씨가 바뀔 때의 알림(51차): 바뀐 날씨와 효과 한 줄. 효과 문구는 시작 알림과 같은 표(WX_FX)에서 온다
  function wxChanged(w0) {
    const w = B.weather, fx = wxFxText(w), t = '날씨가 바뀌었다: ' + w0 + ' → ' + w + '\n효과: ' + fx;
    log('날씨 변화 ' + w0 + ' → ' + w + ' — ' + fx);
    if (B.human && (B.human[0] || B.human[1]) && !(Main.settings && Main.settings.quiet)) UI.toast(t, 3800);
  }
  function newWeather(first) {
    const pr = weatherProbs(B.season, B.setup.city, Game.G.month); let r = Math.random(), w = '맑음'; for (const k in pr) { if (r < pr[k]) { w = k; break; } r -= pr[k]; }
    if (first) w = first; B.weather = w; if (chance(.35)) B.wind = (B.wind + (chance(.5) ? 1 : 5)) % 6; B.ws = clamp(B.ws + rnd(-1, 1), 0, 3);
    if (B.setup.naval && Game.G.year >= 208 && Game.G.year <= 209 && B.day >= 5 && B.units.some(u => u.alive && u.side === 1 && ['주유', '제갈량', '황개'].includes(u.o.n))) { B.wind = B.attLeft ? 3 : 0; B.ws = 3; B.weather = '맑음'; }
  }
  function log(t) { B.log.push(fixJosa(t)); if (B.log.length > 40) B.log.shift(); const L = $('#blog'); if (L) L.innerHTML = B.log.slice(-4).map(x => el('div', {}, x).outerHTML).join(''); }
  // ---------- 화면 ----------
  let side,topbar,battleObserver=null,battleRAF=0,battleResizeHandler=null;
  function buildScreen() {
    const scr = $('#battle'); scr.innerHTML = ''; scr.classList.remove('hidden'); $('#main').classList.add('hidden');
    topbar = el('div', { class: 'topbar' });
    const mapw = el('div', { class: 'bmap' }); cv = el('canvas', { class: 'px' }); mapw.append(cv);
    mapw.append(el('div', { class: 'mapctl' }, UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-plus'),alt:'확대'}),()=>{view.z=clamp(view.z*1.25,1,3);clampView();dirty=true;}),UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-minus'),alt:'축소'}),()=>{view.z=clamp(view.z/1.25,1,3);clampView();dirty=true;}),UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-fit'),alt:'전장 전체'}),()=>{view.z=1;clampView();dirty=true;})));
    side = el('div', { class: 'bside' });
    scr.append(topbar, el('div', { class: 'bbody' }, mapw, side));
    ctx = cv.getContext('2d');
    input(mapw);
    if(battleObserver)battleObserver.disconnect();if(battleResizeHandler)window.removeEventListener('resize',battleResizeHandler);battleResizeHandler=()=>{if(B&&mapw.isConnected)resize(mapw);};battleObserver=new ResizeObserver(battleResizeHandler);battleObserver.observe(mapw);window.addEventListener('resize',battleResizeHandler);resize(mapw);
    buildTiles(); terrainLayer=null; terrainKey=''; UXArt.preload(["unit-inf-0","unit-inf-1","unit-cav-0","unit-cav-1","unit-xbow-0","unit-xbow-1","unit-sxbow-0","unit-sxbow-1","unit-beast-0","unit-beast-1","unit-rattan-0","unit-rattan-1","unit-tiger-0","unit-tiger-1","unit-cata-0","unit-cata-1","unit-cbow-0","unit-cbow-1","unit-ram-0","unit-ram-1","unit-mong-0","unit-mong-1","unit-nusun-0","unit-nusun-1","unit-boat-0","unit-boat-1","unit-flag-0","unit-flag-1"],()=>{dirty=true});
    UXArt.preload(["sprite-inf-0-0","sprite-inf-0-1","sprite-inf-0-2","sprite-inf-0-3","sprite-inf-1-0","sprite-inf-1-1","sprite-inf-1-2","sprite-inf-1-3","sprite-cav-0-0","sprite-cav-0-1","sprite-cav-0-2","sprite-cav-0-3","sprite-cav-1-0","sprite-cav-1-1","sprite-cav-1-2","sprite-cav-1-3","sprite-xbow-0-0","sprite-xbow-0-1","sprite-xbow-0-2","sprite-xbow-0-3","sprite-xbow-1-0","sprite-xbow-1-1","sprite-xbow-1-2","sprite-xbow-1-3","sprite-sxbow-0-0","sprite-sxbow-0-1","sprite-sxbow-0-2","sprite-sxbow-0-3","sprite-sxbow-1-0","sprite-sxbow-1-1","sprite-sxbow-1-2","sprite-sxbow-1-3","sprite-rattan-0-0","sprite-rattan-0-1","sprite-rattan-0-2","sprite-rattan-0-3","sprite-rattan-1-0","sprite-rattan-1-1","sprite-rattan-1-2","sprite-rattan-1-3","sprite-tiger-0-0","sprite-tiger-0-1","sprite-tiger-0-2","sprite-tiger-0-3","sprite-tiger-1-0","sprite-tiger-1-1","sprite-tiger-1-2","sprite-tiger-1-3","sprite-beast-0-0","sprite-beast-0-1","sprite-beast-0-2","sprite-beast-0-3","sprite-beast-1-0","sprite-beast-1-1","sprite-beast-1-2","sprite-beast-1-3"],()=>{dirty=true});
    UXArt.preload(["sprite-ram-0-0","sprite-ram-0-1","sprite-ram-0-2","sprite-ram-0-3","sprite-ram-1-0","sprite-ram-1-1","sprite-ram-1-2","sprite-ram-1-3","sprite-cata-0-0","sprite-cata-0-1","sprite-cata-0-2","sprite-cata-0-3","sprite-cata-1-0","sprite-cata-1-1","sprite-cata-1-2","sprite-cata-1-3","sprite-cbow-0-0","sprite-cbow-0-1","sprite-cbow-0-2","sprite-cbow-0-3","sprite-cbow-1-0","sprite-cbow-1-1","sprite-cbow-1-2","sprite-cbow-1-3","sprite-mong-0-0","sprite-mong-0-1","sprite-mong-0-2","sprite-mong-0-3","sprite-mong-1-0","sprite-mong-1-1","sprite-mong-1-2","sprite-mong-1-3","sprite-nusun-0-0","sprite-nusun-0-1","sprite-nusun-0-2","sprite-nusun-0-3","sprite-nusun-1-0","sprite-nusun-1-1","sprite-nusun-1-2","sprite-nusun-1-3","gate-damage-0","gate-damage-1","gate-damage-2"],()=>{dirty=true});
    UXArt.preload(Object.keys(TER).map(t=>terrainName(t)),()=>{terrainKey='';dirty=true});
    UXArt.preload(['attack','fire','arrow','dust','rally','gate'].map(k=>'fx-'+k),()=>{dirty=true}); renderSide();if(battleRAF)cancelAnimationFrame(battleRAF);loop();
  }
  function resize(w) { const r=w.getBoundingClientRect();if(r.width<2||r.height<2)return;const dpr=Math.min(typeof Main !== 'undefined' && Main.settings.lowfx ? 1 : 2, devicePixelRatio || 1); view.vw = r.width; view.vh = r.height; view.dpr = dpr; const nw=Math.round(r.width*dpr),nh=Math.round(r.height*dpr);if(cv.width!==nw)cv.width=nw;if(cv.height!==nh)cv.height=nh; const s1 = r.width / ((COLS + 0.5) * Math.sqrt(3)), s2 = r.height / ((ROWS - 1) * 1.5 + 2); view.base = Math.min(s1, s2); clampView(); dirty = true; }
  function clampView() { const s = view.base * view.z; view.s = s; const W = (COLS + 0.5) * Math.sqrt(3) * s, H = ((ROWS - 1) * 1.5 + 2) * s; view.ox = W <= view.vw ? (view.vw - W) / 2 : clamp(view.ox, view.vw - W, 0); view.oy = H <= view.vh ? (view.vh - H) / 2 : clamp(view.oy, view.vh - H, 0); }
  const hc = (x, y) => [view.ox + view.s * Math.sqrt(3) * (x + 0.5 + 0.5 * (y & 1)), view.oy + view.s * (1 + 1.5 * y)];
  function focusUnit(u) { if (!u) return; const target=clamp(Math.max(view.z,38/(Math.sqrt(3)*view.base)),1,3);if(target>view.z){view.z=target;clampView();} const [x,y] = hc(u.x,u.y); view.ox += view.vw/2-x; view.oy += view.vh/2-y; clampView(); dirty = true; }
  function nextUnit() { if (!isHumanTurn() || B.mode === 'target') return; const units = B.units.filter(u => u.alive && u.side === B.side && !u.acted); if (!units.length) return; const u = units[(units.indexOf(B.sel)+1)%units.length]; if (B.undo && B.undo.u !== u) B.undo = null; B.sel=u; B.plan=null; B.inspect=null; B.reach=!u.moved && !u.conf ? reachable(u) : null; B.mode='act'; focusUnit(u); renderSide(); }
  function input(w) {
    const ptrs = new Map(); let st = null, moved = false, pin = null;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (ptrs.size === 1) { st = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; moved = false; } else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const r=cv.getBoundingClientRect(), mx=(a[0]+b[0])/2-r.left, my=(a[1]+b[1])/2-r.top; pin = { d: Math.max(1,Math.hypot(a[0] - b[0], a[1] - b[1])), z: view.z, wx:(mx-view.ox)/view.s, wy:(my-view.oy)/view.s }; moved = true; } });
    cv.addEventListener('pointermove', e => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (pin && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; view.z=TouchMath.pinch(pin.z,pin.d,Math.hypot(a[0]-b[0],a[1]-b[1]),1,3); const r=cv.getBoundingClientRect(), s=view.base*view.z; view.ox=(a[0]+b[0])/2-r.left-pin.wx*s; view.oy=(a[1]+b[1])/2-r.top-pin.wy*s; clampView(); dirty = true; } else if (st && ptrs.size === 1) { const dx = e.clientX - st.x, dy = e.clientY - st.y; if (Math.hypot(dx, dy) > 10) moved = true; if (moved) { view.ox = st.ox + dx; view.oy = st.oy + dy; clampView(); dirty = true; } } });
    // 60차: 전장을 길게 누르면 그 칸의 부대·지형 카드를 보여 준다 (적 부대도 선택하지 않고 확인, 손을 떼면 닫힘 · 이어지는 탭은 무시)
    let pT = 0; const pEnd = () => { clearTimeout(pT); document.querySelectorAll('.peek.bpk').forEach(p => p.remove()); };
    cv.addEventListener('pointerdown', e => { pEnd(); bpeeked = false; const px = e.clientX, py = e.clientY; pT = setTimeout(() => { if (moved || ptrs.size !== 1 || !B || B.over) return; const h = hexAt(px, py); if (!h) return; bpeeked = true; peekHex(h[0], h[1], px, py); }, 480); });
    cv.addEventListener('pointermove', e => { if (st && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 10) pEnd(); });
    cv.addEventListener('pointerup', () => setTimeout(() => { pEnd(); bpeeked = false; }, 0)); cv.addEventListener('pointercancel', () => { pEnd(); bpeeked = false; }); cv.addEventListener('contextmenu', e => e.preventDefault());
    const up = e => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pin = null; if (ptrs.size === 1) { const [a]=ptrs.values(); st={x:a[0],y:a[1],ox:view.ox,oy:view.oy}; moved=true; } if (!ptrs.size) { if (!moved) tapAt(e.clientX, e.clientY); st = null; } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);pin=null;moved=true;const a=ptrs.values().next().value;st=a?{x:a[0],y:a[1],ox:view.ox,oy:view.oy}:null;});
  }
  let bpeeked = false;
  function peekHex(x, y, sx, sy) {
    const raw = unitAt(x, y), u = raw && !(raw.hid && B.human[1-raw.side] && !B.human[raw.side]) ? raw : null, t = TER[B.map[y][x]], ty = u ? TYPE[u.type] : null, rows = [];
    rows.push(el('div', {}, el('b', {}, t.n), ' · 방어 ×' + t.def + (B.fire[y][x] > 0 ? ' · 불길' : '') + ' · 이동비용 보병 ' + t.cost[0] + (t.burn ? ' · 화공 ' + Math.round(t.burn * 100) + '%' : '')));
    if (u && u.alive) rows.push(el('div', {}, el('b', {}, u.o.n + (u.lead ? ' [대장]' : '')), ' — ' + Game.fname(B.f[u.side]) + ' · ' + (ty ? ty.n : u.type)), el('div', { class: 'pk' }, el('span', { class: 'dim' }, '병력'), el('span', {}, fmt(u.sol) + ' / ' + fmt(u.sol0) + ' (' + Math.round(u.sol / Math.max(1, u.sol0) * 100) + '%)'), el('span', { class: 'dim' }, '능력'), el('span', {}, '무' + S(u.o, 'w') + ' 지' + S(u.o, 'i') + ' 육' + S(u.o, 'l') + ' 수' + S(u.o, 'v'))), el('div', { class: 'dim' }, (u.conf ? '혼란 · ' : '') + (u.acted ? '행동완료' : u.moved ? '이동함' : '대기 중')));
    else rows.push(el('div', { class: 'dim' }, '비어 있는 칸'));
    const sl = B.sel; // 61차: 선택된 아군 부대가 이 적을 공격할 때의 예상 피해와 반격
    if (u && u.alive && sl && sl.alive && sl.side !== u.side) {
      const q = estAtk(sl, u), rg = (a, b) => a === b ? fmt(a) : fmt(a) + '~' + fmt(b);
      rows.push(el('div', { class: 'est' }, el('div', {}, '▶ ' + sl.o.n + ' 공격 시' + (sl.acted ? ' (행동완료)' : '') + (q.amb ? ' · 복병 ×1.3' : '')),
        el('div', { class: 'foe' }, '적 −' + rg(q.lo, q.hi) + ' (남는 병력 ' + rg(u.sol - q.hi, u.sol - q.lo) + ')' + (q.hi >= u.sol ? ' · 전멸 가능' : '')),
        el('div', {}, q.ranged ? '원거리 공격 — 반격 없음' : q.hi >= u.sol && q.lo >= u.sol ? '반격 없음 (적 전멸)' : '반격 −' + rg(q.clo, q.chi) + ' (아군 남는 병력 ' + rg(sl.sol - q.chi, sl.sol - q.clo) + ')'),
        (() => { const sk = estSkill(sl, u); return el('div', {}, el('div', { class: sk.fire.ok ? '' : 'dim' }, '화계 ' + pct(sk.fire.p) + (sk.fire.ok ? '' : ' (이 칸에는 쓸 수 없음)')), el('div', { class: sk.trickOk ? '' : 'dim' }, '계략 ' + sk.trick.map(x => x.n + ' ' + pct(x.p).replace('성공 ', '')).join(' · ') + (sk.trickOk ? '' : ' (쓸 수 없음 — 사거리 밖·이미 혼란)'))); })(),
        q.d > q.reach ? el('div', { class: 'dim' }, '사거리 밖(거리 ' + q.d + ') — 인접해 싸운다고 가정 (지형은 현재 위치 기준)') : null));
    }
    const card = el('div', { class: 'peek bpk' }, ...rows); document.body.append(card); const r = card.getBoundingClientRect();
    card.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, sx - r.width / 2)) + 'px'; card.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, sy - r.height - 36 < 4 ? sy + 36 : sy - r.height - 36)) + 'px';
  }
  function hexAt(sx, sy) { const r = cv.getBoundingClientRect(); const x = sx - r.left, y = sy - r.top; let best = 1e9, bh = null; for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) { const [cx, cy] = hc(i, j); const d = Math.hypot(cx - x, cy - y); if (d < best) { best = d; bh = [i, j]; } } return best < view.s * 1.05 ? bh : null; }
  // ---------- 타일 생성 (절차적 도트) ----------
  function buildTiles() {
    tiles = {}; const N = 24, Hh = 28;
    const sea = B.season;
    const pal = { P: sea === '겨울' ? ['#a8b0a0', '#c8ccc8'] : sea === '가을' ? ['#b8a050', '#a88c40'] : sea === '봄' ? ['#80a848', '#70983c'] : ['#6c9838', '#5c8830'], G: sea === '겨울' ? ['#b8c0b4', '#e0e4e8'] : sea === '가을' ? ['#c8a848', '#b08c38'] : ['#90b850', '#78a040'] };
    for (const t of Object.keys(TER)) for (let vv = 0; vv < 3; vv++) {
      const c = document.createElement('canvas'); c.width = N; c.height = Hh; const g = c.getContext('2d');
      const R = mulberry(t.charCodeAt(0) * 99 + vv * 1013);
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); g.lineTo(N / 2 + N / 2 * Math.cos(a) * 1.0, Hh / 2 + Hh / 2 * Math.sin(a)); } g.closePath(); g.save(); g.clip();
      const fill = (a, b) => { for (let y = 0; y < Hh; y++) for (let x = 0; x < N; x++) { g.fillStyle = ((x + y) & 1) && R() < .6 ? b : a; g.fillRect(x, y, 1, 1); } };
      const base = pal.P;
      if (t === 'P') { fill(base[0], base[1]); for (let k = 0; k < 9; k++) { const x = R() * N | 0, y = R() * Hh | 0; g.fillStyle = sea === '겨울' ? '#f4f8fc' : k % 3 ? '#4c7428' : '#c8b878'; g.fillRect(x, y, k % 3 ? 1 : 2, 1); } if (sea === '봄') { g.fillStyle = '#f0a0c0'; for (let k = 0; k < 3; k++) g.fillRect(R() * N | 0, R() * Hh | 0, 1, 1); } }
      if (t === 'G') { fill(pal.G[0], pal.G[1]); g.fillStyle = sea === '겨울' ? '#fff' : '#486c20'; for (let k = 0; k < 10; k++) { const x = R() * N | 0, y = R() * Hh | 0; g.fillRect(x, y, 1, 2); g.fillRect(x + 1, y + 1, 1, 1); } }
      if (t === 'F') { fill(base[0], base[1]); if (sea === '봄') { g.fillStyle = '#f8b8d0'; for (let k = 0; k < 5; k++) g.fillRect(R() * N | 0, R() * Hh | 0, 1, 1); } for (let k = 0; k < 7; k++) { const x = 3 + R() * (N - 6) | 0, y = 4 + R() * (Hh - 8) | 0; g.fillStyle = '#204818'; g.fillRect(x - 3, y - 2, 7, 5); g.fillRect(x - 2, y - 4, 5, 2); g.fillStyle = sea === '가을' ? '#c86828' : sea === '겨울' ? '#e8f0f0' : '#3c7828'; g.fillRect(x - 2, y - 3, 3, 3); g.fillStyle = '#583818'; g.fillRect(x, y + 3, 1, 2); } }
      if (t === 'M') { fill('#9c8458', '#8c7448'); for (let k = 0; k < 3; k++) { const x = 4 + k * 7, y = 8 + (k % 2) * 6; g.fillStyle = '#4c3820'; for (let i = 0; i < 7; i++) g.fillRect(x - i, y + i, i * 2 + 1, 1); g.fillStyle = '#c8b088'; for (let i = 0; i < 6; i++) g.fillRect(x - i + 1, y + i, i, 1); g.fillStyle = sea === '겨울' || k === 1 ? '#f8f8f8' : '#d8c8a0'; g.fillRect(x - 1, y + 1, 3, 2); } }
      if (t === 'W') { if (sea === '겨울') fill('#4c74b8', '#5880c0'); else if (sea === '가을') fill('#28509c', '#20488c'); else fill('#2c58b0', '#2450a0'); g.fillStyle = sea === '겨울' ? '#d8e8f8' : '#6890e0'; for (let k = 0; k < 6; k++) { const x = R() * N | 0, y = R() * Hh | 0; g.fillRect(x, y, 3, 1); g.fillRect(x + 3, y - 1, 2, 1); } }
      if (t === 'B') { fill('#2c58b0', '#2450a0'); g.fillStyle = '#8c6430'; g.fillRect(0, 9, N, 10); g.fillStyle = '#5c3c18'; for (let x = 0; x < N; x += 3) g.fillRect(x, 9, 1, 10); g.fillRect(0, 9, N, 1); g.fillRect(0, 18, N, 1); }
      if (t === 'L') { fill('#888078', '#787068'); g.fillStyle = '#504840'; for (let y = 0; y < Hh; y += 4) { g.fillRect(0, y, N, 1); for (let x = (y / 4 % 2) * 3; x < N; x += 6) g.fillRect(x, y, 1, 4); } g.fillStyle = '#a8a098'; for (let x = 0; x < N; x += 4) g.fillRect(x, 3, 2, 2); }
      if (t === 'D') { fill('#888078', '#787068'); g.fillStyle = '#603818'; g.fillRect(6, 6, 12, 18); g.fillStyle = '#7c4c20'; g.fillRect(7, 7, 10, 16); g.fillStyle = '#c8a050'; for (let y = 9; y < 22; y += 4) { g.fillRect(9, y, 1, 1); g.fillRect(14, y, 1, 1); } g.fillStyle = '#301808'; g.fillRect(12, 7, 1, 16); }
      if (t === 'T') { fill('#b8a888', '#a89878'); g.fillStyle = '#704830'; g.fillRect(4, 10, 7, 5); g.fillRect(13, 15, 7, 5); g.fillStyle = '#383838'; g.fillRect(3, 8, 9, 2); g.fillRect(12, 13, 9, 2); }
      if (t === 'V') { fill(base[0], base[1]); for (let k = 0; k < 3; k++) { const x = 2 + k * 7 + (R() * 2 | 0), y = 6 + ((k + vv) % 2) * 8; g.fillStyle = '#d8c8a0'; g.fillRect(x, y + 3, 6, 4); g.fillStyle = sea === '겨울' ? '#f0f4f8' : '#a07838'; g.fillRect(x - 1, y + 1, 8, 2); g.fillRect(x, y, 6, 1); g.fillStyle = '#583818'; g.fillRect(x + 2, y + 5, 2, 2); } g.fillStyle = '#c8b078'; g.fillRect(0, 22, N, 1); }
      if (t === 'K') { fill('#b8a888', '#a89878'); g.fillStyle = '#c03030'; g.fillRect(6, 11, 12, 10); g.fillStyle = '#e8d8b0'; g.fillRect(8, 13, 8, 8); g.fillStyle = '#282828'; g.fillRect(3, 8, 18, 3); g.fillRect(6, 5, 12, 2); g.fillStyle = '#e0b030'; g.fillRect(11, 3, 2, 2); g.fillStyle = '#481010'; g.fillRect(11, 16, 2, 5); }
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 180 * (60 * k - 30); g.lineTo(N / 2 + (N / 2 - .5) * Math.cos(a), Hh / 2 + (Hh / 2 - .5) * Math.sin(a)); } g.stroke();
      tiles[t + vv] = c; if (!vv) tiles[t] = c;
    }
    // 유닛 스프라이트
    for (const ty of ['inf', 'cav', 'xbow', 'boat', 'ram', 'flag', 'beast', 'rattan', 'tiger', 'cata', 'cbow', 'mong', 'nusun']) for (const s of [0, 1]) tiles['u_' + ty + s] = unitSprite(ty, s);
    for (let fr = 0; fr < 3; fr++) { const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d'); const R = mulberry(fr * 7 + 1); for (let k = 0; k < 40; k++) { const x = 3 + R() * 10 | 0, y = 4 + R() * 11 | 0; const h = 15 - y; g.fillStyle = h > 8 ? '#fff0a0' : h > 4 ? '#f8a020' : '#d83010'; if (Math.abs(x - 8) < 7 - h * .4) g.fillRect(x, y, 2, 2); } tiles['fire' + fr] = c; }
  }
  function unitSprite(ty, side) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d');
    const P = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const body = side ? '#304080' : '#803020', skin = '#e8b888';
    if (ty === 'boat') { P(1, 10, 14, 3, '#6c4020'); P(0, 9, 16, 1, '#a07040'); P(2, 13, 12, 1, '#402010'); P(3, 8, 9, 1, '#8c5c2c'); for (let x = 2; x < 14; x += 3) P(x, 14, 1, 2, '#c8a060'); P(7, 1, 1, 8, '#5c3818'); P(8, 2, 6, 5, body); P(8, 2, 6, 1, '#e8e0c8'); P(1, 7, 2, 2, '#a07040'); return c; }
    if (ty === 'ram') { P(1, 9, 13, 3, '#7c5028'); P(0, 10, 2, 1, '#c8c8d0'); P(3, 6, 9, 3, '#5c3818'); P(3, 5, 9, 1, '#8c6030'); P(3, 12, 2, 2, '#302010'); P(10, 12, 2, 2, '#302010'); P(13, 7, 2, 2, body); return c; }
    if (ty === 'flag') { P(7, 1, 1, 14, '#3c2818'); P(8, 1, 7, 6, body); P(8, 1, 7, 1, '#ffe040'); P(10, 3, 3, 2, '#ffe040'); return c; }
    if (ty === 'tiger') { P(2, 8, 10, 4, '#e08020'); for (let x = 3; x < 12; x += 2) P(x, 8, 1, 4, '#302010'); P(11, 6, 3, 3, '#e08020'); P(13, 7, 1, 1, '#000'); P(3, 12, 1, 3, '#a05010'); P(10, 12, 1, 3, '#a05010'); P(0, 8, 2, 1, '#e08020'); P(6, 3, 3, 5, body); P(6, 1, 3, 2, '#c09060'); P(5, 0, 5, 1, '#40a040'); P(10, 2, 1, 7, '#8c6030'); return c; }
    else if (ty === 'beast') { P(1, 5, 11, 7, '#8c8c94'); P(10, 4, 4, 5, '#9c9ca4'); P(13, 8, 1, 5, '#8c8c94'); P(12, 9, 1, 2, '#f0f0e0'); P(11, 5, 1, 1, '#000'); P(2, 12, 2, 3, '#6c6c74'); P(8, 12, 2, 3, '#6c6c74'); P(0, 7, 1, 3, '#6c6c74'); P(4, 2, 4, 3, body); P(4, 0, 4, 2, '#c09060'); P(3, 0, 6, 1, '#40a040'); }
    else if (ty === 'rattan') { P(5, 4, 6, 7, '#c8a040'); P(5, 6, 6, 1, '#8c6c20'); P(5, 8, 6, 1, '#8c6c20'); P(6, 1, 4, 3, '#c09060'); P(5, 0, 6, 1, '#40a040'); P(6, 11, 1, 4, '#3c2818'); P(9, 11, 1, 4, '#3c2818'); P(12, 0, 1, 15, '#6c4020'); P(11, 0, 3, 2, '#d8d8e0'); P(1, 5, 4, 6, '#a07820'); P(2, 6, 2, 4, body); }
    else if (ty === 'mong') { P(0, 10, 16, 3, '#5c3818'); P(1, 9, 14, 1, '#7c5028'); P(2, 13, 12, 1, '#302010'); P(2, 5, 11, 4, '#6c5a40'); P(2, 5, 11, 1, '#8c7a58'); for (let x = 3; x < 13; x += 3) P(x, 6, 1, 3, '#4c3c28'); P(0, 8, 3, 2, '#c8c8d0'); P(11, 2, 1, 3, '#3c2818'); P(12, 2, 3, 2, body); P(5, 3, 3, 2, skin); }
    else if (ty === 'nusun') { P(0, 11, 16, 2, '#6c4020'); P(1, 10, 14, 1, '#a07040'); P(2, 13, 12, 1, '#302010'); P(3, 6, 10, 4, '#8c5c2c'); P(3, 6, 10, 1, '#c8a060'); P(4, 1, 8, 1, '#5c3818'); P(4, 2, 1, 4, '#5c3818'); P(11, 2, 1, 4, '#5c3818'); P(5, 2, 6, 3, body); P(6, 3, 1, 1, skin); P(9, 3, 1, 1, skin); P(13, 1, 1, 9, '#3c2818'); P(13, 1, 3, 3, body); }
    else if (ty === 'cata') { P(1, 11, 14, 2, '#7c5028'); P(2, 13, 3, 2, '#302010'); P(11, 13, 3, 2, '#302010'); P(6, 5, 3, 6, '#5c3818'); P(2, 3, 9, 1, '#a07040'); P(3, 2, 1, 1, '#a07040'); P(1, 1, 3, 3, '#9c9ca4'); P(11, 3, 3, 1, '#8c6030'); P(12, 4, 1, 4, '#c8c8d0'); P(12, 8, 2, 3, body); P(12, 6, 2, 2, skin); }
    else if (ty === 'cbow') { P(2, 11, 12, 2, '#7c5028'); P(3, 13, 2, 2, '#302010'); P(11, 13, 2, 2, '#302010'); P(4, 7, 8, 2, '#5c3818'); P(1, 8, 4, 1, '#c8c8d0'); P(11, 3, 2, 9, '#a07040'); P(12, 3, 1, 9, '#e8e0c8'); P(5, 5, 2, 2, body); P(5, 3, 2, 2, skin); P(5, 2, 2, 1, '#404040'); }
    else if (ty === 'cav') { P(2, 8, 10, 4, '#7c5028'); P(11, 6, 3, 3, '#7c5028'); P(13, 7, 2, 1, '#000'); P(3, 12, 1, 3, '#4c3018'); P(10, 12, 1, 3, '#4c3018'); P(1, 9, 1, 3, '#2c1c10'); P(6, 3, 3, 5, body); P(6, 1, 3, 2, skin); P(6, 0, 3, 1, '#202020'); P(9, 0, 1, 8, '#c8c8d0'); }
    else if (ty === 'xbow') { P(6, 5, 4, 6, body); P(6, 2, 4, 3, skin); P(6, 1, 4, 1, '#202020'); P(6, 11, 1, 4, '#3c2818'); P(9, 11, 1, 4, '#3c2818'); P(10, 5, 4, 1, '#6c4020'); P(13, 3, 1, 5, '#a07040'); P(3, 6, 3, 1, skin); }
    else { P(6, 5, 4, 6, body); P(6, 2, 4, 3, skin); P(5, 1, 6, 1, '#404040'); P(6, 11, 1, 4, '#3c2818'); P(9, 11, 1, 4, '#3c2818'); P(11, 0, 1, 15, '#8c6030'); P(10, 0, 3, 2, '#d8d8e0'); P(2, 6, 4, 5, '#a08040'); }
    // 외곽선
    const d = g.getImageData(0, 0, 16, 16); const o = g.createImageData(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = (y * 16 + x) * 4; if (d.data[i + 3]) { o.data.set(d.data.slice(i, i + 4), i); continue; } const has = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const xx = x + a, yy = y + b; return xx >= 0 && yy >= 0 && xx < 16 && yy < 16 && d.data[(yy * 16 + xx) * 4 + 3]; }); if (has) { o.data[i + 3] = 255; } }
    g.putImageData(o, 0, 0); return c;
  }
  // ---------- 그리기 ----------
  let fr = 0, lastT = 0;
  function loop(t = 0) { if (!B || B.over && B.closed) return; battleRAF=requestAnimationFrame(loop);if(document.hidden)return; if (t - lastT > 220) { lastT = t; fr++; dirty = true; } if(B.anim.length||(B.fxs&&B.fxs.length)||(B.pops&&B.pops.length))dirty=true; if (dirty) { dirty = false; draw(t); } }
  let terrainLayer=null, terrainKey='';
  function terrainName(t){return 'terrain-'+({봄:'spring',여름:'summer',가을:'autumn',겨울:'winter'}[B.season]||'summer')+'-'+t;}
  function drawTerrain(g,tw,th){
    const key=[cv.width,cv.height,view.ox,view.oy,view.s,B.season,B.map.map(r=>r.join('')).join('/')].join('|');
    if(!terrainLayer||terrainKey!==key){
      if(!terrainLayer)terrainLayer=document.createElement('canvas');
      terrainLayer.width=cv.width;terrainLayer.height=cv.height;const q=terrainLayer.getContext('2d');
      q.setTransform(view.dpr,0,0,view.dpr,0,0);q.fillStyle='#182a24';q.fillRect(0,0,view.vw,view.vh);q.imageSmoothingEnabled=true;
      for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const [cx,cy]=hc(x,y);if(cx+tw<0||cy+th<0||cx-tw>view.vw||cy-th>view.vh)continue;const t=B.map[y][x], art=UXArt.image(terrainName(t));q.drawImage(art||tiles[t+((x*7+y*13)%3)],cx-tw/2,cy-th/2,tw,th);}
      terrainKey=key;
    }
    g.drawImage(terrainLayer,0,0,view.vw,view.vh);
  }
  function draw(t) {
    const g = ctx; g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); g.imageSmoothingEnabled = false;
    g.fillStyle = '#101810'; g.fillRect(0, 0, view.vw, view.vh);
    const s = view.s, tw = s * Math.sqrt(3) + 1, th = s * 2 + 1;
    drawTerrain(g,tw,th);
    // 이동 범위/대상
    const hexPath = (cx, cy, r) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 30); g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.closePath(); };
    // 수전 병기를 고르면 물 칸의 유불리를 빗금으로 보여 준다 (청록=대하 +12%, 호박=연안 −7%, 적색=육상 병기의 물 위 −30%)
    if (B.sel && B.sel.alive && (B.sel.type === 'mong' || B.sel.type === 'nusun' || B.sel.type === 'cata' || B.sel.type === 'cbow' || B.sel.type === 'ram')) {
      const ship = B.sel.type === 'mong' || B.sel.type === 'nusun'; let nOpen = 0, nShore = 0, nW = 0;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (B.map[y][x] === 'W') {
        const shore = nb(x, y).some(([a, b]) => B.map[b][a] !== 'W' && B.map[b][a] !== 'B'); const [cx, cy] = hc(x, y); nW++; if (shore) nShore++; else nOpen++;
        g.save(); hexPath(cx, cy, s * .95); g.clip(); g.strokeStyle = ship ? (shore ? 'rgba(255,190,60,.55)' : 'rgba(110,235,255,.6)') : 'rgba(255,70,60,.5)'; g.lineWidth = Math.max(1, Math.round(s / 12));
        const st = Math.max(4, Math.round(s / 3)); g.beginPath(); for (let o = -s * 2; o < s * 2; o += st) { g.moveTo(cx + o - s, cy + s); g.lineTo(cx + o + s, cy - s); } g.stroke(); g.restore();
      }
      if (nW) { const tx = ship ? '■ 청록 대하 +12%  ■ 호박 연안 −7%  (뭍 −25%)' : '■ 적색 물 위 −30%'; g.font = 'bold ' + Math.max(9, Math.round(s * .5)) + 'px Galmuri11, monospace'; g.textBaseline = 'bottom'; g.textAlign = 'left'; const px = 6, py = view.vh - 6, w = g.measureText(tx).width + 8; g.fillStyle = 'rgba(8,16,24,.8)'; g.fillRect(px - 2, py - Math.round(s * .5) - 4, w, Math.round(s * .5) + 6); g.fillStyle = ship ? '#9ef' : '#f98'; g.fillText(tx, px + 2, py); }
    }
    if (B.reach) for (const k of B.reach.keys()) { const [x, y] = k.split(',').map(Number); const [cx, cy] = hc(x, y); hexPath(cx, cy, s * .92); g.fillStyle = 'rgba(80,160,255,.38)'; g.fill(); }
    const planned=B.plan;if(RoutePreview.valid(planned,B.sel,B.reach)&&B.mode!=='target'&&isHumanTurn()){const pts=RoutePreview.path(B.reach.prev,B.sel.x+','+B.sel.y,planned.key).map(([x,y])=>hc(x,y));if(pts.length>1){g.save();g.lineCap='round';g.lineJoin='round';for(const [w,c] of [[Math.max(5,s*.27),'#24392e'],[Math.max(2,s*.14),'#f5d78d']]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();}const [x,y]=pts[pts.length-1];const [px,py]=pts[pts.length-2];BattleVisual.arrow(g,px,py,x,y,s,'#ffe7ae',.28);hexPath(x,y,s*.89);g.strokeStyle='#fff0aa';g.lineWidth=3;g.stroke();g.restore();}}
    if (B.targets) for (const [x, y] of B.targets) { const [cx, cy] = hc(x, y); hexPath(cx, cy, s * .92); g.fillStyle = (fr & 1) ? 'rgba(255,60,40,.5)' : 'rgba(255,200,40,.45)'; g.fill(); }
    if(!Main.settings.classicUI && isHumanTurn() && B.sel?.alive && B.sel.side===B.side && !B.sel.acted) {
      const u=B.sel, e=B.inspect;
      if(e?.alive && e.side!==u.side && !e.hid && targetsFor(u,'atk').some(([x,y])=>x===e.x&&y===e.y)) {
        const [ax,ay]=hc(u.x,u.y),[bx,by]=hc(e.x,e.y);
        BattleVisual.arrow(g,ax,ay,bx,by,s,'#ffb376',.65);
      }
    }
    // 불
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (B.fire[y][x] > 0) { const [cx, cy] = hc(x, y); const art=UXArt.image('fx-fire'); const size=s*(1.45+.1*((fr+x+y)%3));g.drawImage(art||tiles['fire'+((fr+x+y)%3)],cx-size/2,cy-size*.65,size,size); }
    // 성문 HP
    for (const k in B.gate) { const [x, y] = k.split(',').map(Number); if (B.map[y][x] !== 'D') continue; const [cx,cy]=hc(x,y),ratio=clamp(B.gate[k]/(300+Game.C(B.city).def),0,1);if(!Main.settings.classicUI){const im=UXArt.image('gate-damage-'+(ratio>.67?0:ratio>.33?1:2));if(im)g.drawImage(im,cx-s*.85,cy-s*.95,s*1.7,s*1.7);}g.fillStyle = '#000'; g.fillRect(cx - s * .6, cy + s * .55, s * 1.2, 3); g.fillStyle = '#e0c040'; g.fillRect(cx - s * .6, cy + s * .55, s * 1.2 * clamp(B.gate[k] / (300 + Game.C(B.city).def), 0, 1), 3); }
    // 유닛
    const fs = Math.max(9, s * .5);
    g.font = 'bold ' + fs + 'px Galmuri11,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const u of B.units) {
      if (!u.alive) continue;
      if (u.hid && B.human[1 - u.side] && !B.human[u.side]) continue;
      let [cx, cy] = hc(u.x, u.y);
      const an = B.anim.find(a => a.u === u); if (an) { const p = clamp((performance.now() - an.t0) / an.dur, 0, 1); const [ax, ay] = hc(an.fx, an.fy); cx = ax + (cx - ax) * p; cy = ay + (cy - ay) * p; if (p >= 1) B.anim.splice(B.anim.indexOf(an), 1); }
      const col = Game.factionColor(B.f[u.side]);
      if (B.sel === u) { hexPath(cx, cy, s * .95); g.strokeStyle = (fr & 1) ? '#fff' : '#ffe040'; g.lineWidth = 2.5; g.stroke(); }
      const us = s * 1.25;
      if(!Main.settings.classicUI) BattleVisual.foot(g,cx,cy,s,col,u.acted&&u.side===B.side,u.lead);

      if (!u.acted && !an) cy += ((fr + u.x + u.y) & 1) ? 0 : -Math.max(1, s * .05); // 대기 모션
      if (B.map[u.y][u.x] === 'W'&&!['mong','nusun'].includes(u.type)) g.drawImage(UXArt.image('unit-boat-'+u.side)||tiles['u_boat' + u.side], cx - us * .65, cy - us * .55 + s * .1, us * 1.3, us * 1.15);
      if (u.side === 0 && u.type === 'inf' && nb(u.x, u.y).some(([a, b]) => B.map[b][a] === 'D')) g.drawImage(UXArt.image('unit-ram-0')||tiles['u_ram0'], cx - us * .9, cy - us * .1, us * .8, us * .8);
      if (u.lead) g.drawImage(UXArt.image('unit-flag-'+u.side)||tiles['u_flag' + u.side], cx - us * .75, cy - us * .8, us * .6, us * .6);
      g.globalAlpha = (u.acted && u.side === B.side) ? 0.55 : 1;
      const detailed=['inf','cav','xbow','sxbow','rattan','tiger','beast','ram','cata','cbow','mong','nusun'].includes(u.type);const attacking=(B.fxs||[]).some(f=>['slash','volley','gate'].includes(f.kind)&&f.x===u.x&&f.y===u.y&&performance.now()-f.t0<300);const frame=Main.settings.lowfx?0:attacking?3:an?1+Math.floor((performance.now()-an.t0)/70)%2:0;const art=(detailed?UXArt.image('sprite-'+u.type+'-'+u.side+'-'+frame):null)||UXArt.image('unit-'+u.type+'-'+u.side); if(art){const d=s*1.5;const ratio=u.sol/Math.max(1,u.sol0), infantry=['inf','cav','xbow','sxbow','rattan','tiger','beast'].includes(u.type); if(infantry&&ratio>.66&&s>=15){g.globalAlpha*=.72;g.drawImage(art,cx-d*.65,cy-d*.78,d*.73,d*.73);g.globalAlpha=(u.acted&&u.side===B.side)?.55:1;}g.drawImage(art,cx-d/2,cy-d*.64,d,d);}else g.drawImage(tiles['u_' + (u.type === 'sxbow' ? 'xbow' : u.type) + u.side], cx - us / 2 - s * .15, cy - us / 2 - s * .2, us, us);
      // 깃발
      g.fillStyle = '#000'; g.fillRect(cx + s * .35, cy - s * .85, 2, s * .9); g.fillStyle = col; g.fillRect(cx + s * .35 + 2, cy - s * .85, s * .42, s * .3); if (u.lead) { g.fillStyle = '#ffe040'; g.fillRect(cx + s * .35 + 2, cy - s * .55, s * .42, 2); }
      g.globalAlpha = 1;
      if (u.type === 'sxbow' && !art) { g.fillStyle='#f5dc8b'; g.fillRect(cx+s*.35,cy-s*.32,Math.max(2,s*.12),Math.max(2,s*.12)); g.fillRect(cx+s*.52,cy-s*.32,Math.max(2,s*.12),Math.max(2,s*.12)); }
      const hpw=s*1.1; g.fillStyle='#222'; g.fillRect(cx-hpw/2,cy-s*.92,hpw,3); g.fillStyle=u.sol/u.sol0>.5?'#9cce87':'#ec9b5d'; g.fillRect(cx-hpw/2,cy-s*.92,hpw*clamp(u.sol/Math.max(1,u.sol0),0,1),3);
      if (u.conf) { g.fillStyle = '#ff0'; g.fillText('?', cx - s * .45, cy - s * .55); }
      const label = u.sol >= 10000 ? (u.sol / 10000).toFixed(1) + '만' : String(u.sol);
      g.fillStyle = 'rgba(0,0,0,.75)'; const lw = g.measureText(label).width + 4; g.fillRect(cx - lw / 2, cy + s * .42, lw, fs + 1);
      g.fillStyle = u.side ? '#a0c0ff' : '#ffb0a0'; g.fillText(label, cx, cy + s * .42 + fs / 2 + 1);
    }
    // 날씨 효과 (은은하지만 알아볼 수 있게)
    if (B.weather === '비' || B.weather === '눈') {
      const R2 = mulberry(fr * 31 + 7), rain = B.weather === '비';
      g.fillStyle = rain ? 'rgba(30,50,110,.26)' : 'rgba(190,205,235,.12)'; g.fillRect(0, 0, view.vw, view.vh);
      const n = Math.round(view.vw * view.vh / 2600), lw = Math.max(1, Math.round(s / 14));
      if (rain) { g.strokeStyle = 'rgba(190,215,255,.75)'; g.lineWidth = lw; g.beginPath(); for (let k = 0; k < n; k++) { const px = R2() * view.vw, py = R2() * view.vh; g.moveTo(px, py); g.lineTo(px - s * .22, py + s * .6); } g.stroke(); }
      else { g.fillStyle = 'rgba(255,255,255,.92)'; const fz = Math.max(2, Math.round(s / 8)); for (let k = 0; k < n * .8; k++) { const px = R2() * view.vw, py = R2() * view.vh; g.fillRect(px, py, k % 3 ? fz : fz + 1, k % 3 ? fz : fz + 1); } }
    } else if (B.weather === '안개') {
      g.fillStyle = 'rgba(215,222,232,.34)'; g.fillRect(0, 0, view.vw, view.vh);
      g.fillStyle = 'rgba(235,240,248,.16)'; for (let k = 0; k < 4; k++) { const by = ((k * 0.27 + (fr % 40) * 0.0015) % 1) * view.vh; g.fillRect(0, by, view.vw, view.vh * .09); }
    } else if (B.weather === '흐림') { g.fillStyle = 'rgba(30,40,60,.10)'; g.fillRect(0, 0, view.vw, view.vh); }
    // 떠오르는 숫자
    const now = performance.now();
    drawFx(g, now, s);
    B.pops = (B.pops || []).filter(p => now - p.t0 < 1000);
    for (const p of B.pops) { const k = (now - p.t0) / 1000; const [cx, cy] = hc(p.x, p.y); g.fillStyle = p.c; g.strokeStyle = '#000'; g.lineWidth = 3; g.font = 'bold ' + (fs * 1.3) + 'px Galmuri11,monospace'; g.strokeText(p.t, cx, cy - s * (0.5 + k)); g.fillText(p.t, cx, cy - s * (0.5 + k)); dirty = true; }
  }
  // ===== 전법 연출: 직접 그린 도트 효과 (픽셀 단위 q로 스냅) =====
  function fxAdd(kind, x, y, x2, y2, type) { (B.fxs = B.fxs || []).push({ kind, x, y, x2, y2, type, t0: performance.now(), dur: ({ 낙석: 750, 기습: 480, 고무: 800, 혼란: 900, 연노: 520, 합사: 700, 연창: 900, 연쇄: 700 })[kind] || 600 }); dirty = true; }
  function drawFx(g, now, s) {
    if (!B.fxs || !B.fxs.length) return; B.fxs = B.fxs.filter(f => now - f.t0 < f.dur); const q = Math.max(2, Math.round(s / 7));
    const R = (c, px, py, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(px / q) * q, Math.round(py / q) * q, w * q, h * q); };
    for (const f of B.fxs) {
      const k = clamp((now - f.t0) / f.dur, 0, 1), [cx, cy] = hc(f.x2, f.y2), [ox, oy] = hc(f.x, f.y);
      if(!Main.settings.lowfx && !Main.settings.classicUI && ['slash','volley','gate'].includes(f.kind)) BattleVisual.impact(g,ox,oy,cx,cy,s,k,f.kind,f.type);
      const asset=({slash:'attack',volley:'arrow',dust:'dust',rally:'rally',gate:'gate'})[f.kind];if(asset){const im=UXArt.image('fx-'+asset);if(im){g.save();g.globalAlpha=Math.min(1,k*5)*(1-k);const size=s*(1.2+k*.9);const moving=f.kind==='volley',px=moving?ox+(cx-ox)*k:cx,py=moving?oy+(cy-oy)*k-Math.sin(k*Math.PI)*s*.6:cy;g.translate(px,py);if(moving||f.kind==='slash')g.rotate(Math.atan2(cy-oy,cx-ox)+Math.PI/4);g.drawImage(im,-size/2,-size/2,size,size);g.restore();}continue;}
      if (f.kind === '낙석') {
        for (let i = 0; i < 3; i++) { const kk = clamp(k * 1.5 - i * .12, 0, 1), fall = kk < .7 ? kk / .7 : 1, bx = cx + (i - 1) * q * 3, by = cy - s * 2.2 * (1 - fall * fall), bo = kk > .7 ? Math.abs(Math.sin((kk - .7) * 14)) * q * 3 * (1 - kk) : 0; R('#6a5238', bx, by - bo, 3, 3); R('#a08060', bx, by - bo, 2, 1); R('#3a2a1a', bx + q * 2, by - bo + q * 2, 1, 1); }
        if (k > .5) for (let i = 0; i < 7; i++) { const an = i * .9 + k * 3, r = (k - .5) * s * 1.3; R('rgba(210,190,150,' + (1 - k).toFixed(2) + ')', cx + Math.cos(an) * r, cy + Math.sin(an) * r * .6, 1, 1); }
      } else if (f.kind === '기습') {
        for (let j = 0; j < 2; j++) { const kk = clamp(k * 2 - j * .55, 0, 1); if (kk <= 0) continue; const n = Math.round(kk * 9); for (let i = 0; i < n; i++) { const t = i / 8 - .5, px = cx + (j ? -t : t) * s * 1.7, py = cy + (t) * s * 1.7; R(i > n - 3 ? '#ff4020' : '#ffffff', px, py, 1, 1); R('#ffd0a0', px + q, py, 1, 1); } }
        if (k > .45) R('rgba(255,80,40,' + (1 - k).toFixed(2) + ')', cx - q * 2, cy - q * 2, 4, 4);
      } else if (f.kind === '고무') {
        for (let rr = 0; rr < 2; rr++) { const kk = clamp(k * 1.4 - rr * .25, 0, 1); if (kk <= 0 || kk >= 1) continue; const r = kk * s * 2.1; for (let i = 0; i < 14; i++) { const an = i * Math.PI * 2 / 14; R(rr ? '#ff8030' : '#ffd040', ox + Math.cos(an) * r, oy + Math.sin(an) * r * .8, 1, 1); } }
        const nb2 = Math.floor(k * 6) % 2; R('#ffe880', ox - q * 3, oy - s * (.9 + k * .6), 1, 2); R('#ffe880', ox - q * 2, oy - s * (.9 + k * .6) - q, 2, 1); if (nb2) R('#ffe880', ox + q * 2, oy - s * (1.2 + k * .5), 1, 2);
      } else if (f.kind === '혼란') {
        for (let i = 0; i < 6; i++) { const an = k * 11 + i * 1.047, r = s * (.9 - k * .35), px = cx + Math.cos(an) * r, py = cy - s * .3 + Math.sin(an) * r * .5, col = i % 2 ? '#ff60ff' : '#ffff60'; R(col, px, py - q, 1, 1); R(col, px - q, py, 3, 1); R(col, px, py + q, 1, 1); }
      } else if (f.kind === '합사') { // 연노 합사: 금빛 화살 다섯 대가 부채꼴로 날아가 붉게 박힌다
        for (let i = 0; i < 5; i++) { const p = clamp((k - i * .07) / .55, 0, 1); if (p <= 0) continue; const px = ox + (cx - ox) * p, py = oy + (cy - oy) * p - Math.sin(p * Math.PI) * s * .35 + (i - 2) * q * 1.3 * (1 - p); R('#ff9a20', px - (cx - ox) * .05, py - (cy - oy) * .05, 1, 1); R('#fff4c0', px, py, 2, 1); if (p >= 1 && k < .92) R('#ff4020', cx + (i - 2) * q * 2, cy - q * 2, 1, 2); }
        if (k > .55) for (let i = 0; i < 8; i++) { const an = i * .785 + k * 4, r = (k - .5) * q * 9; R('rgba(255,210,90,' + (1 - k).toFixed(2) + ')', cx + Math.cos(an) * r, cy + Math.sin(an) * r * .7, 1, 1); }
      } else if (f.kind === '연창') { // 고무 연창: 붉은·금·흰 세 겹 고리가 퍼지고 창끝 다섯 자루가 솟는다
        for (let rr = 0; rr < 3; rr++) { const kk = clamp(k * 1.5 - rr * .18, 0, 1); if (kk <= 0 || kk >= 1) continue; const r = kk * s * 2.4; for (let i = 0; i < 18; i++) { const an = i * Math.PI * 2 / 18; R(['#ff5030', '#ffd040', '#fff4c8'][rr], ox + Math.cos(an) * r, oy + Math.sin(an) * r * .8, 1, 1); } }
        for (let i = 0; i < 5; i++) { const hh = s * (.4 + k * .9) * (1 - Math.abs(i - 2) * .12); R('#c8ccd8', ox + (i - 2) * q * 3, oy - hh, 1, 4); R('#ffd040', ox + (i - 2) * q * 3, oy - hh - q, 1, 1); R('#ff4020', ox + (i - 2) * q * 3 + q, oy - hh, 1, 2); }
      } else if (f.kind === '연쇄') { // 연쇄 혼란: 보라·흰 번개가 지그재그로 적진을 훑는다
        const n = Math.round(clamp(k * 1.7, 0, 1) * 14); for (let i = 0; i <= n; i++) { const t = i / 14, jx = Math.sin(i * 2.7 + k * 9) * q * 3, jy = Math.cos(i * 3.1 + k * 7) * q * 2; R(i % 3 ? '#c060ff' : '#ffffff', ox + (cx - ox) * t + jx, oy + (cy - oy) * t + jy, 1, 1); R('#7020b0', ox + (cx - ox) * t + jx + q, oy + (cy - oy) * t + jy, 1, 1); }
        if (k > .5) R('rgba(255,255,255,' + (1 - k).toFixed(2) + ')', cx - q * 2, cy - q * 2, 4, 4);
      } else if (f.kind === '연노') {
        for (let i = 0; i < 3; i++) { const p = clamp((k - i * .12) / .6, 0, 1); if (p <= 0) continue; const px = ox + (cx - ox) * p, py = oy + (cy - oy) * p - Math.sin(p * Math.PI) * s * .5; R('#a06020', px - (cx - ox) * .06, py - (cy - oy) * .06, 1, 1); R('#e8eef4', px, py, 2, 1); if (p >= 1) R('#ffd040', cx + (i - 1) * q * 2, cy - q, 1, 1); }
      }
    }
  }
  function pop(x, y, t, c = '#fff') { (B.pops = B.pops || []).push({ x, y, t, c, t0: performance.now() }); dirty = true; }
  // ---------- 사이드 패널 ----------
  function renderSide() {
    if (!side) return;
    const W = '하늘:' + B.weather + ' 바람:' + WIND_N[B.wind] + '풍' + '●'.repeat(B.ws);
    topbar.innerHTML = '';
    topbar.append(el('span', { class: 'date' }, B.day + '일째/30'), el('span', { class: 'who' }, (B.side === 0 ? '▶공격 ' : '▶수비 ') + Game.fname(B.f[B.side]) + '  ' + W + (B.form && B.form[0] ? '  진형:' + B.form[0] + (B.form[1] ? '/' + B.form[1] : '') : '')), el('span', {}, '군량 ' + fmt(Math.max(0, B.rice[0])) + '/' + fmt(Math.max(0, B.rice[1]))), UI.btn('날씨', wxInfo, 'wxchip'));
    const stripScroll=side.querySelector('.unitstrip')?.scrollLeft||0, actScroll=side.querySelector('.bacts')?.scrollTop||0;
    side.innerHTML = '';
    const u = B.sel; const box = el('div', { class: 'win bunit' });
    if (u) {
      const tt = TER[B.map[u.y][u.x]];
      box.append(el('div', { class: 'row' }, el('img', { class: 'px', src: Game.portrait(u.o), style: { width: '3em', height: '3.6em', border: '.1em solid #000' } }), el('div', { class: 'col', style: { gap: '.1em' } }, el('b', { style: { color: 'var(--gold)' } }, u.o.n + (u.lead ? ' [대장]' : '')), el('span', {}, Game.fname(B.f[u.side]) + ' · ' + TYPE[u.type].n), el('span', {}, '병사 ' + fmt(u.sol) + ' 훈련 ' + u.o.tr))),
        el('div', { style: { fontSize: '.88em', marginTop: '.2em' } }, '무' + S(u.o, 'w') + ' 지' + S(u.o, 'i') + ' 육' + S(u.o, 'l') + ' 수' + S(u.o, 'v') + ' · ' + tt.n + (tt.def !== 1 && tt.def < 50 ? ' 방어×' + tt.def : '') + (engTer(u) ? ' · ' + engTer(u)[1] : '') + (u.conf ? ' · 혼란' : '') + (u.acted ? ' · 행동완료' : '')));
    } else box.append(el('div', { style: { fontSize: '.9em', color: '#bcd' } }, B.setup.watch ? '관전 중: ' + Game.fname(B.f[0]) + ' 대 ' + Game.fname(B.f[1]) : isHumanTurn() ? '아군 부대를 탭하여 선택하십시오.\n이동 → 행동 순서로 명령합니다.' : '적군이 행동 중입니다...'));
    const planned=B.plan;if(RoutePreview.valid(planned,u,B.reach)&&isHumanTurn()&&B.mode!=='target'){box.append(el('div',{class:'moveplan'},el('span',{},TER[B.map[planned.y][planned.x]].n+' · 이동 비용 '+B.reach.get(planned.key)),el('div',{class:'moveplanbuttons'},UI.btn([el('img',{src:UXArt.url('tactical-confirm'),alt:''}),'이동'],()=>commitMove(planned),'gold'),UI.btn([el('img',{src:UXArt.url('tactical-cancel'),alt:''}),'취소'],()=>{B.plan=null;dirty=true;renderSide()}))));}
    const inspect = B.inspect;
    if (u && u.side === B.side && isHumanTurn() && !u.acted && inspect && inspect.alive && inspect.side !== u.side && !(inspect.hid && B.human[1-inspect.side] && !B.human[inspect.side])) { const q=estAtk(u,inspect), sk=estSkill(u,inspect); box.append(el('div',{class:'combatpreview'},el('b',{},inspect.o.n+' · 예상 피해'),el('div',{},'적 −'+fmt(q.lo)+'~'+fmt(q.hi)),el('div',{},q.ranged?'반격 없음':'아군 −'+fmt(q.clo)+'~'+fmt(q.chi)),el('div',{},q.d>q.reach?'사거리 밖 · 접근 가정':('화계 '+(sk.fire.ok?pct(sk.fire.p):'불가')+' · '+(sk.trickOk?sk.trick.map(t=>t.n+' '+pct(t.p)).join(' / '):'계략 불가'))))); }
    if(u&&u.alive){const bar=el('div',{class:'battlehp',role:'progressbar','aria-label':'병력 잔존 비율','aria-valuenow':Math.round(100*u.sol/Math.max(1,u.sol0))},el('i',{style:{width:clamp(100*u.sol/Math.max(1,u.sol0),0,100)+'%'}}));box.append(bar);}
    side.append(box);
    if(isHumanTurn()&&!B.setup.watch){const strip=el('div',{class:'unitstrip','aria-label':'아군 부대 목록'});for(const a of B.units.filter(z=>z.alive&&z.side===B.side)){const b=UI.btn([el('img',{src:UXArt.url('unit-'+a.type+'-'+a.side),alt:''}),el('span',{},a.o.n),el('small',{},a.acted?'완료':fmt(a.sol))],()=>{if(B.mode==='target')return;if(B.undo&&B.undo.u!==a)B.undo=null;B.sel=a;B.plan=null;B.inspect=null;B.reach=!a.acted&&!a.moved&&!a.conf?reachable(a):null;B.mode=a.acted?'idle':'act';focusUnit(a);renderSide();},(a===B.sel?'sel ':'')+(a.acted?'unitdone':''));b.disabled=B.mode==='target';strip.append(b);}side.append(strip);strip.scrollLeft=stripScroll;const active=strip.querySelector('.sel');if(active){const left=active.offsetLeft-strip.offsetLeft;if(left<strip.scrollLeft)strip.scrollLeft=left;else if(left+active.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=left+active.offsetWidth-strip.clientWidth;}}
    const acts = el('div', { class: 'bacts' });
    const mine = u && u.side === B.side && isHumanTurn() && !u.acted;
    const TIP = { 진형: '대장 부대의 행동을 써서 전군의 진형을 바꿉니다. 상성은 바꾼 즉시 적용됩니다.', 특기: '첩보(정찰)·치료 특기를 가진 무장의 전용 명령입니다. 계략 단추에는 신산(반간)·외교(권고) 등이 있습니다.', 공격: '인접(노병은 원거리) 적 부대를 공격합니다. 반격을 받을 수 있습니다.', 화계: '숲·초원 등에 불을 지릅니다. 바람 방향으로 번지고 비·눈에는 쓸 수 없습니다.', 계략: '혼란·위보·동사토·낙석 중 하나를 겁니다. 지력 차이가 성공률을 좌우합니다.', 일기토: '인접한 적 장수에게 일대일 승부를 신청합니다. 이기면 적을 베거나 사로잡습니다.', 고무: '자신과 주변 아군의 훈련을 올리고 혼란을 풉니다.', 대기: '이번 날은 행동을 마칩니다.', 퇴각: '전장에서 이웃 아군 도시로 물러납니다.', '원군 요청': '이웃 아군 도시에서 지원군을 부릅니다.', '자동 전투': '남은 전투를 컴퓨터에게 맡깁니다.' };
    const ICO = { 전법:'tactic',공격:'attack',화계:'fire',계략:'scheme',일기토:'duel',고무:'rally',대기:'wait',퇴각:'retreat',특기:'tactic',진형:'formation','이동 취소':'undo','원군 요청':'reinforce','자동 전투':'auto','수동 전환':'auto' };
    const A = (label, fn, dis, cls = '') => { const ic = ICO[label]; const b = UI.btn(ic ? [el('img', { class: 'bico px', src: UXArt.url('action-'+ic), alt: '' }), label] : label, fn, cls); if (dis) b.disabled = true; if (TIP[label]) UI.longPress(b, () => UI.toast(label + ': ' + TIP[label])); acts.append(b); };
    if (B.setup.watch) { A(B.fast ? '▶ 보통 속도' : '» 빨리 감기', () => { B.fast = !B.fast; renderSide(); }, false, 'gold'); }
    else if (B.mode === 'target') { acts.append(el('div',{class:'targetprompt'},({atk:'공격',fire:'화계',trick:'계략',duel:'일기토',tac:'전법'})[B.tkind]+'할 칸 선택 · '+(B.targets?.length||0)+'곳')); A('취소', () => { B.mode = 'act'; B.targets = null; B.reach=u&&u.alive&&!u.acted&&!u.moved&&!u.conf?reachable(u):null; dirty = true; renderSide(); }, false, 'red'); }
    else {
      A('공격', () => startTarget('atk'), !mine || !targetsFor(u, 'atk').length);
      A('화계', () => startTarget('fire'), !mine || !targetsFor(u, 'fire').length);
      A('계략', () => startTarget('trick'), !mine || !targetsFor(u, 'trick').length);
      A('일기토', () => startTarget('duel'), !mine || !targetsFor(u, 'duel').length);
      A('특기', async () => {
        const sc = ab(u, '첩보'), hl = ab(u, '치료'), wd = woundedAdj(u).length;
        const v = await UI.menu('특기 명령 · ' + u.o.n, [{ label: '정찰', value: 'scout', sub: sc ? '복병 발각·적 병력 확인 · ' + pct(scoutP(u)) : '첩보 특기 필요', disabled: !sc }, { label: '치료', value: 'heal', sub: hl ? (wd ? '인접 아군 병력 +8% 회복' : '다친 아군이 없음') : '치료 특기 필요', disabled: !hl || !wd }], { cols: 2 });
        if (v) skillCmd(u, v);
      }, !mine || !(ab(u, '첩보') || ab(u, '치료')));
      A('진형', async () => {
        const foe = B.form[1 - u.side], cd = 3 - (B.day - ((B.fcd && B.fcd[u.side]) ?? -9)); if (cd > 0) { UI.toast('진형은 ' + cd + '일 뒤에 다시 바꿀 수 있습니다 (변경 후 3일간 재변경 불가)'); return; }
        const v = await UI.menu('진형 변경 (대장의 행동 소모 · 변경 후 3일간 재변경 불가) · 현재 ' + FN(B.form[u.side]), Object.keys(FORMS).filter(k => k !== B.form[u.side]).map(k => ({ art: UXArt.url('formation-'+({어린:'wedge',학익:'wing',방진:'square',장사:'column'}[k])), label: FN(k), value: k, sub: (k === '장사' ? '' : '숙련 ' + War.drillOf(B.f[u.side], k) + ' · ') + FORMS[k].d + (foe ? ' · 적 ' + FN(foe) + ' 대비 ' + (formEdge(k, foe) > 0 ? '유리' : formEdge(k, foe) < 0 ? '불리' : '보통') : '') })), { cols: 1 });
        if (v) changeForm(u, v);
      }, !mine || !u.lead || !B.form || !B.form[u.side]);
      A('전법', async () => {
        const ks = Game.tac(u.o); const v = await UI.menu('전법 · ' + u.o.n, ks.map(k => { const cd = Math.max(0, ((u.tcd || {})[k] ?? 0) - B.day), n = k === '고무' ? 1 : tacTargets(u, k).length; return { label: k + (Game.tacLv(u.o, k) ? ' Lv' + Game.tacLv(u.o, k) : ''), value: k, sub: Game.tacDesc(u.o, k) + (cd ? ' — 재사용 ' + cd + '일 뒤' : n ? '' : ' — 대상 없음'), disabled: !!cd || !n }; }), { cols: 1 });
        if (!v) return; B.tkey = v; if (v === '고무') { doAction(u, 'tac', u.x, u.y); return; } startTarget('tac');
      }, !mine || !Game.tac(u.o).length);
      A('고무', () => { const g = [u, ...nb(u.x, u.y).map(([a, b]) => unitAt(a, b)).filter(z => z && z.side === u.side)]; for (const z of g) { z.o.tr = Math.min(100, z.o.tr + (ab(u, '인덕') ? 12 : 6)); z.conf = 0; pop(z.x, z.y, '사기↑', '#80ff80'); } u.cheered = true; if(!Main.settings.lowfx)fxAdd('rally',u.x,u.y,u.x,u.y); log(u.o.n + '이(가) 병사들을 고무했다! (주변 아군 훈련 +6, 혼란 해제)'); Audio8.sfx('fanfare'); u.acted = true; u.moved = true; B.sel = null; B.reach = null; B.mode = 'idle'; dirty = true; renderSide(); }, !mine || S(u.o, 'c') < 70 || u.cheered, '');
      A('대기', () => { u.acted = true; u.moved = true; B.sel = null; B.reach = null; B.mode = 'idle'; dirty = true; renderSide(); }, !mine);
      A('퇴각', async () => { if (await UI.confirm(u.o.n + ' 부대를 전장에서 퇴각시킵니까?')) { retreat(u); renderSide(); checkEnd(); } }, !mine);
      A('이동 취소',undoMove,!isHumanTurn()||!B.undo);A('원군 요청',()=>reinforce(B.side),!isHumanTurn()||B.reinf[B.side]>=2);
      A(B.auto[B.side] ? '수동 전환' : '자동 전투', () => { B.auto[B.side] = !B.auto[B.side]; if (B.auto[B.side]) { B.sel = null; B.reach = null; endPhase(); } renderSide(); }, !B.human[B.side]);
    }
    side.append(acts);acts.scrollTop=B.mode==='target'?0:actScroll;
    side.append(el('div', { class: 'win blog', id: 'blog' }));
    const remaining = B.units.filter(u=>u.alive && u.side===B.side && !u.acted).length;
    const next = UI.btn([el('img',{class:'bico',src:UXArt.url('action-next'),alt:''}),'다음 '+remaining], nextUnit); next.disabled = !isHumanTurn() || !remaining || B.mode==='target';
    const endb = UI.btn('턴 종료 ▶', async()=>{if(!isHumanTurn())return;if(Main.settings.endconfirm!==false&&remaining>0&&!await UI.confirm('미행동 부대 '+remaining+'개가 있습니다. 턴을 종료합니까?'))return;if(isHumanTurn())endPhase();}, 'gold'); if (!isHumanTurn()) endb.disabled = true;
    const logb=UI.btn([el('img',{class:'bico',src:UXArt.url('action-log'),alt:''}),'기록'],async()=>{const lines=B.log.filter(Boolean).slice(-40);await UI.msg(lines.join('\n')||'기록 없음',{title:'전투 기록',noHist:true});});side.append(el('div',{class:'battlefooter'},next,endb,logb));
    log('');
    B.log.pop();
  }
  const _aic = {};
  function actIcon(k) { // 전투 명령 단추용 12x12 도트 아이콘
    if (_aic[k]) return _aic[k];
    const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12; const g = cv.getContext('2d');
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const P = { tactic() { R('#6a4a22', 2, 0, 1, 12); R('#c02820', 3, 1, 7, 5); R('#8a1a10', 3, 5, 7, 1); R('#ffd040', 5, 2, 2, 1); R('#ffd040', 4, 3, 4, 1); R('#ffd040', 5, 4, 2, 1); R('#e0c040', 1, 11, 4, 1); },
      sword() { R('#e8eef4', 8, 0, 2, 2); R('#e8eef4', 7, 2, 2, 2); R('#e8eef4', 6, 4, 2, 2); R('#e8eef4', 5, 6, 2, 2); R('#e0c040', 2, 7, 5, 1); R('#e0c040', 3, 6, 1, 3); R('#8a4a22', 1, 9, 2, 2); R('#9aa4b0', 9, 1, 1, 1); },
      fire() { R('#e03020', 5, 1, 2, 2); R('#e03020', 4, 3, 4, 3); R('#f08020', 3, 5, 6, 4); R('#e03020', 4, 9, 4, 2); R('#ffd040', 5, 6, 2, 4); R('#fff4a0', 5, 8, 2, 2); },
      scroll() { R('#e8d8a8', 2, 2, 8, 8); R('#a08850', 2, 2, 8, 1); R('#a08850', 2, 9, 8, 1); R('#7a6a48', 3, 4, 6, 1); R('#7a6a48', 3, 6, 5, 1); R('#7a6a48', 3, 8, 4, 1); R('#8a2a1a', 1, 1, 1, 10); R('#8a2a1a', 10, 1, 1, 10); },
      duel() { R('#e8eef4', 1, 1, 2, 2); R('#e8eef4', 3, 3, 2, 2); R('#e8eef4', 5, 5, 2, 2); R('#e8eef4', 10, 1, 2, 2); R('#e8eef4', 8, 3, 2, 2); R('#e8eef4', 4, 5, 1, 1); R('#e0c040', 0, 6, 4, 1); R('#e0c040', 8, 6, 4, 1); R('#8a4a22', 5, 8, 2, 3); },
      drum() { R('#8a2a1a', 2, 4, 8, 6); R('#b0503a', 2, 3, 8, 2); R('#e0c040', 2, 5, 8, 1); R('#e0c040', 2, 8, 8, 1); R('#6a4a22', 1, 0, 1, 3); R('#6a4a22', 10, 0, 1, 3); },
      wait() { R('#e0e8ff', 3, 1, 6, 1); R('#e0e8ff', 3, 10, 6, 1); R('#c0a860', 4, 2, 4, 1); R('#c0a860', 5, 3, 2, 2); R('#c0a860', 5, 7, 2, 2); R('#c0a860', 4, 9, 4, 1); R('#e0c040', 5, 8, 2, 1); },
      flee() { R('#e0e8ff', 1, 5, 7, 2); R('#e0e8ff', 5, 3, 2, 2); R('#e0e8ff', 5, 7, 2, 2); R('#e0e8ff', 3, 2, 1, 1); R('#e0e8ff', 3, 9, 1, 1); R('#e0c040', 9, 2, 2, 8); },
      horn() { R('#e0c040', 1, 5, 3, 3); R('#e0c040', 4, 4, 3, 5); R('#e0c040', 7, 2, 3, 8); R('#b08820', 4, 8, 3, 1); R('#b08820', 7, 9, 3, 1); R('#fff0a0', 10, 5, 1, 2); },
      undo() { R('#e0e8ff', 2, 4, 6, 2); R('#e0e8ff', 8, 4, 2, 5); R('#e0e8ff', 3, 8, 6, 2); R('#e0e8ff', 0, 5, 3, 1); R('#e0e8ff', 1, 4, 1, 3); R('#e0e8ff', 2, 3, 1, 5); },
      auto() { R('#e0e8ff', 5, 0, 2, 2); R('#e0e8ff', 2, 3, 8, 6); R('#203090', 3, 4, 2, 2); R('#203090', 7, 4, 2, 2); R('#203090', 4, 7, 4, 1); R('#e0e8ff', 1, 5, 1, 2); R('#e0e8ff', 10, 5, 1, 2); R('#e0e8ff', 3, 9, 2, 2); R('#e0e8ff', 7, 9, 2, 2); } };
    (P[k] || (() => {}))();
    return _aic[k] = cv.toDataURL();
  }
  const isHumanTurn = () => !!B&&B.human[B.side]&&!B.auto[B.side]&&!B.over&&!B.ending;
  // ---------- 이동 ----------
  function reachable(u) {
    const ci = TYPE[u.type].ci;
    const mp = TYPE[u.type].mp + (ab(u, '기마') ? 1 : 0) + Math.floor(u.o.tr / 40) + (u.o.item >= 0 && ITEMS[u.o.item].mv ? ITEMS[u.o.item].mv : 0) + (wxf().mv || 0) + (ci === 1 ? (wxf().cavmv || 0) : 0);
    const best = new Map([[u.x + ',' + u.y, 0]]),prev=new Map(); best.prev=prev; const q = [[u.x, u.y, 0]];
    while (q.length) {
      q.sort((a, b) => a[2] - b[2]); const [x, y, c] = q.shift();
      if (c > 0 && enemyAdj(u, x, y)) continue; // ZOC
      for (const [a, b] of nb(x, y)) {
        const t = B.map[b][a]; let cost = TER[t].cost[ci];
        if (B.naval && t === 'W') cost = 2; else if (t === 'W' && wxf().river) cost += wxf().river; // 비로 강이 불어남
        if (t === 'D' && u.side === 0) continue; // 공격측은 성문 통과 불가 (파괴 시 T)
        if (t === 'L') continue;
        if (B.fire[b][a] > 0) continue;
        const oc = unitAt(a, b); if (oc && oc.side !== u.side) continue;
        const nc = c + cost; if (nc > mp) continue;
        const k = a + ',' + b; if (best.has(k) && best.get(k) <= nc) continue;
        best.set(k, nc); prev.set(k,x+','+y); q.push([a, b, nc]);
      }
    }
    for (const k of [...best.keys()]) { const [a, b] = k.split(',').map(Number); const oc = unitAt(a, b); if (oc && oc !== u) best.delete(k); }
    return best;
  }
  function commitMove(p){if(!isHumanTurn()||B.mode==='target'||!RoutePreview.valid(p,B.sel,B.reach))return;const s=B.sel;if(unitAt(p.x,p.y)){B.plan=null;renderSide();dirty=true;return;}B.plan=null;B.undo={u:s,x:s.x,y:s.y};moveUnit(s,p.x,p.y);s.moved=true;B.reach=null;B.mode='act';Audio8.sfx('tap');renderSide();dirty=true;}
  function tapAt(sx, sy) {
    if (!B || B.over || B.ending || bpeeked) return; const h = hexAt(sx, sy); if (!h) return; const [x, y] = h; const u = unitAt(x, y);
    if (B.setup.watch) return;
    else if (B.mode === 'target') {
      if(!isHumanTurn()||!B.sel||!B.sel.alive||B.sel.acted||B.sel.side!==B.side)return;
      if (B.targets && B.targets.some(([a, b]) => a === x && b === y)) { const k = B.tkind; B.mode = 'idle'; B.targets = null; doAction(B.sel, k, x, y); } else Audio8.sfx('err');
      return;
    }
    if(u&&u.hid&&B.human[1-u.side]&&!B.human[u.side])return;
    if (!isHumanTurn()) { if (u) { B.sel = u; B.reach = null; renderSide(); dirty = true; } return; }
    if (B.sel && B.sel.side === B.side && !B.sel.acted && u && u.side !== B.side) { B.inspect=u; B.plan=null; renderSide(); dirty=true; Audio8.sfx('tap'); return; }
    B.inspect=null;
    if (B.sel && B.sel.side === B.side && !B.sel.moved && B.reach && B.reach.has(x + ',' + y) && !u) {
      const key=x+','+y,p={unit:B.sel,reach:B.reach,key,x,y};if(Main.settings.moveconfirm===false||(RoutePreview.valid(B.plan,B.sel,B.reach)&&B.plan.key===key)){commitMove(p);return;}B.plan=p;Audio8.sfx('tap');renderSide();dirty=true;return;
    }
    B.plan=null; if (u) { Audio8.sfx('tap'); if (B.undo && B.undo.u !== u) B.undo = null; B.sel = u; B.reach = (u.side === B.side && !u.acted && !u.moved && !u.conf) ? reachable(u) : null; B.mode = u.side === B.side && !u.acted ? 'act' : 'idle'; renderSide(); dirty = true; }
    else { B.sel = null; B.reach = null; B.mode = 'idle'; renderSide(); dirty = true; }
  }
  function moveUnit(u, x, y) { if(!Main.settings.lowfx&&['cav','tiger'].includes(u.type))fxAdd('dust',u.x,u.y,x,y); B.anim.push({ u, fx: u.x, fy: u.y, t0: performance.now(), dur: 220 }); u.x = x; u.y = y; dirty = true;
    for (const [a, b] of nb(x, y)) { const h = unitAt(a, b); if (h && h.hid && h.side !== u.side) { h.hid = false; const d = Math.min(u.sol, Math.round(dmg(h, u, false) * 1.2)); u.sol -= d; pop(u.x, u.y, '-' + d, '#ff4040'); log('복병이다! ' + h.o.n + ' 부대가 숲에서 기습했다! -' + d); Audio8.sfx('clash'); B.undo=null; if (u.sol <= 0) defeat(u, h); } } if (u.side === 0 && B.map[y][x] === 'K') { setTimeout(() => checkEnd(), 300); } }
  function undoMove() { const d = B.undo; if (!d||!d.u.alive||unitAt(d.x,d.y))return;B.plan=null; B.anim=B.anim.filter(a=>a.u!==d.u); d.u.x = d.x; d.u.y = d.y; d.u.moved = false; B.undo = null; B.sel = d.u; B.reach = reachable(d.u); B.mode = 'act'; renderSide(); dirty = true; }
  // ---------- 행동 ----------
  function targetsFor(u, k) {
    if (!u || !u.alive) return [];
    const res = [];
    const R = k === 'atk' ? (TYPE[u.type].range || 1) + ((TYPE[u.type].range || 1) > 1 && B.map[u.y][u.x] === 'M' ? 1 : 0) : k === 'trick' ? 3 : k === 'tac' ? ({ 낙석: 3, 기습: 2, 혼란: 3, 연노: 4 })[B.tkey] || 1 : 1; // 고지의 궁노는 사거리 +1
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = dist(u.x, u.y, x, y); if (d < 1 || d > R) continue;
      const e = unitAt(x, y);
      if (e && e.hid && e.side !== u.side) continue;
      if (k === 'atk') { if (e && e.side !== u.side) res.push([x, y]); else if (!e && u.side === 0 && B.map[y][x] === 'D' && (d === 1 || (u.type === 'cata' && d <= R))) res.push([x, y]); }
      else if (k === 'fire') { if (TER[B.map[y][x]].burn > 0.05 && !B.fire[y][x] && !wxf().nofire) res.push([x, y]); }
      else if (k === 'trick') { if (e && e.side !== u.side && !e.conf) res.push([x, y]); }
      else if (k === 'duel') { if (e && e.side !== u.side) res.push([x, y]); }
      else if (k === 'tac') { if (e && e.side !== u.side && (B.tkey !== '혼란' || !e.conf) && (B.tkey !== '낙석' || ['M', 'F'].includes(B.map[u.y][u.x]))) res.push([x, y]); }
    }
    return res;
  }
  // 62차: 선택 부대 u가 적 e에게 쓸 화계·계략의 성공률 — doAction이 쓰는 fireP·trickP를 그대로 부른다 (조건도 doAction의 계략 메뉴와 같다)
  function estSkill(u, e) {
    const hit = k => targetsFor(u, k).some(([a, b]) => a === e.x && b === e.y), allies = nb(e.x, e.y).map(([a, b]) => unitAt(a, b)).filter(z => z && z.side === e.side), onM = B.map[u.y][u.x] === 'M' && B.map[e.y][e.x] !== 'M' && dist(u.x, u.y, e.x, e.y) === 1;
    const T = [['conf', '혼란'], ['false', '위보']]; if (allies.length) T.push(['ff', '동사토']); if (rockOk(u, onM)) T.push(['rock', '낙석']); if (ab(u, '신산')) T.push(['split', '반간']); if (persuadeOk(u, e)) T.push(['persuade', '권고']);
    return { fire: { p: fireP(u, e, e.x, e.y), ok: hit('fire') }, trick: T.map(([k, n]) => ({ k, n, p: trickP(u, e, k) })), trickOk: hit('trick') };
  }
  function tacTargets(u, key) { B.tkey = key; return targetsFor(u, 'tac'); }
  function _noop() {
  }
  function startTarget(k) { const u=B.sel;if(!isHumanTurn()||!u||u.acted||!u.alive||u.side!==B.side)return;B.plan=null; if (k === 'fire' && u) UI.toast('화계 ' + pct(fireP(u, null, u.x, u.y) - 0.0) + ' (대상 칸·적 지력에 따라 변동)'); B.tkind = k; B.targets = targetsFor(u, k); B.mode = 'target'; B.reach = null; renderSide(); dirty = true; }
  function lead(u) { return B.map[u.y][u.x] === 'W' ? S(u.o, 'v') : S(u.o, 'l'); }
  // ===== 특기 연동 전술 (확률 표시용 함수) =====
  const xp = (u, k) => { const X = B && B.setup.xp; if (X && u) { const e = X[u.o.id] = X[u.o.id] || {}; e[k] = (e[k] || 0) + 1; } };
  function changeForm(u, f) {
    B.form[u.side] = f; B.fcd = B.fcd || [-9, -9]; B.fcd[u.side] = B.day;
    log(u.o.n + '의 지휘로 ' + Game.fname(B.f[u.side]) + '이 ' + FN(f) + '으로 진형을 바꿨다!' + (B.form[1 - u.side] ? (formEdge(f, B.form[1 - u.side]) > 0 ? ' (상성 우위)' : formEdge(f, B.form[1 - u.side]) < 0 ? ' (상성 불리)' : '') : '')); pop(u.x, u.y, FN(f), '#ffff60'); Audio8.sfx('gong');
    u.acted = true; u.moved = true; B.sel = null; B.reach = null; B.mode = 'idle'; dirty = true; renderSide();
  }
  const pct = p => '성공 약 ' + Math.round(p * 20) * 5 + '%';
  function fireP(u, e, x, y) { return clamp(0.3 + S(u.o, 'i') / 150 - (e ? S(e.o, 'i') / 400 : 0) + (ab(u, '신산') ? 0.2 : 0) + (ab(u, '화계') ? 0.25 : 0) + (wxf().fireP || 0) + (B.map[y][x] === 'F' ? 0.08 : 0), 0.1, 0.95); }
  function trickP(u, e, tk) {
    let p = clamp(0.25 + (S(u.o, 'i') - S(e.o, 'i')) / 80, 0.05, 0.9);
    if (ab(u, '신산')) p += 0.2;
    if (tk === 'ff') p -= 0.08; if (tk === 'false') p += 0.05; if (tk === 'split') p += 0.1;
    if (tk === 'rock') p = clamp(0.55 + S(u.o, 'i') / 300 + (ab(u, '축성') ? .1 : 0), 0.3, 0.95);
    if (tk === 'persuade') p = clamp(0.2 + S(u.o, 'c') / 200 + (1 - e.sol / Math.max(1, e.sol0 || e.sol)) * 0.4, 0.05, 0.9);
    return Math.min(0.97, p);
  }
  const rockOk = (u, onM) => onM && (ab(u, '축성') || ab(u, '철벽') || ab(u, '궁병') || S(u.o, 'i') >= 80);
  const persuadeOk = (u, e) => ab(u, '외교') && e.sol <= (e.sol0 || e.sol) * 0.5 && !e.lead;
  function scoutP(u) { return clamp(0.6 + S(u.o, 'i') / 300, 0.3, 0.95); }
  const woundedAdj = u => [u, ...nb(u.x, u.y).map(([a, b]) => unitAt(a, b)).filter(z => z && z.alive && z.side === u.side)].filter(z => z.sol < (z.sol0 || z.sol));
  function skillCmd(u, kind) {
    if (kind === 'scout') {
      if (chance(scoutP(u))) { xp(u, 'scout'); const hid = B.units.filter(e => e.alive && e.side !== u.side && e.hid); hid.forEach(e => { e.hid = false; }); const foes = B.units.filter(e => e.alive && e.side !== u.side), gates = Object.keys(B.gate).filter(k => { const [gx, gy] = k.split(',').map(Number); return B.map[gy][gx] === 'D'; }).map(k => B.gate[k]);
        log(u.o.n + '의 정찰! ' + (hid.length ? '복병 ' + hid.length + '부대를 발각했다. ' : '숨은 적은 없다. ') + '적 ' + foes.length + '부대 ' + fmt(foes.reduce((a, z) => a + z.sol, 0)) + '명' + (gates.length ? ', 성문 내구 ' + gates.map(Math.round).join('/') : '')); Audio8.sfx('ok'); }
      else { log(u.o.n + '의 정찰은 별 성과가 없었다.'); Audio8.sfx('err'); }
    } else if (kind === 'heal') {
      xp(u, 'heal'); let tot = 0; for (const z of woundedAdj(u)) { const g = Math.min((z.sol0 || z.sol) - z.sol, Math.round((z.sol0 || z.sol) * 0.08)); z.sol += g; tot += g; pop(z.x, z.y, '+' + g, '#80ff80'); }
      log(u.o.n + '의 치료! 부상병 ' + fmt(tot) + '명이 회복했다.'); Audio8.sfx('fanfare');
    }
    u.acted = true; u.moved = true; B.sel = null; B.reach = null; B.mode = 'idle'; dirty = true; renderSide();
  }
  // ===== 장수 고유 전투 특기 =====
  const ABIL = (() => { const m = {}; const add = (k, ns) => ns.split(' ').forEach(n => { (m[n] = m[n] || []).push(k); });
    add('무쌍', '여포 관우 장비 조운 마초 허저 전위 감녕 태사자 황충 하후돈 장료 방덕 안량 문추 화웅 위연 손책 전위 문앙');
    add('신산', '제갈량 사마의 주유 육손 방통 곽가 순욱 가후 법정 순유 여몽 강유 등애 정욱 진궁 전풍 저수 서서 노숙');
    add('기마', '마초 마등 장료 하후연 공손찬 방덕 마대 한수 장합 서황 문앙 여포');
    add('수군', '감녕 주유 여몽 정보 능통 주태 황개 장흠 서성 정봉 육손 채모 손권 손책 장패');
    add('철벽', '조인 우금 학소 장합 조진 육항 엄안 왕평 이엄 조홍');
    add('인덕', '유비 유선 손권 조조 원소 유표 사마염 손견');
    return m; })();
  Game.setHist(ABIL);
  const ABIL_D = { 무쌍: '근접 공격 +20%', 신산: '화계·계략 성공률 +20%', 기마: '이동력 +1', 수군: '물 위 공격 +30%·방어 +20%', 철벽: '받는 피해 -20%', 인덕: '고무 효과 2배·주변 혼란 해제' };
  const ab = (u, k) => !!(ABIL[u.o.n] && ABIL[u.o.n].includes(k)) || Game.hasSk(u.o, k); // 고유 특기 + 모든 무장의 특기
  const jtU = u => B.units.some(z => z !== u && z.alive && z.side === u.side && Game.oathOf(u.o, z.o)); // 같은 출진군에 의형제가 있음(합동 출진: 공격 +4% · 수비 +3%)
  const bonded = u => nb(u.x, u.y).some(([x, y]) => { const z = unitAt(x, y); return z && z.alive && z.side === u.side && Game.kinOf(u.o, z.o); });
  // 병기 지형 효과: 수전 병기(몽충·누선)는 탁 트인 강 위에서 강하고 물가·뭍에서는 약하며, 육상 병기(투석기·연노·충차)는 물 위에서 불안정하다
  function engTer(u) {
    if (!u || !B) return null; const t = B.map[u.y][u.x], ship = u.type === 'mong' || u.type === 'nusun', land = u.type === 'cata' || u.type === 'cbow' || u.type === 'ram';
    if (ship) { if (t !== 'W') return [.75, '좌초 -25%']; const shore = nb(u.x, u.y).some(([x, y]) => B.map[y] && B.map[y][x] !== undefined && B.map[y][x] !== 'W' && B.map[y][x] !== 'B'); return shore ? [.93, '연안 -7%'] : [1.12, '대하 +12%']; }
    if (land && t === 'W') return [.7, '수상 불안정 -30%'];
    return null;
  }
  const pEff = (s, k) => { let p = War.drillOf(B.f[s], k); const hum = f => f >= 0 && Game.F(f) && Game.F(f).human; if (Game.G.diff <= 1 && !hum(B.f[s]) && hum(B.f[1 - s])) p = Math.min(p, 40); return p; }; // 쉬움·보통: 플레이어와 싸우는 컴퓨터의 진형 숙련은 40까지만 인정
  function dmgRaw(a, d, ranged) { // 61차: 난수를 곱하기 전의 기대 피해 (dmg와 미리보기 estAtk가 같은 식을 쓴다)
    const ta = TER[B.map[a.y][a.x]], td = B.map[d.y][d.x];
    let atk = (lead(a) * 0.7 + S(a.o, 'w') * 0.3) * (0.6 + a.o.tr / 250) * (0.8 + a.o.arms / 500) * TYPE[a.type].atk;
    if (a.type === 'cav' && (B.map[a.y][a.x] === 'F' || B.map[a.y][a.x] === 'M')) atk *= 0.75;
    if (jtU(a)) atk *= 1.04;
    if (bonded(a)) atk *= 1.1; // 의형제·혈족이 곁에서 싸우면 사기가 오른다
    if (ranged && ab(a, '궁병')) atk *= 1.2;
    if (B.form && B.form[a.side]) { const fa = B.form[a.side], fd = B.form[d.side], ma = .7 + pEff(a.side, fa) / 100, md = .7 + pEff(d.side, fd) / 100, fe = formEdge(fa, fd); atk *= 1 + (fe > 0 ? .1 * ma : fe < 0 ? -.1 * md : 0) + ma * ((fa === '어린' && !ranged ? .08 : 0) + (fa === '학익' && ranged ? .1 : 0)); if (fd === '방진') atk *= 1 - .08 * md; }
    if (ranged && wxf().ranged) atk *= wxf().ranged;
    if (ranged && B.map[a.y][a.x] === 'M') atk *= 1.15; // 고지 사격
    if (!B.naval && B.map[a.y][a.x] === 'W' && !ab(a, '수군')) atk *= a.type === 'cav' ? 0.7 : 0.85; // 도강 중 전투력 저하
    if (!B.naval && td === 'W' && !ab(d, '수군')) atk *= 1.12; // 물에 선 적은 취약
    let def = (lead(d) * 0.7 + S(d.o, 'w') * 0.3) * (0.6 + d.o.tr / 250) * TER[td].def * (td === 'K' || td === 'T' ? 1 + Game.C(B.city).def / 2000 : 1);
    if (d.type === 'xbow' || d.type === 'sxbow') def *= ranged ? 1 : 0.85;
    atk *= 1 + ((B.titleB && B.titleB[a.side]) || 0);
    { const rv = Game.G.revenge && Game.G.revenge[B.f[a.side]]; if (rv && rv.t === B.f[d.side] && rv.until >= Game.G.turnCount) atk *= 1.12; } // 의형제의 복수
    if (!ranged && ab(a, '무쌍')) atk *= 1.2;
    if (ab(a, '수군') && B.map[a.y][a.x] === 'W') atk *= 1.3;
    if (ab(d, '수군') && td === 'W') def *= 1.2;
    if (ab(d, '철벽')) def *= 1.25;
    if (bonded(d)) def *= 1.08;
    if (jtU(d)) def *= 1.03;
    if (d.type === 'ram') def *= ranged ? 1.6 : 0.9; if (d.type === 'cata' || d.type === 'cbow') def *= ranged ? 0.9 : 0.7; // 병기: 충차는 화살에 강하고 투석기·연노는 근접에 취약
    if (d.type === 'mong') def *= ranged ? 1.5 : 1.1; if (d.type === 'nusun') def *= ranged ? 0.95 : 0.8; if (a.type === 'mong' && B.naval) atk *= 1.15; if (a.type === 'nusun' && td !== 'W') atk *= 1.15; // 수전 병기
    { const et = engTer(a), ed = engTer(d); if (et) atk *= et[0]; if (ed && ed[0] < 1) def *= ed[0] + .1; }
    if (a.buf >= B.day) atk *= 1.15; // 전법 고무
    if (WPT.includes(a.type)) atk *= 1 + .08 * (a.elv || 0); if (WPT.includes(d.type)) def *= 1 + .06 * (d.elv || 0); // 병기 개량
    if (a.type === 'cata' && ['T', 'K', 'D', 'L'].includes(td)) atk *= 1.25; // 투석기: 성 안을 두들김
    if (d.type === 'rattan') def *= ranged ? 1.8 : 1.45; // 등갑: 화살·칼을 튕겨냄
    if (a.type === 'beast' && (B.map[a.y][a.x] === 'F' || B.map[a.y][a.x] === 'G')) atk *= 1.1;
    if (a.type === 'tiger' && (B.map[a.y][a.x] === 'P' || B.map[a.y][a.x] === 'G')) atk *= 1.15; // 호표기: 평지·초원 돌격 // 맹수병: 밀림·초원에서 강함
    if (Game.G.diff < 1 && B.f[d.side] >= 0 && Game.F(B.f[d.side]).human && !(B.f[a.side] >= 0 && Game.F(B.f[a.side]).human)) def *= 1 + (1 - Game.G.diff) * 0.35; // 낮은 난이도: 플레이어 부대 방어 보너스
    const base = a.sol * 0.11 + 120;
    return base * atk / Math.max(10, def);
  }
  function dmg(a, d, ranged, f = 0.85 + Math.random() * 0.3) { return Math.max(1, Math.round(dmgRaw(a, d, ranged) * f)); }
  // 61차: u가 e를 지금 위치에서 공격할 때의 예상 피해 범위와 반격 범위 — doAction의 atk 분기와 같은 식(난수 계수 0.85~1.15, 복병 ×1.3, 반격은 줄어든 적 병력으로 계산하고 ×0.5)
  function estAtk(u, e) {
    const d0=dist(u.x,u.y,e.x,e.y),baseRange=TYPE[u.type].range||1,rch=baseRange+(baseRange>1&&B.map[u.y][u.x]==='M'?1:0),ranged=d0>1&&d0<=rch, m = u.hid ? 1.3 : 1, raw = dmgRaw(u, e, ranged);
    const one = f => Math.min(e.sol, Math.round(Math.max(1, Math.round(raw * f)) * m)), lo = one(.85), hi = one(1.15); let clo = 0, chi = 0;
    if (!ranged) { const s0 = e.sol; try { e.sol = s0 - hi; clo = e.sol > 0 ? Math.min(u.sol, Math.round(dmg(e, u, false, .85) * .5)) : 0; e.sol = s0 - lo; chi = e.sol > 0 ? Math.min(u.sol, Math.round(dmg(e, u, false, 1.15) * .5)) : 0; } finally { e.sol = s0; } }
    return { lo, hi, clo, chi, ranged, amb: !!u.hid, reach: rch, d: d0 };
  }
  async function doAction(u, k, x, y) {
    const e = unitAt(x, y);
    if (k === 'atk') {
      if(!Main.settings.lowfx)fxAdd(!e?'gate':dist(u.x,u.y,x,y)>1?'volley':'slash',u.x,u.y,x,y,u.type);
      if (!e && B.map[y][x] === 'D') { // 성문 공격
        const d = Math.round((u.sol * 0.06 + 80) * (0.6 + u.o.tr / 250) * (S(u.o, 'w') / 70) * (u.type === 'inf' ? 1.5 : u.type === 'ram' ? 3.2 : u.type === 'cata' ? 1.8 : u.type === 'mong' ? 0.5 : u.type === 'nusun' ? 0.6 : 1) * (B.map[u.y][u.x] === 'W' ? 0.5 : 1) * (1 + .12 * (u.elv || 0))); B.gate[x + ',' + y] -= d; pop(x, y, '-' + d, '#ffe040'); Audio8.sfx('hit');
        log(u.o.n + ' 부대가 ' + (u.type === 'cata' ? '투석기로 ' : u.type === 'ram' ? '충차로 ' : '') + '성문을 공격! (-' + d + ')');
        if (B.gate[x + ',' + y] <= 0) { B.map[y][x] = 'T'; log('성문이 부서졌다!'); Audio8.sfx('gong'); }
      } else if (e) {
        const ranged = dist(u.x, u.y, x, y) > 1;
        const amb = u.hid; if (amb) { u.hid = false; log('복병 출현! ' + u.o.n + ' 부대의 기습!'); }
        const d1 = Math.min(e.sol, Math.round(dmg(u, e, ranged) * (amb ? 1.3 : 1))); e.sol -= d1; hlDmg(u, d1); pop(x, y, '-' + d1, '#ff8060'); Audio8.sfx(ranged ? 'arrow' : 'hit');
        let d2 = 0; if (!ranged && e.sol > 0) { d2 = Math.min(u.sol, Math.round(dmg(e, u, false) * 0.5)); u.sol -= d2; hlDmg(e, d2); pop(u.x, u.y, '-' + d2, '#ff8060'); }
        log(u.o.n + '→' + e.o.n + ' 공격! 적 -' + d1 + (d2 ? ' / 아군 -' + d2 : '') + (engTer(u) ? ' (' + engTer(u)[1] + ')' : ''));
        xp(u, ranged ? 'ranged' : 'melee'); if (!ranged && u.type === 'cav') xp(u, 'ride'); if (B.naval) xp(u, 'naval'); if (e.sol > 0) xp(e, 'guard');
        if (u.type === 'beast' && e.sol > 0 && e.type !== 'beast' && chance(.25)) { e.conf = 2; pop(e.x, e.y, '공포!', '#ff80ff'); log(e.o.n + ' 부대가 맹수에 겁을 먹고 혼란에 빠졌다!'); }
        if (e.sol <= 0) { xp(u, 'kill'); defeat(e, u); } if (u.sol <= 0) defeat(u, e);
      }
    } else if (k === 'fire') {
      const p = fireP(u, e, x, y);
      if (chance(p)) { xp(u, 'fire'); B.fire[y][x] = rnd(2, 3); Audio8.sfx('fire'); log(u.o.n + '의 화계 성공!'); if (e) burnUnit(e); }
      else { log(u.o.n + '의 화계 실패...'); Audio8.sfx('err'); }
    } else if (k === 'trick') {
      const allies = nb(x, y).map(([a, b]) => unitAt(a, b)).filter(z => z && z.side === e.side);
      const onM = B.map[u.y][u.x] === 'M' && B.map[y][x] !== 'M' && dist(u.x, u.y, x, y) === 1;
      const rk = rockOk(u, onM), pd = persuadeOk(u, e);
      const opts = [{ label: '혼란', value: 'conf', sub: '2일 행동불능 · ' + pct(trickP(u, e, 'conf')) }, { label: '위보', value: 'false', sub: '훈련↓·밀어냄 · ' + pct(trickP(u, e, 'false')) }, { label: '동사토', value: 'ff', sub: '적끼리 공격 · ' + pct(trickP(u, e, 'ff')), disabled: !allies.length }, { label: '낙석', value: 'rock', sub: onM ? (rk ? '산 위 인접 · ' + pct(trickP(u, e, 'rock')) : '축성·철벽·궁병 특기 또는 지력 80↑') : '산 위 인접 필요', disabled: !rk },
        { label: '반간', value: 'split', sub: ab(u, '신산') ? '혼란+훈련↓ · ' + pct(trickP(u, e, 'split')) : '신산 특기 필요', disabled: !ab(u, '신산') }, { label: '권고', value: 'persuade', sub: ab(u, '외교') ? (pd ? '약해진 적을 퇴각 · ' + pct(trickP(u, e, 'persuade')) : '병력 절반 이하의 적에게') : '외교 특기 필요', disabled: !pd }];
      const tk = (B.human[u.side] && !B.auto[u.side]) ? await UI.menu('계략 종류 → ' + e.o.n, opts, { cols: 2 }) : (rk && chance(.8) ? 'rock' : pd && chance(.6) ? 'persuade' : ab(u, '신산') && chance(.4) ? 'split' : allies.length && chance(.35) ? 'ff' : chance(.6) ? 'conf' : 'false');
      if (!tk) { B.mode = 'act'; renderSide(); dirty = true; return; }
      const p = trickP(u, e, tk), okT = chance(p); if (okT) xp(u, 'trick');
      if (!okT) { log(e.o.n + '에게 계략이 간파당했다.'); Audio8.sfx('err'); }
      else if (tk === 'split') { e.conf = 2; e.o.tr = Math.max(10, e.o.tr - 10); log(u.o.n + '의 반간계! ' + e.o.n + ' 부대가 내분에 빠졌다! (혼란, 훈련 -10)'); pop(x, y, '반간', '#ffff60'); Audio8.sfx('ok'); }
      else if (tk === 'persuade') { log(u.o.n + '의 권고! ' + e.o.n + ' 부대가 싸울 뜻을 잃고 물러났다.'); pop(x, y, '권고', '#ffff60'); Audio8.sfx('ok'); retreat(e); }
      else if (tk === 'conf') { e.conf = 2; log(u.o.n + '의 계략! ' + e.o.n + ' 부대가 혼란에 빠졌다!'); pop(x, y, '혼란', '#ffff60'); Audio8.sfx('ok'); }
      else if (tk === 'false') {
        e.o.tr = Math.max(10, e.o.tr - 12); const away = nb(x, y).filter(([a, b]) => !unitAt(a, b) && TER[B.map[b][a]].cost[0] < 50 && B.map[b][a] !== 'L' && dist(a, b, u.x, u.y) > dist(x, y, u.x, u.y));
        if (away.length) { const [a, b] = away[0]; moveUnit(e, a, b); }
        log(u.o.n + '의 위보! ' + e.o.n + ' 부대가 거짓 정보에 속아 물러났다 (훈련 -12)'); pop(e.x, e.y, '위보', '#ffff60'); Audio8.sfx('ok');
      } else if (tk === 'ff') {
        const z = pick(allies); const d = Math.min(z.sol, Math.round(dmg(e, z, false) * 0.8)); z.sol -= d; pop(z.x, z.y, '-' + d, '#ff60ff'); Audio8.sfx('clash');
        log(u.o.n + '의 동사토! ' + e.o.n + ' 부대가 아군 ' + z.o.n + ' 부대를 공격했다! -' + d); if (z.sol <= 0) defeat(z, null);
      } else if (tk === 'rock') {
        const d = Math.min(e.sol, Math.round((u.sol * 0.07 + 250) * (0.7 + S(u.o, 'i') / 200))); e.sol -= d; pop(x, y, '-' + d, '#c0a080'); Audio8.sfx('hit');
        log(u.o.n + '의 낙석! 바위가 굴러 ' + e.o.n + ' 부대를 덮쳤다! -' + d); if (e.sol <= 0) defeat(e, u);
      }
    } else if (k === 'tac') {
      const key = B.tkey; (u.tcd = u.tcd || {})[key] = B.day + 3; xp(u, 'use_' + key);
      const lv = Game.tacLv(u.o, key); u.o.tacx = u.o.tacx || {}; u.o.tacx[key] = (u.o.tacx[key] || 0) + 1; if (Game.tacLv(u.o, key) > lv) log('★ ' + u.o.n + '의 전법 「' + key + '」 숙련 Lv' + Game.tacLv(u.o, key) + ' (위력·성공 상승)');
      Audio8.sfx(({ 낙석: 'tacRock', 기습: 'tacRaid', 고무: 'tacDrum', 혼란: 'tacConfuse', 연노: 'tacVolley' })[key]); fxAdd(key, u.x, u.y, x, y);
      for (const z of B.units) if (z.alive && z.side !== u.side && dist(z.x, z.y, u.x, u.y) <= 6) xp(z, 'seen_' + key);
      if (key === '고무') { const gp = B.units.filter(z => z.alive && z.side === u.side && dist(z.x, z.y, u.x, u.y) <= 2); for (const z of gp) { z.o.tr = Math.min(100, z.o.tr + (ab(u, '인덕') ? 14 : 10) + Math.floor(lv / 2)); z.conf = 0; z.buf = B.day + 1; pop(z.x, z.y, '사기↑', '#80ff80'); } log(u.o.n + '의 전법 「고무」! 주변 아군 ' + gp.length + '부대의 사기가 크게 올랐다 (다음 날까지 공격 +15%)'); Audio8.sfx('gong'); }
      else if (e) {
        if (key === '낙석') { const d = Math.min(e.sol, Math.round((u.sol * 0.09 + 300) * (0.8 + S(u.o, 'i') / 150) * (1 + .03 * lv))); e.sol -= d; pop(x, y, '-' + d, '#c0a080'); Audio8.sfx('hit'); log(u.o.n + '의 전법 「낙석」! ' + e.o.n + ' 부대 -' + d); if (e.sol > 0 && chance(.4)) { e.conf = 2; log(e.o.n + ' 부대가 혼란에 빠졌다!'); } if (e.sol <= 0) defeat(e, u); }
        else if (key === '기습') { const d = Math.min(e.sol, Math.round(dmg(u, e, dist(u.x, u.y, x, y) > 1) * (1.4 + .03 * lv))); e.sol -= d; pop(x, y, '-' + d, '#ff8060'); Audio8.sfx('hit'); log(u.o.n + '의 전법 「기습」! ' + e.o.n + ' 부대 -' + d + ' (반격 없음)'); if (e.sol <= 0) { xp(u, 'kill'); defeat(e, u); } }
        else if (key === '혼란') { const p = clamp(0.4 + .02 * lv + S(u.o, 'i') / 150 - S(e.o, 'i') / 300, .15, .9); const vic = [e, ...nb(x, y).map(([a, b]) => unitAt(a, b)).filter(z => z && z.side !== u.side)]; let n = 0; vic.forEach((z, i) => { if (chance(i ? p * .6 : p)) { z.conf = 2; n++; pop(z.x, z.y, '혼란', '#ffff60'); } }); Audio8.sfx(n ? 'ok' : 'err'); log(u.o.n + '의 전법 「혼란」! ' + (n ? n + '개 부대가 혼란에 빠졌다.' : '적이 동요하지 않았다.')); }
        else if (key === '연노') { const ts = [e, ...B.units.filter(z => z.alive && z.side !== u.side && z !== e && !z.hid && dist(z.x, z.y, u.x, u.y) <= 4).sort((p, q) => dist(p.x, p.y, u.x, u.y) - dist(q.x, q.y, u.x, u.y))].slice(0, 2); for (const z of ts) { if (z !== e) fxAdd('연노', u.x, u.y, z.x, z.y); const d = Math.min(z.sol, Math.round(dmg(u, z, true) * (0.9 + .03 * lv))); z.sol -= d; pop(z.x, z.y, '-' + d, '#ff8060'); log(u.o.n + '의 전법 「연노」! ' + z.o.n + ' 부대 -' + d); } Audio8.sfx('arrow'); for (const z of ts) if (z.sol <= 0) { xp(u, 'kill'); defeat(z, u); } }
      }
      if (u.alive) comboStrike(u, e, key);
    } else if (k === 'duel') {
      await challenge(u, e);
    }
    if (!B || B.over) return;
    u.acted = true; u.moved = true; B.undo = null;
    if (B.sel === u) { B.sel = u.alive ? u : null; }
    dirty = true; renderSide(); checkEnd();
  }
  // 전법 연계기: 의형제·사제가 인접해 있으면 전법 직후 합공(대상이 4칸 안일 때 그 무장의 피해 ×0.5). 사람·컴퓨터 같은 규칙
  // 컴퓨터의 연계 전법 계획: 인접한 의형제·사제(또는 연계에 맞는 전법을 익힌 아군)가 있으면 연계가 터지는 전법·대상을 우선. 확률은 난이도별(쉬움 35%·보통 60%·어려움 90%)
  function comboPlan(u) {
    const D = Game.G.diff; if (!chance(D >= 2 ? .9 : D >= 1 ? .6 : .35)) return null;
    const bond = (a, b) => Game.oathOf(a, b) || a.mentor === b.id || b.mentor === a.id, knows = (w, k) => Game.tac(w.o).includes(k);
    const adj = B.units.filter(w => w.alive && w !== u && w.side === u.side && !w.hid && dist(w.x, w.y, u.x, u.y) <= 1); if (!adj.length) return null;
    for (const tk of Game.tac(u.o)) {
      if (((u.tcd || {})[tk] ?? 0) > B.day) continue;
      if (tk === '고무') { if (adj.some(w => knows(w, '고무')) && B.units.filter(z => z.alive && z.side === u.side && dist(z.x, z.y, u.x, u.y) <= 2).length >= 3) return ['tac', u.x, u.y, tk]; continue; }
      const ts = tacTargets(u, tk).map(([x, y]) => unitAt(x, y)).filter(Boolean); if (!ts.length) continue;
      const ok = e => adj.some(w => tk === '연노' ? dist(w.x, w.y, e.x, e.y) <= 4 && (knows(w, '연노') || bond(u.o, w.o)) : tk === '혼란' ? (bond(u.o, w.o) || knows(w, '혼란')) && nb(e.x, e.y).some(([a, b]) => { const q = unitAt(a, b); return q && q.side !== u.side && !q.conf; }) : bond(u.o, w.o) && dist(w.x, w.y, e.x, e.y) <= 4);
      const g = ts.filter(ok).sort((a, b) => b.sol - a.sol)[0]; if (g) return ['tac', g.x, g.y, tk];
    }
    return null;
  }
  function comboStrike(u, e, key) {
    const bond = (a, b) => Game.oathOf(a, b) || a.mentor === b.id || b.mentor === a.id, knows = (w, k) => Game.tac(w.o).includes(k);
    const adj = B.units.filter(w => w.alive && w !== u && w.side === u.side && !w.hid && dist(w.x, w.y, u.x, u.y) <= 1), live = e && e.alive && e.sol > 0;
    if (key === '고무') { // 연창: 인접 아군이 고무를 익혔으면 함께 북을 쳐 그 주변 아군의 사기가 더 오른다
      const z = adj.find(w => knows(w, '고무')); if (!z) return; const gp = B.units.filter(w => w.alive && w.side === u.side && dist(w.x, w.y, z.x, z.y) <= 2);
      for (const w of gp) { w.o.tr = Math.min(100, w.o.tr + 6); w.conf = 0; pop(w.x, w.y, '연창↑', '#ffd060'); } fxAdd('연창', z.x, z.y, z.x, z.y); Audio8.sfx('comboChant'); log('★ 연창! ' + u.o.n + '·' + z.o.n + '이(가) 함께 고무 — 주변 ' + gp.length + '부대 사기 +6'); B.combos = (B.combos || 0) + 1; return;
    }
    if (!live) return;
    if (key === '연노') { // 합사: 인접 아군이 연노를 익혔고 사거리 4 안이면 추가 사격
      const z = adj.find(w => knows(w, '연노') && dist(w.x, w.y, e.x, e.y) <= 4);
      if (z) { const d = Math.min(e.sol, Math.round(dmg(z, e, true) * 0.6 * (1 + .03 * Game.tacLv(z.o, '연노')))); if (d > 0) { e.sol -= d; fxAdd('합사', z.x, z.y, e.x, e.y); pop(e.x, e.y, '합사 -' + d, '#ffb030'); Audio8.sfx('comboVolley'); log('★ 합사! ' + z.o.n + '의 연노가 가세 ' + e.o.n + ' 부대 -' + d); B.combos = (B.combos || 0) + 1; if (e.sol <= 0) { xp(z, 'kill'); defeat(e, z); } return; } }
    }
    if (key === '혼란') { // 연쇄: 의형제·사제(또는 혼란을 익힌) 인접 아군이 있으면 적 주변 부대가 한 번 더 혼란 판정
      const z = adj.find(w => bond(u.o, w.o) || knows(w, '혼란')); if (!z) return; const p = clamp(0.3 + S(u.o, 'i') / 300, .15, .6); let n = 0;
      for (const w of nb(e.x, e.y).map(([a, b]) => unitAt(a, b)).filter(w => w && w.side !== u.side && !w.conf)) if (chance(p)) { w.conf = 2; n++; pop(w.x, w.y, '연쇄', '#d080ff'); fxAdd('연쇄', e.x, e.y, w.x, w.y); }
      if (n) { Audio8.sfx('comboChain'); log('★ 연쇄! ' + u.o.n + '·' + z.o.n + ' 혼란이 번져 ' + n + '개 부대가 혼란에 빠졌다'); B.combos = (B.combos || 0) + 1; } return;
    }
    if (key === "고무") return;
    const z = B.units.find(w => w.alive && w !== u && w.side === u.side && !w.hid && dist(w.x, w.y, u.x, u.y) <= 1 && dist(w.x, w.y, e.x, e.y) <= 4 && bond(u.o, w.o)); if (!z) return;
    const d = Math.min(e.sol, Math.round(dmg(z, e, true) * 0.5)); if (d <= 0) return;
    e.sol -= d; fxAdd('기습', z.x, z.y, e.x, e.y); pop(e.x, e.y, '연계 -' + d, '#ffd060'); Audio8.sfx('hit');
    log('★ 연계! ' + u.o.n + '·' + z.o.n + (Game.oathOf(u.o, z.o) ? ' 의형제' : ' 사제') + '의 합공 ' + e.o.n + ' 부대 -' + d); B.combos = (B.combos || 0) + 1; if (e.sol <= 0) { xp(z, 'kill'); defeat(e, z); }
  }
  async function challenge(u, e) {
    // 상대 수락 여부
    let accept;
    if (B.human[e.side] && !B.auto[e.side]) accept = await UI.confirm(u.o.n + josa(u.o.n, '이/가').slice(u.o.n.length) + ' ' + e.o.n + '에게 일기토를 신청했습니다! 받아들이겠습니까?\n(거절하면 사기가 떨어집니다)', { o: u.o, yes: '수락', no: '거절' });
    else accept = S(e.o, 'w') >= S(u.o, 'w') - 8 ? chance(.8) : chance(0.25 + (100 - e.o.giri) / 1000 * 0);
    if (!accept) { e.o.tr = Math.max(10, e.o.tr - 10); log(e.o.n + '은(는) 일기토를 거절했다! (훈련 -10)'); pop(e.x, e.y, '거절', '#aaa'); return; }
    const humanA = B.human[u.side] && !B.auto[u.side], humanB = B.human[e.side] && !B.auto[e.side];
    const r = await Duel.run(u.o, e.o, humanA, humanB);
    if (!B) return;
    Audio8.play(B.naval ? 'naval' : 'battle');
    const loser = r.winner === 0 ? e : u, winner = r.winner === 0 ? u : e;
    try { Game.recDuel(winner.o, loser.o, r.result === 'draw'); } catch (e) { }
    hl().duels.push({ w: winner.o.n, l: loser.o.n, side: winner.side, res: r.result }); if (r.result === 'kill' || r.result === 'capture') hl().def[winner.o.id] = (hl().def[winner.o.id] || 0) + 1;
    if (r.result === 'draw') { log('일기토 무승부!'); return; }
    log(winner.o.n + '이(가) 일기토에서 승리!');
    winner.o.tr = Math.min(100, winner.o.tr + 5);
    if (r.special) { for (const z of B.units.filter(z => z.alive)) { z.o.tr = clamp(z.o.tr + (z.side === winner.side ? 10 : -8), 10, 100); if (z.side !== winner.side) z.conf = Math.max(z.conf || 0, chance(.3) ? 1 : 0); } winner.o.merit = (winner.o.merit || 0) + 30; Game.G.fame[B.f[winner.side]] = (Game.G.fame[B.f[winner.side]] || 0) + 3; log('★ 필살기로 일기토 승리! 아군 전체 훈련 +10, 적군 훈련 -8·일부 혼란, 명성 +3'); pop(winner.x, winner.y, '사기↑↑', '#ffd040'); }
    if (r.result === 'kill') { B.killed.push(loser.o); loser.sol = 0; loser.alive = false; log(loser.o.n + ' 전사!'); Game.G.offs[loser.o.id].st = 'dead_pending'; }
    else if (r.result === 'capture') { loser.alive = false; B.captured.push({ o: loser.o, by: B.f[winner.side] }); log(loser.o.n + ' 생포!'); }
    else { loser.o.tr = Math.max(10, loser.o.tr - 20); loser.sol = Math.floor(loser.sol * 0.8); log(loser.o.n + ' 도주! 부대 사기 저하'); }
  }
  function burnUnit(u) { let d = Math.round(u.sol * (0.12 + Math.random() * 0.15) * (B.map[u.y][u.x] === 'F' ? 1.3 : 1) * (u.type === 'rattan' ? 2.5 : u.type === 'mong' ? 0.5 : u.type === 'nusun' ? 1.5 : 1)); if (u.type === 'rattan') log('기름 먹인 등갑에 불이 옮겨붙었다!'); d = Math.min(d, Math.max(0, u.sol)); hl().burn[u.side] = (hl().burn[u.side] || 0) + d; u.sol -= d; pop(u.x, u.y, '-' + d, '#ffa020'); log(u.o.n + ' 부대가 불길에 휩싸였다! -' + d); if (u.sol <= 0) defeat(u, null); }
  // 전투 하이라이트(54차): 장수별 준 피해·격파 수와 일기토 기록. 승패 연출 띠의 한 줄이 이 기록에서 나온다
  const hl = () => B.hl || (B.hl = { dmg: {}, def: {}, duels: [], burn: {} });
  const hlDmg = (u, d) => { if (B && u && u.o && d > 0) hl().dmg[u.o.id] = (hl().dmg[u.o.id] || 0) + d; };
  function highlightLine(winner) {
    const H = B.hl || { dmg: {}, def: {}, duels: [], burn: {} }, mine = B.units.filter(u => u.side === winner);
    let best = null, bs = 0; for (const u of mine) { const sc = (H.def[u.o.id] || 0) * 4000 + (H.dmg[u.o.id] || 0); if (sc > bs) { bs = sc; best = u; } }
    const parts = [];
    if (best) { const dd = H.def[best.o.id] || 0, dm = H.dmg[best.o.id] || 0; parts.push(best.o.n + ' ' + (dd ? '격파 ' + dd + '부대' + (dm ? ' · ' : '') : '') + (dm ? '준 피해 ' + fmt(dm) : '')); }
    const dw = H.duels.filter(d => d.side === winner); const dl = H.duels.filter(d => d.side !== winner);
    if (dw.length) { const d = dw[dw.length - 1]; parts.push('일기토 ' + d.w + ' 승' + (d.res === 'kill' ? ' (전사)' : d.res === 'capture' ? ' (생포)' : d.res === 'draw' ? '' : '')); }
    else if (dl.length) parts.push('일기토 ' + dl.length + '회 패배');
    if (!parts.length) parts.push(Math.min(30, B.day) + '일째 결착' + (B.captured.length ? ' · 포로 ' + B.captured.length + '명' : ''));
    const lines = [parts.join(' │ ')], ls = 1 - winner, p2 = []; // 둘째 줄(55차): 화계 성과·포로·퇴각 — 기록이 있을 때만
    const bn = (H.burn || {})[ls] || 0; if (bn > 0) p2.push('화계 적 피해 ' + fmt(bn));
    const cp = B.captured.filter(c => c.by === B.f[winner]); if (cp.length) p2.push('포로 ' + cp.slice(0, 2).map(c => c.o.n).join('·') + (cp.length > 2 ? ' 외 ' + (cp.length - 2) + '명' : ''));
    const rt = B.units.filter(u => u.side === ls && u.retreated).length; if (rt > 0) p2.push('적 퇴각 ' + rt + '부대');
    if (p2.length) lines.push(p2.join(' │ '));
    return lines;
  }
  function defeat(u, by) {
    if (by && by.o) hl().def[by.o.id] = (hl().def[by.o.id] || 0) + 1;
    u.alive = false; u.sol = 0;
    if (WPT.includes(u.type)) { const L = B.setup[u.side ? 'def' : 'att'].lost; if (L) L[u.type] = (L[u.type] || 0) + 1; }
    const capP = by ? 0.35 + (S(by.o, 'w') - S(u.o, 'w')) / 200 : 0.25;
    if (chance(capP)) { B.captured.push({ o: u.o, by: B.f[1 - u.side] }); log(u.o.n + '이(가) 사로잡혔다!'); }
    else log(u.o.n + ' 부대 괴멸! ' + u.o.n + '은(는) 도주했다.');
    Audio8.sfx('gong');
  }
  function retreat(u) { if (!B) return; u.alive = false; u.retreated = true; log(u.o.n + ' 부대가 퇴각했다.'); B.sel = null; B.reach = null; dirty = true; }
  async function reinforce(side) {
    const f = B.f[side]; const nearC = CITIES[B.city].adj.filter(j => Game.C(j).f === f && j !== B.city);
    if (side === 1 && Game.C(B.city).f !== f) return;
    const inBattle = new Set(B.units.map(u => u.o.id));
    const cand = Game.G.offs.filter(o => o.st === 'serve' && o.f === f && nearC.includes(o.city) && o.sol > 0 && !inBattle.has(o.id));
    if (!cand.length) { if (B.human[side]) UI.toast('원군을 보낼 수 있는 인접 아군 도시가 없습니다'); return; }
    let pickd;
    if (B.human[side] && !B.auto[side]) { const r = await UI.table('원군 요청 (최대 2명)', Game.offCols(['n', 'city', 'w', 'l', 'sol']), cand, { multi: true, max: Math.min(2, 10 - B.units.filter(u => u.alive && u.side === side).length) }); if (!r) return; pickd = r; }
    else pickd = cand.sort((a, b) => b.sol - a.sol).slice(0, 2);
    B.reinf[side]++;
    for (const o of pickd) {
      const edge = []; for (let y = 0; y < ROWS; y++) { const x = (side === 0) === B.attLeft ? 0 : COLS - 1; if (!unitAt(x, y) && TER[B.map[y][x]].cost[0] < 50) edge.push([x, y]); }
      const sl = pick(edge); if (!sl) break;
      B.units.push({ o, side, x: sl[0], y: sl[1], sol: o.sol, sol0: o.sol, type: 'inf', moved: true, acted: true, conf: 0, alive: true, lead: false, id: side + '-' + o.id, reinf: o.city });
      log(o.n + ' 원군 도착! (' + fmt(o.sol) + ')'); Audio8.sfx('march');
    }
    renderSide(); dirty = true;
  }
  // ---------- 진행 ----------
  async function phase() {
    if (!B || B.over) return;
    if (B.over) return;
    for (const u of B.units) if (u.side === B.side && u.alive) { u.moved = !!u.conf; u.acted = !!u.conf; }
    B.sel=null;B.reach=null;B.mode='idle';B.undo=null;B.inspect=null;B.plan=null;B.targets=null;renderSide();dirty=true;
    if (B.human[B.side] && !B.auto[B.side]) { UI.toast((B.side === 0 ? '공격군' : '수비군') + ' 차례 — ' + Game.fname(B.f[B.side])); return; }
    await aiPhase(); if (!B || B.over) return;
    if (!B.over) endPhase();
  }
  async function endPhase() {
    if (!B || B.over || B.ending) return; B.plan=null; B.ending = true;
    for (const u of B.units) if (u.side === B.side && u.conf) u.conf--;
    B.side = 1 - B.side;
    if (B.side === 0) { await nextDay(); }
    if (!B) return;
    B.ending = false;
    if (!B.over) phase();
  }
  async function nextDay() {
    if (!B) return;
    B.day++;
    // 군량
    const sol0 = B.units.filter(u => u.alive && u.side === 0).reduce((s, u) => s + u.sol, 0), sol1 = B.units.filter(u => u.alive && u.side === 1).reduce((s, u) => s + u.sol, 0);
    B.rice[0] -= Math.ceil(sol0 / 1000 * 10); B.rice[1] -= Math.ceil(sol1 / 1000 * 10);
    // 마을 점거: 군량 징발·병사 소량 보충
    for (const u of B.units) if (u.alive && B.map[u.y][u.x] === 'V') { const add = Math.min(300, Math.round(u.o.sol * 0.03) + 100); u.sol += add; B.rice[u.side] += 150; pop(u.x, u.y, '+' + add, '#80ff80'); log(u.o.n + ' 부대가 마을에서 병량과 의용병을 얻었다 (+' + add + ')'); }
    // 화재 확산
    const nf = B.fire.map(r => r.slice());
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (B.fire[y][x] > 0) {
      nf[y][x] = B.fire[y][x] - 1;
      if (wxf().douse) { nf[y][x] = Math.max(0, nf[y][x] - 1); continue; }
      nb(x, y).forEach(([a, b], k) => {
        const di = DIRS[y & 1].findIndex(([dx, dy]) => x + dx === a && y + dy === b);
        const p = Math.min(.95, TER[B.map[b][a]].burn * (di === B.wind ? 1.6 + B.ws * 0.35 : 0.35) * (wxf().spread || 1) * (B.map[b][a] === 'G' && (B.season === '가을' || B.season === '겨울') ? 1.25 : 1));
        if (!B.fire[b][a] && chance(p)) nf[b][a] = rnd(2, 3);
      });
    }
    B.fire = nf;
    for (const u of B.units) if (u.alive && B.fire[u.y][u.x] > 0) burnUnit(u);
    { const w0 = B.weather; newWeather(); if (B.weather !== w0) wxChanged(w0); }
    if (B.rice[0] <= 0) { log('공격군의 군량이 바닥났다!'); return end(1, '공격군 군량 소진'); }
    if (B.rice[1] <= 0) { log('수비군의 군량이 바닥났다!'); return end(0, '수비군 군량 소진'); }
    if (B.day > 30) return end(1, '30일이 지나 공격군 퇴각');
    renderSide(); checkEnd();
    // AI 원군
    for (const s of [0, 1]) if ((!B.human[s] || B.auto[s]) && B.reinf[s] < 1 && B.day >= 3) { const mine = B.units.filter(u => u.alive && u.side === s).reduce((a, u) => a + u.sol, 0), theirs = B.units.filter(u => u.alive && u.side !== s).reduce((a, u) => a + u.sol, 0); if (mine < theirs * 0.8) await reinforce(s); }
  }
  function checkEnd() {
    if (!B || B.over) return;
    if (B.over) return;
    const alive = s => B.units.filter(u => u.alive && u.side === s);
    if (!alive(1).length) return end(0, '수비군 전멸');
    if (!alive(0).length) return end(1, '공격군 전멸');
    if (B.units.some(u => u.alive && u.side === 0 && B.map[u.y][u.x] === 'K')) return end(0, '본성 점령');
    const l0 = B.units.find(u => u.side === 0 && u.lead), l1 = B.units.find(u => u.side === 1 && u.lead);
    if (l0 && !l0.alive) return end(1, '공격군 총대장 패주');
    if (l1 && !l1.alive) return end(0, '수비군 대장 패주');
  }
  async function end(winner, why) {
    if (B.over) return; B.over = true;
    renderSide(); await sleep(400);
    // 53차: 사람이 참가한 전투의 승패 연출 — 황금빛 띠가 화면을 가로지르며 「승전」「패전」을 새긴다(도트풍 글자, 외부 이미지 없음)
    if ((B.human[0] || B.human[1]) && !B.setup.watch && !(Main.settings && Main.settings.lowfx)) {
      const won = !!B.human[winner]; const bn = el('div', { class: 'endbanner ' + (won ? 'won' : 'lost') }, el('span', {}, won ? '승 전' : '패 전'), el('em', {}, Game.fname(B.f[winner]) + '의 승리'), ...highlightLine(winner).map(t => el('small', {}, t)));
      document.body.append(bn); setTimeout(() => bn.remove(), 1700); await sleep(1300);
    }
    Audio8.play(B.human[winner] ? 'win' : (B.human[1 - winner] ? 'lose' : 'win'));
    await UI.msg('전투 종료 — ' + why + '\n' + (winner === 0 ? '공격군 ' : '수비군 ') + Game.fname(B.f[winner]) + '의 승리!', { center: true });
    // 전투 결과표 (원작의 전후 보고 화면): 부대별 출진·잔존 병력과 상태
    if ((B.human[0] || B.human[1]) && !B.setup.watch && !B.setup.def.auto && Main.settings.btable !== false) {
      const st = u => B.killed.includes(u.o) ? '전사' : B.captured.some(c => c.o === u.o) ? '포로' : u.retreated ? '퇴각' : u.alive ? '건재' : '패주';
      const rows = B.units.map(u => ({ u, s: u.side === 0 ? '공' : '수', n: u.o.n, t: TYPE[u.type] ? TYPE[u.type].n : '', a: u.sol0 ?? u.sol, b: Math.max(0, u.alive ? u.sol : 0), st: st(u) }));
      const tot = sd => rows.filter(r => r.u.side === sd).reduce((p, r) => [p[0] + r.a, p[1] + r.b], [0, 0]);
      const t0=tot(0),t1=tot(1);const resultSummary=el('div',{class:'warresult'},...[t0,t1].map((t,i)=>el('div',{class:'warresultside'+(i===winner?' winner':'')},el('b',{},(i===0?'공격':'수비')+' · '+Game.fname(B.f[i])+(i===winner?' · 승리':'')),el('span',{},fmt(t[0])+' → '+fmt(t[1])+'명'),el('div',{class:'warresultbar'},el('i',{style:{width:clamp(t[1]/Math.max(1,t[0])*100,0,100)+'%'}})),el('small',{},'전투 종료 시 잔존 부대 '+Math.round(t[1]/Math.max(1,t[0])*100)+'%'))));
      await UI.table('전투 결과 — ' + Math.min(30, B.day) + '일간 · ' + Game.fname(B.f[winner]) + ' 승리 (' + why + ')', [{ k: 's', label: '군' }, { k: 'n', label: '장수' }, { k: 't', label: '병종' }, { k: 'a', label: '출진', f: r => fmt(r.a) }, { k: 'b', label: '잔존', f: r => fmt(r.b) }, { k: 'st', label: '상태' }], rows, { view: () => { }, banner: B.human[winner] ? 'victory' : B.human[1 - winner] ? 'defeat_fall' : 'siege', okLabel: '확인', cancelLabel: '닫기', text:resultSummary });
    }
    // 결과 반영
    for (const u of B.units) { u.o.sol = Math.max(0, u.sol); if (u.reinf !== undefined && !u.alive && !B.captured.some(c => c.o === u.o)) { } }
    for (const k of B.killed) { k.st = 'serve'; await Game.killOfficer(k, '전사', true, k.f === B.f[0] ? B.f[1] : B.f[0]); }
    // 원군으로 온 무장은 귀환
    for (const u of B.units) if (u.reinf !== undefined && !B.captured.some(c => c.o === u.o)) { u.o.city = u.reinf; }
    const res = { winner, captured: B.captured.filter(c => c.o.st !== 'dead'), killed: B.killed, rice: Math.max(0, B.rice[0]) };
    Game.C(B.city).rice = Math.max(0, B.rice[1]);
    // 원군으로 참전했으나 공격측 offs에 없는 무장 처리: 승리 시 함께 입성
    B.closed=true;if(battleRAF)cancelAnimationFrame(battleRAF);battleRAF=0;if(battleObserver)battleObserver.disconnect();battleObserver=null;if(battleResizeHandler)window.removeEventListener('resize',battleResizeHandler);battleResizeHandler=null;terrainLayer=null;$('#battle').classList.add('hidden'); const r = B.resolve; const bb = B; B = null; side = null;
    // 원군(공격측)이 승리 후 입성하도록
    for (const u of bb.units) if (u.side === 0 && u.reinf !== undefined && u.alive && winner === 0) bb.setup.att.offs.push(u.o);
    r(res);
  }
  // ---------- AI ----------
  async function aiPhase() {
    const sp = B.fast ? 12 : [300, 140, 60, 15][Main.settings.bspeed ?? 2];
    const mine = B.units.filter(u => u.alive && u.side === B.side && !u.acted).sort((a, b) => (a.lead - b.lead));
    for (const u of mine) {
      if (B.over) return; if (!u.alive || u.conf) continue;
      const foes = B.units.filter(e => e.alive && e.side !== u.side);
      if (!foes.length) return;
      // 퇴각 판단
      if (!u.lead && u.sol < 300 && chance(.4)) { retreat(u); await sleep(sp); if (!B || B.over) return; continue; }
      if (u.lead && B.form && B.form[0] && B.form[1] && formEdge(B.form[u.side], B.form[1 - u.side]) < 0 && B.day - ((B.fcd && B.fcd[u.side]) ?? -9) >= 3 && chance(.4)) { changeForm(u, counterOf(B.form[1 - u.side])); await sleep(sp); if (!B || B.over) return; continue; }
      B.sel = u; dirty = true; renderSide();
      const reach = reachable(u);
      // 목표 지점 평가
      let best = null, bs = -1e9;
      const tgtCastle = u.side === 0 ? [B.kx, B.ky] : null;
      const gateKeys = Object.keys(B.gate).filter(k => { const [x, y] = k.split(',').map(Number); return B.map[y][x] === 'D'; }).map(k => k.split(',').map(Number));
      for (const k of reach.keys()) {
        const [x, y] = k.split(',').map(Number);
        let sc = 0;
        const nearest = Math.min(...foes.map(e => dist(x, y, e.x, e.y)));
        const range = TYPE[u.type].range || 1;
        if (u.side === 0) {
          const dk = dist(x, y, B.kx, B.ky);
          sc -= dk * 3; if (B.map[y][x] === 'K') sc += 1000;
          if (gateKeys.length && !B.map.some((r, yy) => r.some((t, xx) => t === 'T' && dist(xx, yy, B.kx, B.ky) === 2))) sc -= Math.min(...gateKeys.map(([gx, gy]) => dist(x, y, gx, gy))) * 2;
        } else {
          const inCastle = ['T', 'K'].includes(B.map[y][x]);
          const strong = u.sol > 3000 && S(u.o, 'w') > 70;
          sc += inCastle ? 8 : 0; if (!strong) sc -= nearest > 1 ? 0 : 0; else sc -= nearest * 2;
          if (B.map[y][x] === 'K') sc += u.lead ? 30 : 4;
        }
        if (range > 1) sc -= Math.abs(nearest - range) * 4; else sc -= nearest * 2;
        sc += TER[B.map[y][x]].def * 4;
        if (B.fire[y][x]) sc -= 50;
        if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (best && (best[0] !== u.x || best[1] !== u.y)) { moveUnit(u, best[0], best[1]); await sleep(sp); if (!B || B.over) return; }
      u.moved = true;
      if (B.over) return; checkEnd(); if (B.over) return;
      // 행동 선택
      const atks = targetsFor(u, 'atk'), fires = targetsFor(u, 'fire'), tricks = targetsFor(u, 'trick'), duels = targetsFor(u, 'duel');
      let act = null;
      const duelT = duels.map(([x, y]) => unitAt(x, y)).filter(e => e && S(u.o, 'w') >= 85 && S(e.o, 'w') <= S(u.o, 'w') - 8)[0];
      if (duelT && chance(.2)) act = ['duel', duelT.x, duelT.y];
      if (!act && S(u.o, 'i') >= 70 && fires.length && chance(.45)) {
        const good = fires.filter(([x, y]) => { const e = unitAt(x, y); if (!e || e.side === u.side) return false; const own = nb(x, y).some(([a, b]) => { const o = unitAt(a, b); return o && o.side === u.side && o !== u; }); return !own; });
        if (good.length) act = ['fire', ...good[0]];
      }
      if (!act && S(u.o, 'i') >= 78 && tricks.length && chance(.3)) act = ['trick', ...tricks.sort((a, b) => unitAt(b[0], b[1]).sol - unitAt(a[0], a[1]).sol)[0]];
      if (!act && Game.tac(u.o).length) { const cp = comboPlan(u); if (cp) act = cp; } // 연계기를 노린다
      if (!act) for (const tk of Game.tac(u.o)) { if (((u.tcd || {})[tk] ?? 0) > B.day || !chance(.45)) continue; if (tk === '고무') { const gp = B.units.filter(z => z.alive && z.side === u.side && dist(z.x, z.y, u.x, u.y) <= 2); if (gp.length >= 3 || gp.some(z => z.conf)) act = ['tac', u.x, u.y, tk]; } else { const ts = tacTargets(u, tk); if (ts.length) { ts.sort((p, q) => unitAt(q[0], q[1]).sol - unitAt(p[0], p[1]).sol); act = ['tac', ts[0][0], ts[0][1], tk]; } } if (act) break; }
      if (act && act[0] === 'tac') B.tkey = act[3];
      if (!act && atks.length) { const t = atks.map(([x, y]) => [x, y, unitAt(x, y)]).sort((a, b) => (a[2] ? a[2].sol : 99999) - (b[2] ? b[2].sol : 99999))[0]; act = ['atk', t[0], t[1]]; }
      if (!act && ab(u, '치료') && woundedAdj(u).length >= 2 && chance(.5)) { skillCmd(u, 'heal'); await sleep(sp); if (!B || B.over) return; continue; }
      if (!act && ab(u, '첩보') && B.units.some(e => e.alive && e.side !== u.side && e.hid) && chance(.5)) { skillCmd(u, 'scout'); await sleep(sp); if (!B || B.over) return; continue; }
      if (act && act[0] === 'atk' && (u.type === 'ram' || (u.type === 'cata' && chance(.5)))) { const g = atks.find(([gx, gy]) => !unitAt(gx, gy) && B.map[gy][gx] === 'D'); if (g) act = ['atk', g[0], g[1]]; }
      if (act) { await doAction(u, act[0], act[1], act[2]); await sleep(sp); if (!B || B.over) return; }
      u.acted = true;
    }
    if (!B) return;
    B.sel = null; dirty = true;
  }
  return { run, weaponCandidates, weaponAssignments, _est: estAtk, _skill: estSkill, _fireP: fireP, _trickP: trickP, _pct: pct, _hc: (x, y) => { const r = cv.getBoundingClientRect(), p = hc(x, y); return [r.left + p[0], r.top + p[1]]; }, rollWeather, WX_FX, wxFxText, _wp: weatherProbs, forecast, _wxChanged: wxChanged, _engTer: engTer, _dmg: (a, d, r) => dmg(a, d, r), _dist: dist, _targets: (u, k) => targetsFor(u, k), _act: (u, k, x, y) => doAction(u, k, x, y), _plan: u => comboPlan(u), _tac: (u, key, x, y) => { B.tkey = key; return doAction(u, 'tac', x, y); }, shapeKey, _select: u => { B.sel = u; B.reach = reachable(u); B.mode = 'act'; renderSide(); dirty = true; }, FORMS, formEdge, aiForm, pickForm, _wx: w => { if (B) { B.weather = w; renderSide(); dirty = true; } }, _challenge: (u, e) => challenge(u, e), ABIL, ABIL_D, get state() { return B; }, _debug: () => B, endPhase, tapAt: (x, y) => tapAt(x, y), hexCenter: (x, y) => { const r = cv.getBoundingClientRect(); const [a, b] = hc(x, y); return [a + r.left, b + r.top]; } };
})();
