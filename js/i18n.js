'use strict';
// ============================================================ 언어 (한국어 기본, 영어 사전은 lang_en.js)
// 코드 속 한글 문자열은 tr`...` 로 감싸져 있고, 영어일 때 EN 사전에서 바꿔 끼운다.
// 사전에 없는 문장은 한국어 그대로 나온다 (게임이 깨지지 않게).
const LANG = (() => {
  try { return (JSON.parse(localStorage.getItem('factory2_settings') || '{}') || {}).lang || 'ko'; } catch (e) { return 'ko'; }
})();
const trNorm = s => s.replace(/\s+/g, ' ');
const trKeys = new WeakMap();
function tr(strs, ...vals) {
  let key = trKeys.get(strs);
  if (key === undefined) { key = trNorm(strs.join('{}')); trKeys.set(strs, key); }
  const en = LANG === 'en' && typeof EN !== 'undefined' ? EN[key] : null;
  if (en == null) { let s = strs[0]; for (let i = 0; i < vals.length; i++) s += vals[i] + strs[i + 1]; return s; }
  if (!vals.length) return en;
  if (en.includes('{0}')) return en.replace(/\{(\d+)\}/g, (_, i) => vals[+i]);
  let i = 0;
  return en.replace(/\{\}/g, () => vals[i++]);
}
const LOCALE = LANG === 'en' ? 'en-US' : 'ko-KR';
// index.html 에 박힌 글자(탭 이름, 버튼 등)도 바꿔 준다
function translateStatic(root = document.body) {
  if (LANG !== 'en' || typeof EN === 'undefined') return;
  document.documentElement.lang = 'en';
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const k = trNorm(n.nodeValue).trim();
    if (k && EN[k] != null) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN[k]);
  }
  root.querySelectorAll('[title]').forEach(el => { const k = trNorm(el.title).trim(); if (EN[k] != null) el.title = EN[k]; });
}
document.addEventListener('DOMContentLoaded', () => translateStatic());
