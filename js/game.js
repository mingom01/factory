'use strict';
// ============================================================ 상태
let S = null, grid = null, demo = true;
let tool = null, rot = 1, tab = 'craft', inspected = null, uiDirty = true;
let mining = null, placing = null, removing = false;
const mouse = { x:0, y:0, tx:0, ty:0, in:false };
const keys = {};
const floaters = [], parts = [];

const has = k => !k || !!S.research[k];
const count = k => S.inv[k] || 0;
const inHub = k => S.hub[k] || 0;
const haveAny = k => count(k) + inHub(k);
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
const dec = (o, k, n = 1) => { o[k] -= n; if (o[k] <= 0) delete o[k]; };
const sum = o => { let s = 0; for (const k in o) s += o[k]; return s; };
const firstKey = o => { for (const k in o) if (o[k] > 0) return k; return null; };
function addInv(k, n = 1) { inc(S.inv, k, n); inc(S.stats.got, k, n); uiDirty = true; }
function takeInv(k, n = 1) { dec(S.inv, k, n); uiDirty = true; }
function takeAny(k, n) { const a = Math.min(n, inHub(k)); if (a) dec(S.hub, k, a); if (n - a) takeInv(k, n - a); uiDirty = true; }
const hasAll = o => Object.keys(o).every(k => count(k) >= o[k]);
const hasAllAny = o => Object.keys(o).every(k => haveAny(k) >= o[k]);
const lvl = k => S.upg[k] || 0;
const spl = k => (S.space && S.space[k]) || 0;   // 우주 기술 단계
const beltSpeed = () => BASE_BELT * (1 + .25 * lvl('belt')) * (1 + .05 * spl('belt'));
const mineMul = () => (1 + .25 * lvl('mine')) * (1 + .05 * spl('mine'));
const craftMul = () => (1 + .25 * lvl('craft')) * (1 + .05 * spl('prod'));
const fuelMul = () => 1 + .2 * lvl('fuel');
const genMul = () => (1 + .15 * lvl('gen')) * (1 + .1 * spl('energy'));
const powMul = () => 1 - .08 * lvl('power');
const chestCap = () => 200 + 100 * lvl('chest');
const labMul = () => 1 + .1 * spl('lab');
const reach = () => 5 + lvl('range');
const walkSpeed = () => 4.5 * (1 + .15 * lvl('speed'));
const price = k => Math.round((ITEMS[k].v || 0) * (1 + .1 * lvl('price')) * (1 + .05 * spl('value')) * dealMul(k));
const baseType = t => (BDEF[t] && BDEF[t].base) || t;
// 꾸미기 도구('deco:lamp', 'floor:wood')도 이름·크기를 알 수 있게
function toolDef(t) {
  if (!t) return null;
  if (t.startsWith('deco:')) return { n:DECOS[t.slice(5)].n, w:1, h:1 };
  if (t.startsWith('floor:')) return { n:t === 'floor:erase' ? tr`바닥 지우개` : FLOORS[t.slice(6)].n, w:1, h:1 };
  return BDEF[t];
}
function entItem(e) { // 철거할 때 돌려받는 아이템
  if (e.type === 'belt' && e.tier > 1) return 'b_belt' + e.tier;
  return BDEF[e.type].item || null;
}
const upgCost = k => Math.round(UPG[k].base * Math.pow(UPG[k].mul, lvl(k)) / 10) * 10;
const upgItems = k => lvl(k) >= 5 ? UPG_HI[Math.min(UPG_HI.length - 1, lvl(k) - 5)] : null;
const spaceCost = k => Math.ceil(SPACE[k].base * Math.pow(1.25, spl(k)));
const fmt = n => Math.floor(n).toLocaleString('ko-KR');

// ============================================================ 엔티티
function makeEnt(type, x, y, dir) {
  const e = { id:S.nextId++, type, x, y, dir, w:1, h:1, inv:{}, out:{}, prog:0 };
  if (type === 'hub') { e.w = 3; e.h = 3; }
  if (BDEF[type].w) { e.w = BDEF[type].w; e.h = BDEF[type].h; }
  if (type === 'belt') e.items = [];
  if (type === 'furnace' || type === 'generator') { e.fuelStock = {}; e.fuel = 0; e.energy = 0; }
  if (type === 'splitter') { e.buf = []; e.rr = 0; }
  if (type === 'assembler' || type === 'precision' || type === 'efab') e.recipe = null;
  if (type === 'ubelt') { e.mode = 'in'; e.pair = null; e.q = []; }
  if (type === 'pchest') e.noOut = true;
  return e;
}
const byId = new Map();
function indexEnt(e, on) {
  for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) grid[y * W + x] = on ? e : null;
  if (on) byId.set(e.id, e); else byId.delete(e.id);
}
function rebuildGrid() { grid = new Array(W * H).fill(null); byId.clear(); for (const e of S.ents) indexEnt(e, true); powerDirty = true; }

