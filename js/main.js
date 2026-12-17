'use strict';
// ===== 저장/불러오기 =====
const Save = (() => {
  const KEY='sam3pwa_slot_',slots=['auto',1,2,3,4,5], backup='auto_backup';
  const readSlot=slot=>{try{const raw=localStorage.getItem(KEY+slot);return raw?SaveFormat.read(raw):null;}catch(e){return null;}};
  function meta(G){const hs=G.humans.filter(h=>G.factions[h].alive).map(h=>G.offs[G.factions[h].ruler].n);return {y:G.year,m:G.month,scen:G.scen,who:hs.join('·')||'-',t:Date.now()};}
  function save(slot,silent){try{const raw=SaveFormat.write(Game.G,meta(Game.G));if(slot==='auto'){const prev=readSlot('auto');if(prev){try{localStorage.setItem(KEY+backup,JSON.stringify(prev));}catch(e){console.warn('자동저장 백업 공간 부족',e);}}}localStorage.setItem(KEY+slot,raw);if(!silent)UI.toast('저장했습니다 ('+(slot==='auto'?'자동':slot+'번')+')');return true;}catch(e){console.warn('저장 실패',e);if(!silent)UI.toast('저장 실패: '+e.message);return false;}}
  function list(){return [...slots,backup].map(slot=>{const d=readSlot(slot);let present=false;try{present=localStorage.getItem(KEY+slot)!==null;}catch(e){}return {slot,meta:d?d.meta:null,broken:present&&!d};});}
  const label=s=>(s.slot==='auto'?'자동저장':s.slot===backup?'직전 자동저장 백업':s.slot+'번')+(s.meta?'  '+s.meta.y+'년 '+s.meta.m+'월 '+s.meta.who:s.broken?'  (손상됨)':'  (비어 있음)');
  function load(slot){const d=readSlot(slot);if(!d){UI.toast('저장 파일이 없거나 손상되었습니다');return false;}Game.stopLoop();if(Main.turnActive)Main.endTurn(true);UI.closeAll();Game.G=d.G;Game.lastHuman=-1;MapView.invalidate();setTimeout(()=>Game.run(),50);return true;}
  async function saveMenu(){const v=await UI.menu('저장할 슬롯',list().filter(s=>typeof s.slot==='number').map(s=>({label:label(s),value:s.slot})),{cols:1});if(v){const old=list().find(s=>s.slot===v);if((old.meta||old.broken)&&!await UI.confirm(v+'번 슬롯에 덮어씁니까?'))return;save(v);}}
  async function loadMenu(){const v=await UI.menu('불러올 슬롯',list().map(s=>({label:label(s),value:s.slot,disabled:!s.meta})),{cols:1});return v?load(v):false;}
  async function exportMenu(){const v=await UI.menu('내보낼 저장 파일',list().map(s=>({label:label(s),value:s.slot,disabled:!s.meta})),{cols:1});if(!v)return;const d=readSlot(v);if(!d)return;const blob=new Blob([SaveFormat.write(d.G,d.meta)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a',{href:url,download:'sam3-'+d.meta.y+'-'+d.meta.m+'-'+v+'.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);UI.toast('저장 파일 내보내기');}
  async function importFile(file){try{if(!file||file.size>SaveFormat.limit)throw Error('파일 크기 초과');const d=SaveFormat.read(await file.text());const v=await UI.menu('가져올 슬롯',list().filter(s=>typeof s.slot==='number').map(s=>({label:label(s),value:s.slot})),{cols:1,text:d.meta.y+'년 '+d.meta.m+'월 · '+d.meta.who});if(!v)return;const old=list().find(s=>s.slot===v);if((old.meta||old.broken)&&!await UI.confirm(v+'번 슬롯의 저장을 교체합니까?'))return;localStorage.setItem(KEY+v,SaveFormat.write(d.G,d.meta));UI.toast('가져오기 완료 · '+v+'번 슬롯에서 불러오세요');}catch(e){UI.toast('가져오기 실패: '+e.message);}}
  function importMenu(){const i=el('input',{type:'file',accept:'.json,application/json',style:{position:'fixed',left:'-9999px'}});i.addEventListener('change',()=>{const f=i.files[0];i.remove();if(f)importFile(f);},{once:true});i.addEventListener('cancel',()=>i.remove(),{once:true});document.body.append(i);i.click();}
  const any=()=>list().some(s=>s.meta);
  return {save,load,saveMenu,loadMenu,exportMenu,importMenu,any,list};
})();

// ===== 메인: 화면 전환·타이틀·시나리오·지도 화면 =====
const Main = (() => {
  let storedSettings = {}; try { storedSettings = JSON.parse(localStorage.getItem('sam3pwa_settings') || '{}') || {}; } catch (e) { console.warn('설정 복구', e); }
  const settings = Object.assign({ bgm: 50, sfx: 70, msg: 2, bspeed: 2, classicUI: false }, storedSettings);
  const applyTheme = () => document.documentElement.classList.toggle('modern-ui', !settings.classicUI);
  applyTheme();
  // 저사양 기기 자동 감지 (처음 한 번)
  if (settings.lowfx === undefined) settings.lowfx = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2;
  function applyLowfx() { document.documentElement.classList.toggle('lowfx', !!settings.lowfx); }
  applyLowfx();
  function longPress(b,fn){UI.longPress(b,fn);}
  if (!settings.v2) { if (settings.bspeed === 1) settings.bspeed = 2; settings.v2 = 1; }
  const saveSettings=()=>{try{localStorage.setItem('sam3pwa_settings',JSON.stringify(settings));}catch(e){console.warn('설정 저장 불가',e);}Audio8.setVol(settings.bgm/100,settings.sfx/100);UI.msgSpeed=settings.msg;};
  let turnRes = null, curCity = -1, busy = false, deferredPrompt = null, seasonSeen = -1;
  // 53차: 계절이 바뀌는 달(3·6·9·12월)의 첫 화면에 계절 안내 알림을 한 번 띄운다. 문구는 실제 전투 규칙(날씨 확률·불길)과 맞춘다
  const SEASON_NOTE = { 봄: '봄이 왔습니다 — 꽃샘 날씨와 안개가 끼는 날이 있어 원거리 공격이 약해질 수 있습니다.', 여름: '여름이 되었습니다 — 장마철입니다. 남방과 중원은 비가 잦아 이동이 느려지고 원거리 공격이 약해지지만 불길은 꺼집니다.', 가을: '가을이 되었습니다 — 맑은 날이 많고 마른 풀밭은 불이 잘 붙습니다. 화계를 쓰거나 당할 때 조심하십시오.', 겨울: '겨울이 되었습니다 — 북방은 눈이 잦아 이동이 둔해지고 원거리 공격이 약해집니다. 남방은 따뜻합니다.' };
  // 57차: 첫 플레이 안내 — 새 게임의 처음 14턴 안에서만, 튜토리얼에 없는 요령을 한 번에 하나씩 알림(G.tips에 본 번호 기록, 설정에서 끌 수 있음)
  const FIRST_TIPS = [[1, '첫 달 요령: [내정]으로 개간·상업을 올리고 [군사]→징병으로 병력을 모으십시오. 명령 하나마다 무장 한 명의 행동이 쓰입니다(정보 창의 「행동가능」).'], [2, '인재가 모자라면 [인사]→탐색으로 재야 인재를 찾아 등용하십시오. 새로 들어온 무장은 [포상]으로 충성을 다져 두면 좋습니다.'], [3, '[외교]→동맹으로 이웃과 손잡으면 후방이 든든합니다. 다만 동맹을 깨면 신의를 잃고 상대의 원한이 쌓입니다(풀려면 외교 → 화해 사절).'], [4, '출진 전에 [정보]→도시 일람으로 적 도시의 병력·방어를 살피십시오. 밀정은 [계략]에서 심을 수 있습니다.'], [5, '도시가 늘면 [위임]으로 내정·징병을 맡길 수 있습니다. 도시를 탭하면 정보 창 맨 아래에 이달 전투 날씨 확률이 보입니다.'], [7, '금은 1월, 쌀은 9월에 거두어집니다. 쌀이 모자라면 [상인]에서 사고팔 수 있습니다.'], [9, '[시스템]→저장으로 언제든 저장할 수 있습니다. 이 안내는 시스템→설정의 「첫 플레이 안내」에서 끌 수 있습니다.']];
  // 58차: 막힐 만한 때의 상황별 조언 — 폭동 위험·군량 부족·금 바닥·무장이 몇 달째 놀 때만, 한 턴에 하나, 전체 4턴에 한 번·같은 종류는 6~10턴에 한 번(G.sit에 마지막 턴 기록). 「첫 플레이 안내」 설정으로 함께 끈다
  let situTc = -1;
  function situTip(G) {
    if (!(turnRes && Main.settings && Main.settings.tips !== false) || !G.humans.length || situTc === G.turnCount) return null;
    situTc = G.turnCount; G.sit = G.sit || {}; const h = G.humans[0], mine = Game.facCities(h); if (!mine.length) return null;
    if (G.sit._any !== undefined && G.sit._any + 4 > G.turnCount) return null; // 어떤 종류든 4턴에 한 번까지
    const cool = (k, n) => (G.sit[k] === undefined || G.sit[k] + n <= G.turnCount), pick = (k, text, cid) => { G.sit[k] = G.turnCount; G.sit._any = G.turnCount; return { k, text, cid: cid ?? -1 }; }, nm = c => CITIES[c.id].n;
    const riot = mine.filter(c => c.loy < 30).sort((a, b) => a.loy - b.loy)[0];
    if (riot && cool('riot', 6)) return pick('riot', nm(riot) + '의 민충이 ' + Math.round(riot.loy) + '입니다. 15 아래로 떨어지면 폭동이 일어나 병력·금·방어를 잃습니다. [내정]의 시혜(쌀 분배)나 세율 인하로 달래십시오.', riot.id);
    const adv = mine.some(c => c.strat >= 0) && Main.settings.advice !== false;
    const low = !adv && mine.filter(c => Game.citySol(c.id) > 0 && c.rice < Game.citySol(c.id) / 50 * 6).sort((a, b) => a.rice - b.rice)[0];
    if (low && cool('rice', 6)) return pick('rice', nm(low) + '의 군량이 곧 바닥납니다(쌀 ' + low.rice.toLocaleString() + '). [상인]에서 쌀을 사들이거나 다른 도시에서 [군사]→수송으로 채우십시오.', low.id);
    const gold = mine.reduce((a, c) => a + c.gold, 0);
    if (gold < 300 && G.turnCount >= 2 && cool('gold', 8)) return pick('gold', '금이 바닥났습니다(전 도시 합계 ' + gold + '). 징병·내정·외교에는 금이 듭니다. [내정]→상업으로 수입을 늘리고, 남는 쌀은 [상인]에서 팔 수 있습니다(세금은 1월).', mine.slice().sort((a, b) => b.rice - a.rice)[0].id);
    if ((G.idleStreak || 0) >= 3 && cool('idle', 10)) { G.idleStreak = 0; return pick('idle', '몇 달째 대부분의 무장이 쉬고 있습니다. 무장마다 한 달에 명령 하나씩 내릴 수 있으니 [내정]·[군사]·[인사]로 일을 시키시고, 맡기려면 도시를 [위임]하십시오.', curCity); }
    return null;
  }
  // 59차: 조언 카드의 바로가기 버튼 — 해당 도시로 전환하고 기존 명령을 그대로 연다(차례가 아니면 안내만)
  const goCmd = (cid, f) => guard(async () => { if (!turnRes) { UI.toast('지금은 명령할 수 없습니다 — 차례가 오면 다시 눌러 주십시오'); return; } const c=Game.C(cid>=0?cid:curCity); if(!c||c.id!==Game.G.cur||c.f!==Game.viewF()||c.deleg){UI.toast('현재 차례인 직할 도시에서만 명령할 수 있습니다');return;} if(cid>=0)refresh(cid); await f(cid >= 0 ? cid : curCity); refresh(cid >= 0 ? cid : curCity); });
  function tipCard(st) {
    const h = Game.G.humans[0], id = st.cid, acts = [];
    if (st.k === 'riot') acts.push({ label: '시혜 (진압·구호)', fn: () => { const c = Game.C(id); if (c.deleg) UI.toast(CITIES[id].n + '은(는) 위임 도시입니다 — 위임을 풀면 직접 시혜할 수 있습니다'); else goCmd(id, i => Cmd.domestic(i, 'give')); } }, { label: '세율', fn: () => goCmd(id, i => Cmd.domestic(i, 'tax')) });
    else if (st.k === 'rice') acts.push({ label: '일괄 수송', fn: () => goCmd(-1, () => Cmd.bulkShip(h)) }, { label: '상인', fn: () => goCmd(id, i => Cmd.merchant(i)) });
    else if (st.k === 'gold') acts.push({ label: '상인 (쌀 팔기)', fn: () => goCmd(id, i => Cmd.merchant(i)) }, { label: '세율', fn: () => goCmd(id, i => Cmd.domestic(i, 'tax')) });
    else acts.push({ label: '내정 명령', fn: () => goCmd(-1, i => Cmd.domestic(i)) }, { label: '군사 명령', fn: () => goCmd(-1, i => Cmd.military(i)) });
    UI.tipCard(st.text, acts, 14000);
  }
  // 59차: 매달 초 「지난달 결산」 한 줄 — 지난 차례 시작 때의 금·쌀·병력·도시 수와 비교한 증감. 계절 안내·조언 카드·첫 플레이 안내가 있으면 그것을 먼저 보이고 이 줄은 5초 늦춘다. 설정에서 끈다
  let settleTc = -1;
  function settleNote(G, shown) {
    if (!turnRes || !G.humans.length || settleTc === G.turnCount) return; settleTc = G.turnCount;
    const mine = Game.facCities(G.humans[0]); if (!mine.length) return;
    const now = { tc: G.turnCount, gold: mine.reduce((a, c) => a + c.gold, 0), rice: mine.reduce((a, c) => a + c.rice, 0), sol: Game.facSol(G.humans[0]), nc: mine.length }, prev = G.mstat; G.mstat = now;
    if (!prev || prev.tc >= now.tc || now.tc - prev.tc > 2 || !Main.settings || Main.settings.settle === false) return;
    const sg = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString(), parts = [];
    parts.push('금 ' + sg(now.gold - prev.gold), '쌀 ' + sg(now.rice - prev.rice), '병력 ' + sg(now.sol - prev.sol)); if (now.nc !== prev.nc) parts.push('도시 ' + sg(now.nc - prev.nc));
    const tc = now.tc, text = '지난달 결산 — ' + parts.join(' · ');
    setTimeout(() => { if (Game.G === G && G.turnCount === tc && turnRes) UI.toast(text, 4200); }, shown ? 5200 : 350);
  }
  function firstTip(G) {
    if (!(turnRes && Main.settings && Main.settings.tips !== false) || G.turnCount > 14 || !G.humans.length) return null;
    G.tips = G.tips || []; const k = FIRST_TIPS.findIndex(([t], i) => t <= G.turnCount && !G.tips.includes(i)); if (k < 0) return null;
    G.tips.push(k); return FIRST_TIPS[k][1];
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; const b = $('#installBtn'); if (b) b.classList.remove('hidden'); });
  function screens(name) { for (const s of ['title', 'main', 'battle']) $('#' + s).classList.toggle('hidden', s !== name); }
  async function goFullscreen() {
    try { const d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' }); else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen(); } catch (e) { }
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) { }
  }
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
  function title() {
    screens('title'); UI.closeAll();
    const t = $('#title'); t.innerHTML = '';
    t.append(el('img',{class:'bg'+(settings.classicUI?' px':' titleart'),src:settings.classicUI?'assets/img/title.png':UXArt.url('intro-title-landscape'),alt:''}));
    const logo = el('div', { class: 'logo' },settings.classicUI?null:el('img',{class:'titleemblem',src:UXArt.url('intro-emblem'),alt:''}),el('div', { class: 't1' }, '천하쟁패록'), el('div', { class: 't2' }, '천하통일 · 삼국시대 전략'));
    t.classList.remove('title-ready');t.append(logo);
    const tap = el('button',{class:'btn gold tap',type:'button'},'시작하기');
    t.append(tap, el('div', { class: 'foot' }, '비공식 팬 제작 리메이크 · 모든 그래픽/음악은 새로 제작'));
    const inst = UI.btn('앱 설치', async () => {
      if (deferredPrompt) { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; inst.classList.add('hidden'); }
      else if (isIOS()) UI.msg('iPhone/iPad: Safari 하단의 [공유] 버튼 → [홈 화면에 추가]를 누르면 앱처럼 설치됩니다.\n(iOS는 완전 전체화면 대신 상태바 영역을 제외한 전체 화면으로 실행됩니다)');
      else UI.msg('브라우저 메뉴(⋮)에서 [앱 설치] 또는 [홈 화면에 추가]를 선택하십시오.');
    }, 'gold');
    inst.id = 'installBtn'; inst.classList.add('install'); if (standalone() || (!deferredPrompt && !isIOS())) inst.classList.add('hidden');
    t.append(inst);
    const start = async () => {
      t.onclick=null;
      Audio8.init(); saveSettings(); goFullscreen(); Audio8.play('title'); Audio8.sfx('gong');
      tap.remove();t.classList.add('title-ready');
      const m = el('div', { class: 'menu' },
        UI.btn('새 게임', () => guard(newGameFlow), 'gold'),
        UI.btn('이어하기',()=>guard(async()=>{if(!Save.any()){UI.toast('저장된 게임이 없습니다');return;}await Save.loadMenu();})),
        UI.btn('저장 가져오기', () => Save.importMenu()),
        ...(Save.any() ? [UI.btn('저장 내보내기', () => Save.exportMenu())] : []),
        UI.btn('설정', () => settingsMenu()),
        ...(hofLoad().length ? [UI.btn('명예의 전당', () => hofShow())] : []),
        UI.btn('전체화면', () => goFullscreen()));
      logo.append(m);
    };
    t.onclick=start;tap.addEventListener('click',e=>{e.stopPropagation();start();},{once:true});
  }
  async function newGameFlow() {
    // 시나리오 선택
    const sc = await new Promise(res => {
      const grid = el('div', { class: 'content', style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(13em,1fr))', gap: '.5em', maxHeight: '70vh' } });
      const h = UI.custom(grid, { title: '시나리오 선택', style: { width: 'min(100%,60em)' } });
      for (const s of SCENARIOS) {
        const card = el('button', { class: 'btn', style: { flexDirection: 'column', alignItems: 'stretch', padding: '.3em', textAlign: 'left' }, onclick: () => { Audio8.sfx('ok'); h.close(); res(s); } },
          el('span', { class: 'scpic' }, el('img', { class: settings.classicUI?'px':'scenarioart', src: settings.classicUI?'assets/img/'+s.img+'.png':UXArt.url('intro-'+s.img), style: { width: '100%', aspectRatio: '16/9', objectFit: 'cover', border: '.1em solid #000', display: 'block' } }), el('span', { class: 'yrbadge' }, s.y + '년'), el('span', { class: 'rlbadge' }, '군주 ' + s.rulers.length)),
          el('b', { style: { color: 'var(--gold)', margin: '.2em 0' } }, s.t), el('small', { style: { fontSize: '.78em', lineHeight: 1.35 } }, s.desc));
        grid.append(card);
      }
      h.cancel=()=>{h.close();res(null)};h.box.append(el('div',{class:'mbtns'},UI.btn('취소',h.cancel,'red')));
    });
    if (!sc) return;
    // 신군주 등록 여부
    const mode = await UI.menu('플레이 방식', [{ label: '역사 군주로 플레이', value: 'hist', sub: '1~8명 핫시트' }, { label: '신군주 등록', value: 'new', sub: '나만의 군주 + 역사 군주' }], { cols: 2 });
    if (!mode) return;
    const customs = [];
    if (mode === 'new') {
      while (customs.length < 8) {
        const cu = await newRulerForm(sc, customs); if (!cu) break; customs.push(cu);
        if (customs.length >= 8 || !await UI.confirm('신군주를 한 명 더 등록하시겠습니까? (핫시트)', { yes: '추가 등록', no: '다음으로' })) break;
      }
      if (!customs.length) return;
    }
    // 군주 선택 (1~8명, 핫시트)
    const rows = sc.rulers.map(rid => { const cs = sc.cities.filter(c => c.o === rid); return { id: rid, n: OFFICERS[rid].n, cities: cs.length, gold: cs.reduce((s, c) => s + c.gold, 0), offs: sc.offs.filter(o => o[2] === rid).length, sol: sc.offs.filter(o => o[2] === rid).reduce((s, o) => s + o[4], 0), cap: CITIES[cs[0] ? cs[0].c : 0].n }; });
    const picked = customs.length>=8?[]:await UI.table(customs.length ? '함께 플레이할 역사 군주 (선택 안 해도 됨)' : '플레이할 군주 선택 (1~8명 · 여러 명 선택 시 번갈아 플레이)', [{ k: 'n', label: '군주' }, { k: 'cap', label: '본거지' }, { k: 'cities', label: '도시' }, { k: 'offs', label: '무장' }, { k: 'sol', label: '병력', f: r => fmt(r.sol) }, { k: 'gold', label: '금' }], rows, { multi: true, max: 8 - customs.length, noAll:true,officerCards:true,search:r=>r.n+' '+r.cap,sortKey:'cities',okLabel:'결정',min:customs.length?0:1 });
    if (!picked) return;
    if (!picked.length && !customs.length) return;
    const diff = await UI.menu('난이도 (1~5)', [{ label: '1 입문', value: 0, sub: '적 소극적' }, { label: '2 쉬움', value: 0.5 }, { label: '3 보통', value: 1 }, { label: '4 어려움', value: 1.5, sub: '적 수입↑' }, { label: '5 최고', value: 2, sub: '적 수입·공세↑' }], { cols: 5 });
    if (diff == null) return;
    Game.newGame(sc.id, picked.map(p => p.id), { diff, customs });
    screens('main'); buildMain();
    { const G = Game.G; const h = G.humans[0]; const cap = Game.facCities(h)[0]; if (cap) MapView.centerOn(cap.id, 1.7); }
    Audio8.play('event');
    await UI.msg(sc.t + '\n\n' + sc.desc, { img: sc.img });
    if (sc.y === 189 && Game.G.humans.some(h => Game.O(Game.F(h).ruler).n === '유비')) { const lb = Game.G.offs.find(o => o.n === '유비'); await UI.msg('복숭아꽃 만발한 동산에서 유비·관우·장비 세 사람이 의형제를 맺었습니다.\n「한날한시에 태어나지는 못했으나, 한날한시에 죽기를 원하노라」', { img: 'taoyuan', o: lb }); }
    for (const h of Game.G.humans) { const o = Game.O(Game.F(h).ruler); await UI.msg((Game.F(h).custom ? CITIES[o.city].n + '에서 ' + o.n + josa(o.n, '이/가').slice(o.n.length) + ' 군사를 일으켰습니다!\n' : '') + '천하를 손에 넣겠다. 모두 나를 따르라!', { o, img: Game.F(h).custom ? 'newruler' : undefined }); }
    if (!localStorage.getItem('sam3pwa_tut') && await UI.confirm('처음 플레이하십니까? 간단한 안내(튜토리얼)를 보시겠습니까?\n(나중에 시스템 → 튜토리얼에서 다시 볼 수 있습니다)', { yes: '안내 보기', no: '건너뛰기' })) await tutorial(); else localStorage.setItem('sam3pwa_tut', '1');
    Game.run();
  }
  // ---------- 신군주 등록 ----------
  const SUR = ['조', '유', '손', '장', '왕', '이', '진', '한', '황', '마', '하', '위', '서', '양', '주', '노', '방', '곽', '순', '등', '여', '원', '공', '허', '문', '안', '정', '오', '육', '제갈', '사마', '하후'];
  const GN1 = ['자', '문', '중', '백', '원', '공', '덕', '현', '숙', '계', '맹', '운', '도', '경', '태', '승', '영', '준', '헌', '무'];
  const GN2 = ['룡', '명', '안', '상', '평', '화', '성', '재', '청', '회', '휘', '종', '강', '렬', '달', '의', '충', '빈', '규', '봉'];
  const rollStats = () => { while (true) { const s = { w: rnd(35, 95), i: rnd(35, 95), c: rnd(40, 95), l: rnd(35, 92), v: rnd(30, 90) }; const t = s.w + s.i + s.c + s.l + s.v; if (t >= 300 && t <= 360) return s; } };
  const genName = () => pick(SUR) + (chance(.6) ? pick(GN1.concat(GN2)) : pick(GN1) + pick(GN2));
  function newRulerForm(sc, existing) {
    return new Promise(res => {
      const used = new Set(existing.map(c => c.city));
      const empty = sc.cities.filter(c => c.o < 0 && !used.has(c.c)).map(c => c.c);
      if (!empty.length) { UI.msg('이 시나리오에는 비어 있는 도시가 없어 신군주를 등록할 수 없습니다.').then(() => res(null)); return; }
      const st = { sur: rnd(0, SUR.length - 1), name: '', face: Portrait.ready ? rnd(Portrait.CUSTOM0, Portrait.ATLAS_N - 1) : rnd(0, Portrait.faceCount() - 1), age: 25, city: pick(empty), s: rollStats(), bonus: 10, base: null, follow: true };
      st.name = genName().slice(SUR[st.sur].length) || pick(GN1);
      st.base = { ...st.s };
      const body = el('div', { class: 'nrform' });
      const h = UI.custom(body, { title: '신군주 등록', style: { width: 'min(100%,52em)' } });
      Audio8.play('event');
      function draw() {
        body.innerHTML = '';
        const nm = SUR[st.sur] + st.name;
        const img = el('img', { class: 'px nrface', src: Portrait.ready ? Portrait.face(st.face) : '', alt: '' });
        const left = el('div', { class: 'col', style: { alignItems: 'center', gap: '.3em' } }, img, el('div', { class: 'row' }, UI.btn('◀', () => { st.face = (st.face + Portrait.faceCount() - 1) % Portrait.faceCount(); draw(); }), UI.btn('얼굴', () => { st.face = Portrait.ready && chance(.6) ? rnd(Portrait.CUSTOM0, Portrait.ATLAS_N - 1) : rnd(0, Portrait.faceCount() - 1); draw(); }), UI.btn('▶', () => { st.face = (st.face + 1) % Portrait.faceCount(); draw(); })));
        const kv = el('div', { class: 'col', style: { gap: '.35em', flex: 1, minWidth: 0 } });
        kv.append(el('div', { class: 'row wrap' }, el('b', { class: 'nrname' }, nm), UI.btn('성 ▶', () => { st.sur = (st.sur + 1) % SUR.length; draw(); }), UI.btn('이름 굴리기', () => { const g = genName(); st.name = g.slice(g.match(/^(제갈|사마|하후)/) ? 2 : 1); draw(); })));
        kv.append(el('div', { class: 'row wrap' }, el('span', {}, '나이 ' + st.age + '세'), UI.btn('－', () => { st.age = Math.max(16, st.age - 1); draw(); }), UI.btn('＋', () => { st.age = Math.min(50, st.age + 1); draw(); }), el('span', {}, ' 거점 '), UI.btn(CITIES[st.city].n + ' ▼', async () => { const r = await UI.table('거점 도시 (빈 도시)', [{ k: 'n', label: '도시', f: c => CITIES[c.c].n }, { k: 'p', label: '인구', v: c => c.p, f: c => fmt(c.p / 10000) + '만' }, { k: 'gold', label: '금' }, { k: 'rice', label: '쌀' }], sc.cities.filter(c => empty.includes(c.c))); if (r) { st.city = r[0].c; draw(); } }, 'gold')));
        const grid = el('div', { class: 'nrstats' });
        for (const [k, lab] of [['w', '무력'], ['i', '지력'], ['c', '매력'], ['l', '육전'], ['v', '수전']]) {
          grid.append(el('span', {}, lab), el('b', {}, String(st.s[k])), UI.btn('－', () => { if (st.s[k] > st.base[k]) { st.s[k]--; st.bonus++; draw(); } }), UI.btn('＋', () => { if (st.bonus > 0 && st.s[k] < 100) { st.s[k]++; st.bonus--; draw(); } }));
        }
        kv.append(grid, el('div', { class: 'row wrap' }, el('span', {}, '보너스 ' + st.bonus + '점 · 합계 ' + (st.s.w + st.s.i + st.s.c + st.s.l + st.s.v)), UI.btn('다시 굴리기', () => { st.s = rollStats(); st.base = { ...st.s }; st.bonus = 10; Audio8.sfx('coin'); draw(); }, 'gold'), UI.btn(st.follow ? '☑ 부하 2명 동행' : '☐ 부하 동행 안 함', () => { st.follow = !st.follow; draw(); })));
        body.append(el('div', { class: 'row', style: { gap: '.8em', alignItems: 'flex-start' } }, left, kv));
      }
      h.box.append(el('div', { class: 'mbtns' }, UI.btn('취소', () => { h.close(); res(null); }, 'red'), UI.btn('등록', () => {
          const fol = st.follow ? [0, 1].map(k => { const s = rollStats(); const n = genName(); return { n, i: Math.round(s.i * .9), w: Math.round(s.w * .9), c: Math.round(s.c * .85), l: Math.round(s.l * .9), v: Math.round(s.v * .9), face: rnd(0, Portrait.faceCount() - 1) }; }) : [];
          h.close(); Audio8.sfx('fanfare'); res({ n: SUR[st.sur] + st.name, ...st.s, age: st.age, face: st.face, city: st.city, followers: fol });
        }, 'gold')));
      draw();
    });
  }
  // ---------- 메인 화면 ----------
  let built = false;
  function buildMain() {
    if (built) return; built = true;
    const m = $('#main'); m.innerHTML = '';
    const top = el('div', { class: 'topbar' }, el('span', { class: 'date', id: 'tDate' }), el('span', { class: 'who', id: 'tWho' }), UI.btn([UXArt.icon('info'),'세력'],()=>guard(factionDesk)), UI.btn('≡ 시스템', () => guard(systemMenu)));
    const mapw = el('div', { class: 'mapwrap' }, el('div', { class: 'maphint', id: 'mapHint' }, '아군 도시 탭: 전환 · 적 도시 탭: 요약 · 길게: 미리보기 / 핀치: 확대'), el('div', { class: 'mapctl' }, UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-plus'),alt:'확대'}),()=>MapView.zoomBy(1.3)),UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-minus'),alt:'축소'}),()=>MapView.zoomBy(1/1.3)),UI.btn(el('img',{class:'navicon',src:UXArt.url('nav-center'),alt:'현재 도시 중심'}),()=>MapView.centerOn(curCity>=0?curCity:0))));
    const side = el('div', { class: 'side' }, el('div', { class: 'win cityinfo', id: 'cityInfo' }), el('div', { class: 'cmdgrid', id: 'cmds' }));
    m.append(top, el('div', { class: 'mainbody' }, mapw, side));
    mapw.append(el('div', { class: 'wx', id: 'wx' }));
    MapView.attach(mapw);
    const modes=[['faction','세력'],['military','군사'],['economy','경제'],['corps','군단']];const legend=el('div',{class:'maplegend'},'세력색 · 육로/수로');const legendText={faction:'세력색 · 육로/수로',military:'병력 · ⚠ 전선 방비 부족',economy:'군량 · ? 미정찰',corps:'직할 / 위임 / 군단'};const tabs=el('div',{class:'mapmodes'});for(const [k,label] of modes){const b=UI.btn(k==='faction'?label:[el('img',{src:UXArt.url('map-'+k),alt:''}),label],()=>{MapView.mode=k;legend.textContent=legendText[k];for(const ch of tabs.children)ch.classList.toggle('sel',ch===b);},k==='faction'?'sel':'');tabs.append(b);}mapw.append(tabs,legend);
    // 59차: 길게 누르는 동안 도시 요약 카드(손을 떼면 사라짐) — 선택 도시와 명령 대상은 바뀌지 않는다
    // 60차: 미리보기 카드는 손을 떼도 고정되고(바깥을 탭하면 닫힘) 빠른 동작 버튼이 붙는다 — 우리 도시: 출진·수송·도시 정보, 적 도시: 출진 대상으로(인접한 우리 도시에서)
    const closePeek = () => document.querySelectorAll('.peek').forEach(p => p.remove());
    document.addEventListener('pointerdown', e => { const p = document.querySelector('.peek.pin'); if (p && !p.contains(e.target)) { closePeek(); if (e.target.tagName === 'CANVAS') MapView.swallowTap(); } }, true);
    const warSources = tid => CITIES[tid].adj.map(j => Game.C(j)).filter(c => c.id===Game.G.cur && c.f === Game.viewF() && !c.deleg && Game.serving(c.id).some(o => o.sol > 0 && !o.done));
    const showCityPeek = (cid, x, y) => { if(!Game.G)return;closePeek(); const G = Game.G, c = G.cities[cid], hf = Game.viewF(), kn = Game.known(hf, cid), mine = c.f === hf && hf >= 0, foe = hf>=0&&c.f >= 0 && !mine && !Game.isAlly(hf, c.f), rel = c.f < 0 ? '무주' : mine ? '아군' : Game.isAlly(hf, c.f) ? '동맹' : hf>=0?'적대 '+Math.round(Game.hostile(hf,c.f)):'정보 없음'; const q = Battle.forecast(cid), gov = c.gov >= 0 ? Game.O(c.gov) : null;
      const rows = kn ? [['병사', Game.citySol(cid).toLocaleString()], ['금', c.gold.toLocaleString()], ['쌀', c.rice.toLocaleString()], ['민충', c.loy], ['방어', c.def], ['무장', Game.serving(cid).length + '명']] : [['병사', hf>=0&&Game.near(hf,cid)?Game.approxN(Math.round(Game.citySol(cid) / 5000) * 5000):'?'], ['정보', '밀정 필요']];
      const acts = [];
      if (mine && cid===G.cur && !c.deleg && turnRes) acts.push(UI.btn('출진', () => { closePeek(); goCmd(cid, i => Cmd.war(i)); }, 'gold'), UI.btn('수송', () => { closePeek(); goCmd(cid, i => Cmd.trans(i)); }));
      else if (foe && turnRes) { const src = warSources(cid); acts.push(UI.btn(src.length ? '출진 대상으로' : '출진 불가 (인접한 아군 도시 없음)', () => { closePeek(); if (!src.length) return; if (src.length === 1) { goCmd(src[0].id, i => Cmd.war(i, cid)); return; } (async () => { const v = await UI.menu('어느 도시에서 출진합니까? — 목표 ' + CITIES[cid].n, src.sort((a, b) => Game.citySol(b.id) - Game.citySol(a.id)).map(s => ({ label: CITIES[s.id].n, value: s.id, sub: '병사 ' + Game.citySol(s.id).toLocaleString() })), { cols: 2 }); if (v != null) goCmd(v, i => Cmd.war(i, cid)); })(); }, src.length ? 'gold' : '')); }
      acts.push(UI.btn('상세 정보',()=>{closePeek();guard(async()=>{await Cmd.cityDetail(cid)})}));
      const card = el('div', { class: 'peek' }, el('div', {}, el('b', {}, CITIES[cid].n), ' — ' + (c.f >= 0 ? Game.fname(c.f) : '무주') + ' (' + rel + ')' + (kn && gov ? ' · 태수 ' + gov.n : '')), el('div', { class: 'pk' }, ...rows.flatMap(([k, v]) => [el('span', { class: 'dim' }, k), el('span', {}, String(v))])), el('div', { class: 'dim' }, '인접: ' + CITIES[cid].adj.map(j => CITIES[j].n).join('·')), el('div', { class: 'dim' }, '이달 날씨 ' + q.list.slice(0, 3).map(a => a[0] + ' ' + a[1] + '%').join(' · ')), acts.length ? el('div', { class: 'acts' }, ...acts) : el('div', { class: 'dim' }, '바깥을 탭하면 닫힙니다'));
      document.body.append(card); const r = card.getBoundingClientRect(); card.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, x - r.width / 2)) + 'px'; card.style.top = Math.max(4, Math.min(innerHeight - r.height - 4, y - r.height - 28 < 4 ? y + 28 : y - r.height - 28)) + 'px'; };
    MapView.onPeek=showCityPeek;
    MapView.onPeekEnd = () => { const p = document.querySelector('.peek'); if (p) p.classList.add('pin'); }; // 손을 떼면 고정

    MapView.onTap = (cid,x,y)=>{if(busy||!Game.G)return;const c=Game.C(cid);if(turnRes&&c.f===Game.viewF()&&!c.deleg){closePeek();refresh(cid);return;}const pos=Number.isFinite(x)?[x,y]:MapView.screenOf(cid);showCityPeek(cid,pos[0],pos[1]);document.querySelector('.peek')?.classList.add('pin');};
    const cmds = [['군사', Cmd.military], ['내정', Cmd.domestic], ['인사', Cmd.personnel], ['외교', Cmd.diplomacy], ['계략', Cmd.scheme], ['상인', Cmd.merchant], ['정보', Cmd.info], ['위임', Cmd.delegate], ['휴식', restMenu]];
    for (const [l, f] of cmds) { const ik={군사:'military',내정:'domestic',인사:'personnel',외교:'diplomacy',계략:'scheme',상인:'merchant',정보:'info',위임:'delegate',휴식:'rest'}; const b = UI.btn([UXArt.icon(ik[l]),l], () => guard(async () => { if (!turnRes || curCity!==Game.G.cur || Game.C(curCity).f!==Game.viewF() || Game.C(curCity).deleg) return; await f(curCity); refresh(curCity); if (curCity >= 0 && Game.C(curCity).f < 0) endTurn(); }), l === '휴식' ? 'gold' : ''); longPress(b, () => UI.toast(l + ': ' + HELP[l].slice(0, 90) + (HELP[l].length > 90 ? '…' : ''))); $('#cmds').append(b); }
    setTimeout(() => { const h = $('#mapHint'); if (h) h.remove(); }, 6000);
  }
  async function guard(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { console.error(e); UI.toast('오류: ' + e.message); } finally { busy = false; } }
  async function restMenu(cid) {
    const active=Game.G.cur; const v = await UI.menu('휴식 (턴 종료)', [{ label: CITIES[active].n+' 차례 종료', value: 1 }, { label: '이번 달 모든 직할 도시 종료', value: 2 }], { cols: 1 });
    if (v === 2) { Game.G.skip = Game.G.skip || {}; Game.G.skip[Game.C(cid).f] = Game.G.turnCount; }
    if (v) endTurn();
  }
  // 큰 영토용 '이달 종료' 단추: 직접 명령하는 도시가 3곳 이상이면 상단에 나타나 한 번(+확인)으로 남은 직할 도시를 모두 넘긴다
  function monthSkipBtn() {
    const tb = document.querySelector('#main .topbar'); if (!tb || !Game.G) return; const G = Game.G;
    const n = G.cities.filter(c => c.f === Game.viewF() && !c.deleg).length;
    let b = document.getElementById('monthSkip');
    if (n < 3 || !turnRes) { if (b) b.style.display = 'none'; return; }
    if (!b) { b = UI.btn('» 이달 종료', () => guard(async () => { if (!turnRes) return; const g = Game.G, f = g.cities[g.cur].f; const m = g.cities.filter(c => c.f === f && !c.deleg).length; if (!await UI.confirm('이번 달 남은 직할 도시(' + m + '곳)의 턴을 모두 종료합니다. 계속합니까?')) return; g.skip = g.skip || {}; g.skip[f] = g.turnCount; endTurn(); })); b.id = 'monthSkip'; tb.insertBefore(b, tb.lastChild); }
    b.style.display = ''; b.textContent = '» 이달 종료 (' + n + ')';
  }
  function delegBar(on) {
    const tb = document.querySelector('#main .topbar'); if (!tb) return; let b = document.getElementById('delegStop');
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = UI.btn('■ 위임 중지', () => { const G = Game.G; for (const c of G.cities) if (G.humans.includes(c.f)) c.deleg = false; b.remove(); UI.toast('모든 도시의 위임을 해제했습니다. 다음 도시 차례부터 직접 명령합니다.'); }, 'red'); b.id = 'delegStop'; tb.insertBefore(b, tb.lastChild); }
    $('#tDate').textContent = Game.G.year + '년 ' + Game.G.month + '월 (' + SEASON(Game.G.month) + ') — 위임 진행 중';
  }
  function showMain() { screens('main'); buildMain(); refresh(curCity); }
  function setTurnResolver(r) {
    turnRes = r; const G = Game.G; const f = G.cities[G.cur].f;
    if (G.skip && G.skip[f] === G.turnCount) { endTurn(true); return; }
    refresh(G.cur);
  }
  function endTurn(quiet) { const r = turnRes;
    if (r && Game.G && Game.G.humans.length) { try { const G = Game.G, os = Game.facOffs(G.humans[0]).filter(o => o.role !== 'r'); G.idleStreak = os.length >= 4 && os.filter(o => !o.done).length >= os.length * 0.7 ? (G.idleStreak || 0) + 1 : 0; } catch (e) { } } // 58차: 놀고 있는 무장 집계
    turnRes = null; if (quiet !== true) Audio8.sfx('ok'); UI.closeAll(); if (r) r(); }
  function refresh(cid) {
    if (!Game.G || !built) return; curCity = cid;
    const G = Game.G;
    $('#tDate').textContent = G.year + '년 ' + G.month + '월 (' + SEASON(G.month) + ')';
    { const wx = $('#wx'); if (wx) { const h = (G.year * 13 + G.month * 7) % 10; const k = [12, 1, 2].includes(G.month) && h < 7 ? 'snow' : [6, 7].includes(G.month) && h < 5 ? 'rain' : G.month === 4 && h < 3 ? 'petal' : ''; wx.className = 'wx ' + k; } }
    if (cid < 0 || cid === undefined) { $('#tWho').textContent = ''; $('#cityInfo').innerHTML = ''; return; }
    const c = G.cities[cid]; if(!c)return; if(turnRes&&c.f!==Game.viewF()&&!Game.known(Game.viewF(),cid)){curCity=G.cur;if(G.cur!==cid){refresh(G.cur);return;}}
    let shown = false;
    if ([3, 6, 9, 12].includes(G.month) && turnRes && Main.settings && Main.settings.news !== false && seasonSeen !== G.year * 100 + G.month) { seasonSeen = G.year * 100 + G.month; UI.toast(SEASON_NOTE[SEASON(G.month)], 5200); shown = true; } else { const st = situTip(G); if (st) { tipCard(st); shown = true; } else { const tip = firstTip(G); if (tip) { UI.toast(tip, 7500); shown = true; } } }
    settleNote(G, shown);
    monthSkipBtn();
    $('#tWho').textContent = c.f >= 0 ? Game.fname(c.f) + (turnRes ? (G.cur===cid?' — 명령을 내려 주십시오':' — 도시 전환 · '+(CITIES[G.cur]?.n||'현재 도시')+' 차례') : ' 행동 중...') : '';
    const gov = c.gov >= 0 ? Game.O(c.gov) : null;
    const box = $('#cityInfo'); box.innerHTML = '';
    const visible=Game.known(Game.viewF(),cid),nAvail=visible?Game.serving(cid).filter(o=>!o.done).length:0;
    box.append(el('div', { class: 'cityhead' }, gov ? UI.portraitImg(gov) : el('div', { style: { width: '3.4em', height: '4.08em', background: '#000' } }),
      el('div', { class: 'col', style: { gap: '.1em', minWidth: 0 } }, el('span', { class: 'cityname' }, CITIES[cid].n + (c.deleg ? ' [위임' + (c.corps ? '·' + c.corps + '군단' : '') + ']' : ''), c.market ? el('span', { class: 'mkb' }, '상') : null), el('span', { style: { fontSize: '.88em' } }, '태수 ' + (gov ? gov.n : '-') + ' · 군사 ' + (c.strat >= 0 ? Game.O(c.strat).n : '-')), el('span', { style: { fontSize: '.88em', color: '#bcd' } }, visible?'무장 '+Game.serving(cid).length+'명 (행동가능 '+nAvail+')':'무장 정보 없음'))));
    const st = el('div', { class: 'stats' });
    const ik={금:'gold',쌀:'rice',인구:'population',민충:'loyalty',토지:'land',치수:'water',상업:'trade',방어:'defense',병사:'army','노/강노/마':'arms'}; const add = (k, v) => st.append(el('div', {}, el('b', {class:'uxstat'}, UXArt.icon(ik[k]), k), el('span', {}, v)));
    const hidden=v=>visible?v:'?';add('금',hidden(fmt(c.gold)));add('쌀',hidden(fmt(c.rice)));add('인구',fmt(c.pop/10000)+'만');add('민충',hidden(c.loy));add('토지',c.land);add('치수',c.flood);add('상업',c.comm);add('방어',hidden(c.def));add('병사',hidden(fmt(Game.citySol(cid))));add('노/강노/마',hidden(c.xbow+'/'+c.sxbow+'/'+c.horse));
    const cityNav=el('div',{class:'citynav'});const own=G.cities.filter(a=>a.f===Game.viewF()&&a.f>=0);const idx=own.findIndex(a=>a.id===cid);if(own.length>1&&idx>=0){for(const [label,delta] of [['◀ 이전',-1],['다음 ▶',1]])cityNav.append(UI.btn([el('img',{class:'navmini',src:UXArt.url(delta<0?'nav-prev':'nav-next'),alt:''}),label],()=>{const next=own[(idx+delta+own.length)%own.length].id;refresh(next);MapView.centerOn(next); }));}cityNav.append(UI.btn('도시 상세',()=>guard(async()=>{await Cmd.cityDetail(cid)})));box.append(cityNav,st); const region=({낙양:'luoyang',장안:'changan',성도:'chengdu',건업:'jianye',허창:'xuchang',양양:'xiangyang',한중:'hanzhong',서량:'xiliang',업:'ye',하비:'xiapi',서주:'xuzhou',신야:'xinye',강릉:'jiangling',시상:'chaisang',오:'wu',회계:'kuaiji',영안:'yongan',운남:'yunnan',양평:'xiangping',북평:'beiping',대현:'daixian',진양:'jinyang',남피:'nanpi',평원:'pingyuan',북해:'beihai',복양:'puyang',진류:'chenliu',홍농:'hongnong',안정:'anding',천수:'tianshui',초:'qiao',여남:'runan',완:'wan',상용:'shangyong',강하:'jiangxia',무릉:'wuling',장사:'changsha',계양:'guiyang',영릉:'lingling',수춘:'shouchun',여강:'lujiang',하변:'xiabian',재동:'zitong',강주:'jiangzhou',건녕:'jianning',남해:'nanhai'}[CITIES[cid].n])||(c.pop>=400000?'capital':CITIES[cid].lat>=34?'north':'river');const panorama=el('img',{class:'citypanorama',src:UXArt.url('city-'+region),alt:CITIES[cid].n+' 풍경'});const picture=el('button',{class:'citypicture',type:'button','aria-label':CITIES[cid].n+' 풍경 크게 보기',onclick:()=>guard(async()=>{await new Promise(resolve=>{const h=UI.custom(el('img',{class:'cityfull',src:UXArt.url('city-'+region),alt:CITIES[cid].n+' 풍경'}),{title:CITIES[cid].n,style:{width:'min(100%,60em)'}});h.cancel=()=>{h.close();resolve()};h.box.append(UI.btn('닫기',h.cancel));});})},panorama);box.append(picture);
    { const fr = G.offs.filter(o => o.st === 'free' && o.city === cid).length, cp = G.offs.filter(o => o.st === 'captive' && o.city === cid).length, kn = c.f >= 0 && c.f===Game.viewF(); const nb = CITIES[cid].adj.filter(j => G.cities[j].f >= 0 && G.cities[j].f !== c.f && !Game.isAlly(c.f, G.cities[j].f)).length;
      box.append(el('div', { class: 'cityfoot' }, (kn ? '재야 ' + fr + '명 · 포로 ' + cp + '명 · ' : '') + (nb ? '적 인접 ' + nb + '곳' : '후방')), el('div', { class: 'cityfoot wxline' }, (() => { const q = Battle.forecast(cid); return '이달 날씨 ' + q.list.slice(0, 3).map(a => a[0] + ' ' + a[1] + '%').join(' · ') + (q.bad ? ' — 조심: ' + q.bad.w : ''); })())); }
    if(turnRes&&cid!==G.cur)box.append(UI.btn('현재 차례 도시로',()=>{refresh(G.cur);MapView.centerOn(G.cur);},'gold'));
    $$('#cmds .btn').forEach(b => b.disabled = !turnRes || cid!==G.cur || c.f!==Game.viewF() || !!c.deleg);
    MapView.select(cid); MapView.redraw();
  }
  async function factionDesk(){
    if(!Game.G)return;const G=Game.G,f=Game.viewF();if(f<0)return;const own=G.cities.filter(c=>c.f===f),sum=k=>own.reduce((n,c)=>n+c[k],0),troops=own.reduce((n,c)=>n+Game.citySol(c.id),0);
    const body=el('div',{class:'desk content'}),head=el('div',{class:'desktotals'},...[[ 'gold','금',sum('gold')],['rice','군량',sum('rice')],['army','병력',troops],['personnel','무장',Game.facOffs(f).length]].map(([icon,label,v])=>el('div',{},UXArt.icon(icon),el('span',{},label),el('b',{},fmt(v)))));
    const risk=c=>{const sol=Game.citySol(c.id),front=CITIES[c.id].adj.some(j=>G.cities[j].f>=0&&G.cities[j].f!==f&&!Game.isAlly(f,G.cities[j].f));const tags=[];if(c.loy<35)tags.push('민충 낮음');if(sol>0&&c.rice<sol*.3)tags.push('군량 부족');if(front&&sol<5000)tags.push('전선 병력 부족');if(front&&!tags.length)tags.push('전선');return tags;};
    const list=el('div',{class:'desklist'});let h,resolve;const promise=new Promise(r=>resolve=r);
    for(const c of [...own].sort((a,b)=>Number(b.id===G.cur)-Number(a.id===G.cur)||risk(b).length-risk(a).length)){
      const tags=risk(c),can=turnRes&&c.id===G.cur&&!c.deleg,nav=UI.btn(c.id===G.cur?'현재 도시':'지도 보기',()=>{h.close();refresh(c.id);MapView.centerOn(c.id);resolve(null);},c.id===G.cur?'gold':'');const actions=el('div',{class:'deskactions'},nav);if(can)for(const [label,fn] of [['내정',Cmd.domestic],['군사',Cmd.military],['수송',Cmd.trans]])actions.append(UI.btn(label,()=>{h.close();resolve({cid:c.id,fn});}));
      list.append(el('div',{class:'deskcity'},el('img',{class:'deskcastle',src:UXArt.url('castle-'+(c.pop>=400000?3:c.pop>=200000?2:1)),alt:''}),el('div',{class:'deskcitytext'},el('b',{},CITIES[c.id].n+' · '+(c.deleg?'위임'+(c.corps?' '+c.corps+'군단':''):'직할')),el('span',{},'병력 '+fmt(Game.citySol(c.id))+' · 군량 '+fmt(c.rice)+' · 민충 '+c.loy),el('small',{},(tags.length?tags.join(' · '):'안정')+' / 행동 가능 '+Game.serving(c.id).filter(o=>!o.done).length+'명')),actions));
    }
    body.append(el('img',{class:'tbanner uxscene',src:UXArt.url('scene-palace'),alt:''}),head,el('p',{},'도시 '+own.length+'개 · 현재 차례 '+(CITIES[G.cur]?.n||'—')+' · 다른 도시는 조회만 가능'),list);
    h=UI.custom(body,{title:Game.fname(f)+' 세력 지휘',style:{width:'min(100%,60em)'}});h.cancel=()=>{h.close();resolve(null)};h.box.append(UI.btn('닫기',h.cancel));const action=await promise;if(action&&turnRes&&action.cid===Game.G.cur){refresh(action.cid);await action.fn(action.cid);refresh(action.cid);}
  }
  async function systemMenu() {
    const inTurn = !!turnRes;
    const v = await UI.menu('시스템', [{ label: '저장', value: 'save', disabled: !inTurn }, { label: '불러오기', value: 'load' }, { label: '저장 내보내기', value: 'export' }, { label: '저장 가져오기', value: 'import' }, { label: '설정', value: 'set' }, { label: '전체화면', value: 'fs' }, { label: '도움말', value: 'help' }, { label: '백과', value: 'ency' }, { label: '튜토리얼', value: 'tut' }, { label: '타이틀로', value: 'title', cls: 'red' }], { cols: 2 });
    if (v === 'save') await Save.saveMenu();
    if (v === 'load') await Save.loadMenu();
    if (v === 'export') await Save.exportMenu();
    if (v === 'import') Save.importMenu();
    if (v === 'set') await settingsMenu();
    if (v === 'fs') goFullscreen();
    if (v === 'help') await helpScreen();
    if (v === 'ency') await encyclopedia();
    if (v === 'tut') await tutorial();
    if (v === 'title' && await UI.confirm('타이틀 화면으로 돌아갑니까? (저장하지 않은 진행은 사라집니다)')) { Game.stopLoop(); turnRes = null; title(); Audio8.play('title'); }
  }
  async function settingsMenu() {
    while (true) {
      const v = await UI.menu('설정', [{ label: '음악 음량', value: 'bgm', sub: settings.bgm + '%' }, { label: '효과음 음량', value: 'sfx', sub: settings.sfx + '%' }, { label: '메시지 속도', value: 'msg', sub: ['즉시', '빠름', '보통', '느림'][settings.msg] }, { label:'미행동 턴 종료 확인',value:'endconfirm',sub:settings.endconfirm===false?'끔':'켬' }, { label: '이동 확인', value: 'moveconfirm', sub: settings.moveconfirm===false?'한 번 탭하여 이동':'경로 확인 후 이동' }, { label: '전투 속도', value: 'bs', sub: ['느림', '보통', '빠름', '최고속'][settings.bspeed ?? 2] }, { label: '외교 제안 응답', value: 'dipl', sub: ({ ask: '그때마다 묻기', refuse: '항상 거절', fav: '유리하면 수락' })[settings.dipl || 'ask'] }, { label: '방어전 처리', value: 'defb', sub: ({ ask: '그때마다 직접', auto: '자동 결판', deploy: '자동 배치 후 관전' })[settings.defb || 'ask'] }, { label: '군사 월례 조언', value: 'advice', sub: settings.advice === false ? '끔' : '켬' }, { label: '전투 결과표', value: 'btable', sub: settings.btable === false ? '생략' : '표시' }, { label: '전장 계절 표현', value: 'bseason', sub: settings.bseason === false ? '끔 (항상 여름)' : '켬' }, { label: '화면 디자인', value: 'theme', sub: settings.classicUI ? '고전 남색' : '먹색·금색' }, { label: '저사양 모드', value: 'lowfx', sub: settings.lowfx ? '켬 (애니메이션·해상도↓)' : '끔' }, { label: '계절별 지도 음악', value: 'season', sub: settings.season === false ? '끔' : '켬' }, { label: '월 결산 알림', value: 'settle', sub: settings.settle === false ? '끔' : '켬 (매달 초 지난달 증감)' }, { label: '첫 플레이 안내', value: 'tips', sub: settings.tips === false ? '끔' : '켬 (처음 14턴의 요령 · 막힐 때의 조언)' }, { label: '도시 날씨 아이콘', value: 'wxicon', sub: settings.wxicon === false ? '끔' : '켬 (이달 대표 날씨)' }, { label: '지도 날씨 연출', value: 'mwx', sub: settings.mwx === false ? '끔' : settings.lowfx ? '켬 (저사양 모드에서는 쉼)' : '켬 (꽃잎·장마·낙엽·눈)' }, { label: '타국 점령 알림', value: 'news', sub: settings.news === false ? '끔' : '켬' }, { label: '타국 전투 관전', value: 'watch', sub: ({ off: '안 함', near: '인접 지역만', all: '모두' })[settings.watch || 'off'] }], { cols: 2, cancelLabel: '닫기' });
      if (v === 'watch') { const n = await UI.menu('타국 전투 관전 (컴퓨터끼리의 전투를 헥스 화면으로 보기)', [{ label: '안 함', value: 'off' }, { label: '인접 지역만', value: 'near' }, { label: '모두', value: 'all' }], { cols: 3 }); if (n) settings.watch = n; }
      if (v === 'season') settings.season = settings.season === false;
      if (v === 'tips') settings.tips = settings.tips === false;
      if (v === 'settle') settings.settle = settings.settle === false;
      if (v === 'wxicon') { settings.wxicon = settings.wxicon === false; MapView.redraw(); }
      if (v === 'mwx') { settings.mwx = settings.mwx === false; MapView.invalidate(); }
      if (v === 'news') settings.news = settings.news === false;
      if (!v) return;
      if (v === 'bgm' || v === 'sfx') { const n = await UI.number(v === 'bgm' ? '음악 음량' : '효과음 음량', { min: 0, max: 100, value: settings[v], step: 5, unit: '%' }); if (n !== null) settings[v] = n; }
      if (v === 'msg') { const n = await UI.menu('메시지 속도', [{ label: '즉시', value: 0 }, { label: '빠름', value: 1 }, { label: '보통', value: 2 }, { label: '느림', value: 3 }], { cols: 4 }); if (n !== null) settings.msg = n; }
      if (v === 'bs') { const n = await UI.menu('전투 속도 (컴퓨터 부대 행동 간격)', [{ label: '느림', value: 0 }, { label: '보통', value: 1 }, { label: '빠름', value: 2 }, { label: '최고속', value: 3 }], { cols: 4 }); if (n !== null) settings.bspeed = n; }
      if (v === 'defb') { const n = await UI.menu('방어전 처리 (적이 쳐들어왔을 때)', [{ label: '그때마다 직접', value: 'ask', sub: '기본 — 무장·진형을 직접 고르고 지휘' }, { label: '자동 결판', value: 'auto', sub: '전장 화면 없이 결과만 (큰 영토용)' }, { label: '자동 배치 후 관전', value: 'deploy', sub: '무장·진형은 자동, 전장은 보며 필요하면 수동 전환' }], { cols: 1 }); if (n) settings.defb = n; }
      if (v === 'advice') settings.advice = settings.advice === false;
      if(v==='moveconfirm')settings.moveconfirm=settings.moveconfirm===false;if(v==='endconfirm')settings.endconfirm=settings.endconfirm===false;
      if (v === 'btable') settings.btable = settings.btable === false;
      if (v === 'bseason') settings.bseason = settings.bseason === false;
      if (v === 'dipl') { const n = await UI.menu('외교 제안 응답 (동맹·혼인 제의가 올 때)', [{ label: '그때마다 묻기', value: 'ask', sub: '기본' }, { label: '항상 거절', value: 'refuse', sub: '묻지 않고 거절 (항복 권고도 거부)' }, { label: '유리하면 수락', value: 'fav', sub: '적대가 낮은 상대의 동맹·혼인만 수락, 항복은 거부' }], { cols: 1 }); if (n) settings.dipl = n; }
      if (v === 'theme') { settings.classicUI = !settings.classicUI; applyTheme(); }
      if (v === 'lowfx') { settings.lowfx = !settings.lowfx; applyLowfx(); window.dispatchEvent(new Event('resize')); }
      saveSettings();
    }
  }
  // ===== 도움말 =====
  const HELP = {
    군사: '출진: 이웃 적 도시를 공격합니다(최대 10명). 이동: 무장을 아군 도시로 옮깁니다. 징병: 금과 인구로 병사를 모읍니다(민충이 조금 떨어짐). 훈련: 부대의 훈련도를 올립니다. 배분: 무장들 사이에 병사를 나눕니다. 수송: 금·쌀을 다른 아군 도시로 보냅니다. 모든 출진 경로에서 출진 직전에 전력 비교와 군사의 평가가 나옵니다.',
    내정: '개간(토지→가을 쌀 수확), 치수(홍수 피해 감소), 상업 투자(1월 금 수입), 시혜(쌀을 나눠 민충 상승), 축성(성 방어도). 담당 무장의 지력·무력·매력이 효과를 좌우합니다.',
    인사: '탐색: 재야 인재와 보물을 찾습니다. 등용: 재야·타국 무장을 영입합니다(상성과 충성이 중요, 혈족은 넘어오지 않음). 포상: 금이나 보물로 충성을 올립니다. 몰수·호출·해고·임명(태수·군사·신분)·포로 처리.',
    외교: '동맹·혼인 동맹·공동작전·원조 요청·화친(선물)·포로 교환·화해 사절(금·보물로 원한 풀기)·항복 권고·동맹 파기·천자 헌상(관직과 명성)·관계 일람.',
    계략: '근처(2칸 이내) 적 도시에: 이간(충성 저하), 유언비어(민심), 선동(태수 반란), 매수, 방화, 밀정(1년간 정보), 내응 공작(전투 중 배신), 암살(고위험).',
    상인: '상인이 있는 도시(상 표시)에서 쌀 매매, 노·강노·군마 구입(전투에서 노병·강노병·기병 편성), 무구 정비.',
    정보: '도시·무장·세력·재야·보물 일람, 군주 순위, 연표(지나간 사건과 그림).',
    위임: '도시를 컴퓨터에게 맡깁니다. 방침: 균형/내정 중시/군비 중시/방어 전념. 위임 도시의 군주는 출진하지 않습니다.',
    휴식: '이 도시의 턴을 끝냅니다. 이번 달 남은 모든 직할 도시를 한꺼번에 끝낼 수도 있습니다.',
    전투: '부대를 탭 → 파란 칸으로 이동 → 행동(공격·화계·계략·일기토·고무·대기·퇴각). 30일 안에 적 대장을 물리치거나 성을 점령하면 승리. 불은 바람 방향으로 번지고, 등갑병은 불에 약합니다. 장수 특기(무쌍·신산 등)가 있으면 로그에 표시됩니다. 칸을 길게 누르면 그 칸의 지형·부대가, 아군 부대를 고른 채 적을 누르면 예상 피해·반격·화계·계략 성공률이 나옵니다.',
    조작: '지도는 드래그로 이동, 두 손가락으로 확대·축소. 도시를 길게 누르면 요약 카드가 고정되어 뜨고(출진·수송·도시 정보 버튼, 바깥을 탭하면 닫힘) 전투 칸을 길게 누르면 지형·부대 카드가 뜹니다. 명령 버튼을 길게 누르면 설명이 나옵니다. 표의 열 제목을 탭하면 정렬됩니다. 메시지는 화면을 탭하면 넘어갑니다.' };
  async function helpScreen() { for (;;) { const v = await UI.menu('도움말 — 궁금한 항목을 고르세요', Object.keys(HELP).map(k => ({ label: k, value: k })), { cols: 4, cancelLabel: '닫기' }); if (!v) return; await UI.msg('【' + v + '】\n' + HELP[v], { title: '도움말' }); } }
  // 백과: 그동안 더한 RTK4·RTK5 계통 시스템을 분류별로 모아 본다 (표를 터치로 스크롤, 행을 누르면 자세한 설명)
  const ENCY = [["내정·위임","도시 미리보기·빠른 동작","60차","도시를 길게 누르면 고정되는 카드와 출진·수송·도시 정보 버튼","지도에서 도시를 0.5초 길게 누르면 도시 카드가 뜨고, 손을 떼도 카드가 남습니다(테두리가 흰색). 바깥을 탭하면 닫히며 그 탭은 지도에 전달되지 않습니다. 우리 도시 카드에는 「출진」「수송」「도시 정보」 버튼이, 적 도시 카드에는 「출진 대상으로」 버튼 하나만 붙습니다(인접한 우리 도시에서 출진하며, 여러 곳이면 고르고, 목표 선택은 건너뜁니다). 동맹·무주 도시에는 버튼이 없습니다. 카드만으로는 선택 도시가 바뀌지 않습니다."],
["전투·전법","전투 칸 카드·예상 피해","60~62차","전투 칸을 길게 누르면 지형·부대와 예상 피해·반격·계략 성공률","전장의 칸을 0.5초 누르고 있으면 그 칸의 지형(방어·이동비용·화공 위험·불길)과 부대(무장·세력·병종·병력·능력·상태)가 카드로 뜨고 손을 떼면 닫힙니다. 아군 부대를 선택한 상태로 적 부대를 누르면 선택 부대가 지금 공격할 때의 적 피해(최소~최대)·남는 병력·반격 피해, 그리고 화계·계략(혼란·위보·동사토·낙석·반간·권고)의 성공률이 함께 나옵니다. 모두 실제 전투 판정과 같은 식이라 실전 결과가 이 범위 안에 듭니다. 원거리 공격은 반격이 없습니다."],
["전투·전법","출진 전 전력 비교·군사 평가","61~62차","「출진 대상으로」로 나가면 확정 직전에 아군 대 적을 비교","「출진 대상으로」 버튼으로 시작한 출진은 무장·군량·금·총대장을 정한 뒤 「출진 전 전력 비교」 창이 뜹니다. 병력(배수)·무력·지력의 평균과 최고·도시 방어를 보여 주고, 군사가 있으면 그 군사의 승산 평가와 등급(S 압도 · A 유리 · B 접전 · C 불리)이 붙습니다. 첩보가 없는 적은 약 1만·70대처럼 대략값입니다. 「아니오」면 아무것도 소모되지 않습니다."],
["전투·전법","전투 하이라이트·승패 띠","54~55차","승패 연출 아래의 MVP·화계 피해 한 줄","승패 띠 아래에 이긴 쪽 MVP 장수와 일기토 결과(첫 줄), 화계 피해·포로·적 퇴각 부대(둘째 줄)가 실제 전투 기록에서 뽑혀 나옵니다."],
["외교·명성","원한·보복·화해","54~57차","동맹을 깨면 원한이 남고, 화해 사절로 풀 수 있음","동맹을 파기당한 세력에는 36개월의 원한이 남아 적대가 오르고 AI의 공격 우선순위가 올라가며, 조건이 맞으면 보복 선전포고를 합니다. 외교의 「화해 사절」(금·보물)로 원한을 풀 수 있고, 성공하면 2년 동안 그 세력의 동맹 수락률이 +4~6%p 오릅니다."],
["외교·명성","동맹 신뢰 이력","51~53차","동맹 파기 이력은 추천·수락률에 반영","스스로 동맹을 깬 세력은 동맹 추천 표에 「과거 동맹 파기」가 붙고 점수가 깎이며(20년에 걸쳐 회복), 우리가 동맹을 깨면 동맹·혼인 동맹 수락률이 10년에 걸쳐 최대 −20%p 내려갑니다."],
["외교·명성","정보 제한·대략값","47~49차","첩보 없는 적의 병력·장수 수는 대략값","밀정이 없는 타국의 병력은 약 1만 단위, 장수 수는 5명 단위로 보이고 외교 표의 「아군 대비」도 대략값입니다. 계략의 밀정으로 정확한 값을 얻습니다."],
["내정·위임","첫 플레이 안내·상황별 조언","57~58차","처음 14턴 안내와 막힐 때의 조언 카드","새 게임 처음 14턴에는 인재 탐색·외교·위임·저장 같은 안내가, 그 뒤에는 폭동 위험·군량 부족·금 바닥·무장 놀음 조언이 카드로 뜹니다. 설정의 「첫 플레이 안내」로 끕니다. 군주·명장의 죽음과 새 군주의 즉위에는 전용 곡과 화면 연출이 나옵니다."],
["내정·위임","터치 요령·알림 카드","59차","길게 눌러 도시 미리보기 · 조언 카드 바로가기 · 월 결산","지도에서 도시를 0.5초 길게 누르고 있으면 그 도시의 세력·병사·금·쌀·민충·방어·무장 수(밀정이 없는 적 도시는 대략의 병력만)·인접 도시·이달 날씨가 작은 카드로 뜹니다(60차부터는 손을 떼도 고정되고 빠른 동작 버튼이 붙습니다 — 「도시 미리보기·빠른 동작」). 선택한 도시와 명령 대상은 바뀌지 않습니다. 폭동 위험·군량 부족·금 바닥·무장 놀음 조언은 왼쪽 아래 카드로 뜨며 큰 버튼(시혜·세율·일괄 수송·상인·내정/군사 명령)으로 바로 그 명령을 엽니다. 매달 초에는 「지난달 결산 — 금·쌀·병력 증감」 한 줄이 뜨며(계절·조언·첫 플레이 안내가 있으면 5초 뒤), 설정의 「월 결산 알림」으로 끕니다. 조언 카드는 「첫 플레이 안내」 설정을 따릅니다."],["외교·명성","화해 사절","56차","동맹을 깬 뒤 쌓인 원한을 금·보물로 푼다","외교 → 화해 사절. 우리에게 원한을 품은 세력(동맹을 깨서 생긴 원한, 정보의 세력 일람과 대상 표의 「원한」 열에 남은 기간)이 대상입니다. 사자(무장 1명의 행동)를 보내 금 100 이상 또는 보물 1개(금 1500 상당)를 예물로 올립니다. 금 입력 화면과 보물 목록에 표시되는 성공률이 실제 수락 확률과 같습니다(사자의 매력·외교 기술, 우리 명성, 적대감, 원한을 산 횟수 반영, 5~90%). 성공하면 원한 기간이 절반(최소 6개월 단축)으로 줄고, 예물이 금 1500 상당 이상이거나 남은 기간이 1년 이하면 완전히 풀리며 적대감이 15 내려갑니다. 실패하면 금은 절반을 잃고 보물은 돌려받습니다. 이미 보복 선전을 포고한 세력과도 화해할 수 있지만 전쟁 상태는 그대로입니다."],["내정·위임","날씨 아이콘 표시","54~56차","지도의 도시 날씨 아이콘 읽는 법","성 옆의 작은 판이 이달 가장 확률 높은 날씨입니다(해 맑음·구름 흐림·비·눈·안개·바람). 크게 확대하면(성 크기 12px 이상) 18px, 평소에는 9px로 그립니다. 도시가 몰린 곳에서는 겹치지 않게 빈자리를 찾아 놓고, 자리가 없는 도시는 아이콘을 생략합니다 — 그런 도시는 확대하면 나타나고, 도시를 누르면 정보 패널 맨 아래 「이달 날씨」 줄에서 확률을 언제나 볼 수 있습니다. 시스템 → 설정에서 아이콘을 끌 수 있습니다."],["외교·명성","동맹 추천 표시","50차","동맹하면 유리한 상대를 외교 표에서 한눈에","외교 → 동맹(혼인 동맹)을 열면 상대 세력 표에 「추천」과 「근거」 열이 붙고, 유리한 상대 순으로 정렬됩니다. 근거는 ① 공동의 적(나와 그 세력 모두에게 적대감 60 이상인 세력, 최대 2곳까지 점수) ② 국력 비(상대가 너무 약하거나 너무 강하지 않을수록 좋음) ③ 우호도(상대의 적대감이 낮을수록 좋고 70을 넘으면 감점) ④ 국경을 맞댐입니다. ○ 유리 · △ 보통 · × 불리 표시는 참고용이며 최종 판단은 직접 하세요. 첩보가 없는 세력의 국력은 대략값으로 계산합니다. 51차부터는 동맹을 스스로 깬 적이 있는 세력에 「과거 동맹 파기」가 표시되고 점수가 깎입니다(1회 −16점, 거듭할수록 더 크게, 20년에 걸쳐 약해짐). 우리가 동맹을 깨면 10년에 걸쳐 사라지는 최대 −20%p의 수락률 불이익을 받습니다."],["외교·명성","전투 날씨 연동","48차","우기 지역은 비, 북방 겨울은 눈 전투가 늘어남","전투의 날씨가 싸우는 도시의 위도·달에 따라 정해집니다. 남방(북위 30° 미만) 5~9월 우기와 중원 7월 장마에는 비가 자주 오고(비는 원거리 공격력·이동력을 떨어뜨리고 불을 끕니다), 북방(34° 이상) 겨울에는 눈이 절반 가까이 되어 이동이 둔해집니다. 남방 겨울은 눈이 거의 없습니다. 49차부터 전투 시작 알림에 「날씨: 남방 우기 — 비」처럼 그 전투의 날씨와 이유가 한 줄로 나옵니다. 설정의 「전장 계절 표현」을 끄면 보정도 사라집니다. 50차부터는 그 아래에 「효과: 이동력 -1 · 원거리 공격 −20% · 화계 불가」처럼 날씨가 전투에 주는 효과가 한 줄로 함께 나옵니다(맑음: 화계 +5%p·불길 번짐 ×1.2 / 흐림: 없음 / 비: 이동력 -1·원거리 −20%·강 건너기 +1·화계 불가 / 눈: 이동력 -1(기병 -2)·원거리 −20%·화계 불가 / 안개: 원거리 −15%·화계 −8%p·번짐 ×0.8). 날씨 이유 문구도 계절·지역마다 여러 가지로 나옵니다. 51차부터는 전투 중 날씨가 바뀔 때도 「날씨가 바뀌었다: 비 → 맑음 / 효과: …」 알림이 나오고, 전투 화면 오른쪽 위 「날씨」 버튼을 누르면 지금 하늘의 효과·바람·이 지역 이번 달 날씨 분포를 볼 수 있습니다. 출진·이동 목표 표에도 이번 달 예상 날씨와 조심할 악천후의 효과가 함께 나옵니다."],
["내정·위임","지도 날씨 연출","46차","전략 지도에 계절별 꽃잎·구름·장마·낙엽·눈이 흐름","전략 지도 위에 계절마다 다른 도트 연출이 흐릅니다. 봄(3~5월)은 꽃잎, 여름(6~8월)은 구름 그림자가 천천히 지나가고 7월 장마철에는 비가 내리며, 가을(9~11월)은 낙엽, 겨울(12~2월)은 눈이 내립니다. 47차부터 지역별로 달라져 북방(북위 34° 이상)은 겨울 눈이 많고(37° 이상은 눈보라), 중원은 7월 장마, 남방(30° 미만)은 5~9월 우기입니다. 설정 → 지도 날씨 연출로 끌 수 있고, 저사양 모드에서는 자동으로 쉽니다."],["인사·관직","무장 비교표 · 세력 탭","45~46차","세력별로 무장 능력·전적·성장을 비교","정보 → 무장 비교표. 위쪽 세력 탭으로 우리 세력과 타 세력을 오가며 이름·소재·등급·능력·전투·일기토·성장을 비교하고 열 머리를 탭해 정렬합니다. 타 세력은 밀정을 심은 도시와 동맹국의 무장만 능력·전적이 보이고 나머지는 ?로 표시되며, 행을 탭하면 나오는 상세에서도 가려집니다. 47차부터 타국 무장 목록·등용 등 다른 무장 표에도 같은 규칙이 적용됩니다."],["내정·위임","군량 일괄 수송 우선순위","45~46차","부족 도시를 한꺼번에 채우되 전선·부족률 순으로","정보 → 군량 일괄 수송(또는 군량 보고 바로가기). 먼저 우선순위를 고릅니다: 전선 도시 우선(적과 맞닿은 도시부터) · 부족률 우선(필요량 대비 쌀이 가장 빈 도시부터) · 부족량 우선. 요약표에서 순서·부족률을 확인하고 실행하면 기존 수송 명령으로 차례로 보냅니다."],["내정·위임","위임·세부 지시","18~31차","도시를 태수에게 맡기고 방침·범위·금지 항목·목표를 정함","군사 메뉴가 아닌 '위임'에서 도시를 골라 맡깁니다. 방침(균형·내정·군비·방어), 출진 범위(자유·약한 이웃·방어 한정·금지), 세부 지시(병기 제작·탐색·징병 금지, 금 비축), 출진 목표(도시·세력)를 정합니다. 위임 도시의 군주는 출진하지 않습니다."],["내정·위임","군단 지시","35차","위임 도시를 제1~4군단으로 묶어 한 화면에서 지시","위임 → 군단 지시. 군단별 요약(도시 수·방침·범위·목표·병력)을 보고, 군단을 눌러 방침·범위·세부 지시·출진 목표를 한꺼번에 바꿉니다. '도시를 골라 일괄 변경'으로 군단 배정도 합니다."],["내정·위임","군단장·대리","36·38차","군단장의 능력이 위임 판단에 반영, 부재 시 대리","군단 지시 → 제N군단 → 군단장 임명. 통솔·지력·무력이 출진 판단 병력비를 ±보정하고, 같은 도시에 있으면 대장으로 출진합니다. 군단장이 없거나 다른 도시에 있으면 수동 지정 또는 통솔 최고 무장(자동)이 대리가 되며 보정은 절반입니다."],["내정·위임","군단 병력 재배치","36차","후방 병력을 전선 도시로 옮김","군단 지시 → 제N군단 → 병력 재배치(즉시) / 군단장이 있으면 매달 자동. 전선 도시는 맞닿은 적 도시 최대 병력만큼을 필요로 하고 후방·여유 도시가 내놓습니다. 수송비로 쌀 10%."],["내정·위임","월간 보고 경고","41차","⚠ 항목을 탭하면 그 도시로 이동","정보 → 월간 보고(또는 매달 뜨는 보고표)에서 항목을 탭하면 지도가 그 도시로 옮겨 가고 경고 표시가 깜빡입니다. 항목에 도시가 여럿이면 고를 수 있습니다. 월초 보고표에서 탭하면 이번 차례 시작 때 그 도시를 비춥니다. 군량 부족 경고는 군단 전선 도시가 보급을 받지 못할 때 뜹니다. (42차) 항목을 탭하면 종류별 바로가기가 뜹니다 — 폭동·반란·군량 바닥 항목에는 「진압·구호(시혜)」 버튼이 있어 기존 시혜 명령을 바로 실행합니다(43차) — 군량 부족: 군단 지시 열기, 도시 사건(반란·군량 바닥 등): 그 도시의 명령 화면으로 전환(차례 중에만), 전투 소식: 도시 정보·명령 화면."],
["내정·위임","군량 보급선","39차","군단 안 도시끼리 군량을 자동 분배","군단 지시 → 제N군단 → 군량 보급선(켬/끔). 매달 전선 도시의 군량이 모자라면 여유 있는 군단 도시가 보내고, 수송 손실(인접 10%·비인접 20%)이 생깁니다. 최근 보급선은 지도에 금빛 점선으로 은은하게 표시됩니다."],["내정·위임","방어전 처리·결과표","31차","적이 쳐들어올 때 묻기/자동 결판/자동 배치, 결과표 건너뛰기","시스템 → 설정에서 정합니다. 자동 결판은 전투 화면 없이 결과만 처리합니다."],["인사·관직","전적·성장 기록","43차","무장 상세에 전투·일기토 전적과 성장 추이","무장 상세의 「전적」에는 전투 승패(승률), 일기토 승·패·무, 최근 몇 년 사이의 능력 변화(1월마다 기록해 최대 6년)가 나옵니다. 그 아래 「성장」에는 무력·지력·매력·육전·수전의 도트풍 꺾은선 그래프가 그려집니다(44차). 컴퓨터 무장도 같은 규칙으로 쌓이고 저장 파일에 함께 기록됩니다. 예전 저장은 기록이 없는 상태로 시작해 불러온 해부터 쌓입니다. 표시 전용이라 밸런스에는 영향이 없습니다."],
["인사·관직","인물평·등급","42차","무장 상세에 S~D 등급·유형·한 줄 평","정보 → 무장 → 행을 탭하면 나오는 상세 화면에 「인물평」이 붙습니다. 무력·지력·매력·육전의 합으로 S(340↑)·A(300↑)·B(260↑)·C(220↑)·D 등급을 매기고, 맹장·책사·명장·덕장·문무겸전·범재 등의 유형과 쓰임새를 한 줄로 알려 줍니다. 세력 안에서 능력이 3위 안이면 서열도 함께 표시됩니다. 표시 전용이라 컴퓨터와 플레이어에 차이가 없고 전투·내정 계산에는 영향이 없습니다."],
["인사·관직","관직·공적","32차","공적을 쌓아 관직을 올리고 금으로 승진","인사 → 관직. 관직(0~6단계)은 위임·명령·전투 공적으로 오르며 능력과 월급에 영향. 컴퓨터도 같은 기준으로 승진합니다."],["인사·관직","군사 월례 조언","32차","군사를 임명하면 매달 가장 급한 건의를 카드로 알림","군사를 한 명이라도 임명하면 매달 금테 액자 카드가 뜹니다. 설정에서 끌 수 있습니다."],["인사·관직","사제(스승·제자)","RTK4","같은 도시에서 스승의 앞선 능력이 제자에게 오름","인사 → 사제. 스승이 앞선 능력치가 가끔 오르고, 36차부터 스승이 숙련한 전법 숙련도의 60%까지 전수됩니다."],["인사·관직","의형제 결의","RTK4","결의한 형제는 충성 고정, 전사하면 복수 보너스","인사 → 결의. 의형제가 죽으면 살아 있는 형제 세력이 12개월간 원수와의 전투에서 공격 +12%. 전투 연계기의 조건이기도 합니다."],["인사·관직","수련·학문","RTK4","능력 조건을 채운 무장이 특기를 익힘","인사 → 수련. 시도마다 경험이 쌓여 성공률이 오르고, 같은 특기를 가진 동료가 있으면 유리합니다."],["인사·관직","후계자 지정·교육","35·37·39차","생전에 후계자를 정하고 교육 방향을 고름","인사 → 후계. 지정하면 충성 +5, 군주 사망 시 우선 승계. 지정 후계자는 매달 확률적으로 능력이 오릅니다(최대 +8, 95까지). 교육 방향으로 지력·통솔·무력·정치(매력) 중 집중할 능력을 고릅니다. 군사·스승이 있으면 확률 보너스."],["인사·관직","후계 불만·분쟁","36·37차","밀린 가신의 충성 하락과 이반, 후계자 상실 안내","후계자 점수와 가까운 상위 2명의 충성이 한 번 떨어지고 매년 1월 더 떨어집니다. 충성 45 미만이면 일정 확률로 귀순·하야합니다. 지정 후계자가 죽으면 재지정 카드가 뜹니다. 컴퓨터도 같은 규칙."],["인사·관직","천수 경고","34차","매년 1월 수명이 다가온 무장 알림","금테 카드에서 바로 후계자 지정으로 갈 수 있습니다."],["전투·전법","전법 5종","33차","낙석·기습·고무·혼란·연노","전투에서 부대를 고른 뒤 '전법'. 인사 → 전법 수련(금 100)이나 전투 중 목격으로 익히고, 무장당 최대 3개. 재사용 3일."],["전투·전법","전법 숙련","35·38차","쓸수록 Lv이 오르고 위력·성공률이 오름","4회마다 1단계(최대 5). Lv당 위력 +3%·혼란 성공 +2%p. 전법 메뉴의 설명 수치가 Lv에 따라 바뀝니다. 수동 전투에서만 쌓입니다."],["전투·전법","전법 연출·효과음","34·38차","전법마다 직접 그린 도트 연출과 합성 효과음","낙석·기습·고무·혼란·연노와 연계기 합사·연창·연쇄에 각각 연출이 있습니다."],["전투·전법","연계기","37·38차","인접 아군과 합공·합사·연창·연쇄","합공: 낙석·기습·연노 직후 의형제·사제가 인접하면 추가 피해(×0.5). 합사: 인접 아군이 연노를 익혔으면 추가 사격(×0.6). 연창: 인접 아군이 고무를 익혔으면 사기 +6. 연쇄: 혼란이 주변 부대에 한 번 더 번짐. 컴퓨터도 노리며 쉬움·보통에서는 확률이 낮습니다."],["전투·전법","병기","RTK4","투석기·연노·충차·몽충·누선을 제작해 출진에 편성","군사 → 병기. 도시에서 제작하고 출진 때 편성합니다. 성문·성내 부대·수전에 강하고 병기 기술 Lv이 오릅니다."],["전투·전법","진형 숙련","RTK4","진형별 숙련 0~100","전투에서 쓰거나 진형 훈련으로 오르고, 진형 효과의 크기가 (0.7+숙련/100)배가 됩니다."],["전투·전법","일기토·계략","RTK4","무력으로 승부, 화계·매수·내응 등","전투의 일기토는 상대가 거절하면 사기가 떨어집니다. 화계는 바람 방향으로 번지고 비·눈에는 제한됩니다."],["외교·명성","명성","33·34차","승전·방어·시혜·선정으로 오르는 세력 평판","정보 → 명성에서 순위와 내역을 봅니다. 등용 성공률(×보정)과 외교에 영향. 칭호가 붙습니다."],["외교·명성","명성 외교","34차","명성 차이가 동맹·혼인·공동작전·항복 권고의 성공률에 가산","두 세력 명성 차이 ÷ 400을 ±12%p로 잘라 더합니다. 외교 표에 명성 열이 있습니다. 사람·컴퓨터 같은 규칙."],["외교·명성","외교 일람","RTK4","동맹·혼인 동맹·공동작전·원조·화친·포로 교환·항복 권고·천자 헌상","외교 메뉴에서 모두 터치로 합니다."],["밸런스","컴퓨터 공정성","31~39차","컴퓨터와 사람이 같은 규칙, 난이도로 보정","관직·전법·연계기·후계·명성 모두 같은 규칙을 씁니다. 쉬움·보통에서는 플레이어 상대 공세·병기 투입·연계기 확률이 낮아집니다."]];
  async function encyclopedia() {
    const rows = ENCY.map(r => ({ c: r[0], n: r[1], v: r[2], s: r[3], d: r[4] })), cats = ['내정·위임', '인사·관직', '전투·전법', '외교·명성', '밸런스'];
    await UI.table('백과 — RTK4·5 계통 시스템 (' + rows.length + '항목)', [{ k: 'c', label: '분류' }, { k: 'n', label: '시스템' }, { k: 'v', label: '차수' }, { k: 's', label: '한눈에' }], rows, { view: async r => { await UI.msg('【' + r.n + '】 ' + r.v + '\n\n' + r.d, { title: r.c }); }, filters: [{ label: '전체', fn: () => true }, ...cats.map(c => ({ label: c, fn: r => r.c === c }))], okLabel: '닫기', height: '50vh', search: r => [r.c, r.n, r.v, r.s, r.d].join(' '), searchPh: '검색 (예: 보급, 후계, 연계)' });
  }
  async function tutorial() {
    const T = ['주공, 저는 이 나라의 길잡이 군사입니다. 천하 통일의 첫걸음을 안내해 드리겠습니다.', '오른쪽 위의 정보 창이 지금 차례인 도시입니다. 지도의 도시를 탭하면 그 도시의 정보를 볼 수 있습니다.', '오른쪽 아래 명령 버튼으로 나라를 다스립니다. 버튼을 길게 누르면 무엇을 하는지 설명이 나옵니다.', '처음에는 [내정]으로 개간·상업을 키우고, [군사]→징병·훈련으로 병력을 갖추십시오. 금은 1월, 쌀은 9월에 들어옵니다.', '준비가 되면 [군사]→출진으로 이웃 도시를 공격합니다. 전투에서는 부대를 탭해 이동하고 행동을 고릅니다.', '할 일을 마치면 [휴식]으로 턴을 끝내십시오. 저장·설정·도움말은 오른쪽 위 [시스템]에 있습니다. 건투를 빕니다!'];
    for (let i = 0; i < T.length; i++) await UI.msg('(' + (i + 1) + '/' + T.length + ') ' + T[i], { img: i === 0 || i === T.length - 1 ? 'tutorial' : undefined, noHist: true });
    localStorage.setItem('sam3pwa_tut', '1');
  }
  // ---- 명예의 전당 (통일 기록 상위 10건을 이 기기에 저장)
  const HOF_KEY = 'sam3pwa_hof';
  const hofLoad = () => { try { return JSON.parse(localStorage.getItem(HOF_KEY) || '[]'); } catch (e) { return []; } };
  function hofScore(f, yrs, avgLoy) {
    const G = Game.G, st = G.stats || { won: 0, lost: 0, cap: 0 }, cs = Game.facCities(f).length, os = Game.facOffs(f).length, dm = 1 + (G.diff ?? 1) * 0.25;
    const sc = Math.round((cs * 50 + os * 10 + avgLoy * 5 + st.won * 8 - st.lost * 2 + st.cap * 5 + Math.max(0, 60 - yrs) * 30) * dm);
    return { sc, grade: sc >= 8000 ? 'S' : sc >= 6500 ? 'A' : sc >= 5000 ? 'B' : 'C', st };
  }
  async function hofShow(hi = -1) {
    const L = hofLoad(); if (!L.length) { UI.toast('아직 기록이 없습니다'); return; }
    await UI.table('명예의 전당', [{ k: 'i', label: '순위' }, { k: 'n', label: '군주' }, { k: 'sc', label: '점수', f: r => r.sc.toLocaleString('ko-KR') }, { k: 'g', label: '등급' }, { k: 'y', label: '기간', f: r => r.yrs + '년' }, { k: 'sn', label: '시나리오' }], L.map((r, i) => Object.assign({ i: (i + 1) + (i === hi ? ' ★' : '') }, r)), { banner: 'ranking', view: () => { }, okLabel: '닫기' });
  }
  async function ending(f) {
    UI.closeAll(); Audio8.play('event');
    const ru = Game.O(Game.F(f).ruler);
    const G = Game.G, Ga = n => ru.n + josa(ru.n, n).slice(ru.n.length);
    const cs = Game.facCities(f), avgLoy = cs.reduce((s, c) => s + c.loy, 0) / Math.max(1, cs.length);
    const sc = SCENARIOS.find(s => s.id === G.scen), yrs = G.year - (sc ? sc.y : G.year);
    const nm = ru.n, fam = nm[0];
    let kind = 'gen';
    if (Game.F(f).custom) kind = 'custom';
    else if (['조조', '조비', '조예', '조방', '사마의', '사마사', '사마소', '사마염'].includes(nm)) kind = 'wei';
    else if (['유비', '유선'].includes(nm)) kind = 'shu';
    else if (fam === '손') kind = 'wu';
    else if (Game.F(f).tribe || nm === '맹획') kind = 'tribe';
    if (avgLoy < 45 || (ru.giri !== undefined && ru.giri < 25)) kind = 'tyrant';
    const T = {
      wei: ['end_wei', '북방의 대군이 마지막 저항을 꺾었습니다. 검은 깃발이 장강 이남까지 휘날리고, 천하는 하나의 법도 아래 놓였습니다.', '둔전으로 곡식이 쌓이고 인재를 가리지 않고 등용하니, 새 왕조의 기틀은 단단했습니다. 후세 사람들은 ' + Ga('을/를') + ' 난세를 끝낸 패자(覇者)로 기억합니다.'],
      shu: ['end_shu', '한실 부흥의 깃발이 마침내 천하에 펼쳐졌습니다. 낡은 왕조의 이름이 다시 백성들의 입에 오르내립니다.', '인덕으로 다스리니 들판에는 곡식이 익고 아이들의 웃음소리가 돌아왔습니다. ' + Ga('은/는') + ' 의(義)로 천하를 얻은 군주로 이름을 남겼습니다.'],
      wu: ['end_wu', '강동에서 일어난 수군이 천하의 물길을 모두 손에 넣었습니다. 장강 위에 불꽃과 등불이 밤새 꺼지지 않습니다.', '남방의 부와 북방의 땅이 하나로 묶이니, 강동 손씨의 꿈이 마침내 이루어졌습니다. 사람들은 ' + Ga('을/를') + ' 강과 바다의 제왕이라 불렀습니다.'],
      custom: ['end_custom', '어디서 왔는지 아무도 몰랐던 한 영웅이 군웅들을 모두 굴복시켰습니다. 제후들의 깃발이 차례로 내려지고 새 왕조의 깃발이 오릅니다.', '역사서에 없던 이름 ' + Ga('이/가') + ' 새로운 역사의 첫 장이 되었습니다. 이제 이 왕조의 앞날은 그대의 손에 달려 있습니다.'],
      tyrant: ['end_tyrant', '천하는 통일되었으나, 그것은 칼과 공포로 이룬 통일이었습니다. 성마다 무거운 침묵이 감돕니다.', '백성들은 숨죽여 지내고, 어둠 속에서는 벌써 다음 난세를 꿈꾸는 자들이 꿈틀거립니다. ' + Ga('의') + ' 왕조가 얼마나 이어질지는 아무도 알 수 없습니다.'],
      tribe: ['end_nanman', '남쪽 밀림에서 일어난 코끼리 부대가 중원의 성문을 차례로 열었습니다. 아무도 상상하지 못한 통일입니다.', '남만의 왕 ' + Ga('은/는') + ' 중원의 예법과 남방의 기개를 함께 아우르는 새 나라를 세웠습니다. 사람들은 그를 밀림에서 온 천자라 불렀습니다.'],
      gen: ['ending', '오랜 난세가 끝나고 새로운 왕조가 열렸습니다. 지친 병사들이 고향으로 돌아갑니다.', '백성들은 태평성대를 노래하며, ' + Ga('의') + ' 이름은 천추에 길이 남을 것입니다.'] }[kind];
    await UI.msg(G.year + '년 ' + G.month + '월, ' + Ga('이/가') + ' 마침내 천하를 통일했습니다!\n' + T[1], { img: T[0] });
    await UI.msg(T[2] + '\n\n— 완 —', { o: ru, img: { wei: 'epi_court', wu: 'epi_court', custom: 'epi_court', shu: 'epi_people', gen: 'epi_people', tribe: 'epi_people', tyrant: 'epi_tomb' }[kind] });
    await UI.msg('【통일 기록】\n군주: ' + nm + ' (' + Game.TITLES[G.emperorTitle[f] || 0] + ')\n소요 기간: ' + yrs + '년\n도시: ' + cs.length + '   장수: ' + Game.facOffs(f).length + '\n평균 민충: ' + Math.round(avgLoy) + '   난이도: ' + (Math.round((G.diff ?? 1) * 2) + 1) + '\n결말: ' + { wei: '패자의 왕조', shu: '한실 부흥', wu: '강동의 제국', custom: '새 영웅의 왕조', tyrant: '공포의 통일', gen: '태평성대', tribe: '밀림의 천자' }[kind], { o: ru });
    { const H = hofScore(f, yrs, avgLoy), L = hofLoad(), rec = { n: nm, sc: H.sc, g: H.grade, yrs, sn: (sc && sc.t) || '', d: new Date().toISOString().slice(0, 10) };
      L.push(rec); L.sort((a, b) => b.sc - a.sc); const idx = L.indexOf(rec); try { localStorage.setItem(HOF_KEY, JSON.stringify(L.slice(0, 10))); } catch (e) { }
      await UI.msg('【평가】 ' + H.grade + '등급 · ' + H.sc.toLocaleString('ko-KR') + '점\n전적: ' + H.st.won + '승 ' + H.st.lost + '패 · 포로 ' + H.st.cap + '명' + (idx < 10 ? '\n명예의 전당 ' + (idx + 1) + '위에 올랐습니다!' : ''), { o: ru });
      if (idx < 10) await hofShow(idx); }
    Audio8.play('ending'); await UI.msg('제작: 비공식 팬 리메이크\n그래픽·음악·프로그램 모두 새로 제작\n\n플레이해 주셔서 감사합니다.', { img: 'coronation' }); title();
  }
  async function defeat(f) {
    UI.closeAll(); Audio8.play('gameover');
    const G = Game.G, fx = Game.F(f), ru = Game.O(fx.ruler), nm = ru.n, Ga = n => nm + josa(nm, n).slice(nm.length);
    const dead = ru.st === 'dead';
    let kind = 'gen';
    if (fx.custom) kind = 'custom'; else if (['조조', '조비', '조예', '조방', '사마의', '사마사', '사마소', '사마염'].includes(nm)) kind = 'wei'; else if (['유비', '유선'].includes(nm)) kind = 'shu'; else if (nm[0] === '손') kind = 'wu'; else if (['동탁', '여포', '원술', '원소'].includes(nm)) kind = 'proud';
    const T = {
      wei: '패업을 눈앞에 두고 북방의 깃발이 꺾였습니다. 천하를 호령하던 위세도 한순간의 꿈이었습니다.',
      shu: '한실 부흥의 꿈은 끝내 이루어지지 못했습니다. 그러나 그 의로운 뜻은 백성들의 이야기 속에 오래 남을 것입니다.',
      wu: '강동의 물길은 적의 손에 넘어갔습니다. 장강의 물결만이 옛 영화를 기억합니다.',
      custom: '홀연히 나타났던 영웅은 역사에 이름을 새기지 못한 채 사라졌습니다. 그러나 누가 알겠습니까, 다시 일어설 날이 올지.',
      proud: '하늘을 찌르던 오만은 결국 스스로를 무너뜨렸습니다. 사람들은 그 몰락을 두고두고 교훈으로 삼았습니다.',
      gen: '세력은 무너지고 장수들은 흩어졌습니다. 난세는 또 다른 영웅을 기다립니다.' }[kind];
    await UI.msg(G.year + '년 ' + G.month + '월, ' + Game.fname(f) + josa(Game.fname(f), '이/가').slice(Game.fname(f).length) + ' 멸망했습니다.\n' + (dead ? Ga('은/는') + ' 최후를 맞았습니다.' : Ga('은/는') + ' 몇몇 충신과 함께 행방을 감추었습니다.'), { img: dead ? 'defeat_fall' : 'defeat_exile', o: ru });
    await UI.msg(T + '\n\nGAME OVER', { img: 'gameover' }); title();
  }
  async function gameOver(t) { UI.closeAll(); Audio8.play('gameover'); await UI.msg(t + '\n\nGAME OVER', { img: 'gameover' }); title(); }
  return { delegBar, help: helpScreen, ency: encyclopedia, tutorial, title, showMain, setTurnResolver, endTurn, refresh, ending, gameOver, defeat, settings, saveSettings, get turnActive() { return !!turnRes; }, get busy() { return busy; } };
})();

window.addEventListener('load', () => {
  Portrait.loadAtlas().then(() => { if (Game.G) { Main.refresh(Game.G.cur ?? -1); } });
  Main.saveSettings();
  Main.title();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e=>console.warn('오프라인 설치 실패',e));
  document.addEventListener('visibilitychange', () => { if (document.hidden) Audio8.stop(); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
});
window.addEventListener('error', e => { console.error('ERR', e.message); });
