const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viloDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: '1.2.0',
  send: (channel, data) => ipcRenderer.send(channel, data),
  on: (channel, func) => ipcRenderer.on(channel, (event, ...args) => func(...args)),
  getVersion: () => ipcRenderer.invoke('vilo:get-version'),
  getPlatform: () => ipcRenderer.invoke('vilo:get-platform'),
});
