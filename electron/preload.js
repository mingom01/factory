// 게임 페이지에 window.native 로 파일 저장·창 제어 기능을 열어 준다
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('native', {
  list: () => ipcRenderer.invoke('save:list'),
  load: id => ipcRenderer.invoke('save:load', id),
  save: (id, json, meta) => ipcRenderer.invoke('save:save', id, json, meta),
  remove: id => ipcRenderer.invoke('save:remove', id),
  saveDir: () => ipcRenderer.invoke('save:dir'),
  setFullscreen: on => ipcRenderer.send('win:fullscreen', on),
  quit: () => ipcRenderer.send('app:quit'),
});
