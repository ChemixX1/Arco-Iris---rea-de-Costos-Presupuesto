import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  setTitleBar: (opts: { color: string; symbolColor: string }) =>
    ipcRenderer.invoke('window:set-titlebar', opts),
});
