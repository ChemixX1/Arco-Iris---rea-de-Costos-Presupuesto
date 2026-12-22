import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  maxHistoryEntries,
  type FormatDetails,
  type FormatHistoryEntry,
  type FormatHistoryPage,
  type FormatHistorySummary,
} from '../src/formats';

// El historial anterior guardaba las partidas en el propio índice.
type RecordOnDisk = FormatHistoryEntry | FormatHistorySummary;

export function splitEntry(entry: FormatHistoryEntry) {
  const { partidas, fieldChanges, unitChanges, incidencias, avisos, ...fields } = entry;
  const summary: FormatHistorySummary = {
    ...fields,
    changeCount: fieldChanges.length + unitChanges.length,
    noticeCount: incidencias.length + avisos.length,
  };
  return { summary, details: { partidas, fieldChanges, unitChanges, incidencias, avisos } };
}

function validDetails(data: FormatDetails) {
  return data && [data.partidas, data.fieldChanges, data.unitChanges, data.incidencias, data.avisos].every(Array.isArray);
}

export function formatHistory(dir: string) {
  const index = path.join(dir, 'format-history.json');
  const folder = path.join(dir, 'format-details');
  let cached: { mtimeMs: number; size: number; rows: RecordOnDisk[]; summaries: FormatHistorySummary[] } | undefined;

  function detailPath(id: string) {
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error('Identificador de cotización inválido.');
    return path.join(folder, id + '.json');
  }

  async function readCached() {
    let info;
    try {
      info = await stat(index);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        cached = { mtimeMs: 0, size: 0, rows: [], summaries: [] };
        return cached;
      }
      throw new Error('No se pudo leer el historial local. Revisa el archivo format-history.json.');
    }
    if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) return cached;
    try {
      const rows = JSON.parse(await readFile(index, 'utf8'));
      if (Array.isArray(rows) && rows.every(row => row && typeof row.id === 'string' && typeof row.codigo === 'string'
        && ('partidas' in row ? validDetails(row) : Number.isInteger(row.changeCount) && Number.isInteger(row.noticeCount)))) {
        const summaries = rows.map(row => 'partidas' in row ? splitEntry(row).summary : row);
        cached = { mtimeMs: info.mtimeMs, size: info.size, rows, summaries };
        return cached;
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        cached = { mtimeMs: 0, size: 0, rows: [], summaries: [] };
        return cached;
      }
    }
    throw new Error('No se pudo leer el historial local. Revisa el archivo format-history.json.');
  }

  async function list() {
    return (await readCached()).summaries;
  }

  async function listPage(offset = 0, limit = 10): Promise<FormatHistoryPage> {
    const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    const safeLimit = Number.isInteger(limit) && limit >= 1 ? Math.min(limit, 50) : 10;
    const { summaries } = await readCached();
    const items = summaries.slice(safeOffset, safeOffset + safeLimit);
    return {
      items,
      total: summaries.length,
      hasMore: safeOffset + items.length < summaries.length,
    };
  }

  async function detail(id: string): Promise<FormatDetails> {
    const row = (await readCached()).rows.find(item => item.id === id);
    if (!row) throw new Error('No se encontró el registro en el historial.');
    if ('partidas' in row) return splitEntry(row).details;
    const data = await readFile(detailPath(row.id), 'utf8').then(JSON.parse).catch(() => null);
    if (!validDetails(data)) throw new Error('No se pudo leer el detalle de esta cotización.');
    return data;
  }

  // La exportación en el proceso principal admite una única escritura a la vez.
  async function append(summary: FormatHistorySummary, details: FormatDetails) {
    const previous = await readCached();
    const rows = [summary, ...previous.rows];
    const nextRows = rows.slice(0, maxHistoryEntries);
    await mkdir(folder, { recursive: true });
    const file = detailPath(summary.id);
    const temp = index + '.' + randomUUID() + '.tmp';
    await writeFile(file, JSON.stringify(details), { flag: 'wx' });
    try {
      await writeFile(temp, JSON.stringify(nextRows), { flag: 'wx' });
      await rename(temp, index);
      cached = undefined;
    } catch (e) {
      await unlink(temp).catch(() => {});
      await unlink(file).catch(() => {});
      throw e;
    }
    for (const row of rows.slice(maxHistoryEntries)) {
      if (!('partidas' in row) && /^[a-f0-9-]{36}$/i.test(row.id)) await unlink(detailPath(row.id)).catch(() => {});
    }
  }

  return { list, listPage, detail, append };
}
