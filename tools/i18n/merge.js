const fs = require('fs');
const keys = JSON.parse(fs.readFileSync(__dirname + '/all_keys.json', 'utf8'));
const lines = fs.readFileSync(__dirname + '/en.tsv', 'utf8').split(/\r?\n/).filter(Boolean);
const EN = {}, bad = [], seen = new Set();
for (const ln of lines) {
  const tab = ln.indexOf('\t'); const id = +ln.slice(0, tab); let v = ln.slice(tab + 1);
  const k = keys[id]; if (k == null) { bad.push('no key ' + id); continue; }
  seen.add(id);
  if (/^\s/.test(k) && !/^\s/.test(v)) v = ' ' + v;
  if (/\s$/.test(k) && !/\s$/.test(v)) v = v + ' ';
  const nk = (k.match(/\{\}/g) || []).length;
  const nums = [...v.matchAll(/\{(\d+)\}/g)].map(m => +m[1]);
  const nv = nums.length ? Math.max(...nums) + 1 : (v.match(/\{\}/g) || []).length;
  if (nk !== nv) bad.push(`${id}: key has ${nk} {}, en has ${nv}`);
  EN[k] = v;
}
keys.forEach((k, i) => { if (!seen.has(i)) bad.push('missing ' + i + ' ' + k.slice(0, 40)); });
fs.writeFileSync(__dirname + '/../../js/lang_en.js', "'use strict';\n// 영어 사전 (자동 생성: 한국어 원문 → 영어). {} 는 순서대로, {0}{1} 은 번호대로 값이 들어가요.\nconst EN = " + JSON.stringify(EN, null, 1) + ";\n");
console.log('entries', Object.keys(EN).length, 'problems', bad.length); bad.forEach(b => console.log(' ', b));
