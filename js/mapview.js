'use strict';
// ===== 중국 전도 (양피지 스타일, 절차적으로 그린 오리지널 지도) =====
const MapView = (() => {
  const K = 30; // 지도 픽셀/경도1도 (저해상도 베이스, 화면에서 확대)
  const LON0 = 99.3, LAT0 = 42.6, LON1 = 125.2, LAT1 = 21.2;
  const MW = Math.round((LON1 - LON0) * K), MH = Math.round((LAT0 - LAT1) * K);
  const pxX = lon => (lon - LON0) * K, pxY = lat => (LAT0 - lat) * K;
  const COAST = [[125.2, 42.6], [125.2, 40.1], [124, 39.8], [122.6, 39.4], [121.3, 38.8], [121.6, 39.5], [122.1, 40.3], [121.2, 40.9], [120, 40.2], [119.2, 39.4], [118.2, 39.1], [117.6, 38.6], [118.3, 38.0], [118.9, 37.4], [119.8, 37.2], [120.7, 37.8], [121.6, 37.5], [122.6, 37.4], [122.2, 36.9], [121, 36.6], [120.2, 36.0], [119.4, 35.2], [119.5, 34.6], [120.3, 34.2], [120.9, 33.0], [120.9, 32.4], [121.9, 31.7], [121.9, 30.9], [121.2, 30.4], [121.7, 29.9], [122.0, 29.3], [121.5, 28.4], [120.7, 27.6], [120.1, 26.7], [119.6, 26.0], [119.1, 25.2], [118.4, 24.6], [117.4, 23.8], [116.4, 23.0], [115.2, 22.7], [114.2, 22.3], [113.5, 22.2], [112.6, 21.8], [111.6, 21.5], [110.4, 21.2], [99.3, 21.2], [99.3, 42.6]];
  const RIVERS = [
    { w: 2, p: [[100.5, 35.3], [102.5, 35.8], [103.8, 36.1], [104.8, 37.2], [106.0, 38.6], [106.8, 39.6], [108.0, 40.7], [109.8, 40.6], [111.1, 40.3], [111.3, 39.2], [110.7, 38.0], [110.5, 36.6], [110.4, 35.4], [110.3, 34.7], [111.4, 34.8], [112.6, 34.9], [113.6, 34.95], [114.6, 35.3], [115.4, 35.9], [116.2, 36.6], [116.9, 37.3], [117.6, 37.9], [118.3, 38.2]] },
    { w: 2, p: [[99.6, 27.6], [100.6, 26.8], [101.7, 26.4], [102.6, 26.6], [103.4, 27.6], [104.2, 28.6], [105.4, 28.9], [106.5, 29.5], [107.6, 30.0], [108.6, 30.7], [109.6, 31.0], [110.6, 30.9], [111.3, 30.6], [112.2, 30.2], [113.0, 29.6], [113.6, 30.1], [114.3, 30.6], [115.2, 30.0], [116.0, 29.8], [116.8, 30.3], [117.6, 30.9], [118.4, 31.6], [118.9, 32.1], [119.8, 32.25], [120.8, 32.0], [121.8, 31.6]] },
    { w: 1, p: [[106.4, 33.1], [107.6, 32.9], [108.8, 32.7], [109.8, 32.6], [110.8, 32.5], [111.6, 32.4], [112.2, 32.1], [112.6, 31.4], [113.1, 30.9], [113.7, 30.7], [114.3, 30.6]] },
    { w: 1, p: [[112.8, 32.6], [114.2, 32.4], [115.6, 32.5], [116.6, 32.6], [117.6, 33.0], [118.4, 33.3], [119.2, 33.6], [119.8, 34.0]] },
    { w: 1, p: [[104.5, 34.8], [105.8, 34.55], [107.2, 34.35], [108.5, 34.4], [109.6, 34.55], [110.3, 34.7]] },
    { w: 1, p: [[103.4, 32.8], [103.7, 31.6], [104.0, 30.8], [104.1, 30.0], [104.3, 29.2], [104.6, 28.8]] },
    { w: 1, p: [[113.4, 24.8], [113.1, 26.4], [112.8, 27.4], [112.9, 28.4], [112.9, 29.2]] },
    { w: 1, p: [[109.2, 27.4], [110.2, 28.2], [111.3, 28.8], [112.2, 29.1], [112.9, 29.3]] },
    { w: 1, p: [[110.2, 25.2], [111.4, 24.0], [112.4, 23.4], [113.3, 23.0]] },
  ];
  const LAKES = [[112.8, 29.3, 0.55, 0.35], [116.2, 29.1, 0.4, 0.5], [120.2, 31.2, 0.45, 0.35]];
  const MOUNT = [[113.6, 37.5, 1.1, 2.2], [108.5, 33.8, 2.6, 0.5], [108, 32.2, 2.2, 0.55], [113, 25.4, 3, 0.6], [101, 31, 2.2, 4], [100, 35, 1.6, 2], [103.8, 27.5, 1.6, 1.2], [110.4, 30.1, 0.9, 0.9], [118.5, 27.5, 1.6, 1.2], [116, 37.8, 0.2, 0.2], [106.5, 36, 0.8, 1.2], [111.5, 37.8, 0.6, 1.4], [110, 26.4, 1, 1], [107.4, 26.8, 1.6, 1.2], [116.8, 30.8, 0.6, 0.4]];
  const WALL = [[99.6, 39.8], [102.0, 38.6], [104.2, 37.6], [106.4, 38.4], [107.6, 39.4], [109.5, 39.2], [111.0, 40.0], [112.6, 40.4], [114.2, 40.8], [115.8, 40.6], [117.2, 40.4], [118.6, 40.1], [119.6, 39.9]];
  let base=null,baseSeason=null,over=null,overKey='',prov=null,land=null,cv,ctx,wrap,mapObserver=null,mapRAF=0;
  const cam = { x: MW / 2, y: MH / 2, z: 1 };
  let onPeek = null, onPeekEnd = null, peeked = false, swallow = false; // 59차: 길게 눌러 도시 미리보기(손을 떼면 닫힘)
  let mode='faction',labelHits=[],atlasLayer=null,atlasSeason=null;const atlasNames=['spring','summer','autumn','winter'].flatMap(s=>['mountain','forest'].flatMap(k=>[0,1,2].map(v=>'atlas-'+k+'-'+s+'-'+v))); let onTap = null, highlight = new Set(), selected = -1, dirty = true, marks = [];
  function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const h = (a, b) => (hashStr(a + ',' + b + ',' + s) % 1000) / 1000; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; }
  function buildLand() {
    const c = document.createElement('canvas'); c.width = MW; c.height = MH; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath(); COAST.forEach(([lo, la], i) => i ? g.lineTo(pxX(lo), pxY(la)) : g.moveTo(pxX(lo), pxY(la))); g.closePath(); g.fill();
    const d = g.getImageData(0, 0, MW, MH).data; land = new Uint8Array(MW * MH);
    for (let i = 0; i < MW * MH; i++) land[i] = d[i * 4 + 3] > 128 ? 1 : 0;
    // 지방 구역 (노이즈 섞인 보로노이)
    prov = new Int16Array(MW * MH).fill(-1);
    const pts = CITIES.map(c => [pxX(c.lon), pxY(c.lat)]);
    // 노이즈 테이블 (저해상도 후 보간)
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x; if (!land[i]) continue;
      const nx = (vnoise(x / 22, y / 22, 1) - .5) * 26, ny = (vnoise(x / 22, y / 22, 2) - .5) * 26;
      let best = 1e9, bi = -1; const X = x + nx, Y = y + ny;
      for (let k = 0; k < pts.length; k++) { const dx = X - pts[k][0], dy = Y - pts[k][1]; const dd = dx * dx + dy * dy; if (dd < best) { best = dd; bi = k; } }
      prov[i] = bi;
    }
  }
  function mountV(lo, la) { let m = 0; for (const [x, y, rx, ry] of MOUNT) { const dx = (lo - x) / rx, dy = (la - y) / ry; m += Math.exp(-(dx * dx + dy * dy)); } return m; }
  function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function buildBase(season) {
    if (!land) buildLand();
    const c = document.createElement('canvas'); c.width = MW; c.height = MH; const g = c.getContext('2d');
    const img = g.createImageData(MW, MH), D = img.data;
    const B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const tint = { 봄: [-6, 6, -8], 여름: [0, 0, 0], 가을: [12, -4, -16], 겨울: [10, 12, 22] }[season];
    const P = (i, c) => { D[i * 4] = clamp(c[0], 0, 255); D[i * 4 + 1] = clamp(c[1], 0, 255); D[i * 4 + 2] = clamp(c[2], 0, 255); D[i * 4 + 3] = 255; };
    const parch = [rgb('#dcc48e'), rgb('#d2b67e'), rgb('#c6a870')], sand = rgb('#e6d09a'), green = rgb('#bcb874'), mtn = rgb('#ae9060'), mtn2 = rgb('#8c7048');
    const sea = [rgb('#24488c'), rgb('#2c5698'), rgb('#3866ac')], shallow = rgb('#4c80bc');
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x, th = B4[y & 3][x & 3] / 16;
      if (!land[i]) {
        let near = false; for (let d = 1; d <= 3 && !near; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < MW && yy < MH && land[yy * MW + xx]) { near = true; break; } }
        const wv = Math.sin(x * 0.35 + Math.sin(y * 0.2) * 2 + y * 0.9);
        P(i, near ? shallow : wv > 0.93 ? sea[2] : (vnoise(x / 9, y / 9, 5) > th ? sea[1] : sea[0]));
        continue;
      }
      const lo = LON0 + x / K, la = LAT0 - y / K;
      const n = vnoise(x / 6, y / 6, 3) * 0.6 + vnoise(x / 24, y / 24, 4) * 0.4;
      let col = n > 0.55 + (th - .5) * .25 ? parch[0] : n > 0.4 + (th - .5) * .25 ? parch[1] : parch[2];
      if (la > 37.2 && lo < 107 && vnoise(x / 10, y / 10, 6) > th * .8) col = sand;
      if (la < 28.5 && vnoise(x / 8, y / 8, 7) > 0.35 + th * .4) col = green;
      const m = mountV(lo, la); if (m > 0.55 && (m - 0.55) * 3 > th * .6) col = m > 1.2 ? mtn2 : mtn;
      let cc = [col[0] + tint[0], col[1] + tint[1], col[2] + tint[2]];
      if (season === '겨울' && la > 33.5 - n * 2 && th < 0.45) cc = [236, 238, 246];
      if (season === '봄' && la < 34 && la > 26 && th < 0.08) cc = [232, 160, 180];
      if (season === '가을' && th < 0.07 && la < 36) cc = [200, 96, 40];
      P(i, cc);
      // 해안선
      if ((x > 0 && !land[i - 1]) || (x < MW - 1 && !land[i + 1]) || (y > 0 && !land[i - MW]) || (y < MH - 1 && !land[i + MW])) P(i, [80, 52, 28]);
    }
    // 강 (브레젠험)
    const riv = season === '겨울' ? [150, 190, 230] : [44, 92, 176], rivL = [96, 140, 210];
    const plot = (x, y, w) => { for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < MW && yy < MH) P(yy * MW + xx, riv); } };
    const line = (x0, y0, x1, y1, w) => { x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (; ;) { plot(x0, y0, w); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } };
    for (const r of RIVERS) for (let k = 1; k < r.p.length; k++) {
      const [a, b] = [r.p[k - 1], r.p[k]];
      const seg = 4; for (let s = 0; s < seg; s++) { const t0 = s / seg, t1 = (s + 1) / seg; const wob = (t, kk) => Math.sin((k + t) * 3.1 + kk) * 0.12; line(pxX(a[0] + (b[0] - a[0]) * t0) + wob(t0, 1) * K, pxY(a[1] + (b[1] - a[1]) * t0) + wob(t0, 2) * K, pxX(a[0] + (b[0] - a[0]) * t1) + wob(t1, 1) * K, pxY(a[1] + (b[1] - a[1]) * t1) + wob(t1, 2) * K, r.w); }
    }
    for (const [lo, la, rx, ry] of LAKES) { const cx = pxX(lo), cy = pxY(la); for (let y = -ry * K; y <= ry * K; y++) for (let x = -rx * K; x <= rx * K; x++) if ((x * x) / (rx * K) ** 2 + (y * y) / (ry * K) ** 2 <= 1 + vnoise(x / 3, y / 3, 9) * .3 - .15) { const xx = (cx + x) | 0, yy = (cy + y) | 0; P(yy * MW + xx, (x + y) % 5 ? riv : rivL); } }
    g.putImageData(img, 0, 0);
    // 산 아이콘
    const R = mulberry(77);
    for (let y = 4; y < MH - 6; y += 7) for (let x = 4; x < MW - 6; x += 9) {
      const xx = x + Math.floor(R() * 5), yy = y + Math.floor(R() * 4); const lo = LON0 + xx / K, la = LAT0 - yy / K;
      if (!land[yy * MW + xx]) continue; const m = mountV(lo, la);
      if (m > 0.7 && R() < m * .7) { g.fillStyle = '#5c4428'; g.fillRect(xx - 3, yy + 2, 7, 1); for (let k = 0; k < 3; k++) { g.fillRect(xx - k, yy - 1 + k, 1, 1); g.fillStyle = season === '겨울' ? '#fff' : '#e8d8a8'; g.fillRect(xx + k, yy - 1 + k, 1, 1); g.fillStyle = '#5c4428'; } g.fillRect(xx, yy - 2, 1, 1); }
      else if (la < 31 && R() < 0.22 && m < 0.6) { g.fillStyle = season === '가을' ? '#a85a28' : season === '겨울' ? '#7c8c7c' : '#4c7c34'; g.fillRect(xx, yy, 2, 2); g.fillStyle = '#2c4c1c'; g.fillRect(xx, yy + 2, 2, 1); }
    }
    // 만리장성
    g.fillStyle = '#6c5434';
    for (let k = 1; k < WALL.length; k++) { const [a, b] = [WALL[k - 1], WALL[k]]; const n = 30; for (let s = 0; s <= n; s++) { const x = pxX(a[0] + (b[0] - a[0]) * s / n), y = pxY(a[1] + (b[1] - a[1]) * s / n); g.fillRect(x | 0, y | 0, 2, 1); if (s % 3 === 0) g.fillRect(x | 0, (y | 0) - 1, 1, 1); } }
    base = c; baseSeason = season;
  }
  function buildOverlay() {
    const c = document.createElement('canvas'); c.width = MW; c.height = MH; const g = c.getContext('2d');
    const img = g.createImageData(MW, MH), D = img.data;
    const cols = CITIES.map(ci => { const f = Game.cityOwner(ci.id); return f >= 0 ? rgb(Game.factionColor(f)) : null; });
    const own = CITIES.map(ci => Game.cityOwner(ci.id));
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const i = y * MW + x, p = prov[i]; if (p < 0) continue;
      const r = x < MW - 1 ? prov[i + 1] : p, d = y < MH - 1 ? prov[i + MW] : p;
      const border = (r >= 0 && r !== p) || (d >= 0 && d !== p);
      const fborder = border && ((r >= 0 && own[r] !== own[p]) || (d >= 0 && own[d] !== own[p]));
      if (fborder) { D[i * 4] = 40; D[i * 4 + 1] = 16; D[i * 4 + 2] = 8; D[i * 4 + 3] = 230; continue; }
      if (border) { if ((x + y) & 1) { D[i * 4] = 90; D[i * 4 + 1] = 60; D[i * 4 + 2] = 30; D[i * 4 + 3] = 200; } continue; }
      const cl = cols[p]; if (!cl) continue;
      if (((x + y) & 1) === 0 || ((x ^ y) & 2)) { D[i * 4] = cl[0]; D[i * 4 + 1] = cl[1]; D[i * 4 + 2] = cl[2]; D[i * 4 + 3] = 120; }
    }
    g.putImageData(img,0,0);over=c;overKey=Game.G?TouchMath.ownerKey(Game.G.cities):'';dirty=true;
  }
  function attach(wrapper) {
    if(mapObserver)mapObserver.disconnect();if(mapRAF)cancelAnimationFrame(mapRAF);window.removeEventListener('resize',resize);wrap = wrapper; cv = el('canvas', { class: 'px' }); ctx = cv.getContext('2d'); wrap.prepend(cv);
    const ptrs = new Map(); let start = null, moved = false, pinch0 = null;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 1) { start = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; moved = false; } else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)), z: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; moved = true; } });
    cv.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2 && pinch0) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt(pinch0.z * d / pinch0.d, (a.x + b.x) / 2, (a.y + b.y) / 2); }
      else if (ptrs.size === 1 && start) { const dx = e.clientX - start.x, dy = e.clientY - start.y; if(TouchMath.moved(e.clientX,e.clientY,start.x,start.y,8))moved=true; if (moved) { const s = scale(); cam.x = start.cx - dx / s; cam.y = start.cy - dy / s; clampCam(); dirty = true; } }
    });
    const up = e => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; if (ptrs.size === 0) { if (!moved) tap(e.clientX, e.clientY); start = null; } else {const [a]=ptrs.values();start={x:a.x,y:a.y,cx:cam.x,cy:cam.y};moved=true;} };
    { // 59차: 길게(0.48초) 누르면 그 도시의 요약 카드를 띄운다. 움직이거나 두 손가락이 되면 취소, 손을 떼면 닫히고 탭으로 치지 않는다
      let peekT = 0;
      const peekCancel = () => { clearTimeout(peekT); if (peeked) { onPeekEnd && onPeekEnd(); } peeked = false; };
      const hit = (sx, sy) => { const r = cv.getBoundingClientRect(), x = sx - r.left, y = sy - r.top; let best = 1e9, bi = -1; for (const c of CITIES) { const [cx, cy] = toScreen(c.lon, c.lat); const d = Math.hypot(cx - x, cy - y); if (d < best) { best = d; bi = c.id; } } return bi >= 0 && best < Math.max(26, 1.2 * scale() * 10) ? bi : -1; };
      cv.addEventListener('pointerdown', e => { clearTimeout(peekT); peeked = false; if (!onPeek) return; const x = e.clientX, y = e.clientY; peekT = setTimeout(() => { if (moved || ptrs.size !== 1) return; const id = hit(x, y); if (id >= 0) { peeked = true; Audio8.sfx('tap'); onPeek(id, x, y); } }, 480); });
      cv.addEventListener('pointermove', e => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) peekCancel(); });
      cv.addEventListener('pointerup', () => setTimeout(peekCancel, 0)); cv.addEventListener('pointercancel', peekCancel); // 탭 판정(up) 뒤에 해제해야 미리보기 뒤에 탭으로 치지 않는다
       cv.addEventListener('contextmenu', e => e.preventDefault());
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);pinch0=null;moved=true;const a=ptrs.values().next().value;start=a?{x:a.x,y:a.y,cx:cam.x,cy:cam.y}:null;});
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(cam.z * (e.deltaY < 0 ? 1.15 : 0.87), e.clientX, e.clientY); }, { passive: false });
    mapObserver=new ResizeObserver(()=>resize());mapObserver.observe(wrap);window.addEventListener('resize',resize);
    UXArt.preload([...([0,1,2,3].map(i=>'castle-'+i)),...atlasNames,'atlas-pass','atlas-port','atlas-compass','map-front'],()=>{atlasLayer=null;dirty=true});
    resize(); loop();
  }
  let vw = 1, vh = 1, dpr = 1;
  function resize() { const r=wrap.getBoundingClientRect();if(r.width<2||r.height<2)return;dpr=Math.min(typeof Main !== 'undefined' && Main.settings.lowfx ? 1 : 2, window.devicePixelRatio || 1); vw = Math.max(1, r.width); vh = Math.max(1, r.height); const nw=Math.round(vw*dpr),nh=Math.round(vh*dpr);if(cv.width!==nw)cv.width=nw;if(cv.height!==nh)cv.height=nh;labelHits=[]; clampCam(); dirty = true; }
  const minZ = () => Math.max(vw / MW, vh / MH);
  const scale = () => minZ() * cam.z;
  function clampCam() { const s = scale(); const hw = vw / s / 2, hh = vh / s / 2; cam.x = clamp(cam.x, hw, MW - hw); cam.y = clamp(cam.y, hh, MH - hh); }
  function zoomAt(z, sx, sy) { const r = cv.getBoundingClientRect(); const s0 = scale(); const wx = cam.x + (sx - r.left - vw / 2) / s0, wy = cam.y + (sy - r.top - vh / 2) / s0; cam.z = clamp(z, 1, 4.5); const s1 = scale(); cam.x = wx - (sx - r.left - vw / 2) / s1; cam.y = wy - (sy - r.top - vh / 2) / s1; clampCam(); dirty = true; }
  function zoomBy(f) { const r = cv.getBoundingClientRect(); zoomAt(cam.z * f, r.left + vw / 2, r.top + vh / 2); }
  const toScreen = (lon, lat) => { const s = scale(); return [(pxX(lon) - cam.x) * s + vw / 2, (pxY(lat) - cam.y) * s + vh / 2]; };
  function tap(sx, sy) { if (peeked || swallow) return; const r = cv.getBoundingClientRect(); const x = sx - r.left, y = sy - r.top; const hitLabel=MapLabels.hit(labelHits,x,y);if(hitLabel>=0){Audio8.sfx('tap');onTap&&onTap(hitLabel,sx,sy);return;}let best = 1e9, bi = -1; for (const c of CITIES) { const [cx, cy] = toScreen(c.lon, c.lat); const d = Math.hypot(cx - x, cy - y); if (d < best) { best = d; bi = c.id; } } const thr = Math.max(26, 1.2 * scale() * 10); if (bi >= 0 && best < thr) { Audio8.sfx('tap'); onTap && onTap(bi,sx,sy); } }
  function centerOn(cid, z) { const c = CITIES[cid]; if (z) cam.z = z; cam.x = pxX(c.lon); cam.y = pxY(c.lat); clampCam(); dirty = true; }
  // 지도 위 이동 연출 (출진 부대·수송 수레 스프라이트)
  let flies = [];
  const spr = {};
  function sprite(kind, col) {
    const k = kind + col; if (spr[k]) return spr[k];
    const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d'); const P = (x, y, w, h, cc) => { g.fillStyle = cc; g.fillRect(x, y, w, h); };
    if (kind === 'cart') { P(2, 6, 11, 5, '#8c5c2c'); P(3, 4, 4, 3, '#e8d8a0'); P(7, 3, 4, 4, '#d8c890'); P(1, 7, 1, 3, '#5c3818'); P(13, 8, 3, 1, '#5c3818'); P(3, 11, 3, 3, '#302010'); P(9, 11, 3, 3, '#302010'); P(4, 12, 1, 1, '#c8a060'); P(10, 12, 1, 1, '#c8a060'); }
    else { P(3, 9, 9, 3, '#7c5028'); P(11, 7, 3, 3, '#7c5028'); P(4, 12, 1, 3, '#4c3018'); P(10, 12, 1, 3, '#4c3018'); P(6, 4, 3, 5, col); P(6, 2, 3, 2, '#e8b888'); P(9, 0, 1, 10, '#3c2818'); P(10, 0, 5, 4, col); P(10, 0, 5, 1, '#ffe040'); }
    spr[k] = c; return c;
  }
  function fly(a, b, kind = 'army', col = '#c03020', dur = 900) { if (a === b || a < 0 || b < 0) return Promise.resolve(); flies.push({ a, b, kind, col, t0: performance.now(), dur }); dirty = true; return new Promise(r => setTimeout(r, dur)); }
  // 계절 날씨 연출(46차): 봄 꽃잎 · 여름 구름 그림자(7월 장마엔 비) · 가을 낙엽 · 겨울 눈 — 도트 사각형만으로 그린 원작 연출, 15프레임 정도로만 갱신
  const wxHash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const wxOn = () => typeof Main !== 'undefined' && Main.settings && Main.settings.mwx !== false && !Main.settings.lowfx && !document.hidden;
  // 지역별 차이(47차): 위도에 따라 북방(북위 34° 이상)은 겨울에 눈이 많고(37° 이상은 눈보라), 남방(30° 미만)은 5~9월 우기, 중원(30~34°)은 7월 장마, 가을 낙엽은 북쪽일수록 많다
  const WX_ON = { snow: [12, 1, 2, 3, 11], rain: [5, 6, 7, 8, 9], petal: [3, 4, 5], leaf: [9, 10, 11] };
  function wxDens(k, la, m) {
    if (k === 'snow') return (m === 12 || m <= 2) ? (la >= 34 ? 1 : la >= 30 ? .45 : 0) : (la >= 37 ? .45 : 0);
    if (k === 'rain') return (m >= 6 && m <= 8) ? (la < 30 ? 1 : la < 34 ? (m === 7 ? 1 : .35) : 0) : (la < 30 ? .5 : 0);
    if (k === 'petal') return la >= 37 ? .4 : 1;
    return la >= 34 ? 1 : la >= 30 ? .8 : .45;
  }
  function weatherFx(now, season, month) {
    const t = now / 1000, W = vw, H = vh, n = clamp(Math.round(W * H / 5200), 30, 110), s = scale();
    ctx.save(); ctx.imageSmoothingEnabled = false;
    if (season === '여름') {
      ctx.fillStyle = month === 7 ? 'rgba(16,28,56,.22)' : 'rgba(16,28,56,.12)';
      for (let k = 0; k < 4; k++) { const cw = 100 + wxHash(k, 1) * 100, ch = 36 + wxHash(k, 2) * 30, x = (wxHash(k, 3) * (W + 320) + t * (6 + wxHash(k, 4) * 6)) % (W + 320) - 200, y = wxHash(k, 5) * H * .85; for (let r = 0; r < ch; r += 6) { const ins = Math.abs(r + 3 - ch / 2) / (ch / 2) * cw * .32; ctx.fillRect(Math.round(x + ins), Math.round(y + r), Math.round(cw - ins * 2), 6); } }
    }
    const lat = y => LAT0 - (cam.y + (y - H / 2) / s) / K;
    const PAL = { petal: ['#f8b8cc', '#fff0f4', '#e890ac'], leaf: ['#d86a22', '#e8b030', '#a8481c'], snow: ['#ffffff', '#f0f6ff', '#ffffff'] }, V = { snow: [38, 8, 6], petal: [20, 18, 14], leaf: [30, 22, 14], rain: [320, -40, 0] };
    for (const kind of ['snow', 'rain', 'petal', 'leaf']) {
      if (!WX_ON[kind].includes(month)) continue;
      const N = kind === 'snow' ? Math.round(n * 1.6) : kind === 'rain' ? Math.round(n * 1.3) : n, [vy, vx, sw] = V[kind];
      for (let i = 0; i < N; i++) {
        const sp = kind === 'rain' ? 1 + wxHash(i, 3) * .45 : .7 + wxHash(i, 4) * .8;
        const x = Math.round((wxHash(i, 1) * (W + 60) + t * vx * sp + Math.sin(t * 1.3 + i) * sw + (W + 60) * 4) % (W + 60) - 30), y = Math.round((wxHash(i, 2 + (kind === 'rain' ? 0 : 1)) * (H + 20) + t * vy * sp) % (H + 20) - 10), la = lat(y);
        let d = wxDens(kind, la, month); if (kind === 'snow' && i >= n) d = la >= 37 && (month === 12 || month <= 2) ? 1 : 0; // 북방 눈보라: 겹눈
        if (wxHash(i, 6) >= d) continue;
        const big = wxHash(i, 5) < .3, col = kind === 'rain' ? '#d6e8ff' : PAL[kind][i % 3], shd = kind === 'snow' ? 'rgba(40,60,110,.45)' : kind === 'rain' ? 'rgba(20,40,90,.45)' : 'rgba(50,24,24,.38)';
        const box = (X, Y, w, h) => { ctx.fillStyle = shd; ctx.fillRect(X + 1, Y + 1, w, h); ctx.fillStyle = col; ctx.fillRect(X, Y, w, h); };
        if (kind === 'rain') { box(x, y, 2, 4); box(x - 1, y + 4, 2, 3); }
        else if (kind === 'snow') { const q = big ? 4 : 3; box(x, y, q, q); }
        else if (kind === 'leaf') { const fl = Math.sin(t * 3 + i) > 0; box(x, y, fl ? 5 : 3, fl ? 3 : 5); ctx.fillStyle = 'rgba(70,34,10,.7)'; ctx.fillRect(x + 1, y + (fl ? 1 : 2), 1, 1); }
        else { box(x, y, big ? 5 : 4, big ? 4 : 3); ctx.fillStyle = PAL.petal[1]; ctx.fillRect(x, y, 2, 1); }
      }
    }
    ctx.restore();
  }
  let t0 = 0, wxLast = 0;
  function loop(t = 0) {
    mapRAF=requestAnimationFrame(loop);
    if(document.hidden||!cv||!cv.isConnected||cv.offsetParent===null)return;
    const blink = Math.floor(t / 400) % 2; if (blink !== t0) { t0 = blink; if (highlight.size || selected >= 0 || marks.length) dirty = true; }
    if (flies.length) dirty = true;
    if (t - wxLast > 66 && wxOn()) { wxLast = t; dirty = true; }
    if (!dirty) return; dirty = false; draw(blink);
  }
  // 도시 깃발 옆 날씨 아이콘(54차): 직접 그린 9×9 도트. 이달 가장 확률 높은 날씨를 보여 준다(설정에서 끌 수 있음)
  const WXI = {
    맑음: ['....y....', '.y.....y.', '..yyyyy..', '..yyyyy..', 'y.yyyyy.y', '..yyyyy..', '..yyyyy..', '.y.....y.', '....y....'],
    흐림: ['.........', '.........', '...www...', '..wwwww..', '.wwwwwwww', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.', '.........'],
    비: ['.........', '..ggg....', '.ggggg.gg', 'ggggggggg', 'ggggggggg', '.ggggggg.', '.b..b..b.', '..b..b...', '.b..b..b.'],
    눈: ['.........', '..ggg....', '.ggggg.gg', 'ggggggggg', 'ggggggggg', '.ggggggg.', '.s..s..s.', '..s..s...', '.s..s..s.'],
    안개: ['.........', 'ffffff...', '.........', '...ffffff', '.........', 'ffffff...', '.........', '...ffffff', '.........']
  };
  const WXC = { y: '#ffd830', w: '#f4f4f8', g: '#9aa4b8', b: '#4a90ff', s: '#ffffff', f: '#c0d0e0' }, wxImg = {}, wxTop = { key: -1, m: {} };
  function wxIcon(w) { if (wxImg[w]) return wxImg[w]; const cv = document.createElement('canvas'); cv.width = cv.height = 9; const g = cv.getContext('2d'); (WXI[w] || WXI.흐림).forEach((row, yy) => { for (let xx = 0; xx < 9; xx++) { const ch = row[xx]; if (ch !== '.') { g.fillStyle = WXC[ch]; g.fillRect(xx, yy, 1, 1); } } }); return (wxImg[w] = cv); }
  function wxOf(cid) { const G = Game.G, key = G.year * 100 + G.month; if (wxTop.key !== key) { wxTop.key = key; wxTop.m = {}; } if (wxTop.m[cid] === undefined) wxTop.m[cid] = typeof Battle !== 'undefined' && Battle.forecast ? Battle.forecast(cid).top : null; return wxTop.m[cid]; }
  let lastCs = 0;
  function drawAtlas(season,ox,oy,s){if(Main.settings.classicUI)return;const sn=({봄:'spring',여름:'summer',가을:'autumn',겨울:'winter'})[season]||'summer';if(!atlasLayer||atlasSeason!==season){atlasLayer=document.createElement('canvas');atlasLayer.width=MW;atlasLayer.height=MH;const g=atlasLayer.getContext('2d');g.imageSmoothingEnabled=true;const rand=mulberry(293);for(let y=12;y<MH-10;y+=17)for(let x=10;x<MW-10;x+=20){const xx=x+rand()*8,yy=y+rand()*7,lo=LON0+xx/K,la=LAT0-yy/K;if(!land[Math.floor(yy)*MW+Math.floor(xx)]||CITIES.some(c=>Math.hypot(pxX(c.lon)-xx,pxY(c.lat)-yy)<13))continue;const m=mountV(lo,la),kind=m>.75?'mountain':la<31&&m<.5&&rand()<.36?'forest':null;if(!kind)continue;const im=UXArt.image('atlas-'+kind+'-'+sn+'-'+Math.floor(rand()*3));if(im){const size=kind==='mountain'?19+Math.min(m,2)*9:15;g.drawImage(im,xx-size/2,yy-size*.65,size,size*.83);}}atlasSeason=season;}ctx.save();ctx.globalAlpha=.92;ctx.imageSmoothingEnabled=true;ctx.drawImage(atlasLayer,ox,oy,MW*s,MH*s);ctx.restore();}
  function draw(blink) {
    const season = SEASON(Game.G ? Game.G.month : 1);
    if (!base || baseSeason !== season) buildBase(season);
    const key=Game.G?TouchMath.ownerKey(Game.G.cities):'';if(!over||key!==overKey)buildOverlay();
    const s = scale(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#24488c'; ctx.fillRect(0, 0, vw, vh);
    const ox = vw / 2 - cam.x * s, oy = vh / 2 - cam.y * s;
    ctx.drawImage(base, ox, oy, MW * s, MH * s); ctx.drawImage(over, ox, oy, MW * s, MH * s);drawAtlas(season,ox,oy,s);
    // 길
    ctx.lineWidth = Math.max(1, s * 0.6);
    for (const c of CITIES) for (const j of c.adj) if (j > c.id) {
      const [x0, y0] = toScreen(c.lon, c.lat), [x1, y1] = toScreen(CITIES[j].lon, CITIES[j].lat);
      const water=c.w.includes(j),modern=!Main.settings.classicUI;
      if (modern && (selected===c.id || selected===j)) {
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1);
        ctx.lineWidth=clamp(s*3,4,8); ctx.strokeStyle='rgba(37,29,17,.65)'; ctx.stroke();
        ctx.lineWidth-=2; ctx.strokeStyle=water?'#9ae6fd':'#ffdf8e'; ctx.stroke();
      }
      ctx.strokeStyle=water?'rgba(53,102,139,.95)':'rgba(92,66,40,.82)';ctx.lineWidth=Math.max(1,modern?s*.9:s*.6);ctx.setLineDash(water?[Math.max(3,s*3),Math.max(2,s*2)]:[Math.max(2,s*2),Math.max(2,s*1.2)]);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();if(!Main.settings.classicUI&&s>.85&&Math.hypot(x1-x0,y1-y0)>40){const k=water?'port':mountV((c.lon+CITIES[j].lon)/2,(c.lat+CITIES[j].lat)/2)>.7?'pass':null;const im=k&&UXArt.image('atlas-'+k);if(im){const sz=clamp(s*9,11,20);ctx.drawImage(im,(x0+x1-sz)/2,(y0+y1-sz)/2,sz,sz);}}
    }
    ctx.setLineDash([]);
    { const G = Game.G, L = G && G.supplyLines; // 군단 군량 보급선: 최근 수송을 금빛 점선으로 은은하게 (7개월에 걸쳐 옅어짐)
      if (L && L.length) { const lw = Math.max(3.5, s * 1.9), off = -(performance.now() / 70) % 1000;
        for (const l of L) { const age = G.turnCount - l.t; if (age > 7) continue; const al = Math.min(1, 1.05 * (1 - age / 9)), A = CITIES[l.a], Bc = CITIES[l.b], [x0, y0] = toScreen(A.lon, A.lat), [x1, y1] = toScreen(Bc.lon, Bc.lat);
          for (const pass of [0, 1]) { ctx.lineWidth = pass ? lw : lw + 3; ctx.setLineDash([lw * 2.2, lw * 1.6]); ctx.lineDashOffset = off; ctx.strokeStyle = pass ? 'rgba(255,224,96,' + al.toFixed(2) + ')' : 'rgba(30,14,0,' + (al * .7).toFixed(2) + ')'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
          ctx.setLineDash([]); { const an = Math.atan2(y1 - y0, x1 - x0), mx = x0 + (x1 - x0) * .62, my = y0 + (y1 - y0) * .62, r = lw * 2.4; ctx.fillStyle = 'rgba(255,224,96,' + al.toFixed(2) + ')'; ctx.strokeStyle = 'rgba(30,14,0,' + (al * .8).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx + Math.cos(an) * r, my + Math.sin(an) * r); ctx.lineTo(mx + Math.cos(an + 2.5) * r, my + Math.sin(an + 2.5) * r); ctx.lineTo(mx + Math.cos(an - 2.5) * r, my + Math.sin(an - 2.5) * r); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
        ctx.setLineDash([]); ctx.lineDashOffset = 0; } }
    const fs = clamp(s * 5.2, 10, 18);
    ctx.font = 'bold ' + fs + 'px Galmuri11, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const cs = clamp(s * 5.5, 12, 30); // 성 아이콘 크기
    // 날씨 아이콘 배치(55차): 확대 단계에 따라 9px(×1) → 18px(×2). 성·이름표·다른 아이콘과 겹치지 않는 자리(우상·좌상·우·좌·위)를 고르고, 자리가 없으면 그 도시는 생략한다
    lastCs = cs; const wxS = cs >= 12 ? 18 : 9, wxOcc = [], wxPlaced = [], wxOn_ = mode==='faction' && Main.settings && Main.settings.wxicon !== false && Game.G;
    if (wxOn_) for (const c of CITIES) { const [x, y] = toScreen(c.lon, c.lat); if (x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue; const tw = ctx.measureText(c.n).width + 6; wxOcc.push({ id: c.id, r: [x - cs * .5, y - cs * .75, cs, cs * 1.2] }, { id: c.id, r: [x - tw / 2, y + cs * .62, tw, fs + 3] }); }
    const hit = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];
    const wxSlot = (c, x, y) => { for (const S of wxS > 9 ? [wxS, 9] : [9]) { const m = 1, cand = [[x + cs * .55, y - cs * .8 - S * .4], [x - cs * .55 - S, y - cs * .8 - S * .4], [x + cs * .65, y - S / 2], [x - cs * .65 - S, y - S / 2], [x - S / 2, y - cs * .8 - S], [x + cs * .65, y + cs * .3], [x - cs * .65 - S, y + cs * .3], [x + cs * 1.0, y - cs * .8 - S * .4], [x - cs * 1.0 - S, y - cs * .8 - S * .4], [x + cs * 1.05, y - S / 2], [x - cs * 1.05 - S, y - S / 2], [x - S / 2, y - cs * 1.15 - S]]; for (const [cx, cy] of cand) { const r = [Math.round(cx) - m, Math.round(cy) - m, S + 2 * m, S + 2 * m]; if (wxOcc.some(o => hit(r, o.r)) || wxPlaced.some(p => hit(r, p))) continue; wxPlaced.push(r); return { r, S }; } } return null; };
    const labels=[];const vf0=Game.viewF();for (const c of CITIES) {
      const [x, y] = toScreen(c.lon, c.lat); if (x < -60 || y < -60 || x > vw + 60 || y > vh + 60) continue;
      const f = Game.cityOwner(c.id), col = f >= 0 ? Game.factionColor(f) : '#a09070';
      if (highlight.has(c.id)) { ctx.strokeStyle = blink ? '#fff060' : '#ff8020'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, cs * 1.05, 0, 7); ctx.stroke(); }
      if (selected === c.id) { ctx.strokeStyle = blink ? '#ffffff' : '#ffe040'; ctx.lineWidth = 2.5; ctx.strokeRect(x - cs * .95, y - cs * .9, cs * 1.9, cs * 1.6); }
      { const cc = Game.G && vf0>=0 && Game.known(vf0,c.id) ? Game.C(c.id) : null, dev = cc ? cc.pop / 200000 + (cc.comm || 0) / 250 + (cc.def || 0) / 500 : 1; castle(x, y, cs * (dev < 1.6 ? .88 : dev > 5 ? 1.08 : 1), col, dev < 1.6 ? 0 : dev < 3.2 ? 1 : dev < 5 ? 2 : 3); } // 발전도에 따라 성의 모습이 달라진다
      const cc=Game.G?Game.C(c.id):null,vf=Game.viewF(),kn=!!cc&&vf>=0&&Game.known(vf,c.id),mine=!!cc&&cc.f===vf&&vf>=0;let data='';if(cc&&mode==='military')data=kn?fmt(Game.citySol(c.id)):vf>=0&&Game.near(vf,c.id)?Game.approxN(Math.round(Game.citySol(c.id)/5000)*5000):'?';if(cc&&mode==='economy')data=kn?'쌀 '+fmt(cc.rice):'?';if(cc&&mode==='corps')data=mine?(cc.deleg?(cc.corps?cc.corps+'군단':'위임'):'직할'):'—';const label=c.n+(data?' · '+data:'');const tw=ctx.measureText(label).width+12;
      labels.push({id:c.id,x,y,w:tw,h:fs+5,gap:cs*.72,label,f,priority:(selected===c.id?100:highlight.has(c.id)?70:mine?40:0)+(Game.G&&Game.G.cur===c.id?30:0)});if(cc&&mine&&mode==='military'&&CITIES[c.id].adj.some(j=>Game.cityOwner(j)>=0&&Game.cityOwner(j)!==vf0&&!Game.isAlly(vf0,Game.cityOwner(j)))&&Game.citySol(c.id)<5000){const im=UXArt.image('map-front');if(im)ctx.drawImage(im,x+cs*.55,y-cs*.8,cs*.8,cs*.8);}
      if (wxOn_) { const w = wxOf(c.id); if (w) { const sl = wxSlot(c, x, y); if (sl) { ctx.fillStyle = 'rgba(8,10,34,.72)'; ctx.fillRect(sl.r[0], sl.r[1], sl.r[2], sl.r[3]); ctx.drawImage(wxIcon(w), sl.r[0] + 1, sl.r[1] + 1, sl.S, sl.S); } } }
    }
    const obstacles=wxPlaced.map(([x,y,w,h])=>({x,y,w,h}));
    const compass=!Main.settings.classicUI && vw>350 && UXArt.image('atlas-compass');
    if(compass) obstacles.push({x:vw-37,y:53,w:30,h:30});
    labelHits=MapLabels.layout(labels,vw,vh,obstacles);
    const byId=new Map(labels.map(a=>[a.id,a]));
    for(const r of labelHits) {
      const a=byId.get(r.id), focus=a.id===selected || highlight.has(a.id);
      ctx.fillStyle=focus?'#624725':'rgba(16,32,30,.94)';
      ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.fillStyle=a.f>=0?Game.factionColor(a.f):'#ad9f85';
      ctx.fillRect(r.x+1,r.y+1,3,r.h-2);
      if(focus) {
        ctx.lineWidth=1.5; ctx.strokeStyle='#ffdf8e';
        ctx.strokeRect(r.x,r.y,r.w,r.h);
      }
      ctx.fillStyle=a.f>=0?'#fff1d6':'#d8d0b8';
      ctx.fillText(a.label,r.x+r.w/2+2,r.y+2,r.w-7);
    }
    if(compass){ctx.globalAlpha=.75;ctx.drawImage(compass,vw-37,53,30,30);ctx.globalAlpha=1;}
    // 천자 소재 ★ / 밀정 👁
    { const G = Game.G; if (G) { ctx.font = (cs * .95) + 'px sans-serif'; if (G.emperor >= 0) { const c = CITIES[G.emperor]; const [x, y] = toScreen(c.lon, c.lat); ctx.fillStyle = '#ffe040'; ctx.fillText('★', x - cs * 1.1, y - cs * 1.1); } const vf = Game.viewF(); if (vf >= 0 && G.spies) for (const k in G.spies) { const [f, cid] = k.split('-').map(Number); if (f !== vf) continue; const c = CITIES[cid]; const [x, y] = toScreen(c.lon, c.lat); { const ex = x + cs * 1.3, ey = y - cs * .8; ctx.save(); ctx.fillStyle = '#f4f4f4'; ctx.strokeStyle = '#202020'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(ex, ey, cs * .45, cs * .27, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#1e4a98'; ctx.beginPath(); ctx.arc(ex, ey, cs * .15, 0, 7); ctx.fill(); ctx.restore(); } } } }
    { const now = performance.now(); flies = flies.filter(f => now - f.t0 < f.dur + 100); for (const f of flies) { const p = clamp((now - f.t0) / f.dur, 0, 1); const A = CITIES[f.a], Bc = CITIES[f.b]; const [x1, y1] = toScreen(A.lon, A.lat), [x2, y2] = toScreen(Bc.lon, Bc.lat); const x = x1 + (x2 - x1) * p, y = y1 + (y2 - y1) * p - Math.sin(p * Math.PI) * cs * 1.2; const sz = cs * 2.2; ctx.imageSmoothingEnabled = false; ctx.save(); if (x2 < x1) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); } ctx.drawImage(sprite(f.kind, f.col), x - sz / 2, y - sz / 2 - ((Math.floor(now / 120) & 1) ? 1 : 0), sz, sz); ctx.restore(); } }
    if (wxOn()) weatherFx(performance.now(), season, Game.G ? Game.G.month : 1);
    for (const m of marks) { const c = CITIES[m.c]; const [x, y] = toScreen(c.lon, c.lat); if (blink || !m.blink) { if (m.t === '⚠') { const r = Math.max(10, cs * .8), px = x + cs * .9, py = y - cs * 1.5; ctx.beginPath(); ctx.moveTo(px, py - r); ctx.lineTo(px + r, py + r * .8); ctx.lineTo(px - r, py + r * .8); ctx.closePath(); ctx.fillStyle = '#ffd23a'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#5a1200'; ctx.stroke(); ctx.fillStyle = '#5a1200'; ctx.font = 'bold ' + (r * 1.1) + 'px sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('!', px, py + r * .25); ctx.textBaseline = 'top'; } else if (m.t === '⚔') { const r = Math.max(8, cs * .6), px = x + cs * 1.2, py = y - cs * 1.1; ctx.save(); ctx.lineCap = 'round'; for (const [w, col] of [[5, '#301010'], [2.5, '#e8eef4']]) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r); ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r); ctx.moveTo(px - r * .9, py + r * .35); ctx.lineTo(px - r * .35, py + r * .9); ctx.moveTo(px + r * .9, py + r * .35); ctx.lineTo(px + r * .35, py + r * .9); ctx.stroke(); } ctx.restore(); } else { ctx.font = (cs * 1.1) + 'px sans-serif'; ctx.fillText(m.t, x + cs, y - cs * 1.4); } } }
  }
  function castle(x, y, s, col, tier = 1) {
    const art=UXArt.image('castle-'+tier); if(art){const d=Math.max(15,s*1.65);ctx.drawImage(art,x-d/2,y-d*.7,d,d);ctx.fillStyle='#242820';ctx.fillRect(x+d*.22,y-d*.64,2,d*.35);ctx.fillStyle=col;ctx.fillRect(x+d*.22+2,y-d*.64,d*.24,d*.16);return;}
    const u = s / 8; x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = '#000'; ctx.fillRect(x - 4 * u - 1, y - 3 * u - 1, 8 * u + 2, 5.5 * u + 2);
    ctx.fillStyle = '#c8c0b0'; ctx.fillRect(x - 4 * u, y - 1 * u, 8 * u, 3.5 * u);
    ctx.fillStyle = '#88807a'; ctx.fillRect(x - 4 * u, y + 1.6 * u, 8 * u, 0.9 * u);
    if (tier > 0) for (let i = 0; i < 4; i++) ctx.fillRect(x - 4 * u + i * 2 * u, y - 1.8 * u, u, 0.8 * u);
    if (tier >= 2) { // 대성: 양옆 망루
      for (const sx of [-4.6, 3.6]) { ctx.fillStyle = '#000'; ctx.fillRect(x + sx * u - 1, y - 2.6 * u - 1, 1.1 * u + 2, 5.2 * u + 2); ctx.fillStyle = '#b0a898'; ctx.fillRect(x + sx * u, y - 2.6 * u, 1.1 * u, 5.2 * u); ctx.fillStyle = col; ctx.fillRect(x + sx * u - 0.2 * u, y - 3.2 * u, 1.5 * u, 0.8 * u); }
    }
    ctx.fillStyle = col; ctx.fillRect(x - 2.6 * u, y - 3 * u, 5.2 * u, 1.6 * u);
    if (tier >= 3) { ctx.fillStyle = '#000'; ctx.fillRect(x - 1.8 * u - 1, y - 4.6 * u - 1, 3.6 * u + 2, 1.7 * u + 2); ctx.fillStyle = '#e8c040'; ctx.fillRect(x - 1.8 * u, y - 4.6 * u, 3.6 * u, 1.5 * u); ctx.fillStyle = col; ctx.fillRect(x - 0.5 * u, y - 5.4 * u, 1 * u, 0.9 * u); } // 도읍급: 금빛 지붕
    ctx.fillStyle = '#301810'; ctx.fillRect(x - 0.8 * u, y + 0.3 * u, 1.6 * u, 2.2 * u);
    ctx.fillStyle = '#000'; ctx.fillRect(x - 3.2 * u, y - 3.4 * u, 6.4 * u, 0.5 * u);
    if (tier === 0) { ctx.fillStyle = '#6c5030'; ctx.fillRect(x - 3.4 * u, y + 2.6 * u, 6.8 * u, 0.5 * u); } // 소읍: 목책
  }
  return {
    get mode(){return mode;},set mode(v){if(['faction','military','economy','corps'].includes(v)){mode=v;labelHits=[];dirty=true;}},get _cs() { return lastCs; }, attach, buildOverlay, centerOn, zoomBy, wxDens,
    swallowTap() { swallow = true; setTimeout(() => { swallow = false; }, 450); }, screenOf(id) { const c = CITIES[id], [x, y] = toScreen(c.lon, c.lat), r = cv.getBoundingClientRect(); return [x + r.left, y + r.top]; }, set onTap(f) { onTap = f; }, set onPeek(f) { onPeek = f; }, set onPeekEnd(f) { onPeekEnd = f; }, setHighlight(ids) { highlight = new Set(ids || []); dirty = true; }, select(id) { selected = id; dirty = true; },
    setMarks(m) { marks = m || []; dirty = true; }, fly, redraw() { dirty = true; }, invalidate() { over = null; dirty = true; }, get cam() { return cam; }
  };
})();