// 지하 벨트: 같은 방향의 짝 없는 입구를 뒤쪽(없으면 앞쪽)에서 찾는다
function ubeltMatch(x, y, dir) {
  for (const sgn of [-1, 1]) for (let k = 1; k <= UBELT_MAX; k++) {
    const e = entAt(x + DX[dir] * k * sgn, y + DY[dir] * k * sgn);
    if (!e || e.type !== 'ubelt' || e.dir !== dir) continue;
    if (e.pair) break;                          // 이미 짝이 있는 굴은 건너뛰지 않음
    return { partner:e, iAmOut:sgn < 0 };        // 뒤에 입구가 있으면 나는 출구
  }
  return null;
}
function ubeltDist(e) { const p = byId.get(e.pair); return p ? Math.abs(p.x - e.x) + Math.abs(p.y - e.y) : 1; }
const entAt = (x, y) => inMap(x, y) ? grid[y * W + x] : null;
const front = e => [e.x + DX[e.dir], e.y + DY[e.dir]];
function entInReach(e) {
  const nx = Math.max(e.x, Math.min(S.av.x, e.x + e.w)), ny = Math.max(e.y, Math.min(S.av.y, e.y + e.h));
  return Math.hypot(nx - S.av.x, ny - S.av.y) <= reach() + .5;
}
const tileInReach = (x, y) => Math.hypot(x + .5 - S.av.x, y + .5 - S.av.y) <= reach() + .5;
function avatarOn(x, y) { return Math.abs(x + .5 - S.av.x) < .8 && Math.abs(y + .5 - S.av.y) < .8; }

