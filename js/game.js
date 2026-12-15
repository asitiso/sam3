'use strict';
// ===== 게임 상태 / 턴 진행 / 월간 처리 / 이벤트 =====
const ROLE_NAME = { r: '군주', g: '장군', s: '군사', m: '무관', c: '문관' };
// 관직(후기 시스템): 공적을 쌓은 무장에게 군주가 내린다. 병력 상한·능력치가 오른다 (o.rk 없으면 0 — 이전 저장과 호환)
const RANK = ['', '교위', '도위', '중랑장', '편장군', '장군', '대장군'], RANK_MERIT = [0, 30, 80, 160, 280, 440, 650], RANK_COST = [0, 100, 200, 350, 550, 800, 1200], RANK_SOL = [0, 500, 1000, 1700, 2400, 3200, 4000], RANK_ST = [0, 0, 1, 1, 2, 3, 4];
const MARKET = ['낙양', '장안', '허창', '업', '남피', '성도', '양양', '건업', '오', '수춘', '완', '서주', '진류', '강릉', '장사', '한중', '북해', '시상', '서량', '하비', '평원', '천수'];
const ITEMS = [
  { n: '적토마', k: '명마', b: { l: 5 }, own: '여포', mv: 2 }, { n: '청룡언월도', k: '무기', b: { w: 3 }, own: '관우' }, { n: '장팔사모', k: '무기', b: { w: 3 }, own: '장비' },
  { n: '방천화극', k: '무기', b: { w: 3 }, own: '여포' }, { n: '의천검', k: '명검', b: { w: 2, c: 3 }, own: '조조' }, { n: '청강검', k: '명검', b: { w: 3 }, own: '' },
  { n: '쌍고검', k: '명검', b: { w: 1, c: 3 }, own: '유비' }, { n: '적로', k: '명마', b: { l: 3 }, own: '', mv: 1 }, { n: '절영', k: '명마', b: { l: 3 }, own: '', mv: 1 },
  { n: '손자병법', k: '서적', b: { i: 3, l: 4 }, own: '' }, { n: '맹덕신서', k: '서적', b: { i: 3, v: 3 }, own: '' }, { n: '태평요술서', k: '서적', b: { i: 5 }, own: '' },
  { n: '둔갑천서', k: '서적', b: { i: 4 }, own: '' }, { n: '전국옥새', k: '보물', b: { c: 10 }, own: '' }, { n: '칠성보도', k: '명검', b: { w: 2 }, own: '' },
  { n: '오자병법', k: '서적', b: { l: 3, v: 2 }, own: '' }, { n: '육도', k: '서적', b: { i: 2, l: 2 }, own: '' }, { n: '고정도', k: '명검', b: { w: 2 }, own: '손견' }, { n: '백우선', k: '보물', b: { i: 2, c: 2 }, own: '제갈량' },
];
const Game = (() => {
  let G = null; let loopToken = 0; let lastHuman = -1;
  // ===== 무장 특기 (중기 시스템의 원작 자체 구성) =====
  const SKILL_D = { 무쌍: '근접 전투 공격 +20%', 기마: '전투 이동력 +1', 궁병: '원거리 공격 +20%', 수군: '물 위 전투 강화', 철벽: '받는 피해 -20%', 신산: '화계·계략 +20% · 반간계', 화계: '화계 성공 +25%', 인덕: '고무 효과 2배', 치료: '병자 쾌유 촉진 · 전투 중 인접 아군 회복', 발명: '내정 효과 +15%', 외교: '외교 +12%p · 전투 중 약한 적 권고', 첩보: '계략·밀정 +12%p · 전투 중 정찰', 상업: '상업 투자 +25%', 농정: '개간·치수 +25%', 축성: '축성 +30% · 낙석 가능', 탐색: '탐색·등용 성공 +12%p' };
  const SK_HIST = { 제갈량: '신산 화계 발명 외교', 주유: '신산 화계 수군', 방통: '신산 화계 첩보', 사마의: '신산 첩보 농정', 곽가: '신산 첩보', 순욱: '신산 외교 상업', 노숙: '외교 농정', 장소: '농정 외교', 유비: '인덕 외교', 조조: '인덕 첩보 기마', 손권: '인덕 외교 수군', 육손: '신산 화계 수군', 가후: '신산 첩보', 법정: '신산 첩보', 장완: '농정 외교', 비의: '외교', 조인: '철벽 축성 기마', 학소: '철벽 축성', 만총: '축성 외교', 화타: '치료 발명', 마균: '발명', 황충: '궁병 무쌍', 태사자: '궁병 무쌍 기마', 하후연: '궁병 기마', 능통: '궁병 수군', 감녕: '수군 무쌍', 유엽: '발명 신산', 양수: '첩보', 진궁: '첩보 신산', 간옹: '외교', 미축: '상업 외교', 미방: '상업', 손건: '외교', 사섭: '상업 외교', 장굉: '농정', 서서: '신산 첩보', 정욱: '신산 첩보', 전풍: '신산', 저수: '신산 첩보', 여몽: '신산 수군', 황개: '수군 화계', 마초: '무쌍 기마', 조운: '무쌍 기마', 관우: '무쌍 기마', 장비: '무쌍', 여포: '무쌍 기마', 마등: '기마', 서황: '철벽 기마', 장합: '철벽 기마', 순유: '신산 첩보', 진등: '외교 농정', 진규: '외교', 황월영: '발명 신산', 비위: '외교', 동윤: '농정 외교', 곽유지: '농정' };
  const HX = {}; const setHist = m => Object.assign(HX, m);
  function sk(o) {
    if (o.sk) return o.sk;
    const l = [], add = x => { if (!l.includes(x)) l.push(x); };
    (HX[o.n] || []).forEach(add);
    if (SK_HIST[o.n]) SK_HIST[o.n].split(' ').forEach(add);
    const id = o.id, w = o.w, i = o.i, c = o.c, ln = o.l, v = o.v;
    if (w >= 88) add('무쌍'); if (ln >= 80 && id % 2 === 0) add('기마'); if (w >= 70 && ln >= 70 && id % 3 === 0) add('궁병'); if (v >= 75) add('수군');
    if (i >= 88) add('신산'); if (i >= 78 && id % 3 === 1) add('화계'); if (ln >= 80 && i >= 65 && id % 4 === 0) add('철벽');
    if (c >= 85) add('외교'); if (i >= 70 && c >= 65) add(id % 2 ? '상업' : '농정'); if (i >= 75 && id % 5 === 0) add('발명'); if (i >= 72 && w < 60 && id % 3 === 0) add('첩보');
    if (i >= 65 && c >= 60 && id % 5 === 2) add('치료'); if (i >= 65 && w >= 60 && id % 4 === 1) add('축성'); if (c >= 72 && i >= 60 && id % 6 === 0) add('탐색');
    if (!l.length) { if (i >= 60) add(id % 2 ? '상업' : '농정'); else if (w >= 65) add(id % 2 ? '궁병' : '기마'); else if (c >= 60) add('탐색'); }
    o.sk = l.slice(0, 3); return o.sk;
  }
  const hasSk = (o, k) => !!o && sk(o).includes(k);
  // ----- 특기 습득·성장: 능력치 조건을 채우면 수련·학문·전투 경험·세월 속에서 새 특기를 익힌다 (최대 4개) -----
  const SK_REQ = { 무쌍: { w: 80 }, 기마: { l: 70 }, 궁병: { w: 65, l: 60 }, 수군: { v: 70 }, 철벽: { l: 75, i: 55 }, 신산: { i: 85 }, 화계: { i: 72 }, 발명: { i: 75 }, 첩보: { i: 65 }, 치료: { i: 60, c: 60 }, 탐색: { c: 65, i: 50 }, 외교: { c: 80 }, 상업: { i: 60, c: 55 }, 농정: { i: 55 }, 축성: { i: 60, w: 50 } };
  const SK_KIND = { martial: ['무쌍', '기마', '궁병', '수군', '철벽'], study: ['신산', '화계', '발명', '첩보', '치료', '탐색', '외교', '상업', '농정', '축성'] };
  const STN = { w: '무력', i: '지력', c: '매력', l: '육전', v: '수전' };
  const SK_REQT = Object.fromEntries(Object.keys(SK_REQ).map(k => [k, Object.keys(SK_REQ[k]).map(t => STN[t] + ' ' + SK_REQ[k][t] + '↑').join(' · ')]));
  const skMargin = (o, k) => Math.min(...Object.keys(SK_REQ[k]).map(t => S(o, t) - SK_REQ[k][t]));
  const canLearn = (o, k) => !!SK_REQ[k] && !sk(o).includes(k) && sk(o).length < 4 && skMargin(o, k) >= 0;
  // 전법(후기 시스템): 무장마다 익힌 전법(최대 3). 특기(최대 4)와 별개이고, 전투의 '전법' 단추로 쓴다. o.tac가 없는 이전 저장은 능력치로 처음 한 번 정해진다
  const TAC = { 낙석: '산·숲 위에서 사거리 3의 적에게 바위를 굴린다 (큰 피해, 혼란 가능)', 기습: '반격 없이 사거리 2의 적을 친다 (피해 ×1.4)', 고무: '반경 2 아군의 훈련 +10·혼란 해제·다음 날까지 공격 +15%', 혼란: '사거리 3의 적과 인접한 적을 혼란에 빠뜨린다 (지력)', 연노: '사거리 4의 적 둘을 연달아 쏜다 (각 ×0.9, 반격 없음)' };
  const TAC_NEED = { 낙석: '육전 60·지력 50', 기습: '무력 65 또는 육전 72', 고무: '매력 62', 혼란: '지력 68', 연노: '육전 65·무력 55' };
  const TAC_REQ = { 낙석: o => S(o, 'l') >= 60 && S(o, 'i') >= 50, 기습: o => S(o, 'w') >= 65 || S(o, 'l') >= 72, 고무: o => S(o, 'c') >= 62, 혼란: o => S(o, 'i') >= 68, 연노: o => S(o, 'l') >= 65 && S(o, 'w') >= 55 };
  function tac(o) {
    if (o.tac) return o.tac;
    const l = [], id = o.id; if (o.role !== 'x') {
      if (o.w >= 80 && id % 3 === 0) l.push('기습'); if (o.l >= 75 && id % 4 === 1) l.push('낙석'); if (o.c >= 80 && id % 2 === 0) l.push('고무'); if (o.i >= 82 && id % 3 !== 2) l.push('혼란'); if (o.l >= 78 && o.w >= 60 && id % 3 === 1) l.push('연노'); }
    o.tac = l.slice(0, 3); return o.tac;
  }
  const canTac = (o, k) => TAC_REQ[k](o) && !tac(o).includes(k) && tac(o).length < 3;
  const learnTac = (o, k) => { if (canTac(o, k)) o.tac.push(k); };
  const tacP = (o, k, cid) => clamp(.25 + ((S(o, 'i') + S(o, 'l') + S(o, 'w')) / 3 - 55) / 150 + (cid >= 0 && serving(cid).some(x => x.id !== o.id && tac(x).includes(k)) ? .2 : 0) + (cid >= 0 && o.mentor >= 0 && serving(cid).some(x => x.id === o.mentor && tac(x).includes(k)) ? .1 : 0) + ((o.tacp && o.tacp[k]) || 0) * .08, .1, .9);
  // 명성: 승리·시혜·선정으로 오르고 처형·패전으로 내린다. 재야 무장 등용 성공률과 칭호에 영향. 저장 호환: G.fame는 이전부터 있었고 fameLog만 새로 생김
  const FAME_TITLES = [[0, '무명'], [20, '지방 호족'], [50, '이름 난 제후'], [100, '천하의 영웅'], [170, '사해의 명군'], [260, '천하의 패자']];
  const fameTitle = f => { const v = (G.fame && G.fame[f]) || 0; let t = FAME_TITLES[0][1]; for (const [n, s] of FAME_TITLES) if (v >= n) t = s; return t; };
  const fameMul = f => clamp(1 + (((G.fame && G.fame[f]) || 0) - 40) / 500, .9, 1.35);
  const fameDip = (f, t) => clamp((((G.fame && G.fame[f]) || 0) - ((G.fame && G.fame[t]) || 0)) / 400, -.12, .12); // 명성 차이가 외교 교섭에 미치는 보정(±12%p). 제안하는 쪽·받는 쪽 모두 같은 식
  function addFame(f, d, why) { if (f < 0 || !G.factions[f]) return; G.fame = G.fame || {}; const old = G.fame[f] || 0; G.fame[f] = Math.max(0, old + d); if (G.factions[f].human) { (G.fameLog = G.fameLog || []).push({ y: G.year, m: G.month, d: G.fame[f] - old, why }); if (G.fameLog.length > 14) G.fameLog.shift(); } }
  function learn(o, k) { sk(o); if (!o.sk.includes(k) && o.sk.length < 4) o.sk.push(k); }
  function learnP(o, k, cid) { const prog = (o.skp && o.skp[k]) || 0, mentor = cid >= 0 && serving(cid).some(x => x.id !== o.id && hasSk(x, k)), teacher = cid >= 0 && o.mentor >= 0 && serving(cid).some(x => x.id === o.mentor && hasSk(x, k)); return clamp(0.15 + prog * 0.08 + (mentor ? 0.2 : 0) + (teacher ? 0.15 : 0) + skMargin(o, k) / 250, 0.05, 0.85); }

  const O = id => G.offs[id], C = id => G.cities[id], F = id => G.factions[id] || NOFAC(id); // 소유자 없는 도시(-1) 등 잘못된 번호는 '플레이어 아님·멸망' 상태의 임시 세력으로 취급해 예외가 나지 않게 한다
  const NOFAC = id => ({ id: -1, ruler: -1, color: '#777', human: false, alive: false, custom: false, none: true });
  const S = (o, k) => { let v = o[k]; if (o.item >= 0 && ITEMS[o.item].b[k]) v += ITEMS[o.item].b[k]; if (o.rk > 0 && o.role !== 'r' && (k === 'w' || k === 'i' || k === 'l' || k === 'v' || k === 'c')) v += RANK_ST[o.rk]; if (k === 'c' && o.role === 'r' && G && G.emperorTitle && o.f >= 0) v += (G.emperorTitle[o.f] || 0) * 2; return Math.min(110, v); };
  const TITLES = ['무관', '태수', '자사', '주목', '장군', '대장군', '승상', '왕', '황제'];
  const age = o => G.year - o.b;
  const portrait = o => { const fi = o.face !== undefined ? o.face : (o.id < OFFICERS.length && !o.custom ? o.id : -1); if (Portrait.ready && fi >= 0) return Portrait.face(fi); return Portrait.make(OFFICERS[o.id] && !o.custom ? OFFICERS[o.id] : Object.assign({ k: o.n }, o), G ? age(o) : 30, o.role || (OFFICERS[o.id] ? OFFICERS[o.id].r : 'g')); };
  // 정보 공개 범위: 자국·동맹·인접·밀정 → 전체, 그 외 → 일부 숨김
  const known = (f, cid) => { if (!G || f < 0) return true; const c = G.cities[cid]; if (c.f === f || c.f < 0 || isAlly(f, c.f)) return true; if (G.spies && G.spies[f + '-' + cid] > 0) return true; return false; };
  // 무장 능력 공개 여부(47차): 자국·동맹·밀정을 심은 도시의 무장만 능력·충성·병사가 보인다. 그 밖의 타국 무장은 ?(전투 중 표시는 원작처럼 예외)
  const offSeen = o => { if (!G || o.st !== 'serve' || o.f < 0 || o.city < 0) return true; const vf = viewF(); return vf < 0 || o.f === vf || known(vf, o.city); };
  // 세력 단위 정보 공개(48차): 자국·동맹·밀정이 한 도시라도 있는 세력은 병력·금이 정확히 보이고, 그 밖은 '약 ○만'
  const facSeen = (vf, x) => !G || vf < 0 || x < 0 || x === vf || isAlly(vf, x) || G.cities.some(c => c.f === x && known(vf, c.id));
  const approxN = v => v >= 10000 ? '약 ' + Math.round(v / 10000).toLocaleString() + '만' : '약 ' + Math.max(1, Math.round(v / 1000)) + '천';
  const near = (f, cid) => CITIES[cid].adj.some(j => G.cities[j].f === f);
  const viewF = () => { if (!G) return -1; const c = G.cur >= 0 ? G.cities[G.cur] : null; if (c && c.f >= 0 && G.factions[c.f].human) return c.f; return G.humans.length === 1 ? G.humans[0] : (lastHuman >= 0 ? lastHuman : -1); };
  const hide = (f, cid, v, approx) => known(f, cid) ? v : (approx && near(f, cid) ? '약 ' + approx(v) : '?');
  const cityOwner = cid => G ? G.cities[cid].f : -1;
  const factionColor = f => G.factions[f].color;
  const fname = f => f < 0 ? '무소속' : O(G.factions[f].ruler).n + '군';
  const offsIn = (cid, st = 'serve') => G.offs.filter(o => o.city === cid && o.st === st);
  const serving = cid => offsIn(cid).filter(o => o.f === C(cid).f);
  const facCities = f => G.cities.filter(c => c.f === f);
  const facOffs = f => G.offs.filter(o => o.f === f && o.st === 'serve');
  const citySol = cid => serving(cid).reduce((s, o) => s + o.sol, 0);
  const facSol = f => facOffs(f).reduce((s, o) => s + o.sol, 0);
  const maxSol = o => clamp(({ r: 20000, g: 15000, s: 10000, m: 8000, c: 5000 }[o.role] || 5000) + (S(o, 'w') - 50) * 60 + RANK_SOL[o.rk || 0], 3000, 34000);
  const rankOk = o => o.st === 'serve' && o.role !== 'r' && (o.rk || 0) < 6 && (o.merit || 0) >= RANK_MERIT[(o.rk || 0) + 1];
  const promote = o => { o.rk = (o.rk || 0) + 1; o.loy = Math.min(100, o.loy + 6); };
  const isAlly = (a, b) => a !== b && a >= 0 && b >= 0 && !!G.ally[Math.min(a, b) + '-' + Math.max(a, b)];
  // 신뢰 이력(51차): 동맹을 스스로 깬 세력을 기록한다. 옛 저장에는 G.breaks가 없어도 된다(없으면 이력 없음)
  const breakAlly = (a, b) => { const was = isAlly(a, b); setAlly(a, b, 0); if (was) { G.grudge = G.grudge || {}; { const gv = G.grudge[b] || (G.grudge[b] = {}), g0 = gv[a]; gv[a] = { t: G.turnCount || 0, until: (G.turnCount || 0) + 36, n: (g0 && g0.until >= (G.turnCount || 0) ? g0.n : 0) + 1 }; addHost(a, b, 10); } /* 54차: 파기당한 쪽의 원한 3년 */ G.breaks = G.breaks || {}; const r = G.breaks[a] || (G.breaks[a] = { n: 0, last: 0, to: [] }); r.n++; r.last = G.turnCount || 0; if (!r.to.includes(b)) r.to.push(b); } return was; };
  const breakRec = f => { const r = G && G.breaks && G.breaks[f]; return r && r.n > 0 ? r : null; };
  const trustAge = f => { const r = breakRec(f); return r ? Math.max(0, (G.turnCount || 0) - r.last) : 9999; };
  // 이력이 있으면 협상이 어려워진다: 10년(120턴)에 걸쳐 사라지는 최대 −20%p(1회 −8%p, 2회 이상 −16~−20%p)
  const trustPen = f => { const r = breakRec(f), a = trustAge(f); return r && a < 120 ? Math.min(.2, .08 * r.n) * (1 - a / 120) : 0; };
  // 원한(54차): G.grudge[당한 세력][깬 세력] = { t, until, n }. 옛 저장에는 없어도 된다(없으면 원한 없음). 36개월 동안 남고 시간이 갈수록 옅어진다
  const grudge = (v, b) => { const r = G && G.grudge && G.grudge[v] && G.grudge[v][b]; return r && r.until >= (G.turnCount || 0) ? r : null; };
  const grudgeLeft = (v, b) => { const r = grudge(v, b); return r ? Math.max(0, r.until - (G.turnCount || 0)) : 0; };
  const grudgeMul = (v, b) => { const r = grudge(v, b); return r ? 1 + 0.35 * Math.min(1.3, 0.5 + 0.5 * r.n) * (grudgeLeft(v, b) / 36) : 1; }; // 공격 우선순위(비율) 배수: 최대 ×1.35(2회 이상 ×1.45), 36개월에 걸쳐 1로
  const grudgePen = (v, b) => { const r = grudge(v, b); return r ? Math.min(.3, .15 * r.n) * (grudgeLeft(v, b) / 36) : 0; }; // 원한 있는 쪽에 동맹 등을 청할 때 수락률 감점
  // 화해 효과(57차): 화해 사절이 성공하면 G.amends[원한 품은 세력][보낸 세력] = { until, b }. 그동안 그 세력의 동맹·혼인 동맹 수락률에 b(0.04~0.06)를 더한다. 옛 저장에는 없어도 된다
  const amendsRec = (v, b) => { const r = G && G.amends && G.amends[v] && G.amends[v][b]; return r && r.until >= (G.turnCount || 0) ? r : null; };
  const amendsBonus = (v, b) => { const r = amendsRec(v, b); return r ? r.b : 0; };
  const amendsLeft = (v, b) => { const r = amendsRec(v, b); return r ? r.until - (G.turnCount || 0) : 0; };
  const setAmends = (v, b, bonus, months) => { G.amends = G.amends || {}; (G.amends[v] = G.amends[v] || {})[b] = { until: (G.turnCount || 0) + months, b: bonus }; };
  const grudgeText = (v, b) => { const l = grudgeLeft(v, b); return l ? '원한 (' + Math.ceil(l / 12 * 10) / 10 + '년 남음)' : ''; };
  // 동맹 파기 이력 표시용(52차): 없으면 ''. 예) 「동맹 파기 2회 (최근 3년 전)」
  const trustText = f => { const r = breakRec(f); if (!r) return ''; const y = Math.floor(trustAge(f) / 12); return '동맹 파기 ' + r.n + '회 (' + (y < 1 ? '최근 1년 안' : '최근 ' + y + '년 전') + ')'; };
  const setAlly = (a, b, v) => { const k = Math.min(a, b) + '-' + Math.max(a, b); if (v) G.ally[k] = v; else delete G.ally[k]; };
  const hostile = (a, b) => G.rel[a][b];
  const addHost = (a, b, d) => { G.rel[a][b] = clamp(G.rel[a][b] + d, 0, 100); G.rel[b][a] = G.rel[a][b]; };
  const alive = f => f >= 0 && !!G.factions[f] && G.factions[f].alive;
  function newGame(scenId, humanRulerIds, opts = {}) {
    const sc = SCENARIOS.find(s => s.id === scenId);
    G = { v: 2, scen: scenId, year: sc.y, month: 0, factions: [], cities: [], offs: [], rel: [], ally: {}, joint: [], items: [], queue: null, qpos: 0, flags: {}, visits: {}, log: [], over: false, diff: opts.diff ?? 1, turnCount: 0, spies: {}, emperor: sc.y < 220 ? (sc.y < 196 ? (sc.y < 191 ? 10 : 12) : CITIES.findIndex(c => c.n === '허창')) : -1, emperorTitle: {}, fame: {} };
    sc.rulers.forEach((rid, i) => G.factions.push({ id: i, ruler: rid, color: FACTION_COLORS[i % FACTION_COLORS.length], human: humanRulerIds.includes(rid), alive: true }));
    const fOf = rid => G.factions.findIndex(f => f.ruler === rid);
    for (const ci of CITIES) {
      const d = sc.cities.find(x => x.c === ci.id);
      const R = mulberry(ci.id * 97 + scenId);
      const own = d.o >= 0 ? fOf(d.o) : -1;
      const k = d.p / 1000;
      G.cities.push({ id: ci.id, f: own, gov: -1, strat: -1, gold: d.gold, rice: d.rice, pop: d.p, loy: d.loy, land: Math.round(clamp(k * (0.5 + R() * 0.5) + (own >= 0 ? 60 : 0), 40, 900)), comm: Math.round(clamp(k * (0.4 + R() * 0.5) + (own >= 0 ? 50 : 0), 30, 900)), flood: Math.round(30 + R() * 40), def: Math.round(own >= 0 ? 150 + R() * 250 : 50 + R() * 100), xbow: 0, sxbow: 0, horse: own >= 0 && R() < .5 ? rnd(1, 3) : 0, deleg: false, market: MARKET.includes(ci.n), _gv: d.gv, _st: d.st });
    }
    G.offs = OFFICERS.map(b => ({ id: b.id, n: b.n, i: b.i, w: b.w, c: b.c, l: b.l, v: b.v, b: b.b, d: b.d, giri: b.g, amb: b.a, role: b.r === 'h' || b.r === 'r' ? (b.w > b.i ? 'm' : 'c') : b.r, st: 'none', f: -1, city: -1, loy: 50, sol: 0, tr: 40, arms: 30, done: false, item: -1, by: -1, merit: 0 }));
    for (const [id, cid, rid, role, tr, loy] of sc.offs) {
      const o = G.offs[id]; o.city = cid;
      if (role === 'h') { o.st = 'hidden'; o.f = -1; continue; }
      o.f = fOf(rid); o.st = o.f >= 0 ? 'serve' : 'free'; o.loy = loy; o.sol = tr; o.tr = clamp(40 + (o.l - 50) / 2 + rnd(0, 20), 30, 90); o.arms = clamp(30 + rnd(0, 30), 0, 100);
      if (role === 'r') o.role = 'r'; else if (role !== 'h') o.role = role;
    }
    for (const [id, home] of sc.unborn) { const o = G.offs[id]; o.st = 'unborn'; o.city = home; }
    for (const o of G.offs) if (o.st === 'none') { o.st = 'dead'; }
    // 태수/군사
    for (const c of G.cities) {
      if (c.f >= 0) {
        const ru = F(c.f).ruler; if (O(ru).city === c.id) c.gov = ru;
        else if (c._gv >= 0 && O(c._gv).city === c.id && O(c._gv).f === c.f) c.gov = c._gv;
        else { const s = serving(c.id); c.gov = s.length ? s.sort((a, b) => b.c + b.w - a.c - a.w)[0].id : -1; }
        if (c._st >= 0 && O(c._st).city === c.id && O(c._st).f === c.f) c.strat = c._st;
      }
      delete c._gv; delete c._st;
    }
    // 무주공산이지만 무장이 있는 경우 정리
    for (const c of G.cities) if (c.f >= 0 && c.gov < 0 && !serving(c.id).length) c.f = -1;
    const nf = G.factions.length; G.rel = Array.from({ length: nf }, () => Array(nf).fill(50));
    // 신군주 (사용자 등록 군주)
    for (const cu of (opts.customs || [])) {
      const id = G.offs.length, fi = G.factions.length;
      G.offs.push({ id, n: cu.n, i: cu.i, w: cu.w, c: cu.c, l: cu.l, v: cu.v, b: sc.y - cu.age, d: sc.y - cu.age + 70, giri: cu.giri ?? 70, amb: cu.amb ?? 85, role: 'r', st: 'serve', f: fi, city: cu.city, loy: 100, sol: 5000, tr: 60, arms: 50, done: false, item: -1, by: -1, merit: 0, face: cu.face, custom: true });
      G.factions.push({ id: fi, ruler: id, color: FACTION_COLORS[fi % FACTION_COLORS.length], human: true, alive: true, custom: true });
      const c = G.cities[cu.city]; c.f = fi; c.gov = id; c.strat = -1; c.gold = Math.max(c.gold, 1500); c.rice = Math.max(c.rice, 12000); c.loy = Math.max(c.loy, 60);
      for (const x of G.offs) if (x.city === cu.city && x.st === 'serve' && x.f !== fi) x.city = (CITIES[cu.city].adj.find(j => G.cities[j].f === x.f) ?? x.city);
      for (const n of (cu.followers || [])) { const fid = G.offs.length; G.offs.push(Object.assign({ id: fid, b: sc.y - 30, d: sc.y + 35, role: n.w > n.i ? 'g' : 's', st: 'serve', f: fi, city: cu.city, loy: 90, sol: 2000, tr: 50, arms: 40, done: false, item: -1, by: -1, merit: 0, custom: true, giri: 75, amb: 40 }, n)); }
    }
    // 남중 이민족 세력: 운남이 비어 있고 맹획이 성인이면 남만 세력을 세우고, 남만 장수들을 합류시킨다
    { const yn = CITIES.findIndex(c => c.n === '운남'), mh = G.offs.find(o => o.n === '맹획');
      let fi = mh && mh.st === 'serve' && mh.role === 'r' ? mh.f : -1;
      if (fi < 0 && yn >= 0 && mh && G.cities[yn].f < 0 && sc.y - mh.b >= 18 && mh.st !== 'dead' && opts.nanman !== false) {
        fi = G.factions.length; G.factions.push({ id: fi, ruler: mh.id, color: FACTION_COLORS[fi % FACTION_COLORS.length], human: false, alive: true });
        Object.assign(mh, { st: 'serve', f: fi, city: yn, role: 'r', loy: 100, sol: 6000, tr: 70, arms: 40 });
        const c = G.cities[yn]; c.f = fi; c.gov = mh.id; c.strat = -1; c.gold = Math.max(c.gold, 1500); c.rice = Math.max(c.rice, 20000); c.loy = Math.max(c.loy, 75); c.def = Math.max(c.def, 300);
      }
      if (fi >= 0) {
        G.factions[fi].tribe = true; const home = mh.city;
        const TR = [['축융', 40, 82, 62, 78, 30, 491], ['올돌골', 18, 88, 38, 82, 25, 487], ['타사대왕', 30, 74, 40, 70, 22, 488], ['목록대왕', 52, 78, 48, 74, 26, 493], ['대래동주', 46, 68, 52, 64, 30, 486], ['동도나', 34, 72, 40, 68, 20, 490], ['금환삼결', 30, 75, 36, 70, 20, 492], ['망아장', 22, 77, 30, 72, 18, 494], ['맹절', 72, 40, 70, 45, 30, 495], ['화만', 50, 76, 72, 70, 30, 500]];
        for (const [n, i, w, cc, l, v, face] of TR) { if (G.offs.some(o => o.n === n)) continue; const id = G.offs.length; G.offs.push({ id, n, i, w, c: cc, l, v, b: sc.y - (n === '화만' ? 18 : 30), d: sc.y + 40, giri: 75, amb: 40, role: w > i ? 'g' : 's', st: 'serve', f: fi, city: home, loy: 95, sol: 3000, tr: 65, arms: 30, done: false, item: -1, by: -1, merit: 0, face, tribe: true }); }
      } }
    { const n2 = G.factions.length; if (G.rel.length !== n2) G.rel = Array.from({ length: n2 }, () => Array(n2).fill(50)); }
    // 보물
    ITEMS.forEach((it, i) => { const ow = it.own && G.offs.find(o => o.n === it.own && (o.st === 'serve' || o.st === 'free')); if (ow) { ow.item = i; G.items.push({ id: i, owner: ow.id, city: -1 }); } else G.items.push({ id: i, owner: -1, city: rnd(0, CITIES.length - 1) }); });
    G.humans = G.factions.filter(f => f.human).map(f => f.id);
    G.factions.forEach(x => { G.fame[x.id] = 0; G.emperorTitle[x.id] = 0; });
    lastHuman = -1;
    return G;
  }
  let qflag = false; // 방어전 자동 처리 중에는 알림창이 저절로 닫힌다
  function stopLoop() { loopToken++; }
  // 한 달 처리 중 예외가 나도 게임 루프가 멈추지 않도록 기록만 남기고 다음으로 넘어간다
  function loopErr(where, e) { console.error('[loop] ' + where, e); (window.__loopErrs = window.__loopErrs || []).push(where + ': ' + String(e && e.stack || e).slice(0, 500)); }
  async function run() {
    const my = ++loopToken;
    Main.showMain();
    while (my === loopToken && !G.over) {
      if (!G.queue) {
        try { await monthStart(); } catch (e) { loopErr('monthStart', e); } if (my !== loopToken || G.over) return;
        G.queue = shuffle(G.cities.filter(c => c.f >= 0).map(c => c.id)); G.qpos = 0;
        if (G.humans.some(h => alive(h))) Save.save('auto', true);
        // 매달 이벤트 루프에 양보: 전 도시 위임 시 화면이 멈추지 않게 하고, 중지 버튼을 보여 준다
        { const hs = G.humans.filter(h => alive(h)); const allDel = hs.length > 0 && G.cities.filter(c => hs.includes(c.f)).every(c => c.deleg); if (Main.delegBar) Main.delegBar(allDel); await new Promise(r => setTimeout(r, allDel ? 450 : 0)); if (my !== loopToken || G.over) return; }
      }
      while (G.qpos < G.queue.length) {
        if (my !== loopToken) return;
        const cid = G.queue[G.qpos]; const c = C(cid);
        if (c.f >= 0 && alive(c.f)) {
          G.cur = cid;
          try { if (F(c.f).human && !c.deleg) await playerTurn(cid, my); else { await AI.cityTurn(cid); } } catch (e) { loopErr('cityTurn ' + CITIES[cid].n, e); }
          if (my !== loopToken) return;
          if (checkEnd()) return;
        }
        G.qpos++;
      }
      G.queue = null;
    }
  }
  // 플레이어 도시 턴
  async function playerTurn(cid, my) {
    const c = C(cid);
    if (G.humans.length > 1 && lastHuman !== c.f) { lastHuman = c.f; Main.refresh(cid); await UI.msg(fname(c.f) + '의 차례입니다.\n(' + O(F(c.f).ruler).n + ' 님, 기기를 받아 주십시오)', { o: O(F(c.f).ruler), center: true }); }
    lastHuman = c.f;
    if (G.skip && G.skip[c.f] === G.turnCount) return; // 이번 달 직할 도시 일괄 종료 중: 화면 갱신·음악 없이 바로 다음으로
    Main.refresh(cid); MapView.centerOn(G.reportFocus != null && G.cities[G.reportFocus] ? G.reportFocus : cid); if (G.reportFocus != null) { MapView.select(G.reportFocus); MapView.setMarks([{ c: G.reportFocus, t: '⚠', blink: true }]); MapView.invalidate(); delete G.reportFocus; } else MapView.setMarks([]); Audio8.play(Main.settings.season === false ? 'map' : ({ 봄: 'spring', 여름: 'summer', 가을: 'autumn', 겨울: 'winter' })[SEASON(G.month)] || 'map');
    await new Promise(res => { Main.setTurnResolver(res); });
  }
  function checkEnd() {
    // 도시를 하나도 갖지 못한 세력(마지막 도시가 비어 버린 경우 등)은 멸망으로 처리한다 — 그대로 두면 플레이어가 영영 차례를 받지 못하는 유령 세력이 된다
    for (const fx of G.factions) if (fx.alive && !G.cities.some(c => c.f === fx.id)) destroyFaction(fx.id);
    const liveF = G.factions.filter(f => f.alive);
    const owners = new Set(G.cities.filter(c => c.f >= 0).map(c => c.f));
    if (owners.size === 1 && (G.cities.every(c => c.f >= 0) || (liveF.length === 1 && !F([...owners][0]).human))) { // 컴퓨터 단독 생존이면 빈 도시가 남아도 통일로 본다
      const w = [...owners][0]; G.over = true;
      if (F(w).human) Main.ending(w); else Main.gameOver('천하는 ' + fname(w) + '에 의해 통일되었습니다.');
      return true;
    }
    if (G.humans.length && !G.humans.some(h => alive(h))) { G.over = true; Main.defeat(lastHuman >= 0 ? lastHuman : G.humans[0]); return true; }
    return false;
  }
  // ===== 월간 처리 =====
  async function monthStart() {
    G.month++; if (G.month > 12) { G.month = 1; G.year++; }
    G.turnCount++;
    for (const o of G.offs) { o.done = false; if (o.tr % 1) o.tr = Math.round(o.tr); if (o.loy % 1) o.loy = Math.round(o.loy); }
    const reports = [];
    const humanCities = new Set(G.cities.filter(c => c.f >= 0 && F(c.f).human).map(c => c.id));
    { const M = G.mkt = G.mkt || { rice: 1, horse: 1, xbow: 1, sxbow: 1 }; G.mktP = { ...M }; for (const k in M) M[k] = Math.round(clamp(M[k] + (1 - M[k]) * .15 + (Math.random() - .5) * .16, .65, 1.5) * 100) / 100; if (chance(.03)) { const ks = Object.keys(M), k = ks[Math.floor(Math.random() * ks.length)]; M[k] = Math.round(clamp(M[k] * (chance(.5) ? 1.3 : .75), .65, 1.5) * 100) / 100; } { const N = G.mktN = G.mktN || { y: G.year, n: 0, last: {} }; if (N.y !== G.year) { N.y = G.year; N.n = 0; } const nm = { rice: '쌀', horse: '군마', xbow: '노', sxbow: '강노' }; if (G.humans.length) for (const k in M) { const hi = M[k] >= 1.3 && G.mktP[k] < 1.3, lo = M[k] <= .76 && G.mktP[k] > .76; if ((hi || lo) && N.n < 3 && G.turnCount - (N.last[k] ?? -99) >= 6) { N.n++; N.last[k] = G.turnCount; const t = '상인 소식: ' + nm[k] + ' 시세가 ' + (hi ? '폭등' : '폭락') + '했습니다 (평소의 ' + Math.round(M[k] * 100) + '%) — ' + (hi ? (k === 'rice' ? '쌀을 팔 때입니다' : '구입은 미루십시오') : (k === 'rice' ? '쌀을 사 둘 때입니다' : '장비를 살 때입니다')); reports.push(t); (G.hist = G.hist || []).push({ y: G.year, m: G.month, t: t.slice(0, 64) }); UI.toast(t); Audio8.sfx(hi ? 'mktUp' : 'mktDown'); } } } } // 상인 시세 변동 (월마다 평균으로 돌아오며 흔들리고 가끔 급등락)
    // 탄생/등장
    if (G.month === 1) {
      for (const o of G.offs) if (o.st === 'unborn' && age(o) >= 16 + (o.id % 4)) { o.st = chance(.5) ? 'hidden' : 'free'; o.f = -1; o.loy = 0; if (G.turnCount > 1 && humanCities.has(o.city) && o.st === 'free') reports.push(o.n + josa(o.n, '이/가').slice(o.n.length) + ' ' + CITIES[o.city].n + '에 나타났다고 합니다.'); }
    }
    // 무명 인재 등장: 후반에 장수가 줄어 도시가 비어 가는 것을 막는다 (해마다 1월, 활동 장수가 도시 수의 3배 미만일 때)
    if (G.month === 1) {
      const act = G.offs.filter(o => ['serve', 'free', 'captive'].includes(o.st)).length, need = Math.round(G.cities.length * (G.year >= 225 ? 4.5 : 3.5)); // 후반엔 인재가 바닥나 군대를 못 꾸리므로 새 인재가 더 많이 나타난다
      if (act < need) {
        const SU = ['조', '유', '손', '장', '왕', '이', '진', '한', '황', '마', '하', '위', '서', '양', '주', '노', '방', '곽', '순', '등', '여', '원', '공', '허', '문', '안', '정', '오', '육', '전', '종', '염'], N1 = ['자', '문', '중', '백', '원', '공', '덕', '현', '숙', '계', '맹', '운', '도', '경', '태', '승', '영', '준', '헌', '무'], N2 = ['룡', '명', '안', '상', '평', '화', '성', '재', '청', '회', '휘', '종', '강', '렬', '달', '의', '충', '빈', '규', '봉'];
        const k = Math.min(G.year >= 225 ? 14 : 10, Math.ceil((need - act) / (G.year >= 225 ? 3 : 4)));
        for (let q = 0; q < k; q++) {
          let n = ''; for (let tries = 0; tries < 20; tries++) { n = pick(SU) + (chance(.5) ? pick(N1.concat(N2)) : pick(N1) + pick(N2)); if (!G.offs.some(o => o.n === n)) break; }
          const s = () => rnd(38, 78), w = s(), i = s();
          const id = G.offs.length; const owned = G.cities.filter(c => c.f >= 0); const city = owned.length && chance(.75) ? pick(owned).id : rnd(0, G.cities.length - 1);
          G.offs.push({ id, n, i, w, c: s(), l: s(), v: s(), b: G.year - rnd(18, 26), d: G.year + rnd(30, 45), giri: rnd(40, 90), amb: rnd(30, 80), role: w > i ? 'g' : 's', st: 'free', f: -1, city, loy: 0, sol: 0, tr: 40, arms: 30, done: false, item: -1, by: -1, merit: 0, face: rnd(454, 485), gen: true });
          if (humanCities.has(city)) reports.push(n + '(무명 인재)이(가) ' + CITIES[city].n + '에 나타났습니다');
        }
      }
    }
    try { AI.prisonerTick(); } catch (e) { console.error(e); }
    // 52차: 두 세력(3세력 이하)만 남은 대치가 오래가면 약한 쪽의 귀순 확률을 앞당겨 높였다(6년째부터 시작, 7년째부터 도시·병력이 앞선 쪽으로). 40년 안에 결판나지 않던 교착(하후패 대 강유) 대책
    // 후반 귀순: 25년이 지나면 정월마다, 천하의 패자(컴퓨터)에게 크게 밀리는 컴퓨터 세력이 스스로 귀순할 수 있다(해가 갈수록 확률 증가)
    if (G.month === 1 && G.turnCount > 300) {
      const al = G.factions.filter(x => x.alive); const top = al.slice().sort((a, b) => facCities(b.id).length - facCities(a.id).length)[0];
      if (top && !top.human) for (const fx of al) {
        if (fx === top || fx.human) continue; const nT = facCities(top.id).length, nF = facCities(fx.id).length;
        if ((G.duoSince != null && G.turnCount - G.duoSince > (G.dbgFinalAge ?? 84) && nF < nT && chance(Math.min(0.6, (G.dbgFinalP ?? 0.2) + (G.turnCount - G.duoSince - (G.dbgFinalAge ?? 84)) / (G.dbgFinalR ?? 110)))) || ((nF * 2.5 <= nT && nF <= 10) ? chance(Math.min(0.6, 0.12 + (G.turnCount - 300) / 400)) : (G.duoSince != null && G.turnCount - G.duoSince > (G.dbgDuoAge ?? 72) && nF * 1.8 <= nT && facSol(top.id) > facSol(fx.id) * 1.3 && chance(G.dbgDuoP ?? .3)))) { const rn = O(fx.ruler).n; Cmd.absorb(fx.id, top.id); if (G.humans.length) reports.push(rn + josa(rn, '이/가').slice(rn.length) + ' ' + fname(top.id) + '에 귀순했습니다'); }
      }
    }
    // 대국의 과팽창: 천하의 35% 이상을 가진 컴퓨터 세력은 변방 태수가 독립하기 쉽다(시나리오 시작 15년 동안)
    if (G.turnCount < 180) for (const fx of G.factions) {
      if (!fx.alive || fx.human || facCities(fx.id).length / G.cities.length < 0.35 || !chance(0.05 + (facCities(fx.id).length / G.cities.length - 0.35) * 0.5)) continue;
      const ru = O(fx.ruler);
      const cand = facCities(fx.id).filter(c => c.id !== ru.city && c.gov >= 0).map(c => O(c.gov)).filter(o => o && o.st === 'serve' && o.role !== 'r' && !kinOf(o, ru) && o.loy < 90 && serving(o.city).length >= 2);
      if (!cand.length) continue;
      const g = cand.sort((a, b) => (a.loy - (a.amb || 50) / 2) - (b.loy - (b.amb || 50) / 2))[0];
      await rebel(g);
      for (const x of facOffs(fx.id)) if (!kin(x) && x.role !== 'r') x.loy = Math.max(0, x.loy - rnd(0, 3));
    }
    // 컴퓨터 세력의 빈 도시 접수: 이웃 도시에 장수가 3명 이상이면 한 명을 보내 태수로 삼는다
    for (const ec of G.cities) {
      if (ec.f >= 0 || !chance(.35)) continue;
      const src = CITIES[ec.id].adj.map(j => C(j)).filter(c => c.f >= 0 && !F(c.f).human && serving(c.id).length >= (G.turnCount > 240 ? 2 : 3)).sort((a, b) => serving(b.id).length - serving(a.id).length)[0];
      if (!src) continue;
      const o = serving(src.id).filter(x => x.role !== 'r' && x.id !== src.gov).sort((a, b) => a.sol - b.sol)[0]; if (!o) continue;
      ec.f = src.f; o.city = ec.id; ec.gov = o.id; const g = Math.floor(src.gold * .15), r = Math.floor(src.rice * .15); src.gold -= g; src.rice -= r; ec.gold += g; ec.rice += r;
    }
    // 재야 장수의 유랑: 빈 도시에 있는 재야 장수는 이웃의 주인 있는 도시로 옮겨 간다 (등용 기회)
    for (const o of G.offs) if (o.st === 'free' && o.city >= 0 && C(o.city).f < 0 && chance(.3)) { const nb = CITIES[o.city].adj.filter(j => C(j).f >= 0); if (nb.length) o.city = pick(nb); }
    // 수입/지출
    let riot = null;
    for (const c of G.cities) {
      if (c.f < 0) { c.pop = Math.round(c.pop * (1 + 0.0008)); continue; }
      const offs = serving(c.id), sol = offs.reduce((s, o) => s + o.sol, 0);
      const inc = Math.round(c.comm * (c.pop / 100000) * (0.3 + c.loy / 100) * 0.45 + 15);
      { const tx = c.tax ?? 1; c.gold += Math.round(inc * [0.7, 1, 1.3][tx]); if (tx === 0 && c.loy < 85 && chance(.5)) c.loy++; else if (tx === 2 && c.loy > 10 && chance(.6)) c.loy--; }
      if (!F(c.f).human && G.diff > 1) c.gold += Math.round(inc * (G.diff - 1) * 0.25);
      if (F(c.f).human && G.diff < 1) c.gold += Math.round(inc * (1 - G.diff) * 0.4);
      const sal = offs.reduce((s, o) => s + (o.role === 'r' ? 0 : o.role === 'g' || o.role === 's' ? 8 : 5), 0);
      c.gold -= sal; if (c.gold < 0) { c.gold = 0; for (const o of offs) if (o.role !== 'r') o.loy = Math.max(0, o.loy - 2); }
      c.rice -= Math.ceil(sol / 50);
      if (c.rice < 0) { c.rice = 0; for (const o of offs) { o.sol = Math.floor(o.sol * 0.88); } c.loy = Math.max(0, c.loy - 3); if (humanCities.has(c.id)) reports.push(CITIES[c.id].n + ': 군량이 바닥나 병사들이 도망치고 있습니다!'); }
      if (G.month === 9) { const h = Math.round(c.land * (c.pop / 10000) * (0.4 + c.loy / 100) * 2.6 * (0.8 + c.flood / 250)); c.rice += h; if (humanCities.has(c.id)) reports.push(CITIES[c.id].n + ': 가을 수확 — 군량 +' + h.toLocaleString() + ' (보유 ' + c.rice.toLocaleString() + ')'); }
      c.pop = Math.round(clamp(c.pop * (1 + (c.loy - 35) / 30000 + c.flood / 60000), 10000, 2000000));
      if (c.loy < 15 && chance(.25)) { for (const o of offs) o.sol = Math.floor(o.sol * .85); c.gold = Math.floor(c.gold * .8); c.def = Math.max(0, c.def - rnd(10, 40)); if (humanCities.has(c.id)) { riot = { img: 'rebellion', t: CITIES[c.id].n + '에서 성난 백성들이 폭동을 일으켰습니다! 병사와 금, 방어가 줄었습니다.\n(민충을 올려 진정시키십시오)' }; } }
      c.loy = Math.round(clamp(c.loy + (c.loy < 50 ? 0 : -(chance(.15) ? 1 : 0)), 0, 100));
    }
    let showEvent = null;
    if (G.month === 9) {
      showEvent = { img: 'harvest', t: '가을 수확의 계절입니다. 각지에서 군량이 거두어졌습니다.' };
      // 풍작/흉작
      if (chance(.35)) { const rc = pick(G.cities.filter(c => c.f >= 0)); if (rc) { const area = [rc.id, ...CITIES[rc.id].adj]; for (const j of area) { const x = C(j); if (x.f >= 0) { x.rice = Math.round(x.rice * 1.25); x.loy = Math.min(100, x.loy + 4); } } if (area.some(j => humanCities.has(j))) showEvent = { img: 'bumper', t: CITIES[rc.id].n + ' 일대에 대풍작! 창고마다 곡식이 넘쳐 나고 백성들이 기뻐합니다.' }; } }
    }
    // 밀정 기간 감소
    for (const k in G.spies) { G.spies[k]--; if (G.spies[k] <= 0) delete G.spies[k]; }
    // 천자 보호: 명성 상승
    if (G.emperor >= 0) { const ef = C(G.emperor).f; if (ef >= 0) G.fame[ef] = (G.fame[ef] || 0) + 1; }
    grudgeYear(); corpsAuto(); corpsSupply(); heirTrain(); snapGrowth();
    if (G.month % 3 === 0) for (const fx of G.factions) if (fx.alive && !fx.human && !heirOk(fx.id) && age(O(fx.ruler)) >= 50 && !['유비', '도겸'].includes(O(fx.ruler).n)) { const h = autoHeir(fx.id); if (h) { fx.heir = h.id; heirGrudge(fx.id, h); } }
    if (G.month % 3 === 0) for (const fx of G.factions) if (fx.alive) { const n = facCities(fx.id).filter(c => c.loy >= 80).length; if (n >= 3) addFame(fx.id, Math.floor(n / 3), '선정(민심이 두터운 도시 ' + n + '곳)'); }
    // 산적 출몰 (민충이 낮은 도시)
    for (const c of G.cities) {
      if (c.f < 0 || c.loy >= 40 || !chance(.02 + (40 - c.loy) / 1500)) continue;
      const g = Math.floor(c.gold * rnd(15, 35) / 100), r = Math.floor(c.rice * rnd(10, 25) / 100); c.gold -= g; c.rice -= r; c.pop = Math.round(c.pop * .98);
      const def = serving(c.id).sort((a, b) => b.sol - a.sol)[0];
      let tx = CITIES[c.id].n + '에 산적이 출몰하여 금 ' + fmt(g) + ', 쌀 ' + fmt(r) + '을 약탈했습니다!';
      if (def && def.sol > 1500 && chance(.6)) { c.gold += Math.floor(g * .7); c.rice += Math.floor(r * .7); def.sol -= rnd(50, 300); def.merit = (def.merit || 0) + 3; tx += '\n' + def.n + '의 부대가 산적을 토벌하여 대부분을 되찾았습니다.'; }
      if (humanCities.has(c.id)) showEvent = { img: 'bandits', t: tx };
    }
    // 재해
    const sea = SEASON(G.month);
    for (const c of G.cities) {
      if (sea === '여름' && chance((100 - c.flood) / 1600)) { c.pop = Math.round(c.pop * .92); c.land = Math.round(c.land * .85); c.rice = Math.round(c.rice * .8); c.loy = Math.max(0, c.loy - 8); if (humanCities.has(c.id)) showEvent = { img: 'flood', t: CITIES[c.id].n + '에 홍수가 일어났습니다! 토지와 백성이 큰 피해를 입었습니다.' }; }
      else if (chance(0.0035)) { c.pop = Math.round(c.pop * .85); c.loy = Math.max(0, c.loy - 6); for (const o of serving(c.id)) o.sol = Math.floor(o.sol * .9); if (humanCities.has(c.id)) showEvent = { img: 'plague', t: CITIES[c.id].n + '에 역병이 돌고 있습니다! 백성과 병사가 쓰러졌습니다.' }; }
      else if ((G.month >= 6 && G.month <= 9) && chance(0.004)) { for (const cc of [c.id, ...CITIES[c.id].adj]) { const x = C(cc); x.rice = Math.round(x.rice * .6); x.loy = Math.max(0, x.loy - 5); } if ([c.id, ...CITIES[c.id].adj].some(x => humanCities.has(x))) showEvent = { img: 'locust', t: CITIES[c.id].n + ' 일대에 메뚜기 떼가 덮쳐 군량을 갉아먹었습니다!' }; }
    }
    // 후반 변주 이벤트: 가뭄 / 도시 화재 / 축제 / 보물 발굴 / 이민족 약탈 / 농민 봉기
    const late = G.year >= 210 ? 1.5 : 1;
    for (const c of G.cities) {
      if (c.f < 0) continue;
      const nm = CITIES[c.id].n, mine = humanCities.has(c.id), sv = serving(c.id);
      const border = CITIES[c.id].adj.some(j => { const x = C(j); return x.f >= 0 && x.f !== c.f && F(x.f).tribe; });
      if (G.month >= 6 && G.month <= 9 && chance((100 - c.flood) / 5000 * late)) { c.rice = Math.round(c.rice * .7); c.pop = Math.round(c.pop * .97); c.loy = Math.max(0, c.loy - 4); if (mine) showEvent = { img: 'drought', t: nm + '에 극심한 가뭄이 들었습니다! 논밭이 갈라지고 곡식이 말라 군량 비축이 줄었습니다.' }; }
      else if (chance(.0025 * late)) { const g = Math.floor(c.gold * .15); c.gold -= g; c.pop = Math.round(c.pop * .97); c.loy = Math.max(0, c.loy - 3); c.def = Math.max(0, c.def - rnd(5, 20)); if (mine) showEvent = { img: 'cityfire', t: nm + '에 큰불이 나 민가와 창고가 탔습니다! (금 -' + fmt(g) + ', 성 방어 하락)' }; }
      else if ((G.month === 1 || G.month === 8 || G.month === 10) && c.loy >= 50 && c.gold >= 3000 && chance(.01)) { c.gold -= 500; c.loy = Math.min(100, c.loy + 8); c.pop = Math.round(c.pop * 1.01); if (mine) showEvent = { img: 'festival', t: nm + '에서 성대한 축제가 열렸습니다! 백성들의 마음이 한결 가벼워졌습니다. (금 -500, 민충 +8)' }; }
      else if (chance(.0015)) { const g = rnd(1500, 4000); c.gold += g; if (mine) showEvent = { img: 'treasure', t: nm + ' 근교의 농부가 땅에서 옛 보물을 캐냈습니다! 관아에 바쳐 금 ' + fmt(g) + '을 얻었습니다.' }; }
      else if ((border && chance(.012)) || (!border && CITIES[c.id].lat >= 35.5 && (G.month >= 11 || G.month <= 2) && chance(.004 * late))) {
        const strong = sv.some(o => o.sol > 2500); const k = strong ? .5 : 1;
        const g = Math.floor(c.gold * .12 * k), r = Math.floor(c.rice * .15 * k); c.gold -= g; c.rice -= r; c.pop = Math.round(c.pop * (strong ? .99 : .97)); c.loy = Math.max(0, c.loy - (strong ? 1 : 4));
        if (!strong) for (const o of sv) o.sol = Math.floor(o.sol * .94); else { const d = sv.sort((a, b) => b.sol - a.sol)[0]; d.merit = (d.merit || 0) + 3; }
        if (mine) showEvent = { img: border ? 'nanman' : 'raid', t: nm + (border ? ' 국경을 넘어 남만 부족병이 약탈하러 들이닥쳤습니다!' : ' 변경에 북방 기마족이 약탈하러 들이닥쳤습니다!') + '\n' + (strong ? '수비군이 맞서 싸워 피해를 크게 줄였습니다.' : '방비가 허술해 금 ' + fmt(g) + ', 쌀 ' + fmt(r) + '을 빼앗겼습니다.') }; }
      else if (G.year >= 200 && c.loy < 35 && chance(.012 + (35 - c.loy) / 2500)) { for (const o of sv) o.sol = Math.floor(o.sol * .9); c.pop = Math.round(c.pop * .94); c.gold = Math.floor(c.gold * .88); c.def = Math.max(0, c.def - rnd(10, 30)); c.loy = Math.min(100, c.loy + 6); if (mine) showEvent = { img: 'rebellion', t: nm + '에서 굶주린 농민들이 봉기했습니다! 병사들이 진압했으나 피해가 컸습니다.' }; }
    }
    // 무장의 신상 이벤트: 병환·쾌유·혼인·출산 (플레이어 세력은 달마다 최대 2건, 해마다 최대 5건만 그림과 함께 알림)
    {
      let shown = 0; const isH = o => o.f >= 0 && F(o.f) && F(o.f).human; const note = async (o, img, t) => { if (G.flags.peY !== G.year) { G.flags.peY = G.year; G.flags.peN = 0; } if (isH(o) && shown < 2 && G.flags.peN < 5) { shown++; G.flags.peN++; Audio8.play('event'); await UI.msg(t, { img, o }); } };
      const STK = ['i', 'w', 'c', 'l', 'v'];
      for (const o of G.offs) {
        if (o.st !== 'serve') continue;
        const a = age(o), nm = o.n + josa(o.n, '이/가').slice(o.n.length);
        if (o.st === 'serve' && tac(o).length < 3) { if (o.mentor >= 0 && O(o.mentor) && O(o.mentor).st === 'serve' && O(o.mentor).city === o.city) { const tk = tac(O(o.mentor)).filter(k => canTac(o, k)); if (tk.length && chance(.04)) learnTac(o, tk[0]); } else if (!o.ill && chance(.003)) { const cand = Object.keys(TAC_REQ).filter(k => canTac(o, k)); if (cand.length) learnTac(o, cand[Math.floor(Math.random() * cand.length)]); } }
        if (!o.ill && sk(o).length < 3 && chance(.004)) { const cand = Object.keys(SK_REQ).filter(k => canLearn(o, k)); if (cand.length) { const k = cand[Math.floor(Math.random() * cand.length)]; learn(o, k); await note(o, 'ev_skill', nm + ' 오랜 수련 끝에 「' + k + '」 특기를 깨우쳤습니다!\n(' + SKILL_D[k] + ')'); } }
        { const mt = mentorTac(o); if (mt && isH(o)) await note(o, 'ev_skill', mt); }
        if (o.mentor >= 0) { // 스승-제자: 같은 도시에서 가르침을 받으면 스승이 앞선 능력치가 가끔 오른다 (플레이어 세력만)
          const tch = O(o.mentor);
          if (!tch || tch.st === 'dead' || tch.f !== o.f) o.mentor = -1;
          else if (isH(o) && tch.st === 'serve' && tch.city === o.city && !o.ill && !tch.ill && a < 50 && chance(.06 + S(tch, 'c') / 1500)) {
            const ks = ['w', 'i', 'l', 'c'].filter(k => tch[k] - o[k] >= 8 && o[k] < 100);
            if (ks.length) { const k = ks[Math.floor(Math.random() * ks.length)]; o[k]++; await note(o, 'ev_skill', nm + ' ' + tch.n + '의 가르침으로 ' + ({ w: '무력', i: '지력', l: '육전', c: '매력' })[k] + '이(가) 1 올랐습니다! (' + o[k] + ')'); }
          }
        }
        if (o.ill) { // 병중: 회복 또는 악화
          o.ill--; const heal = o.ill <= 0 || chance(.06) || (o.city >= 0 && serving(o.city).some(x => x.id !== o.id && hasSk(x, '치료')) && chance(.3));
          if (heal) { o.ill = 0; if (o._bk) { for (const k of STK) o[k] = Math.max(o[k], o._bk[k]); o._bk = null; } await note(o, 'ev_heal', nm + ' 명의의 약을 먹고 병석에서 일어났습니다.\n(능력치가 원래대로 돌아왔습니다)'); }
          continue;
        }
        if (G.turnCount > 6 && a >= 38 && chance(.0018 + Math.max(0, a - 50) * .0004 + (o.role === 'r' ? .0006 : 0))) {
          o.ill = rnd(3, 6); o._bk = { i: o.i, w: o.w, c: o.c, l: o.l, v: o.v }; for (const k of STK) o[k] = Math.max(10, Math.round(o[k] * .8));
          await note(o, 'ev_ill', nm + ' 열병에 걸려 자리에 눕고 말았습니다...\n(' + o.ill + '개월 동안 능력치가 20% 떨어지고, 나이가 많으면 목숨이 위태롭습니다)');
          continue;
        }
        if (isH(o) && o.i >= 80 && o.role !== 'r' && o.city >= 0 && chance(.0035)) { // 천거: 지략가가 근처의 숨은 인재를 추천
          const near = [o.city, ...CITIES[o.city].adj]; const cand = G.offs.filter(t => (t.st === 'hidden' || t.st === 'free') && t.f < 0 && near.includes(t.city) && age(t) >= 16 && Math.max(t.i, t.w, t.c) >= 65);
          if (cand.length) { const t = cand[Math.floor(Math.random() * cand.length)]; t.st = 'free'; await note(o, 'ev_recommend', nm + ' ' + CITIES[t.city].n + '의 은사 ' + t.n + josa(t.n, '을/를').slice(t.n.length) + ' 천거했습니다.\n(무력 ' + t.w + ' 지력 ' + t.i + ' 매력 ' + t.c + ' — 탐색·등용으로 맞이하십시오)'); }
        }
        if (isH(o) && o.role !== 'r' && a >= 66 && Math.max(o.i, o.w, o.c) < 92 && o.city >= 0 && chance(.008) && F(o.f) && serving(o.city).length >= 2) { // 은퇴: 고령 무장이 관직에서 물러나 낙향
          const hf = o.f; await note(o, 'ev_retire', nm + ' 나이가 들어 관직에서 물러나 고향으로 돌아갑니다.\n(평생의 공로에 감사하며 보내 줍니다)'); Cmd.leave ? Cmd.leave(o) : leave(o); o.st = 'free'; o.f = -1; o.loy = 50; continue;
        }
        const ru = F(o.f) && O(F(o.f).ruler);
        if (!o.sp && a >= 18 && a <= 38 && o.role !== 'r' && chance(.005)) {
          o.sp = 1; if (!kinOf(o, ru)) o.loy = Math.min(100, o.loy + 12);
          await note(o, 'ev_wedding', nm + ' ' + (ru && ru !== o ? ru.n + '의 중매로 ' : '') + '혼인했습니다.\n(충성 +12)');
        } else if (o.sp && (o.kids || 0) < 4 && a >= 22 && a <= 46 && chance(.007)) {
          o.kids = (o.kids || 0) + 1; if (!kinOf(o, ru)) o.loy = Math.min(100, o.loy + 5); if (o.city >= 0 && C(o.city).f === o.f) C(o.city).loy = Math.min(100, C(o.city).loy + 1);
          await note(o, 'ev_baby', nm + ' 아들딸을 얻었습니다! (' + o.kids + '번째 자식)\n(충성 +5, 가문의 기쁨에 도시 민심도 올랐습니다)');
        }
      }
    }
    // 사망
    for (const o of G.offs) {
      if (o.st !== 'serve' && o.st !== 'free' && o.st !== 'hidden' && o.st !== 'captive') continue;
      const a = age(o); let p = 0;
      if (G.year >= o.d) p = 0.12 + (G.year - o.d) * 0.05; else if (a > 62) p = 0.004;
      if (o.ill) p += a > 60 ? .035 : a > 45 ? .01 : .003;
      if (chance(p)) { await killOfficer(o, '병사', humanCities.has(o.city) || (o.f >= 0 && F(o.f).human)); if (G.over) return; }
    }
    // 충성 변화 / 배신
    for (const o of G.offs) {
      if (o.st !== 'serve' || o.role === 'r') continue;
      const ru = O(F(o.f).ruler);
      if (kinOf(o, ru)) { o.loy = 100; continue; } // 혈족·의형제: 충성 고정
      if (chance(.15)) { const d = aff(o, ru); if (d > 50) o.loy = Math.max(0, o.loy - 1); else if (d < 15) o.loy = Math.min(100, o.loy + 1); }
      if (chance(.15)) o.loy = clamp(o.loy + (S(ru, 'c') > 80 ? 1 : S(ru, 'c') < 50 ? -1 : 0) - (o.amb > 80 ? 1 : 0), 0, 100);
      if (o.f >= 0 && F(o.f).grudged && F(o.f).grudged.includes(o.id) && heirOk(o.f) && o.id !== F(o.f).heir && o.loy < 45 && chance(.02 + (45 - o.loy) / 1200)) { const hf0 = o.f, rp = heirDefect(o); G.flags.heirDef = (G.flags.heirDef || 0) + 1; if (F(hf0).human) reports.push(rp); continue; }
      if (o.loy < 35 && o.amb > 60 && chance((40 - o.loy) / 400 + (100 - o.giri) / 2000)) {
        const c = C(o.city);
        if (c.gov === o.id && facCities(o.f).length > 1 && o.amb > 75 && chance(.4)) { await rebel(o); }
        else { const hf = o.f; leave(o); if (F(hf).human) reports.push(o.n + josa(o.n, '이/가').slice(o.n.length) + ' 불만을 품고 출분했습니다.'); }
      }
    }
    // 외교 감쇠
    for (let a = 0; a < G.factions.length; a++) for (let b = a + 1; b < G.factions.length; b++) { if (G.rel[a][b] > 50) addHost(a, b, -0.5); else if (G.rel[a][b] < 50) addHost(a, b, 0.3); }
    for (const k in G.ally) { if (typeof G.ally[k] === 'number') { G.ally[k]--; if (G.ally[k] <= 0) delete G.ally[k]; } }
    // 역사 이벤트
    await History.check(humanCities);
    Main.refresh(G.cur ?? -1); MapView.invalidate();
    if (G.humans.some(h => alive(h))) {
      if (G.month === 1) { Audio8.sfx('gong'); await UI.msg(G.year + '년 새해가 밝았습니다.' + (G.emperor >= 0 ? '\n천자는 ' + CITIES[G.emperor].n + '에 계십니다.' : ''), { auto: 2200, img: 'newyear' }); }
      if (G.month === 1 && G.turnCount > 1) { // 연말 결산: 지난해 1월과 비교한 증감
        G.ysnap = G.ysnap || {};
        for (const h of G.humans.filter(x => alive(x))) {
          const cs = facCities(h), now = { c: cs.length, o: facOffs(h).length, sol: facSol(h), gold: cs.reduce((a, c) => a + c.gold, 0), rice: cs.reduce((a, c) => a + c.rice, 0), pop: cs.reduce((a, c) => a + c.pop, 0) }, was = G.ysnap[h];
          G.ysnap[h] = now;
          if (!was) continue;
          const L = [['도시', 'c', ''], ['무장', 'o', '명'], ['병력', 'sol', ''], ['금', 'gold', ''], ['쌀', 'rice', ''], ['인구', 'pop', '']];
          const rows = L.map(([n, k]) => { const d = now[k] - was[k]; return { n, a: fmt(now[k]), b: fmt(was[k]), d: (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '- ') + (d ? fmt(Math.abs(d)) : '') }; });
          await UI.table('연말 결산 — ' + (G.year - 1) + '년의 성과 (' + fname(h) + ')', [{ k: 'n', label: '항목' }, { k: 'a', label: '올해' }, { k: 'b', label: '지난해' }, { k: 'd', label: '증감' }], rows, { banner: 'ranking', view: () => { }, okLabel: '닫기' });
        }
      }
      { const FL = { 3: ['봄이 왔습니다. 파종의 계절 — 개간과 치수에 힘쓸 때입니다.', '봄바람에 새싹이 돋습니다. 백성들이 논밭으로 나섭니다.'], 6: ['여름이 시작됩니다. 장마와 홍수에 대비하십시오.', '무더위가 시작되었습니다. 병사들의 훈련을 쉬게 하는 장수도 있습니다.'], 12: ['한 해의 끝, 눈이 내립니다. 군량 비축을 확인하십시오.', '매서운 겨울입니다. 변경의 방비를 단단히 하십시오.'] }[G.month]; if (FL && G.turnCount > 1) UI.toast(pick(FL)); }
      if (riot) { Audio8.play('event'); await UI.msg(riot.t, { img: riot.img }); }
      if (showEvent) { Audio8.play('event'); await UI.msg(showEvent.t, { img: showEvent.img }); }
      // 자동으로 닫힌 알림(점령·병·출분 등)을 보고에 합치고, 급한 일(도시 상실·침공·군주 병사·반란)을 맨 앞으로
      { const URG = /점령|함락|쳐들어|침공|반란|민란|봉기|열병|위독|병으로|사망|세상을 떠|붕어|전사|출분|귀순|역병|군량이 바닥|군량 부족|퇴각/, ql = (G.qlog || []).filter(t => !reports.includes(t)); G.qlog = [];
        const all = [...ql, ...reports.map(fixJosa)].map((t, i) => ({ t, u: URG.test(t) ? 1 : 0, i })).sort((a, b) => b.u - a.u || a.i - b.i); reports.length = 0; for (const x of all) reports.push((x.u ? '⚠ ' : '') + x.t); }
      G.lastReport = reports.length ? { y: G.year, m: G.month, list: reports.map(fixJosa) } : G.lastReport;
      const bulk = G.skip && Object.values(G.skip).some(v => v === G.turnCount - 1); // 어제 '이달 종료'를 눌렀다면 보고를 한 줄로 줄인다
      if (reports.length && bulk) { const f0 = fixJosa(reports[0]); UI.toast('월간 보고 ' + reports.length + '건 — ' + (f0.length > 34 ? f0.slice(0, 34) + '…' : f0) + (reports.length > 1 ? ' 외 ' + (reports.length - 1) + '건' : '') + ' (정보 → 월간 보고에서 전체 보기)'); }
      else if (reports.length === 1) await UI.msg(reports[0], { auto: 2500 });
      else if (reports.length > 1) await UI.table('월간 보고 — ' + G.year + '년 ' + G.month + '월', [{ k: 'i', label: '#' }, { k: 't', label: '내용' }], reports.map((t, i) => ({ i: i + 1, t: fixJosa(t) })), { view: r => reportGo(r.t, true), okLabel: '확인', cancelLabel: '닫기', text: '항목을 탭하면 그 도시로 지도가 이동합니다' });
      if (!bulk) for (const hf of G.humans) if (Game.alive(hf)) { if (G.heirLostQ && G.heirLostQ[hf]) { Cmd.heirLost(hf, G.heirLostQ[hf]); delete G.heirLostQ[hf]; } else if (!(G.month === 1 && Cmd.lifeWarn(hf))) Cmd.monthlyAdvice(hf); } // 군사의 월례 조언 (일괄 종료 중에는 생략)
    }
  }
  function heirLost(f, o) { // 지정 후계자가 죽거나 떠남: 지정을 비우고, 사람 세력에는 다음 달 재지정 안내(컴퓨터는 3개월마다 다시 지정)
    if (f < 0 || F(f).heir !== o.id) return; F(f).heir = -1; F(f).grudged = []; if (F(f).human) (G.heirLostQ = G.heirLostQ || {})[f] = o.n;
  }
  // 후계 분쟁: 후계자에서 밀려 충성이 낮은 가신이 가끔 이반한다 — 인접한 타 세력에 귀순하거나 하야. 사람·컴퓨터 같은 규칙
  function heirDefect(o) {
    const f = o.f, adj = CITIES[o.city].adj.filter(j => C(j).f >= 0 && C(j).f !== f), to = adj.length && chance(.5) ? pick(adj) : -1, nf = to >= 0 ? C(to).f : -1;
    F(f).grudged = F(f).grudged.filter(i => i !== o.id); leave(o);
    if (to >= 0 && Cmd.join) { Cmd.join(o, nf, to, 60); return o.n + josa(o.n, '이/가').slice(o.n.length) + ' 후계 분쟁으로 ' + fname(nf) + '에 귀순했습니다.'; }
    return o.n + josa(o.n, '이/가').slice(o.n.length) + ' 후계 분쟁에 불만을 품고 하야했습니다.';
  }
  function leave(o) { // 출분
    heirLost(o.f, o); const c = C(o.city); if (c.gov === o.id) c.gov = -1; if (c.strat === o.id) c.strat = -1;
    if (o.item >= 0) { /* 보물은 가지고 감 */ }
    const sol = o.sol; o.sol = 0; o.st = 'free'; o.f = -1; o.loy = 0;
    const adj = CITIES[o.city].adj; if (chance(.5)) o.city = pick(adj);
    fixGov(c.id); return sol;
  }
  async function rebel(o) {
    const c = C(o.city); const old = c.f;
    const nf = G.factions.length;
    G.factions.push({ id: nf, ruler: o.id, color: FACTION_COLORS[nf % FACTION_COLORS.length], human: false, alive: true });
    G.rel.forEach(r => r.push(80)); G.rel.push(Array(nf + 1).fill(80)); G.rel[nf][nf] = 50;
    c.f = nf; o.f = nf; o.role = 'r'; o.loy = 100; c.gov = o.id; c.strat = -1;
    for (const x of offsIn(c.id)) if (x.f === old && x.id !== o.id) { if (x.loy < 70 && chance(.6)) { x.f = nf; x.loy = 60; } else { moveToAdjOwn(x, old); } }
    MapView.invalidate();
    if (F(old).human) await UI.msg(o.n + josa(o.n, '이/가').slice(o.n.length) + ' ' + CITIES[c.id].n + '에서 반란을 일으켜 독립했습니다!', { o });
  }
  function moveToAdjOwn(o, f) { const t = CITIES[o.city].adj.find(j => C(j).f === f) ?? facCities(f).map(c => c.id)[0]; if (t === undefined) { o.st = 'free'; o.f = -1; o.loy = 0; } else { o.city = t; } }
  function fixGov(cid) {
    const c = C(cid); if (c.f < 0) { c.gov = -1; c.strat = -1; return; }
    const s = serving(cid);
    const ru = F(c.f).ruler; if (O(ru).city === cid && O(ru).st === 'serve') { c.gov = ru; }
    else if (c.gov < 0 || !s.find(o => o.id === c.gov)) { c.gov = s.length ? s.slice().sort((a, b) => (b.c + b.w + b.i) - (a.c + a.w + a.i))[0].id : -1; }
    if (c.strat >= 0 && !s.find(o => o.id === c.strat)) c.strat = -1;
    if (c.gov < 0 && !s.length) { c.f = -1; c.deleg = false; MapView.invalidate(); }
  }
  // 의형제가 전사·처형되면 살아 있는 형제의 세력이 12개월 동안 원수 세력과의 전투에서 공격 +12% (자동 결판 +10%)
  async function oathRevenge(o, by) {
    const grp = (G.oaths || []).find(x => x.includes(o.id)); if (!grp) return;
    const mates = grp.filter(i => i !== o.id).map(O).filter(m => m.st === 'serve' && m.f >= 0 && m.f !== by && alive(m.f));
    G.oaths = G.oaths.map(x => x === grp ? x.filter(i => i !== o.id) : x).filter(x => x.length > 1);
    if (!mates.length) return; const m = mates.sort((a, b) => (b.role === 'r') - (a.role === 'r') || b.w - a.w)[0];
    G.revenge = G.revenge || {}; G.revenge[m.f] = { t: by, until: G.turnCount + 12, n: o.n, by: m.n };
    if (F(m.f).human) { Audio8.play('event'); await UI.msg(m.n + josa(m.n, '은/는').slice(m.n.length) + ' 의형제 ' + o.n + '의 죽음에 통곡하며 ' + fname(by) + '에 복수를 맹세했습니다!\n(12개월 동안 ' + fname(by) + '과(와)의 전투에서 공격 +12%)', { img: 'ev_revenge', o: m }); }
    else if (F(by).human) UI.toast(fname(m.f) + '의 ' + m.n + josa(m.n, '이/가').slice(m.n.length) + ' 의형제 ' + o.n + '의 복수를 다짐합니다 (12개월 · 공격 +12%)');
  }
  async function killOfficer(o, why, notify, by = -1) {
    if (why === '처형' && by >= 0) addFame(by, -8, '포로 ' + o.n + ' 처형');
    const wasRuler = o.role === 'r' && o.st === 'serve';
    const f = o.f, cid = o.city;
    const great = why === '병사' && (Math.max(o.i, o.w) >= 92 || o.role === 'r');
    if (notify) { if (wasRuler || great) { Audio8.play('mourn'); UI.flash('mourn'); } else Audio8.play('event'); await UI.msg((great ? '밤하늘에 큰 별이 떨어졌다...\n' : '') + o.n + josa(o.n, '이/가').slice(o.n.length) + ' ' + (why === '처형' ? '처형되었습니다.' : why === '전사' ? '전사했습니다.' : '세상을 떠났습니다. (향년 ' + age(o) + '세)'), { img: great ? 'starfall' : why === '병사' && chance(.5) ? 'death_b' : 'death', o }); }
    if (o.item >= 0) { G.items[o.item].owner = -1; G.items[o.item].city = cid; o.item = -1; }
    const sol = o.sol; o.st = 'dead'; o.sol = 0;
    if ((why === '전사' || why === '처형') && by >= 0 && by !== f) await oathRevenge(o, by); // 의형제의 복수
    if (f >= 0 && o.city >= 0) { const c = C(o.city); if (c.gov === o.id) c.gov = -1; if (c.strat === o.id) c.strat = -1; const other = serving(o.city).filter(x => x.f === f)[0]; if (other) other.sol = Math.min(maxSol(other), other.sol + Math.floor(sol / 2)); }
    if (!wasRuler) heirLost(f, o);
    if (wasRuler) await succession(f);
    if (f >= 0 && cid >= 0 && C(cid).f === f) fixGov(cid);
  }
  const HEIR_MAP = { 손견: '손책', 손책: '손권', 조조: '조비', 조비: '조예', 원소: '원상', 유표: '유종', 유언: '유장', 마등: '마초', 손권: '손량', 사마의: '사마사', 사마사: '사마소', 사마소: '사마염' };
  const heirOk = f => { const h = F(f).heir; return h >= 0 && O(h) && O(h).st === 'serve' && O(h).f === f && O(h).role !== 'r'; };
  function autoHeir(f) { // 컴퓨터의 후계자 지정: 기존 승계 규칙(역사적 후계 > 혈족·성씨·능력)과 같은 기준
    const ru = O(F(f).ruler), cand = facOffs(f).filter(o => o.role !== 'r' && age(o) >= 15); if (!cand.length) return null;
    const kid = HEIR_MAP[ru.n] && cand.find(o => o.n === HEIR_MAP[ru.n] && o.b >= ru.b + 12); if (kid) return kid;
    const score = o => (kinOf(o, ru) ? 120 : 0) + sameClan(o, ru) * 12 + o.c * 0.9 + o.i * 0.4 + o.w * 0.15 + o.loy * 0.4 - (age(o) > 70 ? 15 : 0);
    return cand.slice().sort((a, b) => score(b) - score(a))[0];
  }
  const tacDesc = (o, k) => { const lv = tacLv(o, k), b = TAC[k]; if (!lv) return b; const g = { 낙석: () => b.replace('큰 피해', '큰 피해 +' + 3 * lv + '%'), 기습: () => b.replace('×1.4', '×' + (1.4 + .03 * lv).toFixed(2)), 고무: () => b.replace('훈련 +10', '훈련 +' + (10 + Math.floor(lv / 2))), 혼란: () => b + ' · 성공 +' + 2 * lv + '%p', 연노: () => b.replace('×0.9', '×' + (.9 + .03 * lv).toFixed(2)) }[k]; return (g ? g() : b) + ' [숙련 Lv' + lv + ']'; };
  // 후계 불만: 후계자로 지정되지 못한 유력 가신(혈연·능력 점수 상위 2명 중 후계자와 30점 안으로 가까운 사람)의 충성이 한 번 떨어지고, 그 뒤로 매년 1월 조금씩 더 떨어진다. 사람·컴퓨터 같은 규칙
  function heirGrudge(f, heir) {
    const ru = O(F(f).ruler), fx = F(f), res = []; fx.grudged = fx.grudged || [];
    const sc = o => (kinOf(o, ru) ? 120 : 0) + sameClan(o, ru) * 12 + o.c * 0.9 + o.i * 0.4 + o.w * 0.15, hs = sc(heir);
    for (const o of facOffs(f).filter(o => o.role !== 'r' && o.id !== heir.id && age(o) >= 15).sort((a, b) => sc(b) - sc(a)).slice(0, 2)) {
      if (sc(o) < hs - 30 || fx.grudged.includes(o.id)) continue;
      const d = kinOf(o, ru) ? 6 : 4, nl = Math.max(Math.min(o.loy, 20), o.loy - d); res.push({ o, d: Math.round(o.loy - nl) }); o.loy = nl; fx.grudged.push(o.id);
    }
    return res;
  }
  function grudgeYear() {
    if (G.month !== 1) return;
    for (const fx of G.factions) { if (!fx.alive || !fx.grudged || !fx.grudged.length || !heirOk(fx.id)) continue; const ns = []; for (const id of fx.grudged) { const o = O(id); if (o && o.st === 'serve' && o.f === fx.id && o.role !== 'r' && o.id !== fx.heir && o.loy > 20) { o.loy--; ns.push(o.n); } } if (fx.human && ns.length) UI.toast('후계 불만: ' + ns.join('·') + '의 충성이 조금 떨어집니다'); }
  }
  // 군단: F.corp[k] = { cmdr: 군단장 id, tgt: 군단 출진 목표 }. 군단장의 통솔·지력·무력이 위임 도시의 출진 판단(병력비)을 ±보정하고, 군단 안 병력 재배치 한도를 정한다
  const corpCmdr = (f, k) => { const p = F(f).corp && F(f).corp[k], o = p && p.cmdr >= 0 ? O(p.cmdr) : null; return o && o.st === 'serve' && o.f === f ? o : null; };
  // 군단장 대리: 군단장이 없거나 다른 도시에 있으면, 수동으로 정한 대리(F.corp[k].dep) 또는 군단 안(위임 도시)에서 통솔이 가장 높은 무장이 대신 이끈다
  const corpDeputy = (f, k) => {
    const p = F(f).corp && F(f).corp[k], cm = corpCmdr(f, k), ok = o => o && o.st === 'serve' && o.f === f && o.role !== 'r' && (!cm || o.id !== cm.id);
    if (p && p.dep >= 0 && ok(O(p.dep))) return O(p.dep);
    let best = null; for (const c of G.cities) if (c.f === f && c.deleg && c.corps === k) for (const o of serving(c.id)) if (ok(o) && (!best || S(o, 'l') > S(best, 'l'))) best = o;
    return best;
  };
  const corpLeader = (f, k, cid) => { const cm = corpCmdr(f, k); if (cm && cm.city === cid) return cm; const d = corpDeputy(f, k); return d && d.city === cid ? d : null; };
  // 후계자 교육: 지정된 후계자는 매달 가끔 지력·통솔이 1 오른다(한 사람당 최대 +8, 능력 95까지). 군사가 있으면 +15%p, 같은 도시의 스승이 있으면 +20%p이며 스승이 앞선 능력이 우선. 사람·컴퓨터 같은 규칙
  function heirTrain() {
    for (const fx of G.factions) {
      if (!fx.alive || !heirOk(fx.id)) continue; const o = O(fx.heir); if ((o.hg || 0) >= 8 || o.ill) continue;
      const strat = facCities(fx.id).some(c => c.strat >= 0 && O(c.strat) && O(c.strat).st === 'serve'), tc = o.mentor >= 0 && O(o.mentor) && O(o.mentor).st === 'serve' && O(o.mentor).city === o.city ? O(o.mentor) : null;
      if (!chance(.15 + (strat ? .15 : 0) + (tc ? .2 : 0))) continue;
      let ks = ['i', 'l']; const fk = fx.human ? fx.heirFocus : null; /* 컴퓨터는 교육 방향을 고르지 않고 기존처럼 지력·통솔 중 무작위 */ if (fk) ks = [fk]; else if (tc) { const l = ks.filter(k => tc[k] - o[k] >= 8); if (l.length) ks = l; } const k = ks[Math.floor(Math.random() * ks.length)]; if (o[k] >= 95) continue;
      o[k]++; o.hg = (o.hg || 0) + 1; if (fx.human) UI.toast('후계 교육: ' + o.n + ' ' + ({ i: '지력', l: '통솔', w: '무력', c: '정치' })[k] + ' ' + o[k] + ' (' + o.hg + '/8)' + (tc ? ' · 스승 ' + tc.n : strat ? ' · 군사 보좌' : ''));
    }
  }
  const cmdrMul = o => 0.85 + 0.3 * (0.5 * S(o, 'l') + 0.3 * S(o, 'i') + 0.2 * S(o, 'w')) / 100;
  function corpsShift(f, k, manual) {
    const cs = G.cities.filter(c => c.f === f && c.deleg && c.corps === k), cm = corpCmdr(f, k); if (cs.length < 2 || (!manual && !cm)) return [];
    const foe = c => CITIES[c.id].adj.filter(j => C(j).f >= 0 && C(j).f !== f && !isAlly(f, C(j).f)), thr = c => Math.max(0, ...foe(c).map(j => citySol(j)));
    // 전선 도시는 맞닿은 적 도시 최대 병력만큼을 필요로 하고, 남는 병력(전선은 적의 1.3배 초과분, 후방은 1,500 초과분)을 내놓는다
    const need = c => foe(c).length ? thr(c) - citySol(c.id) : 0, sur = c => foe(c).length ? citySol(c.id) - Math.round(thr(c) * 1.3) : citySol(c.id) - 1500;
    let cap = (manual ? 3000 : 1500) + (cm ? Math.round(60 * S(cm, 'l')) : 0); const mv = [], nd = {}; for (const c of cs) nd[c.id] = need(c);
    for (const T of cs.filter(c => nd[c.id] > 0).sort((a, b) => nd[b.id] - nd[a.id])) {
      for (const R of cs.filter(c => c.id !== T.id && sur(c) > 0).sort((a, b) => sur(b) - sur(a))) {
        let got = 0; if (nd[T.id] <= 0 || cap <= 0) break;
        for (const d of serving(R.id).filter(o => o.role !== 'r').sort((a, b) => b.sol - a.sol)) for (const r of serving(T.id).filter(o => o.sol < maxSol(o)).sort((a, b) => S(b, 'l') - S(a, 'l'))) {
          const x = Math.min(d.sol - 300, sur(R), nd[T.id], cap, maxSol(r) - r.sol, R.rice * 10); if (x <= 0) continue;
          d.sol -= x; r.sol += x; nd[T.id] -= x; cap -= x; got += x; R.rice -= Math.ceil(x / 10);
        }
        if (got > 0) mv.push([CITIES[R.id].n, CITIES[T.id].n, got]);
      }
    }
    return mv;
  }
  // 군단 군량 보급선: 군단 안 도시끼리 군량을 자동 분배 (부족한 전선 도시로, 수송 손실 인접 10%·비인접 20%). F.corp[k].sup === false 면 끔. 최근 보급선은 G.supplyLines에 남겨 지도에 그린다
  function corpsSupply() {
    G.supplyLines = (G.supplyLines || []).filter(l => G.turnCount - l.t <= 7);
    for (const h of G.humans) for (const k of [1, 2, 3, 4]) {
      const p = F(h).corp && F(h).corp[k]; if (p && p.sup === false) continue;
      const cs = G.cities.filter(c => c.f === h && c.deleg && c.corps === k); if (!cs.length) continue;
      const foe = c => CITIES[c.id].adj.some(j => C(j).f >= 0 && C(j).f !== h && !isAlly(h, C(j).f)), tgt = c => Math.round(citySol(c.id) / 50 * (foe(c) ? 14 : 8) + (foe(c) ? 2500 : 1000));
      const cm = corpCmdr(h, k); let cap = 6000 + (cm ? Math.round(50 * S(cm, 'l')) : 0), tot = 0, first = null;
      for (const T of cs.filter(c => c.rice < tgt(c)).sort((a, b) => (a.rice - tgt(a)) - (b.rice - tgt(b)))) {
        for (const R of cs.filter(c => c !== T && c.rice > tgt(c) * 1.25).sort((a, b) => (b.rice - tgt(b)) - (a.rice - tgt(a)))) {
          const x = Math.min(Math.floor(R.rice - tgt(R) * 1.1), tgt(T) - T.rice, cap); if (x < 300) continue;
          const adjc = CITIES[R.id].adj.includes(T.id), loss = adjc ? .1 : .2; R.rice -= x; T.rice += Math.floor(x * (1 - loss)); cap -= x; tot += x;
          G.supplyLines.push({ a: R.id, b: T.id, t: G.turnCount, n: x }); if (!first) first = CITIES[R.id].n + ' → ' + CITIES[T.id].n + ' ' + x.toLocaleString();
          if (cap < 300) break;
        }
        if (cap < 300) break;
      }
      { const low = cs.filter(c => foe(c) && c.rice < tgt(c) * .6 && !G.supplyLines.some(l => l.b === c.id && l.t === G.turnCount)); if (low.length) (G.qlog = G.qlog || []).push('군량 부족: 제' + k + '군단 전선 ' + low.map(c => CITIES[c.id].n).join('·') + ' — 보급을 받지 못했습니다 (군량 ' + low.map(c => Math.round(c.rice / Math.max(1, tgt(c)) * 100) + '%').join('·') + ')'); }
      if (first) UI.toast('제' + k + '군단 군량 보급: ' + first + (tot ? ' (총 ' + tot.toLocaleString() + ', 손실 10~20%)' : ''));
    }
  }
  // 월간 보고 항목 속의 도시 이름을 찾아 지도를 그 도시로 옮긴다(여러 곳이면 고르게 함). defer면 이번 차례 시작 때 그 도시를 비춘다
  function reportCities(text) {
    const t = String(text), hit = [], isH = ch => /[가-힣]/.test(ch || '');
    for (const c of CITIES) { let i = t.indexOf(c.n); while (i >= 0) { const pre = t[i - 1], post = t[i + c.n.length]; if (c.n.length >= 2 ? true : (!isH(pre) && (!isH(post) || '을를은는이가의에로도과와만'.includes(post)))) { hit.push([i, c.id]); break; } i = t.indexOf(c.n, i + 1); } }
    hit.sort((a, b) => a[0] - b[0]); return hit.map(x => x[1]).filter((v, i, a) => a.indexOf(v) === i);
  }
  // 월간 보고 항목의 종류(군량 부족·도시 사건·전투)에 따라 바로가기 메뉴를 띄운다
  const reportKind = t => /군량 부족/.test(t) ? 'supply' : /반란|민란|봉기|폭동|출분|군량이 바닥|역병|도망/.test(t) ? 'city' : /점령|함락|쳐들어|침공|퇴각|전사/.test(t) ? 'war' : 'other';
  const fmt0 = n => Math.round(n).toLocaleString('ko-KR');
  async function reportGo(text, defer) {
    const ids = reportCities(text), kind = reportKind(text), h = G.humans[0], items = [];
    if (kind === 'supply' && h != null) items.push({ label: '군단 지시 열기', value: 'corp', sub: '군량 보급선·병력 재배치·방침' });
    if (ids.length && kind === 'city') { if (/폭동|민란|봉기|반란|바닥|도망|흉흉/.test(text)) items.push({ label: '진압·구호 (시혜)', value: 'relief', sub: '쌀을 베풀어 민충을 올려 진정시킵니다 · 기존 시혜 명령' }); items.push({ label: '도시 명령 화면', value: 'cmd', sub: '그 도시로 전환해 바로 명령' }); }
    if (ids.length && kind === 'war') items.push({ label: '도시 정보', value: 'info', sub: '병력·방어 확인' }, { label: '도시 명령 화면', value: 'cmd', sub: '군사·내정 명령' });
    if (kind === 'supply' || /군량이 바닥|군량 부족/.test(text)) items.push({ label: '일괄 수송 (부족한 직할 도시 전부)', value: 'bulk', sub: '요약을 보고 한꺼번에 실행 · 기존 수송 명령' });
    if (ids.length && (kind === 'supply' || /군량이 바닥|군량 부족|도망/.test(text))) items.push({ label: '군량 수송 (인접 여유 도시에서)', value: 'ship', sub: '쌀이 남는 인접 도시가 보냅니다 · 기존 수송 명령' });
    if (ids.length) { items.push({ label: '지도에서 보기', value: 'map', sub: '깜빡이는 표시로 비춤' }); if (kind !== 'war') items.push({ label: '도시 정보', value: 'info', sub: '병력·방어 확인' }); }
    if (!items.length) { UI.toast('이 보고에는 바로가기가 없습니다'); return null; }
    const act = await UI.menu('바로가기 — ' + (kind === 'supply' ? '군량 부족' : kind === 'city' ? '도시 사건' : kind === 'war' ? '전투 소식' : '보고') + (ids.length ? ' (' + ids.map(i => CITIES[i].n).join('·') + ')' : ''), items, { cols: 2 }); if (act == null) return null;
    if (act === 'corp') { await Cmd.corpsOrders(h); return null; }
    if (act === 'bulk') { await Cmd.bulkShip(h); return null; }
    let id = ids[0]; if (ids.length > 1) { const v = await UI.menu('어느 도시입니까?', ids.map(i => ({ label: CITIES[i].n, value: i, sub: C(i).f >= 0 ? fname(C(i).f) : '무주' })), { cols: 3 }); if (v == null) return null; id = v; }
    if (act === 'info') { await Cmd.cityDetail(id); return null; }
    if (act === 'ship') {
      const T = C(id);
      if (!G.humans.includes(T.f)) { UI.toast(CITIES[id].n + '은(는) 우리 도시가 아니어서 수송할 수 없습니다'); return null; }
      if (!Main.turnActive) { UI.toast('지금은 명령할 수 없습니다 — 차례가 오면 다시 눌러 주십시오'); return null; }
      const foe = c => CITIES[c.id].adj.some(j => C(j).f >= 0 && C(j).f !== T.f && !isAlly(T.f, C(j).f)), tg = c => Math.round(citySol(c.id) / 50 * (foe(c) ? 14 : 8) + (foe(c) ? 2500 : 1000));
      const need = tg(T) - T.rice; if (need < 300) { UI.toast(CITIES[id].n + '의 군량은 충분합니다'); return null; }
      const R = CITIES[id].adj.map(j => C(j)).filter(c => c.f === T.f && c.rice - tg(c) * 1.1 >= 500).sort((a, b) => (b.rice - tg(b)) - (a.rice - tg(a)))[0];
      if (!R) { UI.toast('쌀이 남는 인접 도시가 없습니다 — 군단 지시의 보급선이나 수송 명령을 쓰십시오'); return null; }
      const amt = Math.floor(Math.min(R.rice - tg(R) * 1.1, need) / 100) * 100;
      const r0 = T.rice; await Cmd.trans(R.id, { to: id, rice: amt }); Main.refresh(id); if (T.rice > r0) UI.toast(CITIES[id].n + ' 군량 ' + fmt0(r0) + ' → ' + fmt0(T.rice)); return null;
    }
    if (act === 'relief') {
      const c = C(id);
      if (!G.humans.includes(c.f)) { UI.toast(CITIES[id].n + '은(는) 우리 도시가 아니어서 명령할 수 없습니다'); return null; }
      if (c.deleg) { UI.toast(CITIES[id].n + '은(는) 위임 도시입니다 — 태수가 알아서 다스립니다 (위임을 풀면 직접 시혜 가능)'); return null; }
      if (!Main.turnActive) { UI.toast('지금은 명령할 수 없습니다 — 차례가 오면 다시 눌러 주십시오'); return null; }
      const l0 = c.loy; await Cmd.domestic(id, 'give'); Main.refresh(id); if (c.loy > l0) UI.toast(CITIES[id].n + ' 민충 ' + l0 + ' → ' + c.loy); return null;
    }
    if (act === 'cmd') {
      const c = C(id), mine = G.humans.includes(c.f);
      if (!mine) { UI.toast(CITIES[id].n + '은(는) 우리 도시가 아니어서 명령할 수 없습니다'); return null; }
      if (c.deleg) { UI.toast(CITIES[id].n + '은(는) 위임 도시입니다 — 위임/군단 지시에서 방침을 바꿉니다'); }
      else if (!Main.turnActive) { UI.toast('지금은 명령할 수 없습니다 — 차례가 오면 ' + CITIES[id].n + '을(를) 탭해 주십시오'); }
      else { Main.refresh(id); UI.toast(CITIES[id].n + ' 명령 화면으로 전환했습니다'); MapView.centerOn(id, 1.7); MapView.setMarks([{ c: id, t: '⚠', blink: true }]); MapView.invalidate(); return 'close'; }
    }
    if (defer) G.reportFocus = id; else { MapView.centerOn(id, 1.7); MapView.select(id); MapView.setMarks([{ c: id, t: '⚠', blink: true }]); MapView.invalidate(); }
    UI.toast('※ ' + CITIES[id].n + (defer ? ' — 이번 차례에 지도가 그 도시를 비춥니다' : '으로 지도를 옮겼습니다')); return 'close';
  }
  // 인물평(후기식 무장 평가): 능력치 균형·최고치·나이·특기로 등급(S~D)과 유형·한 줄 평을 만든다. 세력 안 서열이 3위 안이면 함께 표시. 컴퓨터·플레이어 구분 없음(표시 전용)
  function officerProfile(o) {
    if (!o || o.st === 'hidden') return null;
    const w = S(o, 'w'), i = S(o, 'i'), c = S(o, 'c'), l = S(o, 'l'), sum = w + i + c + l, mx = Math.max(w, i, c, l), a = age(o), skl = sk(o);
    const grade = sum >= 340 ? 'S' : sum >= 300 ? 'A' : sum >= 260 ? 'B' : sum >= 220 ? 'C' : 'D';
    let type, line;
    if (w >= 85 && w >= i + 15) { type = '맹장'; line = '선봉에서 길을 여는 용장입니다. 일기토와 돌격에 맡길 만합니다.'; }
    else if (i >= 85 && i >= w + 15) { type = '책사'; line = '계략과 헤아림이 뛰어납니다. 군사나 태수로 곁에 두면 든든합니다.'; }
    else if (l >= 85) { type = '명장'; line = '대군을 거느리는 솜씨가 빼어납니다. 군단장감입니다.'; }
    else if (c >= 85) { type = '덕장'; line = '사람이 따르는 인품입니다. 등용과 민심 수습에 알맞습니다.'; }
    else if (w >= 70 && i >= 70 && l >= 70) { type = '문무겸전'; line = '어느 자리에 앉혀도 빈틈이 적은 재목입니다.'; }
    else if (mx < 60) { type = '범재'; line = '두드러진 재주는 없으나 성실히 자리를 채웁니다.'; }
    else { type = mx === w ? '무인' : mx === i ? '문관' : mx === l ? '지휘관' : '내치형'; line = ({ 무인: '칼과 창에는 믿음이 가나 큰 판을 짜는 데는 아쉽습니다.', 문관: '붓과 셈에 밝습니다. 내정과 문서 일에 앉히면 좋습니다.', 지휘관: '병사를 다루는 감이 있어 부대장으로 쓸 만합니다.', 내치형: '사람을 대하고 고을을 돌보는 일에 어울립니다.' })[type]; }
    if (a < 25 && sum >= 220) line += ' 아직 젊어 앞날이 기대됩니다.'; else if (a >= 55 && sum >= 260) line += ' 오랜 경험에서 나오는 노련함이 있습니다.';
    if (skl.length >= 2) line += ' 특기 ' + skl.length + '개로 쓰임이 넓습니다.';
    let rk = ''; if (o.f >= 0 && o.st === 'serve' && F(o.f)) { const mates = G.offs.filter(x => x.f === o.f && x.st === 'serve'); const r = []; for (const [k, n] of [['w', '무력'], ['i', '지력'], ['c', '매력'], ['l', '육전']]) { const p = mates.filter(x => S(x, k) > S(o, k)).length + 1; if (p <= 3 && mates.length >= 6) r.push(n + ' ' + p + '위'); } if (r.length) rk = '  [세력 내 ' + r.join('·') + ']'; }
    return grade + '급 ' + type + ' — ' + line + rk;
  }
  // 전적·성장 기록(43차): o.rec = { bw, bl, dw, dl, dd, dk }, o.gh = [[년, 무력, 지력, 매력, 육전, 수전] ...] (최근 6년, 1월마다 기록). 예전 저장에는 없으므로 모든 읽기에서 기본값을 쓴다
  function recBattle(att, def, winner) { for (const [list, won] of [[att, winner === 0], [def, winner === 1]]) for (const o of list) { const r = o.rec = o.rec || {}; if (won) r.bw = (r.bw || 0) + 1; else r.bl = (r.bl || 0) + 1; } }
  function recDuel(w, l, draw) { const a = w.rec = w.rec || {}, b = l.rec = l.rec || {}; if (draw) { a.dd = (a.dd || 0) + 1; b.dd = (b.dd || 0) + 1; } else { a.dw = (a.dw || 0) + 1; b.dl = (b.dl || 0) + 1; } }
  function snapGrowth() { if (G.month !== 1) return; for (const o of G.offs) { if (o.st === 'unborn' || o.st === 'dead') continue; const h = o.gh = o.gh || []; if (h.length && h[h.length - 1][0] === G.year) continue; h.push([G.year, o.w, o.i, o.c, o.l, o.v]); if (h.length > 6) h.shift(); } }
  // 능력 합계 등급(S~D)과 최근 성장(기록 시작 대비 능력 변화 합, 기록이 없으면 null) — 무장 비교표 정렬용
  function officerGrade(o) { const sum = S(o, 'w') + S(o, 'i') + S(o, 'c') + S(o, 'l'); return { sum, g: sum >= 340 ? 'S' : sum >= 300 ? 'A' : sum >= 260 ? 'B' : sum >= 220 ? 'C' : 'D' }; }
  function officerGrowth(o) { const h = o.gh || []; if (!h.length || h[0][0] >= G.year) return null; const f = h[0]; return (o.w - f[1]) + (o.i - f[2]) + (o.c - f[3]) + (o.l - f[4]) + (o.v - f[5]); }
  function officerRecord(o) {
    if (!o) return null; const r = o.rec || {}, bw = r.bw || 0, bl = r.bl || 0, dw = r.dw || 0, dl = r.dl || 0, dd = r.dd || 0; const parts = [];
    parts.push(bw + bl ? '전투 ' + bw + '승 ' + bl + '패 (승률 ' + Math.round(bw * 100 / (bw + bl)) + '%)' : '전투 기록 없음');
    parts.push(dw + dl + dd ? '일기토 ' + dw + '승 ' + dl + '패' + (dd ? ' ' + dd + '무' : '') : '일기토 기록 없음');
    const h = o.gh || []; let gr = '성장 기록은 올해부터 쌓입니다';
    if (h.length) { const f = h[0], yrs = G.year - f[0]; if (yrs <= 0) gr = '성장 기록은 올해부터 쌓입니다'; else { const d = [['무력', o.w - f[1]], ['지력', o.i - f[2]], ['매력', o.c - f[3]], ['육전', o.l - f[4]], ['수전', o.v - f[5]]].filter(x => x[1] !== 0); gr = '최근 ' + yrs + '년 ' + (d.length ? d.map(x => x[0] + ' ' + (x[1] > 0 ? '+' : '') + x[1]).join(' · ') : '능력 변화 없음'); } }
    parts.push(gr); return parts.join('\n');
  }
  function corpsAuto() { for (const h of G.humans) for (const k of [1, 2, 3, 4]) { const r = corpsShift(h, k, false); if (r.length && G.flags) G.flags.corpMv = (G.flags.corpMv || 0) + 1; } }
  function mentorTac(o) { // 사제: 같은 도시의 스승이 숙련한 전법을 제자가 이어받는다 (스승 숙련의 60%까지)
    const t = o.mentor >= 0 ? O(o.mentor) : null; if (!t || t.st !== 'serve' || t.f !== o.f || t.city !== o.city || o.ill || t.ill || !t.tacx || !chance(.3)) return null;
    for (const k of tac(o).filter(k => tac(t).includes(k))) { const cap = Math.floor((t.tacx[k] || 0) * .6), cur = (o.tacx && o.tacx[k]) || 0; if (cur >= cap) continue; const lv = tacLv(o, k); o.tacx = o.tacx || {}; o.tacx[k] = Math.min(cap, cur + 2); return tacLv(o, k) > lv ? o.n + josa(o.n, '이/가').slice(o.n.length) + ' 스승 ' + t.n + '에게 전법 「' + k + '」의 숙련을 전수받아 Lv' + tacLv(o, k) + '이 되었습니다.' : ''; }
    return null;
  }
  const tacLv = (o, k) => Math.min(5, Math.floor(((o.tacx && o.tacx[k]) || 0) / 4)); // 전법 숙련: 4회 사용마다 1단계, 최대 5단계 (위력 +3%·성공 +2%p씩)
  async function succession(f) {
    { const HM = { 손견: '손책', 손책: '손권', 조조: '조비', 조비: '조예', 원소: '원상', 유표: '유종', 유언: '유장', 마등: '마초', 손권: '손량', 사마의: '사마사', 사마사: '사마소', 사마소: '사마염', 유비: '유선' }; const on = O(F(f).ruler), hh = HM[on.n] && G.offs.filter(o => o.n === HM[on.n] && o.st !== 'dead' && o.b >= on.b + 12).sort((a, b) => a.b - b.b)[0]; const fc = facCities(f); /* 동명이인이 있으면 군주의 자식뻘(12세 이상 어린) 쪽을 후계자로 본다 */
      if (hh && fc.length && ['unborn', 'hidden', 'free'].includes(hh.st) && age(hh) >= 13) { hh.st = 'serve'; hh.f = f; hh.city = on.city >= 0 && C(on.city).f === f ? on.city : fc[0].id; hh.loy = 100; hh.by = -1; if (!hh.role || hh.role === 'h') hh.role = 'g'; } }
    const cand = facOffs(f).filter(o => o.role !== 'r');
    if (!cand.length) { destroyFaction(f); if (F(f).human) await UI.msg(fname(f) + '... 후계자가 없어 세력이 멸망했습니다.'); return; }
    let heir;
    const oldRuler = O(F(f).ruler);
    const des = heirOk(f) ? cand.find(o => o.id === F(f).heir) : null;
    if (des) { heir = des; if (F(f).human) { Audio8.play('event'); await UI.msg(oldRuler.n + josa(oldRuler.n, '이/가').slice(oldRuler.n.length) + ' 생전에 지정한 후계자 ' + des.n + josa(des.n, '이/가').slice(des.n.length) + ' 뒤를 잇습니다.', { o: des }); } }
    else if (F(f).human) {
      Audio8.play('event');
      const r = await UI.table('후계자를 지명하십시오 (' + oldRuler.n + ' 사망)', offCols(['n', 'age', 'w', 'i', 'c', 'loy']), cand, { cancelLabel: '자동' });
      heir = r ? r[0] : null;
    }
    // 역사적 양도: 도겸 → 유비, 유표 → 유비(연의 일화는 사양했으나 게임에서는 유비가 있으면 계승)
    const HEIR = { 손견: '손책', 손책: '손권', 조조: '조비', 조비: '조예', 원소: '원상', 유표: '유종', 유언: '유장', 마등: '마초', 손권: '손량', 사마의: '사마사', 사마사: '사마소', 사마소: '사마염' };
    const kid = n => cand.find(o => o.n === n && o.b >= oldRuler.b + 12); // 동명이인 구분: 군주의 자식뻘
    if (!heir && HEIR[oldRuler.n]) { const hh = kid(HEIR[oldRuler.n]); if (hh) heir = hh; }
    if (!heir && oldRuler.n === '유비') { const ls = kid('유선'), kl = cand.find(o => o.n === '제갈량'); if (ls) { heir = ls; if (G.humans.length) await UI.msg('백제성에서 임종을 앞둔 유비가 ' + (kl ? '제갈량에게 「아들이 보좌할 만하면 돕고, 그렇지 못하면 그대가 대신하라」며 ' : '') + '유선을 부탁했습니다.', { img: 'baidi', o: kl || ls }); if (kl) kl.loy = 100; } }
    if (!heir && ['도겸'].includes(oldRuler.n)) { const lb = cand.find(o => o.n === '유비'); if (lb) { heir = lb; if (G.humans.length) await UI.msg(oldRuler.n + josa(oldRuler.n, '은/는').slice(oldRuler.n.length) + ' 임종 직전 서주를 ' + lb.n + '에게 맡겼습니다.', { o: lb, img: 'xuzhou' }); } }
    if (!heir) { // 혈족(원작의 가계) > 같은 성씨 > 능력(매력·지력·무력)·충성 순. 성씨만 같은 타인(예: 유비와 유엽)은 혈족으로 보지 않는다
      const score = o => (kinOf(o, oldRuler) ? 120 : 0) + sameClan(o, oldRuler) * 12 + o.c * 0.9 + o.i * 0.4 + o.w * 0.15 + o.loy * 0.4 - (age(o) < 15 ? 40 : 0) - (age(o) > 70 ? 15 : 0);
      heir = cand.slice().sort((a, b) => score(b) - score(a))[0];
    }
    heir.role = 'r'; heir.loy = 100; F(f).ruler = heir.id; F(f).heir = -1; F(f).grudged = [];
    for (const o of facOffs(f)) if (o.id !== heir.id) o.loy = clamp(o.loy - rnd(0, 10) + (sameClan(o, oldRuler) ? 5 : 0), 0, 100);
    fixGov(heir.city); const c = C(heir.city); if (c.f === f) c.gov = heir.id;
    MapView.invalidate();
    if (G.humans.length) { Audio8.play('enthrone'); UI.flash('crown'); } if (G.humans.length) await UI.msg(heir.n + josa(heir.n, '이/가').slice(heir.n.length) + ' ' + '새 군주로 즉위했습니다.', { o: heir, auto: 3000 });
  }
  // ===== 상성(相性)과 혈족 =====
  const AIS_GRP = [[75, '유비 관우 장비 조운 제갈량 마초 황충 위연 강유 방통 법정 유선 관평 관흥 장포 마대 왕평 미축 손건 간옹 서서 엄안 마속 장완 비의 동윤 황권 이엄'], [25, '조조 조비 조예 조인 조홍 하후돈 하후연 순욱 순유 곽가 정욱 가후 장료 허저 전위 서황 장합 우금 악진 이전 조진 조휴 만총 진군 유엽'], [8, '사마의 사마사 사마소 사마염 등애 종회 가충 사마부 두예'], [125, '손견 손책 손권 주유 노숙 여몽 육손 감녕 태사자 황개 정보 한당 장소 주태 능통 서성 정봉 제갈근 장흠 육항 손상향 고옹'], [100, '원소 원담 원상 원희 안량 문추 전풍 저수 심배 봉기 고람 곽도 순심'], [50, '동탁 여포 이각 곽사 화웅 이유 진궁 고순 장수 번조 우보'], [110, '원술 기령 장훈 양홍 염상 교유'], [88, '유표 유기 유종 채모 괴월 괴량 황조 문빙'], [60, '유언 유장 장임 황권 엄안 오의 오반 냉포 등현'], [35, '마등 마철 마휴 한수 방덕 성의'], [145, '맹획 축융 맹우 올돌골 타사대왕 목록대왕 대래동주 아회남 동도나 금환삼결 망아장 맹절 화만'], [140, '공손찬 공손속 공손월 전예 엄강 관정'], [95, '장로 장위 양송 양앙 염포']];
  const AIS = (() => { const m = {}; for (const [v, ns] of AIS_GRP) for (const n of ns.split(' ')) if (!(n in m)) m[n] = v; return m; })();
  const aisOf = o => o.ais ?? (o.n in AIS ? AIS[o.n] : ((o.id * 2654435761) >>> 0) % 150);
  const aff = (a, b) => { const d = Math.abs(aisOf(a) - aisOf(b)) % 150; return Math.min(d, 150 - d); }; // 0(최고)~75(최악)
  const affText = (a, b) => { const d = aff(a, b); return d <= 12 ? '매우 좋음' : d <= 25 ? '좋음' : d <= 45 ? '보통' : d <= 60 ? '나쁨' : '최악'; };
  const KIN = ['조조 조비 조예 조방 조인 조홍 조진 조휴 조창 조식 하후돈 하후연 하후패 하후무 하후상', '유비 관우 장비 유선 관평 관흥 장포 관색 유심 유봉', '손견 손책 손권 손익 손광 손량 손휴 손호 손정 손소 손환 손상향 손등 손화 손패', '원소 원담 원희 원상 원술', '사마의 사마사 사마소 사마염 사마부 사마망 사마주', '마등 마초 마대 마휴 마철', '유표 유기 유종', '유언 유장 유괴', '공손찬 공손속 공손월', '맹획 맹우 맹절 축융 화만', '제갈량 제갈근 제갈각 제갈첨 제갈균', '장로 장위', '동탁 동민 이유 우보'].map(s => new Set(s.split(' ')));
  const oathOf = (a, b) => !!(G && G.oaths && G.oaths.some(g => g.includes(a.id) && g.includes(b.id))); // 결의(의형제): 인사 → 결의로 맺은 사이
  const kinOf = (a, b) => a !== b && (KIN.some(g => g.has(a.n) && g.has(b.n)) || oathOf(a, b));
  const kin = o => o && o.st === 'serve' && o.f >= 0 && o.role !== 'r' && kinOf(o, O(F(o.f).ruler)); // 혈족·의형제는 충성 고정
  const sameClan = (a, b) => a.n[0] === b.n[0] && a.n.length === b.n.length && !(a.n[0] === '유' && !(LIU.has(a.n) && LIU.has(b.n))) ? 1 : 0; // 유씨는 한 황실 계열만 같은 가문으로 본다
  const LIU = new Set('유비 유선 유표 유기 유종 유언 유장 유범 유모 유괴 유봉 유심 유우 유요 유대 유벽 유현 유탁 유순 유파 유도 유의'.split(' '));
  function destroyFaction(f, byF = -1) {
    F(f).alive = false;
    for (const c of G.cities) if (c.f === f) { c.f = -1; c.gov = -1; c.strat = -1; c.deleg = false; }
    for (const o of G.offs) if (o.f === f && (o.st === 'serve')) { o.st = 'free'; o.f = -1; o.sol = 0; o.loy = 0; if (o.role === 'r') o.role = o.w > o.i ? 'g' : 's'; }
    for (const o of G.offs) if (o.st === 'captive' && o.by === f) { o.st = 'free'; o.f = -1; }
    for (const k in G.ally) if (k.split('-').includes(String(f))) delete G.ally[k];
    MapView.invalidate();
  }
  function offCols(keys, opt) {
    const sn = opt && opt.reveal ? () => true : offSeen; // 등용 대상 표는 원작처럼 능력·충성을 보여 준다(48차)
    const D = {
      n: { k: 'n', label: '이름', f: o => o.n + (o.done ? ' ✓' : '') + (o.st === 'serve' && o.role === 'r' ? '★' : '') },
      role: { k: 'role', label: '신분', f: o => ROLE_NAME[o.role] || '-' },
      age: { k: 'age', label: '나이', v: o => age(o) },
      w: { k: 'w', label: '무력', v: o => sn(o) ? S(o, 'w') : -1, f: o => sn(o) ? S(o, 'w') : '?' }, i: { k: 'i', label: '지력', v: o => sn(o) ? S(o, 'i') : -1, f: o => sn(o) ? S(o, 'i') : '?' }, c: { k: 'c', label: '매력', v: o => sn(o) ? S(o, 'c') : -1, f: o => sn(o) ? S(o, 'c') : '?' },
      l: { k: 'l', label: '육전', v: o => sn(o) ? S(o, 'l') : -1, f: o => sn(o) ? S(o, 'l') : '?' }, v: { k: 'v', label: '수전', v: o => sn(o) ? S(o, 'v') : -1, f: o => sn(o) ? S(o, 'v') : '?' },
      loy: { k: 'loy', label: '충성', v: o => o.role === 'r' ? 100 : sn(o) ? o.loy : -1, f: o => o.role === 'r' ? '-' : sn(o) ? o.loy : '?' },
      sol: { k: 'sol', label: '병사', v: o => sn(o) ? o.sol : -1, f: o => sn(o) ? fmt(o.sol) : '?' }, tr: { k: 'tr', label: '훈련', v: o => sn(o) ? o.tr : -1, f: o => sn(o) ? o.tr : '?' }, arms: { k: 'arms', label: '무장', v: o => sn(o) ? o.arms : -1, f: o => sn(o) ? o.arms : '?' },
      city: { k: 'city', label: '소재', f: o => o.city >= 0 ? CITIES[o.city].n : '-' }, fac: { k: 'f', label: '소속', f: o => o.st === 'captive' ? '포로' : fname(o.f) },
      sk: { k: 'sk', label: '특기', v: o => sk(o).length, f: o => sk(o).join('·') },
      merit: { k: 'merit', label: '공적', v: o => o.merit || 0 },
      tac: { k: 'tac', label: '전법', v: o => tac(o).length, f: o => tac(o).join('·') },
      rk: { k: 'rk', label: '관직', v: o => o.rk || 0, f: o => RANK[o.rk || 0] || '-' },
      item: { k: 'item', label: '보물', f: o => o.item >= 0 ? ITEMS[o.item].n : '' },
    };
    return keys.map(k => D[k]);
  }
  return {
    RANK, RANK_MERIT, RANK_COST, RANK_SOL, RANK_ST, rankOk, promote,
    tacLv, heirOk, tacDesc, heirGrudge, corpCmdr, cmdrMul, corpsShift, corpsSupply, reportCities, reportGo, officerProfile, officerGrade, officerGrowth, recBattle, recDuel, officerRecord, snapGrowth, mentorTac, heirDefect, heirLost, corpDeputy, corpLeader, heirTrain, fameDip, TAC, TAC_NEED, tac, canTac, learnTac, tacP, FAME_TITLES, fameTitle, fameMul, addFame,
    setQuiet: v => { qflag = !!v; }, quiet: () => qflag || !!(G && G.skip && Object.values(G.skip).some(v => v >= G.turnCount - 1) && !Main.turnActive), get G() { return G; }, set G(v) { G = v; }, newGame, run, stopLoop, O, C, F, S, age, portrait, cityOwner, factionColor, fname, offsIn, serving, facCities, facOffs, citySol, facSol, maxSol, sk, hasSk, SKILL_D, setHist, SK_REQ, SK_KIND, SK_REQT, canLearn, learn, learnP,
    known, hide, near, viewF, TITLES, aff, affText, kin, kinOf, oathOf,
    isAlly, setAlly, breakAlly, grudge, grudgeLeft, grudgeMul, grudgePen, grudgeText, amendsBonus, amendsLeft, setAmends, trustText, breakRec, trustAge, trustPen, hostile, addHost, alive, killOfficer, succession, destroyFaction, fixGov, leave, moveToAdjOwn, offCols, offSeen, facSeen, approxN, checkEnd, rebel,
    get lastHuman() { return lastHuman; }, set lastHuman(v) { lastHuman = v; }, _monthStart: () => monthStart()
  };
})();

