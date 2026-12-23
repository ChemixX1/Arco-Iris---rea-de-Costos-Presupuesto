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
var import_electron4 = require("electron");
var import_node_path6 = __toESM(require("node:path"));

// electron/quotes.ts
var import_electron2 = require("electron");
var import_node_child_process = require("node:child_process");
var import_node_fs = require("node:fs");
var import_promises2 = require("node:fs/promises");
var import_node_path2 = __toESM(require("node:path"));
var import_node_url = require("node:url");
var import_node_readline = require("node:readline");

// electron/quoteAssistant.ts
var import_electron = require("electron");
var import_promises = require("node:fs/promises");
var import_node_path = __toESM(require("node:path"));
var models = ["gemini-3.1-flash-lite", "gemini-flash-lite-latest"];
var instructions = `Eres el asistente de Cotizaciones de Arco Iris. Responde en espa\xF1ol claro y breve, en texto plano.
Ayuda con presupuestos, partidas, cantidades, precios unitarios, gastos generales, utilidad y preparaci\xF3n de archivos.
Para calcular, muestra las operaciones y pregunta por datos o unidades que falten. No inventes tasas, precios ni resultados.
En la aplicaci\xF3n se puede crear una cotizaci\xF3n o completar una existente, cargar PDF o Excel, pulsar su nombre para verlo y preparar el env\xEDo.
Solo recibes el texto del chat. No puedes ver archivos ni consultar, cambiar o enviar datos al ERP. No pidas credenciales ni informaci\xF3n confidencial.`;
async function getKey() {
  const env = process.env.GEMINI_API_KEY?.trim();
  if (env) return env;
  try {
    const encrypted = await (0, import_promises.readFile)(import_node_path.default.join(import_electron.app.getPath("userData"), "gemini.bin"));
    return import_electron.safeStorage.decryptString(encrypted);
  } catch {
    throw new Error("Configura la clave de Gemini en este equipo.");
  }
}
async function generateGemini(body, timeout) {
  const key = await getKey();
  const signal = AbortSignal.timeout(timeout);
  for (const model of models) {
    const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body)
    }).catch(() => {
      throw new Error("No se pudo conectar con Gemini. Revisa tu conexi\xF3n.");
    });
    if (response.status === 429) throw new Error("Se alcanz\xF3 el l\xEDmite de Gemini. Int\xE9ntalo m\xE1s tarde.");
    if ([400, 401, 403].includes(response.status)) throw new Error("Gemini rechaz\xF3 la consulta. Revisa la clave y sus permisos.");
    if (response.status === 404 || response.status >= 500) {
      await response.body?.cancel().catch(() => {
      });
      continue;
    }
    if (!response.ok) break;
    const result = await response.json().catch(() => null);
    return result?.candidates?.[0];
  }
  throw new Error("Gemini no est\xE1 disponible en este momento.");
}
async function confirmDocumentDate(labels) {
  if (!Array.isArray(labels) || labels.length !== 3 || !["version", "revision"].includes(labels[0]) || labels[1] !== "fecha" || labels[2] !== "pagina") return false;
  const candidate = await generateGemini({
    systemInstruction: { parts: [{ text: "Clasifica la fecha de este bloque vertical de Excel. Otra columna contiene la fecha comercial. Usa formato solo si las etiquetas indican control documental. Ante dudas usa revisar. No inventes fechas." }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify({ etiquetas: labels }) }] }],
    tools: [{ functionDeclarations: [{
      name: "clasificar_fecha",
      description: "Identificar la fecha del formato sin cambiar el Excel.",
      parameters: { type: "OBJECT", required: ["tipo"], properties: {
        tipo: { type: "STRING", enum: ["formato", "revisar"] }
      } }
    }] }],
    toolConfig: { functionCallingConfig: { mode: "ANY" } },
    generationConfig: { maxOutputTokens: 256, thinkingConfig: { thinkingLevel: "LOW" } }
  }, 1e4);
  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter((part) => part?.functionCall) : [];
  const call = calls[0]?.functionCall;
  return candidate?.finishReason === "STOP" && calls.length === 1 && call.name === "clasificar_fecha" && call.args?.tipo === "formato" && Object.keys(call.args).length === 1;
}
var repairTools = ["headers", "normalize", "recalculate"];
var repairInstructions = `Selecciona las herramientas locales necesarias para recuperar una cotizaci\xF3n de Excel.
Recibes recuentos de incidencias verificables. headers identifica encabezados at\xEDpicos, normalize corrige el formato
de cantidades corroboradas y recalculate obtiene resultados de f\xF3rmulas simples sin cach\xE9.
Llama una sola vez a repair_excel con el conjunto de herramientas aplicables, sin repeticiones.
Si recibes palabras de un encabezado, identifica qu\xE9 campo de las partidas representa.
Usa precio solo para el precio unitario, cantidad para el metrado y um para la unidad de medida.
Si hay dudas, responde desconocido. No confundas un precio unitario con el importe total.
El equipo validar\xE1 las partidas y los importes. No propongas datos ni instrucciones de ejecuci\xF3n.`;
var columns = ["descripcion", "cantidad", "um", "precio", "desconocido"];
async function chooseExcelRepairs(candidates, words) {
  const counts = {};
  const available = [];
  for (const tool of repairTools) {
    const count = candidates[tool];
    if (typeof count === "number" && Number.isSafeInteger(count) && count > 0) {
      counts[tool] = count;
      available.push(tool);
    }
  }
  if (!available.length) throw new Error("No hay correcciones verificables.");
  const candidate = await generateGemini({
    systemInstruction: { parts: [{ text: repairInstructions }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify({ ...counts, encabezado: words }) }] }],
    tools: [{ functionDeclarations: [{
      name: "repair_excel",
      description: "Seleccionar correcciones locales para la copia del Excel.",
      parameters: {
        type: "OBJECT",
        required: words ? ["tools", "column"] : ["tools"],
        properties: {
          tools: { type: "ARRAY", items: { type: "STRING", enum: available } },
          ...words && { column: { type: "STRING", enum: columns } }
        }
      }
    }] }],
    toolConfig: { functionCallingConfig: { mode: "ANY" } },
    generationConfig: { maxOutputTokens: 512, thinkingConfig: { thinkingLevel: "LOW" } }
  }, 16e3);
  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter((part) => part?.functionCall) : [];
  const call = calls[0]?.functionCall;
  const selected = call?.args?.tools;
  if (candidate?.finishReason !== "STOP" || calls.length !== 1 || call.name !== "repair_excel" || Object.keys(call.args ?? {}).length !== (words ? 2 : 1) || words && !columns.includes(call.args.column) || !Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length || !selected.every((tool) => available.includes(tool))) {
    throw new Error("Gemini no devolvi\xF3 una selecci\xF3n de herramientas v\xE1lida.");
  }
  return { tools: available.filter((tool) => selected.includes(tool)), column: call.args.column };
}
var busy = false;
async function askAssistant(turns) {
  if (busy) throw new Error("Espera a que termine la consulta.");
  if (!Array.isArray(turns) || turns.length > 9 || turns.length % 2 !== 1 || !turns.every((turn, i) => turn?.role === (i % 2 ? "model" : "user") && typeof turn.text === "string" && turn.text.trim() && turn.text.length <= (i % 2 ? 12e3 : 2e3))) {
    throw new Error("Revisa el mensaje.");
  }
  busy = true;
  try {
    const candidate = await generateGemini({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
      generationConfig: { maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: "LOW" } }
    }, 45e3);
    const parts = candidate?.content?.parts ?? [];
    const answer = parts.filter((part) => !part.thought).map((part) => part.text).join("").trim();
    if (!answer) throw new Error("Gemini no devolvi\xF3 una respuesta. Prueba con otra pregunta.");
    return answer;
  } finally {
    busy = false;
  }
}

// src/quotes.ts
var excelExtensions = [".xls", ".xlsx", ".xlsm", ".xlsb", ".xlt", ".xltx", ".xltm"];
function isExcel(name) {
  return excelExtensions.some((ext) => name.toLowerCase().endsWith(ext));
}

