import { app, ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isExcel, type QuoteOptions, type QuotePreparation, type QuoteReceipt, type QuoteReport, type Rates } from '../src/quotes';

const root = path.join(__dirname, '..', 'src', 'components', 'Script Cotizaciones');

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

async function run<T>(request: Operation): Promise<T> {
  const python = await pythonPath();
  return new Promise<T>((resolve,reject) => {
    const child = execFile(python,['-B','-X','utf8','-u','envio_directo.py'],{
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

  ipcMain.handle('quotes:history', (event, scope?: string) => {
    checkSender(event);
    return run<QuoteReport[]>({action:'history', scope:scope === 'dashboard' ? 'dashboard' : 'recent'});
  });
  ipcMain.handle('quotes:prepare', async (event, source:string, options:QuoteOptions) => {
    checkSender(event);
    if (busy) throw new Error('Hay otra operación en curso.');
    busy = true;
    plan = null;
    try {
      const stamp = await validFile(source);
      const preview = await run<QuotePreparation>({action:'preview',source,options});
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
      return await run<QuoteReceipt>({action:'send',source,options:selected});
    } finally { busy = false; }
  });
}
