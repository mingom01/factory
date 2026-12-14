'use strict';
// ============================================================ UI 공통
const $ = s => document.querySelector(s);
const iconCache = {};
function icon(id) { if (!iconCache[id]) iconCache[id] = SP.item[id].toDataURL(); return iconCache[id]; }
const ii = id => `<img class="ii" src="${icon(id)}">`;
const coin = () => `<img class="ii" src="${icon('coin')}">`;
const slot = (k, n, cls = '', attrs = '') => `<div class="slot ${cls}" title="${ITEMS[k].n}" ${attrs}><img src="${icon(k)}">${n != null ? `<span>${n}</span>` : ''}</div>`;
const slots = o => { const ks = Object.keys(o).filter(k => o[k] > 0); return ks.length ? ks.map(k => slot(k, o[k])).join('') : tr`<span class="muted">비어 있음</span>`; };
const needSlots = (o, have = count) => Object.keys(o).map(k => slot(k, o[k], 'sm' + (have(k) < o[k] ? ' lack' : ''))).join('');
const fmtTime = s => s >= 60 ? tr`${Math.floor(s / 60)}분${s % 60 ? ' ' + Math.round(s % 60) + tr`초` : ''}` : tr`${Math.round(s)}초`;

let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200);
}
function showModal(html, closeLabel = tr`닫기`) {
  $('#modal').innerHTML = `<div class="modal"><div class="box">${html}${closeLabel ? `<div style="text-align:right;margin-top:12px"><span class="btn" data-a="closemodal">${closeLabel}</span></div>` : ''}</div></div>`;
}
function closeModal() { $('#modal').innerHTML = ''; pauseOpen = false; rebinding = null; }

