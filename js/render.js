'use strict';
// ============================================================ 렌더링 (모든 좌표는 기기 픽셀 단위)
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
let dpr = 1, CW = 0, CH = 0, OX = 0, OY = 0;
function resize() {
  dpr = window.devicePixelRatio || 1;
  CW = Math.round(innerWidth * dpr); CH = Math.round(innerHeight * dpr);
  cv.width = CW; cv.height = CH; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
}
addEventListener('resize', resize);
const Z = () => S.cam.z;
const tsz = () => 16 * Z();
const sx = x => OX + Math.round(x * 16) * Z();
const sy = y => OY + Math.round(y * 16) * Z();

function feeds(x, y, tx, ty) { const b = entAt(x, y); return b && b.type === 'belt' && b.x + DX[b.dir] === tx && b.y + DY[b.dir] === ty; }
function beltKind(e) {
  if (feeds(e.x - DX[e.dir], e.y - DY[e.dir], e.x, e.y)) return 0;
  const L = (e.dir + 3) % 4, R = (e.dir + 1) % 4;
  const fl = feeds(e.x + DX[L], e.y + DY[L], e.x, e.y), fr = feeds(e.x + DX[R], e.y + DY[R], e.x, e.y);
  return fl && !fr ? 1 : fr && !fl ? 2 : 0;
}
function bSprite(e, t) {
  const w = e.working;
  switch (e.type) {
    case 'drill': return SP.drill[w ? Math.floor(t * 12) % 3 : 0];
    case 'edrill': return SP.edrill[w ? Math.floor(t * 18) % 3 : 0];
    case 'furnace': case 'furnace2': case 'furnace3': return SP[e.type][w ? 1 + Math.floor(t * 8) % 3 : 0];
    case 'generator': return SP.generator[w ? 1 + Math.floor(t * 8) % 3 : 0];
    case 'sawmill': return SP.sawmill[w ? Math.floor(t * 14) % 2 : 0];
    case 'treefarm': return SP.treefarm[Math.min(3, Math.floor((e.prog || 0) / BDEF.treefarm.rate * 4))];
    case 'assembler': return SP.assembler[w ? Math.floor(t * 6) % 2 : 0];
    case 'precision': return SP.precision[w ? Math.floor(t * 4) % 2 : 0];
    case 'refinery': return SP.refinery[w ? Math.floor(t * 3) % 2 : 0];
    case 'efab': return SP.efab[w ? Math.floor(t * 6) % 4 : 0];
    case 'pump': return SP.pump[w ? Math.floor(t * 4) % 4 : 0];
    case 'solar': return SP.solar;
    case 'pole': return SP.pole;
    case 'chest': return SP.chest;
    case 'splitter': return SP.splitter[e.dir];
    case 'hub': return SP.hub[Math.floor(t * 3) % 4];
    case 'subhub': return SP.subhub[Math.floor(t * 3) % 4];
    case 'ubelt': return SP.ubelt[e.mode || 'in'][e.dir][0];
    case 'pchest': return SP.pchest;
    case 'rchest': return SP.rchest;
    case 'droneport': return SP.droneport[Math.floor(t * 2) % 2];
    case 'launchpad': return SP.launchpad[Math.floor(t * 2) % 2];
    case 'deco': {
      if (e.v === 'fence') return e.dir % 2 ? SP.deco.fence[0] : SP.fenceV;
      const fr = SP.deco[e.v];
      return fr[(e.v === 'flag' || e.v === 'fountain' || e.v === 'lamp') ? Math.floor(t * 3) % 2 : 0];
    }
  }
}
const HAS_ARROW = { drill:1, edrill:1, furnace:1, furnace2:1, furnace3:1, sawmill:1, treefarm:1, assembler:1, precision:1, efab:1, refinery:1, pump:1, chest:1, pchest:1, rchest:1 };
const beltFrame = tier => Math.floor(S.time * beltSpeed() * tier * 16) % 8;
function hrect(c, x, y, w, h) { c.fillRect(Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h)); }
function brackets(x, y, w, h, col, grow = 0) {
  const c = ctx, n = Z(), L = 4 * n, g = grow * n;
  const X0 = sx(x) - n - g, Y0 = sy(y) - n - g, X1 = sx(x + w) + n + g, Y1 = sy(y + h) + n + g;
  for (const [bx, by, dx, dy] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]]) {
    c.fillStyle = OUT;
    hrect(c, bx - dx * n, by - dy * n, dx * (L + 2 * n), dy * 3 * n);
    hrect(c, bx - dx * n, by - dy * n, dx * 3 * n, dy * (L + 2 * n));
    c.fillStyle = col;
    hrect(c, bx, by, dx * L, dy * n);
    hrect(c, bx, by, dx * n, dy * L);
  }
}
function badge(img, x, y, n) { // 건물 오른쪽 아래 작은 아이콘
  const bx = sx(x) + 16 * n - 9 * n, by = sy(y) + 16 * n - 9 * n;
  ctx.fillStyle = OUT; ctx.fillRect(bx - n, by - n, 10 * n, 10 * n);
  ctx.fillStyle = '#8b8b8b'; ctx.fillRect(bx, by, 8 * n, 8 * n);
  ctx.drawImage(img, bx, by, 8 * n, 8 * n);
}
// 발사대 위 로켓: 카운트다운 중엔 흔들리고, 발사하면 불꽃을 뿜으며 날아오른다
function drawRocket(e, t, n, ts) {
  const c = ctx, fly = e.lt != null;
  if (!fly && !(e.inv && e.inv.rocket)) return;
  const lift = fly ? 1.4 * e.lt * e.lt : 0;
  const shake = !fly && e.cd > LAUNCH_CD - 3 ? (Math.floor(t * 30) % 2 ? n : -n) : 0;
  const x = sx(e.x + 1) + shake, y = sy(e.y + .15 - lift);
  if (fly) {
    const fl = 1 + Math.floor(t * 20) % 2;
    c.fillStyle = '#f77622'; c.fillRect(x + 5 * n, y + 30 * n, 6 * n, (5 + fl * 3) * n);
    c.fillStyle = '#feae34'; c.fillRect(x + 6 * n, y + 30 * n, 4 * n, (4 + fl * 2) * n);
    c.fillStyle = '#fee761'; c.fillRect(x + 7 * n, y + 30 * n, 2 * n, (3 + fl) * n);
  }
  c.drawImage(SP.rocketBig, x, y, ts, ts * 2);
  if (!fly && e.cd > 0) pixelText(String(Math.ceil(LAUNCH_CD - e.cd)), sx(e.x + 1.5), sy(e.y) - 6 * n, 16, '#fee761');
  const pl = e.inv && Object.keys(PAYLOAD).find(p => e.inv[p]);
  if (pl) badge(SP.item[pl], e.x + 2, e.y + 2, n);
}
function pixelText(text, x, y, size, col = '#ffffff', align = 'center') {
  const c = ctx;
  c.font = `${Math.round(size * dpr)}px Galmuri11, monospace`; c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = '#3f3f3f'; c.fillText(text, x + 2 * dpr, y + 2 * dpr);
  c.fillStyle = col; c.fillText(text, x, y);
}