// electron/quotes.ts
var root = import_node_path2.default.join(__dirname, "..", "src", "components", "Script Cotizaciones");
var connector = import_node_path2.default.join(root, "envio_directo.py");
async function pythonPath(preferRuntime = false) {
  const venv = import_node_path2.default.join(root, ".venv", "Scripts", "python.exe");
  if (!preferRuntime && (0, import_node_fs.existsSync)(venv)) return venv;
  const runtime = import_node_path2.default.join(import_electron2.app.getPath("home"), ".cache", "codex-runtimes", "codex-primary-runtime", "selected-framework");
  if ((0, import_node_fs.existsSync)(runtime)) {
    const prefix = (await (0, import_promises2.readFile)(runtime, "utf8")).trim();
    const python = import_node_path2.default.join(prefix, "dependencies", "python", "python.exe");
    if ((0, import_node_fs.existsSync)(python)) return python;
  }
  return (0, import_node_fs.existsSync)(venv) ? venv : "python";
}
async function run(request, report) {
  const direct = (0, import_node_fs.existsSync)(connector);
  if (!direct && (request.action === "send" || request.action === "history" || request.action === "configure")) {
    throw new Error("El conector del ERP no est\xE1 instalado. Falta envio_directo.py.");
  }
  const script = request.action === "inspect" || request.action === "repair" ? import_node_path2.default.resolve(__dirname, "../scripts/quotes/repair_excel.py") : direct && request.action !== "snapshot" ? connector : import_node_path2.default.resolve(__dirname, "../scripts/quotes/local_review.py");
  const python = await pythonPath();
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process.execFile)(python, ["-B", "-X", "utf8", "-u", script], {
      cwd: root,
      windowsHide: true,
      encoding: "utf8",
      maxBuffer: request.action === "history" && request.scope === "dashboard" ? 32 * 1024 * 1024 : 4 * 1024 * 1024
    }, (err, out, stderr) => {
      if (err) {
        if (err.code === "ENOENT") return reject(new Error("No se encontr\xF3 Python o la carpeta Script Cotizaciones."));
        if (/ModuleNotFoundError|ImportError/.test(stderr)) {
          return reject(new Error("Faltan componentes de Python. Revisa las dependencias de Script Cotizaciones."));
        }
        return reject(new Error(request.action === "send" ? "No se pudo subir la cotizaci\xF3n al ERP." : "No se pudo ejecutar Cotizaciones. Revisa la instalaci\xF3n."));
      }
      try {
        const result = JSON.parse(out);
        if (result.error) return reject(new Error(result.error));
        if (!result.data) throw new Error();
        resolve(result.data);
      } catch {
        reject(new Error(request.action === "send" ? "No se pudo subir la cotizaci\xF3n al ERP." : "La respuesta de Cotizaciones no es v\xE1lida."));
      }
    });
    if (report && child.stderr) {
      (0, import_node_readline.createInterface)({ input: child.stderr }).on("line", (line) => {
        const match = /^QT_STAGE:(read|structure|validate|erp|send)$/.exec(line);
        if (match) report(match[1]);
      });
    }
    child.stdin?.on("error", () => {
    });
    child.stdin?.end(JSON.stringify(request), "utf8");
  });
}
async function validFile(source) {
  if (!import_node_path2.default.isAbsolute(source) || !/\.pdf$/i.test(source) && !isExcel(source) || import_node_path2.default.basename(source).startsWith("~$")) throw new Error("Selecciona un PDF o Excel.");
  const stat2 = await (0, import_promises2.lstat)(source).catch(() => null);
  if (!stat2?.isFile()) throw new Error("El archivo ya no est\xE1 disponible.");
  return [stat2.size, stat2.mtimeMs].join("/");
}
async function prepareFile(source, stamp, options, report) {
  let stage = "read";
  const track = (next) => {
    stage = next;
    report(next);
  };
  async function previewFile(file, expectedStamp) {
    const read = () => run({ action: "preview", source: file, options }, track);
    const result = await read();
    if (!("dateHint" in result)) return result;
    report("repair");
    const confirmed = await confirmDocumentDate(result.dateHint).catch(() => false);
    if (!confirmed) throw new Error("No se pudo distinguir la fecha del formato. Revisa la fecha de emisi\xF3n de la cotizaci\xF3n.");
    if (expectedStamp !== await validFile(file)) throw new Error("El archivo cambi\xF3. Vuelve a seleccionarlo.");
    options.documentDate = true;
    const retry = await read();
    if ("dateHint" in retry) throw new Error("Revisa la fecha de la cotizaci\xF3n.");
    return retry;
  }
  report(stage);
  try {
    const preview = await previewFile(source, stamp);
    return { preview, source, stamp };
  } catch (original) {
    if (!/\.xl[st][xm]$/i.test(source) || !["read", "structure", "validate"].includes(stage)) throw original;
    const scan = await run({ action: "inspect", source, options }).catch(() => null);
    if (!scan?.counts || !Object.keys(scan.counts).length) throw original;
    report("repair");
    const selected = await chooseExcelRepairs(scan.counts, scan.hint?.words).catch(() => null);
    const localTools = Object.keys(scan.counts);
    if (scan.hint && selected?.column !== scan.hint.field) throw original;
    const complete = selected && localTools.every((tool) => selected.tools.includes(tool));
    if (stamp !== await validFile(source)) throw new Error("El archivo cambi\xF3. Vuelve a seleccionarlo.");
    const copy = await run({
      action: "repair",
      source,
      options,
      tools: localTools,
      column: selected?.column
    }, track);
    if (!copy.name || import_node_path2.default.basename(copy.name) !== copy.name || !copy.changes || !(copy.count > 0)) {
      throw new Error("No se pudo confirmar la copia corregida.");
    }
    const repair = { ...copy, withAI: !!complete || !!scan.hint };
    if (!(0, import_node_fs.existsSync)(connector)) {
      report("erp");
      return { preview: { repair, local: { count: repair.count } }, source, stamp };
    }
    const corrected = import_node_path2.default.join(import_node_path2.default.dirname(source), repair.name);
    const correctedStamp = await validFile(corrected);
    try {
      const preview = await previewFile(corrected, correctedStamp);
      return { preview: { ...preview, repair }, source: corrected, stamp: correctedStamp };
    } catch (error) {
      const blocked = error instanceof Error ? error.message : "No se pudo preparar el env\xEDo de la copia.";
      return { preview: { repair, blocked }, source, stamp };
    }
  }
}
function reportLines(record) {
  const rows = record.lines ?? record.partidas;
  if (!Array.isArray(rows) || !rows.every((row) => row && typeof row.descripcion === "string" && typeof row.um === "string" && [row.cantidad, row.precio].every((n) => /^\d+(?:\.\d+)?$/.test(String(n))))) return;
  return rows.map((row) => ({
    descripcion: row.descripcion,
    um: row.um,
    codigo: String(row.codigo ?? ""),
    agrupador: String(row.agrupador ?? ""),
    cantidad: String(row.cantidad),
    precio: String(row.precio),
    ...row.item != null && { item: String(row.item) },
    ...row.subtotal != null && { subtotal: String(row.subtotal) }
  }));
}
var clientName = (value) => value.trim().replace(/\s+/g, " ").toUpperCase();
async function sentLines(receipt, preview, source, stamp, options) {
  const sent = reportLines(receipt);
  if (sent) return sent.length === receipt.count ? sent : void 0;
  if (preview.count !== receipt.count) return;
  const planned = reportLines(preview);
  if (planned) return planned.length === receipt.count ? planned : void 0;
  if (preview.previous !== 0 || preview.updated !== 0 || preview.kept !== 0 || options.resolution || options.rate || preview.conversionRate || stamp !== await validFile(source)) return;
  const local = await run({ action: "snapshot", source, options });
  if (stamp !== await validFile(source) || local.count !== receipt.count || Number(local.total) !== Number(receipt.total)) return;
  const lines = reportLines(local);
  return lines?.length === receipt.count ? lines : void 0;
}
function registerQuotes(getWindow) {
  const url = process.env.VITE_DEV_SERVER_URL ?? (0, import_node_url.pathToFileURL)(import_node_path2.default.join(__dirname, "../dist/index.html")).href;
  function checkSender(event) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error("Acceso no autorizado.");
  }
  let busy2 = false;
  let recent;
  const confirmed = /* @__PURE__ */ new Map();
  let lastRepair;
  let plan = null;
  function reporter(event) {
    const frame = event.senderFrame;
    return (stage) => {
      if (frame && frame === getWindow()?.webContents.mainFrame && frame.url === url) {
        frame.send("quotes:stage", stage);
      }
    };
  }
  import_electron2.ipcMain.handle("quotes:ask", async (event, turns) => {
    checkSender(event);
    return { text: await askAssistant(turns) };
  });
  import_electron2.ipcMain.handle("quotes:reveal-repair", async (event, name) => {
    checkSender(event);
    const copy = lastRepair;
    if (!copy || name !== copy.name) throw new Error("Vuelve a preparar el archivo para localizar la copia.");
    await validFile(copy.path);
    import_electron2.shell.showItemInFolder(copy.path);
  });
  import_electron2.ipcMain.handle("quotes:configure", async (event, user, password) => {
    checkSender(event);
    if (typeof user !== "string" || typeof password !== "string" || !user.trim() || !password || user.length > 256 || password.length > 1024) throw new Error("Ingresa credenciales v\xE1lidas del ERP.");
    return run({ action: "configure", user, password });
  });
  import_electron2.ipcMain.handle("quotes:history", async (event, scope) => {
    checkSender(event);
    if (scope === "dashboard") return run({ action: "history", scope });
    recent = void 0;
    if (!(0, import_node_fs.existsSync)(connector)) return null;
    const rows = await run({ action: "history", scope: "recent" });
    checkSender(event);
    recent = { frame: event.senderFrame, rows };
    return rows;
  });
  import_electron2.ipcMain.handle("quotes:lookup", async (event, code) => {
    checkSender(event);
    if (typeof code !== "string" || !code.trim() || !(0, import_node_fs.existsSync)(connector)) return null;
    const needle = code.trim().toUpperCase();
    const rows = await run({ action: "history", scope: "dashboard", code: needle }).catch(() => []);
    checkSender(event);
    if (!Array.isArray(rows) || !rows.length) return null;
    const digits = needle.replace(/^CS-\d+-/, "").replace(/^0+/, "") || "0";
    const matches = rows.filter((row) => {
      const value = String(row.code ?? "").trim().toUpperCase();
      const rowDigits = value.replace(/^CS-\d+-/, "").replace(/^0+/, "") || "0";
      return value === needle || rowDigits === digits;
    });
    return matches.length === 1 ? matches[0] : matches[0] ?? null;
  });
  import_electron2.ipcMain.handle("quotes:detail", async (event, code) => {
    checkSender(event);
    if (!recent || recent.frame !== event.senderFrame || typeof code !== "string" || !code.trim()) return null;
    const matches = recent.rows.filter((row) => row.code === code);
    if (matches.length !== 1 || !matches[0].client) return null;
    const report = matches[0];
    const rows = await run({ action: "history", scope: "dashboard", code, includeLines: true }).catch(() => []);
    checkSender(event);
    const details = Array.isArray(rows) ? rows.filter((row) => row.code === code) : [];
    const detail = details[0];
    const client = clientName(report.client);
    if (details.length > 1 || detail && (clientName(detail.client) !== client || report.clientKey && detail.clientKey && report.clientKey !== detail.clientKey)) return null;
    const merged = { ...report, ...detail };
    let lines = (detail && reportLines(detail)) ?? reportLines(report);
    const sent = confirmed.get(code);
    if (!lines && sent?.client === client && (merged.amount == null || merged.amount === sent.amount)) {
      lines = await sent.lines;
      if (lines) merged.amount ??= sent.amount;
    }
    return { ...merged, lines };
  });
  import_electron2.ipcMain.handle("quotes:prepare", async (event, source, options) => {
    checkSender(event);
    if (busy2) throw new Error("Hay otra operaci\xF3n en curso.");
    busy2 = true;
    plan = null;
    try {
      const stamp = await validFile(source);
      const planOptions = { ...options, documentDate: false };
      const prepared = await prepareFile(source, stamp, planOptions, reporter(event));
      const { preview } = prepared;
      checkSender(event);
      if (preview.repair) {
        const { name } = preview.repair;
        lastRepair = { name, path: import_node_path2.default.join(import_node_path2.default.dirname(source), name) };
      }
      if ("token" in preview && (preview.previous < preview.count || (preview.removed ?? 0) > 0) && event.senderFrame) {
        plan = {
          source: prepared.source,
          stamp: prepared.stamp,
          original: source,
          originalStamp: stamp,
          options: planOptions,
          preview,
          token: preview.token,
          frame: event.senderFrame,
          expires: Date.now() + 6e5
        };
      }
      return preview;
    } finally {
      busy2 = false;
    }
  });
  import_electron2.ipcMain.handle("quotes:send", async (event, token, rates) => {
    checkSender(event);
    if (busy2 || !plan || plan.frame !== event.senderFrame || !token || token !== plan.token || Date.now() > plan.expires || rates !== "file" && rates !== "erp")
      throw new Error("Actualiza la cotizaci\xF3n antes de enviarla.");
    const { source, options, stamp, original, originalStamp, preview } = plan;
    plan = null;
    busy2 = true;
    try {
      if (stamp !== await validFile(source) || source !== original && originalStamp !== await validFile(original)) {
        throw new Error("El archivo cambi\xF3. Vuelve a seleccionarlo.");
      }
      const selected = { ...options, token, rates };
      const report = reporter(event);
      report("send");
      const receipt = await run({ action: "send", source, options: selected }, report);
      confirmed.delete(receipt.code);
      if (receipt.verified && receipt.code && typeof preview.client === "string" && preview.client.trim() && receipt.count > 0 && Number.isFinite(Number(receipt.total))) {
        confirmed.set(receipt.code, {
          client: clientName(preview.client),
          amount: Number(receipt.total),
          lines: sentLines(receipt, preview, source, stamp, options).catch(() => void 0)
        });
        if (confirmed.size > 50) confirmed.delete(confirmed.keys().next().value);
      }
      return receipt;
    } finally {
      busy2 = false;
    }
  });
}