// ============================================================ 사전 (모르는 물건은 ??? 로)
const silCache = {};
function iconSil(id) {
  if (!silCache[id]) {
    const c = newCanvas(16, 16), g = c.getContext('2d');
    g.drawImage(SP.item[id], 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#3a3a44'; g.fillRect(0, 0, 16, 16);
    silCache[id] = c.toDataURL();
  }
  return silCache[id];
}
const WHERE_TIER = ['', tr`하급`, tr`중급`, tr`고급`];
function producers(k) {
  const L = [], ri = RESDEF.findIndex(r => r && r.id === k);
  if (ri > 0) L.push({ where:ri === T_OIL ? tr`펌프잭 (유전)` : RESDEF[ri].dr >= 2 ? tr`손 채집 · 전기 채굴기` : tr`손 채집 · 채굴기`, out:{ [k]:1 }, req:RAW_REQ[k] || null });
  if (k === 'wood') L.push({ where:tr`나무 농장`, out:{ wood:1 }, t:6, req:'wood' });
  for (const f of FURN) if (f.out === k) L.push({ where:tr`${WHERE_TIER[f.tier]} 용광로 이상`, in:{ [f.in]:f.n }, out:{ [k]:1 }, t:f.t, req:f.req });
  if (SAW.out[k]) L.push({ where:tr`제재소`, in:SAW.in, out:SAW.out, t:SAW.t, req:'wood' });
  if (REFINE.out[k]) L.push({ where:tr`정유소`, in:REFINE.in, out:REFINE.out, t:REFINE.t, req:'oil' });
  for (const id in MREC) { const r = MREC[id]; if (r.out[k]) L.push({ where:BDEF[r.m].n, in:r.in, out:r.out, t:r.t, req:r.req }); }
  for (const r of HREC) if (r.out[k]) L.push({ where:tr`손 제작`, in:r.in, out:r.out, t:r.t, req:r.req });
  return L;
}
function usedIn(k) {
  const outs = new Map();
  const add = (o, req) => { if (!outs.has(o) || has(req)) outs.set(o, req); };
  for (const f of FURN) if (f.in === k) add(f.out, f.req);
  if (SAW.in[k]) add('plank', 'wood');
  if (REFINE.in[k]) add('plastic', 'oil');
  for (const id in MREC) if (MREC[id].in[k]) add(Object.keys(MREC[id].out)[0], MREC[id].req);
  for (const r of HREC) if (r.in[k]) add(Object.keys(r.out)[0], r.req);
  return [...outs.keys()];
}
function known(k) {
  if ((S.stats.got[k] || 0) > 0 || count(k) > 0 || inHub(k) > 0) return true;
  const P = producers(k);
  return !P.length || P.some(p => has(p.req));
}
const resName = id => (RESEARCH.find(r => r.id === id) || {}).n || id;
function lockHint(k) {
  const r = producers(k).map(p => p.req).find(q => q && !has(q));
  return r ? tr`<b>${resName(r)}</b> 연구를 하면 풀려요.` : tr`아직 모르는 물건이에요.`;
}
const infoSlot = (k, n, cls = 'sm') => known(k)
  ? slot(k, n, cls + ' pick', `data-a="info" data-k="${k}"`)
  : `<div class="slot ${cls} pick" title="???" data-a="info" data-k="${k}"><img src="${iconSil(k)}">${n != null ? `<span>${n}</span>` : ''}</div>`;
function dictDetail(k) {
  const it = ITEMS[k];
  if (!known(k)) return `<div class="detail"><div class="dh"><img src="${iconSil(k)}">???</div><div class="muted" style="margin-top:6px">${lockHint(k)}</div></div>`;
  let h = `<div class="detail"><div class="dh"><img src="${icon(k)}">${it.n}${count(k) ? tr`<span class="muted" style="margin-left:auto;font-weight:normal">보유 ${count(k)}</span>` : ''}</div>
    <div style="margin:6px 0">${it.d || ''}</div>`;
  if (price(k) > 0) h += tr`<div class="muted">판매가 ${coin()}<span class="money">${fmt(price(k))}원</span></div>`;
  if (it.b) {
    const d = BDEF[it.b];
    if (d.power) h += tr`<div class="muted">소비 전력 ${d.power}W</div>`;
    if (d.gen) h += tr`<div class="muted">발전량 ${d.gen}W</div>`;
  }
  if (FUEL[k] || FUEL_E[k]) h += tr`<div class="muted">연료로 쓸 수 있어요</div>`;
  const P = producers(k);
  if (P.length) {
    h += tr`<div class="sec">얻는 법</div>`;
    for (const p of P) {
      h += `<div class="row" style="margin:3px 0">${p.in ? Object.keys(p.in).map(i => infoSlot(i, p.in[i])).join('') + '<span class="arrow">&gt;</span>' : ''}${slot(k, p.out[k] > 1 ? p.out[k] : null, 'sm')}
        <span style="font-size:11px">${p.where}${p.t ? tr` · ${p.t}초` : ''}</span>${p.req && !has(p.req) ? tr`<span class="warn" style="font-size:11px">(${resName(p.req)} 연구 필요)</span>` : ''}</div>`;
    }
  }
  const U = usedIn(k);
  if (U.length) h += tr`<div class="sec">쓰이는 곳</div><div class="grid">${U.map(o => infoSlot(o)).join('')}</div>`;
  return h + `</div>`;
}
let unlockCache = null;
function unlocksOf(rid) {
  if (!unlockCache) {
    unlockCache = {};
    for (const k of ITEM_ORDER) for (const p of producers(k)) if (p.req) {
      (unlockCache[p.req] = unlockCache[p.req] || []);
      if (!unlockCache[p.req].includes(k)) unlockCache[p.req].push(k);
    }
  }
  return unlockCache[rid] || [];
}

// ============================================================ 핫바 · HUD
function hotbarList() {
  return HOTBAR.filter(b => count(BDEF[b].item) > 0 || HREC.some(r => r.out[BDEF[b].item] && has(r.req)));
}
function renderHotbar() {
  $('#hotbar').innerHTML = hotbarList().map((b, i) => {
    const it = BDEF[b].item, n = count(it);
    return `<div class="hb ${tool === b ? 'on' : ''} ${n ? '' : 'zero'}" data-a="hot" data-k="${b}" title="${BDEF[b].n}">
      ${i < 9 ? `<span class="k">${i + 1}</span>` : ''}<img src="${icon(it)}"><span class="c">${n || ''}</span></div>`;
  }).join('');
}
// 우주 기술 (별 조각으로 올리는 무한 강화)
function spaceSection() {
  let h = tr`<div class="sec" style="margin-top:0">${ii('star')} 우주 기술 <span class="money" style="margin-left:auto">별 조각 ${fmt(S.stars || 0)}개</span></div>
    <p class="muted" style="font-size:11px;margin:2px 0 6px;line-height:1.5">로켓 발사대에서 로켓을 쏘아 올리면 별 조각을 얻어요. 우주 기술은 단계 제한이 없어요.</p>`;
  for (const k in SPACE) {
    const u = SPACE[k], L = spl(k), c = spaceCost(k);
    h += tr`<div class="res"><h4>${ii(u.ic)} ${u.n}<span class="tag">${L}단계</span></h4><p>${u.d}</p>
      <div class="row"><span class="muted">지금 +${L * (k === 'lab' || k === 'energy' ? 10 : 5)}%</span>
      <span class="btn sm ${(S.stars || 0) >= c ? 'pri' : 'dis'}" style="margin-left:auto" data-a="space" data-k="${k}">${ii('star')} ${c}</span></div></div>`;
  }
  return h + tr`<div class="sec">일반 강화</div>`;
}
function renderHud() {
  const ach = ACH.find(a => a.id === S.title && S.ach[a.id]);
  let h = tr`<div class="hrow">${ach ? `<span class="title">[${ach.title}]</span>` : ''}<span class="money">${coin()}${fmt(S.money)}원</span>`;
  if (S.starsAll > 0) h += `<span class="money" title="${tr`별 조각`}">${ii('star')}${fmt(S.stars || 0)}</span>`;
  if (S.rs) {
    const r = RESEARCH.find(x => x.id === S.rs.id);
    h += `<span class="rs">${ii(r.ic)}${r.n}<span class="bar blue"><i style="width:${S.rs.p / r.t * 100}%"></i></span>${fmtTime(Math.max(0, r.t - S.rs.p))}</span>`;
  }
  h += tr`<span class="hbtns"><span class="btn sm" data-a="map" title="지도 (M)">지도</span><span class="btn sm" data-a="stats" title="통계 (T)">통계</span>
    <span class="btn sm" data-a="achs" title="업적 (Y)">업적</span><span class="btn sm" data-a="decos" title="꾸미기 (B)">꾸미기</span></span></div>`;
  const deals = S.deals.filter(d => d.until > S.time);
  if (deals.length) h += `<div class="hrow deals">${deals.map(d => tr`<span class="deal">${ii(d.item)} 특가 <b>${ITEMS[d.item].n} ×${d.mul}</b> <span class="muted">${fmtTime(Math.max(0, d.until - S.time))}</span></span>`).join('')}</div>`;
  $('#hud').innerHTML = h;
}

// ============================================================ 패널
let selItem = null;
const qty = {};
const qv = k => Math.max(1, Math.floor(+qty[k] || 1));
function qtyInput(key, max) {
  if (qty[key] == null || qty[key] > max) qty[key] = Math.max(1, max);
  return `<input class="num" type="number" min="1" max="${max}" value="${qty[key]}" data-q="${key}">`;
}
function itemDetail(k) {
  const it = ITEMS[k], n = count(k), p = price(k);
  let h = '';
  if (!it.b && n > 0) {
    h += tr`<div class="row">${qtyInput('inv_' + k, n)}<span class="btn sm" data-a="toHub" data-k="${k}">허브로 보내기</span>`;
    if (p > 0) h += tr`<span class="btn sm pri" data-a="sellInv" data-k="${k}">판매</span>`;
    h += `</div>`;
  }
  if (it.b && n > 0) h += tr`<div class="row"><span class="btn sm" data-a="hot" data-k="${it.b}">손에 들기</span></div>`;
  return dictDetail(k).replace(/<\/div>$/, h + '</div>');
}
function renderPanel() {
  document.querySelectorAll('#tabs .t').forEach(el => el.classList.toggle('on', el.dataset.k === tab));
  let h = '';
  if (tab === 'inv') {
    const ks = ITEM_ORDER.filter(k => count(k) > 0);
    const cell = k => slot(k, count(k), 'pick' + (selItem === k ? ' sel' : ''), `data-a="pick" data-k="${k}"`);
    h += tr`<div class="sec">자원 · 부품 (클릭하면 설명)</div><div class="grid">${ks.filter(k => !ITEMS[k].b).map(cell).join('') || tr`<span class="muted">아직 아무것도 없어요. 자원을 꾹 눌러 채집하세요.</span>`}</div>`;
    h += tr`<div class="sec">건물</div><div class="grid">${ks.filter(k => ITEMS[k].b).map(cell).join('') || tr`<span class="muted">없음</span>`}</div>`;
    if (selItem) h += itemDetail(selItem);
  } else if (tab === 'dict') {
    const all = [...CATS, [tr`건물`, HOTBAR.map(b => BDEF[b].item)]];
    const total = all.reduce((s, c) => s + c[1].length, 0), found = all.reduce((s, c) => s + c[1].filter(known).length, 0);
    h += tr`<div class="row" style="margin-top:0"><b>물건 사전</b><span class="muted" style="margin-left:auto">발견 ${found} / ${total}</span></div>
      <div class="bar"><i style="width:${found / total * 100}%"></i></div>
      <p class="muted" style="font-size:11px;margin:4px 0">클릭하면 설명·얻는 법·쓰이는 곳을 볼 수 있어요. <b>???</b>는 연구하면 풀려요.</p>`;
    for (const [name, list] of all) {
      h += `<div class="sec">${name}</div><div class="grid">${list.map(k => infoSlot(k, null, selItem === k ? 'sel' : '')).join('')}</div>`;
    }
    if (selItem) h += dictDetail(selItem);
  } else if (tab === 'craft') {
    h += tr`<div class="sec">제작 대기열 (클릭하면 취소)</div><div class="queue">${S.queue.map((q, i) => {
      const r = HREC_BY[q.id], ok = Object.keys(r.out)[0];
      return `<div class="slot sm" data-a="cancelq" data-k="${i}" title="${ITEMS[ok].n}"><img src="${icon(ok)}">${i === 0 ? `<i class="qbar" style="width:${Math.min(100, q.p / r.t * 100)}%"></i>` : ''}</div>`;
    }).join('') || tr`<span class="muted" style="font-size:11px">비어 있음</span>`}</div>`;
    h += tr`<div class="sec">손으로 제작 (재료는 인벤토리에서 빠져요)</div>`;
    for (const r of HREC) {
      if (!has(r.req)) continue;
      const ok = Object.keys(r.out)[0], can = hasAll(r.in);
      h += tr`<div class="card">${slot(ok, r.out[ok] > 1 ? r.out[ok] : null, 'pick', `data-a="info" data-k="${ok}"`)}<div class="name">${ITEMS[ok].n}<br><span class="muted">${r.t}초</span></div>
        <span class="arrow">&lt;</span>${needSlots(r.in)}
        <div class="btns"><span class="btn sm ${can ? '' : 'dis'}" data-a="craft" data-k="${r.id}" data-n="1">+1</span><span class="btn sm ${can ? '' : 'dis'}" data-a="craft" data-k="${r.id}" data-n="5">+5</span></div></div>`;
    }
    const locked = HREC.filter(r => !has(r.req)).length;
    if (locked) h += tr`<p class="muted" style="font-size:11px">잠긴 레시피 ${locked}개는 연구로 풀려요.</p>`;
  } else if (tab === 'hub') {
    h += tr`<div class="row" style="margin-top:0"><span class="money" style="font-size:14px">${coin()} ${fmt(S.money)}원</span>
      <span class="btn sm" style="margin-left:auto" data-a="depositAll">인벤토리 자원 전부 넣기</span></div>
      ${S.deals.filter(d => d.until > S.time).map(d => tr`<div class="row" style="margin:4px 0;color:#c46a24">${ii(d.item)} <b>특가 ${ITEMS[d.item].n} ×${d.mul}</b><span class="muted" style="margin-left:auto">${fmtTime(Math.max(0, d.until - S.time))} 남음</span></div>`).join('')}
      <p class="muted" style="font-size:11px;margin:4px 0 8px;line-height:1.5">벨트로 허브에 들어온 물건이 여기 쌓여요. 수량을 정해서 꺼내거나 팔 수 있어요. <b>자동판매</b>를 켜면 들어오자마자 팔려요.</p>`;
    const ks = ITEM_ORDER.filter(k => inHub(k) > 0 || S.autoSell[k]);
    if (!ks.length) h += tr`<div class="muted">허브 창고가 비어 있어요. 벨트를 허브에 연결해 보세요.</div>`;
    for (const k of ks) {
      const n = inHub(k);
      const dm = dealMul(k);
      h += tr`<div class="card" ${dm > 1 ? 'style="box-shadow:inset 0 0 0 2px #feae34"' : ''}>${slot(k, n || null)}<div class="name">${ITEMS[k].n}<br><span class="muted">개당 ${fmt(price(k))}원</span>${dm > 1 ? tr`<br><b style="color:#c46a24">특가 ×${dm}</b>` : ''}</div>
        <div class="btns">${n ? tr`${qtyInput('hub_' + k, n)}<span class="btn sm" data-a="hubTake" data-k="${k}">꺼내기</span><span class="btn sm pri" data-a="hubSell" data-k="${k}">판매</span>` : ''}</div>
        <label style="width:100%;font-size:11px;cursor:pointer"><input type="checkbox" data-a="auto" data-k="${k}" ${S.autoSell[k] ? 'checked' : ''}>자동판매</label></div>`;
    }
    if (sum(S.hub)) h += tr`<div class="row"><span class="btn sm" data-a="hubTakeAll">전부 꺼내기 (${sum(S.hub)}개)</span>
      <span class="btn sm pri" data-a="sellAll">전부 판매 (${fmt(ks.reduce((s, k) => s + inHub(k) * price(k), 0))}원)</span></div>`;
  } else if (tab === 'research') {
    h += tr`<p class="muted" style="font-size:11px;margin-top:0;line-height:1.5">연구는 돈과 재료(허브 창고 → 인벤토리 순으로 사용)를 내고 시간이 지나면 끝나요. 한 번에 하나씩 진행돼요.</p>`;
    for (const r of RESEARCH) {
      const done = S.research[r.id], cur = S.rs && S.rs.id === r.id, avail = !done && r.req.every(has);
      const can = avail && !S.rs && S.money >= r.m && hasAllAny(r.cost);
      const un = unlocksOf(r.id);
      h += `<div class="res ${done ? 'done' : avail ? '' : 'lock'}"><h4>${ii(r.ic)} ${r.n}<span class="tag">${done ? tr`완료` : cur ? tr`연구 중` : avail ? fmtTime(r.t) : tr`잠김`}</span></h4><p>${r.d}</p>
        ${un.length ? tr`<div class="row" style="margin:2px 0 6px"><span class="lbl">해금</span>${un.map(k => infoSlot(k)).join('')}</div>` : ''}`;
      if (cur) h += tr`<div class="bar blue"><i style="width:${S.rs.p / r.t * 100}%"></i></div><div class="muted" style="font-size:11px">남은 시간 ${fmtTime(Math.max(0, r.t - S.rs.p))}</div>`;
      else if (!done) h += `<div class="row"><span class="money ${S.money < r.m ? 'warn' : ''}">${coin()}${fmt(r.m)}</span>${needSlots(r.cost, haveAny)}${avail ? tr`<span class="btn sm ${can ? 'pri' : 'dis'}" style="margin-left:auto" data-a="research" data-k="${r.id}">연구 시작</span>` : ''}</div>`;
      if (!done && !avail) h += tr`<p style="margin:4px 0 0">선행: ${r.req.map(q => RESEARCH.find(x => x.id === q).n).join(', ')}</p>`;
      h += `</div>`;
    }
  } else if (tab === 'upg') {
    h += tr`<div class="row" style="margin-top:0"><span class="money" style="font-size:14px">${coin()} ${fmt(S.money)}원</span></div>`;
    if (S.starsAll > 0 || has('rocket')) h += spaceSection();
    for (const k in UPG) {
      const u = UPG[k], L = lvl(k), max = L >= u.max, c = upgCost(k), it = !max && upgItems(k);
      const lock = u.req && !has(u.req);
      const can = S.money >= c && (!it || hasAllAny(it));
      let btn;
      if (lock) btn = tr`<span class="muted" style="margin-left:auto">선행 연구: ${RESEARCH.find(x => x.id === u.req).n}</span>`;
      else if (max) btn = tr`<span class="muted" style="margin-left:auto">최대</span>`;
      else btn = `${it ? needSlots(it, haveAny) : ''}<span class="btn sm ${can ? 'pri' : 'dis'}" style="margin-left:auto" data-a="upg" data-k="${k}">${fmt(c)}${tr`원`}</span>`;
      h += tr`<div class="res ${lock ? 'lock' : ''}"><h4>${ii(u.ic)} ${u.n}<span class="tag">${L} / ${u.max}단계</span></h4><p>${u.d}</p>
        <div class="row"><div class="pips">${Array.from({ length:u.max }, (_, i) => `<i class="${i < L ? 'on' : ''}${i >= 5 ? ' hi' : ''}"></i>`).join('')}</div>${btn}</div></div>`;
    }
    h += tr`<p class="muted" style="font-size:11px;line-height:1.5">6단계부터는 돈과 함께 후반 부품(허브 창고 → 인벤토리 순)도 필요해요.</p>`;
    h += tr`<div class="res"><h4>${ii('sign')} 영토 넓히기<span class="tag">${S.land.length}칸 보유</span></h4>
      <p>맵의 어두운 땅에 있는 팻말을 클릭하면 살 수 있어요. 새 땅엔 광산(무한 자원)과 희귀 광맥이 있어요.</p>
      <div class="row"><span class="muted">다음 땅 가격</span><span class="money" style="margin-left:auto">${coin()}${fmt(landPrice())}원</span></div></div>`;
  }
  $('#pbody').innerHTML = h;
}

// ============================================================ 목표 · 튜토리얼
const TIPS = [
  { t:tr`<b>채굴기</b>를 광맥 위에 놓고 <b>컨베이어</b>로 허브까지 연결해 보세요.`, done:() => sum(S.stats.hub) >= 20 },
  { t:tr`허브에 쌓인 물건을 <b>[허브]</b> 탭에서 팔아 돈을 벌고, <b>[강화]</b>로 공장을 빠르게 만드세요.`, done:() => (S.stats.earned || 0) >= 200 },
  { t:tr`광맥은 캐다 보면 <b>바닥나요!</b> 어두운 땅의 팻말을 눌러 영토를 넓히고, 나무 기둥이 둘러진 <b>광산</b>(무한)을 차지하세요.`, done:() => S.land.length > 4 },
];
const entsOf = t => S.ents.filter(e => e.type === t);
const built = b => count(BDEF[b].item) + entsOf(b).length;
const HUB_T = () => [W / 2 - 1, H / 2 - 1, 3, 3];
function nearestRes(type) {
  let best = null, bd = 1e9;
  const ax = S.av.x, ay = S.av.y;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (resAt(x, y) === type && owned(x, y) && !entAt(x, y)) {
      const d = Math.hypot(x + .5 - ax, y + .5 - ay);
      if (d < bd) { bd = d; best = [x, y]; }
    }
  return best;
}
function furnSpot() {
  let best = null, bd = 1e9;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (resAt(x, y) !== 'iron_ore' || !owned(x, y) || entAt(x, y)) continue;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (owned(nx, ny) && !resType(nx, ny) && !entAt(nx, ny)) {
        const dd = Math.hypot(nx - W / 2, ny - H / 2);
        if (dd < bd) { bd = dd; best = [nx, ny]; }
      }
    }
  }
  return best;
}
function drillSpot() {
  for (const f of entsOf('furnace')) for (let d = 0; d < 4; d++) {
    const nx = f.x + DX[d], ny = f.y + DY[d];
    if (resAt(nx, ny) === 'iron_ore' && !entAt(nx, ny)) return [nx, ny];
  }
  return nearestRes('iron_ore');
}
function beltSpot() {
  for (const f of entsOf('furnace')) {
    if (!entsOf('drill').some(d => entAt(...front(d)) === f)) continue;
    const [fx, fy] = front(f);
    if (inMap(fx, fy) && !entAt(fx, fy)) return [fx, fy];
  }
  return HUB_T();
}
const firstFurnace = () => { const f = entsOf('furnace')[0]; return f ? [f.x, f.y] : null; };
const openTab = k => () => { tab = k; $('#panel').classList.remove('hide'); };
// 튜토리얼에서 '해 봤는지' 확인하는 표시 (저장 안 함)
const TF = { map:false, stats:false, z0:null };
const TUT = [
  { info:true, btn:tr`시작하기`, ic:'avatar',
    t:tr`<b>공장장님, 환영합니다!</b><br>이 공장의 목표는 맨손으로 캔 나무 한 그루에서 시작해 <b>반도체 → 스마트폰 → 인공위성</b>까지 만드는 거예요.<br>처음 30분 동안 필요한 걸 하나씩 알려 드릴게요.` },
  { info:true, btn:tr`다음`, ic:'hub',
    t:tr`<b>화면 둘러보기</b><br>· 왼쪽 위: 지금 이 <b>안내 창</b> (할 일·진행도)<br>· 위 가운데: <b>돈</b>과 지도·통계·업적·꾸미기 버튼<br>· 오른쪽: 인벤토리·제작·허브·연구·강화·사전 <b>패널</b> (<kbd>E</kbd>로 접기)<br>· 아래: 건물 <b>핫바</b> · 왼쪽 아래: <b>미니맵</b>` },
  { ic:'avatar', t:tr`<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>(또는 방향키)로 캐릭터를 움직여 <b>노란 화살표가 가리키는 칸</b>까지 걸어가 보세요.`,
    target:() => [W / 2 + 6, H / 2 + 2], done:() => Math.hypot(S.av.x - (W / 2 + 6.5), S.av.y - (H / 2 + 2.5)) < 1.3 },
  { ic:'avatar', t:tr`마우스 <b>휠</b>을 굴려 화면을 확대·축소해 보세요. 넓게 보면 주변 자원을 찾기 쉬워요.`, next:true,
    enter:() => { TF.z0 = S.cam.z; }, done:() => TF.z0 != null && S.cam.z !== TF.z0 },
  { info:true, btn:tr`알겠어요`, ic:'stick',
    t:tr`<b>작업 반경</b><br>캐릭터 주위의 <b>점선 원</b>이 손이 닿는 거리예요. 원 안에서만 <b>채집·설치·철거·넣고 빼기</b>를 할 수 있어요.<br>멀리 있는 걸 누르면 빨간 테두리가 떠요. [강화] 탭에서 원을 넓힐 수 있어요.` },
  { ic:'wood', t:tr`화살표가 가리키는 <b>나무</b>로 걸어가서 마우스로 <b>꾹 누르고 있으세요</b>. 블록에 금이 가다가 나무가 하나씩 들어와요.`,
    goal:() => [S.stats.col.wood || 0, 5], target:() => nearestRes('wood') },
  { info:true, btn:tr`다음`, ic:'wood',
    t:tr`<b>자원은 바닥나요!</b><br>자원 위에 마우스를 올리면 왼쪽 아래에 <b>남은 양</b>이 보여요. 다 캐면 나무나 바위가 사라져요.<br>나무 기둥이 둘러진 <b>광산</b>은 무한이에요. 나중에 땅을 사서 차지하세요.` },
  { ic:'stone', t:tr`이번엔 회색 <b>바위</b>에서 돌을 캐세요. 돌은 용광로 재료예요.`,
    goal:() => [S.stats.col.stone || 0, 10], target:() => nearestRes('stone') },
  { ic:'wood', t:tr`오른쪽 패널의 <b>[인벤토리]</b> 탭을 눌러 캔 자원을 확인해 보세요.`,
    done:() => tab === 'inv', hl:() => '[data-a="tab"][data-k="inv"]' },
  { ic:'wood', t:tr`인벤토리에서 <b>아이템 칸을 클릭</b>하면 설명·판매가·얻는 법이 나와요. 나무를 눌러 보세요.`,
    done:() => !!selItem, hl:() => tab === 'inv' ? '[data-a="pick"]' : '[data-a="tab"][data-k="inv"]' },
  { ic:'chip', t:tr`<b>[사전]</b> 탭에는 게임의 모든 물건이 있어요. 아직 모르는 건 <b>???</b>로 보이고, 연구하면 풀려요. 열어 보세요.`,
    done:() => tab === 'dict', hl:() => '[data-a="tab"][data-k="dict"]' },
  { ic:'plank', t:tr`<b>[제작]</b> 탭에서 <b>나무판</b>의 <b>+1</b>을 눌러 보세요. 나무 1개가 나무판 2개가 돼요. 제작은 대기열에서 시간이 지나면 끝나요.`,
    enter:openTab('craft'), done:() => (S.stats.got.plank || 0) > 0 || count('plank') > 0,
    hl:() => tab !== 'craft' ? '[data-a="tab"][data-k="craft"]' : '[data-a="craft"][data-k="plank"][data-n="1"]' },
  { ic:'b_furnace', t:tr`오른쪽 <b>[제작]</b> 탭에서 <b>하급 용광로</b>의 <b>+1</b>을 누르세요.`,
    enter:openTab('craft'), done:() => built('furnace') > 0,
    hl:() => tab !== 'craft' ? '[data-a="tab"][data-k="craft"]' : '[data-a="craft"][data-k="furnace"][data-n="1"]' },
  { ic:'b_furnace', t:tr`아래 바에서 <b>용광로</b>를 고르고, 화살표가 가리키는 <b>철광맥 옆 빈 땅</b>에 설치하세요.<br><span class="muted">설치 모드 끝내기: <kbd>Q</kbd> 또는 <kbd>Esc</kbd></span>`,
    done:() => entsOf('furnace').length > 0, target:furnSpot,
    hl:() => tool !== 'furnace' ? '[data-a="hot"][data-k="furnace"]' : null },
  { ic:'iron_ore', t:tr`<b>철광맥</b>(살구색 알갱이가 박힌 바위)에서 철광석을 캐세요.`,
    goal:() => [S.stats.col.iron_ore || 0, 8], target:() => nearestRes('iron_ore') },
  { ic:'coal', t:tr`용광로는 <b>연료</b>가 필요해요. 검은 <b>석탄 광맥</b>에서 석탄을 캐세요.`,
    goal:() => [S.stats.col.coal || 0, 4], target:() => nearestRes('coal') },
  { info:true, btn:tr`알겠어요`, ic:'coal',
    t:tr`<b>연료 이야기</b><br>하급 용광로는 <b>석탄 1개로 4번</b>, <b>나무 1개로 1.5번</b> 구워요. 연료가 떨어지면 멈추니 넉넉히 넣어 두세요.<br>나중에 중급·고급 용광로는 연료 대신 <b>전기</b>를 써요.` },
  { ic:'iron_ore', t:tr`용광로 근처로 가서 <b>용광로를 클릭</b>하세요. 정보 창의 <b>[넣기]</b>에서 철광석과 석탄을 넣으면 제련이 시작돼요.`,
    done:() => entsOf('furnace').some(f => f.working || sum(f.out) > 0) || (S.stats.got.iron_plate || 0) > 0,
    target:firstFurnace, hl:() => '[data-a="ins"]' },
  { ic:'iron_plate', t:tr`용광로 정보 창의 <b>굽기 선택</b>에서 <b>철판</b>을 골라 보세요. 고른 재료만 받아서, 벨트에 여러 광석이 섞여 와도 헷갈리지 않아요.`, next:true,
    done:() => entsOf('furnace').some(f => f.frec === 'iron_plate'), target:firstFurnace, hl:() => '[data-a="frec"][data-k="iron_plate"]' },
  { ic:'iron_plate', t:tr`철광석 1개 → 철판 1개 (2초). 철판이 생기면 <b>[꺼내기]</b>로 가져오세요.`,
    goal:() => [S.stats.got.iron_plate || 0, 5], target:firstFurnace, hl:() => '[data-a="take"]' },
  { ic:'iron_plate', t:tr`첫 연구에 <b>철판 5 + 톱니바퀴 3</b>이 필요해요 (톱니바퀴 1개 = 철판 2개). 철판을 더 모으세요.`,
    goal:() => [count('iron_plate') + count('gear') * 2, 11], done:() => has('auto') || S.rs || count('iron_plate') + count('gear') * 2 >= 11,
    target:() => nearestRes('iron_ore') },
  { ic:'gear', t:tr`[제작] 탭에서 <b>톱니바퀴</b>를 3개 만드세요.`,
    enter:openTab('craft'), goal:() => [count('gear'), 3], done:() => has('auto') || S.rs || count('gear') >= 3,
    hl:() => tab !== 'craft' ? '[data-a="tab"][data-k="craft"]' : '[data-a="craft"][data-k="gear"]' },
  { ic:'hub', t:tr`<b>[연구]</b> 탭에서 <b>기초 자동화</b>의 <b>연구 시작</b>을 누르세요. (30원 + 재료, 15초)`,
    enter:openTab('research'), done:() => has('auto'),
    prog:() => S.rs ? tr`연구 중… ${Math.round(S.rs.p)} / 15초` : '',
    hl:() => tab !== 'research' ? '[data-a="tab"][data-k="research"]' : '[data-a="research"][data-k="auto"]' },
  { ic:'b_drill', t:tr`<b>채굴기 1개</b>와 <b>벨트 8개</b>를 만드세요.<br><span class="muted">재료가 모자라면 광석을 더 캐서 제련하세요</span>`,
    enter:openTab('craft'), done:() => built('drill') >= 1 && built('belt') >= 8,
    prog:() => tr`채굴기 ${Math.min(1, built('drill'))}/1 · 벨트 ${Math.min(8, built('belt'))}/8`,
    hl:() => tab !== 'craft' ? '[data-a="tab"][data-k="craft"]' : '[data-a="craft"][data-k="drill"],[data-a="craft"][data-k="belt"]' },
  { ic:'b_drill', t:tr`<b>채굴기</b>를 고르고 <kbd>R</kbd>로 돌려 <b>흰 화살표가 용광로를 향하게</b> 한 뒤 용광로 옆 철광맥에 설치하세요. 채굴기 아이콘으로 뭘 캐는지 보여요.`,
    done:() => entsOf('drill').some(d => { const t = entAt(...front(d)); return t && t.type === 'furnace'; }),
    target:drillSpot, hl:() => tool !== 'drill' ? '[data-a="hot"][data-k="drill"]' : null },
  { ic:'b_belt', t:tr`<b>벨트</b>를 고르고 용광로의 <b>흰 화살표 앞 칸</b>부터 <b>허브</b>까지 마우스를 누른 채 드래그하세요. 벨트 방향은 드래그 방향으로 맞춰져요.`,
    done:() => (S.stats.hub.iron_plate || 0) >= 1, target:beltSpot,
    hl:() => tool !== 'belt' ? '[data-a="hot"][data-k="belt"]' : null },
  { info:true, btn:tr`다음`, ic:'b_belt',
    t:tr`<b>벨트 요령</b><br>· 잘못 놓았으면 <kbd>Ctrl</kbd>+<kbd>Z</kbd>로 <b>되돌리기</b>, 우클릭으로 <b>철거</b>(재료는 돌려받아요)<br>· 벨트 위에서 <kbd>F</kbd>를 누르면 지나가는 물건을 <b>주워요</b><br>· 벨트끼리 겹치면 <b>지하 벨트</b>로 밑으로 지나가게 하세요` },
  { info:true, btn:tr`다음`, ic:'coal',
    t:tr`<b>연료도 자동으로!</b><br>석탄 광맥에 채굴기를 하나 더 놓고, 벨트로 용광로 <b>옆면</b>에 연결하면 연료가 알아서 들어가요.<br>벨트에 여러 물건이 섞이면 <b>분배기 필터</b>로 골라 보낼 수 있어요.` },
  { ic:'coin', t:tr`철판이 <b>허브 창고</b>에 들어왔어요! <b>[허브]</b> 탭에서 수량을 정하고 <b>판매</b>해 보세요.`,
    enter:openTab('hub'), done:() => (S.stats.earned || 0) >= 10, goal:() => [Math.floor(S.stats.earned || 0), 10],
    hl:() => tab !== 'hub' ? '[data-a="tab"][data-k="hub"]' : '[data-a="hubSell"]' },
  { info:true, btn:tr`다음`, ic:'coin',
    t:tr`<b>특가</b><br>가끔 위쪽에 <b>특가</b>가 떠요. 정해진 시간 동안 그 물건을 <b>1.5~3배</b> 비싸게 팔 수 있어요. 허브 창고에 쌓아 뒀다가 특가 때 팔면 이득!` },
  { ic:'b_drill', t:tr`<b>[강화]</b> 탭을 열어 보세요. 번 돈으로 벨트·채굴·제작 속도와 작업 반경을 올릴 수 있어요.`,
    done:() => tab === 'upg', hl:() => '[data-a="tab"][data-k="upg"]' },
  { ic:'sign', t:tr`<kbd>M</kbd>을 누르거나 위쪽 <b>[지도]</b> 버튼으로 <b>큰 지도</b>를 열어 보세요. 지도를 클릭하면 그곳으로 길 안내 화살표가 떠요.`,
    done:() => TF.map, hl:() => '[data-a="map"]' },
  { ic:'chip', t:tr`<kbd>T</kbd>를 누르거나 위쪽 <b>[통계]</b> 버튼으로 <b>통계 창</b>을 열어 보세요. 분당 생산량과 수입을 보고 어디가 막혔는지 찾을 수 있어요.`,
    done:() => TF.stats, hl:() => '[data-a="stats"]' },
  { info:true, btn:tr`튜토리얼 끝내기`, ic:'chip',
    t:tr`<b>기초 끝! 이제 진짜 공장장이에요.</b><br>· 땅을 사서(어두운 땅의 팻말) <b>광산</b>을 차지하세요<br>· 연구: 목재 → 구리 → <b>전기</b> → 조립기 → 반도체 순으로 가요<br>· [업적]을 달성하면 <b>칭호</b>와 보상을 받아요<br>· [꾸미기]로 바닥·장식을 깔아 공장을 예쁘게!` },
];
const tutStep = () => (S.tut && !S.tut.done) ? TUT[S.tut.i] : null;
function stepDone(st) { if (st.done) return st.done(); const [a, b] = st.goal(); return a >= b; }
function tutEnter() { const st = tutStep(); if (st && st.enter) st.enter(); uiDirty = true; }
function tutNext() {
  S.tut.i++;
  if (S.tut.i >= TUT.length) { S.tut.done = true; toast(tr`튜토리얼 완료! 이제 자유롭게 공장을 키워 보세요`); }
  tutEnter();
}
function tutTick() {
  let g = 0, st;
  while ((st = tutStep()) && !st.info && stepDone(st) && g++ < 20) { toast(tr`완료!`); tutNext(); }
}
function tutTarget() {
  const st = tutStep();
  if (!st || !st.target) return null;
  const t = st.target();
  return t ? [t[0], t[1], t[2] || 1, t[3] || 1] : null;
}
function applyHighlight() {
  document.querySelectorAll('.hl').forEach(el => el.classList.remove('hl'));
  const st = tutStep(), sel = st && st.hl && st.hl();
  if (sel) document.querySelectorAll(sel).forEach(el => el.classList.add('hl'));
}
function drawPointer(c) {
  const t = tutTarget() || (S.wp ? [S.wp.x, S.wp.y, 1, 1] : null);
  if (!t) return;
  const n = Z(), ts = tsz(), [x, y, w, h] = t;
  const px = sx(x + w / 2), py = sy(y + h / 2);
  const bounce = (Math.floor(S.time * 4) % 2) * 2 * n;
  if (px > 0 && px < CW && py > 0 && py < CH) {
    brackets(x, y, w, h, '#feae34', Math.floor(S.time * 4) % 2);
    c.drawImage(SP.pointer, px - 8 * n, sy(y) - 16 * n - bounce, ts, ts);
  } else {
    const m = 60 * dpr, ex = Math.min(CW - m, Math.max(m, px)), ey = Math.min(CH - m, Math.max(m, py));
    const ang = Math.round((Math.atan2(py - ey, px - ex) - Math.PI / 2) / (Math.PI / 4)) * (Math.PI / 4);
    const s = 16 * Math.max(2, n);
    c.save(); c.translate(ex, ey); c.rotate(ang); c.drawImage(SP.pointer, -s / 2, -s + bounce, s, s); c.restore();
  }
}
function renderGoal() {
  const st = tutStep();
  if (st) {
    let h = tr`<div class="g1"><img src="${icon('b_assembler')}">튜토리얼<span class="n">${S.tut.i + 1} / ${TUT.length}</span></div>
      <div class="tip"><div class="slot ic"><img src="${icon(st.ic)}"></div><div>${st.t}</div></div>`;
    if (st.goal) { const [a, b] = st.goal(); h += `<div class="bar"><i style="width:${Math.min(100, a / b * 100)}%"></i></div><div class="prog">${Math.min(a, b)} / ${b}</div>`; }
    else if (st.prog && st.prog()) h += `<div class="prog" style="margin-top:6px">${st.prog()}</div>`;
    h += tr`<div class="row">${st.info ? `<span class="btn pri" data-a="tutnext">${st.btn}</span>` : st.next ? tr`<span class="btn" data-a="tutnext">다음</span>` : ''}${st.target ? tr`<span class="btn" data-a="tutgo">위치 보기</span>` : ''}
      <span class="btn sm" style="margin-left:auto" data-a="tutskip">건너뛰기</span></div>`;
    $('#goal').innerHTML = h; return;
  }
  const g = GOALS[S.goal || 0];
  const tip = TIPS.find(x => !x.done());
  let tipText = tip && tip.t;
  if (!tipText) {
    const next = RESEARCH.find(r => !S.research[r.id] && r.req.every(has));
    tipText = S.rs ? tr`연구 진행 중… 끝나면 새 건물과 레시피가 열려요.`
      : next ? tr`다음 연구: <b>${next.n}</b> (${next.d})` : tr`<b>정밀 조립기</b>로 반도체 칩을 만들어 허브로 보내세요!`;
  }
  if (!g) {
    $('#goal').innerHTML = tr`<div class="g1"><img src="${icon('station')}">모든 목표 달성!</div><div class="tip"><div>우주 정거장까지 완성한 전설의 공장장! 로켓을 계속 쏘아 올려 우주 기술을 키워 보세요.</div></div>`;
    return;
  }
  const n = Math.min(g.n, S.stats.hub[g.item] || 0);
  $('#goal').innerHTML = tr`<div class="g1"><img src="${icon(g.item)}">목표 ${(S.goal || 0) + 1}/${GOALS.length}: ${ITEMS[g.item].n} ${g.n}개 허브 납품<span class="n">${n} / ${g.n}</span></div>
    <div class="bar"><i style="width:${n / g.n * 100}%"></i></div><div class="tip"><div>${tipText}</div></div>`;
}

