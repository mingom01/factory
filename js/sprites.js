'use strict';
// ============================================================ 픽셀 아트 도구
const OUT = '#181425';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dith = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16;
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(x, y, k = 0) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296;
}

// 픽셀 배열에 그린 뒤 바깥 테두리(outline)를 자동으로 둘러 캔버스로 만든다
function mk(w, h, fn, outline = OUT) {
  const px = new Array(w * h).fill(null);
  const P = {
    w, h,
    set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; },
    get(x, y) { return (x < 0 || y < 0 || x >= w || y >= h) ? null : px[y * w + x]; },
    rect(x, y, ww, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) P.set(x + i, y + j, c); },
  };
  fn(P);
  if (outline) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (!px[y * w + x] && (P.get(x - 1, y) || P.get(x + 1, y) || P.get(x, y - 1) || P.get(x, y + 1))) add.push(y * w + x);
    for (const i of add) px[i] = outline;
  }
  const cv = newCanvas(w, h), g = cv.getContext('2d');
  for (let i = 0; i < w * h; i++) if (px[i]) { g.fillStyle = px[i]; g.fillRect(i % w, (i / w) | 0, 1, 1); }
  return cv;
}
const mk16 = (fn, o) => mk(16, 16, fn, o);
function disc(P, cx, cy, r, c) {
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++)
    if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) P.set(x, y, c);
}
function blobMask(cx, cy, rx, ry, seed, bump) {
  return (x, y) => {
    const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, a = Math.atan2(dy, dx);
    const rr = 1 + bump * (Math.sin(a * 3 + seed) * .6 + Math.sin(a * 5 + seed * 2.3) * .4);
    return dx * dx + dy * dy <= rr * rr;
  };
}
// 왼쪽 위에서 빛이 오는 디더링 음영. cols = [어두움, 중간, 밝음, 하이라이트]
function shade(P, mask, cx, cy, rx, ry, cols, x0 = 0, y0 = 0, x1 = P.w - 1, y1 = P.h - 1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!mask(x, y)) continue;
    const dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry;
    const l = -(dx * .5 + dy * .85) + (dith(x, y) - .5) * .45;
    let i = l > .55 ? 3 : l > .05 ? 2 : l > -.5 ? 1 : 0;
    if (!mask(x, y - 1)) i = Math.min(3, i + 1);
    if (!mask(x, y + 1)) i = Math.max(0, i - 1);
    P.set(x, y, cols[i]);
  }
}
function specks(P, mask, n, seed, cols) {
  const r = mulberry32(seed); let placed = 0, tries = 0;
  const used = new Set();
  while (placed < n && tries++ < 200) {
    const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12);
    if (!(mask(x, y) && mask(x + 1, y) && mask(x, y + 1) && mask(x + 1, y + 1))) continue;
    if (used.has(x + ',' + y) || used.has((x + 1) + ',' + y) || used.has(x + ',' + (y + 1)) || used.has((x - 1) + ',' + y) || used.has(x + ',' + (y - 1))) continue;
    P.set(x, y, cols[2]); P.set(x + 1, y, cols[1]); P.set(x, y + 1, cols[1]); P.set(x + 1, y + 1, cols[0]);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) used.add((x + a) + ',' + (y + b));
    placed++;
  }
}
function rot90(cv, k) {
  const c = newCanvas(cv.width, cv.height), g = c.getContext('2d');
  g.translate(cv.width / 2, cv.height / 2); g.rotate(k * Math.PI / 2); g.drawImage(cv, -cv.width / 2, -cv.height / 2);
  return c;
}
function mirrorX(cv) {
  const c = newCanvas(cv.width, cv.height), g = c.getContext('2d');
  g.translate(cv.width, 0); g.scale(-1, 1); g.drawImage(cv, 0, 0); return c;
}

// ============================================================ 팔레트
const ROCK = {
  stone:   ['#4c4c5a', '#6c6c7b', '#8f8f9e', '#b9b9c6'],
  coal:    ['#24242c', '#363641', '#4b4b58', '#686877'],
  iron:    ['#4d4d5a', '#6b6b7a', '#8c8c9b', '#b0b0bd'],
  copper:  ['#4c4644', '#696260', '#88807c', '#aaa29c'],
  bauxite: ['#5a3228', '#7a4535', '#9a5c45', '#bd7a5c'],
  diamond: ['#44444f', '#62626f', '#83838f', '#a8a8b4'],
  emerald: ['#44444f', '#62626f', '#83838f', '#a8a8b4'],
};
const SPECK = {
  coal:    ['#0b0b0f', '#15151b', '#7c7c90'],
  iron:    ['#a8715a', '#d8a283', '#f5d3b5'],
  copper:  ['#9a3b1e', '#d77643', '#feae34'],
  bauxite: ['#b07a3a', '#e0b060', '#f8e0a0'],
  diamond: ['#0a7a8a', '#2ce8f5', '#e0ffff'],
  emerald: ['#137a3a', '#3fd46a', '#c0ffd0'],
};
const LEAF = ['#1d5a3c', '#2d7a3f', '#48a347', '#86d160'];
const PINE = ['#163f31', '#1f5a3b', '#2c7a40', '#4d9f4a'];
const GRASS = { d:'#447f3b', b:'#4f9143', l:'#5ca24c', t:'#6fb657', t2:'#3b7036' };
const KIND = { 2:'stone', 3:'coal', 4:'iron', 5:'copper', 7:'bauxite', 8:'diamond', 9:'emerald' };

// ============================================================ 자연물 스프라이트
function boulder(kind, v) {
  const r = mulberry32(1000 + v * 17 + kind.length * 131);
  return mk16(P => {
    const cols = ROCK[kind];
    const sxp = r() < .5 ? 3.5 : 12.5, sm = blobMask(sxp, 12.6, 2.4, 1.8, r() * 6, .1);
    shade(P, sm, sxp, 12.6, 2.4, 1.8, cols);
    const cx = 8 + (r() - .5) * 1.5, cy = 8.6, m = blobMask(cx, cy, 6.1, 4.9, r() * 6, .16);
    shade(P, m, cx, cy, 6.1, 4.9, cols, 0, 1, 15, 14);
    if (kind === 'stone') {
      const x0 = 6 + Math.floor(r() * 3);
      for (const [a, b] of [[0, 0], [1, 1], [1, 2], [2, 3]]) if (m(x0 + a, 7 + b)) P.set(x0 + a, 7 + b, cols[0]);
      if (m(11, 7)) P.set(11, 7, cols[3]);
    } else specks(P, m, kind === 'coal' ? 4 : 3, 77 + v * 13 + kind.length, SPECK[kind]);
  });
}
function treeSprite(v) {
  const r = mulberry32(500 + v * 31);
  return mk16(P => {
    for (let y = 10; y <= 14; y++) { P.set(7, y, '#9a5f38'); P.set(8, y, '#6b3a24'); P.set(9, y, '#4a2618'); }
    P.set(6, 14, '#6b3a24'); P.set(10, 14, '#4a2618');
    const cx = 8 + (r() - .5), cy = 6.2, m = blobMask(cx, cy, 6.6, 5.6, r() * 6, .13);
    shade(P, m, cx, cy, 6.6, 5.6, LEAF, 0, 0, 15, 12);
    for (let i = 0; i < 10; i++) {
      const x = 1 + Math.floor(r() * 13), y = 1 + Math.floor(r() * 10);
      if (!(m(x, y) && m(x + 1, y + 1))) continue;
      const k = LEAF.indexOf(P.get(x, y));
      if (k < 0) continue;
      P.set(x, y, LEAF[Math.min(3, k + 1)]); P.set(x + 1, y + 1, LEAF[Math.max(0, k - 1)]);
    }
    if (v === 5) for (const [x, y] of [[5, 5], [10, 7]]) if (m(x, y)) { P.set(x, y, '#e43b44'); P.set(x, y - 1, '#f6757a'); }
  }, '#10281f');
}
function pineSprite() {
  return mk16(P => {
    for (let y = 12; y <= 14; y++) { P.set(7, y, '#7a4a2c'); P.set(8, y, '#4a2618'); }
    const tiers = [[1, 5, .6, 3.2], [4, 9, 1.4, 5.2], [7, 12, 2.2, 6.8]];
    for (const [y0, y1, a, b] of tiers) for (let y = y0; y <= y1; y++) {
      const hw = a + (b - a) * (y - y0) / (y1 - y0);
      for (let x = 0; x < 16; x++) {
        const dx = x + .5 - 8;
        if (Math.abs(dx) > hw) continue;
        const l = -dx / hw * .7 - (y - y0) / (y1 - y0) * .5 + .35 + (dith(x, y) - .5) * .5;
        let i = l > .6 ? 3 : l > .1 ? 2 : l > -.4 ? 1 : 0;
        if (y === y1) i = Math.max(0, i - 1);
        P.set(x, y, PINE[i]);
      }
    }
  }, '#0c2219');
}
const oilSprite = () => mk16(P => {
  const m = blobMask(8, 9, 6.2, 4.4, 2.1, .18);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (m(x, y)) P.set(x, y, '#141018');
  for (const [x, y, c] of [[5, 7, '#3a2a55'], [6, 7, '#68386c'], [7, 6, '#3a2a55'], [9, 10, '#262b44'], [10, 10, '#3a4466'], [4, 9, '#262b44']]) P.set(x, y, c);
  P.set(6, 6, '#b55088'); P.set(11, 9, '#8b9bb4');
}, '#0a080c');

