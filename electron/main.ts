import { app, BrowserWindow, ipcMain } from 'electron';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { registerQuotes } from './quotes';
import { registerFormats } from './formats';
import { registerUpdates } from './updates';
import { migrateGeminiKey, runGeminiMigrateHelper } from './quoteAssistant';
import { appIconCandidates, uiIndexPath } from './paths';

function appIconPath() {
  return appIconCandidates().find(candidate => existsSync(candidate));
}

app.setName('Arco Iris');
if (process.platform === 'win32') {
  app.setAppUserModelId('pe.arcoiris.costos');
}

if (process.argv.includes('--arco-migrate-gemini')) {
  void runGeminiMigrateHelper();
}

// Garantiza reproducción automática del sonido de intro sin bloqueo de gesto de usuario en Chromium
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const SPLASH_WIDTH = 520;
const SPLASH_HEIGHT = 312;

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;
let splashFinished = false;
let mainReady = false;

function loadApp(win: BrowserWindow, search = '') {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    const url = new URL(devServerUrl);
    if (search) url.search = search;
    win.loadURL(url.toString());
    return;
  }

  const file = uiIndexPath();
  if (search) {
    win.loadFile(file, { search });
    return;
  }
  win.loadFile(file);
}

function showMainWindow() {
  if (!splashFinished || !mainReady || !mainWindow) return;

  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;

  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

function finishSplash() {
  if (splashFinished) return;
  splashFinished = true;
  showMainWindow();
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: SPLASH_WIDTH,
    height: SPLASH_HEIGHT,
    resizable: false,
    maximizable: false,
    minimizable: true,
    fullscreenable: false,
    center: true,
    show: false,
    frame: false,
    hasShadow: false,
    alwaysOnTop: true,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    title: 'Arco Iris',
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: ['--arco-splash'],
    },
  });

  splashWindow.setMenuBarVisibility(false);
  loadApp(splashWindow, 'splash=1');

  splashWindow.once('ready-to-show', () => {
    splashWindow?.show();
    splashWindow?.focus();
  });

  splashWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] Error al cargar el splash ${validatedURL} (${errorCode}): ${errorDescription}`);
    finishSplash();
  });

  splashWindow.on('closed', () => {
    splashWindow = null;
    if (!splashFinished) {
      mainWindow?.close();
    }
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1060,
    minHeight: 700,
    center: true,
    show: false,
    frame: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    title: 'Arco Iris',
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  loadApp(mainWindow);

  mainWindow.once('ready-to-show', () => {
    mainReady = true;
    showMainWindow();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] Error al cargar ${validatedURL} (${errorCode}): ${errorDescription}`);
    mainReady = true;
    showMainWindow();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    mainReady = false;
  });
}

function startLaunch() {
  splashFinished = false;
  mainReady = false;
  createMainWindow();
  createSplashWindow();
}

function windowFromEvent(event: Electron.IpcMainInvokeEvent) {
  return BrowserWindow.fromWebContents(event.sender);
}

ipcMain.handle('window:minimize', (event) => {
  windowFromEvent(event)?.minimize();
});

ipcMain.handle('window:toggle-maximize', (event) => {
  const win = windowFromEvent(event);
  if (!win || win === splashWindow) return false;
  if (win.isMaximized()) {
    win.unmaximize();
    return false;
  }
  win.maximize();
  return true;
});

ipcMain.handle('window:is-maximized', (event) => {
  return windowFromEvent(event)?.isMaximized() ?? false;
});

ipcMain.handle('window:close', (event) => {
  windowFromEvent(event)?.close();
});

ipcMain.handle('window:set-titlebar', () => {
  // Manejado directamente por los controles personalizados sin sombreado de Windows
});

ipcMain.handle('splash:finished', (event) => {
  if (splashWindow && event.sender === splashWindow.webContents) {
    finishSplash();
  }
});

app.whenReady().then(async () => {
  if (process.argv.includes('--arco-migrate-gemini')) return;
  await migrateGeminiKey().catch(() => {});
  registerQuotes(() => mainWindow);
  registerFormats(() => mainWindow);
  registerUpdates(() => mainWindow);
  startLaunch();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      startLaunch();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
