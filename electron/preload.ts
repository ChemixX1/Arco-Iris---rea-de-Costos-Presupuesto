import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { QuotesAPI, QuoteProgressEvent } from '../src/quotes';
import type { FormatsAPI, FormatStage } from '../src/formats';

async function withStages<T>(onStage: ((stage: FormatStage) => void) | undefined, run: () => Promise<T>) {
  const handler = (_event: Electron.IpcRendererEvent, stage: FormatStage) => onStage?.(stage);
  ipcRenderer.on('formats:stage', handler);
  try {
    return await run();
  } finally {
    ipcRenderer.removeListener('formats:stage', handler);
  }
}

const formats: FormatsAPI = {
  read: (pdf, original, onStage) => withStages(onStage, () =>
    ipcRenderer.invoke('formats:read', webUtils.getPathForFile(pdf),
      original ? webUtils.getPathForFile(original) : undefined)),
  complete: id => ipcRenderer.invoke('formats:complete', id),
  exportPair: (request, onStage) => withStages(onStage, () => ipcRenderer.invoke('formats:export', request)),
  history: () => ipcRenderer.invoke('formats:history'),
  historyPage: query => ipcRenderer.invoke('formats:history-page', query),
  detail: id => ipcRenderer.invoke('formats:detail', id),
  open: kind => ipcRenderer.invoke('formats:open', kind),
  openHistory: (entryId, kind) => ipcRenderer.invoke('formats:open-history', entryId, kind),
  clear: () => ipcRenderer.invoke('formats:clear'),
};

const quotes: QuotesAPI = {
  status: () => ipcRenderer.invoke('quotes:status'),
  configure: (user, password) => ipcRenderer.invoke('quotes:configure', user, password),
  ask: (turns, allowActions) => ipcRenderer.invoke('quotes:ask', turns, allowActions),
  revealRepair: name => ipcRenderer.invoke('quotes:reveal-repair', name),
  onStage: callback => {
    const handler = (_event: Electron.IpcRendererEvent, stage: QuoteProgressEvent) => callback(stage);
    ipcRenderer.on('quotes:stage', handler);
    return () => { ipcRenderer.removeListener('quotes:stage', handler); };
  },
  prepare: (file, options) => ipcRenderer.invoke('quotes:prepare', webUtils.getPathForFile(file), options),
  send: (token, rates) => ipcRenderer.invoke('quotes:send', token, rates),
  lookup: code => ipcRenderer.invoke('quotes:lookup', code),
  history: (scope = 'recent') => ipcRenderer.invoke('quotes:history', scope),
  detail: code => ipcRenderer.invoke('quotes:detail', code),
};

const updates = {
  status: () => ipcRenderer.invoke('updates:status'),
  check: () => ipcRenderer.invoke('updates:check'),
  download: () => ipcRenderer.invoke('updates:download'),
  install: () => ipcRenderer.invoke('updates:install'),
  onStatus: (callback: (status: {
    state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
    version?: string;
    percent?: number;
    message?: string;
  }) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: {
      state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
      version?: string;
      percent?: number;
      message?: string;
    }) => callback(status);
    ipcRenderer.on('updates:status', handler);
    return () => { ipcRenderer.removeListener('updates:status', handler); };
  },
};

contextBridge.exposeInMainWorld('electronAPI', {
  formats,
  quotes,
  updates,
  platform: process.platform,
  isSplash: process.argv.includes('--arco-splash'),
  finishSplash: () => ipcRenderer.invoke('splash:finished') as Promise<void>,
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
