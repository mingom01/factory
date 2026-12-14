'use strict';
// ============================================================ 월드 (맵, 자원량, 영토)
let tiles, inf, mines = [], terrain;
const landOwned = new Uint8Array(NCX * NCY);
const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const chunkOf = (x, y) => (y >> 4) * NCX + (x >> 4);
const owned = (x, y) => inMap(x, y) && landOwned[chunkOf(x, y)] === 1;
const resType = (x, y) => inMap(x, y) ? tiles[y * W + x] : 0;
const resAt = (x, y) => { const t = resType(x, y); return t ? RESDEF[t].id : null; };
const isInf = (x, y) => inMap(x, y) && inf[y * W + x] === 1;
const START_CHUNKS = [chunkOf(W / 2 - 16, H / 2 - 16), chunkOf(W / 2, H / 2 - 16), chunkOf(W / 2 - 16, H / 2), chunkOf(W / 2, H / 2)];

function genMap(seed) {
  const rnd = mulberry32(seed);
  tiles = new Uint8Array(W * H); inf = new Uint8Array(W * H); mines = [];
  const cx = W / 2, cy = H / 2, centers = [];
  const nearHub = (x, y) => Math.abs(x + .5 - cx) < 4 && Math.abs(y + .5 - cy) < 4.5;
  function findSpot(dmin, dmax, r) {
    let best = null, bs = -1e9;
    for (let a = 0; a < 30; a++) {
      const ang = rnd() * Math.PI * 2, d = dmin + rnd() * (dmax - dmin);
      const px = cx + Math.cos(ang) * d, py = cy + Math.sin(ang) * d * .8;
      if (px < r + 2 || py < r + 2 || px > W - r - 3 || py > H - r - 3) continue;
      let m = 99;
      for (const c of centers) m = Math.min(m, Math.hypot(c[0] - px, c[1] - py) - c[2] - r);
      if (m > bs) { bs = m; best = [px, py, r]; }
    }
    if (best) centers.push(best);
    return best;
  }
  function patch(type, dmin, dmax, r) {
    const s = findSpot(dmin, dmax, r); if (!s) return;
    const [px, py] = s, ph = rnd() * 6;
    for (let y = Math.floor(py - r - 2); y <= py + r + 2; y++) for (let x = Math.floor(px - r - 2); x <= px + r + 2; x++) {
      if (!inMap(x, y) || tiles[y * W + x] || nearHub(x, y)) continue;
      const ang = Math.atan2(y + .5 - py, x + .5 - px);
      const rr = r * (1 + .22 * Math.sin(ang * 3 + ph) + .12 * Math.sin(ang * 5 + ph * 2));
      if (Math.hypot(x + .5 - px, y + .5 - py) < rr) tiles[y * W + x] = type;
    }
  }
  function mine(type, dmin, dmax) {
    const s = findSpot(dmin, dmax, 2.5); if (!s) return;
    const mx = Math.round(s[0]), my = Math.round(s[1]);
    for (let y = my - 1; y <= my + 1; y++) for (let x = mx - 1; x <= mx + 1; x++) { tiles[y * W + x] = type; inf[y * W + x] = 1; }
    mines.push({ x:mx, y:my, type });
  }
  // 시작 영토 안 (유한)
  patch(1, 6, 9, 3); patch(2, 6, 9, 2.6); patch(4, 7, 10, 2.8); patch(3, 7, 10, 2.6);
  patch(5, 9, 12, 2.6); patch(1, 10, 13, 3.4); patch(6, 10, 13, 2.4);
  // 광산 (무한)
  mine(3, 19, 23); mine(4, 20, 25); mine(2, 21, 27); mine(5, 24, 30); mine(6, 28, 36);
  mine(7, 34, 42); mine(T_OIL, 32, 40); mine(T_OIL, 46, 56); mine(8, 50, 60); mine(9, 50, 60); mine(7, 52, 62);
  // 바깥 (유한)
  const outer = [[1, 5], [1, 4.5], [1, 5.5], [1, 4], [2, 3.5], [2, 3], [3, 3.5], [3, 3], [4, 3.8], [4, 3.2], [5, 3.6], [5, 3],
    [6, 3.5], [6, 3], [7, 3.2], [7, 3], [8, 2], [9, 2], [1, 6], [2, 4], [4, 4], [3, 4], [5, 4], [1, 5], [8, 1.8], [9, 1.8]];
  for (const [t, r] of outer) {
    const [dmin, dmax] = t === 8 || t === 9 ? [42, 64] : t === 7 ? [30, 60] : [16, 64];
    patch(t, dmin, dmax, r);
  }
  for (let i = 0; i < 500; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
    if (!tiles[y * W + x] && Math.hypot(x - cx, y - cy) > 6) tiles[y * W + x] = 1;
  }
}