// ============================================================ 아이템 스프라이트 (16x16)
function slab(P, x0, y0, w, hTop, hFront, top, hi, front, dark) {
  P.rect(x0, y0, w, hTop, top);
  for (let x = x0; x < x0 + w; x++) P.set(x, y0, hi);
  for (let y = y0; y < y0 + hTop; y++) P.set(x0, y, hi);
  P.rect(x0, y0 + hTop, w, hFront, front);
  for (let x = x0; x < x0 + w; x++) P.set(x, y0 + hTop + hFront - 1, dark);
}
function plates(P, c) { slab(P, 3, 3, 11, 4, 2, ...c); slab(P, 2, 7, 11, 4, 2, ...c); }
function chunk(kind, v) {
  return mk16(P => {
    const cols = ROCK[kind];
    const m = blobMask(8, 8.5, 6, 5.2, 1.3 + v, .18);
    shade(P, m, 8, 8.5, 6, 5.2, cols);
    if (kind === 'stone') { for (const [x, y] of [[5, 7], [6, 8], [9, 6], [10, 10], [11, 10], [7, 11], [4, 10]]) if (m(x, y)) P.set(x, y, cols[0]); }
    else specks(P, m, 4, 300 + v, SPECK[kind]);
  });
}
function gearSprite(P, cx, cy, ro, ri, hole, teeth, phase, cols) {
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
    const dx = x + .5 - cx, dy = y + .5 - cy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const outer = Math.cos(a * teeth + phase) > .1 ? ro : ri;
    if (r > outer || r < hole) continue;
    const l = -(dx * .5 + dy * .85) / ro + (dith(x, y) - .5) * .5;
    let i = l > .45 ? 3 : l > 0 ? 2 : l > -.45 ? 1 : 0;
    if (r < hole + 1.1) i = 0;
    P.set(x, y, cols[i]);
  }
}
const METAL = ['#5a6988', '#8b9bb4', '#c0cbdc', '#ffffff'];
function pcbBase(P) {
  P.rect(1, 3, 14, 10, '#3e8948');
  for (let x = 1; x < 15; x++) { P.set(x, 3, '#63c74d'); P.set(x, 12, '#265c42'); }
  for (let y = 3; y < 13; y++) { P.set(1, y, '#63c74d'); P.set(14, y, '#265c42'); }
  for (let x = 3; x <= 8; x++) P.set(x, 6, '#feae34');
  for (let y = 6; y <= 9; y++) P.set(8, y, '#feae34');
  for (let x = 8; x <= 12; x++) P.set(x, 9, '#feae34');
  for (let x = 3; x <= 6; x++) P.set(x, 10, '#feae34');
  for (const [x, y] of [[3, 6], [12, 9], [3, 10], [6, 10]]) P.set(x, y, '#fee761');
  P.rect(10, 4, 3, 2, '#181425'); P.set(10, 4, '#3a4466');
}
function chipBody(P, x0, y0, s, pin) {
  for (let i = x0 + 1; i < x0 + s - 1; i += 2) { P.set(i, y0 - 2, pin); P.set(i, y0 - 1, '#b86f50'); P.set(i, y0 + s, '#b86f50'); P.set(i, y0 + s + 1, pin); }
  for (let i = y0 + 1; i < y0 + s - 1; i += 2) { P.set(x0 - 2, i, pin); P.set(x0 - 1, i, '#b86f50'); P.set(x0 + s, i, '#b86f50'); P.set(x0 + s + 1, i, pin); }
  P.rect(x0, y0, s, s, '#262b44');
  for (let i = x0; i < x0 + s; i++) P.set(i, y0, '#3a4466');
  for (let i = y0; i < y0 + s; i++) P.set(x0, i, '#3a4466');
}
const ITEM_SPR = {
  wood: () => mk16(P => {
    for (let y = 5; y <= 11; y++) for (let x = 2; x <= 11; x++) {
      let c = y <= 5 ? '#c07a42' : y <= 7 ? '#8a5230' : y <= 9 ? '#6b3a24' : '#4a2618';
      if ((x * 3 + y) % 7 === 0 && y > 5 && y < 11) c = '#3e2016';
      P.set(x, y, c);
    }
    P.set(2, 5, null); P.set(2, 11, null);
    for (let y = 3; y <= 13; y++) for (let x = 9; x <= 15; x++) {
      const dx = (x + .5 - 12) / 2.6, dy = (y + .5 - 8.5) / 3.6, d = dx * dx + dy * dy;
      if (d > 1) continue;
      P.set(x, y, d > .7 ? '#8a5230' : d > .45 ? '#ead4aa' : d > .25 ? '#d9a870' : d > .08 ? '#ead4aa' : '#c28569');
    }
  }),
  stone: () => chunk('stone', 0),
  coal: () => chunk('coal', 1),
  iron_ore: () => chunk('iron', 2),
  copper_ore: () => chunk('copper', 3),
  bauxite: () => chunk('bauxite', 4),
  diamond_ore: () => chunk('diamond', 5),
  emerald_ore: () => chunk('emerald', 6),
  sand: () => mk16(P => {
    const m = (x, y) => { if (y < 5 || y > 12) return false; const hw = Math.min(6.8, (y - 4.2) * 1.05 + .8); return Math.abs(x + .5 - 8) <= hw; };
    shade(P, m, 8, 9, 7, 4.5, ['#c9a86a', '#e3cc8e', '#f0dea8', '#fff6dc']);
    for (const [x, y] of [[5, 10], [9, 8], [11, 11], [7, 12], [3, 12]]) if (m(x, y)) P.set(x, y, '#c9a86a');
  }),
  oil: () => mk16(P => {
    P.rect(4, 2, 8, 12, '#3a4466');
    for (let y = 2; y < 14; y++) { P.set(4, y, '#5a6988'); P.set(5, y, '#5a6988'); P.set(11, y, '#262b44'); }
    for (let x = 4; x < 12; x++) { P.set(x, 4, '#8b9bb4'); P.set(x, 11, '#8b9bb4'); P.set(x, 2, '#5a6988'); }
    P.set(7, 6, '#181425'); P.rect(6, 7, 3, 2, '#181425'); P.set(7, 9, '#181425'); P.set(6, 7, '#b55088');
  }),
  iron_plate: () => mk16(P => { plates(P, ['#c0cbdc', '#ffffff', '#8b9bb4', '#5a6988']); P.set(8, 8, '#ffffff'); P.set(9, 9, '#ffffff'); }),
  copper_plate: () => mk16(P => { plates(P, ['#e98f55', '#fbc08a', '#be4a2f', '#8a2a1f']); P.set(8, 8, '#ffe0b8'); P.set(9, 9, '#ffe0b8'); }),
  aluminum: () => mk16(P => { plates(P, ['#e4ecf7', '#ffffff', '#a8b6c8', '#6f7d94']); P.set(5, 4, '#b8d8ff'); P.set(8, 8, '#b8d8ff'); P.set(9, 9, '#b8d8ff'); }),
  brick: () => mk16(P => {
    slab(P, 2, 3, 12, 3, 3, '#d0643f', '#ec8a60', '#9a3b2a', '#6e2a1f');
    slab(P, 1, 8, 12, 3, 3, '#d0643f', '#ec8a60', '#9a3b2a', '#6e2a1f');
    for (const [x, y] of [[5, 7], [10, 6], [4, 12], [9, 11]]) P.set(x, y, '#7a2e22');
  }),
  silicon: () => mk16(P => {
    const shard = (cx, top, bot, hw) => {
      for (let y = top; y <= bot; y++) {
        const w = y < top + 2 ? (y - top + 1) * hw / 3 : y > bot - 1 ? hw * .7 : hw;
        for (let x = Math.round(cx - w); x < Math.round(cx + w); x++) {
          const f = (x + .5 - cx) / w;
          P.set(x, y, y < top + 2 ? '#dfe6ff' : f < -.35 ? '#a7b6e8' : f < 0 ? '#d0dafa' : f < .5 ? '#7384c4' : '#4f5d99');
        }
      }
    };
    shard(4.5, 7, 13, 2); shard(9, 2, 13, 3.2); shard(12.8, 8, 13, 1.6);
  }),
  diamond: () => mk16(P => {
    const rows = [[4, 5, 10], [5, 4, 11], [6, 3, 12], [7, 4, 11], [8, 5, 10], [9, 6, 9], [10, 7, 8], [11, 7, 8]];
    for (const [y, a, b] of rows) for (let x = a; x <= b; x++) {
      const top = y <= 5, left = x < 8;
      P.set(x, y, top ? (left ? '#e0ffff' : '#9ef5ff') : (left ? '#2ce8f5' : x < 10 ? '#0099db' : '#124e89'));
    }
    for (let x = 3; x <= 12; x++) P.set(x, 6, x < 8 ? '#9ef5ff' : '#2ce8f5');
    P.set(5, 5, '#ffffff'); P.set(6, 4, '#ffffff');
  }),
  emerald: () => mk16(P => {
    for (let y = 3; y <= 12; y++) for (let x = 4; x <= 11; x++) {
      if ((y === 3 || y === 12) && (x === 4 || x === 11)) continue;
      const inner = x >= 6 && x <= 9 && y >= 5 && y <= 10;
      P.set(x, y, inner ? (x < 8 ? '#8af0a8' : '#3fd46a') : (x < 6 || y < 5 ? '#3fd46a' : '#1a7a3a'));
    }
    P.set(6, 5, '#e0ffe8'); P.set(7, 5, '#e0ffe8');
  }),
  plastic: () => mk16(P => {
    for (const [x, y, c, h] of [[5, 6, '#e43b44', '#f6757a'], [10, 5, '#0099db', '#5fd0ff'], [7.5, 10, '#feae34', '#fee761'], [12, 10, '#63c74d', '#a8f080'], [3.5, 11, '#e0e0ea', '#ffffff']]) {
      disc(P, x, y, 2.3, c); P.set(x - 1, y - 1, h);
    }
  }),
  plank: () => mk16(P => {
    plates(P, ['#e4a672', '#f4cf98', '#b86f50', '#733e39']);
    for (const [x, y] of [[6, 5], [7, 5], [8, 5], [10, 4], [11, 4], [5, 9], [6, 9], [9, 10], [10, 10], [11, 10]]) P.set(x, y, '#c9875a');
  }),
  stick: () => mk16(P => {
    for (let i = 0; i < 10; i++) { P.set(3 + i, 12 - i, '#b0703e'); P.set(4 + i, 12 - i, '#6b3a24'); P.set(3 + i, 13 - i, '#4a2618'); }
  }),
  gear: () => mk16(P => gearSprite(P, 8, 8, 7.2, 5.3, 2, 8, 0, METAL)),
  wire: () => mk16(P => {
    for (let y = 2; y <= 13; y++) { P.set(2, y, '#b86f50'); P.set(3, y, '#733e39'); P.set(12, y, '#b86f50'); P.set(13, y, '#733e39'); }
    for (let y = 3; y <= 12; y++) for (let x = 4; x <= 11; x++) {
      P.set(x, y, y % 2 ? '#d77643' : '#f09050');
      if (x === 4 || (x === 5 && y % 2 === 0)) P.set(x, y, '#feae34');
      if (y === 12) P.set(x, y, '#9a3b1e');
    }
  }),
  pcb: () => mk16(P => pcbBase(P)),
  circuit: () => mk16(P => {
    pcbBase(P);
    P.rect(5, 5, 6, 6, '#262b44'); for (let x = 5; x < 11; x++) P.set(x, 5, '#3a4466');
    for (const x of [6, 8, 10]) { P.set(x - 1, 4, '#c0cbdc'); P.set(x - 1, 11, '#c0cbdc'); }
    for (const y of [6, 8]) { P.set(4, y, '#c0cbdc'); P.set(11, y, '#c0cbdc'); }
    P.set(6, 6, '#2ce8f5'); P.set(12, 4, '#e43b44');
  }),
  wafer: () => mk16(P => {
    const cols = ['#b6c4ff', '#9f8fe0', '#6fc7e0', '#d7e0ff'];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x + .5 - 8, dy = y + .5 - 8;
      if (dx * dx + dy * dy > 6.6 * 6.6 || y > 13) continue;
      let c = cols[(((x - y + 32) >> 2)) % 4];
      if (x % 3 === 0 || y % 3 === 0) c = '#5a6988';
      P.set(x, y, c);
    }
    P.set(4, 4, '#ffffff'); P.set(5, 4, '#ffffff'); P.set(4, 5, '#ffffff');
  }),
  chip: () => mk16(P => { chipBody(P, 4, 4, 8, '#feae34'); P.rect(6, 6, 4, 4, '#3a4466'); P.rect(7, 7, 2, 2, '#5a6988'); P.set(5, 5, '#2ce8f5'); }),
  glass: () => mk16(P => {
    P.rect(2, 2, 12, 12, '#9fd8ea');
    for (let i = 2; i < 14; i++) { P.set(i, 2, '#e0f7ff'); P.set(2, i, '#e0f7ff'); P.set(i, 13, '#5fa8c8'); P.set(13, i, '#5fa8c8'); }
    for (const [x, y] of [[4, 6], [5, 5], [6, 4], [4, 8], [5, 7], [6, 6], [7, 5], [8, 4], [9, 11], [10, 10], [11, 9]]) P.set(x, y, '#ffffff');
  }),
  steel: () => mk16(P => { plates(P, ['#7d8aa6', '#a9b6cf', '#4a5670', '#2c3448']); for (const [x, y] of [[5, 4], [11, 4], [4, 8], [10, 8]]) P.set(x, y, '#2c3448'); }),
  battery: () => mk16(P => {
    P.rect(7, 1, 2, 2, '#c0cbdc');
    P.rect(4, 3, 8, 11, '#262b44'); P.rect(4, 3, 8, 4, '#d77643'); P.rect(4, 3, 8, 1, '#feae34');
    for (let y = 3; y < 14; y++) P.set(4, y, y < 7 ? '#feae34' : '#5a6988');
    P.rect(7, 9, 2, 3, '#63c74d'); P.rect(6, 10, 4, 1, '#63c74d');
  }),
  speaker: () => mk16(P => {
    P.rect(3, 1, 10, 14, '#3e2731'); for (let y = 1; y < 15; y++) P.set(3, y, '#733e39');
    disc(P, 8, 10, 3.6, '#5a6988'); disc(P, 8, 10, 2.4, '#3a4466'); disc(P, 8, 10, 1, '#181425'); P.set(6, 8, '#8b9bb4');
    disc(P, 8, 4.5, 1.6, '#8b9bb4'); P.set(7, 4, '#c0cbdc');
  }),
  motor: () => mk16(P => {
    P.rect(1, 4, 10, 8, '#3a4466'); for (let x = 2; x < 11; x += 2) for (let y = 5; y < 11; y++) P.set(x, y, '#5a6988');
    P.rect(1, 4, 10, 1, '#8b9bb4'); P.rect(3, 4, 1, 8, '#d77643');
    P.rect(11, 5, 2, 6, '#c0cbdc'); P.rect(13, 7, 2, 2, '#8b9bb4'); P.set(11, 5, '#ffffff');
  }),
  case: () => mk16(P => {
    P.rect(3, 1, 10, 14, '#c0cbdc'); for (let y = 1; y < 15; y++) { P.set(12, y, '#8b9bb4'); P.set(3, y, '#dfe6f2'); }
    for (const y of [3, 5]) for (let x = 5; x < 11; x++) P.set(x, y, '#5a6988');
    P.set(8, 11, '#63c74d'); P.set(8, 12, '#265c42');
  }),
  screen: () => mk16(P => {
    P.rect(1, 3, 14, 10, '#262b44');
    for (let y = 4; y < 12; y++) for (let x = 2; x < 14; x++) P.set(x, y, y < 7 ? '#0099db' : '#124e89');
    for (const [x, y] of [[3, 5], [4, 4], [4, 5], [5, 4], [11, 9], [12, 8]]) P.set(x, y, '#5fd0ff');
  }),
  camera: () => mk16(P => {
    P.rect(2, 2, 12, 12, '#3a4466'); for (let i = 2; i < 14; i++) { P.set(i, 2, '#5a6988'); P.set(2, i, '#5a6988'); }
    disc(P, 8, 8, 4.4, '#181425'); disc(P, 8, 8, 3, '#124e89'); disc(P, 8, 8, 1.4, '#0a2a4a');
    P.set(6, 6, '#5fd0ff'); P.set(7, 6, '#5fd0ff'); P.set(12, 3, '#e43b44');
  }),
  ram: () => mk16(P => {
    P.rect(1, 4, 14, 7, '#3e8948'); for (let x = 1; x < 15; x++) { P.set(x, 4, '#63c74d'); P.set(x, 11, (x & 1) ? '#feae34' : '#b86f50'); }
    for (const x of [2, 6, 10]) { P.rect(x, 6, 3, 3, '#262b44'); P.set(x, 6, '#3a4466'); }
    P.set(8, 11, null);
  }),
  calculator: () => mk16(P => {
    P.rect(3, 1, 10, 14, '#5a6988'); for (let y = 1; y < 15; y++) P.set(3, y, '#8b9bb4');
    P.rect(4, 2, 8, 3, '#a8e8a0'); P.set(9, 3, '#265c42'); P.set(10, 3, '#265c42'); P.set(7, 3, '#265c42');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) P.rect(4 + c * 3, 6 + r * 3, 2, 2, r === 2 && c === 2 ? '#f77622' : '#c0cbdc');
  }),
  radio: () => mk16(P => {
    for (let i = 0; i < 4; i++) P.set(11 + i * .8, 3 - i, '#c0cbdc');
    P.rect(1, 4, 14, 10, '#b86f50'); for (let x = 1; x < 15; x++) P.set(x, 4, '#e4a672');
    P.rect(2, 6, 6, 7, '#3e2731'); for (let y = 7; y < 13; y += 2) for (let x = 3; x < 8; x += 2) P.set(x, y, '#733e39');
    P.rect(9, 6, 5, 3, '#ead4aa'); P.set(11, 6, '#e43b44'); P.set(11, 7, '#e43b44');
    P.set(10, 11, '#262b44'); P.set(12, 11, '#262b44');
  }),
  fan: () => mk16(P => {
    P.rect(7, 12, 2, 2, '#5a6988'); P.rect(4, 14, 8, 1, '#5a6988');
    disc(P, 8, 7, 6.3, '#8b9bb4'); disc(P, 8, 7, 5.3, '#dfe6f2');
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + .4; for (let r = 1; r <= 4.5; r += .5) { P.set(8 + Math.cos(a) * r, 7 + Math.sin(a) * r, '#0099db'); P.set(8 + Math.cos(a + .3) * r, 7 + Math.sin(a + .3) * r, '#5fd0ff'); } }
    disc(P, 8, 7, 1.2, '#262b44');
  }),
  tv: () => mk16(P => {
    P.rect(6, 12, 4, 2, '#5a6988');
    P.rect(1, 2, 14, 10, '#262b44');
    for (let y = 3; y < 11; y++) for (let x = 2; x < 14; x++) P.set(x, y, y > 8 ? '#63c74d' : '#5fb4ff');
    P.set(10, 4, '#fee761'); P.set(11, 4, '#fee761'); P.set(10, 5, '#fee761'); P.set(11, 5, '#fee761');
    for (let x = 3; x < 9; x++) P.set(x, 8, x > 4 && x < 7 ? '#3e8948' : '#5fb4ff');
  }),
  console: () => mk16(P => {
    P.rect(2, 5, 12, 6, '#3a4466'); P.rect(2, 11, 3, 2, '#3a4466'); P.rect(11, 11, 3, 2, '#3a4466');
    for (let x = 2; x < 14; x++) P.set(x, 5, '#5a6988');
    P.rect(4, 8, 3, 1, '#181425'); P.rect(5, 7, 1, 3, '#181425');
    P.set(11, 7, '#e43b44'); P.set(12, 8, '#0099db'); P.set(10, 8, '#63c74d'); P.set(11, 9, '#feae34');
  }),
  phone: () => mk16(P => {
    P.rect(4, 1, 8, 14, '#181425');
    P.rect(5, 2, 6, 10, '#0099db');
    const app = ['#5fd0ff', '#fee761', '#63c74d', '#e43b44', '#f6757a', '#feae34'];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) P.set(6 + c * 3, 4 + r * 3, app[r * 2 + c]);
    P.rect(7, 13, 2, 1, '#8b9bb4');
  }),
  computer: () => mk16(P => {
    P.rect(1, 1, 14, 9, '#c0cbdc'); P.rect(2, 2, 12, 7, '#124e89');
    P.rect(4, 3, 6, 4, '#dfe6f2'); P.rect(4, 3, 6, 1, '#0099db'); P.set(11, 7, '#fee761');
    P.rect(7, 10, 2, 1, '#8b9bb4');
    P.rect(2, 12, 12, 3, '#8b9bb4'); for (let x = 3; x < 13; x += 2) P.set(x, 13, '#5a6988');
  }),
  laptop: () => mk16(P => {
    P.rect(2, 1, 12, 8, '#3a4466'); P.rect(3, 2, 10, 6, '#0099db'); P.set(4, 3, '#5fd0ff'); P.set(5, 3, '#5fd0ff');
    P.rect(1, 9, 14, 5, '#8b9bb4'); for (let x = 1; x < 15; x++) P.set(x, 9, '#c0cbdc');
    for (let x = 3; x < 13; x += 2) { P.set(x, 10, '#5a6988'); P.set(x + 1, 11, '#5a6988'); }
    P.rect(7, 12, 2, 1, '#c0cbdc');
  }),
  robot: () => mk16(P => {
    P.set(7, 0, '#e43b44'); P.set(8, 0, '#e43b44');
    P.rect(4, 1, 8, 5, '#c0cbdc'); P.set(6, 3, '#2ce8f5'); P.set(9, 3, '#2ce8f5'); P.rect(6, 5, 4, 1, '#5a6988');
    P.rect(3, 7, 10, 6, '#8b9bb4'); P.rect(7, 9, 2, 2, '#feae34');
    P.rect(1, 7, 2, 4, '#5a6988'); P.rect(13, 7, 2, 4, '#5a6988');
    P.rect(5, 13, 2, 2, '#5a6988'); P.rect(9, 13, 2, 2, '#5a6988');
  }),
  ev: () => mk16(P => {
    P.rect(4, 3, 7, 3, '#0099db'); P.rect(5, 4, 2, 2, '#b8e8f5'); P.rect(8, 4, 2, 2, '#b8e8f5');
    P.rect(1, 6, 14, 5, '#0099db'); for (let x = 1; x < 15; x++) P.set(x, 6, '#5fd0ff');
    P.set(14, 7, '#fee761'); P.set(1, 7, '#e43b44');
    P.set(8, 8, '#fee761'); P.set(7, 9, '#fee761');
    disc(P, 4, 11, 2.1, '#181425'); disc(P, 11.5, 11, 2.1, '#181425'); P.set(3, 10, '#8b9bb4'); P.set(11, 10, '#8b9bb4');
  }),
  satellite: () => mk16(P => {
    for (const x0 of [0, 11]) { P.rect(x0, 5, 5, 5, '#124e89'); for (let y = 5; y < 10; y++) for (let x = x0; x < x0 + 5; x++) if (x % 2 === 0 || y === 7) P.set(x, y, '#5fb4ff'); }
    P.rect(5, 7, 1, 1, '#8b9bb4'); P.rect(10, 7, 1, 1, '#8b9bb4');
    P.rect(6, 4, 4, 7, '#feae34'); for (let y = 4; y < 11; y++) P.set(6, y, '#fee761'); P.rect(6, 9, 4, 2, '#c46a24');
    P.rect(7, 1, 2, 3, '#c0cbdc'); P.set(7, 0, '#8b9bb4'); P.set(8, 0, '#8b9bb4');
  }),
  processor: () => mk16(P => {
    chipBody(P, 3, 3, 10, '#feae34');
    P.rect(5, 5, 6, 6, '#feae34'); P.rect(6, 6, 4, 4, '#262b44');
    P.set(6, 6, '#2ce8f5'); P.set(7, 6, '#e0ffff'); P.set(8, 9, '#3fd46a'); P.set(9, 9, '#8af0a8'); P.set(9, 7, '#b55088');
  }),
  // ---------------------------------------------------------------- 우주 시대
  alloy: () => mk16(P => {
    for (const [ox, oy] of [[1, 7], [5, 2]]) {
      P.rect(ox + 1, oy, 8, 2, '#dfe6f2'); P.set(ox + 1, oy, '#ffffff');
      P.rect(ox, oy + 2, 10, 4, '#8b9bb4'); for (let x = ox; x < ox + 10; x++) P.set(x, oy + 5, '#5a6988');
      P.set(ox + 2, oy + 3, '#2ce8f5'); P.set(ox + 3, oy + 3, '#b8f4ff'); P.rect(ox + 6, oy + 3, 2, 1, '#b55088');
    }
  }),
  carbon: () => mk16(P => {
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
      const c = ((x >> 1) + (y >> 1)) & 1;
      P.set(x, y, c ? '#262b44' : '#3a4466');
      if ((x + y) % 7 === 0) P.set(x, y, '#5a6988');
    }
    for (let i = 2; i < 14; i++) { P.set(i, 2, '#5a6988'); P.set(2, i, '#5a6988'); }
    P.set(4, 4, '#8b9bb4'); P.set(5, 4, '#8b9bb4');
  }),
  fiber: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.hypot(x + .5 - 8, y + .5 - 8);
      if ((r > 5.6 && r <= 6.6) || (r > 3.4 && r <= 4.4)) P.set(x, y, y < 8 ? '#c0cbdc' : '#8b9bb4');
    }
    disc(P, 8, 8, 1.6, '#3a4466');
    P.rect(12, 7, 4, 2, '#8b9bb4'); P.set(15, 7, '#2ce8f5'); P.set(15, 8, '#5fd0ff');
    P.set(14, 6, '#b8f4ff'); P.set(13, 10, '#2ce8f5');
  }),
  sensor: () => mk16(P => {
    chipBody(P, 3, 3, 10, '#c0cbdc');
    disc(P, 8, 8, 3.4, '#181425'); disc(P, 8, 8, 2.4, '#124e89'); P.set(7, 7, '#5fd0ff'); P.set(8, 7, '#b8f4ff');
    P.set(11, 4, '#e43b44');
  }),
  battpack: () => mk16(P => {
    P.rect(1, 4, 14, 10, '#3a4466'); for (let x = 1; x < 15; x++) P.set(x, 4, '#5a6988');
    for (let i = 0; i < 3; i++) {
      const x = 2 + i * 4;
      P.rect(x, 5, 3, 7, '#262b44'); P.rect(x, 5, 3, 2, '#d77643'); P.set(x, 5, '#feae34');
      P.rect(x + 1, 2, 1, 2, '#c0cbdc');
    }
    P.rect(2, 12, 12, 1, '#181425'); P.rect(2, 12, 9, 1, '#63c74d');
  }),
  aichip: () => mk16(P => {
    chipBody(P, 3, 3, 10, '#feae34');
    P.rect(5, 5, 6, 6, '#b55088'); P.rect(6, 6, 4, 4, '#262b44');
    for (const [x, y] of [[6, 6], [9, 6], [6, 9], [9, 9]]) P.set(x, y, '#f6757a');
    P.set(7, 7, '#2ce8f5'); P.set(8, 8, '#2ce8f5'); P.set(8, 7, '#ffffff');
  }),
  thruster: () => mk16(P => {
    P.rect(5, 0, 6, 5, '#8b9bb4'); for (let y = 0; y < 5; y++) P.set(5, y, '#c0cbdc'); P.rect(5, 2, 6, 1, '#5a6988');
    for (let y = 5; y < 12; y++) {
      const hw = 3 + Math.floor((y - 5) * .6);
      for (let x = 8 - hw; x < 8 + hw; x++) P.set(x, y, x === 8 - hw ? '#c0cbdc' : x >= 8 + hw - 2 ? '#3a4466' : '#5a6988');
    }
    P.rect(4, 12, 8, 1, '#feae34'); P.rect(5, 13, 6, 1, '#fee761'); P.rect(6, 14, 4, 1, '#feae34'); P.rect(7, 15, 2, 1, '#f77622');
  }),
  qcore: () => mk16(P => {
    disc(P, 8, 8, 6.2, '#3a4466'); disc(P, 8, 8, 5, '#262b44');
    disc(P, 8, 8, 3.6, '#b55088'); disc(P, 8, 8, 2.4, '#f6757a'); disc(P, 7.5, 7.5, 1.1, '#ffffff');
    for (const [x, y] of [[2, 8], [13, 7], [8, 2], [7, 13], [4, 4], [11, 11]]) P.set(x, y, '#2ce8f5');
  }),
  watch: () => mk16(P => {
    P.rect(6, 0, 4, 16, '#262b44'); for (let y = 0; y < 16; y += 3) P.rect(6, y, 4, 1, '#3a4466');
    P.rect(4, 4, 8, 8, '#8b9bb4'); P.rect(4, 4, 8, 1, '#c0cbdc');
    P.rect(5, 5, 6, 6, '#181425');
    for (const [x, y] of [[5, 8], [6, 8], [7, 6], [8, 9], [9, 7], [10, 8]]) P.set(x, y, '#63c74d');
    P.set(12, 6, '#5a6988');
  }),
  tablet: () => mk16(P => {
    P.rect(1, 2, 14, 12, '#181425');
    for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) P.set(x, y, y < 7 ? '#0099db' : '#124e89');
    const app = ['#5fd0ff', '#fee761', '#63c74d', '#e43b44', '#f6757a', '#feae34'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) P.rect(3 + c * 4, 5 + r * 4, 2, 2, app[r * 3 + c]);
    P.set(8, 2, '#3a4466');
  }),
  vr: () => mk16(P => {
    P.rect(3, 3, 10, 2, '#262b44');
    P.rect(1, 5, 14, 7, '#3a4466'); for (let x = 1; x < 15; x++) P.set(x, 5, '#5a6988');
    P.rect(7, 10, 2, 2, '#262b44');
    for (const cx of [4.5, 11.5]) { disc(P, cx, 8.5, 2.3, '#124e89'); P.set(Math.floor(cx) - 1, 7, '#5fd0ff'); }
    P.set(13, 6, '#2ce8f5');
  }),
  uav: () => mk16(P => {
    for (let i = 0; i < 4; i++) { P.set(4 + i, 4 + i, '#5a6988'); P.set(11 - i, 4 + i, '#5a6988'); P.set(4 + i, 11 - i, '#5a6988'); P.set(11 - i, 11 - i, '#5a6988'); }
    for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) { P.rect(x - 2, y, 5, 1, '#c0cbdc'); P.set(x, y, '#262b44'); }
    P.rect(6, 6, 4, 4, '#262b44'); P.rect(6, 6, 4, 1, '#3a4466'); P.set(7, 8, '#2ce8f5'); P.set(8, 10, '#181425'); P.set(7, 10, '#e43b44');
  }),
  server: () => mk16(P => {
    P.rect(3, 1, 10, 14, '#262b44'); for (let y = 1; y < 15; y++) P.set(3, y, '#3a4466');
    for (let i = 0; i < 4; i++) {
      const y = 2 + i * 3;
      P.rect(4, y, 8, 2, '#3a4466'); P.rect(4, y, 8, 1, '#5a6988');
      P.set(10, y + 1, i % 2 ? '#2ce8f5' : '#63c74d'); P.set(5, y + 1, '#181425'); P.set(6, y + 1, '#181425');
    }
  }),
  rocket: () => mk16(P => {
    P.set(7, 0, '#e43b44'); P.set(8, 0, '#e43b44'); P.rect(6, 1, 4, 2, '#e43b44'); P.set(6, 1, '#f6757a');
    P.rect(6, 3, 4, 8, '#dfe6f2'); for (let y = 3; y < 11; y++) { P.set(6, y, '#ffffff'); P.set(9, y, '#a8b4c8'); }
    P.set(7, 5, '#0099db'); P.set(8, 5, '#124e89'); P.set(7, 6, '#124e89'); P.set(8, 6, '#124e89');
    P.rect(6, 8, 4, 1, '#e43b44');
    P.rect(4, 9, 2, 3, '#e43b44'); P.rect(10, 9, 2, 3, '#a22633'); P.rect(6, 11, 4, 1, '#5a6988');
    P.rect(6, 12, 4, 1, '#feae34'); P.rect(7, 13, 2, 2, '#fee761'); P.set(7, 15, '#f77622');
  }),
  rover: () => mk16(P => {
    P.rect(1, 3, 14, 2, '#124e89'); for (let x = 1; x < 15; x += 2) P.set(x, 3, '#5fb4ff');
    P.rect(3, 5, 10, 5, '#c0cbdc'); P.rect(3, 5, 10, 1, '#dfe6f2'); P.rect(3, 9, 10, 1, '#8b9bb4');
    P.rect(11, 0, 1, 3, '#8b9bb4'); P.rect(10, 0, 3, 1, '#5a6988'); P.set(12, 0, '#e43b44');
    P.rect(5, 6, 3, 2, '#feae34');
    for (const x of [3.5, 8, 12.5]) { disc(P, x, 12.5, 1.9, '#262b44'); P.set(Math.floor(x), 12, '#8b9bb4'); }
  }),
  station: () => mk16(P => {
    for (const [x0, y0] of [[0, 1], [11, 1], [0, 10], [11, 10]]) {
      P.rect(x0, y0, 5, 5, '#124e89');
      for (let y = y0; y < y0 + 5; y++) for (let x = x0; x < x0 + 5; x++) if ((x + y) % 2 === 0) P.set(x, y, '#5fb4ff');
    }
    P.rect(2, 6, 1, 4, '#8b9bb4'); P.rect(13, 6, 1, 4, '#8b9bb4');
    P.rect(1, 7, 14, 2, '#8b9bb4'); P.rect(1, 7, 14, 1, '#c0cbdc');
    P.rect(5, 5, 6, 6, '#dfe6f2'); P.rect(5, 10, 6, 1, '#a8b4c8'); P.rect(6, 6, 4, 4, '#c0cbdc');
    P.set(7, 7, '#feae34'); P.set(8, 7, '#fee761'); P.set(8, 8, '#feae34'); P.set(7, 8, '#c46a24');
    P.rect(7, 2, 2, 3, '#8b9bb4'); P.rect(7, 11, 2, 3, '#8b9bb4'); P.set(7, 1, '#e43b44');
  }),
  star: () => mk16(P => {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.1 : 7.4; pts.push([8 + Math.cos(a) * r, 8.6 + Math.sin(a) * r]); }
    const inside = (x, y) => { let c = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (inside(x + .5, y + .5)) P.set(x, y, x + y < 15 ? '#fee761' : '#feae34');
    P.set(7, 5, '#ffffff'); P.set(7, 6, '#ffffff'); P.set(6, 7, '#fff7c2');
  }),
};

