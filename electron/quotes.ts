import { ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { askAssistant, chooseExcelRepairs, confirmDocumentDate } from './quoteAssistant';
import { quotesRoot, pythonEnv, resolvePython, scriptsRoot, uiIndexPath } from './paths';
import { createConnection } from 'node:net';
import { isExcel, type ExcelRepair, type QuoteOptions, type QuotePreparation, type QuotePreview, type QuoteProgressEvent,
  type QuoteReceipt, type QuoteReport, type QuoteReportLine, type QuoteStage, type Rates, type RepairCounts, type RepairTool } from '../src/quotes';

export async function pythonPath(preferRuntime = false) {
  return resolvePython(preferRuntime);
}

function connectorPath() {
  return path.join(quotesRoot(), 'envio_directo.py');
}

type Operation = {action:'history'; scope:'recent'|'dashboard'; code?:string; includeLines?:boolean}
  | {action:'configure'; user:string; password:string}
  | {action:'preview'|'send'|'inspect'|'snapshot'; source:string; options:QuoteOptions}
  | {action:'repair'; source:string; options:QuoteOptions; tools:RepairTool[]; column?:string};
type Inspection = { counts: RepairCounts; hint: { words:string[]; field:string } | null };

async function run<T>(request: Operation, report?: (stage: QuoteStage) => void): Promise<T> {
  const root = quotesRoot();
  const connector = connectorPath();
  const direct = existsSync(connector);
  if (!direct && (request.action === 'send' || request.action === 'history' || request.action === 'configure')) {
    throw new Error('El conector del ERP no está instalado. Falta envio_directo.py.');
  }
  const script = request.action === 'inspect' || request.action === 'repair'
    ? path.join(scriptsRoot(), 'quotes', 'repair_excel.py')
    : direct && request.action !== 'snapshot' ? connector : path.join(scriptsRoot(), 'quotes', 'local_review.py');
  const python = await pythonPath();
  return new Promise<T>((resolve,reject) => {
    const child = execFile(python,['-B','-X','utf8','-u',script],{
      cwd:root, windowsHide:true, encoding:'utf8', env: pythonEnv(),
      maxBuffer: request.action === 'history' && request.scope === 'dashboard' ? 32*1024*1024 : 4*1024*1024,
    }, (err,out,stderr) => {
      if (err) {
        if (err.code === 'ENOENT') return reject(new Error('No se encontró Python 3.12 para conectar con el ERP.'));
        if (/ModuleNotFoundError|ImportError/.test(stderr)) {
          return reject(new Error('Faltan componentes de Python. Revisa las dependencias de Script Cotizaciones.'));
        }
        const detail = `${stderr || ''}\n${out || ''}`.split(/\r?\n/).map(line => line.trim()).filter(Boolean).at(-1);
        if (detail && !/^QT_STAGE:/.test(detail) && detail.length < 300) return reject(new Error(detail));
        return reject(new Error(request.action === 'send'
          ? 'No se pudo subir la cotización al ERP.'
          : 'No se pudo ejecutar Cotizaciones. Revisa la instalación.'));
      }
      try {
        const result = JSON.parse(out);
        if (result.error) return reject(new Error(result.error));
        if (!result.data) throw new Error();
        resolve(result.data);
      } catch {
        reject(new Error(request.action === 'send'
          ? 'No se pudo subir la cotización al ERP.'
          : 'La respuesta de Cotizaciones no es válida.'));
      }
    });
    if (report && child.stderr) {
      // Solo se muestran fases conocidas. El stderr puede incluir rutas o información privada.
      createInterface({ input: child.stderr }).on('line', line => {
        const match = /^QT_STAGE:(read|structure|validate|erp|send)$/.exec(line);
        if (match) report(match[1] as QuoteStage);
      });
    }
    child.stdin?.on('error', () => {});
    child.stdin?.end(JSON.stringify(request), 'utf8');
  });
}

async function validFile(source:string) {
  if (!path.isAbsolute(source) || (!/\.pdf$/i.test(source) && !isExcel(source)) ||
      path.basename(source).startsWith('~$')) throw new Error('Selecciona un PDF o Excel.');
  const stat = await lstat(source).catch(()=>null);
  if (!stat?.isFile()) throw new Error('El archivo ya no está disponible.');
  return [stat.size,stat.mtimeMs].join('/');
}

type PlanOptions = QuoteOptions & { documentDate: boolean };

async function prepareFile(source: string, stamp: string, options: PlanOptions, report: (stage: QuoteProgressEvent) => void) {
  let stage: QuoteStage = 'read';
  const track = (next: QuoteStage) => { stage = next; report(next); };
  async function previewFile(file: string, expectedStamp: string): Promise<QuotePreparation> {
    const read = () => run<QuotePreparation | { dateHint: string[] }>({ action: 'preview', source: file, options }, track);
    const result = await read();
    if (!('dateHint' in result)) return result;
    // También cubre libros binarios. El lector comprueba de nuevo el membrete en cada lectura.
    report('repair');
    const confirmed = await confirmDocumentDate(result.dateHint).catch(() => false);
    if (!confirmed) throw new Error('No se pudo distinguir la fecha del formato. Revisa la fecha de emisión de la cotización.');
    if (expectedStamp !== await validFile(file)) throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
    options.documentDate = true;
    const retry = await read();
    if ('dateHint' in retry) throw new Error('Revisa la fecha de la cotización.');
    return retry;
  }
  report(stage);
  try {
    const preview = await previewFile(source, stamp);
    return { preview, source, stamp };
  } catch (original) {
    // La reparación solo se intenta durante la lectura. No reintentar envíos ni fallos de conexión.
    if (!/\.xl[st][xm]$/i.test(source) || !['read', 'structure', 'validate'].includes(stage)) throw original;
    const scan = await run<Inspection>({ action:'inspect', source, options }).catch(() => null);
    if (!scan?.counts || !Object.keys(scan.counts).length) throw original;
    report('repair');
    const selected = await chooseExcelRepairs(scan.counts, scan.hint?.words).catch(() => null);
    // La copia debe superar todas las comprobaciones locales. Si Gemini omite una
    // herramienta, completar las correcciones deterministas, nunca adivinar una columna.
    const localTools = Object.keys(scan.counts) as RepairTool[];
    if (scan.hint && selected?.column !== scan.hint.field) throw original;
    const complete = selected && localTools.every(tool => selected.tools.includes(tool));
    if (stamp !== await validFile(source)) throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
    const copy = await run<Omit<ExcelRepair, 'withAI'>>({
      action:'repair', source, options, tools: localTools, column: selected?.column,
    }, track);
    if (!copy.name || path.basename(copy.name) !== copy.name || !copy.changes || !(copy.count > 0)) {
      throw new Error('No se pudo confirmar la copia corregida.');
    }
    const repair = { ...copy, withAI: !!complete || !!scan.hint };
    if (!existsSync(connectorPath())) {
      report('erp');
      return { preview: { repair, local: {count:repair.count} }, source, stamp };
    }
    const corrected = path.join(path.dirname(source), repair.name);
    const correctedStamp = await validFile(corrected);
    try {
      const preview = await previewFile(corrected, correctedStamp);
      return { preview: { ...preview, repair }, source:corrected, stamp:correctedStamp };
    } catch (error) {
      const blocked = error instanceof Error ? error.message : 'No se pudo preparar el envío de la copia.';
      return { preview: { repair, blocked }, source, stamp };
    }
  }
}

type ReportSource = { lines?: QuoteReportLine[]; partidas?: QuoteReportLine[] };
function reportLines(record: ReportSource) {
  const rows = record.lines ?? record.partidas;
  if (!Array.isArray(rows) || !rows.every(row => row && typeof row.descripcion === 'string' &&
    typeof row.um === 'string' && [row.cantidad, row.precio].every(n => /^\d+(?:\.\d+)?$/.test(String(n))))) return;
  return rows.map(row => ({
    descripcion: row.descripcion, um: row.um, codigo: String(row.codigo ?? ''), agrupador: String(row.agrupador ?? ''),
    cantidad: String(row.cantidad), precio: String(row.precio),
    ...(row.item != null && {item:String(row.item)}), ...(row.subtotal != null && {subtotal:String(row.subtotal)}),
  }));
}

const clientName = (value:string) => value.trim().replace(/\s+/g, ' ').toUpperCase();

async function sentLines(receipt: QuoteReceipt, preview: QuotePreview, source:string, stamp:string, options:QuoteOptions) {
  const sent = reportLines(receipt);
  if (sent) return sent.length === receipt.count ? sent : undefined;
  if (preview.count !== receipt.count) return;
  const planned = reportLines(preview);
  if (planned) return planned.length === receipt.count ? planned : undefined;
  // El archivo representa el envío completo únicamente si todas las partidas son nuevas y en soles.
  if (preview.previous !== 0 || preview.updated !== 0 || preview.kept !== 0 || options.resolution ||
      options.rate || preview.conversionRate || stamp !== await validFile(source)) return;
  const local = await run<ReportSource & {count:number; total:string}>({action:'snapshot',source,options});
  if (stamp !== await validFile(source) || local.count !== receipt.count ||
      Number(local.total) !== Number(receipt.total)) return;
  const lines = reportLines(local);
  return lines?.length === receipt.count ? lines : undefined;
}

export function registerQuotes(getWindow: () => BrowserWindow | null) {
  const url = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(uiIndexPath()).href;
  function checkSender(event: IpcMainInvokeEvent) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error('Acceso no autorizado.');
  }

  let busy = false;
  let recent: { frame:Electron.WebFrameMain | null; rows:QuoteReport[] } | undefined;
  const confirmed = new Map<string, {client:string; amount:number; lines:ReturnType<typeof sentLines>}>();
  let lastRepair: { name:string; path:string } | undefined;
  let plan: { source:string; options:QuoteOptions; stamp:string; token:string;
    original:string; originalStamp:string; preview:QuotePreview;
    frame:Electron.WebFrameMain; expires:number } | null = null;

  function reporter(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    return (stage: QuoteProgressEvent) => {
      if (frame && frame === getWindow()?.webContents.mainFrame && frame.url === url) {
        frame.send('quotes:stage', stage);
      }
    };
  }

  ipcMain.handle('quotes:ask', async (event, turns) => {
    checkSender(event);
    return { text: await askAssistant(turns) };
  });
  ipcMain.handle('quotes:reveal-repair', async (event, name:string) => {
    checkSender(event);
    const copy = lastRepair;
    if (!copy || name !== copy.name) throw new Error('Vuelve a preparar el archivo para localizar la copia.');
    await validFile(copy.path);
    shell.showItemInFolder(copy.path);
  });
  ipcMain.handle('quotes:status', async (event) => {
    checkSender(event);
    const credentials = existsSync(path.join(process.env.LOCALAPPDATA || '', 'ArcoIris', 'Cotizaciones', 'acceso.bin'));
    const erpReachable = await new Promise<boolean>(resolve => {
      const socket = createConnection({ host: '192.168.1.253', port: 80 });
      const finish = (ok: boolean) => {
        socket.removeAllListeners();
        socket.destroy();
        resolve(ok);
      };
      socket.setTimeout(2500);
      socket.once('connect', () => finish(true));
      socket.once('timeout', () => finish(false));
      socket.once('error', () => finish(false));
    });
    let python = true;
    try {
      await pythonPath();
    } catch {
      python = false;
    }
    return { credentials, erpReachable, python, connector: existsSync(connectorPath()) };
  });
  ipcMain.handle('quotes:configure', async (event, user: string, password: string) => {
    checkSender(event);
    if (typeof user !== 'string' || typeof password !== 'string' || !user.trim() || !password ||
        user.length > 256 || password.length > 1024) throw new Error('Ingresa credenciales válidas del ERP.');
    return run<boolean>({ action: 'configure', user, password });
  });
  ipcMain.handle('quotes:history', async (event, scope?: string) => {
    checkSender(event);
    if (scope === 'dashboard') return run<QuoteReport[]>({action:'history', scope});
    // El historial de Cotizaciones distingue la ausencia del archivo de una lista vacía.
    recent = undefined;
    if (!existsSync(connectorPath())) return null;
    const rows = await run<QuoteReport[]>({action:'history', scope:'recent'});
    checkSender(event);
    recent = { frame:event.senderFrame, rows };
    return rows;
  });
  ipcMain.handle('quotes:lookup', async (event, code:string):Promise<QuoteReport | null> => {
    checkSender(event);
    if (typeof code !== 'string' || !code.trim() || !existsSync(connectorPath())) return null;
    const needle = code.trim().toUpperCase();
    const rows = await run<QuoteReport[]>({action:'history', scope:'dashboard', code: needle}).catch(() => []);
    checkSender(event);
    if (!Array.isArray(rows) || !rows.length) return null;
    const digits = needle.replace(/^CS-\d+-/, '').replace(/^0+/, '') || '0';
    const matches = rows.filter(row => {
      const value = String(row.code ?? '').trim().toUpperCase();
      const rowDigits = value.replace(/^CS-\d+-/, '').replace(/^0+/, '') || '0';
      return value === needle || rowDigits === digits;
    });
    return matches.length === 1 ? matches[0] : matches[0] ?? null;
  });
  ipcMain.handle('quotes:detail', async (event, code:string):Promise<QuoteReport | null> => {
    checkSender(event);
    if (!recent || recent.frame !== event.senderFrame || typeof code !== 'string' || !code.trim()) return null;
    const matches = recent.rows.filter(row => row.code === code);
    if (matches.length !== 1 || !matches[0].client) return null;
    const report = matches[0];
    const rows = await run<QuoteReport[]>({action:'history', scope:'dashboard', code, includeLines:true}).catch(() => []);
    checkSender(event);
    const details = Array.isArray(rows) ? rows.filter(row => row.code === code) : [];
    const detail = details[0];
    const client = clientName(report.client);
    if (details.length > 1 || (detail && (clientName(detail.client) !== client ||
        (report.clientKey && detail.clientKey && report.clientKey !== detail.clientKey)))) return null;
    const merged = { ...report, ...detail };
    let lines = (detail && reportLines(detail)) ?? reportLines(report);
    const sent = confirmed.get(code);
    if (!lines && sent?.client === client && (merged.amount == null || merged.amount === sent.amount)) {
      lines = await sent.lines;
      if (lines) merged.amount ??= sent.amount;
    }
    return { ...merged, lines };
  });
  ipcMain.handle('quotes:prepare', async (event, source:string, options:QuoteOptions) => {
    checkSender(event);
    if (busy) throw new Error('Hay otra operación en curso.');
    busy = true;
    plan = null;
    try {
      const stamp = await validFile(source);
      const planOptions = { ...options, documentDate: false };
      const prepared = await prepareFile(source, stamp, planOptions, reporter(event));
      const { preview } = prepared;
      checkSender(event);
      if (preview.repair) {
        const { name } = preview.repair;
        lastRepair = { name, path:path.join(path.dirname(source), name) };
      }
      if ('token' in preview && (preview.previous < preview.count || (preview.removed ?? 0) > 0) && event.senderFrame) {
        plan = {source:prepared.source, stamp:prepared.stamp, original:source, originalStamp:stamp,
          options:planOptions, preview, token:preview.token, frame:event.senderFrame, expires:Date.now()+600000};
      }
      return preview;
    } finally { busy = false; }
  });
  ipcMain.handle('quotes:send', async (event, token:string, rates:Rates) => {
    checkSender(event);
    if (busy || !plan || plan.frame !== event.senderFrame || !token || token !== plan.token ||
        Date.now() > plan.expires || (rates !== 'file' && rates !== 'erp'))
      throw new Error('Actualiza la cotización antes de enviarla.');
    const {source, options, stamp, original, originalStamp, preview} = plan;
    plan = null;
    busy = true;
    try {
      if (stamp !== await validFile(source) || (source !== original && originalStamp !== await validFile(original))) {
        throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
      }
      const selected = {...options,token,rates};
      const report = reporter(event);
      report('send');
      const receipt = await run<QuoteReceipt>({action:'send',source,options:selected}, report);
      confirmed.delete(receipt.code);
      if (receipt.verified && receipt.code && typeof preview.client === 'string' && preview.client.trim() &&
          receipt.count > 0 && Number.isFinite(Number(receipt.total))) {
        // Respaldo efímero. Una lectura auxiliar fallida nunca convierte un envío exitoso en error.
        confirmed.set(receipt.code, {
          client:clientName(preview.client), amount:Number(receipt.total),
          lines:sentLines(receipt, preview, source, stamp, options).catch(() => undefined),
        });
        if (confirmed.size > 50) confirmed.delete(confirmed.keys().next().value!);
      }
      return receipt;
    } finally { busy = false; }
  });
}