// 자원 남은 양
function defaultAmt(i) { const d = RESDEF[tiles[i]]; return d.amt[0] + Math.floor(hash(i, 11, tiles[i]) * (d.amt[1] - d.amt[0] + 1)); }
function amtAt(x, y) { const i = y * W + x; if (!tiles[i]) return 0; if (inf[i]) return Infinity; return S.amt[i] ?? defaultAmt(i); }
function consumeRes(x, y) { // 1개 소모. 고갈되면 true
  const i = y * W + x;
  if (!tiles[i] || inf[i]) return false;
  const a = amtAt(x, y) - 1;
  S.amt[i] = a;
  if (a <= 0) {
    tiles[i] = 0; mmDirty = true;
    for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (inMap(xx, yy)) drawTile(xx, yy);
    puff(x + .5, y + .5, ['#8b9bb4', '#5a6988', '#c0cbdc'], 10); sfx('deplete');
    return true;
  }
  return false;
}
function applyDepletion() { for (const k in S.amt) if (S.amt[k] <= 0) tiles[+k] = 0; }

// 영토
function rebuildLand() { landOwned.fill(0); for (const c of S.land) landOwned[c] = 1; }
function buyable(c) {
  if (landOwned[c]) return false;
  const cx = c % NCX, cy = (c / NCX) | 0;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
    const x = cx + a, y = cy + b;
    return x >= 0 && y >= 0 && x < NCX && y < NCY && landOwned[y * NCX + x];
  });
}
const landPrice = () => Math.round(200 * Math.pow(S.land.length - 3, 1.5) / 10) * 10;

// ============================================================ 지형 그리기 (16px/칸)
function vnoise(x, y, s, k) {
  const gx = Math.floor(x / s), gy = Math.floor(y / s), fx = x / s - gx, fy = y / s - gy;
  const sm = t => t * t * (3 - 2 * t);
  const a = hash(gx, gy, k), b = hash(gx + 1, gy, k), c = hash(gx, gy + 1, k), d = hash(gx + 1, gy + 1, k);
  const top = a + (b - a) * sm(fx), bot = c + (d - c) * sm(fx);
  return top + (bot - top) * sm(fy);
}
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const TC = Object.fromEntries(Object.entries({ ...GRASS, s:'#e3cc8e', sl:'#f0dea8', sd:'#cfb477', gr:'#6b6b78', gd:'#3a3a44',
  m0:'#5b4636', m1:'#6e5644', m2:'#48372a', pk:'#b86f50', pkd:'#733e39', o0:'#2e2c36', o1:'#3a3744',
  fy:'#fee761', fw:'#ffffff', fp:'#f6757a' }).map(([k, v]) => [k, hex(v)]));

