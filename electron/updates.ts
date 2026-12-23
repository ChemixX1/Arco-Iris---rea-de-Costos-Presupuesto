import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { autoUpdater } from 'electron-updater';
import { pathToFileURL } from 'node:url';
import { uiIndexPath } from './paths';

export type UpdateStatus = {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'none' | 'error';
  version?: string;
  percent?: number;
  message?: string;
};

export function registerUpdates(getWindow: () => BrowserWindow | null) {
  const url = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(uiIndexPath()).href;
  let lastStatus: UpdateStatus = { state: 'idle' };

  function checkSender(event: IpcMainInvokeEvent) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error('Acceso no autorizado.');
  }

  function send(status: UpdateStatus) {
    lastStatus = status;
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('updates:status', status);
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => send({ state: 'checking' }));
  autoUpdater.on('update-available', info => send({ state: 'available', version: info.version }));
  autoUpdater.on('update-not-available', () => send({ state: 'none' }));
  autoUpdater.on('download-progress', progress => send({
    state: 'downloading',
    percent: Math.max(0, Math.min(100, Math.round(progress.percent))),
  }));
  autoUpdater.on('update-downloaded', info => send({ state: 'ready', version: info.version }));
  autoUpdater.on('error', error => send({
    state: 'error',
    message: error instanceof Error ? error.message : 'No se pudo buscar la actualización.',
  }));

  ipcMain.handle('updates:status', event => {
    checkSender(event);
    return lastStatus;
  });
  ipcMain.handle('updates:check', async event => {
    checkSender(event);
    if (!app.isPackaged) {
      send({ state: 'none' });
      return lastStatus;
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      send({
        state: 'error',
        message: error instanceof Error ? error.message : 'No se pudo buscar la actualización.',
      });
    }
    return lastStatus;
  });
  ipcMain.handle('updates:install', event => {
    checkSender(event);
    if (lastStatus.state !== 'ready') throw new Error('La actualización todavía no está lista.');
    autoUpdater.quitAndInstall(false, true);
  });

  if (!app.isPackaged) return;
  setTimeout(() => { void autoUpdater.checkForUpdates().catch(() => {}); }, 5000);
  setInterval(() => { void autoUpdater.checkForUpdates().catch(() => {}); }, 30 * 60 * 1000);
}
