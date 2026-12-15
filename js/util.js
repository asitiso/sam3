'use strict';
// ===== 공용 유틸 =====
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const chance = p => Math.random() < p;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(seed) { let a = seed >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const fmt = n => Math.round(n).toLocaleString('ko-KR');
// 한국어 조사
function josa(word, pair) { // pair: '이/가','을/를','은/는','과/와','으로/로'
  const [a, b] = pair.split('/');
  const ch = word.charCodeAt(word.length - 1);
  if (ch < 0xAC00 || ch > 0xD7A3) return word + b;
  const jong = (ch - 0xAC00) % 28;
  if (pair === '으로/로') return word + (jong === 0 || jong === 8 ? b : a);
  return word + (jong ? a : b);
}
// '이(가)' 같은 병기 조사를 앞 글자 받침에 맞게 자동 교정
function fixJosa(s) {
  if (typeof s !== 'string') return s;
  return s.replace(/([가-힣A-Za-z0-9])(이\(가\)|은\(는\)|을\(를\)|과\(와\)|\(으\)로)/g, (m, ch, p) => {
    const code = ch.charCodeAt(0); let jong = -1;
    if (code >= 0xAC00 && code <= 0xD7A3) jong = (code - 0xAC00) % 28; else if (/[0-9]/.test(ch)) jong = '013678'.includes(ch) ? 1 : 0; else return m;
    const has = jong > 0;
    if (p === '이(가)') return ch + (has ? '이' : '가'); if (p === '은(는)') return ch + (has ? '은' : '는');
    if (p === '을(를)') return ch + (has ? '을' : '를'); if (p === '과(와)') return ch + (has ? '과' : '와');
    return ch + (has && jong !== 8 ? '으로' : '로');
  });
}
const SEASON = m => (m >= 3 && m <= 5) ? '봄' : (m >= 6 && m <= 8) ? '여름' : (m >= 9 && m <= 11) ? '가을' : '겨울';
const FACTION_COLORS = ['#d83c3c', '#3c6cd8', '#3cb44c', '#e0b030', '#a050d0', '#e07828', '#30b8c0', '#d860a8', '#8c8c3c', '#6c4c2c', '#c8c8c8', '#5050a0', '#a03c3c', '#3c8c6c', '#b08850', '#707070', '#e0e070', '#60a0ff', '#ff9090', '#90ff90'];
