// 한글이 든 문자열/템플릿을 tr`...` 로 감싸고, 키 목록을 keys.json 으로 뽑는다
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const DIR = path.join(__dirname, '..', '..', 'js');
const FILES = ['settings.js', 'data.js', 'world.js', 'game.js', 'systems.js', 'render.js', 'ui.js', 'main.js'];
const HAN = /[\uAC00-\uD7A3\u3131-\u318E]/;
const norm = s => s.replace(/\s+/g, ' ');
const keys = new Map();
const apply = process.argv[2] === 'apply';
for (const f of FILES) {
  const file = path.join(DIR, f);
  const src = fs.readFileSync(file, 'utf8');
  const ast = acorn.parse(src, { ecmaVersion:'latest', sourceType:'script', locations:true });
  const edits = [];
  const addKey = (k, node) => { const n = norm(k); if (!keys.has(n)) keys.set(n, `${f}:${node.loc.start.line}`); };
  (function walk(node, parent) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'Literal' && typeof node.value === 'string' && HAN.test(node.value)) {
      const skip = parent && ((parent.type === 'Property' && parent.key === node && !parent.computed) || (parent.type === 'MemberExpression' && parent.property === node));
      if (!skip) {
        addKey(node.value, node);
        const raw = src.slice(node.start + 1, node.end - 1).replace(/`/g, '\`').replace(/\$\{/g, '\${');
        edits.push([node.start, node.end, 'tr`' + raw + '`']);
      }
    } else if (node.type === 'TemplateLiteral' && node.quasis.some(q => HAN.test(q.value.cooked || ''))) {
      const tagged = parent && parent.type === 'TaggedTemplateExpression' && parent.quasi === node;
      if (!tagged) {
        addKey(node.quasis.map(q => q.value.cooked).join('{}'), node);
        edits.push([node.start, node.start, 'tr']);
      } else if (parent.tag.name === 'tr') addKey(node.quasis.map(q => q.value.cooked).join('{}'), node);
    }
    for (const k in node) {
      if (k === 'loc') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach(c => walk(c, node)); else if (v && typeof v.type === 'string') walk(v, node);
    }
  })(ast, null);
  if (apply && edits.length) {
    edits.sort((a, b) => b[0] - a[0]);
    let out = src;
    for (const [s, e, t] of edits) out = out.slice(0, s) + t + out.slice(e);
    fs.writeFileSync(file, out);
  }
  console.log(f, edits.length);
}
fs.writeFileSync(path.join(__dirname, 'keys.json'), JSON.stringify([...keys.entries()], null, 1));
console.log('keys', keys.size);
