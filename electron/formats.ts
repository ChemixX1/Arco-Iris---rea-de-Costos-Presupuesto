import { app, dialog, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, mkdtemp, rm, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fieldNames, type ExportResult, type FormatRequest, type FormatSource, type OutputKind } from '../src/formats';
import { pythonPath } from './quotes';
import { completeTerms } from './formatAssistant';

const converter = path.resolve(__dirname, '../scripts/formats/convert.py');

async function run(action: 'read' | 'export', target: string, input?: unknown) {
  const python = await pythonPath(true);
  return new Promise<string>((resolve, reject) => {
    const child = execFile(python, ['-B', '-X', 'utf8', converter, action, target],
      { encoding: 'utf8', windowsHide: true, timeout: 125000, maxBuffer: 12 * 1024 * 1024 },
      (err, out, stderr) => {
        if (!err) return resolve(out);
        const reason = stderr.match(/FORMATO: (.+)/)?.[1];
        const fallback = action === 'read'
          ? 'No se pudo leer la tabla. Comprueba que el PDF tenga texto seleccionable y esté completo y sin contraseña.'
          : 'No se pudo generar el documento. Revisa la instalación de Word y la carpeta de destino.';
        reject(new Error(reason || (stderr.includes('ModuleNotFoundError') || err.code === 'ENOENT'
          ? 'Revisa Python y las dependencias de scripts/formats/requirements.txt.' : fallback)));
      });
    child.stdin?.on('error', () => { /* El error del proceso se comunica en el callback. */ });
    child.stdin?.end(input ? JSON.stringify(input) : '');
  });
}

async function savePair(parent: string, name: string, payload: unknown): Promise<ExportResult> {
  const temp = await mkdtemp(path.join(app.getPath('temp'), 'arco-format-'));
  try {
    await run('export', temp, payload);
    for (let n = 1; n <= 999; n++) {
      const folder = path.join(parent, n === 1 ? name : `${name} (${n})`);
      try {
        await mkdir(folder);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
        throw error;
      }
      const written: string[] = [];
      try {
        for (const ext of ['docx', 'pdf']) {
          const dest = path.join(folder, name + '.' + ext);
          await copyFile(path.join(temp, 'documento.' + ext), dest, constants.COPYFILE_EXCL);
          written.push(dest);
        }
        return { folder, name };
      } catch (error) {
        for (const file of written) await unlink(file).catch(() => {});
        await rmdir(folder).catch(() => {});
        throw error;
      }
    }
    throw new Error('Elige otra carpeta de destino.');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export function registerFormats(getWindow: () => BrowserWindow | null) {
  let current: { source: string; data: FormatSource; mtime: number; size: number } | undefined;
  let output: ExportResult | undefined;
  let busy = false;
  let generation = 0;
  function check(event: IpcMainInvokeEvent) {
    const win = getWindow();
    const url = process.env.VITE_DEV_SERVER_URL || pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
    if (!win || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== url)
      throw new Error('Acceso no autorizado.');
    return win;
  }
  ipcMain.handle('formats:clear', event => {
    check(event);
    generation++;
    current = output = undefined;
  });
  ipcMain.handle('formats:read', async (event, source: string) => {
    check(event);
    if (busy) throw new Error('Espera a que termine la operación actual.');
    if (!path.isAbsolute(source) || !/\.pdf$/i.test(source)) throw new Error('Selecciona un PDF local.');
    const version = generation;
    busy = true;
    try {
      const stat = await lstat(source);
      if (!stat.isFile() || !stat.size || stat.size > 60 * 1024 * 1024)
        throw new Error('Selecciona un PDF válido de hasta 60 MB.');
      const data: FormatSource = { ...JSON.parse(await run('read', source)), id: randomUUID(), name: path.basename(source) };
      if (generation !== version) throw new Error('Sesión finalizada.');
      current = { source, data, mtime: stat.mtimeMs, size: stat.size };
      output = undefined;
      return data;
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
    if (!fields.cliente || !fields.descripcion || !fields.fecha) throw new Error('Completa el cliente, la fecha y el asunto.');
    if (fields.ruc && !/^\d{11}$/.test(fields.ruc)) throw new Error('El RUC debe tener 11 dígitos.');
    busy = true;
    try {
      const selection = await dialog.showOpenDialog(win, {
        title: 'Guardar PDF y Word en una carpeta nueva', buttonLabel: 'Guardar aquí',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (selection.canceled || !selection.filePaths[0] || current !== draft) return null;
      const stat = await lstat(draft.source);
      if (stat.mtimeMs !== draft.mtime || stat.size !== draft.size)
        throw new Error('El PDF cambió después de la lectura. Vuelve a cargarlo.');
      const name = 'COT ' + draft.data.codigo;
      const result = await savePair(selection.filePaths[0], name, {
        ...draft.data, fields,
      });
      if (current === draft) output = result;
      return result;
    } finally { busy = false; }
  });
  ipcMain.handle('formats:open', async (event, kind: OutputKind) => {
    check(event);
    if (!output || !['folder', 'docx', 'pdf'].includes(kind)) throw new Error('Genera los documentos primero.');
    const target = kind === 'folder' ? output.folder : path.join(output.folder, output.name + '.' + kind);
    if (await shell.openPath(target)) throw new Error('No se pudo abrir el resultado.');
  });
}
