'use strict';
// ===== WebAudio 칩튠 신디사이저 (모든 음악/효과음은 코드로 합성한 오리지널) =====
const Audio8 = (() => {
  let ctx = null, master, bgmGain, sfxGain, cur = null, curName = null, timer = null;
  const S = { bgm: 0.5, sfx: 0.7 };
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    bgmGain = ctx.createGain(); bgmGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.connect(master);
    setVol(S.bgm, S.sfx);
  }
  function setVol(b, s) { S.bgm = b; S.sfx = s; if (bgmGain) { bgmGain.gain.value = b * 0.35; sfxGain.gain.value = s * 0.5; } }
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  function freq(n) { const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12); }
  let noiseBuf = null;
  function noise() { if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }
  function tone(type, f, t, dur, vol, out, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function drum(kind, t, vol, out) {
    if (kind === 'k') { tone('sine', 120, t, 0.15, vol * 1.4, out, 0.3); return; }
    const s = ctx.createBufferSource(); s.buffer = noise();
    const f = ctx.createBiquadFilter(); f.type = kind === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'h' ? 7000 : 1800;
    const g = ctx.createGain(); const d = kind === 'h' ? 0.04 : kind === 'g' ? 0.5 : 0.12;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.02);
  }
  // 트랙: 각 채널은 공백구분 토큰. '.'=쉼, '-'=지속, 음표 'D5', 드럼 'k','s','h','g'(징)
  const TR = {
    title: { bpm: 84, ch: [
      { w: 'square', v: .16, n: 'D5 - - E5 G5 - A5 - G5 - E5 - D5 - - - A4 - - C5 D5 - E5 - D5 - C5 - A4 - - - D5 - - E5 G5 - A5 - C6 - A5 - G5 - - - A5 - G5 E5 D5 - E5 - D5 - - - - - - -' },
      { w: 'triangle', v: .3, n: 'D3 - A3 - D3 - A3 - C3 - G3 - C3 - G3 - A2 - E3 - A2 - E3 - D3 - A3 - D3 - A3 - D3 - A3 - D3 - A3 - C3 - G3 - C3 - G3 - A2 - E3 - A2 - E3 - D3 - A3 - D3 - - -' },
      { w: 'square', v: .06, n: 'A4 - - - D5 - - - G4 - - - C5 - - - E4 - - - A4 - - - F#4 - - - A4 - - - A4 - - - D5 - - - G4 - - - C5 - - - E4 - - - G4 - - - F#4 - - - D4 - - -' },
      { d: 1, v: .25, n: 'g . . . . . . . k . . . . . . . k . . . k . . . k . . . . . . . g . . . . . . . k . . . . . . . k . . . k . . . k . k . . . . .' }] },
    map: { bpm: 100, ch: [
      { w: 'square', v: .12, n: 'A4 - C5 D5 E5 - D5 C5 A4 - G4 - A4 - - - C5 - D5 E5 G5 - E5 D5 C5 - D5 - E5 - - - E5 - G5 E5 D5 - C5 D5 E5 - D5 C5 A4 - G4 - A4 - C5 A4 G4 - E4 G4 A4 - - - - - - -' },
      { w: 'triangle', v: .28, n: 'A2 . E3 . A2 . E3 . G2 . D3 . G2 . D3 . C3 . G3 . C3 . G3 . D3 . A3 . E3 . B3 . A2 . E3 . A2 . E3 . F2 . C3 . G2 . D3 . A2 . E3 . E2 . B2 . A2 . E3 . A2 . . .' },
      { d: 1, v: .12, n: 'k . h . s . h . k . h . s . h h k . h . s . h . k . h . s . h . k . h . s . h . k . h . s . h h k . h . s . h . k . h . s . . .' }] },
    battle: { bpm: 152, ch: [
      { w: 'square', v: .13, n: 'D5 D5 . D5 F5 . G5 . A5 . G5 F5 D5 . C5 . D5 D5 . D5 F5 . G5 . C6 . A5 G5 A5 - - . A5 A5 . G5 F5 . D5 . F5 . G5 . A5 . F5 . G5 G5 . F5 D5 . C5 . D5 - - - - . . .' },
      { w: 'triangle', v: .3, n: 'D3 D3 D4 D3 D3 D3 D4 D3 A#2 A#2 A#3 A#2 C3 C3 C4 C3 D3 D3 D4 D3 D3 D3 D4 D3 F3 F3 F4 F3 A2 A2 A3 A2 D3 D3 D4 D3 A#2 A#2 A#3 A#2 C3 C3 C4 C3 A2 A2 A3 A2 D3 D3 D4 D3 C3 C3 C4 C3 D3 . D3 .' },
      { w: 'square', v: .05, n: 'A4 . A4 . A4 . A4 . F4 . F4 . G4 . G4 . A4 . A4 . A4 . A4 . C5 . C5 . E4 . E4 . A4 . A4 . F4 . F4 . G4 . G4 . E4 . E4 . A4 . A4 . G4 . G4 . A4 . . .' },
      { d: 1, v: .2, n: 'k h s h k k s h k h s h k k s s k h s h k k s h k h s h k s s s k h s h k k s h k h s h k k s s k h s h k k s h g . . .' }] },
    event: { bpm: 66, ch: [
      { w: 'square', v: .12, n: 'E5 - - - D5 - B4 - A4 - - - - - - - G4 - A4 - B4 - D5 - E5 - - - - - - - D5 - - - B4 - A4 - G4 - - - E4 - - - G4 - A4 - B4 - G4 - A4 - - - - - - -' },
      { w: 'triangle', v: .3, n: 'A2 - - - E3 - - - A2 - - - E3 - - - G2 - - - D3 - - - A2 - - - E3 - - - G2 - - - D3 - - - E2 - - - B2 - - - C3 - - - G2 - - - A2 - - - - - - -' },
      { d: 1, v: .2, n: 'g . . . . . . . . . . . . . . . . . . . . . . . g . . . . . . . . . . . . . . . . . . . . . . . g . . . . . . . . . . . . . . .' }] },
    duel: { bpm: 168, ch: [
      { w: 'square', v: .14, n: 'E5 . E5 G5 . E5 D5 . E5 . B5 . A5 G5 E5 . E5 . E5 G5 . A5 B5 . D6 . B5 . A5 - - . G5 . G5 A5 . G5 E5 . D5 . E5 . G5 A5 B5 . E5 - - - . . . . E5 - - - - - - -' },
      { w: 'triangle', v: .3, n: 'E3 E3 E4 E3 E3 E3 E4 E3 C3 C3 C4 C3 D3 D3 D4 D3 E3 E3 E4 E3 E3 E3 E4 E3 G3 G3 G4 G3 D3 D3 D4 D3 C3 C3 C4 C3 D3 D3 D4 D3 E3 E3 E4 E3 B2 B2 B3 B2 E3 E3 E4 E3 E3 E3 E4 E3 E3 . . .' },
      { d: 1, v: .22, n: 'k s k s k s k s k s k s k s s s k s k s k s k s k s k s k k s s k s k s k s k s k s k s k s s s k s k s k s k s g . . . . . . .' }] },
    win: { bpm: 120, loop: false, ch: [
      { w: 'square', v: .16, n: 'D5 . D5 . D5 . A5 - - - G5 . A5 . D6 - - - - - - - . . . .' },
      { w: 'triangle', v: .3, n: 'D3 . D3 . D3 . A3 - - - G3 . A3 . D4 - - - - - - - . . . .' },
      { d: 1, v: .2, n: 'k . k . k . s . . . s . k . g . . . . . . . . . . .' }] },
    // ---- 변주곡 (같은 장면에서 무작위로 번갈아 재생, 오리지널 작곡) ----
    map_b: { bpm: 84, ch: [
      { w: 'square', v: 0.09, n: 'D5 - - E5 G5 - E5 D5 B4 - - - A4 - B4 D5 E5 - - - D5 - B4 - A4 - G4 - - - . . G4 - A4 B4 D5 - B4 A4 G4 - E4 - G4 - A4 - B4 - - - A4 - G4 - E4 - D4 - - - . .' },
      { w: 'triangle', v: 0.22, n: 'G2 . D3 . G2 . D3 . E2 . B2 . E2 . B2 . C3 . G3 . C3 . G3 . D3 . A3 . D3 . A3 . G2 . D3 . G2 . D3 . E2 . B2 . E2 . B2 . C3 . G3 . D3 . A3 . G2 . . . . . . .' },
      { d: 1, v: .1, n: 'k . . . h . . . s . . . h . . . k . . . h . . . s . . . h . h . k . . . h . . . s . . . h . . . k . . . h . . . s . h . h . . .' }] },
    win_b: { bpm: 140, ch: [
      { w: 'square', v: 0.11, n: 'G4 B4 D5 G5 - - D5 - E5 - G5 - A5 - - - B5 - A5 G5 E5 - D5 - G5 - - - - - . .' },
      { w: 'triangle', v: 0.24, n: 'G2 . D3 . G2 . D3 . C3 . G3 . D3 . A3 . G2 . D3 . C3 . D3 . G2 . . . . . . .' },
      { d: 1, v: .14, n: 'k . h . s . h . k . h . s . h h k . h . s . h . k . s s k . . .' }] },
    lose_b: { bpm: 64, ch: [
      { w: 'square', v: 0.08, n: 'A4 - - G4 E4 - - - D4 - E4 - C4 - - - B3 - C4 - D4 - E4 - A3 - - - - - . .' },
      { w: 'triangle', v: 0.22, n: 'A2 . . . E2 . . . F2 . . . C3 . . . G2 . . . D3 . . . A2 . . . . . . .' }] },
    battle_b: { bpm: 160, ch: [
      { w: 'square', v: .12, n: 'A4 A4 C5 . E5 . D5 C5 D5 . E5 . G5 . E5 . A5 . G5 E5 D5 . C5 . D5 E5 . C5 A4 - - . C5 C5 D5 . E5 . G5 . A5 . C6 . A5 G5 E5 . D5 D5 E5 . D5 C5 A4 . G4 . A4 - - - . .' },
      { w: 'triangle', v: .3, n: 'A2 A3 A2 A3 A2 A3 A2 A3 F2 F3 F2 F3 G2 G3 G2 G3 A2 A3 A2 A3 C3 C4 C3 C4 G2 G3 G2 G3 E2 E3 E2 E3 F2 F3 F2 F3 G2 G3 G2 G3 A2 A3 A2 A3 E2 E3 E2 E3 F2 F3 G2 G3 A2 A3 A2 A3 A2 . A2 .' },
      { d: 1, v: .2, n: 'k h s h k h s s k h s h k k s h k h s h k h s s k h s h k s s s k h s h k h s s k h s h k k s h k h s h k k s s g . . .' }] },
    siege_b: { bpm: 112, ch: [
      { w: 'square', v: .12, n: 'D4 . D4 . F4 . G4 . A4 - - - G4 . F4 . D4 . C4 . D4 - - - . . . . F4 . G4 . A4 . C5 . D5 - - . C5 . A4 . G4 . A4 . G4 . F4 . D4 - - - . . . .' },
      { w: 'triangle', v: .32, n: 'D2 . D2 D3 D2 . D2 D3 A#1 . A#1 A#2 C2 . C2 C3 D2 . D2 D3 D2 . D2 D3 A1 . A1 A2 A1 . A1 A2 D2 . D2 D3 A#1 . A#1 A#2 C2 . C2 C3 A1 . A1 A2 D2 . D2 D3 D2 . . .' },
      { d: 1, v: .24, n: 'k . k . s . . k k . k . s . k k k . k . s . . k k k s . s s s s k . k . s . . k k . k . s . k k k . k . s . k . g . . . . . . .' }] },
    event_b: { bpm: 60, ch: [
      { w: 'triangle', v: .2, n: 'A4 - - - C5 - - - E5 - - - D5 - C5 - A4 - - - - - - - G4 - - - A4 - C5 - D5 - - - C5 - A4 - G4 - - - E4 - - - - - - -' },
      { w: 'triangle', v: .28, n: 'A2 - - - - - - - F2 - - - - - - - D2 - - - - - - - E2 - - - - - - - A2 - - - - - - - E2 - - - - - - -' },
      { w: 'square', v: .04, n: 'E5 . . . . . . . C5 . . . . . . . A4 . . . . . . . B4 . . . . . . . C5 . . . . . . . B4 . . . . . . .' },
      { d: 1, v: .18, n: 'g . . . . . . . . . . . . . . . . . . . . . . . g . . . . . . . . . . . . . . . . . . . . . . .' }] },
    duel_b: { bpm: 176, ch: [
      { w: 'square', v: .14, n: 'D5 D5 F5 . D5 . A5 . G5 F5 G5 . F5 . D5 . C5 C5 D5 . F5 . G5 . A5 . C6 . A5 - - . D6 . C6 A5 G5 . A5 . F5 . G5 . D5 - - . F5 G5 A5 . G5 F5 D5 . C5 . D5 - - - . .' },
      { w: 'triangle', v: .3, n: 'D3 D4 D3 D4 D3 D4 D3 D4 A#2 A#3 A#2 A#3 C3 C4 C3 C4 D3 D4 D3 D4 F3 F4 F3 F4 C3 C4 C3 C4 A2 A3 A2 A3 D3 D4 D3 D4 A#2 A#3 A#2 A#3 C3 C4 C3 C4 A2 A3 A2 A3 D3 D4 D3 D4 D3 D4 D3 D4 D3 . . .' },
      { d: 1, v: .22, n: 'k s k s k s k s k s k s k s s s k s k s k s k s k s k s k k s s k s k s k s k s k s k s k s s s k s k s k s k s g . . .' }] },
    naval_b: { bpm: 126, ch: [
      { w: 'square', v: .11, n: 'E5 . D5 . C5 . A4 . C5 . D5 . E5 - - . G5 . E5 . D5 . C5 . D5 - - - . . . . A5 . G5 . E5 . D5 . E5 . G5 . A5 - - . G5 . E5 . D5 . C5 . A4 . C5 . D5 . E5 - - - . . . .' },
      { w: 'triangle', v: .3, n: 'A2 . E3 . A2 . E3 . C3 . G3 . C3 . G3 . G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 . F2 . C3 . F2 . C3 . G2 . D3 . G2 . D3 . A2 . E3 . E2 . B2 . A2 . E3 . A2 . E3 .' },
      { d: 1, v: .16, n: 'k . h . s . h h k . h . s . h . k . h . s . h h k k h . s . s . k . h . s . h h k . h . s . h . k . h . s . h h k k s . s s g .' }] },
    autumn_b: { bpm: 90, ch: [
      { w: 'triangle', v: .2, n: 'E5 - D5 - C5 - A4 - G4 - A4 - C5 - - - D5 - E5 - G5 - E5 - D5 - C5 - D5 - - - C5 - A4 - G4 - E4 - G4 - A4 - C5 - D5 - E5 - D5 - C5 - A4 - - - - - - -' },
      { w: 'triangle', v: .26, n: 'A2 . E3 . C3 . E3 . F2 . C3 . A2 . C3 . G2 . D3 . B2 . D3 . E2 . B2 . G2 . B2 . A2 . E3 . C3 . E3 . F2 . C3 . G2 . D3 . A2 . E3 . A2 . . .' },
      { d: 1, v: .09, n: 'k . . . s . . h k . . . s . h . k . . . s . . h k . h . s . . . k . . . s . . h k . . . s . h . k . . . s . . h k . . . g . . .' }] },
    winter_b: { bpm: 66, ch: [
      { w: 'triangle', v: .2, n: 'B4 - - - D5 - - - E5 - - - G5 - - - E5 - D5 - B4 - - - A4 - - - - - - - G4 - - - A4 - - - B4 - D5 - E5 - - - D5 - B4 - A4 - - - - - - -' },
      { w: 'triangle', v: .24, n: 'E2 - - - B2 - - - C2 - - - G2 - - - A1 - - - E2 - - - B1 - - - F#2 - - - E2 - - - B2 - - - C2 - - - G2 - - - D2 - - - A2 - - - E2 - - - - - - -' },
      { w: 'square', v: .03, n: 'E6 . . . . . . . . . . . . . . . B5 . . . . . . . . . . . . . . . G5 . . . . . . . . . . . . . . . A5 . . . . . . . . . . . . . . .' }] },
    // ---- 계절별 지도 테마 (오리지널 작곡) ----
    nanman: { bpm: 132, ch: [
      { w: 'square', v: 0.12, n: 'A4 - C5 A4 D5 - C5 A4 E5 - D5 C5 A4 - G4 - A4 - C5 D5 E5 - G5 E5 D5 - C5 - A4 - - - E5 - G5 E5 D5 - E5 D5 C5 - A4 C5 D5 - A4 - G4 - A4 C5 D5 E5 D5 C5 A4 G4 A4 - - - . .' },
      { w: 'triangle', v: 0.3, n: 'A2 . A2 E3 A2 . G2 . A2 . A2 E3 C3 . G2 . A2 . A2 E3 A2 . G2 . F2 . F2 C3 G2 . E2 . A2 . A2 E3 A2 . G2 . A2 . A2 E3 C3 . G2 . F2 . G2 . A2 . E2 . A2 . . . . . . .' },
      { d: 1, v: .14, n: 'k . k s k k s . k . k s k s s s k . k s k k s . k s k s k k s s k . k s k k s . k . k s k s s s k k s . k s k s k . s . g . . .' }] },
    nanman_b: { bpm: 140, ch: [
      { w: 'square', v: 0.08, n: 'A4 - C5 A4 G4 - E4 - G4 A4 - - C5 - D5 - E5 - D5 C5 A4 - G4 - A4 - - - . . E4 G4 A4 - C5 - A4 G4 E4 - D4 - E4 G4 - - A4 - G4 E4 D4 - C4 - D4 - E4 - A3 - - - . .' },
      { w: 'triangle', v: 0.22, n: 'A2 . A2 E3 A2 . A2 E3 G2 . G2 D3 G2 . G2 D3 F2 . F2 C3 F2 . F2 C3 E2 . E2 B2 E2 . E2 B2 A2 . A2 E3 A2 . A2 E3 G2 . G2 D3 G2 . G2 D3 F2 . F2 C3 E2 . E2 B2 A2 . . . . . . .' },
      { d: 1, v: .13, n: 'k . k h s . k h k . k h s h k . k . k h s . k h k . k h s . s s k . k h s . k h k . k h s h k . k . k h s . k h k k s s k . . .' }] },
    ending_b: { bpm: 72, ch: [
      { w: 'triangle', v: 0.14, n: 'E5 - - D5 C5 - D5 - E5 - G5 - E5 - - - D5 - - C5 A4 - C5 - D5 - E5 - D5 - - - C5 - - A4 G4 - A4 - C5 - D5 - E5 - G5 - A5 - - G5 E5 - D5 - C5 - - - - - . .' },
      { w: 'square', v: 0.05, n: 'C4 . G4 . E4 . G4 . A3 . E4 . C4 . E4 . F3 . C4 . A3 . C4 . G3 . D4 . B3 . D4 . C4 . G4 . E4 . G4 . A3 . E4 . C4 . E4 . F3 . C4 . G3 . D4 . C4 . . . . . . .' },
      { d: 1, v: .05, n: 'k . . . . . . . h . . . . . . . k . . . . . . . h . . . . . . . k . . . . . . . h . . . . . . . k . . . . . . . h . . . . . . .' }] },
    spring_b: { bpm: 100, ch: [
      { w: 'square', v: 0.1, n: 'E5 - D5 C5 A4 - C5 - D5 - E5 G5 E5 - D5 - C5 - A4 - G4 - A4 - C5 - - - D5 - E5 - G5 - A5 - G5 E5 D5 - E5 - G5 - E5 D5 C5 - A4 - C5 - D5 E5 D5 - C5 - A4 - - - . .' },
      { w: 'triangle', v: 0.24, n: 'A2 . E3 . C3 . E3 . F2 . C3 . A2 . C3 . C3 . G3 . E3 . G3 . G2 . D3 . B2 . D3 . A2 . E3 . C3 . E3 . F2 . C3 . A2 . C3 . G2 . D3 . A2 . E3 . A2 . . . . . . .' },
      { d: 1, v: .14, n: 'k . . h s . h . k . h . s . h . k . . h s . h . k . h h s . h . k . . h s . h . k . h . s . h . k . . h s . h . k . h h s . . .' }] },
    summer_b: { bpm: 118, ch: [
      { w: 'square', v: 0.1, n: 'C5 D5 E5 - G5 - E5 D5 C5 - D5 - E5 - - - G5 A5 G5 - E5 - D5 C5 D5 - E5 - D5 - - - C5 D5 E5 - G5 - A5 G5 E5 - D5 - C5 - A4 - C5 - D5 E5 G5 - E5 D5 C5 - - - . . . .' },
      { w: 'triangle', v: 0.26, n: 'C3 C3 G3 . C3 C3 G3 . A2 A2 E3 . A2 A2 E3 . F2 F2 C3 . G2 G2 D3 . C3 C3 G3 . C3 . G2 . C3 C3 G3 . C3 C3 G3 . A2 A2 E3 . A2 A2 E3 . F2 F2 C3 . G2 G2 D3 . C3 . G2 . C3 . . .' },
      { d: 1, v: .14, n: 'k . h h s . h . k k h . s . h h k . h h s . h . k k h . s s h . k . h h s . h . k k h . s . h h k . h h s . h . k k h . s . . .' }] },
    council_b: { bpm: 76, ch: [
      { w: 'triangle', v: 0.18, n: 'D5 - - E5 F5 - E5 D5 C5 - - - A4 - C5 - D5 - - - - - . . F5 - G5 - A5 - G5 F5 E5 - D5 - C5 - D5 - E5 - - - . . D5 - C5 A4 G4 - A4 - D5 - - - - - . . . .' },
      { w: 'square', v: 0.05, n: 'D3 . . . A3 . . . F3 . . . C3 . . . D3 . . . A3 . . . A2 . . . E3 . . . F3 . . . C4 . . . A3 . . . E3 . . . D3 . . . A3 . . . A2 . . . D3 . . .' },
      { d: 1, v: .14, n: 'k . . . . . h . k . . . s . . . k . . . . . h . k . . . s . h . k . . . . . h . k . . . s . . . k . . . . . h . k . . . s . . .' }] },
    title_b: { bpm: 80, ch: [
      { w: 'square', v: 0.11, n: 'A4 - - - E5 - - D5 C5 - D5 - E5 - - - G5 - E5 - D5 - C5 - D5 - - - - - . . A4 - C5 - D5 - E5 - G5 - A5 - G5 - E5 - D5 - C5 - A4 - G4 - A4 - - - - - - -' },
      { w: 'triangle', v: 0.28, n: 'A2 - - - A2 - - - F2 - - - F2 - - - C3 - - - C3 - - - G2 - - - G2 - - - A2 - - - A2 - - - F2 - - - F2 - - - C3 - - - G2 - - - A2 - - - A2 - - -' },
      { d: 1, v: .14, n: 'g . . . k . . . s . . . k . . . g . . . k . . . s . . . k . s . g . . . k . . . s . . . k . . . g . . . k . . . s . . . k . . .' }] },
    spring: { bpm: 96, ch: [
      { w: 'square', v: .11, n: 'G4 - A4 - C5 - D5 E5 D5 - C5 - A4 - - - C5 - D5 - E5 - G5 A5 G5 - E5 - D5 - - - E5 - D5 C5 A4 - C5 - D5 - E5 - G5 - E5 - D5 - C5 - A4 - G4 - A4 - C5 - D5 - C5 - - - - - - -' },
      { w: 'triangle', v: .26, n: 'C3 . G3 . E3 . G3 . A2 . E3 . C3 . E3 . F2 . C3 . A2 . C3 . G2 . D3 . B2 . D3 . C3 . G3 . E3 . G3 . A2 . E3 . C3 . E3 . F2 . C3 . G2 . D3 . C3 . G3 . C3 . . .' },
      { w: 'square', v: .04, n: 'E5 . . . E5 . . . C5 . . . C5 . . . A4 . . . A4 . . . B4 . . . B4 . . . E5 . . . E5 . . . C5 . . . C5 . . . A4 . . . B4 . . . C5 . . . . . . .' },
      { d: 1, v: .1, n: 'k . . h s . h . k . . h s . h . k . . h s . h . k . h h s . h . k . . h s . h . k . . h s . h . k . . h s . h . k . h h s . . .' }] },
    summer: { bpm: 112, ch: [
      { w: 'square', v: .12, n: 'D5 . F5 . G5 A5 . G5 F5 . D5 . C5 . D5 - F5 . G5 . A5 C6 . A5 G5 . F5 . G5 - - - A5 . G5 . F5 D5 . F5 G5 . A5 . G5 . F5 . D5 . C5 . A4 . C5 D5 . F5 D5 - - - - . . .' },
      { w: 'triangle', v: .28, n: 'D3 D3 A3 D3 D3 D3 A3 D3 A#2 A#2 F3 A#2 C3 C3 G3 C3 D3 D3 A3 D3 F3 F3 C4 F3 C3 C3 G3 C3 C3 C3 G3 C3 D3 D3 A3 D3 A#2 A#2 F3 A#2 F2 F2 C3 F2 C3 C3 G3 C3 D3 D3 A3 D3 C3 C3 G3 C3 D3 . D3 .' },
      { d: 1, v: .13, n: 'k h s h k h s h k h s h k k s h k h s h k h s h k h s h k s s h k h s h k h s h k h s h k k s h k h s h k h s h k . s .' }] },
    autumn: { bpm: 84, ch: [
      { w: 'square', v: .11, n: 'A4 - - C5 E5 - D5 - C5 - A4 - G4 - - - A4 - C5 - D5 - E5 - G5 - - - E5 - - - D5 - E5 - D5 C5 A4 - C5 - - - D5 - C5 - A4 - G4 - E4 - G4 - A4 - - - - - - -' },
      { w: 'triangle', v: .28, n: 'A2 - E3 - A2 - E3 - F2 - C3 - G2 - D3 - A2 - E3 - C3 - G3 - E2 - B2 - E2 - B2 - F2 - C3 - F2 - C3 - D2 - A2 - E2 - B2 - A2 - E3 - G2 - D3 - A2 - E3 - A2 - - -' },
      { w: 'triangle', v: .08, n: 'E5 . . . . . . . C5 . . . . . . . E5 . . . . . . . B4 . . . . . . . A4 . . . . . . . A4 . . . . . . . C5 . . . . . . . A4 . . . . . . .' },
      { d: 1, v: .1, n: 'k . . . s . . . k . . . s . . h k . . . s . . . k . . . s . h h k . . . s . . . k . . . s . . h k . . . s . . . k . . . g . . .' }] },
    winter: { bpm: 72, ch: [
      { w: 'triangle', v: .2, n: 'E5 - - - D5 - - - B4 - - - A4 - - - B4 - - - D5 - E5 - D5 - - - - - - - G5 - - - E5 - - - D5 - - - B4 - - - A4 - B4 - D5 - B4 - A4 - - - - - - -' },
      { w: 'triangle', v: .26, n: 'E2 - B2 - E3 - B2 - C2 - G2 - C3 - G2 - D2 - A2 - D3 - A2 - E2 - B2 - E3 - B2 - C2 - G2 - C3 - G2 - D2 - A2 - D3 - A2 - A1 - E2 - A2 - E2 - E2 - B2 - E3 - - -' },
      { w: 'square', v: .035, n: 'B5 . . . . . . . . . . . G5 . . . . . . . . . . . A5 . . . . . . . . . . . E5 . . . . . . . . . . . B5 . . . . . . . E6 . . . . . . .' },
      { d: 1, v: .08, n: 'g . . . . . . . . . . . . . . . h . . . . . . . . . . . . . . . g . . . . . . . . . . . . . . . h . . . . . . . . . . . . . . .' }] },
    naval: { bpm: 138, ch: [
      { w: 'square', v: .12, n: 'A4 . C5 . E5 . A5 G5 E5 . D5 . E5 - - . G4 . A4 . C5 . E5 D5 C5 . A4 . C5 - - . A4 . C5 . E5 . A5 . C6 . A5 . G5 . E5 . D5 . E5 . G5 . E5 . D5 . C5 . A4 - - - . . . .' },
      { w: 'triangle', v: .3, n: 'A2 . E3 . A3 . E3 . F2 . C3 . F3 . C3 . G2 . D3 . G3 . D3 . A2 . E3 . A3 . E3 . A2 . E3 . A3 . E3 . F2 . C3 . F3 . C3 . G2 . D3 . G3 . D3 . E2 . B2 . E3 . B2 .' },
      { d: 1, v: .18, n: 'k . h k s . h . k . h k s . h h k . h k s . h . k k h . s s h . k . h k s . h . k . h k s . h h k . h k s . h . k k s . s s g .' }] },
    siege: { bpm: 126, ch: [
      { w: 'square', v: .12, n: 'E4 . E4 . G4 . E4 . A4 - - . G4 . E4 . D4 . D4 . E4 . G4 . E4 - - - . . . . E4 . E4 . G4 . A4 . B4 - - . A4 . G4 . E4 . G4 . A4 . G4 . E4 . D4 . E4 - - - . . . .' },
      { w: 'triangle', v: .32, n: 'E2 . E2 E3 E2 . E2 E3 C2 . C2 C3 D2 . D2 D3 E2 . E2 E3 E2 . E2 E3 B1 . B1 B2 B1 . B1 B2 E2 . E2 E3 E2 . E2 E3 C2 . C2 C3 D2 . D2 D3 C2 . C2 C3 D2 . D2 D3 E2 . E2 E3 E2 . . .' },
      { d: 1, v: .24, n: 'k . . k s . k . k . . k s . k k k . . k s . k . k . k k s s s s k . . k s . k . k . . k s . k k k . . k s . k . g . . . . . . .' }] },
    council: { bpm: 80, ch: [
      { w: 'triangle', v: .18, n: 'D5 - E5 - G5 - E5 - D5 - B4 - A4 - - - B4 - D5 - E5 - D5 - B4 - - - - - A4 - B4 - D5 - B4 - A4 - G4 - E4 - - - G4 - A4 - B4 - A4 - G4 - - - - - - -' },
      { w: 'triangle', v: .26, n: 'G2 - D3 - G2 - D3 - E2 - B2 - E2 - B2 - C3 - G3 - C3 - G3 - D3 - A3 - D3 - A3 - G2 - D3 - G2 - D3 - E2 - B2 - E2 - B2 - C3 - G3 - D3 - A3 - G2 - D3 - G2 - - -' },
      { d: 1, v: .08, n: 'k . . . h . . . k . . . h . . . k . . . h . . . k . . . h . h . k . . . h . . . k . . . h . . . k . . . h . . . k . . . . . . .' }] },
    ending: { bpm: 76, ch: [
      { w: 'square', v: .12, n: 'D5 - - - E5 - F#5 - A5 - - - B5 - A5 - F#5 - - - E5 - D5 - E5 - - - - - - - F#5 - - - A5 - B5 - D6 - - - B5 - A5 - F#5 - E5 - D5 - E5 - F#5 - D5 - - - - - - - - -' },
      { w: 'triangle', v: .3, n: 'D3 - A3 - D4 - A3 - B2 - F#3 - B3 - F#3 - G2 - D3 - G3 - D3 - A2 - E3 - A3 - E3 - D3 - A3 - D4 - A3 - B2 - F#3 - B3 - F#3 - G2 - D3 - A2 - E3 - D3 - A3 - D4 - - - - -' },
      { w: 'square', v: .05, n: 'F#4 - - - F#4 - - - D4 - - - D4 - - - B3 - - - B3 - - - C#4 - - - C#4 - - - F#4 - - - F#4 - - - D4 - - - D4 - - - B3 - - - C#4 - - - D4 - - - - - - - - -' },
      { d: 1, v: .14, n: 'g . . . . . . . k . . . s . . . k . . . . . . . k . . . s . . . g . . . . . . . k . . . s . . . k . . . . . . . k . . . g . . . . .' }] },
    mourn: { bpm: 56, loop: false, resume: true, ch: [
      { w: 'triangle', v: .2, n: 'A4 - - - C5 - - - B4 - - - G4 - - - A4 - - - E4 - - - - - - - . . . .' },
      { w: 'triangle', v: .3, n: 'A2 - - - - - - - F2 - - - - - - - E2 - - - - - - - A1 - - - . . . .' },
      { w: 'square', v: .035, n: 'E4 . . . . . . . D4 . . . . . . . C4 . . . . . . . B3 . . . . . . .' },
      { d: 1, v: .2, n: 'g . . . . . . . . . . . . . . . . . . . . . . . g . . . . . . .' }] },
    enthrone: { bpm: 96, loop: false, resume: true, ch: [
      { w: 'square', v: .13, n: 'D5 - F#5 - A5 - - - A5 - G5 - F#5 - E5 - D5 - - - F#5 - A5 - D6 - - - - - - -' },
      { w: 'triangle', v: .3, n: 'D3 - A3 - D3 - A3 - G2 - D3 - G2 - D3 - A2 - E3 - A2 - E3 - D3 - A3 - D4 - - -' },
      { w: 'square', v: .05, n: 'F#4 - - - F#4 - - - D4 - - - D4 - - - E4 - - - E4 - - - F#4 - - - A4 - - -' },
      { d: 1, v: .2, n: 'k . . . k . . . k . . . k . k . k . . . k . . . k . k k g . . .' }] },
    gameover: { bpm: 60, loop: false, ch: [
      { w: 'triangle', v: .22, n: 'E5 - - - D5 - - - C5 - - - B4 - - - A4 - - - - - - - E4 - - - - - - - - - - - . . . .' },
      { w: 'triangle', v: .3, n: 'A2 - - - - - - - F2 - - - - - - - D2 - - - - - - - E2 - - - - - - - A1 - - - . . . .' },
      { d: 1, v: .2, n: 'g . . . . . . . . . . . . . . . g . . . . . . . . . . . . . . . g . . . . . . .' }] },
    lose: { bpm: 70, loop: false, ch: [
      { w: 'square', v: .14, n: 'A4 - G4 - E4 - D4 - C4 - - - A3 - - - - - - - . . . .' },
      { w: 'triangle', v: .3, n: 'A2 - - - G2 - - - F2 - - - E2 - - - - - - - . . . .' },
      { d: 1, v: .2, n: 'g . . . . . . . g . . . . . . . . . . . . . . .' }] },
  };
  function play(name) {
    init(); if (!ctx) return;
    if (curName === name || curName === name + '_b') return;
    if (TR[name + '_b'] && Math.random() < .5) name = name + '_b';
    const back = TR[name] && TR[name].resume && curName && curName !== name ? curName : null; // 58차: 짧은 연출곡은 끝나면 이전 곡으로 돌아간다
    stop(); curName = name; const tr = TR[name]; if (!tr) return;
    const step = 60 / tr.bpm / 2; const chs = tr.ch.map(c => ({ ...c, toks: c.n.split(/\s+/) }));
    const len = Math.max(...chs.map(c => c.toks.length));
    let pos = 0, next = ctx.currentTime + 0.1;
    const token = {}; cur = token;
    function sched() {
      if (cur !== token) return;
      while (next < ctx.currentTime + 0.25) {
        for (const c of chs) {
          const t = c.toks[pos % c.toks.length];
          if (!t || t === '.' || t === '-') continue;
          if (c.d) drum(t, next, c.v, bgmGain);
          else { let L = 1; while (c.toks[(pos + L) % c.toks.length] === '-' && L < 16) L++; tone(c.w, freq(t), next, step * L * 0.95, c.v, bgmGain); }
        }
        pos++; next += step;
        if (pos >= len) { if (tr.loop === false) { curName = null; cur = null; if (back) setTimeout(() => { if (!curName) play(back); }, 400); return; } pos = 0; }
      }
      timer = setTimeout(sched, 60);
    }
    sched();
  }
  function stop() { cur = null; curName = null; clearTimeout(timer); }
  function sfx(kind) {
    init(); if (!ctx) return; const t = ctx.currentTime + 0.01, o = sfxGain;
    switch (kind) {
      case 'tap': tone('square', 880, t, 0.05, .25, o); break;
      case 'ok': tone('square', 660, t, 0.06, .25, o); tone('square', 990, t + 0.06, 0.08, .25, o); break;
      case 'cancel': tone('square', 440, t, 0.06, .25, o); tone('square', 330, t + 0.06, 0.08, .25, o); break;
      case 'err': tone('sawtooth', 150, t, 0.2, .25, o); break;
      case 'coin': tone('square', 1320, t, 0.05, .2, o); tone('square', 1760, t + 0.05, 0.12, .2, o); break;
      case 'hit': drum('s', t, .6, o); tone('square', 200, t, 0.1, .2, o, 0.4); break;
      case 'arrow': tone('triangle', 1500, t, 0.15, .2, o, 0.3); drum('h', t + 0.12, .4, o); break;
      case 'tacRock': for (let i = 0; i < 4; i++) drum('k', t + i * 0.09, .6 - i * .1, o); tone('sawtooth', 70, t, 0.5, .22, o, 0.5); drum('h', t + .38, .4, o); drum('s', t + .45, .3, o); break;
      case 'tacRaid': tone('sawtooth', 1300, t, 0.12, .22, o, 0.25); drum('h', t + 0.1, .5, o); tone('square', 200, t + 0.12, 0.12, .25, o, 0.5); break;
      case 'tacDrum': for (let i = 0; i < 4; i++) drum('k', t + i * 0.1, .55, o); ['G4', 'D5', 'G5'].forEach((n, i) => tone('triangle', freq(n), t + 0.4 + i * 0.08, 0.16, .2, o)); break;
      case 'tacConfuse': ['C5', 'F#5', 'C5', 'G5', 'D5', 'G#5'].forEach((n, i) => tone('square', freq(n), t + i * 0.055, 0.07, .16, o)); tone('triangle', freq('C4'), t, 0.35, .14, o, 1.6); break;
      case 'tacVolley': for (let i = 0; i < 3; i++) { tone('triangle', 1600 - i * 120, t + i * 0.07, 0.1, .2, o, 0.3); drum('h', t + 0.05 + i * 0.07, .35, o); } drum('k', t + 0.3, .4, o); break;
      case 'comboVolley': for (let i = 0; i < 5; i++) { tone('triangle', 1900 - i * 90, t + i * 0.05, 0.08, .2, o, 0.3); drum('h', t + i * 0.05, .3, o); } tone('square', 2600, t + 0.3, 0.1, .15, o, 0.5); drum('s', t + 0.3, .4, o); break;
      case 'comboChant': for (let i = 0; i < 3; i++) drum('k', t + i * 0.13, .6, o); ['D4', 'A4', 'D5', 'F#5'].forEach((n, i) => tone('square', freq(n), t + 0.42 + i * 0.07, 0.22, .14, o)); break;
      case 'comboChain': for (let i = 0; i < 6; i++) tone('sawtooth', 300 + i * 220, t + i * 0.04, 0.06, .16, o, 1.5); tone('square', 90, t + 0.26, 0.2, .2, o, 0.6); drum('s', t + 0.27, .5, o); break;
      case 'fire': for (let i = 0; i < 6; i++) drum('s', t + i * 0.05, .25, o); tone('sawtooth', 90, t, 0.4, .15, o, 2); break;
      case 'clash': tone('square', 1800, t, 0.06, .25, o, 0.5); drum('h', t, .6, o); tone('square', 2400, t + 0.07, 0.08, .2, o, 0.5); break;
      case 'march': for (let i = 0; i < 4; i++) drum('k', t + i * 0.12, .5, o); break;
      case 'fanfare': ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => tone('square', freq(n), t + i * 0.1, 0.18, .22, o)); break;
      case 'mktUp': ['G5', 'B5', 'D6', 'G6'].forEach((n, i) => tone('square', freq(n), t + i * 0.07, 0.1, .2, o)); tone('triangle', freq('G4'), t, 0.3, .18, o); break; // 시세 폭등: 경쾌하게 오르는 음
      case 'mktDown': ['D6', 'A5', 'F5', 'D5'].forEach((n, i) => tone('square', freq(n), t + i * 0.09, 0.12, .2, o)); tone('sawtooth', 110, t + 0.2, 0.25, .12, o, 0.6); break; // 시세 폭락: 내려가는 음
      case 'gong': drum('g', t, .7, o); tone('sine', 110, t, 1.2, .3, o, 0.9); break;
    }
  }
  return { init, play, stop, sfx, setVol, get cur() { return curName; } };
})();
