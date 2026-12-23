"use strict";

// electron/preload.ts
var import_electron = require("electron");
async function withStages(onStage, run) {
  const handler = (_event, stage) => onStage?.(stage);
  import_electron.ipcRenderer.on("formats:stage", handler);
  try {
    return await run();
  } finally {
    import_electron.ipcRenderer.removeListener("formats:stage", handler);
  }
}
var formats = {
  read: (pdf, original, onStage) => withStages(onStage, () => import_electron.ipcRenderer.invoke(
    "formats:read",
    import_electron.webUtils.getPathForFile(pdf),
    original ? import_electron.webUtils.getPathForFile(original) : void 0
  )),
  complete: (id) => import_electron.ipcRenderer.invoke("formats:complete", id),
  exportPair: (request, onStage) => withStages(onStage, () => import_electron.ipcRenderer.invoke("formats:export", request)),
  history: () => import_electron.ipcRenderer.invoke("formats:history"),
  historyPage: (query) => import_electron.ipcRenderer.invoke("formats:history-page", query),
  detail: (id) => import_electron.ipcRenderer.invoke("formats:detail", id),
  open: (kind) => import_electron.ipcRenderer.invoke("formats:open", kind),
  openHistory: (entryId, kind) => import_electron.ipcRenderer.invoke("formats:open-history", entryId, kind),
  clear: () => import_electron.ipcRenderer.invoke("formats:clear")
};
var quotes = {
  configure: (user, password) => import_electron.ipcRenderer.invoke("quotes:configure", user, password),
  ask: (turns, allowActions) => import_electron.ipcRenderer.invoke("quotes:ask", turns, allowActions),
  revealRepair: (name) => import_electron.ipcRenderer.invoke("quotes:reveal-repair", name),
  onStage: (callback) => {
    const handler = (_event, stage) => callback(stage);
    import_electron.ipcRenderer.on("quotes:stage", handler);
    return () => {
      import_electron.ipcRenderer.removeListener("quotes:stage", handler);
    };
  },
  prepare: (file, options) => import_electron.ipcRenderer.invoke("quotes:prepare", import_electron.webUtils.getPathForFile(file), options),
  send: (token, rates) => import_electron.ipcRenderer.invoke("quotes:send", token, rates),
  lookup: (code) => import_electron.ipcRenderer.invoke("quotes:lookup", code),
  history: (scope = "recent") => import_electron.ipcRenderer.invoke("quotes:history", scope),
  detail: (code) => import_electron.ipcRenderer.invoke("quotes:detail", code)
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
