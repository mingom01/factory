// 윈도우용 실행 파일 만들기:  npm run build  →  dist/Factory-win32-x64/Factory.exe
const { packager } = require('@electron/packager');
const path = require('path');

packager({
  dir:path.join(__dirname, '..'),
  name:'Factory',
  platform:'win32',
  arch:'x64',
  out:path.join(__dirname, '..', 'dist'),
  overwrite:true,
  icon:path.join(__dirname, 'icon.ico'),
  appCopyright:'Factory',
  win32metadata:{ ProductName:'Factory', FileDescription:'Factory', CompanyName:'Factory' },
  // 게임에 필요 없는 것들은 빼고 묶는다
  ignore:[/^\/dist($|\/)/, /^\/tools($|\/)/, /\.bat$/i, /^\/\.claude($|\/)/],
}).then(paths => {
  // 크롬 언어팩은 한국어·영어만 남겨 용량을 줄인다
  const fs = require('fs');
  for (const p of paths) {
    const loc = path.join(p, 'locales');
    for (const f of fs.readdirSync(loc)) if (!['ko.pak', 'en-US.pak'].includes(f)) fs.unlinkSync(path.join(loc, f));
  }
  console.log('완료:', paths.join(', '));
})
  .catch(e => { console.error('빌드 실패:', e); process.exit(1); });
