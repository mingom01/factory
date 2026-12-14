'use strict';
// cloud.js(모듈)는 이 파일보다 늦게 실행되므로 기본값을 먼저 둔다
if (!window.FB) window.FB = { ready:false, configured:!!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey), user:null, error:null };
// ============================================================ 저장소 (게스트 = 이 컴퓨터, 구글 = Firestore)
const LS_IDX = 'factory2_slots', LS_SLOT = 'factory2_slot_', LS_MODE = 'factory2_mode';
const LocalStore = {
  label:tr`게스트 (이 컴퓨터에 저장)`,
  idx() { try { return JSON.parse(localStorage.getItem(LS_IDX) || '[]'); } catch (e) { return []; } },
  async list() { return this.idx(); },
  async load(id) { return JSON.parse(localStorage.getItem(LS_SLOT + id)); },
  async save(id, json, meta) {
    localStorage.setItem(LS_SLOT + id, json);
    const l = this.idx().filter(m => m.id !== id); l.push({ ...meta, id });
    localStorage.setItem(LS_IDX, JSON.stringify(l));
  },
  async remove(id) {
    localStorage.removeItem(LS_SLOT + id);
    localStorage.setItem(LS_IDX, JSON.stringify(this.idx().filter(m => m.id !== id)));
  },
};
// 데스크톱 앱: 사용자 폴더에 파일로 저장 (Electron preload 의 window.native)
const FileStore = {
  label:tr`이 컴퓨터 (세이브 파일)`,
  list: () => window.native.list(), load: id => window.native.load(id),
  save: (id, j, m) => window.native.save(id, j, m), remove: id => window.native.remove(id),
};
const CloudStore = {
  get label() { return `Google: ${FB.user.email || FB.user.displayName}`; },
  list: () => FB.list(), load: id => FB.load(id), save: (id, j, m) => FB.save(id, j, m), remove: id => FB.remove(id),
};
let store = null, slotId = null, slotList = [], titleMsg = '';
const getMode = () => { try { return localStorage.getItem(LS_MODE); } catch (e) { return null; } };
const setMode = m => { try { m ? localStorage.setItem(LS_MODE, m) : localStorage.removeItem(LS_MODE); } catch (e) {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

const metaOf = d => ({ name:d.name, money:Math.floor(d.money), research:Object.keys(d.research || {}).length,
  chips:(d.stats && d.stats.hub && d.stats.hub.chip) || 0, play:Math.floor(d.play || 0), updated:Date.now() });
async function saveGame(silent) {
  if (demo || !store || !slotId) return;
  try { await store.save(slotId, serialize(), metaOf(S)); if (!silent) toast(tr`저장했어요`); }
  catch (e) { toast(tr`저장 실패: ` + (e.message || e)); }
}

// ============================================================ 세이브 파일 내보내기 / 가져오기
function downloadSave(d) {
  const t = new Date(), p = n => String(n).padStart(2, '0');
  const stamp = `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}_${p(t.getHours())}${p(t.getMinutes())}`;
  const file = JSON.stringify({ format:'factory-save', ver:1, exported:Date.now(), data:d });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([file], { type:'application/json' }));
  a.download = `factory_${String(d.name || 'save').replace(/[\\/:*?"<>|\s]+/g, '_')}_${stamp}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(tr`세이브 파일을 내려받았어요`);
}
const validSave = d => d && typeof d === 'object' && typeof d.seed === 'number' && Array.isArray(d.ents) && Array.isArray(d.land) && d.inv && d.stats;
function importSave() {
  if (slotList.length >= MAX_SLOTS) { titleMsg = tr`세이브는 ${MAX_SLOTS}개까지예요. 하나를 지우고 가져오세요.`; renderTitle(); return; }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      const d = obj && obj.format === 'factory-save' ? obj.data : obj;
      if (!validSave(d)) throw new Error(tr`Factory 세이브 파일이 아니에요`);
      if (slotList.some(m => m.name === d.name)) d.name = tr`${d.name} (가져옴)`;
      const id = 's' + Date.now().toString(36);
      await store.save(id, JSON.stringify(d), metaOf(d));
      toast(tr`'${d.name}' 세이브를 가져왔어요`);
      refreshSlots();
    } catch (e) { titleMsg = tr`가져오기 실패: ` + (e.message || e); renderTitle(); }
  };
  inp.click();
}

// ============================================================ 타이틀 화면
function startDemo() {
  const st = makeState('demo', 20240917);
  enterState(st);
  S.land = Array.from({ length:NCX * NCY }, (_, i) => i); rebuildLand();
  S.cam.z = Math.max(1, defaultZoom() - 1);
  demo = true;
}
async function refreshSlots() {
  titleMsg = '';
  if (store) {
    try { slotList = (await store.list()).sort((a, b) => b.updated - a.updated); }
    catch (e) { slotList = []; titleMsg = tr`세이브 목록을 불러오지 못했어요: ` + (e.message || e); }
  } else slotList = [];
  renderTitle();
}
function renderTitle() {
  let a = '';
  if (!store) {
    a += tr`<b>어떻게 시작할까요?</b><div class="row">
      <span class="btn ${FB.ready ? 'pri' : 'dis'}" data-a="glogin">Google로 로그인</span>
      <span class="btn" data-a="guest">게스트로 하기</span></div>`;
    if (!FB.configured) a += tr`<div class="muted" style="font-size:11px">구글 로그인은 아직 설정 전이에요 (Firebase 설정 필요). 게스트로 하면 이 컴퓨터에 저장돼요.</div>`;
    if (FB.error) a += tr`<div class="warn" style="font-size:11px">구글 로그인 오류: ${esc(FB.error)}</div>`;
  } else {
    a += `<div class="row" style="margin:0"><span>${esc(store.label)}</span>${store === FileStore ? '' : `<span class="btn sm" style="margin-left:auto" data-a="switchAcct">${store === CloudStore ? tr`로그아웃` : tr`계정 바꾸기`}</span>`}</div>`;
  }
  a += tr`<div class="row" style="justify-content:flex-end;margin:6px 0 0"><span class="btn sm" data-a="settings">설정 · Language</span>${window.native ? tr`<span class="btn sm red" data-a="quitGame">게임 종료</span>` : ''}</div>`;
  $('#acct').innerHTML = a;
  let s = '';
  if (store) {
    s += tr`<div class="sec">세이브 파일 (${slotList.length} / ${MAX_SLOTS})</div>`;
    for (const m of slotList) {
      s += tr`<div class="slotcard"><img src="${icon('hub')}" style="width:32px;height:32px"><div class="info"><b>${esc(m.name)}</b><br>
        <span class="muted">${coin()}${fmt(m.money || 0)}원 · 연구 ${m.research || 0}/${RESEARCH.length} · 칩 ${m.chips || 0}<br>
        플레이 ${fmtTime(m.play || 0)} · ${new Date(m.updated).toLocaleString(LOCALE, { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' })}</span></div>
        <div class="btns"><span class="btn sm pri" data-a="loadSlot" data-k="${m.id}">이어하기</span><span class="btn sm" data-a="expSlot" data-k="${m.id}">내보내기</span><span class="btn sm red" data-a="delSlot" data-k="${m.id}">삭제</span></div></div>`;
    }
    if (!slotList.length) s += tr`<div class="muted" style="margin-bottom:6px">아직 세이브가 없어요. 새 게임을 시작해 보세요!</div>`;
    if (slotList.length < MAX_SLOTS) s += tr`<div class="row"><input class="txt" id="newName" placeholder="새 공장 이름" maxlength="16" style="flex:1"><span class="btn pri" data-a="newSlot">새 게임</span></div>`;
    else s += tr`<div class="muted">세이브는 ${MAX_SLOTS}개까지예요. 새로 하려면 하나를 지우세요.</div>`;
    s += tr`<div class="row" style="margin-top:8px"><span class="btn sm" data-a="impSlot">세이브 파일 가져오기</span>
      <span class="muted" style="font-size:11px">내보낸 .json 파일로 복구해요</span></div>`;
  }
  if (titleMsg) s += `<div class="warn" style="margin-top:6px">${esc(titleMsg)}</div>`;
  $('#slots').innerHTML = s;
}
function showTitle() {
  closeModal(); closeInsp();
  startDemo();
  $('#ui').classList.add('hidden'); $('#title').classList.remove('hidden');
  refreshSlots();
}
async function startSlot(id, data, isNew) {
  enterState(data);
  slotId = id; demo = false;
  $('#title').classList.add('hidden'); $('#ui').classList.remove('hidden');
  $('#panel').classList.remove('hide');
  if (isNew) { tutEnter(); await saveGame(true); }
  uiDirty = true;
}
async function loadSlot(id) {
  try {
    const d = await store.load(id);
    if (!d) { titleMsg = tr`세이브를 찾을 수 없어요`; renderTitle(); return; }
    startSlot(id, d, false);
  } catch (e) { titleMsg = tr`불러오기 실패: ` + (e.message || e); renderTitle(); }
}
async function toTitle() { await saveGame(true); slotId = null; showTitle(); }

addEventListener('fb-auth', () => {
  if (FB.user && getMode() === 'google') store = CloudStore;
  else if (!FB.user && store === CloudStore) store = null;
  if (demo) refreshSlots();
});

// ============================================================ 입력
function updMouse(ev) {
  mouse.x = ev.clientX * dpr; mouse.y = ev.clientY * dpr;
  mouse.tx = Math.floor((mouse.x - OX) / tsz());
  mouse.ty = Math.floor((mouse.y - OY) / tsz());
  mouse.in = true;
}
cv.addEventListener('contextmenu', ev => ev.preventDefault());
cv.addEventListener('pointerdown', ev => {
  if (demo) return;
  cv.setPointerCapture(ev.pointerId); updMouse(ev);
  const { tx, ty } = mouse;
  undoBegin();   // 이번 클릭·드래그 동안 한 일은 한 번에 되돌린다
  if (ev.button === 2) {
    removing = true;
    if (tool && tool.startsWith('floor:')) placeFloor(tx, ty, 'erase');
    else removeEnt(entAt(tx, ty));
    return;
  }
  if (ev.button !== 0 || !inMap(tx, ty)) return;
  if (!owned(tx, ty)) {
    const c = chunkOf(tx, ty);
    if (buyable(c)) askLand(c); else toast(tr`내 땅과 붙어 있는 곳부터 살 수 있어요`);
    return;
  }
  if (tool) { placing = { last:{ x:tx, y:ty }, ids:new Set() }; placeAt(tx, ty); return; }
  const e = entAt(tx, ty);
  if (e) { openInsp(e); return; }
  if (resType(tx, ty)) {
    if (!tileInReach(tx, ty)) toast(tr`너무 멀어요. 가까이 가세요`);
    else if (RESDEF[resType(tx, ty)].t <= 0) toast(tr`유전은 펌프잭으로만 채취할 수 있어요`);
    mining = { x:tx, y:ty, p:0, key:tx + ',' + ty };
  }
});
cv.addEventListener('pointermove', ev => {
  if (demo) return;
  updMouse(ev);
  const { tx, ty } = mouse;
  if (placing && (tx !== placing.last.x || ty !== placing.last.y)) dragTo(tx, ty);
  if (removing) {
    if (tool && tool.startsWith('floor:')) placeFloor(tx, ty, 'erase');
    else { const e = entAt(tx, ty); if (e && entInReach(e)) removeEnt(e); }
  }
  if (keys[KB('pickup')]) pickBelt(entAt(tx, ty));
  if (mining) { mining.x = tx; mining.y = ty; }
  updHover();
});
function endPointer() { placing = null; removing = false; mining = null; undoEnd(); }
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', () => { mouse.in = false; updHover(); });
cv.addEventListener('wheel', ev => {
  ev.preventDefault();
  if (demo) return;
  S.cam.z = Math.min(8, Math.max(1, S.cam.z + (ev.deltaY < 0 ? 1 : -1)));
}, { passive:false });

const typing = () => document.activeElement && document.activeElement.tagName === 'INPUT';
addEventListener('keydown', ev => {
  if (typing()) { if (ev.key === 'Enter' && document.activeElement.id === 'newName') newSlotFromInput(); return; }
  if ($('#modal').innerHTML) { if (ev.key === 'Escape' || (ev.key === 'Enter' && !pauseOpen)) closeModal(); return; }
  if (demo) return;
  const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && k === 'z') { ev.preventDefault(); undo(); return; }
  if (ev.ctrlKey || ev.metaKey) return;
  keys[k] = true;
  if (k.startsWith('arrow') || k === ' ') ev.preventDefault();
  if (k === 'escape') {   // 들고 있는 것·정보 창부터 닫고, 없으면 일시정지 메뉴
    if (tool || inspected) { tool = null; closeInsp(); uiDirty = true; } else showPause();
    return;
  }
  if (k === KB('rotate')) {
    const e = entAt(mouse.tx, mouse.ty);
    if (tool) rot = (rot + (ev.shiftKey ? 3 : 1)) % 4;
    else if (e && e.type !== 'hub' && !BDEF[e.type].noRot) {
      undoBegin(); undoRec({ t:'rot', id:e.id, dir:e.dir }); undoEnd();
      e.dir = (e.dir + (ev.shiftKey ? 3 : 1)) % 4;
    }
  } else if (k === KB('pick')) {
    const e = entAt(mouse.tx, mouse.ty);
    if (tool) tool = null;
    else if (e && e.type !== 'hub') {   // 같은 건물(벨트 등급·장식 종류까지) 손에 들기
      tool = e.type === 'belt' && e.tier > 1 ? 'belt' + e.tier : e.type === 'deco' ? 'deco:' + e.v : e.type;
      rot = e.dir;
    }
    uiDirty = true;
  } else if (k === KB('map')) showMap();
  else if (k === KB('stats')) showStats();
  else if (k === KB('ach')) showAchs();
  else if (k === KB('deco')) showDecos();
  else if (k === KB('pickup')) {
    const n = pickBelt(entAt(mouse.tx, mouse.ty));
    if (n) floaters.push({ x:mouse.tx + .5, y:mouse.ty, text:`+${n}`, t:0 });
  } else if (k === KB('panel') || k === 'tab') { ev.preventDefault(); $('#panel').classList.toggle('hide'); }
  else if (/^[1-9]$/.test(k)) {
    const b = hotbarList()[+k - 1];
    if (b) { tool = tool === b ? null : b; uiDirty = true; }
  }
  updHover();
});
addEventListener('keyup', ev => { keys[ev.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function askLand(c) {
  const p = landPrice();
  showModal(tr`<h2><img src="${icon('sign')}">땅 구매</h2>
    <p>이 땅(16×16칸)을 <b class="money">${fmt(p)}원</b>에 살까요?<br><span class="muted">보유 ${fmt(S.money)}원 · 땅을 살수록 다음 땅이 비싸져요</span></p>
    <div class="row"><span class="btn pri ${S.money >= p ? '' : 'dis'}" data-a="buyLand" data-k="${c}">구매하기</span></div>`, tr`취소`);
}
async function newSlotFromInput() {
  const name = ($('#newName').value || '').trim() || tr`내 공장 ${slotList.length + 1}`;
  const id = 's' + Date.now().toString(36);
  startSlot(id, makeState(name, (Math.random() * 1e9) | 0), true);
}

// 버튼 (pointerdown: UI 가 자주 다시 그려져도 클릭이 씹히지 않게)
document.addEventListener('input', ev => { const q = ev.target.dataset && ev.target.dataset.q; if (q) qty[q] = ev.target.value; });
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset && t.dataset.a === 'auto') { S.autoSell[t.dataset.k] = t.checked; if (!t.checked) delete S.autoSell[t.dataset.k]; uiDirty = true; }
});
document.addEventListener('pointerdown', async ev => {
  const el = ev.target.closest('[data-a]');
  if (!el || ev.button !== 0 || el.tagName === 'INPUT') return;
  const a = el.dataset.a, k = el.dataset.k, e = inspected;
  sfx('click');
  switch (a) {
    // 타이틀
    case 'guest': store = LocalStore; setMode('guest'); refreshSlots(); return;
    case 'glogin':
      try { await FB.login(); store = CloudStore; setMode('google'); refreshSlots(); }
      catch (err) { titleMsg = tr`로그인 실패: ` + (err.message || err); renderTitle(); }
      return;
    case 'switchAcct':
      if (store === CloudStore) { try { await FB.logout(); } catch (err) {} }
      store = null; setMode(null); refreshSlots(); return;
    case 'newSlot': newSlotFromInput(); return;
    case 'loadSlot': loadSlot(k); return;
    case 'impSlot': importSave(); return;
    case 'expSlot':
      try { const d = await store.load(k); if (d) downloadSave(d); else toast(tr`세이브를 찾을 수 없어요`); }
      catch (err) { toast(tr`내보내기 실패: ` + (err.message || err)); }
      return;
    case 'expGame': await saveGame(true); downloadSave(JSON.parse(serialize())); return;
    case 'delSlot': {
      const m = slotList.find(x => x.id === k);
      if (m && confirm(tr`'${m.name}' 세이브를 지울까요? 되돌릴 수 없어요.`)) { await store.remove(k); refreshSlots(); }
      return;
    }
    // 게임
    case 'tab': tab = k; $('#panel').classList.remove('hide'); break;
    case 'hot': tool = tool === k ? null : k; if (tool) closeInsp(); break;
    case 'pick': selItem = k; break;
    case 'info':
      if (tab === 'inv' || tab === 'dict') selItem = k;
      else showModal(dictDetail(k));
      break;
    case 'frec': setFurnRec(e, k); break;
    case 'filtPick': showFiltPicker(+el.dataset.n); break;
    case 'skins': showSkins(); break;
    case 'map': showMap(); return;
    case 'stats': showStats(); return;
    case 'achs': showAchs(); return;
    case 'decos': showDecos(); return;
    case 'clearWp': S.wp = null; closeModal(); toast(tr`길 안내를 껐어요`); break;
    case 'decoTool': tool = k; closeModal(); closeInsp(); toast(tr`${toolDef(k).n} 들었어요. 맵을 클릭하세요`); break;
    case 'setTitle': S.title = k || null; showAchs(); toast(k ? tr`칭호 [${ACH.find(a => a.id === k).title}]를 달았어요` : tr`칭호를 뗐어요`); break;
    case 'wantPick': showWantPicker(); break;
    case 'setWant':
      if (!e || e.type !== 'rchest') break;
      e.want = k ? { item:k, n:(e.want && e.want.n) || 50 } : null;
      if (!e.want) delete e.want;
      closeModal(); break;
    case 'wantN': { const v = Math.max(1, Math.min(200, Math.floor(+$('#wantN').value || 1))); if (e && e.want) { e.want.n = v; toast(tr`${ITEMS[e.want.item].n} ${v}개까지 요청해요`); } $('#wantN').blur(); break; }
    case 'signSave': { if (e && e.type === 'deco') { e.text = ($('#signText').value || '').slice(0, 14); toast(tr`표지판을 고쳤어요`); } $('#signText').blur(); break; }
    case 'skinUse': if (skinOwned(k)) { S.skin = k; toast(tr`${SKINS[k].n} 스킨을 입었어요`); showSkins(); } break;
    case 'skinBuy': {
      const s = SKINS[k];
      if (!s || !s.cost || skinOwned(k)) break;
      if (S.money < s.cost) { toast(tr`돈이 부족해요`); break; }
      S.money -= s.cost; S.skinsOwned = [...(S.skinsOwned || []), k]; S.skin = k;
      toast(tr`${s.n} 스킨을 샀어요!`); showSkins();
      break;
    }
    case 'setFilt': {
      if (!e || e.type !== 'splitter') break;
      e.filt = e.filt || [null, null, null];
      e.filt[+el.dataset.n] = k || null;
      if (!e.filt.some(Boolean)) delete e.filt;
      closeModal();
      break;
    }
    case 'chestOut': e.noOut = !e.noOut; break;
    case 'chestAll': {
      if (!entInReach(e)) break;
      let n = 0;
      for (const i of Object.keys(S.inv)) { if (ITEMS[i].b) continue; while (count(i) > 0 && accept(e, i, false)) { takeInv(i); n++; } }
      toast(n ? tr`${n}개를 상자에 넣었어요` : tr`넣을 자원이 없어요 (또는 상자가 가득 참)`);
      break;
    }
    case 'chestPut': {
      if (!entInReach(e)) break;
      const want = el.dataset.n ? +el.dataset.n : qv('chIn_' + k);
      let n = 0;
      while (n < want && count(k) > 0 && accept(e, k, false)) { takeInv(k); n++; }
      toast(n ? tr`${ITEMS[k].n} ${n}개를 상자에 넣었어요` : tr`넣을 수 없어요 (상자가 가득 참)`);
      break;
    }
    case 'chestTake': {
      if (!entInReach(e)) break;
      const n = Math.min(qv('chOut_' + k), e.inv[k] || 0);
      if (n > 0) { dec(e.inv, k, n); addInv(k, n); toast(tr`${ITEMS[k].n} ${n}개를 꺼냈어요`); }
      break;
    }
    case 'pickBelt': { const n = pickBelt(e); if (n) toast(tr`${n}개 주웠어요`); break; }
    case 'hubTakeAll': { let n = 0; for (const i of Object.keys(S.hub)) { n += S.hub[i]; addInv(i, S.hub[i]); } S.hub = {}; toast(tr`${n}개를 꺼냈어요`); break; }
    case 'craft': enqueue(k, +el.dataset.n); break;
    case 'cancelq': { const q = S.queue.splice(+k, 1)[0]; if (q) { const r = HREC_BY[q.id]; for (const i in r.in) addInv(i, r.in[i]); } break; }
    case 'research': startResearch(k); break;
    case 'upg': buyUpgrade(k); break;
    case 'space': buySpace(k); break;
    case 'buyLand': buyLand(+k); closeModal(); break;
    case 'toHub': { const n = Math.min(qv('inv_' + k), count(k)); if (n > 0) { takeInv(k, n); inc(S.hub, k, n); toast(tr`${ITEMS[k].n} ${n}개를 허브로 보냈어요`); } break; }
    case 'sellInv': { const n = sellFrom('inv', k, qv('inv_' + k)); if (n) toast(tr`${ITEMS[k].n} ${n}개 판매 +${fmt(n * price(k))}원`); break; }
    case 'hubTake': { const n = Math.min(qv('hub_' + k), inHub(k)); if (n > 0) { dec(S.hub, k, n); addInv(k, n); toast(tr`${ITEMS[k].n} ${n}개를 꺼냈어요`); } break; }
    case 'hubSell': { const n = sellFrom('hub', k, qv('hub_' + k)); if (n) toast(tr`${ITEMS[k].n} ${n}개 판매 +${fmt(n * price(k))}원`); break; }
    case 'sellAll': { let m = 0; for (const i of Object.keys(S.hub)) { const n = inHub(i); m += n * price(i); sellFrom('hub', i, n); } toast(tr`전부 판매 +${fmt(m)}원`); break; }
    case 'depositAll': { let n = 0; for (const i of Object.keys(S.inv)) if (!ITEMS[i].b) { n += S.inv[i]; inc(S.hub, i, S.inv[i]); delete S.inv[i]; } toast(n ? tr`${n}개를 허브에 넣었어요` : tr`넣을 자원이 없어요`); break; }
    case 'close': closeInsp(); break;
    case 'ins': { if (!entInReach(e)) break; let n = 0; while (count(k) > 0 && accept(e, k, false) && n < 500) { takeInv(k); n++; } break; }
    case 'take':
      if (!entInReach(e)) break;
      for (const i in e.out) addInv(i, e.out[i]); e.out = {};
      if (e.type === 'chest' || e.type === 'pchest' || e.type === 'rchest' || (e.type === 'launchpad' && e.lt == null)) { if (e.type === 'launchpad') e.cd = 0; for (const i in e.inv) addInv(i, e.inv[i]); e.inv = {}; }
      break;
    case 'rec': setRecipe(e, k); break;
    case 'rot': undoBegin(); undoRec({ t:'rot', id:e.id, dir:e.dir }); undoEnd(); e.dir = (e.dir + 1) % 4; break;
    case 'del': removeEnt(e); break;
    case 'help': showHelp(); break;
    case 'save': saveGame(false); break;
    case 'totitle': toTitle(); return;
    case 'closemodal': closeModal(); break;
    case 'settings': showSettings(); return;
    case 'backPause': if (demo) closeModal(); else showPause(); return;
    case 'rebind': rebinding = k; showSettings(); return;
    case 'resetKeys': SET.keys = { ...DEFAULT_SET.keys }; saveSettings(); showSettings(); return;
    case 'setOpt': {
      const v = el.dataset.n, val = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
      if (k === 'lang' && SET.lang !== val) {
        SET.lang = val; saveSettings();
        if (!demo) await saveGame(true);
        location.reload(); return;
      }
      SET[k] = val; saveSettings();
      if (k === 'fullscreen') applyFullscreen();
      showSettings(); return;
    }
    case 'quitGame': await saveGame(true); if (window.native) window.native.quit(); return;
    case 'tutnext': tutNext(); break;
    case 'tutskip': S.tut.done = true; toast(tr`튜토리얼을 건너뛰었어요. [도움말]에서 다시 볼 수 있어요`); break;
    case 'tutrestart': S.tut = { i:0, done:false }; closeModal(); tutEnter(); break;
    case 'tutgo': { const t = tutTarget(); if (t) toast(tr`목표는 캐릭터 기준 ${Math.round(Math.hypot(t[0] - S.av.x, t[1] - S.av.y))}칸 거리예요. 노란 화살표를 따라가세요`); break; }
  }
  uiDirty = true;
  if (!demo) { renderGoal(); if (inspected) renderInsp(); }
});

function showHelp() {
  showModal(tr`<h2><img src="${icon('hub')}">FACTORY 도움말</h2>
  <ul>
    <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 캐릭터 이동 · <kbd>휠</kbd> 확대/축소 · <kbd>E</kbd> 패널</li>
    <li>캐릭터 주변 <b>점선 원 안</b>에서만 채집·설치·철거·넣고 빼기가 돼요 ([강화]로 넓히기)</li>
    <li>자원 <b>꾹 누르기</b> → 채집. 일반 광맥은 바닥나고, 나무 기둥이 둘러진 <b>광산</b>은 무한</li>
    <li>아래 바(<kbd>1</kbd>~<kbd>9</kbd>)에서 건물 선택 → 클릭/드래그 설치, <kbd>R</kbd> 회전, <kbd>Q</kbd> 취소, 우클릭 철거</li>
    <li>흰 화살표 방향으로 결과물이 나가요. 벨트를 <b>허브</b>로 연결하면 허브 창고에 쌓이고, [허브] 탭에서 팔아요</li>
    <li>전기 건물은 <b>전봇대</b>(5×5 범위) 안에 두고, 전봇대를 <b>발전기</b>와 이어 주세요</li>
    <li>돈으로 <b>연구</b>, <b>강화</b>, <b>땅 구매</b>(어두운 땅의 팻말 클릭)를 해요</li>
  </ul>
  <p class="muted">용광로 등급: 하급(철·구리·벽돌) → 중급(알루미늄·실리콘) → 고급(다이아몬드·에메랄드)</p>
  <p><span class="btn" data-a="tutrestart">튜토리얼 처음부터 다시 하기</span></p>`);
}
function showWin(g) {
  sfx('ach');
  const next = GOALS[S.goal || 0];
  showModal(tr`<h2><img src="${icon(g.item)}">목표 달성: ${ITEMS[g.item].n} ${g.n}개!</h2>
    <p>${next ? tr`다음 목표는 <b>${ITEMS[next.item].n} ${next.n}개</b> 납품이에요. [연구] 탭에서 새로운 기술을 열어 보세요!` : tr`모든 목표를 달성했어요. 우주 정거장까지 만든 전설의 공장장! 이제 로켓을 쏘아 올려 우주 기술을 끝없이 키워 보세요.`}</p>`);
}

// ============================================================ 시작
resize();
buildSprites();
{ const g = $('#logoIcon').getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(SP.item.hub, 0, 0); }
if (window.native) store = FileStore;
else if (getMode() === 'guest') store = LocalStore;
if (SET.fullscreen) applyFullscreen();
showTitle();
let autoT = 0;   // 자동 저장 타이머 (설정에서 간격 변경)
addEventListener('beforeunload', () => saveGame(true));

let last = performance.now(), uiT = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (demo) {
    S.time += dt;
    S.cam.x = W / 2 + Math.sin(S.time * .03) * 30; S.cam.y = H / 2 + Math.cos(S.time * .023) * 22;
    render();
  } else {
    if (!pauseOpen) update(dt);
    if (keys[KB('pickup')] && !typing() && !pauseOpen) pickBelt(entAt(mouse.tx, mouse.ty));
    if (SET.autosave && !pauseOpen) { autoT += dt; if (autoT >= SET.autosave) { autoT = 0; saveGame(true); } }
    const k = Math.min(1, dt * 10);
    S.cam.x += (S.av.x - S.cam.x) * k; S.cam.y += (S.av.y - .5 - S.cam.y) * k;
    render();
    uiT += dt;
    if (uiT > .2) {
      uiT = 0;
      if (!typing() && (uiDirty || (tab === 'craft' && S.queue.length) || (tab === 'research' && S.rs))) { renderPanel(); renderHotbar(); uiDirty = false; }
      renderHud(); tutTick(); renderGoal();
      if (inspected && !typing()) renderInsp();   // 개수 입력 중엔 다시 그리지 않음 (입력칸 초기화 방지)
      applyHighlight(); updHover(); renderMinimap();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// 미니맵 클릭 → 길 안내 / 오른쪽 클릭 → 큰 지도
$('#minimap').addEventListener('pointerdown', ev => {
  if (demo) return;
  if (ev.button === 2) { showMap(); return; }
  const r = ev.target.getBoundingClientRect();
  const x = Math.floor((ev.clientX - r.left) / r.width * W), y = Math.floor((ev.clientY - r.top) / r.height * H);
  if (inMap(x, y)) { S.wp = { x, y }; toast(tr`길 안내를 시작해요`); }
});
$('#minimap').addEventListener('contextmenu', ev => ev.preventDefault());
