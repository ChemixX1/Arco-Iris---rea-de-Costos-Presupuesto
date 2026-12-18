"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_electron3 = require("electron");
var import_node_path3 = __toESM(require("node:path"));

// electron/quotes.ts
var import_electron = require("electron");
var import_node_child_process = require("node:child_process");
var import_node_fs = require("node:fs");
var import_promises = require("node:fs/promises");
var import_node_path = __toESM(require("node:path"));
var import_node_url = require("node:url");
var root = import_node_path.default.join(__dirname, "..", "src", "components", "Script Cotizaciones");
var reports = import_node_path.default.join(root, "Revision");
var versions = import_node_path.default.join(reports, "Historial");
var reportPattern = /\.(pdf|xlsx|xlsm)\.html$/i;
async function pythonPath(preferRuntime = false) {
  const venv = import_node_path.default.join(root, ".venv", "Scripts", "python.exe");
  if (!preferRuntime && (0, import_node_fs.existsSync)(venv)) return venv;
  const runtime = import_node_path.default.join(import_electron.app.getPath("home"), ".cache", "codex-runtimes", "codex-primary-runtime", "selected-framework");
  if ((0, import_node_fs.existsSync)(runtime)) {
    const prefix = (await (0, import_promises.readFile)(runtime, "utf8")).trim();
    const python = import_node_path.default.join(prefix, "dependencies", "python", "python.exe");
    if ((0, import_node_fs.existsSync)(python)) return python;
  }
  return (0, import_node_fs.existsSync)(venv) ? venv : "python";
}
function argumentsFor(source, options) {
  const args = ["-B", "-X", "utf8", "-u", "cotizaciones.py"];
  const mode = options.mode === "completar" ? "completar" : "crear";
  args.push(`--modo=${mode}`);
  if (options.erpCode?.trim()) args.push(`--codigo=${options.erpCode.trim()}`);
  if (mode === "crear") {
    if (options.requester?.trim()) args.push(`--solicitante=${options.requester.trim()}`);
    if (options.paymentCondition?.trim()) args.push(`--pago=${options.paymentCondition.trim()}`);
    if (options.overheadPct?.trim()) args.push(`--gastos=${options.overheadPct.trim().replace(",", ".")}`);
    if (options.profitPct?.trim()) args.push(`--utilidad=${options.profitPct.trim().replace(",", ".")}`);
  }
  if (options.rate) {
    args.push(`--tc=${options.rate}`);
    if (options.roundRate) args.push("--decima");
  }
  if (options.squareMeters) args.push("--m-como-m2");
  if (options.sheet && !/\.pdf$/i.test(source)) args.push(`--hoja=${options.sheet}`);
  if (options.area) args.push(`--area=${options.area}`);
  if (options.service) args.push(`--servicio=${options.service}`);
  return [...args, "--", source];
}
async function preserveReport(name) {
  const current = import_node_path.default.join(reports, name);
  if (!(0, import_node_fs.existsSync)(current)) return;
  const file = await (0, import_promises.lstat)(current);
  if (!file.isFile()) throw new Error("El destino del informe no es un archivo v\xE1lido.");
  await (0, import_promises.mkdir)(versions, { recursive: true });
  const copy = import_node_path.default.join(versions, `${Math.floor(file.mtimeMs)}-${name}`);
  try {
    await (0, import_promises.copyFile)(current, copy, import_node_fs.constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  return file.mtimeMs;
}
async function processQuote(source, options, reading) {
  if (!import_node_path.default.isAbsolute(source) || !/\.(pdf|xlsx|xlsm)$/i.test(source) || import_node_path.default.basename(source).startsWith("~$")) {
    throw new Error("Selecciona un archivo PDF, XLSX o XLSM.");
  }
  if (!(await (0, import_promises.lstat)(source)).isFile()) throw new Error("El archivo seleccionado no est\xE1 disponible.");
  const python = await pythonPath();
  const name = import_node_path.default.basename(source) + ".html";
  const previousTime = await preserveReport(name);
  await new Promise((resolve, reject) => {
    const child = (0, import_node_child_process.execFile)(python, argumentsFor(source, options), {
      cwd: root,
      windowsHide: true,
      encoding: "utf8"
    }, (error, _stdout, stderr) => {
      if (!error) {
        resolve();
      } else {
        const reason = stderr.match(/(?:NO PROCESADO\.|No se completó el proceso\.)\s*(.+)/)?.[1];
        reject(new Error(reason || "No se pudo generar el informe. Revisa la instalaci\xF3n de Python y sus dependencias."));
      }
    });
    child.stdout?.once("data", reading);
  });
  const result = await (0, import_promises.lstat)(import_node_path.default.join(reports, name));
  if (!result.isFile() || !result.size || result.mtimeMs === previousTime) {
    throw new Error("No se gener\xF3 un informe nuevo.");
  }
}
function extractErpCode(html, fileName) {
  const headerBlock = html.match(/<div class="titulo">[\s\S]*?<\/div>/i)?.[0] ?? html.slice(0, 4096);
  const raw = headerBlock.match(/\bCS-\d+-(\d{1,6})\b/i)?.[1] ?? fileName.match(/\bCS-\d+-(\d{1,6})\b/i)?.[1];
  return raw ? raw.padStart(6, "0") : void 0;
}
async function reportInfo(file, sourceName) {
  let html = "";
  for await (const chunk of (0, import_node_fs.createReadStream)(file, { encoding: "utf8", end: 2097151 })) {
    html += chunk;
    if (html.includes('id="conteo"') && html.includes('class="lista"')) break;
  }
  return {
    code: extractErpCode(html, sourceName),
    items: html.match(/id="conteo">(\d+) partidas/)?.[1],
    total: html.match(/Total sin IGV<\/th>\s*<td[^>]*>[^<]*<\/td>\s*<td data-label="Cálculo">([\d,.-]+)</)?.[1]
  };
}
async function history() {
  const results = /* @__PURE__ */ new Map();
  for (const folder of [reports, versions]) {
    if (!(0, import_node_fs.existsSync)(folder)) continue;
    for (const entry of await (0, import_promises.readdir)(folder, { withFileTypes: true })) {
      if (!entry.isFile() || !reportPattern.test(entry.name)) continue;
      const file = import_node_path.default.join(folder, entry.name);
      const saved = folder === versions ? entry.name.match(/^(\d{13})-(.+)$/) : null;
      const name = saved?.[2] ?? entry.name;
      const info = await (0, import_promises.lstat)(file).catch(() => null);
      if (!info?.isFile()) continue;
      const date = saved ? Number(saved[1]) : Math.floor(info.mtimeMs);
      const key = `${date}-${name.toLowerCase()}`;
      if (results.has(key)) continue;
      const sourceName = name.slice(0, -5);
      const summary = await reportInfo(file, sourceName).catch(() => ({}));
      results.set(key, { id: import_node_path.default.relative(reports, file), name: sourceName, date, ...summary });
    }
  }
  return [...results.values()].sort((a, b) => b.date - a.date);
}
async function openReport(id) {
  let target = reports;
  if (id === void 0) {
    await (0, import_promises.mkdir)(reports, { recursive: true });
  } else {
    target = import_node_path.default.join(reports, id);
    if (![reports, versions].includes(import_node_path.default.dirname(target)) || !reportPattern.test(id) || /[:\0]/.test(id) || !(await (0, import_promises.lstat)(target)).isFile()) throw new Error("Informe no disponible.");
  }
  if (await import_electron.shell.openPath(target)) throw new Error("No se pudo abrir el informe.");
}
function registerQuotes(getWindow) {
  const url = process.env.VITE_DEV_SERVER_URL ?? (0, import_node_url.pathToFileURL)(import_node_path.default.join(__dirname, "../dist/index.html")).href;
  function checkSender(event) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error("Acceso no autorizado.");
  }
  let busy = false;
  import_electron.ipcMain.handle("quotes:history", (event) => {
    checkSender(event);
    return history();
  });
  import_electron.ipcMain.handle("quotes:open", (event, id) => {
    checkSender(event);
    return openReport(id);
  });
  import_electron.ipcMain.handle("quotes:process", async (event, source, options) => {
    checkSender(event);
    if (busy) throw new Error("Ya se est\xE1 procesando una cotizaci\xF3n.");
    busy = true;
    try {
      await processQuote(source, options, () => {
        if (!event.sender.isDestroyed()) event.sender.send("quotes:reading");
      });
    } catch (error) {
      const code = error.code;
      if (code === "EACCES" || code === "EPERM") throw new Error("Sin acceso. Revisa los permisos del archivo y de la carpeta de informes.");
      if (code === "ENOENT") throw new Error("No se encontr\xF3 el archivo. Vuelve a seleccionarlo.");
      throw error;
    } finally {
      busy = false;
    }
  });
}

// electron/formats.ts
var import_electron2 = require("electron");
var import_node_child_process2 = require("node:child_process");
var import_node_crypto = require("node:crypto");
var import_node_fs2 = require("node:fs");
var import_promises2 = require("node:fs/promises");
var import_node_path2 = __toESM(require("node:path"));
var import_node_url2 = require("node:url");

// src/formats.ts
var fieldNames = [
  "cotizacion",
  "fecha",
  "cliente",
  "ruc",
  "direccion",
  "solicitante",
  "descripcion",
  "alcance",
  "incluye",
  "aporta",
  "consideraciones",
  "pago",
  "validez",
  "inicio",
  "entrega"
];

// electron/formats.ts
var converter = import_node_path2.default.resolve(__dirname, "../scripts/formats/convert.py");
async function run(action, target, input) {
  const python = await pythonPath(true);
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process2.execFile)(
      python,
      ["-B", "-X", "utf8", converter, action, target],
      { encoding: "utf8", windowsHide: true, timeout: 125e3, maxBuffer: 12 * 1024 * 1024 },
      (err, out, stderr) => {
        if (!err) return resolve(out);
        const reason = stderr.match(/FORMATO: (.+)/)?.[1];
        const fallback = action === "read" ? "No se pudo leer la tabla. Comprueba que el PDF provenga del ERP, est\xE9 completo y sin contrase\xF1a." : "No se pudo generar el documento. Revisa la instalaci\xF3n de Word y la carpeta de destino.";
        reject(new Error(reason || (stderr.includes("ModuleNotFoundError") || err.code === "ENOENT" ? "Revisa Python y las dependencias de scripts/formats/requirements.txt." : fallback)));
      }
    );
    child.stdin?.on("error", () => {
    });
    child.stdin?.end(input ? JSON.stringify(input) : "");
  });
}
async function savePair(parent, name, payload) {
  const temp = await (0, import_promises2.mkdtemp)(import_node_path2.default.join(import_electron2.app.getPath("temp"), "arco-format-"));
  try {
    await run("export", temp, payload);
    for (let n = 1; n <= 999; n++) {
      const folder = import_node_path2.default.join(parent, n === 1 ? name : `${name} (${n})`);
      try {
        await (0, import_promises2.mkdir)(folder);
      } catch (error) {
        if (error.code === "EEXIST") continue;
        throw error;
      }
      const written = [];
      try {
        for (const ext of ["docx", "pdf"]) {
          const dest = import_node_path2.default.join(folder, name + "." + ext);
          await (0, import_promises2.copyFile)(import_node_path2.default.join(temp, "documento." + ext), dest, import_node_fs2.constants.COPYFILE_EXCL);
          written.push(dest);
        }
        return { folder, name };
      } catch (error) {
        for (const file of written) await (0, import_promises2.unlink)(file).catch(() => {
        });
        await (0, import_promises2.rmdir)(folder).catch(() => {
        });
        throw error;
      }
    }
    throw new Error("Elige otra carpeta de destino.");
  } finally {
    await (0, import_promises2.rm)(temp, { recursive: true, force: true });
  }
}
function registerFormats(getWindow) {
  let current;
  let output;
  let busy = false;
  let generation = 0;
  function check(event) {
    const win = getWindow();
    const url = process.env.VITE_DEV_SERVER_URL || (0, import_node_url2.pathToFileURL)(import_node_path2.default.join(__dirname, "../dist/index.html")).href;
    if (!win || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== url)
      throw new Error("Acceso no autorizado.");
    return win;
  }
  import_electron2.ipcMain.handle("formats:clear", (event) => {
    check(event);
    generation++;
    current = output = void 0;
  });
  import_electron2.ipcMain.handle("formats:read", async (event, source) => {
    check(event);
    if (busy) throw new Error("Espera a que termine la operaci\xF3n actual.");
    if (!import_node_path2.default.isAbsolute(source) || !/\.pdf$/i.test(source)) throw new Error("Selecciona un PDF local.");
    const version = generation;
    busy = true;
    try {
      const stat = await (0, import_promises2.lstat)(source);
      if (!stat.isFile() || !stat.size || stat.size > 60 * 1024 * 1024)
        throw new Error("Selecciona un PDF v\xE1lido de hasta 60 MB.");
      const data = { ...JSON.parse(await run("read", source)), id: (0, import_node_crypto.randomUUID)(), name: import_node_path2.default.basename(source) };
      if (generation !== version) throw new Error("Sesi\xF3n finalizada.");
      current = { source, data, mtime: stat.mtimeMs, size: stat.size };
      output = void 0;
      return data;
    } finally {
      busy = false;
    }
  });
  import_electron2.ipcMain.handle("formats:export", async (event, request) => {
    const win = check(event);
    if (busy) throw new Error("La exportaci\xF3n est\xE1 en curso.");
    const draft = current;
    if (!draft || request.id !== draft.data.id) throw new Error("Vuelve a cargar el PDF del ERP.");
    const layout = request.layout;
    if (layout !== "erp" && layout !== "comercial") throw new Error("Selecciona un formato v\xE1lido.");
    const fields = { ...draft.data.fields };
    if (layout === "comercial") {
      for (const key of fieldNames) {
        const value = request.fields[key];
        if (typeof value !== "string" || value.length > 8e3) throw new Error("Revisa la extensi\xF3n de los campos.");
        fields[key] = value.trim();
      }
      if (!fields.cliente || !fields.descripcion || !fields.fecha) throw new Error("Completa el cliente, la fecha y el asunto.");
      if (fields.ruc && !/^\d{11}$/.test(fields.ruc)) throw new Error("El RUC debe tener 11 d\xEDgitos.");
    }
    busy = true;
    try {
      const selection = await import_electron2.dialog.showOpenDialog(win, {
        title: "Guardar PDF y Word en una carpeta nueva",
        buttonLabel: "Guardar aqu\xED",
        properties: ["openDirectory", "createDirectory"]
      });
      if (selection.canceled || !selection.filePaths[0] || current !== draft) return null;
      const stat = await (0, import_promises2.lstat)(draft.source);
      if (stat.mtimeMs !== draft.mtime || stat.size !== draft.size)
        throw new Error("El PDF cambi\xF3 despu\xE9s de la lectura. Vuelve a cargarlo.");
      const name = (layout === "erp" ? "ERP " : "COT ") + draft.data.codigo;
      const result = await savePair(selection.filePaths[0], name, {
        ...draft.data,
        source: draft.source,
        layout,
        fields
      });
      if (current === draft) output = result;
      return result;
    } finally {
      busy = false;
    }
  });
  import_electron2.ipcMain.handle("formats:open", async (event, kind) => {
    check(event);
    if (!output || !["folder", "docx", "pdf"].includes(kind)) throw new Error("Genera los documentos primero.");
    const target = kind === "folder" ? output.folder : import_node_path2.default.join(output.folder, output.name + "." + kind);
    if (await import_electron2.shell.openPath(target)) throw new Error("No se pudo abrir el resultado.");
  });
}