// ============================================================ 건물 스프라이트
function boxBase(P, top, hi, front, dark, yF) {
  P.rect(1, 1, 14, yF - 1, top);
  for (let x = 1; x < 15; x++) P.set(x, 1, hi);
  for (let y = 1; y < yF; y++) P.set(1, y, hi);
  P.rect(1, yF, 14, 15 - yF, front);
  for (let x = 1; x < 15; x++) P.set(x, 14, dark);
}
function drillSprite(f, electric) {
  return mk16(P => {
    if (electric) boxBase(P, '#6d7ea3', '#9fb0d0', '#3a4466', '#262b44', 11);
    else boxBase(P, '#f0a93c', '#fcd36a', '#c46a24', '#8a3c1c', 11);
    const stripe = electric ? '#feae34' : '#262b44';
    for (let y = 11; y <= 13; y++) for (let x = 1; x < 15; x++) if (((x + y) & 3) < 2) P.set(x, y, stripe);
    const rim = electric ? '#262b44' : '#8a3c1c', lip = electric ? '#9fb0d0' : '#fcd36a';
    disc(P, 8, 6, 4.3, rim); disc(P, 8, 6.4, 4, lip); disc(P, 8, 6, 3.6, '#181425');
    for (let k = 0; k < 3; k++) {
      const a = f * .7 + k * 2.094;
      for (let r = .5; r <= 3; r += .5) P.set(8 + Math.cos(a) * r, 6 + Math.sin(a) * r, electric ? '#2ce8f5' : '#c0cbdc');
    }
    P.set(7, 5, '#8b9bb4'); P.set(8, 5, '#ffffff'); P.set(7, 6, '#8b9bb4'); P.set(8, 6, '#8b9bb4');
    if (electric) { P.set(3, 3, '#feae34'); P.set(3, 4, '#fee761'); P.set(12, 3, '#feae34'); P.set(12, 4, '#fee761'); }
    else { P.set(3, 3, '#8a3c1c'); P.set(12, 3, '#8a3c1c'); P.set(3, 9, '#8a3c1c'); P.set(12, 9, '#8a3c1c'); }
  });
}
function fireRows(P, f, x0, x1, yb, cols) {
  const r = mulberry32(f * 7 + x0);
  for (let x = x0; x <= x1; x++) {
    const hgt = 1 + Math.floor(r() * 3);
    for (let k = 0; k < hgt; k++) P.set(x, yb - k, cols[Math.min(k, cols.length - 1)]);
  }
}
function furnaceSprite(f) {
  return mk16(P => {
    boxBase(P, '#8f8f9e', '#b9b9c6', '#6c6c7b', '#4c4c5a', 9);
    for (const y of [3, 6]) for (let x = 2; x < 15; x++) P.set(x, y, '#6c6c7b');
    for (const [x, y0, y1] of [[5, 1, 3], [10, 1, 3], [3, 4, 6], [8, 4, 6], [13, 4, 6], [5, 7, 8], [10, 7, 8]])
      for (let y = y0; y <= y1; y++) P.set(x, y, '#6c6c7b');
    for (let x = 2; x < 15; x++) P.set(x, 11, '#4c4c5a');
    P.rect(4, 10, 8, 4, f ? '#3a1a10' : '#181425'); P.set(4, 10, '#6c6c7b'); P.set(11, 10, '#6c6c7b');
    if (f) { fireRows(P, f, 5, 10, 13, ['#f77622', '#feae34', '#fee761']); for (let x = 4; x <= 11; x++) P.set(x, 14, '#be4a2f'); }
    P.rect(11, 0, 3, 3, '#6c6c7b'); P.rect(11, 0, 3, 1, '#262b44'); P.set(11, 1, '#8f8f9e');
  });
}
function furnace2Sprite(f) {
  return mk16(P => {
    boxBase(P, '#6d7ea3', '#9fb0d0', '#3a4466', '#262b44', 9);
    for (let x = 3; x < 13; x += 2) for (let y = 3; y <= 6; y++) P.set(x, y, '#4f5d80');
    P.rect(4, 10, 8, 4, f ? '#5a1a08' : '#181425');
    for (let x = 4; x < 12; x++) P.set(x, 10, '#8b9bb4');
    if (f) fireRows(P, f, 5, 10, 13, ['#f77622', '#feae34', '#fee761']);
    P.set(13, 3, f ? '#63c74d' : '#265c42');
  });
}
function furnace3Sprite(f) {
  return mk16(P => {
    boxBase(P, '#3a2a55', '#68386c', '#262b44', '#181425', 9);
    for (let x = 2; x < 15; x++) P.set(x, 4, '#b55088');
    P.rect(5, 2, 6, 2, '#181425'); P.set(6, 2, f ? '#2ce8f5' : '#124e89'); P.set(9, 2, f ? '#2ce8f5' : '#124e89');
    P.rect(4, 10, 8, 4, f ? '#123a5a' : '#181425');
    for (let x = 4; x < 12; x++) P.set(x, 10, '#b55088');
    if (f) fireRows(P, f, 5, 10, 13, ['#0099db', '#2ce8f5', '#e0ffff']);
  });
}
function sawSprite(f) {
  return mk16(P => {
    boxBase(P, '#c07a4a', '#e4a672', '#733e39', '#3e2731', 11);
    for (const y of [4, 8]) for (let x = 2; x < 15; x++) P.set(x, y, '#9a5a3a');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x + .5 - 8, dy = y + .5 - 6.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r <= 4.3) P.set(x, y, r < 1.6 ? '#5a6988' : (dx + dy < -1 ? '#ffffff' : '#c0cbdc'));
      else if (r <= 5.4 && ((Math.floor((a + Math.PI) / (Math.PI / 6)) + f) & 1)) P.set(x, y, '#8b9bb4');
    }
    P.set(8, 6, '#ffffff');
  });
}
function farmSprite(stage) {
  return mk16(P => {
    P.rect(1, 3, 14, 12, '#6b4a30');
    for (let x = 1; x < 15; x++) { P.set(x, 3, '#b86f50'); P.set(x, 14, '#733e39'); }
    for (let y = 3; y < 15; y++) { P.set(1, y, '#b86f50'); P.set(14, y, '#733e39'); }
    for (let y = 5; y < 14; y += 2) for (let x = 3; x < 13; x += 3) P.set(x, y, '#5a3a24');
    // 자라는 나무
    const h = [2, 4, 6, 8][stage];
    for (let y = 13 - h + 1; y <= 13; y++) { P.set(7, y, '#9a5f38'); P.set(8, y, '#6b3a24'); }
    const cr = [1.3, 2.4, 3.6, 4.6][stage];
    const cy = 13 - h - cr * .4;
    const m = blobMask(8, cy, cr + .4, cr, 1, .1);
    shade(P, m, 8, cy, cr + .4, cr, LEAF, 0, 0, 15, 13);
  });
}
function asmSprite(f) {
  return mk16(P => {
    boxBase(P, '#6d7ea3', '#9fb0d0', '#3a4466', '#262b44', 12);
    for (let x = 1; x < 15; x++) P.set(x, 12, '#0099db');
    P.rect(3, 3, 10, 8, '#181425');
    gearSprite(P, 8, 7, 3.9, 2.8, 1, 6, f * .52, METAL);
    for (const [x, y] of [[2, 2], [13, 2], [2, 10], [13, 10]]) P.set(x, y, '#c0cbdc');
  });
}
function precSprite(f) {
  return mk16(P => {
    boxBase(P, '#c0cbdc', '#ffffff', '#8b9bb4', '#5a6988', 12);
    P.rect(3, 3, 10, 7, '#68386c'); P.rect(4, 4, 8, 5, '#2d1b3d');
    P.rect(6, 5, 4, 3, '#181425');
    for (const x of [6, 9]) { P.set(x, 4, '#feae34'); P.set(x, 8, '#feae34'); }
    P.set(7, 6, f ? '#2ce8f5' : '#0099db');
    P.set(12, 11, f ? '#63c74d' : '#265c42'); P.set(10, 11, '#e43b44');
    for (let x = 3; x < 13; x++) P.set(x, 13, '#5a6988');
  });
}
function efabSprite(f) {
  return mk16(P => {
    boxBase(P, '#4a8a9a', '#7fc4d0', '#265a66', '#193c3e', 12);
    P.rect(2, 5, 12, 3, '#262b44'); for (let x = 2; x < 14; x++) if (((x + f) & 3) === 0) P.set(x, 6, '#3a4466');
    const itemCols = ['#e43b44', '#0099db', '#feae34'];
    for (let i = 0; i < 3; i++) P.set(2 + ((i * 4 + f) % 12), 6, itemCols[i]);
    P.rect(7, 2, 2, 3, '#feae34'); P.set(7, 2, '#fee761'); P.rect(6, 4, 4, 1, '#c46a24');
    P.rect(3, 9, 3, 2, '#181425'); P.set(4, 9, f ? '#63c74d' : '#2ce8f5');
    P.set(12, 3, f ? '#e43b44' : '#a22633');
    for (let x = 1; x < 15; x++) P.set(x, 12, '#2ce8f5');
  });
}
function refinerySprite(f) {
  return mk16(P => {
    P.rect(1, 11, 14, 4, '#3a4466'); for (let x = 1; x < 15; x++) { P.set(x, 11, '#5a6988'); P.set(x, 14, '#262b44'); }
    const tank = (x0, w, y0) => {
      P.rect(x0, y0, w, 12 - y0, '#c0cbdc');
      for (let y = y0; y < 12; y++) { P.set(x0, y, '#ffffff'); P.set(x0 + w - 1, y, '#8b9bb4'); }
      for (let x = x0 + 1; x < x0 + w - 1; x++) { P.set(x, y0 - 1, '#dfe6f2'); P.set(x, y0 + 3, '#8b9bb4'); }
    };
    tank(2, 6, 3); tank(9, 5, 5);
    P.rect(7, 7, 3, 1, '#feae34');
    P.set(4, 8, f ? '#63c74d' : '#265c42'); P.set(11, 9, '#e43b44');
  });
}
function pumpSprite(f) {
  return mk16(P => {
    P.rect(2, 12, 12, 3, '#3a4466'); for (let x = 2; x < 14; x++) P.set(x, 12, '#5a6988');
    P.rect(7, 5, 2, 7, '#8b9bb4'); P.set(7, 5, '#c0cbdc');
    const ang = Math.sin(f * Math.PI / 2) * .35;
    for (let i = -5; i <= 5; i++) { const x = 8 + Math.cos(ang) * i, y = 5 + Math.sin(ang) * i; P.set(x, y, '#e43b44'); P.set(x, y + 1, '#a22633'); }
    const hx = 8 + Math.cos(ang) * -6, hy = 5 + Math.sin(ang) * -6;
    P.rect(hx - 1, hy - 1, 2, 4, '#feae34');
    P.set(hx, hy + 3, '#262b44'); P.set(hx, hy + 4, '#262b44');
    P.rect(11, 9, 3, 3, '#5a6988');
  });
}
function genSprite(f) {
  return mk16(P => {
    boxBase(P, '#a22633', '#e43b44', '#6b1a24', '#3e1018', 10);
    for (let x = 3; x < 13; x += 3) for (let y = 3; y <= 7; y++) P.set(x, y, '#7a1c28');
    P.rect(4, 10, 8, 4, '#181425'); for (let x = 4; x < 12; x++) P.set(x, 10, '#8b9bb4');
    if (f) fireRows(P, f, 5, 10, 13, ['#f77622', '#feae34', '#fee761']);
    P.rect(11, 0, 3, 4, '#5a6988'); P.rect(11, 0, 3, 1, '#262b44');
    P.set(3, 2, '#fee761'); P.set(4, 3, '#feae34'); P.set(3, 4, '#fee761');
  });
}
const solarSprite = () => mk16(P => {
  P.rect(1, 2, 14, 11, '#8b9bb4');
  P.rect(2, 3, 12, 9, '#124e89');
  for (let y = 3; y < 12; y++) for (let x = 2; x < 14; x++) if (x === 6 || x === 10 || y === 6 || y === 9) P.set(x, y, '#5a6988');
  for (const [x, y] of [[3, 4], [4, 4], [3, 5], [7, 4], [11, 7]]) P.set(x, y, '#5fb4ff');
  P.rect(7, 13, 2, 2, '#5a6988');
});
const poleSprite = () => mk16(P => {
  for (let y = 3; y <= 14; y++) { P.set(7, y, '#9a5f38'); P.set(8, y, '#6b3a24'); }
  P.rect(3, 3, 10, 1, '#9a5f38'); P.rect(3, 4, 10, 1, '#6b3a24');
  P.set(3, 2, '#c0cbdc'); P.set(12, 2, '#c0cbdc'); P.set(7, 2, '#c0cbdc');
});
const chestSprite = (band = '#3e2731') => mk16(P => {
  P.rect(1, 2, 14, 5, '#b86f50'); for (let x = 1; x < 15; x++) P.set(x, 2, '#e4a672');
  for (let x = 2; x < 15; x++) P.set(x, 4, '#9a5a3a');
  P.rect(1, 7, 14, 1, band);
  if (band !== '#3e2731') { P.rect(1, 3, 2, 3, band); P.rect(13, 3, 2, 3, band); }
  P.rect(1, 8, 14, 6, '#9a5a3a'); for (let y = 8; y < 14; y++) P.set(1, y, '#b86f50');
  for (let x = 2; x < 15; x++) { P.set(x, 10, '#733e39'); P.set(x, 13, '#5a2e22'); }
  P.rect(7, 6, 2, 3, '#c0cbdc'); P.set(7, 8, '#8b9bb4'); P.set(8, 8, '#8b9bb4');
});
const splitSprite = () => mk16(P => {
  P.rect(1, 1, 14, 14, '#3a4466');
  for (let i = 1; i < 15; i++) { P.set(i, 1, '#5a6988'); P.set(1, i, '#5a6988'); P.set(i, 14, '#262b44'); P.set(14, i, '#262b44'); }
  const Y = '#feae34', Yd = '#c46a24';
  for (let y = 5; y <= 11; y++) { P.set(7, y, Y); P.set(8, y, Yd); }
  P.rect(7, 3, 2, 1, Y); P.rect(6, 4, 4, 1, Y);
  for (let x = 4; x <= 11; x++) { P.set(x, 8, Y); P.set(x, 9, Yd); }
  P.rect(3, 7, 1, 4, Y); P.rect(2, 8, 1, 2, Y); P.rect(12, 7, 1, 4, Y); P.rect(13, 8, 1, 2, Y);
});
function hubSprite(f) {
  return mk(48, 48, P => {
    P.rect(1, 1, 46, 42, '#3a4466');
    for (let y = 1; y < 43; y++) for (let x = 1; x < 47; x++) if ((x + y) % 6 === 0 && (x & 1)) P.set(x, y, '#44507a');
    for (let x = 1; x < 47; x++) P.set(x, 1, '#5a6988');
    for (let y = 1; y < 43; y++) P.set(1, y, '#5a6988');
    P.rect(1, 43, 46, 4, '#262b44'); for (let x = 1; x < 47; x++) P.set(x, 46, '#181425');
    for (let x = 4; x < 44; x += 6) P.rect(x, 44, 3, 2, '#feae34');
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
      const dx = x + .5 - 24, dy = y + .5 - 22, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r <= 16.5 && r > 15) P.set(x, y, '#8b9bb4');
      else if (r <= 15) {
        P.set(x, y, '#262b44');
        if (r > 12 && r <= 13.5) P.set(x, y, ((Math.floor((a + Math.PI) / (Math.PI / 8)) + f) & 1) ? '#feae34' : '#3a4466');
      }
    }
    gearSprite(P, 24, 22, 9, 6.8, 3, 8, 0, METAL);
    disc(P, 24, 22, 2.6, '#feae34'); P.set(23, 21, '#fee761');
    const lit = f % 2 ? '#63c74d' : '#265c42';
    for (const [x, y] of [[4, 4], [42, 4], [4, 38], [42, 38]]) P.rect(x, y, 2, 2, lit);
  });
}
// 아바타 (dir 0 위, 1 오른쪽, 2 아래, 3 왼쪽 / f 걷기 프레임)
function avatarSprite(dir, f, sk = SKINS.worker) {
  const side = dir === 1 || dir === 3;
  const s = mk16(P => {
    const skin = sk.robot ? '#c0cbdc' : '#e8b796', skinD = sk.robot ? '#8b9bb4' : '#c28569';
    const suit = sk.suit, suitD = sk.suitD, boot = sk.robot ? '#3a4466' : '#3e2731', hair = sk.hair || '#733e39';
    const lighten = c => '#' + [1, 3, 5].map(i => Math.min(255, parseInt(c.slice(i, i + 2), 16) + 60).toString(16).padStart(2, '0')).join('');
    // 다리
    const lf = f === 1 ? -1 : 0, rf = f === 2 ? -1 : 0;
    if (side) {
      const a = f === 1 ? 1 : f === 2 ? -1 : 0;
      P.rect(7 + a, 12, 2, 2, suitD); P.rect(7 + a, 14, 2, 1, boot);
      P.rect(7 - a, 12, 2, 2, suitD); P.rect(7 - a, 14, 2, 1, boot);
    } else {
      P.rect(6, 12 + lf, 2, 2, suitD); P.rect(6, 14 + lf, 2, 1, boot);
      P.rect(8, 12 + rf, 2, 2, suitD); P.rect(8, 14 + rf, 2, 1, boot);
    }
    // 몸
    const bx = side ? 6 : 5, bw = side ? 4 : 6;
    P.rect(bx, 8, bw, 4, suit);
    for (let y = 8; y < 12; y++) P.set(bx, y, lighten(suit));
    P.rect(bx, 11, bw, 1, sk.robot ? '#3a4466' : '#3e2731'); P.set(bx + (bw >> 1), 11, sk.robot ? '#2ce8f5' : '#feae34');
    if (!side) {
      P.rect(4, 8, 1, 3, suit); P.set(4, 11, skin); P.rect(11, 8, 1, 3, suitD); P.set(11, 11, skin);
      if (dir === 2 && sk.strap) { P.set(6, 9, sk.strap); P.set(9, 9, sk.strap); }
      if (dir === 2 && sk.tie) { P.rect(7, 8, 2, 1, sk.shirt); P.set(7, 9, sk.tie); P.set(8, 9, sk.tie); P.set(7, 10, sk.tie); }
      if (dir === 2 && sk.robot) { P.set(7, 9, '#feae34'); P.set(8, 9, '#feae34'); }
    } else { P.rect(8, 9, 2, 2, suitD); P.set(9, 11, skin); }
    // 머리
    P.rect(5, 4, 6, 4, skin);
    for (let x = 5; x < 11; x++) P.set(x, 7, skinD);
    const eye = sk.robot ? '#2ce8f5' : OUT;
    if (dir === 2) { P.set(6, 5, eye); P.set(9, 5, eye); if (!sk.robot) { P.set(7, 6, '#c28569'); P.set(8, 6, '#c28569'); } }
    else if (dir === 0) { if (!sk.robot) P.rect(5, 4, 6, 3, hair); }
    else { P.set(9, 5, eye); P.set(10, 6, skinD); if (!sk.robot) P.rect(5, 4, 2, 3, hair); }
    if (sk.glasses && dir !== 0) {
      if (dir === 2) { P.rect(5, 5, 2, 1, '#8b9bb4'); P.rect(9, 5, 2, 1, '#8b9bb4'); P.set(6, 5, OUT); P.set(9, 5, OUT); P.set(7, 5, '#8b9bb4'); P.set(8, 5, '#8b9bb4'); }
      else { P.rect(9, 5, 2, 1, '#8b9bb4'); P.set(9, 5, OUT); }
    }
    // 머리 위: 모자 / 머리카락 / 안테나 / 헬멧
    if (sk.robot) {
      P.rect(5, 3, 6, 1, '#8b9bb4'); P.set(7, 2, '#5a6988'); P.set(7, 1, '#e43b44'); P.set(8, 1, '#e43b44');
    } else if (sk.helmet) {
      P.rect(4, 1, 8, 7, sk.helm || '#f4f4f8'); for (let y = 1; y < 8; y++) { P.set(4, y, sk.helmL || '#ffffff'); P.set(11, y, sk.helmD || '#b0b8c8'); }
      if (dir !== 0) {
        const vx = dir === 2 ? 5 : 7, vw = dir === 2 ? 6 : 4;
        P.rect(vx, 3, vw, 4, sk.visor || '#3a6ab0'); const vh = sk.visorL || '#b8e8f5'; P.set(vx, 3, vh); P.set(vx + 1, 3, vh); P.set(vx, 4, vh);
      }
    } else if (sk.hat) {
      P.rect(4, 3, 8, 1, sk.hatD); P.rect(5, 1, 6, 2, sk.hat); P.set(5, 1, lighten(sk.hat)); P.set(6, 1, lighten(sk.hat));
      if (sk.brim) { P.rect(3, 3, 10, 1, sk.hatD); }
      if (side) P.rect(9, 3, 3, 1, sk.hat);
      if (sk.lamp && dir !== 0) { if (dir === 2) { P.set(7, 2, '#fee761'); P.set(8, 2, '#fee761'); } else P.set(10, 2, '#fee761'); }
    } else {
      P.rect(5, 2, 6, 2, hair); P.set(5, 2, lighten(hair));
      if (dir !== 0) P.rect(5, 4, side ? 2 : 1, 1, hair);
    }
  });
  return dir === 3 ? mirrorX(s) : s;
}
const avatarCache = {};
function avatarFrames(id) {
  if (!SKINS[id]) id = 'worker';
  if (!avatarCache[id]) avatarCache[id] = [0, 1, 2, 3].map(d => [0, 1, 2].map(f => avatarSprite(d, f, SKINS[id])));
  return avatarCache[id];
}
// 로켓 발사대 (48x48): 콘크리트 받침 + 화염 홈 + 오른쪽 철탑
function launchpadSprite(f) {
  return mk(48, 48, P => {
    P.rect(1, 6, 46, 41, '#8b9bb4');
    for (let y = 6; y < 47; y++) for (let x = 1; x < 47; x++) {
      if ((x - 1) % 9 === 0 || (y - 6) % 9 === 0) P.set(x, y, '#7a8aa3');
      if (x < 4 || x > 43 || y < 9 || y > 43) P.set(x, y, ((x + y) >> 1) % 2 ? '#feae34' : '#262b44');
    }
    for (let x = 1; x < 47; x++) P.set(x, 46, '#3a4466');
    P.rect(15, 21, 18, 18, '#3a4466'); P.rect(17, 23, 14, 14, '#181425');
    for (let i = 17; i < 31; i += 3) { P.set(i, 23, '#5a6988'); P.set(17, i, '#5a6988'); }
    P.rect(18, 38, 12, 2, '#5a6988');
    // 철탑
    P.rect(37, 0, 2, 40, '#a22633'); P.rect(42, 0, 2, 40, '#a22633');
    for (let y = 1; y < 40; y += 4) { P.rect(37, y, 7, 1, '#e43b44'); P.set(39 + (y >> 2) % 3, y + 2, '#e43b44'); }
    P.rect(30, 12, 8, 1, '#5a6988'); P.rect(30, 26, 8, 1, '#5a6988');
    P.rect(36, 40, 9, 3, '#5a6988');
    const lit = f ? '#fee761' : '#c46a24';
    P.set(40, 0, lit); P.set(41, 0, lit);
    for (const [x, y] of [[6, 13], [6, 38], [33, 44]]) P.rect(x, y, 2, 2, f ? '#e43b44' : '#a22633');
  });
}
// 발사대에 서 있는 로켓 (16x32)
function rocketBigSprite() {
  return mk(16, 32, P => {
    for (let y = 0; y < 7; y++) { const hw = Math.min(3, Math.floor(y * .55) + 1); P.rect(8 - hw, y, hw * 2, 1, '#e43b44'); P.set(8 - hw, y, '#f6757a'); }
    P.rect(5, 7, 6, 20, '#dfe6f2');
    for (let y = 7; y < 27; y++) { P.set(5, y, '#ffffff'); P.set(10, y, '#a8b4c8'); }
    disc(P, 8, 11, 1.7, '#124e89'); P.set(7, 10, '#5fd0ff');
    P.rect(5, 16, 6, 2, '#e43b44'); P.rect(5, 16, 1, 2, '#f6757a');
    P.rect(6, 19, 4, 1, '#a8b4c8');
    P.rect(2, 21, 3, 6, '#e43b44'); P.rect(11, 21, 3, 6, '#a22633'); P.rect(2, 26, 3, 1, '#a22633');
    P.rect(5, 27, 6, 2, '#5a6988'); P.rect(6, 29, 4, 2, '#3a4466');
  });
}
// 보조 허브 (32x32)
function subhubSprite(f) {
  return mk(32, 32, P => {
    P.rect(1, 1, 30, 26, '#3a4466');
    for (let x = 1; x < 31; x++) P.set(x, 1, '#5a6988');
    for (let y = 1; y < 27; y++) P.set(1, y, '#5a6988');
    P.rect(1, 27, 30, 4, '#262b44'); for (let x = 1; x < 31; x++) P.set(x, 30, '#181425');
    for (let x = 3; x < 29; x += 5) P.rect(x, 28, 3, 1, '#2ce8f5');
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const dx = x + .5 - 16, dy = y + .5 - 14, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r <= 11 && r > 10) P.set(x, y, '#8b9bb4');
      else if (r <= 10) {
        P.set(x, y, '#262b44');
        if (r > 8 && r <= 9) P.set(x, y, ((Math.floor((a + Math.PI) / (Math.PI / 6)) + f) & 1) ? '#2ce8f5' : '#3a4466');
      }
    }
    chipBody(P, 12, 10, 8, '#feae34'); P.rect(14, 12, 4, 4, '#3a4466'); P.set(14, 12, '#2ce8f5');
    const lit = f % 2 ? '#63c74d' : '#265c42';
    for (const [x, y] of [[3, 3], [27, 3]]) P.rect(x, y, 2, 2, lit);
  });
}
const arrowSprite = () => mk16(P => { P.rect(7, 1, 2, 1, '#ffffff'); P.rect(6, 2, 4, 1, '#ffffff'); P.rect(5, 3, 6, 1, '#ffffff'); });
const pointerSprite = () => mk16(P => {
  for (let y = 1; y <= 7; y++) { P.set(6, y, '#fee761'); P.set(7, y, '#feae34'); P.set(8, y, '#feae34'); P.set(9, y, '#f77622'); }
  for (let y = 8; y <= 13; y++) { const hw = 13 - y; for (let x = 8 - hw - 1; x < 8 + hw + 1; x++) P.set(x, y, x < 7 ? '#fee761' : x > 8 ? '#f77622' : '#feae34'); }
});
const qSprite = () => mk16(P => {
  P.rect(6, 3, 4, 1, '#fee761'); P.set(5, 4, '#fee761'); P.set(10, 4, '#feae34'); P.set(10, 5, '#feae34');
  P.set(9, 6, '#feae34'); P.set(8, 7, '#feae34'); P.set(8, 8, '#feae34'); P.set(8, 10, '#feae34');
});
const xSprite = () => mk16(P => { for (let i = 3; i <= 12; i++) { P.set(i, i, '#e43b44'); P.set(i + 1, i, '#e43b44'); P.set(15 - i, i, '#e43b44'); P.set(14 - i, i, '#e43b44'); } });
const boltSprite = () => mk16(P => {
  const pts = [[9, 1], [8, 2], [7, 3], [6, 4], [5, 5], [4, 6], [5, 7], [6, 7], [7, 7], [8, 7], [7, 8], [6, 9], [5, 10], [4, 11], [3, 12]];
  for (const [x, y] of pts) { P.set(x, y, '#fee761'); P.set(x + 1, y, '#feae34'); P.set(x + 2, y, '#feae34'); }
  P.rect(9, 7, 3, 1, '#feae34');
});
const coinSprite = () => mk16(P => {
  disc(P, 8, 8, 6.3, '#c46a24'); disc(P, 7.6, 7.6, 5.6, '#feae34'); disc(P, 7.6, 7.6, 3.6, '#f0a030');
  for (let y = 5; y <= 10; y++) P.set(7, y, '#c46a24');
  P.set(5, 4, '#fee761'); P.set(4, 5, '#fee761'); P.set(4, 6, '#fee761');
});
const infSprite = () => mk16(P => {
  P.rect(1, 3, 14, 10, '#b86f50'); P.rect(2, 4, 12, 8, '#e4a672');
  const pts = [[4, 7], [5, 6], [6, 6], [7, 7], [8, 8], [9, 9], [10, 9], [11, 8], [11, 7], [10, 6], [9, 6], [8, 7], [7, 8], [6, 9], [5, 9], [4, 8]];
  for (const [x, y] of pts) P.set(x, y, '#3e2731');
});
const signSprite = () => mk16(P => {
  P.rect(7, 9, 2, 6, '#6b3a24');
  P.rect(2, 2, 12, 8, '#b86f50'); P.rect(3, 3, 10, 6, '#e4a672');
  disc(P, 8, 6, 2.3, '#feae34'); P.set(7, 5, '#fee761'); P.set(8, 5, '#c46a24'); P.set(8, 6, '#c46a24'); P.set(8, 7, '#c46a24');
});

