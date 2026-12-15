'use strict';
// ===== 절차적 도트 초상화 생성기 (모든 얼굴은 부위 조합으로 새로 그린 오리지널) =====
const Portrait = (() => {
  const W = 40, H = 48;
  const cache = new Map();
  const SKIN = [['#f0c8a0', '#d09868', '#a86c48'], ['#e8b888', '#c48c5c', '#946038'], ['#d8a070', '#b07848', '#805030'], ['#c08458', '#98603c', '#6c4028'], ['#f4d4b4', '#d8a884', '#b07c5c']];
  const HAIR = ['#181018', '#282028', '#3c2818', '#58381c'];
  const ROBE = [['#2848a0', '#183070'], ['#a02828', '#701818'], ['#287838', '#185028'], ['#6c3890', '#482060'], ['#906820', '#604010'], ['#285c70', '#183c4c'], ['#704830', '#4c3020'], ['#505868', '#383c48']];
  function make(o, age, role) {
    const key = o.id + ':' + (age > 64 ? 3 : age > 50 ? 2 : age > 36 ? 1 : 0) + ':' + role;
    if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    draw(cv.getContext('2d'), o, age, role);
    const url = cv.toDataURL(); cache.set(key, url); return url;
  }
  function draw(g, o, age, role) {
    const R = mulberry(hashStr(o.k + o.n));
    const ri = n => Math.floor(R() * n);
    const buf = new Array(W * H).fill(null), fig = new Uint8Array(W * H);
    const P = (x, y, c, f = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; buf[y * W + x] = c; if (f) fig[y * W + x] = 1; };
    const rect = (x, y, w, h, c, f) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c, f); };
    const ell = (cx, cy, rx, ry, c, f) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry; if (dx * dx + dy * dy <= 1) P(x, y, c, f); } };
    // --- 파라미터 ---
    const n = o.n;
    const p = {
      skin: SKIN[ri(5)], hair: HAIR[ri(4)], fw: 7 + ri(3), fh: 10 + ri(2), jaw: ri(3), eye: ri(5), brow: ri(4), mouth: ri(3), nose: ri(2),
      beard: ri(7), head: 0, robe: ROBE[ri(ROBE.length)], ears: 0, plume: ['#c02020', '#e0c020', '#2040c0', '#f0f0f0', '#20a040'][ri(5)], fan: 0, weapon: 0, fat: 0, eyec: '#101010', scar: R() < .08
    };
    const isMil = role === 'g' || role === 'm' || (o.w >= 70 && o.w > o.i);
    const isStr = role === 's' || (o.i >= 85 && o.i > o.w + 15);
    if (role === 'r') p.head = 4; else if (isMil) p.head = [1, 1, 2, 5, 1, 6][ri(6)]; else if (isStr) p.head = [3, 3, 0, 7][ri(4)]; else p.head = [0, 3, 7, 0][ri(4)];
    if (isMil) p.weapon = 1 + ri(2);
    if (o.w >= 85) { p.brow = 2; p.eye = [2, 3][ri(2)]; }
    if (o.i >= 90 && !isMil) p.eye = [0, 4][ri(2)];
    if (age < 24) p.beard = 0; else if (age < 30 && p.beard > 3) p.beard = ri(3);
    // 이름별 특징 (역사·연의 묘사에서 착안한 오리지널 해석)
    const SP = {
      '관우': { skin: ['#c8503c', '#a0382c', '#782418'], beard: 6, head: 8, robe: ['#2c7838', '#1c5028'], eye: 0, brow: 2, weapon: 3 },
      '장비': { skin: SKIN[3], beard: 5, eye: 3, brow: 2, head: 1, fw: 9, weapon: 2 },
      '유비': { ears: 1, beard: 2, eye: 4, head: 4, robe: ['#c8a020', '#8c6c10'] },
      '조조': { beard: 1, eye: 2, head: 4, robe: ['#303848', '#1c2030'], fw: 7 },
      '손권': { beard: 3, hair: '#7c2c4c', eyec: '#2c8c6c', head: 4, robe: ['#a02828', '#701818'] },
      '손견': { head: 9, beard: 1, robe: ['#a02828', '#701818'] }, '손책': { head: 9, beard: 0, robe: ['#a02828', '#701818'] },
      '여포': { head: 10, beard: 0, eye: 2, brow: 2, weapon: 3, robe: ['#8c2020', '#5c1010'] },
      '제갈량': { head: 3, fan: 1, beard: 2, eye: 0, robe: ['#e8e8e0', '#b0b0a8'] }, '방통': { head: 3, fw: 9, beard: 5, eye: 1 },
      '황충': { head: 1, beard: 6, weapon: 1 }, '조운': { head: 5, beard: 0, robe: ['#d8d8e0', '#9898a8'], plume: '#f0f0f0', weapon: 2 },
      '마초': { head: 11, beard: 0, robe: ['#d8d8e0', '#9898a8'], weapon: 2 }, '동탁': { fat: 1, fw: 10, beard: 5, head: 4, eye: 1, robe: ['#5c2c6c', '#3c1c48'] },
      '주유': { beard: 0, head: 0, robe: ['#a02828', '#701818'], eye: 4 }, '육손': { beard: 0, head: 3 }, '사마의': { eye: 1, beard: 6, head: 7, robe: ['#283048', '#181c30'] },
      '허저': { head: 12, fat: 1, fw: 10, beard: 1 }, '전위': { head: 12, beard: 5, fw: 9, weapon: 2 }, '맹획': { head: 13, skin: SKIN[3], beard: 5 }, '축융': { head: 13, skin: SKIN[2], beard: 0 },
      '원소': { head: 4, beard: 3, robe: ['#c8a020', '#8c6c10'] }, '원술': { head: 4, beard: 1, robe: ['#c8a020', '#8c6c10'] }, '하후돈': { scar: 1, eye: 3, head: 1 }, '장료': { head: 1, beard: 3, weapon: 1 },
      '감령': { head: 6, plume: '#e0c020' }, '강유': { head: 5, beard: 0 }, '태사자': { head: 1, beard: 1, weapon: 2 }
    };
    Object.assign(p, SP[n] || {});
    let hairC = p.hair, beardC = p.hair;
    if (age > 64) { hairC = beardC = '#e8e8e8'; } else if (age > 50) { hairC = beardC = '#888890'; }
    if (n === '황충') beardC = hairC = '#e8e8e8';
    const [sk, sk2, sk3] = p.skin;
    const OUT = '#100810';
    // --- 배경 ---
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = (x + y) & 1; buf[y * W + x] = y < 16 ? (d ? '#101848' : '#182058') : y < 32 ? ((x + y) % 3 ? '#182058' : '#202c70') : '#202c70'; }
    // --- 몸 / 옷 ---
    const cx = 20, fy = 21;
    const fw = p.fw + (p.fat ? 1 : 0);
    const [rb, rb2] = p.robe;
    for (let y = 34; y < H; y++) { const w = 9 + Math.min(10, (y - 34) * 1.3) + (p.fat ? 2 : 0); for (let x = Math.floor(cx - w); x < cx + w; x++) P(x, y, x > cx + 3 ? rb2 : rb); }
    if (isMil && p.head !== 4) { // 갑옷
      const lite = lighten(rb);
      for (let y = 36; y < H; y++) for (let x = 0; x < W; x++) { if (!fig[y * W + x]) continue; const row = Math.floor((y - 36) / 3), k = (x + (row & 1) * 2) % 4; P(x, y, (y - 36) % 3 === 2 ? rb2 : k === 0 ? '#100810' : k === 1 ? lite : rb); }
      rect(cx - 14, 34, 8, 4, '#c8a050'); rect(cx + 6, 34, 8, 4, '#987030'); rect(cx - 14, 37, 8, 1, '#685020'); rect(cx + 6, 37, 8, 1, '#584010');
      rect(cx - 4, 36, 8, 5, '#d0b060'); rect(cx - 3, 37, 6, 3, '#e8d088'); P(cx, 38, '#c03030');
    } else { // 옷깃 V
      for (let i = 0; i < 9; i++) { P(cx - 1 - i * .6, 34 + i, '#f0ead8'); P(cx + i * .6, 34 + i, '#f0ead8'); P(cx - 2 - i * .6, 34 + i, '#c8c0a8'); P(cx + 1 + i * .6, 34 + i, '#c8c0a8'); }
      if (role === 'r') for (let x = 4; x < 36; x++) if (fig[(H - 2) * W + x]) P(x, H - 2, '#e8c040');
    }
    // 목
    rect(cx - 3, 30, 6, 5, sk2);
    // --- 얼굴 ---
    ell(cx, fy, fw, p.fh, sk);
    if (p.jaw === 1) { rect(cx - fw + 1, fy + 2, fw * 2 - 2, p.fh - 4, sk); }
    if (p.jaw === 2) { for (let y = fy + 5; y < fy + p.fh + 1; y++) { const w = Math.max(1, fw - (y - fy - 4) * 1.2); for (let x = Math.ceil(cx - w); x < cx + w; x++) P(x, y, sk); } }
    // 음영
    for (let y = fy - p.fh; y <= fy + p.fh + 1; y++) for (let x = cx + 2; x < cx + fw + 1; x++) if (buf[y * W + x] === sk && x > cx + fw - 3) P(x, y, sk2);
    for (let x = cx - fw; x < cx + fw; x++) for (let y = fy + p.fh - 2; y <= fy + p.fh + 1; y++) if (buf[y * W + x] === sk) P(x, y, sk2);
    // 귀
    const er = p.ears ? 3 : 2;
    ell(cx - fw, fy + 1, er, er + 1, sk2); ell(cx + fw, fy + 1, er, er + 1, sk2); P(cx - fw, fy + 1, sk3); P(cx + fw, fy + 1, sk3);
    if (p.ears) { ell(cx - fw - 1, fy + 3, 2, 3, sk2); ell(cx + fw + 1, fy + 3, 2, 3, sk2); }
    // 눈
    const ey = fy - 1, ex = 4;
    const eyes = (sx) => {
      const x = cx + sx * ex - (sx > 0 ? 1 : 2);
      switch (p.eye) {
        case 0: rect(x, ey, 3, 1, '#101010'); P(x + (sx > 0 ? 0 : 2), ey - 1, '#101010'); break; // 가는 눈
        case 1: rect(x, ey, 3, 1, '#101010'); break; // 실눈
        case 2: rect(x, ey, 3, 2, '#f8f8f0'); P(x + 1, ey, p.eyec); P(x + 1, ey + 1, p.eyec); P(x + (sx > 0 ? 2 : 0), ey - 1, '#101010'); break; // 날카로움
        case 3: rect(x, ey - 1, 3, 3, '#f8f8f0'); rect(x + 1, ey, 1, 2, p.eyec); P(x + 1, ey - 1, '#101010'); break; // 부릅뜬 눈
        default: rect(x, ey, 3, 2, '#f8f8f0'); P(x + 1, ey + 1, p.eyec); P(x + 2 - (sx > 0 ? 2 : 0), ey + 1, p.eyec); rect(x, ey - 1, 3, 1, sk2); // 온화
      }
    };
    eyes(-1); eyes(1);
    // 눈썹
    const by = ey - 3;
    const brows = sx => {
      const x = cx + sx * ex - (sx > 0 ? 1 : 2);
      if (p.brow === 0) rect(x, by, 3, 1, hairC);
      else if (p.brow === 1) { rect(x, by + 1, 3, 1, hairC); }
      else if (p.brow === 2) { for (let i = 0; i < 4; i++) P(x + (sx > 0 ? i : 3 - i) - (sx > 0 ? 0 : 1), by + 1 - (i >> 1) + 1, hairC); rect(x, by + 1, 3, 1, hairC); }
      else { for (let i = 0; i < 3; i++) P(x + i, by + (sx > 0 ? i >> 1 : (2 - i) >> 1), hairC); }
    };
    brows(-1); brows(1);
    if (p.scar) { P(cx + 4, ey - 2, '#802020'); P(cx + 5, ey + 2, '#802020'); P(cx + 4, ey + 1, '#a03030'); }
    // 코
    P(cx, fy + 2, sk2); P(cx, fy + 3, sk2); P(cx + 1, fy + 4, sk3); if (p.nose) P(cx - 1, fy + 4, sk3);
    // 입
    const my = fy + 6;
    if (p.mouth === 0) rect(cx - 2, my, 4, 1, '#782020');
    else if (p.mouth === 1) { rect(cx - 2, my, 4, 1, '#782020'); P(cx - 3, my - 1, '#782020'); P(cx + 2, my - 1, '#782020'); }
    else { rect(cx - 1, my, 3, 1, '#782020'); P(cx - 2, my + 1, '#782020'); P(cx + 2, my + 1, '#782020'); }
    // 주름
    if (age > 45) { P(cx - 4, fy + 4, sk2); P(cx + 4, fy + 4, sk3); P(cx - fw + 2, ey + 2, sk2); }
    if (age > 58) { rect(cx - 3, by - 2, 6, 1, sk2); }
    // 수염
    const bc = beardC;
    const mus = () => { rect(cx - 3, my - 1, 2, 1, bc); rect(cx + 1, my - 1, 2, 1, bc); P(cx - 4, my, bc); P(cx + 3, my, bc); };
    switch (p.beard) {
      case 1: mus(); rect(cx - 1, my + 2, 2, 3, bc); break; // 콧수염+염소
      case 2: mus(); rect(cx - 1, my + 2, 2, 2, bc); break;
      case 3: mus(); for (let y = my + 1; y < fy + p.fh + 3; y++) for (let x = cx - fw + 2; x < cx + fw - 1; x++) if (buf[y * W + x] === sk || buf[y * W + x] === sk2 || y > fy + p.fh) P(x, y, bc); rect(cx - 1, my, 3, 1, '#782020'); break; // 짧은 턱수염
      case 4: mus(); break;
      case 5: mus(); for (let y = my - 2; y < fy + p.fh + 5; y++) for (let x = cx - fw; x <= cx + fw; x++) { const v = buf[y * W + x]; if ((v === sk || v === sk2 || y > fy + p.fh - 1) && y > my - 2 + Math.abs(x - cx) * 0.2 && Math.abs(x - cx) < fw + 1 - Math.max(0, y - fy - p.fh) * 1.5) if (R() < 0.85) P(x, y, bc); } rect(cx - 2, my, 4, 1, '#782020'); for (let i = 0; i < 6; i++) P(cx - fw + ri(fw * 2), fy + p.fh + ri(4), '#000'); break; // 덥수룩
      case 6: mus(); for (let y = my + 1; y < Math.min(H, fy + p.fh + 16); y++) { const w = Math.max(1, 4 - (y - my) * 0.12 + (y < fy + p.fh ? 1 : 0)); for (let x = Math.ceil(cx - w); x < cx + w; x++) P(x, y, ((x + y) % 4 === 0) ? shade(bc) : bc); } break; // 긴 수염
    }
    // --- 머리/관모 ---
    const top = fy - p.fh;
    const hairTop = () => { ell(cx, top + 3, fw + 1, 5, hairC); rect(cx - fw - 1, top + 3, 2, 6, hairC); rect(cx + fw, top + 3, 2, 6, hairC); P(cx - fw + 1, top + 6, hairC); P(cx + fw - 1, top + 6, hairC); };
    switch (p.head) {
      case 0: hairTop(); ell(cx, top - 2, 3, 3, hairC); rect(cx - 3, top, 6, 1, '#d8c890'); break; // 상투
      case 1: // 투구
        ell(cx, top + 3, fw + 2, 7, '#686c78'); rect(cx - fw - 2, top + 3, fw * 2 + 5, 4, '#686c78'); rect(cx - fw - 2, top + 6, fw * 2 + 5, 2, '#a0a4b0'); rect(cx - fw - 2, top + 8, 2, 7, '#585c68'); rect(cx + fw + 1, top + 8, 2, 7, '#484c58');
        rect(cx - 1, top - 6, 2, 4, '#c0a050'); ell(cx, top - 7, 2, 2, p.plume); for (let i = -6; i <= 6; i += 2) P(cx + i, top + 1, '#a0a4b0'); break;
      case 2: hairTop(); rect(cx - fw - 1, top + 2, fw * 2 + 3, 3, '#c02020'); P(cx + fw + 2, top + 4, '#c02020'); P(cx + fw + 3, top + 6, '#c02020'); break; // 머리띠
      case 3: // 윤건 (학사 두건)
        hairTop(); rect(cx - fw, top - 3, fw * 2 + 1, 6, '#2c2c48'); rect(cx - fw + 1, top - 5, fw * 2 - 1, 3, '#3c3c60'); for (let x = cx - fw; x <= cx + fw; x += 2) P(x, top - 1, '#50507c'); rect(cx + fw, top + 1, 2, 6, '#2c2c48'); break;
      case 4: // 관 (군주)
        hairTop(); rect(cx - 6, top - 4, 13, 5, '#e0b830'); rect(cx - 7, top - 6, 15, 2, '#202020'); P(cx - 7, top - 5, '#e0b830'); P(cx + 7, top - 5, '#e0b830'); for (let x = cx - 6; x <= cx + 6; x += 3) { P(x, top - 7, '#e0b830'); P(x, top - 4, '#c03030'); }
        for (let x = cx - 7; x <= cx + 7; x += 2) { P(x, top - 5, '#f0e0a0'); P(x, top - 4 + ((x >> 1) & 1), '#f0f0f0'); } break;
      case 5: // 은색 투구 + 술
        ell(cx, top + 3, fw + 2, 7, '#c8ccd8'); rect(cx - fw - 2, top + 6, fw * 2 + 5, 2, '#e8ecf8'); rect(cx - fw - 2, top + 8, 2, 7, '#a0a4b0'); rect(cx + fw + 1, top + 8, 2, 7, '#80848f');
        for (let i = 0; i < 6; i++) P(cx + i - 2, top - 3 - (i & 1), p.plume); rect(cx - 1, top - 2, 3, 2, '#e0c040'); break;
      case 6: hairTop(); for (let i = 0; i < 5; i++) { P(cx + fw + i, top - i, p.plume); P(cx + fw + i, top + 1 - i, p.plume); } rect(cx - fw - 1, top + 2, fw * 2 + 3, 2, '#5c3010'); break; // 깃털 장식
      case 7: // 진현관 (문관 검은 관)
        hairTop(); rect(cx - 4, top - 6, 9, 7, '#181818'); rect(cx - 5, top - 1, 11, 2, '#303030'); rect(cx - 3, top - 5, 7, 1, '#404040'); P(cx - 6, top + 1, '#181818'); P(cx + 6, top + 1, '#181818'); break;
      case 8: // 녹색 두건
        rect(cx - fw - 1, top - 1, fw * 2 + 3, 7, '#2c7838'); ell(cx, top - 1, fw, 4, '#2c7838'); for (let x = cx - fw; x < cx + fw; x += 3) P(x, top + 2, '#48a050'); rect(cx + fw, top + 3, 3, 8, '#1c5028'); break;
      case 9: // 붉은 두건 투구 (손씨)
        ell(cx, top + 3, fw + 2, 7, '#a02020'); rect(cx - fw - 2, top + 6, fw * 2 + 5, 2, '#e0c040'); rect(cx - fw - 2, top + 8, 2, 6, '#801818'); rect(cx + fw + 1, top + 8, 2, 6, '#601010'); ell(cx, top - 3, 2, 2, '#e0c040'); break;
      case 10: // 꿩깃 금관 (여포)
        ell(cx, top + 3, fw + 2, 6, '#d0a030'); rect(cx - fw - 2, top + 6, fw * 2 + 5, 2, '#f0d060'); rect(cx - fw - 2, top + 8, 2, 6, '#a07020'); rect(cx + fw + 1, top + 8, 2, 6, '#806010');
        for (let i = 0; i < 14; i++) { P(cx - 3 - i, top - 1 - i * 1.2, i % 3 ? '#c06020' : '#f0e0a0'); P(cx + 3 + i, top - 1 - i * 1.2, i % 3 ? '#c06020' : '#f0e0a0'); P(cx - 4 - i, top - 1 - i * 1.2, '#803010'); P(cx + 4 + i, top - 1 - i * 1.2, '#803010'); } break;
      case 11: // 사자 투구 (마초)
        ell(cx, top + 3, fw + 3, 8, '#d8dce8'); rect(cx - fw - 3, top + 6, fw * 2 + 7, 2, '#f0f0ff'); ell(cx, top - 2, 4, 3, '#e0c040'); P(cx - 2, top - 2, '#101010'); P(cx + 2, top - 2, '#101010'); rect(cx - 2, top, 5, 1, '#c03030');
        rect(cx - fw - 3, top + 8, 3, 8, '#e0c040'); rect(cx + fw + 1, top + 8, 3, 8, '#c0a030'); break;
      case 12: // 민머리
        ell(cx, top + 4, fw, 5, sk); for (let x = cx + 2; x < cx + fw; x++) P(x, top + 1, sk2); P(cx - 3, top + 1, '#fff8e8'); P(cx - 2, top + 1, '#fff8e8'); break;
      case 13: // 남만 (깃털+산발)
        for (let i = 0; i < 26; i++) P(cx - fw - 2 + ri(fw * 2 + 5), top - 2 + ri(9), hairC); ell(cx, top + 3, fw + 2, 5, hairC); rect(cx - fw - 1, top + 3, fw * 2 + 3, 2, '#c06020');
        for (let i = 0; i < 8; i++) { P(cx - 4 + i, top - 3 - (i % 2) * 2, i % 2 ? '#e04020' : '#f0e040'); P(cx - 4 + i, top - 4 - (i % 2) * 2, '#20a040'); } break;
    }
    // 무기 (어깨 뒤)
    if (p.weapon) {
      const wx = 34;
      if (p.weapon === 1) { for (let y = 8; y < 46; y++) P(wx, y, '#6c4020', 0); for (let y = 2; y < 9; y++) P(wx, y, '#d8dce8'); P(wx - 1, 7, '#d8dce8'); P(wx + 1, 7, '#d8dce8'); } // 창
      else if (p.weapon === 2) { for (let y = 10; y < 46; y++) P(wx, y, '#4c3018', 0); for (let y = 2; y < 11; y++) P(wx + (y < 6 ? 1 : 0) - (y < 4 ? 1 : 0), y, '#d8dce8'); P(wx - 1, 9, '#c02020'); P(wx + 1, 9, '#c02020'); } // 사모
      else { for (let y = 12; y < 46; y++) P(wx, y, '#2c5028', 0); for (let y = 1; y < 13; y++) { P(wx, y, '#e8ecf8'); if (y > 3 && y < 11) P(wx + 1, y, '#c8ccd8'); if (y > 5 && y < 10) P(wx + 2, y, '#a8acb8'); } P(wx - 1, 12, '#e0c040'); P(wx + 1, 12, '#e0c040'); } // 언월도
    }
    if (p.fan) { // 우선(깃털부채)
      for (let i = 0; i < 9; i++) for (let j = 0; j <= i; j++) P(6 + j - (i >> 1), 44 - i, (j + i) % 2 ? '#f8f8f8' : '#d8d8d0');
      for (let y = 44; y < 48; y++) P(6, y, '#6c4020');
    }
    // --- 외곽선 ---
    const out = buf.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (fig[y * W + x]) continue;
      const nb = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && fig[yy * W + xx];
      if (nb(x - 1, y) || nb(x + 1, y) || nb(x, y - 1) || nb(x, y + 1)) out[y * W + x] = OUT;
    }
    // 테두리
    for (let x = 0; x < W; x++) { out[x] = '#000'; out[(H - 1) * W + x] = '#000'; }
    for (let y = 0; y < H; y++) { out[y * W] = '#000'; out[y * W + W - 1] = '#000'; }
    const img = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const c = hex(out[i]); img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }
  const hc = new Map();
  function hex(c) { if (hc.has(c)) return hc.get(c); let s = c.slice(1); if (s.length === 3) s = s.split('').map(x => x + x).join(''); const v = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]; hc.set(c, v); return v; }
  function lighten(c) { const v = hex(c); return '#' + v.map(x => Math.min(255, x + 50).toString(16).padStart(2, '0')).join(''); }
  function shade(c) { const v = hex(c); return '#' + v.map(x => Math.max(0, x - 40).toString(16).padStart(2, '0')).join(''); }
  // ===== 초상화 아틀라스 (원본 일러스트를 도트화한 오리지널 얼굴 454종) =====
  const FW = 56, FH = 68, FCOLS = 24; let atlas = null;
  function loadAtlas() { return new Promise(res => { const im = new Image(); im.onload = () => { atlas = im; res(true); }; im.onerror = () => res(false); im.src = 'assets/img/faces.png'; }); }
  function face(idx) {
    const key = 'F' + idx; if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas'); cv.width = FW; cv.height = FH; const g = cv.getContext('2d');
    g.drawImage(atlas, (idx % FCOLS) * FW, Math.floor(idx / FCOLS) * FH, FW, FH, 0, 0, FW, FH);
    const url = cv.toDataURL(); cache.set(key, url); return url;
  }
  const CUSTOM0 = 454, ATLAS_N = 502; // 454~485: 신군주용 오리지널 얼굴 32종
  const faceCount = () => atlas ? ATLAS_N : (typeof OFFICERS !== 'undefined' ? OFFICERS.length : 0);
  return { make, W, H, loadAtlas, face, faceCount, CUSTOM0, ATLAS_N, get ready() { return !!atlas; } };
})();
