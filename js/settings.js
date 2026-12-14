'use strict';
// ============================================================ 설정 (기기별 저장, 세이브와 별개)
const SET_KEY = 'factory2_settings';
const KEY_ACTIONS = ['up', 'down', 'left', 'right', 'rotate', 'pick', 'pickup', 'panel', 'map', 'stats', 'ach', 'deco'];
const DEFAULT_SET = {
  master:.8, sfx:.8, bgm:.45, lang:'ko', autosave:30, fullscreen:false,
  keys:{ up:'w', down:'s', left:'a', right:'d', rotate:'r', pick:'q', pickup:'f', panel:'e', map:'m', stats:'t', ach:'y', deco:'b' },
};
const SET = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SET_KEY) || '{}') || {}; } catch (e) {}
  return { ...DEFAULT_SET, ...s, keys:{ ...DEFAULT_SET.keys, ...(s.keys || {}) } };
})();
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) {} }
const KB = a => SET.keys[a];
const keyLabel = k => k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k.replace(/^arrow/, '').replace(/^./, c => c.toUpperCase());

// ============================================================ 일시정지 메뉴 / 설정 창
let pauseOpen = false, rebinding = null;
function showPause() {
  pauseOpen = true;
  showModal(tr`<h2><img src="${icon('hub')}">일시정지</h2>
    <div class="pmenu">
      <span class="btn pri" data-a="closemodal">계속하기</span>
      <span class="btn" data-a="settings">설정</span>
      <span class="btn" data-a="help">도움말</span>
      <span class="btn" data-a="save">저장하기</span>
      <span class="btn" data-a="expGame">파일로 백업</span>
      <span class="btn" data-a="totitle">타이틀로</span>
      ${window.native ? tr`<span class="btn red" data-a="quitGame">게임 종료</span>` : ''}
    </div>`, null);
}
function showSettings() {
  pauseOpen = true;
  const vol = (k, nm) => `<div class="row"><span style="width:80px">${nm}</span><input type="range" min="0" max="100" value="${Math.round(SET[k] * 100)}" data-set="${k}" style="flex:1"><span class="muted" id="v_${k}" style="width:36px;text-align:right">${Math.round(SET[k] * 100)}%</span></div>`;
  const opt = (k, v, nm) => `<span class="btn sm ${SET[k] === v ? 'pri' : ''}" data-a="setOpt" data-k="${k}" data-n="${v}">${nm}</span>`;
  const keyNames = { up:tr`위로`, down:tr`아래로`, left:tr`왼쪽`, right:tr`오른쪽`, rotate:tr`회전`, pick:tr`건물 집기/내려놓기`, pickup:tr`벨트 물건 줍기`,
    panel:tr`패널 열기/닫기`, map:tr`지도`, stats:tr`통계`, ach:tr`업적`, deco:tr`꾸미기` };
  let h = tr`<h2><img src="${icon('gear')}">설정</h2>
    <div class="sec" style="margin-top:0">소리</div>${vol('master', tr`전체 음량`)}${vol('sfx', tr`효과음`)}${vol('bgm', tr`배경음악`)}
    <div class="sec">화면</div><div class="row"><span style="width:80px">전체화면</span>${opt('fullscreen', true, tr`켜기`)}${opt('fullscreen', false, tr`끄기`)}</div>
    <div class="sec">언어 (바꾸면 저장 후 다시 시작해요)</div><div class="row">${opt('lang', 'ko', tr`한국어`)}${opt('lang', 'en', 'English')}</div>
    <div class="sec">자동 저장</div><div class="row">${opt('autosave', 30, tr`30초`)}${opt('autosave', 60, tr`1분`)}${opt('autosave', 180, tr`3분`)}${opt('autosave', 0, tr`끄기`)}</div>
    <div class="sec">단축키 (바꾸기를 누르고 원하는 키를 누르세요)</div><div class="keys">`;
  for (const a of KEY_ACTIONS) h += `<div class="row" style="margin:2px 0"><span style="flex:1">${keyNames[a]}</span>
    <kbd style="min-width:44px;text-align:center">${rebinding === a ? '...' : keyLabel(KB(a))}</kbd><span class="btn sm" data-a="rebind" data-k="${a}">${rebinding === a ? tr`키를 누르세요` : tr`바꾸기`}</span></div>`;
  h += tr`</div><div class="row"><span class="btn sm" data-a="resetKeys">단축키 초기화</span><span class="muted" style="font-size:11px">방향키·Ctrl+Z·ESC는 항상 써요</span></div>
    <div class="row" style="justify-content:flex-end"><span class="btn" data-a="backPause">뒤로</span></div>`;
  showModal(h, null);
}
function applyFullscreen() {
  if (window.native) { window.native.setFullscreen(!!SET.fullscreen); return; }
  try {
    if (SET.fullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen();
    if (!SET.fullscreen && document.fullscreenElement) document.exitFullscreen();
  } catch (e) {}
}
// 슬라이더 (실시간 반영)
document.addEventListener('input', ev => {
  const k = ev.target.dataset && ev.target.dataset.set;
  if (!k) return;
  SET[k] = (+ev.target.value) / 100;
  const v = document.getElementById('v_' + k); if (v) v.textContent = ev.target.value + '%';
  if (typeof applyVolumes === 'function') applyVolumes();
  saveSettings();
});
// 키 다시 정하기: 다른 키 처리보다 먼저 가로챈다
addEventListener('keydown', ev => {
  if (!rebinding) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  const k = ev.key.toLowerCase();
  if (k !== 'escape') {
    for (const a of KEY_ACTIONS) if (a !== rebinding && SET.keys[a] === k) SET.keys[a] = SET.keys[rebinding]; // 겹치면 서로 바꿈
    SET.keys[rebinding] = k; saveSettings();
  }
  rebinding = null; showSettings();
}, true);
