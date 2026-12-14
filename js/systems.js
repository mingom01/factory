'use strict';
// ============================================================ 되돌리기 (Ctrl+Z)
// 한 번의 클릭·드래그 = 한 묶음. 묶음 단위로 거꾸로 되돌린다.
const undoStack = [];
let undoGroup = null, undoMute = false;
function undoBegin() { undoGroup = []; undoStack.push(undoGroup); if (undoStack.length > 60) undoStack.shift(); }
function undoEnd() { if (undoGroup && !undoGroup.length) undoStack.pop(); undoGroup = null; }
function undoRec(a) {
  if (undoMute || demo) return;
  if (!undoGroup) { undoBegin(); undoRec(a); undoGroup = null; return; }
  undoGroup.push(a);
}
function undo() {
  while (undoStack.length && !undoStack[undoStack.length - 1].length) undoStack.pop();
  const g = undoStack.pop();
  if (!g) { toast(tr`되돌릴 게 없어요`); return; }
  undoMute = true;
  let ok = 0;
  for (const a of g.slice().reverse()) if (undoOne(a)) ok++;
  undoMute = false;
  toast(ok ? tr`되돌렸어요 (${ok}개)` : tr`되돌릴 수 없어요 (자리가 막혔거나 재료가 부족해요)`);
  uiDirty = true;
}
function undoOne(a) {
  const e = a.id != null ? byId.get(a.id) : null;
  switch (a.t) {
    case 'place': if (!e) return false; removeEnt(e, true); return true;
    case 'rot': if (!e) return false; e.dir = a.dir; return true;
    case 'tier': {
      if (!e) return false;
      const want = a.old > 1 ? 'b_belt' + a.old : 'b_belt';
      if (count(want) <= 0) return false;
      takeInv(want); addInv(entItem(e));
      if (a.old > 1) e.tier = a.old; else delete e.tier;
      e.dir = a.dir; return true;
    }
    case 'remove': {
      const s = a.snap, bt = baseType(s.tool), d = BDEF[bt];
      for (let y = s.y; y < s.y + (d.h || 1); y++) for (let x = s.x; x < s.x + (d.w || 1); x++)
        if (!owned(x, y) || entAt(x, y)) return false;
      if (bt === 'deco') { const c = DECOS[s.extra.v].cost; if (S.money < c) return false; S.money -= c; }
      else { if (count(s.item) <= 0) return false; takeInv(s.item); }
      spawnEnt(s.tool, s.x, s.y, s.dir, s.extra);
      return true;
    }
    case 'floor': {
      const cost = id => id ? FLOORS[id].cost : 0;
      S.money += cost(a.now) - cost(a.old);
      if (a.old) S.floor[a.i] = a.old; else delete S.floor[a.i];
      return true;
    }
  }
  return false;
}

// ============================================================ 통계 (10초 단위 기록, 최근 10분)
const STAT = { b:[], cur:null };
function resetStats() { STAT.b = []; STAT.cur = null; }
function statAdd(kind, k, n) {
  if (demo || !S) return;
  const t = Math.floor(S.time / 10);
  if (!STAT.cur || STAT.cur.t !== t) {
    STAT.cur = { t, prod:{}, hub:{}, money:0 };
    STAT.b.push(STAT.cur);
    while (STAT.b.length > 61) STAT.b.shift();
  }
  if (kind === 'money') STAT.cur.money += n;
  else inc(STAT.cur[kind], k, n);
}
// 최근 sec초 동안 합계를 분당으로
function statRate(kind, sec) {
  const now = Math.floor(S.time / 10), from = now - Math.ceil(sec / 10) + 1, out = {};
  let money = 0;
  for (const b of STAT.b) if (b.t >= from && b.t <= now) {
    if (kind === 'money') money += b.money; else for (const k in b[kind]) inc(out, k, b[kind][k]);
  }
  const span = Math.max(10, Math.min(sec, S.time - (STAT.b[0] ? STAT.b[0].t * 10 : S.time)));
  const m = 60 / span;
  if (kind === 'money') return money * m;
  for (const k in out) out[k] *= m;
  return out;
}