function render() {
  const c = ctx, n = Z(), ts = tsz(), t = S.time;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.imageSmoothingEnabled = false;
  OX = Math.round(CW / 2 - S.cam.x * ts); OY = Math.round(CH / 2 - S.cam.y * ts);
  c.fillStyle = '#181425'; c.fillRect(0, 0, CW, CH);
  c.drawImage(terrain, OX, OY, W * ts, H * ts);

  const x0 = Math.max(0, Math.floor(-OX / ts) - 1), x1 = Math.min(W, Math.ceil((CW - OX) / ts) + 1);
  const y0 = Math.max(0, Math.floor(-OY / ts) - 1), y1 = Math.min(H, Math.ceil((CH - OY) / ts) + 1);
  const vis = e => e.x + e.w >= x0 && e.x <= x1 && e.y + e.h >= y0 && e.y <= y1;

  // 꾸미기 바닥 (지형 위, 건물 아래)
  for (const k in S.floor) {
    const fx = k % W, fy = (k / W) | 0;
    if (fx >= x0 && fx <= x1 && fy >= y0 && fy <= y1) c.drawImage(SP.floor[S.floor[k]], sx(fx), sy(fy), ts, ts);
  }
  // 광산 표시 (무한)
  for (const m of mines) if (m.x + 2 >= x0 && m.x - 2 <= x1 && m.y + 2 >= y0 && m.y - 2 <= y1)
    c.drawImage(SP.inf, sx(m.x - 1.5) - 4 * n, sy(m.y - 1.5) - 4 * n, 8 * n, 8 * n);

  if (tool) {
    c.fillStyle = 'rgba(24,20,37,.18)';
    for (let x = x0; x <= x1; x++) c.fillRect(sx(x), sy(y0), Math.max(1, n >> 1), (y1 - y0) * ts);
    for (let y = y0; y <= y1; y++) c.fillRect(sx(x0), sy(y), (x1 - x0) * ts, Math.max(1, n >> 1));
  }
  // 전기 공급 범위 (전기 관련 건물을 들었을 때)
  if (tool && BDEF[tool] && (tool === 'pole' || BDEF[tool].power || BDEF[tool].gen)) {
    c.fillStyle = 'rgba(95,180,255,.16)';
    for (const p of S.ents) if (p.type === 'pole' && vis(p)) c.fillRect(sx(p.x - POLE_REACH), sy(p.y - POLE_REACH), ts * (POLE_REACH * 2 + 1), ts * (POLE_REACH * 2 + 1));
  }
  // 벨트 + 벨트 위 아이템
  const bf = beltFrame(1), bfs = { 1:bf, 2:beltFrame(2), 3:beltFrame(3) };
  for (const e of S.ents) if (e.type === 'belt' && vis(e)) { const tr = e.tier || 1; c.drawImage(BELTS[tr][beltKind(e)][e.dir][bfs[tr]], sx(e.x), sy(e.y), ts, ts); }
  for (const e of S.ents) if (e.type === 'ubelt' && vis(e)) {
    c.drawImage(SP.ubelt[e.mode][e.dir][bf], sx(e.x), sy(e.y), ts, ts);
    if (!e.pair) badge(SP.q, e.x, e.y, n);
  }
  // 지하 벨트 굴 표시 (벨트를 들었거나 지하 벨트에 마우스를 올렸을 때)
  const hv = mouse.in && entAt(mouse.tx, mouse.ty);
  if (tool === 'ubelt' || (tool && baseType(tool) === 'belt') || (hv && hv.type === 'ubelt')) {
    for (const e of S.ents) if (e.type === 'ubelt' && e.mode === 'in' && e.pair && vis(e)) {
      const p = byId.get(e.pair); if (!p) continue;
      const d = ubeltDist(e);
      for (let k = 1; k < d; k++) for (let s = 0; s < 4; s++) {
        const px = sx(e.x + .5 + DX[e.dir] * (k - .5 + s * .25)), py = sy(e.y + .5 + DY[e.dir] * (k - .5 + s * .25));
        c.fillStyle = OUT; c.fillRect(px - 2 * n, py - 2 * n, 4 * n, 4 * n);
        c.fillStyle = '#feae34'; c.fillRect(px - n, py - n, 2 * n, 2 * n);
      }
    }
  }
  const isz = 8 * n;
  for (const e of S.ents) if (e.type === 'belt' && vis(e)) {
    const cx = e.x + .5, cy = e.y + .5, fx = DX[e.dir] * .5, fy = DY[e.dir] * .5;
    for (const it of e.items) {
      let px, py;
      if (it.t < .5) { const k = it.t * 2; px = it.ex * .5 * (1 - k); py = it.ey * .5 * (1 - k); }
      else { const k = (it.t - .5) * 2; px = fx * k; py = fy * k; }
      c.drawImage(SP.item[it.id], sx(cx + px) - isz / 2, sy(cy + py) - isz / 2, isz, isz);
    }
  }
  // 건물 (아바타와 y 순서로 겹치게)
  const drawAv = () => {
    const av = S.av, f = av.moving ? 1 + (Math.floor(av.walk * 8) % 2) : 0;
    c.fillStyle = 'rgba(24,20,37,.35)';
    c.fillRect(sx(av.x - 5 / 16), sy(av.y - 1 / 16), 10 * n, 2 * n);
    c.fillRect(sx(av.x - 4 / 16), sy(av.y - 2 / 16), 8 * n, 4 * n);
    c.drawImage(avatarFrames(S.skin)[av.dir][f], sx(av.x - .5), sy(av.y - 15 / 16), ts, ts);
  };
  let avDrawn = demo;
  const list = S.ents.filter(e => e.type !== 'belt' && e.type !== 'ubelt' && vis(e)).sort((a, b) => (a.y + a.h) - (b.y + b.h));
  for (const e of list) {
    if (!avDrawn && e.y + e.h > S.av.y) { drawAv(); avDrawn = true; }
    if (e.type === 'deco' && e.v === 'lamp') { // 가로등 불빛
      c.fillStyle = `rgba(254,231,97,${.1 + (Math.floor(t * 3) % 2) * .05})`;
      c.fillRect(sx(e.x - 1), sy(e.y - 1), ts * 3, ts * 3);
    }
    c.drawImage(bSprite(e, t), sx(e.x), sy(e.y), ts * e.w, ts * e.h);
    if (e.type === 'launchpad') drawRocket(e, t, n, ts);
    if (e.type === 'deco' && e.v === 'sign' && e.text) pixelText(e.text, sx(e.x + .5), sy(e.y) - 4 * n, 11, '#ffffff');
    const isChest = e.type === 'chest' || e.type === 'pchest' || e.type === 'rchest';
    if (HAS_ARROW[e.type] && !(isChest && e.noOut)) c.drawImage(SP.arrow[e.dir], sx(e.x), sy(e.y), ts, ts);
    if (e.type === 'rchest' && e.want) badge(SP.item[e.want.item], e.x, e.y, n);
    if (e.type === 'assembler' || e.type === 'precision' || e.type === 'efab') badge(e.recipe ? SP.item[e.recipe] : SP.q, e.x, e.y, n);
    if (BDEF[e.type].tier && e.frec) badge(SP.item[e.frec], e.x, e.y, n);
    if (e.type === 'chest' && e.noOut) badge(SP.item.lock, e.x, e.y, n);
    if (e.type === 'splitter' && e.filt) { // 필터 아이콘을 해당 출구 쪽 가장자리에
      const dirs = splitDirs(e);
      e.filt.forEach((it, i) => {
        if (!it) return;
        const d = dirs[i], px = sx(e.x + .5 + DX[d] * .3) - 4 * n, py = sy(e.y + .5 + DY[d] * .3) - 4 * n;
        c.fillStyle = OUT; c.fillRect(px - n, py - n, 10 * n, 10 * n);
        c.fillStyle = '#c6c6c6'; c.fillRect(px, py, 8 * n, 8 * n);
        c.drawImage(SP.item[it], px, py, 8 * n, 8 * n);
      });
    }
    if (e.type === 'drill' || e.type === 'edrill' || e.type === 'pump') {
      const r = resAt(e.x, e.y), okR = r && (e.type === 'pump' ? r === 'oil' : r !== 'oil' && RESDEF[resType(e.x, e.y)].dr <= BDEF[e.type].dr);
      badge(okR ? SP.item[r] : SP.x, e.x, e.y, n);
    }
    if (BDEF[e.type].power && e._wants && pwOf(e) < .999 && Math.floor(t * 3) % 2)
      c.drawImage(SP.bolt, sx(e.x), sy(e.y), 8 * n, 8 * n);
  }
  if (!avDrawn) drawAv();
  // 드론 (그림자 + 몸체 + 실은 물건)
  for (const d of S.drones) {
    const lift = .55;
    c.fillStyle = 'rgba(24,20,37,.3)'; c.fillRect(sx(d.x - .2), sy(d.y + .1), 6 * n, 2 * n);
    c.drawImage(SP.drone[Math.floor(t * 12) % 2], sx(d.x - .5), sy(d.y - .5 - lift), ts, ts);
    if (d.n) c.drawImage(SP.item[d.item], sx(d.x - .25), sy(d.y - lift + .2), 8 * n, 8 * n);
  }
  // 전선
  c.strokeStyle = '#181425'; c.lineWidth = Math.max(1, n * .75);
  c.beginPath();
  for (const [a, b] of wires) if (vis(a) || vis(b)) {
    const ax = sx(a.x) + 3.5 * n, ay = sy(a.y) + 2.5 * n, bx = sx(b.x) + 3.5 * n, by = sy(b.y) + 2.5 * n;
    c.moveTo(ax, ay); c.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 3 * n, bx, by);
    c.moveTo(ax + 9 * n, ay); c.quadraticCurveTo((ax + bx) / 2 + 9 * n, (ay + by) / 2 + 3 * n, bx + 9 * n, by);
  }
  c.stroke();
  // 파티클
  for (const p of parts) {
    c.globalAlpha = Math.max(0, p.smoke ? 1 - p.t / p.life : 1); c.fillStyle = p.c;
    const s = (p.smoke ? Math.max(1, Math.round(p.s * (1 + p.t))) : p.s) * n;
    c.fillRect(sx(p.x) - (s >> 1), sy(p.y) - (s >> 1), s, s);
  }
  c.globalAlpha = 1;
  // 영토 (사지 않은 땅은 어둡게, 살 수 있는 땅엔 팻말)
  const cx0 = Math.max(0, Math.floor(x0 / CHK)), cx1 = Math.min(NCX - 1, Math.floor(x1 / CHK));
  const cy0 = Math.max(0, Math.floor(y0 / CHK)), cy1 = Math.min(NCY - 1, Math.floor(y1 / CHK));
  const lp = demo ? 0 : landPrice();
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const ci = cy * NCX + cx;
    if (landOwned[ci]) continue;
    c.fillStyle = 'rgba(24,20,37,.5)'; c.fillRect(sx(cx * CHK), sy(cy * CHK), CHK * ts, CHK * ts);
    if (!demo && buyable(ci)) {
      const mx = sx(cx * CHK + CHK / 2), my = sy(cy * CHK + CHK / 2);
      c.drawImage(SP.sign, mx - ts, my - ts * 2, ts * 2, ts * 2);
      pixelText(tr`${fmt(lp)}원`, mx, my + 10 * n, 13, S.money >= lp ? '#ffd84a' : '#ff8a80');
      pixelText(tr`클릭해서 구매`, mx, my + 10 * n + 18 * dpr, 11, '#dddddd');
    }
  }
  // 영토 경계선
  c.fillStyle = 'rgba(254,174,52,.55)';
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    if (!landOwned[cy * NCX + cx]) continue;
    const X = sx(cx * CHK), Y = sy(cy * CHK), L = CHK * ts;
    if (cy === 0 || !landOwned[(cy - 1) * NCX + cx]) c.fillRect(X, Y, L, n);
    if (cy === NCY - 1 || !landOwned[(cy + 1) * NCX + cx]) c.fillRect(X, Y + L - n, L, n);
    if (cx === 0 || !landOwned[cy * NCX + cx - 1]) c.fillRect(X, Y, n, L);
    if (cx === NCX - 1 || !landOwned[cy * NCX + cx + 1]) c.fillRect(X + L - n, Y, n, L);
  }
  if (demo) return;
  // 작업 반경
  const R = reach() + .5, steps = Math.round(R * 12);
  const ra = tool || mining ? .7 : .38;
  for (let i = 0; i < steps; i += 2) {
    const a = i / steps * Math.PI * 2, px = sx(S.av.x + Math.cos(a) * R), py = sy(S.av.y + Math.sin(a) * R);
    c.fillStyle = `rgba(24,20,37,${ra})`; c.fillRect(px - n, py - n, 3 * n, 3 * n);
    c.fillStyle = `rgba(255,255,255,${ra})`; c.fillRect(px - (n >> 1), py - (n >> 1), 2 * n, 2 * n);
  }
  // 설치 미리보기 / 마우스 위치
  const hx = mouse.tx, hy = mouse.ty;
  if (mouse.in && tool && inMap(hx, hy)) {
    const isFloor = tool.startsWith('floor:'), isDeco = tool.startsWith('deco:'), bt = baseType(tool);
    const err = isFloor ? (!owned(hx, hy) ? 'x' : !tileInReach(hx, hy) ? 'x' : null) : placeError(isDeco ? 'deco' : bt, hx, hy);
    const ok = !err || (bt === 'belt' && entAt(hx, hy) && entAt(hx, hy).type === 'belt' && tileInReach(hx, hy));
    c.globalAlpha = .65;
    const um = tool === 'ubelt' && ubeltMatch(hx, hy, rot);
    const gs = isFloor ? SP.item[tool] : isDeco ? bSprite({ type:'deco', v:tool.slice(5), dir:rot }, 0)
      : bt === 'belt' ? BELTS[BDEF[tool].tier || 1][0][rot][bf] : tool === 'ubelt' ? SP.ubelt[um && um.iAmOut ? 'out' : 'in'][rot][bf]
      : tool === 'splitter' ? SP.splitter[rot] : bSprite({ type:tool, dir:rot }, 0);
    const td = toolDef(tool), gw = td.w || 1, gh = td.h || 1;
    c.drawImage(gs, sx(hx), sy(hy), ts * gw, ts * gh);
    if (HAS_ARROW[tool]) c.drawImage(SP.arrow[rot], sx(hx), sy(hy), ts, ts);
    c.globalAlpha = 1;
    c.fillStyle = ok ? 'rgba(99,199,77,.28)' : 'rgba(228,59,68,.4)'; c.fillRect(sx(hx), sy(hy), ts * gw, ts * gh);
    brackets(hx, hy, gw, gh, ok ? '#ffffff' : '#e43b44');
    if (um) brackets(um.partner.x, um.partner.y, 1, 1, '#63c74d');
    if (tool === 'pole') { c.strokeStyle = 'rgba(95,180,255,.8)'; c.lineWidth = n; c.strokeRect(sx(hx - POLE_REACH), sy(hy - POLE_REACH), ts * 5, ts * 5); }
  } else if (mouse.in && inMap(hx, hy)) {
    const e = entAt(hx, hy);
    if (e) brackets(e.x, e.y, e.w, e.h, entInReach(e) || e.type === 'hub' || e.type === 'subhub' ? '#ffffff' : '#e43b44');
    else if (resAt(hx, hy) && owned(hx, hy)) brackets(hx, hy, 1, 1, tileInReach(hx, hy) ? '#ffffff' : '#e43b44');
  }
  if (inspected) brackets(inspected.x, inspected.y, inspected.w, inspected.h, '#feae34');
  if (mining && mining.p > 0 && resAt(mining.x, mining.y)) {
    c.drawImage(CRACK[Math.min(5, 1 + Math.floor(mining.p * 5))], sx(mining.x), sy(mining.y), ts, ts);
  }
  drawPointer(c);
  for (const f of floaters) {
    c.globalAlpha = f.t > .7 ? (1 - f.t) / .3 : 1;
    pixelText(f.text, sx(f.x), sy(f.y) - Math.round(f.t * 24) * n / 2, 12);
  }
  c.globalAlpha = 1;
}
