// Factory 데스크톱 앱 (Electron)
// - 게임 파일을 app:// 주소로 띄운다 (인터넷 필요 없음)
// - 세이브는 사용자 폴더의 saves/ 에 파일로 저장 (이전 판은 .bak 로 보관)
const { app, BrowserWindow, protocol, net, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
// 자가 진단: FACTORY_SELFTEST=1 로 실행하면 창 없이 저장·불러오기를 확인하고 결과를 출력한 뒤 종료 (임시 폴더 사용)
const SELFTEST = !!process.env.FACTORY_SELFTEST;
if (SELFTEST) app.setPath('userData', path.join(require('os').tmpdir(), 'factory-selftest-' + Date.now()));
protocol.registerSchemesAsPrivileged([{ scheme:'app', privileges:{ standard:true, secure:true, supportFetchAPI:true, corsEnabled:true } }]);

const saveDir = () => { const d = path.join(app.getPath('userData'), 'saves'); fs.mkdirSync(d, { recursive:true }); return d; };
const safeId = id => String(id).replace(/[^a-zA-Z0-9_-]/g, '');
function writeAtomic(file, text) {
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  fs.writeFileSync(file + '.tmp', text);
  fs.renameSync(file + '.tmp', file);
}
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { // 깨졌으면 백업본으로
    try { return JSON.parse(fs.readFileSync(file + '.bak', 'utf8')); } catch (e2) { return null; }
  }
}

ipcMain.handle('save:list', () => {
  const d = saveDir();
  return fs.readdirSync(d).filter(f => f.endsWith('.meta.json'))
    .map(f => { const m = readJson(path.join(d, f)); return m && { ...m, id:f.replace('.meta.json', '') }; })
    .filter(Boolean);
});
ipcMain.handle('save:load', (_, id) => readJson(path.join(saveDir(), safeId(id) + '.json')));
ipcMain.handle('save:save', (_, id, json, meta) => {
  const d = saveDir(), s = safeId(id);
  writeAtomic(path.join(d, s + '.json'), json);
  writeAtomic(path.join(d, s + '.meta.json'), JSON.stringify(meta));
  return true;
});
ipcMain.handle('save:remove', (_, id) => {
  const d = saveDir(), s = safeId(id);
  for (const f of [s + '.json', s + '.meta.json', s + '.json.bak', s + '.meta.json.bak'])
    try { fs.unlinkSync(path.join(d, f)); } catch (e) {}
  return true;
});
ipcMain.handle('save:dir', () => saveDir());

let win;
ipcMain.on('win:fullscreen', (_, on) => { if (win) win.setFullScreen(!!on); });
ipcMain.on('app:quit', () => app.quit());

app.whenReady().then(() => {
  protocol.handle('app', req => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT)) return new Response('forbidden', { status:403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    show:!SELFTEST,
    width:1600, height:900, minWidth:1024, minHeight:640, backgroundColor:'#181425', title:'Factory',
    icon:path.join(__dirname, 'icon.ico'),
    webPreferences:{ preload:path.join(__dirname, 'preload.js'), contextIsolation:true, nodeIntegration:false },
  });
  win.loadURL('app://game/index.html');
  if (SELFTEST) win.webContents.once('did-finish-load', async () => {
    try {
      const r = await win.webContents.executeJavaScript(`(async () => {
        await new Promise(r => setTimeout(r, 1500));
        const out = { native:!!window.native, store:store === FileStore, firebaseOff:!window.FIREBASE_CONFIG,
          font:document.fonts.check('12px Galmuri11'), lang:LANG, title:!document.getElementById('title').classList.contains('hidden') };
        const st = makeState('selftest', 42); st.money = 777;
        await store.save('t1', JSON.stringify(st), metaOf(st));
        const list = await store.list(); const back = await store.load('t1');
        out.saveRoundtrip = list.length === 1 && back && back.money === 777;
        await store.remove('t1'); out.removed = (await store.list()).length === 0;
        return out;
      })()`);
      console.log('SELFTEST', JSON.stringify(r));
    } catch (e) { console.log('SELFTEST_FAIL', e.message); }
    app.quit();
  });
  // F11 로도 전체화면
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
});
app.on('window-all-closed', () => app.quit());