// ===== 역사 이벤트 =====
const History = (() => {
  async function check(humanCities) {
    const G = Game.G; const O = Game.O;
    const byName = n => G.offs.find(o => o.n === n);
    const H = G.humans.length > 0;
    // 55차: 원한의 보복 선전포고 — 플레이어에게 동맹을 파기당한 컴퓨터 세력이 국력이 받쳐 주면 한 번 선전을 포고한다(원한 기록마다 최대 1회, 매달 30%)
    if (H && G.grudge) for (const h of G.humans) for (const vs of Object.keys(G.grudge)) {
      const v = +vs, r = G.grudge[vs] && G.grudge[vs][h]; if (!r || r.declared || r.until < G.turnCount || G.turnCount - r.t < 3) continue;
      if (!Game.F(v) || !Game.F(v).alive || Game.F(v).human) continue;
      const cv = Game.facCities(v), ch = Game.facCities(h); if (cv.length < 3 || !ch.length || !cv.some(c => CITIES[c.id].adj.some(j => Game.C(j).f === h))) continue;
      if (Game.facSol(v) < Game.facSol(h) * 0.7 || !chance(0.3)) continue;
      r.declared = G.turnCount; const wasAlly = Game.isAlly(v, h); if (wasAlly) Game.setAlly(v, h, 0); Game.addHost(v, h, 25);
      const ru = O(Game.F(v).ruler); Audio8.play('event'); MapView.invalidate();
      await UI.msg(Game.fname(v) + '의 ' + ru.n + josa(ru.n, '이/가').slice(ru.n.length) + ' 동맹 파기의 원한을 갚겠다며 ' + Game.fname(h) + '에 선전을 포고했습니다!\n' + (wasAlly ? '(동맹이 해제되고) ' : '') + '(적대가 크게 오르고, 남은 원한 동안 ' + Game.fname(v) + '의 공격이 거세집니다)', { img: 'ev_revenge', o: ru });
    }
    // 왕윤의 연환계: 동탁 군주, 여포·왕윤 동탁 휘하, 192년 이후
    const dz = byName('동탁'), lb = byName('여포'), wy = byName('왕윤');
    if (!G.flags.lianhuan && dz && lb && wy && dz.st === 'serve' && dz.role === 'r' && lb.f === dz.f && wy.f === dz.f && lb.st === 'serve' && G.year >= 192 && G.month >= 4) {
      G.flags.lianhuan = 1;
      if (H) { Audio8.play('event'); await UI.msg('왕윤의 연환계! 초선을 둘러싼 갈등 끝에 여포가 동탁을 베었습니다.', { img: 'lianhuan' }); }
      await Game.killOfficer(dz, '전사', false);
    }
    // 동탁의 장안 천도 (낙양 소실)
    if (!G.flags.qiandu && dz && dz.st === 'serve' && dz.role === 'r' && G.scen === 1 && G.year === 190 && G.month === 2) {
      const ly = Game.C(10), ca = Game.C(12);
      if (ly.f === dz.f && ca.f === dz.f) {
        G.flags.qiandu = 1; ca.gold += Math.floor(ly.gold * .7); ly.gold = Math.floor(ly.gold * .3); ly.pop = Math.floor(ly.pop * .6); ly.loy = Math.max(10, ly.loy - 30); ly.comm = Math.floor(ly.comm * .5);
        if (H) { Audio8.play('event'); await UI.msg('동탁이 낙양을 불태우고 장안으로 천도를 강행했습니다! 낙양이 크게 황폐해졌습니다.', { img: 'luoyang_burn' }); }
      }
    }
    const facOf = n => { const o = byName(n); return o && o.st === 'serve' && o.role === 'r' ? o.f : -1; };
    const Cn = n => Game.C(CITIES.findIndex(c => c.n === n));
    // 천자 옹립 (196년~): 천자가 있는 도시를 조조가 차지하거나 허창이 조조령이면 허창으로 옮김
    if (!G.flags.yingdi && G.emperor >= 0 && G.year >= 196 && G.year < 220) {
      const cc = facOf('조조'); const xc = CITIES.findIndex(c => c.n === '허창');
      if (cc >= 0 && Game.C(xc).f === cc && G.emperor !== xc) {
        G.flags.yingdi = 1; G.emperor = xc; G.fame[cc] = (G.fame[cc] || 0) + 20; G.emperorTitle[cc] = Math.max(G.emperorTitle[cc] || 0, 6);
        for (const o of Game.facOffs(cc)) o.loy = Math.min(100, o.loy + 5);
        if (H) { Audio8.play('event'); await UI.msg('조조가 떠돌던 천자를 맞아들여 허창으로 도읍을 옮겼습니다.\n천자를 끼고 제후를 호령하니, 조조의 명성이 크게 올랐습니다. (승상)', { img: 'emperor', o: byName('조조') }); }
      }
    }
    // 관도대전 예고 (200년): 조조와 원소가 국경을 맞댐
    if (!G.flags.guandu && G.year === 200 && G.month >= 2) {
      const a = facOf('조조'), b = facOf('원소');
      if (a >= 0 && b >= 0 && Game.facCities(a).some(c => CITIES[c.id].adj.some(j => Game.C(j).f === b))) {
        G.flags.guandu = 1; Game.addHost(a, b, 40); Game.breakAlly(a, b);
        if (H) { Audio8.play('event'); await UI.msg('하북의 원소가 대군을 일으켜 남하를 준비하고 있습니다. 조조 역시 관도에 진을 쳤습니다.\n천하의 향방을 가를 결전이 다가옵니다! (양 세력 적대 상승)', { img: 'guandu' }); }
      }
    }
    // 조조 위왕 (216년~): 조조가 군주이고 6개 도시 이상
    { const cc = facOf('조조');
      if (cc >= 0 && !G.flags.weiwang && G.year >= 216 && Game.facCities(cc).length >= 6 && (G.emperorTitle[cc] || 0) < 7) {
        G.flags.weiwang = 1; G.emperorTitle[cc] = 7; for (const o of Game.facOffs(cc)) o.loy = Math.min(100, o.loy + 5); G.fame[cc] = (G.fame[cc] || 0) + 10;
        if (H) { Audio8.play('event'); await UI.msg('조조가 위왕(魏王)에 봉해졌습니다.\n구석(九錫)의 예까지 받으니 그 권세가 천자를 넘어선다는 말이 돕니다. (관직: 왕, 충성 상승)', { img: 'weiwang', o: byName('조조') }); }
      } }
    // 유비 한중왕 (219년~): 유비가 한중을 차지
    { const lf = facOf('유비'), hz = CITIES.findIndex(c => c.n === '한중');
      if (lf >= 0 && !G.flags.hanzhong && G.year >= 219 && hz >= 0 && Game.C(hz).f === lf && (G.emperorTitle[lf] || 0) < 7) {
        G.flags.hanzhong = 1; G.emperorTitle[lf] = 7; for (const o of Game.facOffs(lf)) { o.loy = Math.min(100, o.loy + 6); o.tr = Math.min(100, (o.tr || 0) + 5); } G.fame[lf] = (G.fame[lf] || 0) + 10;
        if (H) { Audio8.play('event'); await UI.msg('한중을 평정한 유비가 신하들의 추대로 한중왕에 올랐습니다.\n다섯 맹장을 오호대장군으로 세우니 군의 사기가 하늘을 찌릅니다. (관직: 왕, 충성·훈련 상승)', { img: 'hanzhong', o: byName('유비') }); }
      } }
    // 정군산: 218년~, 유비 세력이 한중 인접 도시를 가지고 황충이 휘하일 때 (1회)
    { const lf = facOf('유비'), hz = CITIES.findIndex(c => c.n === '한중'), hc = byName('황충');
      if (lf >= 0 && !G.flags.dingjun && G.year >= 218 && hz >= 0 && hc && hc.st === 'serve' && hc.f === lf && (Game.C(hz).f === lf || CITIES[hz].adj.some(j => Game.C(j).f === lf))) {
        G.flags.dingjun = 1; hc.w = Math.min(100, hc.w + 2); hc.merit = (hc.merit || 0) + 30; hc.loy = Math.min(100, hc.loy + 10); G.fame[lf] = (G.fame[lf] || 0) + 4;
        if (H) { Audio8.play('event'); await UI.msg('정군산 싸움에서 백발의 노장 황충이 앞장서 적진을 꿰뚫었습니다.\n"늙었다고 얕보지 마라!" 그 기세에 군의 사기가 크게 올랐습니다. (황충 무력 +2)', { img: 'bridge_roar', o: hc }); } } }
    // 사마의 출사 (208년~): 조조 세력이 있을 때
    { const sm = byName('사마의'), cf = facOf('조조');
      if (!G.flags.simayi && sm && cf >= 0 && G.year >= 208 && (sm.st === 'hidden' || sm.st === 'free')) {
        G.flags.simayi = 1; const home = Game.facCities(cf)[0].id;
        if (Game.F(cf).human) { sm.st = 'free'; sm.f = -1; sm.city = home;
          if (H) { Audio8.play('event'); await UI.msg('하내 사마씨 집안의 둘째, 사마의가 ' + CITIES[home].n + '에 머물고 있다는 소식입니다.\n병을 핑계로 벼슬을 마다해 왔으나, 정성을 다하면 마음을 돌릴지도 모릅니다. (등용 가능)', { img: 'simayi', o: sm }); } }
        else { sm.st = 'serve'; sm.f = cf; sm.city = home; sm.loy = 75; sm.by = -1;
          if (H) { Audio8.play('event'); await UI.msg('거듭된 부름에 사마의가 마침내 조조 진영에 출사했습니다.\n속을 알 수 없는 이 책사가 훗날 천하를 뒤흔들게 됩니다.', { img: 'simayi', o: sm }); } }
      } }
    // 동작대 완공 (210년~): 조조
    { const cf = facOf('조조');
      if (cf >= 0 && !G.flags.tongque && G.year >= 210 && G.month >= 3) { G.flags.tongque = 1; G.fame[cf] = (G.fame[cf] || 0) + 8; for (const o of Game.facOffs(cf)) o.loy = Math.min(100, o.loy + 4);
        if (H) { Audio8.play('event'); await UI.msg('업성의 장하 강가에 동작대가 완공되었습니다.\n조조가 문무백관을 모아 큰 잔치를 여니, 시인들이 다투어 시를 지어 바칩니다. (명성 +8, 충성 상승)', { img: 'tongque', o: byName('조조') }); } } }
    // 조조 사망 (220년~)
    { const cc = byName('조조');
      if (!G.flags.caodeath && cc && cc.st === 'serve' && cc.role === 'r' && G.year >= 220 && chance(.5)) { G.flags.caodeath = 1;
        if (H) { Audio8.play('event'); await UI.msg('낙양에서 조조가 병석에 누웠습니다.\n아들들과 중신들을 불러 뒷일을 당부한 뒤, 난세의 간웅은 조용히 눈을 감았습니다.', { img: 'caodeath', o: cc }); }
        await Game.killOfficer(cc, '병사', false); } }
    // 강유 투항 (228년~): 제갈량 세력이 강유가 있는 도시와 맞닿음
    { const gw = byName('강유'), kl = byName('제갈량');
      if (!G.flags.jiangwei && gw && kl && G.year >= 228 && gw.st === 'serve' && kl.st === 'serve' && kl.f >= 0 && gw.f !== kl.f && gw.role !== 'r' && !Game.isAlly(gw.f, kl.f)) {
        const dst = [gw.city, ...CITIES[gw.city].adj].map(j => j).find(j => Game.C(j).f === kl.f);
        if (dst !== undefined && chance(.6)) { G.flags.jiangwei = 1; const from = gw.f;
          Cmd.join(gw, kl.f, dst, 90);
          if (H) { Audio8.play('event'); await UI.msg('제갈량의 계책에 걸려 돌아갈 곳을 잃은 천수의 젊은 장수 강유가, 그의 인품에 감복하여 투항했습니다.\n「평생 배운 것을 전해 줄 사람을 얻었다」며 제갈량이 크게 기뻐합니다. (' + Game.fname(from) + ' → ' + Game.fname(kl.f) + ')', { img: 'jiangwei', o: gw }); } } } }
    // 이궁의 변 (241년~): 늙은 손권의 후계 다툼
    { const sq = byName('손권');
      if (!G.flags.ergong && sq && sq.st === 'serve' && sq.role === 'r' && G.year >= 241 && Game.age(sq) >= 59) { G.flags.ergong = 1; const f = sq.f;
        for (const o of Game.facOffs(f)) if (o.role !== 'r') o.loy = Math.max(10, o.loy - rnd(5, 12)); G.fame[f] = Math.max(0, (G.fame[f] || 0) - 5);
        if (H) { Audio8.play('event'); await UI.msg('늙은 손권이 태자와 노왕 사이에서 후계를 정하지 못하자, 신하들이 두 편으로 갈라져 서로를 헐뜯기 시작했습니다.\n이궁의 변 — 오나라 조정이 흔들립니다. (전 장수 충성 하락)', { img: 'ergong', o: sq }); } } }
    // 고평릉 사변 (249년~): 사마의가 조씨 군주 아래 있을 때 실권 장악
    { const sm = byName('사마의');
      if (!G.flags.gaoping && sm && sm.st === 'serve' && sm.role !== 'r' && sm.f >= 0 && G.year >= 249) { const f = sm.f, ru = O(Game.F(f).ruler);
        if (ru.n[0] === '조') { G.flags.gaoping = 1;
          if (!Game.F(f).human) { ru.role = 'g'; sm.role = 'r'; Game.F(f).ruler = sm.id; sm.loy = 100; MapView.invalidate();
            if (H) { Audio8.play('event'); await UI.msg('황제가 선대의 능에 참배하러 성을 비운 틈에, 병을 핑계로 물러나 있던 사마의가 군사를 일으켜 도성을 장악했습니다!\n고평릉 사변 — 이제 ' + Game.fname(f) + '의 실권은 사마씨에게 넘어갔습니다.', { img: 'gaoping', o: sm }); } }
          else { sm.loy = Math.min(sm.loy, 45); if (H) { Audio8.play('event'); await UI.msg('사마의가 병을 핑계로 집에 들어앉았지만, 그의 집에 드나드는 장수들이 부쩍 늘었다는 보고입니다.\n주군, 사마의의 충성이 크게 떨어졌습니다. 경계하십시오.', { img: 'gaoping', o: sm }); } } } } }
    // 화용도: 적벽 이후 조조가 살아 있고 관우가 유비 세력에 있을 때 (1회)
    { const cc = byName('조조'), gy = byName('관우'), lb = byName('유비');
      if (G.flags.chibi && !G.flags.huarong && cc && cc.st === 'serve' && gy && lb && gy.st === 'serve' && lb.st === 'serve' && gy.f === lb.f && gy.f !== cc.f) { G.flags.huarong = 1; G.fame[gy.f] = (G.fame[gy.f] || 0) + 5; gy.merit = (gy.merit || 0) + 20;
        if (H) { Audio8.play('event'); await UI.msg('적벽에서 패한 조조가 화용도의 좁은 길로 달아나다 관우와 마주쳤습니다.\n옛 은혜를 떠올린 관우는 말머리를 돌려 길을 열어 주었습니다... (' + Game.fname(gy.f) + ' 명성 +5)', { img: 'huarong', o: gy }); } } }
    // 한 왕조 멸망 (220년~): 천자 도시 소유 세력 군주가 황제로 즉위
    if (!G.flags.hanEnd && G.emperor >= 0 && G.year >= 220) {
      const ef = Game.C(G.emperor).f;
      if (ef >= 0 && !Game.F(ef).human) {
        G.flags.hanEnd = 1; const ru = O(Game.F(ef).ruler); G.emperorTitle[ef] = 8; G.emperor = -1;
        if (H) { Audio8.play('enthrone'); UI.flash('crown'); await UI.msg('천자가 ' + ru.n + '에게 선양하니, 4백 년 한 왕조가 막을 내렸습니다.\n' + ru.n + josa(ru.n, '이/가').slice(ru.n.length) + ' 황제로 즉위했습니다.', { img: 'coronation', o: ru }); }
      }
    }
    // 컴퓨터 군주의 칭제: 한 멸망 후 유비(221~)·손권(229~), 또는 15개 도시 이상
    for (const fx of G.factions) {
      if (!fx.alive || fx.human || (G.emperorTitle[fx.id] || 0) >= 8) continue;
      const ru = O(fx.ruler); const nc = Game.facCities(fx.id).length;
      const hist = G.flags.hanEnd && ((ru.n === '유비' && G.year >= 221) || (ru.n === '손권' && G.year >= 229) || (ru.n === '유선' && G.year >= 223));
      if (hist || (nc >= 15 && G.year >= 200 && G.emperor < 0)) {
        G.emperorTitle[fx.id] = 8; for (const o of Game.facOffs(fx.id)) o.loy = Math.min(100, o.loy + 8);
        for (const h of G.humans) if (Game.alive(h)) Game.addHost(fx.id, h, 10);
        if (H) { Audio8.play('event'); await UI.msg(ru.n + josa(ru.n, '이/가').slice(ru.n.length) + ' 스스로 황제의 자리에 올랐습니다!', { img: ru.n === '손권' ? 'wuemperor' : ru.n === '유비' ? 'hanzhong' : 'coronation', o: ru }); }
      }
    }
    // 플레이어의 칭제 제안: 23개 도시(절반) 이상 & 천자 부재 또는 천자 도시 보유
    for (const h of G.humans) {
      if (!Game.alive(h) || (G.emperorTitle[h] || 0) >= 8 || G.flags['askEmp' + h] === G.year) continue;
      const nc = Game.facCities(h).length;
      if (nc >= 23 && (G.emperor < 0 || Game.C(G.emperor).f === h)) {
        G.flags['askEmp' + h] = G.year; const ru = O(Game.F(h).ruler);
        if (await UI.confirm('신하들이 ' + ru.n + ' 님께 황제 즉위를 간청하고 있습니다. 즉위하시겠습니까?\n(무장 충성↑, 매력↑ / 타국 적대↑)', { o: ru, yes: '즉위', no: '사양' })) {
          G.emperorTitle[h] = 8; G.emperor = -1; G.flags.hanEnd = 1; for (const o of Game.facOffs(h)) o.loy = Math.min(100, o.loy + 10);
          for (const fx of G.factions) if (fx.alive && fx.id !== h) Game.addHost(h, fx.id, 15);
          Audio8.play('event'); await UI.msg(ru.n + ' 황제 폐하 만세! 새 왕조가 열렸습니다.', { img: 'coronation', o: ru });
        }
      }
    }
    // 여포의 배신: 189~191년, 여포가 동탁 이외의 세력에 있고 동탁이 군주
    if (!G.flags.lubu && G.year <= 191 && dz && dz.st === 'serve' && dz.role === 'r' && lb && lb.st === 'serve' && lb.f !== dz.f && lb.role !== 'r' && chance(.35)) {
      G.flags.lubu = 1; const oldF = lb.f; const sol = lb.sol; Cmd.join(lb, dz.f, dz.city, 75); lb.sol = sol;
      const red = ITEMS.findIndex(it => it.n === '적토마'); if (red >= 0 && G.items[red].owner < 0) { G.items[red].owner = lb.id; lb.item = red; }
      if (H) { Audio8.play('event'); await UI.msg('동탁이 보낸 명마와 황금에 마음이 흔들린 여포가 ' + Game.fname(oldF) + '을(를) 배신하고 동탁에게 투항했습니다!', { img: 'lubu_betray', o: lb }); }
    }
    // 손책의 죽음: 200년 4월, 사냥 중 자객의 습격
    const sc2 = byName('손책');
    if (!G.flags.sunce && sc2 && (sc2.st === 'serve' || sc2.st === 'free') && G.year === 200 && G.month >= 4) {
      G.flags.sunce = 1; const hum = sc2.f >= 0 && Game.F(sc2.f).human;
      if (H) { Audio8.play('event'); await UI.msg('사냥에 나선 손책이 옛 원한을 품은 자객들의 화살에 맞아 쓰러졌습니다...\n「내정은 장소에게, 외정은 주유에게 물어라」', { img: 'sunce_death', o: sc2 }); }
      await Game.killOfficer(sc2, '병사', false);
    }
    // 관우 천리행: 관우가 유비와 다른 세력에 있고 유비가 살아 있으면 형을 찾아 떠난다
    const gy = byName('관우'), lbei = byName('유비');
    if (!G.flags.qianli && gy && lbei && gy.st === 'serve' && lbei.st === 'serve' && gy.f !== lbei.f && gy.role !== 'r' && chance(.3)) {
      G.flags.qianli = 1; const oldF = gy.f; const dest = lbei.city; let allow = true;
      if (Game.F(oldF).human) allow = await UI.confirm('관우가 주군께 받은 금은보화를 봉인해 두고 작별을 고합니다.\n「형님 유비의 소식을 들었습니다. 떠나게 해 주십시오.」\n보내 주시겠습니까? (막아도 떠나지만, 보내 주면 다른 무장들이 감복합니다)', { o: gy, yes: '보내 준다', no: '막는다' });
      const sol = gy.sol; Cmd.join(gy, lbei.f, dest, 100); gy.sol = Math.floor(sol * (allow ? 1 : .5));
      if (allow) { for (const o of Game.facOffs(oldF)) if (o.giri > 70) o.loy = Math.min(100, o.loy + 3); } else { Game.addHost(oldF, lbei.f, 10); }
      if (H) { Audio8.play('event'); await UI.msg('관우가 다섯 관문을 지나며 여섯 장수를 베고, 천 리 길을 달려 ' + CITIES[dest].n + '의 유비와 재회했습니다!', { img: 'guanyu_ride', o: gy }); }
    }
    // 반동탁 연합: 190년 1~3월, 동탁이 군주이면 제후들이 동맹
    if (!G.flags.coalition && dz && dz.st === 'serve' && dz.role === 'r' && G.year === 190 && G.month <= 3) {
      G.flags.coalition = 1; const dzf = dz.f;
      const mem = G.factions.filter(x => x.alive && x.id !== dzf && Game.facCities(x.id).length && (Game.O(x.ruler).c >= 60 || x.human)).map(x => x.id);
      for (const a of mem) { Game.addHost(a, dzf, 40); for (const b of mem) if (a < b && !Game.F(a).human && !Game.F(b).human) Game.setAlly(a, b, 12); }
      const leader = facOf('원소') >= 0 ? O(G.factions[facOf('원소')].ruler) : null;
      if (H) { Audio8.play('event'); await UI.msg('동탁의 폭정을 참다 못한 제후들이 ' + (leader ? leader.n + '을(를) 맹주로 ' : '') + '반동탁 연합군을 결성했습니다!\n연합 제후들은 1년간 서로 동맹을 맺고, 동탁에 대한 적대가 크게 올랐습니다.', { img: 'coalition', o: leader || undefined }); }
    }
    // 천자의 토벌 칙명: 196~219년, 매년 3월 (확률) — 천자를 모신 세력이 도시 20% 이상의 가장 큰 컴퓨터 세력을 역적으로 지목
    if (G.month === 3 && G.emperor >= 0 && G.year >= 196 && G.year < 220 && (G.flags.edict || 0) < G.year - 1 && chance(.4)) {
      const hf = Game.C(G.emperor).f, nc = G.cities.length;
      if (hf >= 0) {
        const rivals = G.factions.filter(x => x.alive && x.id !== hf && !x.human && !x.tribe && Game.facCities(x.id).length / nc >= .2 && !Game.isAlly(hf, x.id)).sort((a, b) => Game.facCities(b.id).length - Game.facCities(a.id).length);
        if (rivals.length) {
          const tg = rivals[0]; G.flags.edict = G.year; Game.addHost(hf, tg.id, 25);
          if (H) { Audio8.play('event'); const emp = O(Game.F(hf).ruler); await UI.msg('천자의 조서가 내렸습니다!\n「' + Game.fname(tg.id) + '은(는) 황실을 업신여기는 역적이니, 제후들은 힘을 모아 토벌하라」\n(' + Game.fname(hf) + '과(와) ' + Game.fname(tg.id) + '의 적대가 크게 올랐습니다)', { img: 'emperor', o: emp }); }
        }
      }
    }
    // 맥성의 비극: 219년 12월, 컴퓨터 세력의 관우가 손권과 갈라서 있으면 맥성에서 최후를 맞음
    if (!G.flags.maicheng && G.year === 219 && G.month === 12) {
      const g0 = byName('관우'), sq = facOf('손권');
      if (g0 && g0.st === 'serve' && g0.role !== 'r' && g0.f >= 0 && !Game.F(g0.f).human && sq >= 0 && sq !== g0.f) {
        G.flags.maicheng = 1;
        if (H) { Audio8.play('event'); await UI.msg('형주를 지키던 관우가 여몽의 기습에 퇴로를 잃고 맥성으로 쫓겼습니다.\n끝내 사로잡힌 관우는 의를 굽히지 않고 최후를 맞았습니다...', { img: 'death', o: g0 }); }
        await Game.killOfficer(g0, '처형', false);
        Game.addHost(g0.f, sq, 40);
      }
    }
    // 이릉: 222년~, 관우가 죽고 유비·손권이 모두 군주
    const gyu = byName('관우');
    if (!G.flags.yiling && G.year >= 221 && facOf('유비') >= 0 && facOf('손권') >= 0 && (!gyu || gyu.st === 'dead')) {
      G.flags.yiling = 1; const a = facOf('유비'), b = facOf('손권'); Game.breakAlly(a, b); Game.addHost(a, b, 60);
      if (H) { Audio8.play('event'); await UI.msg('의형제 관우의 원수를 갚겠다며 유비가 대군을 일으켜 동오 정벌에 나섰습니다!\n(유비·손권 적대 최대) — 수비측에 육손이 있으면 화공을 조심하십시오.', { img: 'yiling', o: byName('유비') }); }
    }
    // 오장원: 234년~, 제갈량과 사마의가 서로 다른 세력
    const kl2 = byName('제갈량'), smy = byName('사마의');
    if (!G.flags.wuzhang && G.year >= 234 && kl2 && smy && kl2.st === 'serve' && smy.st === 'serve' && kl2.f !== smy.f && G.month >= 8) {
      G.flags.wuzhang = 1;
      if (H) { Audio8.play('event'); await UI.msg('오장원에서 사마의와 대치하던 제갈량이 병이 깊어졌습니다...\n추풍오장원, 가을바람 속에 큰 별이 떨어집니다.', { img: 'wuzhang', o: kl2 }); }
      await Game.killOfficer(kl2, '병사', H);
      for (const o of Game.facOffs(smy.f)) o.loy = Math.min(100, o.loy + 2);
    }
    // 남만 침공: 223년~ 매년 봄, 남중 도시를 가진 세력에 남만이 쳐들어옴
    if (G.year >= 223 && G.month === 3 && (G.flags.nanman || 0) < G.year && !(G.flags.meng >= 7) && chance(.5)) {
      const mhF = (byName('맹획') || {}).f; const south = ['운남', '건녕', '영창', '장가', '교지'].map(n => CITIES.findIndex(c => c.n === n)).filter(i => i >= 0 && Game.C(i).f >= 0 && !(Game.F(Game.C(i).f).tribe) && Game.C(i).f !== (byName('맹획') && byName('맹획').role === 'r' ? mhF : -2));
      if (south.length) {
        G.flags.nanman = G.year; const ci = pick(south), c = Game.C(ci);
        c.loy = Math.max(0, c.loy - 15); c.rice = Math.floor(c.rice * .7); for (const o of Game.serving(ci)) o.sol = Math.floor(o.sol * .85);
        const mh = byName('맹획'); if (mh && (mh.st === 'hidden' || mh.st === 'unborn')) { mh.st = 'free'; mh.city = ci; }
        if (H && Game.F(c.f).human) { Audio8.play('event'); await UI.msg('남만왕 맹획이 코끼리 부대와 등갑병을 이끌고 ' + CITIES[ci].n + '을(를) 침범했습니다!\n(민충·군량·병사 감소. 맹획을 일곱 번 사로잡으면 남만이 복종합니다)', { img: 'nanman', o: mh || undefined }); }
      }
    }
    // 북벌: 제갈량이 군사(軍師)이고 위(조씨)와 접경하면 사기 상승 연출 (227년~ 1회)
    if (!G.flags.beifa && G.year >= 227) {
      const kl = byName('제갈량'); if (kl && kl.st === 'serve' && kl.f >= 0) { const f = kl.f; const wei = facOf('조비') >= 0 ? facOf('조비') : facOf('조예'); if (wei >= 0 && wei !== f) { G.flags.beifa = 1; for (const o of Game.facOffs(f)) o.tr = Math.min(100, o.tr + 5); Game.addHost(f, wei, 20); if (H && Game.F(f).human) { Audio8.play('event'); await UI.msg('제갈량이 출사표를 올리고 북벌을 결의했습니다. 전군의 훈련이 올랐습니다.', { img: 'beifa', o: kl }); } } }
    }
    // 적벽: 208~209년, 조조 세력이 손권 세력과 인접한 수로 도시를 공격할 때 연출 (전투 측에서 처리)
    // 손책의 강동 평정: 194년 시나리오 손책이 원술 휘하가 아닐 때 장수 합류
    if (!G.flags.taoyuan && G.year >= 207 && G.month === 1) {
      G.flags.taoyuan = 1;
    }
  }
  // 전투 직전 역사 이벤트: 적벽 화공 / 장판파 / 합비
  async function battle(attF, defF, tgt, offs, defs, naval, show) {
    const G = Game.G; const res = {}; const cn = CITIES[tgt].n;
    const has = (list, n) => list.some(o => o.n === n);
    const attRu = Game.O(Game.F(attF).ruler);
    // 적벽: 208~210년, 조조군의 수상 공격, 수비측에 주유·황개·제갈량·노숙 중 누군가
    if (!G.flags.chibi && naval && G.year >= 207 && G.year <= 210 && (attRu.n === '조조' || has(offs, '조조')) && Game.serving(tgt).concat(defs).some(o => ['주유', '황개', '제갈량', '노숙'].includes(o.n))) {
      G.flags.chibi = 1; res.chibi = true;
      if (show) { Audio8.play('event'); await UI.msg('장강 위에 때아닌 동남풍이 불기 시작했다...\n황개의 거짓 항복선이 불을 뿜으며 쇠사슬로 묶인 조조의 대선단에 돌진한다!\n적벽대전!', { img: 'chibi_fire' }); }
    }
    // 장판파: 조조군이 공격, 수비측에 장비 또는 조운
    if (!G.flags.changban && G.year >= 206 && G.year <= 212 && (attRu.n === '조조') && (has(defs, '장비') || has(defs, '조운'))) {
      G.flags.changban = 1; const hero = defs.find(o => o.n === '장비') || defs.find(o => o.n === '조운');
      hero.tr = Math.min(100, hero.tr + 20); offs.forEach(o => o.tr = Math.max(10, o.tr - 10));
      if (show) { Audio8.play('event'); await UI.msg('장판교 위에 ' + hero.n + josa(hero.n, '이/가').slice(hero.n.length) + ' 홀로 버티고 서서 크게 호령했다!\n조조군이 겁을 먹고 주춤한다. (' + hero.n + ' 훈련 +20, 공격군 훈련 -10)', { img: 'changban', o: hero }); }
    }
    // 합비: 장료가 합비를 지킬 때 손권군의 공격
    if (!G.flags.hefei && (cn === '합비' || cn === '수춘') && has(defs, '장료') && (attRu.n === '손권' || attRu.n === '손책')) {
      G.flags.hefei = 1; offs.forEach(o => o.tr = Math.max(10, o.tr - 15)); const zl = defs.find(o => o.n === '장료'); zl.tr = Math.min(100, zl.tr + 15);
      if (show) { Audio8.play('event'); await UI.msg('장료가 정예 8백 기를 이끌고 동이 트자마자 적진으로 돌격했다!\n강동 병사들이 공포에 떤다. (공격군 훈련 -15)', { img: 'hefei', o: zl }); }
    }
    // 가정: 마속이 장합(또는 사마의)과 맞붙음
    const ms = offs.concat(defs).find(o => o.n === '마속');
    if (!G.flags.jieting && ms && G.year >= 225 && (has(offs.includes(ms) ? defs : offs, '장합') || has(offs.includes(ms) ? defs : offs, '사마의'))) {
      G.flags.jieting = 1; ms.tr = Math.max(10, ms.tr - 25); ms.sol = Math.floor(ms.sol * .8);
      if (show) { Audio8.play('event'); await UI.msg('마속이 지시를 어기고 산 위에 진을 쳤다가 물길을 끊겼습니다!\n가정의 패배... (마속 부대 훈련 -25, 병사 -20%)', { img: 'jieting', o: ms }); }
    }
    // 이릉의 화공: 유비군이 공격, 수비측에 육손
    if (!G.flags.yilingFire && G.flags.yiling && attRu.n === '유비' && has(defs, '육손')) {
      G.flags.yilingFire = 1; res.chibi = true;
      if (show) { Audio8.play('event'); await UI.msg('7백 리에 걸쳐 늘어선 유비군의 진영에 육손이 불을 놓았습니다! 이릉의 화공!', { img: 'yiling', o: defs.find(o => o.n === '육손') }); }
    }
    return res;
  }
  return { check, battle };
})();