// ============================================================ 건물 정보 창
function openInsp(e) {
  if (e.type === 'hub' || e.type === 'subhub') { tab = 'hub'; $('#panel').classList.remove('hide'); uiDirty = true; }
  inspected = e; $('#insp').style.display = 'block'; renderInsp();
}
// ============================================================ 스킨
const skinIcon = id => { const k = 'skin_' + id; if (!iconCache[k]) iconCache[k] = avatarFrames(id)[2][0].toDataURL(); return iconCache[k]; };
const skinOwned = id => id === 'worker' || (S.skinsOwned || []).includes(id) || (SKINS[id].goal && (S.goal || 0) >= SKINS[id].goal);
function showSkins() {
  let h = tr`<h2><img src="${skinIcon(S.skin || 'worker')}">캐릭터 스킨</h2><p class="muted" style="margin:0 0 6px">돈으로 사거나, 큰 목표를 달성하면 풀려요.</p>`;
  for (const id in SKINS) {
    const s = SKINS[id], own = skinOwned(id), cur = (S.skin || 'worker') === id;
    let btn;
    if (cur) btn = tr`<span class="btn sm pri dis">입는 중</span>`;
    else if (own) btn = tr`<span class="btn sm" data-a="skinUse" data-k="${id}">입기</span>`;
    else if (s.cost) btn = tr`<span class="btn sm ${S.money >= s.cost ? 'pri' : 'dis'}" data-a="skinBuy" data-k="${id}">${fmt(s.cost)}원</span>`;
    else btn = tr`<span class="muted" style="font-size:11px">목표 ${s.goal}개 달성 시</span>`;
    h += `<div class="slotcard" style="padding:5px 8px"><div class="slot"><img src="${skinIcon(id)}" style="${own ? '' : 'filter:brightness(.35)'}"></div>
      <div class="info"><b>${s.n}</b><br><span class="muted">${s.d}</span></div><div class="btns">${btn}</div></div>`;
  }
  showModal(h);
}
// 분배기 필터 고르기 창 (알고 있는 물건만)
function showFiltPicker(i) {
  const nm = [tr`앞`, tr`오른쪽`, tr`왼쪽`][i];
  let h = tr`<h2><img src="${icon('b_splitter')}">${nm} 출구 필터</h2><p class="muted" style="margin:0 0 6px">이 출구로 보낼 물건을 고르세요.</p>
    <div class="row"><span class="btn sm" data-a="setFilt" data-n="${i}" data-k="">필터 없음 (아무거나)</span></div>`;
  for (const [cat, list] of CATS) {
    const ks = list.filter(known);
    if (ks.length) h += `<div class="sec">${cat}</div><div class="grid">${ks.map(k => slot(k, null, 'pick', `data-a="setFilt" data-n="${i}" data-k="${k}"`)).join('')}</div>`;
  }
  showModal(h, tr`취소`);
}
// 요청 상자: 받고 싶은 물건 고르기
function showWantPicker() {
  let h = tr`<h2><img src="${icon('b_rchest')}">요청할 물건</h2><p class="muted" style="margin:0 0 6px">드론이 공급 상자에서 이 물건을 가져와요.</p>
    <div class="row"><span class="btn sm" data-a="setWant" data-k="">요청 안 함</span></div>`;
  for (const [cat, list] of CATS) {
    const ks = list.filter(known);
    if (ks.length) h += `<div class="sec">${cat}</div><div class="grid">${ks.map(k => slot(k, null, 'pick', `data-a="setWant" data-k="${k}"`)).join('')}</div>`;
  }
  showModal(h, tr`취소`);
}