// ============================================================ 특가 (일정 시간 동안 판매가 1.5~3배)
function dealMul(k) {
  if (!S || !S.deals) return 1;
  const d = S.deals.find(x => x.item === k && x.until > S.time);
  return d ? d.mul : 1;
}
function dealsTick() {
  const before = S.deals.length;
  S.deals = S.deals.filter(d => d.until > S.time);
  if (S.deals.length !== before) uiDirty = true;
  if (S.time < S.nextDeal || S.deals.length >= 2) return;
  const pool = ITEM_ORDER.filter(k => !ITEMS[k].b && (ITEMS[k].v || 0) >= 2 && known(k) && !S.deals.some(d => d.item === k));
  if (!pool.length) return;
  const made = pool.filter(k => (S.stats.hub[k] || 0) > 0);   // 만들어 본 물건이 더 자주 나옴
  const list = made.length && Math.random() < .7 ? made : pool;
  const item = list[Math.floor(Math.random() * list.length)];
  const mul = Math.round((1.5 + Math.random() * 1.5 + .2 * lvl('deal')) * 10) / 10;
  S.deals.push({ item, mul, until:S.time + 120 + Math.random() * 120 });
  S.nextDeal = S.time + (150 + Math.random() * 150) / (1 + .2 * lvl('deal'));
  toast(tr`특가 시작! ${ITEMS[item].n} 판매가 ×${mul}`); sfx('deal');
  uiDirty = true;
}

// ============================================================ 업적 · 칭호
let achT = 0;
function achTick(dt) {
  achT -= dt;
  if (achT > 0) return;
  achT = 1;
  for (const a of ACH) {
    if (S.ach[a.id]) continue;
    const [cur, goal] = a.p(S);
    if (cur < goal) continue;
    S.ach[a.id] = Date.now();
    if (a.m) earn(a.m);
    showAchPop(a);
  }
}
let achPopT;
function showAchPop(a) {
  const el = document.getElementById('achpop');
  el.innerHTML = tr`<div class="ah">업적 달성!</div><b>${a.n}</b><div class="muted">${a.d}</div>
    <div>칭호 <b class="money">[${a.title}]</b>${a.m ? tr` · 보상 ${fmt(a.m)}원` : ''}</div>`;
  el.classList.add('on'); sfx('ach');
  clearTimeout(achPopT); achPopT = setTimeout(() => el.classList.remove('on'), 4500);
}

// ============================================================ 물류 드론
const DRONE_SPEED = 7, PORT_RANGE = 30;
const droneCap = () => 10 + 5 * lvl('drone'), portDrones = () => 4 + lvl('drone');
let droneT = 0;
const entDist = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
function dronesTick(dt) {
  for (let i = S.drones.length - 1; i >= 0; i--) {
    const d = S.drones[i];
    const tgt = byId.get(d.ph === 'go' ? d.src : d.ph === 'carry' ? d.dst : d.port);
    if (!tgt) {
      if (d.ph === 'back') { if (d.n) inc(S.hub, d.item, d.n); S.drones.splice(i, 1); }
      else d.ph = 'back';
      continue;
    }
    const tx = tgt.x + tgt.w / 2, ty = tgt.y + tgt.h / 2;
    const dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy), step = DRONE_SPEED * (1 + .2 * lvl('drone')) * dt;
    if (dist > step) { d.x += dx / dist * step; d.y += dy / dist * step; continue; }
    d.x = tx; d.y = ty;
    if (d.ph === 'go') {
      const a = Math.min(d.want, tgt.inv[d.item] || 0);
      if (a > 0) { dec(tgt.inv, d.item, a); d.n = a; d.ph = 'carry'; } else d.ph = 'back';
    } else if (d.ph === 'carry') { inc(tgt.inv, d.item, d.n); d.n = 0; d.ph = 'back'; }
    else { if (d.n) inc(S.hub, d.item, d.n); S.drones.splice(i, 1); }
  }
  droneT -= dt;
  if (droneT > 0) return;
  droneT = .5;
  const ports = S.ents.filter(e => e.type === 'droneport');
  if (!ports.length) return;
  const reqs = S.ents.filter(e => e.type === 'rchest' && e.want && e.want.item);
  const provs = S.ents.filter(e => e.type === 'pchest');
  for (const p of ports) {
    if (pwOf(p) <= 0) continue;
    let free = portDrones() - S.drones.filter(d => d.port === p.id).length;
    for (const r of reqs) {
      if (free <= 0) break;
      if (entDist(p, r) > PORT_RANGE) continue;
      const it = r.want.item;
      const coming = S.drones.filter(d => d.dst === r.id && d.item === it && d.ph !== 'back').reduce((s, d) => s + (d.n || d.want), 0);
      const need = r.want.n - (r.inv[it] || 0) - coming;
      if (need <= 0) continue;
      const src = provs.filter(q => (q.inv[it] || 0) > 0 && entDist(p, q) <= PORT_RANGE).sort((a, b) => entDist(a, r) - entDist(b, r))[0];
      if (!src) continue;
      S.drones.push({ port:p.id, x:p.x + .5, y:p.y + .5, ph:'go', src:src.id, dst:r.id, item:it, n:0, want:Math.min(droneCap(), need) });
      free--;
    }
  }
}

