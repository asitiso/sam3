'use strict';
// ===== UI: 터치 전용 모달/메뉴/표/숫자입력 (모두 Promise 기반) =====
const UI = (() => {
  const layer = () => $('#modal');
  const stack = [];
  // 고스트 탭 방지: 방금 열린 '그 창'에 대한 탭만 무시한다(다른 흐름이 창을 열어도 입력이 잠기지 않도록). 같은 창에서 3번 연속 막히면 통과.
  let lastOpen = 0, lid = 0;
  const ghost = e => { const ml = e && e.target && e.target.closest ? e.target.closest('.mlayer') : null; const t0 = ml && ml._t0 !== undefined ? ml._t0 : lastOpen; if (performance.now() - t0 >= 220) return false; if (ml) { ml._gb = (ml._gb || 0) + 1; if (ml._gb >= 3) return false; } return true; };
  let msgSpeed = 2; // 0 즉시 ~ 3 느림
  const dlog = []; const D = (k, x) => { dlog.push(Math.round(performance.now()) + ' ' + k + ' ' + (x || '')); if (dlog.length > 60) dlog.shift(); };
  document.addEventListener('click', e => D('click', (e.target && (e.target.tagName + '.' + e.target.className)) + ' ghost=' + ghost()), true);
  function open(content, opts = {}) {
    lastOpen = performance.now(); D('open', (opts.title || '') + '|' + (content.textContent || '').slice(0, 30) + ' depth=' + (stack.length + 1));
    const ml = el('div', { class: 'mlayer' + (opts.clear ? ' clear' : '') + (opts.bottom ? ' bottom' : '') }); ml._t0 = lastOpen; ml.dataset.lid = ++lid;
    const box = el('div', { class: 'win mbox ' + (opts.cls || ''), style: opts.style || {} });
    const head = el('div', { class: 'modalhead' });
    if (opts.title) head.append(el('h2', {}, opts.title));
    if (!opts.noClose) { const close = el('button', { class: 'btn modalclose', type: 'button', 'aria-label': '창 닫기', onclick: e => { e.stopPropagation(); if (stack[stack.length - 1] === h && !ghost(e)) dismissTop(); } }, '×'); head.append(close); }
    if (head.childNodes.length) box.append(head);
    box.append(content);
    ml.append(box); layer().append(ml);
    const h = { ml, box, cancel: null, close() { D('close', (box.textContent || '').slice(0, 20)); ml.remove(); const i = stack.indexOf(h); if (i >= 0) stack.splice(i, 1); } };
    stack.push(h);
    if (opts.tapClose) ml.addEventListener('click', e => { if (e.target === ml && !ghost(e)) opts.tapClose(); });
    // 팝업 내부의 길게 누르기는 입력·스크롤을 취소하지 않는다. 명시적인 닫기 버튼을 사용한다.
    return h;
  }
  // 맨 위 창을 기본 응답으로 닫는다 (기다리는 Promise도 함께 끝낸다)
  function dismissTop() { const h = stack[stack.length - 1]; if (!h) return false; if (h.cancel) h.cancel(); else h.close(); return true; }
  // 모두 닫기: 창만 지우지 않고 각 창의 Promise를 기본값으로 끝내 게임 진행이 멈추지 않게 한다
  function closeAll() { D('closeAll', 'n=' + stack.length); let n = 0; while (stack.length && n++ < 50) dismissTop(); layer().innerHTML = ''; }
  // 감시: DOM과 창 목록이 어긋나면 바로잡는다 (떨어져 나간 창 정리)
  setInterval(() => { for (const h of stack.slice()) if (!h.ml.isConnected) { D('orphan', ''); if (h.cancel) h.cancel(); else h.close(); } const L = layer(); if (L) for (const ml of [...L.children]) if (!stack.some(h => h.ml === ml)) { D('strayLayer', ''); ml.remove(); } }, 2000);
  function longPress(b,fn){let tm=0,fired=false,x=0,y=0,pid=null;const clear=()=>{clearTimeout(tm);tm=0;};b.addEventListener('pointerdown',e=>{if(e.isPrimary===false)return;clear();fired=false;pid=e.pointerId;x=e.clientX;y=e.clientY;tm=setTimeout(()=>{if(!b.isConnected||b.disabled)return;fired=true;Audio8.sfx('ok');fn();},550);});b.addEventListener('pointermove',e=>{if(e.pointerId===pid&&TouchMath.moved(e.clientX,e.clientY,x,y))clear();});for(const ev of ['pointerup','pointerleave','pointercancel','lostpointercapture'])b.addEventListener(ev,clear);b.addEventListener('click',e=>{if(fired){fired=false;e.stopImmediatePropagation();e.preventDefault();}},true);b.addEventListener('contextmenu',e=>e.preventDefault());}
  function btn(label, onclick, cls = '') { return el('button', { class: 'btn ' + cls, onclick: e => { e.stopPropagation(); if (ghost(e)) return; Audio8.sfx(cls.includes('red') ? 'cancel' : 'tap'); onclick(e); } }, label); }
  // 같은 사건에도 그림 변주 (절반 확률로 다른 그림)
  const ALT = { harvest: ['harvest_b'], flood: ['flood_b'], newyear: ['newyear_b'], rebellion: ['rebellion_b'], sangu: ['sangu_snow'], duel: ['duel2'], plague: ['plague_b'], locust: ['locust_b'], bandits: ['bandits_b'], recruit: ['recruit_b'], spy: ['spy_b'], merchant: ['merchant_b'], march: ['march_b'] };
  const altImg = n => ALT[n] && Math.random() < .5 ? ALT[n][Math.floor(Math.random() * ALT[n].length)] : n;
  const rankIconCache = {};
  function rankIcon(rk) { // 관직 아이콘 (직접 그린 16x16 도트: 동 → 은 → 금, 별 수 = 관직 안에서의 단계)
    if (!(rk > 0 && rk <= 6)) return el('span', {});
    if (!rankIconCache[rk]) { const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const g = cv.getContext('2d'); const col = rk >= 5 ? ['#f6d860', '#b8860b', '#fff2a8'] : rk >= 3 ? ['#d6dde6', '#7d8794', '#ffffff'] : ['#c88650', '#7a4a22', '#f0b987'];
      g.fillStyle = col[1]; for (const [x, y, w, h] of [[3, 2, 10, 1], [2, 3, 12, 8], [3, 11, 10, 1], [4, 12, 8, 1], [5, 13, 6, 1], [6, 14, 4, 1]]) g.fillRect(x, y, w, h);
      g.fillStyle = col[0]; for (const [x, y, w, h] of [[4, 3, 8, 1], [3, 4, 10, 6], [4, 10, 8, 1], [5, 11, 6, 1], [6, 12, 4, 1]]) g.fillRect(x, y, w, h);
      g.fillStyle = col[2]; g.fillRect(4, 3, 3, 1); g.fillRect(3, 4, 1, 3);
      g.fillStyle = col[1]; const xs = (rk % 2 === 1) ? [7] : [5, 9]; for (const x of xs) { g.fillRect(x, 5, 2, 1); g.fillRect(x - 1, 6, 4, 2); g.fillRect(x, 8, 2, 1); }
      if (rk >= 5) { g.fillStyle = col[0]; g.fillRect(0, 4, 2, 1); g.fillRect(1, 3, 1, 1); g.fillRect(14, 4, 2, 1); g.fillRect(14, 3, 1, 1); }
      rankIconCache[rk] = cv.toDataURL(); }
    return el('img', { class: 'px rkicon', src: rankIconCache[rk], alt: Game.RANK[rk] }); }
  function advice(o, text, more, title, moreLabel) { // 군사의 월례 조언: 화면을 막지 않는 카드 (군사 초상은 금테 액자)
    document.querySelectorAll('.advcard').forEach(x => x.remove());
    const card = el('div', { class: 'advcard' }, el('div', { class: 'sframe' }, portraitImg(o)), el('div', { class: 'col grow' }, el('div', { class: 'nm' }, title || ('군사 ' + o.n + (o.rk ? ' · ' + Game.RANK[o.rk] : '') + '의 조언')), el('div', { class: 'tx' }, fixJosa(text))), more ? btn(moreLabel || '건의 전체', () => { card.remove(); more(); }) : null, btn('✕', () => card.remove()));
    document.body.append(card); setTimeout(() => card.remove(), 8000);
  }
  // 59차: 상황별 조언 카드 — 화면을 막지 않고, 바로 해당 명령으로 가는 큰 버튼(터치 영역 2.8em 이상)을 붙인다
  function tipCard(text, acts, ms) {
    document.querySelectorAll('.tipcard').forEach(x => x.remove());
    const card = el('div', { class: 'tipcard' }, el('div', { class: 'tx' }, fixJosa(text)), el('div', { class: 'acts' }, ...(acts || []).map(a => btn(a.label, () => { card.remove(); a.fn(); }, 'gold')), btn('닫기', () => card.remove())));
    document.body.append(card); setTimeout(() => card.remove(), ms || 12000); return card;
  }
  function portraitImg(o) { return el('img', { class: 'px', src: Game.portrait(o), alt: o.n }); }
  // 메시지 (탭하면 진행)
  function eventImg(n,cls,legacy=n){const modern=typeof Main!=='undefined'&&!Main.settings.classicUI&&UXArt.eventUrl(n);const im=el('img',{class:cls+(modern?' uxevent':' px'),src:modern||'assets/img/'+legacy+'.png',alt:''});if(modern)im.addEventListener('error',()=>{im.src='assets/img/'+legacy+'.png';im.classList.remove('uxevent');im.classList.add('px')},{once:true});return im;}
  function msg(text, opts = {}) {
    text = fixJosa(text).replace(/⚠️?/g, '※');
    if (opts.auto === undefined && typeof Game !== 'undefined' && Game.quiet && Game.quiet()) opts = { ...opts, auto: 1400 }, (Game.G.qlog = Game.G.qlog || []).push(String(text).split('\n')[0].slice(0, 56)), Game.G.qlog.length > 40 && Game.G.qlog.shift(); // 일괄 종료 직후 한 달: 알림창은 저절로 닫힌다(결정을 묻는 창은 그대로)
    try { if (opts.img && !opts.noHist && typeof Game !== 'undefined' && Game.G && !Game.G.over && !['newyear', 'gameover'].includes(opts.img)) { const G = Game.G; (G.hist = G.hist || []).push({ y: G.year, m: G.month, t: text.split('\n')[0].slice(0, 70), img: opts.img }); if (G.hist.length > 300) G.hist.shift(); } } catch (e) { }
    return new Promise(res => {
      const txt = el('div', { class: 'txt' });
      const wrap = el('div', { class: 'col grow' });
      if (opts.o) wrap.append(el('div', { class: 'nm' }, opts.o.n));
      wrap.append(txt);
      const body = el('div', { class: 'col' });
      if(opts.img)body.append(eventImg(opts.img,'evimg',altImg(opts.img)));
      const mw = el('div', { class: 'msgwin' }, opts.o ? portraitImg(opts.o) : null, wrap);
      body.append(mw);
      const next = el('div', { class: 'next' }, '▼');
      const h = open(body, { bottom: !opts.img && !opts.center, clear: opts.clear, title: opts.title, style: { width: opts.img ? 'min(100%,44em)' : 'min(100%,48em)' } });
      h.box.append(next);
      let i = 0, done = false, t;
      const sp = [0, 8, 22, 45][msgSpeed];
      const finish = () => { done = true; clearInterval(t); txt.textContent = text; };
      const st0 = performance.now();
      if (!sp) finish(); else t = setInterval(() => { i = Math.max(i + 1, Math.floor((performance.now() - st0) / sp)); txt.textContent = text.slice(0, i); if (i >= text.length) finish(); }, sp);
      h.cancel = () => { finish(); clearTimeout(auto); h.close(); res(); };
      let auto = null;
      if (opts.auto) auto = setTimeout(() => { finish(); h.close(); res(); }, opts.auto);
      h.ml.addEventListener('click', e => {
        D('msgclick', 'done=' + done + ' i=' + i + '/' + text.length + ' ghost=' + ghost());
        e.stopPropagation(); if (ghost(e)) return;
        if (!done) { finish(); return; }
        clearTimeout(auto); Audio8.sfx('tap'); h.close(); res();
      });
    });
  }
  function confirm(text, opts = {}) {
    text = fixJosa(text);
    return new Promise(res => {
      const body = el('div', { class: 'col' });
      if(opts.img)body.append(eventImg(opts.img,'evimg'));
      body.append(el('div', { class: 'msgwin' }, opts.o ? portraitImg(opts.o) : null, el('div', { class: 'col grow' }, opts.o ? el('div', { class: 'nm' }, opts.o.n) : null, el('div', { class: 'txt' }, text))));
      const h = open(body, { title: opts.title, style: { width: 'min(100%,40em)' } });
      const bs = el('div', { class: 'mbtns' },
        btn(opts.no || '아니오', () => { h.close(); res(false); }, 'red'),
        btn(opts.yes || '예', () => { h.close(); Audio8.sfx('ok'); res(true); }, 'gold'));
      h.box.append(bs); h.cancel = () => { h.close(); res(false); };
    });
  }
  // 메뉴: items [{label, value, disabled, sub}]
  // 명령 메뉴·표 위에 붙는 그림띠(제목 앞부분으로 고른다). opts.banner가 있으면 그것을, opts.noBanner면 붙이지 않는다
  const MENU_ART = [['군사', 'march_b'], ['내정', 'harvest'], ['인사', 'council'], ['외교', 'alliance'], ['계략', 'scheme'], ['정보', 'ranking'], ['상인', 'merchant'], ['등용 대상', 'recruit'], ['임명', 'coronation'], ['하사할 보물', 'emperor'],
    ['시스템', 'capital', 1], ['설정', 'seasons', 1], ['도움말', 'tutorial', 1], ['저장할 슬롯', 'tongque', 1], ['불러올 슬롯', 'tongque', 1], ['난이도', 'council', 1], ['플레이 방식', 'newruler', 1], ['군주 순위', 'ranking'], ['외교 관계', 'alliance'], ['포로', 'prisoner'], ['호출할 무장', 'recruit_b'], ['등용할 무장', 'recruit'], ['월간 보고', 'seasons'], ['후계자', 'coronation'], ['위임할 도시', 'council'], ['총대장', 'march']];
  const artFor = (title, opts) => { if (opts.noBanner) return null; const scene=opts.scene||(!opts.banner&&[['군사','barracks'],['내정','office'],['인사','office'],['외교','diplomacy'],['상인','market'],['병기 제작','workshop'],['천자','palace'],['임명','palace'],['후계자','palace']].find(([k])=>String(title).startsWith(k))?.[1]);if(scene&&!Main.settings.classicUI)return el('img',{class:'tbanner uxscene',src:UXArt.url('scene-'+scene),alt:''}); const m = MENU_ART.find(([k]) => String(title).startsWith(k)) || []; const n = opts.banner || m[1]; return n?eventImg(n,'tbanner'+(m[2]&&!opts.banner?' sm':'')):null; };
  function menu(title, items, opts = {}) {
    return new Promise(res => {
      const list = el('div', { class: 'menulist content' });
      if (opts.cols) list.style.gridTemplateColumns = 'repeat(' + (opts.cols >= 4 && innerWidth < 960 && items.some(x => x.sub) ? 3 : opts.cols) + ',1fr)'; // 좁은 화면에서는 부제가 있는 4열 메뉴를 3열로
      const h = open(el('div', { class: 'col', style: { minHeight: 0 } }, artFor(title, opts), opts.text ? el('div', {}, opts.text) : null, list), { title, noClose: opts.cancel === false, style: { width: opts.width || (opts.cols >= 3 && items.some(x => x.sub) ? 'min(100%,44em)' : 'min(100%,34em)') }, tapClose: opts.cancel === false ? null : () => { h.close(); res(null); } });
      for (const it of items) {
        const b = btn([it.art ? el('img',{class:'choiceart',src:it.art,alt:''}) : null, it.label, it.sub ? el('small', {}, it.sub) : null], () => { h.close(); res(it.value); }, it.cls || '');
        if (it.disabled) b.disabled = true;
        list.append(b);
      }
      if (opts.cancel !== false) h.box.append(el('div', { class: 'mbtns' }, btn(opts.cancelLabel || '취소', () => { h.close(); res(null); }, opts.cancelLabel ? '' : 'red')));
      h.cancel = () => { h.close(); res(opts.cancel === false && items.find(it => !it.disabled) ? items.find(it => !it.disabled).value : null); };
    });
  }
  // 표 선택: cols [{k,label,f?}], rows (objects). opts.multi, max, min, disabledFn, info, okLabel
  // 도시 일람용 도트 성채 아이콘(규모에 따라 모양이 달라지고 깃발은 소유 세력 색) — 직접 그린 그림
  const _castle = {};
  function castleIcon(color, tier) {
    const k = color + '|' + tier; if (_castle[k]) return _castle[k];
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const g = cv.getContext('2d');
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const W1 = '#b8b090', W2 = '#8a8466', W3 = '#5a5640', DK = '#1c1a14';
    R('#3a5a2a', 0, 14, 16, 2); R('#4a7a34', 0, 14, 16, 1); // 땅
    if (tier === 0) { // 작은 성채(관문)
      R(W2, 3, 8, 10, 6); R(W1, 3, 8, 10, 1); for (let x = 3; x < 13; x += 3) R(W1, x, 7, 2, 1); R(DK, 7, 10, 2, 4); R(W3, 3, 13, 10, 1);
    } else if (tier === 1) { // 중간 성(좌우 망루)
      R(W2, 2, 9, 12, 5); R(W1, 2, 9, 12, 1); R(W2, 1, 5, 4, 9); R(W2, 11, 5, 4, 9); R(W1, 1, 5, 4, 1); R(W1, 11, 5, 4, 1);
      for (const x of [1, 3]) R(W1, x, 4, 1, 1); for (const x of [11, 13]) R(W1, x, 4, 1, 1); R(DK, 7, 10, 2, 4); R(DK, 2, 7, 1, 2); R(DK, 12, 7, 1, 2); R(W3, 1, 13, 14, 1);
    } else { // 대도시(중앙 누각 + 망루)
      R(W2, 1, 10, 14, 4); R(W1, 1, 10, 14, 1); R(W2, 0, 6, 4, 8); R(W2, 12, 6, 4, 8); R(W1, 0, 6, 4, 1); R(W1, 12, 6, 4, 1);
      R(W2, 5, 4, 6, 10); R(W1, 5, 4, 6, 1); R('#8a3a2a', 4, 2, 8, 2); R('#b0503a', 5, 1, 6, 1); R(DK, 7, 10, 2, 4); R(DK, 7, 6, 2, 2); R(DK, 1, 8, 1, 2); R(DK, 14, 8, 1, 2); R(W3, 0, 13, 16, 1);
    }
    if (color && color !== '#777') { const fy = tier === 2 ? 0 : tier === 1 ? 1 : 3, fx = tier === 2 ? 8 : tier === 1 ? 2 : 8; R('#2a2218', fx, fy, 1, 4); R(color, fx + 1, fy, 3, 2); }
    return _castle[k] = cv.toDataURL();
  }
  const _item = {};
  function itemIcon(kind) { // 보물 종류별 도트 아이콘(명마·무기·명검·서적·보물)
    if (_item[kind]) return _item[kind];
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const g = cv.getContext('2d');
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (kind === '명마') { R('#6a2a1a', 3, 6, 9, 5); R('#8a3a22', 3, 6, 9, 1); R('#6a2a1a', 10, 3, 3, 4); R('#8a3a22', 12, 3, 2, 2); R('#2a1208', 10, 2, 1, 2); R('#6a2a1a', 4, 11, 1, 4); R('#6a2a1a', 7, 11, 1, 4); R('#6a2a1a', 10, 11, 1, 4); R('#2a1208', 2, 6, 1, 4); R('#e0c040', 9, 5, 1, 2); R('#fff', 13, 3, 1, 1); }
    else if (kind === '무기') { R('#6a4a22', 7, 4, 2, 11); R('#c0c8d0', 5, 1, 6, 1); R('#e8eef4', 6, 0, 4, 1); R('#c0c8d0', 4, 2, 3, 3); R('#c0c8d0', 9, 2, 3, 3); R('#9aa4b0', 7, 1, 2, 4); R('#b03030', 7, 5, 2, 2); R('#2a1a08', 7, 14, 2, 1); }
    else if (kind === '명검') { R('#e8eef4', 7, 0, 2, 10); R('#9aa4b0', 8, 0, 1, 10); R('#e8eef4', 7, 0, 1, 1); R('#e0c040', 4, 10, 8, 1); R('#b08820', 4, 11, 8, 1); R('#6a2a1a', 7, 12, 2, 3); R('#e0c040', 7, 15, 2, 1); R('#4a9ae0', 7, 4, 1, 1); }
    else if (kind === '서적') { R('#4a2a1a', 3, 2, 10, 12); R('#a0603a', 4, 2, 9, 11); R('#e8d8a8', 5, 3, 7, 9); R('#7a6a48', 6, 5, 5, 1); R('#7a6a48', 6, 7, 5, 1); R('#7a6a48', 6, 9, 4, 1); R('#b03030', 3, 2, 1, 12); }
    else { R('#8a1818', 3, 8, 10, 6); R('#c02828', 3, 8, 10, 1); R('#e0c040', 5, 6, 6, 2); R('#b08820', 5, 7, 6, 1); R('#3a9a58', 6, 2, 4, 4); R('#7adf98', 7, 3, 2, 2); R('#e0c040', 3, 13, 10, 1); } // 옥새·부채 등 보물
    return _item[kind] = cv.toDataURL();
  }
  function bannerImg(color, portraitSrc) { // 세력 일람용: 군주 초상 + 세력 색 깃발띠
    return el('span', { class: 'bnr', style: '--fc:' + (color || '#777') }, portraitSrc ? el('img', { class: 'thm', src: portraitSrc, alt: '' }) : null);
  }
  // 무장 표의 첫 칸에 작은 초상(무장·군주 행에만)
  function thumbOf(r) { try { if (!r || typeof r.id !== 'number' || typeof Game === 'undefined' || typeof OFFICERS === 'undefined') return null; if (!(r.custom || (OFFICERS[r.id] && OFFICERS[r.id].n === r.n))) return null; return el('img', { class: 'thm', src: Game.portrait(r), alt: '' }); } catch (e) { return null; } }
  function table(title, cols, rows, opts = {}) {
    return new Promise(res => {
      const sel = new Set(opts.preselect || []); let cards=!!opts.officerCards&&innerWidth<=1100;try{const pref=localStorage.getItem('sam3_officer_view');if(opts.officerCards&&pref)cards=pref==='cards';}catch(e){}
      let sortK = opts.sortKey || null, sortDir = -1, filt = 0, q = '', tab = opts.tab || 0; if (opts.tabs) rows = opts.tabs[tab].rows;
      const tbar = opts.tabs ? el('div', { class: 'fbar tabs' }) : null;
      const drawT = () => { if (!tbar) return; tbar.innerHTML = ''; opts.tabs.forEach((tb, k) => tbar.append(btn(tb.label, () => { if (k === tab) return; tab = k; rows = tb.rows; filt = 0; sortK = null; drawT(); drawF(); render(); }, k === tab ? 'gold' : ''))); const on = tbar.querySelector('.gold'); if (on && on.scrollIntoView) { try { tbar.scrollLeft = Math.max(0, on.offsetLeft - 40); } catch (e) { } } };
      const fbar = opts.filters && opts.filters.length ? el('div', { class: 'fbar' }) : null;
      const drawF = () => { if (!fbar) return; fbar.innerHTML = ''; opts.filters.forEach((fl, k) => { const n = rows.filter(fl.fn).length; if (k > 0 && n === 0 && k !== filt) return; const b = btn(fl.label + ' ' + n, () => { filt = k; drawF(); render(); }, k === filt ? 'gold' : ''); fbar.append(b); }); };
      const tb = el('tbody'); const thr = el('tr');
      const sbox = opts.search ? el('input', { type: 'search', class: 'tsearch', placeholder: opts.searchPh || '검색어 입력 (탭하면 키보드)', enterkeyhint: 'search', autocomplete: 'off' }) : null; if (sbox) sbox.addEventListener('input', () => { q = sbox.value.trim().toLowerCase(); render(); });
      const tableEl=el('table',{class:'tbl'},el('thead',{},thr),tb), cardList=el('div',{class:'offcardlist'});const wrap=el('div',{class:'content',style:{maxHeight:opts.height||'62vh'}},tableEl,cardList);
      const controls=opts.officerCards?el('div',{class:'offcontrols'}):null;
      const toggle=controls?btn(cards?'표 보기':'카드 보기',()=>{cards=!cards;try{localStorage.setItem('sam3_officer_view',cards?'cards':'table')}catch(e){}render()}):null;
      const sortSelect=controls?el('select',{'aria-label':'정렬 기준'},el('option',{value:''},'기본 순서'),...cols.filter(c=>c.k!=='n').map(c=>el('option',{value:c.k},c.label+'순'))):null;
      if(controls){sortSelect.addEventListener('change',()=>{sortK=sortSelect.value||null;sortDir=-1;render()});controls.append(toggle,sortSelect,btn('순서 반전',()=>{sortDir=-sortDir;render()}));}
      for (const c of cols) thr.append(el('th', { onclick: () => { if (sortK === c.k) sortDir = -sortDir; else { sortK = c.k; sortDir = -1; } render(); } }, c.label));
      const info = el('div', { style: { fontSize: '.9em', color: '#bcd', minHeight: '1.2em' } });
      const val = (r, c) => c.v ? c.v(r) : r[c.k];
      function render() {
        const oldScroll=wrap.scrollTop; tb.innerHTML='';cardList.replaceChildren();tableEl.style.display=cards?'none':'';cardList.style.display=cards?'grid':'none';if(toggle)toggle.textContent=cards?'표 보기':'카드 보기';if(sortSelect)sortSelect.value=sortK||'';
        let rs = fbar ? rows.filter(opts.filters[filt].fn) : rows.slice();
        if (q) { const qs = q.split(/\s+/).filter(Boolean); rs = rs.filter(r => { const hay = (opts.search === true ? cols.map(c => String(val(r, c))).join(' ') : opts.search(r)).toLowerCase(); return qs.every(w => hay.includes(w)); }); }
        if (sortK) { const c = cols.find(x => x.k === sortK); rs.sort((a, b) => { const x = val(a, c), y = val(b, c); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; }); }
        for (const r of rs) {
          const dis = opts.disabledFn && opts.disabledFn(r);
          const tr = el('tr', { class: (sel.has(r) ? 'sel ' : '') + (dis ? 'dis' : ''), tabindex: dis ? '-1' : '0', 'aria-selected': opts.multi ? String(sel.has(r)) : null });
          tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tr.click(); } });
          let ci = 0; for (const c of cols) { const raw = val(r, c); const shown = c.f ? c.f(r) : raw; const num = (typeof raw === 'number' && (typeof shown === 'number' || /^(약 )?[-+]?[\d,.]+(%|만|천)?$/.test(String(shown)))) || (typeof shown === 'string' && /^(약 )?[-+]?[\d,.]+(%|만|천)?$/.test(shown)) || shown === '-' || shown === '?'; const txt = typeof shown === 'number' && !Number.isInteger(shown) ? Math.round(shown) : shown; const tn = ci++ === 0 ? (opts.thumb ? opts.thumb(r) : thumbOf(r)) : null; const wi = typeof txt === 'string' && /^⚠\uFE0F?\s/.test(txt); tr.append(tn ? el('td', { class: 't' }, tn, txt) : wi ? el('td', { class: 't' }, el('span', { class: 'wico' }), ' ' + txt.replace(/^⚠\uFE0F?\s*/, '')) : el('td', { class: num ? 'n' : 't' }, txt)); }
          const choose=e=>{
            if (ghost(e)) return;
            if (dis) { Audio8.sfx('err'); if (typeof dis === 'string') toast(dis); return; }
            Audio8.sfx('tap');
            if (opts.multi) { if (sel.has(r)) sel.delete(r); else if (opts.max==null || sel.size < opts.max) sel.add(r); else toast('최대 ' + opts.max + '명까지 선택할 수 있습니다'); render(); }
            else if (opts.view) { Promise.resolve(opts.view(r)).then(v => { if (v === 'close') { h.close(); res([]); } }); }
            else { h.close(); res([r]); }
          };
          if(cards){const active=sel.has(r),pic=opts.thumb?opts.thumb(r):thumbOf(r);const details=cols.filter(c=>c.k!=='n'&&c.k!=='recommend').map(c=>{const shown=c.f?c.f(r):val(r,c);return el('span',{class:'offstat'},el('small',{},c.label),el('b',{},shown??'-'));});const rec=cols.find(c=>c.k==='recommend');const card=el('button',{type:'button',class:'offcard'+(active?' selected':'')+(dis?' disabled':''),'aria-pressed':opts.multi?String(active):null,onclick:choose},pic,el('div',{class:'offcardbody'},el('div',{class:'offcardname'},el('b',{},cols[0].f?cols[0].f(r):r.n),rec?el('strong',{},rec.f?rec.f(r):val(r,rec)):null,opts.multi?el('span',{class:'offcheck'},active?'✓':'＋'):null),el('div',{class:'offstats'},...details)));if(dis)card.setAttribute('aria-disabled','true');cardList.append(card);}else{tr.addEventListener('click',choose);tb.append(tr);}
        }
        { const fr = tb.firstChild; [...thr.children].forEach((th, i) => { const c = cols[i]; th.style.textAlign = fr && fr.children[i] && fr.children[i].classList.contains('n') ? 'right' : 'left'; th.textContent = c.label + (sortK === c.k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''); }); }
        if (opts.multi) info.textContent = (opts.info ? opts.info([...sel]) + '  ' : '') + '선택: ' + sel.size + (opts.max ? '/' + opts.max : '');
        else if (opts.info) info.textContent = opts.info([]);
        else if (opts.tabs && opts.tabs[tab].note) info.textContent = opts.tabs[tab].note(rs);
        if(!opts.multi&&!opts.info&&!(opts.tabs&&opts.tabs[tab].note))info.textContent='';if (q) info.textContent += ' · 검색 「' + q + '」 결과 ' + rs.length + '건' + (rs.length ? '' : ' — 다른 낱말로 찾아 보십시오'); if(cards&&!rs.length)cardList.append(el('p',{},'표시할 장수가 없습니다.'));wrap.scrollTop=oldScroll;
      }
      const h = open(el('div', { class: 'col', style: { minHeight: 0 } }, artFor(title, opts), opts.text ? el('div', {}, opts.text) : null, tbar, sbox, fbar, controls, wrap, info), { title, style: { width: opts.width || 'min(100%,52em)' } });
      drawT(); drawF();
      const bs = el('div', { class: 'mbtns' });
      if(opts.multi&&opts.officerCards)bs.append(btn('선택 해제',()=>{sel.clear();render()}));
       if (opts.multi && !opts.noAll) bs.append(btn('전체', () => { for (const r of rows) { if (opts.filters && !opts.filters[filt].fn(r)) continue; if (q && !q.split(/\s+/).every(w => (opts.search === true ? cols.map(c => String(val(r,c))).join(' ') : opts.search(r)).toLowerCase().includes(w))) continue; if (opts.max!=null && sel.size >= opts.max) break; if (!(opts.disabledFn && opts.disabledFn(r))) sel.add(r); } render(); }));
      if (!opts.view) bs.append(btn(opts.cancelLabel || '취소', () => { h.close(); res(null); }, 'red')); // 보기 전용 표는 닫기 버튼 하나만
      if (opts.multi || opts.view) bs.append(btn(opts.okLabel || (opts.view && !opts.multi ? '닫기' : '결정'), () => { if (opts.view) { h.close(); res([]); return; } if (sel.size < ((opts.min ?? 1))) { Audio8.sfx('err'); toast('선택해 주십시오'); return; } h.close(); Audio8.sfx('ok'); res([...sel]); }, 'gold'));
      h.box.append(bs); h.cancel = () => { h.close(); res(opts.view ? [] : null); };
      render();
    });
  }
  // 숫자 입력: 슬라이더 + 증감 버튼
  const _res = {};
  function resIcon(kind) { // 금(엽전)·쌀(쌀가마) 도트 아이콘
    if (_res[kind]) return _res[kind];
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const g = cv.getContext('2d');
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (kind === 'gold') { // 금괴 더미
      R('#8a6a10', 1, 11, 14, 4); R('#e0c040', 1, 10, 14, 4); R('#fff0a0', 2, 10, 12, 1); R('#b08820', 3, 12, 10, 1); R('#8a6a10', 3, 6, 10, 4); R('#e0c040', 3, 5, 10, 4); R('#fff0a0', 4, 5, 8, 1); R('#8a6a10', 5, 1, 6, 4); R('#e0c040', 5, 0, 6, 4); R('#fff0a0', 6, 0, 4, 1);
    } else { // 쌀가마
      R('#6a5a30', 3, 3, 10, 12); R('#d8c88a', 3, 4, 10, 10); R('#f0e4b0', 4, 5, 3, 8); R('#a89868', 10, 5, 2, 8); R('#8a2a1a', 4, 3, 8, 2); R('#6a5a30', 6, 1, 4, 2); R('#2a2210', 5, 8, 6, 1); R('#2a2210', 6, 10, 4, 1);
    }
    return _res[kind] = cv.toDataURL();
  }
  function number(title, o = {}) {
    return new Promise(res => {
      const min = o.min ?? 0, max = Math.max(min, o.max ?? 100), step = o.step || 1;
      let v = clamp(o.value ?? min, min, max);
      const disp = el('input', { class: 'numval', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', 'aria-label': title + ' 직접 입력', autocomplete: 'off' });
      const sl = el('input', { type: 'range', min, max, step, value: v });
      const extra = el('div', { style: { color: '#bcd', minHeight: '1.2em', fontSize: '.9em' } });
      const upd = () => { v = clamp(Math.round(v / step) * step, min, max); disp.value = String(v); sl.value = v; if (o.extra) extra.textContent = o.extra(v); };
      sl.addEventListener('input', () => { v = +sl.value; upd(); });
      const readDirect = () => { const raw = disp.value.trim().replace(/,/g, ''); if (/^-?\d+$/.test(raw) && Number.isFinite(Number(raw))) v = Number(raw); upd(); };
      disp.addEventListener('change', readDirect); disp.addEventListener('blur', readDirect);
      disp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); readDirect(); disp.blur(); } });
      const range = max - min;
      const incs = range >= 20000 ? [1000, 5000] : range >= 2000 ? [100, 1000] : range >= 200 ? [10, 100] : [1, 10];
      const st = el('div', { class: 'steps' },
        btn('-' + fmt(incs[1]), () => { v -= incs[1]; upd(); }), btn('-' + fmt(incs[0]), () => { v -= incs[0]; upd(); }),
        btn('+' + fmt(incs[0]), () => { v += incs[0]; upd(); }), btn('+' + fmt(incs[1]), () => { v += incs[1]; upd(); }),
        btn('최소', () => { v = min; upd(); }), btn('절반', () => { v = Math.round((min + max) / 2); upd(); }), btn('3/4', () => { v = Math.round(min + range * .75); upd(); }), btn('최대', () => { v = max; upd(); }));
      if (o.presets) for (const p of o.presets) st.append(btn(p.label, () => { v = p.value; upd(); }));
      const rk = /금|몸값/.test(title) ? 'gold' : /쌀|군량/.test(title) ? 'rice' : null; const body = el('div', { class: 'numpad' }, o.text ? el('div', {}, o.text) : null, el('div', { class: 'numrow' }, rk ? el('img', { class: 'px resico', src: resIcon(rk), alt: '' }) : null, disp, o.unit ? el('span', {}, o.unit) : null), sl, st, extra);
      const h = open(body, { title, style: { width: 'min(100%,32em)' } });
      h.box.append(el('div', { class: 'mbtns' }, btn('취소', () => { h.close(); res(null); }, 'red'), btn('결정', () => { readDirect(); h.close(); Audio8.sfx('ok'); res(v); }, 'gold'))); h.cancel = () => { h.close(); res(null); };
      upd();
    });
  }
  // 58차: 장수 사망·즉위 연출 — 화면 전체에 잠깐 번지는 색(mourn: 어두운 비네팅, crown: 금빛). 저사양 설정이면 생략
  function flash(kind) { try { if (typeof Main !== 'undefined' && Main.settings && Main.settings.lowfx) return; const d = el('div', { class: 'fxflash ' + kind }); document.body.append(d); setTimeout(() => d.remove(), 3400); } catch (e) { } }
  function toast(t, ms) { const d = el('div', { class: 'toast' }, fixJosa(t).replace(/⚠️?/g, '※')); if (ms) { d.style.animationDuration = ms / 1000 + 's'; } if (t.includes('\n')) d.style.setProperty('white-space', 'pre-line', 'important'); const n = document.querySelectorAll('.toast').length; if (n) d.style.top = 'calc(18% + ' + Math.min(n, 3) * 4.2 + 'em)'; /* 53차: 알림이 겹치면 아래로 비켜 쌓는다 */ document.body.append(d); setTimeout(() => d.remove(), ms || (t.length > 40 ? 4200 : 2300)); }
  function custom(content, opts = {}) { return open(content, opts); }
  return { tipCard, flash, dlog, dismissTop, longPress, ghost, open, closeAll, msg, confirm, menu, table, number, toast, custom, btn, portraitImg, rankIcon, advice, castleIcon, itemIcon, bannerImg, set msgSpeed(v) { msgSpeed = v; }, get stack() { return stack; } };
})();
