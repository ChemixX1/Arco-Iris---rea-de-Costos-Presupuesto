import { app, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import {
  fieldNames,
  maxFormatBytes,
  type ExportResult,
  type FormatFieldChange,
  type FormatHistoryEntry,
  type FormatRequest,
  type FormatSource,
  type FormatStage,
  type FormatUnitChange,
  type OutputKind,
} from '../src/formats';
import { isExcel } from '../src/quotes';
import { pythonPath } from './quotes';
import { formatHistory, splitEntry } from './formatHistory';
import { archiveQuote } from './formatArchive';
import { completeTerms } from './formatAssistant';
import { pythonEnv, scriptsRoot, uiIndexPath } from './paths';

const converter = () => path.join(scriptsRoot(), 'formats', 'convert.py');

type Operation = { action: 'read'; original?: string; report: (stage: FormatStage) => void }
  | { action: 'export'; input: unknown };

async function run(target: string, operation: Operation) {
  const python = await pythonPath(true);
  const args = ['-B', '-X', 'utf8', converter(), operation.action, target];
  if (operation.action === 'read' && operation.original) args.push(operation.original);
  return new Promise<string>((resolve, reject) => {
    const child = execFile(python, args,
      { encoding: 'utf8', windowsHide: true, timeout: 125000, maxBuffer: 12 * 1024 * 1024, cwd: path.dirname(converter()), env: pythonEnv() },
      (err, out, stderr) => {
        if (!err) return resolve(out);
        const reason = stderr.match(/FORMATO: (.+)/)?.[1];
        const fallback = operation.action === 'read'
          ? 'No se pudo leer la tabla. Comprueba que el PDF tenga texto seleccionable y esté completo y sin contraseña.'
          : 'No se pudo generar el documento. Revisa la instalación de Word y la carpeta de destino.';
        reject(new Error(reason || (stderr.includes('ModuleNotFoundError') || err.code === 'ENOENT'
          ? 'Revisa Python y las dependencias de scripts/formats/requirements.txt.' : fallback)));
      });
    if (operation.action === 'read' && child.stderr) {
      createInterface({ input: child.stderr }).on('line', line => {
        if (line === 'FM_STAGE:pdf') operation.report('pdf');
        if (line === 'FM_STAGE:units') operation.report('units');
      });
    }
    child.stdin?.on('error', () => { /* El error del proceso se comunica en el callback. */ });
    child.stdin?.end(operation.action === 'export' ? JSON.stringify(operation.input) : '');
  });
}

async function inspectFile(source: string, kind: 'Excel' | 'PDF') {
  if (typeof source !== 'string' || !path.isAbsolute(source) || path.basename(source).startsWith('~$')
    || !(kind === 'PDF' ? /\.pdf$/i.test(source) : isExcel(source)))
    throw new Error(`Selecciona un archivo ${kind} local.`);
  const stat = await lstat(source).catch(() => null);
  if (!stat?.isFile() || !stat.size || stat.size > maxFormatBytes)
    throw new Error(`Selecciona un archivo ${kind} válido de hasta 60 MB.`);
  return { source, kind, mtime: stat.mtimeMs, size: stat.size };
}

type FormatFile = Awaited<ReturnType<typeof inspectFile>>;

const trackedFields: { key: keyof FormatSource['fields']; label: string }[] = [
  { key: 'cotizacion', label: 'N.º de cotización' },
  { key: 'fecha', label: 'Fecha' },
  { key: 'cliente', label: 'Cliente' },
  { key: 'ruc', label: 'RUC' },
  { key: 'direccion', label: 'Dirección' },
  { key: 'solicitante', label: 'Atención' },
  { key: 'descripcion', label: 'Asunto' },
];

function buildHistoryEntry(
  data: FormatSource,
  fields: FormatSource['fields'],
  files: FormatFile[],
  result: ExportResult,
): FormatHistoryEntry {
  const fieldChanges: FormatFieldChange[] = [];
  for (const { key, label } of trackedFields) {
    const antes = (data.fields[key] ?? '').trim();
    const despues = (fields[key] ?? '').trim();
    if (antes !== despues) fieldChanges.push({ campo: label, antes, despues });
  }
  const byItem = new Map(data.partidas.map(row => [row.item, row]));
  const unitChanges: FormatUnitChange[] = (data.unidades?.cambios ?? []).map(change => {
    const row = byItem.get(change.item);
    return {
      item: change.item,
      descripcion: row?.descripcion ?? '',
      erp: change.erp,
      original: change.original,
      cantidadERP: change.cantidadERP,
      precioERP: change.precioERP,
      cantidadFinal: row?.cantidad,
      precioFinal: row?.precio,
    };
  });
  const sourcePdf = files.find(file => file.kind === 'PDF');
  const sourceExcel = files.find(file => file.kind === 'Excel');
  return {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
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
    pdfName: result.name + '.pdf',
    docxName: result.name + '.docx',
    excelName: result.excel,
    folder: result.folder,
    sourcePdfName: sourcePdf ? path.basename(sourcePdf.source) : data.name,
    sourceExcelName: sourceExcel ? path.basename(sourceExcel.source) : undefined,
    coincidencias: data.unidades?.coincidencias,
    sinCoincidencia: data.unidades?.sinCoincidencia,
    sinUsar: data.unidades?.sinUsar,
    fieldChanges,
    unitChanges,
    avisos: [...(data.avisos ?? [])],
    incidencias: [...(data.incidencias ?? [])],
    partidas: data.partidas,
  };
}

function isInsideRoot(root: string, target: string) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== '' ? !relative.startsWith('..') && !path.isAbsolute(relative) : true;
}