function placeError(type, x, y) {
  const bw = BDEF[type].w || 1, bh = BDEF[type].h || 1;
  for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) {
    if (!inMap(xx, yy)) return tr`맵 밖이에요`;
    if (!owned(xx, yy)) return tr`내 땅이 아니에요`;
    if (entAt(xx, yy)) return tr`이미 건물이 있어요`;
    if (type !== 'belt' && avatarOn(xx, yy)) return tr`내 자리에는 못 지어요`;
  }
  if (!tileInReach(x, y)) return tr`너무 멀어요`;
  const t = resType(x, y);
  if (type === 'drill' || type === 'edrill') {
    if (!t || t === T_OIL) return tr`광맥이나 나무 위에 설치하세요`;
    if (RESDEF[t].dr > BDEF[type].dr) return tr`전기 채굴기가 필요해요`;
  }
  if (type === 'pump' && t !== T_OIL) return tr`유전 위에 설치하세요`;
  return null;
}
const warnOnce = msg => { if (!placing || !placing.warned) { toast(msg); sfx('error'); if (placing) placing.warned = true; } };
// 실제로 건물을 만든다 (검사·재료 차감은 부르는 쪽에서). type 은 도구 이름 (belt2 등 포함)
function spawnEnt(type, x, y, dir, extra) {
  const bt = baseType(type);
  const e = makeEnt(bt, x, y, dir);
  if (BDEF[type].tier) e.tier = BDEF[type].tier;
  if (extra) Object.assign(e, extra);
  S.ents.push(e); indexEnt(e, true);
  if (bt === 'ubelt') {
    const m = ubeltMatch(x, y, dir);
    if (m) {
      const [inE, outE] = m.iAmOut ? [m.partner, e] : [e, m.partner];
      inE.mode = 'in'; outE.mode = 'out'; inE.pair = outE.id; outE.pair = inE.id;
      for (const it of outE.q) addInv(it.id); outE.q = [];
      if (!undoMute) toast(tr`지하 벨트가 연결됐어요!`);
    } else if (!undoMute) toast(tr`입구를 놓았어요. 같은 방향으로 ${UBELT_MAX}칸 안에 하나 더 놓으면 출구가 돼요`);
  }
  powerDirty = true;
  inc(S.stats.built || (S.stats.built = {}), bt);
  return e;
}
function placeAt(x, y) {
  if (!tool) return;
  if (tool.startsWith('floor:')) return placeFloor(x, y, tool.slice(6));
  if (tool.startsWith('deco:')) return placeDeco(x, y, tool.slice(5));
  const bt = baseType(tool), item = BDEF[tool].item;
  const ex = entAt(x, y);
  if (bt === 'belt' && ex && ex.type === 'belt' && tileInReach(x, y)) {
    const tier = BDEF[tool].tier || 1;
    if ((ex.tier || 1) !== tier) { // 벨트 등급 교체 (물건·방향 유지)
      if (count(item) <= 0) { warnOnce(tr`${ITEMS[item].n}이(가) 없어요`); return; }
      undoRec({ t:'tier', id:ex.id, old:ex.tier || 1, dir:ex.dir });
      takeInv(item); addInv(entItem(ex));
      if (tier > 1) ex.tier = tier; else delete ex.tier;
      inc(S.stats.built, 'belt');
    } else if (ex.dir !== rot) undoRec({ t:'rot', id:ex.id, dir:ex.dir });
    ex.dir = rot; placing && placing.ids.add(ex.id); return;
  }
  const err = placeError(bt, x, y);
  if (err) { warnOnce(err); return; }
  if (count(item) <= 0) { warnOnce(tr`${ITEMS[item].n}이(가) 없어요. [제작] 탭에서 만드세요`); return; }
  takeInv(item);
  const e = spawnEnt(tool, x, y, rot);
  undoRec({ t:'place', id:e.id });
  placing && placing.ids.add(e.id);
  puff(x + .5, y + .7, ['#c0cbdc', '#8b9bb4'], 5); sfx('place');
}
function placeDeco(x, y, id) {
  const D = DECOS[id];
  const err = placeError('deco', x, y);
  if (err) { warnOnce(err); return; }
  if (S.money < D.cost) { warnOnce(tr`돈이 부족해요`); return; }
  S.money -= D.cost;
  const e = spawnEnt('deco', x, y, rot, id === 'sign' ? { v:id, text:tr`표지판` } : { v:id });
  undoRec({ t:'place', id:e.id });
  placing && placing.ids.add(e.id);
  puff(x + .5, y + .7, ['#feae34', '#fee761'], 4); sfx('place');
  uiDirty = true;
}
function placeFloor(x, y, id) {
  if (!inMap(x, y) || !owned(x, y)) { warnOnce(tr`내 땅이 아니에요`); return; }
  if (!tileInReach(x, y)) { warnOnce(tr`너무 멀어요`); return; }
  const i = y * W + x, old = S.floor[i] || null;
  if (id === 'erase') {
    if (!old) return;
    S.money += FLOORS[old].cost; delete S.floor[i];
    undoRec({ t:'floor', i, old, now:null }); uiDirty = true; return;
  }
  if (old === id) return;
  const c = FLOORS[id].cost - (old ? FLOORS[old].cost : 0);
  if (S.money < c) { warnOnce(tr`돈이 부족해요`); return; }
  S.money -= c; S.floor[i] = id; sfx('click');
  inc(S.stats.built || (S.stats.built = {}), 'floor');
  undoRec({ t:'floor', i, old, now:id }); uiDirty = true;
}
function dragTo(tx, ty) {
  let { x, y } = placing.last, guard = 0;
  while ((x !== tx || y !== ty) && guard++ < 200) {
    const dx = tx - x, dy = ty - y;
    const d = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    if (baseType(tool) === 'belt') {
      const prev = entAt(x, y);
      if (prev && prev.type === 'belt' && placing.ids.has(prev.id)) prev.dir = d;
      rot = d;
    }
    x += DX[d]; y += DY[d];
    placeAt(x, y);
  }
  placing.last = { x, y };
}
function removeEnt(e, force) {
  if (!e || e.type === 'hub') return;
  if (!force && !entInReach(e)) { toast(tr`너무 멀어요. 가까이 가세요`); return; }
  // 되돌리기용으로 설정을 기억 (내용물은 인벤토리로 돌아가므로 빈 건물로 복원)
  const extra = {};
  for (const k of ['recipe', 'frec', 'noOut', 'v', 'text']) if (e[k] != null) extra[k] = e[k];
  if (e.filt) extra.filt = [...e.filt];
  if (e.want) extra.want = { ...e.want };
  const tl = e.type === 'belt' && e.tier > 1 ? 'belt' + e.tier : e.type;
  undoRec({ t:'remove', snap:{ tool:tl, x:e.x, y:e.y, dir:e.dir, item:entItem(e), extra } });
  const ref = {};
  for (const o of [e.inv, e.out, e.fuelStock || {}]) for (const k in o) inc(ref, k, o[k]);
  if (e.items) for (const it of e.items) inc(ref, it.id);
  if (e.buf) for (const k of e.buf) inc(ref, k);
  if (e.q) for (const it of e.q) inc(ref, it.id);
  if (e.type === 'ubelt' && e.pair) {
    const p = byId.get(e.pair);
    if (p) { for (const it of p.q) inc(ref, it.id); p.q = []; p.pair = null; p.mode = 'in'; }
  }
  if (e.type === 'deco') S.money += DECOS[e.v].cost;
  else inc(ref, entItem(e));
  for (const k in ref) addInv(k, ref[k]);
  indexEnt(e, false);
  S.ents.splice(S.ents.indexOf(e), 1);
  powerDirty = true;
  if (inspected === e) closeInsp();
  puff(e.x + .5, e.y + .5, ['#8b9bb4', '#5a6988'], 6); if (!undoMute) sfx('remove');
}