// ============================================================ 길 안내 (지도에서 찍은 곳)
function waypointTick() {
  if (S.wp && Math.hypot(S.wp.x + .5 - S.av.x, S.wp.y + .5 - S.av.y) < 1.6) { S.wp = null; toast(tr`목적지에 도착했어요`); }
}

function systemsTick(dt) {
  dealsTick();
  achTick(dt);
  dronesTick(dt);
  waypointTick();
}

// ============================================================ 미니맵
let mmBase = null, mmDirty = true;
const MM_COL = { 1:'#2d7a3f', 2:'#9a9aa8', 3:'#2a2a33', 4:'#c99a7a', 5:'#d77643', 6:'#e3cc8e', 7:'#9a5c45', 8:'#2ce8f5', 9:'#3fd46a', 10:'#141018' };
function buildMinimapBase() {
  mmDirty = false;
  mmBase = newCanvas(W, H);
  const g = mmBase.getContext('2d'), img = g.createImageData(W, H), D = img.data;
  const grass = hex('#4f9143');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tiles[y * W + x], i = (y * W + x) * 4;
    let c = t ? hex(MM_COL[t]) : grass;
    if (inf[y * W + x]) c = c.map(v => Math.min(255, v + 40));
    if (!landOwned[chunkOf(x, y)]) c = c.map(v => v * .45);
    D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
// 지도 그리기: 캔버스 g 에 타일당 s 픽셀로
function drawMap(g, s, viewRect) {
  if (mmDirty || !mmBase) buildMinimapBase();
  g.imageSmoothingEnabled = false;
  g.drawImage(mmBase, 0, 0, W * s, H * s);
  for (const i in S.floor) { g.fillStyle = 'rgba(200,200,210,.55)'; g.fillRect((i % W) * s, ((i / W) | 0) * s, s, s); }
  for (const e of S.ents) {
    g.fillStyle = e.type === 'hub' || e.type === 'subhub' ? '#2ce8f5' : e.type === 'belt' || e.type === 'ubelt' ? '#feae34' : e.type === 'deco' ? '#f6757a' : '#ffffff';
    g.fillRect(e.x * s, e.y * s, e.w * s, e.h * s);
  }
  for (const m of mines) { g.strokeStyle = '#fee761'; g.lineWidth = Math.max(1, s / 2); g.strokeRect((m.x - 1.5) * s, (m.y - 1.5) * s, 3 * s, 3 * s); }
  if (viewRect) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1; g.strokeRect(viewRect[0] * s + .5, viewRect[1] * s + .5, viewRect[2] * s, viewRect[3] * s); }
  if (S.wp) { g.fillStyle = '#fee761'; g.fillRect((S.wp.x - 1) * s, (S.wp.y - 1) * s, 3 * s, 3 * s); }
  const blink = Math.floor(S.time * 3) % 2;
  g.fillStyle = blink ? '#e43b44' : '#ffffff';
  g.fillRect((S.av.x - 1) * s, (S.av.y - 1) * s, Math.max(3, 2 * s), Math.max(3, 2 * s));
}
function renderMinimap() {
  const cvm = document.getElementById('minimap');
  if (!cvm || demo) return;
  const g = cvm.getContext('2d');
  const ts = tsz();
  drawMap(g, 1, [-OX / ts, -OY / ts, CW / ts, CH / ts]);
}