export function registerFormats(getWindow: () => BrowserWindow | null) {
  const root = path.join(app.getPath('home'), 'OneDrive', 'COSTOS Y PRESUPUESTOS - 2026', '1 PROFORMAS');
  const history = formatHistory(app.getPath('userData'));
  let current: { files: FormatFile[]; data: FormatSource } | undefined;
  let output: ReturnType<typeof splitEntry> | undefined;
  let busy = false;
  let generation = 0;

  function check(event: IpcMainInvokeEvent) {
    const win = getWindow();
    const url = process.env.VITE_DEV_SERVER_URL || pathToFileURL(uiIndexPath()).href;
    if (!win || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== url)
      throw new Error('Acceso no autorizado.');
    return win;
  }
  ipcMain.handle('formats:clear', event => {
    check(event);
    generation++;
    current = output = undefined;
  });
  ipcMain.handle('formats:read', async (event, source: string, original?: string) => {
    const win = check(event);
    if (busy) throw new Error('Espera a que termine la operación actual.');
    const version = generation;
    busy = true;
    try {
      const files: FormatFile[] = [];
      if (original !== undefined) files.push(await inspectFile(original, 'Excel'));
      files.push(await inspectFile(source, 'PDF'));
      const report = (stage: FormatStage) => {
        if (generation === version && !win.isDestroyed()) win.webContents.send('formats:stage', stage);
      };
      report(original ? 'excel' : 'pdf');
      const parsed = await run(source, { action: 'read', original, report });
      if (generation !== version) throw new Error('Sesión finalizada.');
      const data: FormatSource = { ...JSON.parse(parsed), id: randomUUID(), name: path.basename(source) };
      current = { files, data };
      output = undefined;
      return { id: data.id, fields: data.fields, incidencias: data.incidencias };
    } finally { busy = false; }
  });
  ipcMain.handle('formats:complete', async (event, id: string) => {
    check(event);
    const draft = current;
    if (!draft || id !== draft.data.id) throw new Error('Vuelve a cargar el PDF.');
    const completion = await completeTerms(draft.data.plantilla);
    if (draft !== current) throw new Error('La cotización cambió.');
    return completion;
  });
  ipcMain.handle('formats:export', async (event, request: FormatRequest) => {
    const win = check(event);
    if (busy) throw new Error('La exportación está en curso.');
    const draft = current;
    if (!draft || request.id !== draft.data.id) throw new Error('Vuelve a cargar el PDF.');
    if (draft.data.incidencias?.length && request.conservarImportes !== true)
      throw new Error('Revisa las diferencias en los parciales antes de guardar.');
    const fields = { ...draft.data.fields };
    for (const key of fieldNames) {
      const value = request.fields[key];
      if (typeof value !== 'string' || value.length > 8000) throw new Error('Revisa la extensión de los campos.');
      fields[key] = value.trim();
    }
    if (!fields.cliente || !fields.descripcion || !fields.fecha) throw new Error('Revisa que el PDF contenga el cliente, la fecha y el asunto del servicio.');
    if (fields.ruc && !/^\d{11}$/.test(fields.ruc)) throw new Error('El RUC debe tener 11 dígitos.');
    const company = request.company;
    if (!company || typeof company !== 'object'
      || typeof company.ruc !== 'string' || typeof company.label !== 'string' || typeof company.name !== 'string'
      || !company.label.trim() || company.label.length > 200 || company.name.length > 200
      || (company.ruc && !/^\d{11}$/.test(company.ruc)))
      throw new Error('Selecciona la empresa en los contenedores antes de generar la cotización.');
    busy = true;
    try {
      if (!(await lstat(root).catch(() => null))?.isDirectory())
        throw new Error('No se encontró la carpeta de OneDrive. Comprueba el acceso a ' + root);
      if (current !== draft) throw new Error('Sesión finalizada.');
      const temp = await mkdtemp(path.join(app.getPath('temp'), 'arco-format-'));
      try {
        await run(temp, { action: 'export', input: { ...draft.data, fields } });
        if (current !== draft) throw new Error('Sesión finalizada.');
        for (const file of draft.files) {
          const stat = await lstat(file.source).catch(() => null);
          if (!stat?.isFile() || stat.mtimeMs !== file.mtime || stat.size !== file.size)
            throw new Error(`El ${file.kind} cambió o ya no está disponible. Vuelve a cargarlo.`);
        }
        if (current !== draft || win.isDestroyed()) throw new Error('Sesión finalizada.');
        win.webContents.send('formats:stage', 'save');
        const original = draft.files.find(file => file.kind === 'Excel');
        const erpPdf = draft.files.find(file => file.kind === 'PDF');
        const selected = request.company;
        const result = await archiveQuote(root, draft.data.codigo, {
          cliente: fields.cliente,
          ruc: selected?.ruc || fields.ruc,
          label: selected?.label,
          name: selected?.name,
        }, temp, original?.source, erpPdf?.source);
        const record = splitEntry(buildHistoryEntry(draft.data, fields, draft.files, result));
        let historyWarning: string | undefined;
        try {
          await history.append(record.summary, record.details);
        } catch {
          historyWarning = 'Los archivos se guardaron, pero no se pudo actualizar el historial local.';
        }
        if (current === draft) {
          output = record;
          current = undefined;
        }
        return { entry: record.summary, historyWarning };
      } finally {
        await rm(temp, { recursive: true, force: true }).catch(() => {});
      }
    } finally { busy = false; }
  });
  ipcMain.handle('formats:history', async event => {
    check(event);
    return history.list();
  });
  ipcMain.handle('formats:history-page', async (event, query?: { offset?: number; limit?: number }) => {
    check(event);
    return history.listPage(query?.offset, query?.limit);
  });
  ipcMain.handle('formats:detail', async (event, entryId: string) => {
    check(event);
    if (output?.summary.id === entryId) return output.details;
    return history.detail(entryId);
  });
  ipcMain.handle('formats:open-history', async (event, entryId: string, kind: Exclude<OutputKind, 'proformas'>) => {
    check(event);
    if (typeof entryId !== 'string' || !['folder', 'docx', 'pdf', 'excel'].includes(kind))
      throw new Error('Solicitud de archivo no válida.');
    const entry = output?.summary.id === entryId ? output.summary : (await history.list()).find(item => item.id === entryId);
    if (!entry) throw new Error('No se encontró el registro en el historial.');
    return openFile(entry, kind);
  });
  async function openFile(entry: ReturnType<typeof splitEntry>['summary'], kind: Exclude<OutputKind, 'proformas'>) {
    const name = kind === 'folder' ? '' : kind === 'pdf' ? entry.pdfName : kind === 'docx' ? entry.docxName : entry.excelName;
    if (kind !== 'folder' && !name) throw new Error('Esta cotización no tiene Excel adjunto.');
    const target = kind === 'folder' ? entry.folder : path.join(entry.folder, name!);
    if (!isInsideRoot(root, target)) throw new Error('La ruta del archivo está fuera de la carpeta de proformas.');
    if (await shell.openPath(target)) throw new Error('No se pudo abrir el archivo guardado.');
  }
  ipcMain.handle('formats:open', async (event, kind: OutputKind) => {
    check(event);
    if (kind === 'proformas') {
      if (await shell.openPath(root)) throw new Error('No se pudo abrir ' + root);
      return;
    }
    if (!output || !['folder', 'docx', 'pdf', 'excel'].includes(kind)) throw new Error('Genera los documentos primero.');
    return openFile(output.summary, kind);
  });
}