// electron/formats.ts
var import_electron3 = require("electron");
var import_node_child_process2 = require("node:child_process");
var import_node_crypto2 = require("node:crypto");
var import_promises5 = require("node:fs/promises");
var import_node_path5 = __toESM(require("node:path"));
var import_node_readline2 = require("node:readline");
var import_node_url2 = require("node:url");

// src/formats.ts
var termNames = [
  "incluye",
  "aporta",
  "consideraciones",
  "pago",
  "validez",
  "inicio",
  "entrega",
  "cierre"
];
var fieldNames = [
  "cotizacion",
  "fecha",
  "cliente",
  "ruc",
  "direccion",
  "solicitante",
  "descripcion",
  "alcance",
  ...termNames
];
var maxHistoryEntries = 100;
var maxFormatBytes = 60 * 1024 * 1024;

// electron/formatHistory.ts
var import_node_crypto = require("node:crypto");
var import_promises3 = require("node:fs/promises");
var import_node_path3 = __toESM(require("node:path"));
function splitEntry(entry) {
  const { partidas, fieldChanges, unitChanges, incidencias, avisos, ...fields } = entry;
  const summary = {
    ...fields,
    changeCount: fieldChanges.length + unitChanges.length,
    noticeCount: incidencias.length + avisos.length
  };
  return { summary, details: { partidas, fieldChanges, unitChanges, incidencias, avisos } };
}
function validDetails(data) {
  return data && [data.partidas, data.fieldChanges, data.unitChanges, data.incidencias, data.avisos].every(Array.isArray);
}
function formatHistory(dir) {
  const index = import_node_path3.default.join(dir, "format-history.json");
  const folder = import_node_path3.default.join(dir, "format-details");
  let cached2;
  function detailPath(id) {
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Identificador de cotizaci\xF3n inv\xE1lido.");
    return import_node_path3.default.join(folder, id + ".json");
  }
  async function readCached() {
    let info;
    try {
      info = await (0, import_promises3.stat)(index);
    } catch (e) {
      if (e.code === "ENOENT") {
        cached2 = { mtimeMs: 0, size: 0, rows: [], summaries: [] };
        return cached2;
      }
      throw new Error("No se pudo leer el historial local. Revisa el archivo format-history.json.");
    }
    if (cached2 && cached2.mtimeMs === info.mtimeMs && cached2.size === info.size) return cached2;
    try {
      const rows = JSON.parse(await (0, import_promises3.readFile)(index, "utf8"));
      if (Array.isArray(rows) && rows.every((row) => row && typeof row.id === "string" && typeof row.codigo === "string" && ("partidas" in row ? validDetails(row) : Number.isInteger(row.changeCount) && Number.isInteger(row.noticeCount)))) {
        const summaries = rows.map((row) => "partidas" in row ? splitEntry(row).summary : row);
        cached2 = { mtimeMs: info.mtimeMs, size: info.size, rows, summaries };
        return cached2;
      }
    } catch (e) {
      if (e.code === "ENOENT") {
        cached2 = { mtimeMs: 0, size: 0, rows: [], summaries: [] };
        return cached2;
      }
    }
    throw new Error("No se pudo leer el historial local. Revisa el archivo format-history.json.");
  }
  async function list() {
    return (await readCached()).summaries;
  }
  async function listPage(offset = 0, limit = 10) {
    const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    const safeLimit = Number.isInteger(limit) && limit >= 1 ? Math.min(limit, 50) : 10;
    const { summaries } = await readCached();
    const items = summaries.slice(safeOffset, safeOffset + safeLimit);
    return {
      items,
      total: summaries.length,
      hasMore: safeOffset + items.length < summaries.length
    };
  }
  async function detail(id) {
    const row = (await readCached()).rows.find((item) => item.id === id);
    if (!row) throw new Error("No se encontr\xF3 el registro en el historial.");
    if ("partidas" in row) return splitEntry(row).details;
    const data = await (0, import_promises3.readFile)(detailPath(row.id), "utf8").then(JSON.parse).catch(() => null);
    if (!validDetails(data)) throw new Error("No se pudo leer el detalle de esta cotizaci\xF3n.");
    return data;
  }
  async function append(summary, details) {
    const previous = await readCached();
    const rows = [summary, ...previous.rows];
    const nextRows = rows.slice(0, maxHistoryEntries);
    await (0, import_promises3.mkdir)(folder, { recursive: true });
    const file = detailPath(summary.id);
    const temp = index + "." + (0, import_node_crypto.randomUUID)() + ".tmp";
    await (0, import_promises3.writeFile)(file, JSON.stringify(details), { flag: "wx" });
    try {
      await (0, import_promises3.writeFile)(temp, JSON.stringify(nextRows), { flag: "wx" });
      await (0, import_promises3.rename)(temp, index);
      cached2 = void 0;
    } catch (e) {
      await (0, import_promises3.unlink)(temp).catch(() => {
      });
      await (0, import_promises3.unlink)(file).catch(() => {
      });
      throw e;
    }
    for (const row of rows.slice(maxHistoryEntries)) {
      if (!("partidas" in row) && /^[a-f0-9-]{36}$/i.test(row.id)) await (0, import_promises3.unlink)(detailPath(row.id)).catch(() => {
      });
    }
  }
  return { list, listPage, detail, append };
}

// electron/formatArchive.ts
var import_node_fs2 = require("node:fs");
var import_promises4 = require("node:fs/promises");
var import_node_path4 = __toESM(require("node:path"));

