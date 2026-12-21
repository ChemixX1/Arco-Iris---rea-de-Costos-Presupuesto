import { app, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { askAssistant } from './quoteAssistant';
import { isExcel, type QuoteOptions, type QuotePreparation, type QuoteReceipt, type QuoteReport, type QuoteStage, type Rates } from '../src/quotes';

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

type Operation = {action:'history'; scope:'recent'|'dashboard'} | {action:'preview'|'send'; source:string; options:QuoteOptions};

async function run<T>(request: Operation, report?: (stage: QuoteStage) => void): Promise<T> {
  const direct = existsSync(connector);
  if (!direct && request.action !== 'preview') {
    throw new Error('El conector del ERP no está instalado. Falta envio_directo.py.');
  }
  const script = direct ? 'envio_directo.py' : path.resolve(__dirname, '../scripts/quotes/local_review.py');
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

export function registerQuotes(getWindow: () => BrowserWindow | null) {
  const url = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
  function checkSender(event: IpcMainInvokeEvent) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error('Acceso no autorizado.');
  }

  let busy = false;
  let plan: { source:string; options:QuoteOptions; stamp:string; token:string;
    frame:Electron.WebFrameMain; expires:number } | null = null;

  function reporter(event: IpcMainInvokeEvent) {
    const frame = event.senderFrame;
    return (stage: QuoteStage) => {
      if (frame && frame === getWindow()?.webContents.mainFrame && frame.url === url) {
        frame.send('quotes:stage', stage);
      }
    };
  }

  ipcMain.handle('quotes:ask', (event, turns) => {
    checkSender(event);
    return askAssistant(turns);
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
      const report = reporter(event);
      report('read');
      const preview = await run<QuotePreparation>({action:'preview',source,options}, report);
      checkSender(event);
      if ('token' in preview && preview.previous < preview.count && event.senderFrame) {
        plan = {source, stamp, options, token:preview.token, frame:event.senderFrame, expires:Date.now()+600000};
      }
      return preview;
    } finally { busy = false; }
  });
  ipcMain.handle('quotes:send', async (event, token:string, rates:Rates) => {
    checkSender(event);
    if (busy || !plan || plan.frame !== event.senderFrame || !token || token !== plan.token ||
        Date.now() > plan.expires || (rates !== 'file' && rates !== 'erp'))
      throw new Error('Actualiza la cotización antes de enviarla.');
    const {source, options, stamp} = plan;
    plan = null;
    busy = true;
    try {
      if (stamp !== await validFile(source)) throw new Error('El archivo cambió. Vuelve a seleccionarlo.');
      const selected = {...options,token,rates};
      const report = reporter(event);
      report('send');
      return await run<QuoteReceipt>({action:'send',source,options:selected}, report);
    } finally { busy = false; }
  });
}