// electron/main.ts
import_electron3.app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
var mainWindow = null;
function createMainWindow() {
  mainWindow = new import_electron3.BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1060,
    minHeight: 700,
    center: true,
    show: false,
    frame: false,
    backgroundColor: "#FFFFFF",
    autoHideMenuBar: true,
    webPreferences: {
      preload: import_node_path3.default.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[Electron] Error al cargar ${validatedURL} (${errorCode}): ${errorDescription}`);
    mainWindow?.show();
  });
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(import_node_path3.default.join(__dirname, "../dist/index.html"));
  }
  mainWindow.on("maximize", () => {
    mainWindow?.webContents.send("window:maximized-changed", true);
  });
  mainWindow.on("unmaximize", () => {
    mainWindow?.webContents.send("window:maximized-changed", false);
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}
import_electron3.ipcMain.handle("window:minimize", () => {
  mainWindow?.minimize();
});
import_electron3.ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
import_electron3.ipcMain.handle("window:is-maximized", () => {
  return mainWindow?.isMaximized() ?? false;
});
import_electron3.ipcMain.handle("window:close", () => {
  mainWindow?.close();
});
import_electron3.ipcMain.handle("window:set-titlebar", () => {
});
import_electron3.app.whenReady().then(() => {
  registerQuotes(() => mainWindow);
  registerFormats(() => mainWindow);
  createMainWindow();
  import_electron3.app.on("activate", () => {
    if (import_electron3.BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});
import_electron3.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    import_electron3.app.quit();
  }
});
//# sourceMappingURL=main.cjs.map