// 벨트: 진행 방향 u(0→16)와 좌우 위치 lat 로 무늬 계산
// 벨트 등급별 색: 1 노랑(기본), 2 빨강(고속), 3 파랑(초고속)
const BELT_PAL = {
  1:{ railL:'#8b9bb4', railR:'#3a4466', chev:'#feae34', chevD:'#b86f50' },
  2:{ railL:'#e43b44', railR:'#a22633', chev:'#fee761', chevD:'#c46a24' },
  3:{ railL:'#0099db', railR:'#124e89', chev:'#2ce8f5', chevD:'#0a6a8a' },
};
function beltPix(u, lat, f, pal = BELT_PAL[1]) {
  if (lat < 1 || lat >= 15) return '#181425';
  if (lat < 2) return pal.railL;
  if (lat >= 14) return pal.railR;
  const v = ((Math.floor(u) - f) % 8 + 8) % 8, a = Math.floor(Math.abs(lat - 7.5));
  if (a < 4 && v === 5 - a) return pal.chev;
  if (a < 4 && v === 4 - a) return pal.chevD;
  return ((Math.floor(u) - f) & 3) === 0 ? '#262b44' : '#3a4466';
}
const BELT = [[], [], []];               // 기본 벨트 (예전 코드 호환)
const BELTS = { 1:BELT, 2:[[], [], []], 3:[[], [], []] };
function buildBelts() {
  for (const tier of [1, 2, 3]) {
    const pal = BELT_PAL[tier], B = BELTS[tier];
    for (let f = 0; f < 8; f++) {
      const st = mk16(P => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, beltPix(15 - y, x, f, pal)); }, null);
      const cl = mk16(P => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
          const d = Math.hypot(x + .5, y + .5);
          if (d >= 16) continue;
          P.set(x, y, beltPix((1 - Math.atan2(y + .5, x + .5) / (Math.PI / 2)) * 16, d, f, pal));
        }
      }, null);
      const cr = mirrorX(cl);
      for (let d = 0; d < 4; d++) {
        (B[0][d] = B[0][d] || [])[f] = rot90(st, d);
        (B[1][d] = B[1][d] || [])[f] = rot90(cl, d);
        (B[2][d] = B[2][d] || [])[f] = rot90(cr, d);
      }
    }
  }
}
// 지하 벨트 (위쪽을 향할 때 기준). 입구: 아래 벨트 → 위 굴, 출구: 아래 굴 → 위 벨트
function ubeltSprite(out, f) {
  return mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
      if (out ? y <= 7 : y >= 8) P.set(x, y, beltPix(15 - y, x, f));
    const y0 = out ? 7 : 1, y1 = out ? 14 : 8;
    P.rect(1, y0, 14, y1 - y0 + 1, '#8b9bb4');
    for (let x = 1; x < 15; x++) { P.set(x, y0, '#c0cbdc'); P.set(x, y1, '#3a4466'); }
    for (let y = y0; y <= y1; y++) { P.set(1, y, '#c0cbdc'); P.set(14, y, '#3a4466'); P.set(0, y, '#181425'); P.set(15, y, '#181425'); }
    for (let x = 3; x < 13; x += 2) P.set(x, out ? y1 - 1 : y0 + 1, '#feae34');
    // 굴 입구 (벨트 쪽으로 열림)
    const my0 = out ? y0 : y1 - 3, my1 = out ? y0 + 3 : y1;
    for (let y = my0; y <= my1; y++) for (let x = 3; x <= 12; x++) {
      const edge = out ? y === my1 : y === my0;
      if (edge && (x === 3 || x === 12)) continue;
      P.set(x, y, '#181425');
    }
  }, null);
}
// ---------- 드론 기지 / 드론
function droneportSprite(f) {
  return mk16(P => {
    boxBase(P, '#5a6988', '#8b9bb4', '#3a4466', '#262b44', 12);
    disc(P, 8, 6.5, 5, '#262b44'); disc(P, 8, 6.5, 4, '#3a4466');
    P.rect(5, 4, 1, 5, '#fee761'); P.rect(10, 4, 1, 5, '#fee761'); P.rect(6, 6, 4, 1, '#fee761');   // H 표시
    for (const [x, y] of [[2, 2], [13, 2], [2, 10], [13, 10]]) P.set(x, y, f ? '#63c74d' : '#265c42');
    for (let x = 2; x < 14; x += 2) P.set(x, 13, '#feae34');
  });
}
function droneSprite(f) {
  return mk16(P => {
    P.rect(5, 6, 6, 4, '#c0cbdc'); for (let x = 5; x < 11; x++) P.set(x, 6, '#ffffff'); P.rect(5, 9, 6, 1, '#8b9bb4');
    P.set(7, 7, '#2ce8f5'); P.set(8, 7, '#2ce8f5');
    for (const [x, y] of [[3, 4], [12, 4], [3, 11], [12, 11]]) {
      P.set(x, y, '#5a6988');
      if (f) { P.set(x - 1, y, '#dfe6f2'); P.set(x + 1, y, '#dfe6f2'); } else { P.set(x, y - 1, '#dfe6f2'); P.set(x, y + 1, '#dfe6f2'); }
    }
    P.set(4, 5, '#8b9bb4'); P.set(11, 5, '#8b9bb4'); P.set(4, 10, '#8b9bb4'); P.set(11, 10, '#8b9bb4');
  });
}