// ============================================================ 물건 주고받기
function recipeOf(e) {
  if (e.type === 'sawmill') return SAW;
  if (e.type === 'refinery') return REFINE;
  return e.recipe ? MREC[e.recipe] : null;
}
// 용광로가 이 재료로 할 수 있는 제련 (고른 게 있으면 그것만, 자동이면 가장 높은 등급)
const furnList = e => FURN.filter(f => f.tier <= BDEF[e.type].tier && has(f.req));
function furnRecipe(e, item) {
  const list = furnList(e).filter(f => f.in === item && (!e.frec || f.out === e.frec));
  return list.length ? list[list.length - 1] : null;
}
function setFurnRec(e, out) {
  e.frec = out || null; e.prog = 0;
  for (const k of Object.keys(e.inv)) if (!furnRecipe(e, k)) { addInv(k, e.inv[k]); delete e.inv[k]; }
}
// 분배기 필터: e.filt[0]=앞, [1]=오른쪽, [2]=왼쪽 (null 이면 아무거나)
const splitDirs = e => [e.dir, (e.dir + 1) % 4, (e.dir + 3) % 4];
function splitOuts(e, item) {
  const f = e.filt || [null, null, null];
  const match = [0, 1, 2].filter(i => f[i] === item);
  return match.length ? match : [0, 1, 2].filter(i => !f[i]);
}
function pickBelt(e) {
  if (!e || e.type !== 'belt' || !e.items.length || !entInReach(e)) return 0;
  const n = e.items.length;
  for (const it of e.items) addInv(it.id);
  e.items = [];
  return n;
}
function hubReceive(item, n = 1) {
  inc(S.stats.hub, item, n); statAdd('hub', item, n);
  if (S.autoSell[item] && dealMul(item) > 1) S.stats.dealSold = (S.stats.dealSold || 0) + n;
  if (S.autoSell[item] && price(item) > 0) earn(price(item) * n);
  else inc(S.hub, item, n);
  uiDirty = true;
}
function accept(e, item, dry) {
  switch (e.type) {
    case 'hub': case 'subhub':
      if (ITEMS[item].b) return false;
      if (!dry) hubReceive(item);
      return true;
    case 'chest': case 'pchest': case 'rchest':
      if (sum(e.inv) >= chestCap()) return false;
      if (!dry) inc(e.inv, item); return true;
    case 'generator':
      if (!FUEL_E[item] || sum(e.fuelStock) >= 10) return false;
      if (!dry) inc(e.fuelStock, item); return true;
    case 'furnace': case 'furnace2': case 'furnace3': {
      if (e.type === 'furnace' && FUEL[item]) {
        if (sum(e.fuelStock) >= 10) return false;
        if (!dry) inc(e.fuelStock, item); return true;
      }
      if (!furnRecipe(e, item)) return false;
      const k = firstKey(e.inv);
      if ((k && k !== item) || (e.inv[item] || 0) >= 20) return false;
      if (!dry) inc(e.inv, item); return true;
    }
    case 'sawmill': case 'assembler': case 'precision': case 'refinery': case 'efab': {
      const r = recipeOf(e);
      if (!r || !r.in[item]) return false;
      if ((e.inv[item] || 0) >= Math.max(r.in[item] * 4, 10)) return false;
      if (!dry) inc(e.inv, item); return true;
    }
    case 'launchpad': {
      if (e.lt != null) return false;
      if (item === 'rocket') { if (e.inv.rocket) return false; }
      else if (!PAYLOAD[item] || Object.keys(PAYLOAD).some(p => e.inv[p])) return false;
      if (!dry) inc(e.inv, item); return true;
    }
    case 'splitter':
      if (e.buf.length >= 3 || !splitOuts(e, item).length) return false;
      if (!dry) e.buf.push(item); return true;
  }
  return false;
}
function pushTo(tx, ty, item, sx, sy) {
  const t = entAt(tx, ty);
  if (!t) return false;
  if (t.type === 'ubelt') {
    if (t.mode !== 'in' || (tx + DX[t.dir] === sx && ty + DY[t.dir] === sy)) return false;
    const q = t.q, gap = GAP / ubeltDist(t);
    if (q.length >= 16 || (q.length && q[q.length - 1].t < gap)) return false;
    q.push({ id:item, t:0 });
    return true;
  }
  if (t.type === 'belt') {
    if (tx + DX[t.dir] === sx && ty + DY[t.dir] === sy) return false;
    const its = t.items;
    if (its.length && its[its.length - 1].t < GAP) return false;
    its.push({ id:item, t:0, ex:sx - tx, ey:sy - ty });
    return true;
  }
  return accept(t, item, false);
}
function tryOut(e) {
  const k = firstKey(e.out);
  if (!k) return;
  const [fx, fy] = front(e);
  if (pushTo(fx, fy, k, e.x, e.y)) dec(e.out, k);
}