// ============================================================ 통계 창
function showStats() {
  TF.stats = true;
  const m1 = statRate('money', 60), m10 = statRate('money', 600);
  const prod = statRate('prod', 60), hub = statRate('hub', 60);
  // 10초 단위 수입 막대 (최근 10분)
  const now = Math.floor(S.time / 10), bars = [];
  for (let t = now - 59; t <= now; t++) { const b = STAT.b.find(x => x.t === t); bars.push(b ? b.money : 0); }
  const mx = Math.max(1, ...bars);
  let h = tr`<h2><img src="${icon('coin')}">공장 통계</h2>
    <div class="row" style="margin:0"><span>분당 수입 (최근 1분)</span><b class="money" style="margin-left:auto">${fmt(m1)}원</b></div>
    <div class="row" style="margin:0"><span>분당 수입 (최근 10분 평균)</span><b class="money" style="margin-left:auto">${fmt(m10)}원</b></div>
    <div class="chart">${bars.map(v => tr`<i style="height:${Math.round(v / mx * 100)}%" title="${fmt(v)}원"></i>`).join('')}</div>
    <div class="muted" style="font-size:11px;display:flex"><span>10분 전</span><span style="margin-left:auto">지금</span></div>`;
  const row = (o, title) => {
    const ks = Object.keys(o).filter(k => o[k] > 0).sort((a, b) => o[b] - o[a]).slice(0, 12);
    if (!ks.length) return tr`<div class="sec">${title}</div><div class="muted">아직 기록이 없어요</div>`;
    const top = o[ks[0]];
    return `<div class="sec">${title}</div>` + ks.map(k => tr`<div class="srow">${ii(k)}<span class="nm">${ITEMS[k].n}</span>
      <span class="sbar"><i style="width:${o[k] / top * 100}%"></i></span><b>${o[k] >= 10 ? Math.round(o[k]) : o[k].toFixed(1)}</b><span class="muted">/분</span></div>`).join('');
  };
  h += `<div class="cols"><div>${row(prod, tr`분당 생산량 (최근 1분)`)}</div><div>${row(hub, tr`분당 허브 납품 (최근 1분)`)}</div></div>`;
  let cap = 0, dem = 0; for (const n of nets) { cap += n.cap; dem += n.dem; }
  const cnt = {}; for (const e of S.ents) if (BDEF[e.type].item && e.type !== 'belt' && e.type !== 'deco') inc(cnt, e.type);
  h += tr`<div class="sec">전력</div><div class="row" style="margin:0">전력망 ${nets.length}개 · 발전 ${cap}W / 사용 ${dem}W ${dem > cap ? tr`<b class="warn">(전기 부족!)</b>` : ''}</div>
    <div class="sec">건물 수</div><div class="grid">${Object.keys(cnt).map(t => slot(BDEF[t].item || 'hub', cnt[t], 'sm')).join('')}</div>
    <p class="muted" style="font-size:11px">생산량이 많은데 납품이 적으면 중간에 벨트가 막혔거나 기계가 모자란 거예요.</p>`;
  showModal(`<div class="stats">${h}</div>`);
}