// ---------- 장식 (16x16)
const DECO_SPR = {
  lamp: f => mk16(P => {
    P.rect(7, 5, 2, 9, '#3a4466'); P.set(7, 5, '#5a6988'); P.rect(5, 14, 6, 1, '#262b44');
    P.rect(5, 1, 6, 4, '#262b44'); P.rect(6, 2, 4, 2, f ? '#fee761' : '#feae34'); P.set(6, 2, '#ffffff');
  }),
  fence: () => mk16(P => {
    for (const x of [2, 13]) { P.rect(x, 5, 2, 9, '#9a5f38'); P.set(x, 5, '#c07a4a'); }
    for (const y of [7, 11]) { P.rect(0, y, 16, 2, '#b86f50'); for (let x = 0; x < 16; x++) P.set(x, y, '#e4a672'); }
  }),
  flower: () => mk16(P => {
    const cols = ['#e43b44', '#fee761', '#f6757a', '#ffffff', '#b55088', '#0099db'];
    const r = mulberry32(7);
    for (let i = 0; i < 7; i++) {
      const x = 2 + Math.floor(r() * 11), y = 3 + Math.floor(r() * 10), c = cols[i % cols.length];
      P.set(x, y + 1, '#3e8948'); P.set(x - 1, y, c); P.set(x + 1, y, c); P.set(x, y - 1, c); P.set(x, y, '#fee761');
    }
  }, '#265c42'),
  pot: () => mk16(P => {
    P.rect(4, 10, 8, 4, '#be4a2f'); P.rect(3, 9, 10, 1, '#d77643'); for (let y = 10; y < 14; y++) P.set(4, y, '#d77643');
    const m = blobMask(8, 6, 4.5, 3.6, 2, .15); shade(P, m, 8, 6, 4.5, 3.6, LEAF, 0, 0, 15, 8);
    P.set(6, 4, '#e43b44'); P.set(10, 6, '#fee761');
  }),
  bench: () => mk16(P => {
    P.rect(1, 5, 14, 2, '#b86f50'); P.rect(1, 8, 14, 3, '#c07a4a'); for (let x = 1; x < 15; x++) { P.set(x, 5, '#e4a672'); P.set(x, 8, '#e4a672'); }
    for (const x of [2, 12]) { P.rect(x, 11, 2, 3, '#3a4466'); P.rect(x, 4, 2, 1, '#3a4466'); }
  }),
  tree: () => treeSprite(2),
  flag: f => mk16(P => {
    P.rect(3, 1, 1, 14, '#8b9bb4'); P.set(3, 0, '#feae34'); P.rect(1, 14, 5, 1, '#3a4466');
    for (let y = 2; y < 8; y++) for (let x = 4; x < 13; x++) {
      const wave = Math.round(Math.sin((x - 4) * .8 + f * 2) * .6);
      P.set(x, y + wave, y < 4 ? '#e43b44' : y < 6 ? '#ffffff' : '#0099db');
    }
  }),
  sign: () => mk16(P => {
    P.rect(7, 9, 2, 6, '#6b3a24');
    P.rect(1, 2, 14, 8, '#b86f50'); P.rect(2, 3, 12, 6, '#e4a672');
    for (const y of [4, 6]) for (let x = 3; x < 13; x++) if (x % 3) P.set(x, y, '#9a5a3a');
  }),
  fountain: f => mk16(P => {
    disc(P, 8, 9, 6.8, '#8f8f9e'); disc(P, 8, 9, 5.6, '#0099db'); disc(P, 8, 9, 3.4, '#5fb4ff');
    P.rect(7, 4, 2, 6, '#b9b9c6');
    const sp = f ? [[6, 3], [10, 3], [5, 5], [11, 5]] : [[7, 2], [8, 2], [6, 4], [10, 4]];
    for (const [x, y] of sp) P.set(x, y, '#dff6ff');
    P.set(5, 10, '#ffffff'); P.set(11, 8, '#ffffff');
  }),
  statue: () => mk16(P => {
    P.rect(3, 12, 10, 3, '#8f8f9e'); for (let x = 3; x < 13; x++) P.set(x, 12, '#b9b9c6');
    P.rect(6, 4, 4, 8, '#feae34'); for (let y = 4; y < 12; y++) P.set(6, y, '#fee761');
    disc(P, 8, 2.8, 2.2, '#feae34'); P.set(7, 2, '#fee761');
    P.rect(4, 5, 2, 1, '#feae34'); P.rect(10, 3, 1, 3, '#feae34'); P.set(10, 2, '#fee761');
  }),
};
// ---------- 바닥 (테두리 없음, 타일 전체)
const FLOOR_SPR = {
  concrete: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x, y, 91);
      P.set(x, y, x === 0 || y === 0 ? '#9a9aa6' : h < .08 ? '#8a8a96' : h < .14 ? '#c4c4cc' : '#b0b0ba');
    }
  }, null),
  wood: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2, seam = (x + row * 5) % 16 === 0;
      P.set(x, y, y % 4 === 3 || seam ? '#9a5a3a' : (hash(x, y, 92) < .1 ? '#c9875a' : '#d9a066'));
    }
  }, null),
  tile: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, x % 8 === 0 || y % 8 === 0 ? '#b0b8c8' : (x % 8 === 1 && y % 8 === 1 ? '#ffffff' : '#e8eef8'));
  }, null),
  checker: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) P.set(x, y, ((x >> 3) + (y >> 3)) % 2 ? '#262b44' : '#e8eef8');
  }, null),
  brick: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const off = (y >> 2) % 2 ? 4 : 0;
      P.set(x, y, y % 4 === 0 || (x + off) % 8 === 0 ? '#7a3a2a' : (hash(x, y, 93) < .12 ? '#d0643f' : '#b4533a'));
    }
  }, null),
  path: () => mk16(P => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x, y, 94);
      P.set(x, y, h < .15 ? '#6c6c7b' : h < .35 ? '#b9b9c6' : h < .5 ? '#8f8f9e' : '#a89a80');
    }
  }, null),
};
const CRACK = [];
function buildCracks() {
  const r = mulberry32(99), pts = [], walkers = [[7, 8], [8, 7]];
  for (let i = 0; i < 60; i++) {
    const w = walkers[i % walkers.length];
    const out = [Math.sign(w[0] + .5 - 8) || 1, Math.sign(w[1] + .5 - 8) || 1];
    if (r() < .55) { if (r() < .5) w[0] += out[0]; else w[1] += out[1]; }
    else { const d = Math.floor(r() * 4); w[0] += DX[d]; w[1] += DY[d]; }
    w[0] = Math.max(1, Math.min(14, w[0])); w[1] = Math.max(1, Math.min(14, w[1]));
    pts.push([w[0], w[1]]);
    if (i % 12 === 11) walkers.push([7 + Math.floor(r() * 3), 7 + Math.floor(r() * 3)]);
  }
  for (let k = 1; k <= 5; k++) CRACK[k] = mk16(P => { for (let i = 0; i < k * 12; i++) P.set(pts[i][0], pts[i][1], 'rgba(24,20,37,.85)'); }, null);
}