// ============================================================ 전력망
let nets = [], wires = [], powerDirty = true;
function buildNets() {
  powerDirty = false; nets = []; wires = [];
  const poles = S.ents.filter(e => e.type === 'pole');
  const par = poles.map((_, i) => i);
  const find = i => par[i] === i ? i : (par[i] = find(par[i]));
  for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++)
    if (Math.hypot(poles[i].x - poles[j].x, poles[i].y - poles[j].y) <= POLE_LINK) { par[find(i)] = find(j); wires.push([poles[i], poles[j]]); }
  const idOf = new Map();
  poles.forEach((p, i) => {
    const r = find(i);
    if (!idOf.has(r)) { idOf.set(r, nets.length); nets.push({ poles:[], mem:[], cap:0, dem:0, ratio:0 }); }
    const n = nets[idOf.get(r)]; n.poles.push(p); p._net = n;
  });
  for (const e of S.ents) {
    const d = BDEF[e.type];
    if (!d.power && !d.gen) continue;
    e._net = null;
    // 큰 건물은 어느 칸이든 전봇대 범위에 들면 연결
    for (const p of poles) if (p.x >= e.x - POLE_REACH && p.x <= e.x + e.w - 1 + POLE_REACH && p.y >= e.y - POLE_REACH && p.y <= e.y + e.h - 1 + POLE_REACH) { e._net = p._net; break; }
    if (e._net) e._net.mem.push(e);
  }
}
const covered = (x, y) => S.ents.some(p => p.type === 'pole' && Math.abs(p.x - x) <= POLE_REACH && Math.abs(p.y - y) <= POLE_REACH);
function powerTick(dt) {
  if (powerDirty) buildNets();
  for (const g of S.ents) if (g.type === 'generator') g.working = false;
  for (const n of nets) {
    let cap = 0, dem = 0, solar = 0;
    const gens = [], gm = genMul(), pm = powMul();
    for (const e of n.mem) {
      const d = BDEF[e.type];
      if (e.type === 'solar') { cap += d.gen * gm; solar += d.gen * gm; }
      else if (d.gen) { if (e.energy > 0 || sum(e.fuelStock) > 0) { cap += d.gen * gm; gens.push(e); } }
      else if (e._wants) dem += d.power * pm;
    }
    n.cap = Math.round(cap); n.dem = Math.round(dem);
    n.ratio = dem > 0 ? Math.min(1, cap / dem) : 1;
    const need = Math.max(0, Math.min(dem, cap) - solar), gcap = gens.length * BDEF.generator.gen * gm;
    const load = gcap > 0 ? need / gcap : 0;
    for (const g of gens) {
      g.working = load > 0;
      g.energy -= BDEF.generator.gen * load * dt;
      if (g.energy <= 0) { const f = firstKey(g.fuelStock); if (f) { dec(g.fuelStock, f); g.energy += FUEL_E[f] * fuelMul(); } }
    }
  }
}
const pwOf = e => BDEF[e.type].power ? (e._net ? e._net.ratio : 0) : 1;