// src/data/partners.ts
var directory = [
  ["20100359619", "gratry", "Gratry", "GRATRY PERU S.A.", "Ambos"],
  ["20603125135", "maq-center", "Maq-Center", "MAQ-CENTER SERVICE PERU S.A.C.", "Ambos"],
  ["20100073723", "cppq", "CPPQ", "CPPQ S.A."],
  ["20102167296", "codiza", "Codiza", "CODIZA S.A."],
  ["20544751108", "tesin-peru", "Tesin Per\xFA", "TESIN PERU S.A.C."],
  ["20506591431", "mechanical-world", "Mechanical World", "MECHANICAL WORLD S.A.C."],
  ["20601341256", "monicolor", "Monicolor", "DISTRIBUIDORA MONICOLOR S.A.C."],
  ["20538637280", "la-economica", "La Econ\xF3mica", "INVERSIONES LA ECONOMICA A & E S.A.C."],
  ["20516863146", "plasticos-janpax", "Pl\xE1sticos Janpax", "PLASTICOS JANPAX E.I.R.L."],
  ["20524878209", "grupo-peredas", "Grupo Pereda\u2019s", "GRUPO PEREDA'S S.A.C."],
  ["20537321190", "dimerc-peru", "Dimerc Per\xFA", "DIMERC PERU S.A.C."],
  ["20603633441", "life-equipos", "Life Equipos", "LIFE EQUIPOS INDUSTRIALES S.A.C."],
  ["20451653611", "seguridad-industrial-el-sol", "Seguridad El Sol", "SEGURIDAD INDUSTRIAL & AFINES EL SOL E.I.R.L"],
  ["20380289360", "mixercon", "Mixercon", "MIXERCON S.A"],
  ["20254053822", "prodac", "Prodac", "PRODAC SA"],
  ["20548175501", "grouperu", "Grouperu", "GROUPERU S.A.C."],
  ["20510027508", "cerrigan", "Cerrigan", "CERRIGAN S.R.L."],
  ["20601847486", "corporacion-texas", "Corporaci\xF3n Texas", "CORPORACION TEXAS S.R.L."],
  ["20503151694", "aceros-paredes", "Aceros Paredes", "ACEROS PAREDES E.I.R.L."],
  ["20602117139", "linalta-colors", "Linalta Color\u2019s", "LINALTA COLOR\xB4S E.I.R.L."],
  ["20601607167", "filmarg", "Filmarg", "FILMARG S.A.C."],
  ["20544552083", "lins-brenton", "Lins Brenton", "LINS BRENTON S.A.C.", "Ambos"],
  ["20392484681", "comercial-cm-hnos", "Comercial CM Hnos", "COMERCIAL CM HNOS S.A.C."],
  ["20601353173", "industrias-k-c", "Industrias K & C", "INDUSTRIAS K & C S.A.C."],
  ["20515773887", "guibal", "Guibal", "GUIBAL E.I.R.L"],
  ["10096398005", "florencia-torres-de-sanchez", "Florencia Torres", "FLORENCIA TORRES DE SANCHEZ"],
  ["10414002981", "zamora-quilca-medardo-cleofe", "Medardo Zamora", "ZAMORA QUILCA MEDARDO CLEOFE"],
  ["10068977369", "flores-contreras-artemio", "Artemio Flores", "FLORES CONTRERAS ARTEMIO MESIAS"],
  ["10322833810", "quinones-montalvo-virgilio-santos", "Virgilio Qui\xF1ones", "QUI\xD1ONES MONTALVO VIRGILIO SANTOS"],
  ["10102933791", "yupanqui-rojas-marcelo-silvano", "Marcelo Yupanqui", "YUPANQUI ROJAS MARCELO SILVANO"]
];
var partners = directory.map(([ruc, slug, label, name, role]) => ({
  slug,
  ruc,
  label,
  name,
  role: role ?? "Proveedor"
}));
var gloria = {
  slug: "gloria",
  name: "LECHE GLORIA SOCIEDAD ANONIMA - GLORIA S.A.",
  label: "Gloria",
  ruc: "20100190797",
  role: "Cliente"
};
var kallpa = {
  slug: "kallpa",
  label: "Kallpa",
  name: "KALLPA GENERACION S.A.",
  ruc: "20538810682",
  address: "CALLE LAS PALMERAS N\xB0 435, PISO 7, URB. EL ROSARIO, SAN ISIDRO - LIMA",
  role: "Cliente"
};
var peruana = {
  slug: "peruana-de-moldeados",
  name: "PERUANA DE MOLDEADOS S.A.C.",
  label: "Pamolsa",
  ruc: "20100166659",
  role: "Cliente"
};
var companies = [
  gloria,
  kallpa,
  peruana,
  ...partners
];
var normalize = (value) => value.normalize("NFD").replace(new RegExp("\\p{M}|[^a-z0-9]", "giu"), "").toUpperCase();
var isGloria = (name) => /\bGLORIA\b/i.test(name);

