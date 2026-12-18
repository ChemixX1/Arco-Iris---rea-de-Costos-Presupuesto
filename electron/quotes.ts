import { app, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { constants, createReadStream, existsSync } from 'node:fs';
import { copyFile, lstat, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { QuoteOptions, QuoteReport } from '../src/quotes';

const root = path.join(__dirname, '..', 'src', 'components', 'Script Cotizaciones');
const reports = path.join(root, 'Revision');
const versions = path.join(reports, 'Historial');
const reportPattern = /\.(pdf|xlsx|xlsm)\.html$/i;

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

function argumentsFor(source: string, options: QuoteOptions) {
  const args = ['-B', '-X', 'utf8', '-u', 'cotizaciones.py'];
  const mode = options.mode === 'completar' ? 'completar' : 'crear';
  args.push(`--modo=${mode}`);
  if (options.erpCode?.trim()) args.push(`--codigo=${options.erpCode.trim()}`);
  if (mode === 'crear') {
    if (options.requester?.trim()) args.push(`--solicitante=${options.requester.trim()}`);
    if (options.paymentCondition?.trim()) args.push(`--pago=${options.paymentCondition.trim()}`);
    if (options.overheadPct?.trim()) args.push(`--gastos=${options.overheadPct.trim().replace(',', '.')}`);
    if (options.profitPct?.trim()) args.push(`--utilidad=${options.profitPct.trim().replace(',', '.')}`);
  }
  if (options.rate) {
    args.push(`--tc=${options.rate}`);
    if (options.roundRate) args.push('--decima');
  }
  if (options.squareMeters) args.push('--m-como-m2');
  if (options.sheet && !/\.pdf$/i.test(source)) args.push(`--hoja=${options.sheet}`);
  if (options.area) args.push(`--area=${options.area}`);
  if (options.service) args.push(`--servicio=${options.service}`);
  return [...args, '--', source];
}

// El programa sustituye el HTML al repetir el nombre. Conservar la versión anterior
// en la misma carpeta de trabajo, sin duplicar los PDF ni las hojas de cálculo.
async function preserveReport(name: string) {
  const current = path.join(reports, name);
  if (!existsSync(current)) return;
  const file = await lstat(current);
  if (!file.isFile()) throw new Error('El destino del informe no es un archivo válido.');
  await mkdir(versions, { recursive: true });
  const copy = path.join(versions, `${Math.floor(file.mtimeMs)}-${name}`);
  try {
    await copyFile(current, copy, constants.COPYFILE_EXCL);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  return file.mtimeMs;
}

async function processQuote(source: string, options: QuoteOptions, reading: () => void) {
  if (!path.isAbsolute(source) || !/\.(pdf|xlsx|xlsm)$/i.test(source) || path.basename(source).startsWith('~$')) {
    throw new Error('Selecciona un archivo PDF, XLSX o XLSM.');
  }
  if (!(await lstat(source)).isFile()) throw new Error('El archivo seleccionado no está disponible.');
  const python = await pythonPath();
  const name = path.basename(source) + '.html';
  const previousTime = await preserveReport(name);
  await new Promise<void>((resolve, reject) => {
    const child = execFile(python, argumentsFor(source, options), {
      cwd: root, windowsHide: true, encoding: 'utf8',
    }, (error, _stdout, stderr) => {
      if (!error) {
        resolve();
      } else {
        const reason = stderr.match(/(?:NO PROCESADO\.|No se completó el proceso\.)\s*(.+)/)?.[1];
        reject(new Error(reason || 'No se pudo generar el informe. Revisa la instalación de Python y sus dependencias.'));
      }
    });
    child.stdout?.once('data', reading);
  });
  const result = await lstat(path.join(reports, name));
  if (!result.isFile() || !result.size || result.mtimeMs === previousTime) {
    throw new Error('No se generó un informe nuevo.');
  }
}

function extractErpCode(html: string, fileName: string) {
  const headerBlock = html.match(/<div class="titulo">[\s\S]*?<\/div>/i)?.[0] ?? html.slice(0, 4096);
  const raw =
    headerBlock.match(/\bCS-\d+-(\d{1,6})\b/i)?.[1] ??
    fileName.match(/\bCS-\d+-(\d{1,6})\b/i)?.[1];
  return raw ? raw.padStart(6, '0') : undefined;
}

async function reportInfo(file: string, sourceName: string) {
  // Solo se lee la cabecera del informe local como texto. No se ejecuta su HTML.
  let html = '';
  for await (const chunk of createReadStream(file, { encoding: 'utf8', end: 2097151 })) {
    html += chunk;
    if (html.includes('id="conteo"') && html.includes('class="lista"')) break;
  }
  return {
    code: extractErpCode(html, sourceName),
    items: html.match(/id="conteo">(\d+) partidas/)?.[1],
    total: html.match(/Total sin IGV<\/th>\s*<td[^>]*>[^<]*<\/td>\s*<td data-label="Cálculo">([\d,.-]+)</)?.[1],
  };
}

async function history() {
  const results = new Map<string, QuoteReport>();
  for (const folder of [reports, versions]) {
    if (!existsSync(folder)) continue;
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (!entry.isFile() || !reportPattern.test(entry.name)) continue;
      const file = path.join(folder, entry.name);
      const saved = folder === versions ? entry.name.match(/^(\d{13})-(.+)$/) : null;
      const name = saved?.[2] ?? entry.name;
      // Una entrada movida o bloqueada no debe impedir consultar las demás.
      const info = await lstat(file).catch(() => null);
      if (!info?.isFile()) continue;
      const date = saved ? Number(saved[1]) : Math.floor(info.mtimeMs);
      const key = `${date}-${name.toLowerCase()}`;
      if (results.has(key)) continue;
      const sourceName = name.slice(0, -5);
      const summary = await reportInfo(file, sourceName).catch(() => ({}));
      results.set(key, { id: path.relative(reports, file), name: sourceName, date, ...summary });
    }
  }
  return [...results.values()].sort((a, b) => b.date - a.date);
}

async function openReport(id?: string) {
  let target = reports;
  if (id === undefined) {
    await mkdir(reports, { recursive: true });
  } else {
    target = path.join(reports, id);
    if (
      ![reports, versions].includes(path.dirname(target)) || !reportPattern.test(id)
      || /[:\0]/.test(id) || !(await lstat(target)).isFile()
    ) throw new Error('Informe no disponible.');
  }
  if (await shell.openPath(target)) throw new Error('No se pudo abrir el informe.');
}

export function registerQuotes(getWindow: () => BrowserWindow | null) {
  const url = process.env.VITE_DEV_SERVER_URL ?? pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
  function checkSender(event: IpcMainInvokeEvent) {
    const frame = getWindow()?.webContents.mainFrame;
    if (!frame || event.senderFrame !== frame || frame.url !== url) throw new Error('Acceso no autorizado.');
  }

  let busy = false;
  ipcMain.handle('quotes:history', (event) => {
    checkSender(event);
    return history();
  });
  ipcMain.handle('quotes:open', (event, id?: string) => {
    checkSender(event);
    return openReport(id);
  });
  ipcMain.handle('quotes:process', async (event, source: string, options: QuoteOptions) => {
    checkSender(event);
    if (busy) throw new Error('Ya se está procesando una cotización.');
    busy = true;
    try {
      await processQuote(source, options, () => {
        if (!event.sender.isDestroyed()) event.sender.send('quotes:reading');
      });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EACCES' || code === 'EPERM') throw new Error('Sin acceso. Revisa los permisos del archivo y de la carpeta de informes.');
      if (code === 'ENOENT') throw new Error('No se encontró el archivo. Vuelve a seleccionarlo.');
      throw error;
    } finally {
      busy = false;
    }
  });
}
