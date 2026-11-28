// The small, safe bridge between the windows and the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dac', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => ipcRenderer.on('state', (_e, snap) => cb(snap)),
  setEnabled: (id, on) => ipcRenderer.send('source:enable', id, !!on),
  setOrder: (ids) => ipcRenderer.send('source:order', ids),
  openFull: () => ipcRenderer.send('window:openFull'),
  panelHover: (inside) => ipcRenderer.send('panel:hover', !!inside),
});