const SP = {};
const SPR = { boulder:{}, tree:[], pine:null, oil:null };
function buildSprites() {
  SP.drill = [0, 1, 2].map(f => drillSprite(f, false));
  SP.edrill = [0, 1, 2].map(f => drillSprite(f, true));
  SP.furnace = [0, 1, 2, 3].map(furnaceSprite);
  SP.furnace2 = [0, 1, 2, 3].map(furnace2Sprite);
  SP.furnace3 = [0, 1, 2, 3].map(furnace3Sprite);
  SP.sawmill = [0, 1].map(sawSprite);
  SP.treefarm = [0, 1, 2, 3].map(farmSprite);
  SP.assembler = [0, 1].map(asmSprite);
  SP.precision = [0, 1].map(precSprite);
  SP.refinery = [0, 1].map(refinerySprite);
  SP.efab = [0, 1, 2, 3].map(efabSprite);
  SP.pump = [0, 1, 2, 3].map(pumpSprite);
  SP.generator = [0, 1, 2, 3].map(genSprite);
  SP.solar = solarSprite();
  SP.pole = poleSprite();
  SP.chest = chestSprite();
  SP.pchest = chestSprite('#e43b44'); SP.rchest = chestSprite('#0099db');
  SP.droneport = [0, 1].map(droneportSprite); SP.drone = [0, 1].map(droneSprite);
  SP.deco = {}; for (const k in DECO_SPR) SP.deco[k] = [0, 1].map(f => DECO_SPR[k](f));
  SP.fenceV = rot90(SP.deco.fence[0], 1);
  SP.floor = {}; for (const k in FLOOR_SPR) SP.floor[k] = FLOOR_SPR[k]();
  const sp = splitSprite(); SP.splitter = [0, 1, 2, 3].map(d => rot90(sp, d));
  SP.hub = [0, 1, 2, 3].map(hubSprite);
  const ar = arrowSprite(); SP.arrow = [0, 1, 2, 3].map(d => rot90(ar, d));
  SP.avatar = avatarFrames('worker');
  SP.subhub = [0, 1, 2, 3].map(subhubSprite);
  SP.launchpad = [0, 1].map(launchpadSprite); SP.rocketBig = rocketBigSprite();
  SP.pointer = pointerSprite(); SP.q = qSprite(); SP.x = xSprite(); SP.bolt = boltSprite();
  SP.coin = coinSprite(); SP.inf = infSprite(); SP.sign = signSprite();
  buildBelts(); buildCracks();
  SP.ubelt = { in:[0, 1, 2, 3].map(() => []), out:[0, 1, 2, 3].map(() => []) };
  for (let f = 0; f < 8; f++) for (const m of ['in', 'out']) {
    const s = ubeltSprite(m === 'out', f);
    for (let d = 0; d < 4; d++) SP.ubelt[m][d][f] = rot90(s, d);
  }
  for (let v = 0; v < 6; v++) SPR.tree.push(treeSprite(v));
  SPR.pine = pineSprite(); SPR.oil = oilSprite();
  for (const k of Object.values(KIND)) SPR.boulder[k] = [0, 1, 2, 3].map(v => boulder(k, v));
  SP.item = {};
  for (const id in ITEM_SPR) SP.item[id] = ITEM_SPR[id]();
  const bi = { belt:BELT[0][1][0], ubelt:SP.ubelt.in[0][0], drill:SP.drill[0], edrill:SP.edrill[0], furnace:SP.furnace[1], furnace2:SP.furnace2[1], furnace3:SP.furnace3[1],
    sawmill:SP.sawmill[0], treefarm:SP.treefarm[3], assembler:SP.assembler[0], precision:SP.precision[1], efab:SP.efab[1], refinery:SP.refinery[1],
    pump:SP.pump[1], generator:SP.generator[1], pole:SP.pole, solar:SP.solar, chest:SP.chest, splitter:SP.splitter[0], subhub:SP.subhub[0],
    belt2:BELTS[2][0][1][0], belt3:BELTS[3][0][1][0], pchest:SP.pchest, rchest:SP.rchest, droneport:SP.droneport[1] };
  for (const k in SP.deco) SP.item['deco:' + k] = SP.deco[k][0];
  for (const k in SP.floor) SP.item['floor:' + k] = SP.floor[k];
  SP.item['floor:erase'] = SP.x;
  for (const b in bi) SP.item[BDEF[b].item] = bi[b];
  const hi = newCanvas(16, 16), hg = hi.getContext('2d'); hg.imageSmoothingEnabled = false; hg.drawImage(SP.hub[0], 0, 0, 16, 16);
  SP.item.hub = hi;
  const sh = newCanvas(16, 16), sg = sh.getContext('2d'); sg.imageSmoothingEnabled = false; sg.drawImage(SP.subhub[0], 0, 0, 16, 16);
  SP.item.b_subhub = sh;
  const lp = newCanvas(16, 16), lg = lp.getContext('2d'); lg.imageSmoothingEnabled = false; lg.drawImage(SP.launchpad[1], 0, 0, 16, 16); lg.drawImage(SP.rocketBig, 4, 0, 8, 16);
  SP.item.b_launchpad = lp;
  SP.item.lock = mk16(P => { P.rect(4, 7, 8, 7, '#8b9bb4'); P.rect(4, 7, 8, 1, '#c0cbdc'); P.rect(5, 3, 1, 4, '#5a6988'); P.rect(10, 3, 1, 4, '#5a6988'); P.rect(6, 2, 4, 1, '#5a6988'); P.rect(7, 9, 2, 3, '#262b44'); });
  SP.item.coin = SP.coin; SP.item.sign = SP.sign; SP.item.bolt = SP.bolt; SP.item.avatar = SP.avatar[2][0];
}
const RES_COL = { wood:['#6b3a24', '#48a347'], stone:['#8f8f9e', '#6c6c7b'], coal:['#363641', '#15151b'],
  iron_ore:['#8c8c9b', '#d8a283'], copper_ore:['#88807c', '#d77643'], sand:['#e3cc8e', '#c9a86a'],
  bauxite:['#9a5c45', '#e0b060'], diamond_ore:['#83838f', '#2ce8f5'], emerald_ore:['#83838f', '#3fd46a'] };
