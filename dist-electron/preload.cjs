"use strict";

// electron/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,
  setTitleBar: (opts) => import_electron.ipcRenderer.invoke("window:set-titlebar", opts)
});
//# sourceMappingURL=preload.cjs.map