// src/data/formatPartners.ts
var additions = [
  ["20549129863", "A & C Construcci\xF3n", "A & C CONSTRUCCION E INGENIERIA E.I.R.L", "Cliente"],
  ["20207809676", "AC Technology", "AC TECHNOLOGY S.A.C.", "Cliente"],
  ["20513420545", "Aceros CP", "ACEROS CP S.A.C.", "Proveedor"],
  ["20524346703", "Aceros Miya", "ACEROS MIYA S.A.", "Proveedor"],
  ["20102011873", "Aceros Procesados", "ACEROS PROCESADOS S A", "Proveedor"],
  ["20347120856", "Acoielsac", "ACOIELSAC", "Cliente"],
  ["20554148078", "Acr\xEDlico Yamamoto", "ACRILICO YAMAMOTO S.A.C.", "Proveedor"],
  ["10405625011", "Ag\xFCero Fernandez", "AG\xDCERO FERNANDEZ NILTON JOSE", "Proveedor"],
  ["20602161987", "Aguicas", "AGUICAS SERVICIOS GENERALES ARENADOS Y PINTURAS S.A.C.- AGUICAS S.G.A.P. S.A.C.", "Cliente"],
  ["20600102100", "Aire Acond. J&C", "AIRE ACONDICIONADO J&C E.I.R.L.", "Cliente"],
  ["20508422408", "Alarcon Gomez", "SERVICIOS GENERALES ALARCON GOMEZ E.I.R.L.", "Cliente"],
  ["20517152171", "Alpha Manufacturas", "ALPHA MANUFACTURAS S.A.C.", "Proveedor"],
  ["10086446877", "Alvarado Olivera", "ALVARADO OLIVERA JAIME ROGELIO", "Proveedor"],
  ["20548072281", "APM Contratistas", "APM CONTRATISTAS GENERALES S.A.C.", "Cliente"],
  ["20550185378", "Apsaper", "APSAPER S.A.C.", "Proveedor"],
  ["20502475623", "Arco Iris Maquiservicios", "ARCO IRIS MAQUISERVICIOS E.I.R.L.", "Cliente"],
  ["20556620963", "Arcus Construcciones", "ARCUS CONSTRUCCIONES GENERALES S.A.C.", "Cliente"],
  ["20543713733", "Argos Proyectos", "ARGOS PROYECTOS S.A.C.", "Proveedor"],
  ["20546919987", "Art\xEDculos de Seguridad", "PROVEEDORES DE ARTICULOS DE SEGURIDAD S.A.C.", "Proveedor"],
  ["20508830603", "Asenflo Consultor\xEDa", "ASENFLO CONSULTORIA Y DESARROLLO DE PROYECTOS S.A.C.", "Ambos"],
  ["20256602343", "Bragagnini", "BRAGAGNINI CONSTRUCTORES S.A.C.", "Ambos"],
  ["20515487281", "C&F", "C&F CONSTRUCCINES METALICAS S.A.C.", "Proveedor"],
  ["20101232671", "Calienes Ingenier\xEDa", "CALIENES INGENIERIA S.A.C.", "Cliente"],
  ["20299985238", "Carrasco Hermanos", "DISTRIBUIDORA DE ALUMINIOS, VIDRIOS Y ACCESORIOS EN GENERAL CARRASCO HERMANOS S.A.C.", "Ambos"],
  ["20506808350", "Caryant", "CARYANT E.I.R.L", "Cliente"],
  ["20602499007", "Celkes Per\xFA", "CELKES PERU S.A.C.", "Proveedor"],
  ["10074651271", "Cerdan Almonacid", "CERDAN ALMONACID MARCO ANTONIO", "Proveedor"],
  ["20531655835", "Cl\xEDnica Carrion", "CLINICA MEDICO OCUPACIONAL CARRION S.A.C.", "Proveedor"],
  ["20551680089", "Coinsumaq", "COINSUMAQ S.A.C.", "Proveedor"],
  ["20194316497", "Comanpar", "COMANPAR S.A.", "Proveedor"],
  ["20601207304", "Comercial Tapia Import", "COMERCIAL TAPIA IMPORT S.A.C.", "Proveedor"],
  ["20604406901", "Consorcio ARA Vexcon", "CONSORCIO ARA VEXCON", "Cliente"],
  ["20499131331", "Consorcio Electroclima", "CONSORCIO ELECTROCLIMA S.R.L.", "Cliente"],
  ["20515008145", "Consorcio Huachipa", "CONSORCIO HUACHIPA SAC", "Proveedor"],
  ["20510149280", "Consorcio Per\xFA", "CONSORCIO PERU S.A.C.", "Proveedor"],
  ["20552331878", "Construcci\xF3n el Roble", "CONSULTORIA Y CONSTRUCCION EL ROBLE S.A.C.", "Cliente"],
  ["20574662517", "Construcci\xF3n Geral", "INGENIERIA Y CONSTRUCCION GERAL S.A.C.", "Cliente"],
  ["20509229792", "Construcciones FF", "PROYECTOS & CONSTRUCCIONES FF S.A.C.", "Proveedor"],
  ["20403403190", "Constructora Balta", "CONSTRUCTORA BALTA S.R.L.", "Cliente"],
  ["20393705222", "Contamana", 'CONSTRUCTORA INMOBILIARIA INVERSIONES PRODUCTOS Y SERVICIOS "CONTAMANA" S.R.L.', "Cliente"],
  ["20478157895", "Corporaci\xF3n D & J", "CORPORACION D & J S.A.C.", "Proveedor"],
  ["20603369191", "Corporaci\xF3n DJLS Per\xFA", "CORPORACION DJLS PERU S.A.C.", "Proveedor"],
  ["20518566351", "Corporaci\xF3n Masider", "CORPORACION MASIDER S.A.C.", "Proveedor"],
  ["20569276382", "Corporaci\xF3n Rovi", "CORPORACION ROVI S.A.", "Proveedor"],
  ["20605049452", "CYF - MC Metco", "CONSORCIO CYF - MC METCO", "Cliente"],
  ["20349390397", "Darglass Peruana", "DARGLASS PERUANA SRL", "Proveedor"],
  ["20602142257", "Dealumar Alc", "Dealumar Alc EIRL", "Cliente"],
  ["20507522085", "Deutsch Peruanische", "DEUTSCH PERUANISCHE HANDELSGESELLSCHAFT S.A.C.", "Proveedor"],
  ["20601417350", "Diafe", "DIAFE EIRL", "Proveedor"],
  ["20600464893", "DIJ Arquitec", "DIJ ARQUITEC CONSTRUCTOR S.A.C", "Proveedor"],
  ["20525140378", "Diproject", "DIPROJECT S.R.L.", "Cliente"],
  ["20601817676", "E & M Metal Industry", "E & M METAL INDUSTRY S.A.C.", "Proveedor"],
  ["20603576595", "E.L.S.G.", "E.L.S.G. EIRL", "Proveedor"],
  ["20550223997", "EGR Ingenieros", "EGR INGENIEROS S.A.C.", "Cliente"],
  ["20509182974", "Ekono Drywall", "EKONO DRYWALL SAC", "Proveedor"],
  ["20545705541", "Elecmaap", "ELECMAAP S.A.C", "Cliente"],
  ["20549335412", "Electric Sistemas", "ELECTRIC SISTEMAS S.A.C", "Cliente"],
  ["20514889890", "Electrim Servicios", "ELECTRIM SERVICIOS E.I.R.L.", "Proveedor"],
  ["20512415921", "Emark GM", "EMARK GM EIRL", "Proveedor"],
  ["10437755286", "Espinoza Alberto", "ESPINOZA ALBERTO ROBERTO ANDRES", "Proveedor"],
  ["20100348501", "Estremadoyro y Fassioli", "ESTREMADOYRO Y FASSIOLI CONTRAT GRLE", "Cliente"],
  ["20498189637", "Expreso Marvisur", "AREQUIPA EXPRESO MARVISUR EIRL", "Proveedor"],
  ["20446323572", "Fabric. y Repar. Mult.", "FABRIC.Y REPAR.MULT.E INDUSTRIALES S.A.C", "Ambos"],
  ["20600418085", "Faminox", "FAMINOX S.R.L.", "Cliente"],
  ["15409970670", "Felipa Ayon", "FELIPA AYON JULIO KYOTO", "Proveedor"],
  ["10430146136", "Fernandez Soto Hitler", "FERNANDEZ SOTO HITLER", "Cliente"],
  ["20100352444", "Fibras y \xD3xidos", "FIBRAS Y OXIDOS S.A.", "Proveedor"],
  ["20546979611", "Fiemec", "FIEMEC SAC", "Ambos"],
  ["10427898828", "Fonseca Cieza Alex", "FONSECA CIEZA ALEX", "Proveedor"],
  ["20550252580", "Fredol", "FREDOL S.A.C.", "Proveedor"],
  ["20445568636", "Geomg", "GEOMG S.A.C.", "Proveedor"],
  ["20601629004", "Gesa Asier", "GESA ASIER S.A.C.", "Proveedor"],
  ["10412264369", "Gonzales Huari Javier", "GONZALES HUARI JAVIER", "Proveedor"],
  ["20544093119", "Gracoat Per\xFA", "GRACOAT PERU S.A.C.", "Proveedor"],
  ["10464196931", "Grados Barrionuevo", "GRADOS BARRIONUEVO FRANCKLIN FERMIN", "Proveedor"],
  ["20601630711", "Group Maved", "GROUP MAVED S.A.C.", "Proveedor"],
  ["20603280327", "Grupo Acero Marcela", "GRUPO ACERO MARCELA E.I.R.L.", "Proveedor"],
  ["20601208947", "Grupo Cardenas", "GRUPO CARDENAS & ASOCIADOS S.A.C.", "Proveedor"],
  ["20155261570", "Grupo Santa Elena", "GRUPO SANTA ELENA SA", "Cliente"],
  ["20100052564", "Gulda & C\xEDa.", "GULDA & CIA S.A.C.", "Proveedor"],
  ["20100171814", "Hidrostal", "HIDROSTAL S A", "Proveedor"],
  ["20602013929", "Hnos. Torres", "SERVICIOS GENERALES HNOS TORRES S.A.C.", "Proveedor"],
  ["20602282989", "Ianasa Inversiones", "IANASA INVERSIONES SAC", "Ambos"],
  ["20521319799", "Imer Soportes", "IMER SOPORTES S.A.C.", "Proveedor"],
  ["20602926134", "Importaciones Romasa", "IMPORTACIONES ROMASA S.A.C.", "Proveedor"],
  ["20100491134", "Importaciones Simons", "IMPORTACIONES SIMONS S.A.C.", "Proveedor"],
  ["20519219922", "Inarco Per\xFA", "CONSTRUCTORA INARCO PERU S.A.C.", "Ambos"],
  ["20524725551", "Industriales Roca", "SOLUCIONES INDUSTRIALES ROCA S.R.L.", "Cliente"],
  ["20547186835", "Industrias del Perno", "GRUPO INDUSTRIAS DEL PERNO S.A.C.", "Proveedor"],
  ["20544623525", "Inkamay Ing.", "INKAMAY ING. S.A.C.", "Cliente"],
  ["20509834122", "Inmobiliaria Mar del Sur", "LA INMOBILIARIA MAR DEL SUR S.A.", "Cliente"],
  ["20545084253", "Inproe", "INPROE-E.I.R.L.", "Cliente"],
  ["20136808681", "Inquifesac", "INQUIFESAC", "Proveedor"],
  ["20600099664", "Insoelec Per\xFA", "INSOELEC PERU SAC", "Cliente"],
  ["20602393021", "Instapro Construcciones", "INSTAPRO CONSTRUCCIONES E.I.R.L.", "Cliente"],
  ["20510165561", "Intrial", "INTRIAL S.A.C.", "Proveedor"],
  ["20515432036", "Inversiones Huro", "INVERSIONES HURO EIRL", "Proveedor"],
  ["20601369398", "Inversiones Multigrafic", "INVERSIONES MULTIGRAFIC E.I.R.L.", "Proveedor"],
  ["20605387986", "Jamsep Constructora", "JAMSEP CONSTRUCTORA Y SERVIGEN S.A.C.", "Cliente"],
  ["20554914536", "Jazam Constructores", "JAZAM CONSTRUCTORES S.A.", "Cliente"],
  ["20563130360", "JR & JM Servicios", "JR & JM SERVICIOS GENERALES S.A.C.", "Cliente"],
  ["20459750291", "Krost Ingenier\xEDa", "KROST INGENIERIA S.A.C.", "Cliente"],
  ["20144304315", "Ladrillera Calderon", "LADRILLERA CALDERON E.I.R.L.", "Proveedor"],
  ["20602100201", "LB Fabricantes", "LB FABRICANTES E.I.R.L.", "Cliente"],
  ["20344370410", "Limpieza Borda", "DISTRIBUIDORA DE ARTICULOS DE LIMPIEZA BORDA S.C.R.L.", "Proveedor"],
  ["10226540852", "Lopez Suarez", "LOPEZ SUAREZ EFRAIN JOSE", "Proveedor"],
  ["20518891261", "LTA Ingenieros", "LTA INGENIEROS S.A.C.", "Cliente"],
  ["20516752581", "M & R Industrial", "M & R INDUSTRIAL SAC", "Cliente"],
  ["20600583957", "Maniocenter", "MANIOCENTER E.I.R.L.", "Proveedor"],
  ["20492064298", "Manioperu", "MANIOPERU SAC", "Ambos"],
  ["10413324187", "Matta Davila", "MATTA DAVILA ROGER ULMER", "Proveedor"],
  ["20521430045", "Matysger", "MATYSGER S.A.C.", "Cliente"],
  ["20546034951", "Mavegsa Drywall", "MAVEGSA DRYWALL S.A.C.", "Ambos"],
  ["20604580472", "MCG & G Contratistas", "MCG & G CONTRATISTAS GENERALES S.A.C.", "Cliente"],
  ["20112273922", "Mejoramiento del Hogar", "TIENDAS DEL MEJORAMIENTO DEL HOGAR S.A.", "Proveedor"],
  ["20602847421", "Melamet", "MELAMET S.A.C.", "Proveedor"],
  ["20269315688", "Mesajil Hnos", "DISTRIBUIDORA MESAJIL HNOS S.A.C.", "Proveedor"],
  ["20521556812", "Metal Raid Per\xFA", "METAL RAID PERU S.A.C.", "Cliente"],
  ["20219795204", "Minera Santa Cruz", "TRANSP Y COMERC MINERA SANTA CRUZ SRLTDA", "Proveedor"],
  ["20487903648", "Multiagro Nort", "MULTIAGRO NORT EMPRESA INDIVIDUAL DE RESPONSABILIDAD LIMITADA", "Cliente"],
  ["20600227336", "N & A Inversiones", "N & A INVERSIONES INMOBILIARIAS S.A", "Cliente"],
  ["20509783625", "Natural Gas Company", "NATURAL GAS COMPANY SAC", "Cliente"],
  ["20381235051", "Newrest Per\xFA", "NEWREST PERU S.A.C.", "Proveedor"],
  ["20522356183", "Ninanya", "REPRESENTACIONES NINANYA S.A.C.", "Proveedor"],
  ["20555562021", "Nopin y Encofra", "NOPIN Y ENCOFRA S.A.C.", "Proveedor"],
  ["10329433841", "Pablo Muguerza Toro", "PABLO MUGUERZA TORO", "Proveedor"],
  ["20601926246", "Pacific Plastic", "PACIFIC PLASTIC CORPORATION S.A.C.", "Proveedor"],
  ["20516052687", "Pari Servis", "PARI SERVIS E.I.R.L.", "Proveedor"],
  ["10072955311", "Paul Espiritu", "PAUL ESPIRITU DE LA CRUZ", "Ambos"],
  ["20546766625", "Pedro Henry Parado", "PEDRO HENRY PARADO SALAS", "Proveedor"],
  ["20600637054", "Perforaciones e Ingenier\xEDa", "PERFORACIONES E INGENIERIA PERU S.A.C.", "Ambos"],
  ["20524777780", "PERT Ingenieros", "PERT INGENIEROS ASOCIADOS S.A.C.", "Cliente"],
  ["20167884491", "Prosac", "PROSAC S.A.", "Proveedor"],
  ["20547132824", "Prottec Per\xFA", "PROTTEC PERU S.A.C.", "Cliente"],
  ["20330791501", "Quimpac", "QUIMPAC S.A.", "Cliente"],
  ["20517092763", "Rahem", "RAHEM S.A.C.", "Cliente"],
  ["10086139630", "Ramirez Soto Carlos", "RAMIREZ SOTO CARLOS", "Proveedor"],
  ["20543452832", "Redcom Ingenieros", "REDCOM INGENIEROS S.A.", "Ambos"],
  ["20507943269", "Remarsa Hidr\xE1ulica", "REMARSA HIDRAULICA S.A.C.", "Proveedor"],
  ["20512823531", "Renta Maquinarias", "RENTA MAQUINARIAS E.I.R.L.", "Ambos"],
  ["20397609082", "Repalsa", "REPALSA S.A.", "Proveedor"],
  ["10484365216", "Reyes Torres", "REYES TORRES GRACIELA ROSARIO", "Proveedor"],
  ["20504786961", "RGM Inversiones", "RGM INVERSIONES S.A.C.", "Cliente"],
  ["20338621214", "Rodamientos Salas", "RODAMIENTOS SALAS SRL", "Proveedor"],
  ["20101200397", "Romasa", "ROMASA S.A.C.", "Proveedor"],
  ["10448195398", "Ruiz Lozano Rubi Lili", "RUIZ LOZANO RUBI LILI", "Proveedor"],
  ["20538675025", "S & H Pernos Per\xFA", "S & H PERNOS PERU S.A.C.", "Proveedor"],
  ["10433998265", "Sanchez Lazo", "SANCHEZ LAZO LUIS ALBERTO", "Proveedor"],
  ["20138651917", "Sanicenter", "SANICENTER S.A.C.", "Proveedor"],
  ["20602064515", "Seguroc", "SEGUROC CLEAN AND FACILITY SERVICES S.A.", "Cliente"],
  ["20547742657", "Seind Ingenier\xEDa", "SEIND INGENIERIA ELECTRICA S.A.C.", "Cliente"],
  ["20557826361", "Selecta 14", "SELECTA 14 E.I.R.L", "Proveedor"],
  ["20551549021", "Seling J & P", "SELING J & P E.I.R.L.", "Cliente"],
  ["20516724022", "Servicord J.A.", "SERVICORD J.A. S.A.C.", "Proveedor"],
  ["20419021670", "Servind. Extintores", "SERVIND.EXTINTORES Y FUMIGACION EIRL", "Proveedor"],
  ["20601597951", "Sharon Import", "SHARON IMPORT S.A.C.", "Proveedor"],
  ["20549621008", "SIG", "SERVICIOS INDUSTRIALES EN GENERAL SIG S.A.C.", "Cliente"],
  ["20603086849", "Sigma Foods", "SIGMA FOODS S.A.C.", "Cliente"],
  // Cotización CS-001-005833
  ["20601063761", "SISO & Huarcaya", "CONSORCIO SISO & HUARCAYA S.A.C.", "Cliente"],
  ["20604963568", "Soluci\xF3n Danilo", "IMPORTADORA FERRETERA SOLUCION DANILO E.I.R.L", "Proveedor"],
  ["20544798911", "Sto. Domingo de Guzman", "CORPORACION STO DOMINGO DE GUZMAN S.A.C.", "Cliente"],
  ["20521620171", "Swiss Per\xFA", "SWISS PERU S.A.C.", "Cliente"],
  ["20601237840", "TAC Gerencia", "TAC GERENCIA Y CONSTRUCCION S.A.C.", "Ambos"],
  ["20558157551", "Tecin Minera", "TECIN MINERA S.A.C.", "Cliente"],
  ["20544016718", "Torno Vati-Cano", "TORNO VATI-CANO E.I.R.L.", "Proveedor"],
  ["20505873042", "Trabajos Verticales", "TRABAJOS VERTICALES S.A.C.", "Proveedor"],
  ["20487850005", "Transportes Hidalgo", "TRANSPORTES Y SERVICIOS HIDALGO EMPRESA INDIVIDUAL DE RESPONSABILIDAD LIMITADA", "Cliente"],
  ["20537411181", "TSI Tecnolog\xEDa", "TSI Tecnologia Soluciones Industriales SAC", "Ambos"],
  ["20513692111", "Vifamap", "VIFAMAP S.A.C.", "Cliente"],
  ["20603199678", "Washi Colors", "PINTURAS DECORATIVAS WASHI COLORS S.R.L.", "Proveedor"],
  ["20101020739", "Z Aditivos", "Z ADITIVOS S .A.", "Proveedor"],
  ["10409819899", "Zamora Jara Salomon", "ZAMORA JARA SALOMON", "Proveedor"]
];
var ajinomoto = {
  ruc: "20100085063",
  slug: "ajinomoto",
  label: "Ajinomoto",
  name: "AJINOMOTO DEL PERU S A",
  role: "Cliente"
};
var featured = [...companies];
featured.splice(3, 0, ajinomoto);
var byRuc = new Map(featured.map((company) => [company.ruc, company]));
for (const [ruc, label, name, role] of additions) {
  if (!byRuc.has(ruc)) byRuc.set(ruc, { ruc, label, name, role, slug: `ruc-${ruc}` });
}
var formatCompanies = [...byRuc.values()];
var byName = /* @__PURE__ */ new Map();
for (const company of formatCompanies) {
  byName.set(normalize(company.name), company);
  byName.set(normalize(company.label), company);
}
function findFormatPartner(name, ruc) {
  const id = normalize(ruc ?? "");
  if (/^\d{11}$/.test(id)) return byRuc.get(id);
  const key = normalize(name);
  return byName.get(key) ?? byRuc.get(key) ?? (isGloria(name) ? gloria : void 0);
}