// ============================================================ 업적 창
function showAchs() {
  const done = ACH.filter(a => S.ach[a.id]).length;
  let h = tr`<h2><img src="${icon('chip')}">업적 · 칭호 <span class="muted" style="margin-left:auto;font-size:12px">${done} / ${ACH.length}</span></h2>
    <p class="muted" style="margin:0 0 6px">달성한 업적의 칭호를 골라 이름 앞에 달 수 있어요.</p><div class="achlist">`;
  for (const a of ACH) {
    const ok = !!S.ach[a.id], [cur, goal] = a.p(S), cur2 = Math.min(cur, goal);
    h += tr`<div class="slotcard ${ok ? '' : 'locked'}" style="padding:5px 8px"><div class="info"><b>${ok ? '' : tr`[잠김] `}${a.n}</b> <span class="muted">— ${a.d}</span><br>
      칭호 <b>[${a.title}]</b>${a.m ? tr` · 보상 ${fmt(a.m)}원` : ''}
      ${ok ? '' : `<div class="bar" style="margin:3px 0 0"><i style="width:${cur2 / goal * 100}%"></i></div><span class="muted" style="font-size:11px">${fmt(cur2)} / ${fmt(goal)}</span>`}</div>
      <div class="btns">${ok ? (S.title === a.id ? tr`<span class="btn sm pri dis">다는 중</span>` : tr`<span class="btn sm" data-a="setTitle" data-k="${a.id}">칭호 달기</span>`) : ''}</div></div>`;
  }
  h += `</div>${S.title ? tr`<div class="row"><span class="btn sm" data-a="setTitle" data-k="">칭호 떼기</span></div>` : ''}`;
  showModal(h);
}

