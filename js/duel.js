'use strict';
// ===== 일기토 (연출 강화: 돌진 애니메이션, 대사, 기세 게이지, 고유 필살기) =====
const Duel = (() => {
  const SPECIAL = { '관우': '청룡 일섬', '장비': '장팔 연격', '조운': '창룡 난무', '여포': '방천 회천격', '마초': '서량 돌파', '허저': '맨몸 강타', '전위': '쌍극 폭풍', '황충': '백보 일시', '감녕': '돛폭 기습', '태사자': '쌍극 연환', '하후돈': '외눈 맹격', '장료': '질풍 돌격', '위연': '반골 일격', '강유': '담대 일섬', '손책': '소패왕 돌격', '안량': '하북 맹타', '문추': '하북 맹타', '방덕': '결사 일격', '하후연': '신속 기습', '서황': '대부 일격', '장합': '변환 창술', '화웅': '서량 참격', '정보': '철척사모', '주태': '불굴 반격', '능통': '복수의 칼날', '마대': '배후 일격', '관흥': '청룡 계승', '장포': '장팔 계승', '문앙': '단기 돌파', '등애': '험로 강습' };
  const OPEN = [['내 칼을 받아 보아라!', '이름 없는 자는 물러가라!', '오늘 네 목은 내 것이다!', '각오는 되었겠지?'], ['가소롭다, 덤벼라!', '네 실력을 보여 보아라.', '내 앞에 선 것을 후회하게 해 주마.', '좋다, 상대해 주지!']];
  const HIT = ['받아라!', '어딜!', '하압!', '이것도 막아 보아라!'];
  const HURT = ['크윽...!', '제법이군...', '아직이다!', '이 정도로는!'];
  const WIN = ['이것이 실력의 차이다!', '내 칼에 이름이 하나 더 새겨졌구나.', '다음 상대는 누구냐!'];
  const specialOf = (o, S) => SPECIAL[o.n] || (S(o, 'w') >= 90 ? '맹장의 일격' : '혼신의 일격');
  function run(a, b, humanA, humanB) {
    return new Promise(async resolve => {
      Audio8.play('duel');
      const S = Game.S, human = humanA || humanB;
      const fast = !human && Main.settings && Main.settings.bspeed === 3;
      const wait = ms => sleep(fast ? ms * 0.4 : ms);
      const st = [{ o: a, hp: 0, max: 0, sp: 0, used: false }, { o: b, hp: 0, max: 0, sp: 0, used: false }];
      for (const s of st) { s.max = Math.round(60 + S(s.o, 'w') * 0.7); s.hp = s.max; s.sp = Duel._sp != null && s === st[0] ? Duel._sp : Math.min(40, Math.max(0, S(s.o, 'w') - 70)); }
      const root = el('div', { class: 'duel' });
      const arena=Main.settings.classicUI?null:pick(['plain','river','night']);root.append(el('img',{class:'bgimg'+(arena?' duelart':' px'),src:arena?UXArt.url('duel-arena-'+arena):'assets/img/'+(chance(.5)?'duel':'duel2')+'.png',alt:''}));
      const roundEl = el('div', { class: 'dround' }, '일기토');
      const fdiv = st.map((s, i) => {
        const hp = el('i', { style: { width: '100%' } }), sp = el('i', { style: { width: '0%' } });
        const img = el('img', { class: 'px', src: Game.portrait(s.o) });
        const bub = el('div', { class: 'bub' });
        const d = el('div', { class: 'f f' + i }, bub, img, el('div', { class: 'hp' }, hp), el('div', { class: 'sp' }, sp), el('div', { class: 'nm' }, s.o.n + ' 무력 ' + S(s.o, 'w')));
        Object.assign(s, { hpEl: hp, spEl: sp, img, div: d, bub }); return d;
      });
      const say = el('div', { class: 'say' }, '일기토 개시!');
      const ctl = el('div', { class: 'ctl' });
      root.append(roundEl, el('div', { class: 'fighters' }, fdiv[0], el('div', { class: 'vs' }, 'VS'), fdiv[1]), say, ctl);
      document.body.append(root);
      const upd=()=>st.forEach(s=>{s.hpEl.style.width=clamp(s.hp/s.max*100,0,100)+'%';s.spEl.style.width=clamp(s.sp,0,100)+'%';s.div.querySelector('.nm').textContent=s.o.n+' · 무력 '+S(s.o,'w')+' · 체력 '+Math.max(0,s.hp)+'/'+s.max+' · 기세 '+Math.min(100,Math.round(s.sp));s.div.classList.toggle('full',s.sp>=100&&!s.used);});upd();
      const talk = (i, t, ms = 1100) => { const b = st[i].bub; b.textContent = t; b.classList.add('on'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('on'), fast ? ms * .5 : ms); };
      const popDmg = (i, t, col) => { const p = el('div', { class: 'dmg', style: { color: col || '#ff6' } }, t); st[i].div.append(p); setTimeout(() => p.remove(), 900); };
      const lunge = async i => { const d = st[i].div; d.classList.remove('lunge0', 'lunge1'); void d.offsetWidth; d.classList.add('lunge' + i); await wait(220); };
      const choose = (i, h) => new Promise(res => {
        const s = st[i], o = st[1 - i];
        if (!h) { const r = Math.random(); if (s.sp >= 100 && !s.used) return res('sp'); if (s.hp < s.max * 0.25 && s.hp < o.hp && r < .25) return res('run'); return res(r < .5 ? 'atk' : r < .75 ? 'big' : 'def'); }
        ctl.innerHTML = '';
        ctl.append(el('div', { style: { width: '100%', textAlign: 'center', color: 'var(--gold)' } }, s.o.n + '의 행동  (기세 ' + Math.min(100, Math.round(s.sp)) + ')'));
        const opts = [['atk', '공격'], ['big', '강타'], ['def', '방어'], ['run', '도주']];
        if (s.sp >= 100 && !s.used) opts.splice(2, 0, ['sp', '★' + specialOf(s.o, S)]);
        for (const [k,l] of opts)ctl.append(UI.btn([el('img',{class:'duelicon',src:UXArt.url('duel-'+k),alt:''}),l],()=>{ctl.innerHTML='';res(k);}, k === 'sp' ? 'red' : k === 'big' ? 'red' : k === 'run' ? '' : 'gold'));
      });
      talk(0, pick(OPEN[0]), 1400); await wait(700); talk(1, pick(OPEN[1]), 1400); await wait(900);
      let result = null, winner = 0, lastSp = -1;
      for (let round = 1; round <= 12 && !result; round++) {
        roundEl.textContent = '제 ' + round + ' 합';
        const ca = await choose(0, humanA), cb = await choose(1, humanB);
        const ch = [ca, cb];
        for (let i = 0; i < 2; i++) if (ch[i] === 'run') { const p = 0.5 + (st[i].hp < st[1 - i].hp ? 0.1 : 0); if (chance(p)) { result = 'flee'; winner = 1 - i; say.textContent = st[i].o.n + '이(가) 말머리를 돌려 달아났다!'; talk(1 - i, '겁쟁이 같으니!'); break; } else { say.textContent = st[i].o.n + '은(는) 도망치지 못했다!'; ch[i] = 'def'; } }
        if (result) break;
        const order = S(st[0].o, 'w') + rnd(0, 20) >= S(st[1].o, 'w') + rnd(0, 20) ? [0, 1] : [1, 0];
        for (const i of order) {
          const me = st[i], op = st[1 - i], c = ch[i], oc = ch[1 - i];
          if (me.hp <= 0 || op.hp <= 0) break;
          if (c === 'def') { if (oc === 'def') { say.textContent = '두 장수가 서로 간격을 재며 노려본다...'; await wait(500); } continue; }
          await lunge(i);
          let d = rnd(6, 12) * Math.pow(S(me.o, 'w') / Math.max(30, S(op.o, 'w')), 1.6);
          if (c === 'sp') {
            me.used = true; me.sp = 0; const nm = specialOf(me.o, S);
            root.classList.remove('spfx'); void root.offsetWidth; root.classList.add('spfx'); Audio8.sfx('gong');
            talk(i, nm + '!!', 1300); say.textContent = '★ ' + me.o.n + '의 필살기 「' + nm + '」!';
            d *= oc === 'def' ? 1.4 : 2.6; await wait(350);
          } else if (c === 'big') {
            if (oc === 'def') { d = 0; const back = rnd(6, 12); me.hp -= back; popDmg(i, '-' + back, '#f88'); say.textContent = op.o.n + '이(가) 강타를 흘리고 반격했다!'; talk(1 - i, '빈틈이다!'); op.sp += 15; }
            else if (chance(.4)) { d = 0; say.textContent = me.o.n + '의 강타가 허공을 갈랐다!'; popDmg(1 - i, 'MISS', '#ccc'); }
            else { d *= 1.9; say.textContent = me.o.n + '의 강타 일격!'; talk(i, pick(HIT), 800); }
          } else { if (oc === 'def') d *= 0.3; say.textContent = me.o.n + (oc === 'def' ? '의 공격! ' + op.o.n + '이(가) 막아냈다.' : '의 공격!'); if (chance(.35)) talk(i, pick(HIT), 800); }
          d = Math.round(d);
          if (d > 0) {
            op.hp -= d; lastSp = c === 'sp' ? i : -1; op.sp += 18 + d / 3; me.sp += 10;
            op.div.classList.remove('shake'); void op.div.offsetWidth; op.div.classList.add('shake'); op.img.classList.add('flash'); setTimeout(() => op.img.classList.remove('flash'), 260);
            popDmg(1 - i, '-' + d, c === 'sp' ? '#f44' : '#ff6'); Audio8.sfx('clash');
            if (op.hp > 0 && d > 14 && chance(.5)) talk(1 - i, pick(HURT), 800);
          }
          upd(); await wait(human ? 700 : 480);
        }
        if (st[0].hp <= 0 || st[1].hp <= 0) {
          const l = st[0].hp <= st[1].hp ? 0 : 1; winner = 1 - l; const r = Math.random(); result = r < 0.25 ? 'kill' : r < 0.7 ? 'capture' : 'flee';
          st[l].div.classList.add('down');
          say.textContent = st[winner].o.n + '의 승리! ' + st[l].o.n + (result === 'kill' ? '을(를) 베었다!' : result === 'capture' ? '을(를) 사로잡았다!' : '은(는) 간신히 달아났다!');
          talk(winner, pick(WIN), 2000); if (lastSp === winner) say.textContent += ' (필살기로 결판! 아군 사기 대폭 상승)';
        }
      }
      if (!result) { result = 'draw'; say.textContent = '해가 저물도록 승부가 나지 않았다! 양측 물러난다.'; talk(0, '다음에 다시 겨루자!'); talk(1, '언제든지!'); }
      Audio8.sfx(result === 'draw' ? 'cancel' : 'fanfare');
      ctl.innerHTML = '';
      ctl.append(UI.btn('확인', () => { root.remove(); resolve({ winner, result, special: lastSp === winner && result !== 'draw' && result !== 'flee' }); }, 'gold'));
      if (!human) setTimeout(() => { if (root.isConnected) { root.remove(); resolve({ winner, result, special: lastSp === winner && result !== 'draw' && result !== 'flee' }); } }, fast ? 700 : 1600);
    });
  }
  return { run, specialOf, _sp: null };
})();