// ============================================================ 건물 동작
function drillUpd(e, dt) {
  tryOut(e);
  const d = BDEF[e.type], t = resType(e.x, e.y);
  const ok = t && t !== T_OIL && RESDEF[t].dr <= d.dr;
  e._wants = ok && sum(e.out) < 4;
  const pw = pwOf(e);
  e.working = e._wants && pw > 0;
  if (!e.working) return;
  e.prog += dt * mineMul() * pw;
  if (e.prog >= d.rate) { e.prog = 0; produce(e, RESDEF[t].id); consumeRes(e.x, e.y); }
}
function furnUpd(e, dt) {
  tryOut(e);
  const d = BDEF[e.type];
  e.working = false;
  const k = firstKey(e.inv), r = k && furnRecipe(e, k);
  e._wants = !!r && e.inv[k] >= r.n && sum(e.out) < OUTMAX;
  if (!e._wants) return;
  let pw = 1;
  if (d.fuel) {
    if (e.fuel <= 0) { const f = firstKey(e.fuelStock); if (!f) return; dec(e.fuelStock, f); e.fuel += FUEL[f] * fuelMul(); }
  } else pw = pwOf(e);
  if (pw <= 0) return;
  e.working = true;
  const sp = d.speed * craftMul() * pw;
  e.prog += dt * sp;
  if (d.fuel) e.fuel -= dt * sp / r.t;
  if (e.prog >= r.t) { e.prog = 0; dec(e.inv, k, r.n); produce(e, r.out); }
}
function craftUpd(e, dt) {
  tryOut(e);
  e.working = false;
  const r = recipeOf(e);
  e._wants = !!r && sum(e.out) < OUTMAX && Object.keys(r.in).every(k => (e.inv[k] || 0) >= r.in[k]);
  if (!e._wants) return;
  const pw = pwOf(e);
  if (pw <= 0) return;
  e.working = true;
  e.prog += dt * craftMul() * pw;
  if (e.prog >= r.t) {
    e.prog = 0;
    for (const k in r.in) dec(e.inv, k, r.in[k]);
    for (const k in r.out) produce(e, k, r.out[k]);
  }
}
function produce(e, k, n = 1) { inc(e.out, k, n); statAdd('prod', k, n); }
const UPD = {
  belt(e, dt) {
    const its = e.items, sp = beltSpeed() * (e.tier || 1);
    for (let i = 0; i < its.length; i++) {
      const lim = i === 0 ? 1 : its[i - 1].t - GAP;
      if (its[i].t < lim) its[i].t = Math.min(lim, its[i].t + sp * dt);
    }
    if (its.length && its[0].t >= 1) {
      const [fx, fy] = front(e);
      if (pushTo(fx, fy, its[0].id, e.x, e.y)) its.shift();
    }
  },
  ubelt(e, dt) { // 입구에 들어간 물건이 땅속을 지나 출구 앞으로 나온다
    const q = e.q;
    if (e.mode !== 'in' || !q.length) return;
    const dist = ubeltDist(e), sp = beltSpeed() * dt / dist, gap = GAP / dist;
    for (let i = 0; i < q.length; i++) {
      const lim = i === 0 ? 1 : q[i - 1].t - gap;
      if (q[i].t < lim) q[i].t = Math.min(lim, q[i].t + sp);
    }
    const p = byId.get(e.pair);
    if (p && q[0].t >= 1 && pushTo(p.x + DX[p.dir], p.y + DY[p.dir], q[0].id, p.x, p.y)) q.shift();
  },
  drill: drillUpd, edrill: drillUpd,
  furnace: furnUpd, furnace2: furnUpd, furnace3: furnUpd,
  sawmill: craftUpd, assembler: craftUpd, precision: craftUpd, refinery: craftUpd, efab: craftUpd,
  chest(e) { // 화살표 앞에 받을 곳이 있으면 다시 내보낸다
    if (e.noOut) return;
    let ks = Object.keys(e.inv).filter(k => e.inv[k] > 0);
    if (!ks.length) return;
    const [fx, fy] = front(e), t = entAt(fx, fy);
    if (!t) return;
    // 앞이 조립 기계면: 레시피에 필요한 것만, 가장 모자란 재료부터
    const r = t.type !== 'belt' && t.type !== 'ubelt' && recipeOf(t);
    if (r) ks = ks.filter(k => r.in[k]).sort((a, b) => (t.inv[a] || 0) / r.in[a] - (t.inv[b] || 0) / r.in[b]);
    // 그 외(용광로·허브 등)는 받을 수 있는 첫 물건을 보낸다 — 못 받는 물건이 앞을 막지 않음
    for (const k of ks) if (pushTo(fx, fy, k, e.x, e.y)) { dec(e.inv, k); return; }
  },
  treefarm(e, dt) {
    tryOut(e);
    e._wants = sum(e.out) < 6; e.working = e._wants;
    if (!e.working) return;
    e.prog += dt * mineMul();
    if (e.prog >= BDEF.treefarm.rate) { e.prog = 0; produce(e, 'wood'); }
  },
  pump(e, dt) {
    tryOut(e);
    e._wants = resType(e.x, e.y) === T_OIL && sum(e.out) < 6;
    const pw = pwOf(e);
    e.working = e._wants && pw > 0;
    if (!e.working) return;
    e.prog += dt * mineMul() * pw;
    if (e.prog >= BDEF.pump.rate) { e.prog = 0; produce(e, 'oil'); }
  },
  pchest(e) { UPD.chest(e); },
  rchest(e) { UPD.chest(e); },
  launchpad(e, dt) {
    if (e.lt != null) {
      e.lt += dt; e.working = true;
      if (e.lt < 2.5) puff(e.x + 1.5, e.y + 2.3, ['#ffffff', '#c0cbdc', '#8b9bb4', '#feae34'], 2);
      if (e.lt >= LAUNCH_FLY) e.lt = null;
      return;
    }
    const pl = Object.keys(PAYLOAD).find(p => e.inv[p]);
    e._wants = !!(e.inv.rocket && pl);
    e.working = false;
    if (!e._wants) { e.cd = 0; return; }
    const pw = pwOf(e);
    if (pw <= 0) return;
    e.working = true;
    e.cd = (e.cd || 0) + dt * pw;
    if (e.cd >= LAUNCH_CD) launchRocket(e, pl);
  },
  droneport(e) { e._wants = true; e.working = S.drones.some(d => d.port === e.id); },
  splitter(e) {
    if (!e.buf.length) return;
    const dirs = splitDirs(e);
    // 앞 물건이 막혀도 뒤 물건은 갈 수 있게 버퍼 전체를 살핀다
    const cnt = e.cnt || (e.cnt = [0, 0, 0]);
    for (let bi = 0; bi < e.buf.length; bi++) {
      // 지금까지 덜 받은 출구부터 → 골고루 나뉜다
      const cand = splitOuts(e, e.buf[bi]).sort((a, b) => cnt[a] - cnt[b]);
      for (const i of cand) {
        const d = dirs[i];
        if (pushTo(e.x + DX[d], e.y + DY[d], e.buf[bi], e.x, e.y)) {
          e.buf.splice(bi, 1); cnt[i]++;
          if (cnt[i] > 1e6) e.cnt = [0, 0, 0];
          return;
        }
      }
    }
  },
};
function launchRocket(e, pl) {
  dec(e.inv, 'rocket'); dec(e.inv, pl);
  const n = PAYLOAD[pl];
  S.stars = (S.stars || 0) + n; S.starsAll = (S.starsAll || 0) + n;
  S.stats.launch = (S.stats.launch || 0) + 1;
  inc(S.stats.launched || (S.stats.launched = {}), pl);
  e.cd = 0; e.lt = 0; e.last = pl;
  toast(tr`발사 성공! ${ITEMS[pl].n}을(를) 우주로 보냈어요. 별 조각 +${n}`); sfx('launch'); uiDirty = true;
}
function buySpace(k) {
  const c = spaceCost(k);
  if ((S.stars || 0) < c) { toast(tr`별 조각이 부족해요`); return; }
  S.stars -= c; S.space[k] = spl(k) + 1;
  toast(tr`${SPACE[k].n} ${S.space[k]}단계!`); sfx('upgrade'); uiDirty = true;
}
function setRecipe(e, id) {
  if (e.recipe === id) return;
  e.recipe = id; e.prog = 0;
  const r = MREC[id];
  for (const k of Object.keys(e.inv)) if (!r.in[k]) { addInv(k, e.inv[k]); delete e.inv[k]; }
}

