import { app, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { askAssistant, chooseExcelRepairs } from './quoteAssistant';
import { isExcel, type ExcelRepair, type QuoteOptions, type QuotePreparation, type QuoteProgressEvent,
  type QuoteReceipt, type QuoteReport, type QuoteStage, type Rates, type RepairCounts, type RepairTool } from '../src/quotes';

const root = path.join(__dirname, '..', 'src', 'components', 'Script Cotizaciones');
const connector = path.join(root, 'envio_directo.py');

export async function pythonPath(preferRuntime = false) {
  // Mismo orden de búsqueda que Revisar.cmd.
  const venv = path.join(root, '.venv', 'Scripts', 'python.exe');
  if (!preferRuntime && existsSync(venv)) return venv;
  const runtime = path.join(app.getPath('home'), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'selected-framework');
  if (existsSync(runtime)) {
    const prefix = (await readFile(runtime, 'utf8')).trim();
    const python = path.join(prefix, 'dependencies', 'python', 'python.exe');
    if (existsSync(python)) return python;
  }
  return existsSync(venv) ? venv : 'python';
}

type Operation = {action:'history'; scope:'recent'|'dashboard'}
  | {action:'preview'|'send'|'inspect'; source:string; options:QuoteOptions}
  | {action:'repair'; source:string; options:QuoteOptions; tools:RepairTool[]; column?:string};
type Inspection = { counts: RepairCounts; hint: { words:string[]; field:string } | null };

async function run<T>(request: Operation, report?: (stage: QuoteStage) => void): Promise<T> {
  const direct = existsSync(connector);
  if (!direct && (request.action === 'send' || request.action === 'history')) {
    throw new Error('El conector del ERP no está instalado. Falta envio_directo.py.');
  }
  const script = request.action === 'inspect' || request.action === 'repair'
    ? path.resolve(__dirname, '../scripts/quotes/repair_excel.py')
    : direct ? 'envio_directo.py' : path.resolve(__dirname, '../scripts/quotes/local_review.py');
  const python = await pythonPath();
  return new Promise<T>((resolve,reject) => {
    const child = execFile(python,['-B','-X','utf8','-u',script],{
      cwd:root, windowsHide:true, encoding:'utf8', maxBuffer:4*1024*1024,
    }, (err,out) => {
      if (err) return reject(new Error('No se pudo ejecutar Cotizaciones. Revisa la instalación.'));
      try {
        const result = JSON.parse(out);
        if (result.error) return reject(new Error(result.error));
        if (!result.data) throw new Error();
        resolve(result.data);
      } catch {
        reject(new Error('La respuesta de Cotizaciones no es válida.'));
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

async function prepareFile(source: string, stamp: string, options: QuoteOptions, report: (stage: QuoteProgressEvent) => void) {
  let stage: QuoteStage = 'read';
  const track = (next: QuoteStage) => { stage = next; report(next); };
  report(stage);
  try {
    const preview = await run<QuotePreparation>({action:'preview', source, options}, track);
    return { preview, source, stamp };
  } catch (original) {
    // La reparación solo se intenta durante la lectura. No reintentar envíos ni fallos de conexión.
    if (!/\.(xlsx|xlsm)$/i.test(source) || !['read', 'structure', 'validate'].includes(stage)) throw original;
    const scan = await run<Inspection>({ action:'inspect', source, options }).catch(() => null);
    if (!scan?.counts || !Object.keys(scan.counts).length) throw original;
    report('repair');
    const selected = await chooseExcelRepairs(scan.counts, scan.hint?.words).catch(() => null);
    // Las correcciones pueden depender entre sí. No guardar una reparación parcial.
    const localTools = Object.keys(scan.counts) as RepairTool[];
    if (scan.hint && selected?.column !== scan.hint.field) throw original;
    if (selected && !localTools.every(tool => selected.tools.includes(tool))) throw original;
    if (stamp !== await validFile(source)) throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
    const copy = await run<Omit<ExcelRepair, 'withAI'>>({
      action:'repair', source, options, tools: selected?.tools ?? localTools, column: selected?.column,
    }, track);
    if (!copy.name || path.basename(copy.name) !== copy.name || !copy.changes || !(copy.count > 0)) {
      throw new Error('No se pudo confirmar la copia corregida.');
    }
    const repair = { ...copy, withAI: !!selected };
    if (!existsSync(connector)) {
      report('erp');
      return { preview: { repair, local: {count:repair.count} }, source, stamp };
    }
    const corrected = path.join(path.dirname(source), repair.name);
    const correctedStamp = await validFile(corrected);
    try {
      const preview = await run<QuotePreparation>({action:'preview', source:corrected, options}, track);
      return { preview: { ...preview, repair }, source:corrected, stamp:correctedStamp };
    } catch (error) {
      const blocked = error instanceof Error ? error.message : 'No se pudo preparar el envío de la copia.';
      return { preview: { repair, blocked }, source, stamp };
    }
  }
}

export function registerQuotes(getWindow: () => BrowserWindow | null) {
  const url = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
  function checkSender(event: IpcMainInvokeEvent) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error('Acceso no autorizado.');
  }

  let busy = false;
  let lastRepair: { name:string; path:string } | undefined;
  let plan: { source:string; options:QuoteOptions; stamp:string; token:string;
    original:string; originalStamp:string;
    frame:Electron.WebFrameMain; expires:number } | null = null;

  function reporter(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    return (stage: QuoteProgressEvent) => {
      if (frame && frame === getWindow()?.webContents.mainFrame && frame.url === url) {
        frame.send('quotes:stage', stage);
      }
    };
  }

  ipcMain.handle('quotes:ask', (event, turns) => {
    checkSender(event);
    return askAssistant(turns);
  });
  ipcMain.handle('quotes:reveal-repair', async (event, name:string) => {
    checkSender(event);
    const copy = lastRepair;
    if (!copy || name !== copy.name) throw new Error('Vuelve a preparar el archivo para localizar la copia.');
    await validFile(copy.path);
    shell.showItemInFolder(copy.path);
  });
  ipcMain.handle('quotes:history', (event, scope?: string) => {
    checkSender(event);
    // El historial de Cotizaciones distingue la ausencia del archivo de una lista vacía.
    if (scope === 'recent' && !existsSync(connector)) return null;
    return run<QuoteReport[]>({action:'history', scope:scope === 'dashboard' ? 'dashboard' : 'recent'});
  });
  ipcMain.handle('quotes:prepare', async (event, source:string, options:QuoteOptions) => {
    checkSender(event);
    if (busy) throw new Error('Hay otra operación en curso.');
    busy = true;
    plan = null;
    try {
      const stamp = await validFile(source);
      const prepared = await prepareFile(source, stamp, options, reporter(event));
      const { preview } = prepared;
      checkSender(event);
      if (preview.repair) {
        const { name } = preview.repair;
        lastRepair = { name, path:path.join(path.dirname(source), name) };
      }
      if ('token' in preview && preview.previous < preview.count && event.senderFrame) {
        plan = {source:prepared.source, stamp:prepared.stamp, original:source, originalStamp:stamp,
          options, token:preview.token, frame:event.senderFrame, expires:Date.now()+600000};
      }
      return preview;
    } finally { busy = false; }
  });
  ipcMain.handle('quotes:send', async (event, token:string, rates:Rates) => {
    checkSender(event);
    if (busy || !plan || plan.frame !== event.senderFrame || !token || token !== plan.token ||
        Date.now() > plan.expires || (rates !== 'file' && rates !== 'erp'))
      throw new Error('Actualiza la cotización antes de enviarla.');
    const {source, options, stamp, original, originalStamp} = plan;
    plan = null;
    busy = true;
    try {
      if (stamp !== await validFile(source) || (source !== original && originalStamp !== await validFile(original))) {
        throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
      }
      const selected = {...options,token,rates};
      const report = reporter(event);
      report('send');
      return await run<QuoteReceipt>({action:'send',source,options:selected}, report);
    } finally { busy = false; }
  });
}
