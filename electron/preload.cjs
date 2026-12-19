const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ledger', {
  loadData: () => ipcRenderer.invoke('ledger:load'),
  saveData: (data) => ipcRenderer.invoke('ledger:save', data),
  exportFile: (payload) => ipcRenderer.invoke('ledger:export', payload),
  importFile: () => ipcRenderer.invoke('ledger:import'),
  getInfo: () => ipcRenderer.invoke('ledger:info'),
  openDataFolder: () => ipcRenderer.invoke('ledger:open-folder')
});