// ============================================================ 큰 지도
function showMap() {
  TF.map = true;
  const s = Math.max(2, Math.min(5, Math.floor(Math.min(innerWidth - 80, (innerHeight - 160) * 1.25) / W)));
  showModal(tr`<h2><img src="${icon('sign')}">지도 <span class="muted" style="margin-left:auto;font-size:11px">클릭하면 길 안내 · 노란 네모: 광산 · 하늘색: 허브</span></h2>
    <canvas id="bigmap" width="${W * s}" height="${H * s}" style="width:${W * s}px;height:${H * s}px;cursor:crosshair;display:block"></canvas>
    <div class="row">${S.wp ? tr`<span class="btn sm" data-a="clearWp">길 안내 끄기</span>` : ''}<span class="muted" style="font-size:11px">빨간 점: 나 · 노란 점: 목적지 · 어두운 곳: 아직 안 산 땅</span></div>`);
  const cvb = $('#bigmap'), g = cvb.getContext('2d');
  drawMap(g, s);
  cvb.onpointerdown = ev => {
    const r = cvb.getBoundingClientRect();
    const x = Math.floor((ev.clientX - r.left) / s), y = Math.floor((ev.clientY - r.top) / s);
    if (!inMap(x, y)) return;
    S.wp = { x, y }; closeModal();
    toast(tr`길 안내를 시작해요 (${Math.round(Math.hypot(x - S.av.x, y - S.av.y))}칸)`);
  };
}