// ============================================================ 돈 · 연구 · 강화 · 영토
function earn(m) { S.money += m; S.stats.earned = (S.stats.earned || 0) + m; statAdd('money', null, m); uiDirty = true; }
function sellFrom(src, k, n) { // src: 'hub' | 'inv'
  const have = src === 'hub' ? inHub(k) : count(k);
  n = Math.min(n, have);
  if (n <= 0 || price(k) <= 0) return 0;
  if (dealMul(k) > 1) S.stats.dealSold = (S.stats.dealSold || 0) + n;
  if (src === 'hub') dec(S.hub, k, n); else takeInv(k, n);
  earn(price(k) * n); sfx('coin');
  return n;
}
function startResearch(id) {
  const r = RESEARCH.find(x => x.id === id);
  if (!r || S.research[id] || S.rs || !r.req.every(has)) return;
  if (S.money < r.m) { toast(tr`돈이 부족해요`); return; }
  if (!hasAllAny(r.cost)) { toast(tr`재료가 부족해요 (허브 창고 + 인벤토리)`); return; }
  S.money -= r.m;
  for (const k in r.cost) takeAny(k, r.cost[k]);
  S.rs = { id, p:0 };
  toast(tr`연구 시작: ${r.n}`); uiDirty = true;
}
function buyUpgrade(k) {
  if (lvl(k) >= UPG[k].max) return;
  if (UPG[k].req && !has(UPG[k].req)) return;
  const c = upgCost(k), it = upgItems(k);
  if (S.money < c) { toast(tr`돈이 부족해요`); return; }
  if (it && !hasAllAny(it)) { toast(tr`재료가 부족해요 (허브 창고 + 인벤토리)`); return; }
  S.money -= c; S.upg[k] = lvl(k) + 1;
  if (it) for (const i in it) takeAny(i, it[i]);
  toast(tr`${UPG[k].n} ${S.upg[k]}단계!`); sfx('upgrade'); uiDirty = true;
}
function buyLand(c) {
  if (!buyable(c)) return;
  const p = landPrice();
  if (S.money < p) { toast(tr`돈이 부족해요`); return; }
  S.money -= p; S.land.push(c); rebuildLand(); mmDirty = true;
  toast(tr`새 땅을 샀어요!`); sfx('land'); uiDirty = true;
}
function enqueue(id, n) {
  const r = HREC_BY[id];
  let done = 0;
  for (let i = 0; i < n; i++) {
    if (!hasAll(r.in)) break;
    for (const k in r.in) takeInv(k, r.in[k]);
    S.queue.push({ id, p:0 }); done++;
  }
  if (!done) toast(tr`재료가 부족해요`);
}

// ============================================================ 새 게임 / 저장 데이터
function makeState(name, seed) {
  const st = { v:3, name, seed, money:START_MONEY, inv:{}, hub:{}, autoSell:{}, research:{}, rs:null, upg:{},
    land:[...START_CHUNKS], amt:{}, ents:[], nextId:1, stats:{ col:{}, hub:{}, got:{}, earned:0 }, queue:[],
    av:{ x:W / 2 + .5, y:H / 2 + 3, dir:2 }, cam:{ x:W / 2, y:H / 2 + 2, z:defaultZoom() },
    won:false, time:0, play:0, tut:{ i:0, done:false } };
  return st;
}
const defaultZoom = () => Math.max(2, Math.round(40 * (window.devicePixelRatio || 1) / 16));
function enterState(st) {
  S = st;
  // 예전 세이브에 없는 필드 기본값
  S.floor = S.floor || {}; S.drones = S.drones || []; S.space = S.space || {}; S.stars = S.stars || 0; S.starsAll = S.starsAll || 0; S.deals = S.deals || []; S.ach = S.ach || {};
  S.stats.built = S.stats.built || {};
  if (S.nextDeal == null) S.nextDeal = S.time + 120;
  genMap(S.seed); applyDepletion(); buildTerrain(); rebuildLand();
  undoStack.length = 0; resetStats(); mmDirty = true;
  if (!S.ents.length) S.ents.push(makeEnt('hub', W / 2 - 1, H / 2 - 1, 0));
  rebuildGrid();
  tool = null; inspected = null; mining = null; uiDirty = true;
  parts.length = 0; floaters.length = 0;
}
const serialize = () => JSON.stringify(S, (k, v) => k[0] === '_' ? undefined : v);

