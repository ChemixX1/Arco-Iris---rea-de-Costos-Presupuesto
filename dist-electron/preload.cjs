"use strict";

// electron/preload.ts
var import_electron = require("electron");
var formats = {
  read: (file) => import_electron.ipcRenderer.invoke("formats:read", import_electron.webUtils.getPathForFile(file)),
  exportPair: (request) => import_electron.ipcRenderer.invoke("formats:export", request),
  open: (kind) => import_electron.ipcRenderer.invoke("formats:open", kind),
  clear: () => import_electron.ipcRenderer.invoke("formats:clear")
};
var quotes = {
  async process(file, options, onReading) {
    const source = import_electron.webUtils.getPathForFile(file);
    const notify = () => onReading();
    import_electron.ipcRenderer.once("quotes:reading", notify);
    try {
      await import_electron.ipcRenderer.invoke("quotes:process", source, options);
    } finally {
      import_electron.ipcRenderer.removeListener("quotes:reading", notify);
    }
  },
  history: () => import_electron.ipcRenderer.invoke("quotes:history"),
  open: (id) => import_electron.ipcRenderer.invoke("quotes:open", id)
};
import_electron.contextBridge.exposeInMainWorld("electronAPI", {
  formats,
  quotes,
  platform: process.platform,
  minimize: () => import_electron.ipcRenderer.invoke("window:minimize"),
  toggleMaximize: () => import_electron.ipcRenderer.invoke("window:toggle-maximize"),
  isMaximized: () => import_electron.ipcRenderer.invoke("window:is-maximized"),
  close: () => import_electron.ipcRenderer.invoke("window:close"),
  onMaximizedChanged: (callback) => {
    const handler = (_event, maximized) => callback(maximized);
    import_electron.ipcRenderer.on("window:maximized-changed", handler);
    return () => {
      import_electron.ipcRenderer.removeListener("window:maximized-changed", handler);
    };
  },
  setTitleBar: (opts) => import_electron.ipcRenderer.invoke("window:set-titlebar", opts)
});
//# sourceMappingURL=preload.cjs.map
