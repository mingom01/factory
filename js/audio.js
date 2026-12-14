'use strict';
// ============================================================ 소리 (Web Audio로 직접 합성: 효과음 + 칩튠 배경음악)
let AC = null, masterG, sfxG, bgmG, noiseBuf = null;
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  masterG = AC.createGain(); sfxG = AC.createGain(); bgmG = AC.createGain();
  sfxG.connect(masterG); bgmG.connect(masterG); masterG.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  startBgm();
}
// 브라우저는 사용자가 한 번 클릭/키를 눌러야 소리를 낼 수 있다
addEventListener('pointerdown', audioInit);
addEventListener('keydown', audioInit);
function applyVolumes() {
  if (!AC) return;
  masterG.gain.value = SET.master;
  sfxG.gain.value = SET.sfx;
  bgmG.gain.value = SET.bgm * .55;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// 음 하나: freq(Hz), 길이, 파형, 음량, 끝 음높이(slide), 시작 시각(절대), 출력
function tone(freq, dur, type = 'square', vol = .15, slideTo = 0, at = 0, dest = sfxG) {
  if (!AC) return;
  const t = at || AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006);
  g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol = .15, freq = 2000, at = 0, dest = sfxG, q = .8) {
  if (!AC) return;
  const t = at || AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
}
const arp = (notes, step, type = 'square', vol = .1, len = .09) => notes.forEach((m, i) => tone(mtof(m), len, type, vol, 0, AC.currentTime + i * step));
const SFX = {
  hit:     () => { noise(.06, .22, 1400 + Math.random() * 600); tone(150, .05, 'square', .07, 70); },
  pick:    () => tone(mtof(84), .07, 'square', .08, mtof(91)),
  place:   () => { tone(180, .08, 'square', .14, 90); noise(.05, .12, 500); },
  remove:  () => { tone(420, .1, 'square', .1, 160); noise(.06, .08, 900); },
  craft:   () => arp([76, 83], .05, 'square', .07, .07),
  coin:    () => arp([88, 93], .05, 'square', .08, .12),
  research:() => arp([72, 76, 79, 84, 88], .07, 'square', .08, .14),
  ach:     () => { arp([67, 72, 76, 79], .08, 'square', .09, .12); setTimeout(() => AC && arp([84, 88, 91], .1, 'triangle', .12, .3), 330); },
  land:    () => arp([60, 64, 67, 72], .06, 'triangle', .14, .15),
  upgrade: () => arp([72, 79, 84], .06, 'square', .08, .12),
  deal:    () => arp([91, 88, 91, 96], .06, 'triangle', .1, .12),
  error:   () => tone(120, .16, 'sawtooth', .07, 90),
  click:   () => tone(1400, .025, 'square', .035),
  launch:  () => {
    noise(2.6, .32, 180, 0, sfxG, .6); noise(1.4, .18, 900, 0, sfxG, .5);
    tone(70, 2.4, 'sawtooth', .07, 420);
    setTimeout(() => AC && arp([72, 76, 79, 84, 88, 91], .09, 'square', .07, .16), 900);
  },
  deplete: () => { noise(.25, .18, 400, 0, sfxG, .5); tone(200, .2, 'triangle', .08, 60); },
};
const lastSfx = {};
function sfx(name) {
  if (!AC || AC.state !== 'running' || !SFX[name]) return;
  const now = AC.currentTime;
  if (lastSfx[name] && now - lastSfx[name] < .045) return;   // 같은 소리가 한꺼번에 겹치지 않게
  lastSfx[name] = now;
  SFX[name]();
}

// ------------------------------------------------------------ 배경음악: 잔잔한 공장 칩튠 (화음 진행 + 아르페지오 + 베이스 + 가끔 멜로디·드럼)
const BPM = 96, STEP = 60 / BPM / 4;
const PROGS = [[57, 53, 48, 55], [48, 55, 57, 53], [53, 55, 52, 57], [50, 55, 48, 57]];   // Am F C G / C G Am F / F G Em Am / Dm G C Am
const MINOR = new Set([57, 52, 50]);
let bgmStep = 0, bgmNext = 0, bgmTimer = null;
function startBgm() {
  if (bgmTimer) return;
  bgmNext = AC.currentTime + .2;
  bgmTimer = setInterval(() => {
    if (!AC || AC.state !== 'running') return;
    if (bgmNext < AC.currentTime) bgmNext = AC.currentTime + .05;   // 탭이 쉬었다 돌아오면 다시 맞춤
    while (bgmNext < AC.currentTime + .3) { bgmPlay(bgmStep, bgmNext); bgmStep++; bgmNext += STEP; }
  }, 90);
}
function bgmPlay(s, t) {
  if (SET.bgm <= 0) return;
  const bar = Math.floor(s / 16), b = s % 16, sec = Math.floor(bar / 8) % 4;
  const prog = PROGS[Math.floor(bar / 16) % PROGS.length], root = prog[bar % 4];
  const ch = [0, MINOR.has(root) ? 3 : 4, 7];
  // 베이스 (모든 구간)
  if (b % 4 === 0) tone(mtof(root - 12), STEP * 3.2, 'triangle', .26, 0, t, bgmG);
  // 아르페지오 (쉬는 구간 제외)
  if (sec !== 3) {
    const up = [0, 1, 2, 1][Math.floor(b / 4) % 4];
    tone(mtof(root + 12 + ch[(b + up) % 3] + (b % 8 >= 6 ? 12 : 0)), STEP * .9, 'square', .035, 0, t, bgmG);
  }
  // 멜로디 (2·3번째 구간): 화음 음 위주로, 마디마다 정해진 무늬
  if ((sec === 1 || sec === 2) && b % 2 === 0) {
    const r = hash(bar, b, 77);
    if (r < .42) {
      const scale = [0, 2, ch[1], 7, 9, 12];
      tone(mtof(root + 24 + scale[Math.floor(hash(bar, b, 78) * scale.length)]), STEP * (r < .15 ? 3.5 : 1.7), 'triangle', .07, 0, t, bgmG);
    }
  }
  // 드럼 (3·4번째 구간)
  if (sec >= 2) {
    if (b === 0 || b === 8 || (b === 10 && bar % 2)) tone(130, .12, 'sine', .32, 42, t, bgmG);
    if (b % 4 === 2) noise(.03, .07, 7000, t, bgmG, 1.2);
    if (b === 12 && sec === 2) noise(.09, .1, 1800, t, bgmG, .7);
  }
}
