import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, rmdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { findFormatPartner } from '../src/data/formatPartners';
import { normalize } from '../src/data/partners';
import type { ExportResult, Fields } from '../src/formats';

type Customer = Pick<Fields, 'cliente' | 'ruc'>;

function companyName(value: string) {
  const name = value.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ').replace(/\s+/g, ' ')
    .trim().slice(0, 110).replace(/[ .]+$/g, '');
  if (!normalize(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))
    throw new Error('No se identificó la empresa. Selecciónala antes de generar la cotización.');
  return name.toUpperCase();
}

async function companyFolder(root: string, fields: Customer) {
  const partner = findFormatPartner(fields.cliente, fields.ruc);
  const preferred = companyName(partner?.label || fields.cliente);
  const entries = (await readdir(root, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name);
  // Coincidencias exactas por nombre corto o razón social, nunca por fragmentos.
  const shortName = fields.cliente.replace(/\s+(?:S\.?\s*A(?:\.?\s*C|\.?\s*A)?|S\.?R\.?L|E\.?I\.?R\.?L)\.?$/i, '');
  for (const value of [preferred, fields.cliente, partner?.name, shortName]) {
    if (!value) continue;
    const key = normalize(value);
    const matches = entries.filter(name => normalize(name) === key);
    if (matches.length > 1) throw new Error('Hay varias carpetas para ' + value + ' en 1 PROFORMAS.');
    if (matches.length) return matches[0];
  }
  return preferred;
}

async function ensureFolder(folder: string) {
  try {
    await mkdir(folder);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    if (!(await lstat(folder)).isDirectory()) throw new Error('Carpeta de destino no válida: ' + folder);
    return false;
  }
}

export async function archiveQuote(root: string, code: string, fields: Customer, temp: string,
  original?: string): Promise<ExportResult> {
  const match = /^CS-\d+-0*([1-9]\d*)$/i.exec(code);
  if (!match) throw new Error('No se pudo identificar el código CS del ERP.');
  const company = path.join(root, await companyFolder(root, fields));
  const folder = path.join(company, match[1]);
  const created: string[] = [];
  const written: string[] = [];
  try {
    for (const dir of [company, folder]) {
      if (await ensureFolder(dir)) created.push(dir);
    }
    const names = new Set((await readdir(folder)).map(name => name.toLowerCase()));
    const book = original ? path.parse(original) : undefined;
    const sameFile = book && path.relative(folder, book.dir) === '';
    for (let version = 1; version <= 999; version++) {
      const suffix = version === 1 ? '' : ' (' + version + ')';
      const name = 'COT ' + code.toUpperCase() + suffix;
      const excel = book && !sameFile && names.has(book.base.toLowerCase())
        ? book.name + suffix + book.ext : book?.base;
      const files = [
        { src: path.join(temp, 'documento.docx'), dest: name + '.docx' },
        { src: path.join(temp, 'documento.pdf'), dest: name + '.pdf' },
      ];
      if (original && excel && !sameFile) files.push({ src: original, dest: excel });
      if (files.some(file => names.has(file.dest.toLowerCase()))) continue;
      for (const file of files) {
        const dest = path.join(folder, file.dest);
        await copyFile(file.src, dest, constants.COPYFILE_EXCL);
        written.push(dest);
      }
      return { folder, name, excel };
    }
    throw new Error('Se alcanzó el límite de versiones para esta cotización.');
  } catch (error) {
    for (const file of written) await unlink(file).catch(() => {});
    for (const dir of created.reverse()) await rmdir(dir).catch(() => {});
    throw error;
  }
}
