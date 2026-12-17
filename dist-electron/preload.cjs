"use strict";

// electron/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("electronAPI", {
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