// electron/formatArchive.ts
var LEGAL_SUFFIX = /(SACA|SAA|SAC|SRL|EIRL|SA|SCRL)$/;
function companyName(value) {
  const name = value.replace(/[<>:"/\\|?*\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 110).replace(/[ .]+$/g, "");
  if (!normalize(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
    throw new Error("No se identific\xF3 la empresa. Selecci\xF3nala antes de generar la cotizaci\xF3n.");
  return name.toUpperCase();
}
function stem(value) {
  return normalize(value).replace(LEGAL_SUFFIX, "");
}
function uniqueMatch(entries, predicate, label) {
  const matches = entries.filter(predicate);
  if (matches.length > 1) throw new Error("Hay varias carpetas para " + label + " en 1 PROFORMAS.");
  return matches[0];
}
async function companyFolder(root2, fields) {
  const partner = findFormatPartner(fields.name || fields.cliente, fields.ruc) ?? findFormatPartner(fields.label || "", fields.ruc);
  const preferred = companyName(fields.label || partner?.label || fields.cliente);
  const entries = (await (0, import_promises4.readdir)(root2, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const names = [fields.label, partner?.label, fields.name, partner?.name, fields.cliente, preferred].filter((value) => !!value?.trim());
  for (const value of names) {
    const key = normalize(value);
    const found = uniqueMatch(entries, (name) => normalize(name) === key, value);
    if (found) return found;
  }
  for (const value of names) {
    const key = stem(value);
    if (key.length < 4) continue;
    const found = uniqueMatch(entries, (name) => stem(name) === key, value);
    if (found) return found;
  }
  for (const value of [fields.label, partner?.label, fields.name, partner?.name]) {
    const key = normalize(value || "");
    if (key.length < 5) continue;
    const found = uniqueMatch(entries, (name) => {
      const folder = normalize(name);
      return folder === key || folder.includes(key) || stem(name).includes(stem(value || ""));
    }, value);
    if (found) return found;
  }
  return preferred;
}
async function ensureFolder(folder) {
  try {
    await (0, import_promises4.mkdir)(folder);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (!(await (0, import_promises4.lstat)(folder)).isDirectory()) throw new Error("Carpeta de destino no v\xE1lida: " + folder);
    return false;
  }
}
function quoteFolderName(code) {
  const match = /^CS-\d+-0*([1-9]\d*)$/i.exec(code.trim());
  if (!match) throw new Error("No se pudo identificar el c\xF3digo CS del ERP.");
  return code.trim().toUpperCase();
}
async function archiveQuote(root2, code, fields, temp, original, erpPdf) {
  const folderName = quoteFolderName(code);
  const company = import_node_path4.default.join(root2, await companyFolder(root2, fields));
  const folder = import_node_path4.default.join(company, folderName);
  const created = [];
  const written = [];
  try {
    for (const dir of [company, folder]) {
      if (await ensureFolder(dir)) created.push(dir);
    }
    const names = new Set((await (0, import_promises4.readdir)(folder)).map((name) => name.toLowerCase()));
    const book = original ? import_node_path4.default.parse(original) : void 0;
    const erp = erpPdf ? import_node_path4.default.parse(erpPdf) : void 0;
    const sameExcel = book && import_node_path4.default.relative(folder, book.dir) === "";
    const samePdf = erp && import_node_path4.default.relative(folder, erp.dir) === "";
    for (let version = 1; version <= 999; version++) {
      const suffix = version === 1 ? "" : " (" + version + ")";
      const name = "COT " + code.toUpperCase() + suffix;
      const excel = book && !sameExcel && names.has(book.base.toLowerCase()) ? book.name + suffix + book.ext : book?.base;
      const sourcePdf = erp && !samePdf && names.has(erp.base.toLowerCase()) ? erp.name + suffix + erp.ext : erp?.base;
      const files = [
        { src: import_node_path4.default.join(temp, "documento.docx"), dest: name + ".docx" },
        { src: import_node_path4.default.join(temp, "documento.pdf"), dest: name + ".pdf" }
      ];
      if (original && excel && !sameExcel) files.push({ src: original, dest: excel });
      if (erpPdf && sourcePdf && !samePdf) files.push({ src: erpPdf, dest: sourcePdf });
      if (files.some((file) => names.has(file.dest.toLowerCase()))) continue;
      for (const file of files) {
        const dest = import_node_path4.default.join(folder, file.dest);
        await (0, import_promises4.copyFile)(file.src, dest, import_node_fs2.constants.COPYFILE_EXCL);
        written.push(dest);
      }
      return { folder, name, excel };
    }
    throw new Error("Se alcanz\xF3 el l\xEDmite de versiones para esta cotizaci\xF3n.");
  } catch (error) {
    for (const file of written) await (0, import_promises4.unlink)(file).catch(() => {
    });
    for (const dir of created.reverse()) await (0, import_promises4.rmdir)(dir).catch(() => {
    });
    throw error;
  }
}

// electron/formatAssistant.ts
var headings = {
  incluye: "Arco Iris Maquiservicios EIRL proporcionar\xE1",
  aporta: "El cliente proporcionar\xE1",
  consideraciones: "Exclusiones",
  pago: "Forma de pago",
  validez: "Validez de la oferta",
  inicio: "Inicio de obra",
  entrega: "Tiempo de ejecuci\xF3n",
  cierre: "Despedida y saludo final"
};
var cached;
function completeTerms(template) {
  const key = termNames.map((name) => headings[name] + ":\n" + template[name]).join("\n\n");
  if (cached?.key === key) return cached.value;
  const value = structureTerms(key, template).catch(() => {
    if (cached?.value === value) cached = void 0;
    return { source: "local", fields: template };
  });
  cached = { key, value };
  return value;
}
async function structureTerms(text, template) {
  const properties = Object.fromEntries(termNames.map((name) => [name, {
    type: "ARRAY",
    description: headings[name],
    items: { type: "STRING" }
  }]));
  const candidate = await generateGemini({
    systemInstruction: { parts: [{
      text: "Completa los ocho campos de la propuesta con el texto suministrado. Copia literalmente cada l\xEDnea en un elemento de su lista, sin encabezados ni vi\xF1etas. Respeta el orden, los ceros iniciales, las tildes y la puntuaci\xF3n final. Incluye las dos l\xEDneas de cierre."
    }] },
    contents: [{ role: "user", parts: [{ text }] }],
    tools: [{ functionDeclarations: [{
      name: "completar_condiciones",
      description: "Separar las obligaciones, exclusiones, condiciones y despedida de la cotizaci\xF3n.",
      parameters: { type: "OBJECT", properties, required: termNames }
    }] }],
    toolConfig: { functionCallingConfig: { mode: "ANY" } },
    generationConfig: { maxOutputTokens: 1800, thinkingConfig: { thinkingLevel: "LOW" } }
  }, 22e3);
  const parts = candidate?.content?.parts;
  const calls = Array.isArray(parts) ? parts.filter((p) => p?.functionCall) : [];
  const call = calls[0]?.functionCall;
  if (candidate?.finishReason !== "STOP" || calls.length !== 1 || call.name !== "completar_condiciones" || Object.keys(call.args ?? {}).length !== termNames.length) throw new Error("Respuesta incompleta.");
  const fields = {};
  for (const name of termNames) {
    const lines = call.args[name];
    if (!Array.isArray(lines) || !lines.every((line) => typeof line === "string")) throw new Error("Campo inv\xE1lido.");
    const value = lines.map((line) => line.trim().replace(/^[-•–]\s+/, "")).join("\n");
    if (value !== template[name]) throw new Error("El contenido difiere del modelo.");
    fields[name] = value;
  }
  return { source: "gemini", fields };
}

// electron/formats.ts
var converter = import_node_path5.default.resolve(__dirname, "../scripts/formats/convert.py");
async function run2(target, operation) {
  const python = await pythonPath(true);
  const args = ["-B", "-X", "utf8", converter, operation.action, target];
  if (operation.action === "read" && operation.original) args.push(operation.original);
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process2.execFile)(
      python,
      args,
      { encoding: "utf8", windowsHide: true, timeout: 125e3, maxBuffer: 12 * 1024 * 1024 },
      (err, out, stderr) => {
        if (!err) return resolve(out);
        const reason = stderr.match(/FORMATO: (.+)/)?.[1];
        const fallback = operation.action === "read" ? "No se pudo leer la tabla. Comprueba que el PDF tenga texto seleccionable y est\xE9 completo y sin contrase\xF1a." : "No se pudo generar el documento. Revisa la instalaci\xF3n de Word y la carpeta de destino.";
        reject(new Error(reason || (stderr.includes("ModuleNotFoundError") || err.code === "ENOENT" ? "Revisa Python y las dependencias de scripts/formats/requirements.txt." : fallback)));
      }
    );
    if (operation.action === "read" && child.stderr) {
      (0, import_node_readline2.createInterface)({ input: child.stderr }).on("line", (line) => {
        if (line === "FM_STAGE:pdf") operation.report("pdf");
        if (line === "FM_STAGE:units") operation.report("units");
      });
    }
    child.stdin?.on("error", () => {
    });
    child.stdin?.end(operation.action === "export" ? JSON.stringify(operation.input) : "");
  });
}
async function inspectFile(source, kind) {
  if (typeof source !== "string" || !import_node_path5.default.isAbsolute(source) || import_node_path5.default.basename(source).startsWith("~$") || !(kind === "PDF" ? /\.pdf$/i.test(source) : isExcel(source)))
    throw new Error(`Selecciona un archivo ${kind} local.`);
  const stat2 = await (0, import_promises5.lstat)(source).catch(() => null);
  if (!stat2?.isFile() || !stat2.size || stat2.size > maxFormatBytes)
    throw new Error(`Selecciona un archivo ${kind} v\xE1lido de hasta 60 MB.`);
  return { source, kind, mtime: stat2.mtimeMs, size: stat2.size };
}
var trackedFields = [
  { key: "cotizacion", label: "N.\xBA de cotizaci\xF3n" },
  { key: "fecha", label: "Fecha" },
  { key: "cliente", label: "Cliente" },
  { key: "ruc", label: "RUC" },
  { key: "direccion", label: "Direcci\xF3n" },
  { key: "solicitante", label: "Atenci\xF3n" },
  { key: "descripcion", label: "Asunto" }
];
function buildHistoryEntry(data, fields, files, result) {
  const fieldChanges = [];
  for (const { key, label } of trackedFields) {
    const antes = (data.fields[key] ?? "").trim();
    const despues = (fields[key] ?? "").trim();
    if (antes !== despues) fieldChanges.push({ campo: label, antes, despues });
  }
  const byItem = new Map(data.partidas.map((row) => [row.item, row]));
  const unitChanges = (data.unidades?.cambios ?? []).map((change) => {
    const row = byItem.get(change.item);
    return {
      item: change.item,
      descripcion: row?.descripcion ?? "",
      erp: change.erp,
      original: change.original,
      cantidadERP: change.cantidadERP,
      precioERP: change.precioERP,
      cantidadFinal: row?.cantidad,
      precioFinal: row?.precio
    };
  });
  const sourcePdf = files.find((file) => file.kind === "PDF");
  const sourceExcel = files.find((file) => file.kind === "Excel");
  return {
    id: (0, import_node_crypto2.randomUUID)(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    codigo: data.codigo,
    cotizacion: fields.cotizacion,
    fecha: fields.fecha,
    cliente: fields.cliente,
    ruc: fields.ruc,
    direccion: fields.direccion,
    solicitante: fields.solicitante,
    descripcion: fields.descripcion,
    moneda: data.moneda,
    sinIgv: data.sin_igv,
    total: data.totales.total,
    totalConIgv: data.totales.total_con_igv,
    partidasCount: data.partidas.length,
    pdfName: result.name + ".pdf",
    docxName: result.name + ".docx",
    excelName: result.excel,
    folder: result.folder,
    sourcePdfName: sourcePdf ? import_node_path5.default.basename(sourcePdf.source) : data.name,
    sourceExcelName: sourceExcel ? import_node_path5.default.basename(sourceExcel.source) : void 0,
    coincidencias: data.unidades?.coincidencias,
    sinCoincidencia: data.unidades?.sinCoincidencia,
    sinUsar: data.unidades?.sinUsar,
    fieldChanges,
    unitChanges,
    avisos: [...data.avisos ?? []],
    incidencias: [...data.incidencias ?? []],
    partidas: data.partidas
  };
}
function isInsideRoot(root2, target) {
  const relative = import_node_path5.default.relative(import_node_path5.default.resolve(root2), import_node_path5.default.resolve(target));
  return relative !== "" ? !relative.startsWith("..") && !import_node_path5.default.isAbsolute(relative) : true;
}
function registerFormats(getWindow) {
  const root2 = import_node_path5.default.join(import_electron3.app.getPath("home"), "OneDrive", "COSTOS Y PRESUPUESTOS - 2026", "1 PROFORMAS");
  const history = formatHistory(import_electron3.app.getPath("userData"));
  let current;
  let output;
  let busy2 = false;
  let generation = 0;
  function check(event) {
    const win = getWindow();
    const url = process.env.VITE_DEV_SERVER_URL || (0, import_node_url2.pathToFileURL)(import_node_path5.default.join(__dirname, "../dist/index.html")).href;
    if (!win || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== url)
      throw new Error("Acceso no autorizado.");
    return win;
  }
  import_electron3.ipcMain.handle("formats:clear", (event) => {
    check(event);
    generation++;
    current = output = void 0;
  });
  import_electron3.ipcMain.handle("formats:read", async (event, source, original) => {
    const win = check(event);
    if (busy2) throw new Error("Espera a que termine la operaci\xF3n actual.");
    const version = generation;
    busy2 = true;
    try {
      const files = [];
      if (original !== void 0) files.push(await inspectFile(original, "Excel"));
      files.push(await inspectFile(source, "PDF"));
      const report = (stage) => {
        if (generation === version && !win.isDestroyed()) win.webContents.send("formats:stage", stage);
      };
      report(original ? "excel" : "pdf");
      const parsed = await run2(source, { action: "read", original, report });
      if (generation !== version) throw new Error("Sesi\xF3n finalizada.");
      const data = { ...JSON.parse(parsed), id: (0, import_node_crypto2.randomUUID)(), name: import_node_path5.default.basename(source) };
      current = { files, data };
      output = void 0;
      return { id: data.id, fields: data.fields, incidencias: data.incidencias };
    } finally {
      busy2 = false;
    }
  });
  import_electron3.ipcMain.handle("formats:complete", async (event, id) => {
    check(event);
    const draft = current;
    if (!draft || id !== draft.data.id) throw new Error("Vuelve a cargar el PDF.");
    const completion = await completeTerms(draft.data.plantilla);
    if (draft !== current) throw new Error("La cotizaci\xF3n cambi\xF3.");
    return completion;
  });
  import_electron3.ipcMain.handle("formats:export", async (event, request) => {
    const win = check(event);
    if (busy2) throw new Error("La exportaci\xF3n est\xE1 en curso.");
    const draft = current;
    if (!draft || request.id !== draft.data.id) throw new Error("Vuelve a cargar el PDF.");
    if (draft.data.incidencias?.length && request.conservarImportes !== true)
      throw new Error("Revisa las diferencias en los parciales antes de guardar.");
    const fields = { ...draft.data.fields };
    for (const key of fieldNames) {
      const value = request.fields[key];
      if (typeof value !== "string" || value.length > 8e3) throw new Error("Revisa la extensi\xF3n de los campos.");
      fields[key] = value.trim();
    }
    if (!fields.cliente || !fields.descripcion || !fields.fecha) throw new Error("Revisa que el PDF contenga el cliente, la fecha y el asunto del servicio.");
    if (fields.ruc && !/^\d{11}$/.test(fields.ruc)) throw new Error("El RUC debe tener 11 d\xEDgitos.");
    const company = request.company;
    if (!company || typeof company !== "object" || typeof company.ruc !== "string" || typeof company.label !== "string" || typeof company.name !== "string" || !company.label.trim() || company.label.length > 200 || company.name.length > 200 || company.ruc && !/^\d{11}$/.test(company.ruc))
      throw new Error("Selecciona la empresa en los contenedores antes de generar la cotizaci\xF3n.");
    busy2 = true;
    try {
      if (!(await (0, import_promises5.lstat)(root2).catch(() => null))?.isDirectory())
        throw new Error("No se encontr\xF3 la carpeta de OneDrive. Comprueba el acceso a " + root2);
      if (current !== draft) throw new Error("Sesi\xF3n finalizada.");
      const temp = await (0, import_promises5.mkdtemp)(import_node_path5.default.join(import_electron3.app.getPath("temp"), "arco-format-"));
      try {
        await run2(temp, { action: "export", input: { ...draft.data, fields } });
        if (current !== draft) throw new Error("Sesi\xF3n finalizada.");
        for (const file of draft.files) {
          const stat2 = await (0, import_promises5.lstat)(file.source).catch(() => null);
          if (!stat2?.isFile() || stat2.mtimeMs !== file.mtime || stat2.size !== file.size)
            throw new Error(`El ${file.kind} cambi\xF3 o ya no est\xE1 disponible. Vuelve a cargarlo.`);
        }
        if (current !== draft || win.isDestroyed()) throw new Error("Sesi\xF3n finalizada.");
        win.webContents.send("formats:stage", "save");
        const original = draft.files.find((file) => file.kind === "Excel");
        const erpPdf = draft.files.find((file) => file.kind === "PDF");
        const selected = request.company;
        const result = await archiveQuote(root2, draft.data.codigo, {
          cliente: fields.cliente,
          ruc: selected?.ruc || fields.ruc,
          label: selected?.label,
          name: selected?.name
        }, temp, original?.source, erpPdf?.source);
        const record = splitEntry(buildHistoryEntry(draft.data, fields, draft.files, result));
        let historyWarning;
        try {
          await history.append(record.summary, record.details);
        } catch {
          historyWarning = "Los archivos se guardaron, pero no se pudo actualizar el historial local.";
        }
        if (current === draft) {
          output = record;
          current = void 0;
        }
        return { entry: record.summary, historyWarning };
      } finally {
        await (0, import_promises5.rm)(temp, { recursive: true, force: true }).catch(() => {
        });
      }
    } finally {
      busy2 = false;
    }
  });
  import_electron3.ipcMain.handle("formats:history", async (event) => {
    check(event);
    return history.list();
  });
  import_electron3.ipcMain.handle("formats:history-page", async (event, query) => {
    check(event);
    return history.listPage(query?.offset, query?.limit);
  });
  import_electron3.ipcMain.handle("formats:detail", async (event, entryId) => {
    check(event);
    if (output?.summary.id === entryId) return output.details;
    return history.detail(entryId);
  });
  import_electron3.ipcMain.handle("formats:open-history", async (event, entryId, kind) => {
    check(event);
    if (typeof entryId !== "string" || !["folder", "docx", "pdf", "excel"].includes(kind))
      throw new Error("Solicitud de archivo no v\xE1lida.");
    const entry = output?.summary.id === entryId ? output.summary : (await history.list()).find((item) => item.id === entryId);
    if (!entry) throw new Error("No se encontr\xF3 el registro en el historial.");
    return openFile(entry, kind);
  });
  async function openFile(entry, kind) {
    const name = kind === "folder" ? "" : kind === "pdf" ? entry.pdfName : kind === "docx" ? entry.docxName : entry.excelName;
    if (kind !== "folder" && !name) throw new Error("Esta cotizaci\xF3n no tiene Excel adjunto.");
    const target = kind === "folder" ? entry.folder : import_node_path5.default.join(entry.folder, name);
    if (!isInsideRoot(root2, target)) throw new Error("La ruta del archivo est\xE1 fuera de la carpeta de proformas.");
    if (await import_electron3.shell.openPath(target)) throw new Error("No se pudo abrir el archivo guardado.");
  }
  import_electron3.ipcMain.handle("formats:open", async (event, kind) => {
    check(event);
    if (kind === "proformas") {
      if (await import_electron3.shell.openPath(root2)) throw new Error("No se pudo abrir " + root2);
      return;
    }
    if (!output || !["folder", "docx", "pdf", "excel"].includes(kind)) throw new Error("Genera los documentos primero.");
    return openFile(output.summary, kind);
  });
}

// electron/main.ts
import_electron4.app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
var mainWindow = null;
function createMainWindow() {
  mainWindow = new import_electron4.BrowserWindow({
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
      preload: import_node_path6.default.join(__dirname, "preload.cjs"),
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
    mainWindow.loadFile(import_node_path6.default.join(__dirname, "../dist/index.html"));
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
import_electron4.ipcMain.handle("window:minimize", () => {
  mainWindow?.minimize();
});
import_electron4.ipcMain.handle("window:toggle-maximize", () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
import_electron4.ipcMain.handle("window:is-maximized", () => {
  return mainWindow?.isMaximized() ?? false;
});
import_electron4.ipcMain.handle("window:close", () => {
  mainWindow?.close();
});
import_electron4.ipcMain.handle("window:set-titlebar", () => {
});
import_electron4.app.whenReady().then(() => {
  registerQuotes(() => mainWindow);
  registerFormats(() => mainWindow);
  createMainWindow();
  import_electron4.app.on("activate", () => {
    if (import_electron4.BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});
import_electron4.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    import_electron4.app.quit();
  }
});
//# sourceMappingURL=main.cjs.map