// ============================================================ 꾸미기 창
function showDecos() {
  let h = tr`<h2><img src="${icon('deco:flower')}">꾸미기</h2><p class="muted" style="margin:0 0 6px">돈을 내고 설치해요. 철거하면 돈을 돌려받아요. 바닥은 건물 밑에도 깔 수 있어요.</p>
    <div class="sec">바닥 (드래그로 칠하기 · 우클릭: 지우기)</div><div class="grid">`;
  for (const k in FLOORS) h += tr`<div class="deco ${tool === 'floor:' + k ? 'sel' : ''}" data-a="decoTool" data-k="floor:${k}"><img src="${icon('floor:' + k)}"><span>${FLOORS[k].n}</span><span class="money">${FLOORS[k].cost}원</span></div>`;
  h += tr`<div class="deco ${tool === 'floor:erase' ? 'sel' : ''}" data-a="decoTool" data-k="floor:erase"><img src="${icon('floor:erase')}"><span>지우개</span><span class="muted">환불</span></div></div>
    <div class="sec">장식</div><div class="grid">`;
  for (const k in DECOS) h += tr`<div class="deco ${tool === 'deco:' + k ? 'sel' : ''}" data-a="decoTool" data-k="deco:${k}" title="${DECOS[k].d || ''}"><img src="${icon('deco:' + k)}"><span>${DECOS[k].n}</span><span class="money">${fmt(DECOS[k].cost)}원</span></div>`;
  h += tr`</div><p class="muted" style="font-size:11px">고른 뒤 맵을 클릭하세요. <kbd>Q</kbd>/<kbd>Esc</kbd>로 내려놓기.</p>`;
  showModal(h);
}
function closeInsp() { inspected = null; $('#insp').style.display = 'none'; }
// 상자: 아이템마다 개수를 정해서 넣기 / 꺼내기
function chestRows(e) {
  const free = chestCap() - sum(e.inv);
  const put = ITEM_ORDER.filter(k => count(k) > 0 && !ITEMS[k].b && accept(e, k, true));
  const got = ITEM_ORDER.filter(k => e.inv[k] > 0);
  let h = '';
  if (put.length) {
    if (free <= 0) h += tr`<p class="desc warn">상자가 가득 찼어요 (${chestCap()} / ${chestCap()})</p>`;
    else h += tr`<div class="sec">넣기 — 넣을 개수를 정하세요 (남은 칸 ${free})</div>` + put.map(k => {
      const mx = Math.min(count(k), free);
      return `<div class="row"><img src="${icon(k)}"><span style="min-width:72px">${ITEMS[k].n} <span class="muted">${count(k)}</span></span>`
        + tr`${qtyInput('chIn_' + k, mx)}<span class="btn sm pri" data-a="chestPut" data-k="${k}">넣기</span>`
        + tr`<span class="btn sm" data-a="chestPut" data-k="${k}" data-n="${mx}">최대 ${mx}</span></div>`;
    }).join('');
  }
  if (got.length) h += tr`<div class="sec">꺼내기</div>` + got.map(k =>
    `<div class="row"><img src="${icon(k)}"><span style="min-width:72px">${ITEMS[k].n} <span class="muted">${e.inv[k]}</span></span>`
    + tr`${qtyInput('chOut_' + k, e.inv[k])}<span class="btn sm" data-a="chestTake" data-k="${k}">꺼내기</span></div>`).join('');
  return h;
}
function renderInsp() {
  const e = inspected;
  if (!e || !S.ents.includes(e)) { closeInsp(); return; }
  const d = BDEF[e.type], near = e.type === 'hub' || e.type === 'subhub' || entInReach(e);
  let h = `<div class="ih"><img src="${icon(d.item || 'hub')}">${d.n}<span class="x btn sm" data-a="close">X</span></div><p class="desc">${d.d}</p>`;
  const prog = r => tr`<div class="row"><span class="lbl">진행</span><div class="pbar"><i style="width:${r ? Math.min(100, e.prog / r * 100) : 0}%"></i></div></div>`;
  const insertBtns = () => {
    if (!near) return '';
    const ks = ITEM_ORDER.filter(k => count(k) > 0 && !ITEMS[k].b && accept(e, k, true));
    return ks.length ? tr`<div class="row"><span class="lbl">넣기</span>${ks.map(k => `<span class="btn sm" data-a="ins" data-k="${k}" title="${ITEMS[k].n}"><img src="${icon(k)}"> ${count(k)}</span>`).join('')}</div>` : '';
  };
  const outRow = () => tr`<div class="row"><span class="lbl">결과</span>${slots(e.out)}${sum(e.out) && near ? tr`<span class="btn sm" data-a="take">꺼내기</span>` : ''}</div>`;
  const powerRow = () => {
    if (!d.power) return '';
    const n = e._net;
    if (!n) return tr`<p class="desc warn">! 전기가 연결되지 않았어요. 근처(5×5 안)에 전봇대를 세우세요.</p>`;
    return tr`<div class="row"><span class="lbl">전력</span><div class="pbar"><i style="width:${n.ratio * 100}%;background:#fee761"></i></div><span class="muted">${Math.round(n.ratio * 100)}% · ${Math.round(d.power * powMul())}W</span></div>`;
  };
  switch (e.type) {
    case 'hub': case 'subhub':
      h += tr`<div class="row"><span class="lbl">창고</span><span>${sum(S.hub)}개</span></div><div class="row"><span class="btn pri" data-a="tab" data-k="hub">허브 창고 열기</span></div>`; break;
    case 'ubelt': {
      const p = e.pair && byId.get(e.pair);
      h += tr`<div class="row"><span class="lbl">종류</span><span>${e.mode === 'out' ? tr`출구` : tr`입구`}</span></div>`;
      h += p ? tr`<div class="row"><span class="lbl">연결</span><span>${ubeltDist(e)}칸 떨어진 ${e.mode === 'out' ? tr`입구` : tr`출구`}와 연결됨</span></div>`
        : tr`<p class="desc warn">! 짝이 없어요. 같은 방향으로 ${UBELT_MAX}칸 안에 지하 벨트를 하나 더 놓으세요.</p>`;
      if (e.mode === 'in') h += tr`<div class="row"><span class="lbl">지하</span><span>${e.q.length}개 이동 중</span></div>`;
      break;
    }
    case 'belt':
      h += tr`<div class="row"><span class="lbl">운반</span>${e.items.length ? e.items.map(i => slot(i.id, null, 'sm')).join('') : tr`<span class="muted">비어 있음</span>`}
        ${e.items.length && near ? tr`<span class="btn sm" data-a="pickBelt">물건 줍기 (F)</span>` : ''}</div>
        <p class="desc">벨트 위에 마우스를 올리고 <kbd>F</kbd>를 누르고 있으면 지나가는 벨트의 물건을 계속 주워요.</p>`; break;
    case 'drill': case 'edrill': case 'pump': {
      const t = resType(e.x, e.y), r = t && RESDEF[t].id, a = amtAt(e.x, e.y);
      h += tr`<div class="row"><span class="lbl">자원</span>${r ? slot(r, null, 'sm') + ITEMS[r].n : tr`<span class="warn">자원이 바닥났어요</span>`}${r ? `<span class="muted" style="margin-left:auto">${a === Infinity ? tr`무한 (광산)` : tr`남은 양 ` + a}</span>` : ''}</div>`;
      h += powerRow() + prog(d.rate) + outRow(); break;
    }
    case 'treefarm':
      h += prog(d.rate) + outRow(); break;
    case 'generator': {
      const n = e._net;
      h += tr`<div class="row"><span class="lbl">연료</span>${slots(e.fuelStock)}</div>
        <div class="row"><span class="lbl">상태</span><span>${e.working ? tr`발전 중` : sum(e.fuelStock) || e.energy > 0 ? tr`대기 (전기 수요 없음)` : tr`<span class="warn">연료 없음</span>`}</span></div>
        ${n ? tr`<div class="row"><span class="lbl">전력망</span><span class="muted">공급 ${n.cap}W / 수요 ${n.dem}W</span></div>` : tr`<p class="desc warn">! 근처에 전봇대가 없어요.</p>`}${insertBtns()}`;
      break;
    }
    case 'pole': {
      const n = e._net;
      h += n ? tr`<div class="row"><span class="lbl">전력망</span><span>공급 ${n.cap}W / 수요 ${n.dem}W</span></div><div class="row"><span class="lbl">연결</span><span>건물 ${n.mem.length}개 · 전봇대 ${n.poles.length}개</span></div>` : '';
      break;
    }
    case 'solar': h += tr`<div class="row"><span class="lbl">발전</span><span>${Math.round(d.gen * genMul())}W</span></div>${e._net ? '' : tr`<p class="desc warn">! 근처에 전봇대가 없어요.</p>`}`; break;
    case 'furnace': case 'furnace2': case 'furnace3': {
      const k = firstKey(e.inv), r = k && furnRecipe(e, k);
      h += tr`<div class="sec" style="margin-top:0">굽기 선택 (고르면 그 재료만 받아요)</div><div class="row">
        <span class="btn sm ${e.frec ? '' : 'pri'}" data-a="frec" data-k="">자동</span>
        ${furnList(e).map(f => `<span class="btn sm ${e.frec === f.out ? 'pri' : ''}" data-a="frec" data-k="${f.out}" title="${ITEMS[f.in].n} ${f.n} → ${ITEMS[f.out].n}"><img src="${icon(f.in)}">&gt;<img src="${icon(f.out)}"></span>`).join('')}</div>`;
      if (d.fuel) h += tr`<div class="row"><span class="lbl">연료</span>${slots(e.fuelStock)}<span class="muted" style="font-size:11px">남은 연소 ${Math.max(0, e.fuel).toFixed(1)}회</span></div>`;
      h += powerRow() + tr`<div class="row"><span class="lbl">재료</span>${slots(e.inv)}</div>${prog(r && r.t)}${outRow()}${insertBtns()}`;
      if (d.fuel && !sum(e.fuelStock) && e.fuel <= 0) h += tr`<p class="desc warn">! 연료가 없어요 (석탄 또는 나무)</p>`;
      break;
    }
    case 'sawmill': case 'assembler': case 'precision': case 'refinery': case 'efab': {
      if (e.type === 'assembler' || e.type === 'precision' || e.type === 'efab') {
        const list = Object.keys(MREC).filter(id => MREC[id].m === e.type && has(MREC[id].req));
        h += tr`<div class="sec" style="margin-top:0">레시피 선택</div><div class="row">${list.map(id =>
          `<span class="btn sm ${e.recipe === id ? 'pri' : ''}" data-a="rec" data-k="${id}"><img src="${icon(id)}"> ${ITEMS[id].n}</span>`).join('') || tr`<span class="muted">해금된 레시피가 없어요</span>`}</div>`;
      }
      const r = recipeOf(e);
      if (r) {
        h += tr`<div class="row"><span class="lbl">필요</span>${Object.keys(r.in).map(k => slot(k, r.in[k], 'sm')).join('')}<span class="arrow">&gt;</span>${Object.keys(r.out).map(k => slot(k, r.out[k], 'sm')).join('')}<span class="muted">${r.t}초</span></div>`;
        h += powerRow() + tr`<div class="row"><span class="lbl">재료</span>${slots(e.inv)}</div>${prog(r.t)}${outRow()}${insertBtns()}`;
      }
      break;
    }
    case 'launchpad': {
      const pl = Object.keys(PAYLOAD).find(p => e.inv[p]);
      h += powerRow() + tr`<div class="row"><span class="lbl">로켓</span>${e.inv.rocket ? slot('rocket', null, 'sm') + ITEMS.rocket.n : tr`<span class="muted">비어 있음</span>`}</div>
        <div class="row"><span class="lbl">탑재물</span>${pl ? slot(pl, null, 'sm') + ITEMS[pl].n + tr` <span class="money">(별 조각 +${PAYLOAD[pl]})</span>` : tr`<span class="muted">비어 있음</span>`}</div>`;
      if (e.lt != null) h += tr`<div class="row"><span class="lbl">상태</span><b class="money">발사!</b></div>`;
      else if (e.inv.rocket && pl) h += tr`<div class="row"><span class="lbl">발사까지</span><div class="pbar"><i style="width:${(e.cd || 0) / LAUNCH_CD * 100}%;background:#e43b44"></i></div><span class="muted">${Math.ceil(LAUNCH_CD - (e.cd || 0))}초</span></div>`;
      h += tr`<div class="row"><span class="lbl">보상</span>${Object.keys(PAYLOAD).map(p => slot(p, null, 'sm') + `<span class="muted">${ii('star')}${PAYLOAD[p]}</span>`).join(' ')}</div>
        <div class="row"><span class="lbl">기록</span><span>발사 ${S.stats.launch || 0}번 · 별 조각 ${fmt(S.stars || 0)}개 보유</span></div>
        <p class="desc">벨트나 손으로 로켓 1개와 탑재물 1개를 넣으면 ${LAUNCH_CD}초 뒤 발사돼요. 별 조각은 [강화] 탭 → 우주 기술에 써요.</p>`;
      h += insertBtns();
      if (near && sum(e.inv) && e.lt == null) h += tr`<div class="row"><span class="btn sm" data-a="take">모두 꺼내기</span></div>`;
      break;
    }
    case 'droneport': {
      const mine = S.drones.filter(d => d.port === e.id).length;
      h += powerRow() + tr`<div class="row"><span class="lbl">드론</span><span>${portDrones() - mine} / ${portDrones()}대 쉬는 중 · 반경 ${PORT_RANGE}칸</span></div>
        <p class="desc">반경 안의 <b>요청 상자</b>가 원하는 물건을 <b>공급 상자</b>에서 가져다줘요. 한 번에 ${droneCap()}개씩 날라요.</p>`;
      break;
    }
    case 'deco':
      if (e.v === 'sign') h += tr`<div class="row"><span class="lbl">글씨</span><input class="txt" id="signText" maxlength="14" value="${esc(e.text || '')}" style="flex:1"><span class="btn sm pri" data-a="signSave">적용</span></div>`;
      h += tr`<div class="row"><span class="lbl">환불</span><span>철거하면 ${fmt(DECOS[e.v].cost)}원을 돌려받아요</span></div>`;
      break;
    case 'rchest': case 'pchest': case 'chest':
      if (e.type === 'rchest') {
        const w = e.want;
        h += tr`<div class="sec" style="margin-top:0">요청 (드론이 가져와요)</div><div class="row"><span class="lbl">물건</span>${w ? slot(w.item, null, 'sm') + ITEMS[w.item].n : tr`<span class="muted">없음</span>`}
          <span class="btn sm" style="margin-left:auto" data-a="wantPick">바꾸기</span></div>
          ${w ? tr`<div class="row"><span class="lbl">개수</span><input class="num" type="number" min="1" max="${chestCap()}" value="${w.n}" id="wantN"><span class="btn sm" data-a="wantN">적용</span><span class="muted">개까지 채워요</span></div>` : ''}`;
      }
      if (e.type === 'pchest') h += tr`<p class="desc" style="margin-top:0">드론 기지 반경 안이면 여기 든 물건을 드론이 가져가요.</p>`;
      h += tr`<div class="row"><span class="lbl">보관</span><div class="grid">${slots(e.inv)}</div></div>
        <div class="row"><span class="lbl"></span><span class="muted">${sum(e.inv)} / ${chestCap()}</span></div>
        <div class="row"><span class="lbl">출구</span><span class="btn sm ${e.noOut ? '' : 'pri'}" data-a="chestOut">${e.noOut ? tr`내보내기 꺼짐` : tr`앞으로 내보내는 중`}</span></div>`;
      if (near) h += tr`<div class="row"><span class="lbl"></span>${sum(e.inv) ? tr`<span class="btn sm" data-a="take">모두 꺼내기</span>` : ''}<span class="btn sm" data-a="chestAll">인벤토리 자원 전부 넣기</span></div>` + chestRows(e);
      break;
    case 'splitter': {
      const f = e.filt || [null, null, null];
      h += tr`<div class="sec" style="margin-top:0">출구 필터 (고른 물건만 그쪽으로)</div>`;
      [tr`앞`, tr`오른쪽`, tr`왼쪽`].forEach((nm, i) => {
        h += tr`<div class="row"><span class="lbl">${nm}</span>${f[i] ? slot(f[i], null, 'sm') + tr`<span>${ITEMS[f[i]].n}만</span>` : tr`<span class="muted">아무거나 (필터 없음)</span>`}
          <span class="btn sm" style="margin-left:auto" data-a="filtPick" data-n="${i}">바꾸기</span>${f[i] ? tr`<span class="btn sm" data-a="setFilt" data-n="${i}" data-k="">해제</span>` : ''}</div>`;
      });
      h += tr`<p class="desc">필터에 맞는 물건은 그 출구로만 가고, 나머지는 필터 없는 출구로 번갈아 가요. 앞이 조립기면 조립기가 받을 수 있는 물건만 들어가요.</p>`;
      h += tr`<div class="row"><span class="lbl">버퍼</span>${e.buf.length ? e.buf.map(k => slot(k, null, 'sm')).join('') : tr`<span class="muted">비어 있음</span>`}</div>`;
      break;
    }
  }
  if (!near) h += tr`<p class="desc warn">너무 멀어요. 가까이 가야 넣고 뺄 수 있어요.</p>`;
  if (d.noRot) h += tr`<div class="row" style="margin-top:10px"><span class="btn sm" data-a="del">철거 (우클릭)</span></div>`;
  else if (e.type !== 'hub') h += tr`<div class="row" style="margin-top:10px"><span class="btn sm" data-a="rot">회전 (R)</span><span class="btn sm" data-a="del">철거 (우클릭)</span></div>`;
  const el = $('#insp');
  el.innerHTML = h;
  el.style.top = ($('#goal').getBoundingClientRect().bottom + 8) + 'px';
}

