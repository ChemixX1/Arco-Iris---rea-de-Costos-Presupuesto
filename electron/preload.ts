import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { QuotesAPI } from '../src/quotes';

const quotes: QuotesAPI = {
  async process(file, options, onReading) {
    // Solo un File elegido o arrastrado por el usuario proporciona una ruta nativa.
    const source = webUtils.getPathForFile(file);
    const notify = () => onReading();
    ipcRenderer.once('quotes:reading', notify);
    try {
      await ipcRenderer.invoke('quotes:process', source, options);
    } finally {
      ipcRenderer.removeListener('quotes:reading', notify);
    }
  },
  history: () => ipcRenderer.invoke('quotes:history'),
  open: (id) => ipcRenderer.invoke('quotes:open', id),
};

contextBridge.exposeInMainWorld('electronAPI', {
  quotes,
  platform: process.platform,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize') as Promise<boolean>,
  isMaximized: () => ipcRenderer.invoke('window:is-maximized') as Promise<boolean>,
  close: () => ipcRenderer.invoke('window:close'),
  onMaximizedChanged: (callback: (maximized: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, maximized: boolean) => callback(maximized);
    ipcRenderer.on('window:maximized-changed', handler);
    return () => {
      ipcRenderer.removeListener('window:maximized-changed', handler);
    };
  },
  setTitleBar: (opts: { color: string; symbolColor: string }) =>
    ipcRenderer.invoke('window:set-titlebar', opts),
});