function drawTile(tx, ty) {
  const g = terrain.getContext('2d');
  const img = g.createImageData(16, 16), D = img.data;
  const i0 = ty * W + tx, t = tiles[i0], mineTile = inf[i0] === 1;
  const same = (x, y) => inMap(x, y) && tiles[y * W + x] === t;
  const mineAt = (x, y) => inMap(x, y) && inf[y * W + x] === 1;
  const set = (x, y, c) => { if (x < 0 || y < 0 || x > 15 || y > 15) return; const i = (y * 16 + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; };
  for (let ly = 0; ly < 16; ly++) for (let lx = 0; lx < 16; lx++) {
    const px = tx * 16 + lx, py = ty * 16 + ly, h = hash(px, py, 7);
    const nz = vnoise(px, py, 90, 3) + (dith(px, py) - .5) * .12;
    let c = nz > .6 ? TC.l : nz < .35 ? TC.d : TC.b;
    if (h < .05) c = TC.t; else if (h < .1) c = TC.t2;
    if (mineTile) {
      c = h < .1 ? TC.m1 : h < .18 ? TC.m2 : TC.m0;
      if (t === T_OIL) c = h < .12 ? TC.o1 : TC.o0;
    } else if (t === 6) {
      let edge = 9;
      if (!same(tx - 1, ty)) edge = Math.min(edge, lx);
      if (!same(tx + 1, ty)) edge = Math.min(edge, 15 - lx);
      if (!same(tx, ty - 1)) edge = Math.min(edge, ly);
      if (!same(tx, ty + 1)) edge = Math.min(edge, 15 - ly);
      if (!(edge < 2 && h < .55 - edge * .2)) c = h < .08 ? TC.sd : h < .14 ? TC.sl : TC.s;
    } else if (t >= 2 && t !== 6 && h < .07) c = t === 3 ? TC.gd : TC.gr;
    set(lx, ly, c);
  }
  if (mineTile) { // 광산 테두리 나무 기둥
    for (let k = 0; k < 16; k++) {
      if (!mineAt(tx, ty - 1)) { set(k, 0, TC.pk); set(k, 1, TC.pkd); }
      if (!mineAt(tx, ty + 1)) { set(k, 15, TC.pkd); set(k, 14, TC.pk); }
      if (!mineAt(tx - 1, ty)) { set(0, k, TC.pk); set(1, k, TC.pkd); }
      if (!mineAt(tx + 1, ty)) { set(15, k, TC.pkd); set(14, k, TC.pk); }
    }
  } else if (!t) { // 풀 포기와 꽃
    for (let k = 0; k < 2; k++) {
      if (hash(tx, ty, 20 + k) > .45) continue;
      const x = 3 + Math.floor(hash(tx, ty, 30 + k) * 10), y = 3 + Math.floor(hash(tx, ty, 40 + k) * 10);
      set(x, y, TC.t); set(x - 1, y - 1, TC.t); set(x + 1, y - 2, TC.t); set(x, y + 1, TC.t2); set(x + 1, y, TC.t2);
    }
    if (hash(tx, ty, 50) < .05) {
      const x = 4 + Math.floor(hash(tx, ty, 51) * 8), y = 4 + Math.floor(hash(tx, ty, 52) * 8);
      const pc = hash(tx, ty, 53) < .5 ? TC.fw : TC.fp;
      set(x - 1, y, pc); set(x + 1, y, pc); set(x, y - 1, pc); set(x, y + 1, pc); set(x, y, TC.fy);
    }
  }
  const shadow = (cx, cy, rx, ry) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 > 1) continue;
      const i = (y * 16 + x) * 4; D[i] *= .72; D[i + 1] *= .72; D[i + 2] *= .78;
    }
  };
  if (t === 1) shadow(8.5, 14, 6.5, 2.2);
  else if (t && t !== 6 && t !== T_OIL) shadow(8.5, 13.2, 7, 2.4);
  g.putImageData(img, tx * 16, ty * 16);
  const h = hash(tx, ty, 60);
  if (t === 1) {
    const tv = Math.floor(hash(tx, ty, 61) * 20);
    g.drawImage(h < .28 ? SPR.pine : SPR.tree[tv === 0 ? 5 : tv % 5], tx * 16, ty * 16);
  } else if (t === T_OIL) g.drawImage(SPR.oil, tx * 16, ty * 16);
  else if (KIND[t]) g.drawImage(SPR.boulder[KIND[t]][Math.floor(h * 4)], tx * 16, ty * 16);
}
function buildTerrain() {
  terrain = newCanvas(W * 16, H * 16);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) drawTile(tx, ty);
}