function updHover() {
  const { tx, ty } = mouse, el = $('#hover');
  if (!S || demo || !inMap(tx, ty) || !mouse.in) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  const e = entAt(tx, ty), t = resType(tx, ty);
  if (!owned(tx, ty)) {
    const c = chunkOf(tx, ty);
    el.innerHTML = buyable(c) ? tr`<b>살 수 있는 땅</b> · 클릭해서 ${fmt(landPrice())}원에 구매` : tr`<span class="muted">아직 살 수 없는 땅 (내 땅과 붙은 곳부터)</span>`;
  } else if (tool) el.innerHTML = tr`<b>${toolDef(tool).n}</b> ${tool.startsWith('floor:') ? tr`칠하는 중 · 드래그로 칠하기 · 우클릭 지우기` : tr`설치 중 · 클릭/드래그: 설치 · <b>R</b> 회전`} · <b>Q</b>/Esc 내려놓기`;
  else if (e && e.type === 'ubelt') el.innerHTML = tr`<b>지하 벨트 (${e.mode === 'out' ? tr`출구` : tr`입구`})</b> · ${e.pair ? tr`노란 점선이 땅속 길이에요` : tr`<span style="color:#ff8a80">짝 없음</span>`} · 우클릭 철거`;
  else if (e && e.type === 'belt') el.innerHTML = tr`<b>컨베이어 벨트</b> · <b>F</b> 물건 줍기 · 클릭: 정보 · <b>R</b> 회전 · 우클릭 철거`;
  else if (e) el.innerHTML = tr`<b>${BDEF[e.type].n}</b> · 클릭: 정보 · ${e.type !== 'hub' ? tr`<b>R</b> 회전 · <b>Q</b> 같은 건물 선택 · 우클릭 철거` : tr`창고·판매`}`;
  else if (t) {
    const a = amtAt(tx, ty), r = RESDEF[t];
    el.innerHTML = `${ii(r.id)} <b>${r.n}</b> · ${a === Infinity ? tr`<span style="color:#ffd84a">무한 (광산)</span>` : tr`남은 양 ` + a} · ${r.t > 0 ? tr`꾹 눌러서 채집` : tr`펌프잭으로만 채취`}${tileInReach(tx, ty) ? '' : tr` · <span style="color:#ff8a80">너무 멀어요</span>`}`;
  } else el.innerHTML = tr`<span class="muted">WASD 이동 · 휠 확대/축소 · E 패널 · 1~9 건물</span>`;
}