// ============================================================ 매 프레임 갱신
function puff(x, y, cols, n) {
  for (let i = 0; i < n; i++) parts.push({ x, y, vx:(Math.random() - .5) * 2.4, vy:-Math.random() * 2 - .5, g:6,
    life:.5 + Math.random() * .3, t:0, c:cols[i % cols.length], s:Math.random() < .5 ? 2 : 1 });
}
function blocked(x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!owned(tx, ty)) return true;
  const e = entAt(tx, ty);
  return !!e && e.type !== 'belt' && !(e.type === 'deco' && DECOS[e.v].walk);
}
function moveAvatar(dt) {
  let vx = 0, vy = 0;
  if (keys[KB('up')] || keys.arrowup) vy -= 1;
  if (keys[KB('down')] || keys.arrowdown) vy += 1;
  if (keys[KB('left')] || keys.arrowleft) vx -= 1;
  if (keys[KB('right')] || keys.arrowright) vx += 1;
  const av = S.av;
  av.moving = !!(vx || vy);
  if (!av.moving) return;
  const l = Math.hypot(vx, vy), sp = walkSpeed() * dt;
  vx = vx / l * sp; vy = vy / l * sp;
  av.dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 1 : 3) : (vy > 0 ? 2 : 0);
  const rx = .3, ry = .18;
  const free = (x, y) => !blocked(x - rx, y - ry) && !blocked(x + rx, y - ry) && !blocked(x - rx, y + ry) && !blocked(x + rx, y + ry);
  if (free(av.x + vx, av.y)) av.x += vx;
  if (free(av.x, av.y + vy)) av.y += vy;
  av.walk = (av.walk || 0) + dt;
}
function update(dt) {
  S.time += dt; S.play += dt;
  moveAvatar(dt);
  powerTick(dt);
  for (const e of S.ents) { const f = UPD[e.type]; if (f) f(e, dt); }
  for (const e of S.ents) if (e.type === 'furnace' || e.type === 'generator') {
    if (!e.working) continue;
    e._smoke = (e._smoke || 0) - dt;
    if (e._smoke <= 0) {
      e._smoke = .45;
      parts.push({ x:e.x + 12.5 / 16, y:e.y, vx:(Math.random() - .3) * .3, vy:-.9, g:0, life:1.3, t:0, c:Math.random() < .5 ? '#c0cbdc' : '#8b9bb4', s:2, smoke:true });
    }
  }
  if (S.queue.length) {
    const q = S.queue[0], r = HREC_BY[q.id];
    q.p += dt * craftMul();
    if (q.p >= r.t) { S.queue.shift(); for (const k in r.out) addInv(k, r.out[k]); sfx('craft'); }
  }
  if (S.rs) {
    const r = RESEARCH.find(x => x.id === S.rs.id);
    S.rs.p += dt * labMul();
    if (S.rs.p >= r.t) { S.research[r.id] = true; S.rs = null; toast(tr`연구 완료: ${r.n}`); sfx('research'); uiDirty = true; }
  }
  if (mining) {
    const t = resType(mining.x, mining.y), key = mining.x + ',' + mining.y;
    if (mining.key !== key) { mining.key = key; mining.p = 0; }
    if (t && RESDEF[t].t > 0 && !entAt(mining.x, mining.y) && tileInReach(mining.x, mining.y) && owned(mining.x, mining.y)) {
      mining.p += dt * mineMul() / RESDEF[t].t;
      mining.hitT = (mining.hitT || 0) - dt;
      if (mining.hitT <= 0) { mining.hitT = .22; sfx('hit'); }
      const r = RESDEF[t].id;
      if (mining.p >= 1) {
        mining.p = 0; sfx('pick'); addInv(r); inc(S.stats.col, r); statAdd('prod', r, 1);
        floaters.push({ x:mining.x + .5, y:mining.y, text:'+1 ' + ITEMS[r].n, t:0 });
        puff(mining.x + .5, mining.y + .5, RES_COL[r], 7);
        consumeRes(mining.x, mining.y);
      }
    } else mining.p = 0;
  }
  for (let i = floaters.length - 1; i >= 0; i--) { floaters[i].t += dt; if (floaters[i].t > 1) floaters.splice(i, 1); }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t > p.life) parts.splice(i, 1);
  }
  const g = GOALS[S.goal || 0];
  if (g && (S.stats.hub[g.item] || 0) >= g.n) { S.goal = (S.goal || 0) + 1; S.won = true; showWin(g); }
  systemsTick(dt);
}
